"use client";

import React from "react";
import type { SectionToggleConfig } from "./settings-ui.config";

interface SettingToggleRowProps {
  item: SectionToggleConfig;
  isVisible: boolean;
  isChanged: boolean;
  onToggle: (item: SectionToggleConfig) => void;
}

export function SettingToggleRow({
  item,
  isVisible,
  isChanged,
  onToggle,
}: SettingToggleRowProps) {
  const activeColor = item.dangerWhenOn ? "bg-rose-600" : "bg-amber-600";
  const activeBadge = item.dangerWhenOn
    ? "bg-rose-50 text-rose-700 border-rose-200"
    : "bg-emerald-50 text-emerald-700 border-emerald-200";

  return (
    <div
      className={`bg-white rounded-2xl p-5 border shadow-xs transition-all flex items-center justify-between gap-4 ${
        isChanged
          ? "border-amber-400 ring-2 ring-amber-100"
          : isVisible
            ? "border-stone-200"
            : "border-stone-200/70 bg-stone-50/70"
      }`}
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-xl shrink-0">
          {item.icon}
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-stone-900">{item.title}</h3>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                isVisible ? activeBadge : "bg-stone-100 text-stone-500 border-stone-200"
              }`}
            >
              <span>{isVisible ? "●" : "○"}</span>
              <span>
                {item.dangerWhenOn
                  ? isVisible
                    ? "Đang bảo trì"
                    : "Đang hoạt động"
                  : isVisible
                    ? "Đang hiện"
                    : "Đang ẩn"}
              </span>
            </span>
            {isChanged && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                Chưa áp dụng
              </span>
            )}
          </div>

          <p className="text-xs text-stone-600 leading-relaxed">{item.description}</p>

          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-stone-400">
            <span>{item.location}</span>
            <span>•</span>
            <code className="bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded font-mono">
              {item.key}
            </code>
          </div>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={isVisible}
        aria-label={`Bật tắt ${item.title}`}
        onClick={() => onToggle(item)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
          isVisible ? activeColor : "bg-stone-300"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
            isVisible ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}
