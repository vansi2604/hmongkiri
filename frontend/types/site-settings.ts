export type SiteSettingType =
  | "STRING"
  | "TEXT"
  | "BOOLEAN"
  | "NUMBER"
  | "JSON"
  | string;

export interface SiteSettingResponse {
  id: number;
  setting_key: string;
  setting_value: string | null;
  setting_type: SiteSettingType | null;
  description: string | null;
  updated_at: string | null;
}

export interface SiteSettingQueryParams {
  setting_type?: string;
  search?: string;
  skip?: number;
  limit?: number;
}

export interface SiteSettingCreatePayload {
  setting_key: string;
  setting_value?: string | null;
  setting_type?: SiteSettingType | null;
  description?: string | null;
}

export interface SiteSettingUpdatePayload {
  setting_key?: string;
  setting_value?: string | null;
  setting_type?: SiteSettingType | null;
  description?: string | null;
}

export interface SiteSettingBulkUpsertPayload {
  items: SiteSettingCreatePayload[];
}

export interface PublicSiteSettingsResponse {
  settings: Record<string, unknown>;
  updated_at: string | null;
}

export interface SearchSuggestionsResponse {
  show_search_suggestions: boolean;
  suggestions: string[];
  updated_at: string | null;
}

export interface SearchSuggestionsUpdatePayload {
  show_search_suggestions?: boolean;
  suggestions: string[];
}
