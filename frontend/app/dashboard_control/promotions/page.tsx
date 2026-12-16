"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import { getErrorMessage } from "@/lib/errors";
import { categoryService } from "@/services/category.service";
import { productService } from "@/services/product.service";
import { promotionService } from "@/services/promotion.service";
import type { CategoryItem } from "@/types/category";
import type { Product } from "@/types/product";
import type {
  DiscountType,
  PromoScopeType,
  PromoType,
  Promotion,
  PromotionCreatePayload,
  PromotionPreviewResponse,
  PromotionTargetInput,
} from "@/types/promotion";
import { formatCurrency } from "@/utils/product.utils";

const PROMO_TYPE_META: Record<string, { label: string; badgeClass: string; icon: string }> = {
  FLASH_SALE: {
    label: "Flash Sale",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
    icon: "⚡",
  },
  HOLIDAY: {
    label: "Ngày lễ",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-200",
    icon: "🎉",
  },
  CATEGORY_DISCOUNT: {
    label: "Theo danh mục",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
    icon: "🗂️",
  },
  PRODUCT_DISCOUNT: {
    label: "Theo sản phẩm",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    icon: "🏷️",
  },
};

const RUNTIME_STATUS_META: Record<string, { label: string; badgeClass: string; dotClass: string }> = {
  ACTIVE: {
    label: "Đang diễn ra",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  UPCOMING: {
    label: "Sắp diễn ra",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
    dotClass: "bg-sky-500",
  },
  EXPIRED: {
    label: "Đã hết hạn",
    badgeClass: "bg-stone-100 text-stone-600 border-stone-200",
    dotClass: "bg-stone-400",
  },
  INACTIVE: {
    label: "Đang tắt",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
};

function parseUtcIso(value?: string | null): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const hasTz = /(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed);
  const d = new Date(hasTz ? trimmed : `${trimmed}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function utcIsoToLocalInput(value?: string | null): string {
  const date = parseUtcIso(value);
  if (!date) return "";
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function localInputToUtcIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function formatDateTimeDisplay(value?: string | null): string {
  const d = parseUtcIso(value);
  if (!d) return "—";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface EditableTargetRow {
  localId: string;
  target_type: "PRODUCT" | "CATEGORY";
  product_id: number | "";
  category_id: number | "";
  include_child_categories: boolean;
  use_override: boolean;
  override_discount_type: DiscountType;
  override_discount_value: number;
  override_max_discount_amount: string;
  quota_limit: string;
  sold_count: number;
}

function makeEmptyTargetRow(): EditableTargetRow {
  return {
    localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    target_type: "PRODUCT",
    product_id: "",
    category_id: "",
    include_child_categories: true,
    use_override: false,
    override_discount_type: "PERCENT",
    override_discount_value: 10,
    override_max_discount_amount: "",
    quota_limit: "",
    sold_count: 0,
  };
}

export default function DashboardPromotionsPage() {
  const { user, isAuthenticated, isLoading: isAuthLoading, isStaffOrAdmin } = useAuth();
  const isAdmin = Boolean(user?.roles?.includes("ROLE_ADMIN"));

  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [promoTypeFilter, setPromoTypeFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Busy actions
  const [busyId, setBusyId] = useState<number | null>(null);

  // Create/Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<Promotion | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [promoType, setPromoType] = useState<PromoType>("PRODUCT_DISCOUNT");
  const [scopeType, setScopeType] = useState<PromoScopeType>("SPECIFIC");
  const [applyToSale, setApplyToSale] = useState(true);
  const [applyToRent, setApplyToRent] = useState(true);
  const [applyToTailor, setApplyToTailor] = useState(true);
  const [discountType, setDiscountType] = useState<DiscountType>("PERCENT");
  const [discountValue, setDiscountValue] = useState<number>(15);
  const [maxDiscountAmount, setMaxDiscountAmount] = useState<string>("");
  const [startAtLocal, setStartAtLocal] = useState<string>("");
  const [endAtLocal, setEndAtLocal] = useState<string>("");
  const [priority, setPriority] = useState<number>(0);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [targets, setTargets] = useState<EditableTargetRow[]>([makeEmptyTargetRow()]);

  // Preview Price Tester
  const [previewProductId, setPreviewProductId] = useState<number | "">("");
  const [previewResult, setPreviewResult] = useState<PromotionPreviewResponse | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const fetchPromotions = useCallback(async () => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await promotionService.getPromotions({
        promo_type: promoTypeFilter === "ALL" ? undefined : promoTypeFilter,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        search: debouncedSearch || undefined,
        limit: 100,
      });
      setPromotions(data || []);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể tải danh sách chiến dịch khuyến mãi."));
    } finally {
      setIsLoading(false);
    }
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin, promoTypeFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPromotions();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchPromotions]);

  // Nạp sẵn danh sách sản phẩm & danh mục cho bộ chọn target + preview
  useEffect(() => {
    if (isAuthLoading || !isAuthenticated || !isStaffOrAdmin) return;
    let ignore = false;
    Promise.all([
      productService.getProducts({ is_active: true, limit: 200 }),
      categoryService.getCategories({ is_active: true, limit: 200 }),
    ])
      .then(([prodList, catList]) => {
        if (ignore) return;
        setProducts(prodList || []);
        setCategories((catList || []).filter((c) => !c.is_system));
      })
      .catch(() => {
        // Bỏ qua lỗi phụ khi nạp danh sách hỗ trợ
      });
    return () => {
      ignore = true;
    };
  }, [isAuthLoading, isAuthenticated, isStaffOrAdmin]);

  const openCreateModal = () => {
    setEditingPromo(null);
    setName("");
    setCode("");
    setDescription("");
    setPromoType("PRODUCT_DISCOUNT");
    setScopeType("SPECIFIC");
    setApplyToSale(true);
    setApplyToRent(true);
    setApplyToTailor(true);
    setDiscountType("PERCENT");
    setDiscountValue(15);
    setMaxDiscountAmount("");
    setStartAtLocal("");
    setEndAtLocal("");
    setPriority(0);
    setIsActive(true);
    setTargets([makeEmptyTargetRow()]);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (promo: Promotion) => {
    setEditingPromo(promo);
    setName(promo.name);
    setCode(promo.code || "");
    setDescription(promo.description || "");
    setPromoType((promo.promo_type as PromoType) || "PRODUCT_DISCOUNT");
    setScopeType((promo.scope_type as PromoScopeType) || "SPECIFIC");
    setApplyToSale(Boolean(promo.apply_to_sale));
    setApplyToRent(Boolean(promo.apply_to_rent));
    setApplyToTailor(Boolean(promo.apply_to_tailor));
    setDiscountType((promo.discount_type as DiscountType) || "PERCENT");
    setDiscountValue(Number(promo.discount_value || 0));
    setMaxDiscountAmount(
      promo.max_discount_amount != null ? String(promo.max_discount_amount) : ""
    );
    setStartAtLocal(utcIsoToLocalInput(promo.start_at));
    setEndAtLocal(utcIsoToLocalInput(promo.end_at));
    setPriority(Number(promo.priority || 0));
    setIsActive(Boolean(promo.is_active));

    const mappedTargets: EditableTargetRow[] =
      promo.targets && promo.targets.length > 0
        ? promo.targets.map((t) => ({
            localId: String(t.id),
            target_type: t.target_type === "CATEGORY" ? "CATEGORY" : "PRODUCT",
            product_id: t.product_id ?? "",
            category_id: t.category_id ?? "",
            include_child_categories: Boolean(t.include_child_categories),
            use_override: Boolean(t.override_discount_type && t.override_discount_value != null),
            override_discount_type: (t.override_discount_type as DiscountType) || "PERCENT",
            override_discount_value: Number(t.override_discount_value ?? 10),
            override_max_discount_amount:
              t.override_max_discount_amount != null ? String(t.override_max_discount_amount) : "",
            quota_limit: t.quota_limit != null ? String(t.quota_limit) : "",
            sold_count: Number(t.sold_count || 0),
          }))
        : [makeEmptyTargetRow()];

    setTargets(mappedTargets);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleAddTargetRow = () => {
    setTargets((prev) => [...prev, makeEmptyTargetRow()]);
  };

  const handleRemoveTargetRow = (localId: string) => {
    setTargets((prev) => (prev.length > 1 ? prev.filter((r) => r.localId !== localId) : prev));
  };

  const handleTargetChange = (localId: string, patch: Partial<EditableTargetRow>) => {
    setTargets((prev) => prev.map((r) => (r.localId === localId ? { ...r, ...patch } : r)));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError("Vui lòng nhập tên chiến dịch khuyến mãi.");
      return;
    }
    if (!applyToSale && !applyToRent && !applyToTailor) {
      setFormError("Vui lòng chọn ít nhất 1 dịch vụ áp dụng (Mua đứt, Cho thuê hoặc May đo).");
      return;
    }
    if (discountValue <= 0 || (discountType === "PERCENT" && discountValue >= 100)) {
      setFormError(
        discountType === "PERCENT"
          ? "Mức giảm phần trăm phải lớn hơn 0 và nhỏ hơn 100."
          : "Số tiền giảm phải lớn hơn 0."
      );
      return;
    }

    const startIso = localInputToUtcIso(startAtLocal);
    const endIso = localInputToUtcIso(endAtLocal);
    if (startIso && endIso && new Date(endIso) <= new Date(startIso)) {
      setFormError("Thời gian kết thúc phải sau thời gian bắt đầu.");
      return;
    }

    const preparedTargets: PromotionTargetInput[] = [];
    if (scopeType === "SPECIFIC") {
      for (const row of targets) {
        if (row.target_type === "PRODUCT" && !row.product_id) {
          setFormError("Vui lòng chọn sản phẩm cho tất cả các dòng mục tiêu Sản phẩm.");
          return;
        }
        if (row.target_type === "CATEGORY" && !row.category_id) {
          setFormError("Vui lòng chọn danh mục cho tất cả các dòng mục tiêu Danh mục.");
          return;
        }
        if (row.use_override) {
          if (
            row.override_discount_value <= 0 ||
            (row.override_discount_type === "PERCENT" && row.override_discount_value >= 100)
          ) {
            setFormError("Giá trị override riêng trên dòng target không hợp lệ.");
            return;
          }
        }
        const quotaNum = row.quota_limit.trim() ? Number(row.quota_limit) : null;
        if (quotaNum !== null && (!Number.isInteger(quotaNum) || quotaNum < 1)) {
          setFormError("Giới hạn suất (quota) phải là số nguyên >= 1.");
          return;
        }
        preparedTargets.push({
          target_type: row.target_type,
          product_id: row.target_type === "PRODUCT" ? Number(row.product_id) : null,
          category_id: row.target_type === "CATEGORY" ? Number(row.category_id) : null,
          include_child_categories:
            row.target_type === "CATEGORY" ? row.include_child_categories : true,
          override_discount_type: row.use_override ? row.override_discount_type : null,
          override_discount_value: row.use_override ? Number(row.override_discount_value) : null,
          override_max_discount_amount:
            row.use_override &&
            row.override_discount_type === "PERCENT" &&
            row.override_max_discount_amount.trim()
              ? Number(row.override_max_discount_amount)
              : null,
          quota_limit: quotaNum,
        });
      }
      if (preparedTargets.length === 0) {
        setFormError("Phạm vi SPECIFIC yêu cầu ít nhất 1 sản phẩm hoặc danh mục.");
        return;
      }
    }

    const payload: PromotionCreatePayload = {
      name: name.trim(),
      code: code.trim() || null,
      description: description.trim() || null,
      promo_type: promoType,
      scope_type: scopeType,
      apply_to_sale: applyToSale,
      apply_to_rent: applyToRent,
      apply_to_tailor: applyToTailor,
      discount_type: discountType,
      discount_value: Number(discountValue),
      max_discount_amount:
        discountType === "PERCENT" && maxDiscountAmount.trim()
          ? Number(maxDiscountAmount)
          : null,
      start_at: startIso,
      end_at: endIso,
      priority: Number(priority) || 0,
      is_active: isActive,
      targets: scopeType === "SPECIFIC" ? preparedTargets : [],
    };

    setIsSubmitting(true);
    try {
      if (editingPromo) {
        await promotionService.updatePromotion(editingPromo.id, payload);
        showToast(`Đã cập nhật chiến dịch "${payload.name}".`);
      } else {
        await promotionService.createPromotion(payload);
        showToast(`Đã tạo mới chiến dịch "${payload.name}".`);
      }
      setIsModalOpen(false);
      await fetchPromotions();
    } catch (err) {
      setFormError(getErrorMessage(err, "Không thể lưu chiến dịch khuyến mãi."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggle = async (promo: Promotion) => {
    setBusyId(promo.id);
    try {
      const updated = await promotionService.togglePromotion(promo.id);
      setPromotions((prev) => prev.map((p) => (p.id === promo.id ? updated : p)));
      showToast(
        updated.is_active
          ? `Đã bật chiến dịch "${updated.name}".`
          : `Đã tạm tắt chiến dịch "${updated.name}".`
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể thay đổi trạng thái chiến dịch."));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (promo: Promotion) => {
    if (!isAdmin) return;
    if (!window.confirm(`Xóa vĩnh viễn chiến dịch "${promo.name}"? Các đơn hàng cũ vẫn giữ nguyên lịch sử giá.`)) {
      return;
    }
    setBusyId(promo.id);
    try {
      await promotionService.deletePromotion(promo.id);
      setPromotions((prev) => prev.filter((p) => p.id !== promo.id));
      showToast(`Đã xóa chiến dịch "${promo.name}".`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Không thể xóa chiến dịch."));
    } finally {
      setBusyId(null);
    }
  };

  const handlePreviewPrice = async () => {
    if (!previewProductId) return;
    setIsPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await promotionService.previewProductPricing(Number(previewProductId));
      setPreviewResult(res);
    } catch (err) {
      setPreviewError(getErrorMessage(err, "Không thể kiểm tra giá sản phẩm."));
      setPreviewResult(null);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const stats = useMemo(() => {
    return {
      total: promotions.length,
      active: promotions.filter((p) => p.runtime_status === "ACTIVE").length,
      upcoming: promotions.filter((p) => p.runtime_status === "UPCOMING").length,
      flashSales: promotions.filter((p) => p.promo_type === "FLASH_SALE").length,
    };
  }, [promotions]);

  if (!isAuthLoading && (!isAuthenticated || !isStaffOrAdmin)) {
    return (
      <main className="container mx-auto px-4 py-12">
        <div className="bg-white rounded-3xl p-8 border border-rose-200 text-center max-w-md mx-auto space-y-3">
          <span className="text-3xl block">🔐</span>
          <h2 className="font-bold text-stone-900">Không đủ quyền truy cập</h2>
          <p className="text-xs text-stone-500">
            Trang quản lý khuyến mãi chỉ dành cho Nhân viên và Quản trị viên.
          </p>
          <Link
            href="/login"
            className="inline-block px-5 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold"
          >
            Đăng nhập
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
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
            <span className="text-amber-900 font-bold">Khuyến Mãi &amp; Giảm Giá</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
            Chiến Dịch Khuyến Mãi &amp; Flash Sale
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Quản lý giảm giá tập trung cho cả Bán đứt, Cho thuê theo ngày và May đo theo khoảng thời gian &amp; giới hạn suất.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Link
            href="/dashboard_control/settings#freeship"
            className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold shadow-2xs"
          >
            🚚 Cấu hình Freeship
          </Link>
          <Link
            href="/dashboard_control/vouchers"
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-2xs"
          >
            🎟️ Mã Voucher
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            <span>+</span>
            <span>Tạo Chiến Dịch Mới</span>
          </button>
        </div>
      </div>

      {toastMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          ✓ {toastMessage}
        </div>
      )}
      {errorMessage && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          ⚠️ {errorMessage}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-2xs">
          <span className="text-[11px] font-semibold text-stone-500">Tổng chiến dịch</span>
          <p className="text-2xl font-black text-stone-900 mt-1">{stats.total}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-emerald-700">Đang diễn ra</span>
          <p className="text-2xl font-black text-emerald-800 mt-1">{stats.active}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-sky-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-sky-700">Sắp diễn ra</span>
          <p className="text-2xl font-black text-sky-800 mt-1">{stats.upcoming}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-rose-200 shadow-2xs">
          <span className="text-[11px] font-semibold text-rose-700">Flash Sale</span>
          <p className="text-2xl font-black text-rose-700 mt-1">{stats.flashSales}</p>
        </div>
      </div>

      {/* Bộ lọc + Kiểm tra nhanh giá sản phẩm */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 bg-white rounded-2xl p-4 border border-stone-200 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên chiến dịch..."
            className="flex-1 px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 text-xs focus:outline-none focus:ring-2 focus:ring-amber-700"
          />
          <select
            value={promoTypeFilter}
            onChange={(e) => setPromoTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 text-xs font-medium"
          >
            <option value="ALL">Tất cả loại chiến dịch</option>
            <option value="PRODUCT_DISCOUNT">🏷️ Theo sản phẩm</option>
            <option value="CATEGORY_DISCOUNT">🗂️ Theo danh mục</option>
            <option value="HOLIDAY">🎉 Ngày lễ</option>
            <option value="FLASH_SALE">⚡ Flash Sale</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 text-xs font-medium"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang diễn ra</option>
            <option value="UPCOMING">Sắp diễn ra</option>
            <option value="EXPIRED">Đã hết hạn</option>
            <option value="INACTIVE">Đang tắt</option>
          </select>
        </div>

        {/* Preview Price Widget */}
        <div className="xl:col-span-4 bg-amber-50/70 rounded-2xl p-4 border border-amber-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-950">🔍 Kiểm tra nhanh giá áp dụng</span>
          </div>
          <div className="flex gap-2">
            <select
              value={previewProductId}
              onChange={(e) => setPreviewProductId(e.target.value ? Number(e.target.value) : "")}
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white text-xs"
            >
              <option value="">Chọn sản phẩm...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  #{p.id} - {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!previewProductId || isPreviewLoading}
              onClick={handlePreviewPrice}
              className="px-3 py-1.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
            >
              {isPreviewLoading ? "..." : "Kiểm tra"}
            </button>
          </div>
          {previewError && <p className="text-[11px] text-rose-700">{previewError}</p>}
          {previewResult && (
            <div className="bg-white rounded-xl p-2.5 border border-amber-200 text-[11px] space-y-1">
              <div className="font-bold text-stone-900 truncate">{previewResult.product_name}</div>
              {(
                [
                  { label: "Mua đứt", info: previewResult.sale_pricing },
                  { label: "Thuê/ngày", info: previewResult.rental_pricing },
                  { label: "May đo", info: previewResult.tailor_pricing },
                ] as const
              ).map(({ label, info }) => (
                <div key={label} className="flex items-center justify-between gap-2">
                  <span className="text-stone-500">{label}:</span>
                  {info.original_price > 0 ? (
                    <span className="font-semibold text-stone-900">
                      {info.is_on_sale ? (
                        <>
                          <span className="line-through text-stone-400 mr-1">
                            {formatCurrency(info.original_price)}
                          </span>
                          <span className="text-rose-700 font-bold">
                            {formatCurrency(info.final_price)}
                          </span>{" "}
                          <span className="text-emerald-700">({info.promotion_name})</span>
                        </>
                      ) : (
                        formatCurrency(info.final_price)
                      )}
                    </span>
                  ) : (
                    <span className="text-stone-400">Không áp dụng</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bảng danh sách chiến dịch */}
      <div className="bg-white rounded-3xl border border-stone-200 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="py-16 text-center text-xs text-stone-500">
            <div className="w-7 h-7 rounded-full border-2 border-amber-700 border-t-transparent animate-spin mx-auto mb-2" />
            Đang tải danh sách chiến dịch khuyến mãi...
          </div>
        ) : promotions.length === 0 ? (
          <div className="py-14 text-center space-y-3 px-4">
            <span className="text-4xl block">🏷️</span>
            <p className="text-sm font-bold text-stone-800">Chưa có chiến dịch khuyến mãi nào</p>
            <p className="text-xs text-stone-500 max-w-md mx-auto">
              Tạo chiến dịch giảm giá theo sản phẩm, danh mục, ngày lễ hoặc Flash Sale để tự động áp dụng trên toàn hệ thống.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-xl bg-amber-700 text-white text-xs font-bold cursor-pointer"
            >
              + Tạo chiến dịch đầu tiên
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase text-[10px] tracking-wider">
                  <th className="py-3.5 px-4">Chiến dịch</th>
                  <th className="py-3.5 px-3">Loại &amp; Trạng thái</th>
                  <th className="py-3.5 px-3">Mức giảm</th>
                  <th className="py-3.5 px-3">Dịch vụ &amp; Phạm vi</th>
                  <th className="py-3.5 px-3">Thời gian (UTC→Local)</th>
                  <th className="py-3.5 px-3 text-center">Ưu tiên</th>
                  <th className="py-3.5 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {promotions.map((promo) => {
                  const typeMeta = PROMO_TYPE_META[promo.promo_type] || {
                    label: promo.promo_type,
                    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
                    icon: "🏷️",
                  };
                  const stMeta = RUNTIME_STATUS_META[promo.runtime_status] || RUNTIME_STATUS_META.ACTIVE;
                  const isBusy = busyId === promo.id;

                  return (
                    <tr key={promo.id} className="hover:bg-stone-50/70 transition-colors">
                      <td className="py-3.5 px-4 max-w-[260px]">
                        <div className="font-bold text-stone-900 text-sm">{promo.name}</div>
                        {promo.code && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 font-mono text-[10px]">
                            {promo.code}
                          </span>
                        )}
                        {promo.description && (
                          <p className="text-[11px] text-stone-500 line-clamp-1 mt-0.5">
                            {promo.description}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-3 space-y-1.5">
                        <div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${typeMeta.badgeClass}`}
                          >
                            <span>{typeMeta.icon}</span>
                            <span>{typeMeta.label}</span>
                          </span>
                        </div>
                        <div>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-bold ${stMeta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${stMeta.dotClass}`} />
                            <span>{stMeta.label}</span>
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 font-bold text-rose-700">
                        {promo.discount_type === "PERCENT"
                          ? `-${promo.discount_value}%`
                          : `-${formatCurrency(promo.discount_value)}`}
                        {promo.discount_type === "PERCENT" && promo.max_discount_amount ? (
                          <span className="block text-[10px] font-normal text-stone-500">
                            Tối đa {formatCurrency(promo.max_discount_amount)}
                          </span>
                        ) : null}
                      </td>

                      <td className="py-3.5 px-3 space-y-1">
                        <div className="flex flex-wrap gap-1">
                          {promo.apply_to_sale && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-semibold">
                              Mua đứt
                            </span>
                          )}
                          {promo.apply_to_rent && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                              Thuê
                            </span>
                          )}
                          {promo.apply_to_tailor && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-semibold">
                              May đo
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-600">
                          {promo.scope_type === "ALL_PRODUCTS" ? (
                            <span className="font-semibold text-amber-900">Toàn bộ sản phẩm</span>
                          ) : (
                            <span>
                              {promo.targets.length} đối tượng (
                              {promo.targets
                                .slice(0, 2)
                                .map((t) => t.product_name || t.category_name || `#${t.id}`)
                                .join(", ")}
                              {promo.targets.length > 2 ? "..." : ""})
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-[11px] text-stone-600 whitespace-nowrap">
                        {!promo.start_at && !promo.end_at ? (
                          <span className="text-stone-500 italic">Vô thời hạn</span>
                        ) : (
                          <>
                            <div>Từ: {formatDateTimeDisplay(promo.start_at)}</div>
                            <div>Đến: {formatDateTimeDisplay(promo.end_at)}</div>
                          </>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-center font-mono font-bold text-stone-800">
                        {promo.priority}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggle(promo)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                            promo.is_active
                              ? "border-stone-300 bg-white hover:bg-stone-100 text-stone-700"
                              : "border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {promo.is_active ? "Tắt" : "Bật"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditModal(promo)}
                          className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Sửa
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(promo)}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Xóa
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tạo / Sửa Chiến Dịch */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-stone-200 space-y-5">
            <div className="flex items-start justify-between border-b border-stone-100 pb-3">
              <div>
                <h2 className="text-lg sm:text-xl font-serif font-black text-stone-900">
                  {editingPromo ? `Chỉnh Sửa: ${editingPromo.name}` : "Tạo Chiến Dịch Khuyến Mãi"}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Cấu hình mức giảm, dịch vụ áp dụng, thời gian và đối tượng sản phẩm / danh mục.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                ⚠️ {formError}
              </div>
            )}

            <form onSubmit={handleSubmitForm} className="space-y-5 text-xs">
              {/* Khối 1: Thông tin chung */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-6">
                  <label className="block font-bold text-stone-700 mb-1">
                    Tên chiến dịch <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Ưu đãi Lễ Hội Gầu Tào"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 focus:outline-none focus:ring-2 focus:ring-amber-700"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-stone-700 mb-1">Loại chiến dịch</label>
                  <select
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as PromoType)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-stone-50"
                  >
                    <option value="PRODUCT_DISCOUNT">Theo sản phẩm</option>
                    <option value="CATEGORY_DISCOUNT">Theo danh mục</option>
                    <option value="HOLIDAY">Ngày lễ / Theo mùa</option>
                    <option value="FLASH_SALE">Flash Sale</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-stone-700 mb-1">Mã định danh (tùy chọn)</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="GAUTAO-2026"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 font-mono"
                  />
                </div>

                <div className="sm:col-span-12">
                  <label className="block font-bold text-stone-700 mb-1">Mô tả / Thông điệp hiển thị</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Giảm giá đặc biệt dịp lễ hội..."
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 resize-none"
                  />
                </div>
              </div>

              {/* Khối 2: Dịch vụ & Thời gian */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-stone-50 p-4 rounded-2xl border border-stone-200">
                <div className="space-y-2">
                  <span className="block font-bold text-stone-800">
                    Dịch vụ áp dụng <span className="text-rose-600">*</span>
                  </span>
                  <div className="flex flex-wrap gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-stone-700">
                      <input
                        type="checkbox"
                        checked={applyToSale}
                        onChange={(e) => setApplyToSale(e.target.checked)}
                        className="accent-amber-700"
                      />
                      <span>Mua đứt (BUY)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-stone-700">
                      <input
                        type="checkbox"
                        checked={applyToRent}
                        onChange={(e) => setApplyToRent(e.target.checked)}
                        className="accent-emerald-700"
                      />
                      <span>Cho thuê (RENT)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-stone-700">
                      <input
                        type="checkbox"
                        checked={applyToTailor}
                        onChange={(e) => setApplyToTailor(e.target.checked)}
                        className="accent-indigo-700"
                      />
                      <span>May đo (TAILOR)</span>
                    </label>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Tiền cọc thuê đồ không tự động giảm theo khuyến mãi.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">Bắt đầu (để trống = ngay)</label>
                    <input
                      type="datetime-local"
                      value={startAtLocal}
                      onChange={(e) => setStartAtLocal(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-stone-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">Kết thúc (để trống = vô hạn)</label>
                    <input
                      type="datetime-local"
                      value={endAtLocal}
                      onChange={(e) => setEndAtLocal(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl border border-stone-300 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Khối 3: Mức giảm mặc định & Priority */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 bg-amber-50/50 p-4 rounded-2xl border border-amber-200/80">
                <div className="sm:col-span-3">
                  <label className="block font-bold text-stone-700 mb-1">Kiểu giảm mặc định</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white"
                  >
                    <option value="PERCENT">Phần trăm (%)</option>
                    <option value="FIXED_AMOUNT">Số tiền cố định (VNĐ)</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-stone-700 mb-1">
                    Giá trị giảm {discountType === "PERCENT" ? "(%)" : "(VNĐ)"}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={discountType === "PERCENT" ? 99 : undefined}
                    step={discountType === "PERCENT" ? 1 : 5000}
                    required
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white font-bold"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-stone-700 mb-1">Trần giảm tối đa (VNĐ)</label>
                  <input
                    type="number"
                    min={1000}
                    step={5000}
                    disabled={discountType !== "PERCENT"}
                    value={discountType === "PERCENT" ? maxDiscountAmount : ""}
                    onChange={(e) => setMaxDiscountAmount(e.target.value)}
                    placeholder={discountType === "PERCENT" ? "Không giới hạn" : "Chỉ dùng cho %"}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white disabled:bg-stone-100"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-stone-700 mb-1">Độ ưu tiên (Priority)</label>
                  <input
                    type="number"
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white font-mono"
                  />
                </div>
              </div>

              {/* Khối 4: Phạm vi đối tượng */}
              <div className="space-y-3 border border-stone-200 rounded-2xl p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-bold text-stone-900">Phạm vi áp dụng</span>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="radio"
                        name="scopeType"
                        checked={scopeType === "ALL_PRODUCTS"}
                        onChange={() => setScopeType("ALL_PRODUCTS")}
                        className="accent-amber-700"
                      />
                      <span>Toàn bộ sản phẩm</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="radio"
                        name="scopeType"
                        checked={scopeType === "SPECIFIC"}
                        onChange={() => setScopeType("SPECIFIC")}
                        className="accent-amber-700"
                      />
                      <span>Chọn Sản phẩm / Danh mục</span>
                    </label>
                  </div>
                </div>

                {scopeType === "SPECIFIC" && (
                  <div className="space-y-3 pt-2">
                    {targets.map((row, index) => (
                      <div
                        key={row.localId}
                        className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold text-stone-500">#{index + 1}</span>
                          <select
                            value={row.target_type}
                            onChange={(e) =>
                              handleTargetChange(row.localId, {
                                target_type: e.target.value as "PRODUCT" | "CATEGORY",
                                product_id: "",
                                category_id: "",
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-semibold"
                          >
                            <option value="PRODUCT">Sản phẩm cụ thể</option>
                            <option value="CATEGORY">Danh mục</option>
                          </select>

                          {row.target_type === "PRODUCT" ? (
                            <select
                              value={row.product_id}
                              onChange={(e) =>
                                handleTargetChange(row.localId, {
                                  product_id: e.target.value ? Number(e.target.value) : "",
                                })
                              }
                              className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white"
                            >
                              <option value="">-- Chọn sản phẩm --</option>
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  #{p.id} - {p.name} ({formatCurrency(p.price)})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <select
                              value={row.category_id}
                              onChange={(e) =>
                                handleTargetChange(row.localId, {
                                  category_id: e.target.value ? Number(e.target.value) : "",
                                })
                              }
                              className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white"
                            >
                              <option value="">-- Chọn danh mục --</option>
                              {categories.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          )}

                          <input
                            type="number"
                            min={1}
                            value={row.quota_limit}
                            onChange={(e) =>
                              handleTargetChange(row.localId, { quota_limit: e.target.value })
                            }
                            placeholder="Giới hạn suất"
                            className="w-28 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white"
                            title="Giới hạn số lượng suất khuyến mãi (Flash Sale)"
                          />

                          {row.sold_count > 0 && (
                            <span className="text-[11px] font-mono text-amber-800 font-semibold">
                              Đã dùng: {row.sold_count}
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={targets.length <= 1}
                            onClick={() => handleRemoveTargetRow(row.localId)}
                            className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                          >
                            Xóa
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-[11px]">
                          {row.target_type === "CATEGORY" && (
                            <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700">
                              <input
                                type="checkbox"
                                checked={row.include_child_categories}
                                onChange={(e) =>
                                  handleTargetChange(row.localId, {
                                    include_child_categories: e.target.checked,
                                  })
                                }
                                className="accent-amber-700"
                              />
                              <span>Áp dụng cả danh mục con</span>
                            </label>
                          )}

                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-stone-700">
                            <input
                              type="checkbox"
                              checked={row.use_override}
                              onChange={(e) =>
                                handleTargetChange(row.localId, { use_override: e.target.checked })
                              }
                              className="accent-amber-700"
                            />
                            <span>Override mức giảm riêng cho dòng này</span>
                          </label>
                        </div>

                        {row.use_override && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                            <select
                              value={row.override_discount_type}
                              onChange={(e) =>
                                handleTargetChange(row.localId, {
                                  override_discount_type: e.target.value as DiscountType,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white"
                            >
                              <option value="PERCENT">Phần trăm (%)</option>
                              <option value="FIXED_AMOUNT">Số tiền (VNĐ)</option>
                            </select>
                            <input
                              type="number"
                              min={1}
                              value={row.override_discount_value}
                              onChange={(e) =>
                                handleTargetChange(row.localId, {
                                  override_discount_value: Number(e.target.value),
                                })
                              }
                              placeholder="Giá trị override"
                              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white"
                            />
                            <input
                              type="number"
                              min={1000}
                              disabled={row.override_discount_type !== "PERCENT"}
                              value={
                                row.override_discount_type === "PERCENT"
                                  ? row.override_max_discount_amount
                                  : ""
                              }
                              onChange={(e) =>
                                handleTargetChange(row.localId, {
                                  override_max_discount_amount: e.target.value,
                                })
                              }
                              placeholder="Trần tối đa (VNĐ)"
                              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white disabled:bg-stone-100"
                            />
                          </div>
                        )}
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={handleAddTargetRow}
                      className="px-3 py-1.5 rounded-xl border border-dashed border-amber-400 text-amber-900 hover:bg-amber-50 font-semibold cursor-pointer"
                    >
                      + Thêm sản phẩm / danh mục
                    </button>
                  </div>
                )}
              </div>

              {/* Trạng thái bật/tắt & Nút lưu */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-stone-100">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-stone-800">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="accent-amber-700 w-4 h-4"
                  />
                  <span>Kích hoạt chiến dịch ngay</span>
                </label>

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 font-semibold cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting
                      ? "Đang lưu..."
                      : editingPromo
                        ? "Lưu Thay Đổi"
                        : "Tạo Chiến Dịch"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
