import React, { useState, useEffect } from "react";
import {
  Sparkles,
  X,
  Calendar,
  Layers,
  Clock,
  Check,
  AlertCircle,
  BookOpen,
  BookMarked,
  Save,
  Trash2,
} from "lucide-react";
import { AppSettings, PlanTemplate, Project, Task, Milestone } from "../types";
import { addDays, getTodayString, formatDateJP, diffDays } from "../utils/dateUtils";
import { requestAIGeneratePlan } from "../services/aiService";

interface PlanGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlanCreated: (project: Project, tasks: Task[]) => void;
  settings: AppSettings;
  allocatedHours: number;
  onOpenWorkloadSettings: () => void;
  templates: PlanTemplate[];
  onSaveTemplate: (template: PlanTemplate) => void;
  onDeleteTemplate: (templateId: string) => void;
}

export const PlanGeneratorModal: React.FC<PlanGeneratorModalProps> = ({
  isOpen,
  onClose,
  onPlanCreated,
  settings,
  allocatedHours,
  onOpenWorkloadSettings,
  templates,
  onSaveTemplate,
  onDeleteTemplate,
}) => {
  const today = getTodayString();
  const [theme, setTheme] = useState("");
  const [field, setField] = useState("情報科学 / 人工知能");
  const [goal, setGoal] = useState("国際会議へのフルペーパー投稿（8ページ）");
  const [finalDeadline, setFinalDeadline] = useState(addDays(today, 90));

  // 稼働時間と制約は全体設定を使う。新しい計画には未割り当ての残り時間を割り当てる
  const remainingHours = Math.max(0, settings.weeklyCapacityHours - allocatedHours);
  const weeklyCapacityHours = remainingHours > 0 ? remainingHours : settings.weeklyCapacityHours;
  const constraints = settings.constraints;

  // 詳細設定
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [projectTitle, setProjectTitle] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [focusPhase, setFocusPhase] =
    useState<"full" | "survey" | "experiment" | "analysis" | "writing">("full");
  const [taskGranularity, setTaskGranularity] = useState<"fine" | "normal" | "coarse">("fine");
  const [reviewWaitDays, setReviewWaitDays] = useState(10);
  const [bufferPercent, setBufferPercent] = useState(15);
  const [workingDays, setWorkingDays] = useState<string[]>(["月", "火", "水", "木", "金"]);
  const [currentProgress, setCurrentProgress] = useState("");
  const [availableResources, setAvailableResources] = useState("");
  const [risks, setRisks] = useState("");

  const toggleWorkingDay = (day: string) => {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const [isLoading, setIsLoading] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // テンプレート
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  const applyTemplate = (tpl: PlanTemplate, baseStart: string) => {
    setField(tpl.field);
    setGoal(tpl.goal);
    setStartDate(baseStart);
    setFinalDeadline(addDays(baseStart, tpl.durationDays));
    setFocusPhase(tpl.focusPhase);
    setTaskGranularity(tpl.taskGranularity);
    setReviewWaitDays(tpl.reviewWaitDays);
    setBufferPercent(tpl.bufferPercent);
    setWorkingDays(tpl.workingDays);
    setAvailableResources(tpl.availableResources);
    setRisks(tpl.risks);
    setSelectedTemplateId(tpl.id);
  };

  // モーダルを開いたとき、既定テンプレートがあれば自動で適用する。
  // これにより詳細設定を触らなくてもテンプレートどおりの条件でAI生成できる。
  useEffect(() => {
    if (!isOpen) return;
    const def = templates.find((t) => t.isDefault);
    if (def) {
      applyTemplate(def, today);
    } else {
      setSelectedTemplateId("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // window.prompt はサンドボックス化された iframe で無効なため、画面内の入力欄で名前を受け取る
  const [isNamingTemplate, setIsNamingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");

  const handleSaveAsTemplate = () => {
    const trimmed = templateName.trim();
    if (!trimmed) return;

    // 既存の（組み込みでない）同名テンプレートがあれば上書きする
    const target = templates.find((t) => t.name === trimmed && !t.isBuiltIn);

    onSaveTemplate({
      id: target ? target.id : `tpl-plan-${Date.now()}`,
      name: trimmed,
      description: `${focusPhase === "full" ? "全工程" : "重点あり"} / ${
        diffDays(startDate, finalDeadline) + 1
      }日間 / バッファ${bufferPercent}%`,
      isDefault: target?.isDefault ?? false,
      isBuiltIn: false,
      field: field.trim(),
      goal: goal.trim(),
      durationDays: Math.max(1, diffDays(startDate, finalDeadline)),
      focusPhase,
      taskGranularity,
      reviewWaitDays: Number(reviewWaitDays) || 10,
      bufferPercent: Number(bufferPercent) || 15,
      workingDays,
      availableResources: availableResources.trim(),
      risks: risks.trim(),
    });

    setIsNamingTemplate(false);
    setTemplateName("");
  };

  const handleToggleDefault = () => {
    const tpl = templates.find((t) => t.id === selectedTemplateId);
    if (!tpl) return;
    onSaveTemplate({ ...tpl, isDefault: !tpl.isDefault });
  };

  if (!isOpen) return null;

  const selectedTpl = templates.find((t) => t.id === selectedTemplateId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!theme.trim()) return;

    setIsLoading(true);
    setErrorMessage(null);
    setProgressMsg("研究テーマの分析と標準プロセスの設計中…");

    try {
      setTimeout(() => {
        setProgressMsg("タスクの細分化と依存関係・バッファ期間の計算中…");
      }, 1500);

      const generated = await requestAIGeneratePlan({
        theme: theme.trim(),
        goal: goal.trim(),
        field: field.trim(),
        finalDeadline,
        weeklyCapacityHours: Number(weeklyCapacityHours) || 20,
        constraints: constraints.trim(),
        today,
        startDate,
        focusPhase,
        taskGranularity,
        reviewWaitDays: Number(reviewWaitDays) || 10,
        bufferPercent: Number(bufferPercent) || 15,
        workingDays,
        currentProgress: currentProgress.trim(),
        availableResources: availableResources.trim(),
        risks: risks.trim(),
      });

      const projectId = `proj-${Date.now()}`;
      const resolvedTitle =
        projectTitle.trim() || (theme.length > 35 ? theme.substring(0, 35) + "…" : theme);

      // AIが返すIDは "t1", "ms-1" のような連番で、計画をまたぐと重複する。
      // また同一計画内で重複することもあるため、プロジェクトIDと連番から必ず一意なIDを振り直し、
      // dependsOn / milestoneId の参照を新しいIDへ付け替える。
      const rawMilestones: any[] = generated.milestones || [];
      const rawTasks: any[] = generated.tasks || [];

      const msIdMap = new Map<string, string>();
      rawMilestones.forEach((m, idx) => {
        const newId = `${projectId}-ms${idx + 1}`;
        if (m.id) msIdMap.set(String(m.id), newId);
        msIdMap.set(`ms-${idx + 1}`, newId);
      });

      const taskIdMap = new Map<string, string>();
      rawTasks.forEach((t, idx) => {
        const newId = `${projectId}-t${idx + 1}`;
        if (t.id) taskIdMap.set(String(t.id), newId);
        taskIdMap.set(`t-${idx + 1}`, newId);
      });

      const milestones: Milestone[] = rawMilestones.map((m: any, idx: number) => ({
        id: `${projectId}-ms${idx + 1}`,
        projectId,
        title: m.title,
        dueDate: m.dueDate,
        description: m.description || "",
      }));

      const tasks: Task[] = rawTasks.map((t: any, idx: number) => ({
        id: `${projectId}-t${idx + 1}`,
        projectId,
        milestoneId: t.milestoneId ? msIdMap.get(String(t.milestoneId)) : undefined,
        title: t.title,
        description: t.description || "",
        category: t.category || "experiment",
        estimatedHours: Number(t.estimatedHours) || 10,
        startDate: t.startDate || startDate,
        dueDate: t.dueDate || finalDeadline,
        status: "todo",
        progress: 0,
        dependsOn: (Array.isArray(t.dependsOn) ? t.dependsOn : [])
          .map((d: any) => taskIdMap.get(String(d)))
          .filter((d: string | undefined): d is string => !!d),
        isPinned: !!t.isPinned,
        origin: "ai",
        note: t.note || undefined,
      }));

      const newProject: Project = {
        id: projectId,
        title: resolvedTitle,
        theme: theme.trim(),
        field: field.trim(),
        goal: goal.trim(),
        finalDeadline,
        weeklyCapacityHours: Number(weeklyCapacityHours) || 20,
        // 共通の制約は AppSettings 側に保持するため、ここは計画固有の補足のみ
        constraints: "",
        bufferPercent: Number(bufferPercent) || 15,
        milestones,
      };

      onPlanCreated(newProject, tasks);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || "計画生成中にエラーが発生しました。");
    } finally {
      setIsLoading(false);
      setProgressMsg("");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 bg-[#0F172A] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/30 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <h3 className="font-bold text-base">研究計画 AI自動生成</h3>
              <p className="text-xs text-slate-300">
                既存の計画は残したまま、新しい計画を追加します（複数の計画を並行管理できます）
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition disabled:opacity-50 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content / Form */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 text-slate-800 text-xs">
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-300 rounded-xl text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>{errorMessage}</div>
            </div>
          )}

          {isLoading ? (
            <div className="py-16 text-center space-y-4">
              <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <div className="font-bold text-sm text-slate-900">{progressMsg}</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                最終期限からの逆算、教員レビュー待ち期間、15%の安全バッファ、週稼働時間を自動配分しています
              </p>
            </div>
          ) : (
            <form id="plan-form" onSubmit={handleSubmit} className="space-y-4">
              {/* テンプレート選択 */}
              <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <BookMarked className="w-3.5 h-3.5 text-indigo-600" />
                    テンプレート
                  </span>
                  {selectedTpl && (
                    <button
                      type="button"
                      onClick={handleToggleDefault}
                      className={`text-[11px] font-bold px-2 py-0.5 rounded border transition cursor-pointer ${
                        selectedTpl.isDefault
                          ? "bg-amber-100 border-amber-300 text-amber-800"
                          : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
                      }`}
                      title="既定にすると、次回からこの条件が自動で入ります"
                    >
                      {selectedTpl.isDefault ? "★ 既定" : "☆ 既定にする"}
                    </button>
                  )}
                </div>

                <select
                  value={selectedTemplateId}
                  onChange={(e) => {
                    const tpl = templates.find((t) => t.id === e.target.value);
                    if (tpl) applyTemplate(tpl, startDate);
                    else setSelectedTemplateId("");
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs cursor-pointer focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="">使用しない（各項目を手動で設定）</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.isDefault ? "（既定）" : ""}
                    </option>
                  ))}
                </select>

                {selectedTpl && (
                  <p className="text-[11px] text-slate-600">{selectedTpl.description}</p>
                )}

                {isNamingTemplate ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={templateName}
                      onChange={(e) => setTemplateName(e.target.value)}
                      placeholder="テンプレート名（例: 国内学会向け 3か月計画）"
                      className="flex-1 bg-white border border-slate-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveAsTemplate}
                      disabled={!templateName.trim()}
                      className="px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold transition cursor-pointer shrink-0"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsNamingTemplate(false)}
                      className="px-2 py-2 text-slate-500 hover:text-slate-800 text-xs cursor-pointer shrink-0"
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setIsNamingTemplate(true);
                        setTemplateName(
                          selectedTpl && !selectedTpl.isBuiltIn ? selectedTpl.name : ""
                        );
                      }}
                      className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center gap-1"
                    >
                      <Save className="w-3 h-3" />
                      現在の設定をテンプレートに保存
                    </button>
                    {selectedTpl && !selectedTpl.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteTemplate(selectedTpl.id);
                          setSelectedTemplateId("");
                        }}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-600 text-slate-600 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        このテンプレートを削除
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Theme (Free text, long form allowed) */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  研究テーマ・概要 * (自由記述・長文可)
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="例: 深層強化学習を用いた動的ネットワークにおけるリアルタイム経路探索アルゴリズムの提案と性能評価..."
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Field */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    研究分野
                  </label>
                  <input
                    type="text"
                    placeholder="例: 情報科学 / 機械工学 / 生物科学 / 人文学"
                    value={field}
                    onChange={(e) => setField(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                {/* Goal */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    最終ゴール (投稿・提出形態)
                  </label>
                  <input
                    type="text"
                    placeholder="例: 国際会議投稿 / 修士論文提出 / 査読付きジャーナル"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Final Deadline */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  最終提出期限 * (YYYY-MM-DD)
                </label>
                <input
                  type="date"
                  required
                  value={finalDeadline}
                  onChange={(e) => setFinalDeadline(e.target.value)}
                  className="w-full sm:w-56 bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* 稼働時間・制約は全体設定から引き継ぐ */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    稼働時間・制約（全体設定を使用）
                  </span>
                  <button
                    type="button"
                    onClick={onOpenWorkloadSettings}
                    className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    設定を変更 →
                  </button>
                </div>

                <div className="text-[11px] text-slate-600 space-y-1">
                  <div className="flex items-center justify-between">
                    <span>この計画に割り当てる時間</span>
                    <strong className="text-slate-900">{weeklyCapacityHours} h / 週</strong>
                  </div>
                  <div className="flex items-center justify-between text-slate-500">
                    <span>全体 {settings.weeklyCapacityHours}h のうち割当済み</span>
                    <span>{allocatedHours}h（残り {remainingHours}h）</span>
                  </div>
                  {remainingHours === 0 && (
                    <p className="text-amber-700 bg-amber-50 border border-amber-200 rounded p-1.5">
                      残り時間が0のため、暫定で全体時間と同じ値を割り当てます。作成後に「稼働時間・制約の設定」で配分を調整してください。
                    </p>
                  )}
                  <div className="pt-1 border-t border-slate-200">
                    <span className="block text-slate-500 mb-0.5">共通の制約事項</span>
                    <p className="text-slate-700 leading-relaxed">
                      {constraints || "（未設定）"}
                    </p>
                  </div>
                </div>
              </div>

              {/* 詳細設定（折りたたみ） */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="w-full px-3 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-bold text-slate-800 transition cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    詳細設定（任意・未入力でも生成できます）
                  </span>
                  <span className="text-slate-400">{showAdvanced ? "▲" : "▼"}</span>
                </button>

                {showAdvanced && (
                  <div className="p-3.5 space-y-3 bg-white border-t border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          計画の表示名
                        </label>
                        <input
                          type="text"
                          placeholder="未入力ならテーマの先頭35文字を使用"
                          value={projectTitle}
                          onChange={(e) => setProjectTitle(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          計画の開始日
                        </label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          重点を置く工程
                        </label>
                        <select
                          value={focusPhase}
                          onChange={(e) => setFocusPhase(e.target.value as any)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs cursor-pointer focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="full">全工程をバランス良く</option>
                          <option value="survey">サーベイ・先行研究調査</option>
                          <option value="experiment">実験・実装</option>
                          <option value="analysis">データ解析・考察</option>
                          <option value="writing">論文執筆・推敲</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          タスクの細かさ
                        </label>
                        <select
                          value={taskGranularity}
                          onChange={(e) => setTaskGranularity(e.target.value as any)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs cursor-pointer focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="fine">細かめ（1タスク 1〜3日）</option>
                          <option value="normal">標準（1タスク 3〜5日）</option>
                          <option value="coarse">粗め（1タスク 週単位）</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          指導教員のレビュー待ち日数
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={reviewWaitDays}
                          onChange={(e) => setReviewWaitDays(Number(e.target.value))}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          安全バッファ (%)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="50"
                          value={bufferPercent}
                          onChange={(e) => setBufferPercent(Number(e.target.value))}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1.5">
                        研究に充てられる曜日
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {["月", "火", "水", "木", "金", "土", "日"].map((d) => {
                          const on = workingDays.includes(d);
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => toggleWorkingDay(d)}
                              className={`w-9 h-9 rounded-lg text-xs font-bold transition cursor-pointer border ${
                                on
                                  ? "bg-blue-600 border-blue-600 text-white"
                                  : "bg-slate-50 border-slate-300 text-slate-500 hover:bg-slate-100"
                              }`}
                            >
                              {d}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        現在までの進捗・完了済み事項
                      </label>
                      <textarea
                        rows={2}
                        placeholder="例: 関連研究のサーベイは完了済み。実験環境（PyTorch + NS-3）も構築済み。"
                        value={currentProgress}
                        onChange={(e) => setCurrentProgress(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none leading-relaxed"
                      />
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        記入すると、完了済みの作業はタスクとして生成されません。
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        利用できる設備・データ・環境
                      </label>
                      <input
                        type="text"
                        placeholder="例: A100 GPUサーバ（週20時間まで）、学内の実験室、公開データセット◯◯"
                        value={availableResources}
                        onChange={(e) => setAvailableResources(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        想定されるリスク・不安要素
                      </label>
                      <input
                        type="text"
                        placeholder="例: 実験が失敗した場合の再実行に2週間かかる。就活の面接が3月に入る可能性。"
                        value={risks}
                        onChange={(e) => setRisks(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* AI Rules Note */}
              <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-lg space-y-1 text-[11px] text-slate-600">
                <div className="font-bold text-blue-900 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-blue-600" />
                  AIが自動で考慮するルール
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                  <li>サーベイ→準備→実験→解析→執筆→レビュー→提出の流れ</li>
                  <li>
                    タスクを
                    {taskGranularity === "coarse"
                      ? "週単位"
                      : taskGranularity === "normal"
                      ? "3〜5日"
                      : "1〜3日"}
                    の具体的粒度に分解（曖昧な大タスクを防止）
                  </li>
                  <li>指導教員のレビュー待ち期間（{reviewWaitDays}日）を明示的に確保</li>
                  <li>最終期限手前に全体期間の{bufferPercent}%の安全バッファを自動設定</li>
                  <li>依存関係（dependsOn）を張って着手順を明示</li>
                </ul>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            キャンセル
          </button>
          {!isLoading && (
            <button
              type="submit"
              form="plan-form"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              この内容で計画を追加する
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
