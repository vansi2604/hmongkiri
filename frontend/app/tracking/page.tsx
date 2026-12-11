"use client";

import React, { useCallback, useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { orderService } from "@/services/order.service";
import { rentalService } from "@/services/rental.service";
import { tailorService } from "@/services/tailor.service";
import { getErrorMessage } from "@/lib/errors";
import { formatVND } from "@/lib/utils";
import type { OrderResponse } from "@/types/order";
import type { RentalBookingResponse } from "@/types/rental";
import type { TailorOrderResponse } from "@/types/tailor";

type TrackedData =
  | { kind: "TAILOR"; data: TailorOrderResponse }
  | { kind: "RENTAL"; data: RentalBookingResponse }
  | { kind: "ORDER"; data: OrderResponse };

function getTailorProgressStep(order: TailorOrderResponse): number {
  switch (order.status) {
    case "PENDING_PAYMENT":
    case "PENDING_CONFIRMATION":
      return 1;
    case "PAID":
    case "CONFIRMED":
      return 2;
    case "MEASURING":
    case "IN_PROGRESS":
    case "READY":
      return 3;
    case "SHIPPING":
      return 4;
    case "DELIVERED":
      return 5;
    default:
      return 1;
  }
}

function getRentalProgressStep(booking: RentalBookingResponse): number {
  switch (booking.status) {
    case "PENDING":
      return 1;
    case "CONFIRMED":
      return 2;
    case "ACTIVE":
      return 3;
    case "RETURNED":
      return 4;
    default:
      return 1;
  }
}

function getBuyOrderProgressStep(order: OrderResponse): number {
  switch (order.status) {
    case "PENDING":
      return 1;
    case "CONFIRMED":
    case "PROCESSING":
      return 2;
    case "SHIPPED":
      return 3;
    case "COMPLETED":
      return 4;
    default:
      return 1;
  }
}

function TrackingContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";

  const [orderCode, setOrderCode] = useState(initialCode);
  const [searchedCode, setSearchedCode] = useState(initialCode);
  const [isLoading, setIsLoading] = useState(false);
  const [tracked, setTracked] = useState<TrackedData | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Payment submission state for unpaid TAILOR orders
  const [paymentNote, setPaymentNote] = useState("");
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [paymentFeedback, setPaymentFeedback] = useState<string | null>(null);

  const performLookup = useCallback(async (rawCode: string) => {
    const cleanCode = rawCode.trim().toUpperCase();
    if (!cleanCode) return;

    setIsLoading(true);
    setSearchedCode(cleanCode);
    setHasSearched(true);
    setTracked(null);
    setErrorMessage(null);
    setPaymentFeedback(null);

    try {
      if (cleanCode.startsWith("TAILOR-")) {
        const data = await tailorService.getOrderByCode(cleanCode);
        setTracked({ kind: "TAILOR", data });
      } else if (cleanCode.startsWith("RENT-")) {
        const data = await rentalService.getBookingByCode(cleanCode);
        setTracked({ kind: "RENTAL", data });
      } else if (cleanCode.startsWith("HMOOB-")) {
        const data = await orderService.getOrderByCode(cleanCode);
        setTracked({ kind: "ORDER", data });
      } else {
        // Fallback thử lần lượt
        try {
          const data = await orderService.getOrderByCode(cleanCode);
          setTracked({ kind: "ORDER", data });
        } catch {
          try {
            const data = await tailorService.getOrderByCode(cleanCode);
            setTracked({ kind: "TAILOR", data });
          } catch {
            const data = await rentalService.getBookingByCode(cleanCode);
            setTracked({ kind: "RENTAL", data });
          }
        }
      }
    } catch {
      setTracked(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    performLookup(orderCode);
  };

  useEffect(() => {
    const clean = initialCode.trim();
    if (!clean) return;
    const timer = setTimeout(() => {
      setOrderCode(clean);
      void performLookup(clean);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialCode, performLookup]);

  const handleSubmitTailorPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tracked || tracked.kind !== "TAILOR") return;

    setIsSubmittingPayment(true);
    setErrorMessage(null);
    setPaymentFeedback(null);
    try {
      const updated = await tailorService.submitTailorPayment(tracked.data.id, {
        payment_note: paymentNote.trim() || `CK don may ${tracked.data.order_code}`,
      });
      setTracked({ kind: "TAILOR", data: updated });
      setPaymentFeedback("Đã gửi xác nhận chuyển khoản! Nhân viên sẽ đối soát để xưởng tiến hành may.");
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể gửi xác nhận thanh toán."));
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Search Bar Box */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-xs max-w-2xl mx-auto">
        <form onSubmit={handleSearch} className="space-y-4">
          <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
            Nhập Mã Đơn Hàng / Mã May Đo / Mã Thuê Đồ
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value)}
              placeholder="VD: TAILOR-20261204-..., RENT-..., HMOOB-..."
              className="flex-1 px-4 py-3 rounded-xl border-2 border-stone-300 focus:border-amber-700 focus:outline-none text-sm font-mono text-stone-900"
            />
            <button
              type="submit"
              disabled={isLoading || !orderCode.trim()}
              className="px-6 py-3 bg-stone-900 hover:bg-amber-800 text-white font-bold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              {isLoading ? "Đang tra..." : "Tra Cứu"}
            </button>
          </div>
          <p className="text-[11px] text-stone-500">
            💡 Hỗ trợ tra cứu trực tiếp đơn mua sắm (<span className="font-mono">HMOOB-</span>), lịch
            thuê (<span className="font-mono">RENT-</span>) và đơn may theo yêu cầu (
            <span className="font-mono">TAILOR-</span>).
          </p>
        </form>
      </div>

      {/* Loading */}
      {isLoading ? (
        <div className="py-16 text-center text-stone-500 text-sm">
          <div className="w-10 h-10 border-4 border-amber-700 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          Đang truy vấn dữ liệu đơn hàng từ máy chủ Backend...
        </div>
      ) : tracked?.kind === "TAILOR" ? (
        (() => {
          const order = tracked.data;
          const activeStep = getTailorProgressStep(order);
          const amount = Number(order.total_amount || order.estimated_price || 0);
          const steps = [
            { step: 1, title: "Nhận Yêu Cầu", desc: "Lưu số đo & địa chỉ" },
            { step: 2, title: "Thanh Toán Trước", desc: "Xác nhận đủ giá trang phục" },
            { step: 3, title: "May Theo Yêu Cầu", desc: "Rập số đo & may hoàn thiện" },
            { step: 4, title: "Giao Hàng", desc: "Vận chuyển đến tay bạn" },
            { step: 5, title: "Hoàn Tất", desc: "Đã giao thành công" },
          ];

          return (
            <div className="bg-white rounded-3xl p-6 sm:p-10 border border-stone-200 shadow-sm max-w-3xl mx-auto space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    Đơn May Đo Theo Yêu Cầu
                  </span>
                  <h2 className="text-xl sm:text-2xl font-serif font-black text-stone-900 font-mono">
                    #{order.order_code}
                  </h2>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold border bg-amber-50 text-amber-900 border-amber-300 self-start sm:self-auto">
                  {order.status === "CANCELLED" ? "✗ ĐÃ HỦY" : `● ${order.status}`}
                </span>
              </div>

              {order.status !== "CANCELLED" && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {steps.map((st) => {
                    const isDone = st.step <= activeStep;
                    const isCurrent = st.step === activeStep;
                    return (
                      <div
                        key={st.step}
                        className={`p-3 rounded-2xl border text-center ${
                          isCurrent
                            ? "border-amber-700 bg-amber-50/60 ring-2 ring-amber-700/20"
                            : isDone
                              ? "border-emerald-300 bg-emerald-50/30"
                              : "border-stone-200 bg-stone-50 text-stone-400"
                        }`}
                      >
                        <div
                          className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs font-bold mb-1.5 ${
                            isDone ? "bg-emerald-700 text-white" : "bg-stone-200 text-stone-600"
                          }`}
                        >
                          {isDone ? "✓" : st.step}
                        </div>
                        <h4 className="text-xs font-bold text-stone-900">{st.title}</h4>
                        <p className="text-[10px] text-stone-500 mt-0.5 leading-tight">{st.desc}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="bg-stone-50 rounded-2xl p-5 border border-stone-200 text-xs space-y-2.5">
                <div className="flex justify-between gap-4">
                  <span className="text-stone-500">Mẫu trang phục:</span>
                  <strong className="text-stone-900 text-right">
                    {order.product_name || order.design_code}
                  </strong>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-stone-500">Khách hàng:</span>
                  <span className="font-medium text-stone-800">{order.customer_name}</span>
                </div>
                {order.customer_address && (
                  <div className="flex justify-between gap-4">
                    <span className="text-stone-500">Địa chỉ nhận:</span>
                    <span className="font-medium text-stone-800 text-right">
                      {order.customer_address}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <span className="text-stone-500">Giá trang phục (Thanh toán trước):</span>
                  <strong className="text-rose-700 text-sm">
                    {amount > 0 ? formatVND(amount) : "Chờ nhân viên báo giá"}
                  </strong>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-stone-500">Trạng thái thanh toán:</span>
                  <strong
                    className={
                      order.payment_status === "PAID" ? "text-emerald-700" : "text-amber-800"
                    }
                  >
                    {order.payment_status} ({order.payment_method})
                  </strong>
                </div>
                {(order.shipping_carrier || order.tracking_code) && (
                  <div className="flex justify-between gap-4 border-t border-stone-200 pt-2">
                    <span className="text-stone-500">Vận chuyển:</span>
                    <strong className="text-blue-800">
                      {order.shipping_carrier || "ĐVVC"}
                      {order.tracking_code ? ` • ${order.tracking_code}` : ""}
                    </strong>
                  </div>
                )}
                {order.staff_notes && (
                  <div className="border-t border-stone-200 pt-2 text-stone-600">
                    <span className="text-stone-500 block">Ghi chú từ xưởng:</span>
                    <span className="italic">{order.staff_notes}</span>
                  </div>
                )}
              </div>

              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  ⚠️ {errorMessage}
                </div>
              )}
              {paymentFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                  ✓ {paymentFeedback}
                </div>
              )}

              {amount > 0 && order.payment_status === "UNPAID" && order.status !== "CANCELLED" && (
                <form
                  onSubmit={handleSubmitTailorPayment}
                  className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3 text-xs"
                >
                  <p className="font-bold text-amber-950">
                    💳 Đơn đã có giá ({formatVND(amount)}). Vui lòng thanh toán trước để xưởng bắt đầu may:
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={paymentNote}
                      onChange={(e) => setPaymentNote(e.target.value)}
                      placeholder={`Mã giao dịch CK cho ${order.order_code}...`}
                      className="flex-1 px-3 py-2 rounded-xl border border-amber-300 bg-white"
                    />
                    <button
                      type="submit"
                      disabled={isSubmittingPayment}
                      className="px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isSubmittingPayment ? "Đang gửi..." : "Tôi Đã Thanh Toán Trước"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })()
      ) : tracked?.kind === "RENTAL" ? (
        (() => {
          const booking = tracked.data;
          const activeStep = getRentalProgressStep(booking);
          const steps = [
            { step: 1, title: "Đặt Lịch", desc: "Tiếp nhận yêu cầu thuê" },
            { step: 2, title: "Xác Nhận", desc: "Giữ trang phục theo ngày" },
            { step: 3, title: "Đang Thuê", desc: "Khách đã nhận trang phục" },
            { step: 4, title: "Đã Trả Đồ", desc: "Hoàn tất & hoàn cọc" },
          ];

          return (
            <div className="bg-white rounded-3xl p-6 sm:p-10 border border-stone-200 shadow-sm max-w-3xl mx-auto space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Lịch Thuê Trang Phục
                  </span>
                  <h2 className="text-xl sm:text-2xl font-serif font-black text-stone-900 font-mono">
                    #{booking.booking_code}
                  </h2>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold border bg-emerald-50 text-emerald-900 border-emerald-300 self-start sm:self-auto">
                  ● {booking.status}
                </span>
              </div>

              {booking.status !== "CANCELLED" && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {steps.map((st) => {
                    const isDone = st.step <= activeStep;
                    const isCurrent = st.step === activeStep;
                    return (
                      <div
                        key={st.step}
                        className={`p-3.5 rounded-2xl border text-center ${
                          isCurrent
                            ? "border-emerald-700 bg-emerald-50/50 ring-2 ring-emerald-700/20"
                            : isDone
                              ? "border-emerald-300 bg-emerald-50/30"
                              : "border-stone-200 bg-stone-50 text-stone-400"
                        }`}
                      >
                        <div
                          className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs font-bold mb-2 ${
                            isDone ? "bg-emerald-700 text-white" : "bg-stone-200 text-stone-600"
                          }`}
                        >
                          {isDone ? "✓" : st.step}
                        </div>
                        <h4 className="text-xs font-bold text-stone-900">{st.title}</h4>
                        <p className="text-[10px] text-stone-500 mt-0.5 leading-tight">{st.desc}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="bg-stone-50 rounded-2xl p-5 border border-stone-200 text-xs space-y-2.5">
                <div className="flex justify-between">
                  <span className="text-stone-500">Khách thuê:</span>
                  <strong className="text-stone-900">{booking.customer_name}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Thời gian thuê:</span>
                  <strong className="text-stone-900">
                    {booking.start_date} → {booking.end_date}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Tổng tiền thuê:</span>
                  <strong className="text-emerald-800">{formatVND(booking.total_price)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Tiền cọc:</span>
                  <span className="font-semibold text-stone-800">
                    {formatVND(booking.deposit_amount)} ({booking.deposit_status})
                  </span>
                </div>
              </div>
            </div>
          );
        })()
      ) : tracked?.kind === "ORDER" ? (
        (() => {
          const order = tracked.data;
          const activeStep = getBuyOrderProgressStep(order);
          const steps = [
            { step: 1, title: "Tiếp Nhận", desc: "Đơn mua hàng đã tạo" },
            { step: 2, title: "Xác Nhận & Đóng Gói", desc: "Kiểm kho & đóng kiện" },
            { step: 3, title: "Đang Giao Hàng", desc: "Đơn vị vận chuyển giao" },
            { step: 4, title: "Hoàn Tất", desc: "Khách đã nhận hàng" },
          ];

          return (
            <div className="bg-white rounded-3xl p-6 sm:p-10 border border-stone-200 shadow-sm max-w-3xl mx-auto space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    Đơn Mua Hàng Trực Tuyến
                  </span>
                  <h2 className="text-xl sm:text-2xl font-serif font-black text-stone-900 font-mono">
                    #{order.order_code}
                  </h2>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold border bg-blue-50 text-blue-900 border-blue-200 self-start sm:self-auto">
                  ● {order.status}
                </span>
              </div>

              {order.status !== "CANCELLED" && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {steps.map((st) => {
                    const isDone = st.step <= activeStep;
                    const isCurrent = st.step === activeStep;
                    return (
                      <div
                        key={st.step}
                        className={`p-3.5 rounded-2xl border text-center ${
                          isCurrent
                            ? "border-amber-700 bg-amber-50/50 ring-2 ring-amber-700/20"
                            : isDone
                              ? "border-emerald-300 bg-emerald-50/30"
                              : "border-stone-200 bg-stone-50 text-stone-400"
                        }`}
                      >
                        <div
                          className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs font-bold mb-2 ${
                            isDone ? "bg-emerald-700 text-white" : "bg-stone-200 text-stone-600"
                          }`}
                        >
                          {isDone ? "✓" : st.step}
                        </div>
                        <h4 className="text-xs font-bold text-stone-900">{st.title}</h4>
                        <p className="text-[10px] text-stone-500 mt-0.5 leading-tight">{st.desc}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="bg-stone-50 rounded-2xl p-5 border border-stone-200 text-xs space-y-2.5">
                <div className="flex justify-between gap-4">
                  <span className="text-stone-500">Người nhận:</span>
                  <strong className="text-stone-900">{order.customer_name}</strong>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-stone-500">Địa chỉ giao:</span>
                  <span className="font-medium text-stone-800 text-right">
                    {order.shipping_address || "Nhận tại cửa hàng"}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-stone-500">Thanh toán:</span>
                  <strong className="text-stone-900">
                    {order.payment_method} ({order.payment_status})
                  </strong>
                </div>
                {(order.shipment?.carrier || order.shipment?.tracking_code) && (
                  <div className="flex justify-between gap-4 border-t border-stone-200 pt-2">
                    <span className="text-stone-500">Vận chuyển:</span>
                    <strong className="text-blue-800">
                      {order.shipment?.carrier || "ĐVVC"}
                      {order.shipment?.tracking_code ? ` • ${order.shipment.tracking_code}` : ""}
                    </strong>
                  </div>
                )}
                {order.staff_notes && (
                  <div className="border-t border-stone-200 pt-2 text-stone-600">
                    <span className="text-stone-500 block">Ghi chú từ cửa hàng:</span>
                    <span className="italic">{order.staff_notes}</span>
                  </div>
                )}
                <div className="flex justify-between gap-4 border-t border-stone-200 pt-2">
                  <span className="text-stone-600 font-bold">Tổng cộng:</span>
                  <strong className="text-rose-700 text-sm">{formatVND(order.total_amount)}</strong>
                </div>
              </div>
            </div>
          );
        })()
      ) : hasSearched ? (
        <div className="bg-white rounded-3xl p-8 border border-stone-200 text-center max-w-md mx-auto space-y-3">
          <span className="text-4xl block">🔍</span>
          <h3 className="text-base font-bold text-stone-900">
            Không tìm thấy mã &ldquo;{searchedCode}&rdquo;
          </h3>
          <p className="text-xs text-stone-500 leading-relaxed">
            Vui lòng kiểm tra lại chính xác mã đơn (VD: HMOOB-..., RENT-..., TAILOR-...).
          </p>
        </div>
      ) : null}

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <Link
          href="/tailors"
          className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-semibold text-xs text-center transition-colors"
        >
          ✂️ Kênh May Đo Mới
        </Link>
        <Link
          href="/rentals"
          className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-semibold text-xs text-center transition-colors"
        >
          👘 Thuê Trang Phục
        </Link>
        <Link
          href="/products"
          className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-stone-900 hover:bg-amber-800 text-white font-bold text-xs text-center shadow-xs transition-colors"
        >
          Mua Sắm Thêm
        </Link>
      </div>
    </div>
  );
}

export default function TrackingPage() {
  return (
    <main className="min-h-screen py-8 sm:py-12 bg-[#faf8f5]">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-500 mb-4">
          <Link href="/" className="hover:text-amber-800 transition-colors">
            Trang Chủ
          </Link>
          <span>/</span>
          <span className="text-amber-900 font-bold">Tra Cứu Đơn Hàng &amp; May Đo</span>
        </nav>

        {/* Header */}
        <div className="text-center max-w-xl mx-auto mb-8 space-y-2">
          <span className="text-xs font-bold uppercase tracking-widest text-amber-800">
            Hệ Thống Theo Dõi Trực Tuyến
          </span>
          <h1 className="text-2xl sm:text-4xl font-serif font-black text-stone-900 tracking-tight">
            Tra Cứu Tiến Độ Đơn Hàng
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Theo dõi từng khâu may đo (thanh toán trước → may → giao hàng), lịch giữ đồ thuê và đơn
            mua sắm toàn quốc.
          </p>
        </div>

        <Suspense fallback={<div className="py-12 text-center text-xs text-stone-500">Đang nạp form tra cứu...</div>}>
          <TrackingContent />
        </Suspense>
      </div>
    </main>
  );
}
