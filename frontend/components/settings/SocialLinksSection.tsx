"use client";

import React from "react";
import type { SiteSettings, SocialLinks } from "@/config/site-settings";
import { SOCIAL_FIELDS } from "./settings-ui.config";

interface SocialLinksSectionProps {
  draftSettings: SiteSettings;
  savedSettings: SiteSettings;
  onChangeSocialLink: (key: keyof SocialLinks, value: string) => void;
}

export function SocialLinksSection({
  draftSettings,
  savedSettings,
  onChangeSocialLink,
}: SocialLinksSectionProps) {
  const activeSocialCount = SOCIAL_FIELDS.filter(
    (field) => draftSettings.socialLinks[field.key].trim().length > 0
  ).length;
  const areSocialLinksChanged = SOCIAL_FIELDS.some(
    (field) => draftSettings.socialLinks[field.key] !== savedSettings.socialLinks[field.key]
  );

  return (
    <section className="space-y-3 pt-2">
      <div className="flex items-center justify-between border-b border-stone-200 pb-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-serif font-black text-stone-900">
              Social Links (Mạng Xã Hội)
            </h2>
            <code className="bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded font-mono text-[10px]">
              socialLinks
            </code>
            {areSocialLinksChanged && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                Chưa áp dụng
              </span>
            )}
          </div>
          <p className="text-xs text-stone-500">
            Cấu hình đường dẫn các kênh mạng xã hội hiển thị ở Footer website (để trống nếu muốn ẩn)
          </p>
        </div>
        <span className="text-[11px] font-bold text-stone-700 bg-stone-200 px-2.5 py-0.5 rounded-full">
          {activeSocialCount}/{SOCIAL_FIELDS.length} đã gắn
        </span>
      </div>

      <div
        className={`bg-white rounded-3xl p-6 border shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs ${
          areSocialLinksChanged ? "border-amber-400 ring-2 ring-amber-100" : "border-stone-200"
        }`}
      >
        {SOCIAL_FIELDS.map((field) => (
          <div key={field.key}>
            <label className="flex items-center gap-1.5 text-stone-700 font-bold mb-1">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-stone-900 text-amber-400 text-[9px] font-black">
                {field.badge}
              </span>
              <span>{field.label}</span>
            </label>
            <input
              type="url"
              value={draftSettings.socialLinks[field.key]}
              onChange={(e) => onChangeSocialLink(field.key, e.target.value)}
              placeholder={field.placeholder}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700"
            />
          </div>
        ))}
      </div>
    </section>
  );
}
