"use client";

import { useEffect, useState } from 'react';
import { getImageUrl } from '@/lib/api-client';
import { mediaService } from '@/services/media.service';

/**
 * Resolve URL ảnh công khai (/uploads/...) đồng bộ hoặc tự động fetch Blob URL có Bearer token
 * cho các đường dẫn riêng tư (/api/v1/media/private/...), kèm tự động thu hồi bộ nhớ khi unmount.
 */
export function useResolvedMediaUrl(path?: string | null): string {
  const isPrivate = mediaService.isPrivateUrl(path);
  const [privateEntry, setPrivateEntry] = useState<{
    source: string;
    blobUrl: string;
  } | null>(null);

  useEffect(() => {
    if (!path || !isPrivate) return;

    let cancelled = false;
    let createdBlobUrl = '';

    mediaService
      .fetchProtectedBlobUrl(path)
      .then((blobUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdBlobUrl = blobUrl;
        setPrivateEntry({ source: path, blobUrl });
      })
      .catch(() => {
        // Bỏ qua nếu không có quyền hoặc token hết hạn
      });

    return () => {
      cancelled = true;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [path, isPrivate]);

  if (!path) return '';
  if (!isPrivate) return getImageUrl(path);
  return privateEntry?.source === path ? privateEntry.blobUrl : '';
}
