"use client";

import React, { useCallback, useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { orderService } from "@/services/order.service";
import { rentalService } from "@/services/rental.service";
import { tailorService } from "@/services/tailor.service";
import { getErrorMessage } from "@/lib/errors";
import { formatVND } from "@/lib/utils";
import type { OrderResponse } from "@/types/order";
import type { RentalBookingResponse } from "@/types/rental";
import type { TailorOrderResponse } from "@/types/tailor";

const TAILOR_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING_PAYMENT: {
    label: "Chờ thanh toán trước",
    cls: "bg-amber-100 text-amber-900 border-amber-300",
  },
  PENDING_CONFIRMATION: {
    label: "Chờ xác nhận",
    cls: "bg-amber-100 text-amber-900 border-amber-300",
  },
  PAID: {
    label: "Đã thanh toán — Chờ may",
    cls: "bg-sky-100 text-sky-900 border-sky-300",
  },
  MEASURING: {
    label: "Đang rập số đo",
    cls: "bg-indigo-100 text-indigo-900 border-indigo-300",
  },
  IN_PROGRESS: {
    label: "Đang may tại xưởng",
    cls: "bg-purple-100 text-purple-900 border-purple-300",
  },
  READY: {
    label: "Đã may xong — Chờ giao",
    cls: "bg-emerald-100 text-emerald-900 border-emerald-300",
  },
  SHIPPING: {
    label: "Đang giao hàng",
    cls: "bg-blue-100 text-blue-900 border-blue-300",
  },
  DELIVERED: {
    label: "Đã giao hoàn tất",
    cls: "bg-emerald-100 text-emerald-900 border-emerald-300",
  },
  CANCELLED: {
    label: "Đã hủy",
    cls: "bg-stone-200 text-stone-700 border-stone-300",
  },
};

const RENTAL_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Chờ duyệt lịch", cls: "bg-amber-100 text-amber-900 border-amber-300" },
  CONFIRMED: { label: "Đã xác nhận & giữ đồ", cls: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  ACTIVE: { label: "Đang thuê", cls: "bg-purple-100 text-purple-900 border-purple-300" },
  RETURNED: { label: "Đã trả đồ", cls: "bg-stone-100 text-stone-800 border-stone-300" },
  CANCELLED: { label: "Đã hủy", cls: "bg-rose-100 text-rose-800 border-rose-200" },
};

const ORDER_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Chờ xác nhận", cls: "bg-amber-100 text-amber-900 border-amber-300" },
  CONFIRMED: { label: "Đã xác nhận", cls: "bg-sky-100 text-sky-900 border-sky-300" },
  PROCESSING: { label: "Đang đóng gói", cls: "bg-purple-100 text-purple-900 border-purple-300" },
  SHIPPED: { label: "Đang giao hàng", cls: "bg-blue-100 text-blue-900 border-blue-300" },
  COMPLETED: { label: "Hoàn tất", cls: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  CANCELLED: { label: "Đã hủy", cls: "bg-rose-100 text-rose-800 border-rose-200" },
};

function OrdersContent() {
  const searchParams = useSearchParams();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const initialTab = searchParams.get("tab") || "tailors";
  const [activeTab, setActiveTab] = useState<string>(initialTab);

  const [tailorOrders, setTailorOrders] = useState<TailorOrderResponse[]>([]);
  const [rentalOrders, setRentalOrders] = useState<RentalBookingResponse[]>([]);
  const [shoppingOrders, setShoppingOrders] = useState<OrderResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Payment note input per tailor order
  const [paymentNotes, setPaymentNotes] = useState<Record<number, string>>({});

  const fetchAllOrders = useCallback(async () => {
    if (isAuthLoading) return;
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [tailorsRes, rentalsRes, buyRes] = await Promise.all([
        tailorService.getMyTailorOrders({ limit: 50 }),
        rentalService.getMyRentals({ limit: 50 }),
        orderService.getMyOrders({ order_type: "BUY", limit: 50 }),
      ]);
      setTailorOrders(tailorsRes);
      setRentalOrders(rentalsRes);
      setShoppingOrders(buyRes);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể tải danh sách đơn hàng của bạn."));
    } finally {
      setIsLoading(false);
    }
  }, [isAuthLoading, isAuthenticated]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchAllOrders();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchAllOrders]);

  const handleSubmitTailorPayment = async (order: TailorOrderResponse) => {
    const key = `pay-tailor-${order.id}`;
    setBusyKey(key);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const updated = await tailorService.submitTailorPayment(order.id, {
        payment_note:
          (paymentNotes[order.id] || "").trim() || `CK don may ${order.order_code}`,
      });
      setTailorOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setFeedback(`Đã gửi xác nhận thanh toán trước cho đơn ${order.order_code}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể gửi xác nhận thanh toán."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelTailor = async (order: TailorOrderResponse) => {
    const key = `cancel-tailor-${order.id}`;
    setBusyKey(key);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const updated = await tailorService.cancelTailorOrder(order.id);
      setTailorOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setFeedback(`Đã hủy đơn may đo ${order.order_code}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể hủy đơn may đo."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelRental = async (booking: RentalBookingResponse) => {
    const key = `cancel-rent-${booking.id}`;
    setBusyKey(key);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const updated = await rentalService.cancelBooking(booking.id);
      setRentalOrders((prev) => prev.map((r) => (r.id === booking.id ? updated : r)));
      setFeedback(`Đã hủy lịch thuê ${booking.booking_code}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể hủy lịch thuê."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelBuyOrder = async (order: OrderResponse) => {
    const key = `cancel-buy-${order.id}`;
    setBusyKey(key);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const updated = await orderService.cancelOrder(order.id);
      setShoppingOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setFeedback(`Đã hủy đơn hàng ${order.order_code}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể hủy đơn hàng."));
    } finally {
      setBusyKey(null);
    }
  };

  if (isAuthLoading || isLoading) {
    return (
      <div className="py-12 text-center text-xs text-stone-500">
        Đang tải danh sách đơn hàng từ hệ thống...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="bg-white rounded-3xl p-8 sm:p-12 border border-stone-200 text-center space-y-4">
        <span className="text-4xl block">🔐</span>
        <h2 className="text-lg font-serif font-black text-stone-900">
          Đăng nhập để xem lịch sử đơn hàng của bạn
        </h2>
        <p className="text-xs text-stone-500 max-w-md mx-auto">
          Nếu bạn đặt hàng với tư cách khách vãng lai, bạn vẫn có thể theo dõi đơn hàng bằng mã đơn
          tại trang Tra cứu.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/login"
            className="px-6 py-2.5 rounded-xl bg-stone-900 hover:bg-amber-800 text-white text-xs font-bold"
          >
            Đăng Nhập Ngay
          </Link>
          <Link
            href="/tracking"
            className="px-5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold"
          >
            🔍 Tra Cứu Theo Mã Đơn
          </Link>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: "tailors", label: "✂️ Đơn May Đo", count: tailorOrders.length },
    { id: "rentals", label: "👘 Lịch Thuê Trang Phục", count: rentalOrders.length },
    { id: "buy", label: "📦 Đơn Hàng Mua Sắm", count: shoppingOrders.length },
  ];

  return (
    <div className="space-y-6">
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

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-stone-200 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
                isActive
                  ? "bg-amber-800 text-white shadow-xs"
                  : "bg-white text-stone-600 hover:text-stone-900 hover:bg-stone-50"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  isActive ? "bg-white text-amber-900 font-extrabold" : "bg-stone-200 text-stone-700"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab: Đơn May Đo */}
      {activeTab === "tailors" && (
        <div className="space-y-4">
          {tailorOrders.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 border border-stone-200 text-center text-xs text-stone-500">
              Bạn chưa có đơn may đo nào.
            </div>
          ) : (
            tailorOrders.map((order) => {
              const badge = TAILOR_STATUS_BADGE[order.status] || {
                label: order.status,
                cls: "bg-stone-100 text-stone-800 border-stone-300",
              };
              const amount = Number(order.total_amount || order.estimated_price || 0);
              const canSubmitPay =
                amount > 0 &&
                order.payment_status === "UNPAID" &&
                order.status !== "CANCELLED";
              const canCancel = ["PENDING_PAYMENT", "PENDING_CONFIRMATION", "PAID"].includes(
                order.status
              );

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200 shadow-xs space-y-4 hover:border-amber-400 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-amber-900">
                        #{order.order_code}
                      </span>
                      <span className="text-[11px] text-stone-400">
                        • {new Date(order.created_at).toLocaleDateString("vi-VN")}
                      </span>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border self-start sm:self-auto ${badge.cls}`}
                    >
                      ● {badge.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-7 space-y-1.5">
                      <h3 className="font-serif font-black text-stone-900 text-sm sm:text-base">
                        {order.product_name || order.design_code}
                      </h3>
                      <p className="text-xs text-stone-500 font-mono">
                        Cao {order.measurements?.height ?? "-"}cm • Nặng{" "}
                        {order.measurements?.weight ?? "-"}kg • Ngực{" "}
                        {order.measurements?.bust ?? "-"} • Eo{" "}
                        {order.measurements?.waist ?? "-"} • Mông{" "}
                        {order.measurements?.hips ?? "-"}
                      </p>
                      {order.customer_address && (
                        <p className="text-xs text-stone-500">
                          📍 Giao tới: {order.customer_address}
                        </p>
                      )}
                      {(order.shipping_carrier || order.tracking_code) && (
                        <p className="text-xs text-blue-800 font-semibold">
                          🚚 {order.shipping_carrier || "ĐVVC"}
                          {order.tracking_code ? ` • Mã vận đơn: ${order.tracking_code}` : ""}
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-5 flex flex-col md:items-end justify-center space-y-1.5 border-t md:border-t-0 pt-3 md:pt-0 border-stone-100">
                      <div className="text-xs text-stone-500">
                        Giá trang phục:{" "}
                        <strong className="text-rose-700 text-sm">
                          {amount > 0 ? formatVND(amount) : "Chờ nhân viên báo giá"}
                        </strong>
                      </div>
                      <div className="text-xs font-semibold text-stone-700">
                        Thanh toán ({order.payment_method}):{" "}
                        <span
                          className={
                            order.payment_status === "PAID"
                              ? "text-emerald-700"
                              : "text-amber-800"
                          }
                        >
                          {order.payment_status}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <Link
                          href={`/tracking?code=${encodeURIComponent(order.order_code)}`}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-stone-900 hover:bg-amber-800 text-white rounded-xl text-xs font-bold transition-colors"
                        >
                          🔍 Xem Tiến Độ
                        </Link>
                        {canCancel && (
                          <button
                            type="button"
                            disabled={busyKey === `cancel-tailor-${order.id}`}
                            onClick={() => handleCancelTailor(order)}
                            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Hủy đơn
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {canSubmitPay && (
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 text-xs">
                      <input
                        type="text"
                        placeholder={`Nhập mã GD chuyển khoản cho ${order.order_code}...`}
                        value={paymentNotes[order.id] || ""}
                        onChange={(e) =>
                          setPaymentNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        className="flex-1 px-3 py-2 rounded-xl border border-amber-300 bg-white"
                      />
                      <button
                        type="button"
                        disabled={busyKey === `pay-tailor-${order.id}`}
                        onClick={() => handleSubmitTailorPayment(order)}
                        className="px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        💳 Tôi Đã Thanh Toán Trước ({formatVND(amount)})
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}

          <div className="text-center pt-4">
            <Link
              href="/tailors"
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full border border-amber-800 text-amber-900 hover:bg-amber-50 text-xs font-bold transition-colors"
            >
              <span>+ Đặt May Đơn Mới</span>
            </Link>
          </div>
        </div>
      )}

      {/* Tab: Thuê Đồ */}
      {activeTab === "rentals" && (
        <div className="space-y-4">
          {rentalOrders.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 border border-stone-200 text-center text-xs text-stone-500">
              Bạn chưa có lịch thuê trang phục nào.
            </div>
          ) : (
            rentalOrders.map((booking) => {
              const badge = RENTAL_STATUS_BADGE[booking.status] || {
                label: booking.status,
                cls: "bg-stone-100 text-stone-800 border-stone-300",
              };
              const canCancel = booking.status === "PENDING";

              return (
                <div
                  key={booking.id}
                  className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200 shadow-xs space-y-4 hover:border-emerald-400 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-emerald-900">
                        #{booking.booking_code}
                      </span>
                      <span className="text-[11px] text-stone-400">
                        • {new Date(booking.created_at).toLocaleDateString("vi-VN")}
                      </span>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border self-start sm:self-auto ${badge.cls}`}
                    >
                      ● {badge.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-8 space-y-1.5">
                      <h3 className="font-serif font-black text-stone-900 text-sm sm:text-base">
                        Trang phục thuê #{booking.product_id}
                      </h3>
                      <p className="text-xs text-stone-600 font-medium">
                        🗓️ Thời gian: {booking.start_date} → {booking.end_date}
                      </p>
                      {booking.staff_notes && (
                        <p className="text-xs text-stone-500">📝 {booking.staff_notes}</p>
                      )}
                    </div>

                    <div className="md:col-span-4 flex flex-col md:items-end justify-center space-y-1.5 border-t md:border-t-0 pt-3 md:pt-0 border-stone-100">
                      <div className="text-xs text-stone-500">
                        Tiền thuê:{" "}
                        <strong className="text-stone-900 text-sm">
                          {formatVND(booking.total_price)}
                        </strong>
                      </div>
                      <div className="text-xs text-emerald-700 font-semibold">
                        Cọc: {formatVND(booking.deposit_amount)} ({booking.deposit_status})
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Link
                          href={`/tracking?code=${encodeURIComponent(booking.booking_code)}`}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-bold transition-colors"
                        >
                          🔍 Chi Tiết Lịch Thuê
                        </Link>
                        {canCancel && (
                          <button
                            type="button"
                            disabled={busyKey === `cancel-rent-${booking.id}`}
                            onClick={() => handleCancelRental(booking)}
                            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Hủy lịch
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          <div className="text-center pt-4">
            <Link
              href="/rentals"
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full border border-emerald-800 text-emerald-900 hover:bg-emerald-50 text-xs font-bold transition-colors"
            >
              <span>+ Đặt Thuê Trang Phục Mới</span>
            </Link>
          </div>
        </div>
      )}

      {/* Tab: Mua Sắm */}
      {activeTab === "buy" && (
        <div className="space-y-4">
          {shoppingOrders.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 border border-stone-200 text-center text-xs text-stone-500">
              Bạn chưa có đơn mua sắm nào.
            </div>
          ) : (
            shoppingOrders.map((order) => {
              const badge = ORDER_STATUS_BADGE[order.status] || {
                label: order.status,
                cls: "bg-stone-100 text-stone-800 border-stone-300",
              };
              const canCancel = order.status === "PENDING";

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200 shadow-xs space-y-4 hover:border-blue-400 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-stone-900">
                        #{order.order_code}
                      </span>
                      <span className="text-[11px] text-stone-400">
                        • Ngày: {new Date(order.created_at).toLocaleDateString("vi-VN")}
                      </span>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border self-start sm:self-auto ${badge.cls}`}
                    >
                      ● {badge.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-8 space-y-1.5">
                      {order.items && order.items.length > 0 ? (
                        <ul className="space-y-1 text-xs text-stone-800">
                          {order.items.map((it) => (
                            <li key={it.id} className="font-semibold">
                              • {it.product_name}
                              {it.size ? ` (Size ${it.size})` : ""} × {it.quantity} —{" "}
                              <span className="text-rose-700">{formatVND(it.subtotal)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <h3 className="font-serif font-black text-stone-900 text-sm sm:text-base">
                          Đơn mua sắm #{order.order_code}
                        </h3>
                      )}
                      <p className="text-xs text-stone-500">
                        Thanh toán: {order.payment_method} ({order.payment_status}) • Giao tới:{" "}
                        {order.shipping_address || "Nhận tại cửa hàng"}
                      </p>
                      {(order.shipment?.carrier || order.shipment?.tracking_code) && (
                        <p className="text-[11px] font-semibold text-blue-800">
                          🚚 Vận chuyển: {order.shipment?.carrier || "ĐVVC"}
                          {order.shipment?.tracking_code ? ` • Mã vận đơn: ${order.shipment.tracking_code}` : ""}
                        </p>
                      )}
                      {order.staff_notes && (
                        <p className="text-[11px] text-stone-600 italic">
                          Ghi chú shop: {order.staff_notes}
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-4 flex flex-col md:items-end justify-center space-y-1.5 border-t md:border-t-0 pt-3 md:pt-0 border-stone-100">
                      <div className="text-xs text-stone-500">
                        Tổng thanh toán:{" "}
                        <strong className="text-rose-600 text-base">
                          {formatVND(order.total_amount)}
                        </strong>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Link
                          href={`/tracking?code=${encodeURIComponent(order.order_code)}`}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-stone-900 hover:bg-amber-800 text-white rounded-xl text-xs font-bold transition-colors"
                        >
                          🔍 Theo Dõi Đơn
                        </Link>
                        {canCancel && (
                          <button
                            type="button"
                            disabled={busyKey === `cancel-buy-${order.id}`}
                            onClick={() => handleCancelBuyOrder(order)}
                            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Hủy đơn
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          <div className="text-center pt-4">
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full border border-stone-800 text-stone-900 hover:bg-stone-50 text-xs font-bold transition-colors"
            >
              <span>Tiếp Tục Mua Sắm</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CustomerOrdersPage() {
  return (
    <main className="min-h-screen py-8 sm:py-12 bg-[#faf8f5]">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 max-w-5xl">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-500 mb-4">
          <Link href="/" className="hover:text-amber-800 transition-colors">
            Trang Chủ
          </Link>
          <span>/</span>
          <span className="text-amber-900 font-bold">Lịch Sử Đơn Hàng Của Tôi</span>
        </nav>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
              Quản Lý Đơn Hàng Của Bạn
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 mt-1">
              Theo dõi tình trạng đơn đặt may riêng, lịch thuê trang phục chụp ảnh và đơn mua sắm.
            </p>
          </div>
          <Link
            href="/tracking"
            className="px-4 py-2 bg-stone-900 hover:bg-amber-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors self-start sm:self-auto"
          >
            🔍 Tra cứu theo mã đơn
          </Link>
        </div>

        <Suspense fallback={<div className="py-12 text-center text-xs text-stone-500">Đang nạp danh sách đơn...</div>}>
          <OrdersContent />
        </Suspense>
      </div>
    </main>
  );
}
