"use client";

import React, { useState } from "react";
import Image from "next/image";
import { resolveSiteImageUrl, type ImageSettingKey } from "@/config/site-settings";

interface ImageSettingFieldProps {
  settingKey: ImageSettingKey;
  title: string;
  description: string;
  value: string;
  defaultValue: string;
  isChanged: boolean;
  previewVariant: "square" | "banner";
  placeholder?: string;
  onChange: (nextUrl: string) => void;
  onOpenMediaPicker: () => void;
  extraAction?: {
    label: string;
    onClick: () => void;
  };
}

export function ImageSettingField({
  settingKey,
  title,
  description,
  value,
  defaultValue,
  isChanged,
  previewVariant,
  placeholder = "Dán link ảnh trực tiếp (https://...) hoặc bấm Chọn từ Media",
  onChange,
  onOpenMediaPicker,
  extraAction,
}: ImageSettingFieldProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = resolveSiteImageUrl(value, defaultValue);
  const hasLoadError = Boolean(resolvedSrc) && failedSrc === resolvedSrc;

  const previewWrapperClass =
    previewVariant === "square"
      ? "relative w-20 h-20 rounded-2xl border border-stone-200 bg-stone-100 overflow-hidden shrink-0 flex items-center justify-center"
      : "relative w-full sm:w-56 h-28 rounded-2xl border border-stone-200 bg-stone-100 overflow-hidden shrink-0 flex items-center justify-center";

  return (
    <div
      className={`rounded-2xl p-4 sm:p-5 border bg-white transition-all space-y-3 ${
        isChanged ? "border-amber-400 ring-2 ring-amber-100" : "border-stone-200"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-stone-900">{title}</h3>
            <code className="bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded font-mono text-[10px]">
              {settingKey}
            </code>
            {isChanged && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                Chưa áp dụng
              </span>
            )}
          </div>
          <p className="text-xs text-stone-500">{description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMediaPicker}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            🖼️ Chọn từ Media
          </button>
          {extraAction && (
            <button
              type="button"
              onClick={extraAction.onClick}
              className="px-2.5 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              {extraAction.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => onChange(defaultValue)}
            className="px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600 text-xs font-semibold transition-colors cursor-pointer"
          >
            ↺ Mặc định
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-start">
        <div className={previewWrapperClass}>
          {resolvedSrc && !hasLoadError ? (
            <Image
              src={resolvedSrc}
              alt={title}
              fill
              unoptimized
              sizes={previewVariant === "square" ? "80px" : "224px"}
              onError={() => setFailedSrc(resolvedSrc)}
              className="object-cover"
            />
          ) : (
            <span className="text-[11px] text-stone-400 text-center px-2">
              {hasLoadError
                ? previewVariant === "square"
                  ? "Lỗi ảnh"
                  : "Không tải được ảnh banner"
                : previewVariant === "square"
                  ? "Chưa có ảnh"
                  : "Chưa có ảnh banner"}
            </span>
          )}
        </div>

        <div className="flex-1 w-full space-y-1.5">
          <label className="block text-[11px] font-semibold text-stone-600">
            Đường dẫn ảnh (URL trực tiếp hoặc đường dẫn từ Media)
          </label>
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs font-mono text-stone-800 focus:outline-none focus:border-amber-700"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
            <span className="truncate max-w-full">
              Đang hiển thị:{" "}
              <code className="text-stone-600">{resolvedSrc || "(Mặc định)"}</code>
            </span>
            {hasLoadError && (
              <span className="text-rose-600 font-semibold">
                ⚠️ Đường dẫn ảnh không tải được, vui lòng kiểm tra lại URL.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
