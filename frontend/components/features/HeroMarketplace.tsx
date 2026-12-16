"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSettings } from "@/contexts/settings-context";
import {
  DEFAULT_HOMEPAGE_SLIDE_INTERVAL_MS,
  DEFAULT_SITE_SETTINGS,
  buildYouTubeHeroEmbedUrl,
  formatFreeShippingShortLabel,
  resolveSiteImageUrl,
} from "@/config/site-settings";

const BASE_SERVICE_GUARANTEES = [
  { icon: "🛡️", title: "Đổi Trả 7 Ngày", desc: "Miễn phí nếu lỗi sản phẩm" },
  { icon: "✦", title: "100% Vải Lanh Dệt Tay", desc: "Nhuộm chàm tự nhiên" },
  { icon: "🏷️", title: "Voucher Độc Quyền", desc: "Giảm đến 100K cho thành viên" },
  { icon: "📦", title: "Giao Hàng Toàn Quốc", desc: "Kiểm tra hàng trước khi nhận" },
];

function HeroSlideBanner({
  slides,
  intervalMs,
  altPrefix,
}: {
  slides: string[];
  intervalMs: number;
  altPrefix: string;
}) {
  const [rawIndex, setRawIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const count = slides.length;
  const activeIndex = count > 0 ? ((rawIndex % count) + count) % count : 0;

  const goNext = useCallback(() => {
    if (count <= 1) return;
    setRawIndex((prev) => (prev + 1) % count);
  }, [count]);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    setRawIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (count <= 1 || isPaused) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        setRawIndex((prev) => (prev + 1) % count);
      }
    }, intervalMs || DEFAULT_HOMEPAGE_SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [count, intervalMs, isPaused]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || count <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 40) return;
    if (delta < 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Banner trình chiếu trang chủ"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full rounded-2xl overflow-hidden shadow-sm aspect-video sm:aspect-21/9 lg:h-112 bg-stone-900 group select-none"
    >
      <div
        className="flex h-full w-full transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
      >
        {slides.map((src, index) => (
          <div key={`${src}-${index}`} className="relative h-full w-full shrink-0">
            <Image
              src={src}
              alt={`${altPrefix} - Banner ${index + 1}`}
              fill
              priority={index === 0}
              unoptimized
              sizes="100vw"
              className="object-cover"
            />
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Banner trước"
            className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-stone-950/55 hover:bg-stone-950/80 text-white flex items-center justify-center text-lg font-bold backdrop-blur-xs opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Banner tiếp theo"
            className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-stone-950/55 hover:bg-stone-950/80 text-white flex items-center justify-center text-lg font-bold backdrop-blur-xs opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            ›
          </button>

          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-950/45 backdrop-blur-xs">
            {slides.map((_, index) => (
              <button
                key={index}
                type="button"
                onClick={() => setRawIndex(index)}
                aria-label={`Chuyển đến slide ${index + 1}`}
                aria-current={index === activeIndex}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  index === activeIndex
                    ? "w-6 bg-amber-400"
                    : "w-2 bg-white/60 hover:bg-white"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function HeroVideoBanner({
  videoUrl,
  fallbackBannerUrl,
  websiteName,
}: {
  videoUrl: string;
  fallbackBannerUrl: string;
  websiteName: string;
}) {
  const embedUrl = buildYouTubeHeroEmbedUrl(videoUrl);

  return (
    <div className="relative w-full rounded-2xl overflow-hidden shadow-sm aspect-video sm:aspect-21/9 lg:h-115 bg-stone-950">
      {embedUrl ? (
        <>
          <iframe
            src={embedUrl}
            title={`${websiteName || "HMONGKIRI"} Video Banner`}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-stone-950/70 to-transparent" />
          <Link
            href="/products"
            className="absolute bottom-4 right-4 bg-amber-600 hover:bg-amber-500 text-white font-bold px-4 py-2 rounded-xl text-xs uppercase tracking-wider shadow-lg transition-colors"
          >
            Khám Phá Sản Phẩm →
          </Link>
        </>
      ) : (
        <>
          <Image
            src={fallbackBannerUrl}
            alt={websiteName || "HMONGKIRI"}
            fill
            priority
            unoptimized
            sizes="100vw"
            className="object-cover opacity-70"
          />
          <div className="absolute inset-0 bg-stone-950/55 flex items-center justify-center p-6 text-center">
            <div className="space-y-2 max-w-md">
              <p className="text-xs font-bold uppercase tracking-widest text-amber-400">
                Banner Video
              </p>
              <p className="text-sm text-stone-200">
                Chưa gắn đường dẫn YouTube hợp lệ trong phần Settings.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ClassicHeroBannerGrid({
  bannerUrl,
  websiteName,
}: {
  bannerUrl: string;
  websiteName: string;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
      {/* Main Hero Banner (8 cols) */}
      <div className="lg:col-span-8 relative rounded-2xl overflow-hidden shadow-sm aspect-video sm:aspect-21/9 lg:aspect-auto lg:h-95 bg-stone-900 group">
        <Image
          src={bannerUrl}
          alt={websiteName || "Đại Hội Thời Trang Hmong 2026"}
          fill
          priority
          unoptimized
          sizes="(max-width: 1024px) 100vw, 66vw"
          className="object-cover group-hover:scale-102 transition-transform duration-700 ease-out"
        />
        <div className="absolute inset-0 bg-linear-to-r from-stone-950/85 via-stone-950/50 to-transparent" />

        <div className="absolute inset-0 p-6 sm:p-10 flex flex-col justify-center max-w-lg space-y-3 sm:space-y-4">
          <span className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-amber-500 text-stone-950 text-xs font-bold uppercase tracking-wider">
            ⚡ ĐẠI HỘI SALE CHỢ PHIÊN 2026
          </span>
          <h1 className="text-2xl sm:text-4xl font-sans font-black text-white leading-tight tracking-tight">
            Thời Trang Hmong <br />
            <span className="text-amber-400">Giảm Sốc Đến 40%</span>
          </h1>
          <p className="text-xs sm:text-sm text-stone-200 line-clamp-2">
            Bộ sưu tập áo khoác bomber chàm, váy xếp ly batik sáp ong và trang sức bạc thủ công chính hiệu Sa Pa.
          </p>
          <div className="pt-2 flex items-center gap-3">
            <Link
              href="/products"
              className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs sm:text-sm uppercase tracking-wider shadow-md transition-colors"
            >
              Mua Ngay Hôm Nay
            </Link>
            <span className="text-xs text-amber-200 font-semibold">✦ Hơn 1.200+ đơn đã đặt</span>
          </div>
        </div>
      </div>

      {/* Right Sub-banners (4 cols) */}
      <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5 sm:gap-4">
        <Link
          href="#vouchers"
          className="relative rounded-2xl overflow-hidden shadow-sm aspect-16/7 sm:aspect-auto lg:h-45.5 bg-linear-to-r from-amber-900 to-amber-700 p-5 flex flex-col justify-between text-white group"
        >
          <div className="relative z-10">
            <span className="bg-white/20 backdrop-blur-xs text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
              VOUCHER CHỢ PHIÊN
            </span>
            <h3 className="text-lg font-bold font-sans mt-1">Giảm Thêm 100.000₫</h3>
            <p className="text-xs text-amber-100">Áp dụng cho đơn hàng từ 1.2 Triệu</p>
          </div>
          <div className="relative z-10 flex items-center gap-1 text-xs font-bold text-amber-200 group-hover:underline">
            <span>Thu Thập Mã Ngay</span>
            <span>→</span>
          </div>
        </Link>

        <Link
          href="#may-do"
          className="relative rounded-2xl overflow-hidden shadow-sm aspect-16/7 sm:aspect-auto lg:h-45.5 bg-linear-to-r from-stone-900 to-stone-800 p-5 flex flex-col justify-between text-white group"
        >
          <div className="relative z-10">
            <span className="bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
              MAY ĐO RIÊNG
            </span>
            <h3 className="text-lg font-bold font-sans mt-1">Đặt May Nghệ Nhân Sa Pa</h3>
            <p className="text-xs text-stone-300">Tùy biến họa tiết sáp ong theo yêu cầu</p>
          </div>
          <div className="relative z-10 flex items-center gap-1 text-xs font-bold text-amber-400 group-hover:underline">
            <span>Khám Phá Dịch Vụ</span>
            <span>→</span>
          </div>
        </Link>
      </div>
    </div>
  );
}

export function HeroMarketplace() {
  const { settings, isLoaded } = useSettings();

  const classicBannerUrl = resolveSiteImageUrl(
    settings.homepageBannerUrl,
    DEFAULT_SITE_SETTINGS.homepageBannerUrl
  );

  const slideUrls = useMemo(() => {
    const resolved = settings.homepageSlideBanners
      .map((item) => resolveSiteImageUrl(item))
      .filter((item) => item.length > 0);
    return resolved.length > 0 ? resolved : [classicBannerUrl];
  }, [settings.homepageSlideBanners, classicBannerUrl]);

  const bannerMode = settings.homepageBannerMode;
  const shouldRenderBanner = bannerMode !== "none";
  const shouldRenderTrustBadges = isLoaded && settings.showTrustBadgesStrip;

  const serviceGuarantees = useMemo(() => {
    if (!settings.freeShippingEnabled) {
      return BASE_SERVICE_GUARANTEES;
    }
    return [
      {
        icon: "🚚",
        title: "Miễn Phí Vận Chuyển",
        desc: formatFreeShippingShortLabel(settings.freeShippingThreshold),
      },
      ...BASE_SERVICE_GUARANTEES,
    ];
  }, [settings.freeShippingEnabled, settings.freeShippingThreshold]);

  if (isLoaded && !shouldRenderBanner && !shouldRenderTrustBadges) {
    return null;
  }

  return (
    <section className="bg-stone-100/70 pt-4 pb-6">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {!isLoaded ? (
          <div className="w-full rounded-2xl bg-stone-200 animate-pulse aspect-video sm:aspect-21/9 lg:h-95" />
        ) : bannerMode === "slide" ? (
          <HeroSlideBanner
            slides={slideUrls}
            intervalMs={settings.homepageSlideIntervalMs}
            altPrefix={settings.websiteName || "HMONGKIRI"}
          />
        ) : bannerMode === "video" ? (
          <HeroVideoBanner
            videoUrl={settings.homepageVideoUrl}
            fallbackBannerUrl={classicBannerUrl}
            websiteName={settings.websiteName || "HMONGKIRI"}
          />
        ) : bannerMode === "classic" ? (
          <ClassicHeroBannerGrid
            bannerUrl={classicBannerUrl}
            websiteName={settings.websiteName || "HMONGKIRI"}
          />
        ) : null}

        {/* E-Commerce Trust Badges Strip */}
        {shouldRenderTrustBadges && (
          <div
            className={`${
              shouldRenderBanner || !isLoaded ? "mt-4" : ""
            } bg-white rounded-xl p-3 sm:p-4 border border-stone-200 shadow-xs grid grid-cols-2 ${
              serviceGuarantees.length === 5 ? "md:grid-cols-5" : "md:grid-cols-4"
            } gap-3 sm:gap-4`}
          >
            {serviceGuarantees.map((item, index) => (
              <div key={index} className="flex items-center gap-2.5">
                <span className="text-2xl">{item.icon}</span>
                <div className="leading-tight">
                  <p className="text-xs font-bold text-stone-900">{item.title}</p>
                  <p className="text-[10px] text-stone-500">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
export default HeroMarketplace;
