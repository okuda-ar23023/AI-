/**
 * Date formatting and calculation utilities
 */

const DAYS_OF_WEEK = ["日", "月", "火", "水", "木", "金", "土"];

/**
 * Formats a date string (YYYY-MM-DD or Date) to "YYYY/MM/DD(曜)" format (e.g. 2026/03/15(日))
 */
export function formatDateJP(dateInput: string | Date | undefined | null): string {
  if (!dateInput) return "";
  try {
    const d = typeof dateInput === "string" ? new Date(dateInput.replace(/-/g, "/")) : dateInput;
    if (isNaN(d.getTime())) return String(dateInput);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const date = String(d.getDate()).padStart(2, "0");
    const dayOfWeek = DAYS_OF_WEEK[d.getDay()];
    return `${year}/${month}/${date}(${dayOfWeek})`;
  } catch {
    return String(dateInput);
  }
}

/**
 * Formats a date string to short "MM/DD(曜)" format
 */
export function formatShortDateJP(dateInput: string | Date | undefined | null): string {
  if (!dateInput) return "";
  try {
    const d = typeof dateInput === "string" ? new Date(dateInput.replace(/-/g, "/")) : dateInput;
    if (isNaN(d.getTime())) return String(dateInput);
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const date = String(d.getDate()).padStart(2, "0");
    const dayOfWeek = DAYS_OF_WEEK[d.getDay()];
    return `${month}/${date}(${dayOfWeek})`;
  } catch {
    return String(dateInput);
  }
}

/**
 * Returns today's date in YYYY-MM-DD format
 */
export function getTodayString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const date = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

/**
 * Adds days to a YYYY-MM-DD string and returns a new YYYY-MM-DD string
 */
export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr.replace(/-/g, "/"));
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const date = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

/**
 * Calculate difference in days (date2 - date1)
 */
export function diffDays(dateStr1: string, dateStr2: string): number {
  const d1 = new Date(dateStr1.replace(/-/g, "/"));
  const d2 = new Date(dateStr2.replace(/-/g, "/"));
  const diffTime = d2.getTime() - d1.getTime();
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Determines task status badge colors based on requirements:
 * 状態別: 遅延=赤 / 本日期限=橙 / 進行中=青 / 完了=グレー
 */
export function getTaskStatusInfo(
  status: string,
  dueDate: string,
  today: string = getTodayString()
): {
  key: "overdue" | "due-today" | "doing" | "done" | "todo" | "blocked";
  label: string;
  badgeClass: string;
  borderClass: string;
  bgClass: string;
} {
  if (status === "done") {
    return {
      key: "done",
      label: "完了",
      badgeClass: "bg-slate-100 text-slate-600 border-slate-300",
      borderClass: "border-slate-300",
      bgClass: "bg-slate-50 text-slate-600",
    };
  }

  if (dueDate < today) {
    return {
      key: "overdue",
      label: "遅延",
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200 font-semibold",
      borderClass: "border-rose-400",
      bgClass: "bg-rose-50 text-rose-800",
    };
  }

  if (dueDate === today) {
    return {
      key: "due-today",
      label: "本日期限",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-300 font-semibold",
      borderClass: "border-amber-400",
      bgClass: "bg-amber-50 text-amber-800",
    };
  }

  if (status === "doing") {
    return {
      key: "doing",
      label: "進行中",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      borderClass: "border-blue-400",
      bgClass: "bg-blue-50 text-blue-800",
    };
  }

  if (status === "blocked") {
    return {
      key: "blocked",
      label: "保留 / 待機",
      badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
      borderClass: "border-purple-300",
      bgClass: "bg-purple-50 text-purple-700",
    };
  }

  return {
    key: "todo",
    label: "未着手",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    borderClass: "border-emerald-300",
    bgClass: "bg-slate-50 text-slate-700",
  };
}

export function getCategoryLabel(category: string): { label: string; color: string } {
  switch (category) {
    case "survey":
      return { label: "文献・サーベイ", color: "bg-teal-50 text-teal-700 border-teal-200" };
    case "experiment":
      return { label: "実験・実装", color: "bg-indigo-50 text-indigo-700 border-indigo-200" };
    case "analysis":
      return { label: "データ解析", color: "bg-cyan-50 text-cyan-700 border-cyan-200" };
    case "writing":
      return { label: "論文執筆", color: "bg-amber-50 text-amber-800 border-amber-200" };
    case "admin":
      return { label: "事務・申請", color: "bg-stone-100 text-stone-700 border-stone-300" };
    case "presentation":
      return { label: "発表・スライド", color: "bg-violet-50 text-violet-700 border-violet-200" };
    default:
      return { label: "その他", color: "bg-slate-100 text-slate-700 border-slate-200" };
  }
}
