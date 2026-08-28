import React from "react";
import {
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Check,
  X,
  Clock,
  Pin,
  Lightbulb,
  CheckCircle2,
} from "lucide-react";
import { ReadjustmentProposal } from "../types";
import { formatDateJP } from "../utils/dateUtils";

interface ReadjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (proposal: ReadjustmentProposal) => void;
  proposal: ReadjustmentProposal | null;
  isLoading: boolean;
}

export const ReadjustmentModal: React.FC<ReadjustmentModalProps> = ({
  isOpen,
  onClose,
  onApply,
  proposal,
  isLoading,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="p-5 bg-[#0F172A] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/30 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <h3 className="font-bold text-base">AIスケジュール再調整 差分プレビュー</h3>
              <p className="text-xs text-slate-300">
                遅延タスク・学会出張・依存関係を考慮した最適日程案
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-800">
          {isLoading ? (
            <div className="py-16 text-center space-y-4">
              <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <div className="font-bold text-sm text-slate-800">
                AIがスケジュール全体を再計算しています…
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                固定タスク、学会出張期間、先行タスクの依存順序、週あたりの作業許容量を検証中
              </p>
            </div>
          ) : proposal ? (
            <>
              {/* Overdue Warning & 3 Shortening Proposals if exceeded */}
              {proposal.isOverdue && (
                <div className="bg-red-50 border border-red-300 rounded-xl p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-bold text-sm text-red-950">
                        ⚠️ 最終提出期限を {proposal.overdueDays}日 超過しています
                      </h4>
                      <p className="text-xs text-red-800 mt-0.5">
                        現在の作業時間と学会予定では期限に収まらないため、AIより以下の<strong>3つの短縮・効率化策</strong>をご提案します。
                      </p>
                    </div>
                  </div>

                  {proposal.recommendations && proposal.recommendations.length > 0 && (
                    <div className="bg-white/90 rounded-lg p-3 border border-red-200 space-y-2">
                      <div className="text-xs font-bold text-red-900 flex items-center gap-1.5">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                        AI推奨の短縮・効率化オプション（3案）:
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-700">
                        {proposal.recommendations.map((rec, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="font-bold text-blue-600 shrink-0">
                              案{idx + 1}.
                            </span>
                            <span>{rec}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Overall Summary */}
              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-blue-900">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  再調整の全体要約
                </div>
                <p className="leading-relaxed text-slate-700">{proposal.summary}</p>
              </div>

              {/* Diff Table */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-slate-900">
                    タスクごとの変更差分と調整理由 ({proposal.diffs.length}件)
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    変更あり: {proposal.diffs.filter((d) => d.isChanged).length}件
                  </span>
                </div>

                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {proposal.diffs.map((diff) => (
                    <div
                      key={diff.taskId}
                      className={`p-3 rounded-xl border text-xs transition ${
                        diff.isChanged
                          ? "bg-amber-50/40 border-amber-200 shadow-2xs"
                          : "bg-slate-50/60 border-slate-200 opacity-75"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-slate-900">{diff.taskTitle}</span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                            diff.isChanged
                              ? "bg-amber-100 text-amber-900 border-amber-300"
                              : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                        >
                          {diff.isChanged ? "日程変更" : "変更なし"}
                        </span>
                      </div>

                      {/* Date Diff */}
                      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-white p-2 rounded-lg border border-slate-200/70">
                        <div>
                          <span className="text-slate-400 block text-[10px]">変更前</span>
                          <span className="font-medium text-slate-600">
                            {formatDateJP(diff.oldStartDate)} 〜 {formatDateJP(diff.oldDueDate)}
                          </span>
                        </div>
                        <div>
                          <span className="text-blue-600 font-semibold block text-[10px]">
                            変更後
                          </span>
                          <span className="font-bold text-blue-950">
                            {formatDateJP(diff.newStartDate)} 〜 {formatDateJP(diff.newDueDate)}
                          </span>
                        </div>
                      </div>

                      {/* Reason line */}
                      <div className="mt-2 text-[11px] text-slate-600 flex items-start gap-1">
                        <span className="font-semibold text-blue-700 shrink-0">調整理由:</span>
                        <span>{diff.reason}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              再調整データがありません。
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-[11px] text-slate-500">
            ※「適用する」を押すまで既存のスケジュールは上書きされません。
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
            >
              取り消す (キャンセル)
            </button>
            {proposal && !isLoading && (
              <button
                onClick={() => onApply(proposal)}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                この再調整を適用する
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
