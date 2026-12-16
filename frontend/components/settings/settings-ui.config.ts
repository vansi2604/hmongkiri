import type { BooleanSettingKey, ImageSettingKey, SocialLinks } from "@/config/site-settings";

export type MediaPickerTarget =
  | ImageSettingKey
  | "homepageSlideBanners"
  | "customValue";

export interface SocialFieldConfig {
  key: keyof SocialLinks;
  label: string;
  placeholder: string;
  badge: string;
}

export const SOCIAL_FIELDS: SocialFieldConfig[] = [
  {
    key: "facebook",
    label: "Facebook",
    placeholder: "https://facebook.com/hmongkiri",
    badge: "FB",
  },
  {
    key: "instagram",
    label: "Instagram",
    placeholder: "https://instagram.com/hmongkiri",
    badge: "IG",
  },
  {
    key: "tiktok",
    label: "TikTok",
    placeholder: "https://tiktok.com/@hmongkiri",
    badge: "TT",
  },
  {
    key: "youtube",
    label: "YouTube",
    placeholder: "https://youtube.com/@hmongkiri",
    badge: "YT",
  },
  {
    key: "zalo",
    label: "Zalo OA / Chat",
    placeholder: "https://zalo.me/0988888999",
    badge: "ZL",
  },
];

export interface SectionToggleConfig {
  key: BooleanSettingKey;
  icon: string;
  title: string;
  location: string;
  description: string;
  dangerWhenOn?: boolean;
}

export const HOMEPAGE_TOGGLES: SectionToggleConfig[] = [
  {
    key: "showTrustBadgesStrip",
    icon: "🛡️",
    title: "E-Commerce Trust Badges Strip",
    location: "Trang chủ • Ngay dưới Hero Banner",
    description:
      "Dải cam kết dịch vụ (Đổi trả 7 ngày, 100% vải lanh dệt tay, Voucher độc quyền, Giao hàng toàn quốc và Miễn phí vận chuyển khi đang bật).",
  },
  {
    key: "showVoucherStrip",
    icon: "🏷️",
    title: "Kho Mã Giảm Giá & Ưu Đãi",
    location: "Trang chủ & Trang sản phẩm • #vouchers",
    description:
      "Dải thẻ mã giảm giá (VoucherStrip) cho phép khách lưu mã khuyến mãi trước khi mua sắm.",
  },
];

export const HEADER_TOGGLES: SectionToggleConfig[] = [
  {
    key: "showTopUtilityBar",
    icon: "📣",
    title: "Top Utility Notification Bar",
    location: "Navbar • Thanh trên cùng toàn trang bán hàng",
    description:
      "Thanh thông báo ưu đãi đầu trang (tự động gắn/ẩn thông báo Freeship theo cấu hình) và các lối tắt nhanh.",
  },
];

export const SYSTEM_TOGGLES: SectionToggleConfig[] = [
  {
    key: "maintenanceMode",
    icon: "🛠️",
    title: "Chế Độ Bảo Trì Website (Maintenance Mode)",
    location: "Toàn bộ Storefront • Chỉ Admin có quyền bật/tắt",
    description:
      "Tạm đóng giao diện bán hàng để bảo trì/nâng cấp. Trang quản trị /dashboard_control và /login vẫn hoạt động để Admin mở lại.",
    dangerWhenOn: true,
  },
];

export const VISIBILITY_TOGGLES: SectionToggleConfig[] = [
  ...HOMEPAGE_TOGGLES,
  ...HEADER_TOGGLES,
];

export interface BusinessFieldConfig {
  key: "storeName" | "hotline" | "address" | "bankAccount";
  label: string;
  placeholder: string;
  halfWidth?: boolean;
}

export const BUSINESS_FIELDS: BusinessFieldConfig[] = [
  {
    key: "storeName",
    label: "Tên sàn thương mại",
    placeholder: "HMONGKIRI - Sàn Thời Trang & Thủ Công Hmong",
  },
  {
    key: "hotline",
    label: "Hotline CSKH / May đo",
    placeholder: "0988 888 999",
    halfWidth: true,
  },
  {
    key: "address",
    label: "Địa chỉ xưởng Sa Pa",
    placeholder: "Bản Cát Cát, Sa Pa, Lào Cai",
    halfWidth: true,
  },
  {
    key: "bankAccount",
    label: "Tài khoản ngân hàng nhận cọc may đo / thuê đồ",
    placeholder: "MB Bank - 0988888999 - CTCP THOI TRANG HMOOB",
  },
];
