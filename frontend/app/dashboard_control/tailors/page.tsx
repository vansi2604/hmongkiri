"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { mediaService } from "@/services/media.service";
import { tailorService } from "@/services/tailor.service";
import { getErrorMessage } from "@/lib/errors";
import { formatVND } from "@/lib/utils";
import type { TailorOrderResponse, TailorOrderStatus } from "@/types/tailor";

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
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
    label: "May xong — Chờ giao",
    cls: "bg-emerald-100 text-emerald-900 border-emerald-300",
  },
  SHIPPING: {
    label: "Đang giao hàng",
    cls: "bg-blue-100 text-blue-900 border-blue-300",
  },
  DELIVERED: {
    label: "Đã giao hoàn tất",
    cls: "bg-emerald-200 text-emerald-950 border-emerald-400",
  },
  CANCELLED: {
    label: "Đã hủy",
    cls: "bg-stone-200 text-stone-700 border-stone-300",
  },
};

export default function DashboardTailorsPage() {
  const { isAuthenticated, isLoading: isAuthLoading, isStaffOrAdmin } = useAuth();
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [tailorOrders, setTailorOrders] = useState<TailorOrderResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [proofPreview, setProofPreview] = useState<{
    orderCode: string;
    objectUrl: string;
    isBlob: boolean;
  } | null>(null);
  const [isLoadingProof, setIsLoadingProof] = useState(false);

  const closeProofPreview = useCallback(() => {
    setProofPreview((prev) => {
      if (prev?.isBlob) {
        URL.revokeObjectURL(prev.objectUrl);
      }
      return null;
    });
  }, []);

  const handleViewPaymentProof = async (orderCode: string, proofUrl: string) => {
    setErrorMessage(null);
    if (!mediaService.isPrivateUrl(proofUrl)) {
      setProofPreview({
        orderCode,
        objectUrl: mediaService.getImageUrl(proofUrl),
        isBlob: false,
      });
      return;
    }

    setIsLoadingProof(true);
    try {
      const blobUrl = await mediaService.fetchProtectedBlobUrl(proofUrl);
      setProofPreview((prev) => {
        if (prev?.isBlob) {
          URL.revokeObjectURL(prev.objectUrl);
        }
        return { orderCode, objectUrl: blobUrl, isBlob: true };
      });
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể tải ảnh biên lai thanh toán riêng tư."));
    } finally {
      setIsLoadingProof(false);
    }
  };

  // State per-order cho báo giá và thông tin giao hàng
  const [quoteInputs, setQuoteInputs] = useState<Record<number, string>>({});
  const [shippingInputs, setShippingInputs] = useState<
    Record<number, { carrier: string; trackingCode: string }>
  >({});

  const fetchOrders = useCallback(async () => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await tailorService.getMyTailorOrders({ limit: 100 });
      setTailorOrders(data);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể tải danh sách đơn may đo."));
    } finally {
      setIsLoading(false);
    }
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchOrders();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchOrders]);

  const handleSaveQuote = async (order: TailorOrderResponse) => {
    const raw = quoteInputs[order.id] ?? String(order.total_amount || order.estimated_price || "");
    const priceNum = Number(raw);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setErrorMessage("Vui lòng nhập giá trang phục hợp lệ (> 0) để báo giá cho khách.");
      return;
    }

    setBusyOrderId(order.id);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const updated = await tailorService.updateTailorStatus(order.id, {
        estimated_price: priceNum,
        staff_notes: `Đã báo giá trang phục: ${formatVND(priceNum)}. Vui lòng thanh toán trước để xưởng tiến hành may.`,
      });
      setTailorOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setFeedback(`Đã cập nhật báo giá ${formatVND(priceNum)} cho đơn ${order.order_code}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể lưu báo giá."));
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleConfirmPayment = async (order: TailorOrderResponse) => {
    setBusyOrderId(order.id);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const updated = await tailorService.confirmTailorPayment(order.id, {
        staff_notes: "Đã đối soát thanh toán trước đủ giá trang phục.",
      });
      setTailorOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setFeedback(`Đã xác nhận thanh toán đơn ${order.order_code}. Xưởng có thể bắt đầu may!`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể xác nhận thanh toán."));
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleAdvanceStatus = async (
    order: TailorOrderResponse,
    nextStatus: TailorOrderStatus
  ) => {
    setBusyOrderId(order.id);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const shipInfo = shippingInputs[order.id];
      const updated = await tailorService.updateTailorStatus(order.id, {
        status: nextStatus,
        ...(nextStatus === "SHIPPING"
          ? {
              shipping_carrier: shipInfo?.carrier?.trim() || "Viettel Post",
              tracking_code: shipInfo?.trackingCode?.trim() || undefined,
            }
          : {}),
      });
      setTailorOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setFeedback(`Đã cập nhật đơn ${order.order_code} sang trạng thái ${nextStatus}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể cập nhật trạng thái đơn may đo."));
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (order: TailorOrderResponse) => {
    setBusyOrderId(order.id);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const updated = await tailorService.cancelTailorOrder(order.id);
      setTailorOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      setFeedback(`Đã hủy đơn may đo ${order.order_code}.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể hủy đơn may đo."));
    } finally {
      setBusyOrderId(null);
    }
  };

  const filtered = tailorOrders.filter((t) => {
    if (filterStatus === "ALL") return true;
    return t.status === filterStatus;
  });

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

  return (
    <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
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
            <span className="text-amber-900 font-bold">Quản Trị May Đo</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
            Quản Trị May Đo &amp; Thanh Toán Trước
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Khách chọn mẫu thiết kế của cửa hàng → Đối soát thanh toán trước → Cắt may theo số đo → Giao hàng khi hoàn thành.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchOrders}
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

      {/* Tabs */}
      <div className="bg-white rounded-2xl p-2 border border-stone-200/90 shadow-xs flex items-center gap-2 overflow-x-auto">
        {[
          { key: "ALL", label: "Tất cả" },
          { key: "PENDING_PAYMENT", label: "Chờ thanh toán trước" },
          { key: "PAID", label: "Đã thanh toán (Chờ may)" },
          { key: "MEASURING", label: "Đang rập số đo" },
          { key: "IN_PROGRESS", label: "Đang may" },
          { key: "READY", label: "May xong" },
          { key: "SHIPPING", label: "Đang giao" },
          { key: "DELIVERED", label: "Đã giao" },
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

      {/* Danh sách thẻ may đo */}
      {isLoading ? (
        <div className="py-16 text-center text-xs text-stone-500">
          Đang tải danh sách đơn may đo từ Backend...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 border border-stone-200 text-center text-xs text-stone-500">
          Chưa có đơn may đo nào trong mục này.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((item) => {
            const badge = STATUS_BADGE[item.status] || {
              label: item.status,
              cls: "bg-stone-100 text-stone-800 border-stone-300",
            };
            const isPaid = item.payment_status === "PAID";
            const isBusy = busyOrderId === item.id;
            const currentAmount = Number(item.total_amount || item.estimated_price || 0);
            const shipState = shippingInputs[item.id] || { carrier: "Viettel Post", trackingCode: "" };

            return (
              <div
                key={item.id}
                className="bg-white rounded-3xl p-6 border border-stone-200/90 shadow-xs space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-amber-900">
                        {item.order_code}
                      </span>
                      <h3 className="font-bold text-base text-stone-900 mt-0.5">
                        {item.customer_name}
                      </h3>
                      <span className="text-xs text-stone-500 block">{item.customer_phone}</span>
                      {item.customer_address && (
                        <span className="text-[11px] text-stone-500 block mt-0.5">
                          📍 {item.customer_address}
                        </span>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border text-right ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Số đo */}
                  <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 text-xs text-stone-700 space-y-1">
                    <div className="font-semibold text-stone-900 flex justify-between gap-2">
                      <span className="truncate">
                        {item.product_name || item.design_code}
                      </span>
                      <span className="flex-shrink-0">
                        {item.measurements?.height ?? "-"}cm • {item.measurements?.weight ?? "-"}kg
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500">
                      Ngực: {item.measurements?.bust ?? "-"} | Eo: {item.measurements?.waist ?? "-"} |
                      Mông: {item.measurements?.hips ?? "-"} | Dài: {item.measurements?.dress_length ?? "-"}cm
                    </p>
                    {item.design_image_url && (
                      <a
                        href={mediaService.getImageUrl(item.design_image_url)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block text-[11px] font-semibold text-amber-800 underline pt-0.5"
                      >
                        🖼️ Xem ảnh mẫu thiết kế
                      </a>
                    )}
                  </div>

                  {item.notes && (
                    <p className="text-xs text-stone-600 italic">&ldquo;{item.notes}&rdquo;</p>
                  )}

                  {(item.payment_note || item.payment_proof_url) && (
                    <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-2 rounded-lg space-y-1">
                      {item.payment_note && <p>💳 Ghi chú CK: {item.payment_note}</p>}
                      {item.payment_proof_url && (
                        <button
                          type="button"
                          disabled={isLoadingProof}
                          onClick={() =>
                            void handleViewPaymentProof(item.order_code, item.payment_proof_url!)
                          }
                          className="inline-block font-bold text-amber-800 underline cursor-pointer disabled:opacity-50"
                        >
                          {isLoadingProof
                            ? "⏳ Đang mở biên lai..."
                            : "🧾 Xem ảnh biên lai chuyển khoản"}
                        </button>
                      )}
                    </div>
                  )}

                  {(item.shipping_carrier || item.tracking_code) && (
                    <div className="text-[11px] text-blue-900 bg-blue-50 border border-blue-200 px-2.5 py-1.5 rounded-lg">
                      🚚 {item.shipping_carrier || "ĐVVC"}
                      {item.tracking_code ? ` • Mã vận đơn: ${item.tracking_code}` : ""}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-stone-100 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] text-stone-400 block">
                        Thanh toán ({item.payment_method}):
                      </span>
                      <strong className={isPaid ? "text-emerald-700" : "text-amber-800"}>
                        {item.payment_status}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-stone-400 block">Giá trang phục:</span>
                      <strong className="text-rose-700 text-sm font-serif">
                        {currentAmount > 0 ? formatVND(currentAmount) : "Chưa báo giá"}
                      </strong>
                    </div>
                  </div>

                  {/* Chỉ hiển thị ô báo giá với đơn legacy chưa có giá (<= 0) */}
                  {!isPaid && item.status !== "CANCELLED" && currentAmount <= 0 && (
                    <div className="flex items-center gap-2 bg-stone-50 p-2 rounded-xl border border-stone-200">
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        placeholder="Nhập giá may (VNĐ)..."
                        value={quoteInputs[item.id] ?? (currentAmount > 0 ? String(currentAmount) : "")}
                        onChange={(e) =>
                          setQuoteInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSaveQuote(item)}
                        className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-amber-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        💰 Lưu báo giá
                      </button>
                    </div>
                  )}

                  {/* Nhập thông tin vận chuyển khi đơn đã may xong (READY) */}
                  {isPaid && item.status === "READY" && (
                    <div className="space-y-1.5 bg-blue-50/60 p-2.5 rounded-xl border border-blue-200 text-xs">
                      <input
                        type="text"
                        placeholder="Đơn vị vận chuyển (VD: Viettel Post)"
                        value={shipState.carrier}
                        onChange={(e) =>
                          setShippingInputs((prev) => ({
                            ...prev,
                            [item.id]: { ...shipState, carrier: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Mã vận đơn (VD: VTP123456)"
                        value={shipState.trackingCode}
                        onChange={(e) =>
                          setShippingInputs((prev) => ({
                            ...prev,
                            [item.id]: { ...shipState, trackingCode: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white text-xs font-mono"
                      />
                    </div>
                  )}

                  {/* Nút thao tác theo State Machine */}
                  <div className="flex flex-wrap gap-2">
                    {!isPaid && item.status !== "CANCELLED" && (
                      <button
                        type="button"
                        disabled={isBusy || currentAmount <= 0}
                        title={
                          currentAmount <= 0
                            ? "Vui lòng lưu báo giá trước khi xác nhận đã thanh toán"
                            : undefined
                        }
                        onClick={() => handleConfirmPayment(item)}
                        className="flex-1 py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        ✓ Xác nhận đã thanh toán
                      </button>
                    )}

                    {isPaid && item.status === "PAID" && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAdvanceStatus(item, "MEASURING")}
                          className="flex-1 py-2 px-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          📏 Rập số đo
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAdvanceStatus(item, "IN_PROGRESS")}
                          className="flex-1 py-2 px-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          ✂️ Bắt đầu may
                        </button>
                      </>
                    )}

                    {isPaid && item.status === "MEASURING" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAdvanceStatus(item, "IN_PROGRESS")}
                        className="flex-1 py-2 px-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        ✂️ Bắt đầu may
                      </button>
                    )}

                    {isPaid && item.status === "IN_PROGRESS" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAdvanceStatus(item, "READY")}
                        className="flex-1 py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        ✓ Đã may xong (READY)
                      </button>
                    )}

                    {isPaid && item.status === "READY" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAdvanceStatus(item, "SHIPPING")}
                        className="flex-1 py-2 px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        🚚 Bắt đầu giao hàng
                      </button>
                    )}

                    {isPaid && item.status === "SHIPPING" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAdvanceStatus(item, "DELIVERED")}
                        className="flex-1 py-2 px-3 rounded-xl bg-stone-900 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        ✓ Đã giao thành công
                      </button>
                    )}

                    {item.status !== "DELIVERED" && item.status !== "CANCELLED" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCancelOrder(item)}
                        className="py-2 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Hủy
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {proofPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/75 backdrop-blur-xs"
          onClick={closeProofPreview}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-4 shadow-2xl border border-stone-200 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-2">
              <h3 className="text-sm font-bold text-stone-900">
                Biên lai thanh toán • {proofPreview.orderCode}
              </h3>
              <button
                type="button"
                onClick={closeProofPreview}
                className="w-7 h-7 rounded-full hover:bg-stone-100 text-stone-500 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto bg-stone-100 rounded-xl flex items-center justify-center p-2">
              <img
                src={proofPreview.objectUrl}
                alt={`Biên lai ${proofPreview.orderCode}`}
                className="max-h-[70vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
