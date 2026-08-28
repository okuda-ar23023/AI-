import {
  CalendarProvider,
  CalendarConnection,
  SyncItem,
  SyncResult,
  SyncLink,
  SyncLogEntry,
  ExternalEvent,
  Task,
  EventEntry,
  Milestone,
} from "../../types";
import { IcsCalendarProvider } from "./icsProvider";
import { GoogleCalendarProvider } from "./googleCalendarProvider";

// Provider Factory
export function createProvider(
  conn: CalendarConnection,
  options?: { onReauthNeeded?: () => void }
): CalendarProvider {
  switch (conn.kind) {
    case "ics":
      return new IcsCalendarProvider();
    case "google":
      return new GoogleCalendarProvider(options);
    default:
      throw new Error(`未対応のプロバイダ種別です: ${(conn as any).kind}`);
  }
}

// Generate simple hash of item content to detect changes
export function computeItemHash(item: SyncItem): string {
  const str = `${item.title}|${item.startDate}|${item.dueDate}|${item.location || ""}|${item.status || ""}|${item.description || ""}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

// Filter and normalize local Tasks, Events, and Milestones into SyncItems
export function buildSyncItems(
  tasks: Task[],
  events: EventEntry[],
  milestones: Milestone[] = [],
  conn: CalendarConnection
): SyncItem[] {
  const items: SyncItem[] = [];

  // 1. Tasks
  if (conn.includeTasks !== false) {
    for (const t of tasks) {
      // Category filter
      if (conn.includeCategories && conn.includeCategories.length > 0) {
        if (!conn.includeCategories.includes(t.category)) {
          continue;
        }
      }

      // Granularity filter
      if (conn.taskGranularity === "milestoneOnly") {
        if (!t.milestoneId) continue;
      }

      const isDueDateOnly = conn.taskGranularity === "dueDateOnly";

      items.push({
        id: `task-${t.id}`,
        localType: "task",
        localId: t.id,
        title: `[研究タスク] ${t.title}`,
        description: `カテゴリ: ${t.category}\n予定工数: ${t.estimatedHours}時間\n進捗: ${t.progress}%\n状態: ${t.status}\n\n${t.description || ""}`,
        startDate: isDueDateOnly ? t.dueDate : t.startDate || t.dueDate,
        dueDate: t.dueDate,
        allDay: true,
        category: t.category,
        status: t.status,
      });
    }
  }

  // 2. Events (Conferences, Meetings)
  if (conn.includeEvents !== false) {
    for (const evt of events) {
      items.push({
        id: `event-${evt.id}`,
        localType: "event",
        localId: evt.id,
        title: `[学会・出張] ${evt.title}`,
        description: `種別: ${evt.kind}\n会場: ${evt.venue}\n出発地: ${evt.departureFrom}\nメモ: ${evt.memo || ""}`,
        startDate: evt.startDate,
        dueDate: evt.endDate || evt.startDate,
        allDay: true,
        location: evt.venue,
      });
    }
  }

  // 3. Milestones (if taskGranularity includes milestones or requested)
  if (conn.taskGranularity === "milestoneOnly" || conn.taskGranularity === "all") {
    for (const ms of milestones) {
      items.push({
        id: `milestone-${ms.id}`,
        localType: "milestone",
        localId: ms.id,
        title: `🚩 [マイルストーン] ${ms.title}`,
        description: ms.description || "研究マイルストーン期限",
        startDate: ms.dueDate,
        dueDate: ms.dueDate,
        allDay: true,
      });
    }
  }

  return items;
}

// Execute synchronization according to connection configuration
export async function executeSync(
  conn: CalendarConnection,
  context: {
    tasks: Task[];
    events: EventEntry[];
    milestones: Milestone[];
    existingLinks?: SyncLink[];
    range?: { from: string; to: string };
  },
  options?: { onReauthNeeded?: () => void }
): Promise<{
  result: SyncResult;
  newLinks: SyncLink[];
  newLogs: SyncLogEntry[];
  pulledEvents: ExternalEvent[];
}> {
  const provider = createProvider(conn, options);
  await provider.connect(conn);

  const newLogs: SyncLogEntry[] = [];
  const newLinks: SyncLink[] = [...(context.existingLinks || [])];
  let pulledEvents: ExternalEvent[] = [];
  const nowStr = new Date().toISOString();

  let overallCreated = 0;
  let overallUpdated = 0;
  let overallSkipped = 0;
  let overallFailed = 0;
  const overallErrors: string[] = [];

  // Default range: 1 month before to 1 year ahead
  const fromDate =
    context.range?.from ||
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
  const toDate =
    context.range?.to ||
    new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

  // 1. PULL PHASE
  if (conn.direction === "pull" || conn.direction === "both") {
    try {
      pulledEvents = await provider.pull({ from: fromDate, to: toDate });
      overallCreated += pulledEvents.length;

      newLogs.push({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        connectionId: conn.id,
        connectionName: conn.name,
        at: nowStr,
        direction: "pull",
        action: "create",
        message: `外部カレンダーから ${pulledEvents.length} 件の予定を取得しました`,
      });
    } catch (pullErr: any) {
      overallFailed++;
      overallErrors.push(`Pull失敗: ${pullErr.message}`);
      newLogs.push({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        connectionId: conn.id,
        connectionName: conn.name,
        at: nowStr,
        direction: "pull",
        action: "error",
        message: `取得エラー: ${pullErr.message}`,
      });
    }
  }

  // 2. PUSH PHASE
  if (conn.direction === "push" || conn.direction === "both") {
    try {
      const itemsToPush = buildSyncItems(
        context.tasks,
        context.events,
        context.milestones,
        conn
      );

      const pushResult = await provider.push(itemsToPush);
      overallCreated += pushResult.created;
      overallUpdated += pushResult.updated;
      overallSkipped += pushResult.skipped;
      overallFailed += pushResult.failed;
      if (pushResult.errors) {
        overallErrors.push(...pushResult.errors);
      }

      newLogs.push({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        connectionId: conn.id,
        connectionName: conn.name,
        at: nowStr,
        direction: "push",
        action: pushResult.failed > 0 ? "error" : "create",
        message: pushResult.message,
      });

      // Update sync links
      for (const item of itemsToPush) {
        const itemHash = computeItemHash(item);
        const existingIdx = newLinks.findIndex(
          (l) => l.connectionId === conn.id && l.localId === item.localId
        );
        if (existingIdx >= 0) {
          newLinks[existingIdx] = {
            ...newLinks[existingIdx],
            lastPushedHash: itemHash,
            lastSyncedAt: nowStr,
          };
        } else {
          newLinks.push({
            id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            localType: item.localType as any,
            localId: item.localId,
            connectionId: conn.id,
            externalId: `ext-${item.localId}`,
            lastPushedHash: itemHash,
            lastSyncedAt: nowStr,
          });
        }
      }
    } catch (pushErr: any) {
      overallFailed++;
      overallErrors.push(`Push失敗: ${pushErr.message}`);
      newLogs.push({
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        connectionId: conn.id,
        connectionName: conn.name,
        at: nowStr,
        direction: "push",
        action: "error",
        message: `送信エラー: ${pushErr.message}`,
      });
    }
  }

  await provider.disconnect();

  const finalResult: SyncResult = {
    ok: overallFailed === 0,
    message:
      overallErrors.length > 0
        ? `同期中に一部エラーが発生しました: ${overallErrors[0]}`
        : `同期が正常に完了しました (作成: ${overallCreated}件, 更新: ${overallUpdated}件)`,
    created: overallCreated,
    updated: overallUpdated,
    skipped: overallSkipped,
    failed: overallFailed,
    errors: overallErrors.length > 0 ? overallErrors : undefined,
    externalEvents: pulledEvents,
  };

  return {
    result: finalResult,
    newLinks,
    newLogs,
    pulledEvents,
  };
}

// Utility: Secret masking for UI display
export function maskSecret(secret?: string): string {
  if (!secret) return "";
  if (secret.length <= 4) return "••••••••";
  return `${secret.slice(0, 4)}••••••••`;
}
