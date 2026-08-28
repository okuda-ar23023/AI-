import React from "react";
import { X, Pin, Flag, Clock, Trash2, ExternalLink, ArrowRight } from "lucide-react";
import { Milestone, Project, Task } from "../types";
import {
  formatDateJP,
  formatShortDateJP,
  diffDays,
  getTaskStatusInfo,
  getCategoryLabel,
} from "../utils/dateUtils";
import { useConfirm } from "./ConfirmDialog";

interface TaskDetailModalProps {
  task: Task | null;
  /** 依存関係の解決に使うタスク一覧（表示中プロジェクトのもの） */
  tasks: Task[];
  project?: Project;
  today: string;
  onClose: () => void;
  /** 先行・後続タスクをクリックしたときに表示を切り替える */
  onSelectTask?: (task: Task) => void;
  onSelectMilestone?: (milestone: Milestone) => void;
  onTogglePin?: (task: Task) => void;
  onDelete?: (taskId: string) => void;
}

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  task,
  tasks,
  project,
  today,
  onClose,
  onSelectTask,
  onSelectMilestone,
  onTogglePin,
  onDelete,
}) => {
  // フックは早期リターンより前に呼ぶ
  const { confirm, confirmDialog } = useConfirm();

  if (!task) return null;

  const statusInfo = getTaskStatusInfo(task.status, task.dueDate, today);
  const cat = getCategoryLabel(task.category);
  const durationDays = Math.max(1, diffDays(task.startDate, task.dueDate) + 1);
  const daysLeft = diffDays(today, task.dueDate);
  const milestone = project?.milestones?.find((m) => m.id === task.milestoneId);
  const prereqs = tasks.filter((t) => task.dependsOn?.includes(t.id));
  const dependents = tasks.filter((t) => t.dependsOn?.includes(task.id));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200 sticky top-0 bg-white z-10">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${cat.color}`}>
                {cat.label}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusInfo.badgeClass}`}
              >
                {statusInfo.label}
              </span>
              {task.isPinned && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-300 flex items-center gap-1">
                  <Pin className="w-2.5 h-2.5" />
                  日程固定
                </span>
              )}
              <span className="text-[10px] font-medium px-2 py-0.5 rounded border bg-slate-50 text-slate-600 border-slate-200">
                {task.origin === "ai"
                  ? "AI生成"
                  : task.origin === "external"
                  ? "外部連携"
                  : "手動追加"}
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900">{task.title}</h3>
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
          {task.description && (
            <div>
              <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                作業内容
              </h4>
              <p className="text-slate-700 whitespace-pre-line leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                {task.description}
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-500">開始日</div>
              <div className="font-bold text-slate-900">{formatDateJP(task.startDate)}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-500">期限日</div>
              <div className="font-bold text-slate-900">{formatDateJP(task.dueDate)}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] text-slate-500">期間 / 所要</div>
              <div className="font-bold text-slate-900">
                {durationDays}日 / {task.estimatedHours}h
              </div>
            </div>
            <div
              className={`p-2.5 rounded-lg border ${
                task.status === "done"
                  ? "bg-slate-50 border-slate-200"
                  : daysLeft < 0
                  ? "bg-rose-50 border-rose-200"
                  : daysLeft <= 3
                  ? "bg-amber-50 border-amber-200"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <div className="text-[10px] text-slate-500">残り</div>
              <div className="font-bold text-slate-900">
                {task.status === "done"
                  ? "完了済み"
                  : daysLeft < 0
                  ? `${Math.abs(daysLeft)}日 超過`
                  : daysLeft === 0
                  ? "本日期限"
                  : `あと ${daysLeft}日`}
              </div>
            </div>
          </div>

          {(task.startTime || task.endTime) && (
            <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="text-slate-700">
                作業時間帯: <strong>{task.startTime}</strong>
                {task.endTime ? ` 〜 ${task.endTime}` : ""}
                <span className="text-slate-500">（カレンダーの日表示に配置されます）</span>
              </span>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                進捗
              </h4>
              <span className="font-bold text-slate-900">{task.progress}%</span>
            </div>
            <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  task.progress >= 100 ? "bg-emerald-500" : "bg-blue-600"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }}
              />
            </div>
          </div>

          {milestone && (
            <div>
              <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                所属マイルストーン
              </h4>
              <button
                type="button"
                onClick={() => onSelectMilestone?.(milestone)}
                disabled={!onSelectMilestone}
                className="w-full text-left p-2.5 rounded-lg bg-blue-50/60 border border-blue-200 enabled:hover:border-blue-400 transition enabled:cursor-pointer flex items-center justify-between gap-2"
              >
                <span className="font-semibold text-slate-900 truncate">
                  <Flag className="w-3 h-3 inline text-blue-600 mr-1" />
                  {milestone.title}
                </span>
                <span className="text-[10px] text-blue-700 shrink-0">
                  {formatShortDateJP(milestone.dueDate)}
                </span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                先行タスク（これが終わってから着手）
              </h4>
              {prereqs.length === 0 ? (
                <p className="text-slate-400">なし（いつでも着手できます）</p>
              ) : (
                <div className="space-y-1">
                  {prereqs.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectTask?.(p)}
                      disabled={!onSelectTask}
                      className="w-full text-left p-2 rounded-lg bg-slate-50 enabled:hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 enabled:cursor-pointer transition"
                    >
                      <span className="truncate text-slate-800">{p.title}</span>
                      <span className="text-[10px] text-slate-500 shrink-0">
                        〜{formatShortDateJP(p.dueDate)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                後続タスク（これを待っている）
              </h4>
              {dependents.length === 0 ? (
                <p className="text-slate-400">なし</p>
              ) : (
                <div className="space-y-1">
                  {dependents.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onSelectTask?.(d)}
                      disabled={!onSelectTask}
                      className="w-full text-left p-2 rounded-lg bg-slate-50 enabled:hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 enabled:cursor-pointer transition"
                    >
                      <span className="truncate text-slate-800">
                        <ArrowRight className="w-3 h-3 inline text-slate-400 mr-1" />
                        {d.title}
                      </span>
                      <span className="text-[10px] text-slate-500 shrink-0">
                        {formatShortDateJP(d.startDate)}〜
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {task.note && (
            <div>
              <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                メモ
              </h4>
              <p className="text-slate-700 bg-amber-50/60 border border-amber-200 p-2.5 rounded-lg">
                💡 {task.note}
              </p>
            </div>
          )}

          {task.sourceUrl && (
            <a
              href={task.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-blue-600 hover:underline font-semibold"
            >
              参照元: {task.sourceName || "参照リンク"}
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 p-4 border-t border-slate-200 bg-slate-50 sticky bottom-0">
          {onTogglePin ? (
            <button
              type="button"
              onClick={() => onTogglePin(task)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                task.isPinned
                  ? "bg-amber-100 border-amber-300 text-amber-800"
                  : "bg-white border-slate-300 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              {task.isPinned ? "固定を解除" : "AI再調整で固定"}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {onDelete && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirm({
                    title: "タスクの削除",
                    message: `タスク「${task.title}」を削除しますか？\nこの操作は取り消せません。`,
                  });
                  if (ok) onDelete(task.id);
                }}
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

      {confirmDialog}
    </div>
  );
};
