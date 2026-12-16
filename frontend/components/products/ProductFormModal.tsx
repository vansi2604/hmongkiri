"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Product,
  ProductCategory,
  ProductCreatePayload,
  ProductUpdatePayload,
} from '@/types/product';
import type { CategoryItem } from '@/types/category';
import { MediaFile, MediaFolder } from '@/types/media';
import { categoryService } from '@/services/category.service';
import { productService } from '@/services/product.service';
import { formatCurrency, generateProductSlug, getProductImageUrl, getServicePricing } from '@/utils/product.utils';
import { MediaPickerModal } from '@/components/media/MediaPickerModal';

interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  productToEdit?: Product | null;
  availableCategories?: CategoryItem[];
  onSuccess: (savedProduct: Product) => void;
}

interface GalleryImageItem {
  mediaId?: number | null;
  imageUrl: string;
}

export function ProductFormModal({
  isOpen,
  onClose,
  productToEdit,
  availableCategories,
  onSuccess,
}: ProductFormModalProps) {
  // Form fields
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [isSlugManual, setIsSlugManual] = useState(false);
  const [category, setCategory] = useState<ProductCategory | string>(ProductCategory.TRADITIONAL);
  const [fetchedCategories, setFetchedCategories] = useState<CategoryItem[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [primaryCategoryId, setPrimaryCategoryId] = useState<number | null>(null);

  const categories = useMemo(
    () => (availableCategories && availableCategories.length > 0 ? availableCategories : fetchedCategories),
    [availableCategories, fetchedCategories]
  );

  const serviceCategories = useMemo(
    () =>
      categories.filter((c) =>
        ['FOR_SALE', 'FOR_RENT', 'CUSTOM_TAILOR'].includes((c.code || '').toUpperCase())
      ),
    [categories]
  );

  const apparelCategories = useMemo(
    () =>
      categories.filter(
        (c) =>
          !c.is_system &&
          (c.code || '').toUpperCase() !== 'SERVICE_TYPE' &&
          !['FOR_SALE', 'FOR_RENT', 'CUSTOM_TAILOR'].includes((c.code || '').toUpperCase())
      ),
    [categories]
  );

  const effectivePrimaryCategoryId = useMemo(() => {
    if (primaryCategoryId !== null) return primaryCategoryId;
    if (!productToEdit) {
      return apparelCategories[0]?.id ?? categories[0]?.id ?? null;
    }
    return null;
  }, [primaryCategoryId, productToEdit, apparelCategories, categories]);

  const effectiveSelectedCategoryIds = useMemo(() => {
    if (selectedCategoryIds.length > 0) return selectedCategoryIds;
    if (!productToEdit) {
      const defaults: number[] = [];
      if (effectivePrimaryCategoryId !== null) defaults.push(effectivePrimaryCategoryId);
      const defaultSaleCat = serviceCategories.find(
        (c) => (c.code || '').toUpperCase() === 'FOR_SALE'
      );
      if (defaultSaleCat && !defaults.includes(defaultSaleCat.id)) {
        defaults.push(defaultSaleCat.id);
      }
      return defaults;
    }
    return [];
  }, [selectedCategoryIds, productToEdit, effectivePrimaryCategoryId, serviceCategories]);
  const [price, setPrice] = useState<number>(0);
  const [rentalPrice, setRentalPrice] = useState<number>(0);
  const [stock, setStock] = useState<number>(1);
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  // Media state
  const [primaryMediaId, setPrimaryMediaId] = useState<number | null>(null);
  const [primaryImageUrl, setPrimaryImageUrl] = useState<string | null>(null);
  const [galleryImages, setGalleryImages] = useState<GalleryImageItem[]>([]);

  // Modals for Media Picker
  const [isPrimaryPickerOpen, setIsPrimaryPickerOpen] = useState(false);
  const [isGalleryPickerOpen, setIsGalleryPickerOpen] = useState(false);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fetch dynamic categories when modal opens
  useEffect(() => {
    if (!isOpen || (availableCategories && availableCategories.length > 0)) return;

    let ignore = false;
    categoryService
      .getCategories({ is_active: true, limit: 200 })
      .then((data) => {
        if (!ignore) setFetchedCategories(data);
      })
      .catch(() => {
        // Fallback to legacy enum select if API is unavailable
      });

    return () => {
      ignore = true;
    };
  }, [isOpen, availableCategories]);

  // Sync form data when editing or opening
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      if (productToEdit) {
        setName(productToEdit.name || '');
        setSlug(productToEdit.slug || '');
        setIsSlugManual(true);
        setCategory(productToEdit.category || ProductCategory.TRADITIONAL);

        const linkedIds = (productToEdit.categories || []).map((c) => c.id);
        const primaryId =
          productToEdit.primary_category?.id ?? linkedIds[0] ?? null;
        setSelectedCategoryIds(linkedIds);
        setPrimaryCategoryId(primaryId);

        setPrice(productToEdit.price ?? 0);
        setRentalPrice(productToEdit.rental_price_per_day ?? 0);
        setStock(productToEdit.stock ?? 0);
        setDescription(productToEdit.description || '');
        setIsActive(productToEdit.is_active ?? true);

        const primaryFromImages = productToEdit.images?.find((img) => img.is_primary);
        const resolvedPrimaryMediaId =
          productToEdit.primary_media_id ?? primaryFromImages?.media_id ?? null;
        const resolvedPrimaryUrl =
          productToEdit.primary_image_url ||
          primaryFromImages?.image_url ||
          productToEdit.imageUrl ||
          null;

        setPrimaryMediaId(resolvedPrimaryMediaId);
        setPrimaryImageUrl(resolvedPrimaryUrl);

        if (productToEdit.images && productToEdit.images.length > 0) {
          const detailImages = productToEdit.images.filter(
            (img) =>
              !img.is_primary &&
              (resolvedPrimaryMediaId === null || img.media_id !== resolvedPrimaryMediaId)
          );
          setGalleryImages(
            detailImages.map((img) => ({
              mediaId: img.media_id,
              imageUrl: img.image_url,
            }))
          );
        } else {
          setGalleryImages([]);
        }
      } else {
        // Reset form
        setName('');
        setSlug('');
        setIsSlugManual(false);
        setCategory(ProductCategory.TRADITIONAL);
        const firstCatId = apparelCategories[0]?.id ?? categories[0]?.id ?? null;
        const defaultSaleId = serviceCategories.find(
          (c) => (c.code || '').toUpperCase() === 'FOR_SALE'
        )?.id;
        const initialIds = [firstCatId, defaultSaleId].filter(
          (id): id is number => typeof id === 'number'
        );
        setSelectedCategoryIds(initialIds);
        setPrimaryCategoryId(firstCatId);
        setPrice(1500000);
        setRentalPrice(0);
        setStock(5);
        setDescription('');
        setIsActive(true);
        setPrimaryMediaId(null);
        setPrimaryImageUrl(null);
        setGalleryImages([]);
      }

      setErrorMessage(null);
      setIsSubmitting(false);
    }, 0);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, productToEdit]);

  const handlePrimaryCategorySelect = (value: string) => {
    if (!value) {
      setPrimaryCategoryId(null);
      setSelectedCategoryIds([]);
      return;
    }
    const nextId = Number(value);
    setPrimaryCategoryId(nextId);
    setSelectedCategoryIds((prev) =>
      prev.includes(nextId) ? prev : [nextId, ...prev]
    );
    const matched = categories.find((c) => c.id === nextId);
    if (matched) {
      setCategory(matched.code || matched.slug);
    }
  };

  const handleToggleSecondaryCategory = (catId: number) => {
    const baseSelected = effectiveSelectedCategoryIds;
    if (baseSelected.includes(catId)) {
      const remaining = baseSelected.filter((id) => id !== catId);
      setSelectedCategoryIds(remaining);
      if (effectivePrimaryCategoryId === catId) {
        setPrimaryCategoryId(remaining[0] ?? null);
      }
      return;
    }

    const toggledCat = serviceCategories.find((c) => c.id === catId);
    const toggledCode = (toggledCat?.code || '').toUpperCase();
    let filteredBase = baseSelected;
    // FOR_SALE và FOR_RENT loại trừ lẫn nhau (FOR_RENT mặc định đã mua đứt được)
    if (toggledCode === 'FOR_RENT') {
      const forSaleId = serviceCategories.find(
        (c) => (c.code || '').toUpperCase() === 'FOR_SALE'
      )?.id;
      if (forSaleId) filteredBase = filteredBase.filter((id) => id !== forSaleId);
    } else if (toggledCode === 'FOR_SALE') {
      const forRentId = serviceCategories.find(
        (c) => (c.code || '').toUpperCase() === 'FOR_RENT'
      )?.id;
      if (forRentId) filteredBase = filteredBase.filter((id) => id !== forRentId);
    }

    const next = [...filteredBase, catId];
    setSelectedCategoryIds(next);
    if (effectivePrimaryCategoryId === null) {
      setPrimaryCategoryId(catId);
    }
  };

  const selectedServiceCodes = useMemo(() => {
    const selectedSet = new Set(effectiveSelectedCategoryIds);
    return serviceCategories
      .filter((c) => selectedSet.has(c.id))
      .map((c) => (c.code || '').toUpperCase());
  }, [effectiveSelectedCategoryIds, serviceCategories]);

  // Tự động sinh slug khi đổi tên sản phẩm (nếu chưa can thiệp thủ công)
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

  // Xử lý chọn ảnh chính từ Media Picker
  const handleSelectPrimaryMedia = (files: MediaFile[]) => {
    if (files.length > 0) {
      const selected = files[0];
      setPrimaryMediaId(selected.id);
      setPrimaryImageUrl(selected.url);
      // Nếu ảnh này đang nằm trong gallery phụ thì gỡ khỏi gallery để tránh trùng lặp
      setGalleryImages((prev) => prev.filter((item) => item.mediaId !== selected.id));
    }
  };

  // Xử lý chọn nhiều ảnh phụ từ Media Picker (tự động khử trùng lặp)
  const handleSelectGalleryMedia = (files: MediaFile[]) => {
    setGalleryImages((prev) => {
      const existingMediaIds = new Set(
        prev.map((item) => item.mediaId).filter((id): id is number => typeof id === 'number')
      );
      if (primaryMediaId !== null) {
        existingMediaIds.add(primaryMediaId);
      }
      const additions: GalleryImageItem[] = [];
      for (const f of files) {
        if (existingMediaIds.has(f.id)) continue;
        existingMediaIds.add(f.id);
        additions.push({
          mediaId: f.id,
          imageUrl: f.url,
        });
      }
      return [...prev, ...additions];
    });
  };

  // Đưa 1 ảnh phụ lên làm ảnh đại diện (hoán đổi với ảnh đại diện cũ nếu có)
  const handlePromoteGalleryToPrimary = (index: number) => {
    const target = galleryImages[index];
    if (!target) return;

    const prevPrimaryMediaId = primaryMediaId;
    const prevPrimaryUrl = primaryImageUrl;

    setPrimaryMediaId(target.mediaId ?? null);
    setPrimaryImageUrl(target.imageUrl);

    setGalleryImages((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (prevPrimaryUrl && prevPrimaryMediaId !== target.mediaId) {
        next.splice(index, 0, {
          mediaId: prevPrimaryMediaId,
          imageUrl: prevPrimaryUrl,
        });
      }
      return next;
    });
  };

  // Di chuyển thứ tự ảnh phụ sang trái / phải
  const handleMoveGalleryImage = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= galleryImages.length) return;
    setGalleryImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  // Xóa ảnh phụ khỏi album
  const handleRemoveGalleryImage = (index: number) => {
    setGalleryImages((prev) => prev.filter((_, i) => i !== index));
  };

  // Xử lý submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Vui lòng nhập tên sản phẩm.');
      return;
    }
    if (price < 0 || rentalPrice < 0 || stock < 0) {
      setErrorMessage('Giá bán, giá thuê và số lượng tồn kho không được là số âm.');
      return;
    }
    if (selectedServiceCodes.includes('FOR_SALE') && selectedServiceCodes.includes('FOR_RENT')) {
      setErrorMessage('Không thể chọn đồng thời Bán sẵn (FOR_SALE) và Cho thuê (FOR_RENT). Sản phẩm cho thuê mặc định đã hỗ trợ mua đứt.');
      return;
    }
    if (selectedServiceCodes.includes('FOR_RENT') && rentalPrice <= 0) {
      setErrorMessage('Sản phẩm cho thuê (FOR_RENT) phải có Giá thuê theo ngày lớn hơn 0.');
      return;
    }
    if (
      (selectedServiceCodes.includes('FOR_SALE') ||
        selectedServiceCodes.includes('CUSTOM_TAILOR')) &&
      price <= 0
    ) {
      setErrorMessage('Sản phẩm bán sẵn hoặc may đo theo yêu cầu phải có Giá trang phục lớn hơn 0.');
      return;
    }

    setIsSubmitting(true);

    try {
      const hasDynamicCategories = categories.length > 0;
      const submitPrimaryId =
        effectivePrimaryCategoryId ?? effectiveSelectedCategoryIds[0] ?? null;
      const submitCategoryIds =
        submitPrimaryId && !effectiveSelectedCategoryIds.includes(submitPrimaryId)
          ? [submitPrimaryId, ...effectiveSelectedCategoryIds]
          : effectiveSelectedCategoryIds;

      if (productToEdit) {
        // Cập nhật sản phẩm
        const updatePayload: ProductUpdatePayload = {
          name: name.trim(),
          slug: slug.trim() || undefined,
          ...(hasDynamicCategories
            ? {
                category_ids: submitCategoryIds,
                primary_category_id: submitPrimaryId,
              }
            : { category }),
          price: Number(price),
          rental_price_per_day: Number(rentalPrice),
          stock: Number(stock),
          description: description.trim() || undefined,
          is_active: isActive,
          primary_media_id: primaryMediaId,
          primary_image_url: primaryImageUrl,
          image_media_ids: galleryImages
            .map((item) => item.mediaId)
            .filter((id): id is number => typeof id === 'number'),
        };

        const updated = await productService.updateProduct(productToEdit.id, updatePayload);
        onSuccess(updated);
        onClose();
      } else {
        // Tạo mới sản phẩm
        const createPayload: ProductCreatePayload = {
          name: name.trim(),
          slug: slug.trim() || undefined,
          ...(hasDynamicCategories
            ? {
                category_ids: submitCategoryIds,
                primary_category_id: submitPrimaryId,
              }
            : { category }),
          price: Number(price),
          rental_price_per_day: Number(rentalPrice),
          stock: Number(stock),
          description: description.trim() || undefined,
          primary_media_id: primaryMediaId ?? undefined,
          primary_image_url: primaryImageUrl ?? undefined,
          image_media_ids: galleryImages
            .map((item) => item.mediaId)
            .filter((id): id is number => typeof id === 'number'),
        };

        const created = await productService.createProduct(createPayload);
        onSuccess(created);
        onClose();
      }
    } catch (err: unknown) {
      const errorMsg =
        (err as { message?: string })?.message ||
        'Có lỗi xảy ra khi lưu sản phẩm. Vui lòng kiểm tra lại kết nối máy chủ.';
      setErrorMessage(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/70 backdrop-blur-xs animate-in fade-in duration-150">
        <div className="relative w-full max-w-4xl max-h-[92vh] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-stone-200">
          {/* Header */}
          <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
            <div>
              <h2 className="text-lg font-serif font-black text-stone-900">
                {productToEdit ? 'Chỉnh Sửa Thông Tin Sản Phẩm' : 'Thêm Sản Phẩm Mới Vào Hệ Thống'}
              </h2>
              <p className="text-xs text-stone-500">
                Mô hình Hybrid: Bán đứt & Cho thuê trang phục • Tích hợp Media tập trung
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full hover:bg-stone-200 text-stone-500 hover:text-stone-800 flex items-center justify-center text-sm font-bold transition-colors cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Form Content */}
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-medium flex items-center gap-2">
                <span>⚠️</span>
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Khối 1: Tên & Slug SEO */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-8 space-y-1">
                <label className="block text-stone-700 font-bold">
                  Tên sản phẩm <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={handleNameChange}
                  placeholder="Ví dụ: Váy H'Mông Hoa Đỏ Cổ Truyền Xòe Xếp Ly..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 font-medium text-stone-900"
                />
              </div>

              <div className="md:col-span-4 space-y-1">
                <label className="block text-stone-700 font-bold">
                  Danh mục trang phục chính {categories.length === 0 && <span className="text-rose-600">*</span>}
                </label>
                {apparelCategories.length > 0 ? (
                  <select
                    value={effectivePrimaryCategoryId ? String(effectivePrimaryCategoryId) : ''}
                    onChange={(e) => handlePrimaryCategorySelect(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 bg-stone-50 font-semibold text-stone-800"
                  >
                    <option value="">-- Chưa phân loại --</option>
                    {apparelCategories.map((cat) => (
                      <option key={cat.id} value={String(cat.id)}>
                        {cat.icon ? `${cat.icon} ` : ''}
                        {cat.name}
                        {cat.code ? ` (${cat.code})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 bg-stone-50 font-semibold text-stone-800"
                  >
                    <option value={ProductCategory.TRADITIONAL}>👘 Truyền thống H&apos;Mông (TRADITIONAL)</option>
                    <option value={ProductCategory.MODERN}>✨ Cách tân hiện đại (MODERN)</option>
                    <option value={ProductCategory.ACCESSORIES}>💍 Phụ kiện &amp; Trang sức (ACCESSORIES)</option>
                  </select>
                )}
              </div>

              {serviceCategories.length > 0 && (
                <div className="md:col-span-12 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-stone-700 font-bold">
                      Hình thức kinh doanh (Phân tách Bán / Thuê / May đo)
                    </label>
                    <span className="text-[11px] text-stone-500">
                      Đồ cho thuê vẫn mua đứt được; đồ chỉ bán không thể thuê
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {serviceCategories.map((cat) => {
                      const isSelected = effectiveSelectedCategoryIds.includes(cat.id);
                      const codeUpper = (cat.code || '').toUpperCase();
                      const hint =
                        codeUpper === 'FOR_SALE'
                          ? 'Chỉ bán đứt (không cho thuê)'
                          : codeUpper === 'FOR_RENT'
                            ? 'Cho thuê theo ngày + mua đứt'
                            : 'Đặt may số đo & thanh toán trước';
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleToggleSecondaryCategory(cat.id)}
                          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                            isSelected
                              ? 'bg-amber-50 border-amber-700 ring-1 ring-amber-600/30 text-stone-900'
                              : 'bg-white border-stone-200 hover:border-stone-300 text-stone-600'
                          }`}
                        >
                          <span className="text-lg leading-none mt-0.5">{cat.icon || '🏷️'}</span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-xs">{cat.name}</span>
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold ${
                                  isSelected
                                    ? 'bg-amber-700 text-white'
                                    : 'border border-stone-300 bg-stone-50'
                                }`}
                              >
                                {isSelected ? '✓' : ''}
                              </span>
                            </div>
                            <span className="text-[10px] text-stone-500 block mt-0.5">{hint}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {apparelCategories.length > 0 && (
                <div className="md:col-span-12 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-stone-700 font-bold">
                      Gắn thêm danh mục trang phục phụ (Đa danh mục N-N)
                    </label>
                    <span className="text-[11px] text-stone-400">
                      Đã chọn {effectiveSelectedCategoryIds.length} danh mục
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 p-3 rounded-2xl border border-stone-200 bg-stone-50/70">
                    {apparelCategories.map((cat) => {
                      const isSelected = effectiveSelectedCategoryIds.includes(cat.id);
                      const isPrimary = effectivePrimaryCategoryId === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleToggleSecondaryCategory(cat.id)}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                            isPrimary
                              ? 'bg-amber-600 text-stone-950 border-amber-700 font-bold'
                              : isSelected
                                ? 'bg-stone-900 text-white border-stone-900'
                                : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
                          }`}
                        >
                          <span>{cat.icon || '🏷️'}</span>
                          <span>{cat.name}</span>
                          {isPrimary && (
                            <span className="px-1 py-0.2 rounded bg-stone-950/15 text-[9px] font-extrabold uppercase">
                              Chính
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="md:col-span-12 space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-stone-600 font-semibold">
                    Đường dẫn SEO (Slug URL)
                  </label>
                  <span className="text-[11px] text-stone-400">
                    Tự động tạo hoặc chỉnh sửa thủ công
                  </span>
                </div>
                <div className="flex items-center rounded-xl border border-stone-300 bg-stone-50 overflow-hidden focus-within:border-amber-700">
                  <span className="px-3 text-stone-400 font-mono text-[11px]">/products/</span>
                  <input
                    type="text"
                    value={slug}
                    onChange={handleSlugChange}
                    placeholder="vay-hmong-hoa-do-co-truyen"
                    className="flex-1 py-2 pr-3 bg-transparent font-mono text-stone-800 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Khối 2: 2 Mức Giá & Tồn Kho (Hybrid Retail & Rental) */}
            <div className="bg-stone-50/80 rounded-2xl p-4 sm:p-5 border border-stone-200/90 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-600" />
                <h3 className="font-bold text-stone-900 uppercase tracking-wider text-[11px]">
                  Cấu Hình Mức Giá & Kho Hàng (Hybrid Pricing)
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Giá bán đứt */}
                <div className="space-y-1">
                  <label className="block text-stone-700 font-bold">
                    Giá mua đứt (VNĐ) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    required
                    value={price}
                    onChange={(e) => setPrice(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 font-bold text-stone-900 bg-white"
                  />
                  <span className="text-[11px] text-stone-500 block">
                    {formatCurrency(price)}
                  </span>
                </div>

                {/* Giá thuê mỗi ngày */}
                <div className="space-y-1">
                  <label className="block text-stone-700 font-bold">
                    Giá thuê theo ngày (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={rentalPrice}
                    onChange={(e) => setRentalPrice(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 font-bold text-emerald-700 bg-white"
                  />
                  <span className="text-[11px] text-emerald-700 font-semibold block">
                    {formatCurrency(rentalPrice)} / ngày
                  </span>
                </div>

                {/* Số lượng tồn kho */}
                <div className="space-y-1">
                  <label className="block text-stone-700 font-bold">
                    Tồn kho bán lẻ (sp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={stock}
                    onChange={(e) => setStock(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 font-bold text-stone-900 bg-white"
                  />
                  <span className="text-[11px] text-stone-500 block">
                    {stock === 0 ? '⚠️ Tạm hết hàng mua đứt' : `Sẵn sàng bán: ${stock}`}
                  </span>
                </div>
              </div>

              {/* Thông tin chiến dịch khuyến mãi đang áp dụng (Read-only) */}
              {productToEdit && (
                <div className="p-3.5 rounded-2xl bg-white border border-amber-200/90 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-950 uppercase tracking-wider">
                      🏷️ Chiến Dịch Khuyến Mãi Đang Áp Dụng
                    </span>
                    <Link
                      href="/dashboard_control/promotions"
                      className="text-[11px] font-bold text-amber-800 hover:text-amber-950 underline"
                    >
                      Quản lý chiến dịch →
                    </Link>
                  </div>
                  {(() => {
                    const rows = [
                      { label: 'Mua đứt', info: getServicePricing(productToEdit, 'BUY') },
                      { label: 'Cho thuê/ngày', info: getServicePricing(productToEdit, 'RENT') },
                      { label: 'May đo', info: getServicePricing(productToEdit, 'TAILOR') },
                    ].filter((r) => r.info.is_on_sale);

                    if (rows.length === 0) {
                      return (
                        <p className="text-[11px] text-stone-500">
                          Sản phẩm hiện đang bán theo giá gốc niêm yết (chưa thuộc chiến dịch giảm giá nào).
                        </p>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {rows.map(({ label, info }) => (
                          <div
                            key={label}
                            className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70 text-[11px] space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-stone-700">{label}</span>
                              <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-black text-[10px]">
                                -{info.discount_percent}%
                              </span>
                            </div>
                            <div className="font-black text-rose-700">
                              {formatCurrency(info.final_price)}{' '}
                              <span className="font-normal line-through text-stone-400">
                                {formatCurrency(info.original_price)}
                              </span>
                            </div>
                            <div className="text-[10px] text-amber-900 font-medium truncate">
                              {info.promotion_name || `Chiến dịch #${info.promotion_id}`}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Trạng thái hiển thị */}
              <div className="pt-2 border-t border-stone-200/60 flex items-center justify-between">
                <div>
                  <span className="font-bold text-stone-800">Trạng thái mở bán (is_active)</span>
                  <p className="text-[11px] text-stone-500">
                    Bật để hiển thị công khai trên website. Tắt để tạm ẩn sản phẩm mà không làm mất lịch sử đơn.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-stone-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>
            </div>

            {/* Khối 3: Tích hợp Quản lý Media (Ảnh chính & Bộ sưu tập) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-stone-900 text-xs">
                    Hình Ảnh Sản Phẩm & Album Bộ Sưu Tập
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Chọn tệp từ Thư viện Media tập trung hoặc tải lên trực tiếp.
                  </p>
                </div>
              </div>

              {/* Ảnh đại diện chính */}
              <div className="p-4 rounded-2xl border border-stone-200 bg-stone-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="relative w-16 h-20 rounded-xl overflow-hidden bg-stone-200 border border-stone-300 flex-shrink-0 flex items-center justify-center">
                    {primaryImageUrl ? (
                      <img
                        src={getProductImageUrl({ primary_image_url: primaryImageUrl })}
                        alt="Ảnh đại diện"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xl text-stone-400">👗</span>
                    )}
                  </div>
                  <div>
                    <span className="font-bold text-stone-800 block">
                      Ảnh Đại Diện Chính (Primary Thumbnail)
                    </span>
                    <span className="text-[11px] text-stone-500 block truncate max-w-xs font-mono">
                      {primaryImageUrl
                        ? primaryMediaId
                          ? `Media ID: #${primaryMediaId} • ${primaryImageUrl}`
                          : primaryImageUrl
                        : galleryImages.length > 0
                          ? 'Chưa chọn riêng • Hệ thống sẽ tự lấy ảnh #1 làm đại diện khi lưu'
                          : 'Tùy chọn • Chưa chọn ảnh chính'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {primaryImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPrimaryMediaId(null);
                        setPrimaryImageUrl(null);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-600 text-xs transition-colors cursor-pointer"
                    >
                      Xóa ảnh
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsPrimaryPickerOpen(true)}
                    className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-amber-800 text-white font-bold text-xs transition-colors cursor-pointer shadow-2xs"
                  >
                    📁 {primaryImageUrl ? 'Đổi ảnh đại diện' : 'Chọn ảnh đại diện'}
                  </button>
                </div>
              </div>

              {/* Bộ sưu tập ảnh phụ (Gallery) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-700">
                    Bộ sưu tập ảnh chi tiết ({galleryImages.length} ảnh)
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsGalleryPickerOpen(true)}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-100 text-stone-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    + Thêm nhiều ảnh từ Thư viện
                  </button>
                </div>

                {galleryImages.length === 0 ? (
                  <div className="border border-dashed border-stone-300 rounded-2xl p-6 text-center text-stone-400 text-xs bg-stone-50/50">
                    Chưa có ảnh phụ nào trong bộ sưu tập. Nhấn nút &quot;+ Thêm nhiều ảnh từ Thư viện&quot; để chọn hoặc tải lên nhiều ảnh góc chụp khác nhau.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                    {galleryImages.map((img, idx) => {
                      const willAutoPromote = !primaryImageUrl && idx === 0;
                      return (
                        <div
                          key={`${img.mediaId ?? img.imageUrl}-${idx}`}
                          className={`relative aspect-square rounded-xl overflow-hidden border bg-stone-100 group ${
                            willAutoPromote ? 'border-amber-500 ring-1 ring-amber-400' : 'border-stone-200'
                          }`}
                        >
                          <img
                            src={getProductImageUrl({ primary_image_url: img.imageUrl })}
                            alt={`Gallery ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveGalleryImage(idx)}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-stone-900/80 hover:bg-rose-600 text-white flex items-center justify-center text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            title="Xóa ảnh này"
                          >
                            ✕
                          </button>
                          <span className="absolute top-1 left-1 px-1.5 py-0.2 rounded-xs bg-black/65 text-white text-[9px] font-mono">
                            #{idx + 1}
                          </span>
                          {willAutoPromote && (
                            <span className="absolute bottom-7 left-1 right-1 text-center px-1 py-0.5 rounded bg-amber-500/95 text-stone-950 text-[9px] font-bold truncate">
                              Tự làm đại diện
                            </span>
                          )}
                          <div className="absolute inset-x-0 bottom-0 p-1 bg-black/70 flex items-center justify-between gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveGalleryImage(idx, -1)}
                              className="px-1.5 py-0.5 rounded bg-white/20 hover:bg-white/40 text-white text-[10px] disabled:opacity-30 cursor-pointer"
                              title="Di chuyển sang trái"
                            >
                              ←
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePromoteGalleryToPrimary(idx)}
                              className="px-1.5 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-stone-950 text-[9px] font-bold cursor-pointer truncate"
                              title="Đặt ảnh này làm ảnh đại diện chính"
                            >
                              ★ Đại diện
                            </button>
                            <button
                              type="button"
                              disabled={idx === galleryImages.length - 1}
                              onClick={() => handleMoveGalleryImage(idx, 1)}
                              className="px-1.5 py-0.5 rounded bg-white/20 hover:bg-white/40 text-white text-[10px] disabled:opacity-30 cursor-pointer"
                              title="Di chuyển sang phải"
                            >
                              →
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Khối 4: Mô tả chi tiết */}
            <div className="space-y-1">
              <label className="block text-stone-700 font-bold">
                Mô tả sản phẩm, hoa văn & chất liệu thổ cẩm
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả kỹ thuật thêu tay, chất liệu vải lanh bản địa, ý nghĩa họa tiết vẽ sáp ong..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 text-stone-800"
              />
            </div>

            {/* Footer Modal */}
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
                className="px-7 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-stone-900 border-t-transparent animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <span>{productToEdit ? 'Lưu Thay Đổi' : 'Tạo Mới Sản Phẩm'}</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Modal Chọn Ảnh Chính */}
      <MediaPickerModal
        isOpen={isPrimaryPickerOpen}
        onClose={() => setIsPrimaryPickerOpen(false)}
        onSelect={handleSelectPrimaryMedia}
        multiple={false}
        targetFolder={MediaFolder.PRODUCTS_ORIGINALS}
        title="Chọn ảnh đại diện cho sản phẩm"
      />

      {/* Modal Chọn Album Ảnh Phụ */}
      <MediaPickerModal
        isOpen={isGalleryPickerOpen}
        onClose={() => setIsGalleryPickerOpen(false)}
        onSelect={handleSelectGalleryMedia}
        multiple={true}
        targetFolder={MediaFolder.PRODUCTS_ORIGINALS}
        title="Chọn ảnh thêm vào bộ sưu tập sản phẩm"
      />
    </>
  );
}

export default ProductFormModal;
