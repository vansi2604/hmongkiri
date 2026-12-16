import re
import uuid
from datetime import datetime
from typing import Dict, List, Optional
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.categories.models import ProductCategory
from app.core.exceptions import BadRequestException, NotFoundException
from app.products.models import Product
from app.promotions.models import Promotion, PromotionTarget
from app.promotions.pricing import (
    attach_product_pricings,
    build_category_ancestor_map,
    load_active_promotions,
    normalize_utc_naive,
    resolve_product_service_pricing,
    utc_now_naive,
)
from app.promotions.schemas import (
    PromotionCreate,
    PromotionPreviewResponse,
    PromotionResponse,
    PromotionTargetInput,
    PromotionTargetResponse,
    PromotionUpdate,
)

VALID_PROMO_TYPES = {"PRODUCT_DISCOUNT", "CATEGORY_DISCOUNT", "HOLIDAY", "FLASH_SALE"}
VALID_SCOPE_TYPES = {"ALL_PRODUCTS", "SPECIFIC"}
VALID_DISCOUNT_TYPES = {"PERCENT", "FIXED_AMOUNT"}
VALID_TARGET_TYPES = {"PRODUCT", "CATEGORY"}


def _slugify_code(text_val: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "-", text_val.strip().lower()).strip("-")
    return cleaned[:50] or f"promo-{uuid.uuid4().hex[:6]}"


def compute_runtime_status(promo: Promotion, now: Optional[datetime] = None) -> str:
    if not promo.is_active:
        return "INACTIVE"
    current = normalize_utc_naive(now) or utc_now_naive()
    start_at = normalize_utc_naive(promo.start_at)
    end_at = normalize_utc_naive(promo.end_at)
    if start_at is not None and start_at > current:
        return "UPCOMING"
    if end_at is not None and end_at < current:
        return "EXPIRED"
    return "ACTIVE"


def _validate_discount_pair(discount_type: str, discount_value: float, max_discount_amount: Optional[float]) -> str:
    upper_dt = (discount_type or "").upper()
    if upper_dt not in VALID_DISCOUNT_TYPES:
        raise BadRequestException(
            message=f"Loại giảm giá '{discount_type}' không hợp lệ. Chỉ chấp nhận: PERCENT, FIXED_AMOUNT.",
            error_code="INVALID_PROMOTION_DISCOUNT",
        )
    if discount_value <= 0:
        raise BadRequestException(
            message="Giá trị giảm phải lớn hơn 0.",
            error_code="INVALID_PROMOTION_DISCOUNT",
        )
    if upper_dt == "PERCENT" and discount_value >= 100:
        raise BadRequestException(
            message="Giảm theo phần trăm phải nhỏ hơn 100%.",
            error_code="INVALID_PROMOTION_DISCOUNT",
        )
    if max_discount_amount is not None and max_discount_amount <= 0:
        raise BadRequestException(
            message="Trần giảm tối đa phải lớn hơn 0.",
            error_code="INVALID_PROMOTION_DISCOUNT",
        )
    return upper_dt


def _validate_promotion_fields(
    promo_type: str,
    scope_type: str,
    apply_to_sale: bool,
    apply_to_rent: bool,
    apply_to_tailor: bool,
    discount_type: str,
    discount_value: float,
    max_discount_amount: Optional[float],
    start_at: Optional[datetime],
    end_at: Optional[datetime],
) -> tuple[str, str, str]:
    upper_pt = (promo_type or "").upper()
    if upper_pt not in VALID_PROMO_TYPES:
        raise BadRequestException(
            message=f"Loại chiến dịch '{promo_type}' không hợp lệ. Cho phép: {', '.join(sorted(VALID_PROMO_TYPES))}.",
            error_code="INVALID_PROMOTION_DISCOUNT",
        )
    upper_sc = (scope_type or "").upper()
    if upper_sc not in VALID_SCOPE_TYPES:
        raise BadRequestException(
            message=f"Phạm vi chiến dịch '{scope_type}' không hợp lệ. Chỉ chấp nhận: ALL_PRODUCTS, SPECIFIC.",
            error_code="INVALID_PROMOTION_DISCOUNT",
        )
    if not (apply_to_sale or apply_to_rent or apply_to_tailor):
        raise BadRequestException(
            message="Chiến dịch phải áp dụng cho ít nhất một dịch vụ (Bán, Cho thuê hoặc May đo).",
            error_code="PROMOTION_SCOPE_EMPTY",
        )

    upper_dt = _validate_discount_pair(discount_type, discount_value, max_discount_amount)

    s_norm = normalize_utc_naive(start_at)
    e_norm = normalize_utc_naive(end_at)
    if s_norm is not None and e_norm is not None and e_norm <= s_norm:
        raise BadRequestException(
            message="Thời gian kết thúc (end_at) phải sau thời gian bắt đầu (start_at).",
            error_code="INVALID_PROMOTION_SCHEDULE",
        )
    return upper_pt, upper_sc, upper_dt


def _validate_and_prepare_targets(
    db: Session,
    scope_type: str,
    targets_in: List[PromotionTargetInput],
    existing_targets: Optional[List[PromotionTarget]] = None,
) -> List[Dict]:
    if scope_type == "ALL_PRODUCTS":
        return []
    if not targets_in:
        raise BadRequestException(
            message="Phạm vi SPECIFIC yêu cầu chọn ít nhất 1 sản phẩm hoặc 1 danh mục.",
            error_code="PROMOTION_SCOPE_EMPTY",
        )

    existing_by_prod = {
        t.product_id: t for t in (existing_targets or []) if t.product_id is not None
    }
    existing_by_cat = {
        t.category_id: t for t in (existing_targets or []) if t.category_id is not None
    }

    seen_products: set[int] = set()
    seen_categories: set[int] = set()
    prepared: List[Dict] = []

    for item in targets_in:
        t_type = (item.target_type or "").upper()
        if t_type not in VALID_TARGET_TYPES:
            raise BadRequestException(
                message=f"Loại đối tượng '{item.target_type}' không hợp lệ. Chỉ chấp nhận: PRODUCT, CATEGORY.",
                error_code="PROMOTION_SCOPE_EMPTY",
            )

        override_dt: Optional[str] = None
        if item.override_discount_type or item.override_discount_value is not None:
            if not (item.override_discount_type and item.override_discount_value is not None):
                raise BadRequestException(
                    message="Khi override mức giảm riêng cần truyền đủ cả override_discount_type và override_discount_value.",
                    error_code="INVALID_PROMOTION_DISCOUNT",
                )
            override_dt = _validate_discount_pair(
                item.override_discount_type,
                item.override_discount_value,
                item.override_max_discount_amount,
            )

        prev_sold = 0
        product_id: Optional[int] = None
        category_id: Optional[int] = None

        if t_type == "PRODUCT":
            if item.product_id is None:
                raise BadRequestException(
                    message="Target PRODUCT bắt buộc phải có product_id.",
                    error_code="PROMOTION_SCOPE_EMPTY",
                )
            if item.product_id in seen_products:
                continue
            prod = db.get(Product, item.product_id)
            if not prod:
                raise NotFoundException(
                    message=f"Không tìm thấy sản phẩm với ID {item.product_id}.",
                    error_code="PRODUCT_NOT_FOUND",
                )
            seen_products.add(item.product_id)
            product_id = item.product_id
            if product_id in existing_by_prod:
                prev_sold = int(existing_by_prod[product_id].sold_count or 0)
        else:
            if item.category_id is None:
                raise BadRequestException(
                    message="Target CATEGORY bắt buộc phải có category_id.",
                    error_code="PROMOTION_SCOPE_EMPTY",
                )
            if item.category_id in seen_categories:
                continue
            cat = db.get(ProductCategory, item.category_id)
            if not cat:
                raise NotFoundException(
                    message=f"Không tìm thấy danh mục với ID {item.category_id}.",
                    error_code="CATEGORY_NOT_FOUND",
                )
            seen_categories.add(item.category_id)
            category_id = item.category_id
            if category_id in existing_by_cat:
                prev_sold = int(existing_by_cat[category_id].sold_count or 0)

        if item.quota_limit is not None and item.quota_limit < prev_sold:
            raise BadRequestException(
                message=f"Giới hạn suất ({item.quota_limit}) không thể nhỏ hơn số lượng đã sử dụng ({prev_sold}).",
                error_code="PROMOTION_QUOTA_INVALID",
            )

        prepared.append(
            {
                "target_type": t_type,
                "product_id": product_id,
                "category_id": category_id,
                "include_child_categories": bool(item.include_child_categories),
                "override_discount_type": override_dt,
                "override_discount_value": item.override_discount_value,
                "override_max_discount_amount": item.override_max_discount_amount,
                "quota_limit": item.quota_limit,
                "sold_count": prev_sold,
            }
        )

    return prepared


def _load_options():
    return (
        selectinload(Promotion.targets).selectinload(PromotionTarget.product),
        selectinload(Promotion.targets).selectinload(PromotionTarget.category),
    )


def serialize_promotion(promo: Promotion, now: Optional[datetime] = None) -> PromotionResponse:
    targets_resp: List[PromotionTargetResponse] = []
    for t in promo.targets:
        targets_resp.append(
            PromotionTargetResponse(
                id=t.id,
                promotion_id=t.promotion_id,
                target_type=t.target_type,
                product_id=t.product_id,
                product_name=t.product.name if t.product else None,
                category_id=t.category_id,
                category_name=t.category.name if t.category else None,
                include_child_categories=t.include_child_categories,
                override_discount_type=t.override_discount_type,
                override_discount_value=t.override_discount_value,
                override_max_discount_amount=t.override_max_discount_amount,
                quota_limit=t.quota_limit,
                sold_count=t.sold_count,
                created_at=t.created_at,
            )
        )

    return PromotionResponse(
        id=promo.id,
        name=promo.name,
        code=promo.code,
        description=promo.description,
        promo_type=promo.promo_type,
        scope_type=promo.scope_type,
        apply_to_sale=promo.apply_to_sale,
        apply_to_rent=promo.apply_to_rent,
        apply_to_tailor=promo.apply_to_tailor,
        discount_type=promo.discount_type,
        discount_value=promo.discount_value,
        max_discount_amount=promo.max_discount_amount,
        start_at=promo.start_at,
        end_at=promo.end_at,
        priority=promo.priority,
        is_active=promo.is_active,
        created_by=promo.created_by,
        created_at=promo.created_at,
        updated_at=promo.updated_at,
        runtime_status=compute_runtime_status(promo, now=now),
        targets=targets_resp,
    )


def get_promotion_by_id(db: Session, promotion_id: int) -> Optional[Promotion]:
    stmt = select(Promotion).options(*_load_options()).where(Promotion.id == promotion_id)
    return db.scalar(stmt)


def list_promotions(
    db: Session,
    promo_type: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    skip: int = 0,
    limit: int = 50,
) -> List[PromotionResponse]:
    stmt = select(Promotion).options(*_load_options())
    if promo_type:
        stmt = stmt.where(Promotion.promo_type == promo_type.upper())
    if search:
        stmt = stmt.where(Promotion.name.ilike(f"%{search.strip()}%"))
    stmt = stmt.order_by(Promotion.priority.desc(), Promotion.id.desc())
    all_rows = list(db.scalars(stmt).all())

    now = utc_now_naive()
    results = [serialize_promotion(p, now=now) for p in all_rows]
    if status:
        upper_st = status.upper()
        results = [r for r in results if r.runtime_status == upper_st]
    return results[skip : skip + limit]


def list_active_public_promotions(db: Session) -> List[PromotionResponse]:
    now = utc_now_naive()
    promos = load_active_promotions(db, now=now)
    # Tải lại kèm product/category names cho targets
    if not promos:
        return []
    ids = [p.id for p in promos]
    stmt = (
        select(Promotion)
        .options(*_load_options())
        .where(Promotion.id.in_(ids))
        .order_by(Promotion.priority.desc(), Promotion.id.desc())
    )
    loaded = list(db.scalars(stmt).all())
    return [serialize_promotion(p, now=now) for p in loaded]


def create_promotion(
    db: Session,
    promo_in: PromotionCreate,
    created_by: Optional[int] = None,
) -> PromotionResponse:
    upper_pt, upper_sc, upper_dt = _validate_promotion_fields(
        promo_type=promo_in.promo_type,
        scope_type=promo_in.scope_type,
        apply_to_sale=promo_in.apply_to_sale,
        apply_to_rent=promo_in.apply_to_rent,
        apply_to_tailor=promo_in.apply_to_tailor,
        discount_type=promo_in.discount_type,
        discount_value=promo_in.discount_value,
        max_discount_amount=promo_in.max_discount_amount,
        start_at=promo_in.start_at,
        end_at=promo_in.end_at,
    )

    code = promo_in.code.strip() if promo_in.code and promo_in.code.strip() else None
    if code:
        exists = db.scalar(select(Promotion).where(Promotion.code == code))
        if exists:
            raise BadRequestException(
                message=f"Mã chiến dịch '{code}' đã tồn tại.",
                error_code="PROMOTION_CODE_EXISTS",
            )

    prepared_targets = _validate_and_prepare_targets(db, upper_sc, promo_in.targets)

    promo = Promotion(
        name=promo_in.name.strip(),
        code=code,
        description=promo_in.description,
        promo_type=upper_pt,
        scope_type=upper_sc,
        apply_to_sale=promo_in.apply_to_sale,
        apply_to_rent=promo_in.apply_to_rent,
        apply_to_tailor=promo_in.apply_to_tailor,
        discount_type=upper_dt,
        discount_value=promo_in.discount_value,
        max_discount_amount=promo_in.max_discount_amount if upper_dt == "PERCENT" else None,
        start_at=normalize_utc_naive(promo_in.start_at),
        end_at=normalize_utc_naive(promo_in.end_at),
        priority=promo_in.priority,
        is_active=promo_in.is_active,
        created_by=created_by,
    )
    db.add(promo)
    db.flush()

    for t_data in prepared_targets:
        db.add(PromotionTarget(promotion_id=promo.id, **t_data))

    db.commit()
    loaded = get_promotion_by_id(db, promo.id)
    return serialize_promotion(loaded)  # type: ignore[arg-type]


def update_promotion(
    db: Session,
    promo: Promotion,
    promo_in: PromotionUpdate,
) -> PromotionResponse:
    data = promo_in.model_dump(exclude_unset=True)
    has_targets = "targets" in data
    new_targets_raw = data.pop("targets", None)

    new_name = data.get("name", promo.name)
    new_code = data.get("code", promo.code)
    if "code" in data and new_code is not None:
        new_code = new_code.strip() or None
        if new_code:
            dup = db.scalar(
                select(Promotion).where(Promotion.code == new_code, Promotion.id != promo.id)
            )
            if dup:
                raise BadRequestException(
                    message=f"Mã chiến dịch '{new_code}' đã tồn tại.",
                    error_code="PROMOTION_CODE_EXISTS",
                )

    new_pt = data.get("promo_type", promo.promo_type)
    new_sc = data.get("scope_type", promo.scope_type)
    new_sale = data.get("apply_to_sale", promo.apply_to_sale)
    new_rent = data.get("apply_to_rent", promo.apply_to_rent)
    new_tailor = data.get("apply_to_tailor", promo.apply_to_tailor)
    new_dt = data.get("discount_type", promo.discount_type)
    new_dv = data.get("discount_value", promo.discount_value)
    new_dmax = data.get("max_discount_amount", promo.max_discount_amount)
    new_start = data.get("start_at", promo.start_at)
    new_end = data.get("end_at", promo.end_at)

    upper_pt, upper_sc, upper_dt = _validate_promotion_fields(
        promo_type=new_pt,
        scope_type=new_sc,
        apply_to_sale=new_sale,
        apply_to_rent=new_rent,
        apply_to_tailor=new_tailor,
        discount_type=new_dt,
        discount_value=new_dv,
        max_discount_amount=new_dmax,
        start_at=new_start,
        end_at=new_end,
    )

    promo.name = new_name.strip()
    promo.code = new_code
    if "description" in data:
        promo.description = data["description"]
    promo.promo_type = upper_pt
    promo.scope_type = upper_sc
    promo.apply_to_sale = new_sale
    promo.apply_to_rent = new_rent
    promo.apply_to_tailor = new_tailor
    promo.discount_type = upper_dt
    promo.discount_value = new_dv
    promo.max_discount_amount = new_dmax if upper_dt == "PERCENT" else None
    promo.start_at = normalize_utc_naive(new_start)
    promo.end_at = normalize_utc_naive(new_end)
    if "priority" in data:
        promo.priority = data["priority"]
    if "is_active" in data:
        promo.is_active = data["is_active"]

    if upper_sc == "ALL_PRODUCTS":
        promo.targets.clear()
    elif has_targets:
        parsed_inputs = [
            t if isinstance(t, PromotionTargetInput) else PromotionTargetInput(**t)
            for t in (new_targets_raw or [])
        ]
        prepared = _validate_and_prepare_targets(
            db, upper_sc, parsed_inputs, existing_targets=list(promo.targets)
        )
        promo.targets.clear()
        db.flush()
        for t_data in prepared:
            promo.targets.append(PromotionTarget(promotion_id=promo.id, **t_data))
    elif not promo.targets:
        raise BadRequestException(
            message="Phạm vi SPECIFIC yêu cầu ít nhất 1 sản phẩm hoặc 1 danh mục.",
            error_code="PROMOTION_SCOPE_EMPTY",
        )

    db.commit()
    loaded = get_promotion_by_id(db, promo.id)
    return serialize_promotion(loaded)  # type: ignore[arg-type]


def toggle_promotion(db: Session, promo: Promotion) -> PromotionResponse:
    promo.is_active = not bool(promo.is_active)
    db.commit()
    loaded = get_promotion_by_id(db, promo.id)
    return serialize_promotion(loaded)  # type: ignore[arg-type]


def delete_promotion(db: Session, promo: Promotion) -> None:
    db.delete(promo)
    db.commit()


def preview_product_pricing(db: Session, product_id: int) -> PromotionPreviewResponse:
    from app.products.services import get_product_by_id

    product = get_product_by_id(db, product_id)
    if not product:
        raise NotFoundException(
            message=f"Không tìm thấy sản phẩm với ID {product_id}.",
            error_code="PRODUCT_NOT_FOUND",
        )

    now = utc_now_naive()
    promos = load_active_promotions(db, now=now)
    ancestors = build_category_ancestor_map(db)
    sale_info, _ = resolve_product_service_pricing(product, "BUY", promos, ancestor_map=ancestors, now=now)
    rent_info, _ = resolve_product_service_pricing(product, "RENT", promos, ancestor_map=ancestors, now=now)
    tailor_info, _ = resolve_product_service_pricing(product, "TAILOR", promos, ancestor_map=ancestors, now=now)
    return PromotionPreviewResponse(
        product_id=product.id,
        product_name=product.name,
        sale_pricing=sale_info,
        rental_pricing=rent_info,
        tailor_pricing=tailor_info,
    )


def list_products_for_promotion(
    db: Session,
    promotion_id: int,
    skip: int = 0,
    limit: int = 50,
) -> List[Product]:
    from app.categories.models import ProductCategoryLink
    from app.products.services import _product_load_options

    promo = get_promotion_by_id(db, promotion_id)
    if not promo:
        raise NotFoundException(
            message=f"Không tìm thấy chiến dịch khuyến mãi với ID {promotion_id}.",
            error_code="PROMOTION_NOT_FOUND",
        )

    stmt = (
        select(Product)
        .options(*_product_load_options())
        .where(Product.is_active.is_(True))
        .order_by(Product.id.desc())
    )
    candidates = list(db.scalars(stmt).all())
    if not candidates:
        return []

    now = utc_now_naive()
    ancestors = build_category_ancestor_map(db)
    active_promos = load_active_promotions(db, now=now)
    # Kiểm tra từng sản phẩm có thuộc target của promo này hay không và có dịch vụ phù hợp không
    def _product_supports_promo_service(prod: Product) -> bool:
        return bool(
            (promo.apply_to_sale and prod.is_for_sale)
            or (promo.apply_to_rent and prod.is_for_rent)
            or (promo.apply_to_tailor and prod.is_for_tailor)
        )

    matched_products: List[Product] = []
    if promo.scope_type == "ALL_PRODUCTS":
        matched_products = [p for p in candidates if _product_supports_promo_service(p)]
    else:
        target_prod_ids = {
            t.product_id for t in promo.targets if t.target_type == "PRODUCT" and t.product_id is not None
        }
        direct_cat_targets = {
            t.category_id
            for t in promo.targets
            if t.target_type == "CATEGORY" and t.category_id is not None and not t.include_child_categories
        }
        descendant_cat_targets = {
            t.category_id
            for t in promo.targets
            if t.target_type == "CATEGORY" and t.category_id is not None and t.include_child_categories
        }
        for prod in candidates:
            if not _product_supports_promo_service(prod):
                continue
            if prod.id in target_prod_ids:
                matched_products.append(prod)
                continue
            prod_cats = {
                link.category_id for link in prod.category_links if link.category_id is not None
            }
            if prod_cats & direct_cat_targets:
                matched_products.append(prod)
                continue
            expanded: set[int] = set()
            for cid in prod_cats:
                expanded.update(ancestors.get(cid, {cid}))
            if expanded & descendant_cat_targets:
                matched_products.append(prod)

    paged = matched_products[skip : skip + limit]
    return attach_product_pricings(db, paged, active_promotions=active_promos, ancestor_map=ancestors, now=now)
