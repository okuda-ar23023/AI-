export type TaskStatus = "todo" | "doing" | "done" | "blocked";

export type ViewMode = "dashboard" | "plan" | "calendar" | "events" | "integrations";

export type TaskCategory =
  | "survey"
  | "experiment"
  | "analysis"
  | "writing"
  | "admin"
  | "presentation"
  | "other";

export interface Task {
  id: string;
  projectId: string;
  milestoneId?: string;
  title: string;
  description: string;
  category: TaskCategory;
  estimatedHours: number;
  startDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  startTime?: string; // "HH:mm" 指定時はカレンダーの時間グリッドに配置される
  endTime?: string; // "HH:mm" 未指定なら開始から1時間として扱う
  status: TaskStatus;
  progress: number; // 0-100
  dependsOn: string[]; // array of preceding task IDs
  isPinned: boolean; // if true, AI will not reschedule
  origin: "ai" | "user" | "external";
  note?: string;
  sourceUrl?: string; // 外部連携で取り込んだ予定の参照元
  sourceName?: string;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  description: string;
}

export interface Project {
  id: string;
  title: string;
  theme: string; // 研究テーマの内容（自由記述、長文可）
  field: string; // 分野 (例: 情報科学, 生命科学, 材料工学, 人文社会, etc.)
  goal: string; // 最終ゴール（例: 国際会議へ投稿、修論提出）
  finalDeadline: string; // YYYY-MM-DD
  weeklyCapacityHours: number; // 全体の週稼働時間のうち、この計画に割り当てる時間
  constraints: string; // この計画だけの補足制約（全体の制約は AppSettings 側）
  bufferPercent?: number; // 最終期限手前に確保する安全バッファ（全体期間に対する%）
  milestones: Milestone[];
}

// 全計画に共通する設定。計画ごとではなくアプリ全体で管理する
export interface AppSettings {
  weeklyCapacityHours: number; // 週に研究へ使える合計時間
  constraints: string; // 授業・ゼミ・就活など、全計画に共通する制約
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  weeklyCapacityHours: 25,
  constraints: "毎週火曜午後にゼミ発表・輪講あり。水曜日は大学院講義2コマ。",
};

// ----------------------------------------------------
// テンプレート
// 詳細設定を毎回入力しなくて済むように、生成条件をひとまとめに保存する。
// isDefault のテンプレートは、生成モーダルを開いた時点で自動的に適用される。
// ----------------------------------------------------

export interface PlanTemplate {
  id: string;
  name: string;
  description: string;
  isDefault?: boolean;
  isBuiltIn?: boolean;

  field: string;
  goal: string;
  durationDays: number; // 開始日から最終期限までの日数
  focusPhase: "full" | "survey" | "experiment" | "analysis" | "writing";
  taskGranularity: "fine" | "normal" | "coarse";
  reviewWaitDays: number;
  bufferPercent: number;
  workingDays: string[];
  availableResources: string;
  risks: string;
}

export interface EventTemplate {
  id: string;
  name: string;
  description: string;
  isDefault?: boolean;
  isBuiltIn?: boolean;

  kind: EventEntry["kind"];
  venue: string;
  departureFrom: string;
  durationDays: number; // 開催日数（1なら日帰り相当）
  leadDays: number; // 今日から開催初日までの日数
  transportMode: string;
  departureTimePreference: string;
  returnTimePreference: string;
  hasPresentation: boolean;
  presentationFormat: "oral" | "poster" | "both";
  presentationMinutes: number;
  hasStay: boolean;
  stayNights: number;
  joinsBanquet: boolean;
  settlementDeadlineDays: number;
  budgetNote: string;
  extraNote: string;
}

export const BUILTIN_PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: "tpl-plan-conference",
    name: "国際会議フルペーパー投稿（約3か月）",
    description: "サーベイから投稿までを一通り。標準的な粒度とバッファ。",
    isBuiltIn: true,
    isDefault: true,
    field: "情報科学 / 人工知能",
    goal: "国際会議へのフルペーパー投稿（8ページ）",
    durationDays: 90,
    focusPhase: "full",
    taskGranularity: "fine",
    reviewWaitDays: 10,
    bufferPercent: 15,
    workingDays: ["月", "火", "水", "木", "金"],
    availableResources: "",
    risks: "",
  },
  {
    id: "tpl-plan-thesis",
    name: "修士論文（約6か月）",
    description: "長期計画。レビュー待ちとバッファを厚めに確保。",
    isBuiltIn: true,
    field: "情報科学",
    goal: "修士論文の提出と最終審査",
    durationDays: 180,
    focusPhase: "full",
    taskGranularity: "normal",
    reviewWaitDays: 14,
    bufferPercent: 20,
    workingDays: ["月", "火", "水", "木", "金"],
    availableResources: "",
    risks: "就職活動と時期が重なる可能性がある。",
  },
  {
    id: "tpl-plan-experiment",
    name: "短期の実験集中（約6週間）",
    description: "実験・実装に重点。細かい粒度で日程を詰める。",
    isBuiltIn: true,
    field: "情報科学 / 実験系",
    goal: "実験データの取得と中間報告",
    durationDays: 45,
    focusPhase: "experiment",
    taskGranularity: "fine",
    reviewWaitDays: 5,
    bufferPercent: 10,
    workingDays: ["月", "火", "水", "木", "金", "土"],
    availableResources: "",
    risks: "装置の空き状況に左右される。",
  },
];

export const BUILTIN_EVENT_TEMPLATES: EventTemplate[] = [
  {
    id: "tpl-event-domestic",
    name: "国内学会（1泊2日・口頭発表）",
    description: "新幹線移動、1泊、口頭発表15分、懇親会あり。",
    isBuiltIn: true,
    isDefault: true,
    kind: "conference",
    venue: "",
    departureFrom: "自宅 / 大学",
    durationDays: 2,
    leadDays: 30,
    transportMode: "新幹線",
    departureTimePreference: "",
    returnTimePreference: "",
    hasPresentation: true,
    presentationFormat: "oral",
    presentationMinutes: 15,
    hasStay: true,
    stayNights: 1,
    joinsBanquet: true,
    settlementDeadlineDays: 7,
    budgetNote: "",
    extraNote: "",
  },
  {
    id: "tpl-event-daytrip",
    name: "日帰り研究会・ゼミ合宿",
    description: "在来線で日帰り。発表なし、懇親会なし。",
    isBuiltIn: true,
    kind: "meeting",
    venue: "",
    departureFrom: "自宅 / 大学",
    durationDays: 1,
    leadDays: 14,
    transportMode: "在来線・私鉄",
    departureTimePreference: "",
    returnTimePreference: "20時までに帰宅したい",
    hasPresentation: false,
    presentationFormat: "oral",
    presentationMinutes: 15,
    hasStay: false,
    stayNights: 0,
    joinsBanquet: false,
    settlementDeadlineDays: 7,
    budgetNote: "",
    extraNote: "",
  },
  {
    id: "tpl-event-international",
    name: "国際会議（海外・3泊4日）",
    description: "飛行機移動、3泊、ポスター発表、精算期限は長め。",
    isBuiltIn: true,
    kind: "conference",
    venue: "",
    departureFrom: "自宅 / 空港",
    durationDays: 4,
    leadDays: 60,
    transportMode: "飛行機",
    departureTimePreference: "前日入り",
    returnTimePreference: "",
    hasPresentation: true,
    presentationFormat: "poster",
    presentationMinutes: 90,
    hasStay: true,
    stayNights: 3,
    joinsBanquet: true,
    settlementDeadlineDays: 14,
    budgetNote: "航空券は事前購入。宿泊上限は規程に従う。",
    extraNote: "パスポートの有効期限とビザの要否を事前に確認する。",
  },
];

export interface ItineraryItem {
  id: string;
  time: string; // "HH:mm"
  durationMinutes: number;
  title: string;
  type: "move" | "session" | "present" | "meal" | "admin" | "free";
  place?: string;
  note?: string;
}

export interface AdminTodo {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  done: boolean;
  timing: "before" | "during" | "after";
  note?: string;
}

export interface EventDay {
  date: string; // YYYY-MM-DD
  items: ItineraryItem[];
}

export interface EventEntry {
  id: string;
  title: string; // 学会名など
  kind: "conference" | "meeting" | "fieldwork" | "other";
  venue: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  departureFrom: string; // 出発地 (例: 自宅, 大学研究室)
  days: EventDay[];
  adminTodos: AdminTodo[];
  memo: string;
  sourceUrl?: string;
  sourceName?: string;
}

export interface TaskDiff {
  taskId: string;
  taskTitle: string;
  oldStartDate: string;
  newStartDate: string;
  oldDueDate: string;
  newDueDate: string;
  oldHours: number;
  newHours: number;
  reason: string;
  isChanged: boolean;
}

export interface ReadjustmentProposal {
  isOverdue: boolean;
  overdueDays: number;
  diffs: TaskDiff[];
  updatedTasks: Task[];
  recommendations: string[]; // 3 shortcut recommendations if overdue
  summary: string;
  triggerEventTitle?: string;
}

// ----------------------------------------------------
// Calendar Sync Integration Models
// ----------------------------------------------------

export type ProviderKind = "ics" | "google";
export type SyncDirection = "push" | "pull" | "both";

export interface SyncItem {
  id: string;
  localType: "task" | "event" | "milestone" | "itinerary";
  localId: string;
  title: string;
  description: string;
  startDate: string; // YYYY-MM-DD or ISO
  dueDate: string; // YYYY-MM-DD or ISO
  allDay: boolean;
  location?: string;
  category?: TaskCategory;
  status?: TaskStatus;
}

export interface ExternalEvent {
  id: string;
  title: string;
  description?: string;
  startDate: string; // YYYY-MM-DD or ISO
  endDate: string; // YYYY-MM-DD or ISO
  allDay: boolean;
  location?: string;
  origin: "external";
  isPinned: boolean;
  connectionId?: string;
  sourceCalendarId?: string;
  raw?: any;
}

export interface SyncResult {
  ok: boolean;
  message: string;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  errors?: string[];
  externalEvents?: ExternalEvent[];
}

export interface CalendarConnection {
  id: string;
  name: string; // 表示名（例:「研究用Googleカレンダー」）
  kind: ProviderKind;
  enabled: boolean;
  direction: SyncDirection;
  targetCalendarId?: string; // Googleのカレンダーid

  // Google OAuth specific
  clientId?: string;
  userEmail?: string;

  // ICS specific
  enableAlarm?: boolean; // VALARM 前日リマインダ

  // 同期対象のフィルタ
  includeTasks: boolean;
  includeEvents: boolean;
  includeCategories: TaskCategory[];
  taskGranularity: "all" | "milestoneOnly" | "dueDateOnly";

  // 状態
  lastSyncedAt?: string;
  lastResult?: {
    ok: boolean;
    message: string;
    created: number;
    updated: number;
    skipped: number;
    failed: number;
  };
}

export interface SyncLink {
  id: string;
  localType: "task" | "event" | "itinerary";
  localId: string;
  connectionId: string;
  externalId: string;
  externalEtag?: string;
  lastPushedHash: string; // 内容のハッシュ。変わっていなければ再送しない
  lastSyncedAt: string;
}

export interface SyncLogEntry {
  id: string;
  connectionId: string;
  connectionName?: string;
  at: string;
  direction: "push" | "pull";
  action: "create" | "update" | "delete" | "skip" | "conflict" | "error";
  localId?: string;
  externalId?: string;
  message: string;
}

export interface CalendarProvider {
  kind: ProviderKind;
  connect(conn: CalendarConnection): Promise<void>;
  listCalendars?(): Promise<{ id: string; name: string }[]>;
  push(items: SyncItem[]): Promise<SyncResult>;
  pull(range: { from: string; to: string }): Promise<ExternalEvent[]>;
  disconnect(): Promise<void>;
}

