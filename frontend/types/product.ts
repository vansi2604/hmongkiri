/**
 * HmongKiri - TypeScript Types & Interfaces cho Module Sản phẩm & Phụ kiện
 * Căn cứ trực tiếp từ docs/FE_SPECS_PRODUCTS.md
 */

import type { CategoryBrief } from '@/types/category';
import type { ServicePricingInfo } from '@/types/promotion';

// Danh mục sản phẩm chuẩn theo Backend (legacy enum tương thích ngược)
export enum ProductCategory {
  TRADITIONAL = 'TRADITIONAL',
  MODERN = 'MODERN',
  ACCESSORIES = 'ACCESSORIES',
}

// Đối tượng ảnh phụ của sản phẩm
export interface ProductImage {
  id: number;
  product_id?: number;
  media_id: number | null;
  image_url: string;
  alt_text?: string | null;
  display_order: number;
  is_primary: boolean;
}

// Đối tượng Sản phẩm đầy đủ (Response từ API /products/)
export interface Product {
  id: number | string;
  name: string;
  slug: string;
  description?: string | null;
  price: number;
  rental_price_per_day: number;
  stock: number;
  category: ProductCategory | string | null;
  categories?: CategoryBrief[];
  primary_category?: CategoryBrief | null;
  primary_media_id?: number | null;
  primary_image_url?: string | null;
  is_active: boolean;
  is_for_sale?: boolean;
  is_for_rent?: boolean;
  is_for_tailor?: boolean;
  sale_pricing?: ServicePricingInfo | null;
  rental_pricing?: ServicePricingInfo | null;
  tailor_pricing?: ServicePricingInfo | null;
  created_at?: string;
  images?: ProductImage[];

  // Trường tương thích giao diện bán lẻ (Storefront Legacy & Mock)
  categoryName?: string;
  originalPrice?: number;
  discountPercent?: number;
  imageUrl?: string;
  gallery?: string[];
  craftDetails?: string;
  material?: string;
  badge?: "Mới" | "Bán chạy" | "Thủ công 100%" | "Phiên bản giới hạn" | string;
  inStock?: boolean;
  featured?: boolean;
  rating?: number;
  reviewCount?: number;
  soldCount?: number;
  isOfficial?: boolean;
  location?: string;
  isFreeship?: boolean;
  flashSale?: {
    discount: number;
    totalStock: number;
    soldStock: number;
  };
}

// Payload khi tạo mới sản phẩm (POST /products/)
export interface ProductCreatePayload {
  name: string;
  slug?: string;
  description?: string;
  price?: number;
  rental_price_per_day?: number;
  stock?: number;
  category?: ProductCategory | string;
  category_ids?: number[];
  primary_category_id?: number | null;
  primary_media_id?: number | null;
  primary_image_url?: string;
  image_media_ids?: number[];
}

// Payload khi cập nhật thông tin sản phẩm (PUT /products/{id})
export interface ProductUpdatePayload {
  name?: string;
  slug?: string;
  description?: string;
  price?: number;
  rental_price_per_day?: number;
  stock?: number;
  category?: ProductCategory | string;
  category_ids?: number[];
  primary_category_id?: number | null;
  primary_media_id?: number | null;
  primary_image_url?: string | null;
  is_active?: boolean;
  image_media_ids?: number[];
}

// Query parameters tìm kiếm & lọc danh sách
export interface ProductListParams {
  category?: ProductCategory | string;
  category_id?: number;
  search?: string;
  skip?: number;
  limit?: number;
  is_active?: boolean;
  include_inactive?: boolean;
  on_sale?: boolean;
  promotion_id?: number;
}

// Interfaces phụ trợ cho Storefront
export interface Category {
  id: string;
  name: string;
  icon: string;
  imageUrl: string;
  itemCount: number;
  isHot?: boolean;
}

export interface Voucher {
  id: string;
  code: string;
  discountText: string;
  minSpend: number;
  expiry: string;
  isClaimed?: boolean;
}

export interface CraftStory {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  authorNote: string;
}
