"use client";

import React from 'react';
import { MediaFile } from '@/types/media';

interface MediaDeleteDialogProps {
  isOpen: boolean;
  file: MediaFile | null;
  isDeleting: boolean;
  conflictMessage?: string | null;
  onClose: () => void;
  onConfirm: (force?: boolean) => void;
}

export function MediaDeleteDialog({
  isOpen,
  file,
  isDeleting,
  conflictMessage,
  onClose,
  onConfirm,
}: MediaDeleteDialogProps) {
  if (!isOpen || !file) return null;

  const isConflict = Boolean(conflictMessage);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4">
        {/* Header cảnh báo */}
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center text-xl shrink-0">
            ⚠️
          </div>
          <div>
            <h3 className="text-base font-bold text-stone-900">
              {isConflict
                ? 'Tệp đang được sử dụng trên website!'
                : 'Xác nhận xóa tệp vĩnh viễn?'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {isConflict
                ? 'Hệ thống đã chặn thao tác xóa thường để tránh lỗi mất ảnh (404).'
                : 'Thao tác này sẽ xóa bản ghi trong cơ sở dữ liệu và xóa file vật lý trên máy chủ.'}
            </p>
          </div>
        </div>

        {/* Thông tin tệp sắp xóa */}
        <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-stone-500">Tên tệp:</span>
            <span className="font-semibold text-stone-900 truncate max-w-50">
              {file.filename}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-500">Thư mục:</span>
            <span className="font-mono text-stone-700">{file.folder}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-500">Mã ID:</span>
            <span className="text-stone-700 font-mono">#{file.id}</span>
          </div>
        </div>

        {/* Chi tiết xung đột hoặc cảnh báo chung */}
        {isConflict ? (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-900 leading-relaxed space-y-1">
            <p className="font-bold">Chi tiết tham chiếu (409 Conflict):</p>
            <p>{conflictMessage}</p>
            <p className="text-rose-700 pt-1">
              Nếu bạn chọn <strong>Buộc Xóa &amp; Gỡ Liên Kết</strong>, hệ thống sẽ tự động xóa liên kết ảnh ở các mục trên trước khi xóa tệp.
            </p>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
            <strong>Lưu ý quan trọng:</strong> Nếu tệp này đang được liên kết trong Sản phẩm, Mẫu may đo hoặc Banner trang chủ, hệ thống sẽ cảnh báo và chặn xóa nhầm.
          </div>
        )}

        {/* Các nút hành động */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors"
          >
            Hủy bỏ
          </button>
          {isConflict ? (
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => onConfirm(true)}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-700 hover:bg-rose-800 text-white shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {isDeleting ? 'Đang gỡ & xóa...' : '🗑️ Buộc Xóa & Gỡ Liên Kết'}
            </button>
          ) : (
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => onConfirm(false)}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {isDeleting ? 'Đang xóa...' : '🗑️ Xóa Vĩnh Viễn'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
