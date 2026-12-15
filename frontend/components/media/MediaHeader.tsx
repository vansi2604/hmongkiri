"use client";

import React from 'react';

interface MediaHeaderProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  searchPlaceholder?: string;
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  isDropzoneOpen?: boolean;
  onToggleDropzone?: () => void;
  uploadButtonLabel?: string;
  onOpenAddAvatars?: () => void;
  onRefresh: () => void;
  selectedCount: number;
  onClearSelection?: () => void;
  onBulkSetAvatarAllowed?: (allowed: boolean) => void;
  bulkAvatarRemoveOnly?: boolean;
  isBulkUpdatingAvatar?: boolean;
  onBulkDelete?: () => void;
  isBulkDeleting?: boolean;
  summaryText?: string;
}

export function MediaHeader({
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Tìm theo tên tệp hoặc chú thích alt_text...',
  viewMode,
  onViewModeChange,
  isDropzoneOpen = false,
  onToggleDropzone,
  uploadButtonLabel = '☁️ Tải Lên Ảnh',
  onOpenAddAvatars,
  onRefresh,
  selectedCount,
  onClearSelection,
  onBulkSetAvatarAllowed,
  bulkAvatarRemoveOnly = false,
  isBulkUpdatingAvatar = false,
  onBulkDelete,
  isBulkDeleting = false,
  summaryText,
}: MediaHeaderProps) {
  return (
    <div className="bg-white border-b border-stone-200 p-4 space-y-3">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Thanh tìm kiếm */}
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:border-amber-700 focus:bg-white transition-colors text-stone-900 placeholder-stone-400"
          />
          <span className="absolute left-3 top-2.5 text-stone-400 text-sm">🔍</span>
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-700 text-xs"
            >
              ✕
            </button>
          )}
        </div>

        {/* Các nút hành động bên phải */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end">
          {/* Nút Refresh */}
          <button
            type="button"
            onClick={onRefresh}
            className="p-2 text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-xl text-xs transition-colors cursor-pointer"
            title="Tải lại danh sách"
          >
            🔄
          </button>

          {/* Toggle Chế độ xem Grid / List */}
          <div className="flex items-center bg-stone-100 rounded-xl p-1 border border-stone-200">
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
              title="Chế độ Lưới"
            >
              ⊞ Lưới
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
              title="Chế độ Danh sách"
            >
              ☰ Bảng
            </button>
          </div>

          {/* Nút thêm ảnh vào danh sách Avatar (Tab Ảnh đại diện) */}
          {onOpenAddAvatars && (
            <button
              type="button"
              onClick={onOpenAddAvatars}
              className="px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs transition-colors cursor-pointer"
            >
              <span>+ Thêm ảnh làm ảnh đại diện</span>
            </button>
          )}

          {/* Nút bật/tắt vùng Upload (Tab Kho Ảnh & Kho Video) */}
          {onToggleDropzone && (
            <button
              type="button"
              onClick={onToggleDropzone}
              className={`px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
                isDropzoneOpen
                  ? 'bg-stone-200 text-stone-800 hover:bg-stone-300'
                  : 'bg-stone-900 text-white hover:bg-amber-800'
              }`}
            >
              <span>{isDropzoneOpen ? '✕ Đóng Tải Lên' : uploadButtonLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* Thanh thông tin phụ & thao tác hàng loạt */}
      {(summaryText || selectedCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-stone-100">
          <div className="text-[11px] text-stone-500 font-medium">
            {summaryText || ''}
          </div>

          {selectedCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 text-amber-900 font-medium">
              <span>Đã chọn {selectedCount} tệp</span>
              {onBulkSetAvatarAllowed && (
                <>
                  {!bulkAvatarRemoveOnly && (
                    <button
                      type="button"
                      disabled={isBulkUpdatingAvatar || isBulkDeleting}
                      onClick={() => onBulkSetAvatarAllowed(true)}
                      className="px-2 py-0.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                    >
                      ✓ Cho phép làm Avatar
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBulkUpdatingAvatar || isBulkDeleting}
                    onClick={() => onBulkSetAvatarAllowed(false)}
                    className="px-2 py-0.5 rounded-md bg-stone-700 hover:bg-stone-800 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {bulkAvatarRemoveOnly ? '✕ Gỡ khỏi Ảnh đại diện' : '✕ Gỡ Avatar'}
                  </button>
                </>
              )}
              {onBulkDelete && (
                <button
                  type="button"
                  disabled={isBulkDeleting || isBulkUpdatingAvatar}
                  onClick={onBulkDelete}
                  className="px-2 py-0.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                >
                  🗑️ Xóa vĩnh viễn
                </button>
              )}
              {onClearSelection && (
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="text-amber-700 hover:underline text-[11px] cursor-pointer"
                >
                  Bỏ chọn
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
