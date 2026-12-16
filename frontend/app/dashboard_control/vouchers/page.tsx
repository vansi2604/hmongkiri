"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { formatFreeShippingThresholdLabel } from "@/config/site-settings";
import { useSettings } from "@/contexts/settings-context";
import { formatVND } from "@/lib/utils";
import type { Voucher } from "@/types/product";

const BASE_VOUCHERS: Voucher[] = [
  {
    id: "v-01",
    code: "HMOOB50K",
    discountText: "GIẢM 50.000₫",
    minSpend: 499000,
    expiry: "HSD: 30/11/2026",
  },
  {
    id: "v-03",
    code: "HMOOB100K",
    discountText: "GIẢM 100.000₫",
    minSpend: 1200000,
    expiry: "HSD: 30/11/2026",
  },
  {
    id: "v-04",
    code: "TAILOR200K",
    discountText: "MAY ĐO GIẢM 200K",
    minSpend: 2500000,
    expiry: "HSD: Cuối tuần này",
  },
];

export default function DashboardVouchersPage() {
  const { settings } = useSettings();
  const [baseVouchers] = useState<Voucher[]>(BASE_VOUCHERS);

  const vouchers = useMemo(() => {
    if (!settings.freeShippingEnabled) {
      return baseVouchers;
    }
    const freeshipVoucher: Voucher = {
      id: "v-freeship",
      code:
        settings.freeShippingThreshold > 0
          ? `FREESHIP${Math.round(settings.freeShippingThreshold / 1000)}K`
          : "FREESHIP0D",
      discountText: "FREESHIP 0Đ",
      minSpend: settings.freeShippingThreshold,
      expiry: "Đồng bộ theo cấu hình hệ thống",
    };
    return [baseVouchers[0], freeshipVoucher, ...baseVouchers.slice(1)];
  }, [baseVouchers, settings.freeShippingEnabled, settings.freeShippingThreshold]);

  return (
    <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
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
            <span className="text-amber-900 font-bold">Mã Giảm Giá</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
            Quản Lý Mã Khuyến Mãi & Voucher
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Cấu hình mã giảm giá freeship toàn quốc, coupon flash sale và ưu đãi may đo theo mùa lễ hội.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/dashboard_control/settings#freeship"
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs"
          >
            🚚 Cấu hình Freeship
          </Link>
          <Link
            href="/dashboard_control"
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs"
          >
            ← Bảng Điều Khiển
          </Link>
        </div>
      </div>

      {/* Trạng thái chính sách Miễn phí vận chuyển hiện tại */}
      <div
        className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
          settings.freeShippingEnabled
            ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
            : "bg-stone-100 border-stone-200 text-stone-700"
        }`}
      >
        <div>
          <span className="font-bold">
            {settings.freeShippingEnabled
              ? `🚚 Chính sách Miễn phí vận chuyển đang BẬT (áp dụng cho ${formatFreeShippingThresholdLabel(settings.freeShippingThreshold)})`
              : "🚫 Chính sách Miễn phí vận chuyển đang TẮT — Toàn bộ quảng cáo Freeship đang ẩn trên website."}
          </span>
        </div>
        <Link
          href="/dashboard_control/settings#freeship"
          className="font-bold underline whitespace-nowrap hover:text-amber-800"
        >
          Thay đổi ngưỡng / Bật tắt →
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {vouchers.map((v) => (
          <div
            key={v.id}
            className="bg-white rounded-3xl p-5 border border-stone-200/90 shadow-xs space-y-3 relative overflow-hidden"
          >
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-mono font-bold text-xs uppercase tracking-wider">
                {v.code}
              </span>
              <span className="text-[10px] text-stone-400 font-semibold">{v.expiry}</span>
            </div>

            <div>
              <h3 className="font-serif font-black text-base text-stone-900">
                {v.discountText}
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                Áp dụng cho đơn hàng từ {formatVND(v.minSpend)}
              </p>
            </div>

            <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
              <span className="text-emerald-700 font-bold">● Đang mở áp dụng</span>
              <button
                type="button"
                onClick={() => alert(`Chỉnh sửa voucher ${v.code}`)}
                className="text-stone-400 hover:text-stone-900 font-semibold"
              >
                Cấu hình
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
