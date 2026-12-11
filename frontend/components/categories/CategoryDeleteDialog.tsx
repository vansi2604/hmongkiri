"use client";

import React, { useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { getImageUrl } from '@/lib/api-client';
import { categoryService } from '@/services/category.service';
import type { CategoryItem } from '@/types/category';

interface CategoryDeleteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  category: CategoryItem | null;
  onSuccess: (deletedId: number, mode: 'soft' | 'hard') => void;
  hardOnly?: boolean;
}

export function CategoryDeleteDialog({
  isOpen,
  onClose,
  category,
  onSuccess,
  hardOnly = false,
}: CategoryDeleteDialogProps) {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.roles?.includes('ROLE_ADMIN'));

  const [deleteMode, setDeleteMode] = useState<'soft' | 'hard'>(hardOnly ? 'hard' : 'soft');
  const [forceUnlink, setForceUnlink] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflictDetail, setConflictDetail] = useState<string | null>(null);

  const effectiveMode: 'soft' | 'hard' = hardOnly ? 'hard' : deleteMode;

  const handleClose = () => {
    setDeleteMode(hardOnly ? 'hard' : 'soft');
    setForceUnlink(false);
    setIsDeleting(false);
    setErrorMessage(null);
    setConflictDetail(null);
    onClose();
  };

  if (!isOpen || !category) return null;

  const linkedProductsCount = category.total_product_count ?? category.product_count ?? 0;
  const linkedChildrenCount = category.children_count ?? 0;
  const hasLinks = linkedProductsCount > 0 || linkedChildrenCount > 0;

  const handleDelete = async () => {
    if (effectiveMode === 'hard' && !isAdmin) return;

    setIsDeleting(true);
    setErrorMessage(null);
    setConflictDetail(null);

    try {
      if (effectiveMode === 'hard') {
        await categoryService.hardDeleteCategory(category.id, forceUnlink);
        onSuccess(category.id, 'hard');
      } else {
        await categoryService.softDeleteCategory(category.id);
        onSuccess(category.id, 'soft');
      }
      handleClose();
    } catch (err: unknown) {
      if (categoryService.isCategoryInUseError(err)) {
        setConflictDetail(
          categoryService.getErrorMessage(
            err,
            `Danh mục "${category.name}" đang được liên kết với sản phẩm hoặc danh mục con.`
          )
        );
      } else {
        setErrorMessage(
          categoryService.getErrorMessage(
            err,
            'Có lỗi xảy ra khi thực hiện thao tác xóa danh mục.'
          )
        );
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 border border-stone-200 space-y-4">
        {/* Header */}
        <div className="flex items-start gap-3.5">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 ${
              effectiveMode === 'hard'
                ? 'bg-rose-100 text-rose-700'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {effectiveMode === 'hard' ? '🗑️' : '👁️‍🗨️'}
          </div>
          <div>
            <h3 className="text-lg font-serif font-black text-stone-900">
              {effectiveMode === 'hard'
                ? 'Xóa Vĩnh Viễn Danh Mục (Hard Delete)'
                : 'Xóa Tạm Thời Danh Mục (Soft Delete)'}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              {hardOnly
                ? 'Danh mục đang ở trạng thái tạm xóa. Kiểm tra kỹ trước khi xóa vĩnh viễn.'
                : 'Chọn phương án xóa tạm thời hoặc xóa hẳn danh mục khỏi hệ thống.'}
            </p>
          </div>
        </div>

        {/* Thông tin danh mục */}
        <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl overflow-hidden bg-stone-200 border border-stone-300 flex-shrink-0 flex items-center justify-center text-xl">
            {category.image_url ? (
              <img
                src={getImageUrl(category.image_url)}
                alt={category.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{category.icon || '🏷️'}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <span className="font-bold text-stone-900 text-xs block truncate">
              {category.name}
            </span>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 mt-0.5">
              <span className="font-mono">/{category.slug}</span>
              {category.code && (
                <>
                  <span>•</span>
                  <span className="font-mono text-amber-800 font-semibold">{category.code}</span>
                </>
              )}
              <span>•</span>
              <span>{linkedProductsCount} sản phẩm</span>
              {linkedChildrenCount > 0 && (
                <>
                  <span>•</span>
                  <span>{linkedChildrenCount} danh mục con</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Chọn chế độ xóa */}
        {hardOnly ? (
          <div className="space-y-2.5 text-xs">
            <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-950 space-y-2">
              <div className="flex items-center gap-2 font-black text-rose-800">
                <span className="text-base">⚠️</span>
                <span>CẢNH BÁO: XÓA VĨNH VIỄN DANH MỤC</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-[11px] text-rose-900 leading-relaxed">
                <li>
                  Danh mục <strong>&quot;{category.name}&quot;</strong> sẽ bị xóa hoàn toàn khỏi cơ sở dữ liệu và <strong>KHÔNG THỂ KHÔI PHỤC</strong>.
                </li>
                <li>
                  Nếu còn sản phẩm hoặc danh mục con liên kết, hệ thống sẽ chặn trừ khi bật tùy chọn gỡ liên kết.
                </li>
              </ul>
            </div>

            {!isAdmin && (
              <div className="p-3 rounded-xl border border-dashed border-stone-200 bg-stone-50 text-[11px] text-stone-500">
                🔒 Chức năng <strong>Xóa vĩnh viễn (Hard Delete)</strong> chỉ dành riêng cho tài khoản Quản trị viên (<code>ROLE_ADMIN</code>).
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            <label className="font-bold text-stone-700 block">Chọn hành động xử lý:</label>

            {/* Option 1: Soft Delete */}
            <div
              onClick={() => {
                setDeleteMode('soft');
                setConflictDetail(null);
              }}
              className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                deleteMode === 'soft'
                  ? 'border-amber-700 bg-amber-50/50 text-stone-900 shadow-2xs'
                  : 'border-stone-200 hover:border-stone-300 text-stone-600'
              }`}
            >
              <input
                type="radio"
                checked={deleteMode === 'soft'}
                onChange={() => {
                  setDeleteMode('soft');
                  setConflictDetail(null);
                }}
                className="mt-0.5 text-amber-700 focus:ring-amber-600"
              />
              <div>
                <span className="font-bold block text-stone-900">
                  1. Xóa tạm thời / Ẩn danh mục (Khuyến nghị)
                </span>
                <span className="text-[11px] text-stone-500 block mt-0.5">
                  Chuyển trạng thái <code>is_active = false</code>. Danh mục không hiển thị ngoài gian hàng nhưng vẫn giữ nguyên liên kết sản phẩm và có thể khôi phục bất kỳ lúc nào.
                </span>
              </div>
            </div>

            {/* Option 2: Hard Delete (Admin Only) */}
            {isAdmin ? (
              <div
                onClick={() => setDeleteMode('hard')}
                className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                  deleteMode === 'hard'
                    ? 'border-rose-600 bg-rose-50/60 text-rose-950 shadow-2xs'
                    : 'border-stone-200 hover:border-stone-300 text-stone-600'
                }`}
              >
                <input
                  type="radio"
                  checked={deleteMode === 'hard'}
                  onChange={() => setDeleteMode('hard')}
                  className="mt-0.5 text-rose-600 focus:ring-rose-600"
                />
                <div>
                  <span className="font-bold text-rose-900 flex items-center gap-1.5">
                    <span>2. Xóa vĩnh viễn khỏi Database (Hard Delete)</span>
                    <span className="px-1.5 py-0.2 rounded-xs bg-rose-600 text-white text-[9px] font-mono">
                      ADMIN ONLY
                    </span>
                  </span>
                  <span className="text-[11px] text-rose-800/80 block mt-0.5">
                    Xóa hẳn bản ghi danh mục khỏi máy chủ. Thao tác này <strong>không thể hoàn tác</strong>.
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-dashed border-stone-200 bg-stone-50 text-[11px] text-stone-400">
                🔒 Tùy chọn <strong>Xóa vĩnh viễn (Hard Delete)</strong> chỉ dành riêng cho tài khoản Quản trị viên (<code>ROLE_ADMIN</code>).
              </div>
            )}
          </div>
        )}

        {/* Force unlink option when Hard Delete is selected and category has links or hit 409 */}
        {effectiveMode === 'hard' && isAdmin && (hasLinks || conflictDetail) && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-2.5">
            <div className="font-bold flex items-center gap-1.5 text-amber-900">
              <span>⚠️</span>
              <span>
                {conflictDetail
                  ? 'Danh mục đang được sử dụng (409 CATEGORY_IN_USE)'
                  : `Danh mục đang có ${linkedProductsCount} sản phẩm và ${linkedChildrenCount} danh mục con`}
              </span>
            </div>
            {conflictDetail && (
              <p className="text-[11px] text-amber-900 leading-relaxed">{conflictDetail}</p>
            )}
            <label className="flex items-start gap-2 cursor-pointer text-[11px] font-semibold text-rose-900">
              <input
                type="checkbox"
                checked={forceUnlink}
                onChange={(e) => setForceUnlink(e.target.checked)}
                className="mt-0.5 rounded border-rose-400 text-rose-600 focus:ring-rose-500"
              />
              <span>
                Xác nhận gỡ liên kết khỏi toàn bộ sản phẩm &amp; tách danh mục con lên cấp gốc rồi xóa vĩnh viễn (<code>force=true</code>)
              </span>
            </label>
            {!hardOnly && conflictDetail && (
              <button
                type="button"
                onClick={() => {
                  setConflictDetail(null);
                  setForceUnlink(false);
                  setDeleteMode('soft');
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-800 text-white font-bold text-[11px] hover:bg-amber-900 transition-colors cursor-pointer"
              >
                Chuyển sang Xóa tạm thời ngay
              </button>
            )}
          </div>
        )}

        {/* General Error */}
        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {errorMessage}
          </div>
        )}

        {/* Footer */}
        <div className="pt-3 border-t border-stone-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isDeleting}
            onClick={handleClose}
            className="px-4 py-2 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-700 font-semibold text-xs cursor-pointer transition-colors"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            disabled={isDeleting || (effectiveMode === 'hard' && !isAdmin)}
            onClick={handleDelete}
            className={`px-5 py-2 rounded-xl text-white font-bold text-xs shadow-xs transition-colors cursor-pointer flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${
              effectiveMode === 'hard'
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-amber-700 hover:bg-amber-800'
            }`}
          >
            {isDeleting ? (
              <>
                <span className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              <span>
                {effectiveMode === 'hard'
                  ? forceUnlink
                    ? 'Gỡ Liên Kết & Xóa Vĩnh Viễn'
                    : 'Xác Nhận Xóa Vĩnh Viễn'
                  : 'Xác Nhận Xóa Tạm Thời'}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default CategoryDeleteDialog;
