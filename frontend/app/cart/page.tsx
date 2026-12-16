"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { useCart } from "@/contexts/cart-context";
import { useSettings } from "@/contexts/settings-context";
import { formatFreeShippingThresholdLabel } from "@/config/site-settings";
import { getErrorMessage, parseApiError } from "@/lib/errors";
import { formatVND } from "@/lib/utils";
import { getProductImageUrl } from "@/utils/product.utils";
import type { OrderResponse, PaymentMethod } from "@/types/order";

export default function CartPage() {
  const { user, isAuthenticated } = useAuth();
  const { cart, isLoading, refreshCart, updateItem, removeItem, clearCart, checkout } = useCart();
  const { settings } = useSettings();

  const [deselectedIds, setDeselectedIds] = useState<number[]>([]);
  const [busyItemId, setBusyItemId] = useState<number | null>(null);
  const [isClearing, setIsClearing] = useState(false);

  // Checkout form state
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("COD");
  const [notes, setNotes] = useState("");
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderResponse | null>(null);

  // Prefill contact info from authenticated user profile
  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      if (user.profile?.full_name) {
        setCustomerName((prev) => prev || user.profile?.full_name || "");
      } else if (user.username) {
        setCustomerName((prev) => prev || user.username);
      }
      if (user.phone) {
        setCustomerPhone((prev) => prev || user.phone || "");
      }
      if (user.profile?.address) {
        setShippingAddress((prev) => prev || user.profile?.address || "");
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [user]);

  const items = useMemo(() => cart?.items ?? [], [cart]);

  const selectedItems = useMemo(
    () => items.filter((item) => !deselectedIds.includes(item.id)),
    [items, deselectedIds]
  );

  const selectedSubtotal = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.subtotal, 0),
    [selectedItems]
  );

  const selectedOriginalSubtotal = useMemo(
    () =>
      selectedItems.reduce(
        (sum, item) => sum + (item.original_unit_price ?? item.unit_price) * item.quantity,
        0
      ),
    [selectedItems]
  );

  const selectedTotalDiscount = useMemo(
    () => Math.max(0, selectedOriginalSubtotal - selectedSubtotal),
    [selectedOriginalSubtotal, selectedSubtotal]
  );

  const selectedCount = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedItems]
  );

  const hasUnavailableSelected = selectedItems.some((item) => !item.is_available);

  const toggleSelectItem = (itemId: number) => {
    setDeselectedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const handleQuantityChange = async (itemId: number, nextQty: number) => {
    if (nextQty < 1 || busyItemId === itemId) return;
    setBusyItemId(itemId);
    setCartError(null);
    try {
      await updateItem(itemId, { quantity: nextQty });
    } catch (err) {
      setCartError(getErrorMessage(err, "Không thể cập nhật số lượng sản phẩm."));
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRemoveItem = async (itemId: number) => {
    if (busyItemId === itemId) return;
    setBusyItemId(itemId);
    setCartError(null);
    try {
      await removeItem(itemId);
      setDeselectedIds((prev) => prev.filter((id) => id !== itemId));
    } catch (err) {
      setCartError(getErrorMessage(err, "Không thể xóa sản phẩm khỏi giỏ hàng."));
    } finally {
      setBusyItemId(null);
    }
  };

  const handleClearCart = async () => {
    setIsClearing(true);
    setCartError(null);
    try {
      await clearCart();
      setDeselectedIds([]);
    } catch (err) {
      setCartError(getErrorMessage(err, "Không thể dọn sạch giỏ hàng."));
    } finally {
      setIsClearing(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCartError(null);

    if (selectedItems.length === 0) {
      setCartError("Vui lòng chọn ít nhất 1 sản phẩm trong giỏ hàng để đặt mua.");
      return;
    }

    if (hasUnavailableSelected) {
      setCartError(
        "Một số sản phẩm đã chọn hiện không khả dụng (hết hàng hoặc đang giữ cho lịch thuê). Vui lòng bỏ chọn hoặc xóa khỏi giỏ."
      );
      return;
    }

    if (!customerName.trim() || !customerPhone.trim() || !shippingAddress.trim()) {
      setCartError("Vui lòng nhập đầy đủ họ tên, số điện thoại và địa chỉ giao hàng.");
      return;
    }

    setIsCheckingOut(true);
    try {
      const order = await checkout({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        shipping_address: shippingAddress.trim(),
        payment_method: paymentMethod,
        notes: notes.trim() || undefined,
        item_ids: selectedItems.map((item) => item.id),
      });
      setCreatedOrder(order);
      setDeselectedIds([]);
      setNotes("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const apiErr = parseApiError(err);
      if (apiErr?.error_code === "PROMOTION_QUOTA_EXCEEDED") {
        await refreshCart();
      }
      setCartError(getErrorMessage(err, "Đặt hàng không thành công. Vui lòng thử lại."));
    } finally {
      setIsCheckingOut(false);
    }
  };

  return (
    <main className="min-h-screen py-8 sm:py-10 bg-[#faf8f5]">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 max-w-6xl">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-500 mb-4">
          <Link href="/" className="hover:text-amber-800 transition-colors">
            Trang Chủ
          </Link>
          <span>/</span>
          <span className="text-amber-900 font-bold">Giỏ Hàng Mua Đứt</span>
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900">
              Giỏ Hàng Của Bạn ({cart?.total_items ?? 0} sản phẩm)
            </h1>
            <p className="text-xs text-stone-500 mt-1">
              Hỗ trợ mua đứt cả sản phẩm bán sẵn và trang phục cho thuê khi còn tồn kho khả dụng.
            </p>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              disabled={isClearing}
              onClick={handleClearCart}
              className="self-start sm:self-auto px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-stone-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {isClearing ? "Đang xóa..." : "🗑️ Xóa toàn bộ giỏ"}
            </button>
          )}
        </div>

        {/* Thông báo đặt hàng thành công */}
        {createdOrder && (
          <div className="mb-8 bg-white rounded-3xl p-6 sm:p-8 border border-emerald-300 shadow-md max-w-2xl mx-auto text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-2xl mx-auto">
              ✓
            </div>
            <h2 className="text-xl sm:text-2xl font-serif font-black text-stone-900">
              Đặt Mua Hàng Thành Công!
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">
              Mã đơn hàng của bạn:{" "}
              <strong className="font-mono text-base text-amber-900 block mt-1">
                {createdOrder.order_code}
              </strong>
            </p>
            <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200 text-xs text-left space-y-1.5">
              <div className="flex justify-between">
                <span className="text-stone-500">Người nhận:</span>
                <strong className="text-stone-900">
                  {createdOrder.customer_name} • {createdOrder.customer_phone}
                </strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-stone-500">Địa chỉ:</span>
                <span className="text-stone-800 text-right">{createdOrder.shipping_address}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Phương thức TT:</span>
                <strong className="text-stone-900">{createdOrder.payment_method}</strong>
              </div>
              {createdOrder.discount_amount && createdOrder.discount_amount > 0 ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Giá gốc:</span>
                    <span className="text-stone-500 line-through">
                      {formatVND(createdOrder.subtotal_amount ?? createdOrder.total_amount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Ưu đãi áp dụng:</span>
                    <strong className="text-emerald-700">
                      -{formatVND(createdOrder.discount_amount)}
                      {createdOrder.promotion_name ? ` (${createdOrder.promotion_name})` : ""}
                    </strong>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between">
                <span className="text-stone-500">Tổng thanh toán:</span>
                <strong className="text-rose-700 text-sm">{formatVND(createdOrder.total_amount)}</strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href={`/tracking?code=${encodeURIComponent(createdOrder.order_code)}`}
                className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-amber-800 text-white font-bold text-xs shadow-xs transition-colors"
              >
                🔍 Tra Cứu Đơn Hàng
              </Link>
              {isAuthenticated && (
                <Link
                  href="/orders?tab=buy"
                  className="px-5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-semibold text-xs transition-colors"
                >
                  Xem Lịch Sử Đơn Hàng
                </Link>
              )}
              <button
                type="button"
                onClick={() => setCreatedOrder(null)}
                className="px-4 py-2 text-xs text-stone-500 hover:text-stone-800 underline cursor-pointer"
              >
                Đóng thông báo
              </button>
            </div>
          </div>
        )}

        {cartError && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
            ⚠️ {cartError}
          </div>
        )}

        {isLoading && items.length === 0 ? (
          <div className="py-16 text-center text-xs text-stone-500">
            <div className="w-8 h-8 rounded-full border-2 border-amber-700 border-t-transparent animate-spin mx-auto mb-2" />
            Đang tải giỏ hàng của bạn...
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 sm:p-14 border border-stone-200 text-center space-y-4">
            <span className="text-5xl block">🛒</span>
            <h2 className="text-xl font-serif font-bold text-stone-900">
              Giỏ hàng của bạn đang trống
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto">
              Bạn có thể thêm sản phẩm bán sẵn hoặc trang phục cho thuê để mua đứt, hoặc đặt may
              riêng theo số đo tại kênh May đo.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/products"
                className="px-6 py-2.5 rounded-xl bg-stone-900 hover:bg-amber-800 text-white text-xs font-bold transition-colors"
              >
                🛍️ Khám Phá Sản Phẩm
              </Link>
              <Link
                href="/rentals"
                className="px-5 py-2.5 rounded-xl border border-emerald-700 text-emerald-800 hover:bg-emerald-50 text-xs font-bold transition-colors"
              >
                👘 Thuê Trang Phục
              </Link>
              <Link
                href="/tailors"
                className="px-5 py-2.5 rounded-xl border border-amber-700 text-amber-900 hover:bg-amber-50 text-xs font-bold transition-colors"
              >
                ✂️ May Theo Yêu Cầu
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Cart Items List */}
            <div className="lg:col-span-7 space-y-4">
              {items.map((item) => {
                const isSelected = !deselectedIds.includes(item.id);
                const isBusy = busyItemId === item.id;
                const imgUrl = getProductImageUrl({
                  primary_image_url: item.product.primary_image_url,
                });

                return (
                  <div
                    key={item.id}
                    className={`p-4 sm:p-5 bg-white rounded-2xl border shadow-xs space-y-3 transition-colors ${
                      !item.is_available
                        ? "border-rose-300 bg-rose-50/30"
                        : isSelected
                          ? "border-amber-300"
                          : "border-stone-200/80 opacity-75"
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-3 sm:gap-5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectItem(item.id)}
                        className="mt-2 sm:mt-0 w-4 h-4 accent-amber-800 cursor-pointer flex-shrink-0"
                        aria-label={`Chọn ${item.product.name}`}
                      />

                      <Link
                        href={`/products/${item.product.slug || item.product_id}`}
                        className="relative w-20 h-24 sm:w-24 sm:h-28 rounded-xl overflow-hidden bg-stone-100 flex-shrink-0 border border-stone-200"
                      >
                        <img
                          src={imgUrl}
                          alt={item.product.name}
                          className="w-full h-full object-cover"
                        />
                      </Link>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.product.is_for_rent ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                              👘 Đồ cho thuê (Mua đứt)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200 text-[10px] font-bold">
                              🛍️ Sản phẩm bán sẵn
                            </span>
                          )}
                          {item.size && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold">
                              Size {item.size}
                            </span>
                          )}
                        </div>

                        <h3 className="font-semibold text-stone-900 text-sm sm:text-base truncate">
                          <Link
                            href={`/products/${item.product.slug || item.product_id}`}
                            className="hover:text-amber-800"
                          >
                            {item.product.name}
                          </Link>
                        </h3>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-sm font-black text-rose-600">
                            {formatVND(item.unit_price)}
                          </span>
                          {item.original_unit_price && item.original_unit_price > item.unit_price && (
                            <span className="text-xs text-stone-400 line-through">
                              {formatVND(item.original_unit_price)}
                            </span>
                          )}
                          {item.promotion_name && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold">
                              🏷️ {item.promotion_name}
                            </span>
                          )}
                          {item.product.is_for_rent && (
                            <Link
                              href={`/rentals?productId=${item.product_id}`}
                              className="text-[11px] font-semibold text-emerald-700 hover:underline"
                            >
                              Hoặc thuê {formatVND(item.product.rental_price_per_day)}/ngày →
                            </Link>
                          )}
                        </div>
                      </div>

                      {/* Quantity + Remove */}
                      <div className="flex flex-col items-end gap-2">
                        <div className="flex items-center border border-stone-300 rounded-lg overflow-hidden bg-white">
                          <button
                            type="button"
                            disabled={isBusy || item.quantity <= 1}
                            onClick={() => handleQuantityChange(item.id, item.quantity - 1)}
                            className="px-2.5 py-1 text-stone-600 hover:bg-stone-100 text-xs cursor-pointer disabled:opacity-40"
                          >
                            -
                          </button>
                          <span className="px-3 py-1 text-xs font-bold text-stone-800 min-w-[32px] text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuantityChange(item.id, item.quantity + 1)}
                            className="px-2.5 py-1 text-stone-600 hover:bg-stone-100 text-xs cursor-pointer disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-stone-900">
                            {formatVND(item.subtotal)}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRemoveItem(item.id)}
                            aria-label="Xóa sản phẩm"
                            className="text-stone-400 hover:text-rose-600 p-1 cursor-pointer transition-colors disabled:opacity-40"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>

                    {!item.is_available && (
                      <div className="p-2.5 rounded-xl bg-rose-100/80 border border-rose-200 text-rose-900 text-xs font-medium">
                        ⚠️ {item.unavailable_reason || "Sản phẩm tạm thời không khả dụng để mua đứt."}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-2 flex justify-between items-center">
                <Link href="/products" className="text-xs sm:text-sm text-stone-600 hover:text-stone-900 underline">
                  ← Tiếp tục khám phá sản phẩm
                </Link>
              </div>
            </div>

            {/* Order Summary & Checkout Form */}
            <div className="lg:col-span-5">
              <form
                onSubmit={handleCheckout}
                className="p-6 bg-white rounded-3xl border border-stone-200/90 shadow-sm space-y-4 sticky top-24"
              >
                <h2 className="text-lg font-serif font-bold text-stone-900 border-b border-stone-100 pb-3">
                  Thông Tin Đặt Mua ({selectedCount} sản phẩm)
                </h2>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Họ và tên người nhận <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="w-full px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 focus:outline-none focus:ring-2 focus:ring-amber-700"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Số điện thoại <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0912345678"
                      className="w-full px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 focus:outline-none focus:ring-2 focus:ring-amber-700"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Địa chỉ giao hàng <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="Số nhà, đường, xã/phường, huyện, tỉnh..."
                      className="w-full px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 focus:outline-none focus:ring-2 focus:ring-amber-700"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Phương thức thanh toán
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { value: "COD", label: "🚚 COD" },
                          { value: "BANK_TRANSFER", label: "🏦 Chuyển khoản" },
                          { value: "VNPAY", label: "💳 VNPAY" },
                        ] as const
                      ).map((pm) => (
                        <button
                          key={pm.value}
                          type="button"
                          onClick={() => setPaymentMethod(pm.value)}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                            paymentMethod === pm.value
                              ? "border-amber-800 bg-amber-50 text-amber-950"
                              : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300"
                          }`}
                        >
                          {pm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Ghi chú đơn hàng (tùy chọn)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Giao giờ hành chính, đóng gói quà tặng..."
                      className="w-full px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 resize-none focus:outline-none focus:ring-2 focus:ring-amber-700"
                    />
                  </div>
                </div>

                <div className="space-y-2 text-xs text-stone-600 pt-2 border-t border-stone-100">
                  <div className="flex justify-between">
                    <span>Giá gốc ({selectedCount} sp)</span>
                    <span className="font-semibold text-stone-900">
                      {formatVND(selectedOriginalSubtotal)}
                    </span>
                  </div>
                  {selectedTotalDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Tiết kiệm khuyến mãi</span>
                      <span>-{formatVND(selectedTotalDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-start gap-2">
                    <span>Phí vận chuyển</span>
                    {settings.freeShippingEnabled ? (
                      selectedSubtotal >= settings.freeShippingThreshold ? (
                        <span className="text-emerald-700 font-semibold text-right">
                          Miễn phí toàn quốc
                          {settings.freeShippingThreshold > 0 && (
                            <span className="block text-[10px] font-normal text-stone-500">
                              Đạt ngưỡng {formatFreeShippingThresholdLabel(settings.freeShippingThreshold)}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-amber-800 font-semibold text-right">
                          Theo biểu phí ĐVVC
                          <span className="block text-[10px] font-normal text-amber-700">
                            Mua thêm{" "}
                            {formatVND(
                              Math.max(0, settings.freeShippingThreshold - selectedSubtotal)
                            )}{" "}
                            để được miễn ship
                          </span>
                        </span>
                      )
                    ) : (
                      <span className="text-stone-600 font-medium text-right">
                        Theo biểu phí đơn vị vận chuyển
                      </span>
                    )}
                  </div>
                </div>

                <div className="border-t border-stone-100 pt-3 flex justify-between items-baseline">
                  <span className="text-sm font-bold text-stone-900">Tổng thanh toán</span>
                  <span className="text-xl font-black text-rose-700">{formatVND(selectedSubtotal)}</span>
                </div>

                <button
                  type="submit"
                  disabled={isCheckingOut || selectedItems.length === 0 || hasUnavailableSelected}
                  className="w-full py-3.5 rounded-2xl bg-stone-900 hover:bg-amber-800 text-white font-bold text-xs sm:text-sm shadow-md transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCheckingOut ? "Đang xử lý đặt hàng..." : "Tiến Hành Đặt Hàng →"}
                </button>

                {!isAuthenticated && (
                  <p className="text-[11px] text-stone-500 text-center leading-normal">
                    Bạn đang mua với tư cách khách vãng lai.{" "}
                    <Link href="/login" className="text-amber-800 font-semibold underline">
                      Đăng nhập
                    </Link>{" "}
                    để tự động đồng bộ giỏ hàng &amp; lưu lịch sử đơn.
                  </p>
                )}
              </form>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
