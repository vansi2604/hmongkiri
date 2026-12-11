import { apiClient, ApiError } from '@/lib/api-client';
import type {
  CategoryCreatePayload,
  CategoryItem,
  CategoryListParams,
  CategoryTreeNode,
  CategoryUpdatePayload,
} from '@/types/category';

interface ApiErrorBody {
  message?: string;
  detail?: string;
  error_code?: string;
}

export const categoryService = {
  /**
   * [Public / Admin] Lấy danh sách danh mục sản phẩm
   * GET /api/v1/categories/
   */
  async getCategories(params?: CategoryListParams): Promise<CategoryItem[]> {
    const response = await apiClient.get<CategoryItem[]>('/categories/', {
      params: {
        ...(params?.is_active !== undefined ? { is_active: params.is_active } : {}),
        ...(params?.include_inactive !== undefined
          ? { include_inactive: params.include_inactive }
          : {}),
        ...(params?.parent_id !== undefined ? { parent_id: params.parent_id } : {}),
        search: params?.search?.trim() || undefined,
        skip: params?.skip ?? 0,
        limit: params?.limit ?? 200,
      },
    });
    return response.data || [];
  },

  /**
   * [Public / Admin] Lấy cây danh mục cha-con
   * GET /api/v1/categories/tree
   */
  async getCategoryTree(params?: {
    is_active?: boolean;
    include_inactive?: boolean;
  }): Promise<CategoryTreeNode[]> {
    const response = await apiClient.get<CategoryTreeNode[]>('/categories/tree', {
      params: {
        ...(params?.is_active !== undefined ? { is_active: params.is_active } : {}),
        ...(params?.include_inactive !== undefined
          ? { include_inactive: params.include_inactive }
          : {}),
      },
    });
    return response.data || [];
  },

  /**
   * [Public] Chi tiết danh mục theo ID
   * GET /api/v1/categories/{category_id}
   */
  async getCategoryById(categoryId: number): Promise<CategoryItem> {
    const response = await apiClient.get<CategoryItem>(`/categories/${categoryId}`);
    return response.data;
  },

  /**
   * [Admin/Staff] Tạo mới danh mục sản phẩm
   * POST /api/v1/categories/
   */
  async createCategory(payload: CategoryCreatePayload): Promise<CategoryItem> {
    const response = await apiClient.post<CategoryItem>('/categories/', payload);
    return response.data;
  },

  /**
   * [Admin/Staff] Cập nhật thông tin danh mục
   * PUT /api/v1/categories/{category_id}
   */
  async updateCategory(
    categoryId: number,
    payload: CategoryUpdatePayload
  ): Promise<CategoryItem> {
    const response = await apiClient.put<CategoryItem>(
      `/categories/${categoryId}`,
      payload
    );
    return response.data;
  },

  /**
   * [Admin/Staff] Xóa tạm thời danh mục (Soft delete: is_active = false)
   * DELETE /api/v1/categories/{category_id}
   */
  async softDeleteCategory(categoryId: number): Promise<void> {
    await apiClient.delete(`/categories/${categoryId}`);
  },

  /**
   * [Admin/Staff] Khôi phục danh mục đã xóa tạm thời (is_active = true)
   * POST /api/v1/categories/{category_id}/restore
   */
  async restoreCategory(categoryId: number): Promise<CategoryItem> {
    const response = await apiClient.post<CategoryItem>(
      `/categories/${categoryId}/restore`
    );
    return response.data;
  },

  /**
   * [Admin Only] Xóa vĩnh viễn danh mục khỏi Database (Hard delete)
   * DELETE /api/v1/categories/{category_id}/hard?force=...
   */
  async hardDeleteCategory(categoryId: number, force = false): Promise<void> {
    await apiClient.delete(`/categories/${categoryId}/hard`, {
      params: { force },
    });
  },

  /**
   * Kiểm tra lỗi 409 CATEGORY_IN_USE khi xóa cứng danh mục đang được sử dụng
   */
  isCategoryInUseError(error: unknown): boolean {
    if (error instanceof ApiError && error.response) {
      const data = error.response.data as ApiErrorBody | undefined;
      return (
        error.response.status === 409 &&
        data?.error_code === 'CATEGORY_IN_USE'
      );
    }
    return false;
  },

  /**
   * Trích xuất thông điệp lỗi thân thiện từ API
   */
  getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof ApiError && error.response) {
      const data = error.response.data as ApiErrorBody | undefined;
      if (data?.message) return data.message;
      if (data?.detail) return data.detail;
    }
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return fallback;
  },
};

export default categoryService;
