"use client";

import React, { useState } from "react";
import { SITE_SETTING_META } from "@/config/site-settings";
import type {
  SiteSettingCreatePayload,
  SiteSettingResponse,
  SiteSettingType,
  SiteSettingUpdatePayload,
} from "@/types/site-settings";

interface DatabaseSettingsSectionProps {
  dbRecords: SiteSettingResponse[];
  isMutating: boolean;
  customValue: string;
  onChangeCustomValue: (val: string) => void;
  onOpenCustomMediaPicker: () => void;
  onCreateSetting: (payload: SiteSettingCreatePayload) => Promise<boolean>;
  onUpdateSetting: (
    record: SiteSettingResponse,
    payload: SiteSettingUpdatePayload
  ) => Promise<boolean>;
  onDeleteSetting: (record: SiteSettingResponse) => Promise<boolean>;
  onValidationError: (message: string) => void;
}

const SETTING_TYPES: SiteSettingType[] = ["STRING", "BOOLEAN", "NUMBER", "JSON", "TEXT"];

export function DatabaseSettingsSection({
  dbRecords,
  isMutating,
  customValue,
  onChangeCustomValue,
  onOpenCustomMediaPicker,
  onCreateSetting,
  onUpdateSetting,
  onDeleteSetting,
  onValidationError,
}: DatabaseSettingsSectionProps) {
  const [newKey, setNewKey] = useState("");
  const [newType, setNewType] = useState<SiteSettingType>("STRING");
  const [newDesc, setNewDesc] = useState("");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editType, setEditType] = useState<SiteSettingType>("STRING");
  const [editDesc, setEditDesc] = useState("");

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedKey = newKey.trim();
    if (!cleanedKey) {
      onValidationError("Vui lòng nhập setting_key.");
      return;
    }

    const ok = await onCreateSetting({
      setting_key: cleanedKey,
      setting_value: customValue,
      setting_type: newType,
      description: newDesc.trim() || null,
    });

    if (ok) {
      setNewKey("");
      onChangeCustomValue("");
      setNewDesc("");
    }
  };

  const startEdit = (record: SiteSettingResponse) => {
    setConfirmDeleteId(null);
    setEditingId(record.id);
    setEditValue(record.setting_value ?? "");
    setEditType((record.setting_type as SiteSettingType) || "STRING");
    setEditDesc(record.description ?? "");
  };

  const handleSaveEdit = async (record: SiteSettingResponse) => {
    const ok = await onUpdateSetting(record, {
      setting_value: editValue,
      setting_type: editType,
      description: editDesc.trim() || null,
    });
    if (ok) {
      setEditingId(null);
    }
  };

  return (
    <section className="space-y-3 pt-2">
      <div className="border-b border-stone-200 pb-2">
        <h2 className="text-base font-serif font-black text-stone-900">
          Biến Cài Đặt Trong Database (<code className="font-mono text-sm">site_settings</code>)
        </h2>
        <p className="text-xs text-stone-500">
          Xem các bản ghi đang lưu trong DB ({dbRecords.length} biến) hoặc thêm/sửa/xóa biến mở rộng
        </p>
      </div>

      <form
        onSubmit={(e) => void handleCreateSubmit(e)}
        className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-3 text-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="setting_key (vd: promoText)"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700"
          />
          <div className="flex gap-1.5">
            <input
              type="text"
              placeholder="setting_value (hoặc chọn ảnh Media)"
              value={customValue}
              onChange={(e) => onChangeCustomValue(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700"
            />
            <button
              type="button"
              onClick={onOpenCustomMediaPicker}
              title="Chọn đường dẫn ảnh từ thư viện Media"
              className="px-2.5 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-amber-50 hover:border-amber-400 text-stone-700 font-semibold shrink-0 cursor-pointer transition-colors"
            >
              🖼️ Media
            </button>
          </div>
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as SiteSettingType)}
            className="px-3 py-2 rounded-xl border border-stone-300 bg-white focus:outline-none focus:border-amber-700"
          >
            {SETTING_TYPES.map((typeOption) => (
              <option key={typeOption} value={typeOption}>
                {typeOption}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Mô tả ý nghĩa biến cài đặt (tùy chọn)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl border border-stone-300 focus:outline-none focus:border-amber-700"
          />
          <button
            type="submit"
            disabled={isMutating}
            className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            + Thêm biến
          </button>
        </div>
      </form>

      {dbRecords.length > 0 && (
        <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
              <tr>
                <th className="px-4 py-2.5 font-bold">Key</th>
                <th className="px-4 py-2.5 font-bold">Value</th>
                <th className="px-4 py-2.5 font-bold">Type</th>
                <th className="px-4 py-2.5 font-bold">Cập nhật</th>
                <th className="px-4 py-2.5 font-bold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {dbRecords.map((record) => {
                const isEditing = editingId === record.id;
                const isConfirmingDelete = confirmDeleteId === record.id;
                const isCoreKey = record.setting_key in SITE_SETTING_META;

                return (
                  <tr key={record.id} className="hover:bg-stone-50/70 align-top">
                    <td className="px-4 py-2.5 font-mono font-semibold text-stone-900">
                      <div className="flex items-center gap-1.5">
                        <span>{record.setting_key}</span>
                        {isCoreKey && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-sans font-bold">
                            Hệ thống
                          </span>
                        )}
                      </div>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Mô tả..."
                          className="mt-1.5 w-full px-2 py-1 rounded-lg border border-stone-300 font-sans font-normal text-[11px] focus:outline-none focus:border-amber-700"
                        />
                      ) : (
                        record.description && (
                          <p className="text-[11px] font-sans font-normal text-stone-400 mt-0.5 line-clamp-1">
                            {record.description}
                          </p>
                        )
                      )}
                    </td>

                    <td className="px-4 py-2.5 text-stone-700 max-w-xs">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="w-full px-2 py-1 rounded-lg border border-stone-300 font-mono text-xs focus:outline-none focus:border-amber-700"
                        />
                      ) : (
                        <span className="block truncate">{record.setting_value ?? "—"}</span>
                      )}
                    </td>

                    <td className="px-4 py-2.5">
                      {isEditing ? (
                        <select
                          value={editType}
                          onChange={(e) => setEditType(e.target.value as SiteSettingType)}
                          className="px-2 py-1 rounded-lg border border-stone-300 bg-white font-mono text-[11px]"
                        >
                          {SETTING_TYPES.map((typeOption) => (
                            <option key={typeOption} value={typeOption}>
                              {typeOption}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-600 font-mono text-[10px]">
                          {record.setting_type || "STRING"}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-2.5 text-stone-400 whitespace-nowrap">
                      {record.updated_at
                        ? new Date(record.updated_at).toLocaleString("vi-VN")
                        : "—"}
                    </td>

                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => void handleSaveEdit(record)}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer disabled:opacity-50"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => setEditingId(null)}
                            className="px-2 py-1 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 font-semibold cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={async () => {
                              const ok = await onDeleteSetting(record);
                              if (ok) setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 font-semibold cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => startEdit(record)}
                            className="px-2.5 py-1 rounded-lg text-stone-700 hover:bg-stone-100 font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => {
                              setEditingId(null);
                              setConfirmDeleteId(record.id);
                            }}
                            className="px-2.5 py-1 rounded-lg text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Xóa
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
