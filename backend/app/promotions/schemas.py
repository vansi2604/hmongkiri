from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ServicePricingInfo(BaseModel):
    """Thông tin giá sau khi áp dụng chiến dịch giảm giá cho một dịch vụ cụ thể (BUY / RENT / TAILOR)."""

    original_price: float = 0.0
    final_price: float = 0.0
    discount_amount: float = 0.0
    discount_percent: int = 0
    is_on_sale: bool = False
    promotion_id: Optional[int] = None
    promotion_name: Optional[str] = None
    promo_type: Optional[str] = None
    promotion_end_at: Optional[datetime] = None


class PromotionTargetInput(BaseModel):
    target_type: str = Field(..., description="PRODUCT hoặc CATEGORY")
    product_id: Optional[int] = Field(default=None, gt=0)
    category_id: Optional[int] = Field(default=None, gt=0)
    include_child_categories: bool = True
    override_discount_type: Optional[str] = Field(default=None, description="PERCENT hoặc FIXED_AMOUNT")
    override_discount_value: Optional[float] = Field(default=None, gt=0)
    override_max_discount_amount: Optional[float] = Field(default=None, gt=0)
    quota_limit: Optional[int] = Field(default=None, ge=1)


class PromotionTargetResponse(BaseModel):
    id: int
    promotion_id: int
    target_type: str
    product_id: Optional[int] = None
    product_name: Optional[str] = None
    category_id: Optional[int] = None
    category_name: Optional[str] = None
    include_child_categories: bool
    override_discount_type: Optional[str] = None
    override_discount_value: Optional[float] = None
    override_max_discount_amount: Optional[float] = None
    quota_limit: Optional[int] = None
    sold_count: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PromotionBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    code: Optional[str] = Field(default=None, max_length=60)
    description: Optional[str] = None
    promo_type: str = Field(
        default="PRODUCT_DISCOUNT",
        description="PRODUCT_DISCOUNT, CATEGORY_DISCOUNT, HOLIDAY, FLASH_SALE",
    )
    scope_type: str = Field(
        default="SPECIFIC",
        description="ALL_PRODUCTS hoặc SPECIFIC",
    )
    apply_to_sale: bool = True
    apply_to_rent: bool = True
    apply_to_tailor: bool = True
    discount_type: str = Field(default="PERCENT", description="PERCENT hoặc FIXED_AMOUNT")
    discount_value: float = Field(..., gt=0)
    max_discount_amount: Optional[float] = Field(default=None, gt=0)
    start_at: Optional[datetime] = None
    end_at: Optional[datetime] = None
    priority: int = 0
    is_active: bool = True


class PromotionCreate(PromotionBase):
    targets: List[PromotionTargetInput] = Field(default_factory=list)


class PromotionUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    code: Optional[str] = Field(default=None, max_length=60)
    description: Optional[str] = None
    promo_type: Optional[str] = None
    scope_type: Optional[str] = None
    apply_to_sale: Optional[bool] = None
    apply_to_rent: Optional[bool] = None
    apply_to_tailor: Optional[bool] = None
    discount_type: Optional[str] = None
    discount_value: Optional[float] = Field(default=None, gt=0)
    max_discount_amount: Optional[float] = None
    start_at: Optional[datetime] = None
    end_at: Optional[datetime] = None
    priority: Optional[int] = None
    is_active: Optional[bool] = None
    targets: Optional[List[PromotionTargetInput]] = None


class PromotionResponse(PromotionBase):
    id: int
    created_by: Optional[int] = None
    created_at: datetime
    updated_at: Optional[datetime] = None
    runtime_status: str = "ACTIVE"
    targets: List[PromotionTargetResponse] = []

    model_config = ConfigDict(from_attributes=True)


class PromotionPreviewRequest(BaseModel):
    product_id: int = Field(..., gt=0)


class PromotionPreviewResponse(BaseModel):
    product_id: int
    product_name: str
    sale_pricing: ServicePricingInfo
    rental_pricing: ServicePricingInfo
    tailor_pricing: ServicePricingInfo
