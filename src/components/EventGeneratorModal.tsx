import React, { useState, useEffect } from "react";
import {
  PlaneTakeoff,
  X,
  Sparkles,
  MapPin,
  Calendar,
  AlertCircle,
  Clock,
  BookMarked,
  Save,
  Trash2,
} from "lucide-react";
import { EventEntry, EventDay, AdminTodo, EventTemplate } from "../types";
import { addDays, getTodayString, diffDays } from "../utils/dateUtils";
import { requestAIGenerateEventSchedule } from "../services/aiService";

interface EventGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEventCreated: (event: EventEntry, autoReadjust: boolean) => void;
  templates: EventTemplate[];
  onSaveTemplate: (template: EventTemplate) => void;
  onDeleteTemplate: (templateId: string) => void;
}

export const EventGeneratorModal: React.FC<EventGeneratorModalProps> = ({
  isOpen,
  onClose,
  onEventCreated,
  templates,
  onSaveTemplate,
  onDeleteTemplate,
}) => {
  const today = getTodayString();
  const [title, setTitle] = useState("");
  const [venue, setVenue] = useState("");
  const [startDate, setStartDate] = useState(addDays(today, 30));
  const [endDate, setEndDate] = useState(addDays(today, 31));
  const [departureFrom, setDepartureFrom] = useState("東京駅 / 自宅");
  const [hasPresentation, setHasPresentation] = useState(true);
  const [presentationTime, setPresentationTime] = useState("2日目 午後14:00〜14:30");
  const [hasStay, setHasStay] = useState(true);
  const [autoReadjustTasks, setAutoReadjustTasks] = useState(true);

  // 詳細設定
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [kind, setKind] = useState<EventEntry["kind"]>("conference");
  const [transportMode, setTransportMode] = useState("新幹線");
  const [departureTimePreference, setDepartureTimePreference] = useState("");
  const [returnTimePreference, setReturnTimePreference] = useState("");
  const [registrationDeadline, setRegistrationDeadline] = useState("");
  const [presentationFormat, setPresentationFormat] = useState<"oral" | "poster" | "both">("oral");
  const [presentationMinutes, setPresentationMinutes] = useState(15);
  const [stayNights, setStayNights] = useState(1);
  const [joinsBanquet, setJoinsBanquet] = useState(true);
  const [settlementDeadlineDays, setSettlementDeadlineDays] = useState(7);
  const [budgetNote, setBudgetNote] = useState("");
  const [companions, setCompanions] = useState("");
  const [extraNote, setExtraNote] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // テンプレート
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  // window.prompt はサンドボックス化された iframe で無効なため、画面内の入力欄で名前を受け取る
  const [isNamingTemplate, setIsNamingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");

  const applyTemplate = (tpl: EventTemplate) => {
    const start = addDays(today, tpl.leadDays);
    setKind(tpl.kind);
    if (tpl.venue) setVenue(tpl.venue);
    setDepartureFrom(tpl.departureFrom);
    setStartDate(start);
    setEndDate(addDays(start, Math.max(0, tpl.durationDays - 1)));
    setTransportMode(tpl.transportMode);
    setDepartureTimePreference(tpl.departureTimePreference);
    setReturnTimePreference(tpl.returnTimePreference);
    setHasPresentation(tpl.hasPresentation);
    setPresentationFormat(tpl.presentationFormat);
    setPresentationMinutes(tpl.presentationMinutes);
    setHasStay(tpl.hasStay);
    setStayNights(tpl.stayNights);
    setJoinsBanquet(tpl.joinsBanquet);
    setSettlementDeadlineDays(tpl.settlementDeadlineDays);
    setBudgetNote(tpl.budgetNote);
    setExtraNote(tpl.extraNote);
    setSelectedTemplateId(tpl.id);
  };

  // モーダルを開いたとき、既定テンプレートがあれば自動で適用する
  useEffect(() => {
    if (!isOpen) return;
    const def = templates.find((t) => t.isDefault);
    if (def) {
      applyTemplate(def);
    } else {
      setSelectedTemplateId("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleSaveAsTemplate = () => {
    const trimmed = templateName.trim();
    if (!trimmed) return;

    const target = templates.find((t) => t.name === trimmed && !t.isBuiltIn);
    const durationDays = Math.max(1, diffDays(startDate, endDate) + 1);

    onSaveTemplate({
      id: target ? target.id : `tpl-event-${Date.now()}`,
      name: trimmed,
      description: `${durationDays}日間 / ${transportMode} / ${
        hasStay ? `${stayNights}泊` : "日帰り"
      }${hasPresentation ? " / 発表あり" : ""}`,
      isDefault: target?.isDefault ?? false,
      isBuiltIn: false,
      kind,
      venue: venue.trim(),
      departureFrom: departureFrom.trim(),
      durationDays,
      leadDays: Math.max(0, diffDays(today, startDate)),
      transportMode: transportMode.trim(),
      departureTimePreference: departureTimePreference.trim(),
      returnTimePreference: returnTimePreference.trim(),
      hasPresentation,
      presentationFormat,
      presentationMinutes: Number(presentationMinutes) || 15,
      hasStay,
      stayNights: Number(stayNights) || 0,
      joinsBanquet,
      settlementDeadlineDays: Number(settlementDeadlineDays) || 7,
      budgetNote: budgetNote.trim(),
      extraNote: extraNote.trim(),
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
    if (!title.trim() || !venue.trim()) return;

    setIsLoading(true);
    setErrorMessage(null);
    setProgressMsg("移動経路とセッションタイムラインを行程表に変換中…");

    try {
      const generated = await requestAIGenerateEventSchedule({
        title: title.trim(),
        venue: venue.trim(),
        startDate,
        endDate,
        departureFrom: departureFrom.trim(),
        hasPresentation,
        presentationTime: hasPresentation ? presentationTime.trim() : undefined,
        hasStay,
        kind,
        transportMode: transportMode.trim(),
        departureTimePreference: departureTimePreference.trim(),
        returnTimePreference: returnTimePreference.trim(),
        registrationDeadline: registrationDeadline || undefined,
        presentationFormat: hasPresentation ? presentationFormat : undefined,
        presentationMinutes: hasPresentation ? Number(presentationMinutes) || 15 : undefined,
        stayNights: hasStay ? Number(stayNights) || 1 : 0,
        joinsBanquet,
        settlementDeadlineDays: Number(settlementDeadlineDays) || 7,
        budgetNote: budgetNote.trim(),
        companions: companions.trim(),
        extraNote: extraNote.trim(),
      });

      const eventId = `event-${Date.now()}`;

      const days: EventDay[] = (generated.days || []).map((d: any) => ({
        date: d.date,
        items: (d.items || []).map((item: any, idx: number) => ({
          id: item.id || `itin-${idx + 1}`,
          time: item.time || "09:00",
          durationMinutes: Number(item.durationMinutes) || 60,
          title: item.title || "セッション",
          type: item.type || "session",
          place: item.place || undefined,
          note: item.note || undefined,
        })),
      }));

      const adminTodos: AdminTodo[] = (generated.adminTodos || []).map((adm: any, idx: number) => ({
        id: adm.id || `adm-${idx + 1}`,
        title: adm.title || "事務手続き",
        dueDate: adm.dueDate || startDate,
        done: false,
        timing: adm.timing || "before",
        note: adm.note || undefined,
      }));

      const newEvent: EventEntry = {
        id: eventId,
        title: title.trim(),
        kind,
        venue: venue.trim(),
        startDate,
        endDate,
        departureFrom: departureFrom.trim(),
        days,
        adminTodos,
        memo: generated.memo || "持ち物：名刺、学生証、発表用USB、領収書保管クリアファイル",
      };

      onEventCreated(newEvent, autoReadjustTasks);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || "学会スケジュールの生成中にエラーが発生しました。");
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
              <PlaneTakeoff className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <h3 className="font-bold text-base">学会出張 AI自動スケジューラ</h3>
              <p className="text-xs text-slate-300">
                既存の出張は残したまま追加します。行程表と事務手続きの期限を自動生成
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

        {/* Content */}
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
                移動の余裕時間、セッション構成、発表時間帯、出張前中後の申請精算手続きを生成中
              </p>
            </div>
          ) : (
            <form id="event-form" onSubmit={handleSubmit} className="space-y-4">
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
                    if (tpl) applyTemplate(tpl);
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
                      placeholder="テンプレート名（例: 関西方面 1泊2日）"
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

              {/* Event Name */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  学会・イベント名 *
                </label>
                <input
                  type="text"
                  required
                  placeholder="例: 第39回 人工知能学会全国大会 (JSAI 2026)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Venue */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  会場名・住所 * (Google Mapsリンクを自動生成します)
                </label>
                <input
                  type="text"
                  required
                  placeholder="例: 国立京都国際会館（京都府京都市左京区岩倉大鷺町422）"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Dates */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">開始日 *</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">終了日 *</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Departure */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    出発地 (駅名・自宅など)
                  </label>
                  <input
                    type="text"
                    placeholder="例: 東京駅 / 名古屋駅 / 自宅"
                    value={departureFrom}
                    onChange={(e) => setDepartureFrom(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                {/* Stay toggle */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    宿泊の有無
                  </label>
                  <select
                    value={hasStay ? "yes" : "no"}
                    onChange={(e) => setHasStay(e.target.value === "yes")}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="yes">あり (ホテル宿泊・チェックアウトあり)</option>
                    <option value="no">なし (日帰り)</option>
                  </select>
                </div>
              </div>

              {/* Presentation Options */}
              <div className="p-3.5 bg-blue-50/70 border border-blue-100 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-900 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasPresentation}
                      onChange={(e) => setHasPresentation(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    自身の口頭・ポスター発表がある
                  </label>
                </div>

                {hasPresentation && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      発表希望日 / 指定時刻 (スロット)
                    </label>
                    <input
                      type="text"
                      placeholder="例: 1日目 午後14:00〜14:30 / ポスターコアタイム"
                      value={presentationTime}
                      onChange={(e) => setPresentationTime(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* 詳細設定（折りたたみ） */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="w-full px-3 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-bold text-slate-800 transition cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    詳細設定（任意・未入力でも生成できます）
                  </span>
                  <span className="text-slate-400">{showAdvanced ? "▲" : "▼"}</span>
                </button>

                {showAdvanced && (
                  <div className="p-3.5 space-y-3 bg-white border-t border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">種別</label>
                        <select
                          value={kind}
                          onChange={(e) => setKind(e.target.value as EventEntry["kind"])}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs cursor-pointer focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="conference">学術大会 / 国際会議</option>
                          <option value="meeting">研究会 / ゼミ合宿</option>
                          <option value="fieldwork">フィールドワーク / 調査</option>
                          <option value="other">その他の出張</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          主な交通手段
                        </label>
                        <select
                          value={transportMode}
                          onChange={(e) => setTransportMode(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs cursor-pointer focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="新幹線">新幹線</option>
                          <option value="飛行機">飛行機</option>
                          <option value="在来線・私鉄">在来線・私鉄</option>
                          <option value="高速バス">高速バス</option>
                          <option value="自家用車">自家用車</option>
                          <option value="徒歩・自転車">徒歩・自転車（近距離）</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          初日の出発時刻の希望
                        </label>
                        <input
                          type="text"
                          placeholder="例: 朝7時台に出発したい / 前日入り"
                          value={departureTimePreference}
                          onChange={(e) => setDepartureTimePreference(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          最終日の帰着時刻の希望
                        </label>
                        <input
                          type="text"
                          placeholder="例: 20時までに帰宅したい"
                          value={returnTimePreference}
                          onChange={(e) => setReturnTimePreference(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          参加登録の締切
                        </label>
                        <input
                          type="date"
                          value={registrationDeadline}
                          onChange={(e) => setRegistrationDeadline(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          宿泊数（泊）
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="30"
                          disabled={!hasStay}
                          value={stayNights}
                          onChange={(e) => setStayNights(Number(e.target.value))}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs disabled:bg-slate-100 disabled:text-slate-400 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          精算期限（帰着後 日数）
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="60"
                          value={settlementDeadlineDays}
                          onChange={(e) => setSettlementDeadlineDays(Number(e.target.value))}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    {hasPresentation && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-800 mb-1">
                            発表形式
                          </label>
                          <select
                            value={presentationFormat}
                            onChange={(e) => setPresentationFormat(e.target.value as any)}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs cursor-pointer focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          >
                            <option value="oral">口頭発表</option>
                            <option value="poster">ポスター発表</option>
                            <option value="both">口頭＋ポスター</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-800 mb-1">
                            持ち時間（分）
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="180"
                            value={presentationMinutes}
                            onChange={(e) => setPresentationMinutes(Number(e.target.value))}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={joinsBanquet}
                        onChange={(e) => setJoinsBanquet(e.target.checked)}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                      懇親会・情報交換会に参加する
                    </label>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        予算・旅費規程
                      </label>
                      <input
                        type="text"
                        placeholder="例: 宿泊上限9,800円/泊、参加費は研究費から支出、日当なし"
                        value={budgetNote}
                        onChange={(e) => setBudgetNote(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">同行者</label>
                      <input
                        type="text"
                        placeholder="例: 指導教員と研究室メンバー2名"
                        value={companions}
                        onChange={(e) => setCompanions(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        その他の希望・注意事項
                      </label>
                      <textarea
                        rows={2}
                        placeholder="例: 2日目の午前に企業ブースを回りたい。最終日は表彰式まで残る。"
                        value={extraNote}
                        onChange={(e) => setExtraNote(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none leading-relaxed"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Auto Readjust option */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoReadjustTasks}
                    onChange={(e) => setAutoReadjustTasks(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded"
                  />
                  <span>
                    学会追加後、自動で既存の研究計画タスクを再調整する（学会期間の作業時間を0として退避）
                  </span>
                </label>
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
              form="event-form"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
            >
              <PlaneTakeoff className="w-4 h-4" />
              学会スケジュールを自動作成
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
