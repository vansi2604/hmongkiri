"use client";

import React from "react";
import Image from "next/image";
import {
  DEFAULT_SITE_SETTINGS,
  resolveSiteImageUrl,
  type SiteSettings,
} from "@/config/site-settings";
import { ImageSettingField } from "./ImageSettingField";
import type { MediaPickerTarget } from "./settings-ui.config";

interface BrandingSectionProps {
  draftSettings: SiteSettings;
  savedSettings: SiteSettings;
  onChangeField: <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => void;
  onOpenMediaPicker: (target: MediaPickerTarget) => void;
}

export function BrandingSection({
  draftSettings,
  savedSettings,
  onChangeField,
  onOpenMediaPicker,
}: BrandingSectionProps) {
  const isWebsiteNameChanged = draftSettings.websiteName !== savedSettings.websiteName;

  return (
    <section className="space-y-3 pt-2">
      <div className="flex items-center justify-between border-b border-stone-200 pb-2">
        <div>
          <h2 className="text-base font-serif font-black text-stone-900">
            Website Name, Logo &amp; Favicon
          </h2>
          <p className="text-xs text-stone-500">
            Tên website hiển thị trên tab trình duyệt, ảnh Logo và biểu tượng Favicon (hỗ trợ dán link trực tiếp hoặc chọn từ Media)
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-100 border border-stone-200 text-xs">
          <Image
            src={resolveSiteImageUrl(draftSettings.faviconUrl, DEFAULT_SITE_SETTINGS.faviconUrl)}
            alt="Tab Preview"
            width={16}
            height={16}
            unoptimized
            className="w-4 h-4 rounded-xs object-cover"
          />
          <span className="font-semibold text-stone-700 max-w-36 truncate">
            {draftSettings.websiteName.trim() || DEFAULT_SITE_SETTINGS.websiteName}
          </span>
        </div>
      </div>

      <div
        className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all space-y-2 ${
          isWebsiteNameChanged ? "border-amber-400 ring-2 ring-amber-100" : "border-stone-200"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor="websiteNameInput" className="text-sm font-bold text-stone-900">
              Website Name
            </label>
            <code className="bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded font-mono text-[10px]">
              websiteName
            </code>
            {isWebsiteNameChanged && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                Chưa áp dụng
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onChangeField("websiteName", DEFAULT_SITE_SETTINGS.websiteName)}
            className="px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600 text-xs font-semibold cursor-pointer"
          >
            ↺ Mặc định
          </button>
        </div>
        <input
          id="websiteNameInput"
          type="text"
          value={draftSettings.websiteName}
          onChange={(e) => onChangeField("websiteName", e.target.value)}
          placeholder="Ví dụ: HMONG.MALL"
          className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:border-amber-700"
        />
        <p className="text-[11px] text-stone-500">
          Hiển thị trên thanh tiêu đề trình duyệt, logo đầu trang và chân trang website.
        </p>
      </div>

      <ImageSettingField
        settingKey="logoUrl"
        title="Logo Website"
        description="Ảnh đại diện thương hiệu hiển thị trên Navbar, Footer và các trang Đăng nhập / Quản trị."
        value={draftSettings.logoUrl}
        defaultValue={DEFAULT_SITE_SETTINGS.logoUrl}
        isChanged={draftSettings.logoUrl !== savedSettings.logoUrl}
        previewVariant="square"
        onChange={(nextUrl) => onChangeField("logoUrl", nextUrl)}
        onOpenMediaPicker={() => onOpenMediaPicker("logoUrl")}
      />

      <ImageSettingField
        settingKey="faviconUrl"
        title="Logo Favicon"
        description="Biểu tượng nhỏ (favicon) hiển thị trên tab trình duyệt và bookmark."
        value={draftSettings.faviconUrl}
        defaultValue={DEFAULT_SITE_SETTINGS.faviconUrl}
        isChanged={draftSettings.faviconUrl !== savedSettings.faviconUrl}
        previewVariant="square"
        onChange={(nextUrl) => onChangeField("faviconUrl", nextUrl)}
        onOpenMediaPicker={() => onOpenMediaPicker("faviconUrl")}
        extraAction={{
          label: "Dùng ảnh Logo",
          onClick: () => onChangeField("faviconUrl", draftSettings.logoUrl),
        }}
      />
    </section>
  );
}
