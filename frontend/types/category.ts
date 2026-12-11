/**
 * H'Mông Fashion - TypeScript Types & Interfaces cho Module Danh mục sản phẩm
 */

export interface CategoryBrief {
  id: number;
  name: string;
  slug: string;
  code?: string | null;
  icon?: string | null;
  image_url?: string | null;
  is_primary: boolean;
}

export interface CategoryItem {
  id: number;
  name: string;
  slug: string;
  code?: string | null;
  description?: string | null;
  icon?: string | null;
  image_url?: string | null;
  parent_id?: number | null;
  display_order: number;
  is_active: boolean;
  is_system?: boolean;
  product_count: number;
  total_product_count?: number;
  children_count?: number;
  created_at: string;
  updated_at?: string | null;
}

export interface CategoryTreeNode extends CategoryItem {
  children: CategoryTreeNode[];
}

export interface CategoryCreatePayload {
  name: string;
  slug?: string | null;
  code?: string | null;
  description?: string | null;
  icon?: string | null;
  image_url?: string | null;
  parent_id?: number | null;
  display_order?: number;
  is_active?: boolean;
}

export interface CategoryUpdatePayload {
  name?: string;
  slug?: string | null;
  code?: string | null;
  description?: string | null;
  icon?: string | null;
  image_url?: string | null;
  parent_id?: number | null;
  display_order?: number;
  is_active?: boolean;
}

export interface CategoryListParams {
  is_active?: boolean;
  include_inactive?: boolean;
  parent_id?: number;
  search?: string;
  skip?: number;
  limit?: number;
}
