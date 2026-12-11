import { apiClient } from "@/lib/api-client";
import type {
  PublicSiteSettingsResponse,
  SearchSuggestionsResponse,
  SearchSuggestionsUpdatePayload,
  SiteSettingBulkUpsertPayload,
  SiteSettingCreatePayload,
  SiteSettingQueryParams,
  SiteSettingResponse,
  SiteSettingUpdatePayload,
} from "@/types/site-settings";

export const siteSettingsService = {
  /**
   * [Public Read-Only] Lấy cấu hình hiển thị trang web đang được áp dụng từ DB
   */
  async getPublic(): Promise<PublicSiteSettingsResponse> {
    const res = await apiClient.get<PublicSiteSettingsResponse>("/site-settings/public", {
      cache: "no-store",
    });
    return res.data;
  },

  /**
   * [Admin Only] Lấy danh sách tất cả bản ghi trong bảng site_settings
   */
  async getAll(params?: SiteSettingQueryParams): Promise<SiteSettingResponse[]> {
    const res = await apiClient.get<SiteSettingResponse[]>("/site-settings/", {
      params: {
        setting_type: params?.setting_type || undefined,
        search: params?.search?.trim() || undefined,
        skip: params?.skip ?? 0,
        limit: params?.limit ?? 100,
      },
      cache: "no-store",
    });
    return res.data || [];
  },

  /**
   * [Admin Only] Xem chi tiết biến cài đặt theo ID
   */
  async getById(settingId: number): Promise<SiteSettingResponse> {
    const res = await apiClient.get<SiteSettingResponse>(`/site-settings/${settingId}`);
    return res.data;
  },

  /**
   * [Admin Only] Xem chi tiết biến cài đặt theo setting_key
   */
  async getByKey(settingKey: string): Promise<SiteSettingResponse> {
    const res = await apiClient.get<SiteSettingResponse>(
      `/site-settings/key/${encodeURIComponent(settingKey)}`
    );
    return res.data;
  },

  /**
   * [Admin Only] Tạo mới một biến cài đặt
   */
  async create(payload: SiteSettingCreatePayload): Promise<SiteSettingResponse> {
    const res = await apiClient.post<SiteSettingResponse>("/site-settings/", payload);
    return res.data;
  },

  /**
   * [Admin Only] Cập nhật biến cài đặt theo ID
   */
  async updateById(
    settingId: number,
    payload: SiteSettingUpdatePayload
  ): Promise<SiteSettingResponse> {
    const res = await apiClient.put<SiteSettingResponse>(
      `/site-settings/${settingId}`,
      payload
    );
    return res.data;
  },

  /**
   * [Admin Only] Cập nhật biến cài đặt theo setting_key
   */
  async updateByKey(
    settingKey: string,
    payload: SiteSettingUpdatePayload
  ): Promise<SiteSettingResponse> {
    const res = await apiClient.put<SiteSettingResponse>(
      `/site-settings/key/${encodeURIComponent(settingKey)}`,
      payload
    );
    return res.data;
  },

  /**
   * [Admin Only] Tạo mới hoặc cập nhật đồng thời nhiều biến cài đặt (Apply Setting)
   */
  async bulkUpsert(payload: SiteSettingBulkUpsertPayload): Promise<SiteSettingResponse[]> {
    const res = await apiClient.put<SiteSettingResponse[]>("/site-settings/bulk", payload);
    return res.data || [];
  },

  /**
   * [Admin Only] Xóa biến cài đặt theo ID
   */
  async deleteById(settingId: number): Promise<void> {
    await apiClient.delete(`/site-settings/${settingId}`);
  },

  /**
   * [Admin Only] Xóa biến cài đặt theo setting_key
   */
  async deleteByKey(settingKey: string): Promise<void> {
    await apiClient.delete(`/site-settings/key/${encodeURIComponent(settingKey)}`);
  },

  /**
   * [Staff & Admin] Lấy cấu hình gợi ý tìm kiếm nhanh
   */
  async getSearchSuggestions(): Promise<SearchSuggestionsResponse> {
    const res = await apiClient.get<SearchSuggestionsResponse>(
      "/site-settings/search-suggestions",
      { cache: "no-store" }
    );
    return res.data;
  },

  /**
   * [Staff & Admin] Cập nhật từ khóa gợi ý tìm kiếm nhanh
   */
  async updateSearchSuggestions(
    payload: SearchSuggestionsUpdatePayload
  ): Promise<SearchSuggestionsResponse> {
    const res = await apiClient.put<SearchSuggestionsResponse>(
      "/site-settings/search-suggestions",
      payload
    );
    return res.data;
  },
};
