"use client";

import React from "react";
import type { HomepageBannerMode, SiteSettings } from "@/config/site-settings";
import { BannerSettingsSection } from "./BannerSettingsSection";
import { SettingToggleRow } from "./SettingToggleRow";
import {
  HEADER_TOGGLES,
  HOMEPAGE_TOGGLES,
  SYSTEM_TOGGLES,
  type MediaPickerTarget,
  type SectionToggleConfig,
} from "./settings-ui.config";

interface StorefrontSectionsProps {
  draftSettings: SiteSettings;
  savedSettings: SiteSettings;
  onToggle: (item: SectionToggleConfig) => void;
  onChangeBannerMode: (mode: HomepageBannerMode) => void;
  onChangeSlideBanners: (urls: string[]) => void;
  onChangeSlideInterval: (intervalMs: number) => void;
  onChangeVideoUrl: (url: string) => void;
  onChangeBannerUrl: (nextUrl: string) => void;
  onOpenMediaPicker: (target: MediaPickerTarget) => void;
  onValidationError: (message: string) => void;
}

export function StorefrontSections({
  draftSettings,
  savedSettings,
  onToggle,
  onChangeBannerMode,
  onChangeSlideBanners,
  onChangeSlideInterval,
  onChangeVideoUrl,
  onChangeBannerUrl,
  onOpenMediaPicker,
  onValidationError,
}: StorefrontSectionsProps) {
  return (
    <>
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-stone-200 pb-2">
          <div>
            <h2 className="text-base font-serif font-black text-stone-900">
              Trạng Thái Vận Hành Website
            </h2>
            <p className="text-xs text-stone-500">
              Kiểm soát trạng thái mở bán hoặc tạm đóng bảo trì toàn trang bán hàng
            </p>
          </div>
          <span
            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
              draftSettings.maintenanceMode
                ? "bg-rose-100 text-rose-800"
                : "bg-emerald-100 text-emerald-800"
            }`}
          >
            {draftSettings.maintenanceMode ? "Đang chọn Bảo trì" : "Đang hoạt động"}
          </span>
        </div>

        <div className="space-y-3">
          {SYSTEM_TOGGLES.map((item) => (
            <SettingToggleRow
              key={item.key}
              item={item}
              isVisible={draftSettings[item.key]}
              isChanged={draftSettings[item.key] !== savedSettings[item.key]}
              onToggle={onToggle}
            />
          ))}
        </div>
      </section>

      <section className="space-y-3 pt-2">
        <div className="flex items-center justify-between border-b border-stone-200 pb-2">
          <div>
            <h2 className="text-base font-serif font-black text-stone-900">HomePage setting</h2>
            <p className="text-xs text-stone-500">
              Banner chính và các thành phần hiển thị trực tiếp trên Trang chủ cửa hàng
            </p>
          </div>
          <span className="text-[11px] font-bold text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full">
            {HOMEPAGE_TOGGLES.filter((item) => draftSettings[item.key]).length}/
            {HOMEPAGE_TOGGLES.length} đang bật
          </span>
        </div>

        <BannerSettingsSection
          draftSettings={draftSettings}
          savedSettings={savedSettings}
          onChangeMode={onChangeBannerMode}
          onChangeSlideBanners={onChangeSlideBanners}
          onChangeSlideInterval={onChangeSlideInterval}
          onChangeVideoUrl={onChangeVideoUrl}
          onChangeClassicBannerUrl={onChangeBannerUrl}
          onOpenMediaPicker={onOpenMediaPicker}
          onValidationError={onValidationError}
        />

        <div className="space-y-3">
          {HOMEPAGE_TOGGLES.map((item) => (
            <SettingToggleRow
              key={item.key}
              item={item}
              isVisible={draftSettings[item.key]}
              isChanged={draftSettings[item.key] !== savedSettings[item.key]}
              onToggle={onToggle}
            />
          ))}
        </div>
      </section>

      <section className="space-y-3 pt-2">
        <div className="flex items-center justify-between border-b border-stone-200 pb-2">
          <div>
            <h2 className="text-base font-serif font-black text-stone-900">
              Header &amp; Navbar setting
            </h2>
            <p className="text-xs text-stone-500">
              Các thành phần trên thanh điều hướng xuất hiện ở đầu các trang bán hàng
            </p>
          </div>
          <span className="text-[11px] font-bold text-stone-700 bg-stone-200 px-2.5 py-0.5 rounded-full">
            {HEADER_TOGGLES.filter((item) => draftSettings[item.key]).length}/
            {HEADER_TOGGLES.length} đang bật
          </span>
        </div>

        <div className="space-y-3">
          {HEADER_TOGGLES.map((item) => (
            <SettingToggleRow
              key={item.key}
              item={item}
              isVisible={draftSettings[item.key]}
              isChanged={draftSettings[item.key] !== savedSettings[item.key]}
              onToggle={onToggle}
            />
          ))}
        </div>
      </section>
    </>
  );
}
