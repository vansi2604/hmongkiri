"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  MediaFile,
  MediaFolder,
  MediaListParams,
  MediaType,
} from '@/types/media';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/errors';
import { mediaService } from '@/services/media.service';
import { MediaHeader } from './MediaHeader';
import { MediaDropzone } from './MediaDropzone';
import { MediaGrid } from './MediaGrid';
import { MediaList } from './MediaList';
import { MediaPagination } from './MediaPagination';
import { MediaInspector } from './MediaInspector';
import { MediaDeleteDialog } from './MediaDeleteDialog';
import { MediaPreviewModal } from './MediaPreviewModal';

export type MediaLibraryMode = 'images' | 'avatars' | 'videos';

interface MediaBrowserProps {
  mode?: MediaLibraryMode;
  isPickerMode?: boolean;
  multipleSelection?: boolean;
  initialFolder?: MediaFolder | string;
  allowUploadInPicker?: boolean;
  externalSelectedIds?: number[];
  onSelectFiles?: (files: MediaFile[]) => void;
  refreshTrigger?: number;
  onOpenAddAvatars?: () => void;
  onStatsChanged?: () => void;
}

export function MediaBrowser({
  mode = 'images',
  isPickerMode = false,
  multipleSelection = true,
  initialFolder,
  allowUploadInPicker = false,
  externalSelectedIds,
  onSelectFiles,
  refreshTrigger = 0,
  onOpenAddAvatars,
  onStatsChanged,
}: MediaBrowserProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>(initialFolder ? String(initialFolder) : '');
  const [skip, setSkip] = useState(0);
  const [limit, setLimit] = useState(50);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isDropzoneOpen, setIsDropzoneOpen] = useState(false);
  const [isBulkUpdatingAvatar, setIsBulkUpdatingAvatar] = useState(false);

  const [files, setFiles] = useState<MediaFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<number[]>(externalSelectedIds ?? []);
  const selectedFileCacheRef = useRef<Map<number, MediaFile>>(new Map());
  const [activeFile, setActiveFile] = useState<MediaFile | null>(null);

  const [previewFile, setPreviewFile] = useState<MediaFile | null>(null);
  const [filesToDelete, setFilesToDelete] = useState<MediaFile[]>([]);
  const [deleteConflictMessage, setDeleteConflictMessage] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const canUpload = (mode === 'images' || mode === 'videos') && (!isPickerMode || allowUploadInPicker);
  const canManageAvatars = !isPickerMode && (mode === 'images' || mode === 'avatars');
  const canDelete = !isPickerMode && (mode === 'images' || mode === 'videos');
  const uploadFolder =
    (initialFolder ? String(initialFolder) : '') ||
    (mode === 'videos' ? MediaFolder.VIDEOS_PRODUCTS : MediaFolder.PRODUCTS_ORIGINALS);

  const buildQueryParams = useCallback((): MediaListParams => {
    if (mode === 'videos') {
      return {
        folder: MediaFolder.VIDEOS_PRODUCTS,
        media_type: MediaType.VIDEO,
        exclude_private: true,
        skip,
        limit,
      };
    }
    if (mode === 'avatars') {
      return {
        media_type: MediaType.IMAGE,
        is_avatar_allowed: true,
        exclude_private: true,
        skip,
        limit,
      };
    }
    return {
      folder: folderFilter || undefined,
      media_type: MediaType.IMAGE,
      exclude_private: true,
      skip,
      limit,
    };
  }, [mode, folderFilter, skip, limit]);

  const fetchMediaList = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await mediaService.getList(buildQueryParams());
      data.forEach((f) => selectedFileCacheRef.current.set(f.id, f));
      setFiles(data);
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Không thể tải danh sách tệp tin'));
    } finally {
      setIsLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    let ignore = false;
    const loadMedia = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const data = await mediaService.getList(buildQueryParams());
        if (!ignore) {
          data.forEach((f) => selectedFileCacheRef.current.set(f.id, f));
          setFiles(data);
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

    void loadMedia();
    return () => {
      ignore = true;
    };
  }, [buildQueryParams, refreshTrigger]);

  useEffect(() => {
    if (!externalSelectedIds) return;
    const timer = setTimeout(() => {
      setSelectedIds(externalSelectedIds);
    }, 0);
    return () => clearTimeout(timer);
  }, [externalSelectedIds]);

  const filteredFiles = useMemo(() => {
    if (!searchQuery.trim()) return files;
    const query = searchQuery.toLowerCase().trim();
    return files.filter(
      (f) =>
        f.filename.toLowerCase().includes(query) ||
        (f.alt_text && f.alt_text.toLowerCase().includes(query))
    );
  }, [files, searchQuery]);

  const emitSelectedFiles = useCallback(
    (ids: number[]) => {
      if (!isPickerMode || !onSelectFiles) return;
      const selectedList = ids
        .map((id) => selectedFileCacheRef.current.get(id) ?? files.find((f) => f.id === id))
        .filter((x): x is MediaFile => Boolean(x));
      onSelectFiles(selectedList);
    },
    [isPickerMode, onSelectFiles, files]
  );

  const handleSelectFile = (file: MediaFile, isMulti: boolean) => {
    setActiveFile(file);
    selectedFileCacheRef.current.set(file.id, file);

    if (isPickerMode && !multipleSelection) {
      const nextIds = [file.id];
      setSelectedIds(nextIds);
      if (onSelectFiles) onSelectFiles([file]);
      return;
    }

    const effectiveMulti = isMulti || (isPickerMode && multipleSelection);
    const nextIds = effectiveMulti
      ? selectedIds.includes(file.id)
        ? selectedIds.filter((id) => id !== file.id)
        : [...selectedIds, file.id]
      : [file.id];

    setSelectedIds(nextIds);
    emitSelectedFiles(nextIds);
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
    if (isPickerMode && onSelectFiles) {
      onSelectFiles([]);
    }
  };

  const handleUploadSuccess = (newFiles: MediaFile[]) => {
    newFiles.forEach((f) => selectedFileCacheRef.current.set(f.id, f));
    setFiles((prev) => {
      const existingIds = new Set(newFiles.map((f) => f.id));
      return [...newFiles, ...prev.filter((f) => !existingIds.has(f.id))];
    });
    if (newFiles.length > 0) {
      setActiveFile(newFiles[0]);
      if (isPickerMode && onSelectFiles) {
        if (multipleSelection) {
          const mergedIds = Array.from(new Set([...selectedIds, ...newFiles.map((f) => f.id)]));
          setSelectedIds(mergedIds);
          const resolved = mergedIds
            .map((id) => selectedFileCacheRef.current.get(id) ?? files.find((f) => f.id === id))
            .filter((x): x is MediaFile => Boolean(x));
          onSelectFiles(resolved);
        } else {
          setSelectedIds([newFiles[0].id]);
          onSelectFiles([newFiles[0]]);
        }
        setIsDropzoneOpen(false);
      }
    }
    onStatsChanged?.();
  };

  const handleFileUpdated = (updated: MediaFile) => {
    setFiles((prev) => {
      const mapped = prev.map((f) => (f.id === updated.id ? updated : f));
      return mode === 'avatars' ? mapped.filter((f) => f.is_avatar_allowed) : mapped;
    });
    if (activeFile?.id === updated.id) {
      if (mode === 'avatars' && !updated.is_avatar_allowed) {
        setActiveFile(null);
      } else {
        setActiveFile(updated);
      }
    }
  };

  const handleToggleAvatarAllowed = async (file: MediaFile) => {
    setErrorMessage(null);
    try {
      const updated = await mediaService.update(file.id, {
        is_avatar_allowed: !file.is_avatar_allowed,
      });
      handleFileUpdated(updated);
      if (mode === 'avatars' && !updated.is_avatar_allowed) {
        setSelectedIds((prev) => prev.filter((id) => id !== updated.id));
      }
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Không thể cập nhật quyền Avatar'));
    }
  };

  const handleBulkSetAvatarAllowed = async (allowed: boolean) => {
    if (selectedIds.length === 0 || isBulkUpdatingAvatar) return;
    setIsBulkUpdatingAvatar(true);
    setErrorMessage(null);
    try {
      const updatedItems = await mediaService.bulkUpdateAvatarAllowed(selectedIds, allowed);
      const updatedMap = new Map(updatedItems.map((item) => [item.id, item]));
      setFiles((prev) => {
        const mapped = prev.map((f) => updatedMap.get(f.id) ?? f);
        return mode === 'avatars' ? mapped.filter((f) => f.is_avatar_allowed) : mapped;
      });
      if (mode === 'avatars' && !allowed) {
        setSelectedIds([]);
        if (activeFile && updatedMap.has(activeFile.id)) {
          setActiveFile(null);
        }
      } else if (activeFile && updatedMap.has(activeFile.id)) {
        setActiveFile(updatedMap.get(activeFile.id) ?? activeFile);
      }
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Không thể cập nhật hàng loạt quyền Avatar'));
    } finally {
      setIsBulkUpdatingAvatar(false);
    }
  };

  const handleRequestDelete = (targets: MediaFile[]) => {
    if (targets.length === 0) return;
    setDeleteConflictMessage(null);
    setFilesToDelete(targets);
  };

  const handleRequestBulkDelete = () => {
    const selectedSet = new Set(selectedIds);
    const targets = files.filter((f) => selectedSet.has(f.id));
    handleRequestDelete(targets);
  };

  const handleConfirmDelete = async (force = false) => {
    if (filesToDelete.length === 0) return;
    setIsDeleting(true);
    setErrorMessage(null);

    try {
      const targetIds = filesToDelete.map((f) => f.id);
      if (targetIds.length === 1) {
        await mediaService.delete(targetIds[0], force);
      } else {
        await mediaService.bulkDelete(targetIds, force);
      }

      const deletedSet = new Set(targetIds);
      setFiles((prev) => prev.filter((f) => !deletedSet.has(f.id)));
      setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      if (activeFile && deletedSet.has(activeFile.id)) {
        setActiveFile(null);
      }
      setFilesToDelete([]);
      setDeleteConflictMessage(null);
      onStatsChanged?.();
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
        setFilesToDelete([]);
        setDeleteConflictMessage(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const summaryText = isPickerMode
    ? multipleSelection
      ? 'Bấm trực tiếp vào từng ảnh để chọn nhiều ảnh, hoặc bấm "☁️ Tải Lên Ảnh" để thêm ảnh mới.'
      : 'Chọn 1 ảnh từ Kho Ảnh hoặc tải lên ảnh mới trực tiếp.'
    : mode === 'avatars'
      ? 'Danh sách ảnh đại diện cho phép khách hàng lựa chọn. Bấm "+ Thêm ảnh làm ảnh đại diện" để chọn từ Kho Ảnh.'
      : mode === 'videos'
        ? 'Kho lưu trữ video sản phẩm tập trung (MP4, MOV, WEBM, MKV).'
        : 'Kho ảnh tập trung dùng chung cho Sản phẩm, Danh mục, Banner, Logo và Ảnh đại diện.';

  return (
    <div
      className={`flex flex-col lg:flex-row h-full ${
        isPickerMode ? 'min-h-0' : 'min-h-[680px]'
      } bg-stone-50 rounded-2xl border border-stone-200 overflow-hidden`}
    >
      <div className="flex-1 flex flex-col min-w-0 bg-stone-50">
        <MediaHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            mode === 'videos'
              ? 'Tìm theo tên video hoặc chú thích...'
              : 'Tìm theo tên ảnh hoặc chú thích alt_text...'
          }
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          isDropzoneOpen={isDropzoneOpen}
          onToggleDropzone={canUpload ? () => setIsDropzoneOpen((prev) => !prev) : undefined}
          uploadButtonLabel={mode === 'videos' ? '🎬 Tải Lên Video' : '☁️ Tải Lên Ảnh'}
          onOpenAddAvatars={!isPickerMode && mode === 'avatars' ? onOpenAddAvatars : undefined}
          onRefresh={fetchMediaList}
          selectedCount={selectedIds.length}
          onClearSelection={handleClearSelection}
          onBulkSetAvatarAllowed={canManageAvatars ? handleBulkSetAvatarAllowed : undefined}
          bulkAvatarRemoveOnly={mode === 'avatars'}
          isBulkUpdatingAvatar={isBulkUpdatingAvatar}
          onBulkDelete={canDelete ? handleRequestBulkDelete : undefined}
          isBulkDeleting={isDeleting}
          summaryText={summaryText}
        />

        {errorMessage && (
          <div className="mx-4 mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <span>⚠️ {errorMessage}</span>
            <button
              type="button"
              onClick={fetchMediaList}
              className="text-rose-900 font-bold hover:underline cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        )}

        {canUpload && isDropzoneOpen && (
          <div className="p-4 border-b border-stone-200 bg-amber-50/30 animate-in slide-in-from-top-2 duration-150">
            <MediaDropzone
              currentFolder={uploadFolder}
              onUploadSuccess={handleUploadSuccess}
            />
          </div>
        )}

        {isPickerMode && initialFolder && mode === 'images' && (
          <div className="px-4 py-2 border-b border-stone-200 bg-white flex flex-wrap items-center gap-2 text-xs">
            <span className="text-stone-500 font-medium">Nguồn ảnh:</span>
            <button
              type="button"
              onClick={() => {
                setFolderFilter(String(initialFolder));
                setSkip(0);
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                folderFilter === String(initialFolder)
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              Thư mục {String(initialFolder)}
            </button>
            <button
              type="button"
              onClick={() => {
                setFolderFilter('');
                setSkip(0);
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                folderFilter === ''
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              Tất cả ảnh công khai
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {viewMode === 'grid' ? (
            <MediaGrid
              files={filteredFiles}
              isLoading={isLoading}
              selectedIds={selectedIds}
              alwaysMultiSelect={isPickerMode && multipleSelection}
              showSelectionOrder={isPickerMode && multipleSelection}
              onSelect={handleSelectFile}
              onOpenPreview={(f) => setPreviewFile(f)}
              onToggleAvatarAllowed={canManageAvatars ? handleToggleAvatarAllowed : undefined}
              onRequestDelete={canDelete ? (f) => handleRequestDelete([f]) : undefined}
            />
          ) : (
            <MediaList
              files={filteredFiles}
              isLoading={isLoading}
              selectedIds={selectedIds}
              alwaysMultiSelect={isPickerMode && multipleSelection}
              onSelect={handleSelectFile}
              onOpenPreview={(f) => setPreviewFile(f)}
              onToggleAvatarAllowed={canManageAvatars ? handleToggleAvatarAllowed : undefined}
              onRequestDelete={canDelete ? (f) => handleRequestDelete([f]) : undefined}
            />
          )}
        </div>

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

      {!isPickerMode && (
        <MediaInspector
          file={activeFile}
          onClose={() => setActiveFile(null)}
          onFileUpdated={handleFileUpdated}
          onRequestDelete={canDelete ? (f) => handleRequestDelete([f]) : undefined}
          onOpenPreview={(f) => setPreviewFile(f)}
        />
      )}

      <MediaPreviewModal
        isOpen={Boolean(previewFile)}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />

      <MediaDeleteDialog
        isOpen={filesToDelete.length > 0}
        files={filesToDelete}
        isDeleting={isDeleting}
        conflictMessage={deleteConflictMessage}
        onClose={() => {
          setFilesToDelete([]);
          setDeleteConflictMessage(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
