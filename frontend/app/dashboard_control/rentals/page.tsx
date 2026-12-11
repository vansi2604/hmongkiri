"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { rentalService } from "@/services/rental.service";
import { getErrorMessage } from "@/lib/errors";
import { formatVND } from "@/lib/utils";
import type { RentalBookingResponse, RentalStatus } from "@/types/rental";

const RENTAL_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Chờ duyệt lịch", cls: "bg-amber-100 text-amber-900 border-amber-300" },
  CONFIRMED: { label: "Đã duyệt giữ đồ", cls: "bg-blue-100 text-blue-900 border-blue-300" },
  ACTIVE: { label: "Đang thuê", cls: "bg-purple-100 text-purple-900 border-purple-300" },
  RETURNED: { label: "Đã trả đồ", cls: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  CANCELLED: { label: "Đã hủy", cls: "bg-stone-200 text-stone-700 border-stone-300" },
};

export default function DashboardRentalsPage() {
  const { isAuthenticated, isLoading: isAuthLoading, isStaffOrAdmin } = useAuth();
  const [rentals, setRentals] = useState<RentalBookingResponse[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchRentals = useCallback(async () => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await rentalService.getMyRentals({ limit: 100 });
      setRentals(data);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể tải danh sách lịch thuê."));
    } finally {
      setIsLoading(false);
    }
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchRentals();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRentals]);

  const handleUpdateStatus = async (
    booking: RentalBookingResponse,
    nextStatus: RentalStatus
  ) => {
    setBusyId(booking.id);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const depositStatus =
        nextStatus === "CONFIRMED" && booking.deposit_amount > 0
          ? "DEPOSITED"
          : nextStatus === "RETURNED" || nextStatus === "CANCELLED"
            ? booking.deposit_status === "DEPOSITED"
              ? "REFUNDED"
              : booking.deposit_status
            : undefined;
      const updated = await rentalService.updateRentalStatus(booking.id, {
        status: nextStatus,
        ...(depositStatus ? { deposit_status: depositStatus } : {}),
      });
      setRentals((prev) => prev.map((r) => (r.id === booking.id ? updated : r)));
      setFeedback(`Đã cập nhật lịch thuê ${booking.booking_code} → ${nextStatus}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể cập nhật trạng thái lịch thuê."));
    } finally {
      setBusyId(null);
    }
  };

  if (isAuthLoading) {
    return (
      <main className="container mx-auto px-4 py-16 text-center text-sm text-stone-500">
        Đang kiểm tra quyền truy cập...
      </main>
    );
  }

  if (!isAuthenticated || !isStaffOrAdmin) {
    return (
      <main className="container mx-auto px-4 py-16 max-w-lg text-center">
        <div className="bg-white rounded-3xl p-8 border border-stone-200 space-y-3">
          <h1 className="text-lg font-serif font-black text-stone-900">
            Yêu cầu quyền Staff / Admin
          </h1>
          <Link href="/" className="text-xs text-amber-800 underline">
            Về trang chủ
          </Link>
        </div>
      </main>
    );
  }

  const filtered = rentals.filter((r) =>
    filterStatus === "ALL" ? true : r.status === filterStatus
  );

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
            <span className="text-amber-900 font-bold">Cho Thuê Trang Phục</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
            Quản Lý Lịch Cho Thuê Trang Phục (Rentals)
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Duyệt lịch giữ đồ (tự động trừ tồn kho khả dụng mua đứt), bàn giao và hoàn cọc trả đồ.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchRentals}
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs cursor-pointer"
          >
            🔄 Làm mới
          </button>
          <Link
            href="/dashboard_control"
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs"
          >
            ← Bảng Điều Khiển
          </Link>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          ✓ {feedback}
        </div>
      )}
      {errorMessage && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          ⚠️ {errorMessage}
        </div>
      )}

      <div className="bg-white rounded-2xl p-2 border border-stone-200/90 shadow-xs flex items-center gap-2 overflow-x-auto">
        {[
          { key: "ALL", label: "Tất cả" },
          { key: "PENDING", label: "Chờ duyệt" },
          { key: "CONFIRMED", label: "Đã duyệt giữ đồ" },
          { key: "ACTIVE", label: "Đang thuê" },
          { key: "RETURNED", label: "Đã trả đồ" },
          { key: "CANCELLED", label: "Đã hủy" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterStatus(tab.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
              filterStatus === tab.key
                ? "bg-stone-900 text-white"
                : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-3xl border border-stone-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px] tracking-wider font-bold">
                <th className="py-3 px-4">Mã Đặt Thuê</th>
                <th className="py-3 px-4">Khách Hàng</th>
                <th className="py-3 px-4">Sản Phẩm</th>
                <th className="py-3 px-4">Thời Gian Thuê</th>
                <th className="py-3 px-4">Tiền Thuê &amp; Cọc</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-stone-400">
                    Đang tải danh sách lịch thuê...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-stone-400">
                    Chưa có lịch thuê nào trong mục này.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const badge = RENTAL_BADGE[r.status] || {
                    label: r.status,
                    cls: "bg-stone-100 text-stone-800 border-stone-300",
                  };
                  const isBusy = busyId === r.id;

                  return (
                    <tr key={r.id} className="hover:bg-amber-50/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-stone-900">
                        {r.booking_code}
                      </td>
                      <td className="py-3.5 px-4">
                        <strong className="block text-stone-900">{r.customer_name}</strong>
                        <span className="text-stone-400 text-[11px]">{r.customer_phone}</span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-stone-800">
                        Sản phẩm #{r.product_id}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="block font-semibold text-stone-900">
                          {r.start_date} → {r.end_date}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-stone-900 block">
                          {formatVND(r.total_price)}
                        </span>
                        <span className="text-[10px] text-stone-500">
                          Cọc: {formatVND(r.deposit_amount)} ({r.deposit_status})
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {r.status === "PENDING" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateStatus(r, "CONFIRMED")}
                            className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            ✓ Duyệt giữ đồ
                          </button>
                        )}
                        {r.status === "CONFIRMED" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateStatus(r, "ACTIVE")}
                            className="px-2.5 py-1 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            👘 Giao khách thuê
                          </button>
                        )}
                        {r.status === "ACTIVE" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateStatus(r, "RETURNED")}
                            className="px-2.5 py-1 bg-stone-900 hover:bg-amber-800 text-white rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            ✓ Đã trả đồ
                          </button>
                        )}
                        {r.status !== "RETURNED" && r.status !== "CANCELLED" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateStatus(r, "CANCELLED")}
                            className="px-2.5 py-1 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            Hủy
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
