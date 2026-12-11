"use client";

import React, { useState } from "react";
import { DEFAULT_SEARCH_SUGGESTIONS } from "@/config/site-settings";

const MAX_SUGGESTIONS = 20;
const MAX_SUGGESTION_LENGTH = 60;

interface SearchSuggestionsSectionProps {
  showSearchSuggestions: boolean;
  suggestions: string[];
  isShowChanged?: boolean;
  isListChanged?: boolean;
  onToggleShow: (nextValue: boolean) => void;
  onChangeSuggestions: (nextList: string[]) => void;
  onValidationError?: (message: string) => void;
}

export function SearchSuggestionsSection({
  showSearchSuggestions,
  suggestions,
  isShowChanged = false,
  isListChanged = false,
  onToggleShow,
  onChangeSuggestions,
  onValidationError,
}: SearchSuggestionsSectionProps) {
  const [inputValue, setInputValue] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const reportError = (msg: string) => {
    setLocalError(msg);
    onValidationError?.(msg);
  };

  const handleAddKeyword = () => {
    const cleaned = inputValue.trim();
    if (!cleaned) {
      reportError("Vui lòng nhập từ khóa gợi ý trước khi thêm.");
      return;
    }
    if (cleaned.length > MAX_SUGGESTION_LENGTH) {
      reportError(`Từ khóa không được vượt quá ${MAX_SUGGESTION_LENGTH} ký tự.`);
      return;
    }
    if (suggestions.length >= MAX_SUGGESTIONS) {
      reportError(`Chỉ lưu tối đa ${MAX_SUGGESTIONS} từ khóa gợi ý.`);
      return;
    }
    const exists = suggestions.some(
      (item) => item.toLowerCase() === cleaned.toLowerCase()
    );
    if (exists) {
      reportError(`Từ khóa "${cleaned}" đã có trong danh sách gợi ý.`);
      return;
    }

    setLocalError(null);
    onChangeSuggestions([...suggestions, cleaned]);
    setInputValue("");
  };

  const handleRemoveKeyword = (index: number) => {
    setLocalError(null);
    onChangeSuggestions(suggestions.filter((_, idx) => idx !== index));
  };

  const handleMoveKeyword = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= suggestions.length) return;
    const next = [...suggestions];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    onChangeSuggestions(next);
  };

  const handleResetDefaults = () => {
    setLocalError(null);
    onChangeSuggestions([...DEFAULT_SEARCH_SUGGESTIONS]);
  };

  const isDirty = isShowChanged || isListChanged;

  return (
    <section className="space-y-3 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-serif font-black text-stone-900">
              Gợi Ý Tìm Kiếm Nhanh (Search Suggestions)
            </h2>
            <code className="bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded font-mono text-[10px]">
              searchSuggestions
            </code>
            <code className="bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded font-mono text-[10px]">
              showSearchSuggestions
            </code>
            {isDirty && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                Chưa áp dụng
              </span>
            )}
          </div>
          <p className="text-xs text-stone-500">
            Staff &amp; Admin có thể thêm tay danh sách từ khóa gợi ý hiển thị dưới thanh tìm kiếm và mục Từ khóa nổi bật
          </p>
        </div>
        <span className="text-[11px] font-bold text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full">
          {suggestions.length}/{MAX_SUGGESTIONS} từ khóa
        </span>
      </div>

      <div
        className={`bg-white rounded-3xl p-5 sm:p-6 border shadow-xs space-y-4 text-xs ${
          isDirty ? "border-amber-400 ring-2 ring-amber-100" : "border-stone-200"
        }`}
      >
        {/* Công tắc bật/tắt hiển thị gợi ý */}
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-stone-100">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-stone-900">
                Hiển thị gợi ý tìm kiếm cho khách hàng
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  showSearchSuggestions
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-stone-100 text-stone-500 border-stone-200"
                }`}
              >
                {showSearchSuggestions ? "● Đang hiện" : "○ Đang ẩn"}
              </span>
            </div>
            <p className="text-[11px] text-stone-500">
              Hiển thị dòng &ldquo;Gợi ý:&rdquo; dưới ô tìm kiếm trên Navbar và mục Từ khóa nổi bật khi bấm vào thanh tìm kiếm.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={showSearchSuggestions}
            aria-label="Bật tắt gợi ý tìm kiếm nhanh"
            onClick={() => onToggleShow(!showSearchSuggestions)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              showSearchSuggestions ? "bg-amber-600" : "bg-stone-300"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                showSearchSuggestions ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Form thêm từ khóa thủ công */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={inputValue}
              maxLength={MAX_SUGGESTION_LENGTH}
              onChange={(e) => {
                setInputValue(e.target.value);
                if (localError) setLocalError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddKeyword();
                }
              }}
              placeholder="Nhập từ khóa mới (vd: Váy xòe Hmong, Áo chàm nam...)"
              className="flex-1 px-3 py-2 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddKeyword}
                className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-amber-800 text-white font-bold cursor-pointer transition-colors whitespace-nowrap"
              >
                + Thêm gợi ý
              </button>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600 font-semibold cursor-pointer transition-colors whitespace-nowrap"
              >
                ↺ Mặc định
              </button>
            </div>
          </div>

          {localError && (
            <p className="text-[11px] font-semibold text-rose-600">{localError}</p>
          )}
        </div>

        {/* Danh sách các thẻ gợi ý hiện tại */}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-stone-500">
            Danh sách từ khóa đang cấu hình (bấm ← / → để sắp xếp thứ tự ưu tiên):
          </p>

          {suggestions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 px-4 py-5 text-center text-stone-500">
              Chưa có từ khóa nào. Hãy thêm từ khóa ở ô phía trên hoặc bấm ↺ Mặc định.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {suggestions.map((tag, index) => (
                <div
                  key={`${tag}-${index}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-950"
                >
                  <span className="text-[10px] text-amber-700/80 font-mono">
                    {index + 1}.
                  </span>
                  <span>{tag}</span>
                  <div className="inline-flex items-center gap-0.5 ml-1 border-l border-amber-200/80 pl-1.5">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveKeyword(index, -1)}
                      aria-label={`Di chuyển ${tag} sang trái`}
                      className="px-1 text-stone-500 hover:text-stone-900 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      disabled={index === suggestions.length - 1}
                      onClick={() => handleMoveKeyword(index, 1)}
                      aria-label={`Di chuyển ${tag} sang phải`}
                      className="px-1 text-stone-500 hover:text-stone-900 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                    >
                      →
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveKeyword(index)}
                      aria-label={`Xóa ${tag}`}
                      className="px-1 text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Xem trước hiển thị trên thanh tìm kiếm */}
        <div className="rounded-2xl bg-stone-50 border border-stone-200/80 px-4 py-3 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
            Xem trước dưới thanh tìm kiếm khách hàng
          </p>
          {showSearchSuggestions && suggestions.length > 0 ? (
            <div className="flex items-center gap-2.5 overflow-x-auto text-[11px] text-stone-500">
              <span className="text-stone-400 font-medium shrink-0">Gợi ý:</span>
              {suggestions.map((tag) => (
                <span key={tag} className="whitespace-nowrap text-stone-700 font-medium">
                  {tag}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-stone-400 italic">
              (Đang ẩn hoặc chưa có từ khóa gợi ý)
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
