"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { orderService } from "@/services/order.service";
import { getErrorMessage } from "@/lib/errors";
import { formatVND } from "@/lib/utils";
import type {
  OrderResponse,
  OrderUpdateStatusPayload,
  PaymentStatus,
} from "@/types/order";

function getStatusBadge(status: string) {
  switch (status) {
    case "PENDING":
      return { label: "Chờ xác nhận", style: "bg-amber-100 text-amber-900 border-amber-300" };
    case "PENDING_PAYMENT":
      return { label: "Chờ thanh toán", style: "bg-amber-100 text-amber-900 border-amber-300" };
    case "PAID":
      return { label: "Đã thanh toán", style: "bg-sky-100 text-sky-900 border-sky-300" };
    case "CONFIRMED":
      return { label: "Đã xác nhận", style: "bg-blue-100 text-blue-900 border-blue-300" };
    case "PROCESSING":
      return { label: "Đang xử lý / đóng gói", style: "bg-purple-100 text-purple-900 border-purple-300" };
    case "MEASURING":
      return { label: "Đang rập số đo", style: "bg-indigo-100 text-indigo-900 border-indigo-300" };
    case "IN_PROGRESS":
      return { label: "Đang may tại xưởng", style: "bg-purple-100 text-purple-900 border-purple-300" };
    case "READY":
      return { label: "May xong — Chờ giao", style: "bg-emerald-100 text-emerald-900 border-emerald-300" };
    case "ACTIVE":
      return { label: "Đang thuê", style: "bg-purple-100 text-purple-900 border-purple-300" };
    case "SHIPPED":
    case "SHIPPING":
      return { label: "Đang giao hàng", style: "bg-indigo-100 text-indigo-900 border-indigo-300" };
    case "COMPLETED":
    case "DELIVERED":
    case "RETURNED":
      return { label: "Hoàn tất", style: "bg-emerald-100 text-emerald-900 border-emerald-300" };
    case "CANCELLED":
      return { label: "Đã hủy", style: "bg-rose-100 text-rose-900 border-rose-300" };
    default:
      return { label: status, style: "bg-stone-100 text-stone-800 border-stone-300" };
  }
}

function DashboardOrdersContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";

  const { isAuthenticated, isLoading: isAuthLoading, isStaffOrAdmin } = useAuth();
  const [selectedStatusTab, setSelectedStatusTab] = useState<string>("ALL");
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>(initialCode);
  const [selectedOrder, setSelectedOrder] = useState<OrderResponse | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);

  const [shippingCarrier, setShippingCarrier] = useState<string>("");
  const [trackingCode, setTrackingCode] = useState<string>("");
  const [staffNotes, setStaffNotes] = useState<string>("");

  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadApiOrders = useCallback(async () => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await orderService.getMyOrders({ limit: 100 });
      setOrders(data);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể tải danh sách đơn hàng."));
    } finally {
      setIsLoading(false);
    }
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadApiOrders();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadApiOrders]);

  const openDetailModal = (order: OrderResponse) => {
    setSelectedOrder(order);
    setShippingCarrier(order.shipment?.carrier || "");
    setTrackingCode(order.shipment?.tracking_code || "");
    setStaffNotes(order.staff_notes || "");
    setIsDetailModalOpen(true);
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (selectedStatusTab !== "ALL") {
        if (selectedStatusTab === "PENDING") {
          if (!["PENDING", "PENDING_PAYMENT", "PENDING_CONFIRMATION"].includes(o.status)) return false;
        } else if (selectedStatusTab === "PROCESSING") {
          if (!["PROCESSING", "MEASURING", "IN_PROGRESS", "READY", "ACTIVE"].includes(o.status)) return false;
        } else if (selectedStatusTab === "SHIPPED") {
          if (!["SHIPPED", "SHIPPING"].includes(o.status)) return false;
        } else if (selectedStatusTab === "COMPLETED") {
          if (!["COMPLETED", "DELIVERED", "RETURNED"].includes(o.status)) return false;
        } else if (o.status !== selectedStatusTab) {
          return false;
        }
      }
      if (selectedTypeFilter !== "ALL" && o.order_type !== selectedTypeFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchCode = o.order_code?.toLowerCase().includes(query);
        const matchName = o.customer_name?.toLowerCase().includes(query);
        const matchPhone = o.customer_phone?.toLowerCase().includes(query);
        const matchTrack = o.shipment?.tracking_code?.toLowerCase().includes(query);
        return Boolean(matchCode || matchName || matchPhone || matchTrack);
      }
      return true;
    });
  }, [orders, selectedStatusTab, selectedTypeFilter, searchQuery]);

  const counts = useMemo(() => {
    return {
      all: orders.length,
      pending: orders.filter((o) =>
        ["PENDING", "PENDING_PAYMENT", "PENDING_CONFIRMATION"].includes(o.status)
      ).length,
      confirmed: orders.filter((o) => ["CONFIRMED", "PAID"].includes(o.status)).length,
      processing: orders.filter((o) =>
        ["PROCESSING", "MEASURING", "IN_PROGRESS", "READY", "ACTIVE"].includes(o.status)
      ).length,
      shipped: orders.filter((o) => ["SHIPPED", "SHIPPING"].includes(o.status)).length,
      completed: orders.filter((o) => ["COMPLETED", "DELIVERED", "RETURNED"].includes(o.status)).length,
      cancelled: orders.filter((o) => o.status === "CANCELLED").length,
    };
  }, [orders]);

  const handleUpdateOrder = async (payload: OrderUpdateStatusPayload) => {
    if (!selectedOrder || isSaving) return;
    setIsSaving(true);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const updated = await orderService.updateOrderStatus(selectedOrder.id, payload);
      setOrders((prev) => prev.map((ord) => (ord.id === updated.id ? updated : ord)));
      setSelectedOrder(updated);
      setShippingCarrier(updated.shipment?.carrier || "");
      setTrackingCode(updated.shipment?.tracking_code || "");
      setStaffNotes(updated.staff_notes || "");
      setFeedback(`Đã cập nhật đơn ${updated.order_code} thành công.`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể cập nhật đơn hàng."));
    } finally {
      setIsSaving(false);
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
            <span className="text-amber-900 font-bold">Quản Lý Đơn Hàng</span>
          </nav>

          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
              Quản Lý Đơn Hàng &amp; Vận Chuyển
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
              {orders.length} đơn
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Tổng hợp đơn gốc (Mua sắm, May đo, Thuê đồ), theo dõi giao dịch thanh toán và mã vận đơn.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadApiOrders}
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs cursor-pointer"
          >
            🔄 Làm mới
          </button>
          <Link
            href="/dashboard_control"
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs transition-colors"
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
      <div className="bg-white rounded-2xl p-2 border border-stone-200/90 shadow-xs flex items-center gap-1 overflow-x-auto no-scrollbar">
        {[
          { key: "ALL", label: "Tất cả", count: counts.all },
          { key: "PENDING", label: "Chờ xử lý", count: counts.pending, alert: counts.pending > 0 },
          { key: "CONFIRMED", label: "Đã xác nhận / TT", count: counts.confirmed },
          { key: "PROCESSING", label: "Đang thực hiện", count: counts.processing },
          { key: "SHIPPED", label: "Đang giao", count: counts.shipped },
          { key: "COMPLETED", label: "Hoàn tất", count: counts.completed },
          { key: "CANCELLED", label: "Đã hủy", count: counts.cancelled },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSelectedStatusTab(tab.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              selectedStatusTab === tab.key
                ? "bg-amber-600 text-stone-950 font-bold shadow-xs"
                : "text-stone-600 hover:text-stone-950 hover:bg-stone-100"
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                selectedStatusTab === tab.key
                  ? "bg-stone-950 text-amber-400 font-black"
                  : tab.alert
                    ? "bg-rose-100 text-rose-800 font-bold"
                    : "bg-stone-200 text-stone-700"
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo mã đơn, mã vận đơn, họ tên, SĐT..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 bg-stone-50"
          />
          <span className="absolute left-3 top-2.5 text-stone-400 text-xs">🔍</span>
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-2 text-stone-400 hover:text-stone-600 text-xs"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs text-stone-500 font-medium whitespace-nowrap">Phân loại:</span>
          <select
            value={selectedTypeFilter}
            onChange={(e) => setSelectedTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50 text-stone-800 font-medium focus:outline-none focus:border-amber-700"
          >
            <option value="ALL">Tất cả loại đơn</option>
            <option value="BUY">🛍️ Mua sắm / Mua đứt</option>
            <option value="TAILOR">✂️ May đo</option>
            <option value="RENT">👘 Thuê trang phục</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-stone-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px] tracking-wider font-bold">
                <th className="py-3 px-4">Mã Đơn &amp; Thời Gian</th>
                <th className="py-3 px-4">Khách Hàng</th>
                <th className="py-3 px-4">Phân Loại</th>
                <th className="py-3 px-4">Sản Phẩm / Vận Đơn</th>
                <th className="py-3 px-4">Tổng Tiền</th>
                <th className="py-3 px-4">Thanh Toán</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-stone-400 text-xs">
                    Đang tải danh sách đơn hàng...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-stone-400 text-xs">
                    Không tìm thấy đơn hàng nào phù hợp với điều kiện lọc.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const statusInfo = getStatusBadge(order.status);
                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-amber-50/30 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-stone-900">
                        <button
                          type="button"
                          onClick={() => openDetailModal(order)}
                          className="hover:text-amber-800 hover:underline text-left cursor-pointer"
                        >
                          {order.order_code}
                        </button>
                        <span className="block text-[10px] text-stone-400 font-normal font-sans">
                          {new Date(order.created_at).toLocaleString("vi-VN", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-stone-900 block">
                          {order.customer_name}
                        </span>
                        <span className="text-stone-400 text-[11px]">
                          {order.customer_phone}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md font-bold text-[10px] uppercase border ${
                            order.order_type === "TAILOR"
                              ? "bg-rose-50 text-rose-800 border-rose-200"
                              : order.order_type === "RENT"
                                ? "bg-purple-50 text-purple-800 border-purple-200"
                                : "bg-stone-100 text-stone-800 border-stone-200"
                          }`}
                        >
                          {order.order_type}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 max-w-xs text-stone-700">
                        <div className="truncate">
                          {order.items && order.items.length > 0 ? (
                            order.items
                              .map((it) => `${it.product_name} (×${it.quantity})`)
                              .join(", ")
                          ) : (
                            <span className="text-stone-500 italic">
                              {order.notes || "Xem chi tiết đơn"}
                            </span>
                          )}
                        </div>
                        {order.shipment?.tracking_code && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-mono">
                            🚚 {order.shipment.carrier || "VC"}: {order.shipment.tracking_code}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-bold text-stone-900">
                        {formatVND(order.total_amount)}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-stone-800 block">
                          {order.payment_method}
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            order.payment_status === "PAID"
                              ? "text-emerald-700"
                              : order.payment_status === "FAILED"
                                ? "text-rose-600"
                                : "text-amber-800"
                          }`}
                        >
                          {order.payment_status}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${statusInfo.style}`}
                        >
                          {statusInfo.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openDetailModal(order)}
                          className="px-3 py-1 bg-stone-900 hover:bg-amber-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                        >
                          Xem &amp; Sửa
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {isDetailModalOpen && selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-stone-100 pb-3">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-amber-800 font-extrabold">
                  Chi tiết đơn hàng ({selectedOrder.order_type})
                </span>
                <h3 className="text-xl font-serif font-black text-stone-900">
                  {selectedOrder.order_code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs text-stone-700 bg-stone-50 p-4 rounded-2xl border border-stone-200/70">
              <div className="flex justify-between">
                <span className="text-stone-400">Khách hàng:</span>
                <strong className="text-stone-900">{selectedOrder.customer_name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-400">Số điện thoại:</span>
                <strong className="text-stone-900">{selectedOrder.customer_phone}</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-stone-400">Địa chỉ giao:</span>
                <span className="text-right text-stone-900 font-medium">
                  {selectedOrder.shipping_address || "Nhận tại cửa hàng / Không yêu cầu giao"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-400">Thanh toán chính:</span>
                <strong className="text-stone-900">
                  {selectedOrder.payment_method} ({selectedOrder.payment_status})
                </strong>
              </div>

              {selectedOrder.items && selectedOrder.items.length > 0 && (
                <div className="pt-2 border-t border-stone-200 space-y-1">
                  <span className="text-stone-400 block">Danh sách sản phẩm:</span>
                  {selectedOrder.items.map((it) => (
                    <div key={it.id} className="flex justify-between font-medium text-stone-800">
                      <span>
                        {it.product_name}
                        {it.size ? ` (${it.size})` : ""} × {it.quantity}
                      </span>
                      <span>{formatVND(it.subtotal)}</span>
                    </div>
                  ))}
                </div>
              )}

              {selectedOrder.payments && selectedOrder.payments.length > 0 && (
                <div className="pt-2 border-t border-stone-200 space-y-1">
                  <span className="text-stone-400 block">Giao dịch thanh toán (payments):</span>
                  {selectedOrder.payments.map((pay) => (
                    <div
                      key={pay.id}
                      className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-stone-200 text-[11px]"
                    >
                      <span>
                        <strong>{pay.payment_type}</strong> • {pay.method}
                        {pay.note ? ` (${pay.note})` : ""}
                      </span>
                      <span className="font-bold text-stone-900">
                        {formatVND(pay.amount)} •{" "}
                        <span className="text-emerald-700">{pay.status}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {selectedOrder.notes && (
                <div className="pt-2 border-t border-stone-200 text-stone-600">
                  <span className="text-stone-400 block mb-0.5">Ghi chú từ khách:</span>
                  <p className="italic bg-white p-2 rounded-lg border border-stone-200">
                    &ldquo;{selectedOrder.notes}&rdquo;
                  </p>
                </div>
              )}
            </div>

            {selectedOrder.order_type === "BUY" ? (
              <>
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-stone-800">
                    Chuyển Trạng Thái Đơn Hàng:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "COMPLETED", "CANCELLED"] as const).map(
                      (st) => {
                        const badge = getStatusBadge(st);
                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={isSaving}
                            onClick={() =>
                              handleUpdateOrder({
                                status: st,
                                ...(st === "SHIPPED" && (shippingCarrier.trim() || trackingCode.trim())
                                  ? {
                                      shipping_carrier: shippingCarrier.trim() || undefined,
                                      tracking_code: trackingCode.trim() || undefined,
                                    }
                                  : {}),
                              })
                            }
                            className={`py-2 px-1 text-center rounded-xl text-[11px] font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                              selectedOrder.status === st
                                ? "bg-stone-900 text-white border-stone-900 shadow-xs"
                                : `${badge.style} hover:opacity-80`
                            }`}
                          >
                            {badge.label}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-stone-800">
                    Cập Nhật Thanh Toán:
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(["PENDING", "PAID", "FAILED", "REFUNDED"] as const).map((ps) => (
                      <button
                        key={ps}
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleUpdateOrder({ payment_status: ps as PaymentStatus })}
                        className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                          selectedOrder.payment_status === ps
                            ? "bg-emerald-700 text-white border-emerald-700"
                            : "bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100"
                        }`}
                      >
                        {ps}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-stone-100">
                  <label className="block text-xs font-bold text-stone-800">
                    Vận Chuyển &amp; Ghi Chú Nhân Viên:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={shippingCarrier}
                      onChange={(e) => setShippingCarrier(e.target.value)}
                      placeholder="Đơn vị VC (VD: GHN, Viettel Post)"
                      className="px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                    />
                    <input
                      type="text"
                      value={trackingCode}
                      onChange={(e) => setTrackingCode(e.target.value)}
                      placeholder="Mã vận đơn"
                      className="px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50 font-mono"
                    />
                  </div>
                  <input
                    type="text"
                    value={staffNotes}
                    onChange={(e) => setStaffNotes(e.target.value)}
                    placeholder="Ghi chú nội bộ của nhân viên..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50"
                  />
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      handleUpdateOrder({
                        shipping_carrier: shippingCarrier.trim() || undefined,
                        tracking_code: trackingCode.trim() || undefined,
                        staff_notes: staffNotes.trim() || undefined,
                      })
                    }
                    className="w-full py-2 rounded-xl bg-stone-900 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Lưu Vận Chuyển &amp; Ghi Chú
                  </button>
                </div>
              </>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                <p className="font-semibold">
                  Đây là đơn {selectedOrder.order_type === "TAILOR" ? "May đo theo yêu cầu" : "Thuê trang phục"}.
                  Vui lòng xử lý quy trình chuyên biệt tại phân hệ tương ứng để đảm bảo kiểm tra số đo / đối soát thanh toán / trùng lịch:
                </p>
                <Link
                  href={
                    selectedOrder.order_type === "TAILOR"
                      ? "/dashboard_control/tailors"
                      : "/dashboard_control/rentals"
                  }
                  className="inline-block px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold"
                >
                  Mở Quản Lý {selectedOrder.order_type === "TAILOR" ? "May Đo" : "Thuê Đồ"} →
                </Link>
              </div>
            )}

            <div className="pt-3 border-t border-stone-100 flex items-center justify-between">
              <span className="text-sm font-bold text-stone-900">
                Tổng: <span className="text-amber-800">{formatVND(selectedOrder.total_amount)}</span>
              </span>
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs cursor-pointer shadow-xs transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function DashboardOrdersPage() {
  return (
    <Suspense
      fallback={
        <main className="container mx-auto px-4 py-16 text-center text-xs text-stone-500">
          Đang tải danh sách đơn hàng...
        </main>
      }
    >
      <DashboardOrdersContent />
    </Suspense>
  );
}
