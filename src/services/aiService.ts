import { Project, Task, EventEntry, ReadjustmentProposal } from "../types";
import { getTodayString } from "../utils/dateUtils";

export interface PlanGenerationRequest {
  theme: string;
  goal: string;
  field: string;
  finalDeadline: string;
  weeklyCapacityHours: number;
  constraints: string;
  today?: string;

  // 詳細設定（任意）
  projectTitle?: string;
  startDate?: string;
  focusPhase?: "full" | "survey" | "experiment" | "analysis" | "writing";
  taskGranularity?: "fine" | "normal" | "coarse";
  reviewWaitDays?: number;
  bufferPercent?: number;
  workingDays?: string[]; // 例: ["月","火","水","木","金"]
  currentProgress?: string;
  availableResources?: string;
  risks?: string;
}

export interface EventGenerationRequest {
  title: string;
  venue: string;
  startDate: string;
  endDate: string;
  departureFrom: string;
  hasPresentation: boolean;
  presentationTime?: string;
  hasStay: boolean;

  // 詳細設定（任意）
  kind?: "conference" | "meeting" | "fieldwork" | "other";
  transportMode?: string;
  departureTimePreference?: string;
  returnTimePreference?: string;
  registrationDeadline?: string;
  presentationFormat?: "oral" | "poster" | "both";
  presentationMinutes?: number;
  stayNights?: number;
  joinsBanquet?: boolean;
  settlementDeadlineDays?: number;
  budgetNote?: string;
  companions?: string;
  extraNote?: string;
}

export async function requestAIGeneratePlan(params: PlanGenerationRequest): Promise<{
  milestones: any[];
  tasks: any[];
}> {
  const response = await fetch("/api/generate-plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...params,
      today: params.today || getTodayString(),
    }),
  });

  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error || "研究計画の生成に失敗しました。");
  }

  return json.data;
}

export async function requestAIReadjustSchedule(params: {
  project: Project;
  tasks: Task[];
  events: EventEntry[];
  today?: string;
  triggerReason?: string;
}): Promise<ReadjustmentProposal> {
  const today = params.today || getTodayString();
  const response = await fetch("/api/readjust-schedule", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...params,
      today,
    }),
  });

  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error || "スケジュールの再調整に失敗しました。");
  }

  const rawData = json.data;

  // Build diffs between old tasks and returned tasks
  const oldTasksMap = new Map(params.tasks.map((t) => [t.id, t]));
  const updatedTasks: Task[] = [];
  const diffs: any[] = [];

  for (const updated of rawData.tasks) {
    const old = oldTasksMap.get(updated.id);
    if (old) {
      const isChanged =
        old.startDate !== updated.startDate ||
        old.dueDate !== updated.dueDate ||
        (updated.estimatedHours !== undefined && old.estimatedHours !== updated.estimatedHours);

      const mergedTask: Task = {
        ...old,
        startDate: updated.startDate,
        dueDate: updated.dueDate,
        estimatedHours: updated.estimatedHours ?? old.estimatedHours,
      };

      updatedTasks.push(mergedTask);

      diffs.push({
        taskId: old.id,
        taskTitle: old.title,
        oldStartDate: old.startDate,
        newStartDate: updated.startDate,
        oldDueDate: old.dueDate,
        newDueDate: updated.dueDate,
        oldHours: old.estimatedHours,
        newHours: updated.estimatedHours ?? old.estimatedHours,
        reason: updated.reason || (isChanged ? "日程を自動調整しました" : "変更なし"),
        isChanged,
      });
    }
  }

  // Include any tasks that weren't in the AI response (keep as is)
  for (const old of params.tasks) {
    if (!updatedTasks.some((t) => t.id === old.id)) {
      updatedTasks.push(old);
      diffs.push({
        taskId: old.id,
        taskTitle: old.title,
        oldStartDate: old.startDate,
        newStartDate: old.startDate,
        oldDueDate: old.dueDate,
        newDueDate: old.dueDate,
        oldHours: old.estimatedHours,
        newHours: old.estimatedHours,
        reason: "変更なし",
        isChanged: false,
      });
    }
  }

  return {
    isOverdue: !!rawData.isOverdue,
    overdueDays: Number(rawData.overdueDays) || 0,
    summary: rawData.summary || "スケジュールを再調整しました。",
    recommendations: Array.isArray(rawData.recommendations) ? rawData.recommendations : [],
    updatedTasks,
    diffs,
  };
}

export async function requestAIGenerateEventSchedule(
  params: EventGenerationRequest
): Promise<{
  days: any[];
  adminTodos: any[];
  memo: string;
}> {
  const response = await fetch("/api/generate-event-schedule", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.error || "学会スケジュールの生成に失敗しました。");
  }

  return json.data;
}
