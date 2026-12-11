"use client";

import React from "react";
import type { SettingsNotice } from "@/hooks/use-site-settings-form";
import { VISIBILITY_TOGGLES } from "./settings-ui.config";

interface SettingsToolbarProps {
  enabledCount: number;
  hasUnsavedChanges: boolean;
  lastSyncedAt: string | null;
  isLoadingDb: boolean;
  isApplying: boolean;
  notice: SettingsNotice | null;
  onReload: () => void;
  onDiscard: () => void;
  onApply: () => void;
  onSetAllVisibility: (visible: boolean) => void;
  onResetDefaults: () => void;
}

export function SettingsToolbar({
  enabledCount,
  hasUnsavedChanges,
  lastSyncedAt,
  isLoadingDb,
  isApplying,
  notice,
  onReload,
  onDiscard,
  onApply,
  onSetAllVisibility,
  onResetDefaults,
}: SettingsToolbarProps) {
  return (
    <>
      <div className="sticky top-18 z-30 bg-white/95 backdrop-blur-sm rounded-2xl p-4 border border-stone-200 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-bold">
            Hiển thị {enabledCount}/{VISIBILITY_TOGGLES.length} mục
          </span>
          {hasUnsavedChanges ? (
            <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-300 font-bold">
              ● Có thay đổi chưa áp dụng
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
              ✓ Đã đồng bộ DB
            </span>
          )}
          {lastSyncedAt && (
            <span className="text-[11px] text-stone-400">
              Cập nhật lúc {new Date(lastSyncedAt).toLocaleTimeString("vi-VN")}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoadingDb || isApplying}
            onClick={onReload}
            className="px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 font-semibold cursor-pointer transition-colors disabled:opacity-50"
          >
            {isLoadingDb ? "Đang tải..." : "↻ Tải lại từ DB"}
          </button>
          {hasUnsavedChanges && (
            <button
              type="button"
              disabled={isApplying}
              onClick={onDiscard}
              className="px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 font-semibold cursor-pointer transition-colors disabled:opacity-50"
            >
              Hủy thay đổi
            </button>
          )}
          <button
            type="button"
            disabled={isApplying || isLoadingDb}
            onClick={onApply}
            className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-extrabold shadow-xs cursor-pointer transition-colors disabled:opacity-60"
          >
            {isApplying ? "Đang Apply Setting..." : "✓ Apply Setting"}
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : notice.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-800"
                : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="text-stone-600 font-medium">
          Thao tác nhanh trên bản nháp giao diện:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSetAllVisibility(true)}
            className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold cursor-pointer transition-colors"
          >
            Bật tất cả
          </button>
          <button
            type="button"
            onClick={() => onSetAllVisibility(false)}
            className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 font-semibold cursor-pointer transition-colors"
          >
            Ẩn tất cả
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-stone-50 text-stone-700 border border-stone-300 font-semibold cursor-pointer transition-colors"
          >
            Khôi phục mặc định
          </button>
        </div>
      </div>
    </>
  );
}
