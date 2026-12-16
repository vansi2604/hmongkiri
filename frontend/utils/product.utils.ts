import { Product, ProductCategory } from '@/types/product';
import type { ServicePricingInfo } from '@/types/promotion';
import { BACKEND_SERVER_URL } from '@/lib/api-client';

/**
 * Định dạng tiền tệ VND (ví dụ: 150000 -> "150.000 ₫")
 */
export const formatCurrency = (amount?: number | null): string => {
  if (amount === undefined || amount === null || isNaN(amount)) {
    return '0 ₫';
  }
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
  }).format(amount);
};

/**
 * Lấy Badge hiển thị trạng thái tồn kho
 */
export const getStockBadge = (stock: number = 0) => {
  if (stock <= 0) {
    return {
      label: 'Tạm hết hàng',
      badgeClass: 'bg-red-100 text-red-700 border-red-200',
      dotClass: 'bg-red-500',
    };
  }
  if (stock <= 3) {
    return {
      label: `Sắp hết (Còn ${stock})`,
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    label: `Còn hàng (${stock})`,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
  };
};

/**
 * Helper lấy URL ảnh chính an toàn từ trường primary_image_url hoặc gallery
 */
export const getProductImageUrl = (product?: Partial<Product> | null): string => {
  if (!product) return '/placeholder-dress.png';

  const rawUrl =
    product.primary_image_url ||
    product.images?.[0]?.image_url ||
    product.imageUrl;

  if (!rawUrl) return '/placeholder-dress.png';

  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }

  // Ghép với domain Backend Server
  const serverBase =
    process.env.NEXT_PUBLIC_BASE_URL ||
    BACKEND_SERVER_URL ||
    'http://127.0.0.1:8000';

  const cleanPath = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
  return `${serverBase.replace(/\/$/, '')}${cleanPath}`;
};

/**
 * Lấy nhãn tiếng Việt hiển thị cho Danh mục sản phẩm
 */
export const getCategoryLabel = (category?: ProductCategory | string | null): string => {
  if (!category) return 'Chưa phân loại';

  const catStr = String(category).toUpperCase();
  switch (catStr) {
    case ProductCategory.TRADITIONAL:
    case 'TRADITIONAL':
      return "Truyền thống H'Mông";
    case ProductCategory.MODERN:
    case 'MODERN':
      return "Cách tân hiện đại";
    case ProductCategory.ACCESSORIES:
    case 'ACCESSORIES':
      return "Phụ kiện & Trang sức";
    case 'AO-KHOAC':
      return "Áo khoác thổ cẩm";
    case 'VAY-DAM':
      return "Váy đầm cách tân";
    case 'AO-SO-MI':
      return "Áo sơ mi linen";
    case 'PHU-KIEN':
      return "Bạc & Khăn choàng";
    case 'FOR_SALE':
      return "Sản phẩm bán sẵn";
    case 'FOR_RENT':
      return "Trang phục cho thuê";
    case 'CUSTOM_TAILOR':
      return "May đo theo yêu cầu";
    default:
      return String(category);
  }
};

export const SERVICE_CATEGORY_CODES = ['FOR_SALE', 'FOR_RENT', 'CUSTOM_TAILOR'] as const;

export const getProductServiceCodes = (product?: Partial<Product> | null): string[] => {
  if (!product?.categories?.length) return [];
  return product.categories
    .map((c) => (c.code || '').toUpperCase())
    .filter((code) => (SERVICE_CATEGORY_CODES as readonly string[]).includes(code));
};

export const canBuyProduct = (product?: Partial<Product> | null): boolean => {
  if (!product) return false;
  if (typeof product.is_for_sale === 'boolean') return product.is_for_sale;
  const codes = getProductServiceCodes(product);
  if (codes.length > 0) {
    return (codes.includes('FOR_SALE') || codes.includes('FOR_RENT')) && (product.price ?? 0) > 0;
  }
  return (product.price ?? 0) > 0;
};

export const canRentProduct = (product?: Partial<Product> | null): boolean => {
  if (!product) return false;
  if (typeof product.is_for_rent === 'boolean') return product.is_for_rent;
  const codes = getProductServiceCodes(product);
  if (codes.length > 0) {
    return codes.includes('FOR_RENT') && (product.rental_price_per_day ?? 0) > 0;
  }
  return (product.rental_price_per_day ?? 0) > 0;
};

export const canTailorProduct = (product?: Partial<Product> | null): boolean => {
  if (!product) return false;
  if (typeof product.is_for_tailor === 'boolean') return product.is_for_tailor;
  const codes = getProductServiceCodes(product);
  return codes.includes('CUSTOM_TAILOR') && (product.price ?? 0) > 0;
};

/**
 * Chuẩn hóa thông tin giá trước/sau giảm theo dịch vụ ('BUY' | 'RENT' | 'TAILOR').
 * Ưu tiên dữ liệu `*_pricing` từ Backend, fallback sang trường giá gốc nếu chưa có.
 */
export const getServicePricing = (
  product?: Partial<Product> | null,
  mode: 'BUY' | 'RENT' | 'TAILOR' = 'BUY'
): ServicePricingInfo => {
  if (!product) {
    return {
      original_price: 0,
      final_price: 0,
      discount_amount: 0,
      discount_percent: 0,
      is_on_sale: false,
      promotion_id: null,
      promotion_name: null,
      promo_type: null,
      promotion_end_at: null,
    };
  }

  const serverPricing =
    mode === 'RENT'
      ? product.rental_pricing
      : mode === 'TAILOR'
        ? product.tailor_pricing
        : product.sale_pricing;

  if (serverPricing) {
    return serverPricing;
  }

  const rawBase =
    mode === 'RENT' ? Number(product.rental_price_per_day ?? 0) : Number(product.price ?? 0);
  const legacyOriginal =
    mode === 'BUY' && product.originalPrice && product.originalPrice > rawBase
      ? Number(product.originalPrice)
      : rawBase;
  const discountAmount = Math.max(0, legacyOriginal - rawBase);
  const discountPercent =
    legacyOriginal > 0 && discountAmount > 0
      ? Math.round((discountAmount / legacyOriginal) * 100)
      : Number(product.discountPercent ?? 0);

  return {
    original_price: legacyOriginal,
    final_price: rawBase,
    discount_amount: discountAmount,
    discount_percent: discountPercent,
    is_on_sale: discountPercent > 0 && discountAmount > 0,
    promotion_id: null,
    promotion_name: null,
    promo_type: null,
    promotion_end_at: null,
  };
};

/**
 * Lấy CSS class cho Badge danh mục
 */
export const getCategoryBadgeStyle = (category?: ProductCategory | string | null): {
  bg: string;
  icon: string;
} => {
  const catStr = String(category || '').toUpperCase();
  switch (catStr) {
    case ProductCategory.TRADITIONAL:
    case 'TRADITIONAL':
      return { bg: 'bg-rose-50 text-rose-800 border-rose-200', icon: '👘' };
    case ProductCategory.MODERN:
    case 'MODERN':
      return { bg: 'bg-indigo-50 text-indigo-800 border-indigo-200', icon: '✨' };
    case ProductCategory.ACCESSORIES:
    case 'ACCESSORIES':
      return { bg: 'bg-amber-50 text-amber-800 border-amber-200', icon: '💍' };
    default:
      return { bg: 'bg-stone-100 text-stone-800 border-stone-200', icon: '🏷️' };
  }
};

/**
 * Tự động sinh slug chuẩn SEO từ tên sản phẩm tiếng Việt
 */
export const generateProductSlug = (name: string): string => {
  if (!name) return '';
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
};
