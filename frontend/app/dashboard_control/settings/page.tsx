"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import {
  MAX_HOMEPAGE_SLIDE_BANNERS,
  type SiteSettings,
  type SocialLinks,
} from "@/config/site-settings";
import { useSiteSettingsForm } from "@/hooks/use-site-settings-form";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";
import { MediaFile, MediaFolder, MediaType } from "@/types/media";
import { SettingsToolbar } from "@/components/settings/SettingsToolbar";
import { BrandingSection } from "@/components/settings/BrandingSection";
import { StorefrontSections } from "@/components/settings/StorefrontSections";
import { ShippingSettingsSection } from "@/components/settings/ShippingSettingsSection";
import { SearchSuggestionsSection } from "@/components/settings/SearchSuggestionsSection";
import { SocialLinksSection } from "@/components/settings/SocialLinksSection";
import { BusinessInfoSection } from "@/components/settings/BusinessInfoSection";
import { DatabaseSettingsSection } from "@/components/settings/DatabaseSettingsSection";
import { StaffSearchSuggestionsView } from "@/components/settings/StaffSearchSuggestionsView";
import {
  VISIBILITY_TOGGLES,
  type BusinessFieldConfig,
  type MediaPickerTarget,
  type SectionToggleConfig,
} from "@/components/settings/settings-ui.config";

export default function DashboardSettingsPage() {
  const { isAuthenticated, isLoading: authLoading, isAdmin, isStaffOrAdmin } = useAuth();
  const canManageSettings = !authLoading && isAuthenticated && isAdmin;

  const {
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
  } = useSiteSettingsForm({ enabled: canManageSettings });

  const [customValue, setCustomValue] = useState("");
  const [mediaPickerTarget, setMediaPickerTarget] = useState<MediaPickerTarget | null>(null);

  const enabledCount = VISIBILITY_TOGGLES.filter((item) => draftSettings[item.key]).length;

  const handleChangeField = useCallback(
    <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => {
      setDraftSettings((prev) => ({ ...prev, [key]: value }));
    },
    [setDraftSettings]
  );

  const handleChangeBusinessField = useCallback(
    (key: BusinessFieldConfig["key"], value: string) => {
      setDraftSettings((prev) => ({ ...prev, [key]: value }));
    },
    [setDraftSettings]
  );

  const handleChangeSocialLink = useCallback(
    (key: keyof SocialLinks, value: string) => {
      setDraftSettings((prev) => ({
        ...prev,
        socialLinks: {
          ...prev.socialLinks,
          [key]: value,
        },
      }));
    },
    [setDraftSettings]
  );

  const handleToggle = useCallback(
    (item: SectionToggleConfig) => {
      setDraftSettings((prev) => ({
        ...prev,
        [item.key]: !prev[item.key],
      }));
      setNotice({
        type: "info",
        text: `Đã thay đổi "${item.title}" trong bản nháp. Bấm "Apply Setting" để lưu vào DB và áp dụng ra website.`,
      });
    },
    [setDraftSettings, setNotice]
  );

  const handleSelectMediaForSetting = (files: MediaFile[]) => {
    if (!mediaPickerTarget || files.length === 0) return;

    if (mediaPickerTarget === "homepageSlideBanners") {
      const validImageUrls = files
        .filter((file) => file.media_type !== MediaType.VIDEO)
        .map((file) => file.url);

      if (validImageUrls.length === 0) {
        setNotice({
          type: "error",
          text: "Vui lòng chọn tệp hình ảnh (không chọn video) cho Banner Slide.",
        });
        return;
      }

      const existing = draftSettings.homepageSlideBanners;
      const merged = [...existing];
      for (const url of validImageUrls) {
        if (!merged.includes(url)) {
          merged.push(url);
        }
      }

      const limited = merged.slice(0, MAX_HOMEPAGE_SLIDE_BANNERS);
      const addedCount = limited.length - existing.length;
      setDraftSettings((prev) => ({
        ...prev,
        homepageSlideBanners: limited,
      }));

      setNotice({
        type: "info",
        text:
          merged.length > MAX_HOMEPAGE_SLIDE_BANNERS
            ? `Đã thêm ${addedCount} ảnh vào Slide (đạt giới hạn tối đa ${MAX_HOMEPAGE_SLIDE_BANNERS} ảnh). Bấm "Apply Setting" để áp dụng.`
            : `Đã thêm ${addedCount} ảnh vào Banner Slide trong bản nháp. Bấm "Apply Setting" để lưu và áp dụng.`,
      });
      return;
    }

    const selected = files[0];
    if (selected.media_type === MediaType.VIDEO) {
      setNotice({
        type: "error",
        text: "Vui lòng chọn tệp hình ảnh (không chọn video) cho cấu hình Logo / Favicon / Banner.",
      });
      return;
    }

    if (mediaPickerTarget === "customValue") {
      setCustomValue(selected.url);
      setNotice({
        type: "info",
        text: `Đã lấy đường dẫn ảnh từ Media: ${selected.url}`,
      });
      return;
    }

    setDraftSettings((prev) => ({
      ...prev,
      [mediaPickerTarget]: selected.url,
    }));
    setNotice({
      type: "info",
      text: `Đã gắn ảnh từ Media (${selected.url}) vào bản nháp. Bấm "Apply Setting" để lưu và áp dụng.`,
    });
  };

  if (authLoading) {
    return (
      <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-4xl">
        <div className="bg-white rounded-2xl p-8 border border-stone-200 text-center text-sm text-stone-500">
          Đang kiểm tra quyền Quản trị viên...
        </div>
      </main>
    );
  }

  if (!isAuthenticated || !isStaffOrAdmin) {
    return (
      <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-2xl">
        <div className="bg-white rounded-3xl p-8 border border-rose-200 shadow-xs text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-2xl">
            🔒
          </div>
          <h1 className="text-xl font-serif font-black text-stone-900">
            Quyền Truy Cập Bị Từ Chối
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Chỉ tài khoản <strong>Quản trị viên / Nhân viên</strong> mới được phép truy cập trang cấu hình (<code className="font-mono">site_settings</code>).
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            {!isAuthenticated && (
              <Link
                href="/login"
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-bold transition-colors"
              >
                Đăng nhập Admin
              </Link>
            )}
            <Link
              href="/dashboard_control"
              className="px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold transition-colors"
            >
              ← Quay lại Bảng Điều Khiển
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return <StaffSearchSuggestionsView />;
  }

  return (
    <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <nav className="flex items-center gap-2 text-xs text-stone-500 mb-1.5 font-medium">
            <Link href="/" className="hover:text-amber-800 transition-colors">
              Trang Chủ
            </Link>
            <span>/</span>
            <Link href="/dashboard_control" className="hover:text-amber-800 transition-colors">
              Bảng Điều Khiển
            </Link>
            <span>/</span>
            <span className="text-amber-900 font-bold">Settings</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
            Cài Đặt Giao Diện &amp; Hệ Thống
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Chỉnh sửa bản nháp các biến trong bảng{" "}
            <code className="bg-stone-200/70 px-1.5 py-0.5 rounded font-mono text-stone-700">
              site_settings
            </code>{" "}
            và bấm <strong>Apply Setting</strong> để lưu vào DB và áp dụng cho toàn website.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-amber-800 text-white text-xs font-bold shadow-xs transition-colors"
          >
            Xem Trang Chủ ↗
          </Link>
          <Link
            href="/dashboard_control"
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs transition-colors"
          >
            ← Bảng Điều Khiển
          </Link>
        </div>
      </div>

      <SettingsToolbar
        enabledCount={enabledCount}
        hasUnsavedChanges={hasUnsavedChanges}
        lastSyncedAt={lastSyncedAt}
        isLoadingDb={isLoadingDb}
        isApplying={isApplying}
        notice={notice}
        onReload={() => void loadFromDatabase()}
        onDiscard={handleDiscardChanges}
        onApply={() => void handleApplySettings()}
        onSetAllVisibility={handleSetAllVisibility}
        onResetDefaults={handleResetDraftToDefaults}
      />

      <StorefrontSections
        draftSettings={draftSettings}
        savedSettings={savedSettings}
        onToggle={handleToggle}
        onChangeBannerMode={(mode) => handleChangeField("homepageBannerMode", mode)}
        onChangeSlideBanners={(urls) => handleChangeField("homepageSlideBanners", urls)}
        onChangeSlideInterval={(ms) => handleChangeField("homepageSlideIntervalMs", ms)}
        onChangeVideoUrl={(url) => handleChangeField("homepageVideoUrl", url)}
        onChangeBannerUrl={(nextUrl) => handleChangeField("homepageBannerUrl", nextUrl)}
        onOpenMediaPicker={setMediaPickerTarget}
        onValidationError={(message) => setNotice({ type: "error", text: message })}
      />

      <ShippingSettingsSection
        draftSettings={draftSettings}
        savedSettings={savedSettings}
        onToggleEnabled={(nextEnabled) => {
          handleChangeField("freeShippingEnabled", nextEnabled);
          setNotice({
            type: "info",
            text: `Đã ${nextEnabled ? "bật" : "tắt"} chính sách Miễn phí vận chuyển trong bản nháp. Bấm "Apply Setting" để áp dụng.`,
          });
        }}
        onChangeThreshold={(nextThreshold) =>
          handleChangeField("freeShippingThreshold", nextThreshold)
        }
      />

      <SearchSuggestionsSection
        showSearchSuggestions={draftSettings.showSearchSuggestions}
        suggestions={draftSettings.searchSuggestions}
        isShowChanged={
          draftSettings.showSearchSuggestions !== savedSettings.showSearchSuggestions
        }
        isListChanged={
          draftSettings.searchSuggestions.length !== savedSettings.searchSuggestions.length ||
          draftSettings.searchSuggestions.some(
            (item, idx) => item !== savedSettings.searchSuggestions[idx]
          )
        }
        onToggleShow={(nextVal) => handleChangeField("showSearchSuggestions", nextVal)}
        onChangeSuggestions={(nextList) => handleChangeField("searchSuggestions", nextList)}
        onValidationError={(message) => setNotice({ type: "error", text: message })}
      />

      <BrandingSection
        draftSettings={draftSettings}
        savedSettings={savedSettings}
        onChangeField={handleChangeField}
        onOpenMediaPicker={setMediaPickerTarget}
      />

      <SocialLinksSection
        draftSettings={draftSettings}
        savedSettings={savedSettings}
        onChangeSocialLink={handleChangeSocialLink}
      />

      <BusinessInfoSection
        draftSettings={draftSettings}
        savedSettings={savedSettings}
        isApplying={isApplying}
        isLoadingDb={isLoadingDb}
        onChangeField={handleChangeBusinessField}
        onApply={() => void handleApplySettings()}
      />

      <DatabaseSettingsSection
        dbRecords={dbRecords}
        isMutating={isMutatingCustom}
        customValue={customValue}
        onChangeCustomValue={setCustomValue}
        onOpenCustomMediaPicker={() => setMediaPickerTarget("customValue")}
        onCreateSetting={handleCreateCustomSetting}
        onUpdateSetting={handleUpdateCustomSetting}
        onDeleteSetting={handleDeleteCustomSetting}
        onValidationError={(message) => setNotice({ type: "error", text: message })}
      />

      {mediaPickerTarget && (
        <MediaPickerModal
          isOpen={true}
          onClose={() => setMediaPickerTarget(null)}
          onSelect={handleSelectMediaForSetting}
          multiple={mediaPickerTarget === "homepageSlideBanners"}
          targetFolder={MediaFolder.BANNERS}
          title={
            mediaPickerTarget === "homepageSlideBanners"
              ? `Chọn ảnh Banner Slide từ Media (tối đa ${MAX_HOMEPAGE_SLIDE_BANNERS} ảnh)`
              : mediaPickerTarget === "homepageBannerUrl"
                ? "Chọn ảnh Homepage Banner từ Media"
                : mediaPickerTarget === "logoUrl"
                  ? "Chọn ảnh Logo Website từ Media"
                  : mediaPickerTarget === "faviconUrl"
                    ? "Chọn ảnh Favicon từ Media"
                    : "Chọn tệp Media để lấy đường dẫn"
          }
        />
      )}
    </main>
  );
}
