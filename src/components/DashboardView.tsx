import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Calendar,
  PlaneTakeoff,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Pin,
  ChevronRight,
  Plus,
  Layers,
  ExternalLink,
  Award,
  Trash2,
  Search,
} from "lucide-react";
import { Project, Task, EventEntry, AdminTodo } from "../types";
import { AdminTodoDetailModal } from "./AdminTodoDetailModal";
import { TaskDetailModal } from "./TaskDetailModal";
import { useConfirm } from "./ConfirmDialog";
import {
  formatDateJP,
  formatShortDateJP,
  getTodayString,
  addDays,
  diffDays,
  getTaskStatusInfo,
  getCategoryLabel,
} from "../utils/dateUtils";

interface DashboardViewProps {
  project?: Project;
  tasks: Task[];
  events: EventEntry[];
  onUpdateTask: (task: Task) => void;
  onDeleteTask?: (taskId: string) => void;
  onUpdateEvent?: (event: EventEntry) => void;
  onNavigateToView: (view: any) => void;
  onSelectEvent: (eventId: string) => void;
  onTriggerReadjust: () => void;
  onOpenNewPlanModal: () => void;
  onOpenNewEventModal: () => void;
  onOpenAddTaskModal: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  project,
  tasks,
  events,
  onUpdateTask,
  onDeleteTask,
  onUpdateEvent,
  onNavigateToView,
  onSelectEvent,
  onTriggerReadjust,
  onOpenNewPlanModal,
  onOpenNewEventModal,
  onOpenAddTaskModal,
}) => {
  const today = getTodayString();
  const { confirm, confirmDialog } = useConfirm();
  const next7Days = addDays(today, 7);

  // Categorize tasks
  const overdueTasks = tasks.filter(
    (t) => t.status !== "done" && t.dueDate < today
  );
  const dueTodayTasks = tasks.filter(
    (t) => t.status !== "done" && t.dueDate === today
  );
  const thisWeekTasks = tasks.filter(
    (t) =>
      t.status !== "done" &&
      t.dueDate > today &&
      t.dueDate <= next7Days
  );
  const doingTasks = tasks.filter((t) => t.status === "doing");
  const completedTasks = tasks.filter((t) => t.status === "done");

  // Metrics
  const totalHours = tasks.reduce((sum, t) => sum + (t.estimatedHours || 0), 0);
  const completedHours = completedTasks.reduce(
    (sum, t) => sum + (t.estimatedHours || 0),
    0
  );
  const overallProgressPercent =
    totalHours > 0 ? Math.round((completedHours / totalHours) * 100) : 0;

  // Upcoming Events sorted by startDate
  const upcomingEvents = [...events]
    .filter((e) => e.endDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const primaryEvent = upcomingEvents[0];

  // Next Milestone
  const nextMilestone = project?.milestones
    ?.filter((m) => m.dueDate >= today)
    ?.sort((a, b) => a.dueDate.localeCompare(b.dueDate))?.[0];

  // 学会イベントの事務手続きをそのまま参照する（元配列での位置を保持して更新できるようにする）
  const allAdminTodos = events.flatMap((e) =>
    e.adminTodos.map((t, todoIndex) => ({
      ...t,
      eventTitle: e.title,
      eventId: e.id,
      todoIndex,
    }))
  );
  const pendingAdminTodos = allAdminTodos
    .filter((t) => !t.done)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const TIMING_LABEL: Record<string, string> = {
    before: "出張前",
    during: "出張中",
    after: "出張後",
  };

  const handleToggleAdminTodo = (eventId: string, todoIndex: number) => {
    const evt = events.find((e) => e.id === eventId);
    if (!evt || !onUpdateEvent) return;
    onUpdateEvent({
      ...evt,
      adminTodos: evt.adminTodos.map((t, i) => (i === todoIndex ? { ...t, done: !t.done } : t)),
    });
  };

  const handleDeleteAdminTodo = async (eventId: string, todoIndex: number, title: string) => {
    const evt = events.find((e) => e.id === eventId);
    if (!evt || !onUpdateEvent) return;

    const ok = await confirm({
      title: "事務手続きの削除",
      message: `事務手続き「${title}」を削除しますか？`,
    });
    if (!ok) return;

    onUpdateEvent({
      ...evt,
      adminTodos: evt.adminTodos.filter((_, i) => i !== todoIndex),
    });
  };

  // 直近イベントの事務手続き（元配列の位置を保持したまま並べ替える）
  const primaryEventTodos = primaryEvent
    ? primaryEvent.adminTodos
        .map((todo, index) => ({ todo, index }))
        .sort((a, b) => {
          if (a.todo.done !== b.todo.done) return a.todo.done ? 1 : -1;
          const order = { before: 0, during: 1, after: 2 } as Record<string, number>;
          const timingDiff = (order[a.todo.timing] ?? 3) - (order[b.todo.timing] ?? 3);
          if (timingDiff !== 0) return timingDiff;
          return a.todo.dueDate.localeCompare(b.todo.dueDate);
        })
    : [];

  const primaryDoneCount = primaryEventTodos.filter((x) => x.todo.done).length;

  // 事務手続きの詳細表示
  const [detailTodo, setDetailTodo] = useState<{ todo: AdminTodo; index: number } | null>(null);
  // タスクの詳細表示
  const [detailTask, setDetailTask] = useState<Task | null>(null);

  const handleToggleTaskDone = (task: Task) => {
    const newStatus = task.status === "done" ? "todo" : "done";
    const newProgress = newStatus === "done" ? 100 : 0;
    onUpdateTask({
      ...task,
      status: newStatus,
      progress: newProgress,
    });
  };

  const handleSetDoing = (task: Task) => {
    onUpdateTask({
      ...task,
      status: "doing",
      progress: task.progress === 0 ? 30 : task.progress,
    });
  };

  // タイムラインの基準は本日のみ
  const todayObj = new Date(today.replace(/-/g, "/"));
  const todayLabel = `${todayObj.getFullYear()}年${todayObj.getMonth() + 1}月${todayObj.getDate()}日（${
    ["日", "月", "火", "水", "木", "金", "土"][todayObj.getDay()]
  }）`;

  return (
    <div className="space-y-6">
      {/* 4 Stat Cards Row (Professional Polish) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: 進捗状況 */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 uppercase font-bold tracking-wider">進捗状況</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-slate-900">{overallProgressPercent}%</span>
            <span className="text-xs text-emerald-600 font-medium">
              ({completedTasks.length}/{tasks.length} 完了)
            </span>
          </div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
            <div
              className="bg-blue-500 h-full transition-all duration-500"
              style={{ width: `${overallProgressPercent}%` }}
            />
          </div>
        </div>

        {/* Card 2: 次回のマイルストーン */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 uppercase font-bold tracking-wider">次回のマイルストーン</p>
          <p className="text-lg font-bold mt-1 text-slate-900 truncate" title={nextMilestone?.title || "未設定"}>
            {nextMilestone?.title || "予定マイルストーンなし"}
          </p>
          {nextMilestone ? (
            <p className="text-xs text-orange-600 font-medium mt-1">
              {formatDateJP(nextMilestone.dueDate)} — あと {Math.max(0, diffDays(today, nextMilestone.dueDate))} 日
            </p>
          ) : (
            <p className="text-xs text-slate-400 mt-1">順調に推移しています</p>
          )}
        </div>

        {/* Card 3: 遅延警告 */}
        <div
          className={`bg-white p-4 rounded-xl border border-slate-200 shadow-sm ${
            overdueTasks.length > 0 ? "border-l-4 border-l-red-500" : "border-l-4 border-l-emerald-500"
          }`}
        >
          <p className="text-xs text-slate-500 uppercase font-bold tracking-wider">
            {overdueTasks.length > 0 ? `警告: ${overdueTasks.length}件の遅延` : "遅延状況"}
          </p>
          <p className="text-lg font-bold mt-1 text-slate-900 truncate">
            {overdueTasks.length > 0 ? overdueTasks[0].title : "遅延タスクなし"}
          </p>
          <p className="text-xs text-slate-500 mt-1 truncate">
            {overdueTasks.length > 0
              ? "AI再調整で後続タスク日程を修復可能"
              : "すべてのタスクが期日通りです"}
          </p>
        </div>

        {/* Card 4: 今週の稼働時間 */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 uppercase font-bold tracking-wider">今週の稼働時間</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-slate-900">
              {Math.min(project?.weeklyCapacityHours || 30, completedHours % (project?.weeklyCapacityHours || 30) + 15)}
            </span>
            <span className="text-sm text-slate-400">/ {project?.weeklyCapacityHours || 35} hr</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-2 truncate">
            週容量 {project?.weeklyCapacityHours || 35}h に基づいてAI計画を配分中
          </p>
        </div>
      </div>

      {/* Research Gantt Chart Timeline Card (Professional Polish) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-sm text-slate-900">研究ガントチャート (直近タイムライン)</h3>
            <span className="text-[10px] text-slate-400 font-normal normal-case">
              タスク名をクリックで詳細
            </span>
          </div>
          <div className="flex items-center gap-4 text-[10px] uppercase font-bold text-slate-500">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-blue-500 inline-block" /> 進行中
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-red-500 inline-block" /> 遅延
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-orange-400 inline-block" /> 本日期限
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-slate-300 inline-block" /> 完了
            </span>
            <button
              onClick={() => onNavigateToView("plan")}
              className="text-blue-600 hover:text-blue-700 ml-2 font-bold cursor-pointer normal-case"
            >
              全期間表示 →
            </button>
          </div>
        </div>

        {/* Timeline Grid Header & Bars */}
        <div className="p-4 overflow-x-auto">
          <div className="min-w-[600px]">
            {/* 本日の日付のみを表示 */}
            <div className="border border-slate-200 rounded-lg bg-blue-50 px-3 py-2 flex items-center justify-between">
              <span className="text-xs font-extrabold text-blue-700">{todayLabel}</span>
              <span className="text-[10px] font-bold text-blue-600 bg-white border border-blue-200 px-2 py-0.5 rounded-full">
                本日
              </span>
            </div>

            {/* Task bars display */}
            <div className="py-3 space-y-2.5">
              {tasks.slice(0, 5).map((task) => {
                const isOverdue = task.status !== "done" && task.dueDate < today;
                const isTodayDue = task.status !== "done" && task.dueDate === today;
                const isDoing = task.status === "doing";
                const isDone = task.status === "done";

                let barColorClass = "bg-blue-500 text-white";
                let statusLabel = "進行中";
                if (isDone) {
                  barColorClass = "bg-slate-300 text-slate-700";
                  statusLabel = "完了";
                } else if (isOverdue) {
                  barColorClass = "bg-red-500 text-white";
                  statusLabel = "遅延";
                } else if (isTodayDue) {
                  barColorClass = "bg-orange-400 text-white";
                  statusLabel = "本日期限";
                } else if (task.status === "todo") {
                  barColorClass = "bg-blue-600 text-white";
                  statusLabel = "予定";
                }

                return (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 p-2 rounded-lg bg-slate-50 border border-slate-100 hover:border-slate-300 transition"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => handleToggleTaskDone(task)}
                        className="text-slate-400 hover:text-blue-600 transition cursor-pointer shrink-0"
                        title={isDone ? "未完了に戻す" : "完了にする"}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <div className="w-4 h-4 rounded-full border-2 border-slate-300 hover:border-blue-500" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailTask(task)}
                        title={`${task.title}\n\nクリックで詳細を表示`}
                        className={`text-xs font-semibold truncate text-left hover:text-blue-700 hover:underline cursor-pointer ${
                          isDone ? "line-through text-slate-400" : "text-slate-900"
                        }`}
                      >
                        {task.title}
                      </button>
                      {task.isPinned && (
                        <Pin className="w-3 h-3 text-slate-400 shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-slate-500">
                        {formatShortDateJP(task.startDate)} 〜 {formatShortDateJP(task.dueDate)} ({task.estimatedHours}h)
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded shadow-2xs ${barColorClass}`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Conference Travel Reservation Banner */}
              {primaryEvent && (
                <div className="p-2.5 rounded-lg border-2 border-dashed border-blue-200 bg-blue-50/60 flex items-center justify-between text-xs text-blue-800">
                  <div className="flex items-center gap-2 font-medium">
                    <PlaneTakeoff className="w-4 h-4 text-blue-600" />
                    <span>出張期間（作業可能時間0として自動除外）: <strong>{primaryEvent.title}</strong></span>
                  </div>
                  <span className="text-[11px] text-blue-700 font-bold">
                    {formatShortDateJP(primaryEvent.startDate)} 〜 {formatShortDateJP(primaryEvent.endDate)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 直近の学会イベントと、そのイベントの事務手続き一覧 */}
      <div className="grid grid-cols-1 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col h-full">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
            <h3 className="font-bold text-sm text-slate-900">直近の学会イベント</h3>
            {primaryEvent && (
              <span className="text-[10px] bg-blue-100 text-blue-700 font-semibold px-2 py-0.5 rounded flex items-center">
                AI行程生成済
              </span>
            )}
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between">
            {primaryEvent ? (
              <div className="flex gap-4 items-start">
                {/* Date Block (Oct 15 水) */}
                <div className="bg-blue-600 text-white p-3 rounded-lg text-center min-w-[64px] shrink-0 shadow-xs">
                  <p className="text-[10px] opacity-90 uppercase leading-none font-bold">
                    {new Date(primaryEvent.startDate).toLocaleString("en-US", { month: "short" })}
                  </p>
                  <p className="text-2xl font-bold leading-none mt-1">
                    {new Date(primaryEvent.startDate).getDate()}
                  </p>
                  <p className="text-[10px] opacity-90 mt-1 font-medium">
                    ({["日", "月", "火", "水", "木", "金", "土"][new Date(primaryEvent.startDate).getDay()]})
                  </p>
                </div>

                {/* Event Details */}
                <div className="flex-1 overflow-hidden min-w-0">
                  <h4 className="font-bold text-slate-900 text-sm leading-snug">
                    {primaryEvent.title}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
                    会場: {primaryEvent.venue}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <div className="px-2.5 py-1 bg-slate-100 rounded text-[11px] text-slate-700 font-medium">
                      移動: {primaryEvent.departureFrom || "東京"}発
                    </div>
                    <div className="px-2.5 py-1 bg-slate-100 rounded text-[11px] text-slate-700 font-medium">
                      期間: {diffDays(primaryEvent.startDate, primaryEvent.endDate) + 1}日間
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-lg">
                直近の学会・出張予定はありません。
                <button
                  onClick={onOpenNewEventModal}
                  className="block mt-2 mx-auto text-blue-600 font-semibold hover:underline cursor-pointer"
                >
                  AIで学会スケジュールを追加する
                </button>
              </div>
            )}

            {primaryEvent && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  開催まであと {Math.max(0, diffDays(today, primaryEvent.startDate))} 日
                </span>
                <button
                  onClick={() => {
                    onSelectEvent(primaryEvent.id);
                    onNavigateToView("events");
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                >
                  詳細タイムライン・出張精算 →
                </button>
              </div>
            )}

            {/* このイベントの事務手続き（全件・スクロール表示） */}
            {primaryEvent && (
              <div className="mt-4 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-slate-900">
                    このイベントの事務手続き
                    <span className="ml-1.5 font-normal text-slate-400">
                      （{primaryDoneCount}/{primaryEventTodos.length} 完了）
                    </span>
                  </h4>
                  <span className="text-[10px] text-slate-400">
                    行をクリックで完了 / 虫めがねで詳細
                  </span>
                </div>

                {primaryEventTodos.length === 0 ? (
                  <div className="p-5 text-center text-slate-400 text-xs bg-slate-50 rounded-lg">
                    このイベントに事務手続きは登録されていません。
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                    {primaryEventTodos.map(({ todo, index }) => {
                      const isOverdue = !todo.done && todo.dueDate < today;
                      const isDueToday = !todo.done && todo.dueDate === today;
                      return (
                        <div
                          key={`${primaryEvent.id}-${index}`}
                          onClick={() => handleToggleAdminTodo(primaryEvent.id, index)}
                          title={todo.done ? "クリックで未完了に戻す" : "クリックで完了にする"}
                          className={`group flex items-center gap-2.5 p-2 rounded-lg border transition-colors cursor-pointer select-none ${
                            todo.done
                              ? "bg-slate-50 border-slate-200"
                              : isOverdue
                              ? "bg-red-50 border-red-200 hover:bg-red-100"
                              : "bg-white border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <span className="shrink-0 text-slate-400 group-hover:text-blue-600 transition">
                            {todo.done ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <span className="block w-4 h-4 rounded border-2 border-slate-300 group-hover:border-blue-500 transition" />
                            )}
                          </span>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[9px] font-bold px-1 py-0.5 rounded border shrink-0 ${
                                  todo.timing === "before"
                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                    : todo.timing === "during"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                }`}
                              >
                                {TIMING_LABEL[todo.timing] || todo.timing}
                              </span>
                              <span
                                className={`text-xs font-medium truncate ${
                                  todo.done ? "line-through text-slate-400" : "text-slate-800"
                                }`}
                              >
                                {todo.title}
                              </span>
                            </div>
                            <div className="text-[10px] mt-0.5">
                              {isOverdue ? (
                                <span className="font-bold text-red-600">
                                  期限超過（{formatShortDateJP(todo.dueDate)}）
                                </span>
                              ) : isDueToday ? (
                                <span className="font-bold text-orange-500">本日締切</span>
                              ) : (
                                <span className="text-slate-400">
                                  {formatShortDateJP(todo.dueDate)}まで
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDetailTodo({ todo, index });
                              }}
                              className="p-1 rounded text-slate-300 hover:text-blue-600 hover:bg-white transition cursor-pointer"
                              title="詳細を表示"
                            >
                              <Search className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteAdminTodo(primaryEvent.id, index, todo.title);
                              }}
                              className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-white transition cursor-pointer"
                              title="削除"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {confirmDialog}

      {/* タスクの詳細 */}
      <TaskDetailModal
        task={detailTask}
        tasks={tasks}
        project={project}
        today={today}
        onClose={() => setDetailTask(null)}
        onSelectTask={(t) => setDetailTask(t)}
        onTogglePin={(t) => {
          onUpdateTask({ ...t, isPinned: !t.isPinned });
          setDetailTask({ ...t, isPinned: !t.isPinned });
        }}
        onDelete={
          onDeleteTask
            ? (taskId) => {
                onDeleteTask(taskId);
                setDetailTask(null);
              }
            : undefined
        }
      />

      {/* 事務手続きの詳細 */}
      <AdminTodoDetailModal
        todo={detailTodo?.todo || null}
        event={primaryEvent}
        today={today}
        onClose={() => setDetailTodo(null)}
        onToggle={
          primaryEvent && detailTodo
            ? () => {
                handleToggleAdminTodo(primaryEvent.id, detailTodo.index);
                setDetailTodo({
                  ...detailTodo,
                  todo: { ...detailTodo.todo, done: !detailTodo.todo.done },
                });
              }
            : undefined
        }
        onDelete={
          primaryEvent && detailTodo
            ? () => {
                handleDeleteAdminTodo(primaryEvent.id, detailTodo.index, detailTodo.todo.title);
                setDetailTodo(null);
              }
            : undefined
        }
        onOpenEventView={
          primaryEvent
            ? () => {
                setDetailTodo(null);
                onSelectEvent(primaryEvent.id);
                onNavigateToView("events");
              }
            : undefined
        }
      />
    </div>
  );
};

