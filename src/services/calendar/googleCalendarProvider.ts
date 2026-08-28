import {
  CalendarProvider,
  CalendarConnection,
  SyncItem,
  SyncResult,
  ExternalEvent,
  ProviderKind,
} from "../../types";

// Token storage key prefix for sessionStorage
const GOOGLE_TOKEN_STORAGE_KEY = "scholarflow_gcal_token";

// Dynamic loader for Google Identity Services
export function loadGsiScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      return resolve();
    }
    if ((window as any).google?.accounts?.oauth2) {
      return resolve();
    }

    const existingScript = document.getElementById("google-gsi-client");
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve());
      existingScript.addEventListener("error", (e) => reject(e));
      return;
    }

    const script = document.createElement("script");
    script.id = "google-gsi-client";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = (e) => reject(new Error("Google Identity Services script failed to load"));
    document.head.appendChild(script);
  });
}

// In-memory token store fallback
let memoryToken: { token: string; expiresAt: number } | null = null;

export function getCachedGoogleToken(connectionId?: string): string | null {
  try {
    const key = `${GOOGLE_TOKEN_STORAGE_KEY}_${connectionId || "default"}`;
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.expiresAt && Date.now() < parsed.expiresAt) {
        return parsed.token;
      }
      sessionStorage.removeItem(key);
    }
  } catch {
    // sessionStorage not accessible
  }

  if (memoryToken && Date.now() < memoryToken.expiresAt) {
    return memoryToken.token;
  }
  return null;
}

export function saveGoogleToken(token: string, expiresInSec: number = 3500, connectionId?: string): void {
  const expiresAt = Date.now() + expiresInSec * 1000;
  memoryToken = { token, expiresAt };
  try {
    const key = `${GOOGLE_TOKEN_STORAGE_KEY}_${connectionId || "default"}`;
    sessionStorage.setItem(key, JSON.stringify({ token, expiresAt }));
  } catch {
    // sessionStorage fallback
  }
}

export function clearGoogleToken(connectionId?: string): void {
  memoryToken = null;
  try {
    const key = `${GOOGLE_TOKEN_STORAGE_KEY}_${connectionId || "default"}`;
    sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export class GoogleCalendarProvider implements CalendarProvider {
  kind: ProviderKind = "google";
  private conn?: CalendarConnection;
  private tokenClient?: any;
  private onReauthNeeded?: () => void;

  constructor(options?: { onReauthNeeded?: () => void }) {
    this.onReauthNeeded = options?.onReauthNeeded;
  }

  async connect(conn: CalendarConnection): Promise<void> {
    this.conn = conn;
    await loadGsiScript();
  }

  // Request OAuth access token using Google Identity Services Token Client
  async authorize(interactive: boolean = true): Promise<string> {
    const cached = getCachedGoogleToken(this.conn?.id);
    if (cached) {
      return cached;
    }

    if (!interactive) {
      throw new Error("再認可が必要です (Google Calendarへのアクセス許可が必要です)");
    }

    await loadGsiScript();

    const clientId =
      this.conn?.clientId ||
      (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID) ||
      "";

    if (!clientId) {
      throw new Error(
        "Google Client IDが未設定です。連携設定でGoogle CloudのOAuth Client IDを入力してください。"
      );
    }

    const google = (window as any).google;
    if (!google?.accounts?.oauth2) {
      throw new Error("Google Identity Servicesが読み込まれていません");
    }

    return new Promise((resolve, reject) => {
      try {
        const client = google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly",
          callback: (response: any) => {
            if (response.error) {
              reject(new Error(`Google認可エラー: ${response.error_description || response.error}`));
              return;
            }
            if (response.access_token) {
              const expiresIn = Number(response.expires_in) || 3500;
              saveGoogleToken(response.access_token, expiresIn, this.conn?.id);
              resolve(response.access_token);
            } else {
              reject(new Error("アクセストークンを取得できませんでした"));
            }
          },
          error_callback: (error: any) => {
            reject(new Error(`Google認可ウィンドウエラー: ${error?.message || "ユーザーにより拒否されました"}`));
          },
        });

        this.tokenClient = client;
        client.requestAccessToken({ prompt: "consent" });
      } catch (err: any) {
        reject(err);
      }
    });
  }

  // List all calendars accessible to the user
  async listCalendars(): Promise<{ id: string; name: string }[]> {
    const token = await this.authorize(true);
    const res = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (res.status === 401) {
      clearGoogleToken(this.conn?.id);
      if (this.onReauthNeeded) this.onReauthNeeded();
      throw new Error("再認可が必要です (セッションの有効期限が切れました)");
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `カレンダー一覧の取得に失敗しました (${res.status})`);
    }

    const data = await res.json();
    return (data.items || []).map((cal: any) => ({
      id: cal.id,
      name: cal.summaryOverride || cal.summary || cal.id,
    }));
  }

  // Pull events within range from target Google Calendar
  async pull(range: { from: string; to: string }): Promise<ExternalEvent[]> {
    const token = await this.authorize(true);
    const calendarId = encodeURIComponent(this.conn?.targetCalendarId || "primary");

    const timeMin = new Date(`${range.from}T00:00:00Z`).toISOString();
    const timeMax = new Date(`${range.to}T23:59:59Z`).toISOString();

    const url = `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?timeMin=${timeMin}&timeMax=${timeMax}&singleEvents=true&orderBy=startTime`;

    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (res.status === 401) {
      clearGoogleToken(this.conn?.id);
      if (this.onReauthNeeded) this.onReauthNeeded();
      throw new Error("再認可が必要です");
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Googleカレンダーの予定取得に失敗しました (${res.status})`);
    }

    const data = await res.json();
    const items = data.items || [];

    return items.map((evt: any) => {
      const start = evt.start?.date || evt.start?.dateTime?.split("T")[0] || "";
      let end = evt.end?.date || evt.end?.dateTime?.split("T")[0] || start;

      const isAllDay = !!evt.start?.date;
      if (isAllDay && evt.end?.date && evt.end?.date !== start) {
        // Adjust exclusive RFC end date to inclusive for local view
        const d = new Date(evt.end.date);
        d.setDate(d.getDate() - 1);
        end = d.toISOString().split("T")[0];
      }

      return {
        id: evt.id,
        title: evt.summary || "（タイトルなし）",
        description: evt.description || "",
        startDate: start,
        endDate: end || start,
        allDay: isAllDay,
        location: evt.location || "",
        origin: "external" as const,
        isPinned: true,
        connectionId: this.conn?.id,
        sourceCalendarId: this.conn?.targetCalendarId || "primary",
        raw: evt,
      };
    });
  }

  // Push local items to Google Calendar (Create or Update)
  async push(items: SyncItem[]): Promise<SyncResult> {
    const token = await this.authorize(true);
    const calendarId = encodeURIComponent(this.conn?.targetCalendarId || "primary");

    let created = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    const errors: string[] = [];

    // Step 1: Fetch existing events to find matches with [research-scheduler:id]
    const existingMap = new Map<string, string>(); // localId -> googleEventId
    try {
      const queryRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?q=[research-scheduler:`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (queryRes.ok) {
        const queryData = await queryRes.json();
        (queryData.items || []).forEach((e: any) => {
          const match = (e.description || "").match(/\[research-scheduler:([^\]]+)\]/);
          if (match && match[1]) {
            existingMap.set(match[1], e.id);
          }
        });
      }
    } catch {
      // ignore query failure, will fall back to create
    }

    for (const item of items) {
      try {
        const isAllDay = item.allDay !== false;
        const descWithTag = `${item.description || ""}\n\n[research-scheduler:${item.localId}]`.trim();

        let startObj: any;
        let endObj: any;

        if (isAllDay) {
          startObj = { date: item.startDate };
          // Google Calendar end date is exclusive for all-day events
          const d = new Date(item.dueDate || item.startDate);
          d.setDate(d.getDate() + 1);
          endObj = { date: d.toISOString().split("T")[0] };
        } else {
          startObj = { dateTime: item.startDate.includes("T") ? item.startDate : `${item.startDate}T09:00:00+09:00` };
          endObj = { dateTime: item.dueDate.includes("T") ? item.dueDate : `${item.dueDate}T18:00:00+09:00` };
        }

        const body: any = {
          summary: item.title,
          description: descWithTag,
          start: startObj,
          end: endObj,
        };

        if (item.location) {
          body.location = item.location;
        }

        const existingEventId = existingMap.get(item.localId);

        if (existingEventId) {
          // Update
          const putRes = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${existingEventId}`,
            {
              method: "PUT",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(body),
            }
          );

          if (putRes.ok) {
            updated++;
          } else {
            failed++;
            const err = await putRes.json().catch(() => ({}));
            errors.push(`更新失敗「${item.title}」: ${err.error?.message || putRes.statusText}`);
          }
        } else {
          // Create
          const postRes = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(body),
            }
          );

          if (postRes.ok) {
            created++;
          } else {
            failed++;
            const err = await postRes.json().catch(() => ({}));
            errors.push(`追加失敗「${item.title}」: ${err.error?.message || postRes.statusText}`);
          }
        }
      } catch (itemErr: any) {
        failed++;
        errors.push(`エラー「${item.title}」: ${itemErr.message}`);
      }
    }

    return {
      ok: failed === 0,
      message: `Googleカレンダー同期完了 (作成: ${created}件, 更新: ${updated}件, 失敗: ${failed}件)`,
      created,
      updated,
      skipped,
      failed,
      errors: errors.length > 0 ? errors : undefined,
    };
  }

  async disconnect(): Promise<void> {
    clearGoogleToken(this.conn?.id);
    this.conn = undefined;
    this.tokenClient = undefined;
  }
}
