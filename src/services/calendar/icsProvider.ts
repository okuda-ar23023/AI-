import {
  CalendarProvider,
  CalendarConnection,
  SyncItem,
  SyncResult,
  ExternalEvent,
  ProviderKind,
} from "../../types";

// RFC 5545 String Escaping
export function escapeIcsText(text: string = ""): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\n|\r/g, "\\n");
}

// RFC 5545 String Unescaping
export function unescapeIcsText(text: string = ""): string {
  return text
    .replace(/\\n/g, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

// Format Date/DateTime to RFC 5545
// All-day: YYYYMMDD
// DateTime: YYYYMMDDTHHmmssZ
export function formatIcsDate(dateStr: string, isAllDay: boolean = true): string {
  if (!dateStr) {
    const now = new Date();
    return now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  }

  const cleanDate = dateStr.split("T")[0].replace(/-/g, "");
  if (isAllDay) {
    return cleanDate;
  }

  // If time is included
  if (dateStr.includes("T")) {
    const d = new Date(dateStr);
    return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  }

  // Default to start of day
  return `${cleanDate}T090000Z`;
}

// Add days helper for exclusive DTEND in all-day RFC 5545 events
function getNextDayIcsDate(dateStr: string): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

// 75-octet line folding
// RFC 5545 specifies that lines of text SHOULD NOT be longer than 75 octets.
// Long lines are folded by inserting CRLF followed by a single space.
export function foldIcsLine(line: string): string {
  const maxBytes = 75;
  const encoder = new TextEncoder();
  const bytes = encoder.encode(line);

  if (bytes.length <= maxBytes) {
    return line;
  }

  let result = "";
  let currentLine = "";
  let currentBytes = 0;

  // Iterate character by character to safely fold without breaking UTF-8 code points
  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (currentBytes + charBytes > (result === "" ? maxBytes : maxBytes - 1)) {
      result += (result === "" ? "" : "\r\n ") + currentLine;
      currentLine = char;
      currentBytes = charBytes;
    } else {
      currentLine += char;
      currentBytes += charBytes;
    }
  }

  if (currentLine) {
    result += (result === "" ? "" : "\r\n ") + currentLine;
  }

  return result;
}

// Generate RFC 5545 VCALENDAR string
export function generateIcsContent(
  items: SyncItem[],
  options: {
    calendarName?: string;
    enableAlarm?: boolean;
  } = {}
): string {
  const calName = options.calendarName || "ScholarFlow Research Calendar";
  const enableAlarm = options.enableAlarm ?? true;
  const nowUtc = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ScholarFlow//Research Scheduler//JA",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
    "X-WR-TIMEZONE:Asia/Tokyo",
  ];

  for (const item of items) {
    const uid = `scholarflow-${item.localType}-${item.localId}@scholarflow.app`;
    const isAllDay = item.allDay !== false;

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowUtc}`);

    if (isAllDay) {
      const startClean = formatIcsDate(item.startDate, true);
      // For all day events, RFC 5545 DTEND is exclusive
      const endClean = item.dueDate ? getNextDayIcsDate(item.dueDate) : getNextDayIcsDate(item.startDate);
      lines.push(`DTSTART;VALUE=DATE:${startClean}`);
      lines.push(`DTEND;VALUE=DATE:${endClean}`);
    } else {
      const startDt = formatIcsDate(item.startDate, false);
      const endDt = formatIcsDate(item.dueDate || item.startDate, false);
      lines.push(`DTSTART:${startDt}`);
      lines.push(`DTEND:${endDt}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(item.title)}`);

    // Description with mandatory sync identifier tag
    const descWithTag = `${item.description || ""}\n\n[research-scheduler:${item.localId}]`.trim();
    lines.push(`DESCRIPTION:${escapeIcsText(descWithTag)}`);

    if (item.location) {
      lines.push(`LOCATION:${escapeIcsText(item.location)}`);
    }

    // TRANSP: 空き時間表示に出すかどうか。
    // 研究タスクは「作業期間」であって不在ではないので TRANSPARENT にしないと、
    // 長期タスクの間ずっと「予定あり」となり他人から打ち合わせを入れられなくなる。
    // 学会出張や行程は実際に不在なので OPAQUE のままにする。
    const isBusyBlock = item.localType === "event" || item.localType === "itinerary";
    lines.push(`TRANSP:${isBusyBlock ? "OPAQUE" : "TRANSPARENT"}`);

    if (item.status) {
      // RFC 5545 §3.8.1.11 の VEVENT で使える STATUS は
      // TENTATIVE / CONFIRMED / CANCELLED の3つのみ。
      // NEEDS-ACTION / IN-PROCESS / COMPLETED は VTODO 専用の値なので使えない。
      const statusMap: Record<string, string> = {
        todo: "TENTATIVE", // 未着手 = 実施予定だが確定ではない
        doing: "CONFIRMED", // 進行中 = 確定
        done: "CONFIRMED", // 完了 = 確定（実施済み）
        blocked: "TENTATIVE", // 停滞 = 未確定（CANCELLEDだと取り消し扱いで消える）
      };
      lines.push(`STATUS:${statusMap[item.status] || "CONFIRMED"}`);

      // 元のタスク状態は独自プロパティとして残す（X- プロパティは RFC 5545 で許容）
      lines.push(`X-SCHOLARFLOW-STATUS:${item.status}`);
    }

    // 1-day before reminder (VALARM)
    if (enableAlarm) {
      lines.push("BEGIN:VALARM");
      lines.push("TRIGGER:-P1D");
      lines.push("ACTION:DISPLAY");
      lines.push(`DESCRIPTION:リマインダー: ${escapeIcsText(item.title)}`);
      lines.push("END:VALARM");
    }

    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");

  // Apply line folding and CRLF endings
  return lines.map((l) => foldIcsLine(l)).join("\r\n") + "\r\n";
}

// Download .ics file in browser
export function downloadIcsFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
}

// Parse RFC 5545 .ics content into ExternalEvent[]
export function parseIcsContent(icsText: string, connectionId?: string): ExternalEvent[] {
  // Step 1: Unfold lines
  // Replace CRLF followed by space or tab with empty string
  const unfolded = icsText
    .replace(/\r\n[ \t]/g, "")
    .replace(/\n[ \t]/g, "")
    .replace(/\r[ \t]/g, "");

  const lines = unfolded.split(/\r\n|\n|\r/);
  const events: ExternalEvent[] = [];

  let inEvent = false;
  let currentEvent: Partial<ExternalEvent> & { rawProps: Record<string, string> } = {
    rawProps: {},
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine) continue;

    if (rawLine === "BEGIN:VEVENT") {
      inEvent = true;
      currentEvent = {
        rawProps: {},
      };
      continue;
    }

    if (rawLine === "END:VEVENT") {
      if (inEvent) {
        // Finalize event
        const props = currentEvent.rawProps;
        const uid = props["UID"] || `ics-import-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const title = unescapeIcsText(props["SUMMARY"] || "名称未設定の予定");
        const description = unescapeIcsText(props["DESCRIPTION"] || "");
        const location = unescapeIcsText(props["LOCATION"] || "");

        // Parse DTSTART
        const dtstartRaw = props["DTSTART"] || props["DTSTART;VALUE=DATE"] || "";
        const dtendRaw = props["DTEND"] || props["DTEND;VALUE=DATE"] || "";

        let startDate = "";
        let endDate = "";
        let allDay = true;

        if (dtstartRaw) {
          if (dtstartRaw.length === 8 && /^\d{8}$/.test(dtstartRaw)) {
            // YYYYMMDD
            startDate = `${dtstartRaw.slice(0, 4)}-${dtstartRaw.slice(4, 6)}-${dtstartRaw.slice(6, 8)}`;
            allDay = true;
          } else {
            // ISO / Timestamp format
            const clean = dtstartRaw.replace(/[^0-9T]/g, "");
            if (clean.length >= 8) {
              startDate = `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
            }
            allDay = false;
          }
        }

        if (dtendRaw) {
          if (dtendRaw.length === 8 && /^\d{8}$/.test(dtendRaw)) {
            // Check if exclusive next day
            const d = new Date(
              `${dtendRaw.slice(0, 4)}-${dtendRaw.slice(4, 6)}-${dtendRaw.slice(6, 8)}`
            );
            d.setDate(d.getDate() - 1); // convert exclusive back to inclusive for local app view
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, "0");
            const day = String(d.getDate()).padStart(2, "0");
            endDate = `${y}-${m}-${day}`;
            if (endDate < startDate) endDate = startDate;
          } else {
            const clean = dtendRaw.replace(/[^0-9T]/g, "");
            if (clean.length >= 8) {
              endDate = `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
            }
          }
        } else {
          endDate = startDate;
        }

        if (!startDate) {
          startDate = new Date().toISOString().split("T")[0];
          endDate = startDate;
        }

        events.push({
          id: uid,
          title,
          description,
          location,
          startDate,
          endDate,
          allDay,
          origin: "external",
          isPinned: true,
          connectionId,
          raw: props,
        });
      }
      inEvent = false;
      continue;
    }

    if (inEvent) {
      const colonIdx = rawLine.indexOf(":");
      if (colonIdx > 0) {
        const key = rawLine.slice(0, colonIdx).toUpperCase();
        const val = rawLine.slice(colonIdx + 1);
        currentEvent.rawProps[key] = val;
      }
    }
  }

  return events;
}

// Implementation of the CalendarProvider interface for ICS
export class IcsCalendarProvider implements CalendarProvider {
  kind: ProviderKind = "ics";
  private conn?: CalendarConnection;
  private importedEvents: ExternalEvent[] = [];

  async connect(conn: CalendarConnection): Promise<void> {
    this.conn = conn;
  }

  async push(items: SyncItem[]): Promise<SyncResult> {
    try {
      const icsString = generateIcsContent(items, {
        calendarName: this.conn?.name || "ScholarFlow Research Calendar",
        enableAlarm: this.conn?.enableAlarm ?? true,
      });

      const filename = `${this.conn?.name || "scholarflow-calendar"}-${
        new Date().toISOString().split("T")[0]
      }.ics`;

      // Trigger client-side file download
      downloadIcsFile(filename, icsString);

      return {
        ok: true,
        message: `ICSファイルを生成・ダウンロードしました (${items.length}件のアイテム)`,
        created: items.length,
        updated: 0,
        skipped: 0,
        failed: 0,
      };
    } catch (error: any) {
      return {
        ok: false,
        message: `ICSファイルの書き出しに失敗しました: ${error.message}`,
        created: 0,
        updated: 0,
        skipped: 0,
        failed: items.length,
        errors: [error.message],
      };
    }
  }

  async pull(_range: { from: string; to: string }): Promise<ExternalEvent[]> {
    return this.importedEvents;
  }

  // Helper method to set imported events from user file upload
  setImportedContent(icsContent: string): ExternalEvent[] {
    const parsed = parseIcsContent(icsContent, this.conn?.id);
    this.importedEvents = parsed;
    return parsed;
  }

  async disconnect(): Promise<void> {
    this.conn = undefined;
    this.importedEvents = [];
  }
}
