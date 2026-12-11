"use client";

import { useState } from "react";
import Link from "next/link";
import { ProductCard } from "./ProductCard";
import {
  canBuyProduct,
  canRentProduct,
  canTailorProduct,
} from "@/utils/product.utils";
import type { Product } from "@/types/product";

export interface EcommerceProductGridProps {
  products: Product[];
  title?: string;
  initialCategory?: string;
  searchQuery?: string;
}

const VALID_TABS = [
  "all",
  "FOR_SALE",
  "FOR_RENT",
  "CUSTOM_TAILOR",
  "TRADITIONAL",
  "MODERN",
  "ACCESSORIES",
  "best-seller",
];

function matchesProductCategory(p: Product, targetUpper: string): boolean {
  if (String(p.category || "").toUpperCase() === targetUpper) return true;
  return Boolean(
    p.categories?.some(
      (c) =>
        (c.code || "").toUpperCase() === targetUpper ||
        (c.slug || "").toUpperCase() === targetUpper
    )
  );
}

export function EcommerceProductGrid({
  products,
  title = "GỢI Ý HÔM NAY DÀNH RIÊNG CHO BẠN",
  initialCategory,
  searchQuery,
}: EcommerceProductGridProps) {
  const normalizedInitial = initialCategory?.toUpperCase() === "ALL" ? "all" : initialCategory;
  const defaultTab =
    normalizedInitial && VALID_TABS.includes(normalizedInitial) ? normalizedInitial : "all";
  const [activeTab, setActiveTab] = useState<string>(defaultTab);
  const [displayCount, setDisplayCount] = useState<number>(12);

  const tabs = [
    { id: "all", label: "Tất Cả" },
    { id: "FOR_SALE", label: "🛍️ Bán Sẵn (Mua Đứt)" },
    { id: "FOR_RENT", label: "👘 Cho Thuê & Mua Đứt" },
    { id: "CUSTOM_TAILOR", label: "✂️ May Theo Yêu Cầu" },
    { id: "TRADITIONAL", label: "Truyền Thống H'Mông" },
    { id: "MODERN", label: "Cách Tân Hiện Đại" },
    { id: "ACCESSORIES", label: "Bạc & Phụ Kiện" },
    { id: "best-seller", label: "🔥 Bán Chạy Nhất" },
  ];

  const filtered = products.filter((p) => {
    if (activeTab === "all") return true;
    if (activeTab === "FOR_SALE") return canBuyProduct(p) && !canRentProduct(p);
    if (activeTab === "FOR_RENT") return canRentProduct(p);
    if (activeTab === "CUSTOM_TAILOR") return canTailorProduct(p);
    if (activeTab === "best-seller") return (p.soldCount ?? 0) > 100 || p.badge === "Bán chạy";

    if (activeTab === "TRADITIONAL") {
      return matchesProductCategory(p, "TRADITIONAL") || matchesProductCategory(p, "VAY-DAM");
    }
    if (activeTab === "MODERN") {
      return (
        matchesProductCategory(p, "MODERN") ||
        matchesProductCategory(p, "AO-KHOAC") ||
        matchesProductCategory(p, "AO-SO-MI")
      );
    }
    if (activeTab === "ACCESSORIES") {
      return matchesProductCategory(p, "ACCESSORIES") || matchesProductCategory(p, "PHU-KIEN");
    }

    return matchesProductCategory(p, activeTab.toUpperCase());
  });

  const visibleProducts = filtered.slice(0, displayCount);

  return (
    <section className="py-8 bg-stone-100/40">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Marketplace Section Title with Red underline */}
        <div className="border-b-2 border-amber-800 pb-3 mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-amber-700 animate-ping" />
            <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-stone-900">
              {title}
            </h2>
          </div>
          <span className="text-xs text-stone-500 font-medium hidden sm:inline">
            Dữ liệu đồng bộ trực tiếp từ máy chủ Backend
          </span>
        </div>

        {searchQuery && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-stone-700">
            <span>
              Tìm thấy <strong className="text-amber-900">{filtered.length}</strong> sản phẩm cho từ khóa{" "}
              <strong className="text-stone-900">&ldquo;{searchQuery}&rdquo;</strong>
            </span>
            <Link
              href="/products"
              className="font-semibold text-amber-800 hover:text-amber-950 underline"
            >
              Xóa bộ lọc tìm kiếm
            </Link>
          </div>
        )}

        {/* E-Commerce Sticky Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-4">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setDisplayCount(12);
                }}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "bg-amber-800 text-white shadow-xs"
                    : "bg-white text-stone-700 hover:bg-stone-200/80 border border-stone-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Marketplace Grid (2 cols mobile, 3 tablet, 4-6 desktop) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3 sm:gap-4">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        {visibleProducts.length === 0 && (
          <div className="text-center py-12 text-stone-500 text-sm bg-white rounded-xl border border-stone-200 mt-4">
            {searchQuery
              ? `Không tìm thấy sản phẩm nào khớp với "${searchQuery}".`
              : "Chưa có sản phẩm nào trong danh mục này."}
          </div>
        )}

        {/* Load More Button */}
        {filtered.length > displayCount && (
          <div className="text-center mt-8">
            <button
              type="button"
              onClick={() => setDisplayCount((prev) => prev + 6)}
              className="bg-white hover:bg-stone-50 text-stone-800 font-bold px-8 py-3 rounded-xl border border-stone-300 hover:border-amber-700 shadow-xs text-xs sm:text-sm uppercase tracking-wider transition-colors cursor-pointer"
            >
              Xem Thêm Sản Phẩm Khác ({filtered.length - displayCount})
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export default EcommerceProductGrid;
