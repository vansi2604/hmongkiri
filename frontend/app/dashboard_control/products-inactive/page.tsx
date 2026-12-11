"use client";

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/auth-context';
import { Product, ProductCategory, ProductListParams } from '@/types/product';
import type { CategoryItem } from '@/types/category';
import { categoryService } from '@/services/category.service';
import { productService } from '@/services/product.service';
import {
  formatCurrency,
  getStockBadge,
  getProductImageUrl,
  getCategoryLabel,
  getCategoryBadgeStyle,
} from '@/utils/product.utils';
import { ProductFormModal } from '@/components/products/ProductFormModal';
import { ProductDeleteDialog } from '@/components/products/ProductDeleteDialog';

export default function DashboardInactiveProductsPage() {
  const { user, isAuthenticated, isLoading: isAuthLoading, isStaffOrAdmin } = useAuth();
  const isAdmin = Boolean(user?.roles?.includes('ROLE_ADMIN'));

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [restoringId, setRestoringId] = useState<number | string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [stockFilter, setStockFilter] = useState<string>('ALL');

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [productToEdit, setProductToEdit] = useState<Product | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 350);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const buildQueryParams = useCallback((): ProductListParams => {
    return {
      is_active: false,
      category: selectedCategory === 'ALL' ? undefined : selectedCategory,
      search: debouncedSearch || undefined,
      skip: 0,
      limit: 100,
    };
  }, [selectedCategory, debouncedSearch]);

  const fetchInactiveProducts = useCallback(async () => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const data = await productService.getProducts(buildQueryParams());
      setProducts((data || []).filter((p) => !p.is_active));
    } catch (err: unknown) {
      console.error('Lỗi nạp sản phẩm đã tạm xóa:', err);
      const msg =
        (err as { message?: string })?.message ||
        'Không thể tải danh sách sản phẩm đã tạm xóa từ Backend API.';
      setErrorMessage(msg);
      setProducts([]);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin, buildQueryParams]);

  useEffect(() => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    let ignore = false;

    const load = async () => {
      try {
        const data = await productService.getProducts(buildQueryParams());
        if (!ignore) {
          setProducts((data || []).filter((p) => !p.is_active));
          setErrorMessage(null);
        }
      } catch (err: unknown) {
        console.error('Lỗi nạp sản phẩm đã tạm xóa:', err);
        const msg =
          (err as { message?: string })?.message ||
          'Không thể tải danh sách sản phẩm đã tạm xóa từ Backend API.';
        if (!ignore) {
          setErrorMessage(msg);
          setProducts([]);
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    };

    load();

    return () => {
      ignore = true;
    };
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin, buildQueryParams]);

  useEffect(() => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    let ignore = false;
    categoryService
      .getCategories({ is_active: true, limit: 200 })
      .then((data) => {
        if (!ignore) setCategories(data);
      })
      .catch(() => {
        // Fallback sử dụng enum mặc định
      });
    return () => {
      ignore = true;
    };
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const stock = p.stock ?? 0;
      if (stockFilter === 'IN_STOCK' && stock <= 0) return false;
      if (stockFilter === 'LOW_STOCK' && (stock <= 0 || stock > 3)) return false;
      if (stockFilter === 'OUT_OF_STOCK' && stock > 0) return false;
      return true;
    });
  }, [products, stockFilter]);

  const stats = useMemo(() => {
    const total = products.length;
    const inStockCount = products.filter((p) => (p.stock ?? 0) > 0).length;
    const rentalCount = products.filter((p) => (p.rental_price_per_day ?? 0) > 0).length;
    const outOfStockCount = products.filter((p) => (p.stock ?? 0) <= 0).length;
    return { total, inStockCount, rentalCount, outOfStockCount };
  }, [products]);

  const handleRestore = async (product: Product) => {
    setRestoringId(product.id);
    try {
      await productService.restoreProduct(product.id);
      setProducts((prev) => prev.filter((item) => item.id !== product.id));
      showToast(`Đã khôi phục và mở bán lại sản phẩm "${product.name}".`);
    } catch (err: unknown) {
      const msg =
        (err as { message?: string })?.message ||
        'Không thể khôi phục sản phẩm. Vui lòng thử lại.';
      showToast(`Lỗi: ${msg}`);
    } finally {
      setRestoringId(null);
    }
  };

  const handleEditSuccess = (savedProduct: Product) => {
    if (savedProduct.is_active) {
      setProducts((prev) => prev.filter((p) => p.id !== savedProduct.id));
      showToast(`Đã cập nhật và khôi phục mở bán sản phẩm "${savedProduct.name}"!`);
    } else {
      setProducts((prev) =>
        prev.map((p) => (p.id === savedProduct.id ? savedProduct : p))
      );
      showToast(`Đã cập nhật thông tin sản phẩm "${savedProduct.name}"!`);
    }
  };

  const handleHardDeleteSuccess = (deletedId: number | string) => {
    setProducts((prev) => prev.filter((p) => p.id !== deletedId));
    showToast('Đã xóa vĩnh viễn sản phẩm khỏi cơ sở dữ liệu!');
  };

  if (isAuthLoading) {
    return (
      <main className="container mx-auto px-4 py-16 flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-12 h-12 rounded-full border-4 border-amber-700 border-t-transparent animate-spin mb-4" />
        <p className="text-sm text-stone-500 font-medium">Đang xác thực thông tin quyền truy cập...</p>
      </main>
    );
  }

  if (!isAuthenticated || !isStaffOrAdmin) {
    return (
      <main className="container mx-auto px-4 py-16 max-w-xl text-center">
        <div className="bg-white rounded-3xl p-8 border border-stone-200 shadow-sm space-y-4">
          <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-3xl mx-auto">
            🔒
          </div>
          <h1 className="text-xl font-serif font-black text-stone-900">
            Khu Vực Quản Trị Sản Phẩm Đã Tạm Xóa
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Chức năng xem và khôi phục sản phẩm yêu cầu tài khoản{' '}
            <span className="font-semibold text-amber-800">ROLE_STAFF</span> hoặc{' '}
            <span className="font-semibold text-amber-800">ROLE_ADMIN</span>.
          </p>
          <div className="pt-4 flex items-center justify-center gap-3">
            <Link
              href="/"
              className="px-5 py-2.5 rounded-full border border-stone-300 text-stone-700 hover:bg-stone-50 text-xs font-semibold transition-colors"
            >
              Về Trang Chủ
            </Link>
            <Link
              href="/login"
              className="px-6 py-2.5 rounded-full bg-stone-900 hover:bg-amber-800 text-white text-xs font-bold shadow-xs transition-colors"
            >
              Đăng Nhập Ngay
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 animate-in slide-in-from-top-3 duration-200">
          <div className="bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-stone-700 text-xs font-semibold">
            <span>✨</span>
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-stone-400 hover:text-white ml-2 text-sm"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Header & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <nav className="flex items-center gap-2 text-xs text-stone-500 mb-1.5 font-medium">
            <Link href="/" className="hover:text-amber-800 transition-colors">
              Trang Chủ
            </Link>
            <span>/</span>
            <Link href="/dashboard_control" className="hover:text-amber-800 transition-colors">
              Bảng Điều Khiển
            </Link>
            <span>/</span>
            <Link href="/dashboard_control/products" className="hover:text-amber-800 transition-colors">
              Quản Lý Sản Phẩm
            </Link>
            <span>/</span>
            <span className="text-rose-800 font-bold">Đã Tạm Xóa (Inactive)</span>
          </nav>

          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
              Sản Phẩm Đã Tạm Xóa (Inactive)
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-900 text-[11px] font-extrabold uppercase tracking-wide">
              {isAdmin ? '👑 ADMIN' : '⭐ STAFF'}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Danh sách các sản phẩm đã xóa mềm (<code>is_active = false</code>). Bạn có thể chỉnh sửa thông tin hoặc khôi phục mở bán lại.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard_control/products"
            className="px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5"
          >
            <span>←</span>
            <span>Quản lý Sản phẩm</span>
          </Link>

          <button
            type="button"
            onClick={fetchInactiveProducts}
            disabled={isLoading}
            className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Làm mới danh sách"
          >
            <span className={isLoading ? 'animate-spin' : ''}>🔄</span>
            <span className="hidden sm:inline">Làm mới</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-lg">⚠️</span>
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={fetchInactiveProducts}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-xl font-bold self-start sm:self-auto transition-colors cursor-pointer"
          >
            Thử kết nối lại
          </button>
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 shadow-2xs">
          <span className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider block">
            Đang Tạm Ẩn
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-rose-700">{stats.total}</span>
            <span className="text-[11px] text-stone-400 font-medium">sản phẩm</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 shadow-2xs">
          <span className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider block">
            Còn Tồn Kho
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-emerald-700">{stats.inStockCount}</span>
            <span className="text-[11px] text-emerald-700/80 font-medium">sẵn sàng khôi phục</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 shadow-2xs">
          <span className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider block">
            Có Giá Thuê
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-indigo-700">{stats.rentalCount}</span>
            <span className="text-[11px] text-indigo-700/80 font-medium">mẫu</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 shadow-2xs">
          <span className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider block">
            Hết Hàng
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-stone-700">{stats.outOfStockCount}</span>
            <span className="text-[11px] text-stone-500 font-medium">mẫu</span>
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm sản phẩm đã tạm xóa theo tên..."
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 bg-stone-50 font-medium"
            />
            <span className="absolute left-3 top-2.5 text-stone-400 text-xs">🔍</span>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50 text-stone-800 font-semibold focus:outline-none focus:border-amber-700"
            >
              <option value="ALL">Tất cả kho hàng</option>
              <option value="IN_STOCK">Còn hàng (&gt;0)</option>
              <option value="LOW_STOCK">Sắp hết hàng (1-3 sp)</option>
              <option value="OUT_OF_STOCK">Tạm hết hàng (0 sp)</option>
            </select>
          </div>
        </div>

        <div className="pt-2 border-t border-stone-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs font-semibold">
          <span className="text-stone-400 text-[11px] mr-1 hidden sm:inline">Danh mục:</span>
          {(categories.length > 0
            ? [
                { id: 'ALL', label: 'Tất cả' },
                ...categories.map((c) => ({
                  id: c.slug,
                  label: `${c.icon ? `${c.icon} ` : ''}${c.name}${c.code ? ` (${c.code})` : ''}`,
                })),
              ]
            : [
                { id: 'ALL', label: 'Tất cả' },
                { id: ProductCategory.TRADITIONAL, label: "Truyền thống H'Mông (TRADITIONAL)" },
                { id: ProductCategory.MODERN, label: 'Cách tân hiện đại (MODERN)' },
                { id: ProductCategory.ACCESSORIES, label: 'Phụ kiện & Bạc (ACCESSORIES)' },
              ]
          ).map((tab) => {
            const isActive = selectedCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-stone-900 text-white font-bold'
                    : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-stone-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-stone-50/80 border-b border-stone-200 text-stone-500 uppercase text-[10px] tracking-wider font-bold">
                <th className="py-3 px-4">Sản Phẩm</th>
                <th className="py-3 px-4">Danh Mục</th>
                <th className="py-3 px-4">Giá Mua Đứt</th>
                <th className="py-3 px-4">Giá Thuê / Ngày</th>
                <th className="py-3 px-4">Tồn Kho</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-stone-400">
                    <div className="w-8 h-8 rounded-full border-2 border-amber-700 border-t-transparent animate-spin mx-auto mb-2" />
                    <span>Đang nạp danh sách sản phẩm đã tạm xóa...</span>
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-stone-400 space-y-3">
                    <span className="text-4xl block">✨</span>
                    <p className="font-bold text-stone-700 text-sm">
                      {products.length === 0
                        ? 'Không có sản phẩm nào đang tạm xóa (Inactive)'
                        : 'Không tìm thấy sản phẩm nào khớp với bộ lọc'}
                    </p>
                    <p className="text-xs text-stone-500 max-w-sm mx-auto">
                      {products.length === 0
                        ? 'Tất cả sản phẩm hiện đều đang được mở bán hoặc chưa có mục nào bị xóa mềm.'
                        : 'Thử xóa bộ lọc tìm kiếm để xem toàn bộ danh sách.'}
                    </p>
                    {products.length === 0 ? (
                      <Link
                        href="/dashboard_control/products"
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-amber-800 text-white font-bold text-xs shadow-xs transition-colors"
                      >
                        <span>←</span>
                        <span>Quay lại Danh sách Sản phẩm</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('ALL');
                          setStockFilter('ALL');
                        }}
                        className="text-amber-800 hover:underline font-bold text-xs cursor-pointer"
                      >
                        Xóa toàn bộ bộ lọc
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredProducts.map((prod) => {
                  const stockBadge = getStockBadge(prod.stock ?? 0);
                  const catStyle = getCategoryBadgeStyle(prod.category);
                  const imageUrl = getProductImageUrl(prod);
                  const isRestoring = restoringId === prod.id;

                  return (
                    <tr key={prod.id} className="bg-stone-50/40 hover:bg-amber-50/20 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="relative w-12 h-14 rounded-xl overflow-hidden bg-stone-100 border border-stone-200 flex-shrink-0 opacity-80">
                            <img
                              src={imageUrl}
                              alt={prod.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          </div>
                          <div className="min-w-0">
                            <span className="font-bold text-stone-800 text-xs block truncate max-w-xs">
                              {prod.name}
                            </span>
                            <span className="text-[10px] text-stone-400 font-mono block mt-0.5 truncate max-w-xs">
                              ID: #{prod.id} • /{prod.slug}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {prod.primary_category ? (
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${catStyle.bg}`}
                            >
                              <span>{prod.primary_category.icon || catStyle.icon}</span>
                              <span>{prod.primary_category.name}</span>
                            </span>
                            {(prod.categories?.length ?? 0) > 1 && (
                              <span
                                className="px-1.5 py-0.5 rounded-md bg-stone-100 text-stone-600 border border-stone-200 text-[10px] font-bold"
                                title={(prod.categories || []).map((c) => c.name).join(', ')}
                              >
                                +{(prod.categories?.length ?? 1) - 1}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${catStyle.bg}`}
                          >
                            <span>{catStyle.icon}</span>
                            <span>{getCategoryLabel(prod.category)}</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-bold text-stone-900 text-xs block">
                          {formatCurrency(prod.price)}
                        </span>
                        <span className="text-[10px] text-stone-400">Giá bán lẻ</span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-bold text-emerald-700 text-xs block">
                          {formatCurrency(prod.rental_price_per_day)}
                          <span className="text-[10px] font-normal text-stone-400">/ngày</span>
                        </span>
                        <span className="text-[10px] text-stone-400">Cho thuê</span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${stockBadge.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${stockBadge.dotClass}`} />
                          <span>{stockBadge.label}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold border bg-stone-200 text-stone-700 border-stone-300">
                          ○ Đã tạm ẩn
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isRestoring}
                          onClick={() => handleRestore(prod)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isRestoring ? 'Đang khôi phục...' : 'Khôi phục'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProductToEdit(prod);
                            setIsFormModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Chỉnh sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProductToDelete(prod);
                            setIsDeleteDialogOpen(true);
                          }}
                          className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                        >
                          Xóa vĩnh viễn
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Chỉnh Sửa Sản Phẩm */}
      <ProductFormModal
        key={productToEdit?.id ?? 'none'}
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        productToEdit={productToEdit}
        availableCategories={categories}
        onSuccess={handleEditSuccess}
      />

      {/* Dialog Cảnh Báo & Xác Nhận Xóa Vĩnh Viễn Sản Phẩm */}
      <ProductDeleteDialog
        key={productToDelete?.id ?? 'delete-none'}
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        product={productToDelete}
        onSuccess={handleHardDeleteSuccess}
        hardOnly
      />
    </main>
  );
}
