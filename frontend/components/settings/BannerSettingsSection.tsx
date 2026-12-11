"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  DEFAULT_HOMEPAGE_SLIDE_INTERVAL_MS,
  DEFAULT_SITE_SETTINGS,
  MAX_HOMEPAGE_SLIDE_BANNERS,
  buildYouTubeHeroEmbedUrl,
  extractYouTubeVideoId,
  resolveSiteImageUrl,
  type HomepageBannerMode,
  type SiteSettings,
} from "@/config/site-settings";
import { ImageSettingField } from "./ImageSettingField";
import type { MediaPickerTarget } from "./settings-ui.config";

interface BannerSettingsSectionProps {
  draftSettings: SiteSettings;
  savedSettings: SiteSettings;
  onChangeMode: (mode: HomepageBannerMode) => void;
  onChangeSlideBanners: (urls: string[]) => void;
  onChangeSlideInterval: (intervalMs: number) => void;
  onChangeVideoUrl: (url: string) => void;
  onChangeClassicBannerUrl: (url: string) => void;
  onOpenMediaPicker: (target: MediaPickerTarget) => void;
  onValidationError: (message: string) => void;
}

const SLIDE_INTERVAL_OPTIONS = [
  { label: "2 giây (Nhanh)", value: 2000 },
  { label: "3 giây", value: 3000 },
  { label: "4 giây (Mặc định)", value: 4000 },
  { label: "5 giây", value: 5000 },
  { label: "7 giây", value: 7000 },
  { label: "10 giây (Chậm)", value: 10000 },
];

const MODE_LABELS: Record<HomepageBannerMode, string> = {
  slide: "Đang bật: Banner 1 (Slide động • Full 12 cột)",
  video: "Đang bật: Banner 2 (Video YouTube • Full 12 cột)",
  classic: "Đang bật: Banner 3 (Thiết kế hiện tại • 8+4 cột)",
  none: "Đang ẩn cả 3 Banner chính",
};

function SwitchControl({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
        checked ? "bg-amber-600" : "bg-stone-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function BannerSettingsSection({
  draftSettings,
  savedSettings,
  onChangeMode,
  onChangeSlideBanners,
  onChangeSlideInterval,
  onChangeVideoUrl,
  onChangeClassicBannerUrl,
  onOpenMediaPicker,
  onValidationError,
}: BannerSettingsSectionProps) {
  const [slideInputUrl, setSlideInputUrl] = useState("");

  const currentMode = draftSettings.homepageBannerMode;
  const isModeChanged = draftSettings.homepageBannerMode !== savedSettings.homepageBannerMode;
  const isSlideListChanged =
    draftSettings.homepageSlideBanners.length !== savedSettings.homepageSlideBanners.length ||
    draftSettings.homepageSlideBanners.some(
      (item, idx) => item !== savedSettings.homepageSlideBanners[idx]
    );
  const isIntervalChanged =
    draftSettings.homepageSlideIntervalMs !== savedSettings.homepageSlideIntervalMs;
  const isVideoChanged = draftSettings.homepageVideoUrl !== savedSettings.homepageVideoUrl;
  const isClassicChanged = draftSettings.homepageBannerUrl !== savedSettings.homepageBannerUrl;

  const toggleBannerMode = (target: Exclude<HomepageBannerMode, "none">) => {
    onChangeMode(currentMode === target ? "none" : target);
  };

  const handleAddSlideUrl = () => {
    const cleaned = slideInputUrl.trim();
    if (!cleaned) {
      onValidationError("Vui lòng nhập đường dẫn ảnh slide hoặc chọn từ Media.");
      return;
    }
    if (draftSettings.homepageSlideBanners.length >= MAX_HOMEPAGE_SLIDE_BANNERS) {
      onValidationError(`Banner Slide chỉ hỗ trợ tối đa ${MAX_HOMEPAGE_SLIDE_BANNERS} ảnh.`);
      return;
    }
    if (draftSettings.homepageSlideBanners.includes(cleaned)) {
      onValidationError("Ảnh này đã có trong danh sách slide.");
      return;
    }
    onChangeSlideBanners([...draftSettings.homepageSlideBanners, cleaned]);
    setSlideInputUrl("");
  };

  const handleMoveSlide = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draftSettings.homepageSlideBanners.length) return;
    const next = [...draftSettings.homepageSlideBanners];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    onChangeSlideBanners(next);
  };

  const handleRemoveSlide = (index: number) => {
    onChangeSlideBanners(draftSettings.homepageSlideBanners.filter((_, idx) => idx !== index));
  };

  const youtubeVideoId = extractYouTubeVideoId(draftSettings.homepageVideoUrl);
  const youtubeEmbedUrl = buildYouTubeHeroEmbedUrl(draftSettings.homepageVideoUrl);

  return (
    <div className="space-y-4">
      {/* Thanh trạng thái 3 chế độ Banner */}
      <div className="rounded-2xl bg-stone-50 border border-stone-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-stone-800">Chế độ Banner Trang Chủ:</span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-bold border ${
              currentMode === "none"
                ? "bg-stone-200 text-stone-600 border-stone-300"
                : "bg-amber-100 text-amber-950 border-amber-300"
            }`}
          >
            {MODE_LABELS[currentMode]}
          </span>
          {isModeChanged && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
              Chưa áp dụng
            </span>
          )}
        </div>
        <span className="text-[11px] text-stone-500">
          Quy tắc: Chỉ được bật <strong>1 trong 3</strong> Banner cùng lúc (tắt hết để ẩn).
        </span>
      </div>

      {/* BANNER 1: SLIDE ĐỘNG (FULL 12 CỘT, TỐI ĐA 6 ẢNH) */}
      <div
        className={`rounded-2xl p-4 sm:p-5 border bg-white transition-all space-y-4 ${
          isModeChanged || isSlideListChanged || isIntervalChanged
            ? "border-amber-400 ring-2 ring-amber-100"
            : currentMode === "slide"
              ? "border-amber-300"
              : "border-stone-200"
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-stone-900 text-amber-400 text-[10px] font-black">
                BANNER 1
              </span>
              <h3 className="text-sm font-bold text-stone-900">
                Banner Động (Slide • Full 12 cột)
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  currentMode === "slide"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-stone-100 text-stone-500 border-stone-200"
                }`}
              >
                {currentMode === "slide" ? "● Đang bật" : "○ Đang tắt"}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-stone-700">
                {draftSettings.homepageSlideBanners.length}/{MAX_HOMEPAGE_SLIDE_BANNERS} ảnh
              </span>
            </div>
            <p className="text-xs text-stone-500">
              Hiển thị toàn chiều rộng (12 cột), chọn tối đa {MAX_HOMEPAGE_SLIDE_BANNERS} ảnh từ thư viện Media và tự động trượt.
            </p>
          </div>

          <SwitchControl
            checked={currentMode === "slide"}
            label="Bật tắt Banner 1 Slide động"
            onToggle={() => toggleBannerMode("slide")}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={draftSettings.homepageSlideBanners.length >= MAX_HOMEPAGE_SLIDE_BANNERS}
              onClick={() => onOpenMediaPicker("homepageSlideBanners")}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-50"
            >
              🖼️ Chọn ảnh từ Media ({draftSettings.homepageSlideBanners.length}/{MAX_HOMEPAGE_SLIDE_BANNERS})
            </button>
            {draftSettings.homepageSlideBanners.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeSlideBanners([])}
                className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-rose-50 hover:text-rose-700 text-stone-600 font-semibold cursor-pointer transition-colors"
              >
                Xóa tất cả ảnh
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="slideIntervalSelect"
              className="text-[11px] font-semibold text-stone-600 whitespace-nowrap"
            >
              Tốc độ trượt:
            </label>
            <select
              id="slideIntervalSelect"
              value={
                draftSettings.homepageSlideIntervalMs || DEFAULT_HOMEPAGE_SLIDE_INTERVAL_MS
              }
              onChange={(e) => onChangeSlideInterval(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-800 focus:outline-none focus:border-amber-700"
            >
              {SLIDE_INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 text-xs">
          <input
            type="text"
            value={slideInputUrl}
            onChange={(e) => setSlideInputUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddSlideUrl();
              }
            }}
            placeholder="Hoặc dán URL ảnh trực tiếp (https://... hoặc /uploads/...)"
            className="flex-1 px-3 py-2 rounded-xl border border-stone-300 font-mono text-xs focus:outline-none focus:border-amber-700"
          />
          <button
            type="button"
            disabled={draftSettings.homepageSlideBanners.length >= MAX_HOMEPAGE_SLIDE_BANNERS}
            onClick={handleAddSlideUrl}
            className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            + Thêm ảnh
          </button>
        </div>

        {draftSettings.homepageSlideBanners.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-xs text-stone-500">
            Chưa có ảnh slide nào. Bấm <strong>Chọn ảnh từ Media</strong> để thêm tối đa{" "}
            {MAX_HOMEPAGE_SLIDE_BANNERS} ảnh (nếu đang trống, Trang chủ sẽ tạm dùng ảnh mặc định).
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {draftSettings.homepageSlideBanners.map((url, index) => {
              const resolved = resolveSiteImageUrl(url, DEFAULT_SITE_SETTINGS.homepageBannerUrl);
              return (
                <div
                  key={`${url}-${index}`}
                  className="rounded-2xl border border-stone-200 bg-stone-50 overflow-hidden flex flex-col"
                >
                  <div className="relative h-28 bg-stone-200">
                    <Image
                      src={resolved}
                      alt={`Slide ${index + 1}`}
                      fill
                      unoptimized
                      sizes="320px"
                      className="object-cover"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-stone-950/80 text-white text-[10px] font-bold">
                      #{index + 1}
                    </span>
                  </div>
                  <div className="p-2.5 flex items-center justify-between gap-2 text-[11px] bg-white border-t border-stone-200">
                    <span className="truncate font-mono text-stone-500" title={url}>
                      {url}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => handleMoveSlide(index, -1)}
                        aria-label={`Di chuyển ảnh ${index + 1} lên trước`}
                        className="px-1.5 py-0.5 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 cursor-pointer"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={index === draftSettings.homepageSlideBanners.length - 1}
                        onClick={() => handleMoveSlide(index, 1)}
                        aria-label={`Di chuyển ảnh ${index + 1} ra sau`}
                        className="px-1.5 py-0.5 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 cursor-pointer"
                      >
                        →
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSlide(index)}
                        aria-label={`Xóa ảnh ${index + 1}`}
                        className="px-1.5 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* BANNER 2: BANNER VIDEO YOUTUBE (FULL 12 CỘT, TỰ ĐỘNG PHÁT TẮT TIẾNG) */}
      <div
        className={`rounded-2xl p-4 sm:p-5 border bg-white transition-all space-y-3 ${
          isModeChanged || isVideoChanged
            ? "border-amber-400 ring-2 ring-amber-100"
            : currentMode === "video"
              ? "border-amber-300"
              : "border-stone-200"
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black">
                BANNER 2
              </span>
              <h3 className="text-sm font-bold text-stone-900">
                Banner Video YouTube (Full 12 cột)
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  currentMode === "video"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-stone-100 text-stone-500 border-stone-200"
                }`}
              >
                {currentMode === "video" ? "● Đang bật" : "○ Đang tắt"}
              </span>
              {isVideoChanged && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  Chưa áp dụng
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500">
              Hiển thị video YouTube toàn chiều rộng (12 cột), tự động phát tắt tiếng và lặp lại như video nền hero.
            </p>
          </div>

          <SwitchControl
            checked={currentMode === "video"}
            label="Bật tắt Banner 2 Video YouTube"
            onToggle={() => toggleBannerMode("video")}
          />
        </div>

        <div className="space-y-1.5 text-xs pt-1 border-t border-stone-100">
          <label
            htmlFor="homepageVideoUrlInput"
            className="block text-[11px] font-semibold text-stone-600"
          >
            Đường dẫn YouTube (watch, youtu.be, shorts, embed hoặc mã nhúng &lt;iframe&gt;)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="homepageVideoUrlInput"
              type="text"
              value={draftSettings.homepageVideoUrl}
              onChange={(e) => onChangeVideoUrl(e.target.value)}
              placeholder="Ví dụ: https://www.youtube.com/watch?v=dQw4w9WgXcQ hoặc https://youtu.be/..."
              className="flex-1 px-3 py-2 rounded-xl border border-stone-300 font-mono text-xs focus:outline-none focus:border-amber-700"
            />
            {draftSettings.homepageVideoUrl && (
              <button
                type="button"
                onClick={() => onChangeVideoUrl("")}
                className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600 font-semibold cursor-pointer"
              >
                Xóa link
              </button>
            )}
          </div>

          {draftSettings.homepageVideoUrl.trim() ? (
            youtubeVideoId && youtubeEmbedUrl ? (
              <div className="pt-2 space-y-2">
                <p className="text-[11px] font-semibold text-emerald-700">
                  ✓ Nhận diện Video ID hợp lệ:{" "}
                  <code className="font-mono bg-emerald-50 px-1.5 py-0.5 rounded">
                    {youtubeVideoId}
                  </code>
                </p>
                <div className="relative w-full aspect-21/9 rounded-2xl overflow-hidden border border-stone-200 bg-stone-950">
                  <iframe
                    src={youtubeEmbedUrl}
                    title="YouTube Banner Preview"
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
              </div>
            ) : (
              <p className="text-[11px] font-semibold text-rose-600">
                ⚠️ Không trích xuất được YouTube Video ID hợp lệ. Vui lòng kiểm tra lại đường dẫn.
              </p>
            )
          ) : (
            <p className="text-[11px] text-stone-400">
              Dán link YouTube để xem trước trực tiếp khung phát nhúng.
            </p>
          )}
        </div>
      </div>

      {/* BANNER 3: BANNER HIỆN TẠI (GIỮ NGUYÊN THIẾT KẾ 8+4 CỘT) */}
      <div
        className={`rounded-2xl p-4 sm:p-5 border bg-white transition-all space-y-3 ${
          isModeChanged || isClassicChanged
            ? "border-amber-400 ring-2 ring-amber-100"
            : currentMode === "classic"
              ? "border-amber-300"
              : "border-stone-200"
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-amber-600 text-stone-950 text-[10px] font-black">
                BANNER 3
              </span>
              <h3 className="text-sm font-bold text-stone-900">
                Banner Hiện Tại (Thiết kế mặc định 8+4 cột)
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  currentMode === "classic"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-stone-100 text-stone-500 border-stone-200"
                }`}
              >
                {currentMode === "classic" ? "● Đang bật" : "○ Đang tắt"}
              </span>
            </div>
            <p className="text-xs text-stone-500">
              Giữ nguyên thiết kế hiện tại: 8 cột ảnh nền kèm tiêu đề &amp; nút CTA + 4 cột 2 thẻ Voucher &amp; May đo.
            </p>
          </div>

          <SwitchControl
            checked={currentMode === "classic"}
            label="Bật tắt Banner 3 thiết kế hiện tại"
            onToggle={() => toggleBannerMode("classic")}
          />
        </div>

        <ImageSettingField
          settingKey="homepageBannerUrl"
          title="Ảnh nền Banner Hiện Tại"
          description="Ảnh nền cho Banner 3 (khuyến nghị tỷ lệ ngang 16:9 hoặc 21:9, dán link trực tiếp hoặc chọn từ Media)."
          value={draftSettings.homepageBannerUrl}
          defaultValue={DEFAULT_SITE_SETTINGS.homepageBannerUrl}
          isChanged={isClassicChanged}
          previewVariant="banner"
          onChange={onChangeClassicBannerUrl}
          onOpenMediaPicker={() => onOpenMediaPicker("homepageBannerUrl")}
        />
      </div>
    </div>
  );
}
