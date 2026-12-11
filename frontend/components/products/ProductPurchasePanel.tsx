"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/contexts/cart-context";
import { getErrorMessage } from "@/lib/errors";

interface ProductPurchasePanelProps {
  productId: number;
  stock: number;
  allowBuy: boolean;
  allowRent: boolean;
  allowTailor: boolean;
}

const SIZE_OPTIONS = ["S", "M", "L", "XL", "Freesize"];

export function ProductPurchasePanel({
  productId,
  stock,
  allowBuy,
  allowRent,
  allowTailor,
}: ProductPurchasePanelProps) {
  const router = useRouter();
  const { addItem } = useCart();

  const [selectedSize, setSelectedSize] = useState<string>("M");
  const [quantity, setQuantity] = useState<number>(1);
  const [isAdding, setIsAdding] = useState<boolean>(false);
  const [isBuyingNow, setIsBuyingNow] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const maxStock = Math.max(1, stock);
  const isOutOfStock = stock <= 0;

  const handleDecrease = () => {
    setQuantity((prev) => Math.max(1, prev - 1));
  };

  const handleIncrease = () => {
    setQuantity((prev) => Math.min(maxStock, prev + 1));
  };

  const handleAddToCart = async () => {
    if (!allowBuy || isAdding || isBuyingNow) return;
    setIsAdding(true);
    setFeedback(null);
    setErrorMessage(null);
    try {
      await addItem({
        product_id: productId,
        quantity,
        size: selectedSize,
      });
      setFeedback(`Đã thêm ${quantity} sản phẩm (Size ${selectedSize}) vào giỏ hàng!`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể thêm sản phẩm vào giỏ hàng."));
    } finally {
      setIsAdding(false);
    }
  };

  const handleBuyNow = async () => {
    if (!allowBuy || isAdding || isBuyingNow) return;
    setIsBuyingNow(true);
    setFeedback(null);
    setErrorMessage(null);
    try {
      await addItem({
        product_id: productId,
        quantity,
        size: selectedSize,
      });
      router.push("/cart");
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể thêm sản phẩm để mua ngay."));
      setIsBuyingNow(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Nếu hỗ trợ mua đứt (Bán sẵn hoặc Cho thuê mua đứt) -> hiện chọn Size & Số lượng */}
      {allowBuy ? (
        <>
          <div className="flex items-start gap-4 text-xs py-2 border-t border-stone-100">
            <span className="text-stone-500 font-medium w-24 flex-shrink-0 pt-1.5">
              Kích Cỡ:
            </span>
            <div className="flex flex-wrap gap-2">
              {SIZE_OPTIONS.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSelectedSize(sz)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    selectedSize === sz
                      ? "border-amber-800 bg-amber-50 text-amber-900"
                      : "border-stone-200 bg-white text-stone-700 hover:border-stone-400"
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs py-2 border-t border-stone-100">
            <span className="text-stone-500 font-medium w-24 flex-shrink-0">Số Lượng:</span>
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-stone-300 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={handleDecrease}
                  disabled={quantity <= 1 || isOutOfStock}
                  className="px-3 py-1.5 text-stone-600 hover:bg-stone-100 cursor-pointer disabled:opacity-40"
                >
                  -
                </button>
                <span className="px-4 py-1.5 font-bold text-stone-900 bg-white min-w-[40px] text-center">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={handleIncrease}
                  disabled={quantity >= maxStock || isOutOfStock}
                  className="px-3 py-1.5 text-stone-600 hover:bg-stone-100 cursor-pointer disabled:opacity-40"
                >
                  +
                </button>
              </div>
              <span className="text-stone-500 text-[11px]">
                {!isOutOfStock
                  ? `${stock} sản phẩm có sẵn trong kho`
                  : "Tạm hết hàng mua đứt"}
              </span>
            </div>
          </div>
        </>
      ) : allowTailor ? (
        <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs space-y-2">
          <p className="font-bold text-amber-950">
            ✂️ Quy trình đặt may theo yêu cầu:
          </p>
          <ol className="list-decimal list-inside space-y-1 text-stone-700">
            <li>Gửi yêu cầu kèm số đo cơ thể &amp; địa chỉ nhận hàng</li>
            <li>Thanh toán trước 100% giá trang phục (BANK_TRANSFER / VNPAY)</li>
            <li>Xưởng nghệ nhân Sa Pa / Bắc Hà tiến hành cắt may</li>
            <li>Đóng gói và giao hàng tận nơi sau khi hoàn thành</li>
          </ol>
        </div>
      ) : null}

      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          ⚠️ {errorMessage}
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between gap-2">
          <span>✓ {feedback}</span>
          <Link href="/cart" className="font-bold underline text-emerald-900 whitespace-nowrap">
            Xem giỏ hàng →
          </Link>
        </div>
      )}

      {/* CTA Buttons theo nhóm dịch vụ */}
      <div className="flex flex-col sm:flex-row items-center gap-3 pt-4 border-t border-stone-100">
        {allowBuy && (
          <>
            <button
              type="button"
              disabled={isOutOfStock || isAdding || isBuyingNow}
              onClick={handleAddToCart}
              className="w-full sm:flex-1 py-3 px-4 rounded-xl border-2 border-rose-600 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>🛒</span>
              <span>
                {isAdding
                  ? "Đang thêm..."
                  : isOutOfStock
                    ? "Tạm hết hàng"
                    : "Thêm Vào Giỏ Hàng"}
              </span>
            </button>

            <button
              type="button"
              disabled={isOutOfStock || isAdding || isBuyingNow}
              onClick={handleBuyNow}
              className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>⚡</span>
              <span>{isBuyingNow ? "Đang chuyển..." : "Mua Đứt Ngay"}</span>
            </button>
          </>
        )}

        {allowRent && (
          <Link
            href={`/rentals?productId=${productId}`}
            className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs sm:text-sm shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2 text-center"
          >
            <span>👘</span>
            <span>Thuê Trang Phục</span>
          </Link>
        )}

        {allowTailor && (
          <Link
            href={`/tailors?productId=${productId}`}
            className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs sm:text-sm shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2 text-center"
          >
            <span>✂️</span>
            <span>Đặt May Theo Số Đo</span>
          </Link>
        )}
      </div>
    </div>
  );
}
