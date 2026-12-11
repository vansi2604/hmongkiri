"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DEFAULT_SEARCH_SUGGESTIONS } from "@/config/site-settings";
import { useSettings } from "@/contexts/settings-context";
import { siteSettingsService } from "@/services/site-settings.service";
import {
  getSettingsErrorMessage,
  type SettingsNotice,
} from "@/hooks/use-site-settings-form";
import { SearchSuggestionsSection } from "./SearchSuggestionsSection";

function areListsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => item === b[idx]);
}

export function StaffSearchSuggestionsView() {
  const router = useRouter();
  const { settings, applyLocalSettings } = useSettings();

  const [savedShow, setSavedShow] = useState(true);
  const [draftShow, setDraftShow] = useState(true);
  const [savedList, setSavedList] = useState<string[]>([...DEFAULT_SEARCH_SUGGESTIONS]);
  const [draftList, setDraftList] = useState<string[]>([...DEFAULT_SEARCH_SUGGESTIONS]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState<SettingsNotice | null>(null);

  const loadSuggestions = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await siteSettingsService.getSearchSuggestions();
      setSavedShow(data.show_search_suggestions);
      setDraftShow(data.show_search_suggestions);
      setSavedList(data.suggestions);
      setDraftList(data.suggestions);
      setUpdatedAt(data.updated_at);
    } catch (error) {
      setNotice({ type: "error", text: getSettingsErrorMessage(error) });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    const initLoad = async () => {
      await Promise.resolve();
      if (!ignore) {
        await loadSuggestions();
      }
    };

    void initLoad();
    return () => {
      ignore = true;
    };
  }, [loadSuggestions]);

  const isShowChanged = draftShow !== savedShow;
  const isListChanged = useMemo(
    () => !areListsEqual(draftList, savedList),
    [draftList, savedList]
  );
  const hasUnsavedChanges = isShowChanged || isListChanged;

  const handleSave = async () => {
    setIsSaving(true);
    setNotice(null);
    try {
      const updated = await siteSettingsService.updateSearchSuggestions({
        show_search_suggestions: draftShow,
        suggestions: draftList,
      });
      setSavedShow(updated.show_search_suggestions);
      setDraftShow(updated.show_search_suggestions);
      setSavedList(updated.suggestions);
      setDraftList(updated.suggestions);
      setUpdatedAt(updated.updated_at);

      applyLocalSettings({
        ...settings,
        showSearchSuggestions: updated.show_search_suggestions,
        searchSuggestions: updated.suggestions,
      });
      router.refresh();

      setNotice({
        type: "success",
        text: "Đã lưu và áp dụng từ khóa gợi ý tìm kiếm nhanh ra website!",
      });
    } catch (error) {
      setNotice({ type: "error", text: getSettingsErrorMessage(error) });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-4xl">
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
            <span className="text-amber-900 font-bold">Gợi ý tìm kiếm</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-serif font-black text-stone-900 tracking-tight">
            Quản Lý Gợi Ý Tìm Kiếm Nhanh
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Tài khoản <strong>Nhân viên (ROLE_STAFF)</strong> có thể thêm, sắp xếp hoặc xóa từ khóa gợi ý để khách hàng tìm kiếm nhanh trên trang bán hàng.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-amber-800 text-white text-xs font-bold shadow-xs transition-colors"
          >
            Xem Trang Chủ ↗
          </Link>
          <Link
            href="/dashboard_control"
            className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold shadow-xs transition-colors"
          >
            ← Bảng Điều Khiển
          </Link>
        </div>
      </div>

      <div className="sticky top-18 z-30 bg-white/95 backdrop-blur-sm rounded-2xl p-4 border border-stone-200 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-stone-900 text-amber-400 font-bold">
            ⭐ Quyền Staff
          </span>
          {hasUnsavedChanges ? (
            <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-300 font-bold">
              ● Có thay đổi chưa lưu
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
              ✓ Đã đồng bộ DB
            </span>
          )}
          {updatedAt && (
            <span className="text-[11px] text-stone-400">
              Cập nhật lúc {new Date(updatedAt).toLocaleTimeString("vi-VN")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isLoading || isSaving}
            onClick={() => void loadSuggestions()}
            className="px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 font-semibold cursor-pointer disabled:opacity-50"
          >
            {isLoading ? "Đang tải..." : "↻ Tải lại"}
          </button>
          {hasUnsavedChanges && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setDraftShow(savedShow);
                setDraftList(savedList);
                setNotice({ type: "info", text: "Đã hủy các thay đổi chưa lưu." });
              }}
              className="px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-700 font-semibold cursor-pointer disabled:opacity-50"
            >
              Hủy thay đổi
            </button>
          )}
          <button
            type="button"
            disabled={isSaving || isLoading}
            onClick={() => void handleSave()}
            className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-extrabold shadow-xs cursor-pointer disabled:opacity-60"
          >
            {isSaving ? "Đang lưu..." : "✓ Lưu gợi ý"}
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : notice.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-800"
                : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          {notice.text}
        </div>
      )}

      <SearchSuggestionsSection
        showSearchSuggestions={draftShow}
        suggestions={draftList}
        isShowChanged={isShowChanged}
        isListChanged={isListChanged}
        onToggleShow={setDraftShow}
        onChangeSuggestions={setDraftList}
        onValidationError={(msg) => setNotice({ type: "error", text: msg })}
      />

      <div className="rounded-2xl bg-stone-100 border border-stone-200 px-4 py-3 text-xs text-stone-600">
        ℹ️ Các cấu hình hệ thống nhạy cảm khác (Chế độ bảo trì, Thông tin tài khoản ngân hàng, Logo/Banner, Biến DB tùy chỉnh) chỉ dành cho <strong>Quản trị viên (ROLE_ADMIN)</strong>.
      </div>
    </main>
  );
}
