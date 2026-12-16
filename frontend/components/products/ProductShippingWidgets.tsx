"use client";

import React from "react";
import {
  formatFreeShippingShortLabel,
  formatFreeShippingThresholdLabel,
} from "@/config/site-settings";
import { useSettings } from "@/contexts/settings-context";

export function FreeshipHeaderBadge() {
  const { settings, isLoaded } = useSettings();
  if (!isLoaded || !settings.freeShippingEnabled) {
    return null;
  }

  return (
    <div className="flex items-center gap-2 self-start md:self-auto text-xs">
      <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
        🚚 100% Freeship {formatFreeShippingShortLabel(settings.freeShippingThreshold)}
      </span>
    </div>
  );
}

export function ProductFreeshipVoucherChip() {
  const { settings, isLoaded } = useSettings();
  if (!isLoaded || !settings.freeShippingEnabled) {
    return null;
  }

  return (
    <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded text-xs font-semibold">
      🚚 Freeship Xtra
    </span>
  );
}

export function ProductShippingBlock({ location }: { location?: string | null }) {
  const { settings, isLoaded } = useSettings();
  const showFreeship = isLoaded && settings.freeShippingEnabled;

  return (
    <div className="flex items-start gap-4 text-xs py-2 border-t border-stone-100">
      <span className="text-stone-500 font-medium w-24 flex-shrink-0">Vận Chuyển:</span>
      <div className="space-y-1">
        {showFreeship ? (
          <div className="flex items-center gap-2 text-stone-800 font-semibold flex-wrap">
            <span>🚚 Miễn phí vận chuyển</span>
            <span className="text-[11px] font-normal text-stone-500">
              cho {formatFreeShippingThresholdLabel(settings.freeShippingThreshold)}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-stone-800 font-semibold">
            <span>📦 Giao hàng toàn quốc</span>
            <span className="text-[11px] font-normal text-stone-500">
              theo biểu phí đơn vị vận chuyển
            </span>
          </div>
        )}
        <p className="text-stone-500 text-[11px]">
          Gửi từ: <strong className="text-stone-700">{location || "Sa Pa, Lào Cai"}</strong> | Nhận
          hàng sau 2-3 ngày
        </p>
      </div>
    </div>
  );
}

export function ProductGuaranteesStrip() {
  const { settings, isLoaded } = useSettings();
  const showFreeship = isLoaded && settings.freeShippingEnabled;

  return (
    <div
      className={`grid ${
        showFreeship ? "grid-cols-3" : "grid-cols-2"
      } gap-2 pt-3 text-[11px] text-stone-600 text-center bg-stone-50 p-2.5 rounded-xl`}
    >
      <div>🛡️ 7 Ngày Trả Hàng</div>
      <div>✦ 100% Thủ Công Bản Địa</div>
      {showFreeship && <div>🚚 Freeship Xtra</div>}
    </div>
  );
}
