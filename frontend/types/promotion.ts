export type PromoType = 'PRODUCT_DISCOUNT' | 'CATEGORY_DISCOUNT' | 'HOLIDAY' | 'FLASH_SALE';
export type PromoScopeType = 'ALL_PRODUCTS' | 'SPECIFIC';
export type DiscountType = 'PERCENT' | 'FIXED_AMOUNT';
export type TargetType = 'PRODUCT' | 'CATEGORY';
export type PromotionRuntimeStatus = 'ACTIVE' | 'UPCOMING' | 'EXPIRED' | 'INACTIVE';

export interface ServicePricingInfo {
  original_price: number;
  final_price: number;
  discount_amount: number;
  discount_percent: number;
  is_on_sale: boolean;
  promotion_id: number | null;
  promotion_name: string | null;
  promo_type: PromoType | string | null;
  promotion_end_at: string | null;
}

export interface PromotionTargetInput {
  target_type: TargetType;
  product_id?: number | null;
  category_id?: number | null;
  include_child_categories?: boolean;
  override_discount_type?: DiscountType | null;
  override_discount_value?: number | null;
  override_max_discount_amount?: number | null;
  quota_limit?: number | null;
}

export interface PromotionTarget {
  id: number;
  promotion_id: number;
  target_type: TargetType | string;
  product_id: number | null;
  product_name?: string | null;
  category_id: number | null;
  category_name?: string | null;
  include_child_categories: boolean;
  override_discount_type: DiscountType | string | null;
  override_discount_value: number | null;
  override_max_discount_amount: number | null;
  quota_limit: number | null;
  sold_count: number;
  created_at: string;
}

export interface Promotion {
  id: number;
  name: string;
  code: string | null;
  description: string | null;
  promo_type: PromoType | string;
  scope_type: PromoScopeType | string;
  apply_to_sale: boolean;
  apply_to_rent: boolean;
  apply_to_tailor: boolean;
  discount_type: DiscountType | string;
  discount_value: number;
  max_discount_amount: number | null;
  start_at: string | null;
  end_at: string | null;
  priority: number;
  is_active: boolean;
  created_by: number | null;
  created_at: string;
  updated_at: string | null;
  runtime_status: PromotionRuntimeStatus | string;
  targets: PromotionTarget[];
}

export interface PromotionCreatePayload {
  name: string;
  code?: string | null;
  description?: string | null;
  promo_type: PromoType;
  scope_type: PromoScopeType;
  apply_to_sale: boolean;
  apply_to_rent: boolean;
  apply_to_tailor: boolean;
  discount_type: DiscountType;
  discount_value: number;
  max_discount_amount?: number | null;
  start_at?: string | null;
  end_at?: string | null;
  priority?: number;
  is_active?: boolean;
  targets?: PromotionTargetInput[];
}

export type PromotionUpdatePayload = Partial<PromotionCreatePayload>;

export interface PromotionPreviewResponse {
  product_id: number;
  product_name: string;
  sale_pricing: ServicePricingInfo;
  rental_pricing: ServicePricingInfo;
  tailor_pricing: ServicePricingInfo;
}
