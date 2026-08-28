import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Navigation, NavView } from "./components/Navigation";
import { DashboardView } from "./components/DashboardView";
import { ResearchPlanView } from "./components/ResearchPlanView";
import { CalendarView } from "./components/CalendarView";
import { EventDetailView } from "./components/EventDetailView";
import { CalendarSyncView } from "./components/CalendarSyncView";
import { ReadjustmentModal } from "./components/ReadjustmentModal";
import { PlanGeneratorModal } from "./components/PlanGeneratorModal";
import { EventGeneratorModal } from "./components/EventGeneratorModal";
import { WorkloadSettingsModal } from "./components/WorkloadSettingsModal";
import { useConfirm } from "./components/ConfirmDialog";
import {
  Project,
  Task,
  EventEntry,
  ReadjustmentProposal,
  CalendarConnection,
  ExternalEvent,
  SyncLink,
  SyncLogEntry,
  AppSettings,
  DEFAULT_APP_SETTINGS,
  PlanTemplate,
  EventTemplate,
  BUILTIN_PLAN_TEMPLATES,
  BUILTIN_EVENT_TEMPLATES,
} from "./types";
import {
  loadAppState,
  saveAppState,
  resetToSampleData,
  getDefaultConnections,
} from "./utils/storage";
import { getTodayString, formatDateJP, diffDays } from "./utils/dateUtils";
import { requestAIReadjustSchedule } from "./services/aiService";
import { CheckCircle2, AlertCircle, Info, Sparkles, X, PlusCircle, RotateCcw } from "lucide-react";

export default function App() {
  const [activeView, setActiveView] = useState<NavView>("dashboard");
  // 研究計画は複数保持し、表示中のものを activeProjectId で切り替える
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<EventEntry[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string | undefined>(undefined);

  // 全計画に共通する稼働時間・制約
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  // 生成条件のテンプレート
  const [planTemplates, setPlanTemplates] = useState<PlanTemplate[]>(BUILTIN_PLAN_TEMPLATES);
  const [eventTemplates, setEventTemplates] = useState<EventTemplate[]>(BUILTIN_EVENT_TEMPLATES);

  const project = projects.find((p) => p.id === activeProjectId) || projects[0];

  // 各画面には表示中プロジェクトのタスクだけを渡す
  const activeTasks = useMemo(
    () => (project ? tasks.filter((t) => t.projectId === project.id) : []),
    [tasks, project]
  );

  // Calendar Sync States
  const [connections, setConnections] = useState<CalendarConnection[]>([]);
  const [externalEvents, setExternalEvents] = useState<ExternalEvent[]>([]);
  const [syncLinks, setSyncLinks] = useState<SyncLink[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);

  const today = getTodayString();
  const { confirm, confirmDialog } = useConfirm();

  // 初期ロードが完了するまで自動保存を走らせないためのフラグ
  const hasLoadedRef = useRef(false);

  // Modals state
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isWorkloadModalOpen, setIsWorkloadModalOpen] = useState(false);
  const [isReadjustModalOpen, setIsReadjustModalOpen] = useState(false);
  const [readjustProposal, setReadjustProposal] = useState<ReadjustmentProposal | null>(null);
  const [isReadjustLoading, setIsReadjustLoading] = useState(false);

  // Toast notification state
  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      setToast({ type, message });
      setTimeout(() => {
        setToast((curr) => (curr?.message === message ? null : curr));
      }, 4000);
    },
    []
  );

  // Initialize state from LocalStorage or Sample Data
  useEffect(() => {
    const loaded = loadAppState();
    setProjects(loaded.projects || []);
    setActiveProjectId(loaded.activeProjectId || loaded.projects?.[0]?.id || "");
    setTasks(loaded.tasks || []);
    setEvents(loaded.events || []);
    setSettings(loaded.settings || DEFAULT_APP_SETTINGS);
    setPlanTemplates(loaded.planTemplates || BUILTIN_PLAN_TEMPLATES);
    setEventTemplates(loaded.eventTemplates || BUILTIN_EVENT_TEMPLATES);
    setConnections(loaded.connections || getDefaultConnections());
    setExternalEvents(loaded.externalEvents || []);
    setSyncLinks(loaded.syncLinks || []);
    setSyncLogs(loaded.syncLogs || []);

    if (loaded.events && loaded.events.length > 0) {
      setSelectedEventId(loaded.events[0].id);
    }

    hasLoadedRef.current = true;
  }, []);

  // 状態が変わったら自動保存する。
  // 各ハンドラから個別に保存すると、1つの操作で複数の状態を更新したときに
  // 古いクロージャの値で上書きが起き、削除や無効化がリロードで元に戻ってしまう。
  useEffect(() => {
    if (!hasLoadedRef.current) return; // 初期ロードが終わるまでは保存しない
    saveAppState({
      projects,
      activeProjectId,
      tasks,
      events,
      settings,
      planTemplates,
      eventTemplates,
      connections,
      externalEvents,
      syncLinks,
      syncLogs,
      lastUpdated: new Date().toISOString(),
    });
  }, [
    projects,
    activeProjectId,
    tasks,
    events,
    settings,
    planTemplates,
    eventTemplates,
    connections,
    externalEvents,
    syncLinks,
    syncLogs,
  ]);

  // テンプレートの保存（同名・同IDは上書き、既定に設定した場合は他を解除）
  const handleSavePlanTemplate = (template: PlanTemplate) => {
    setPlanTemplates((prev) => {
      const exists = prev.some((t) => t.id === template.id);
      const next = exists
        ? prev.map((t) => (t.id === template.id ? template : t))
        : [...prev, template];
      return template.isDefault
        ? next.map((t) => ({ ...t, isDefault: t.id === template.id }))
        : next;
    });
    showToast(`テンプレート「${template.name}」を保存しました`);
  };

  const handleDeletePlanTemplate = (templateId: string) => {
    setPlanTemplates((prev) => prev.filter((t) => t.id !== templateId));
    showToast("テンプレートを削除しました", "info");
  };

  const handleSaveEventTemplate = (template: EventTemplate) => {
    setEventTemplates((prev) => {
      const exists = prev.some((t) => t.id === template.id);
      const next = exists
        ? prev.map((t) => (t.id === template.id ? template : t))
        : [...prev, template];
      return template.isDefault
        ? next.map((t) => ({ ...t, isDefault: t.id === template.id }))
        : next;
    });
    showToast(`テンプレート「${template.name}」を保存しました`);
  };

  const handleDeleteEventTemplate = (templateId: string) => {
    setEventTemplates((prev) => prev.filter((t) => t.id !== templateId));
    showToast("テンプレートを削除しました", "info");
  };

  // 稼働時間・制約の全体設定と、計画ごとの配分をまとめて保存
  const handleSaveWorkloadSettings = (
    newSettings: AppSettings,
    updatedProjects: Project[]
  ) => {
    setSettings(newSettings);
    setProjects(updatedProjects);
    showToast("稼働時間と制約の設定を保存しました");
  };

  // Project Handlers
  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    const target = projects.find((p) => p.id === projectId);
    if (target) showToast(`研究計画「${target.title}」に切り替えました`, "info");
  };

  const handleUpdateProject = (updated: Project) => {
    const newProjects = projects.map((p) => (p.id === updated.id ? updated : p));
    setProjects(newProjects);
  };

  const handleDeleteProject = async (projectId: string) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;

    const ok = await confirm({
      title: "研究計画の削除",
      message: `研究計画「${target.title}」と、その配下のタスクをすべて削除します。\nこの操作は取り消せません。`,
    });
    if (!ok) return;

    const newProjects = projects.filter((p) => p.id !== projectId);
    const newTasks = tasks.filter((t) => t.projectId !== projectId);
    const newActiveId = activeProjectId === projectId ? newProjects[0]?.id || "" : activeProjectId;

    setProjects(newProjects);
    setTasks(newTasks);
    setActiveProjectId(newActiveId);
    showToast(`研究計画「${target.title}」を削除しました`, "info");
  };

  // Calendar Sync State Handlers
  const handleUpdateConnections = (newConns: CalendarConnection[]) => {
    setConnections(newConns);
  };

  const handleUpdateExternalEvents = (newExtEvents: ExternalEvent[]) => {
    setExternalEvents(newExtEvents);
  };

  const handleUpdateSyncLinks = (newLinks: SyncLink[]) => {
    setSyncLinks(newLinks);
  };

  const handleUpdateSyncLogs = (newLogs: SyncLogEntry[]) => {
    setSyncLogs(newLogs);
  };

  // Task Handlers
  const handleUpdateTask = (updatedTask: Task) => {
    const newTasks = tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t));
    setTasks(newTasks);
  };

  const handleAddTask = (newTaskData: Omit<Task, "id">) => {
    const newTask: Task = {
      ...newTaskData,
      // 連続追加でも衝突しないように乱数を足す
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    const newTasks = [...tasks, newTask];
    setTasks(newTasks);
    showToast(`タスク「${newTask.title}」を追加しました`);
  };

  const handleDeleteTask = (taskId: string) => {
    const target = tasks.find((t) => t.id === taskId);
    const newTasks = tasks.filter((t) => t.id !== taskId);
    setTasks(newTasks);
    if (target) {
      showToast(`タスク「${target.title}」を削除しました`, "info");
    }
  };

  // Event Handlers
  const handleUpdateEvent = (updatedEvent: EventEntry) => {
    const newEvents = events.map((e) => (e.id === updatedEvent.id ? updatedEvent : e));
    setEvents(newEvents);
  };

  const handleDeleteEvent = (eventId: string) => {
    const target = events.find((e) => e.id === eventId);
    const newEvents = events.filter((e) => e.id !== eventId);
    setEvents(newEvents);
    if (selectedEventId === eventId) {
      setSelectedEventId(newEvents.length > 0 ? newEvents[0].id : undefined);
    }
    if (target) {
      showToast(`イベント「${target.title}」を削除しました`, "info");
    }
  };

  // Trigger AI Schedule Readjustment
  const handleTriggerReadjust = async () => {
    if (!project) {
      showToast("研究計画が登録されていません。先にテーマを入力してください。", "error");
      return;
    }

    setIsReadjustModalOpen(true);
    setIsReadjustLoading(true);
    setReadjustProposal(null);

    try {
      // 全体の制約と計画固有の補足制約を合わせてAIへ渡す
      const proposal = await requestAIReadjustSchedule({
        project: {
          ...project,
          constraints: [settings.constraints, project.constraints]
            .filter((s) => s && s.trim())
            .join(" / "),
        },
        tasks: activeTasks,
        events,
        today: getTodayString(),
      });
      setReadjustProposal(proposal);
    } catch (err: any) {
      showToast(err.message || "再調整案の生成に失敗しました", "error");
      setIsReadjustModalOpen(false);
    } finally {
      setIsReadjustLoading(false);
    }
  };

  // Apply AI Readjustment Proposal
  const handleApplyReadjustment = (proposal: ReadjustmentProposal) => {
    const diffMap = new Map<string, { newStartDate: string; newDueDate: string }>();
    proposal.diffs.forEach((d) => {
      diffMap.set(d.taskId, {
        newStartDate: d.newStartDate,
        newDueDate: d.newDueDate,
      });
    });

    const updatedTasks = tasks.map((t) => {
      const diff = diffMap.get(t.id);
      if (diff) {
        return {
          ...t,
          startDate: diff.newStartDate,
          dueDate: diff.newDueDate,
        };
      }
      return t;
    });

    setTasks(updatedTasks);
    setIsReadjustModalOpen(false);
    showToast("AIスケジュール再調整を適用しました！");
  };

  // Plan Generated handler（既存の計画は残し、新しい計画を追加して切り替える）
  const handlePlanCreated = (newProject: Project, newTasks: Task[]) => {
    const newProjects = [...projects, newProject];
    const allTasks = [...tasks, ...newTasks];

    setProjects(newProjects);
    setActiveProjectId(newProject.id);
    setTasks(allTasks);
    setActiveView("plan");
    showToast(
      `研究計画「${newProject.title}」を追加しました（${newTasks.length}タスク／計${newProjects.length}件）`
    );
  };

  // Event Created handler
  const handleEventCreated = (newEvent: EventEntry, autoReadjust: boolean) => {
    const newEvents = [...events, newEvent];
    setEvents(newEvents);
    setSelectedEventId(newEvent.id);
    setActiveView("events");
    showToast(`学会「${newEvent.title}」の行程表と事務リストを生成しました`);

    if (autoReadjust && project) {
      setTimeout(() => {
        handleTriggerReadjust();
      }, 500);
    }
  };

  // Reset to Sample Data
  const handleResetData = () => {
    void (async () => {
      const ok = await confirm({
        title: "サンプルデータへの初期化",
        message:
          "サンプルデータに初期化しますか？\n現在の研究計画・タスク・イベント・連携設定はすべて上書きされます。",
        confirmLabel: "初期化する",
      });
      if (!ok) return;

      const sample = resetToSampleData();
      setProjects(sample.projects);
      setActiveProjectId(sample.activeProjectId);
      setSettings(sample.settings);
      setPlanTemplates(sample.planTemplates);
      setEventTemplates(sample.eventTemplates);
      setTasks(sample.tasks);
      setEvents(sample.events);
      setConnections(sample.connections || getDefaultConnections());
      setExternalEvents(sample.externalEvents || []);
      setSyncLinks(sample.syncLinks || []);
      setSyncLogs(sample.syncLogs || []);
      setSelectedEventId(sample.events[0]?.id);
      showToast("サンプルデータを読み込みました", "info");
    })();
  };

  const daysRemaining = project ? diffDays(today, project.finalDeadline) : 0;

  return (
    <div className="flex h-screen w-full bg-[#F3F4F6] text-[#1E293B] font-sans overflow-hidden">
      {/* Toast Notification Banner */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg bg-slate-900 text-white shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-top-2 duration-200">
          {toast.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          {toast.type === "error" && <AlertCircle className="w-4 h-4 text-rose-400" />}
          {toast.type === "info" && <Info className="w-4 h-4 text-blue-400" />}
          <span>{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="ml-2 text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Sidebar */}
      <Navigation
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenNewPlanModal={() => setIsPlanModalOpen(true)}
        onOpenNewEventModal={() => setIsEventModalOpen(true)}
        onTriggerReadjust={handleTriggerReadjust}
        onResetData={handleResetData}
        hasActiveProject={!!project}
        project={project}
        projects={projects}
        onSelectProject={handleSelectProject}
        onDeleteProject={handleDeleteProject}
        onOpenWorkloadSettings={() => setIsWorkloadModalOpen(true)}
        weeklyCapacityHours={settings.weeklyCapacityHours}
        connectionsCount={connections.length}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Professional Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 lg:px-8 flex items-center justify-between shrink-0 z-20">
          <div className="flex flex-col min-w-0 pr-4">
            <h2 className="text-base lg:text-lg font-bold text-slate-900 truncate">
              {project ? project.title : "研究計画の立案"}
            </h2>
            {project ? (
              <p className="text-xs text-slate-500 truncate">
                最終期限: {formatDateJP(project.finalDeadline)} — あと {Math.max(0, daysRemaining)} 日
              </p>
            ) : (
              <p className="text-xs text-slate-500">テーマを入力してAIスケジュールを作成してください</p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {project ? (
              <button
                onClick={handleTriggerReadjust}
                className="bg-blue-50 hover:bg-blue-100 text-blue-700 px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-2 border border-blue-200 transition-colors shadow-xs cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>AI自動再調整</span>
              </button>
            ) : (
              <button
                onClick={() => setIsPlanModalOpen(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-2 transition-colors shadow-xs cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>新規AI計画立案</span>
              </button>
            )}
          </div>
        </header>

        {/* View Body with Smooth Scrolling */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
          <div className="max-w-7xl mx-auto">
            {activeView === "dashboard" && (
              <DashboardView
                project={project}
                tasks={activeTasks}
                events={events}
                onUpdateTask={handleUpdateTask}
                onDeleteTask={handleDeleteTask}
                onUpdateEvent={handleUpdateEvent}
                onNavigateToView={setActiveView}
                onSelectEvent={(eventId) => {
                  setSelectedEventId(eventId);
                  setActiveView("events");
                }}
                onTriggerReadjust={handleTriggerReadjust}
                onOpenNewPlanModal={() => setIsPlanModalOpen(true)}
                onOpenNewEventModal={() => setIsEventModalOpen(true)}
                onOpenAddTaskModal={() => setActiveView("plan")}
              />
            )}

            {activeView === "plan" && (
              <ResearchPlanView
                project={project}
                tasks={activeTasks}
                onUpdateTask={handleUpdateTask}
                onAddTask={handleAddTask}
                onDeleteTask={handleDeleteTask}
                onUpdateProject={handleUpdateProject}
                onTriggerReadjust={handleTriggerReadjust}
                onOpenNewPlanModal={() => setIsPlanModalOpen(true)}
              />
            )}

            {activeView === "calendar" && (
              <CalendarView
                project={project}
                tasks={activeTasks}
                events={events}
                externalEvents={externalEvents}
                connections={connections}
                onSelectEvent={(eventId) => {
                  setSelectedEventId(eventId);
                }}
                onNavigateToView={setActiveView}
                onAddTask={handleAddTask}
                onUpdateTask={handleUpdateTask}
                onDeleteTask={handleDeleteTask}
                onUpdateExternalEvents={handleUpdateExternalEvents}
              />
            )}

            {activeView === "events" && (
              <EventDetailView
                events={events}
                selectedEventId={selectedEventId}
                onSelectEvent={setSelectedEventId}
                onUpdateEvent={handleUpdateEvent}
                onDeleteEvent={handleDeleteEvent}
                onOpenNewEventModal={() => setIsEventModalOpen(true)}
              />
            )}

            {activeView === "sync" && (
              <CalendarSyncView
                project={project}
                tasks={activeTasks}
                events={events}
                connections={connections}
                externalEvents={externalEvents}
                syncLinks={syncLinks}
                syncLogs={syncLogs}
                onUpdateConnections={handleUpdateConnections}
                onUpdateExternalEvents={handleUpdateExternalEvents}
                onUpdateSyncLinks={handleUpdateSyncLinks}
                onUpdateSyncLogs={handleUpdateSyncLogs}
                showToast={showToast}
              />
            )}
          </div>
        </main>
      </div>

      {/* Plan Generator Modal */}
      <PlanGeneratorModal
        isOpen={isPlanModalOpen}
        onClose={() => setIsPlanModalOpen(false)}
        onPlanCreated={handlePlanCreated}
        settings={settings}
        allocatedHours={projects.reduce((s, p) => s + (p.weeklyCapacityHours || 0), 0)}
        onOpenWorkloadSettings={() => {
          setIsPlanModalOpen(false);
          setIsWorkloadModalOpen(true);
        }}
        templates={planTemplates}
        onSaveTemplate={handleSavePlanTemplate}
        onDeleteTemplate={handleDeletePlanTemplate}
      />

      {/* Event Generator Modal */}
      <EventGeneratorModal
        isOpen={isEventModalOpen}
        onClose={() => setIsEventModalOpen(false)}
        onEventCreated={handleEventCreated}
        templates={eventTemplates}
        onSaveTemplate={handleSaveEventTemplate}
        onDeleteTemplate={handleDeleteEventTemplate}
      />

      {/* 稼働時間・制約の全体設定 */}
      <WorkloadSettingsModal
        isOpen={isWorkloadModalOpen}
        onClose={() => setIsWorkloadModalOpen(false)}
        settings={settings}
        projects={projects}
        onSave={handleSaveWorkloadSettings}
      />

      {/* Schedule Readjustment Diff Preview Modal */}
      <ReadjustmentModal
        isOpen={isReadjustModalOpen}
        onClose={() => setIsReadjustModalOpen(false)}
        onApply={handleApplyReadjustment}
        proposal={readjustProposal}
        isLoading={isReadjustLoading}
      />

      {confirmDialog}
    </div>
  );
}

