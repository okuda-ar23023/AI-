import React, { useState } from "react";
import {
  PlaneTakeoff,
  Clock,
  MapPin,
  ExternalLink,
  Plus,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Layers,
  Sparkles,
  Trash2,
  Info,
  Car,
  BookOpen,
  Mic,
  Utensils,
  ClipboardList,
  Coffee,
  Pencil,
  X,
  Search,
} from "lucide-react";
import { EventEntry, ItineraryItem, AdminTodo, EventDay } from "../types";
import { AdminTodoDetailModal } from "./AdminTodoDetailModal";
import {
  formatDateJP,
  getTodayString,
  addDays,
  diffDays,
  getTaskStatusInfo,
} from "../utils/dateUtils";

interface EventDetailViewProps {
  events: EventEntry[];
  selectedEventId?: string;
  onSelectEvent: (id: string) => void;
  onUpdateEvent: (event: EventEntry) => void;
  onDeleteEvent: (id: string) => void;
  onOpenNewEventModal: () => void;
}

export const EventDetailView: React.FC<EventDetailViewProps> = ({
  events,
  selectedEventId,
  onSelectEvent,
  onUpdateEvent,
  onDeleteEvent,
  onOpenNewEventModal,
}) => {
  const today = getTodayString();
  const currentEvent = events.find((e) => e.id === selectedEventId) || events[0];

  const [activeDayDate, setActiveDayDate] = useState<string>(() => {
    return currentEvent?.days?.[0]?.date || currentEvent?.startDate || today;
  });

  // Admin todo add form state
  const [newAdminTitle, setNewAdminTitle] = useState("");
  const [newAdminTiming, setNewAdminTiming] = useState<"before" | "during" | "after">("before");
  const [newAdminDueDate, setNewAdminDueDate] = useState(today);
  const [isAddingAdminTodo, setIsAddingAdminTodo] = useState(false);

  // Itinerary item add form state
  const [isAddingItin, setIsAddingItin] = useState(false);
  const [itinTime, setItinTime] = useState("09:00");
  const [itinDuration, setItinDuration] = useState(60);
  const [itinTitle, setItinTitle] = useState("");
  const [itinType, setItinType] = useState<ItineraryItem["type"]>("session");
  const [itinPlace, setItinPlace] = useState("");
  const [itinNote, setItinNote] = useState("");

  // 既存項目のインライン編集
  const [editingTodoIndex, setEditingTodoIndex] = useState<number | null>(null);
  const [detailTodoIndex, setDetailTodoIndex] = useState<number | null>(null);
  const [todoDraft, setTodoDraft] = useState<{
    title: string;
    dueDate: string;
    timing: AdminTodo["timing"];
    note: string;
  }>({ title: "", dueDate: today, timing: "before", note: "" });

  const [editingItinId, setEditingItinId] = useState<string | null>(null);
  const [itinDraft, setItinDraft] = useState<{
    time: string;
    durationMinutes: number;
    title: string;
    type: ItineraryItem["type"];
    place: string;
    note: string;
  }>({ time: "09:00", durationMinutes: 60, title: "", type: "session", place: "", note: "" });

  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [headerDraft, setHeaderDraft] = useState<{
    title: string;
    kind: EventEntry["kind"];
    venue: string;
    startDate: string;
    endDate: string;
    departureFrom: string;
    memo: string;
  }>({
    title: "",
    kind: "conference",
    venue: "",
    startDate: today,
    endDate: today,
    departureFrom: "",
    memo: "",
  });

  if (!currentEvent) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-4">
        <PlaneTakeoff className="w-10 h-10 text-blue-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">
          学会・出張イベントが登録されていません
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          学会名や会場、日程を入力すると、AIが時間単位の移動・セッション行程表と、出張前中後の事務手続き（申請・精算）チェックリストを自動生成します。
        </p>
        <button
          onClick={onOpenNewEventModal}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition cursor-pointer"
        >
          AIで学会スケジュールを作成する
        </button>
      </div>
    );
  }

  // Active day's itinerary
  const activeDay =
    currentEvent.days.find((d) => d.date === activeDayDate) || currentEvent.days[0];

  // AI生成の adminTodos は id が重複することがあるため、id ではなく
  // 配列内の位置で対象を特定する（重複時に複数行が同時に切り替わるのを防ぐ）
  const handleToggleAdminTodoAt = (index: number) => {
    const updatedAdminTodos = currentEvent.adminTodos.map((t, i) =>
      i === index ? { ...t, done: !t.done } : t
    );
    onUpdateEvent({
      ...currentEvent,
      adminTodos: updatedAdminTodos,
    });
  };

  const handleAddAdminTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminTitle.trim()) return;

    const newTodo: AdminTodo = {
      id: `adm-${Date.now()}`,
      title: newAdminTitle.trim(),
      timing: newAdminTiming,
      dueDate: newAdminDueDate,
      done: false,
    };

    onUpdateEvent({
      ...currentEvent,
      adminTodos: [...currentEvent.adminTodos, newTodo],
    });

    setNewAdminTitle("");
    setIsAddingAdminTodo(false);
  };

  const handleDeleteAdminTodoAt = (index: number) => {
    onUpdateEvent({
      ...currentEvent,
      adminTodos: currentEvent.adminTodos.filter((_, i) => i !== index),
    });
    setEditingTodoIndex(null);
  };

  const startEditAdminTodo = (todo: AdminTodo, index: number) => {
    setEditingTodoIndex(index);
    setTodoDraft({
      title: todo.title,
      dueDate: todo.dueDate,
      timing: todo.timing,
      note: todo.note || "",
    });
  };

  const handleSaveAdminTodoAt = (index: number) => {
    if (!todoDraft.title.trim()) return;
    onUpdateEvent({
      ...currentEvent,
      adminTodos: currentEvent.adminTodos.map((t, i) =>
        i === index
          ? {
              ...t,
              title: todoDraft.title.trim(),
              dueDate: todoDraft.dueDate,
              timing: todoDraft.timing,
              note: todoDraft.note.trim() || undefined,
            }
          : t
      ),
    });
    setEditingTodoIndex(null);
  };

  const handleAddItinItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itinTitle.trim() || !activeDay) return;

    const newItem: ItineraryItem = {
      id: `itin-${Date.now()}`,
      time: itinTime,
      durationMinutes: Number(itinDuration) || 30,
      title: itinTitle.trim(),
      type: itinType,
      place: itinPlace.trim() || undefined,
      note: itinNote.trim() || undefined,
    };

    const updatedDays = currentEvent.days.map((d) => {
      if (d.date === activeDay.date) {
        const sortedItems = [...d.items, newItem].sort((a, b) => a.time.localeCompare(b.time));
        return { ...d, items: sortedItems };
      }
      return d;
    });

    onUpdateEvent({
      ...currentEvent,
      days: updatedDays,
    });

    setItinTitle("");
    setItinPlace("");
    setItinNote("");
    setIsAddingItin(false);
  };

  const handleDeleteItinItem = (itemId: string) => {
    if (!activeDay) return;
    const updatedDays = currentEvent.days.map((d) => {
      if (d.date === activeDay.date) {
        return { ...d, items: d.items.filter((i) => i.id !== itemId) };
      }
      return d;
    });
    onUpdateEvent({
      ...currentEvent,
      days: updatedDays,
    });
    if (editingItinId === itemId) setEditingItinId(null);
  };

  const startEditItinItem = (item: ItineraryItem) => {
    setEditingItinId(item.id);
    setItinDraft({
      time: item.time,
      durationMinutes: item.durationMinutes,
      title: item.title,
      type: item.type,
      place: item.place || "",
      note: item.note || "",
    });
  };

  const handleSaveItinItem = (itemId: string) => {
    if (!itinDraft.title.trim() || !activeDay) return;

    const updatedDays = currentEvent.days.map((d) => {
      if (d.date !== activeDay.date) return d;
      const items = d.items
        .map((i) =>
          i.id === itemId
            ? {
                ...i,
                time: itinDraft.time,
                durationMinutes: Number(itinDraft.durationMinutes) || 30,
                title: itinDraft.title.trim(),
                type: itinDraft.type,
                place: itinDraft.place.trim() || undefined,
                note: itinDraft.note.trim() || undefined,
              }
            : i
        )
        .sort((a, b) => a.time.localeCompare(b.time));
      return { ...d, items };
    });

    onUpdateEvent({ ...currentEvent, days: updatedDays });
    setEditingItinId(null);
  };

  const startEditHeader = () => {
    setHeaderDraft({
      title: currentEvent.title,
      kind: currentEvent.kind,
      venue: currentEvent.venue,
      startDate: currentEvent.startDate,
      endDate: currentEvent.endDate,
      departureFrom: currentEvent.departureFrom || "",
      memo: currentEvent.memo || "",
    });
    setIsEditingHeader(true);
  };

  const handleSaveHeader = (e: React.FormEvent) => {
    e.preventDefault();
    if (!headerDraft.title.trim()) return;

    onUpdateEvent({
      ...currentEvent,
      title: headerDraft.title.trim(),
      kind: headerDraft.kind,
      venue: headerDraft.venue.trim(),
      startDate: headerDraft.startDate,
      endDate:
        headerDraft.endDate < headerDraft.startDate ? headerDraft.startDate : headerDraft.endDate,
      departureFrom: headerDraft.departureFrom.trim(),
      memo: headerDraft.memo.trim(),
    });
    setIsEditingHeader(false);
  };

  const getItinTypeBadge = (type: ItineraryItem["type"]) => {
    switch (type) {
      case "move":
        return {
          label: "移動・交通",
          icon: <Car className="w-3 h-3 text-cyan-600" />,
          color: "bg-cyan-50 text-cyan-700 border-cyan-200",
        };
      case "present":
        return {
          label: "発表・登壇",
          icon: <Mic className="w-3 h-3 text-purple-600" />,
          color: "bg-purple-100 text-purple-800 border-purple-300 font-bold",
        };
      case "session":
        return {
          label: "セッション聴講",
          icon: <BookOpen className="w-3 h-3 text-blue-600" />,
          color: "bg-blue-50 text-blue-700 border-blue-200",
        };
      case "meal":
        return {
          label: "食事・懇親会",
          icon: <Utensils className="w-3 h-3 text-amber-600" />,
          color: "bg-amber-50 text-amber-800 border-amber-200",
        };
      case "admin":
        return {
          label: "受付・事務",
          icon: <ClipboardList className="w-3 h-3 text-slate-600" />,
          color: "bg-slate-100 text-slate-700 border-slate-300",
        };
      case "free":
        return {
          label: "休憩・自由",
          icon: <Coffee className="w-3 h-3 text-emerald-600" />,
          color: "bg-emerald-50 text-emerald-700 border-emerald-200",
        };
    }
  };

  // Group Admin Todos（元配列での位置を保持したまま区分ごとに分類）
  const indexedTodos = currentEvent.adminTodos.map((todo, index) => ({ todo, index }));
  const todosOf = (timing: AdminTodo["timing"]) =>
    indexedTodos.filter((x) => x.todo.timing === timing);

  // 出張前・中・後を同じ書式で描画するためのセクション定義
  const adminSections: {
    timing: AdminTodo["timing"];
    label: string;
    headerClass: string;
    countClass: string;
    entries: { todo: AdminTodo; index: number }[];
  }[] = [
    {
      timing: "before",
      label: "出張前 (before: 申請・手配)",
      headerClass: "text-blue-900 bg-blue-50/80",
      countClass: "text-blue-600",
      entries: todosOf("before"),
    },
    {
      timing: "during",
      label: "出張中 (during: 領収書保管・証跡)",
      headerClass: "text-amber-900 bg-amber-50/80",
      countClass: "text-amber-700",
      entries: todosOf("during"),
    },
    {
      timing: "after",
      label: "出張後 (after: 報告書・旅費精算)",
      headerClass: "text-emerald-900 bg-emerald-50/80",
      countClass: "text-emerald-700",
      entries: todosOf("after"),
    },
  ];

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    currentEvent.venue
  )}`;

  return (
    <div className="space-y-6 pb-16">
      {/* ⚠️ REQUIRED PROMINENT DISCLAIMER BANNER */}
      <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3.5 flex items-center gap-3 text-amber-900 shadow-2xs">
        <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
        <div className="text-xs">
          <strong className="font-bold">【重要なお知らせ】</strong>
          移動時間はAIの推定値です。天候やダイヤ改正等により変動するため、<strong>必ず実際の時刻表や乗り換え案内アプリで最新の時刻をご確認ください。</strong>
        </div>
      </div>

      {/* Event Header & Selector */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            {/* Event Switcher */}
            {events.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">選択中の学会:</span>
                <select
                  value={currentEvent.id}
                  onChange={(e) => onSelectEvent(e.target.value)}
                  className="text-xs font-bold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1"
                >
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                {currentEvent.kind === "conference"
                  ? "学術大会 / 国際会議"
                  : currentEvent.kind === "meeting"
                  ? "研究会 / ゼミ合宿"
                  : currentEvent.kind === "fieldwork"
                  ? "フィールドワーク"
                  : "その他"}
              </span>
              <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                期間: <strong>{formatDateJP(currentEvent.startDate)}</strong> 〜{" "}
                <strong>{formatDateJP(currentEvent.endDate)}</strong>
              </span>
            </div>

            <h2 className="text-lg font-bold text-slate-900">{currentEvent.title}</h2>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pt-1">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-red-500" />
                会場: <strong>{currentEvent.venue}</strong>
              </span>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-0.5 hover:underline"
              >
                Google Mapsで開く
                <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-slate-400">•</span>
              <span>
                出発地: <strong>{currentEvent.departureFrom || "自宅・研究室"}</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => (isEditingHeader ? setIsEditingHeader(false) : startEditHeader())}
              className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border ${
                isEditingHeader
                  ? "bg-slate-200 border-slate-300 text-slate-700"
                  : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
              title="学会・出張の基本情報を編集"
            >
              {isEditingHeader ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
              {isEditingHeader ? "編集を閉じる" : "内容を編集"}
            </button>
            <button
              onClick={onOpenNewEventModal}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5" />
              新規学会をAI追加
            </button>
            <button
              onClick={() => onDeleteEvent(currentEvent.id)}
              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
              title="このイベントを削除"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 基本情報の編集フォーム（編集中はメモ表示の代わりに表示） */}
        {isEditingHeader ? (
          <form
            onSubmit={handleSaveHeader}
            className="mt-4 p-4 rounded-lg bg-slate-50 border border-blue-200 space-y-3 text-xs"
          >
            <div>
              <label className="block font-semibold text-slate-700 mb-1">学会・イベント名 *</label>
              <input
                type="text"
                required
                value={headerDraft.title}
                onChange={(e) => setHeaderDraft({ ...headerDraft, title: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg p-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">種別</label>
                <select
                  value={headerDraft.kind}
                  onChange={(e) =>
                    setHeaderDraft({ ...headerDraft, kind: e.target.value as EventEntry["kind"] })
                  }
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 cursor-pointer"
                >
                  <option value="conference">学術大会 / 国際会議</option>
                  <option value="meeting">研究会 / ゼミ合宿</option>
                  <option value="fieldwork">フィールドワーク</option>
                  <option value="other">その他</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">出発地</label>
                <input
                  type="text"
                  value={headerDraft.departureFrom}
                  onChange={(e) =>
                    setHeaderDraft({ ...headerDraft, departureFrom: e.target.value })
                  }
                  placeholder="自宅 / 大学研究室"
                  className="w-full bg-white border border-slate-300 rounded-lg p-2"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">会場</label>
              <input
                type="text"
                value={headerDraft.venue}
                onChange={(e) => setHeaderDraft({ ...headerDraft, venue: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg p-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">開始日</label>
                <input
                  type="date"
                  value={headerDraft.startDate}
                  onChange={(e) => setHeaderDraft({ ...headerDraft, startDate: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">終了日</label>
                <input
                  type="date"
                  value={headerDraft.endDate}
                  onChange={(e) => setHeaderDraft({ ...headerDraft, endDate: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                特記事項・持ち物メモ
              </label>
              <textarea
                rows={2}
                value={headerDraft.memo}
                onChange={(e) => setHeaderDraft({ ...headerDraft, memo: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg p-2"
              />
            </div>

            <p className="text-[11px] text-slate-500">
              ※ 日程を変更しても行程表の日付は自動では作り直されません。行程表は日ごとに個別に編集してください。
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsEditingHeader(false)}
                className="px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
              >
                変更を保存
              </button>
            </div>
          </form>
        ) : (
          currentEvent.memo && (
            <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2">
              <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold text-slate-900">特記事項・持ち物メモ:</strong>{" "}
                {currentEvent.memo}
              </div>
            </div>
          )
        )}
      </div>

      {/* Main Grid: Itinerary Timeline (Left 2 cols) + Administrative Checklist (Right 1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Day-by-Day Timeline Itinerary */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  時間単位の行動予定タイムライン
                </h3>
                <p className="text-xs text-slate-500">
                  移動、セッション聴講、口頭発表、懇親会の詳細スケジュール
                </p>
              </div>

              <button
                onClick={() => setIsAddingItin(!isAddingItin)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition self-start sm:self-auto cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                予定を追加
              </button>
            </div>

            {/* Day Selector Tabs */}
            {currentEvent.days.length > 0 && (
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
                {currentEvent.days.map((d, index) => {
                  const isActive = d.date === (activeDay?.date || currentEvent.startDate);
                  return (
                    <button
                      key={d.date}
                      onClick={() => setActiveDayDate(d.date)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition shrink-0 cursor-pointer ${
                        isActive
                          ? "bg-blue-600 text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {index + 1}日目: {formatDateJP(d.date)} ({d.items.length}件)
                    </button>
                  );
                })}
              </div>
            )}

            {/* Add Itinerary Item Form */}
            {isAddingItin && (
              <form
                onSubmit={handleAddItinItem}
                className="p-3.5 bg-slate-50 rounded-xl border border-blue-200 space-y-3"
              >
                <div className="font-bold text-xs text-blue-900">行動予定を手動追加</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      時刻 (HH:mm)
                    </label>
                    <input
                      type="time"
                      required
                      value={itinTime}
                      onChange={(e) => setItinTime(e.target.value)}
                      className="w-full text-xs bg-white border border-slate-300 rounded-lg p-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      所要時間 (分)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="600"
                      value={itinDuration}
                      onChange={(e) => setItinDuration(Number(e.target.value))}
                      className="w-full text-xs bg-white border border-slate-300 rounded-lg p-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      行動区分
                    </label>
                    <select
                      value={itinType}
                      onChange={(e) => setItinType(e.target.value as ItineraryItem["type"])}
                      className="w-full text-xs bg-white border border-slate-300 rounded-lg p-1.5"
                    >
                      <option value="session">セッション聴講</option>
                      <option value="present">発表・登壇</option>
                      <option value="move">移動・交通</option>
                      <option value="meal">食事・懇親会</option>
                      <option value="admin">受付・事務</option>
                      <option value="free">休憩・自由</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      場所・教室
                    </label>
                    <input
                      type="text"
                      placeholder="例: 第3会場 B2F"
                      value={itinPlace}
                      onChange={(e) => setItinPlace(e.target.value)}
                      className="w-full text-xs bg-white border border-slate-300 rounded-lg p-1.5"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      行動内容 *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="例: 口頭発表「深層強化学習を用いた経路探索」"
                      value={itinTitle}
                      onChange={(e) => setItinTitle(e.target.value)}
                      className="w-full text-xs bg-white border border-slate-300 rounded-lg p-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      メモ・注意事項
                    </label>
                    <input
                      type="text"
                      placeholder="例: HDMI接続確認、質疑5分"
                      value={itinNote}
                      onChange={(e) => setItinNote(e.target.value)}
                      className="w-full text-xs bg-white border border-slate-300 rounded-lg p-1.5"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingItin(false)}
                    className="px-3 py-1 text-xs text-slate-600 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    キャンセル
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 text-xs font-semibold bg-blue-600 text-white rounded-md hover:bg-blue-700 cursor-pointer"
                  >
                    追加する
                  </button>
                </div>
              </form>
            )}

            {/* Timeline Vertical Stack */}
            <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
              {activeDay?.items && activeDay.items.length > 0 ? (
                activeDay.items.map((item) => {
                  const typeBadge = getItinTypeBadge(item.type);
                  const isEditing = editingItinId === item.id;

                  return (
                    <div key={item.id} className="relative group">
                      {/* Timeline dot */}
                      <div
                        className={`absolute -left-6 top-1 w-3.5 h-3.5 rounded-full border-2 border-white shadow-2xs ${
                          item.type === "present"
                            ? "bg-purple-600 ring-2 ring-purple-300"
                            : item.type === "move"
                            ? "bg-cyan-500"
                            : "bg-blue-500"
                        }`}
                      />

                      {isEditing ? (
                        <div className="p-3.5 rounded-xl border border-blue-300 bg-blue-50/50 space-y-2 text-xs">
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                開始時刻
                              </label>
                              <input
                                type="time"
                                value={itinDraft.time}
                                onChange={(e) =>
                                  setItinDraft({ ...itinDraft, time: e.target.value })
                                }
                                className="w-full bg-white border border-slate-300 rounded p-1.5"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                所要(分)
                              </label>
                              <input
                                type="number"
                                min={5}
                                step={5}
                                value={itinDraft.durationMinutes}
                                onChange={(e) =>
                                  setItinDraft({
                                    ...itinDraft,
                                    durationMinutes: Number(e.target.value),
                                  })
                                }
                                className="w-full bg-white border border-slate-300 rounded p-1.5"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                種別
                              </label>
                              <select
                                value={itinDraft.type}
                                onChange={(e) =>
                                  setItinDraft({
                                    ...itinDraft,
                                    type: e.target.value as ItineraryItem["type"],
                                  })
                                }
                                className="w-full bg-white border border-slate-300 rounded p-1.5 cursor-pointer"
                              >
                                <option value="move">移動・交通</option>
                                <option value="session">セッション聴講</option>
                                <option value="present">発表・登壇</option>
                                <option value="meal">食事・懇親会</option>
                                <option value="admin">受付・事務</option>
                                <option value="free">休憩・自由</option>
                              </select>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={itinDraft.title}
                            onChange={(e) => setItinDraft({ ...itinDraft, title: e.target.value })}
                            placeholder="行動内容"
                            className="w-full bg-white border border-slate-300 rounded p-1.5"
                          />
                          <input
                            type="text"
                            value={itinDraft.place}
                            onChange={(e) => setItinDraft({ ...itinDraft, place: e.target.value })}
                            placeholder="場所・会場・交通機関"
                            className="w-full bg-white border border-slate-300 rounded p-1.5"
                          />
                          <input
                            type="text"
                            value={itinDraft.note}
                            onChange={(e) => setItinDraft({ ...itinDraft, note: e.target.value })}
                            placeholder="メモ（持ち物・注意点など）"
                            className="w-full bg-white border border-slate-300 rounded p-1.5"
                          />

                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setEditingItinId(null)}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200 rounded cursor-pointer"
                            >
                              キャンセル
                            </button>
                            <button
                              onClick={() => handleSaveItinItem(item.id)}
                              className="px-2.5 py-1 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded cursor-pointer"
                            >
                              保存
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`p-3.5 rounded-xl border transition ${
                            item.type === "present"
                              ? "bg-purple-50/60 border-purple-200 shadow-xs"
                              : "bg-white border-slate-200 hover:border-blue-200"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                                {item.time} ({item.durationMinutes}分)
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded border flex items-center gap-1 ${typeBadge.color}`}
                              >
                                {typeBadge.icon}
                                {typeBadge.label}
                              </span>
                              {item.place && (
                                <span className="text-[11px] text-slate-500 flex items-center gap-0.5">
                                  📍 {item.place}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                onClick={() => startEditItinItem(item)}
                                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-blue-600 transition p-1 cursor-pointer"
                                title="編集"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteItinItem(item.id)}
                                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600 transition p-1 cursor-pointer"
                                title="削除"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <h4 className="text-xs font-bold text-slate-900 mt-1.5">{item.title}</h4>

                          {item.note && (
                            <p className="text-[11px] text-slate-600 mt-1 bg-slate-50/80 p-2 rounded border border-slate-100">
                              💡 {item.note}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-lg">
                  この日のタイムライン行動予定はまだありません。
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Academic Administrative Checklist */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                  <ClipboardList className="w-4 h-4 text-blue-600" />
                  事務手続きチェックリスト
                </h3>
                <p className="text-[11px] text-slate-500">
                  出張申請、参加登録、領収書保管、旅費精算
                </p>
              </div>

              <button
                onClick={() => setIsAddingAdminTodo(!isAddingAdminTodo)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                追加
              </button>
            </div>

            {/* Add Custom Admin Todo Form */}
            {isAddingAdminTodo && (
              <form
                onSubmit={handleAddAdminTodo}
                className="p-3 bg-slate-50 rounded-lg border border-blue-200 space-y-2 text-xs"
              >
                <input
                  type="text"
                  required
                  placeholder="手続き名 (例: 専攻事務へ出張願提出)"
                  value={newAdminTitle}
                  onChange={(e) => setNewAdminTitle(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded p-1.5"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newAdminTiming}
                    onChange={(e) => setNewAdminTiming(e.target.value as any)}
                    className="bg-white border border-slate-300 rounded p-1.5"
                  >
                    <option value="before">出張前 (before)</option>
                    <option value="during">出張中 (during)</option>
                    <option value="after">出張後 (after)</option>
                  </select>
                  <input
                    type="date"
                    required
                    value={newAdminDueDate}
                    onChange={(e) => setNewAdminDueDate(e.target.value)}
                    className="bg-white border border-slate-300 rounded p-1.5"
                  />
                </div>
                <div className="flex justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsAddingAdminTodo(false)}
                    className="px-2 py-1 text-slate-500 cursor-pointer"
                  >
                    キャンセル
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 bg-blue-600 text-white rounded font-medium cursor-pointer hover:bg-blue-700"
                  >
                    保存
                  </button>
                </div>
              </form>
            )}

            {/* 出張前 / 出張中 / 出張後 を同一フォーマットで描画
                （チェックボックス・編集・削除・期限超過表示をすべて共通化） */}
            {adminSections.map((section, sectionIdx) => (
              <div
                key={section.timing}
                className={`space-y-2 ${
                  sectionIdx > 0 ? "pt-2 border-t border-slate-100" : ""
                }`}
              >
                <div
                  className={`text-[11px] font-bold px-2 py-1 rounded flex items-center justify-between ${section.headerClass}`}
                >
                  <span>{section.label}</span>
                  <span className={`text-[10px] font-normal ${section.countClass}`}>
                    {section.entries.filter((x) => x.todo.done).length}/{section.entries.length}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {section.entries.length === 0 && (
                    <p className="text-[11px] text-slate-400 px-2 py-1.5">
                      この区分の手続きはまだありません。
                    </p>
                  )}

                  {section.entries.map(({ todo, index }) => {
                    const isOverdue = !todo.done && todo.dueDate < today;

                    // 編集中の行
                    if (editingTodoIndex === index) {
                      return (
                        <div
                          key={`${todo.id}-${index}`}
                          className="p-2.5 rounded-lg border border-blue-300 bg-blue-50/50 space-y-2 text-xs"
                        >
                          <input
                            type="text"
                            value={todoDraft.title}
                            onChange={(e) =>
                              setTodoDraft({ ...todoDraft, title: e.target.value })
                            }
                            placeholder="手続き名"
                            className="w-full bg-white border border-slate-300 rounded p-1.5"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={todoDraft.timing}
                              onChange={(e) =>
                                setTodoDraft({
                                  ...todoDraft,
                                  timing: e.target.value as AdminTodo["timing"],
                                })
                              }
                              className="bg-white border border-slate-300 rounded p-1.5 cursor-pointer"
                            >
                              <option value="before">出張前 (before)</option>
                              <option value="during">出張中 (during)</option>
                              <option value="after">出張後 (after)</option>
                            </select>
                            <input
                              type="date"
                              value={todoDraft.dueDate}
                              onChange={(e) =>
                                setTodoDraft({ ...todoDraft, dueDate: e.target.value })
                              }
                              className="bg-white border border-slate-300 rounded p-1.5"
                            />
                          </div>
                          <input
                            type="text"
                            value={todoDraft.note}
                            onChange={(e) => setTodoDraft({ ...todoDraft, note: e.target.value })}
                            placeholder="メモ（様式名・提出先など）"
                            className="w-full bg-white border border-slate-300 rounded p-1.5"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingTodoIndex(null)}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200 rounded cursor-pointer"
                            >
                              キャンセル
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveAdminTodoAt(index)}
                              className="px-2.5 py-1 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded cursor-pointer"
                            >
                              保存
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={`${todo.id}-${index}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleToggleAdminTodoAt(index)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleToggleAdminTodoAt(index);
                          }
                        }}
                        title={todo.done ? "クリックで未完了に戻す" : "クリックで完了にする"}
                        className={`group p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 transition cursor-pointer select-none ${
                          todo.done
                            ? "bg-slate-50 border-slate-200 hover:bg-slate-100"
                            : isOverdue
                            ? "bg-red-50 border-red-300 hover:bg-red-100"
                            : "bg-white border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <span className="mt-0.5 shrink-0 text-slate-400 group-hover:text-blue-600 transition">
                          {todo.done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <span className="block w-4 h-4 rounded-md border-2 border-slate-300 group-hover:border-blue-500 transition" />
                          )}
                        </span>

                        <div className="flex-1 min-w-0">
                          <div
                            className={`font-semibold ${
                              todo.done ? "line-through text-slate-400" : "text-slate-900"
                            }`}
                          >
                            {todo.title}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            <span className={isOverdue ? "text-red-700 font-bold" : ""}>
                              期限: {formatDateJP(todo.dueDate)}
                              {isOverdue ? "（超過）" : ""}
                            </span>
                          </div>
                          {todo.note && (
                            <div className="text-[10px] text-slate-400 mt-0.5">{todo.note}</div>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailTodoIndex(index);
                            }}
                            className="text-slate-300 hover:text-blue-600 p-1 rounded hover:bg-white cursor-pointer transition"
                            title="詳細を表示"
                          >
                            <Search className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditAdminTodo(todo, index);
                            }}
                            className="text-slate-300 hover:text-blue-600 p-1 rounded hover:bg-white cursor-pointer transition"
                            title="編集"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteAdminTodoAt(index);
                            }}
                            className="text-slate-300 hover:text-red-500 p-1 rounded hover:bg-white cursor-pointer transition"
                            title="削除"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 事務手続きの詳細 */}
      <AdminTodoDetailModal
        todo={detailTodoIndex !== null ? currentEvent.adminTodos[detailTodoIndex] || null : null}
        event={currentEvent}
        today={today}
        onClose={() => setDetailTodoIndex(null)}
        onToggle={
          detailTodoIndex !== null ? () => handleToggleAdminTodoAt(detailTodoIndex) : undefined
        }
        onEdit={
          detailTodoIndex !== null
            ? () => {
                const target = currentEvent.adminTodos[detailTodoIndex];
                if (target) startEditAdminTodo(target, detailTodoIndex);
                setDetailTodoIndex(null);
              }
            : undefined
        }
        onDelete={
          detailTodoIndex !== null
            ? () => {
                handleDeleteAdminTodoAt(detailTodoIndex);
                setDetailTodoIndex(null);
              }
            : undefined
        }
      />
    </div>
  );
};
