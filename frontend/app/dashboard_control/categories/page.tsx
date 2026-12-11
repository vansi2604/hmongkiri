"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CategoryDeleteDialog } from '@/components/categories/CategoryDeleteDialog';
import { CategoryFormModal } from '@/components/categories/CategoryFormModal';
import { useAuth } from '@/contexts/auth-context';
import { getImageUrl } from '@/lib/api-client';
import { categoryService } from '@/services/category.service';
import type { CategoryItem } from '@/types/category';

type StatusTab = 'ACTIVE' | 'INACTIVE' | 'ALL';
type ViewMode = 'tree' | 'flat';

interface OrderedCategoryRow {
  category: CategoryItem;
  depth: number;
}

function buildIndentedRows(
  items: CategoryItem[],
  allById: Map<number, CategoryItem>
): OrderedCategoryRow[] {
  const itemIds = new Set(items.map((c) => c.id));
  const childrenMap = new Map<number | null, CategoryItem[]>();

  for (const item of items) {
    const effectiveParent =
      item.parent_id !== null && item.parent_id !== undefined && itemIds.has(item.parent_id)
        ? item.parent_id
        : null;
    const list = childrenMap.get(effectiveParent) ?? [];
    list.push(item);
    childrenMap.set(effectiveParent, list);
  }

  for (const list of childrenMap.values()) {
    list.sort((a, b) => a.display_order - b.display_order || a.id - b.id);
  }

  const result: OrderedCategoryRow[] = [];
  const visited = new Set<number>();

  const walk = (parentId: number | null, depth: number) => {
    const children = childrenMap.get(parentId) ?? [];
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      const hasExternalParent =
        parentId === null &&
        child.parent_id !== null &&
        child.parent_id !== undefined &&
        allById.has(child.parent_id);
      result.push({
        category: child,
        depth: hasExternalParent ? 0 : depth,
      });
      walk(child.id, depth + 1);
    }
  };

  walk(null, 0);
  return result;
}

export default function DashboardCategoriesPage() {
  const { user, isAuthenticated, isLoading: isAuthLoading, isStaffOrAdmin } = useAuth();
  const isAdmin = Boolean(user?.roles?.includes('ROLE_ADMIN'));

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [statusTab, setStatusTab] = useState<StatusTab>('ACTIVE');
  const [viewMode, setViewMode] = useState<ViewMode>('tree');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [parentFilter, setParentFilter] = useState<string>('ALL');

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [categoryToEdit, setCategoryToEdit] = useState<CategoryItem | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<CategoryItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim().toLowerCase());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  const fetchCategories = useCallback(async () => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await categoryService.getCategories({
        include_inactive: true,
        limit: 500,
      });
      setCategories(data);
    } catch (err: unknown) {
      setErrorMessage(
        categoryService.getErrorMessage(
          err,
          'Không thể tải danh sách danh mục từ Backend API /api/v1/categories/.'
        )
      );
      setCategories([]);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin]);

  useEffect(() => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    let ignore = false;
    const load = async () => {
      try {
        const data = await categoryService.getCategories({
          include_inactive: true,
          limit: 500,
        });
        if (!ignore) {
          setCategories(data);
          setErrorMessage(null);
        }
      } catch (err: unknown) {
        if (!ignore) {
          setErrorMessage(
            categoryService.getErrorMessage(
              err,
              'Không thể tải danh sách danh mục từ Backend API /api/v1/categories/.'
            )
          );
          setCategories([]);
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
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin]);

  const categoriesById = useMemo(() => {
    const map = new Map<number, CategoryItem>();
    for (const cat of categories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [categories]);

  const stats = useMemo(() => {
    const total = categories.length;
    const activeCount = categories.filter((c) => c.is_active).length;
    const inactiveCount = categories.filter((c) => !c.is_active).length;
    const rootCount = categories.filter((c) => c.parent_id === null || c.parent_id === undefined).length;
    return { total, activeCount, inactiveCount, rootCount };
  }, [categories]);

  const parentFilterOptions = useMemo(() => {
    const parentIds = new Set<number>();
    for (const cat of categories) {
      if (cat.parent_id !== null && cat.parent_id !== undefined) {
        parentIds.add(cat.parent_id);
      }
    }
    return categories.filter((c) => parentIds.has(c.id));
  }, [categories]);

  const filteredCategories = useMemo(() => {
    return categories.filter((cat) => {
      if (statusTab === 'ACTIVE' && !cat.is_active) return false;
      if (statusTab === 'INACTIVE' && cat.is_active) return false;

      if (parentFilter === 'ROOT' && cat.parent_id !== null && cat.parent_id !== undefined) {
        return false;
      }
      if (
        parentFilter !== 'ALL' &&
        parentFilter !== 'ROOT' &&
        String(cat.parent_id ?? '') !== parentFilter
      ) {
        return false;
      }

      if (debouncedSearch) {
        const hay = `${cat.name} ${cat.slug} ${cat.code || ''}`.toLowerCase();
        if (!hay.includes(debouncedSearch)) return false;
      }

      return true;
    });
  }, [categories, statusTab, parentFilter, debouncedSearch]);

  const displayedRows = useMemo<OrderedCategoryRow[]>(() => {
    if (viewMode === 'flat' || debouncedSearch || parentFilter !== 'ALL') {
      return [...filteredCategories]
        .sort((a, b) => a.display_order - b.display_order || a.id - b.id)
        .map((category) => ({ category, depth: 0 }));
    }
    return buildIndentedRows(filteredCategories, categoriesById);
  }, [filteredCategories, categoriesById, viewMode, debouncedSearch, parentFilter]);

  const handleRestore = async (cat: CategoryItem) => {
    setRestoringId(cat.id);
    try {
      const restored = await categoryService.restoreCategory(cat.id);
      setCategories((prev) => prev.map((item) => (item.id === cat.id ? restored : item)));
      showToast(`Đã khôi phục danh mục "${cat.name}".`);
    } catch (err: unknown) {
      showToast(
        `Lỗi: ${categoryService.getErrorMessage(err, 'Không thể khôi phục danh mục.')}`
      );
    } finally {
      setRestoringId(null);
    }
  };

  const handleToggleQuickStatus = async (cat: CategoryItem) => {
    try {
      if (cat.is_active) {
        await categoryService.softDeleteCategory(cat.id);
        setCategories((prev) =>
          prev.map((item) => (item.id === cat.id ? { ...item, is_active: false } : item))
        );
        showToast(`Đã xóa tạm thời danh mục "${cat.name}".`);
      } else {
        const restored = await categoryService.restoreCategory(cat.id);
        setCategories((prev) => prev.map((item) => (item.id === cat.id ? restored : item)));
        showToast(`Đã khôi phục danh mục "${cat.name}".`);
      }
    } catch (err: unknown) {
      showToast(
        `Lỗi: ${categoryService.getErrorMessage(err, 'Không thể cập nhật trạng thái danh mục.')}`
      );
    }
  };

  const handleFormSuccess = (saved: CategoryItem, isEdit: boolean) => {
    setCategories((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      if (exists) {
        return prev.map((c) => (c.id === saved.id ? saved : c));
      }
      return [...prev, saved];
    });
    showToast(
      isEdit
        ? `Đã cập nhật danh mục "${saved.name}".`
        : `Đã tạo mới danh mục "${saved.name}".`
    );
  };

  const handleDeleteSuccess = (deletedId: number, mode: 'soft' | 'hard') => {
    if (mode === 'soft') {
      setCategories((prev) =>
        prev.map((c) => (c.id === deletedId ? { ...c, is_active: false } : c))
      );
      showToast('Đã chuyển danh mục sang mục Đã tạm xóa (Soft Delete).');
    } else {
      setCategories((prev) =>
        prev
          .filter((c) => c.id !== deletedId)
          .map((c) => (c.parent_id === deletedId ? { ...c, parent_id: null } : c))
      );
      showToast('Đã xóa vĩnh viễn danh mục khỏi cơ sở dữ liệu.');
    }
  };

  if (isAuthLoading) {
    return (
      <main className="container mx-auto px-4 py-16 flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-12 h-12 rounded-full border-4 border-amber-700 border-t-transparent animate-spin mb-4" />
        <p className="text-sm text-stone-500 font-medium">
          Đang xác thực thông tin quyền truy cập...
        </p>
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
            Khu Vực Quản Trị Danh Mục Sản Phẩm
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Chức năng quản lý danh mục yêu cầu tài khoản{' '}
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
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 animate-in slide-in-from-top-3 duration-200">
          <div className="bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-stone-700 text-xs font-semibold">
            <span>✨</span>
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Đóng thông báo"
              className="text-stone-400 hover:text-white ml-2 text-sm cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* 1. Header & Breadcrumbs */}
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
            <span className="text-amber-900 font-bold">Danh Mục Sản Phẩm</span>
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
              Quản Lý Danh Mục Sản Phẩm
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold uppercase tracking-wide">
              {isAdmin ? '👑 ADMIN (FULL CRUD)' : '⭐ STAFF (XÓA MỀM)'}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Kết nối API <code>/api/v1/categories/</code> • Hỗ trợ phân cấp cha-con, xóa tạm thời, khôi phục &amp; xóa hẳn (Admin).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard_control/products"
            className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5"
          >
            <span>👗</span>
            <span>Kho sản phẩm</span>
          </Link>

          <button
            type="button"
            onClick={fetchCategories}
            disabled={isLoading}
            className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <span className={isLoading ? 'animate-spin' : ''}>🔄</span>
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCategoryToEdit(null);
              setIsFormModalOpen(true);
            }}
            className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <span>+</span>
            <span>Thêm Danh Mục Mới</span>
          </button>
        </div>
      </div>

      {/* API Error Banner */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-lg">⚠️</span>
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={fetchCategories}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-xl font-bold self-start sm:self-auto transition-colors cursor-pointer"
          >
            Thử kết nối lại
          </button>
        </div>
      )}

      {/* 2. KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 shadow-2xs">
          <span className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider block">
            Tổng Danh Mục
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-stone-900">{stats.total}</span>
            <span className="text-[11px] text-stone-400 font-medium">danh mục</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 shadow-2xs">
          <span className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider block">
            Đang Hoạt Động
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-emerald-700">
              {stats.activeCount}
            </span>
            <span className="text-[11px] text-emerald-700/80 font-medium">hiển thị</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 shadow-2xs">
          <span className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider block">
            Đã Tạm Xóa
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-rose-600">
              {stats.inactiveCount}
            </span>
            <span className="text-[11px] text-rose-600/80 font-medium">tạm ẩn</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/90 shadow-2xs">
          <span className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider block">
            Danh Mục Cấp Gốc
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-indigo-700">
              {stats.rootCount}
            </span>
            <span className="text-[11px] text-indigo-700/80 font-medium">nhóm chính</span>
          </div>
        </div>
      </div>

      {/* 3. Tabs, Search & Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-2xs space-y-3">
        {/* Status Tabs + View Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-100">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
            {(
              [
                { id: 'ACTIVE', label: `Đang hoạt động (${stats.activeCount})` },
                { id: 'INACTIVE', label: `Đã tạm xóa (${stats.inactiveCount})` },
                { id: 'ALL', label: `Tất cả (${stats.total})` },
              ] as Array<{ id: StatusTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl transition-colors cursor-pointer ${
                  statusTab === tab.id
                    ? tab.id === 'INACTIVE'
                      ? 'bg-rose-700 text-white font-bold'
                      : 'bg-stone-900 text-white font-bold'
                    : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-xl text-xs font-semibold self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-white text-stone-900 shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              🌳 Cây phân cấp
            </button>
            <button
              type="button"
              onClick={() => setViewMode('flat')}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'flat'
                  ? 'bg-white text-stone-900 shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              📋 Danh sách phẳng
            </button>
          </div>
        </div>

        {/* Search & Parent Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên, slug, mã code..."
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700 bg-stone-50 font-medium"
            />
            <span className="absolute left-3 top-2.5 text-stone-400 text-xs">🔍</span>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-600 text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={parentFilter}
              onChange={(e) => setParentFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-stone-300 bg-stone-50 text-stone-800 font-semibold focus:outline-none focus:border-amber-700"
            >
              <option value="ALL">Tất cả cấp danh mục</option>
              <option value="ROOT">Chỉ danh mục gốc</option>
              {parentFilterOptions.map((parent) => (
                <option key={parent.id} value={String(parent.id)}>
                  Con của: {parent.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 4. Category Table */}
      <div className="bg-white rounded-3xl border border-stone-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-stone-50/80 border-b border-stone-200 text-stone-500 uppercase text-[10px] tracking-wider font-bold">
                <th className="py-3 px-4 w-16 text-center">Thứ tự</th>
                <th className="py-3 px-4">Danh Mục</th>
                <th className="py-3 px-4">Slug / Mã Code</th>
                <th className="py-3 px-4">Danh Mục Cha</th>
                <th className="py-3 px-4 text-center">Sản Phẩm</th>
                <th className="py-3 px-4">Trạng Thái</th>
                <th className="py-3 px-4 text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-stone-400">
                    <div className="w-8 h-8 rounded-full border-2 border-amber-700 border-t-transparent animate-spin mx-auto mb-2" />
                    <span>Đang tải danh sách danh mục từ API Backend...</span>
                  </td>
                </tr>
              ) : displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-stone-400 space-y-3">
                    <span className="text-4xl block">
                      {statusTab === 'INACTIVE' ? '✨' : '🗂️'}
                    </span>
                    <p className="font-bold text-stone-700 text-sm">
                      {statusTab === 'INACTIVE'
                        ? 'Không có danh mục nào đang bị xóa tạm thời'
                        : 'Không tìm thấy danh mục nào khớp với bộ lọc'}
                    </p>
                    <p className="text-xs text-stone-500 max-w-sm mx-auto">
                      {statusTab === 'INACTIVE'
                        ? 'Tất cả danh mục hiện đang hoạt động hoặc chưa có mục nào bị tạm ẩn.'
                        : 'Bạn có thể tạo danh mục mới hoặc điều chỉnh lại từ khóa tìm kiếm.'}
                    </p>
                    {statusTab === 'ACTIVE' && categories.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryToEdit(null);
                          setIsFormModalOpen(true);
                        }}
                        className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs shadow-xs transition-colors cursor-pointer"
                      >
                        + Thêm Danh Mục Đầu Tiên
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setParentFilter('ALL');
                          setStatusTab('ACTIVE');
                        }}
                        className="text-amber-800 hover:underline font-bold text-xs cursor-pointer"
                      >
                        Đặt lại bộ lọc
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                displayedRows.map(({ category: cat, depth }) => {
                  const parentCat =
                    cat.parent_id !== null && cat.parent_id !== undefined
                      ? categoriesById.get(cat.parent_id)
                      : undefined;
                  const isRestoring = restoringId === cat.id;

                  return (
                    <tr
                      key={cat.id}
                      className={`hover:bg-amber-50/20 transition-colors ${
                        !cat.is_active ? 'bg-stone-50/60 opacity-85' : ''
                      }`}
                    >
                      {/* Thứ tự */}
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-stone-600">
                        {cat.display_order}
                      </td>

                      {/* Tên & Icon/Image */}
                      <td className="py-3.5 px-4">
                        <div
                          className="flex items-center gap-3"
                          style={{ paddingLeft: `${Math.min(depth, 4) * 20}px` }}
                        >
                          {depth > 0 && (
                            <span className="text-stone-400 font-mono text-xs flex-shrink-0">
                              └─
                            </span>
                          )}
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-stone-100 border border-stone-200 flex-shrink-0 flex items-center justify-center text-lg">
                            {cat.image_url ? (
                              <img
                                src={getImageUrl(cat.image_url)}
                                alt={cat.name}
                                className="w-full h-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <span>{cat.icon || '🏷️'}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-stone-900 text-xs block truncate max-w-xs">
                                {cat.name}
                              </span>
                              {cat.is_system && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-extrabold uppercase flex-shrink-0">
                                  🔒 Hệ thống
                                </span>
                              )}
                            </div>
                            {cat.description && (
                              <span className="text-[11px] text-stone-500 block truncate max-w-xs">
                                {cat.description}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Slug & Code */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <span className="font-mono text-[11px] text-stone-700 block">
                            /{cat.slug}
                          </span>
                          {cat.code ? (
                            <span className="inline-block px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-mono text-[10px] font-bold">
                              {cat.code}
                            </span>
                          ) : (
                            <span className="text-[10px] text-stone-400">Không có code</span>
                          )}
                        </div>
                      </td>

                      {/* Danh mục cha */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {parentCat ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 text-stone-700 border border-stone-200 text-[11px] font-semibold">
                            <span>{parentCat.icon || '📁'}</span>
                            <span>{parentCat.name}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-stone-400 font-medium">
                            Danh mục gốc
                          </span>
                        )}
                      </td>

                      {/* Số sản phẩm */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold text-[11px]">
                          {cat.product_count} SP
                        </span>
                        {(cat.total_product_count ?? 0) > cat.product_count && (
                          <span className="block text-[10px] text-stone-400 mt-0.5">
                            Tổng {cat.total_product_count}
                          </span>
                        )}
                      </td>

                      {/* Trạng thái */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={Boolean(cat.is_system)}
                          onClick={() => handleToggleQuickStatus(cat)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                            cat.is_system
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 cursor-not-allowed opacity-80'
                              : cat.is_active
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 cursor-pointer'
                                : 'bg-stone-200 text-stone-700 border-stone-300 hover:bg-stone-300 cursor-pointer'
                          }`}
                          title={
                            cat.is_system
                              ? 'Danh mục hệ thống được bảo vệ'
                              : cat.is_active
                                ? 'Bấm để xóa tạm thời (ẩn)'
                                : 'Bấm để khôi phục hiển thị'
                          }
                        >
                          {cat.is_active ? '● Đang hiển thị' : '○ Đã tạm xóa'}
                        </button>
                      </td>

                      {/* Thao tác */}
                      <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {!cat.is_active && (
                          <button
                            type="button"
                            disabled={isRestoring}
                            onClick={() => handleRestore(cat)}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {isRestoring ? 'Đang khôi phục...' : 'Khôi phục'}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setCategoryToEdit(cat);
                            setIsFormModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Sửa
                        </button>

                        {cat.is_system || (!cat.is_active && !isAdmin) ? null : (
                          <button
                            type="button"
                            onClick={() => {
                              setCategoryToDelete(cat);
                              setIsDeleteDialogOpen(true);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              !cat.is_active
                                ? 'bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 font-bold'
                                : 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                            }`}
                          >
                            {!cat.is_active ? 'Xóa vĩnh viễn' : 'Xóa'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Thêm / Sửa */}
      <CategoryFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        categoryToEdit={categoryToEdit}
        allCategories={categories}
        onSuccess={handleFormSuccess}
      />

      {/* Dialog Xóa (Xóa tạm thời / Xóa hẳn) */}
      <CategoryDeleteDialog
        key={`${categoryToDelete?.id ?? 'none'}-${statusTab}`}
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        category={categoryToDelete}
        onSuccess={handleDeleteSuccess}
        hardOnly={Boolean(categoryToDelete && !categoryToDelete.is_active)}
      />
    </main>
  );
}
