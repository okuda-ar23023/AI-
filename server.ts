import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "10mb" }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is not configured");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Utility to safely execute AI generation with 1-time retry on JSON parsing failure
async function generateWithRetry<T>(generatorFn: (ai: GoogleGenAI) => Promise<string>): Promise<T> {
  const ai = getGeminiClient();
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const rawText = await generatorFn(ai);
      const cleaned = rawText.trim();
      const parsed = JSON.parse(cleaned) as T;
      return parsed;
    } catch (err: any) {
      console.warn(`[Gemini API] Attempt ${attempt} failed to parse JSON:`, err?.message || err);
      lastError = err;
      if (attempt === 1) {
        // Wait a small moment before retrying
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  }

  throw new Error(`AI出力のJSON解析に失敗しました (${lastError?.message || "Invalid JSON"})。再度お試しください。`);
}

// 1. AI機能1: 研究計画の自動生成
app.post("/api/generate-plan", async (req, res) => {
  try {
    const {
      theme,
      goal,
      field,
      finalDeadline,
      weeklyCapacityHours,
      constraints,
      today,
      // 詳細設定（任意）
      startDate,
      focusPhase,
      taskGranularity,
      reviewWaitDays,
      bufferPercent,
      workingDays,
      currentProgress,
      availableResources,
      risks,
    } = req.body;

    if (!theme || !finalDeadline) {
      res.status(400).json({ error: "研究テーマと最終期限は必須です。" });
      return;
    }

    const granularityText =
      taskGranularity === "coarse"
        ? "1タスクあたり5〜7日（週単位）"
        : taskGranularity === "normal"
        ? "1タスクあたり3〜5日"
        : "1タスクあたり1〜3日";

    const focusText =
      focusPhase === "survey"
        ? "サーベイ・先行研究調査に重点を置く"
        : focusPhase === "experiment"
        ? "実験・実装に重点を置く"
        : focusPhase === "analysis"
        ? "データ解析・考察に重点を置く"
        : focusPhase === "writing"
        ? "論文執筆・推敲に重点を置く"
        : "サーベイから提出まで全工程をバランス良く配分する";

    const reviewDays = Number(reviewWaitDays) > 0 ? Number(reviewWaitDays) : 10;
    const bufferPct = Number(bufferPercent) > 0 ? Number(bufferPercent) : 15;
    const workDaysText =
      Array.isArray(workingDays) && workingDays.length > 0
        ? workingDays.join("・")
        : "指定なし（平日中心）";

    const systemInstruction = `あなたは大学院生および研究者の研究計画立案を支援する極めて優秀な研究指導AIエージェントです。
入力された研究テーマ、最終ゴール、研究分野、最終期限、週あたり稼働可能時間、制約条件に基づき、高品質で現実的なマイルストーンと分解されたタスク一覧を生成してください。

【厳格な生成ルール】
1. 計画の開始日は ${startDate || today || "今日"}、最終期限は ${finalDeadline} です。最終期限から逆算して現実的な日程計画を組むこと。今日の日付は ${today || "今日"} です。
2. 研究の標準的な流れ（サーベイ→計画→実装・実験準備→本実験/データ収集→解析→論文執筆・図表作成→推敲・指導教員レビュー→最終提出）を網羅すること。ただし重点方針は「${focusText}」であり、この工程により多くの日数とタスクを配分すること。
3. 各タスクは${granularityText}で完了できる具体的な粒度まで分解すること。「実験する」「論文を書く」のような曖昧な大タスクは禁止。
4. 指導教員のレビュー待ち期間（${reviewDays}日程度）を、明示的にタスク（例:「指導教員初稿レビュー提出・コメント待ち」）としてスケジュールに入れること。
5. 最終期限の手前に、全体期間の約${bufferPct}%の安全バッファ期間（例:「最終予備バッファ期間・不測対応」）を必ず確保すること。
6. 週あたりの合計 estimatedHours が weeklyCapacityHours (${weeklyCapacityHours || 20}時間) を無理なく配分できるようにStartDateとDueDateを設定すること。作業可能な曜日は「${workDaysText}」なので、それ以外の曜日に作業が偏らないようにすること。
7. 各タスクには適切な dependsOn（先行タスクIDの配列）を設定し、依存関係（例: サーベイ完了→環境構築→実験→解析→執筆）を明示すること。タスクIDは "t1", "t2", ... のようにユニークに付与すること。
8. 分野（${field || "情報科学・理工系"}）に応じた専門的な準備（装置予約、試薬発注、GPU環境構築、データセット収集、倫理審査など）を必ず含めること。
9. すでに完了している事項が申告されている場合、その作業のタスクは作らず、続きから計画を始めること。
10. 出力は必ず指定されたJSONスキーマに従うこと。`;

    const prompt = `以下の研究情報に基づき、研究計画（マイルストーンとタスク一覧）を生成してください。
- 研究テーマ: ${theme}
- 研究分野: ${field || "未指定"}
- 最終ゴール: ${goal || "論文投稿 / 修論提出"}
- 計画開始日: ${startDate || today}
- 最終期限: ${finalDeadline}
- 週あたり研究稼働時間: ${weeklyCapacityHours || 20} 時間
- 作業可能な曜日: ${workDaysText}
- 重点を置く工程: ${focusText}
- タスクの粒度: ${granularityText}
- 指導教員のレビュー待ち日数: ${reviewDays}日
- 安全バッファ: 全体期間の ${bufferPct}%
- 制約・特記事項: ${constraints || "特になし"}
- 現在までの進捗・完了済み事項: ${currentProgress || "特になし（ゼロから開始）"}
- 利用可能な設備・データ・環境: ${availableResources || "特に指定なし"}
- 想定されるリスク・不安要素: ${risks || "特になし"}
- 今日の日付: ${today}`;

    const planSchema = {
      type: Type.OBJECT,
      properties: {
        milestones: {
          type: Type.ARRAY,
          description: "主要な3〜5件のマイルストーン",
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: "ms-1, ms-2など" },
              title: { type: Type.STRING, description: "マイルストーン名" },
              dueDate: { type: Type.STRING, description: "YYYY-MM-DD形式の達成期限" },
              description: { type: Type.STRING, description: "マイルストーンの達成基準や説明" },
            },
            required: ["id", "title", "dueDate", "description"],
          },
        },
        tasks: {
          type: Type.ARRAY,
          description: "分解された8〜16個の詳細タスク一覧",
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: "t1, t2 など" },
              milestoneId: { type: Type.STRING, description: "所属マイルストーンID" },
              title: { type: Type.STRING, description: "具体的で行動可能なタスク名" },
              description: { type: Type.STRING, description: "タスクの具体的な作業内容と成果物" },
              category: {
                type: Type.STRING,
                enum: ["survey", "experiment", "analysis", "writing", "admin", "presentation", "other"],
                description: "タスクカテゴリ",
              },
              estimatedHours: { type: Type.NUMBER, description: "想定所要時間(時間)" },
              startDate: { type: Type.STRING, description: "YYYY-MM-DD" },
              dueDate: { type: Type.STRING, description: "YYYY-MM-DD" },
              dependsOn: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "先行タスクのIDリスト",
              },
              isPinned: { type: Type.BOOLEAN, description: "固定フラグ(通常false)" },
              note: { type: Type.STRING, description: "注意事項やアドバイス" },
            },
            required: [
              "id",
              "title",
              "description",
              "category",
              "estimatedHours",
              "startDate",
              "dueDate",
              "dependsOn",
            ],
          },
        },
      },
      required: ["milestones", "tasks"],
    };

    const data = await generateWithRetry<any>(async (ai) => {
      const response = await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: planSchema,
          temperature: 0.2,
        },
      });
      return response.text || "{}";
    });

    res.json({ success: true, data });
  } catch (error: any) {
    console.error("Error in /api/generate-plan:", error);
    res.status(500).json({ error: error.message || "計画の自動生成中にエラーが発生しました。" });
  }
});

// 2. AI機能2: 予定追加・進捗変化時の自動再調整
app.post("/api/readjust-schedule", async (req, res) => {
  try {
    const { project, tasks, events, today, triggerReason } = req.body;

    if (!project || !tasks) {
      res.status(400).json({ error: "プロジェクト情報とタスク一覧は必須です。" });
      return;
    }

    const systemInstruction = `あなたは研究スケジュール自動再調整AIです。
追加された予定、遅延しているタスク、学会出張イベント等の状況を総合的に分析し、スケジュール全体の最適な再調整案を算出してください。

【厳格な再調整ルール】
1. isPinned: true のタスクと status: "done" のタスクは絶対に日程・時間を動かさない（変更不可）。
2. イベント（学会出張等）の開催期間中は研究作業可能時間を0として扱い、タスクがその期間に被る場合は出張前後にスライドさせる。
3. dependsOn（先行タスク）の依存関係の順序を絶対に崩さない（先行タスクのdueDateより前に後続タスクのstartDateを設定しない）。
4. 全体の最終タスクの完了日がプロジェクトの最終期限（${project.finalDeadline}）を超える場合:
   - エラーで中断せず、isOverdue: true とし、何日超過しているかを overdueDays に算出すること。
   - スケジュール短縮のための具体的な提案（並行化できるタスク、削減・簡略化候補、外部ツール/外注の活用等）を必ず3つ recommendations に出力すること。
5. 変更したタスクごとに、何をなぜ動かしたかを日本語1行（例:「解析タスクを3日ろにずらしました（学会出張期間と重複したため）」など）で reason に記述すること。変更がないタスクは reason を空または「変更なし」とすること。
6. 今日（${today}）より前の過去の日付に未完了タスクを設定しないこと。遅延タスクは今日以降でリスケジュールすること。
7. 制約事項「${project.constraints || "特になし"}」を必ず考慮し、作業できない曜日・期間にタスクを置かないこと。
8. 最終期限の手前に、全体期間の約${Number(project.bufferPercent) > 0 ? Number(project.bufferPercent) : 15}%の安全バッファ期間を確保したまま日程を組むこと。バッファを削って詰め込まないこと。
9. 週あたりの合計 estimatedHours が ${project.weeklyCapacityHours}時間 を超えないように配分すること。この値は複数の研究計画で全体時間を分け合った結果の割り当てなので、超過させないこと。`;

    const prompt = `以下の現在の研究プロジェクト、既存タスク一覧、イベント情報、再調整のトリガー事由に基づき、再調整スケジュールを作成してください。

- プロジェクト情報:
  タイトル: ${project.title}
  分野: ${project.field}
  最終期限: ${project.finalDeadline}
  週あたり稼働可能時間（この計画への割り当て）: ${project.weeklyCapacityHours}時間
  制約事項: ${project.constraints || "特になし"}
  安全バッファ: 全体期間の ${Number(project.bufferPercent) > 0 ? Number(project.bufferPercent) : 15}%
- 今日の日付: ${today}
- 再調整の理由/変更内容: ${triggerReason || "タスク進捗更新または予定追加に伴う再調整"}
- イベント・出張情報:
  ${JSON.stringify(events || [], null, 2)}
- 既存タスク一覧:
  ${JSON.stringify(
    tasks.map((t: any) => ({
      id: t.id,
      title: t.title,
      category: t.category,
      startDate: t.startDate,
      dueDate: t.dueDate,
      status: t.status,
      progress: t.progress,
      estimatedHours: t.estimatedHours,
      dependsOn: t.dependsOn,
      isPinned: t.isPinned,
    })),
    null,
    2
  )}`;

    const readjustSchema = {
      type: Type.OBJECT,
      properties: {
        isOverdue: { type: Type.BOOLEAN, description: "最終期限を超過しているか" },
        overdueDays: { type: Type.NUMBER, description: "超過日数(0以上の整数)" },
        summary: { type: Type.STRING, description: "再調整結果の全体要約（日本語で2〜3文）" },
        recommendations: {
          type: Type.ARRAY,
          description: "短縮または効率化のための3つの具体的な提案",
          items: { type: Type.STRING },
        },
        tasks: {
          type: Type.ARRAY,
          description: "全タスクの調整後スケジュール",
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: "タスクID" },
              title: { type: Type.STRING, description: "タスク名" },
              startDate: { type: Type.STRING, description: "YYYY-MM-DD" },
              dueDate: { type: Type.STRING, description: "YYYY-MM-DD" },
              estimatedHours: { type: Type.NUMBER, description: "所要時間" },
              reason: { type: Type.STRING, description: "日程変更理由の1行説明（日本語）" },
            },
            required: ["id", "title", "startDate", "dueDate", "estimatedHours", "reason"],
          },
        },
      },
      required: ["isOverdue", "overdueDays", "summary", "recommendations", "tasks"],
    };

    const data = await generateWithRetry<any>(async (ai) => {
      const response = await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: readjustSchema,
          temperature: 0.2,
        },
      });
      return response.text || "{}";
    });

    res.json({ success: true, data });
  } catch (error: any) {
    console.error("Error in /api/readjust-schedule:", error);
    res.status(500).json({ error: error.message || "スケジュールの再調整中にエラーが発生しました。" });
  }
});

// 3. AI機能3: 学会イベントの詳細スケジュール自動生成
app.post("/api/generate-event-schedule", async (req, res) => {
  try {
    const {
      title,
      venue,
      startDate,
      endDate,
      departureFrom,
      hasPresentation,
      presentationTime,
      hasStay,
      // 詳細設定（任意）
      kind,
      transportMode,
      departureTimePreference,
      returnTimePreference,
      registrationDeadline,
      presentationFormat,
      presentationMinutes,
      stayNights,
      joinsBanquet,
      settlementDeadlineDays,
      budgetNote,
      companions,
      extraNote,
    } = req.body;

    if (!title || !startDate || !endDate) {
      res.status(400).json({ error: "学会名・開始日・終了日は必須です。" });
      return;
    }

    const kindText =
      kind === "meeting"
        ? "研究会・ゼミ合宿"
        : kind === "fieldwork"
        ? "フィールドワーク・調査"
        : kind === "other"
        ? "その他の出張"
        : "学術大会・国際会議";

    const formatText =
      presentationFormat === "poster"
        ? "ポスター発表"
        : presentationFormat === "both"
        ? "口頭発表とポスター発表の両方"
        : "口頭発表";

    const settlementDays = Number(settlementDeadlineDays) > 0 ? Number(settlementDeadlineDays) : 7;

    const systemInstruction = `あなたは学会出張・研究調査イベントの行程表と事務手続きチェックリストを作成するアシスタントです。
研究者が安心して学会に参加・発表できるよう、時間単位の詳細な行動予定と、大学・研究機関で必須となる事務手続き（申請・精算）の期限付きリストを生成してください。

【厳格な生成ルール】
1. 日程内の各日（${startDate} 〜 ${endDate}）ごとに、時間順（HH:mm）の ItineraryItem を作成すること。
2. 出発地（${departureFrom || "自宅・研究室"}）から会場（${venue}）までの移動を「${transportMode || "公共交通機関"}」で行う前提とし、乗り継ぎに余裕を持たせた時刻にすること。${departureTimePreference ? `初日の出発は「${departureTimePreference}」を希望している。` : ""}${returnTimePreference ? `最終日の帰着は「${returnTimePreference}」を希望している。` : ""}
3. 受付、各セッション、発表（${hasPresentation ? `あり: ${formatText}／${presentationMinutes || 15}分／希望枠 ${presentationTime || "午後"}` : "なし（聴講参加）"}）、昼食/休憩、${joinsBanquet === false ? "懇親会は不参加なのでその時間は移動または自由時間とすること" : "懇親会"}、帰路を網羅すること。
4. 事務手続き（AdminTodo）は timing ごとに分け、それぞれ適切な dueDate（YYYY-MM-DD）を設定すること:
   - before: 出張申請（開催2〜3週間前）、旅費の仮払い申請、交通・宿泊の手配、学会参加登録${registrationDeadline ? `（参加登録の締切は ${registrationDeadline}。この日付を必ず dueDate に使うこと）` : "（早期締切に注意）"}
   - during: 領収書の保管（原本）、参加証・名札受取、看板・発表写真の記録
   - after: 出張報告書の提出、旅費精算書作成、領収書原本の提出（帰着後${settlementDays}日以内を締切とすること）
5. Google Maps 検索URLは "https://www.google.com/maps/search/?api=1&query=" に会場名（${venue}）をエンコードして設定すること。
6. 会場や各セッションの場所、持ち物メモなどのアドバイスを note や memo に含めること。
7. これは「${kindText}」の出張である。行程やセッション名はこの性格に合わせること。`;

    const prompt = `以下の学会・出張情報から、詳細な日別行程表と事務手続きリストを生成してください。
- 種別: ${kindText}
- 学会/イベント名: ${title}
- 会場: ${venue}
- 期間: ${startDate} 〜 ${endDate}
- 出発地: ${departureFrom || "自宅 / 大学"}
- 交通手段: ${transportMode || "未指定（公共交通機関を想定）"}
- 出発時刻の希望: ${departureTimePreference || "指定なし"}
- 帰着時刻の希望: ${returnTimePreference || "指定なし"}
- 自身の発表: ${
      hasPresentation
        ? `あり（形式: ${formatText} / 持ち時間: ${presentationMinutes || 15}分 / 希望枠: ${presentationTime || "午後"}）`
        : "なし（聴講参加）"
    }
- 参加登録の締切: ${registrationDeadline || "未定"}
- 宿泊: ${hasStay ? `あり（${stayNights || 1}泊）` : "なし（日帰り）"}
- 懇親会: ${joinsBanquet === false ? "不参加" : "参加予定"}
- 旅費精算の提出期限: 帰着後 ${settlementDays}日以内
- 予算・旅費規程: ${budgetNote || "特に指定なし"}
- 同行者: ${companions || "単独"}
- その他の希望・注意事項: ${extraNote || "特になし"}`;

    const eventScheduleSchema = {
      type: Type.OBJECT,
      properties: {
        days: {
          type: Type.ARRAY,
          description: "日ごとのタイムライン行動予定",
          items: {
            type: Type.OBJECT,
            properties: {
              date: { type: Type.STRING, description: "YYYY-MM-DD" },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING, description: "itin-1 など" },
                    time: { type: Type.STRING, description: "HH:mm 形式 (例: 08:30)" },
                    durationMinutes: { type: Type.NUMBER, description: "所要時間(分)" },
                    title: { type: Type.STRING, description: "行動内容タイトル" },
                    type: {
                      type: Type.STRING,
                      enum: ["move", "session", "present", "meal", "admin", "free"],
                      description: "行動の種類",
                    },
                    place: { type: Type.STRING, description: "場所・教室・交通機関" },
                    note: { type: Type.STRING, description: "メモ・注意事項" },
                  },
                  required: ["id", "time", "durationMinutes", "title", "type"],
                },
              },
            },
            required: ["date", "items"],
          },
        },
        adminTodos: {
          type: Type.ARRAY,
          description: "事務手続きチェックリスト",
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: "adm-1 など" },
              title: { type: Type.STRING, description: "事務手続きの項目名" },
              dueDate: { type: Type.STRING, description: "YYYY-MM-DD" },
              timing: {
                type: Type.STRING,
                enum: ["before", "during", "after"],
                description: "実施タイミング",
              },
              note: { type: Type.STRING, description: "書類様式や注意点" },
            },
            required: ["id", "title", "dueDate", "timing"],
          },
        },
        memo: { type: Type.STRING, description: "持ち物や出張全般の推奨事項" },
      },
      required: ["days", "adminTodos", "memo"],
    };

    const data = await generateWithRetry<any>(async (ai) => {
      const response = await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: eventScheduleSchema,
          temperature: 0.2,
        },
      });
      return response.text || "{}";
    });

    res.json({ success: true, data });
  } catch (error: any) {
    console.error("Error in /api/generate-event-schedule:", error);
    res.status(500).json({ error: error.message || "学会スケジュールの自動生成中にエラーが発生しました。" });
  }
});

// Vite middleware & Static files
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Research Scheduler Server running on http://localhost:${PORT}`);
  });
}

startServer();
