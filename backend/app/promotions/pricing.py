from datetime import datetime, timezone
from typing import Dict, Iterable, List, Optional, Set, Tuple
from sqlalchemy import or_, select, text
from sqlalchemy.orm import Session, selectinload

from app.categories.models import ProductCategory
from app.core.exceptions import ConflictException
from app.products.models import Product
from app.promotions.models import Promotion, PromotionTarget
from app.promotions.schemas import ServicePricingInfo


def utc_now_naive() -> datetime:
    """Trả về datetime UTC dạng naive để so sánh đồng nhất trên cả SQLite và PostgreSQL."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def normalize_utc_naive(dt: Optional[datetime]) -> Optional[datetime]:
    """Chuẩn hóa datetime (aware hoặc naive) về UTC naive."""
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def build_category_ancestor_map(db: Session) -> Dict[int, Set[int]]:
    """Tải cây danh mục một lần và ánh xạ category_id -> tập các ID tổ tiên (gồm chính nó)."""
    rows = db.execute(select(ProductCategory.id, ProductCategory.parent_id)).all()
    parent_by_id: Dict[int, Optional[int]] = {cid: pid for cid, pid in rows}
    ancestor_map: Dict[int, Set[int]] = {}

    for cid in parent_by_id:
        ancestors: Set[int] = set()
        curr: Optional[int] = cid
        while curr is not None and curr not in ancestors:
            ancestors.add(curr)
            curr = parent_by_id.get(curr)
        ancestor_map[cid] = ancestors
    return ancestor_map


def load_active_promotions(db: Session, now: Optional[datetime] = None) -> List[Promotion]:
    """Tải toàn bộ chiến dịch đang bật và nằm trong khoảng thời gian hiệu lực tại `now`."""
    current = normalize_utc_naive(now) or utc_now_naive()
    stmt = (
        select(Promotion)
        .options(selectinload(Promotion.targets))
        .where(
            Promotion.is_active.is_(True),
            or_(Promotion.start_at.is_(None), Promotion.start_at <= current),
            or_(Promotion.end_at.is_(None), Promotion.end_at >= current),
        )
        .order_by(Promotion.priority.desc(), Promotion.id.desc())
    )
    return list(db.scalars(stmt).all())


def _compute_discount_amount(
    base_price: float,
    discount_type: str,
    discount_value: float,
    max_discount_amount: Optional[float],
) -> float:
    """Tính số tiền được giảm đã làm tròn và chặn không vượt quá giá gốc."""
    if base_price <= 0 or discount_value <= 0:
        return 0.0

    dtype = (discount_type or "").upper()
    if dtype == "PERCENT":
        raw = base_price * (float(discount_value) / 100.0)
        if max_discount_amount is not None and max_discount_amount > 0:
            raw = min(raw, float(max_discount_amount))
    elif dtype == "FIXED_AMOUNT":
        raw = float(discount_value)
    else:
        return 0.0

    rounded = float(round(raw, 0))
    return max(0.0, min(rounded, float(base_price)))


def _target_has_quota(target: PromotionTarget, quantity: int = 1) -> bool:
    if target.quota_limit is None:
        return True
    return int(target.sold_count or 0) + max(1, int(quantity)) <= int(target.quota_limit)


def _resolve_target_discount_params(
    promo: Promotion,
    target: Optional[PromotionTarget],
) -> Tuple[str, float, Optional[float]]:
    if (
        target is not None
        and target.override_discount_type
        and target.override_discount_value is not None
    ):
        return (
            target.override_discount_type,
            float(target.override_discount_value),
            target.override_max_discount_amount,
        )
    return (
        promo.discount_type,
        float(promo.discount_value),
        promo.max_discount_amount,
    )


def _service_eligible_and_base_price(product: Product, service_mode: str) -> Tuple[bool, float]:
    mode = service_mode.upper()
    if mode == "BUY":
        price = float(product.price or 0.0)
        return bool(product.is_for_sale and price > 0), price
    if mode == "RENT":
        price = float(product.rental_price_per_day or 0.0)
        return bool(product.is_for_rent and price > 0), price
    if mode == "TAILOR":
        price = float(product.price or 0.0)
        return bool(product.is_for_tailor and price > 0), price
    return False, 0.0


def _promo_applies_to_service(promo: Promotion, service_mode: str) -> bool:
    mode = service_mode.upper()
    if mode == "BUY":
        return bool(promo.apply_to_sale)
    if mode == "RENT":
        return bool(promo.apply_to_rent)
    if mode == "TAILOR":
        return bool(promo.apply_to_tailor)
    return False


def _match_promotion_for_product(
    promo: Promotion,
    product: Product,
    product_category_ids: Set[int],
    expanded_category_ids: Set[int],
    base_price: float,
    quantity: int = 1,
) -> Optional[Tuple[int, float, Optional[PromotionTarget]]]:
    """
    Kiểm tra 1 promotion có khớp với product hay không.
    Trả về (specificity, discount_amount, matched_target) hoặc None nếu không khớp.
    specificity: 3 = PRODUCT, 2 = CATEGORY, 1 = ALL_PRODUCTS.
    """
    scope = (promo.scope_type or "SPECIFIC").upper()
    if scope == "ALL_PRODUCTS":
        d_type, d_val, d_max = _resolve_target_discount_params(promo, None)
        disc = _compute_discount_amount(base_price, d_type, d_val, d_max)
        if disc <= 0:
            return None
        return (1, disc, None)

    best_product_match: Optional[Tuple[float, PromotionTarget]] = None
    best_category_match: Optional[Tuple[float, PromotionTarget]] = None

    for target in promo.targets:
        if not _target_has_quota(target, quantity=quantity):
            continue
        t_type = (target.target_type or "").upper()
        if t_type == "PRODUCT" and target.product_id == product.id:
            d_type, d_val, d_max = _resolve_target_discount_params(promo, target)
            disc = _compute_discount_amount(base_price, d_type, d_val, d_max)
            if disc > 0 and (best_product_match is None or disc > best_product_match[0]):
                best_product_match = (disc, target)
        elif t_type == "CATEGORY" and target.category_id is not None:
            matched_cats = (
                expanded_category_ids if target.include_child_categories else product_category_ids
            )
            if target.category_id in matched_cats:
                d_type, d_val, d_max = _resolve_target_discount_params(promo, target)
                disc = _compute_discount_amount(base_price, d_type, d_val, d_max)
                if disc > 0 and (best_category_match is None or disc > best_category_match[0]):
                    best_category_match = (disc, target)

    if best_product_match is not None:
        return (3, best_product_match[0], best_product_match[1])
    if best_category_match is not None:
        return (2, best_category_match[0], best_category_match[1])
    return None


def resolve_product_service_pricing(
    product: Product,
    service_mode: str,
    active_promotions: Iterable[Promotion],
    ancestor_map: Optional[Dict[int, Set[int]]] = None,
    now: Optional[datetime] = None,
    quantity: int = 1,
) -> Tuple[ServicePricingInfo, Optional[int]]:
    """
    Tính giá thực tế và tìm chiến dịch thắng ưu tiên cho `(product, service_mode)`.
    Quy tắc xung đột (No-stacking): priority DESC -> discount_amount DESC -> specificity DESC -> promotion.id DESC.
    """
    eligible, base_price = _service_eligible_and_base_price(product, service_mode)
    base_rounded = float(round(base_price, 0)) if base_price > 0 else 0.0
    if not eligible or base_rounded <= 0:
        return (
            ServicePricingInfo(
                original_price=base_rounded,
                final_price=base_rounded,
            ),
            None,
        )

    current = normalize_utc_naive(now) or utc_now_naive()
    direct_cat_ids: Set[int] = {
        link.category_id for link in (product.category_links or []) if link.category_id is not None
    }
    expanded_cat_ids: Set[int] = set(direct_cat_ids)
    if ancestor_map:
        for cid in direct_cat_ids:
            expanded_cat_ids.update(ancestor_map.get(cid, {cid}))

    best_score: Optional[Tuple[int, float, int, int]] = None
    best_promo: Optional[Promotion] = None
    best_target: Optional[PromotionTarget] = None
    best_discount: float = 0.0

    for promo in active_promotions:
        if not promo.is_active:
            continue
        start_at = normalize_utc_naive(promo.start_at)
        end_at = normalize_utc_naive(promo.end_at)
        if start_at is not None and start_at > current:
            continue
        if end_at is not None and end_at < current:
            continue
        if not _promo_applies_to_service(promo, service_mode):
            continue

        matched = _match_promotion_for_product(
            promo=promo,
            product=product,
            product_category_ids=direct_cat_ids,
            expanded_category_ids=expanded_cat_ids,
            base_price=base_rounded,
            quantity=quantity,
        )
        if matched is None:
            continue

        specificity, discount_amount, target = matched
        score = (int(promo.priority or 0), discount_amount, specificity, int(promo.id))
        if best_score is None or score > best_score:
            best_score = score
            best_promo = promo
            best_target = target
            best_discount = discount_amount

    if best_promo is None or best_discount <= 0:
        return (
            ServicePricingInfo(
                original_price=base_rounded,
                final_price=base_rounded,
            ),
            None,
        )

    final_price = max(0.0, float(round(base_rounded - best_discount, 0)))
    discount_percent = int(round((best_discount / base_rounded) * 100)) if base_rounded > 0 else 0

    return (
        ServicePricingInfo(
            original_price=base_rounded,
            final_price=final_price,
            discount_amount=best_discount,
            discount_percent=discount_percent,
            is_on_sale=True,
            promotion_id=best_promo.id,
            promotion_name=best_promo.name,
            promo_type=best_promo.promo_type,
            promotion_end_at=normalize_utc_naive(best_promo.end_at),
        ),
        best_target.id if best_target is not None else None,
    )


def attach_product_pricings(
    db: Session,
    products: List[Product],
    active_promotions: Optional[List[Promotion]] = None,
    ancestor_map: Optional[Dict[int, Set[int]]] = None,
    now: Optional[datetime] = None,
) -> List[Product]:
    """Gắn trước thông tin giá sau giảm cho danh sách sản phẩm trong 1 lần duyệt."""
    if not products:
        return products

    current = normalize_utc_naive(now) or utc_now_naive()
    promos = active_promotions if active_promotions is not None else load_active_promotions(db, now=current)
    ancestors = ancestor_map if ancestor_map is not None else build_category_ancestor_map(db)

    for product in products:
        sale_info, _ = resolve_product_service_pricing(
            product, "BUY", promos, ancestor_map=ancestors, now=current
        )
        rent_info, _ = resolve_product_service_pricing(
            product, "RENT", promos, ancestor_map=ancestors, now=current
        )
        tailor_info, _ = resolve_product_service_pricing(
            product, "TAILOR", promos, ancestor_map=ancestors, now=current
        )
        product._sale_pricing = sale_info  # type: ignore[attr-defined]
        product._rental_pricing = rent_info  # type: ignore[attr-defined]
        product._tailor_pricing = tailor_info  # type: ignore[attr-defined]

    return products


def resolve_single_product_pricing(
    db: Session,
    product: Product,
    service_mode: str,
    quantity: int = 1,
    now: Optional[datetime] = None,
) -> Tuple[ServicePricingInfo, Optional[int]]:
    """Tính giá cho 1 sản phẩm & 1 dịch vụ cụ thể kèm `promotion_target_id` thắng."""
    current = normalize_utc_naive(now) or utc_now_naive()
    promos = load_active_promotions(db, now=current)
    ancestors = build_category_ancestor_map(db)
    return resolve_product_service_pricing(
        product=product,
        service_mode=service_mode,
        active_promotions=promos,
        ancestor_map=ancestors,
        now=current,
        quantity=quantity,
    )


def consume_promotion_quota(
    db: Session,
    target_id: Optional[int],
    quantity: int = 1,
) -> None:
    """Cộng `sold_count` một cách nguyên tử và chặn vượt `quota_limit`."""
    if target_id is None or quantity <= 0:
        return

    res = db.execute(
        text(
            """
            UPDATE promotion_targets
            SET sold_count = sold_count + :qty
            WHERE id = :tid
              AND (quota_limit IS NULL OR sold_count + :qty <= quota_limit)
            """
        ),
        {"qty": int(quantity), "tid": int(target_id)},
    )
    if res.rowcount == 0:
        target = db.get(PromotionTarget, target_id)
        if target is not None:
            raise ConflictException(
                message="Suất khuyến mãi Flash Sale cho sản phẩm này đã hết hoặc không đủ số lượng còn lại.",
                error_code="PROMOTION_QUOTA_EXCEEDED",
            )


def restore_promotion_quota(
    db: Session,
    target_id: Optional[int],
    quantity: int = 1,
) -> None:
    """Hoàn lại `sold_count` khi đơn hàng bị hủy."""
    if target_id is None or quantity <= 0:
        return

    db.execute(
        text(
            """
            UPDATE promotion_targets
            SET sold_count = CASE
                WHEN sold_count >= :qty THEN sold_count - :qty
                ELSE 0
            END
            WHERE id = :tid
            """
        ),
        {"qty": int(quantity), "tid": int(target_id)},
    )
