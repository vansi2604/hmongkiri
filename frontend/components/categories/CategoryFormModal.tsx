"use client";

import React, { useMemo, useState } from 'react';
import { MediaPickerModal } from '@/components/media/MediaPickerModal';
import { getImageUrl } from '@/lib/api-client';
import { categoryService } from '@/services/category.service';
import type {
  CategoryCreatePayload,
  CategoryItem,
  CategoryUpdatePayload,
} from '@/types/category';
import { MediaFolder, type MediaFile } from '@/types/media';
import { generateProductSlug } from '@/utils/product.utils';

interface CategoryFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  categoryToEdit?: CategoryItem | null;
  allCategories: CategoryItem[];
  onSuccess: (saved: CategoryItem, isEdit: boolean) => void;
}

const QUICK_ICONS = ['👘', '✨', '💍', '🧥', '🎭', '📿', '🧣', '👜', '🪡', '🏷️'];

function collectDescendantIds(rootId: number, categories: CategoryItem[]): Set<number> {
  const childrenByParent = new Map<number, number[]>();
  for (const cat of categories) {
    if (cat.parent_id !== null && cat.parent_id !== undefined) {
      const list = childrenByParent.get(cat.parent_id) ?? [];
      list.push(cat.id);
      childrenByParent.set(cat.parent_id, list);
    }
  }
  const blocked = new Set<number>([rootId]);
  const stack = [rootId];
  while (stack.length > 0) {
    const curr = stack.pop();
    if (curr === undefined) continue;
    for (const childId of childrenByParent.get(curr) ?? []) {
      if (!blocked.has(childId)) {
        blocked.add(childId);
        stack.push(childId);
      }
    }
  }
  return blocked;
}

export function CategoryFormModal({
  isOpen,
  onClose,
  categoryToEdit,
  allCategories,
  onSuccess,
}: CategoryFormModalProps) {
  if (!isOpen) return null;

  return (
    <CategoryFormModalInner
      key={categoryToEdit?.id ?? 'new'}
      onClose={onClose}
      categoryToEdit={categoryToEdit}
      allCategories={allCategories}
      onSuccess={onSuccess}
    />
  );
}

function CategoryFormModalInner({
  onClose,
  categoryToEdit,
  allCategories,
  onSuccess,
}: Omit<CategoryFormModalProps, 'isOpen'>) {
  const defaultDisplayOrder =
    allCategories.reduce((max, c) => Math.max(max, c.display_order ?? 0), 0) + 1;

  const [name, setName] = useState(categoryToEdit?.name || '');
  const [slug, setSlug] = useState(categoryToEdit?.slug || '');
  const [isSlugManual, setIsSlugManual] = useState(Boolean(categoryToEdit));
  const [code, setCode] = useState(categoryToEdit?.code || '');
  const [parentId, setParentId] = useState<string>(
    categoryToEdit?.parent_id !== null && categoryToEdit?.parent_id !== undefined
      ? String(categoryToEdit.parent_id)
      : ''
  );
  const [icon, setIcon] = useState(categoryToEdit ? categoryToEdit.icon || '' : '🏷️');
  const [imageUrl, setImageUrl] = useState(categoryToEdit?.image_url || '');
  const [displayOrder, setDisplayOrder] = useState<number>(
    categoryToEdit ? (categoryToEdit.display_order ?? 0) : defaultDisplayOrder
  );
  const [description, setDescription] = useState(categoryToEdit?.description || '');
  const [isActive, setIsActive] = useState(categoryToEdit?.is_active ?? true);

  const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isSystemCategory = Boolean(categoryToEdit?.is_system);

  const eligibleParentOptions = useMemo(() => {
    if (!categoryToEdit) return allCategories;
    const blocked = collectDescendantIds(categoryToEdit.id, allCategories);
    return allCategories.filter((cat) => !blocked.has(cat.id));
  }, [allCategories, categoryToEdit]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setName(val);
    if (!isSlugManual) {
      setSlug(generateProductSlug(val));
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSlug(e.target.value);
    setIsSlugManual(true);
  };

  const handleSelectMedia = (files: MediaFile[]) => {
    if (files.length > 0) {
      setImageUrl(files[0].url);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanedName = name.trim();
    if (!cleanedName) {
      setErrorMessage('Vui lòng nhập tên danh mục.');
      return;
    }
    if (displayOrder < 0) {
      setErrorMessage('Thứ tự hiển thị phải lớn hơn hoặc bằng 0.');
      return;
    }

    setIsSubmitting(true);
    try {
      const parsedParentId = parentId ? Number(parentId) : null;
      const cleanedSlug = slug.trim() || null;
      const cleanedCode = code.trim() ? code.trim().toUpperCase() : null;
      const cleanedDescription = description.trim() || null;
      const cleanedIcon = icon.trim() || null;
      const cleanedImageUrl = imageUrl.trim() || null;

      if (categoryToEdit) {
        const updatePayload: CategoryUpdatePayload = isSystemCategory
          ? {
              name: cleanedName,
              description: cleanedDescription,
              icon: cleanedIcon,
              image_url: cleanedImageUrl,
              parent_id: parsedParentId,
              display_order: Number(displayOrder),
            }
          : {
              name: cleanedName,
              slug: cleanedSlug,
              code: cleanedCode,
              description: cleanedDescription,
              icon: cleanedIcon,
              image_url: cleanedImageUrl,
              parent_id: parsedParentId,
              display_order: Number(displayOrder),
              is_active: isActive,
            };
        const updated = await categoryService.updateCategory(
          categoryToEdit.id,
          updatePayload
        );
        onSuccess(updated, true);
      } else {
        const createPayload: CategoryCreatePayload = {
          name: cleanedName,
          slug: cleanedSlug,
          code: cleanedCode,
          description: cleanedDescription,
          icon: cleanedIcon,
          image_url: cleanedImageUrl,
          parent_id: parsedParentId,
          display_order: Number(displayOrder),
          is_active: isActive,
        };
        const created = await categoryService.createCategory(createPayload);
        onSuccess(created, false);
      }
      onClose();
    } catch (err: unknown) {
      setErrorMessage(
        categoryService.getErrorMessage(
          err,
          'Không thể lưu danh mục. Vui lòng kiểm tra lại dữ liệu.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/70 backdrop-blur-xs animate-in fade-in duration-150">
        <div className="relative w-full max-w-2xl max-h-[92vh] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-stone-200">
          {/* Header */}
          <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
            <div>
              <h2 className="text-lg font-serif font-black text-stone-900">
                {categoryToEdit ? 'Chỉnh Sửa Danh Mục Sản Phẩm' : 'Thêm Danh Mục Sản Phẩm Mới'}
              </h2>
              <p className="text-xs text-stone-500">
                Hỗ trợ phân cấp cha-con, mã định danh và liên kết đa danh mục với sản phẩm
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ danh mục"
              className="w-8 h-8 rounded-full hover:bg-stone-200 text-stone-500 hover:text-stone-800 flex items-center justify-center text-sm font-bold transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
            {isSystemCategory && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 font-medium flex items-center gap-2">
                <span>🔒</span>
                <span>
                  Đây là danh mục hệ thống dùng để phân tách Bán / Thuê / May đo. Bạn có thể sửa tên và mô tả, nhưng không thể đổi mã code, slug hoặc tắt hiển thị.
                </span>
              </div>
            )}

            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-medium flex items-center gap-2">
                <span>⚠️</span>
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              {/* Tên danh mục */}
              <div className="sm:col-span-7 space-y-1">
                <label className="block text-stone-700 font-bold">
                  Tên danh mục <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={handleNameChange}
                  placeholder="Ví dụ: Áo khoác thổ cẩm..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 font-medium text-stone-900"
                />
              </div>

              {/* Mã Code */}
              <div className="sm:col-span-5 space-y-1">
                <label className="block text-stone-700 font-bold">
                  Mã định danh (Code)
                </label>
                <input
                  type="text"
                  value={code}
                  disabled={isSystemCategory}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="VD: AO_KHOAC"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 font-mono uppercase text-stone-900 bg-stone-50 disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              {/* Slug */}
              <div className="sm:col-span-8 space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-stone-700 font-bold">Slug URL</label>
                  <span className="text-[11px] text-stone-400">
                    {isSystemCategory ? 'Khóa bảo vệ' : 'Tự sinh từ tên nếu bỏ trống'}
                  </span>
                </div>
                <div className="flex items-center rounded-xl border border-stone-300 bg-stone-50 overflow-hidden focus-within:border-amber-700">
                  <span className="px-3 text-stone-400 font-mono text-[11px]">/categories/</span>
                  <input
                    type="text"
                    value={slug}
                    disabled={isSystemCategory}
                    onChange={handleSlugChange}
                    placeholder="ao-khoac-tho-cam"
                    className="flex-1 py-2.5 pr-3 bg-transparent font-mono text-stone-800 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Thứ tự hiển thị */}
              <div className="sm:col-span-4 space-y-1">
                <label className="block text-stone-700 font-bold">
                  Thứ tự hiển thị
                </label>
                <input
                  type="number"
                  min={0}
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 font-bold text-stone-900"
                />
              </div>

              {/* Danh mục cha */}
              <div className="sm:col-span-7 space-y-1">
                <label className="block text-stone-700 font-bold">
                  Danh mục cha (Tùy chọn)
                </label>
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 bg-stone-50 font-semibold text-stone-800"
                >
                  <option value="">-- Danh mục gốc (Không có cha) --</option>
                  {eligibleParentOptions.map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {cat.icon ? `${cat.icon} ` : ''}
                      {cat.name}
                      {!cat.is_active ? ' (Đang tạm ẩn)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Icon */}
              <div className="sm:col-span-5 space-y-1">
                <label className="block text-stone-700 font-bold">Biểu tượng (Icon)</label>
                <input
                  type="text"
                  maxLength={50}
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  placeholder="👘 hoặc tên icon"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 text-stone-900"
                />
                <div className="flex flex-wrap gap-1 pt-1">
                  {QUICK_ICONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setIcon(emoji)}
                      className={`w-7 h-7 rounded-lg border text-sm flex items-center justify-center cursor-pointer transition-colors ${
                        icon === emoji
                          ? 'border-amber-600 bg-amber-50'
                          : 'border-stone-200 hover:bg-stone-100'
                      }`}
                      title={`Chọn biểu tượng ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Ảnh đại diện danh mục */}
            <div className="p-4 rounded-2xl border border-stone-200 bg-stone-50 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-xl overflow-hidden bg-stone-200 border border-stone-300 flex-shrink-0 flex items-center justify-center">
                    {imageUrl ? (
                      <img
                        src={getImageUrl(imageUrl)}
                        alt={name || 'Ảnh danh mục'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xl">{icon || '🖼️'}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="font-bold text-stone-800 block">
                      Ảnh đại diện danh mục
                    </span>
                    <span className="text-[11px] text-stone-500 block truncate max-w-xs font-mono">
                      {imageUrl || 'Chưa chọn ảnh (hiển thị icon mặc định)'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-600 font-semibold cursor-pointer"
                    >
                      Xóa ảnh
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsMediaPickerOpen(true)}
                    className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-amber-800 text-white font-bold cursor-pointer transition-colors"
                  >
                    📁 Chọn từ Media
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Hoặc dán URL ảnh trực tiếp (/uploads/... hoặc https://...)"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white focus:outline-none focus:border-amber-700 font-mono text-[11px] text-stone-700"
              />
            </div>

            {/* Mô tả */}
            <div className="space-y-1">
              <label className="block text-stone-700 font-bold">Mô tả danh mục</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả ngắn gọn về nhóm sản phẩm hoặc bộ sưu tập..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 text-stone-800"
              />
            </div>

            {/* Trạng thái hoạt động */}
            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 flex items-center justify-between gap-4">
              <div>
                <span className="font-bold text-stone-800 block">
                  Hiển thị danh mục (is_active)
                </span>
                <span className="text-[11px] text-stone-500">
                  Bật để hiển thị trên website bán hàng. Tắt để tạm ẩn danh mục.
                </span>
              </div>
              <label className={`relative inline-flex items-center flex-shrink-0 ${isSystemCategory ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  checked={isActive}
                  disabled={isSystemCategory}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-stone-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600" />
              </label>
            </div>

            {/* Footer */}
            <div className="pt-4 border-t border-stone-200 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl border border-stone-300 hover:bg-stone-100 text-stone-700 font-semibold cursor-pointer transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-stone-900 border-t-transparent animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <span>{categoryToEdit ? 'Lưu Thay Đổi' : 'Tạo Danh Mục'}</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      <MediaPickerModal
        isOpen={isMediaPickerOpen}
        onClose={() => setIsMediaPickerOpen(false)}
        onSelect={handleSelectMedia}
        multiple={false}
        targetFolder={MediaFolder.PRODUCTS_ORIGINALS}
        title="Chọn ảnh đại diện cho danh mục"
      />
    </>
  );
}

export default CategoryFormModal;
