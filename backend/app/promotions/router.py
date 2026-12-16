from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.auth.dependencies import require_roles
from app.auth.models import User
from app.core.database import get_db
from app.core.exceptions import ErrorResponse, NotFoundException
from app.products.schemas import ProductResponse
from app.promotions.schemas import (
    PromotionCreate,
    PromotionPreviewRequest,
    PromotionPreviewResponse,
    PromotionResponse,
    PromotionUpdate,
)
from app.promotions.services import (
    create_promotion,
    delete_promotion,
    get_promotion_by_id,
    list_active_public_promotions,
    list_products_for_promotion,
    list_promotions,
    preview_product_pricing,
    serialize_promotion,
    toggle_promotion,
    update_promotion,
)

router = APIRouter(
    prefix="/promotions",
    tags=["Promotions - Khuyến mãi & Giảm giá"],
    responses={
        400: {"model": ErrorResponse, "description": "Dữ liệu khuyến mãi không hợp lệ"},
        401: {"model": ErrorResponse, "description": "Chưa xác thực"},
        403: {"model": ErrorResponse, "description": "Không đủ quyền"},
        404: {"model": ErrorResponse, "description": "Không tìm thấy tài nguyên"},
        409: {"model": ErrorResponse, "description": "Xung đột dữ liệu / Hết suất Flash Sale"},
    },
)


@router.get(
    "/active",
    response_model=List[PromotionResponse],
    summary="[Public] Danh sách chiến dịch khuyến mãi đang diễn ra",
)
def get_active_promotions_public(db: Session = Depends(get_db)):
    return list_active_public_promotions(db)


@router.get(
    "/{promotion_id}/products",
    response_model=List[ProductResponse],
    summary="[Public] Danh sách sản phẩm thuộc 1 chiến dịch khuyến mãi",
)
def get_promotion_products_public(
    promotion_id: int,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return list_products_for_promotion(db, promotion_id=promotion_id, skip=skip, limit=limit)


@router.get(
    "/",
    response_model=List[PromotionResponse],
    summary="[Admin/Staff] Quản lý danh sách chiến dịch khuyến mãi",
)
def admin_list_promotions(
    promo_type: Optional[str] = Query(None, description="PRODUCT_DISCOUNT, CATEGORY_DISCOUNT, HOLIDAY, FLASH_SALE"),
    status_filter: Optional[str] = Query(None, alias="status", description="ACTIVE, UPCOMING, EXPIRED, INACTIVE"),
    search: Optional[str] = Query(None, description="Tìm theo tên chiến dịch"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    _: User = Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF")),
    db: Session = Depends(get_db),
):
    return list_promotions(
        db=db,
        promo_type=promo_type,
        status=status_filter,
        search=search,
        skip=skip,
        limit=limit,
    )


@router.get(
    "/{promotion_id}",
    response_model=PromotionResponse,
    summary="[Admin/Staff] Chi tiết chiến dịch khuyến mãi",
)
def admin_get_promotion(
    promotion_id: int,
    _: User = Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF")),
    db: Session = Depends(get_db),
):
    promo = get_promotion_by_id(db, promotion_id)
    if not promo:
        raise NotFoundException(
            message=f"Không tìm thấy chiến dịch khuyến mãi với ID {promotion_id}.",
            error_code="PROMOTION_NOT_FOUND",
        )
    return serialize_promotion(promo)


@router.post(
    "/",
    response_model=PromotionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="[Admin/Staff] Tạo mới chiến dịch khuyến mãi",
)
def admin_create_promotion(
    promo_in: PromotionCreate,
    current_user: User = Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF")),
    db: Session = Depends(get_db),
):
    return create_promotion(db, promo_in, created_by=current_user.id)


@router.put(
    "/{promotion_id}",
    response_model=PromotionResponse,
    summary="[Admin/Staff] Cập nhật chiến dịch khuyến mãi",
)
def admin_update_promotion(
    promotion_id: int,
    promo_in: PromotionUpdate,
    _: User = Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF")),
    db: Session = Depends(get_db),
):
    promo = get_promotion_by_id(db, promotion_id)
    if not promo:
        raise NotFoundException(
            message=f"Không tìm thấy chiến dịch khuyến mãi với ID {promotion_id}.",
            error_code="PROMOTION_NOT_FOUND",
        )
    return update_promotion(db, promo, promo_in)


@router.patch(
    "/{promotion_id}/toggle",
    response_model=PromotionResponse,
    summary="[Admin/Staff] Bật/tắt nhanh trạng thái hoạt động của chiến dịch",
)
def admin_toggle_promotion(
    promotion_id: int,
    _: User = Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF")),
    db: Session = Depends(get_db),
):
    promo = get_promotion_by_id(db, promotion_id)
    if not promo:
        raise NotFoundException(
            message=f"Không tìm thấy chiến dịch khuyến mãi với ID {promotion_id}.",
            error_code="PROMOTION_NOT_FOUND",
        )
    return toggle_promotion(db, promo)


@router.delete(
    "/{promotion_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="[Admin] Xóa chiến dịch khuyến mãi",
)
def admin_delete_promotion(
    promotion_id: int,
    _: User = Depends(require_roles("ROLE_ADMIN")),
    db: Session = Depends(get_db),
):
    promo = get_promotion_by_id(db, promotion_id)
    if not promo:
        raise NotFoundException(
            message=f"Không tìm thấy chiến dịch khuyến mãi với ID {promotion_id}.",
            error_code="PROMOTION_NOT_FOUND",
        )
    delete_promotion(db, promo)
    return None


@router.post(
    "/preview-price",
    response_model=PromotionPreviewResponse,
    summary="[Admin/Staff] Xem trước giá sau giảm của 1 sản phẩm theo cả 3 dịch vụ",
)
def admin_preview_product_pricing(
    payload: PromotionPreviewRequest,
    _: User = Depends(require_roles("ROLE_ADMIN", "ROLE_STAFF")),
    db: Session = Depends(get_db),
):
    return preview_product_pricing(db, payload.product_id)
