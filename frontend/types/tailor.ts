/**
 * Định nghĩa TypeScript cho Module May Đo Theo Yêu Cầu (Tailors Module)
 * Luồng thanh toán trước -> may đo -> giao hàng
 */

export type TailorOrderStatus =
  | "PENDING_PAYMENT"      // Chờ khách thanh toán trước giá trang phục
  | "PAID"                 // Đã thanh toán đủ, sẵn sàng chuyển xưởng may
  | "PENDING_CONFIRMATION" // (Legacy) Chờ xác nhận
  | "CONFIRMED"            // Đã xác nhận mẫu & giá
  | "MEASURING"            // Thợ may đang kiểm tra & cắt rập theo số đo
  | "IN_PROGRESS"          // Đang tiến hành may, dệt thổ cẩm, thêu hoa văn
  | "READY"                // Trang phục đã may xong, sẵn sàng đóng gói
  | "SHIPPING"             // Đang giao hàng đến khách hàng
  | "DELIVERED"            // Đã giao tận tay cho khách hàng
  | "CANCELLED";           // Đã hủy

export type TailorPaymentMethod = "BANK_TRANSFER" | "VNPAY";

export type TailorPaymentStatus =
  | "UNPAID"               // Chưa thanh toán
  | "PENDING_VERIFICATION" // Khách đã báo chuyển khoản, chờ nhân viên đối soát
  | "PAID"                 // Đã thanh toán trước hoàn tất
  | "REFUNDED";            // Đã hoàn tiền

export type TailorDepositStatus =
  | "PENDING_DEPOSIT"
  | "DEPOSITED"
  | "REFUNDED";

export interface MeasurementDetail {
  height?: number;
  weight?: number;
  bust?: number;
  waist?: number;
  hips?: number;
  shoulder_width?: number;
  arm_length?: number;
  dress_length?: number;
  extra_notes?: string;
}

export interface TailorOrderResponse {
  id: number;
  order_code: string;
  user_id: number | null;
  product_id: number | null;
  product_name: string | null;
  customer_name: string;
  customer_phone: string;
  customer_address: string | null;
  design_code: string;
  design_image_url: string | null;
  measurements: MeasurementDetail & Record<string, string | number | undefined>;
  notes: string | null;
  total_amount: number;
  estimated_price: number;
  original_price?: number;
  discount_amount?: number;
  promotion_id?: number | null;
  promotion_name?: string | null;
  payment_method: TailorPaymentMethod | string;
  payment_status: TailorPaymentStatus | string;
  payment_proof_url: string | null;
  payment_note: string | null;
  paid_at: string | null;
  deposit_amount: number;
  deposit_status: TailorDepositStatus;
  status: TailorOrderStatus;
  shipping_carrier: string | null;
  tracking_code: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  staff_notes: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface TailorOrderCreatePayload {
  customer_name?: string;
  customer_phone?: string;
  customer_address?: string;
  height?: number;
  weight?: number;
  product_id: number;
  design_code?: string;
  payment_method?: TailorPaymentMethod;
  measurements?: MeasurementDetail;
  notes?: string;
}

export interface TailorPaymentSubmitPayload {
  payment_method?: TailorPaymentMethod;
  payment_proof_url?: string;
  payment_note?: string;
}

export interface TailorPaymentConfirmPayload {
  staff_notes?: string;
}

export interface TailorOrderUpdateStatusPayload {
  status?: TailorOrderStatus;
  deposit_amount?: number;
  deposit_status?: TailorDepositStatus;
  estimated_price?: number;
  shipping_carrier?: string;
  tracking_code?: string;
  staff_notes?: string;
}

export type TailorQueryParams = {
  design_code?: string;
  order_status?: TailorOrderStatus;
  customer_phone?: string;
  skip?: number;
  limit?: number;
};
