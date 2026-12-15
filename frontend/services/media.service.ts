import { apiClient, getImageUrl } from '@/lib/api-client';
import {
  MediaFile,
  MediaFolder,
  MediaListParams,
  MediaStorageStats,
  MediaUpdateRequest,
} from '@/types/media';

/**
 * Service quản lý gọi API Phân hệ Media Management
 * Tuân thủ chuẩn RESTful API từ FastAPI Backend:
 * - POST /api/v1/media/upload
 * - GET /api/v1/media/list
 * - GET /api/v1/media/stats
 * - GET /api/v1/media/{id}
 * - PUT /api/v1/media/{id}
 * - DELETE /api/v1/media/{id}
 */
export const mediaService = {
  /**
   * Helper chuyển đường dẫn tương đối từ backend thành URL tuyệt đối
   */
  getImageUrl,
  resolveUrl: getImageUrl,

  /**
   * Kiểm tra xem URL media có thuộc đường dẫn riêng tư (cần Bearer token) hay không
   */
  isPrivateUrl(path?: string | null): boolean {
    if (!path) return false;
    return path.includes('/media/private/');
  },

  /**
   * Tải tệp media riêng tư bằng Bearer token + auto refresh và trả về Object URL để hiển thị/mở xem
   */
  async fetchProtectedBlobUrl(path: string): Promise<string> {
    const blob = await apiClient.fetchBlob(path);
    return URL.createObjectURL(blob);
  },

  /**
   * Upload tệp tin đơn lẻ lên hệ thống qua apiClient.upload (có progress & tự động refresh token khi 401)
   */
  async upload(
    file: File,
    folder: MediaFolder | string = MediaFolder.PRODUCTS_ORIGINALS,
    altText?: string,
    onProgress?: (percent: number) => void
  ): Promise<MediaFile> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);
    if (altText) {
      formData.append('alt_text', altText);
    }

    const response = await apiClient.upload<MediaFile>('/media/upload', formData, onProgress);
    return response.data;
  },

  /**
   * Lấy danh sách media có lọc theo folder, loại media, quyền avatar và phân trang skip/limit
   */
  async getList(params?: MediaListParams): Promise<MediaFile[]> {
    const response = await apiClient.get<MediaFile[]>('/media/list', {
      params: {
        folder: params?.folder || undefined,
        media_type: params?.media_type || undefined,
        is_avatar_allowed:
          typeof params?.is_avatar_allowed === 'boolean' ? params.is_avatar_allowed : undefined,
        exclude_private:
          typeof params?.exclude_private === 'boolean' ? params.exclude_private : undefined,
        skip: params?.skip ?? 0,
        limit: params?.limit ?? 50,
      },
    });
    return response.data || [];
  },

  /**
   * Lấy danh sách hình ảnh đã được quản trị viên cho phép khách hàng chọn làm avatar
   */
  async getAllowedAvatars(): Promise<MediaFile[]> {
    const response = await apiClient.get<MediaFile[]>('/media/avatars');
    return response.data || [];
  },

  /**
   * Cập nhật hàng loạt quyền chọn làm avatar cho khách hàng (Admin/Staff)
   */
  async bulkUpdateAvatarAllowed(
    mediaIds: number[],
    isAvatarAllowed: boolean
  ): Promise<MediaFile[]> {
    const response = await apiClient.patch<MediaFile[]>('/media/avatar-allowed', {
      media_ids: mediaIds,
      is_avatar_allowed: isAvatarAllowed,
    });
    return response.data || [];
  },

  /**
   * Lấy thống kê số lượng tệp và tổng dung lượng lưu trữ theo từng thư mục
   */
  async getStats(): Promise<MediaStorageStats> {
    const response = await apiClient.get<MediaStorageStats>('/media/stats');
    return response.data;
  },

  /**
   * Lấy chi tiết thông tin 1 tệp tin
   */
  async getById(mediaId: number): Promise<MediaFile> {
    const response = await apiClient.get<MediaFile>(`/media/${mediaId}`);
    return response.data;
  },

  /**
   * Cập nhật alt_text phục vụ SEO & mô tả hình ảnh
   */
  async update(mediaId: number, data: MediaUpdateRequest): Promise<MediaFile> {
    const response = await apiClient.put<MediaFile>(`/media/${mediaId}`, data);
    return response.data;
  },

  /**
   * Xóa tệp tin vĩnh viễn khỏi Database và ổ đĩa server (hỗ trợ force=true để gỡ tham chiếu)
   */
  async delete(mediaId: number, force = false): Promise<void> {
    await apiClient.delete(`/media/${mediaId}`, {
      params: force ? { force: true } : undefined,
    });
  },

  /**
   * Xóa hàng loạt tệp tin vĩnh viễn khỏi Database và ổ đĩa server
   */
  async bulkDelete(
    mediaIds: number[],
    force = false
  ): Promise<{ deleted_ids: number[]; deleted_count: number }> {
    const response = await apiClient.post<{ deleted_ids: number[]; deleted_count: number }>(
      '/media/bulk-delete',
      {
        media_ids: mediaIds,
        force,
      }
    );
    return response.data;
  },
};
