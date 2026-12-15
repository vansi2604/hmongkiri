"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { tailorService } from "@/services/tailor.service";
import { productService } from "@/services/product.service";
import { mediaService } from "@/services/media.service";
import { getErrorMessage } from "@/lib/errors";
import { formatVND } from "@/lib/utils";
import { canTailorProduct, getProductImageUrl } from "@/utils/product.utils";
import { MediaFolder, validatePublicImageFile } from "@/types/media";
import type { Product } from "@/types/product";
import type { TailorOrderResponse, TailorPaymentMethod } from "@/types/tailor";

export default function TailorBookingPage() {
  const { user, isAuthenticated } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const paymentProofInputRef = useRef<HTMLInputElement>(null);

  // Danh sách mẫu may đo theo yêu cầu từ API (CUSTOM_TAILOR)
  const [tailorProducts, setTailorProducts] = useState<Product[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [selectedProductId, setSelectedProductId] = useState<number | "CUSTOM" | null>(null);

  // Form State
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [customDesignCode, setCustomDesignCode] = useState("");
  const [designImageUrl, setDesignImageUrl] = useState("");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<TailorPaymentMethod>("BANK_TRANSFER");

  // Measurements State
  const [height, setHeight] = useState<number | "">(160);
  const [weight, setWeight] = useState<number | "">(50);
  const [bust, setBust] = useState<number | "">(86);
  const [waist, setWaist] = useState<number | "">(66);
  const [hips, setHips] = useState<number | "">(90);
  const [shoulderWidth, setShoulderWidth] = useState<number | "">(38);
  const [armLength, setArmLength] = useState<number | "">(54);
  const [dressLength, setDressLength] = useState<number | "">(110);
  const [extraNotes, setExtraNotes] = useState("");
  const [notes, setNotes] = useState("");

  // UI & Payment step status
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<TailorOrderResponse | null>(null);
  const [paymentProofUrl, setPaymentProofUrl] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [isUploadingProof, setIsUploadingProof] = useState(false);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [isRefreshingOrder, setIsRefreshingOrder] = useState(false);
  const [paymentFeedback, setPaymentFeedback] = useState<string | null>(null);

  // Nạp danh sách sản phẩm may theo yêu cầu (CUSTOM_TAILOR)
  useEffect(() => {
    let ignore = false;
    const loadTailorProducts = async () => {
      setIsLoadingProducts(true);
      try {
        const list = await productService.getProducts({
          category: "CUSTOM_TAILOR",
          limit: 100,
        });
        const filtered = (list || []).filter((p) => canTailorProduct(p));
        if (ignore) return;
        setTailorProducts(filtered);

        let initialSelection: number | "CUSTOM" = "CUSTOM";
        if (typeof window !== "undefined") {
          const pid = new URLSearchParams(window.location.search).get("productId");
          const matched = pid ? filtered.find((p) => String(p.id) === pid) : undefined;
          if (matched) {
            initialSelection = Number(matched.id);
          } else if (filtered.length > 0) {
            initialSelection = Number(filtered[0].id);
          }
        } else if (filtered.length > 0) {
          initialSelection = Number(filtered[0].id);
        }
        setSelectedProductId(initialSelection);
      } catch (err) {
        console.error("Lỗi nạp danh sách mẫu may đo:", err);
        if (!ignore) setSelectedProductId("CUSTOM");
      } finally {
        if (!ignore) setIsLoadingProducts(false);
      }
    };
    loadTailorProducts();
    return () => {
      ignore = true;
    };
  }, []);

  // Prefill user data if logged in
  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      if (user.profile?.full_name) setCustomerName((prev) => prev || user.profile?.full_name || "");
      if (user.phone) setCustomerPhone((prev) => prev || user.phone || "");
      if (user.profile?.address) setCustomerAddress((prev) => prev || user.profile?.address || "");
    }, 0);
    return () => clearTimeout(timer);
  }, [user]);

  const selectedProduct =
    typeof selectedProductId === "number"
      ? tailorProducts.find((p) => Number(p.id) === selectedProductId) || null
      : null;

  // Upload custom design image (Public upload folder "tailors")
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validatePublicImageFile(file, 5);
    if (validationError) {
      setErrorMessage(validationError);
      e.target.value = "";
      return;
    }

    setIsUploadingImage(true);
    setErrorMessage(null);
    try {
      const media = await mediaService.upload(
        file,
        MediaFolder.TAILORS,
        "Mẫu thiết kế may đo riêng"
      );
      setDesignImageUrl(media.url);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể tải lên ảnh mẫu thiết kế."));
    } finally {
      setIsUploadingImage(false);
      e.target.value = "";
    }
  };

  // Upload ảnh biên lai chuyển khoản vào thư mục riêng tư (private/payment-proofs)
  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validatePublicImageFile(file, 5);
    if (validationError) {
      setErrorMessage(validationError);
      e.target.value = "";
      return;
    }

    setIsUploadingProof(true);
    setErrorMessage(null);
    setPaymentFeedback(null);
    try {
      const media = await mediaService.upload(
        file,
        MediaFolder.PAYMENT_PROOFS,
        "Biên lai thanh toán may đo"
      );
      setPaymentProofUrl(media.url);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể tải lên ảnh biên lai."));
    } finally {
      setIsUploadingProof(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (selectedProductId === "CUSTOM" && !customDesignCode.trim()) {
      setErrorMessage("Vui lòng nhập tên hoặc mã mẫu thiết kế riêng.");
      return;
    }

    if (!customerPhone.trim()) {
      setErrorMessage("Vui lòng nhập số điện thoại để nhân viên liên hệ và giao hàng.");
      return;
    }

    if (!customerAddress.trim()) {
      setErrorMessage("Vui lòng nhập địa chỉ giao trang phục sau khi may hoàn thành.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await tailorService.createTailorOrder({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_address: customerAddress.trim(),
        product_id: selectedProduct ? Number(selectedProduct.id) : undefined,
        design_code: selectedProduct
          ? selectedProduct.slug
          : customDesignCode.trim() || "THIET_KE_RIENG",
        design_image_url:
          designImageUrl ||
          (selectedProduct ? selectedProduct.primary_image_url || undefined : undefined),
        payment_method: paymentMethod,
        height: typeof height === "number" ? height : undefined,
        weight: typeof weight === "number" ? weight : undefined,
        measurements: {
          height: typeof height === "number" ? height : undefined,
          weight: typeof weight === "number" ? weight : undefined,
          bust: typeof bust === "number" ? bust : undefined,
          waist: typeof waist === "number" ? waist : undefined,
          hips: typeof hips === "number" ? hips : undefined,
          shoulder_width: typeof shoulderWidth === "number" ? shoulderWidth : undefined,
          arm_length: typeof armLength === "number" ? armLength : undefined,
          dress_length: typeof dressLength === "number" ? dressLength : undefined,
          extra_notes: extraNotes.trim() || undefined,
        },
        notes: notes.trim() || undefined,
      });

      setCreatedOrder(res);
      setPaymentProofUrl("");
      setPaymentNote("");
      setPaymentFeedback(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể gửi yêu cầu may đo. Vui lòng thử lại."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdOrder) return;
    setIsSubmittingPayment(true);
    setErrorMessage(null);
    setPaymentFeedback(null);

    try {
      const updated = await tailorService.submitTailorPayment(createdOrder.id, {
        payment_method: paymentMethod,
        payment_proof_url: paymentProofUrl || undefined,
        payment_note: paymentNote.trim() || `CK don may ${createdOrder.order_code}`,
      });
      setCreatedOrder(updated);
      setPaymentFeedback(
        "Đã ghi nhận thông tin thanh toán! Nhân viên sẽ đối soát và chuyển xưởng tiến hành may ngay."
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể gửi xác nhận thanh toán."));
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const handleRefreshOrderStatus = async () => {
    if (!createdOrder || isRefreshingOrder) return;
    setIsRefreshingOrder(true);
    setErrorMessage(null);
    try {
      const fresh = await tailorService.getOrderByCode(createdOrder.order_code);
      setCreatedOrder(fresh);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể làm mới trạng thái đơn may đo."));
    } finally {
      setIsRefreshingOrder(false);
    }
  };

  return (
    <main className="min-h-screen py-8 sm:py-12 bg-[#faf8f5]">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-stone-500 mb-4">
          <Link href="/" className="hover:text-amber-800 transition-colors">
            Trang Chủ
          </Link>
          <span>/</span>
          <span className="text-amber-900 font-bold">May Đo Theo Yêu Cầu</span>
        </nav>

        {/* Hero Banner Header */}
        <div className="bg-gradient-to-r from-stone-900 via-amber-950 to-stone-900 text-white rounded-3xl p-6 sm:p-10 shadow-lg border border-stone-800 mb-8 relative overflow-hidden">
          <div className="relative z-10 max-w-3xl space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-600/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold tracking-wider uppercase">
              ✂️ Quy trình: Gửi số đo → Thanh toán trước → May đo → Giao hàng
            </span>
            <h1 className="text-2xl sm:text-4xl font-serif font-black tracking-tight leading-tight">
              May Đo Trang Phục H&apos;Mông Theo Yêu Cầu
            </h1>
            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
              Chọn mẫu thiết kế may đo, cung cấp số đo cơ thể và địa chỉ nhận hàng. Sau khi hoàn tất
              thanh toán trước giá trang phục, nghệ nhân Sa Pa &amp; Bắc Hà sẽ cắt may và giao tận nơi.
            </p>
          </div>
        </div>

        {/* BƯỚC THANH TOÁN TRƯỚC & THEO DÕI SAU KHI TẠO ĐƠN */}
        {createdOrder ? (
          <div className="bg-white rounded-3xl p-6 sm:p-10 border border-amber-200 shadow-md max-w-2xl mx-auto space-y-6">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-2xl mx-auto">
                {createdOrder.payment_status === "PAID" ? "✓" : "💳"}
              </div>
              <h2 className="text-2xl font-serif font-black text-stone-900">
                {createdOrder.payment_status === "PAID"
                  ? "Đã Thanh Toán — Sẵn Sàng May Đo!"
                  : createdOrder.payment_status === "PENDING_VERIFICATION"
                    ? "Đã Gửi Xác Nhận Thanh Toán"
                    : "Tiếp Nhận Yêu Cầu — Vui Lòng Thanh Toán Trước"}
              </h2>
              <p className="text-xs sm:text-sm text-stone-600">
                Mã đơn may đo:{" "}
                <strong className="text-amber-900 font-mono text-base">
                  {createdOrder.order_code}
                </strong>
              </p>
            </div>

            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                ⚠️ {errorMessage}
              </div>
            )}
            {paymentFeedback && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                ✓ {paymentFeedback}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 text-xs space-y-2">
              <div className="flex justify-between gap-4">
                <span className="text-stone-500">Mẫu trang phục:</span>
                <span className="font-bold text-stone-900 text-right">
                  {createdOrder.product_name || createdOrder.design_code}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-stone-500">Địa chỉ giao hàng:</span>
                <span className="font-medium text-stone-800 text-right">
                  {createdOrder.customer_address || "Chưa cập nhật"}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-stone-500">Giá trang phục (Thanh toán trước):</span>
                <span className="font-black text-rose-700 text-sm">
                  {createdOrder.total_amount > 0
                    ? formatVND(createdOrder.total_amount)
                    : "Chờ nhân viên báo giá"}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-stone-500">Trạng thái thanh toán:</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">
                  {createdOrder.payment_status === "PAID"
                    ? "ĐÃ THANH TOÁN"
                    : createdOrder.payment_status === "PENDING_VERIFICATION"
                      ? "CHỜ ĐỐI SOÁT CHUYỂN KHOẢN"
                      : "CHƯA THANH TOÁN"}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-stone-500">Tiến độ xưởng:</span>
                <span className="font-semibold text-stone-800">{createdOrder.status}</span>
              </div>
              {(createdOrder.shipping_carrier || createdOrder.tracking_code) && (
                <div className="flex justify-between gap-4 pt-1 border-t border-stone-200">
                  <span className="text-stone-500">Vận chuyển:</span>
                  <span className="font-semibold text-blue-800 text-right">
                    {createdOrder.shipping_carrier || "ĐVVC"}
                    {createdOrder.tracking_code ? ` • ${createdOrder.tracking_code}` : ""}
                  </span>
                </div>
              )}
              {createdOrder.staff_notes && (
                <div className="pt-1 border-t border-stone-200 text-stone-600">
                  <span className="text-stone-500 block">Ghi chú từ xưởng:</span>
                  <span className="italic">{createdOrder.staff_notes}</span>
                </div>
              )}
            </div>

            {createdOrder.total_amount <= 0 && (
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 space-y-2">
                <p className="font-bold">⏳ Mẫu thiết kế riêng đang chờ nhân viên báo giá</p>
                <p className="text-stone-600">
                  Sau khi xưởng báo giá, bạn bấm &ldquo;Làm mới trạng thái&rdquo; hoặc tra cứu mã{" "}
                  <strong className="font-mono">{createdOrder.order_code}</strong> tại mục Tra cứu đơn
                  để thanh toán trước giá trang phục.
                </p>
              </div>
            )}

            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleRefreshOrderStatus}
                disabled={isRefreshingOrder}
                className="px-4 py-1.5 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isRefreshingOrder ? "Đang cập nhật..." : "🔄 Làm mới trạng thái đơn"}
              </button>
            </div>

            {/* Khung thanh toán trước khi chưa PAID */}
            {createdOrder.total_amount > 0 && createdOrder.payment_status === "UNPAID" && (
              <form
                onSubmit={handleSubmitPayment}
                className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-4 text-xs"
              >
                <div className="space-y-1">
                  <h3 className="font-bold text-stone-900 text-sm">
                    Thông Tin Thanh Toán Trước ({formatVND(createdOrder.total_amount)})
                  </h3>
                  <p className="text-stone-600">
                    Xưởng chỉ bắt đầu cắt may sau khi nhận đủ thanh toán giá trang phục. Vui lòng
                    chuyển khoản kèm nội dung:{" "}
                    <strong className="font-mono text-amber-950">{createdOrder.order_code}</strong>
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-3.5 rounded-xl border border-amber-200/80">
                  <div>
                    <span className="text-[11px] text-stone-500 block">Ngân hàng / Hình thức</span>
                    <strong className="text-stone-900">
                      {createdOrder.payment_method === "VNPAY"
                        ? "Thanh toán VNPAY / Chuyển khoản"
                        : "Chuyển khoản ngân hàng (Vietcombank / MB)"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-stone-500 block">Nội dung chuyển khoản</span>
                    <strong className="font-mono text-rose-700">{createdOrder.order_code}</strong>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Mã giao dịch / Ghi chú chuyển khoản
                  </label>
                  <input
                    type="text"
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder={`VD: Đã CK ${formatVND(createdOrder.total_amount)} - ${createdOrder.order_code}`}
                    className="w-full px-3.5 py-2 rounded-xl border border-stone-300 bg-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="file"
                    ref={paymentProofInputRef}
                    onChange={handleProofUpload}
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => paymentProofInputRef.current?.click()}
                    disabled={isUploadingProof}
                    className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 font-semibold cursor-pointer"
                  >
                    {isUploadingProof ? "Đang tải biên lai..." : "📷 Đính kèm ảnh biên lai"}
                  </button>
                  {paymentProofUrl && (
                    <span className="text-emerald-700 font-semibold">✓ Đã đính kèm ảnh</span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingPayment}
                  className="w-full py-3 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingPayment
                    ? "Đang gửi xác nhận..."
                    : "Tôi Đã Thanh Toán Trước — Gửi Đối Soát"}
                </button>
              </form>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href={`/tracking?code=${encodeURIComponent(createdOrder.order_code)}`}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-stone-900 hover:bg-amber-800 text-white font-bold text-xs shadow-xs transition-colors text-center"
              >
                🔍 Tra Cứu Tiến Độ May &amp; Giao Hàng
              </Link>
              {isAuthenticated && (
                <Link
                  href="/orders?tab=tailors"
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-semibold text-xs transition-colors text-center"
                >
                  Xem Đơn May Đo Của Tôi
                </Link>
              )}
              <button
                type="button"
                onClick={() => setCreatedOrder(null)}
                className="w-full sm:w-auto px-4 py-2 text-xs text-stone-500 hover:text-stone-800 underline cursor-pointer"
              >
                Đặt may thêm mẫu khác
              </button>
            </div>
          </div>
        ) : (
          /* FORM ĐẶT MAY */
          <form onSubmit={handleSubmit} className="space-y-8">
            {errorMessage && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-center gap-2.5">
                <span>⚠️</span>
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Bước 1: Chọn sản phẩm may theo yêu cầu từ Catalog (CUSTOM_TAILOR) */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <div>
                  <span className="text-xs font-bold text-amber-800 uppercase tracking-wider block">
                    Bước 1
                  </span>
                  <h2 className="text-lg font-serif font-black text-stone-900">
                    Chọn Sản Phẩm May Theo Yêu Cầu
                  </h2>
                </div>
                <span className="text-xs font-semibold text-stone-500">
                  {tailorProducts.length} mẫu may đo
                </span>
              </div>

              {isLoadingProducts ? (
                <div className="py-10 text-center text-xs text-stone-500">
                  Đang tải các mẫu trang phục may đo...
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {tailorProducts.map((item) => {
                    const isSelected = selectedProductId === Number(item.id);
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedProductId(Number(item.id))}
                        className={`rounded-2xl p-3 border-2 transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? "border-amber-700 bg-amber-50/50 shadow-sm"
                            : "border-stone-200 bg-white hover:border-amber-400"
                        }`}
                      >
                        <div className="relative h-44 w-full rounded-xl overflow-hidden bg-stone-100 mb-2">
                          <img
                            src={getProductImageUrl(item)}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                          {isSelected && (
                            <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-700 text-white flex items-center justify-center text-xs font-bold shadow-xs">
                              ✓
                            </div>
                          )}
                        </div>
                        <div>
                          <h3 className="font-bold text-xs sm:text-sm text-stone-900 leading-snug">
                            {item.name}
                          </h3>
                          {item.description && (
                            <p className="text-[11px] text-stone-500 mt-0.5 line-clamp-2">
                              {item.description}
                            </p>
                          )}
                          <span className="font-black text-rose-700 text-xs sm:text-sm block mt-1.5">
                            {formatVND(item.price)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Tùy chọn mẫu riêng */}
              <div className="pt-4 border-t border-stone-100">
                <label className="flex items-center gap-2 cursor-pointer mb-3">
                  <input
                    type="radio"
                    name="designSelect"
                    checked={selectedProductId === "CUSTOM"}
                    onChange={() => setSelectedProductId("CUSTOM")}
                    className="accent-amber-700 w-4 h-4"
                  />
                  <span className="text-xs sm:text-sm font-bold text-stone-900">
                    Hoặc gửi mẫu thiết kế riêng ngoài danh sách (nhân viên báo giá trước khi thanh toán)
                  </span>
                </label>

                {selectedProductId === "CUSTOM" && (
                  <div className="pl-6 space-y-3">
                    <input
                      type="text"
                      value={customDesignCode}
                      onChange={(e) => setCustomDesignCode(e.target.value)}
                      placeholder="Nhập tên hoặc mô tả mẫu thiết kế riêng..."
                      className="w-full px-4 py-2.5 text-xs bg-stone-50 border border-stone-300 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-700"
                    />
                  </div>
                )}

                <div className="mt-3 flex items-center gap-4">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingImage}
                    className="px-4 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 text-xs font-semibold cursor-pointer flex items-center gap-2"
                  >
                    <span>📷</span>
                    <span>{isUploadingImage ? "Đang tải ảnh..." : "Tải lên ảnh mẫu tham khảo (nếu có)"}</span>
                  </button>

                  {designImageUrl && (
                    <span className="text-xs text-emerald-700 font-semibold">
                      ✓ Đã tải ảnh lên thành công
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Bước 2: Thông số số đo cơ thể */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-xs space-y-4">
              <div className="border-b border-stone-100 pb-3">
                <span className="text-xs font-bold text-amber-800 uppercase tracking-wider block">
                  Bước 2
                </span>
                <h2 className="text-lg font-serif font-black text-stone-900">
                  Thông Số Cơ Thể &amp; Số Đo 3 Vòng (cm)
                </h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Chiều cao (cm) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    value={height}
                    onChange={(e) => setHeight(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3.5 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Cân nặng (kg) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    value={weight}
                    onChange={(e) => setWeight(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3.5 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Vòng 1 - Ngực (cm)
                  </label>
                  <input
                    type="number"
                    value={bust}
                    onChange={(e) => setBust(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3.5 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Vòng 2 - Eo (cm)
                  </label>
                  <input
                    type="number"
                    value={waist}
                    onChange={(e) => setWaist(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3.5 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Vòng 3 - Mông (cm)
                  </label>
                  <input
                    type="number"
                    value={hips}
                    onChange={(e) => setHips(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3.5 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Rộng vai (cm)
                  </label>
                  <input
                    type="number"
                    value={shoulderWidth}
                    onChange={(e) => setShoulderWidth(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3.5 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Dài tay áo (cm)
                  </label>
                  <input
                    type="number"
                    value={armLength}
                    onChange={(e) => setArmLength(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3.5 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Dài váy / Áo (cm)
                  </label>
                  <input
                    type="number"
                    value={dressLength}
                    onChange={(e) => setDressLength(e.target.value ? Number(e.target.value) : "")}
                    className="w-full px-3.5 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Đặc điểm vóc dáng hoặc yêu cầu riêng
                </label>
                <input
                  type="text"
                  value={extraNotes}
                  onChange={(e) => setExtraNotes(e.target.value)}
                  placeholder="Ví dụ: Eo nhỏ lưng dài, muốn may tùng váy xòe rộng..."
                  className="w-full px-4 py-2.5 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                />
              </div>
            </div>

            {/* Bước 3: Địa chỉ giao hàng & Phương thức thanh toán trước */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-200 shadow-xs space-y-4">
              <div className="border-b border-stone-100 pb-3">
                <span className="text-xs font-bold text-amber-800 uppercase tracking-wider block">
                  Bước 3
                </span>
                <h2 className="text-lg font-serif font-black text-stone-900">
                  Thông Tin Nhận Hàng &amp; Thanh Toán Trước
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Họ và tên người nhận <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Giàng Thị Hoa"
                    className="w-full px-4 py-2.5 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Số điện thoại liên hệ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0988 123 456"
                    className="w-full px-4 py-2.5 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Địa chỉ giao hàng sau khi may hoàn thành <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Số nhà, đường phố, xã/phường, huyện, tỉnh..."
                  className="w-full px-4 py-2.5 text-xs bg-stone-50 border border-stone-300 rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-stone-700">
                  Phương thức thanh toán trước giá trang phục <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("BANK_TRANSFER")}
                    className={`p-3 rounded-xl border text-left cursor-pointer ${
                      paymentMethod === "BANK_TRANSFER"
                        ? "border-amber-700 bg-amber-50 font-bold text-stone-900"
                        : "border-stone-200 bg-stone-50 text-stone-700"
                    }`}
                  >
                    🏦 Chuyển khoản ngân hàng (Thanh toán trước 100%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("VNPAY")}
                    className={`p-3 rounded-xl border text-left cursor-pointer ${
                      paymentMethod === "VNPAY"
                        ? "border-amber-700 bg-amber-50 font-bold text-stone-900"
                        : "border-stone-200 bg-stone-50 text-stone-700"
                    }`}
                  >
                    💳 Cổng thanh toán VNPAY (Thanh toán trước 100%)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Ghi chú thêm về chất liệu vải hoặc thời hạn nhận đồ
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Tôi muốn dùng vải lanh dệt tay cổ truyền, cần nhận trước ngày 20 tháng sau..."
                  className="w-full px-4 py-2.5 text-xs bg-stone-50 border border-stone-300 rounded-xl resize-none"
                />
              </div>
            </div>

            {/* Tổng kết & Nút gửi */}
            <div className="bg-white rounded-2xl p-5 border border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs space-y-0.5">
                <span className="text-stone-500 block">
                  {selectedProduct
                    ? `Mẫu đã chọn: ${selectedProduct.name}`
                    : "Mẫu thiết kế riêng (Báo giá trước khi thanh toán)"}
                </span>
                <strong className="text-base text-rose-700">
                  {selectedProduct
                    ? `Thanh toán trước: ${formatVND(selectedProduct.price)}`
                    : "Chờ báo giá"}
                </strong>
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto px-8 py-3.5 bg-stone-900 hover:bg-amber-800 text-white font-bold rounded-2xl text-xs sm:text-sm shadow-md transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? "Đang gửi yêu cầu..." : "Gửi Yêu Cầu & Thanh Toán Trước →"}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
