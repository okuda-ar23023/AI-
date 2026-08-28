import React, { useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  PlaneTakeoff,
  Clock,
  Pin,
  Calendar as CalendarIcon,
  X,
  Flag,
  Globe,
  Plus,
  Pencil,
  Trash2,
  Search,
} from "lucide-react";
import {
  Project,
  Task,
  EventEntry,
  ExternalEvent,
  CalendarConnection,
  TaskCategory,
  TaskStatus,
} from "../types";
import {
  formatDateJP,
  formatShortDateJP,
  getTodayString,
  addDays,
  getTaskStatusInfo,
  getCategoryLabel,
} from "../utils/dateUtils";
import { useConfirm } from "./ConfirmDialog";
import { TaskDetailModal } from "./TaskDetailModal";
import { ExternalEventModal } from "./ExternalEventModal";

interface CalendarViewProps {
  project?: Project;
  tasks: Task[];
  events: EventEntry[];
  externalEvents?: ExternalEvent[];
  connections?: CalendarConnection[];
  onSelectEvent: (eventId: string) => void;
  onNavigateToView: (view: any) => void;
  onAddTask: (task: Omit<Task, "id">) => void;
  onUpdateTask: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onUpdateExternalEvents?: (events: ExternalEvent[]) => void;
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

// 時間グリッドの1時間あたりの高さ(px)
const HOUR_HEIGHT = 48;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map((v) => parseInt(v, 10));
  return (h || 0) * 60 + (m || 0);
};

const toHHMM = (minutes: number): string => {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, minutes));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
};

const dateToStr = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
};

interface TaskFormState {
  title: string;
  description: string;
  category: TaskCategory;
  startDate: string;
  dueDate: string;
  startTime: string;
  endTime: string;
  estimatedHours: number;
  status: TaskStatus;
  progress: number;
  isPinned: boolean;
  note: string;
}

const buildForm = (dateStr: string, startTime?: string): TaskFormState => ({
  title: "",
  description: "",
  category: "experiment",
  startDate: dateStr,
  dueDate: dateStr,
  startTime: startTime || "",
  endTime: startTime ? toHHMM(toMinutes(startTime) + 60) : "",
  estimatedHours: 2,
  status: "todo",
  progress: 0,
  isPinned: false,
  note: "",
});

const formFromTask = (task: Task): TaskFormState => ({
  title: task.title,
  description: task.description || "",
  category: task.category,
  startDate: task.startDate,
  dueDate: task.dueDate,
  startTime: task.startTime || "",
  endTime: task.endTime || "",
  estimatedHours: task.estimatedHours,
  status: task.status,
  progress: task.progress,
  isPinned: task.isPinned,
  note: task.note || "",
});

export const CalendarView: React.FC<CalendarViewProps> = ({
  project,
  tasks,
  events,
  externalEvents = [],
  connections = [],
  onSelectEvent,
  onNavigateToView,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onUpdateExternalEvents,
}) => {
  const today = getTodayString();
  const { confirm, confirmDialog } = useConfirm();
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [viewMode, setViewMode] = useState<"month" | "day">("month");
  const [selectedDay, setSelectedDay] = useState<string | null>(today);

  // タスク追加・編集モーダル
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [form, setForm] = useState<TaskFormState>(() => buildForm(today));
  const [formError, setFormError] = useState<string | null>(null);

  // タスクの詳細表示
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  // 連携で取り込んだ外部予定の詳細・編集
  const [detailExternal, setDetailExternal] = useState<ExternalEvent | null>(null);

  const handleSaveExternal = (updated: ExternalEvent) => {
    if (!onUpdateExternalEvents) return;
    onUpdateExternalEvents(externalEvents.map((e) => (e.id === updated.id ? updated : e)));
    setDetailExternal(updated);
  };

  const handleDeleteExternal = (eventId: string) => {
    if (!onUpdateExternalEvents) return;
    onUpdateExternalEvents(externalEvents.filter((e) => e.id !== eventId));
    setDetailExternal(null);
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Navigation handlers
  const handlePrev = () => {
    if (viewMode === "month") {
      setCurrentDate(new Date(year, month - 1, 1));
    } else {
      const d = new Date(currentDate);
      d.setDate(d.getDate() - 1);
      setCurrentDate(d);
    }
  };

  const handleNext = () => {
    if (viewMode === "month") {
      setCurrentDate(new Date(year, month + 1, 1));
    } else {
      const d = new Date(currentDate);
      d.setDate(d.getDate() + 1);
      setCurrentDate(d);
    }
  };

  const handleGoToday = () => {
    setCurrentDate(new Date());
    setSelectedDay(today);
  };

  // ---------- タスク編集モーダル ----------
  const openNewTask = (dateStr: string, startTime?: string) => {
    setEditingTask(null);
    setForm(buildForm(dateStr, startTime));
    setFormError(null);
    setIsEditorOpen(true);
  };

  const openEditTask = (task: Task) => {
    setEditingTask(task);
    setForm(formFromTask(task));
    setFormError(null);
    setIsEditorOpen(true);
  };

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.title.trim()) {
      setFormError("タスク名を入力してください。");
      return;
    }
    if (form.dueDate < form.startDate) {
      setFormError("期限日は開始日以降にしてください。");
      return;
    }
    if (form.startTime && form.endTime && toMinutes(form.endTime) <= toMinutes(form.startTime)) {
      setFormError("終了時刻は開始時刻より後にしてください。");
      return;
    }

    const shared = {
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      estimatedHours: Number(form.estimatedHours) || 1,
      startDate: form.startDate,
      dueDate: form.dueDate,
      startTime: form.startTime || undefined,
      endTime: form.startTime ? form.endTime || undefined : undefined,
      status: form.status,
      progress: Number(form.progress) || 0,
      isPinned: form.isPinned,
      note: form.note.trim() || undefined,
    };

    if (editingTask) {
      onUpdateTask({ ...editingTask, ...shared });
    } else {
      onAddTask({
        ...shared,
        projectId: project?.id || "proj-default",
        dependsOn: [],
        origin: "user",
      });
    }

    setIsEditorOpen(false);
    setEditingTask(null);
  };

  const handleDeleteFromEditor = async () => {
    if (!editingTask) return;
    const ok = await confirm({
      title: "タスクの削除",
      message: `タスク「${editingTask.title}」を削除しますか？\nこの操作は取り消せません。`,
    });
    if (!ok) return;

    onDeleteTask(editingTask.id);
    setIsEditorOpen(false);
    setEditingTask(null);
  };

  // ---------- 月表示のマス目 ----------
  const calendarDays = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const days: { dateStr: string; isCurrentMonth: boolean; dayNumber: number }[] = [];
    const startDayOfWeek = firstDay.getDay();

    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      days.push({ dateStr: dateToStr(d), isCurrentMonth: false, dayNumber: d.getDate() });
    }

    for (let i = 1; i <= lastDay.getDate(); i++) {
      const d = new Date(year, month, i);
      days.push({ dateStr: dateToStr(d), isCurrentMonth: true, dayNumber: i });
    }

    const remaining = 7 - (days.length % 7);
    if (remaining < 7) {
      for (let i = 1; i <= remaining; i++) {
        const d = new Date(year, month + 1, i);
        days.push({ dateStr: dateToStr(d), isCurrentMonth: false, dayNumber: i });
      }
    }
    return days;
  }, [year, month]);

  // ---------- 日表示（昨日・今日・明日の3日間）----------
  const dayColumns = useMemo(() => {
    return [-1, 0, 1].map((offset) => {
      const d = new Date(currentDate);
      d.setDate(currentDate.getDate() + offset);
      const dateStr = dateToStr(d);

      let relLabel = "";
      if (dateStr === today) relLabel = "今日";
      else if (dateStr === addDays(today, -1)) relLabel = "昨日";
      else if (dateStr === addDays(today, 1)) relLabel = "明日";

      return {
        dateStr,
        dayNumber: d.getDate(),
        monthNumber: d.getMonth() + 1,
        weekday: WEEKDAYS[d.getDay()],
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
        isToday: dateStr === today,
        relLabel,
      };
    });
  }, [currentDate, today]);

  // 指定日の「時刻が決まっている」項目（タスク + 学会行程）
  const getTimedItems = (dateStr: string) => {
    const items: {
      key: string;
      kind: "task" | "itinerary";
      title: string;
      startMin: number;
      durationMin: number;
      colorClass: string;
      sub: string;
      task?: Task;
      eventId?: string;
    }[] = [];

    tasks.forEach((t) => {
      if (!t.startTime) return;
      if (!(t.startDate <= dateStr && t.dueDate >= dateStr)) return;

      const startMin = toMinutes(t.startTime);
      const endMin = t.endTime ? toMinutes(t.endTime) : startMin + 60;

      let colorClass = "bg-blue-600 border-blue-700 text-white";
      if (t.status === "done") colorClass = "bg-slate-300 border-slate-400 text-slate-700";
      else if (t.dueDate < today) colorClass = "bg-rose-600 border-rose-700 text-white";
      else if (t.dueDate === dateStr) colorClass = "bg-amber-500 border-amber-600 text-white";

      items.push({
        key: `task-${t.id}-${dateStr}`,
        kind: "task",
        title: t.title,
        startMin,
        durationMin: Math.max(30, endMin - startMin),
        colorClass,
        sub: `${t.startTime}${t.endTime ? `〜${t.endTime}` : ""}`,
        task: t,
      });
    });

    events.forEach((evt) => {
      const day = evt.days.find((d) => d.date === dateStr);
      if (!day) return;
      day.items.forEach((it) => {
        items.push({
          key: `itin-${evt.id}-${it.id}`,
          kind: "itinerary",
          title: it.title,
          startMin: toMinutes(it.time),
          durationMin: Math.max(30, it.durationMinutes || 60),
          colorClass: "bg-indigo-100 border-indigo-400 text-indigo-900",
          sub: `${it.time}・${evt.title}`,
          eventId: evt.id,
        });
      });
    });

    return items.sort((a, b) => a.startMin - b.startMin);
  };

  // 指定日の終日項目
  const getAllDayItems = (dateStr: string) => ({
    dueTasks: tasks.filter((t) => t.dueDate === dateStr && !t.startTime),
    milestones: project?.milestones?.filter((m) => m.dueDate === dateStr) || [],
    dayEvents: events.filter((e) => e.startDate <= dateStr && e.endDate >= dateStr),
    dayExternal: externalEvents.filter((e) => e.startDate <= dateStr && e.endDate >= dateStr),
  });

  // ---------- 右パネル：選択日の詳細 ----------
  const selectedDayItems = useMemo(() => {
    if (!selectedDay) {
      return {
        tasksDue: [],
        tasksActive: [],
        events: [],
        external: [],
        milestones: [],
        adminTodos: [],
      };
    }

    const tasksDue = tasks.filter((t) => t.dueDate === selectedDay);
    const tasksActive = tasks.filter(
      (t) => t.startDate <= selectedDay && t.dueDate >= selectedDay && t.dueDate !== selectedDay
    );
    const activeEvents = events.filter(
      (e) => e.startDate <= selectedDay && e.endDate >= selectedDay
    );
    const activeExternal = externalEvents.filter(
      (e) => e.startDate <= selectedDay && e.endDate >= selectedDay
    );
    const msList = project?.milestones?.filter((m) => m.dueDate === selectedDay) || [];

    const adminTodosList: { eventTitle: string; todo: any }[] = [];
    events.forEach((evt) => {
      evt.adminTodos.forEach((todo) => {
        if (todo.dueDate === selectedDay) {
          adminTodosList.push({ eventTitle: evt.title, todo });
        }
      });
    });

    return {
      tasksDue,
      tasksActive,
      events: activeEvents,
      external: activeExternal,
      milestones: msList,
      adminTodos: adminTodosList,
    };
  }, [selectedDay, tasks, events, externalEvents, project]);

  const headerTitle =
    viewMode === "month"
      ? `${year}年 ${month + 1}月`
      : `${dayColumns[0].monthNumber}/${dayColumns[0].dayNumber} 〜 ${dayColumns[2].monthNumber}/${dayColumns[2].dayNumber}`;

  return (
    <div className="space-y-6 pb-16">
      {/* Calendar Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-50 text-blue-700 rounded-lg">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">{headerTitle}</h2>
            <p className="text-xs text-slate-500 font-medium">
              {viewMode === "month"
                ? "研究タスク期限・作業期間と外部カレンダー・学会出張の重ね合わせ表示"
                : "昨日・今日・明日の3日間を時間単位で表示。空き時間をクリックするとタスクを追加できます"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* View Mode Toggle */}
          <div className="bg-slate-100 p-0.5 rounded-lg flex text-xs font-medium">
            <button
              onClick={() => setViewMode("month")}
              className={`px-3 py-1.5 rounded-md transition cursor-pointer ${
                viewMode === "month"
                  ? "bg-white text-blue-700 font-bold shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              月表示
            </button>
            <button
              onClick={() => setViewMode("day")}
              className={`px-3 py-1.5 rounded-md transition cursor-pointer ${
                viewMode === "day"
                  ? "bg-white text-blue-700 font-bold shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              日表示 (3日)
            </button>
          </div>

          {/* Add Task */}
          <button
            onClick={() => openNewTask(selectedDay || today)}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            タスクを追加
          </button>

          {/* Navigation buttons */}
          <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
            <button
              onClick={handleGoToday}
              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-md transition cursor-pointer"
            >
              今日
            </button>
            <button
              onClick={handlePrev}
              className="p-1.5 hover:bg-slate-100 rounded-md text-slate-600 transition cursor-pointer"
              title="前へ"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleNext}
              className="p-1.5 hover:bg-slate-100 rounded-md text-slate-600 transition cursor-pointer"
              title="次へ"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Calendar + Selected Day Sheet */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: The Calendar */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {viewMode === "month" ? (
            <>
              {/* Weekday Headers */}
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-bold text-slate-600 py-2.5">
                <span className="text-red-500">日</span>
                <span>月</span>
                <span>火</span>
                <span>水</span>
                <span>木</span>
                <span>金</span>
                <span className="text-blue-600">土</span>
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-200 min-h-[500px]">
                {calendarDays.map((dayObj) => {
                  const { dateStr, isCurrentMonth, dayNumber } = dayObj;
                  const isToday = dateStr === today;
                  const isSelected = dateStr === selectedDay;

                  const dayTasksDue = tasks.filter((t) => t.dueDate === dateStr);
                  const dayEvents = events.filter(
                    (e) => e.startDate <= dateStr && e.endDate >= dateStr
                  );
                  const dayExternal = externalEvents.filter(
                    (e) => e.startDate <= dateStr && e.endDate >= dateStr
                  );
                  const dayMilestones =
                    project?.milestones?.filter((m) => m.dueDate === dateStr) || [];

                  return (
                    <div
                      key={dateStr}
                      onClick={() => setSelectedDay(dateStr)}
                      className={`group p-1.5 transition flex flex-col justify-between cursor-pointer min-h-[90px] ${
                        !isCurrentMonth
                          ? "bg-slate-50/60 text-slate-400"
                          : "bg-white text-slate-800 hover:bg-slate-50/80"
                      } ${isToday ? "bg-red-50/40" : ""} ${
                        isSelected ? "ring-2 ring-blue-500 ring-inset bg-blue-50/30" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-xs font-bold inline-block w-5 h-5 rounded-full text-center leading-5 ${
                            isToday
                              ? "bg-red-500 text-white"
                              : isSelected
                              ? "bg-blue-600 text-white"
                              : ""
                          }`}
                        >
                          {dayNumber}
                        </span>

                        <div className="flex items-center gap-0.5">
                          {/* 日付セルから直接タスクを追加 */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openNewTask(dateStr);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-blue-100 text-blue-600 transition cursor-pointer"
                            title={`${dateStr} にタスクを追加`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>

                          {dayEvents.length > 0 && (
                            <span className="w-2 h-2 rounded-full bg-blue-600" title="学会・出張" />
                          )}
                          {dayExternal.length > 0 && (
                            <span
                              className="w-2 h-2 rounded-full bg-purple-500"
                              title="外部連携カレンダー予定"
                            />
                          )}
                          {dayMilestones.length > 0 && (
                            <span
                              className="w-2 h-2 rounded-full bg-orange-400"
                              title="マイルストーン期限"
                            />
                          )}
                          {dayTasksDue.length > 0 && (
                            <span className="w-2 h-2 rounded-full bg-red-500" title="タスク期限" />
                          )}
                        </div>
                      </div>

                      {/* Day Content Badges */}
                      <div className="space-y-1 my-1 flex-1 overflow-hidden">
                        {dayExternal.slice(0, 1).map((ext) => (
                          <div
                            key={ext.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailExternal(ext);
                            }}
                            className="text-[10px] font-bold bg-purple-100 text-purple-900 px-1 py-0.5 rounded truncate flex items-center gap-0.5 border border-purple-200 hover:bg-purple-200 cursor-pointer"
                            title={`${ext.title}（クリックで詳細）`}
                          >
                            <Globe className="w-2.5 h-2.5 shrink-0 text-purple-600" />
                            <span className="truncate">{ext.title}</span>
                          </div>
                        ))}

                        {dayEvents.slice(0, 1).map((evt) => (
                          <div
                            key={evt.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectEvent(evt.id);
                              onNavigateToView("events");
                            }}
                            className="text-[10px] font-bold bg-blue-100 text-blue-800 px-1 py-0.5 rounded truncate flex items-center gap-0.5 hover:bg-blue-200 cursor-pointer"
                            title={`${evt.title}（クリックで行程表へ）`}
                          >
                            <PlaneTakeoff className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{evt.title}</span>
                          </div>
                        ))}

                        {dayMilestones.slice(0, 1).map((ms) => (
                          <div
                            key={ms.id}
                            className="text-[10px] font-bold bg-orange-100 text-orange-900 px-1 py-0.5 rounded truncate flex items-center gap-0.5"
                          >
                            <Flag className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{ms.title}</span>
                          </div>
                        ))}

                        {dayTasksDue.slice(0, 2).map((t) => {
                          const statusInfo = getTaskStatusInfo(t.status, t.dueDate, today);
                          return (
                            <div
                              key={t.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditTask(t);
                              }}
                              className={`text-[9px] font-medium px-1 py-0.5 rounded truncate border cursor-pointer hover:brightness-95 ${statusInfo.badgeClass}`}
                              title={`${t.title}（クリックで編集）`}
                            >
                              {t.title}
                            </div>
                          );
                        })}

                        {dayTasksDue.length > 2 && (
                          <div className="text-[9px] text-slate-400 pl-1 font-semibold">
                            +{dayTasksDue.length - 2}件
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* ===== 日表示（3日間の時間割）===== */
            <div className="flex flex-col">
              {/* 日付ヘッダー */}
              <div
                className="grid border-b border-slate-200 bg-slate-50"
                style={{ gridTemplateColumns: `56px repeat(3, 1fr)` }}
              >
                <div className="border-r border-slate-200" />
                {dayColumns.map((col) => (
                  <div
                    key={col.dateStr}
                    onClick={() => setSelectedDay(col.dateStr)}
                    className={`px-2 py-2 text-center border-r border-slate-200 cursor-pointer transition ${
                      col.isToday ? "bg-red-50" : "hover:bg-slate-100"
                    } ${selectedDay === col.dateStr ? "ring-2 ring-blue-500 ring-inset" : ""}`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span
                        className={`text-xs font-bold ${
                          col.isWeekend ? "text-rose-500" : "text-slate-600"
                        }`}
                      >
                        {col.monthNumber}/{col.dayNumber}（{col.weekday}）
                      </span>
                      {col.relLabel && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                            col.isToday
                              ? "bg-red-500 text-white"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {col.relLabel}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* 終日行 */}
              <div
                className="grid border-b-2 border-slate-300 bg-slate-50/60"
                style={{ gridTemplateColumns: `56px repeat(3, 1fr)` }}
              >
                <div className="border-r border-slate-200 px-1 py-2 text-[10px] font-bold text-slate-500 text-center">
                  終日
                </div>
                {dayColumns.map((col) => {
                  const allDay = getAllDayItems(col.dateStr);
                  const isEmpty =
                    allDay.dueTasks.length === 0 &&
                    allDay.milestones.length === 0 &&
                    allDay.dayEvents.length === 0 &&
                    allDay.dayExternal.length === 0;

                  return (
                    <div
                      key={col.dateStr}
                      className="border-r border-slate-200 p-1 space-y-1 min-h-[52px]"
                    >
                      {allDay.dayExternal.map((ext) => (
                        <div
                          key={ext.id}
                          onClick={() => setDetailExternal(ext)}
                          className="text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-200 px-1.5 py-0.5 rounded truncate flex items-center gap-1 hover:bg-purple-200 cursor-pointer"
                          title={`${ext.title}（クリックで詳細・編集）`}
                        >
                          <Globe className="w-2.5 h-2.5 shrink-0 text-purple-600" />
                          <span className="truncate">{ext.title}</span>
                        </div>
                      ))}

                      {allDay.dayEvents.map((evt) => (
                        <div
                          key={evt.id}
                          onClick={() => {
                            onSelectEvent(evt.id);
                            onNavigateToView("events");
                          }}
                          className="text-[10px] font-bold bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded truncate flex items-center gap-1 cursor-pointer hover:bg-blue-200"
                          title={`${evt.title}（クリックで行程表へ）`}
                        >
                          <PlaneTakeoff className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{evt.title}</span>
                        </div>
                      ))}

                      {allDay.milestones.map((ms) => (
                        <div
                          key={ms.id}
                          className="text-[10px] font-bold bg-orange-100 text-orange-900 px-1.5 py-0.5 rounded truncate flex items-center gap-1"
                          title={ms.title}
                        >
                          <Flag className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{ms.title}</span>
                        </div>
                      ))}

                      {allDay.dueTasks.map((t) => {
                        const statusInfo = getTaskStatusInfo(t.status, t.dueDate, today);
                        return (
                          <div
                            key={t.id}
                            onClick={() => openEditTask(t)}
                            className={`text-[10px] font-medium px-1.5 py-0.5 rounded truncate border cursor-pointer hover:brightness-95 flex items-center gap-1 ${statusInfo.badgeClass}`}
                            title={`${t.title}（期限・時刻未設定／クリックで編集）`}
                          >
                            {t.isPinned && <Pin className="w-2.5 h-2.5 shrink-0" />}
                            <span className="truncate">{t.title}</span>
                          </div>
                        );
                      })}

                      {isEmpty && (
                        <button
                          onClick={() => openNewTask(col.dateStr)}
                          className="w-full text-[10px] text-slate-300 hover:text-blue-600 py-1 cursor-pointer transition"
                        >
                          + 終日タスク
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 時間グリッド */}
              <div className="overflow-y-auto max-h-[560px]">
                <div
                  className="grid relative"
                  style={{ gridTemplateColumns: `56px repeat(3, 1fr)` }}
                >
                  {/* 時刻ラベル列 */}
                  <div className="border-r border-slate-200">
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        style={{ height: HOUR_HEIGHT }}
                        className="border-b border-slate-100 text-[10px] text-slate-400 text-right pr-1.5 pt-0.5 font-mono"
                      >
                        {String(h).padStart(2, "0")}:00
                      </div>
                    ))}
                  </div>

                  {/* 各日の列 */}
                  {dayColumns.map((col) => {
                    const timedItems = getTimedItems(col.dateStr);

                    return (
                      <div key={col.dateStr} className="border-r border-slate-200 relative">
                        {/* 1時間ごとの空きスロット（クリックで追加） */}
                        {HOURS.map((h) => (
                          <div
                            key={h}
                            style={{ height: HOUR_HEIGHT }}
                            onClick={() => openNewTask(col.dateStr, `${String(h).padStart(2, "0")}:00`)}
                            className={`border-b border-slate-100 cursor-pointer transition hover:bg-blue-50/60 ${
                              col.isToday ? "bg-red-50/20" : ""
                            }`}
                            title={`${col.monthNumber}/${col.dayNumber} ${String(h).padStart(2, "0")}:00 にタスクを追加`}
                          />
                        ))}

                        {/* 配置された項目 */}
                        {timedItems.map((item) => {
                          const top = (item.startMin / 60) * HOUR_HEIGHT;
                          const height = Math.max(22, (item.durationMin / 60) * HOUR_HEIGHT - 2);

                          return (
                            <div
                              key={item.key}
                              onClick={() => {
                                if (item.kind === "task" && item.task) {
                                  openEditTask(item.task);
                                } else if (item.eventId) {
                                  onSelectEvent(item.eventId);
                                  onNavigateToView("events");
                                }
                              }}
                              style={{ top, height, left: "2px", right: "2px" }}
                              className={`absolute rounded-md border px-1.5 py-0.5 overflow-hidden cursor-pointer hover:brightness-95 shadow-2xs ${item.colorClass}`}
                              title={`${item.sub}\n${item.title}${
                                item.kind === "task" ? "\n（クリックで編集）" : "\n（クリックで行程表へ）"
                              }`}
                            >
                              <div className="text-[10px] font-bold leading-tight truncate">
                                {item.title}
                              </div>
                              <div className="text-[9px] opacity-80 truncate">{item.sub}</div>
                            </div>
                          );
                        })}

                        {/* 現在時刻ライン */}
                        {col.isToday && (
                          <div
                            className="absolute left-0 right-0 border-t-2 border-red-500 pointer-events-none z-10"
                            style={{
                              top:
                                ((new Date().getHours() * 60 + new Date().getMinutes()) / 60) *
                                HOUR_HEIGHT,
                            }}
                          >
                            <span className="absolute -left-0.5 -top-1 w-2 h-2 rounded-full bg-red-500" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Col: Selected Day Detail Panel */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <span className="text-[11px] font-semibold text-blue-700 uppercase tracking-wider">
                選択日の予定詳細
              </span>
              <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                {selectedDay ? formatDateJP(selectedDay) : "日付を選択してください"}
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              {selectedDay === today && (
                <span className="text-[10px] font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                  本日
                </span>
              )}
              {selectedDay && (
                <button
                  onClick={() => openNewTask(selectedDay)}
                  className="p-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 transition cursor-pointer"
                  title="この日にタスクを追加"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* External Calendar Events Section */}
          {selectedDayItems.external && selectedDayItems.external.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-purple-600" />
                外部連携カレンダーの予定 ({selectedDayItems.external.length}件)
              </div>
              <div className="space-y-2">
                {selectedDayItems.external.map((ext) => (
                  <div
                    key={ext.id}
                    onClick={() => setDetailExternal(ext)}
                    title="クリックで詳細・編集"
                    className="p-3 rounded-lg bg-purple-50/70 border border-purple-200 hover:border-purple-400 space-y-1 text-xs cursor-pointer transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold text-purple-950">{ext.title}</h4>
                      <span className="text-[9px] font-bold bg-purple-200 text-purple-800 px-1.5 py-0.2 rounded shrink-0">
                        外部同期
                      </span>
                    </div>
                    {ext.location && (
                      <p className="text-[11px] text-purple-800">📍 場所: {ext.location}</p>
                    )}
                    {ext.description && (
                      <p className="text-[11px] text-slate-600 whitespace-pre-line line-clamp-3">
                        {ext.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Conference Events Section */}
          {selectedDayItems.events.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                <PlaneTakeoff className="w-3.5 h-3.5 text-blue-600" />
                学会・出張期間中
              </div>
              {selectedDayItems.events.map((evt) => {
                const daySchedule = evt.days.find((d) => d.date === selectedDay);
                return (
                  <div
                    key={evt.id}
                    className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-bold text-slate-900">{evt.title}</h4>
                      <button
                        onClick={() => {
                          onSelectEvent(evt.id);
                          onNavigateToView("events");
                        }}
                        className="text-[11px] font-bold text-blue-600 hover:underline shrink-0 cursor-pointer"
                      >
                        行程表へ
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-600">📍 会場: {evt.venue}</div>

                    {daySchedule && (
                      <div className="pt-2 border-t border-blue-100 space-y-1">
                        <span className="text-[10px] font-semibold text-blue-800 block">
                          当日の主要行動 ({daySchedule.items.length}件):
                        </span>
                        {daySchedule.items.slice(0, 3).map((item) => (
                          <div key={item.id} className="text-[11px] text-slate-700 flex gap-1.5">
                            <span className="font-mono text-slate-500 shrink-0">{item.time}</span>
                            <span className="truncate">{item.title}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Milestones on this day */}
          {selectedDayItems.milestones.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-orange-900 flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5 text-orange-600" />
                マイルストーン達成期限
              </div>
              {selectedDayItems.milestones.map((ms) => (
                <div
                  key={ms.id}
                  className="p-2.5 rounded-lg bg-orange-50 border border-orange-200 text-xs font-semibold text-orange-950"
                >
                  {ms.title}
                  <p className="text-[11px] text-orange-800 font-normal mt-0.5">{ms.description}</p>
                </div>
              ))}
            </div>
          )}

          {/* Admin Checklist Due */}
          {selectedDayItems.adminTodos.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">事務手続き期限</div>
              {selectedDayItems.adminTodos.map(({ eventTitle, todo }) => (
                <div
                  key={todo.id}
                  className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-center justify-between"
                >
                  <div>
                    <span className="font-medium text-slate-800">{todo.title}</span>
                    <span className="block text-[10px] text-slate-500">{eventTitle}</span>
                  </div>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                      todo.done ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                    }`}
                  >
                    {todo.done ? "済" : "未完了"}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Tasks Due on this day */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              当日期限のタスク ({selectedDayItems.tasksDue.length}件)
            </div>
            {selectedDayItems.tasksDue.length === 0 ? (
              <p className="text-xs text-slate-400">当日期限のタスクはありません。</p>
            ) : (
              <div className="space-y-2">
                {selectedDayItems.tasksDue.map((t) => {
                  const statusInfo = getTaskStatusInfo(t.status, t.dueDate, today);
                  const cat = getCategoryLabel(t.category);
                  return (
                    <div
                      key={t.id}
                      className="p-2.5 rounded-lg border border-slate-200 bg-white shadow-2xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${cat.color}`}
                        >
                          {cat.label}
                        </span>
                        <div className="flex items-center gap-1">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${statusInfo.badgeClass}`}
                          >
                            {statusInfo.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDetailTask(t)}
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-blue-600 transition cursor-pointer"
                            title="詳細を表示"
                          >
                            <Search className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditTask(t)}
                            className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-blue-600 transition cursor-pointer"
                            title="このタスクを編集"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <h5 className="text-xs font-bold text-slate-900">{t.title}</h5>
                      <div className="text-[10px] text-slate-500 flex justify-between">
                        <span>
                          {t.startTime
                            ? `${t.startTime}${t.endTime ? `〜${t.endTime}` : ""}`
                            : `所要時間: ${t.estimatedHours}h`}
                        </span>
                        <span>進捗: {t.progress}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active tasks during this day */}
          {selectedDayItems.tasksActive.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-600">
                作業期間中のタスク ({selectedDayItems.tasksActive.length}件)
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {selectedDayItems.tasksActive.map((t) => (
                  <div
                    key={t.id}
                    className="group p-2 rounded-md bg-slate-50 hover:bg-slate-100 text-[11px] text-slate-700 flex justify-between items-center gap-1 transition"
                  >
                    <button
                      type="button"
                      onClick={() => setDetailTask(t)}
                      className="truncate text-left flex-1 min-w-0 hover:text-blue-700 hover:underline cursor-pointer"
                      title={`${t.title}\n\nクリックで詳細を表示`}
                    >
                      {t.title}
                    </button>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      〜{formatShortDateJP(t.dueDate)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditTask(t)}
                      className="p-0.5 rounded text-slate-300 hover:text-blue-600 hover:bg-white transition cursor-pointer shrink-0"
                      title="このタスクを編集"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ===== タスク追加・編集モーダル ===== */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setIsEditorOpen(false)}
        >
          <form
            onSubmit={handleSubmitTask}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-bold text-sm text-slate-900">
                {editingTask ? "タスクを編集" : "タスクを追加"}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">タスク名 *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="例: 実験結果のグラフ作成"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">内容</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">開始日</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">期限日</label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">開始時刻</label>
                  <input
                    type="time"
                    value={form.startTime}
                    onChange={(e) => {
                      const startTime = e.target.value;
                      setForm({
                        ...form,
                        startTime,
                        endTime:
                          startTime && !form.endTime
                            ? toHHMM(toMinutes(startTime) + 60)
                            : form.endTime,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">終了時刻</label>
                  <input
                    type="time"
                    value={form.endTime}
                    disabled={!form.startTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 -mt-1">
                時刻を空欄にすると「終日」扱いになり、日表示の終日行に表示されます。
              </p>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">カテゴリ</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as TaskCategory })
                    }
                    className="w-full px-2 py-2 border border-slate-300 rounded-lg cursor-pointer"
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
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">状態</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}
                    className="w-full px-2 py-2 border border-slate-300 rounded-lg cursor-pointer"
                  >
                    <option value="todo">未着手</option>
                    <option value="doing">進行中</option>
                    <option value="done">完了</option>
                    <option value="blocked">停滞</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">所要(h)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={form.estimatedHours}
                    onChange={(e) =>
                      setForm({ ...form, estimatedHours: Number(e.target.value) })
                    }
                    className="w-full px-2 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    進捗: {form.progress}%
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={form.progress}
                    onChange={(e) => setForm({ ...form, progress: Number(e.target.value) })}
                    className="w-full cursor-pointer"
                  />
                </div>
                <label className="flex items-center gap-2 pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPinned}
                    onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
                    className="rounded cursor-pointer"
                  />
                  <span className="font-semibold text-slate-700">
                    AI再調整で動かさない（固定）
                  </span>
                </label>
              </div>

              {formError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                  {formError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              {editingTask ? (
                <button
                  type="button"
                  onClick={handleDeleteFromEditor}
                  className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  削除
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition cursor-pointer"
                >
                  {editingTask ? "変更を保存" : "追加する"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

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
        onDelete={(taskId) => {
          onDeleteTask(taskId);
          setDetailTask(null);
        }}
      />

      {/* 連携で取り込んだ外部予定の詳細・編集 */}
      <ExternalEventModal
        event={detailExternal}
        connections={connections}
        today={today}
        onClose={() => setDetailExternal(null)}
        onSave={handleSaveExternal}
        onDelete={handleDeleteExternal}
      />

      {confirmDialog}
    </div>
  );
};
