"use client";

import React, { useMemo, useState } from "react";
import type { ProductImage } from "@/types/product";
import { getProductImageUrl } from "@/utils/product.utils";

interface GallerySlide {
  key: string;
  url: string;
  alt: string;
  isPrimary: boolean;
}

interface ProductImageGalleryProps {
  productName: string;
  primaryImageUrl?: string | null;
  images?: ProductImage[];
  badgeText?: string;
  badgeClassName?: string;
}

export function ProductImageGallery({
  productName,
  primaryImageUrl,
  images = [],
  badgeText,
  badgeClassName = "",
}: ProductImageGalleryProps) {
  const slides = useMemo<GallerySlide[]>(() => {
    const list: GallerySlide[] = [];
    const seenUrls = new Set<string>();

    const sortedImages = [...images].sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      if (a.display_order !== b.display_order) return a.display_order - b.display_order;
      return a.id - b.id;
    });

    if (primaryImageUrl) {
      const resolvedPrimary = getProductImageUrl({ primary_image_url: primaryImageUrl });
      const matchedPrimary = sortedImages.find((img) => img.is_primary);
      seenUrls.add(resolvedPrimary);
      list.push({
        key: `primary-${matchedPrimary?.id ?? "main"}`,
        url: resolvedPrimary,
        alt: matchedPrimary?.alt_text || productName,
        isPrimary: true,
      });
    }

    for (const img of sortedImages) {
      const resolved = getProductImageUrl({ primary_image_url: img.image_url });
      if (seenUrls.has(resolved)) continue;
      seenUrls.add(resolved);
      list.push({
        key: `img-${img.id}`,
        url: resolved,
        alt: img.alt_text || `${productName} - Ảnh chi tiết`,
        isPrimary: img.is_primary,
      });
    }

    if (list.length === 0) {
      list.push({
        key: "placeholder",
        url: getProductImageUrl(null),
        alt: productName,
        isPrimary: true,
      });
    }

    return list;
  }, [productName, primaryImageUrl, images]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const safeIndex = activeIndex < slides.length ? activeIndex : 0;
  const activeSlide = slides[safeIndex];

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <div className="space-y-3">
      {/* Khung ảnh lớn */}
      <div
        onClick={() => setIsLightboxOpen(true)}
        className="aspect-square rounded-2xl overflow-hidden bg-stone-100 border border-stone-200 relative group cursor-zoom-in"
      >
        <img
          src={activeSlide.url}
          alt={activeSlide.alt}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />

        {/* Badges góc trên trái */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
          <span className="bg-rose-700 text-white text-[11px] font-bold px-2 py-0.5 rounded-sm uppercase tracking-wider shadow-xs">
            HMONGKIRI
          </span>
          {badgeText && (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shadow-2xs ${badgeClassName}`}>
              {badgeText}
            </span>
          )}
        </div>

        {/* Nút điều hướng khi có nhiều ảnh */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Ảnh trước"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/85 hover:bg-white text-stone-800 shadow-md flex items-center justify-center text-base font-bold opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Ảnh tiếp theo"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/85 hover:bg-white text-stone-800 shadow-md flex items-center justify-center text-base font-bold opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              ›
            </button>
            <span className="absolute bottom-3 right-3 z-10 px-2.5 py-0.5 rounded-full bg-black/65 text-white text-[11px] font-mono">
              {safeIndex + 1} / {slides.length}
            </span>
          </>
        )}
      </div>

      {/* Dải ảnh thumbnail để khách hàng dễ quan sát */}
      {slides.length > 1 && (
        <div className="grid grid-cols-5 gap-2 pt-1">
          {slides.map((slide, idx) => {
            const isSelected = idx === safeIndex;
            return (
              <button
                key={slide.key}
                type="button"
                onClick={() => setActiveIndex(idx)}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`relative aspect-square rounded-xl overflow-hidden border-2 bg-stone-50 cursor-pointer transition-all ${
                  isSelected
                    ? "border-amber-700 ring-2 ring-amber-600/30 shadow-xs"
                    : "border-stone-200 hover:border-amber-500 opacity-85 hover:opacity-100"
                }`}
                title={slide.alt}
              >
                <img
                  src={slide.url}
                  alt={slide.alt}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
                {slide.isPrimary && (
                  <span className="absolute bottom-1 left-1 px-1 py-0.2 rounded bg-amber-600/90 text-white text-[8px] font-bold uppercase">
                    Chính
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Lightbox phóng to */}
      {isLightboxOpen && (
        <div
          onClick={() => setIsLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-stone-950/90 backdrop-blur-xs flex flex-col items-center justify-center p-4"
        >
          <div className="w-full max-w-4xl flex items-center justify-between text-white text-xs mb-3">
            <span className="font-semibold truncate">{activeSlide.alt}</span>
            <div className="flex items-center gap-3">
              {slides.length > 1 && (
                <span className="font-mono text-stone-300">
                  {safeIndex + 1} / {slides.length}
                </span>
              )}
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[82vh] flex items-center justify-center"
          >
            <img
              src={activeSlide.url}
              alt={activeSlide.alt}
              className="max-w-full max-h-[80vh] object-contain rounded-xl shadow-2xl"
            />
            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handlePrev}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white text-xl font-bold flex items-center justify-center cursor-pointer"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white text-xl font-bold flex items-center justify-center cursor-pointer"
                >
                  ›
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
