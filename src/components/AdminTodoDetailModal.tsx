import React from "react";
import {
  X,
  CheckCircle2,
  Trash2,
  Clock,
  PlaneTakeoff,
  MapPin,
  Info,
  Pencil,
} from "lucide-react";
import { AdminTodo, EventEntry } from "../types";
import { formatDateJP, diffDays } from "../utils/dateUtils";

interface AdminTodoDetailModalProps {
  todo: AdminTodo | null;
  event?: EventEntry;
  today: string;
  onClose: () => void;
  onToggle?: () => void;
  onDelete?: () => void;
  onEdit?: () => void;
  onOpenEventView?: () => void;
}

const TIMING_INFO: Record<
  AdminTodo["timing"],
  { label: string; description: string; className: string }
> = {
  before: {
    label: "出張前",
    description: "出発までに済ませる申請・手配",
    className: "bg-blue-100 text-blue-800 border-blue-300",
  },
  during: {
    label: "出張中",
    description: "現地で行う受取・証跡の保管",
    className: "bg-amber-100 text-amber-800 border-amber-300",
  },
  after: {
    label: "出張後",
    description: "帰着後の報告書提出・旅費精算",
    className: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
};

export const AdminTodoDetailModal: React.FC<AdminTodoDetailModalProps> = ({
  todo,
  event,
  today,
  onClose,
  onToggle,
  onDelete,
  onEdit,
  onOpenEventView,
}) => {
  if (!todo) return null;

  const timing = TIMING_INFO[todo.timing] || TIMING_INFO.before;
  const daysLeft = diffDays(today, todo.dueDate);
  const isOverdue = !todo.done && daysLeft < 0;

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
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${timing.className}`}
              >
                {timing.label}
              </span>
              {todo.done ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  完了
                </span>
              ) : isOverdue ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-rose-50 text-rose-700 border-rose-300">
                  期限超過
                </span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-300">
                  未完了
                </span>
              )}
            </div>
            <h3 className="text-base font-bold text-slate-900 leading-snug">{todo.title}</h3>
            <p className="text-[11px] text-slate-500">{timing.description}</p>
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
          <div className="grid grid-cols-2 gap-3">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-500">提出・完了期限</div>
              <div className="font-bold text-slate-900">{formatDateJP(todo.dueDate)}</div>
            </div>
            <div
              className={`p-2.5 rounded-lg border ${
                todo.done
                  ? "bg-slate-50 border-slate-200"
                  : isOverdue
                  ? "bg-rose-50 border-rose-200"
                  : daysLeft <= 3
                  ? "bg-amber-50 border-amber-200"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <div className="text-[10px] text-slate-500">残り</div>
              <div className="font-bold text-slate-900">
                {todo.done
                  ? "完了済み"
                  : daysLeft < 0
                  ? `${Math.abs(daysLeft)}日 超過`
                  : daysLeft === 0
                  ? "本日まで"
                  : `あと ${daysLeft}日`}
              </div>
            </div>
          </div>

          {todo.note && (
            <div>
              <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                メモ・提出先
              </h4>
              <p className="text-slate-700 bg-amber-50/60 border border-amber-200 p-2.5 rounded-lg leading-relaxed flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>{todo.note}</span>
              </p>
            </div>
          )}

          {event && (
            <div>
              <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                対象の学会・出張
              </h4>
              <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-200 space-y-1.5">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <PlaneTakeoff className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="truncate">{event.title}</span>
                </div>
                <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  {event.venue || "会場未設定"}
                </div>
                <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                  <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                  {formatDateJP(event.startDate)} 〜 {formatDateJP(event.endDate)}
                </div>
                {onOpenEventView && (
                  <button
                    type="button"
                    onClick={onOpenEventView}
                    className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer pt-0.5"
                  >
                    行程表・手続き一覧を開く →
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 p-4 border-t border-slate-200 bg-slate-50">
          <div className="flex items-center gap-1.5">
            {onToggle && (
              <button
                type="button"
                onClick={onToggle}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                  todo.done
                    ? "bg-white border-slate-300 text-slate-600 hover:bg-slate-100"
                    : "bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {todo.done ? "未完了に戻す" : "完了にする"}
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 border border-slate-300 bg-white hover:bg-slate-100 flex items-center gap-1.5 transition cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                編集
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                削除
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-700 transition cursor-pointer"
            >
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
