import React from "react";
import {
  LayoutDashboard,
  CalendarDays,
  Calendar,
  PlaneTakeoff,
  Sparkles,
  Layers,
  PlusCircle,
  Clock,
  Pin,
  RotateCcw,
  RefreshCw,
  Settings,
  Trash2,
} from "lucide-react";
import { Project } from "../types";
import { formatDateJP } from "../utils/dateUtils";

export type NavView = "dashboard" | "plan" | "calendar" | "events" | "sync";

interface NavigationProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  onOpenNewPlanModal: () => void;
  onOpenNewEventModal: () => void;
  onTriggerReadjust: () => void;
  onResetData: () => void;
  hasActiveProject: boolean;
  project?: Project;
  projects?: Project[];
  onSelectProject?: (projectId: string) => void;
  onDeleteProject?: (projectId: string) => void;
  onOpenWorkloadSettings?: () => void;
  weeklyCapacityHours?: number;
  connectionsCount?: number;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeView,
  onSelectView,
  onOpenNewPlanModal,
  onOpenNewEventModal,
  onTriggerReadjust,
  onResetData,
  hasActiveProject,
  project,
  projects = [],
  onSelectProject,
  onDeleteProject,
  onOpenWorkloadSettings,
  weeklyCapacityHours = 0,
  connectionsCount = 0,
}) => {
  return (
    <aside className="w-64 bg-[#0F172A] text-slate-300 flex flex-col border-r border-slate-800 shrink-0 h-screen sticky top-0 z-30 select-none">
      {/* Brand Header */}
      <div className="p-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center text-white font-bold italic shadow-sm">
            R
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight leading-tight">
              ScholarFlow
            </h1>
            <p className="text-[10px] text-slate-400 font-medium">研究スケジュール管理</p>
          </div>
        </div>
      </div>

      {/* Project Status Snippet */}
      {project && (
        <div className="mx-4 mb-3 p-3 bg-slate-800/60 border border-slate-700/60 rounded-lg text-slate-200">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 mb-1">
            <span className="flex items-center gap-1">
              <Layers className="w-3 h-3 text-blue-400" />
              対象研究
              {projects.length > 1 && (
                <span className="bg-slate-700 text-slate-300 px-1 rounded text-[9px] font-bold">
                  {projects.length}件
                </span>
              )}
            </span>
            <button
              onClick={onOpenNewPlanModal}
              className="text-blue-400 hover:text-blue-300 flex items-center gap-0.5 hover:underline cursor-pointer"
              title="新規計画を立案（既存の計画は残ります）"
            >
              <PlusCircle className="w-3 h-3" />
              新規
            </button>
          </div>

          {/* 複数の研究計画がある場合は切り替えプルダウンを出す */}
          {projects.length > 1 && onSelectProject ? (
            <select
              value={project.id}
              onChange={(e) => onSelectProject(e.target.value)}
              aria-label="表示する研究計画を選択"
              className="w-full bg-slate-900 border border-slate-600 rounded-md px-2 py-1 text-xs font-bold text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          ) : (
            <div className="text-xs font-bold text-white truncate" title={project.title}>
              {project.title}
            </div>
          )}

          <div className="text-[10px] text-slate-400 mt-1 flex items-center justify-between gap-1">
            <span>期限: {project.finalDeadline.replace(/-/g, "/")}</span>
            <div className="flex items-center gap-1 shrink-0">
              <span className="bg-blue-900/60 text-blue-300 px-1.5 py-0.2 rounded border border-blue-700/50 truncate max-w-[90px]">
                {project.field}
              </span>
              {onDeleteProject && projects.length > 1 && (
                <button
                  onClick={() => onDeleteProject(project.id)}
                  className="text-slate-500 hover:text-red-400 transition cursor-pointer"
                  title="この研究計画を削除"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Navigation Links */}
      <nav className="flex-1 px-4 py-2 space-y-1 overflow-y-auto">
        <button
          onClick={() => onSelectView("dashboard")}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition cursor-pointer ${
            activeView === "dashboard"
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>ダッシュボード</span>
        </button>

        <button
          onClick={() => onSelectView("plan")}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition cursor-pointer ${
            activeView === "plan"
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <CalendarDays className="w-5 h-5" />
          <span>研究計画 (ガント)</span>
        </button>

        <button
          onClick={() => onSelectView("calendar")}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition cursor-pointer ${
            activeView === "calendar"
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <Calendar className="w-5 h-5" />
          <span>カレンダー</span>
        </button>

        <button
          onClick={() => onSelectView("events")}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition cursor-pointer ${
            activeView === "events"
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <PlaneTakeoff className="w-5 h-5" />
          <span>学会・イベント</span>
        </button>

        <button
          onClick={() => onSelectView("sync")}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition cursor-pointer ${
            activeView === "sync"
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <div className="flex items-center gap-3">
            <RefreshCw className="w-5 h-5" />
            <span>カレンダー連携</span>
          </div>
          {connectionsCount > 0 && (
            <span className="text-[10px] bg-slate-800 text-blue-400 font-bold px-1.5 py-0.5 rounded border border-slate-700">
              {connectionsCount}
            </span>
          )}
        </button>

        <div className="pt-4 pb-1 px-1">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            AIツール & アクション
          </div>
        </div>

        <button
          onClick={onTriggerReadjust}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-semibold bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 border border-blue-500/30 transition cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
          <span>AI全体再調整</span>
        </button>

        <button
          onClick={onOpenNewPlanModal}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition cursor-pointer"
        >
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span>AI新規計画立案</span>
        </button>

        <button
          onClick={onOpenNewEventModal}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition cursor-pointer"
        >
          <PlaneTakeoff className="w-4 h-4 shrink-0" />
          <span>学会出張を追加</span>
        </button>

        {onOpenWorkloadSettings && (
          <button
            onClick={onOpenWorkloadSettings}
            className="w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition cursor-pointer"
            title="週の稼働時間・制約事項・安全バッファをまとめて設定"
          >
            <span className="flex items-center gap-3">
              <Settings className="w-4 h-4 shrink-0" />
              <span>稼働時間・制約の設定</span>
            </span>
            {weeklyCapacityHours > 0 && (
              <span className="text-[10px] bg-slate-800 text-slate-300 font-bold px-1.5 py-0.5 rounded border border-slate-700">
                {weeklyCapacityHours}h
              </span>
            )}
          </button>
        )}
      </nav>

      {/* Bottom Profile / User Info Card */}
      <div className="p-4 mt-auto border-t border-slate-800 space-y-2">
        <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-slate-800/50">
          <div className="w-8 h-8 rounded-full bg-slate-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
            ID
          </div>
          <div className="overflow-hidden text-ellipsis whitespace-nowrap flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">D. Ishii</p>
            <p className="text-[10px] text-slate-400 truncate">理学研究科 M2</p>
          </div>
        </div>

        <button
          onClick={onResetData}
          className="w-full py-1.5 px-2 text-[10px] text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 rounded flex items-center justify-center gap-1.5 transition cursor-pointer"
          title="初期サンプルデータにリセット"
        >
          <RotateCcw className="w-3 h-3" />
          <span>サンプルデータに初期化</span>
        </button>
      </div>
    </aside>
  );
};


