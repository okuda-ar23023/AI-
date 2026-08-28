import React, { useState, useEffect } from "react";
import {
  X,
  Globe,
  MapPin,
  Clock,
  Pin,
  Pencil,
  Trash2,
  Save,
  AlertTriangle,
} from "lucide-react";
import { CalendarConnection, ExternalEvent } from "../types";
import { formatDateJP, diffDays } from "../utils/dateUtils";
import { useConfirm } from "./ConfirmDialog";

interface ExternalEventModalProps {
  event: ExternalEvent | null;
  connections?: CalendarConnection[];
  today: string;
  onClose: () => void;
  onSave: (event: ExternalEvent) => void;
  onDelete: (eventId: string) => void;
}

export const ExternalEventModal: React.FC<ExternalEventModalProps> = ({
  event,
  connections = [],
  today,
  onClose,
  onSave,
  onDelete,
}) => {
  const { confirm, confirmDialog } = useConfirm();
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState({
    title: "",
    startDate: today,
    endDate: today,
    allDay: true,
    location: "",
    description: "",
    isPinned: true,
  });
  const [error, setError] = useState<string | null>(null);

  // 対象が変わるたびに表示モードへ戻し、フォームを作り直す
  useEffect(() => {
    if (!event) return;
    setIsEditing(false);
    setError(null);
    setForm({
      title: event.title,
      startDate: event.startDate,
      endDate: event.endDate || event.startDate,
      allDay: event.allDay !== false,
      location: event.location || "",
      description: event.description || "",
      isPinned: event.isPinned !== false,
    });
  }, [event]);

  if (!event) return null;

  const conn = connections.find((c) => c.id === event.connectionId);
  const sourceLabel =
    conn?.name ||
    (event.connectionId === "direct-ics-import" ? "ICSファイル取り込み" : "外部カレンダー");

  const days = Math.max(1, diffDays(event.startDate, event.endDate || event.startDate) + 1);
  const daysLeft = diffDays(today, event.startDate);

  const handleSave = () => {
    if (!form.title.trim()) {
      setError("予定名を入力してください。");
      return;
    }
    if (form.endDate < form.startDate) {
      setError("終了日は開始日以降にしてください。");
      return;
    }

    onSave({
      ...event,
      title: form.title.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      allDay: form.allDay,
      location: form.location.trim() || undefined,
      description: form.description.trim() || undefined,
      isPinned: form.isPinned,
    });
    setIsEditing(false);
    setError(null);
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: "外部予定の削除",
      message: `「${event.title}」をこのアプリから削除しますか？\n連携元のカレンダー側は変更されません。再同期すると戻る場合があります。`,
    });
    if (ok) onDelete(event.id);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-purple-100 text-purple-800 border-purple-300 flex items-center gap-1">
                <Globe className="w-2.5 h-2.5" />
                外部連携
              </span>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-200">
                {sourceLabel}
              </span>
              {event.isPinned !== false && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-300 flex items-center gap-1">
                  <Pin className="w-2.5 h-2.5" />
                  固定
                </span>
              )}
            </div>
            {!isEditing && (
              <h3 className="text-base font-bold text-slate-900 leading-snug">{event.title}</h3>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 text-slate-500 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          {isEditing ? (
            <>
              <div>
                <label className="block font-bold text-slate-700 mb-1">予定名 *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">開始日</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">終了日</label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">場所</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="会場・教室・オンラインなど"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">メモ</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/40 leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.allDay}
                    onChange={(e) => setForm({ ...form, allDay: e.target.checked })}
                    className="rounded cursor-pointer"
                  />
                  終日の予定
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isPinned}
                    onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
                    className="rounded cursor-pointer"
                  />
                  AI再調整で動かさない（固定）
                </label>
              </div>

              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  編集はこのアプリ内のみに反映されます。連携元のカレンダーは変更されず、再同期すると
                  上書きされる場合があります。
                </span>
              </div>

              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
                  {error}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[10px] text-slate-500">期間</div>
                  <div className="font-bold text-slate-900">
                    {formatDateJP(event.startDate)}
                    {event.endDate && event.endDate !== event.startDate
                      ? ` 〜 ${formatDateJP(event.endDate)}`
                      : ""}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {days}日間{event.allDay !== false ? "・終日" : ""}
                  </div>
                </div>
                <div
                  className={`p-2.5 rounded-lg border ${
                    daysLeft < 0
                      ? "bg-slate-50 border-slate-200"
                      : daysLeft <= 3
                      ? "bg-amber-50 border-amber-200"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="text-[10px] text-slate-500">開始まで</div>
                  <div className="font-bold text-slate-900">
                    {daysLeft < 0
                      ? `${Math.abs(daysLeft)}日前に開始済み`
                      : daysLeft === 0
                      ? "本日"
                      : `あと ${daysLeft}日`}
                  </div>
                </div>
              </div>

              {event.location && (
                <div className="flex items-start gap-2 text-slate-700">
                  <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                  <span>{event.location}</span>
                </div>
              )}

              {event.description && (
                <div>
                  <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                    メモ
                  </h4>
                  <p className="text-slate-700 whitespace-pre-line leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                    {event.description}
                  </p>
                </div>
              )}

              <div>
                <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                  取得元
                </h4>
                <div className="p-3 rounded-lg bg-purple-50/60 border border-purple-200 space-y-1">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                    {sourceLabel}
                  </div>
                  {event.sourceCalendarId && (
                    <div className="text-[11px] text-slate-600 font-mono truncate">
                      {event.sourceCalendarId}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                    AI再調整では
                    {event.isPinned !== false
                      ? "この期間を作業不可として扱います"
                      : "考慮されません"}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 p-4 border-t border-slate-200 bg-slate-50">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setError(null);
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
              >
                編集をやめる
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                変更を保存
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 transition cursor-pointer flex items-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                編集
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  削除
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-700 transition cursor-pointer"
                >
                  閉じる
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {confirmDialog}
    </div>
  );
};
