import React, { useState, useRef } from "react";
import {
  CalendarConnection,
  SyncLogEntry,
  SyncLink,
  ExternalEvent,
  Project,
  Task,
  EventEntry,
  ProviderKind,
  SyncDirection,
  TaskCategory,
} from "../types";
import {
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Download,
  Upload,
  ExternalLink,
  Shield,
  Globe,
  Calendar as CalendarIcon,
  Filter,
  Check,
  X,
  FileText,
  Layers,
  ArrowRight,
  Info,
  CheckSquare,
  Square,
  Sparkles,
} from "lucide-react";
import { executeSync } from "../services/calendar/syncEngine";
import {
  generateIcsContent,
  downloadIcsFile,
  parseIcsContent,
} from "../services/calendar/icsProvider";
import { GoogleCalendarProvider } from "../services/calendar/googleCalendarProvider";
import { formatDateJP } from "../utils/dateUtils";
import { useConfirm } from "./ConfirmDialog";

interface CalendarSyncViewProps {
  project?: Project;
  tasks: Task[];
  events: EventEntry[];
  connections: CalendarConnection[];
  externalEvents: ExternalEvent[];
  syncLinks: SyncLink[];
  syncLogs: SyncLogEntry[];
  onUpdateConnections: (newConns: CalendarConnection[]) => void;
  onUpdateExternalEvents: (newEvents: ExternalEvent[]) => void;
  onUpdateSyncLinks: (newLinks: SyncLink[]) => void;
  onUpdateSyncLogs: (newLogs: SyncLogEntry[]) => void;
  showToast: (msg: string, type?: "success" | "error" | "info") => void;
}

export const CalendarSyncView: React.FC<CalendarSyncViewProps> = ({
  project,
  tasks,
  events,
  connections,
  externalEvents,
  syncLinks,
  syncLogs,
  onUpdateConnections,
  onUpdateExternalEvents,
  onUpdateSyncLinks,
  onUpdateSyncLogs,
  showToast,
}) => {
  const { confirm, confirmDialog } = useConfirm();

  // UI States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingConnection, setEditingConnection] = useState<CalendarConnection | null>(null);
  const [syncingConnId, setSyncingConnId] = useState<string | null>(null);
  const [testingConnId, setTestingConnId] = useState<string | null>(null);

  // Quick ICS Export/Import State
  const [icsDateRange, setIcsDateRange] = useState<"all" | "currentProject" | "next3Months">("currentProject");
  const [icsIncludeTasks, setIcsIncludeTasks] = useState(true);
  const [icsIncludeEvents, setIcsIncludeEvents] = useState(true);
  const [icsEnableAlarm, setIcsEnableAlarm] = useState(true);
  const [isDraggingIcs, setIsDraggingIcs] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Log filter
  const [logFilterAction, setLogFilterAction] = useState<string>("all");
  const [logFilterConn, setLogFilterConn] = useState<string>("all");

  // Form State for Modal
  const [formKind, setFormKind] = useState<ProviderKind>("ics");
  const [formName, setFormName] = useState("");
  const [formDirection, setFormDirection] = useState<SyncDirection>("both");
  const [formEnabled, setFormEnabled] = useState(true);
  const [formIncludeTasks, setFormIncludeTasks] = useState(true);
  const [formIncludeEvents, setFormIncludeEvents] = useState(true);
  const [formTaskGranularity, setFormTaskGranularity] = useState<"all" | "milestoneOnly" | "dueDateOnly">("all");
  const [formEnableAlarm, setFormEnableAlarm] = useState(true);
  const [formCategories, setFormCategories] = useState<TaskCategory[]>([]);

  // Google specific
  const [formClientId, setFormClientId] = useState("");
  const [formTargetCalendarId, setFormTargetCalendarId] = useState("primary");
  const [googleCalendarList, setGoogleCalendarList] = useState<{ id: string; name: string }[]>([]);
  const [isLoadingGoogleCals, setIsLoadingGoogleCals] = useState(false);

  const allCategories: { id: TaskCategory; label: string }[] = [
    { id: "survey", label: "先行研究・文献調査" },
    { id: "experiment", label: "実験・実装" },
    { id: "analysis", label: "データ解析・評価" },
    { id: "writing", label: "論文・レポート執筆" },
    { id: "presentation", label: "発表・スライド作成" },
    { id: "admin", label: "事務・申請手続き" },
    { id: "other", label: "その他" },
  ];

  // Open Modal in Create Mode
  const handleOpenCreateModal = (kind: ProviderKind = "ics") => {
    setEditingConnection(null);
    setFormKind(kind);
    setFormName(kind === "ics" ? "ICSファイル連携" : "研究室 Google カレンダー");
    setFormDirection("both");
    setFormEnabled(true);
    setFormIncludeTasks(true);
    setFormIncludeEvents(true);
    setFormTaskGranularity("all");
    setFormEnableAlarm(true);
    setFormCategories([]);
    setFormClientId("");
    setFormTargetCalendarId("primary");
    setGoogleCalendarList([]);
    setIsAddModalOpen(true);
  };

  // Open Modal in Edit Mode
  const handleOpenEditModal = (conn: CalendarConnection) => {
    setEditingConnection(conn);
    setFormKind(conn.kind);
    setFormName(conn.name);
    setFormDirection(conn.direction);
    setFormEnabled(conn.enabled);
    setFormIncludeTasks(conn.includeTasks);
    setFormIncludeEvents(conn.includeEvents);
    setFormTaskGranularity(conn.taskGranularity);
    setFormEnableAlarm(conn.enableAlarm ?? true);
    setFormCategories(conn.includeCategories || []);
    setFormClientId(conn.clientId || "");
    setFormTargetCalendarId(conn.targetCalendarId || "primary");
    setGoogleCalendarList([]);
    setIsAddModalOpen(true);
  };

  // Save or Update Connection
  const handleSaveConnection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast("接続名を入力してください", "error");
      return;
    }

    const newConnection: CalendarConnection = {
      id: editingConnection ? editingConnection.id : `conn-${Date.now()}`,
      name: formName.trim(),
      kind: formKind,
      enabled: formEnabled,
      direction: formDirection,
      includeTasks: formIncludeTasks,
      includeEvents: formIncludeEvents,
      includeCategories: formCategories,
      taskGranularity: formTaskGranularity,
      enableAlarm: formKind === "ics" ? formEnableAlarm : undefined,
      clientId: formKind === "google" ? formClientId.trim() : undefined,
      targetCalendarId: formKind === "google" ? formTargetCalendarId.trim() || "primary" : undefined,
      lastSyncedAt: editingConnection?.lastSyncedAt,
      lastResult: editingConnection?.lastResult,
    };

    let updatedList: CalendarConnection[];
    if (editingConnection) {
      updatedList = connections.map((c) => (c.id === editingConnection.id ? newConnection : c));
      showToast(`接続「${newConnection.name}」を更新しました`);
    } else {
      updatedList = [...connections, newConnection];
      showToast(`接続「${newConnection.name}」を追加しました`);
    }

    onUpdateConnections(updatedList);
    setIsAddModalOpen(false);
  };

  // Delete Connection
  const handleDeleteConnection = async (connId: string) => {
    const target = connections.find((c) => c.id === connId);
    if (!target) return;

    const ok = await confirm({
      title: "接続の削除",
      message: `接続「${target.name}」を削除しますか？\nこの接続から取り込んだ外部予定と同期リンクも一緒に削除されます。`,
    });
    if (!ok) return;

    onUpdateConnections(connections.filter((c) => c.id !== connId));
    // 取り残しを防ぐため、この接続に紐づく外部予定・同期リンクも掃除する
    onUpdateExternalEvents(externalEvents.filter((e) => e.connectionId !== connId));
    onUpdateSyncLinks(syncLinks.filter((l) => l.connectionId !== connId));
    showToast(`接続「${target.name}」と関連データを削除しました`, "info");
  };

  // 取り込んだ外部予定の削除
  const handleDeleteExternalEvent = (eventId: string) => {
    onUpdateExternalEvents(externalEvents.filter((e) => e.id !== eventId));
  };

  const handleClearExternalEvents = async (connectionId?: string) => {
    const targets = connectionId
      ? externalEvents.filter((e) => e.connectionId === connectionId)
      : externalEvents;
    if (targets.length === 0) return;

    const label = connectionId
      ? connections.find((c) => c.id === connectionId)?.name || "この接続"
      : "すべての取得元";

    const ok = await confirm({
      title: "外部予定の削除",
      message: `${label} から取り込んだ外部予定 ${targets.length} 件を削除しますか？`,
    });
    if (!ok) return;

    onUpdateExternalEvents(
      connectionId ? externalEvents.filter((e) => e.connectionId !== connectionId) : []
    );
    showToast(`外部予定 ${targets.length} 件を削除しました`, "info");
  };

  // 同期ログの消去
  const handleClearLogs = async () => {
    if (syncLogs.length === 0) return;
    const ok = await confirm({
      title: "同期ログの消去",
      message: `同期ログ ${syncLogs.length} 件をすべて消去しますか？`,
      confirmLabel: "消去する",
    });
    if (!ok) return;

    onUpdateSyncLogs([]);
    showToast("同期ログを消去しました", "info");
  };

  // 同期リンク（ローカルと外部予定の対応表）のリセット
  const handleResetSyncLinks = async () => {
    if (syncLinks.length === 0) return;
    const ok = await confirm({
      title: "同期リンクのリセット",
      message: `同期リンク ${syncLinks.length} 件をリセットしますか？\n次回の同期で、すべての予定が新規として書き出されます（外部側に重複が作られる可能性があります）。`,
      confirmLabel: "リセットする",
    });
    if (!ok) return;

    onUpdateSyncLinks([]);
    showToast("同期リンクをリセットしました", "info");
  };

  // Toggle Connection Enabled
  const handleToggleEnabled = (connId: string) => {
    const updated = connections.map((c) =>
      c.id === connId ? { ...c, enabled: !c.enabled } : c
    );
    onUpdateConnections(updated);
  };

  // Execute Synchronization for a single connection
  const handleSyncConnection = async (conn: CalendarConnection) => {
    setSyncingConnId(conn.id);
    try {
      const milestones = project?.milestones || [];
      const syncResultObj = await executeSync(
        conn,
        {
          tasks,
          events,
          milestones,
          existingLinks: syncLinks,
        },
        {
          onReauthNeeded: () => {
            showToast("Google Calendarの再認可が必要です", "error");
          },
        }
      );

      // Update connection's state
      const updatedConns = connections.map((c) =>
        c.id === conn.id
          ? {
              ...c,
              lastSyncedAt: new Date().toISOString(),
              lastResult: {
                ok: syncResultObj.result.ok,
                message: syncResultObj.result.message,
                created: syncResultObj.result.created,
                updated: syncResultObj.result.updated,
                skipped: syncResultObj.result.skipped,
                failed: syncResultObj.result.failed,
              },
            }
          : c
      );
      onUpdateConnections(updatedConns);
      onUpdateSyncLinks(syncResultObj.newLinks);
      onUpdateSyncLogs([...syncResultObj.newLogs, ...syncLogs].slice(0, 100));

      if (syncResultObj.pulledEvents && syncResultObj.pulledEvents.length > 0) {
        // Merge pulled external events (avoid duplicates)
        const existingOther = externalEvents.filter((e) => e.connectionId !== conn.id);
        onUpdateExternalEvents([...existingOther, ...syncResultObj.pulledEvents]);
      }

      if (syncResultObj.result.ok) {
        showToast(`「${conn.name}」の同期が完了しました`);
      } else {
        showToast(syncResultObj.result.message, "error");
      }
    } catch (err: any) {
      showToast(`同期エラー: ${err.message}`, "error");
    } finally {
      setSyncingConnId(null);
    }
  };

  // Test Connection
  const handleTestConnection = async (conn: CalendarConnection) => {
    setTestingConnId(conn.id);
    try {
      if (conn.kind === "ics") {
        showToast("ICSプロバイダは正常に動作可能です（認証不要）");
      } else if (conn.kind === "google") {
        const provider = new GoogleCalendarProvider();
        await provider.connect(conn);
        const cals = await provider.listCalendars();
        showToast(`Google Calendar接続成功 (${cals.length}件のカレンダーを検出)`);
      }
    } catch (err: any) {
      showToast(`接続テスト失敗: ${err.message}`, "error");
    } finally {
      setTestingConnId(null);
    }
  };

  // Google Calendar Fetch Calendars helper in modal
  const handleFetchGoogleCalendars = async () => {
    if (!formClientId.trim()) {
      showToast("先にGoogle Client IDを入力してください", "error");
      return;
    }
    setIsLoadingGoogleCals(true);
    try {
      const dummyConn: CalendarConnection = {
        id: "temp",
        name: "temp",
        kind: "google",
        enabled: true,
        direction: "both",
        clientId: formClientId.trim(),
        includeTasks: true,
        includeEvents: true,
        includeCategories: [],
        taskGranularity: "all",
      };
      const provider = new GoogleCalendarProvider();
      await provider.connect(dummyConn);
      const list = await provider.listCalendars();
      setGoogleCalendarList(list);
      if (list.length > 0) {
        setFormTargetCalendarId(list[0].id);
        showToast(`${list.length} 件のカレンダーを取得しました`);
      }
    } catch (err: any) {
      showToast(`カレンダー一覧の取得に失敗: ${err.message}`, "error");
    } finally {
      setIsLoadingGoogleCals(false);
    }
  };

  // Quick Direct ICS Export
  const handleDirectIcsExport = () => {
    try {
      const conn: CalendarConnection = {
        id: "direct-export",
        name: project ? `${project.title} スケジュール` : "研究スケジュール",
        kind: "ics",
        enabled: true,
        direction: "push",
        enableAlarm: icsEnableAlarm,
        includeTasks: icsIncludeTasks,
        includeEvents: icsIncludeEvents,
        includeCategories: [],
        taskGranularity: "all",
      };

      const milestones = project?.milestones || [];
      const items = generateIcsContent(
        // Use sync items helper
        tasks
          .filter(() => icsIncludeTasks)
          .map((t) => ({
            id: `task-${t.id}`,
            localType: "task" as const,
            localId: t.id,
            title: `[研究] ${t.title}`,
            description: `工数: ${t.estimatedHours}h | 進捗: ${t.progress}%\n${t.description}`,
            startDate: t.startDate || t.dueDate,
            dueDate: t.dueDate,
            allDay: true,
            status: t.status,
            category: t.category,
          }))
          .concat(
            events
              .filter(() => icsIncludeEvents)
              .map((e) => ({
                id: `event-${e.id}`,
                localType: "event" as const,
                localId: e.id,
                title: `[学会] ${e.title}`,
                description: `会場: ${e.venue}\n${e.memo}`,
                startDate: e.startDate,
                dueDate: e.endDate || e.startDate,
                allDay: true,
                location: e.venue,
              }))
          ),
        {
          calendarName: project ? `${project.title} - ScholarFlow` : "ScholarFlow",
          enableAlarm: icsEnableAlarm,
        }
      );

      const filename = `scholarflow-${project ? project.title.replace(/\s+/g, "_") : "schedule"}-${
        new Date().toISOString().split("T")[0]
      }.ics`;

      downloadIcsFile(filename, items);
      showToast(`ICSファイルを書き出しました (${filename})`);

      // Add log
      const logEntry: SyncLogEntry = {
        id: `log-${Date.now()}`,
        connectionId: "direct-ics-export",
        connectionName: "ICS直接書き出し",
        at: new Date().toISOString(),
        direction: "push",
        action: "create",
        message: `.ics ファイルをダウンロード出力しました`,
      };
      onUpdateSyncLogs([logEntry, ...syncLogs].slice(0, 100));
    } catch (err: any) {
      showToast(`ICS書き出しエラー: ${err.message}`, "error");
    }
  };

  // Quick Direct ICS Import
  const handleIcsFileProcess = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        if (!text) throw new Error("ファイルを読み込めませんでした");

        const parsed = parseIcsContent(text, "direct-ics-import");
        if (parsed.length === 0) {
          showToast("ファイル内に有効なVEVENT予定が見つかりませんでした", "error");
          return;
        }

        // Add to externalEvents
        const existingOther = externalEvents.filter((ev) => ev.connectionId !== "direct-ics-import");
        const merged = [...existingOther, ...parsed];
        onUpdateExternalEvents(merged);

        showToast(`${parsed.length} 件の外部予定をカレンダーに取り込みました！`);

        const logEntry: SyncLogEntry = {
          id: `log-${Date.now()}`,
          connectionId: "direct-ics-import",
          connectionName: "ICSファイル取り込み",
          at: new Date().toISOString(),
          direction: "pull",
          action: "create",
          message: `${file.name} から ${parsed.length} 件の外部予定を取り込みました (ピン留め登録)`,
        };
        onUpdateSyncLogs([logEntry, ...syncLogs].slice(0, 100));
      } catch (err: any) {
        showToast(`ICS解析エラー: ${err.message}`, "error");
      }
    };
    reader.readAsText(file, "UTF-8");
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingIcs(true);
  };

  const handleDragLeave = () => {
    setIsDraggingIcs(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingIcs(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.name.endsWith(".ics") || file.type.includes("calendar")) {
        handleIcsFileProcess(file);
      } else {
        showToast(".ics ファイルをドロップしてください", "error");
      }
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleIcsFileProcess(e.target.files[0]);
    }
  };

  // Filtered Logs
  const filteredLogs = syncLogs.filter((log) => {
    if (logFilterAction !== "all" && log.action !== logFilterAction) return false;
    if (logFilterConn !== "all" && log.connectionId !== logFilterConn) return false;
    return true;
  });

  return (
    <div className="space-y-8 pb-20">
      {/* Top Header Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">外部カレンダー連携 & 同期設定</h2>
              <p className="text-xs text-slate-500">
                iCalendar (ICS), Google Calendar, 学内REST APIと研究予定・タスクを双方向同期
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleOpenCreateModal("ics")}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>接続を追加</span>
          </button>
        </div>
      </div>

      {/* Quick ICS File Section (Export & Import) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* ICS Quick Export */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">ICSファイル書き出し (RFC 5545)</h3>
            </div>
            <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full font-semibold border border-blue-200">
              認証不要・即時ダウンロード
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            研究タスクや学会出張スケジュールを iCalendar (RFC 5545) 形式で書き出します。Apple カレンダー、Outlook、Google カレンダー等へインポートできます。
          </p>

          <div className="space-y-2.5 pt-1 text-xs">
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={icsIncludeTasks}
                  onChange={(e) => setIcsIncludeTasks(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span>研究タスクを含める ({tasks.length}件)</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={icsIncludeEvents}
                  onChange={(e) => setIcsIncludeEvents(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span>学会・出張を含める ({events.length}件)</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={icsEnableAlarm}
                  onChange={(e) => setIcsEnableAlarm(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span>前日リマインダー (VALARM) を付与</span>
              </label>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              onClick={handleDirectIcsExport}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>.ics ファイルをダウンロード</span>
            </button>
          </div>
        </div>

        {/* ICS Quick Import (Drag & Drop) */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">ICSファイル取り込み (インポート)</h3>
            </div>
            <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-semibold border border-emerald-200">
              外部予定として登録 ({externalEvents.length}件)
            </span>
          </div>

          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 ${
              isDraggingIcs
                ? "border-blue-500 bg-blue-50/50"
                : "border-slate-300 hover:border-blue-400 bg-slate-50/50 hover:bg-white"
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              accept=".ics,text/calendar"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <div className="text-xs font-bold text-slate-800">
              .ics ファイルをドラッグ＆ドロップ、またはクリックして選択
            </div>
            <p className="text-[11px] text-slate-500">
              取り込まれた予定は「外部予定 (origin: external, isPinned: true)」としてカレンダーに重畳表示されます
            </p>
          </div>
        </div>
      </div>

      {/* 取り込み済みの外部予定の管理 */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-purple-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                取り込み済みの外部予定 ({externalEvents.length}件)
              </h3>
              <p className="text-[11px] text-slate-500">
                カレンダーに重ねて表示され、AI再調整では動かせない固定予定として扱われます
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {syncLinks.length > 0 && (
              <button
                onClick={handleResetSyncLinks}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold transition cursor-pointer"
                title="ローカルの予定と外部予定の対応表をリセットします"
              >
                同期リンクをリセット ({syncLinks.length})
              </button>
            )}
            {externalEvents.length > 0 && (
              <button
                onClick={() => handleClearExternalEvents()}
                className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                すべて削除
              </button>
            )}
          </div>
        </div>

        {externalEvents.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            取り込まれた外部予定はありません。ICSファイルの取り込み、または接続の同期を実行してください。
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[320px] overflow-y-auto pr-1">
            {[...externalEvents]
              .sort((a, b) => a.startDate.localeCompare(b.startDate))
              .map((ext) => {
                const conn = connections.find((c) => c.id === ext.connectionId);
                return (
                  <div
                    key={ext.id}
                    className="group flex items-start justify-between gap-3 p-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border bg-purple-50 text-purple-700 border-purple-200 shrink-0">
                          {conn?.name || (ext.connectionId === "direct-ics-import" ? "ICS取り込み" : "外部")}
                        </span>
                        <span className="text-xs font-semibold text-slate-800 truncate">
                          {ext.title}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap gap-x-3">
                        <span>
                          {formatDateJP(ext.startDate)}
                          {ext.endDate && ext.endDate !== ext.startDate
                            ? ` 〜 ${formatDateJP(ext.endDate)}`
                            : ""}
                          {ext.allDay ? "（終日）" : ""}
                        </span>
                        {ext.location && <span>📍 {ext.location}</span>}
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteExternalEvent(ext.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-300 hover:text-rose-500 hover:bg-white transition cursor-pointer shrink-0"
                      title="この外部予定を削除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
          </div>
        )}

        {/* 取得元ごとの一括削除 */}
        {externalEvents.length > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-500">取得元ごとに削除:</span>
            {Array.from(new Set(externalEvents.map((e) => e.connectionId || "direct-ics-import"))).map(
              (connId) => {
                const conn = connections.find((c) => c.id === connId);
                const count = externalEvents.filter(
                  (e) => (e.connectionId || "direct-ics-import") === connId
                ).length;
                return (
                  <button
                    key={connId}
                    onClick={() => handleClearExternalEvents(connId)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-600 text-slate-600 text-[11px] font-semibold transition cursor-pointer"
                  >
                    {conn?.name || (connId === "direct-ics-import" ? "ICS取り込み" : connId)} (
                    {count})
                  </button>
                );
              }
            )}
          </div>
        )}
      </div>

      {/* Active Calendar Connections Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600" />
              登録済みカレンダー接続一覧 ({connections.length}件)
            </h3>
            <p className="text-xs text-slate-500">
              各プロバイダの設定、同期ステータス、テスト接続および手動同期
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {connections.map((conn) => {
            const isSyncing = syncingConnId === conn.id;
            const isTesting = testingConnId === conn.id;

            return (
              <div
                key={conn.id}
                className={`bg-white rounded-xl border p-5 shadow-xs transition flex flex-col justify-between space-y-4 ${
                  conn.enabled ? "border-slate-200" : "border-slate-200 opacity-60 bg-slate-50"
                }`}
              >
                <div>
                  {/* Top Bar: Kind Badge & Status Toggle */}
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1 ${
                        conn.kind === "ics"
                          ? "bg-slate-100 text-slate-800 border border-slate-300"
                          : "bg-blue-100 text-blue-800 border border-blue-300"
                      }`}
                    >
                      {conn.kind === "ics" ? (
                        <FileText className="w-3 h-3" />
                      ) : (
                        <Globe className="w-3 h-3" />
                      )}
                      {conn.kind === "ics" ? "iCalendar (ICS)" : "Google Calendar"}
                    </span>

                    <button
                      onClick={() => handleToggleEnabled(conn.id)}
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded transition cursor-pointer ${
                        conn.enabled
                          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
                          : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                      }`}
                    >
                      {conn.enabled ? "有効" : "無効"}
                    </button>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900 truncate" title={conn.name}>
                    {conn.name}
                  </h4>

                  {/* Metadata info */}
                  <div className="mt-2 space-y-1 text-[11px] text-slate-600">
                    <div className="flex justify-between">
                      <span className="text-slate-500">同期方向:</span>
                      <span className="font-semibold text-slate-800">
                        {conn.direction === "both"
                          ? "双方向 (Push & Pull)"
                          : conn.direction === "push"
                          ? "送信のみ (Push)"
                          : "取得のみ (Pull)"}
                      </span>
                    </div>

                    {conn.kind === "google" && (
                      <div className="flex justify-between truncate">
                        <span className="text-slate-500">カレンダー:</span>
                        <span className="font-mono text-slate-800 truncate max-w-[150px]">
                          {conn.targetCalendarId || "primary"}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between pt-1 border-t border-slate-100">
                      <span className="text-slate-500">最終同期:</span>
                      <span className="text-slate-700">
                        {conn.lastSyncedAt ? new Date(conn.lastSyncedAt).toLocaleString("ja-JP") : "未同期"}
                      </span>
                    </div>
                  </div>

                  {/* Last Result Box */}
                  {conn.lastResult && (
                    <div
                      className={`mt-3 p-2 rounded-lg text-[11px] flex items-start gap-1.5 ${
                        conn.lastResult.ok
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-rose-50 text-rose-800 border border-rose-200"
                      }`}
                    >
                      {conn.lastResult.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                      )}
                      <div className="truncate flex-1">
                        <div className="font-bold truncate">{conn.lastResult.message}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          作成: {conn.lastResult.created} / 更新: {conn.lastResult.updated} / 失敗: {conn.lastResult.failed}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions Footer */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleSyncConnection(conn)}
                      disabled={!conn.enabled || isSyncing}
                      className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                      title="今すぐ同期"
                    >
                      <RefreshCw className={`w-3 h-3 ${isSyncing ? "animate-spin" : ""}`} />
                      <span>{isSyncing ? "同期中..." : "今すぐ同期"}</span>
                    </button>

                    <button
                      onClick={() => handleTestConnection(conn)}
                      disabled={isTesting}
                      className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold transition cursor-pointer"
                      title="接続テスト"
                    >
                      {isTesting ? "テスト中" : "テスト"}
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditModal(conn)}
                      className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition cursor-pointer"
                      title="設定を編集"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => handleDeleteConnection(conn.id)}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition cursor-pointer"
                      title="接続を削除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sync Logs Table Section */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">同期ログ履歴 (直近100件)</h3>
            {syncLogs.length > 0 && (
              <button
                onClick={handleClearLogs}
                className="ml-1 px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-300 hover:text-rose-600 text-slate-500 text-[11px] font-semibold transition cursor-pointer flex items-center gap-1"
                title="同期ログをすべて消去"
              >
                <Trash2 className="w-3 h-3" />
                ログを消去
              </button>
            )}
          </div>

          {/* Filters */}
          <div className="flex items-center gap-2 text-xs">
            <select
              value={logFilterAction}
              onChange={(e) => setLogFilterAction(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700"
            >
              <option value="all">すべてのアクション</option>
              <option value="create">作成 (create)</option>
              <option value="update">更新 (update)</option>
              <option value="skip">スキップ (skip)</option>
              <option value="error">エラー (error)</option>
            </select>

            <select
              value={logFilterConn}
              onChange={(e) => setLogFilterConn(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700"
            >
              <option value="all">すべての接続</option>
              {connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">同期ログはありません</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-bold">
                  <th className="py-2.5 px-3">日時</th>
                  <th className="py-2.5 px-3">接続名</th>
                  <th className="py-2.5 px-3">方向</th>
                  <th className="py-2.5 px-3">アクション</th>
                  <th className="py-2.5 px-3">詳細メッセージ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(log.at).toLocaleString("ja-JP")}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {log.connectionName || log.connectionId}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          log.direction === "push" ? "bg-blue-100 text-blue-800" : "bg-purple-100 text-purple-800"
                        }`}
                      >
                        {log.direction.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          log.action === "create"
                            ? "bg-emerald-100 text-emerald-800"
                            : log.action === "update"
                            ? "bg-blue-100 text-blue-800"
                            : log.action === "error"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-600 leading-tight">{log.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Connection Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 bg-[#0F172A] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/30 flex items-center justify-center">
                  <RefreshCw className="w-5 h-5 text-blue-300" />
                </div>
                <div>
                  <h3 className="font-bold text-base">
                    {editingConnection ? "カレンダー連携の編集" : "カレンダー連携の追加"}
                  </h3>
                  <p className="text-xs text-slate-400">
                    外部カレンダープロバイダの設定と同期条件
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveConnection} className="p-6 overflow-y-auto space-y-4 text-xs text-slate-800 flex-1">
              {/* Provider Kind Selector */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">連携プロバイダ種別</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormKind("ics");
                      if (!editingConnection) setFormName("ICSファイル連携");
                    }}
                    className={`p-3 rounded-lg border text-center transition cursor-pointer ${
                      formKind === "ics"
                        ? "border-blue-600 bg-blue-50 text-blue-900 font-bold"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <FileText className="w-4 h-4 mx-auto mb-1 text-blue-600" />
                    <div>iCalendar (.ics)</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormKind("google");
                      if (!editingConnection) setFormName("研究室 Google カレンダー");
                    }}
                    className={`p-3 rounded-lg border text-center transition cursor-pointer ${
                      formKind === "google"
                        ? "border-blue-600 bg-blue-50 text-blue-900 font-bold"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Globe className="w-4 h-4 mx-auto mb-1 text-blue-600" />
                    <div>Google Calendar</div>
                  </button>
                </div>
              </div>

              {/* Name & Direction */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">接続の表示名 *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="例: 個人Googleカレンダー"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">同期方向</label>
                  <select
                    value={formDirection}
                    onChange={(e) => setFormDirection(e.target.value as SyncDirection)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="both">双方向 (Push & Pull)</option>
                    <option value="push">送信のみ (Push)</option>
                    <option value="pull">取得のみ (Pull)</option>
                  </select>
                </div>
              </div>

              {/* Kind-Specific Configuration Fields */}
              {formKind === "google" && (
                <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded-xl space-y-3">
                  <div className="font-bold text-blue-950 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-blue-600" />
                    Google Calendar 設定
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      OAuth 2.0 Client ID (Google Cloud)
                    </label>
                    <input
                      type="password"
                      value={formClientId}
                      onChange={(e) => setFormClientId(e.target.value)}
                      placeholder="例: 1234567890-abcdefg.apps.googleusercontent.com"
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Google Identity Services Token Clientによる認可を行います。トークンはsessionStorageに安全に保持されます。
                    </p>
                  </div>

                  <div className="flex gap-2 items-end">
                    <div className="flex-1">
                      <label className="block font-semibold text-slate-700 mb-1">
                        対象カレンダー ID
                      </label>
                      <input
                        type="text"
                        value={formTargetCalendarId}
                        onChange={(e) => setFormTargetCalendarId(e.target.value)}
                        placeholder="primary または calendar-id@group.calendar.google.com"
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleFetchGoogleCalendars}
                      disabled={isLoadingGoogleCals}
                      className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      {isLoadingGoogleCals ? "取得中..." : "一覧を取得"}
                    </button>
                  </div>

                  {googleCalendarList.length > 0 && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        取得したカレンダーから選択:
                      </label>
                      <select
                        value={formTargetCalendarId}
                        onChange={(e) => setFormTargetCalendarId(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-medium"
                      >
                        {googleCalendarList.map((cal) => (
                          <option key={cal.id} value={cal.id}>
                            {cal.name} ({cal.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* Sync Filters */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-blue-600" />
                  同期対象フィルタ & 粒度設定
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={formIncludeTasks}
                      onChange={(e) => setFormIncludeTasks(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>研究タスクを含める</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={formIncludeEvents}
                      onChange={(e) => setFormIncludeEvents(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>学会・出張を含める</span>
                  </label>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">タスクの同期粒度</label>
                  <select
                    value={formTaskGranularity}
                    onChange={(e) => setFormTaskGranularity(e.target.value as any)}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="all">全タスク (作業期間および締切日)</option>
                    <option value="dueDateOnly">締切日のみ (終日イベント)</option>
                    <option value="milestoneOnly">マイルストーン関連タスクのみ</option>
                  </select>
                </div>

                {formKind === "ics" && (
                  <label className="flex items-center gap-2 cursor-pointer font-medium pt-1">
                    <input
                      type="checkbox"
                      checked={formEnableAlarm}
                      onChange={(e) => setFormEnableAlarm(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>前日リマインダー (VALARM) を付与</span>
                  </label>
                )}
              </div>

              {/* Enabled toggle */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="form-enabled"
                  checked={formEnabled}
                  onChange={(e) => setFormEnabled(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="form-enabled" className="font-bold text-slate-700 cursor-pointer">
                  この連携を有効にする
                </label>
              </div>

              {/* Modal Actions */}
              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingConnection ? "設定を保存" : "接続を作成"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDialog}
    </div>
  );
};
