"use client";

import React, { useState } from 'react';
import Image from 'next/image';
import { MediaFile, MediaType, formatBytes } from '@/types/media';
import { getImageUrl } from '@/lib/api-client';
import { useResolvedMediaUrl } from '@/lib/use-resolved-media-url';
import { mediaService } from '@/services/media.service';

interface MediaCardProps {
  file: MediaFile;
  isSelected: boolean;
  selectionOrder?: number;
  alwaysMultiSelect?: boolean;
  onSelect: (file: MediaFile, multi: boolean) => void;
  onOpenPreview?: (file: MediaFile) => void;
  onQuickCopy?: (file: MediaFile) => void;
  onToggleAvatarAllowed?: (file: MediaFile) => void;
  onRequestDelete?: (file: MediaFile) => void;
}

export function MediaCard({
  file,
  isSelected,
  selectionOrder,
  alwaysMultiSelect = false,
  onSelect,
  onOpenPreview,
  onQuickCopy,
  onToggleAvatarAllowed,
  onRequestDelete,
}: MediaCardProps) {
  const [copied, setCopied] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const isVideo = file.media_type === MediaType.VIDEO || file.file_type.startsWith('video');
  const isSvg = file.file_type === 'image/svg+xml' || file.url.toLowerCase().endsWith('.svg');
  const isPrivate = mediaService.isPrivateUrl(file.url);

  const fullUrl = getImageUrl(file.url);
  const displayUrl = useResolvedMediaUrl(file.url);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    if (onQuickCopy) onQuickCopy(file);
  };

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(file, true);
  };

  return (
    <div
      onClick={(e) => {
        // Trong chế độ picker chọn nhiều, click trực tiếp sẽ bật/tắt chọn ảnh mà không cần giữ Ctrl/Shift
        onSelect(file, alwaysMultiSelect || e.shiftKey || e.metaKey || e.ctrlKey);
      }}
      className={`group relative rounded-2xl border transition-all duration-200 overflow-hidden cursor-pointer select-none bg-white ${
        isSelected
          ? 'border-amber-600 ring-2 ring-amber-600/30 shadow-md bg-amber-50/20'
          : 'border-stone-200 hover:border-amber-500 hover:shadow-md'
      }`}
    >
      {/* Khung Thumbnail */}
      <div className="relative aspect-square w-full bg-stone-100 overflow-hidden flex items-center justify-center">
        {/* Nền checkered pattern nhẹ để hiển thị rõ ảnh transparent */}
        <div
          className="absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              'linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)',
            backgroundSize: '16px 16px',
            backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
          }}
        />

        {isVideo ? (
          <div className="relative z-10 flex flex-col items-center justify-center text-stone-600 group-hover:scale-105 transition-transform">
            <div className="w-12 h-12 rounded-full bg-stone-900/80 text-white flex items-center justify-center text-xl shadow-md">
              ▶
            </div>
            <span className="text-[10px] font-bold text-stone-500 uppercase mt-1">Video</span>
          </div>
        ) : displayUrl ? (
          <Image
            src={displayUrl}
            alt={file.alt_text || file.filename}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 200px"
            unoptimized={isSvg || isPrivate}
            onLoad={() => setImageLoaded(true)}
            className={`relative z-10 object-cover transition-all duration-300 group-hover:scale-105 ${
              imageLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : (
          <div className="relative z-10 text-[11px] text-stone-400">🔒</div>
        )}

        {/* Checkbox chọn ở góc trên bên trái */}
        <div
          onClick={handleCheckboxClick}
          className={`absolute top-2.5 left-2.5 z-20 min-w-6 h-6 px-1.5 rounded-lg flex items-center justify-center transition-all ${
            isSelected
              ? 'bg-amber-700 text-white shadow-xs'
              : 'bg-white/80 backdrop-blur-xs text-transparent group-hover:text-stone-300 border border-stone-300 hover:border-amber-700'
          }`}
        >
          <span className="text-[11px] font-black">
            {isSelected ? (selectionOrder !== undefined ? `#${selectionOrder}` : '✓') : '•'}
          </span>
        </div>

        {/* Badge Loại file & Dung lượng ở góc trên bên phải */}
        <div className="absolute top-2.5 right-2.5 z-20 flex flex-col items-end gap-1">
          <span className="px-1.5 py-0.5 rounded-md bg-stone-900/70 text-white text-[10px] font-semibold backdrop-blur-xs">
            {formatBytes(file.file_size)}
          </span>
          {file.is_avatar_allowed && (
            <span className="px-1.5 py-0.5 rounded-md bg-emerald-600/90 text-white text-[10px] font-bold shadow-xs">
              👤 Avatar
            </span>
          )}
        </div>

        {/* Hover Action Bar: Copy link, Avatar toggle & Xem trước phóng to */}
        <div className="absolute inset-x-0 bottom-0 z-20 p-2 bg-linear-to-t from-stone-950/80 via-stone-950/40 to-transparent flex items-center justify-between gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={handleCopy}
            className="px-2 py-1 bg-white/90 hover:bg-white text-stone-800 rounded-md text-[11px] font-bold shadow-xs transition-colors"
            title="Sao chép URL"
          >
            {copied ? '✓ Đã chép' : '📋 Link'}
          </button>

          <div className="flex items-center gap-1">
            {onToggleAvatarAllowed && !isVideo && !isPrivate && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleAvatarAllowed(file);
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-bold shadow-xs transition-colors ${
                  file.is_avatar_allowed
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-white/90 hover:bg-white text-stone-800'
                }`}
                title={
                  file.is_avatar_allowed
                    ? 'Đang cho phép làm Avatar (nhấn để gỡ)'
                    : 'Cho phép khách chọn làm Avatar'
                }
              >
                {file.is_avatar_allowed ? '✓ Avatar' : '+ Avatar'}
              </button>
            )}

            {onOpenPreview && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenPreview(file);
                }}
                className="px-2 py-1 bg-stone-800/90 hover:bg-stone-800 text-white rounded-md text-[11px] font-bold shadow-xs transition-colors"
                title="Phóng to xem chi tiết"
              >
                🔍 Xem
              </button>
            )}

            {onRequestDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRequestDelete(file);
                }}
                className="px-2 py-1 bg-rose-600/95 hover:bg-rose-700 text-white rounded-md text-[11px] font-bold shadow-xs transition-colors"
                title="Xóa tệp vĩnh viễn"
              >
                🗑️
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Thông tin Text bên dưới */}
      <div className="p-2.5 space-y-1">
        <p className="text-xs font-semibold text-stone-900 truncate" title={file.filename}>
          {file.filename}
        </p>
        <div className="flex items-center justify-between text-[11px] text-stone-400">
          <span className="truncate max-w-32.5" title={file.folder}>
            {file.folder}
          </span>
          <span className="uppercase text-[9px] font-bold text-stone-500 bg-stone-100 px-1 py-0.5 rounded-xs">
            {file.file_type.split('/')[1] || file.media_type}
          </span>
        </div>
      </div>
    </div>
  );
}
