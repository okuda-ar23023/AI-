import React, { useState, useMemo } from "react";
import {
  Sparkles,
  Pin,
  Calendar,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  Clock,
  Flag,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  ChevronDown,
  Layers,
  ExternalLink,
  X,
  ArrowRight,
} from "lucide-react";
import { Project, Task, Milestone, TaskStatus, TaskCategory } from "../types";
import {
  formatDateJP,
  formatShortDateJP,
  getTodayString,
  addDays,
  diffDays,
  getTaskStatusInfo,
  getCategoryLabel,
} from "../utils/dateUtils";
import { TaskDetailModal } from "./TaskDetailModal";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

interface ResearchPlanViewProps {
  project?: Project;
  tasks: Task[];
  onUpdateTask: (task: Task) => void;
  onAddTask: (task: Omit<Task, "id">) => void;
  onDeleteTask: (taskId: string) => void;
  onUpdateProject: (project: Project) => void;
  onTriggerReadjust: () => void;
  onOpenNewPlanModal: () => void;
}

export const ResearchPlanView: React.FC<ResearchPlanViewProps> = ({
  project,
  tasks,
  onUpdateTask,
  onAddTask,
  onDeleteTask,
  onUpdateProject,
  onTriggerReadjust,
  onOpenNewPlanModal,
}) => {
  const today = getTodayString();
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [viewScale, setViewScale] = useState<"day" | "week">("day");
  // 詳細表示の対象
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [detailMilestone, setDetailMilestone] = useState<Milestone | null>(null);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);

  // New task form state
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCategory, setNewCategory] = useState<TaskCategory>("experiment");
  const [newHours, setNewHours] = useState(10);
  const [newStartDate, setNewStartDate] = useState(today);
  const [newDueDate, setNewDueDate] = useState(addDays(today, 5));
  const [newMilestoneId, setNewMilestoneId] = useState("");

  // Timeline Range calculation for Gantt Chart
  const { minDate, maxDate, totalDays, datesArray } = useMemo(() => {
    if (tasks.length === 0) {
      const start = addDays(today, -7);
      const end = addDays(today, 60);
      const days = Math.max(1, diffDays(start, end) + 1);
      const arr = Array.from({ length: days }, (_, i) => addDays(start, i));
      return { minDate: start, maxDate: end, totalDays: days, datesArray: arr };
    }

    let min = today;
    let max = project?.finalDeadline || addDays(today, 30);

    tasks.forEach((t) => {
      if (t.startDate && t.startDate < min) min = t.startDate;
      if (t.dueDate && t.dueDate > max) max = t.dueDate;
    });

    if (project?.finalDeadline && project.finalDeadline > max) {
      max = project.finalDeadline;
    }

    // Add padding days
    const paddedMin = addDays(min, -3);
    const paddedMax = addDays(max, 5);
    const days = Math.max(1, diffDays(paddedMin, paddedMax) + 1);
    const arr = Array.from({ length: days }, (_, i) => addDays(paddedMin, i));

    return { minDate: paddedMin, maxDate: paddedMax, totalDays: days, datesArray: arr };
  }, [tasks, project, today]);

  // ガントの列定義。日表示は1日1列、週表示は日曜始まりで1週1列にまとめる
  const ganttColumns = useMemo(() => {
    if (viewScale === "day") {
      return datesArray.map((dateStr) => {
        const d = new Date(dateStr.replace(/-/g, "/"));
        return {
          key: dateStr,
          start: dateStr,
          end: dateStr,
          mainLabel: String(d.getDate()),
          subLabel: `(${WEEKDAYS[d.getDay()]})`,
          topLabel: d.getDate() === 1 ? `${d.getMonth() + 1}月` : "",
          isToday: dateStr === today,
          isWeekend: d.getDay() === 0 || d.getDay() === 6,
        };
      });
    }

    const cols: {
      key: string;
      start: string;
      end: string;
      mainLabel: string;
      subLabel: string;
      topLabel: string;
      isToday: boolean;
      isWeekend: boolean;
    }[] = [];

    let i = 0;
    while (i < datesArray.length) {
      const startStr = datesArray[i];
      const startD = new Date(startStr.replace(/-/g, "/"));
      // 日曜始まり。週の途中から始まる場合は、その週の残り日数だけを1列にする
      const take = Math.min(7 - startD.getDay(), datesArray.length - i);
      const endStr = datesArray[i + take - 1];
      const endD = new Date(endStr.replace(/-/g, "/"));

      cols.push({
        key: `week-${startStr}`,
        start: startStr,
        end: endStr,
        mainLabel: `${startD.getMonth() + 1}/${startD.getDate()}(${WEEKDAYS[startD.getDay()]})`,
        subLabel: `〜${endD.getMonth() + 1}/${endD.getDate()}(${WEEKDAYS[endD.getDay()]})`,
        topLabel: startD.getDate() <= 7 ? `${startD.getMonth() + 1}月` : "",
        isToday: startStr <= today && today <= endStr,
        isWeekend: false,
      });
      i += take;
    }
    return cols;
  }, [datesArray, viewScale, today]);

  const totalCols = ganttColumns.length;

  // タスクの期間を、現在の表示スケールの列インデックスに変換する
  const getBarPlacement = (startDate: string, dueDate: string) => {
    let startIdx = ganttColumns.findIndex((c) => c.end >= startDate);
    if (startIdx < 0) startIdx = 0;

    let endIdx = -1;
    for (let i = ganttColumns.length - 1; i >= 0; i--) {
      if (ganttColumns[i].start <= dueDate) {
        endIdx = i;
        break;
      }
    }
    if (endIdx < startIdx) endIdx = startIdx;

    return { startIdx, span: endIdx - startIdx + 1 };
  };

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (filterCategory !== "all" && t.category !== filterCategory) return false;
      if (filterStatus !== "all") {
        if (filterStatus === "overdue") {
          return t.status !== "done" && t.dueDate < today;
        }
        if (filterStatus !== t.status) return false;
      }
      return true;
    });
  }, [tasks, filterCategory, filterStatus, today]);

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !project) return;

    onAddTask({
      projectId: project.id,
      milestoneId: newMilestoneId || undefined,
      title: newTitle.trim(),
      description: newDesc.trim(),
      category: newCategory,
      estimatedHours: Number(newHours) || 8,
      startDate: newStartDate,
      dueDate: newDueDate,
      status: "todo",
      progress: 0,
      dependsOn: [],
      isPinned: false,
      origin: "user",
    });

    setNewTitle("");
    setNewDesc("");
    setIsAddingTask(false);
  };

  const handleTogglePin = (task: Task) => {
    onUpdateTask({
      ...task,
      isPinned: !task.isPinned,
    });
  };

  const handleDateChange = (task: Task, field: "startDate" | "dueDate", value: string) => {
    if (!value) return;
    const updated = { ...task, [field]: value };
    // ensure dueDate >= startDate
    if (field === "startDate" && value > task.dueDate) {
      updated.dueDate = value;
    } else if (field === "dueDate" && value < task.startDate) {
      updated.startDate = value;
    }
    onUpdateTask(updated);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Project Header Card */}
      {project ? (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                  {project.field}
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  最終期限: <strong className="text-slate-800">{formatDateJP(project.finalDeadline)}</strong>
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  • 週稼働: <strong className="text-slate-800">{project.weeklyCapacityHours}時間</strong>
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">{project.title}</h2>
              <p className="text-xs text-slate-600 leading-relaxed mt-1">
                <strong>研究ゴール:</strong> {project.goal}
              </p>
              {project.constraints && (
                <p className="text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md inline-block border border-amber-200 mt-1">
                  ⚠️ 制約条件: {project.constraints}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={onTriggerReadjust}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                AIで計画全体を再調整
              </button>
              <button
                onClick={onOpenNewPlanModal}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg transition cursor-pointer"
              >
                テーマ再入力 / 新規立案
              </button>
            </div>
          </div>

          {/* Milestones Horizontal Bar */}
          {project.milestones && project.milestones.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5 text-blue-600" />
                主要マイルストーン ({project.milestones.length}件)
                <span className="font-normal text-[11px] text-slate-400">
                  — カードをクリックで構成タスクと達成率を表示
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {project.milestones.map((ms, idx) => {
                  const isPast = ms.dueDate < today;
                  return (
                    <div
                      key={ms.id}
                      onClick={() => setDetailMilestone(ms)}
                      title="クリックで詳細を表示"
                      className={`p-3 rounded-lg border text-xs transition cursor-pointer ${
                        isPast
                          ? "bg-slate-50 border-slate-200 opacity-70 hover:opacity-100"
                          : "bg-blue-50/40 border-blue-100 hover:border-blue-300 hover:bg-blue-50"
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded font-mono">
                          MS {idx + 1}
                        </span>
                        <span className="text-[11px] text-blue-700 font-medium">
                          {formatDateJP(ms.dueDate)}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 mt-1.5 line-clamp-1" title={ms.title}>
                        {ms.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1" title={ms.description}>
                        {ms.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* 2. Custom CSS Grid Gantt Chart Section */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-600" />
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                ガントチャート (CSS Grid式 軽量タイムライン)
              </h3>
              <p className="text-[11px] text-slate-500">
                タスク名またはバーをクリックすると、依存関係を含む詳細を表示します
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Scale Toggle */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium">
              <button
                onClick={() => setViewScale("day")}
                className={`px-2.5 py-1 rounded-md transition ${
                  viewScale === "day"
                    ? "bg-white text-blue-700 font-bold shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                日表示
              </button>
              <button
                onClick={() => setViewScale("week")}
                className={`px-2.5 py-1 rounded-md transition ${
                  viewScale === "week"
                    ? "bg-white text-blue-700 font-bold shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                週表示
              </button>
            </div>

            {/* Legend */}
            <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-500 pl-2 border-l border-slate-200">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-500" /> 遅延
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-orange-400" /> 本日期限
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-500" /> 進行中
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-300" /> 完了
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" /> 予定
              </span>
            </div>
          </div>
        </div>

        {/* CSS Grid Scrollable Container */}
        <div className="border border-slate-200 rounded-lg overflow-x-auto bg-slate-50/50">
          <div
            className="min-w-[800px]"
            style={{
              display: "grid",
              gridTemplateColumns: `240px repeat(${totalCols}, minmax(${
                viewScale === "day" ? "32px" : "88px"
              }, 1fr))`,
            }}
          >
            {/* Header: Task Title Column */}
            <div className="sticky left-0 z-20 bg-slate-100 p-2.5 text-xs font-bold text-slate-700 border-r border-b border-slate-200 flex items-center justify-between">
              <span>タスク名称 / 担当区分</span>
              <span className="text-[10px] text-slate-400">期間</span>
            </div>

            {/* Header: Date Columns */}
            {ganttColumns.map((col, idx) => (
              <div
                key={col.key}
                className={`p-1 text-center border-b border-r border-slate-200 text-[10px] flex flex-col justify-between ${
                  col.isToday
                    ? "bg-rose-100/80 font-bold text-rose-800"
                    : col.isWeekend
                    ? "bg-slate-100 text-slate-500"
                    : "bg-white text-slate-700"
                }`}
                title={
                  viewScale === "week"
                    ? `${formatDateJP(col.start)} 〜 ${formatDateJP(col.end)}`
                    : formatDateJP(col.start)
                }
              >
                <span className="font-mono text-[9px] opacity-75">
                  {idx === 0
                    ? `${new Date(col.start.replace(/-/g, "/")).getMonth() + 1}月`
                    : col.topLabel}
                </span>
                <span className="font-semibold">{col.mainLabel}</span>
                <span className="text-[9px] opacity-70">{col.subLabel}</span>
              </div>
            ))}

            {/* Task Rows */}
            {filteredTasks.map((task) => {
              const statusInfo = getTaskStatusInfo(task.status, task.dueDate, today);
              const cat = getCategoryLabel(task.category);

              // 表示スケール（日 / 週）の列単位でバーの開始位置と長さを求める
              const { startIdx, span } = getBarPlacement(task.startDate, task.dueDate);

              // Color mapping for task bar
              let barBg = "bg-emerald-500 text-white";
              if (task.status === "done") barBg = "bg-slate-400 text-slate-100";
              else if (task.dueDate < today) barBg = "bg-rose-600 text-white";
              else if (task.dueDate === today) barBg = "bg-amber-500 text-white";
              else if (task.status === "doing") barBg = "bg-blue-600 text-white";

              return (
                <React.Fragment key={task.id}>
                  {/* Left Column: Sticky Task Info */}
                  <div className="sticky left-0 z-10 bg-white p-2 border-r border-b border-slate-200 flex items-center justify-between gap-1.5 shadow-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        {task.isPinned && (
                          <Pin className="w-3 h-3 text-amber-600 shrink-0" title="AI再調整固定" />
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailTask(task)}
                          className="text-xs font-semibold text-slate-800 truncate text-left hover:text-blue-700 hover:underline cursor-pointer"
                          title={`${task.title}\n\nクリックで詳細を表示`}
                        >
                          {task.title}
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mt-0.5">
                        <span className={`px-1 py-0.2 rounded border ${cat.color}`}>
                          {cat.label}
                        </span>
                        <span>{task.estimatedHours}h</span>
                        <span>({task.progress}%)</span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleTogglePin(task)}
                      className={`p-1 rounded transition ${
                        task.isPinned
                          ? "bg-amber-100 text-amber-700"
                          : "text-slate-300 hover:text-slate-600"
                      }`}
                      title={task.isPinned ? "固定を解除" : "AI再調整で動かさないように固定"}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Right Column: Timeline track with placed bar */}
                  <div
                    className="border-b border-slate-200 relative h-10 flex items-center bg-white/60"
                    style={{ gridColumn: `2 / span ${totalCols}` }}
                  >
                    {/* Background grid vertical lines */}
                    <div
                      className="absolute inset-0 grid pointer-events-none"
                      style={{ gridTemplateColumns: `repeat(${totalCols}, 1fr)` }}
                    >
                      {ganttColumns.map((col) => (
                        <div
                          key={col.key}
                          className={`border-r border-slate-100 ${
                            col.isToday ? "bg-rose-500/10 border-r-2 border-r-rose-400" : ""
                          }`}
                        />
                      ))}
                    </div>

                    {/* The Task Gantt Bar */}
                    <div
                      onClick={() => setDetailTask(task)}
                      className={`absolute h-7 rounded-md px-2 flex items-center justify-between text-[11px] font-semibold shadow-xs transition-all cursor-pointer hover:brightness-110 hover:ring-2 hover:ring-blue-400 ${barBg} ${
                        task.isPinned ? "ring-2 ring-amber-400" : ""
                      }`}
                      style={{
                        left: `${(startIdx / totalCols) * 100}%`,
                        width: `${Math.max(1.2, (span / totalCols) * 100)}%`,
                      }}
                      title={`${task.title}\n期間: ${formatDateJP(task.startDate)} 〜 ${formatDateJP(
                        task.dueDate
                      )}\n所要時間: ${task.estimatedHours}時間\n進捗: ${
                        task.progress
                      }%\n\nクリックで詳細を表示`}
                    >
                      <span className="truncate pr-1">{task.title}</span>
                      <span className="text-[9px] font-mono opacity-90 shrink-0">
                        {task.estimatedHours}h
                      </span>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Task Management List & Inline Date Adjustments */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-slate-900">
              タスク一覧と日付調整 (全 {filteredTasks.length}件)
            </h3>
            <p className="text-xs text-slate-500">
              各タスクの日付・進捗・ピン留めを直接編集できます。日程を変更するとAI再調整で後続タスクを最適化できます。
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filter Status */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              aria-label="ステータスで絞り込み"
              className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-700"
            >
              <option value="all">すべての状態</option>
              <option value="overdue">遅延タスクのみ</option>
              <option value="doing">進行中のみ</option>
              <option value="todo">未着手のみ</option>
              <option value="done">完了のみ</option>
            </select>

            {/* Filter Category */}
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              aria-label="カテゴリで絞り込み"
              className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-700"
            >
              <option value="all">すべてのカテゴリ</option>
              <option value="survey">文献・サーベイ</option>
              <option value="experiment">実験・実装</option>
              <option value="analysis">データ解析</option>
              <option value="writing">論文執筆</option>
              <option value="admin">事務・申請</option>
              <option value="presentation">発表準備</option>
            </select>

            <button
              onClick={() => setIsAddingTask(!isAddingTask)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              手動でタスク追加
            </button>
          </div>
        </div>

        {/* Add Task Collapsible Form */}
        {isAddingTask && (
          <form
            onSubmit={handleCreateTask}
            className="p-4 bg-slate-50 rounded-xl border border-blue-200 space-y-3"
          >
            <div className="font-bold text-xs text-blue-900">新しいタスクを追加</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  タスク名 *
                </label>
                <input
                  type="text"
                  required
                  placeholder="例: NS-3のトポロジシミュレーション実行"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  カテゴリ
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="survey">文献・サーベイ</option>
                  <option value="experiment">実験・実装</option>
                  <option value="analysis">データ解析</option>
                  <option value="writing">論文執筆</option>
                  <option value="admin">事務・申請</option>
                  <option value="presentation">発表準備</option>
                  <option value="other">その他</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  開始日 (YYYY-MM-DD)
                </label>
                <input
                  type="date"
                  required
                  value={newStartDate}
                  onChange={(e) => setNewStartDate(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  期限日 (YYYY-MM-DD)
                </label>
                <input
                  type="date"
                  required
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  想定時間 (h)
                </label>
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={newHours}
                  onChange={(e) => setNewHours(Number(e.target.value))}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  所属マイルストーン
                </label>
                <select
                  value={newMilestoneId}
                  onChange={(e) => setNewMilestoneId(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2"
                >
                  <option value="">なし</option>
                  {project?.milestones?.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                作業内容の説明・成果物
              </label>
              <input
                type="text"
                placeholder="タスクの具体的な内容や達成基準"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsAddingTask(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-lg transition"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition"
              >
                タスクを登録
              </button>
            </div>
          </form>
        )}

        {/* Task Cards Table */}
        <div className="space-y-2.5">
          {filteredTasks.map((task) => {
            const statusInfo = getTaskStatusInfo(task.status, task.dueDate, today);
            const cat = getCategoryLabel(task.category);

            return (
              <div
                key={task.id}
                className={`p-3.5 rounded-xl border transition ${
                  task.status === "done"
                    ? "bg-slate-50/80 border-slate-200"
                    : statusInfo.key === "overdue"
                    ? "bg-red-50/40 border-red-200 hover:border-red-300"
                    : "bg-white border-slate-200 hover:border-blue-200"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  {/* Left info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusInfo.badgeClass}`}>
                        {statusInfo.label}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded border ${cat.color}`}>
                        {cat.label}
                      </span>
                      {task.isPinned && (
                        <span className="text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded flex items-center gap-1">
                          <Pin className="w-2.5 h-2.5" />
                          固定中
                        </span>
                      )}
                      {task.origin === "ai" && (
                        <span className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                          AI生成
                        </span>
                      )}
                    </div>

                    <h4 className={`text-xs font-bold text-slate-900 mt-1.5 ${task.status === "done" ? "line-through text-slate-400" : ""}`}>
                      {task.title}
                    </h4>

                    {task.description && (
                      <p className="text-[11px] text-slate-500 mt-0.5">{task.description}</p>
                    )}

                    {task.sourceUrl && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-blue-600">
                        <span className="text-slate-500">参照元:</span>
                        <a
                          href={task.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium hover:underline inline-flex items-center gap-0.5"
                          title="新規タブで参照元Webページを開く"
                        >
                          <span>{task.sourceName || "参照リンク"}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}

                    {task.dependsOn && task.dependsOn.length > 0 && (
                      <div className="text-[10px] text-slate-400 mt-1">
                        先行タスク依存: {task.dependsOn.join(", ")}
                      </div>
                    )}
                  </div>

                  {/* Middle / Right: Direct Date Inputs & Controls */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                    {/* Inline Start & Due Dates */}
                    <div className="flex items-center gap-1.5 text-xs">
                      <div className="space-y-0.5">
                        <span className="text-[10px] text-slate-400 block">開始日</span>
                        <input
                          type="date"
                          value={task.startDate}
                          onChange={(e) => handleDateChange(task, "startDate", e.target.value)}
                          className="text-xs bg-slate-50 border border-slate-300 rounded px-1.5 py-1 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                      <span className="text-slate-400 pt-3">→</span>
                      <div className="space-y-0.5">
                        <span className="text-[10px] text-slate-400 block">期限日</span>
                        <input
                          type="date"
                          value={task.dueDate}
                          onChange={(e) => handleDateChange(task, "dueDate", e.target.value)}
                          className="text-xs bg-slate-50 border border-slate-300 rounded px-1.5 py-1 focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    {/* Estimated Hours */}
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400 block">時間</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="1"
                          max="200"
                          value={task.estimatedHours}
                          onChange={(e) =>
                            onUpdateTask({ ...task, estimatedHours: Number(e.target.value) || 1 })
                          }
                          className="w-14 text-xs bg-slate-50 border border-slate-300 rounded px-1.5 py-1 text-center"
                        />
                        <span className="text-[10px] text-slate-500">h</span>
                      </div>
                    </div>

                    {/* Status Selector */}
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400 block">状態</span>
                      <select
                        value={task.status}
                        onChange={(e) => {
                          const s = e.target.value as TaskStatus;
                          onUpdateTask({
                            ...task,
                            status: s,
                            progress: s === "done" ? 100 : s === "doing" && task.progress === 0 ? 30 : task.progress,
                          });
                        }}
                        className="text-xs bg-slate-50 border border-slate-300 rounded px-2 py-1"
                      >
                        <option value="todo">未着手</option>
                        <option value="doing">進行中</option>
                        <option value="done">完了</option>
                        <option value="blocked">保留</option>
                      </select>
                    </div>

                    {/* Pin Toggle Button */}
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400 block text-center">固定</span>
                      <button
                        onClick={() => handleTogglePin(task)}
                        className={`p-1.5 rounded-lg border transition ${
                          task.isPinned
                            ? "bg-amber-100 border-amber-300 text-amber-800"
                            : "bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-700"
                        }`}
                        title={task.isPinned ? "固定解除" : "AI再調整で動かないよう固定"}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Delete Task */}
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-slate-400 block text-center">削除</span>
                      <button
                        onClick={() => onDeleteTask(task.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                        title="タスクを削除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ===== タスク詳細モーダル（共通コンポーネント） ===== */}
      <TaskDetailModal
        task={detailTask}
        tasks={tasks}
        project={project}
        today={today}
        onClose={() => setDetailTask(null)}
        onSelectTask={(t) => setDetailTask(t)}
        onSelectMilestone={(ms) => {
          setDetailTask(null);
          setDetailMilestone(ms);
        }}
        onTogglePin={(t) => {
          handleTogglePin(t);
          setDetailTask({ ...t, isPinned: !t.isPinned });
        }}
        onDelete={(taskId) => {
          onDeleteTask(taskId);
          setDetailTask(null);
        }}
      />

      {/* ===== マイルストーン詳細モーダル ===== */}
      {detailMilestone &&
        (() => {
          const ms = detailMilestone;
          const linked = tasks.filter((t) => t.milestoneId === ms.id);
          const doneCount = linked.filter((t) => t.status === "done").length;
          const rate = linked.length > 0 ? Math.round((doneCount / linked.length) * 100) : 0;
          const daysLeft = diffDays(today, ms.dueDate);

          return (
            <div
              className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
              onClick={() => setDetailMilestone(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl"
              >
                <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200">
                  <div className="min-w-0 space-y-1.5">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-600 text-white inline-flex items-center gap-1">
                      <Flag className="w-2.5 h-2.5" />
                      マイルストーン
                    </span>
                    <h3 className="text-base font-bold text-slate-900">{ms.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailMilestone(null)}
                    className="p-1 rounded hover:bg-slate-100 text-slate-500 shrink-0 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 space-y-4 text-xs">
                  {ms.description && (
                    <div>
                      <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                        達成基準
                      </h4>
                      <p className="text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                        {ms.description}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[10px] text-slate-500">達成期限</div>
                      <div className="font-bold text-slate-900">{formatDateJP(ms.dueDate)}</div>
                    </div>
                    <div
                      className={`p-2.5 rounded-lg border ${
                        daysLeft < 0
                          ? "bg-rose-50 border-rose-200"
                          : daysLeft <= 7
                          ? "bg-amber-50 border-amber-200"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <div className="text-[10px] text-slate-500">残り</div>
                      <div className="font-bold text-slate-900">
                        {daysLeft < 0
                          ? `${Math.abs(daysLeft)}日 超過`
                          : daysLeft === 0
                          ? "本日"
                          : `あと ${daysLeft}日`}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                        紐づくタスクの達成率
                      </h4>
                      <span className="font-bold text-slate-900">
                        {doneCount}/{linked.length} 件（{rate}%）
                      </span>
                    </div>
                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          rate >= 100 ? "bg-emerald-500" : "bg-blue-600"
                        }`}
                        style={{ width: `${rate}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-500 uppercase tracking-wider text-[10px] mb-1">
                      構成タスク
                    </h4>
                    {linked.length === 0 ? (
                      <p className="text-slate-400">
                        このマイルストーンに紐づくタスクはまだありません。
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {linked.map((t) => {
                          const si = getTaskStatusInfo(t.status, t.dueDate, today);
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setDetailMilestone(null);
                                setDetailTask(t);
                              }}
                              className="w-full text-left p-2.5 rounded-lg bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900 truncate">
                                  {t.title}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${si.badgeClass}`}
                                >
                                  {si.label}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5 flex justify-between">
                                <span>
                                  {formatShortDateJP(t.startDate)} 〜{" "}
                                  {formatShortDateJP(t.dueDate)}
                                </span>
                                <span>
                                  {t.estimatedHours}h / {t.progress}%
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end p-4 border-t border-slate-200 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setDetailMilestone(null)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-700 transition cursor-pointer"
                  >
                    閉じる
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
};
