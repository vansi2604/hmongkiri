"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { MediaFile, MediaStorageStats, formatBytes } from '@/types/media';
import { getErrorMessage } from '@/lib/errors';
import { mediaService } from '@/services/media.service';
import { MediaBrowser, MediaLibraryMode } from './MediaBrowser';
import { MediaPickerModal } from './MediaPickerModal';

const MEDIA_TABS: Array<{
  key: MediaLibraryMode;
  icon: string;
  label: string;
  description: string;
}> = [
  {
    key: 'images',
    icon: '🖼️',
    label: 'Kho Ảnh',
    description: 'Tất cả hình ảnh dùng chung',
  },
  {
    key: 'avatars',
    icon: '👤',
    label: 'Ảnh đại diện',
    description: 'Ảnh cho phép khách hàng chọn',
  },
  {
    key: 'videos',
    icon: '🎬',
    label: 'Kho Video',
    description: 'Quản lý video tách riêng',
  },
];

export function MediaManager() {
  const [activeTab, setActiveTab] = useState<MediaLibraryMode>('images');
  const [stats, setStats] = useState<MediaStorageStats | null>(null);
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [avatarRefreshTrigger, setAvatarRefreshTrigger] = useState(0);
  const [tabFeedback, setTabFeedback] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      const data = await mediaService.getStats();
      setStats(data);
    } catch {
      // Không chặn UI chính nếu thống kê tạm lỗi
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchStats();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchStats]);

  const handleAddAvatarsFromLibrary = async (pickedFiles: MediaFile[]) => {
    if (pickedFiles.length === 0) return;
    setTabFeedback(null);
    try {
      await mediaService.bulkUpdateAvatarAllowed(
        pickedFiles.map((f) => f.id),
        true
      );
      setAvatarRefreshTrigger((prev) => prev + 1);
      setTabFeedback(`Đã thêm ${pickedFiles.length} ảnh vào danh sách Ảnh đại diện.`);
    } catch (err: unknown) {
      setTabFeedback(getErrorMessage(err, 'Không thể thêm ảnh vào danh sách Ảnh đại diện.'));
    }
  };

  return (
    <div className="space-y-4">
      {/* Thanh 3 Tab tập trung: Kho Ảnh | Ảnh đại diện | Kho Video */}
      <div className="bg-white rounded-2xl border border-stone-200 p-2 sm:p-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Phân khu Media">
          {MEDIA_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveTab(tab.key);
                  setTabFeedback(null);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'bg-stone-50 text-stone-700 hover:bg-stone-100 border border-stone-200'
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Thống kê tổng quan dung lượng */}
        <div className="px-2 text-xs text-stone-500 flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-amber-600" />
          <span>
            {stats
              ? `${stats.total_files} tệp • ${formatBytes(stats.total_bytes)}`
              : 'Đang tải thống kê...'}
          </span>
        </div>
      </div>

      {tabFeedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between">
          <span>✓ {tabFeedback}</span>
          <button
            type="button"
            onClick={() => setTabFeedback(null)}
            className="text-emerald-700 font-bold hover:underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Nội dung Tab đang chọn */}
      <MediaBrowser
        key={activeTab}
        mode={activeTab}
        refreshTrigger={activeTab === 'avatars' ? avatarRefreshTrigger : 0}
        onOpenAddAvatars={
          activeTab === 'avatars' ? () => setIsAvatarPickerOpen(true) : undefined
        }
        onStatsChanged={() => void fetchStats()}
      />

      {/* Modal chọn ảnh từ Kho Ảnh để thêm vào Ảnh đại diện */}
      <MediaPickerModal
        isOpen={isAvatarPickerOpen}
        onClose={() => setIsAvatarPickerOpen(false)}
        onSelect={(files) => void handleAddAvatarsFromLibrary(files)}
        multiple={true}
        title="Chọn ảnh từ Kho Ảnh làm Ảnh đại diện"
        confirmLabel="Thêm vào Ảnh đại diện"
      />
    </div>
  );
}
