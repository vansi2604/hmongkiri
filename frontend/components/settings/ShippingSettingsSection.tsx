"use client";

import React from "react";
import {
  formatFreeShippingThresholdLabel,
  type SiteSettings,
} from "@/config/site-settings";
import { formatVND } from "@/lib/utils";

interface ShippingSettingsSectionProps {
  draftSettings: SiteSettings;
  savedSettings: SiteSettings;
  onToggleEnabled: (nextEnabled: boolean) => void;
  onChangeThreshold: (nextThreshold: number) => void;
}

const PRESET_THRESHOLDS = [0, 300000, 500000, 1000000];

export function ShippingSettingsSection({
  draftSettings,
  savedSettings,
  onToggleEnabled,
  onChangeThreshold,
}: ShippingSettingsSectionProps) {
  const isEnabledChanged =
    draftSettings.freeShippingEnabled !== savedSettings.freeShippingEnabled;
  const isThresholdChanged =
    draftSettings.freeShippingThreshold !== savedSettings.freeShippingThreshold;
  const hasChanges = isEnabledChanged || isThresholdChanged;

  const thresholdLabel = formatFreeShippingThresholdLabel(
    draftSettings.freeShippingThreshold
  );

  return (
    <section id="freeship" className="space-y-3 pt-2 scroll-mt-20">
      <div className="flex items-center justify-between border-b border-stone-200 pb-2">
        <div>
          <h2 className="text-base font-serif font-black text-stone-900">
            Cấu Hình Miễn Phí Vận Chuyển (Freeship)
          </h2>
          <p className="text-xs text-stone-500">
            Thiết lập ngưỡng giá trị đơn hàng được miễn phí vận chuyển và tự động đồng bộ hoặc ẩn
            toàn bộ quảng cáo Freeship trên website
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasChanges && (
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
              Chưa áp dụng
            </span>
          )}
          <span
            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
              draftSettings.freeShippingEnabled
                ? "bg-emerald-100 text-emerald-800"
                : "bg-stone-200 text-stone-700"
            }`}
          >
            {draftSettings.freeShippingEnabled ? "Đang bật quảng cáo" : "Đang tắt & ẩn"}
          </span>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-5 border border-stone-200/90 shadow-2xs space-y-4">
        {/* Toggle Bật/Tắt */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-100">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-lg">🚚</span>
              <span className="font-bold text-sm text-stone-900">
                Kích hoạt chính sách &amp; quảng cáo Miễn phí vận chuyển
              </span>
              {isEnabledChanged && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                  Đã thay đổi
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500">
              Khi tắt, toàn bộ banner thanh trên cùng, thẻ cam kết, voucher freeship và nhãn
              Freeship trên trang sản phẩm sẽ không còn hiển thị cho khách hàng.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={draftSettings.freeShippingEnabled}
            onClick={() => onToggleEnabled(!draftSettings.freeShippingEnabled)}
            className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              draftSettings.freeShippingEnabled ? "bg-emerald-600" : "bg-stone-300"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                draftSettings.freeShippingEnabled ? "translate-x-7" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Nhập số tiền ngưỡng tối thiểu */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="free-shipping-threshold"
                className="text-xs font-bold text-stone-800"
              >
                Số tiền đơn hàng tối thiểu để được miễn phí vận chuyển (VNĐ)
              </label>
              {isThresholdChanged && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                  Đã thay đổi
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                id="free-shipping-threshold"
                type="number"
                min={0}
                step={10000}
                value={draftSettings.freeShippingThreshold}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChangeThreshold(Number.isFinite(val) && val >= 0 ? Math.round(val) : 0);
                }}
                disabled={!draftSettings.freeShippingEnabled}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-stone-50 text-sm font-bold text-stone-900 focus:outline-none focus:border-amber-700 disabled:opacity-60"
              />
              <span className="text-xs font-bold text-stone-500 whitespace-nowrap">VNĐ</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] text-stone-500 font-medium">Chọn nhanh:</span>
              {PRESET_THRESHOLDS.map((preset) => {
                const isSelected = draftSettings.freeShippingThreshold === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={!draftSettings.freeShippingEnabled}
                    onClick={() => onChangeThreshold(preset)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                      isSelected
                        ? "border-amber-700 bg-amber-50 text-amber-900"
                        : "border-stone-200 bg-white hover:bg-stone-50 text-stone-700"
                    }`}
                  >
                    {preset === 0 ? "0₫ (Mọi đơn)" : formatVND(preset)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Khối xem trước hiển thị quảng cáo */}
          <div className="lg:col-span-5 p-4 rounded-xl border border-stone-200 bg-stone-50/80 space-y-2 text-xs">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
              Xem trước hiển thị quảng cáo
            </span>
            {draftSettings.freeShippingEnabled ? (
              <div className="space-y-1.5">
                <div className="p-2.5 rounded-lg bg-stone-900 text-amber-300 font-medium text-[11px]">
                  🚚 Miễn phí vận chuyển toàn quốc cho {thresholdLabel}
                </div>
                <p className="text-[11px] text-emerald-800 font-medium">
                  ✓ Cập nhật đồng thời trên Thanh tiện ích đầu trang, Trust Badges, Kho Voucher,
                  Trang sản phẩm, Chi tiết sản phẩm &amp; Giỏ hàng.
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium">
                🚫 Tính năng đang <strong>TẮT</strong>: Mọi quảng cáo, badge &amp; voucher miễn phí
                vận chuyển sẽ bị ẩn hoàn toàn khỏi giao diện khách hàng.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
