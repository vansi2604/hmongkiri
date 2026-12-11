"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSettings } from "@/contexts/settings-context";
import {
  DEFAULT_SITE_SETTINGS,
  SiteSettings,
  areSiteSettingsEqual,
  mapSettingRecordsToSiteSettings,
  serializeSiteSettingsToBulkItems,
} from "@/config/site-settings";
import { siteSettingsService } from "@/services/site-settings.service";
import { ApiError } from "@/lib/api-client";
import type { ApiErrorResponse } from "@/types/api";
import type {
  SiteSettingCreatePayload,
  SiteSettingResponse,
  SiteSettingUpdatePayload,
} from "@/types/site-settings";

export interface SettingsNotice {
  type: "success" | "error" | "info";
  text: string;
}

export function getSettingsErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const data = error.response?.data as Partial<ApiErrorResponse> | undefined;
    return data?.message || data?.detail || error.message;
  }
  if (error instanceof Error) return error.message;
  return "Đã xảy ra lỗi khi đồng bộ cài đặt với máy chủ.";
}

function mergeUpdatedRecords(
  existing: SiteSettingResponse[],
  updated: SiteSettingResponse[]
): SiteSettingResponse[] {
  const updatedByKey = new Map(updated.map((item) => [item.setting_key, item]));
  const seenKeys = new Set<string>();
  const merged = existing.map((item) => {
    const next = updatedByKey.get(item.setting_key);
    if (next) {
      seenKeys.add(item.setting_key);
      return next;
    }
    return item;
  });

  for (const item of updated) {
    if (!seenKeys.has(item.setting_key)) {
      merged.push(item);
    }
  }

  return merged.sort((a, b) => a.id - b.id);
}

interface UseSiteSettingsFormOptions {
  enabled: boolean;
}

export function useSiteSettingsForm({ enabled }: UseSiteSettingsFormOptions) {
  const router = useRouter();
  const { settings, applyLocalSettings, refreshSettings, lastSyncedAt } = useSettings();

  const [savedSettings, setSavedSettings] = useState<SiteSettings>(settings);
  const [draftSettings, setDraftSettings] = useState<SiteSettings>(settings);
  const [dbRecords, setDbRecords] = useState<SiteSettingResponse[]>([]);
  const [isLoadingDb, setIsLoadingDb] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isMutatingCustom, setIsMutatingCustom] = useState(false);
  const [notice, setNotice] = useState<SettingsNotice | null>(null);

  const loadFromDatabase = useCallback(async () => {
    setIsLoadingDb(true);
    try {
      const records = await siteSettingsService.getAll({ limit: 200 });
      setDbRecords(records);
      const mapped = mapSettingRecordsToSiteSettings(records);
      setSavedSettings(mapped);
      setDraftSettings(mapped);
      applyLocalSettings(mapped);
    } catch (error) {
      setNotice({ type: "error", text: getSettingsErrorMessage(error) });
    } finally {
      setIsLoadingDb(false);
    }
  }, [applyLocalSettings]);

  useEffect(() => {
    if (!enabled) return;

    let ignore = false;
    const initLoad = async () => {
      await Promise.resolve();
      if (!ignore) {
        await loadFromDatabase();
      }
    };

    void initLoad();
    return () => {
      ignore = true;
    };
  }, [enabled, loadFromDatabase]);

  const hasUnsavedChanges = useMemo(
    () => !areSiteSettingsEqual(draftSettings, savedSettings),
    [draftSettings, savedSettings]
  );

  // Cảnh báo trình duyệt nếu Admin rời trang khi chưa bấm Apply Setting
  useEffect(() => {
    if (!hasUnsavedChanges || typeof window === "undefined") return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleSetAllVisibility = useCallback((visible: boolean) => {
    setDraftSettings((prev) => ({
      ...prev,
      showTopUtilityBar: visible,
      showTrustBadgesStrip: visible,
      showVoucherStrip: visible,
    }));
    setNotice({
      type: "info",
      text: `Đã ${visible ? "bật" : "ẩn"} tất cả mục hiển thị trong bản nháp. Bấm "Apply Setting" để áp dụng.`,
    });
  }, []);

  const handleResetDraftToDefaults = useCallback(() => {
    setDraftSettings(DEFAULT_SITE_SETTINGS);
    setNotice({
      type: "info",
      text: 'Đã đưa bản nháp về giá trị mặc định. Bấm "Apply Setting" để ghi vào DB và áp dụng lên website.',
    });
  }, []);

  const handleDiscardChanges = useCallback(() => {
    setDraftSettings(savedSettings);
    setNotice({ type: "info", text: "Đã hủy các thay đổi chưa áp dụng." });
  }, [savedSettings]);

  const handleApplySettings = useCallback(async () => {
    setIsApplying(true);
    setNotice(null);
    try {
      const items = serializeSiteSettingsToBulkItems(draftSettings);
      const updatedRecords = await siteSettingsService.bulkUpsert({ items });
      const nextRecords = mergeUpdatedRecords(dbRecords, updatedRecords);
      setDbRecords(nextRecords);

      const synced = mapSettingRecordsToSiteSettings(nextRecords);
      setSavedSettings(synced);
      setDraftSettings(synced);

      applyLocalSettings(synced);
      router.refresh();

      setNotice({
        type: "success",
        text: "Đã Apply Setting: cập nhật thành công vào DB và làm mới cấu hình áp dụng cho toàn website!",
      });
    } catch (error) {
      setNotice({ type: "error", text: getSettingsErrorMessage(error) });
    } finally {
      setIsApplying(false);
    }
  }, [applyLocalSettings, dbRecords, draftSettings, router]);

  const handleCreateCustomSetting = useCallback(
    async (payload: SiteSettingCreatePayload): Promise<boolean> => {
      setIsMutatingCustom(true);
      setNotice(null);
      try {
        await siteSettingsService.create(payload);
        await loadFromDatabase();
        await refreshSettings();
        setNotice({
          type: "success",
          text: `Đã thêm biến cài đặt "${payload.setting_key}" vào DB và làm mới cấu hình.`,
        });
        return true;
      } catch (error) {
        setNotice({ type: "error", text: getSettingsErrorMessage(error) });
        return false;
      } finally {
        setIsMutatingCustom(false);
      }
    },
    [loadFromDatabase, refreshSettings]
  );

  const handleUpdateCustomSetting = useCallback(
    async (record: SiteSettingResponse, payload: SiteSettingUpdatePayload): Promise<boolean> => {
      setIsMutatingCustom(true);
      setNotice(null);
      try {
        await siteSettingsService.updateById(record.id, payload);
        await loadFromDatabase();
        await refreshSettings();
        setNotice({
          type: "success",
          text: `Đã cập nhật biến "${record.setting_key}" trong DB.`,
        });
        return true;
      } catch (error) {
        setNotice({ type: "error", text: getSettingsErrorMessage(error) });
        return false;
      } finally {
        setIsMutatingCustom(false);
      }
    },
    [loadFromDatabase, refreshSettings]
  );

  const handleDeleteCustomSetting = useCallback(
    async (record: SiteSettingResponse): Promise<boolean> => {
      setIsMutatingCustom(true);
      setNotice(null);
      try {
        await siteSettingsService.deleteById(record.id);
        await loadFromDatabase();
        await refreshSettings();
        setNotice({
          type: "success",
          text: `Đã xóa biến "${record.setting_key}" khỏi DB.`,
        });
        return true;
      } catch (error) {
        setNotice({ type: "error", text: getSettingsErrorMessage(error) });
        return false;
      } finally {
        setIsMutatingCustom(false);
      }
    },
    [loadFromDatabase, refreshSettings]
  );

  return {
    savedSettings,
    draftSettings,
    setDraftSettings,
    dbRecords,
    isLoadingDb,
    isApplying,
    isMutatingCustom,
    notice,
    setNotice,
    hasUnsavedChanges,
    lastSyncedAt,
    loadFromDatabase,
    handleSetAllVisibility,
    handleResetDraftToDefaults,
    handleDiscardChanges,
    handleApplySettings,
    handleCreateCustomSetting,
    handleUpdateCustomSetting,
    handleDeleteCustomSetting,
  };
}
