"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/contexts/cart-context";
import { getErrorMessage } from "@/lib/errors";
import { formatVND } from "@/lib/utils";
import type { Product } from "@/types/product";
import {
  canBuyProduct,
  canRentProduct,
  canTailorProduct,
  getCategoryLabel,
  getProductImageUrl,
  getServicePricing,
} from "@/utils/product.utils";

export interface ProductCardProps {
  product: Product;
  className?: string;
}

export function ProductCard({ product, className }: ProductCardProps) {
  const { addItem } = useCart();
  const [isAdding, setIsAdding] = useState(false);
  const [isAdded, setIsAdded] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const allowBuy = canBuyProduct(product);
  const allowRent = canRentProduct(product);
  const allowTailor = canTailorProduct(product);
  const isTailorOnly = allowTailor && !allowBuy;

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!allowBuy || isAdding) return;

    setIsAdding(true);
    setAddError(null);
    try {
      await addItem({ product_id: Number(product.id), quantity: 1 });
      setIsAdded(true);
      setTimeout(() => setIsAdded(false), 2000);
    } catch (err) {
      setAddError(getErrorMessage(err, "Không thể thêm vào giỏ hàng."));
      setTimeout(() => setAddError(null), 3500);
    } finally {
      setIsAdding(false);
    }
  };

  const salePricing = getServicePricing(product, "BUY");
  const rentalPricing = getServicePricing(product, "RENT");
  const tailorPricing = getServicePricing(product, "TAILOR");
  const primaryPricing = isTailorOnly
    ? tailorPricing
    : allowBuy
      ? salePricing
      : allowRent
        ? rentalPricing
        : salePricing;

  const discount =
    Math.max(
      salePricing.is_on_sale ? salePricing.discount_percent : 0,
      rentalPricing.is_on_sale ? rentalPricing.discount_percent : 0,
      tailorPricing.is_on_sale ? tailorPricing.discount_percent : 0
    ) || null;

  const imageUrl = getProductImageUrl(product);
  const soldCount = product.soldCount ?? 0;

  return (
    <div
      className={`group relative flex flex-col bg-white rounded-xl overflow-hidden border border-stone-200 hover:border-amber-600 hover:shadow-lg transition-all duration-200 ${
        className || ""
      }`}
    >
      {/* Product Image Container */}
      <Link
        href={`/products/${product.slug || product.id}`}
        className="relative block aspect-4/5 overflow-hidden bg-stone-100"
      >
        <img
          src={imageUrl}
          alt={product.name}
          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300 ease-out"
          loading="lazy"
        />

        {/* Mall / Yêu thích Tag */}
        {product.isOfficial && (
          <div className="absolute top-2 left-2 z-10">
            <span className="bg-rose-700 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-sm tracking-wider uppercase shadow-xs">
              MALL
            </span>
          </div>
        )}

        {/* Discount Ribbon Tag (Top Right) */}
        {discount && discount > 0 && (
          <div className="absolute top-0 right-0 z-10 bg-amber-400 text-amber-950 px-2 py-1 rounded-bl-lg font-black text-xs text-center shadow-xs leading-tight">
            <span>-{discount}%</span>
            <span className="block text-[8px] font-semibold uppercase tracking-tighter text-amber-900">
              GIẢM
            </span>
          </div>
        )}

        {/* Badge Cho thuê / May đo */}
        <div className="absolute bottom-2 left-2 z-10 flex flex-wrap items-center gap-1">
          {allowRent && (
            <div className="flex items-center gap-1 bg-emerald-700/90 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-full shadow-xs">
              <span>👘</span> Thuê {formatVND(rentalPricing.final_price)}/ng
              {rentalPricing.is_on_sale && (
                <span className="text-amber-300 font-black">(-{rentalPricing.discount_percent}%)</span>
              )}
            </div>
          )}
          {allowTailor && (
            <div className="flex items-center gap-1 bg-amber-800/90 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-full shadow-xs">
              <span>✂️</span> May theo yêu cầu
            </div>
          )}
        </div>
      </Link>

      {/* Product Content Body */}
      <div className="p-3 sm:p-3.5 flex flex-col flex-1 justify-between gap-2">
        <div>
          {/* Category Tag */}
          <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block mb-1">
            {getCategoryLabel(product.category)}
          </span>

          {/* Product Title (2 lines clamp) */}
          <h3 className="text-xs sm:text-sm font-semibold text-stone-900 line-clamp-2 leading-snug group-hover:text-amber-800 transition-colors">
            <Link href={`/products/${product.slug || product.id}`}>{product.name}</Link>
          </h3>
        </div>

        {/* Price & Sold Information */}
        <div className="pt-2 border-t border-stone-100 space-y-1.5">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-sm sm:text-base font-black text-rose-600">
              {formatVND(primaryPricing.final_price)}
              {!allowBuy && !isTailorOnly && allowRent ? "/ngày" : ""}
            </span>
            {primaryPricing.is_on_sale && primaryPricing.original_price > primaryPricing.final_price && (
              <span className="text-[11px] text-stone-400 line-through">
                {formatVND(primaryPricing.original_price)}
              </span>
            )}
          </div>
          {primaryPricing.is_on_sale && primaryPricing.promotion_name && (
            <span className="inline-block text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded line-clamp-1">
              🏷️ {primaryPricing.promotion_name}
            </span>
          )}

          {/* Rating, Sold Count */}
          <div className="flex items-center justify-between text-[11px] text-stone-500 pt-0.5">
            <div className="flex items-center gap-1">
              <span className="text-amber-500 text-xs">★</span>
              <span className="font-semibold text-stone-700">{product.rating || 5.0}</span>
              <span className="text-stone-300">|</span>
              <span>
                Đã bán {soldCount > 1000 ? `${(soldCount / 1000).toFixed(1)}k` : soldCount}
              </span>
            </div>

            <span className="text-[10px] text-stone-400">
              {isTailorOnly ? "May theo số đo" : `Kho: ${product.stock ?? 0}`}
            </span>
          </div>

          {addError && (
            <p className="text-[10px] text-rose-600 font-medium leading-tight">
              ⚠️ {addError}
            </p>
          )}

          {/* Action CTA by Service Type */}
          {isTailorOnly ? (
            <Link
              href={`/tailors?productId=${product.id}`}
              className="w-full mt-2 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-1.5 bg-amber-700 text-white hover:bg-amber-800"
            >
              <span>✂️ Đặt may theo số đo</span>
            </Link>
          ) : allowBuy ? (
            <div className="flex items-center gap-1.5 mt-2">
              <button
                type="button"
                disabled={isAdding || (product.stock ?? 0) <= 0}
                onClick={handleAddToCart}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed ${
                  isAdded
                    ? "bg-emerald-600 text-white"
                    : "bg-stone-100 text-stone-800 hover:bg-stone-900 hover:text-white"
                }`}
              >
                <span>
                  {isAdding
                    ? "Đang thêm..."
                    : isAdded
                      ? "✓ Đã thêm"
                      : (product.stock ?? 0) <= 0
                        ? "Hết hàng mua"
                        : "🛒 Thêm vào giỏ"}
                </span>
              </button>
              {allowRent && (
                <Link
                  href={`/rentals?productId=${product.id}`}
                  title="Đặt lịch thuê trang phục này"
                  className="py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-700 hover:text-white transition-colors"
                >
                  👘 Thuê
                </Link>
              )}
            </div>
          ) : allowRent ? (
            <Link
              href={`/rentals?productId=${product.id}`}
              className="w-full mt-2 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-1.5 bg-emerald-700 text-white hover:bg-emerald-800"
            >
              <span>👘 Đặt thuê ngay</span>
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default ProductCard;
