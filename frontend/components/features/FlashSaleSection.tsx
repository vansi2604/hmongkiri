"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { formatVND } from "@/lib/utils";
import { productService } from "@/services/product.service";
import { promotionService } from "@/services/promotion.service";
import type { Product } from "@/types/product";
import type { Promotion, ServicePricingInfo } from "@/types/promotion";
import { getProductImageUrl, getServicePricing } from "@/utils/product.utils";

interface FlashSaleSectionProps {
  products?: Product[];
}

function parseUtcIso(value?: string | null): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const hasTz = /(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed);
  const d = new Date(hasTz ? trimmed : `${trimmed}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function getBestDisplayPricing(product: Product): {
  mode: "BUY" | "RENT" | "TAILOR";
  pricing: ServicePricingInfo;
} {
  const candidates: Array<{ mode: "BUY" | "RENT" | "TAILOR"; pricing: ServicePricingInfo }> = [
    { mode: "BUY", pricing: getServicePricing(product, "BUY") },
    { mode: "RENT", pricing: getServicePricing(product, "RENT") },
    { mode: "TAILOR", pricing: getServicePricing(product, "TAILOR") },
  ];
  const onSale = candidates.filter((c) => c.pricing.is_on_sale);
  if (onSale.length > 0) {
    onSale.sort((a, b) => b.pricing.discount_percent - a.pricing.discount_percent);
    return onSale[0];
  }
  return candidates[0];
}

export function FlashSaleSection({ products: initialProducts }: FlashSaleSectionProps) {
  const [products, setProducts] = useState<Product[]>(initialProducts || []);
  const [activePromotions, setActivePromotions] = useState<Promotion[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Nạp chiến dịch & sản phẩm đang giảm giá thật từ Backend API
  useEffect(() => {
    let ignore = false;
    const fetchData = async () => {
      try {
        const [promos, onSaleProds] = await Promise.all([
          promotionService.getActivePromotions().catch(() => [] as Promotion[]),
          initialProducts && initialProducts.length > 0
            ? Promise.resolve(initialProducts)
            : productService.getProducts({ on_sale: true, limit: 12 }).catch(() => [] as Product[]),
        ]);
        if (ignore) return;
        setActivePromotions(promos);
        if (!initialProducts || initialProducts.length === 0) {
          setProducts(onSaleProds);
        }
      } catch (err) {
        console.warn("Không thể tải dữ liệu khuyến mãi:", err);
      }
    };
    void fetchData();
    return () => {
      ignore = true;
    };
  }, [initialProducts]);

  // Chọn chiến dịch tiêu biểu (ưu tiên FLASH_SALE đang chạy có end_at)
  const featuredPromo = useMemo(() => {
    if (activePromotions.length === 0) return null;
    const flashWithEnd = activePromotions.find((p) => p.promo_type === "FLASH_SALE" && p.end_at);
    if (flashWithEnd) return flashWithEnd;
    const anyFlash = activePromotions.find((p) => p.promo_type === "FLASH_SALE");
    if (anyFlash) return anyFlash;
    return activePromotions.find((p) => p.end_at) || activePromotions[0];
  }, [activePromotions]);

  const targetEndAt = useMemo(() => {
    if (featuredPromo?.end_at) return parseUtcIso(featuredPromo.end_at);
    for (const p of products) {
      const endStr =
        p.sale_pricing?.promotion_end_at ||
        p.rental_pricing?.promotion_end_at ||
        p.tailor_pricing?.promotion_end_at;
      const parsed = parseUtcIso(endStr);
      if (parsed) return parsed;
    }
    return null;
  }, [featuredPromo, products]);

  // Đồng hồ đếm ngược thời gian thực theo end_at của chiến dịch
  useEffect(() => {
    if (!targetEndAt) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [targetEndAt]);

  const timeLeft = useMemo(() => {
    if (!targetEndAt) return null;
    const diffSec = Math.max(0, Math.floor((targetEndAt.getTime() - nowMs) / 1000));
    const days = Math.floor(diffSec / 86400);
    const hours = Math.floor((diffSec % 86400) / 3600);
    const minutes = Math.floor((diffSec % 3600) / 60);
    const seconds = diffSec % 60;
    return { days, hours, minutes, seconds, expired: diffSec <= 0 };
  }, [targetEndAt, nowMs]);

  const flashSaleItems = useMemo(() => {
    return products
      .filter((p) => getBestDisplayPricing(p).pricing.is_on_sale)
      .slice(0, 6);
  }, [products]);

  const formatDigits = (num: number) => num.toString().padStart(2, "0");

  if (flashSaleItems.length === 0) {
    return null;
  }

  const sectionTitle = featuredPromo?.name || "ƯU ĐÃI & FLASH SALE";
  const viewAllHref = featuredPromo
    ? `/products?promotion_id=${featuredPromo.id}`
    : "/products?on_sale=true";

  return (
    <section id="flash-sale" className="py-6 bg-white border-b border-stone-200">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Flash Sale Header with Real Campaign Countdown */}
        <div className="bg-gradient-to-r from-amber-900 via-rose-900 to-amber-950 rounded-2xl p-4 sm:p-5 text-white shadow-sm mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1.5 text-lg sm:text-2xl font-black text-amber-400 uppercase tracking-wider">
                <span className="animate-bounce">⚡</span>
                <span>{sectionTitle}</span>
              </div>

              {timeLeft && !timeLeft.expired ? (
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <span className="text-stone-300 mr-1 text-xs font-medium">Kết thúc trong:</span>
                  {timeLeft.days > 0 && (
                    <>
                      <span className="bg-black/60 px-2 py-1 rounded-md text-amber-400 font-mono text-sm">
                        {timeLeft.days}N
                      </span>
                      <span>:</span>
                    </>
                  )}
                  <span className="bg-black/60 px-2 py-1 rounded-md text-amber-400 font-mono text-sm">
                    {formatDigits(timeLeft.hours)}
                  </span>
                  <span>:</span>
                  <span className="bg-black/60 px-2 py-1 rounded-md text-amber-400 font-mono text-sm">
                    {formatDigits(timeLeft.minutes)}
                  </span>
                  <span>:</span>
                  <span className="bg-black/60 px-2 py-1 rounded-md text-amber-400 font-mono text-sm">
                    {formatDigits(timeLeft.seconds)}
                  </span>
                </div>
              ) : (
                <span className="bg-black/40 px-2.5 py-1 rounded-md text-amber-300 text-xs font-bold">
                  🔥 Đang diễn ra
                </span>
              )}
            </div>

            <Link
              href={viewAllHref}
              className="text-xs sm:text-sm font-semibold text-amber-300 hover:text-white flex items-center gap-1 self-start sm:self-auto"
            >
              <span>Xem Tất Cả Ưu Đãi</span>
              <span>→</span>
            </Link>
          </div>
        </div>

        {/* Flash Sale Product Row / Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3 sm:gap-4">
          {flashSaleItems.map((product) => {
            const { mode, pricing } = getBestDisplayPricing(product);
            const imageUrl = getProductImageUrl(product);
            const suffix = mode === "RENT" ? "/ngày" : "";

            return (
              <Link
                key={product.id}
                href={`/products/${product.slug || product.id}`}
                className="group relative flex flex-col bg-white rounded-xl overflow-hidden border border-rose-100 hover:border-rose-400 hover:shadow-md transition-all p-2.5 sm:p-3"
              >
                {/* Discount Ribbon */}
                {pricing.discount_percent > 0 && (
                  <div className="absolute top-2 right-2 z-10 bg-amber-400 text-amber-950 font-black text-[11px] px-1.5 py-0.5 rounded-md shadow-xs">
                    -{pricing.discount_percent}%
                  </div>
                )}

                {/* Product Image */}
                <div className="relative aspect-square rounded-lg overflow-hidden bg-stone-100 mb-2.5">
                  <img
                    src={imageUrl}
                    alt={product.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                </div>

                {/* Product Title */}
                <h3 className="text-xs font-semibold text-stone-900 line-clamp-1 group-hover:text-amber-800">
                  {product.name}
                </h3>

                {/* Price */}
                <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-sm sm:text-base font-bold text-rose-600">
                    {formatVND(pricing.final_price)}
                    {suffix && <span className="text-[10px] font-normal">{suffix}</span>}
                  </span>
                  {pricing.original_price > pricing.final_price && (
                    <span className="text-[10px] text-stone-400 line-through">
                      {formatVND(pricing.original_price)}
                    </span>
                  )}
                </div>

                {/* Promotion Label */}
                <div className="mt-2 px-2 py-1 rounded-full bg-rose-50 border border-rose-200 text-center">
                  <span className="text-[10px] font-bold text-rose-700 line-clamp-1">
                    {pricing.promotion_name || "Ưu đãi đang mở"}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default FlashSaleSection;
