"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { MediaFile, MediaFolder } from '@/types/media';
import { MediaBrowser } from './MediaBrowser';

interface MediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (files: MediaFile[]) => void;
  multiple?: boolean;
  targetFolder?: MediaFolder | string;
  title?: string;
  confirmLabel?: string;
}

export function MediaPickerModal({
  isOpen,
  onClose,
  onSelect,
  multiple = false,
  targetFolder,
  title = 'Chọn ảnh từ Kho Ảnh tập trung',
  confirmLabel,
}: MediaPickerModalProps) {
  const [selectedFiles, setSelectedFiles] = useState<MediaFile[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      setSelectedFiles([]);
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen]);

  const externalSelectedIds = useMemo(
    () => selectedFiles.map((f) => f.id),
    [selectedFiles]
  );

  if (!isOpen) return null;

  const handleConfirm = () => {
    const finalSelection = multiple ? selectedFiles : selectedFiles.slice(0, 1);
    onSelect(finalSelection);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-6xl h-[90vh] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-stone-200">
        {/* Header Modal */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-4 bg-stone-50">
          <div>
            <h2 className="text-base font-bold text-stone-900">{title}</h2>
            <p className="text-xs text-stone-500">
              {multiple
                ? 'Click chọn nhiều ảnh có sẵn hoặc tải ảnh mới trực tiếp rồi bấm xác nhận'
                : 'Chọn 1 ảnh có sẵn hoặc tải ảnh mới trực tiếp rồi bấm xác nhận'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard_control/media"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 text-xs font-semibold transition-colors"
              title="Mở Kho Ảnh tập trung để quản lý toàn bộ media"
            >
              <span>☁️ Mở Kho Ảnh Media</span>
              <span className="text-amber-700">↗</span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full hover:bg-stone-200 text-stone-500 hover:text-stone-800 flex items-center justify-center text-sm font-bold transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Nội dung Modal: chọn từ Kho Ảnh hoặc tải lên trực tiếp */}
        <div className="flex-1 overflow-hidden p-4 relative">
          <MediaBrowser
            mode="images"
            isPickerMode={true}
            multipleSelection={multiple}
            initialFolder={targetFolder}
            allowUploadInPicker={true}
            externalSelectedIds={externalSelectedIds}
            onSelectFiles={(files) => setSelectedFiles(files)}
          />
        </div>

        {/* Footer Modal: Hành động */}
        <div className="px-6 py-3.5 border-t border-stone-200 bg-stone-50 flex items-center justify-between">
          <div className="text-xs text-stone-500">
            {selectedFiles.length > 0 ? (
              <span className="font-semibold text-amber-900">
                Đã chọn {selectedFiles.length} ảnh
              </span>
            ) : (
              <span>Vui lòng click chọn ít nhất 1 ảnh trong danh sách</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              disabled={selectedFiles.length === 0}
              onClick={handleConfirm}
              className="px-5 py-2 text-xs font-bold bg-stone-900 hover:bg-amber-800 text-white rounded-xl shadow-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {confirmLabel || 'Xác Nhận Chọn'}{' '}
              {selectedFiles.length > 0 ? `(${selectedFiles.length})` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
