/**
 * Định nghĩa TypeScript cho Module Đơn Hàng (Orders Module)
 * Đồng bộ với kiến trúc DB chuẩn hóa: orders + order_items + payments + shipments
 */

export type OrderType = "BUY" | "RENT" | "TAILOR";

export type PaymentMethod = "COD" | "BANK_TRANSFER" | "VNPAY";

export type OrderStatus =
  | "PENDING"              // Chờ xác nhận (BUY / RENT)
  | "CONFIRMED"            // Đã xác nhận
  | "PROCESSING"           // Đang xử lý / đóng gói (BUY)
  | "SHIPPED"              // Đang vận chuyển (BUY)
  | "COMPLETED"            // Hoàn tất đơn hàng (BUY)
  | "CANCELLED"            // Đã hủy
  | "PENDING_PAYMENT"      // Chờ thanh toán trước (TAILOR)
  | "PAID"                 // Đã thanh toán (TAILOR)
  | "MEASURING"            // Đang rập số đo (TAILOR)
  | "IN_PROGRESS"          // Đang may tại xưởng (TAILOR)
  | "READY"                // May xong, sẵn sàng giao (TAILOR)
  | "SHIPPING"             // Đang giao hàng (TAILOR)
  | "DELIVERED"            // Đã giao hoàn tất (TAILOR)
  | "ACTIVE"               // Đang thuê (RENT)
  | "RETURNED";            // Đã trả đồ (RENT)

export type PaymentStatus =
  | "PENDING"              // Chờ thanh toán
  | "UNPAID"               // Chưa thanh toán (TAILOR)
  | "PENDING_VERIFICATION" // Chờ nhân viên đối soát (TAILOR)
  | "PAID"                 // Đã thanh toán thành công
  | "FAILED"               // Thanh toán thất bại
  | "REFUNDED";            // Đã hoàn tiền

export interface OrderItemResponse {
  id: number;
  product_id: number | null;
  product_name: string;
  product_slug: string | null;
  size: string | null;
  quantity: number;
  original_unit_price?: number;
  unit_discount_amount?: number;
  discount_amount?: number;
  unit_price: number;
  subtotal: number;
  promotion_id?: number | null;
  promotion_name?: string | null;
}

export interface PaymentResponse {
  id: number;
  payment_type: "FULL" | "DEPOSIT" | "REFUND" | string;
  method: PaymentMethod | string;
  amount: number;
  status: PaymentStatus | string;
  proof_url: string | null;
  note: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface ShipmentResponse {
  id: number;
  carrier: string | null;
  tracking_code: string | null;
  status: string;
  shipped_at: string | null;
  delivered_at: string | null;
}

export interface OrderResponse {
  id: number;
  user_id: number | null;
  order_code: string;         // Định dạng HMOOB-..., RENT-..., TAILOR-...
  customer_name: string;
  customer_phone: string;
  shipping_address: string | null;
  order_type: OrderType;      // BUY | RENT | TAILOR
  subtotal_amount?: number;   // Tổng gốc trước giảm (VNĐ)
  discount_amount?: number;   // Tổng đã giảm (VNĐ)
  promotion_id?: number | null;
  promotion_name?: string | null;
  total_amount: number;       // VNĐ
  payment_method: PaymentMethod | string;
  payment_status: PaymentStatus | string;
  status: OrderStatus | string;
  notes: string | null;
  staff_notes?: string | null;
  created_at: string;         // ISO 8601
  updated_at?: string | null;
  items?: OrderItemResponse[];
  payments?: PaymentResponse[];
  shipment?: ShipmentResponse | null;
}

export interface OrderCreatePayload {
  customer_name?: string;
  customer_phone?: string;
  shipping_address?: string;
  order_type?: OrderType;
  total_amount: number;
  payment_method?: PaymentMethod;
  notes?: string;
}

export interface OrderUpdateStatusPayload {
  status?: OrderStatus;
  payment_status?: PaymentStatus;
  shipping_carrier?: string;
  tracking_code?: string;
  staff_notes?: string;
}

export type OrderQueryParams = {
  order_type?: OrderType;
  customer_phone?: string;
  skip?: number;
  limit?: number;
};
