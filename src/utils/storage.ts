import {
  Project,
  Task,
  EventEntry,
  CalendarConnection,
  ExternalEvent,
  SyncLink,
  SyncLogEntry,
  AppSettings,
  PlanTemplate,
  EventTemplate,
} from "../types";
import {
  DEFAULT_APP_SETTINGS,
  BUILTIN_PLAN_TEMPLATES,
  BUILTIN_EVENT_TEMPLATES,
} from "../types";
import { createInitialData } from "./sampleData";

const STORAGE_KEY = "research-scheduler-v2";

export interface StoredAppState {
  project?: Project;
  projects?: Project[];
  activeProjectId?: string;
  tasks: Task[];
  events: EventEntry[];
  settings?: AppSettings;
  planTemplates?: PlanTemplate[];
  eventTemplates?: EventTemplate[];
  connections?: CalendarConnection[];
  externalEvents?: ExternalEvent[];
  syncLinks?: SyncLink[];
  syncLogs?: SyncLogEntry[];
  lastUpdated?: string;
}

export function getDefaultConnections(): CalendarConnection[] {
  return [
    {
      id: "conn-ics-default",
      name: "ICSファイル書き出し / 取り込み",
      kind: "ics",
      enabled: true,
      direction: "both",
      enableAlarm: true,
      includeTasks: true,
      includeEvents: true,
      includeCategories: [],
      taskGranularity: "all",
      lastSyncedAt: new Date(Date.now() - 3600000).toISOString(),
      lastResult: {
        ok: true,
        message: "ICSフォーマット準備完了 (RFC 5545規格)",
        created: 8,
        updated: 0,
        skipped: 0,
        failed: 0,
      },
    },
    {
      id: "conn-google-sample",
      name: "研究用 Google カレンダー",
      kind: "google",
      enabled: false,
      direction: "both",
      targetCalendarId: "primary",
      clientId: "",
      includeTasks: true,
      includeEvents: true,
      includeCategories: [],
      taskGranularity: "all",
    },
  ];
}

export function loadAppState(): {
  projects: Project[];
  activeProjectId: string;
  tasks: Task[];
  events: EventEntry[];
  settings: AppSettings;
  planTemplates: PlanTemplate[];
  eventTemplates: EventTemplate[];
  connections: CalendarConnection[];
  externalEvents: ExternalEvent[];
  syncLinks: SyncLink[];
  syncLogs: SyncLogEntry[];
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialData();
      const defaultConns = getDefaultConnections();
      const initialSettings: AppSettings = {
        ...DEFAULT_APP_SETTINGS,
        weeklyCapacityHours:
          initial.projects[0]?.weeklyCapacityHours || DEFAULT_APP_SETTINGS.weeklyCapacityHours,
        constraints: initial.projects[0]?.constraints || DEFAULT_APP_SETTINGS.constraints,
      };
      const initialSaved: StoredAppState = {
        project: initial.projects[0],
        projects: initial.projects,
        activeProjectId: initial.activeProjectId,
        tasks: initial.tasks,
        events: initial.events,
        settings: initialSettings,
        planTemplates: BUILTIN_PLAN_TEMPLATES,
        eventTemplates: BUILTIN_EVENT_TEMPLATES,
        connections: defaultConns,
        externalEvents: [],
        syncLinks: [],
        syncLogs: [
          {
            id: "log-init-1",
            connectionId: "conn-ics-default",
            connectionName: "ICSファイル書き出し / 取り込み",
            at: new Date(Date.now() - 3600000).toISOString(),
            direction: "push",
            action: "create",
            message: "初期設定完了: iCalendar (RFC 5545) プロバイダが準備されました",
          },
        ],
        lastUpdated: new Date().toISOString(),
      };
      saveAppState({
        projects: initial.projects,
        activeProjectId: initial.activeProjectId,
        tasks: initial.tasks,
        events: initial.events,
        settings: initialSettings,
        planTemplates: BUILTIN_PLAN_TEMPLATES,
        eventTemplates: BUILTIN_EVENT_TEMPLATES,
        connections: defaultConns,
        externalEvents: [],
        syncLinks: [],
        syncLogs: initialSaved.syncLogs,
      });
      return {
        projects: initial.projects,
        activeProjectId: initial.activeProjectId,
        tasks: initial.tasks,
        events: initial.events,
        settings: initialSettings,
        planTemplates: BUILTIN_PLAN_TEMPLATES,
        eventTemplates: BUILTIN_EVENT_TEMPLATES,
        connections: defaultConns,
        externalEvents: [],
        syncLinks: [],
        syncLogs: initialSaved.syncLogs || [],
      };
    }

    const parsed: StoredAppState = JSON.parse(raw);

    // 旧形式（単一 project のみ）で保存されたデータも読めるようにする
    let projects: Project[] = [];
    if (parsed.projects && parsed.projects.length > 0) {
      projects = parsed.projects;
    } else if (parsed.project) {
      projects = [parsed.project];
    }

    const activeProjectId =
      parsed.activeProjectId && projects.some((p) => p.id === parsed.activeProjectId)
        ? parsed.activeProjectId
        : projects[0]?.id || "";

    // settings が無い旧データは、先頭プロジェクトの値から引き継ぐ
    const settings: AppSettings = parsed.settings || {
      weeklyCapacityHours:
        projects[0]?.weeklyCapacityHours || DEFAULT_APP_SETTINGS.weeklyCapacityHours,
      constraints: projects[0]?.constraints || DEFAULT_APP_SETTINGS.constraints,
    };

    return {
      projects,
      activeProjectId,
      tasks: parsed.tasks || [],
      events: parsed.events || [],
      settings,
      planTemplates:
        parsed.planTemplates && parsed.planTemplates.length > 0
          ? parsed.planTemplates
          : BUILTIN_PLAN_TEMPLATES,
      eventTemplates:
        parsed.eventTemplates && parsed.eventTemplates.length > 0
          ? parsed.eventTemplates
          : BUILTIN_EVENT_TEMPLATES,
      connections: parsed.connections && parsed.connections.length > 0 ? parsed.connections : getDefaultConnections(),
      externalEvents: parsed.externalEvents || [],
      syncLinks: parsed.syncLinks || [],
      syncLogs: parsed.syncLogs || [],
    };
  } catch (error) {
    console.error("Failed to load state from localStorage:", error);
    const initial = createInitialData();
    return {
      projects: initial.projects,
      activeProjectId: initial.activeProjectId,
      tasks: initial.tasks,
      events: initial.events,
      settings: { ...DEFAULT_APP_SETTINGS },
      planTemplates: BUILTIN_PLAN_TEMPLATES,
      eventTemplates: BUILTIN_EVENT_TEMPLATES,
      connections: getDefaultConnections(),
      externalEvents: [],
      syncLinks: [],
      syncLogs: [],
    };
  }
}

export function saveAppState(state: {
  projects: Project[];
  activeProjectId: string;
  tasks: Task[];
  events: EventEntry[];
  settings?: AppSettings;
  planTemplates?: PlanTemplate[];
  eventTemplates?: EventTemplate[];
  connections?: CalendarConnection[];
  externalEvents?: ExternalEvent[];
  syncLinks?: SyncLink[];
  syncLogs?: SyncLogEntry[];
  lastUpdated?: string;
}): void {
  try {
    const active =
      state.projects.find((p) => p.id === state.activeProjectId) || state.projects[0];
    const payload: StoredAppState = {
      project: active, // 旧形式との互換用
      projects: state.projects,
      activeProjectId: active?.id || "",
      tasks: state.tasks,
      events: state.events,
      settings: state.settings,
      planTemplates: state.planTemplates,
      eventTemplates: state.eventTemplates,
      connections: state.connections,
      externalEvents: state.externalEvents,
      syncLinks: state.syncLinks,
      syncLogs: state.syncLogs,
      lastUpdated: state.lastUpdated || new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (error) {
    console.error("Failed to save state to localStorage:", error);
  }
}

export function resetToSampleData(): {
  projects: Project[];
  activeProjectId: string;
  tasks: Task[];
  events: EventEntry[];
  settings: AppSettings;
  planTemplates: PlanTemplate[];
  eventTemplates: EventTemplate[];
  connections: CalendarConnection[];
  externalEvents: ExternalEvent[];
  syncLinks: SyncLink[];
  syncLogs: SyncLogEntry[];
} {
  const initial = createInitialData();
  const defaultConns = getDefaultConnections();
  const resetSettings: AppSettings = {
    weeklyCapacityHours:
      initial.projects[0]?.weeklyCapacityHours || DEFAULT_APP_SETTINGS.weeklyCapacityHours,
    constraints: initial.projects[0]?.constraints || DEFAULT_APP_SETTINGS.constraints,
  };
  const syncLogs: SyncLogEntry[] = [
    {
      id: `log-reset-${Date.now()}`,
      connectionId: "conn-ics-default",
      connectionName: "ICSファイル書き出し / 取り込み",
      at: new Date().toISOString(),
      direction: "push",
      action: "create",
      message: "サンプルデータへ初期化しました",
    },
  ];

  saveAppState({
    projects: initial.projects,
    activeProjectId: initial.activeProjectId,
    tasks: initial.tasks,
    events: initial.events,
    settings: resetSettings,
    planTemplates: BUILTIN_PLAN_TEMPLATES,
    eventTemplates: BUILTIN_EVENT_TEMPLATES,
    connections: defaultConns,
    externalEvents: [],
    syncLinks: [],
    syncLogs,
  });

  return {
    projects: initial.projects,
    activeProjectId: initial.activeProjectId,
    tasks: initial.tasks,
    events: initial.events,
    settings: resetSettings,
    planTemplates: BUILTIN_PLAN_TEMPLATES,
    eventTemplates: BUILTIN_EVENT_TEMPLATES,
    connections: defaultConns,
    externalEvents: [],
    syncLinks: [],
    syncLogs,
  };
}

