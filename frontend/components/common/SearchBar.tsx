"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useProductSearch } from "@/hooks/useProductSearch";
import { useSettings } from "@/contexts/settings-context";
import { DEFAULT_SEARCH_SUGGESTIONS } from "@/config/site-settings";
import { getProductImageUrl, getCategoryLabel } from "@/utils/product.utils";
import { formatVND } from "@/lib/utils";
import type { Product } from "@/types/product";

const RECENT_SEARCHES_KEY = "hmong_recent_searches";
const MAX_RECENT_SEARCHES = 5;

const QUICK_CATEGORIES = [
  { label: "Truyền thống", href: "/products?category=TRADITIONAL", icon: "👘" },
  { label: "Cách tân", href: "/products?category=MODERN", icon: "✨" },
  { label: "Bạc & Khăn", href: "/products?category=ACCESSORIES", icon: "💍" },
  { label: "May đo riêng", href: "/tailors", icon: "✂️" },
];

function readRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string").slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
}

function writeRecentSearches(items: string[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items.slice(0, MAX_RECENT_SEARCHES)));
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, index) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={index}
            className="bg-amber-100 text-amber-950 font-bold rounded-xs px-0.5"
          >
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        )
      )}
    </>
  );
}

export interface SearchBarProps {
  trendingTags?: string[];
  showTrendingBelow?: boolean;
  onNavigate?: () => void;
  className?: string;
}

function SearchBarInner({
  initialQuery,
  trendingTags,
  showTrendingBelow = false,
  onNavigate,
  className = "",
}: SearchBarProps & { initialQuery: string }) {
  const router = useRouter();
  const { settings } = useSettings();
  const effectiveTags = trendingTags ?? settings.searchSuggestions ?? DEFAULT_SEARCH_SUGGESTIONS;
  const shouldShowSuggestions = settings.showSearchSuggestions && effectiveTags.length > 0;
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState(initialQuery);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const { results, isLoading, hasError, isQueryValid } = useProductSearch(query, {
    minLength: 2,
    debounceMs: 300,
    limit: 6,
  });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [
      clean,
      ...readRecentSearches().filter((item) => item.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, MAX_RECENT_SEARCHES);
    writeRecentSearches(next);
    setRecentSearches(next);
  };

  const removeRecentSearch = (term: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = readRecentSearches().filter((item) => item !== term);
    writeRecentSearches(next);
    setRecentSearches(next);
  };

  const clearRecentSearches = () => {
    writeRecentSearches([]);
    setRecentSearches([]);
  };

  const navigateToSearch = (rawTerm: string) => {
    const clean = rawTerm.trim();
    if (!clean) return;
    saveRecentSearch(clean);
    setIsOpen(false);
    setActiveIndex(-1);
    onNavigate?.();
    router.push(`/products?search=${encodeURIComponent(clean)}`);
  };

  const navigateToProduct = (product: Product) => {
    if (query.trim()) {
      saveRecentSearch(query.trim());
    }
    setIsOpen(false);
    setActiveIndex(-1);
    onNavigate?.();
    router.push(`/products/${product.slug || product.id}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateToSearch(query);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (!isOpen || !isQueryValid || results.length === 0) return;

    const totalItems = results.length + 1; // +1 cho nút "Xem tất cả kết quả"

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % totalItems);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? totalItems - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      if (activeIndex < results.length) {
        navigateToProduct(results[activeIndex]);
      } else {
        navigateToSearch(query);
      }
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <form
        onSubmit={handleSubmit}
        role="search"
        className="flex items-center rounded-xl border-2 border-stone-800 hover:border-amber-700 focus-within:border-amber-700 bg-stone-50 transition-colors"
      >
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => {
            setRecentSearches(readRecentSearches());
            setIsOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(-1);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Tìm áo khoác thổ cẩm, váy batik sáp ong, may đo riêng..."
          role="combobox"
          aria-label="Tìm kiếm sản phẩm"
          aria-expanded={isOpen}
          aria-controls={isOpen ? "search-suggestions-popup" : undefined}
          aria-autocomplete="list"
          className="w-full px-4 py-2.5 text-xs sm:text-sm bg-transparent text-stone-900 placeholder-stone-400 focus:outline-none rounded-l-xl"
        />

        {query.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveIndex(-1);
              setIsOpen(true);
              inputRef.current?.focus();
            }}
            aria-label="Xóa từ khóa tìm kiếm"
            className="px-2.5 py-1.5 text-stone-400 hover:text-stone-700 text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            ✕
          </button>
        )}

        <button
          type="submit"
          className="bg-stone-900 hover:bg-amber-800 text-white px-4 sm:px-5 py-2.5 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer rounded-r-[10px] shrink-0"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <span className="hidden md:inline">Tìm Kiếm</span>
        </button>
      </form>

      {/* Dropdown Gợi Ý Tìm Kiếm */}
      {isOpen && (
        <div
          id="search-suggestions-popup"
          className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl border border-stone-200 shadow-2xl z-50 overflow-hidden"
        >
          {!isQueryValid ? (
            <div className="p-4 space-y-4">
              {/* Lịch sử tìm kiếm gần đây */}
              {recentSearches.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-stone-400">
                      Tìm kiếm gần đây
                    </span>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="text-stone-400 hover:text-rose-600 font-medium cursor-pointer"
                    >
                      Xóa tất cả
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <div
                        key={term}
                        className="inline-flex items-center gap-1 rounded-full bg-stone-100 hover:bg-amber-50 border border-stone-200 hover:border-amber-300 px-3 py-1 text-xs text-stone-700 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => navigateToSearch(term)}
                          className="hover:text-amber-900 font-medium cursor-pointer"
                        >
                          🕒 {term}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => removeRecentSearch(term, e)}
                          aria-label={`Xóa ${term}`}
                          className="text-stone-400 hover:text-rose-600 ml-1 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Từ khóa nổi bật */}
              {shouldShowSuggestions && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                    Từ khóa nổi bật
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {effectiveTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => navigateToSearch(tag)}
                        className="rounded-full bg-amber-50/70 hover:bg-amber-100 border border-amber-200/80 px-3 py-1 text-xs font-medium text-amber-900 transition-colors cursor-pointer"
                      >
                        🔥 {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Lối tắt danh mục */}
              <div className="pt-2 border-t border-stone-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {QUICK_CATEGORIES.map((cat) => (
                  <Link
                    key={cat.href}
                    href={cat.href}
                    onClick={() => {
                      setIsOpen(false);
                      onNavigate?.();
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 transition-colors"
                  >
                    <span>{cat.icon}</span>
                    <span className="truncate">{cat.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : isLoading ? (
            /* Trạng thái đang tải */
            <div className="p-3 space-y-2.5">
              {[1, 2, 3].map((item) => (
                <div key={item} className="flex items-center gap-3 p-2 animate-pulse">
                  <div className="w-11 h-11 rounded-lg bg-stone-200 shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 bg-stone-200 rounded w-3/5" />
                    <div className="h-3 bg-stone-100 rounded w-2/5" />
                  </div>
                  <div className="h-4 bg-stone-200 rounded w-16" />
                </div>
              ))}
            </div>
          ) : hasError ? (
            /* Lỗi mạng fallback */
            <div className="p-4 text-center space-y-2">
              <p className="text-xs text-stone-500">
                Không thể tải gợi ý nhanh lúc này.
              </p>
              <button
                type="button"
                onClick={() => navigateToSearch(query)}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-stone-900 hover:bg-amber-800 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Tìm kiếm &ldquo;{query.trim()}&rdquo; →
              </button>
            </div>
          ) : results.length === 0 ? (
            /* Không tìm thấy kết quả */
            <div className="p-5 text-center space-y-3">
              <p className="text-xs sm:text-sm text-stone-600">
                Không có sản phẩm nào khớp với{" "}
                <strong className="text-stone-900">&ldquo;{query.trim()}&rdquo;</strong>
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Link
                  href="/tailors"
                  onClick={() => {
                    setIsOpen(false);
                    onNavigate?.();
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold text-amber-900 transition-colors"
                >
                  ✂️ Đặt may đo theo yêu cầu
                </Link>
                <button
                  type="button"
                  onClick={() => navigateToSearch(query)}
                  className="px-3.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700 transition-colors cursor-pointer"
                >
                  Xem toàn bộ cửa hàng →
                </button>
              </div>
            </div>
          ) : (
            /* Danh sách gợi ý sản phẩm */
            <div role="listbox">
              <div className="px-4 py-2 bg-stone-50 border-b border-stone-100 flex items-center justify-between text-[11px] text-stone-500">
                <span className="font-bold uppercase tracking-wider">
                  Sản phẩm gợi ý
                </span>
                <span>{results.length} kết quả phù hợp</span>
              </div>

              <div className="divide-y divide-stone-100 max-h-80 overflow-y-auto">
                {results.map((product, index) => {
                  const isHighlighted = index === activeIndex;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => navigateToProduct(product)}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                        isHighlighted ? "bg-amber-50" : "hover:bg-stone-50"
                      }`}
                    >
                      <div className="w-11 h-11 rounded-lg overflow-hidden bg-stone-100 border border-stone-200 shrink-0">
                        <Image
                          src={getProductImageUrl(product)}
                          alt={product.name}
                          width={44}
                          height={44}
                          unoptimized
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-stone-900 truncate">
                          <HighlightedText text={product.name} query={query} />
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-stone-500 mt-0.5">
                          <span className="truncate">{getCategoryLabel(product.category)}</span>
                          {product.stock <= 0 && (
                            <span className="text-rose-600 font-semibold shrink-0">
                              • Tạm hết
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-xs sm:text-sm font-bold text-amber-900">
                          {formatVND(product.price)}
                        </p>
                        {product.rental_price_per_day > 0 && (
                          <p className="text-[10px] text-stone-500">
                            Thuê {formatVND(product.rental_price_per_day)}/ngày
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onMouseEnter={() => setActiveIndex(results.length)}
                onClick={() => navigateToSearch(query)}
                className={`w-full px-4 py-2.5 text-center text-xs font-bold border-t border-stone-100 transition-colors cursor-pointer ${
                  activeIndex === results.length
                    ? "bg-amber-100 text-amber-950"
                    : "bg-stone-50 hover:bg-amber-50 text-amber-900"
                }`}
              >
                Xem tất cả kết quả cho &ldquo;{query.trim()}&rdquo; →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Trending Tags bên dưới thanh tìm kiếm (Desktop) */}
      {showTrendingBelow && shouldShowSuggestions && (
        <div className="flex items-center gap-2 mt-1.5 overflow-x-auto no-scrollbar text-[11px] text-stone-500">
          <span className="text-stone-400 font-medium">Gợi ý:</span>
          {effectiveTags.map((tag) => (
            <Link
              key={tag}
              href={`/products?search=${encodeURIComponent(tag)}`}
              className="hover:text-amber-800 whitespace-nowrap transition-colors"
            >
              {tag}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function SearchBarWithUrlSync(props: SearchBarProps) {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("search") || "";
  return <SearchBarInner key={urlSearch} initialQuery={urlSearch} {...props} />;
}

export function SearchBar(props: SearchBarProps) {
  return (
    <Suspense
      fallback={
        <div className={`w-full ${props.className || ""}`}>
          <div className="h-10.5 rounded-xl border-2 border-stone-200 bg-stone-50 animate-pulse" />
        </div>
      }
    >
      <SearchBarWithUrlSync {...props} />
    </Suspense>
  );
}

export default SearchBar;
