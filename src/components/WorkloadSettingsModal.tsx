import React, { useState, useEffect } from "react";
import { X, Clock, AlertTriangle, Layers, Save, Shield } from "lucide-react";
import { AppSettings, Project } from "../types";
import { formatDateJP } from "../utils/dateUtils";

interface WorkloadSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  projects: Project[];
  onSave: (settings: AppSettings, projects: Project[]) => void;
}

const DEFAULT_BUFFER = 15;

export const WorkloadSettingsModal: React.FC<WorkloadSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  projects,
  onSave,
}) => {
  const [totalHours, setTotalHours] = useState(settings.weeklyCapacityHours);
  const [globalConstraints, setGlobalConstraints] = useState(settings.constraints);
  const [rows, setRows] = useState<
    { id: string; title: string; hours: number; buffer: number; note: string }[]
  >([]);

  // モーダルを開くたびに現在値で初期化する
  useEffect(() => {
    if (!isOpen) return;
    setTotalHours(settings.weeklyCapacityHours);
    setGlobalConstraints(settings.constraints);
    setRows(
      projects.map((p) => ({
        id: p.id,
        title: p.title,
        hours: p.weeklyCapacityHours ?? 0,
        buffer: p.bufferPercent ?? DEFAULT_BUFFER,
        note: p.constraints || "",
      }))
    );
  }, [isOpen, settings, projects]);

  if (!isOpen) return null;

  const allocated = rows.reduce((sum, r) => sum + (Number(r.hours) || 0), 0);
  const remaining = totalHours - allocated;
  const isOver = remaining < 0;

  const updateRow = (id: string, patch: Partial<(typeof rows)[number]>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  // 全体時間を計画数で均等に割り振る
  const handleDistributeEvenly = () => {
    if (rows.length === 0) return;
    const base = Math.floor(totalHours / rows.length);
    const rest = totalHours - base * rows.length;
    setRows((prev) => prev.map((r, i) => ({ ...r, hours: base + (i < rest ? 1 : 0) })));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const byId = new Map(rows.map((r) => [r.id, r]));
    const updatedProjects = projects.map((p) => {
      const row = byId.get(p.id);
      if (!row) return p;
      return {
        ...p,
        weeklyCapacityHours: Number(row.hours) || 0,
        bufferPercent: Number(row.buffer) || DEFAULT_BUFFER,
        constraints: row.note.trim(),
      };
    });

    onSave(
      {
        weeklyCapacityHours: Number(totalHours) || 0,
        constraints: globalConstraints.trim(),
      },
      updatedProjects
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="p-5 bg-[#0F172A] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/30 flex items-center justify-center">
              <Clock className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <h3 className="font-bold text-base">稼働時間・制約の全体設定</h3>
              <p className="text-xs text-slate-300">
                全計画で共通の設定と、計画ごとの配分をまとめて調整します
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs text-slate-800">
          {/* 全体設定 */}
          <div className="space-y-3">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-blue-600" />
              全体設定（すべての計画に適用）
            </h4>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                週に研究へ使える合計時間 (h)
              </label>
              <input
                type="number"
                min="1"
                max="120"
                value={totalHours}
                onChange={(e) => setTotalHours(Number(e.target.value))}
                className="w-full sm:w-48 bg-slate-50 border border-slate-300 rounded-lg p-2 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                共通の制約事項（授業・ゼミ・就活・装置の空きなど）
              </label>
              <textarea
                rows={3}
                value={globalConstraints}
                onChange={(e) => setGlobalConstraints(e.target.value)}
                placeholder="例: 毎週火曜午後にゼミ発表。水曜は講義2コマ。月末にGPUサーバー定期保守2日間あり。"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 leading-relaxed focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
              <p className="text-[10px] text-slate-500 mt-0.5">
                ここに書いた内容は、AIの計画立案・再調整すべてで考慮されます。
              </p>
            </div>
          </div>

          {/* 配分 */}
          <div className="space-y-3 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-slate-900">計画ごとの配分</h4>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={handleDistributeEvenly}
                  className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  均等に割り振る
                </button>
              )}
            </div>

            {/* 配分サマリー */}
            <div
              className={`p-3 rounded-lg border flex items-center justify-between ${
                isOver
                  ? "bg-rose-50 border-rose-300 text-rose-800"
                  : "bg-slate-50 border-slate-200 text-slate-700"
              }`}
            >
              <span className="font-semibold">
                割当合計 {allocated}h / 全体 {totalHours}h
              </span>
              <span className="font-bold flex items-center gap-1.5">
                {isOver && <AlertTriangle className="w-3.5 h-3.5" />}
                {isOver ? `${Math.abs(remaining)}h 超過` : `残り ${remaining}h`}
              </span>
            </div>

            {isOver && (
              <p className="text-[11px] text-rose-700">
                合計が全体時間を超えています。このまま保存もできますが、AIの再調整で無理な日程になりやすくなります。
              </p>
            )}

            {rows.length === 0 ? (
              <p className="text-slate-400 py-4 text-center bg-slate-50 rounded-lg">
                研究計画がまだありません。「AI新規計画立案」から作成してください。
              </p>
            ) : (
              <div className="space-y-3">
                {rows.map((row) => {
                  const proj = projects.find((p) => p.id === row.id);
                  return (
                    <div
                      key={row.id}
                      className="p-3 rounded-lg border border-slate-200 bg-white space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate" title={row.title}>
                            {row.title}
                          </div>
                          {proj && (
                            <div className="text-[10px] text-slate-500">
                              最終期限: {formatDateJP(proj.finalDeadline)}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            割り当て時間 (h/週)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="120"
                            value={row.hours}
                            onChange={(e) =>
                              updateRow(row.id, { hours: Number(e.target.value) })
                            }
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1 flex items-center gap-1">
                            <Shield className="w-3 h-3 text-slate-400" />
                            安全バッファ (%)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="50"
                            value={row.buffer}
                            onChange={(e) =>
                              updateRow(row.id, { buffer: Number(e.target.value) })
                            }
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          この計画だけの補足制約（任意）
                        </label>
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) => updateRow(row.id, { note: e.target.value })}
                          placeholder="例: 実験装置は隔週でしか使えない"
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-[11px] text-slate-500">
              安全バッファは、最終期限の手前に確保する予備期間の割合です。AIの計画立案と再調整で使われます。
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            キャンセル
          </button>
          <button
            type="submit"
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            設定を保存
          </button>
        </div>
      </form>
    </div>
  );
};
