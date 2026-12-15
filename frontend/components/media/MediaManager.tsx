"use client";

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  MediaFile,
  MediaFolder,
  MediaStorageStats,
  MediaType,
  MediaListParams,
} from '@/types/media';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/errors';
import { mediaService } from '@/services/media.service';
import { MediaSidebar } from './MediaSidebar';
import { MediaHeader } from './MediaHeader';
import { MediaDropzone } from './MediaDropzone';
import { MediaGrid } from './MediaGrid';
import { MediaList } from './MediaList';
import { MediaPagination } from './MediaPagination';
import { MediaInspector } from './MediaInspector';
import { MediaDeleteDialog } from './MediaDeleteDialog';
import { MediaPreviewModal } from './MediaPreviewModal';

interface MediaManagerProps {
  initialFolder?: string | null;
  onSelectFiles?: (files: MediaFile[]) => void;
  isPickerMode?: boolean;
  multipleSelection?: boolean;
  externalSelectedIds?: number[];
  refreshTrigger?: number;
}

export function MediaManager({
  initialFolder = null,
  onSelectFiles,
  isPickerMode = false,
  multipleSelection = true,
  externalSelectedIds,
  refreshTrigger = 0,
}: MediaManagerProps) {
  // 1. Quản lý Bộ lọc & Phân trang
  const [selectedFolder, setSelectedFolder] = useState<string | null>(initialFolder);
  const [selectedMediaType, setSelectedMediaType] = useState<MediaType | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [skip, setSkip] = useState(0);
  const [limit, setLimit] = useState(50);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isDropzoneOpen, setIsDropzoneOpen] = useState(false);

  // 2. Dữ liệu Media & Thống kê dung lượng
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [stats, setStats] = useState<MediaStorageStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 3. Selection & Inspector State
  const [selectedIds, setSelectedIds] = useState<number[]>(externalSelectedIds ?? []);
  const [activeFile, setActiveFile] = useState<MediaFile | null>(null);

  // 4. Modals State
  const [previewFile, setPreviewFile] = useState<MediaFile | null>(null);
  const [fileToDelete, setFileToDelete] = useState<MediaFile | null>(null);
  const [deleteConflictMessage, setDeleteConflictMessage] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchStats = useCallback(async () => {
    try {
      const data = await mediaService.getStats();
      setStats(data);
    } catch {
      // Không chặn UI chính nếu thống kê tạm lỗi
    }
  }, []);

  // Fetch dữ liệu từ API Backend
  const fetchMediaList = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    const params: MediaListParams = {
      folder: selectedFolder || undefined,
      media_type: selectedMediaType === 'ALL' ? undefined : selectedMediaType,
      skip,
      limit,
    };

    try {
      const [data] = await Promise.all([mediaService.getList(params), fetchStats()]);
      setFiles(data);
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Không thể tải danh sách tệp tin'));
    } finally {
      setIsLoading(false);
    }
  }, [selectedFolder, selectedMediaType, skip, limit, fetchStats]);

  useEffect(() => {
    let ignore = false;
    const loadMedia = async () => {
      const params: MediaListParams = {
        folder: selectedFolder || undefined,
        media_type: selectedMediaType === 'ALL' ? undefined : selectedMediaType,
        skip,
        limit,
      };

      try {
        const [data, statsData] = await Promise.all([
          mediaService.getList(params),
          mediaService.getStats().catch(() => null),
        ]);
        if (!ignore) {
          setFiles(data);
          if (statsData) setStats(statsData);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setErrorMessage(getErrorMessage(err, 'Không thể tải danh sách tệp tin'));
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    };

    loadMedia();

    return () => {
      ignore = true;
    };
  }, [selectedFolder, selectedMediaType, skip, limit, refreshTrigger]);

  // Đồng bộ lựa chọn từ bên ngoài (vd MediaPickerModal sau khi vừa upload xong)
  useEffect(() => {
    if (!externalSelectedIds) return;
    const timer = setTimeout(() => {
      setSelectedIds(externalSelectedIds);
    }, 0);
    return () => clearTimeout(timer);
  }, [externalSelectedIds]);

  // Reset skip về 0 khi đổi folder hoặc loại media
  const handleSelectFolder = (folder: string | null) => {
    setSelectedFolder(folder);
    setSkip(0);
  };

  const handleMediaTypeChange = (type: MediaType | 'ALL') => {
    setSelectedMediaType(type);
    setSkip(0);
  };

  // Lọc tìm kiếm theo tên hoặc alt_text phía client (nếu có từ khóa)
  const filteredFiles = useMemo(() => {
    if (!searchQuery.trim()) return files;
    const query = searchQuery.toLowerCase().trim();
    return files.filter(
      (f) =>
        f.filename.toLowerCase().includes(query) ||
        (f.alt_text && f.alt_text.toLowerCase().includes(query)) ||
        f.folder.toLowerCase().includes(query)
    );
  }, [files, searchQuery]);

  // Xử lý chọn tệp tin (hỗ trợ chọn đơn & chọn nhiều)
  const handleSelectFile = (file: MediaFile, isMulti: boolean) => {
    setActiveFile(file);

    if (isPickerMode && !multipleSelection) {
      const nextIds = [file.id];
      setSelectedIds(nextIds);
      if (onSelectFiles) onSelectFiles([file]);
      return;
    }

    const nextIds = isMulti
      ? selectedIds.includes(file.id)
        ? selectedIds.filter((id) => id !== file.id)
        : [...selectedIds, file.id]
      : [file.id];

    setSelectedIds(nextIds);
    if (isPickerMode && onSelectFiles) {
      const selectedMap = new Map<number, MediaFile>();
      files.forEach((f) => {
        if (nextIds.includes(f.id)) selectedMap.set(f.id, f);
      });
      if (nextIds.includes(file.id)) selectedMap.set(file.id, file);
      onSelectFiles(nextIds.map((id) => selectedMap.get(id)).filter((x): x is MediaFile => Boolean(x)));
    }
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
    if (isPickerMode && onSelectFiles) {
      onSelectFiles([]);
    }
  };

  // Cập nhật sau khi upload tệp mới
  const handleUploadSuccess = (newFiles: MediaFile[]) => {
    setFiles((prev) => {
      const existingIds = new Set(newFiles.map((f) => f.id));
      return [...newFiles, ...prev.filter((f) => !existingIds.has(f.id))];
    });
    if (newFiles.length > 0) {
      setActiveFile(newFiles[0]);
      if (isPickerMode) {
        const picked = multipleSelection ? newFiles : newFiles.slice(0, 1);
        setSelectedIds(picked.map((f) => f.id));
        if (onSelectFiles) onSelectFiles(picked);
      }
    }
    void fetchStats();
  };

  // Cập nhật sau khi sửa alt_text
  const handleFileUpdated = (updated: MediaFile) => {
    setFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    setActiveFile(updated);
  };

  // Xóa tệp vĩnh viễn (xử lý 409 Conflict khi tệp đang được tham chiếu)
  const handleConfirmDelete = async (force = false) => {
    if (!fileToDelete) return;
    setIsDeleting(true);

    try {
      await mediaService.delete(fileToDelete.id, force);
      setFiles((prev) => prev.filter((f) => f.id !== fileToDelete.id));
      setSelectedIds((prev) => prev.filter((id) => id !== fileToDelete.id));
      if (activeFile?.id === fileToDelete.id) {
        setActiveFile(null);
      }
      setFileToDelete(null);
      setDeleteConflictMessage(null);
      void fetchStats();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.response?.status === 409 && !force) {
        setDeleteConflictMessage(
          getErrorMessage(
            err,
            'Tệp media này đang được sử dụng ở nơi khác. Bạn có muốn buộc xóa và gỡ liên kết không?'
          )
        );
      } else {
        setErrorMessage(getErrorMessage(err, 'Xóa tệp thất bại'));
        setFileToDelete(null);
        setDeleteConflictMessage(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row h-full min-h-[750px] bg-stone-100 rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
      {/* 1. Sidebar Thư mục bên trái */}
      <MediaSidebar
        selectedFolder={selectedFolder}
        onSelectFolder={handleSelectFolder}
        stats={stats}
      />

      {/* 2. Vùng Canvas Trung Tâm */}
      <div className="flex-1 flex flex-col min-w-0 bg-stone-50">
        {/* Header Toolbar */}
        <MediaHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedMediaType={selectedMediaType}
          onMediaTypeChange={handleMediaTypeChange}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          isDropzoneOpen={isDropzoneOpen}
          onToggleDropzone={() => setIsDropzoneOpen((prev) => !prev)}
          onRefresh={fetchMediaList}
          selectedCount={selectedIds.length}
          onClearSelection={handleClearSelection}
        />

        {/* Thông báo lỗi nếu có */}
        {errorMessage && (
          <div className="mx-4 mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <span>⚠️ {errorMessage}</span>
            <button
              type="button"
              onClick={fetchMediaList}
              className="text-rose-900 font-bold hover:underline"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Dropzone Kéo Thả Upload (Mở ra khi bấm nút hoặc kéo file) */}
        {isDropzoneOpen && (
          <div className="p-4 border-b border-stone-200 bg-amber-50/30 animate-in slide-in-from-top-2 duration-150">
            <MediaDropzone
              currentFolder={selectedFolder || MediaFolder.PRODUCTS_ORIGINALS}
              onUploadSuccess={handleUploadSuccess}
            />
          </div>
        )}

        {/* Vùng Lưới / Bảng danh sách Tệp */}
        <div className="flex-1 overflow-y-auto">
          {viewMode === 'grid' ? (
            <MediaGrid
              files={filteredFiles}
              isLoading={isLoading}
              selectedIds={selectedIds}
              onSelect={handleSelectFile}
              onOpenPreview={(f) => setPreviewFile(f)}
            />
          ) : (
            <MediaList
              files={filteredFiles}
              isLoading={isLoading}
              selectedIds={selectedIds}
              onSelect={handleSelectFile}
              onOpenPreview={(f) => setPreviewFile(f)}
            />
          )}
        </div>

        {/* Thanh Phân Trang Pagination */}
        <MediaPagination
          skip={skip}
          limit={limit}
          currentCount={filteredFiles.length}
          onPageChange={setSkip}
          onLimitChange={(newLimit) => {
            setLimit(newLimit);
            setSkip(0);
          }}
        />
      </div>

      {/* 3. Bảng Inspector Chi tiết bên phải (chỉ hiện trên màn hình desktop lớn hoặc khi có activeFile) */}
      <MediaInspector
        file={activeFile}
        onClose={() => setActiveFile(null)}
        onFileUpdated={handleFileUpdated}
        onRequestDelete={(f) => {
          setDeleteConflictMessage(null);
          setFileToDelete(f);
        }}
        onOpenPreview={(f) => setPreviewFile(f)}
      />

      {/* 4. Modal Lightbox Phóng to Chi tiết */}
      <MediaPreviewModal
        isOpen={Boolean(previewFile)}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />

      {/* 5. Modal Cảnh Báo Xóa Vĩnh Viễn */}
      <MediaDeleteDialog
        isOpen={Boolean(fileToDelete)}
        file={fileToDelete}
        isDeleting={isDeleting}
        conflictMessage={deleteConflictMessage}
        onClose={() => {
          setFileToDelete(null);
          setDeleteConflictMessage(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
