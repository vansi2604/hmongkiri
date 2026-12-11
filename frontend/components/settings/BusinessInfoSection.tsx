"use client";

import React from "react";
import type { SiteSettings } from "@/config/site-settings";
import { BUSINESS_FIELDS, type BusinessFieldConfig } from "./settings-ui.config";

interface BusinessInfoSectionProps {
  draftSettings: SiteSettings;
  savedSettings: SiteSettings;
  isApplying: boolean;
  isLoadingDb: boolean;
  onChangeField: (key: BusinessFieldConfig["key"], value: string) => void;
  onApply: () => void;
}

export function BusinessInfoSection({
  draftSettings,
  savedSettings,
  isApplying,
  isLoadingDb,
  onChangeField,
  onApply,
}: BusinessInfoSectionProps) {
  const isAnyBusinessChanged = BUSINESS_FIELDS.some(
    (field) => draftSettings[field.key] !== savedSettings[field.key]
  );

  return (
    <section className="space-y-3 pt-2">
      <div className="flex items-center justify-between border-b border-stone-200 pb-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-serif font-black text-stone-900">
              Thông Tin Thương Hiệu &amp; Thanh Toán
            </h2>
            {isAnyBusinessChanged && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                Chưa áp dụng
              </span>
            )}
          </div>
          <p className="text-xs text-stone-500">
            Cấu hình thông tin sàn Hmong.Mall và tài khoản ngân hàng nhận tiền cọc may đo
          </p>
        </div>
      </div>

      <div
        className={`bg-white rounded-3xl p-6 border shadow-xs space-y-4 text-xs ${
          isAnyBusinessChanged ? "border-amber-400 ring-2 ring-amber-100" : "border-stone-200"
        }`}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {BUSINESS_FIELDS.map((field) => {
            const isChanged = draftSettings[field.key] !== savedSettings[field.key];
            return (
              <div key={field.key} className={field.halfWidth ? "" : "sm:col-span-2"}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-stone-700 font-bold">{field.label}</label>
                  <div className="flex items-center gap-1.5">
                    <code className="bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded font-mono text-[10px]">
                      {field.key}
                    </code>
                    {isChanged && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                        Đã sửa
                      </span>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={draftSettings[field.key]}
                  placeholder={field.placeholder}
                  onChange={(e) => onChangeField(field.key, e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700"
                />
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-stone-500">
            Nhấn <strong>Apply Setting</strong> để ghi toàn bộ cấu hình vào bảng{" "}
            <code className="font-mono">site_settings</code> và làm mới website.
          </span>
          <button
            type="button"
            disabled={isApplying || isLoadingDb}
            onClick={onApply}
            className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold shadow-xs cursor-pointer disabled:opacity-60"
          >
            {isApplying ? "Đang Apply Setting..." : "Apply Setting"}
          </button>
        </div>
      </div>
    </section>
  );
}
