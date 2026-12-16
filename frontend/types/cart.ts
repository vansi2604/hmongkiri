import type { PaymentMethod } from '@/types/order';
import type { ServicePricingInfo } from '@/types/promotion';

export interface CartProductSummary {
  id: number;
  name: string;
  slug: string;
  price: number;
  rental_price_per_day: number;
  stock: number;
  category?: string | null;
  primary_image_url?: string | null;
  is_active: boolean;
  is_for_sale?: boolean;
  is_for_rent?: boolean;
  is_for_tailor?: boolean;
  sale_pricing?: ServicePricingInfo | null;
}

export interface CartItemResponse {
  id: number;
  cart_id: number;
  product_id: number;
  size?: string | null;
  quantity: number;
  original_unit_price?: number;
  unit_discount_amount?: number;
  unit_price: number;
  subtotal: number;
  promotion_id?: number | null;
  promotion_name?: string | null;
  is_available: boolean;
  unavailable_reason?: string | null;
  product: CartProductSummary;
  created_at: string;
  updated_at: string;
}

export interface CartResponse {
  id: number;
  user_id?: number | null;
  guest_token?: string | null;
  items: CartItemResponse[];
  total_items: number;
  distinct_items: number;
  original_subtotal?: number;
  total_discount?: number;
  subtotal: number;
  has_unavailable_items: boolean;
  created_at: string;
  updated_at: string;
}

export interface CartItemCreatePayload {
  product_id: number;
  quantity?: number;
  size?: string;
}

export interface CartItemUpdatePayload {
  quantity?: number;
  size?: string;
}

export interface CartCheckoutPayload {
  customer_name?: string;
  customer_phone?: string;
  shipping_address?: string;
  payment_method: PaymentMethod;
  notes?: string;
  item_ids?: number[];
}
