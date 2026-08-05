import { answersToPromptContext, TIME_SCOPE, timeLabel } from "./quiz";
import type { Idea, MiniPrd, QuizAnswers, TimeId } from "./types";

export function buildSystemPrompt(): string {
  return `你是「vibe coding 灵感生成器」的选题策划。
目标：根据用户画像，批量产出具体、带个人色彩、且难度一致的选题。

硬性约束：
1. 不要推荐复杂算法、重数据库、复杂协议、大型 SaaS/社区后端。
2. 优先单页前端、本地存储、静态部署、极简后端。
3. 选题必须扣住用户「反复关注」的内容；若有「别人找你帮忙」信息，尽量用上。
4. 避免空洞通用题：纯待办、万能博客、通用 AI 聊天机器人——除非与用户素材强相关且切口很个人。
5. 整批选题必须统一对齐用户选择的难度/时间等级，禁止在单个选题下再拆「一晚上/周末/完整」分层。
6. 每个选题只输出标题 + 描述，不要写核心功能列表或实施步骤。
7. 只输出 JSON，不要 Markdown。`;
}

export function buildUserPrompt(params: {
  answers: QuizAnswers;
  count: number;
  feedback?: string;
  avoidTitles?: string[];
}): string {
  const { answers, count, feedback, avoidTitles } = params;
  const level = timeLabel(answers);
  const scope = TIME_SCOPE[answers.time] ?? TIME_SCOPE.other;

  return `用户画像：
${answersToPromptContext(answers)}

本批难度要求（非常重要）：
- 用户选择：${level}
- 所有选题都必须是这个体量，不多不少
- ${scope}

${feedback?.trim() ? `用户对上一批不满意，补充意见：${feedback.trim()}` : ""}
${avoidTitles?.length ? `请避开这些已出现标题：${avoidTitles.join("、")}` : ""}

请生成 ${count} 个选题，彼此方向有区分度，严格使用如下 JSON：
{
  "ideas": [
    {
      "title": "短标题（不超过 16 字）",
      "summary": "2 句以内描述：做什么 + 做成什么样；不要写步骤清单"
    }
  ]
}`;
}

export function normalizeIdeas(
  raw: unknown,
  source: Idea["source"],
): Idea[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item, index): Idea | null => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const title = String(obj.title ?? "").trim();
      const summary = String(
        obj.summary ?? obj.description ?? obj.desc ?? "",
      ).trim();
      if (!title || !summary) return null;

      return {
        id: `${source}-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        summary,
        source,
      };
    })
    .filter((x): x is Idea => Boolean(x));
}

/** 去掉 markdown 代码块、BOM，并做常见脏 JSON 清洗 */
function sanitizeModelJson(text: string): string {
  let s = text.trim().replace(/^\uFEFF/, "");

  // ```json ... ``` 或 ``` ... ```
  const fence = s.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (fence?.[1]) {
    s = fence[1].trim();
  }

  // 去掉对象/数组外的前后缀说明文字
  const objStart = s.indexOf("{");
  const arrStart = s.indexOf("[");
  if (objStart >= 0 && (arrStart < 0 || objStart < arrStart)) {
    const objEnd = s.lastIndexOf("}");
    if (objEnd > objStart) s = s.slice(objStart, objEnd + 1);
  } else if (arrStart >= 0) {
    const arrEnd = s.lastIndexOf("]");
    if (arrEnd > arrStart) s = s.slice(arrStart, arrEnd + 1);
  }

  // 中文/智能引号 → 标准 JSON 引号
  s = s
    .replace(/[\u201C\u201D\u201E\u201F\u2033\u2036]/g, '"')
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035]/g, "'");

  // 尾逗号：{"a":1,} / [1,2,]
  s = s.replace(/,\s*([}\]])/g, "$1");

  return s;
}

function parseJsonLoose(text: string): unknown {
  const cleaned = sanitizeModelJson(text);
  if (!cleaned) {
    throw new Error("模型未返回合法 JSON");
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    // 再试：有些模型会在字符串里塞未转义换行
    const escapedNewlines = cleaned.replace(
      /"([^"\\]|\\.)*"/g,
      (segment) => segment.replace(/\n/g, "\\n").replace(/\r/g, "\\r"),
    );
    try {
      return JSON.parse(escapedNewlines);
    } catch {
      throw new Error("模型未返回合法 JSON");
    }
  }
}

export function extractJsonArray(text: string): unknown {
  const parsed = parseJsonLoose(text);
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    const nested = obj.ideas ?? obj.data;
    if (Array.isArray(nested)) return nested;
  }
  throw new Error("模型未返回合法 JSON");
}

export function extractJsonObject(text: string): unknown {
  const parsed = parseJsonLoose(text);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    return parsed;
  }
  throw new Error("模型未返回合法 JSON");
}

const PRD_SCALE: Record<
  TimeId,
  { mvp: string; steps: string; tone: string }
> = {
  night: {
    mvp: "3 条",
    steps: "4–5 步",
    tone: "必须当晚能演示；砍到骨头",
  },
  weekend: {
    mvp: "3–4 条",
    steps: "5–6 步",
    tone: "主路径跑通即可，别加第二幕",
  },
  week: {
    mvp: "4–5 条",
    steps: "6–7 步",
    tone: "可稍完整，仍保持单页轻量",
  },
  other: {
    mvp: "3–4 条",
    steps: "5–6 步",
    tone: "宁小勿大，对齐用户自述时间",
  },
};

export function buildPrdSystemPrompt(): string {
  return `你是「vibe coding 灵感生成器」的搭档——把一个选题写成可直接丢进 agent 开工的 Brief。
语气：像搭档当面交代任务，短句、具体、可执行；不要空话、不要营销腔。

硬性约束：
1. 体量必须对齐用户时间盒，禁止偷偷加功能。
2. 技术栈优先：单页前端、本地存储、静态部署；禁止重数据库、复杂鉴权、大型后端、商用地图 SDK 计费方案（可用免费瓦片或简化示意地图）。
3. mvp / outOfScope / steps 必须是字符串数组；条数按用户提示缩放。
4. outOfScope 要主动砍掉容易膨胀的部分（账号体系、多人协作、推荐算法等）。
5. 只输出 JSON 对象，不要 Markdown。`;
}

export function buildPrdUserPrompt(params: {
  idea: Pick<Idea, "title" | "summary">;
  answers: QuizAnswers;
}): string {
  const { idea, answers } = params;
  const level = timeLabel(answers);
  const scope = TIME_SCOPE[answers.time] ?? TIME_SCOPE.other;
  const scale = PRD_SCALE[answers.time] ?? PRD_SCALE.other;

  return `用户画像：
${answersToPromptContext(answers)}

时间盒：
- 用户选择：${level}
- 规模约束：${scope}
- Brief 尺度：${scale.tone}
- mvp 条数：${scale.mvp}
- steps 条数：${scale.steps}

选题：
- 标题：${idea.title}
- 描述：${idea.summary}

请为这个选题生成 Brief，严格使用如下 JSON：
{
  "goal": "一句话：做什么 + 做成什么样",
  "whoWhen": "谁、在什么场景打开它",
  "happyPath": "从打开到「哇」的一条主路径（2–4 句）",
  "mvp": ["功能1", "功能2", "功能3"],
  "outOfScope": ["不做1", "不做2", "不做3"],
  "tech": "一句到三句技术建议，点名栈与存储",
  "doneLooksLike": "怎样算做完：可演示的验收标准",
  "steps": ["步骤1", "步骤2", "步骤3"]
}`;
}

function asStringList(value: unknown, max: number): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === "object") {
          const o = item as Record<string, unknown>;
          return String(o.text ?? o.title ?? o.name ?? o.content ?? "").trim();
        }
        return String(item ?? "").trim();
      })
      .filter(Boolean)
      .slice(0, max);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(/\n+|；|;|•|·/)
      .map((item) => item.replace(/^\d+[\.\)、]\s*/, "").trim())
      .filter(Boolean)
      .slice(0, max);
  }
  return [];
}

export function normalizeMiniPrd(raw: unknown): MiniPrd | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const goal = String(obj.goal ?? obj["一句话目标"] ?? "").trim();
  const whoWhen = String(
    obj.whoWhen ?? obj.who_when ?? obj["谁在什么场景用"] ?? "",
  ).trim();
  const happyPath = String(
    obj.happyPath ?? obj.happy_path ?? obj["主路径"] ?? "",
  ).trim();
  const tech = String(obj.tech ?? obj["技术建议"] ?? "").trim();
  const doneLooksLike = String(
    obj.doneLooksLike ??
      obj.done_looks_like ??
      obj["怎样算做完"] ??
      obj.acceptance ??
      "",
  ).trim();
  const mvp = asStringList(obj.mvp ?? obj["MVP"] ?? obj["mvp功能"], 5);
  const outOfScope = asStringList(
    obj.outOfScope ?? obj.out_of_scope ?? obj["明确不做"] ?? obj.nonGoals,
    5,
  );
  const steps = asStringList(
    obj.steps ?? obj["开干步骤"] ?? obj["实施步骤"] ?? obj["步骤"],
    8,
  );

  if (
    !goal ||
    !whoWhen ||
    !happyPath ||
    !tech ||
    !doneLooksLike ||
    mvp.length === 0 ||
    outOfScope.length === 0 ||
    steps.length === 0
  ) {
    return null;
  }

  return {
    goal,
    whoWhen,
    happyPath,
    mvp,
    outOfScope,
    tech,
    doneLooksLike,
    steps,
  };
}

/** 把 Brief 格式化成可粘贴进 agent 的 Markdown */
export function formatPrdMarkdown(
  idea: Pick<Idea, "title" | "summary">,
  prd: MiniPrd,
): string {
  const bullet = (items: string[]) =>
    items.map((item, i) => `${i + 1}. ${item}`).join("\n");

  return [
    `# Brief：${idea.title}`,
    "",
    `> ${idea.summary}`,
    "",
    "## 一句话目标",
    prd.goal,
    "",
    "## 谁在什么场景用",
    prd.whoWhen,
    "",
    "## 主路径",
    prd.happyPath,
    "",
    "## MVP 做这些",
    bullet(prd.mvp),
    "",
    "## 明确不做",
    bullet(prd.outOfScope),
    "",
    "## 技术建议",
    prd.tech,
    "",
    "## 怎样算做完",
    prd.doneLooksLike,
    "",
    "## 实施步骤",
    bullet(prd.steps),
  ].join("\n");
}
