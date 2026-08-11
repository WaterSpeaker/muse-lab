import {
  formatPolishContext,
  POLISH_DIMENSION_META,
  polishBudget,
  uncoveredDimensions,
} from "./polish";
import { answersToPromptContext, TIME_SCOPE, timeLabel } from "./quiz";
import { sanitizeIdeaTitle } from "./templates";
import {
  hasDistinctSummary,
  type Idea,
  type IdeaScore,
  type MiniPrd,
  type PolishCoverage,
  type PolishDimensionId,
  type PolishNextRequest,
  type PolishQA,
  type PolishSource,
  type QuizAnswers,
  type TimeId,
} from "./types";

/** 面向用户与模型输出的用语：禁止「时间盒」等难懂说法 */
const COPY_PLAIN_LANGUAGE = `文案用语（全局）：面向用户的文案与模型输出中，禁止使用「时间盒」；改用「时间体量」「可用时间」「项目时间」等更容易理解的说法。`;

/** 标题禁止复述兴趣标签清单 */
const TITLE_NO_TAG_LIST = `标题硬性禁止：
- 禁止把用户 focus 里的多个兴趣标签原样拼进标题（如「徒步、心理学、攀岩 互动漫游」「A、B、C 小工具」）。
- 禁止用顿号/逗号枚举兴趣清单当标题或标题前缀。
- 若用户写了多个关注点，每个选题只取其中**一个**角度做切口；标题必须是具体产品/体验名（短、有画面），例如「徒步夜航」「攀岩前夜手账」，而不是标签罗列。`;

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
7. ${TITLE_NO_TAG_LIST}
8. ${COPY_PLAIN_LANGUAGE}
9. 只输出 JSON，不要 Markdown。`;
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
      "title": "短标题（不超过 16 字；具体产品/体验名；禁止「标签1、标签2、标签3」式枚举）",
      "summary": "2 句以内描述：做什么 + 做成什么样；不要写步骤清单"
    }
  ]
}

标题再次强调：不要复述用户 focus 的标签列表；多关注点时每个选题只切一个角度。`;
}

export function normalizeIdeas(
  raw: unknown,
  source: Idea["source"],
  focus?: string,
): Idea[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item, index): Idea | null => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      let title = String(obj.title ?? "").trim();
      const summary = String(
        obj.summary ?? obj.description ?? obj.desc ?? "",
      ).trim();
      if (!title || !summary) return null;
      if (focus?.trim()) {
        title = sanitizeIdeaTitle(title, focus);
      }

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

export function buildReviewSystemPrompt(): string {
  return `你是「vibe coding 灵感生成器」的选题评审。
只做一件事：给候选选题打分。不要改写选题，不要生成新选题。

评分维度（每项 1–5 整数）：
1. match（匹配度与个性化）：是否扣住该用户的 focus / helpWith / 动机意图；有没有个人切口；是否空洞通用（待办/博客/万能 AI 聊天且与用户素材无关则低分）。
2. feasible（可实现性）：是否落在用户选择的时间体量与技能水平内；是否轻量（单页/本地存储/静态部署）；有没有偷偷做成重后端/鉴权/大 SaaS。

${COPY_PLAIN_LANGUAGE}
只输出 JSON，不要 Markdown。`;
}

export function buildReviewUserPrompt(params: {
  answers: QuizAnswers;
  ideas: Array<Pick<Idea, "title" | "summary">>;
}): string {
  const { answers, ideas } = params;
  const level = timeLabel(answers);
  const scope = TIME_SCOPE[answers.time] ?? TIME_SCOPE.other;
  const list = ideas
    .map(
      (idea, i) =>
        `${i}. 标题：${idea.title}\n   描述：${idea.summary}`,
    )
    .join("\n");

  return `用户画像：
${answersToPromptContext(answers)}

时间体量：${level}
规模约束：${scope}

候选选题（共 ${ideas.length} 条，按下标引用）：
${list}

请为每条候选打分，严格使用如下 JSON：
{
  "scores": [
    { "index": 0, "match": 4, "feasible": 5, "note": "一句话理由" }
  ]
}

要求：
- scores 必须覆盖全部下标 0..${ideas.length - 1}
- match / feasible 为 1–5 的整数
- note 可选，简短即可`;
}

export function normalizeIdeaScores(
  raw: unknown,
  ideaCount: number,
): IdeaScore[] {
  if (!raw || typeof raw !== "object") return [];
  const obj = raw as Record<string, unknown>;
  const list = Array.isArray(obj.scores)
    ? obj.scores
    : Array.isArray(raw)
      ? raw
      : [];

  const byIndex = new Map<number, IdeaScore>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const index = Number(row.index);
    if (!Number.isInteger(index) || index < 0 || index >= ideaCount) continue;
    const match = clampScore(row.match ?? row.匹配度);
    const feasible = clampScore(
      row.feasible ?? row.可实现性 ?? row.feasibility,
    );
    if (match == null || feasible == null) continue;
    byIndex.set(index, {
      index,
      match,
      feasible,
      note: String(row.note ?? row.理由 ?? "").trim() || undefined,
    });
  }

  return Array.from({ length: ideaCount }, (_, index) => {
    return (
      byIndex.get(index) ?? {
        index,
        match: 1,
        feasible: 1,
        note: "缺分，按最低分处理",
      }
    );
  });
}

function clampScore(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(5, Math.max(1, Math.round(n)));
}

export function buildPrdSystemPrompt(): string {
  return `你是「vibe coding 灵感生成器」的搭档——把一个选题写成可直接丢进 agent 开工的 Brief。
语气：像搭档当面交代任务，短句、具体、可执行；不要空话、不要营销腔。

硬性约束：
1. 体量必须对齐用户选择的时间体量，禁止偷偷加功能。
2. 技术栈优先：单页前端、本地存储、静态部署；禁止重数据库、复杂鉴权、大型后端、商用地图 SDK 计费方案（可用免费瓦片或简化示意地图）。
3. mvp / outOfScope / steps 必须是字符串数组；条数按用户提示缩放。
4. outOfScope 要主动砍掉容易膨胀的部分（账号体系、多人协作、推荐算法等）。
5. 若提供了打磨答案，必须优先吸收其中的用户 / 场景 / 成功标准 / 非目标 / 时间 / 技术约束。
6. ${COPY_PLAIN_LANGUAGE}
7. 只输出 JSON 对象，不要 Markdown。`;
}

export function buildPrdUserPrompt(params: {
  idea: Pick<Idea, "title" | "summary">;
  answers: QuizAnswers;
  polish?: {
    source: PolishSource;
    coverage: PolishCoverage;
    history: PolishQA[];
  };
}): string {
  const { idea, answers, polish } = params;
  const level = timeLabel(answers);
  const scope = TIME_SCOPE[answers.time] ?? TIME_SCOPE.other;
  const scale = PRD_SCALE[answers.time] ?? PRD_SCALE.other;

  const polishBlock = polish
    ? `\n打磨结论（优先采信）：\n${formatPolishContext(polish.coverage, polish.history)}\n来源：${polish.source === "from_path1" ? "先找方向再打磨" : "直接打磨"}\n`
    : "";

  return `用户画像：
${answersToPromptContext(answers)}
${polishBlock}
时间体量：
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

export function buildPolishSystemPrompt(): string {
  return `你是「vibe coding」想法打磨助手。每轮只问 1 个问题，格式必须像 grill-me：标题 + 介绍 + 选项 + 推荐与理由；用户用文字作答。

硬性约束：
1. 只能围绕这 6 个维度提问，禁止跑题、闲聊、教学、推荐新选题：
   idea（一句话想法）、who_when（给谁用/什么场景）、success（做成什么样算成功）、out_of_scope（明确不做）、time（时间体量）、tech（技术/交付约束）。
2. 每题必须包含：title、intro、options（2–4 个，id 为 A/B/C…）、recommendId、recommendWhy、recommended。
3. recommended 是可直接填入输入框的完整答句（具体、可写进 Brief），不是只写「选 A」。
4. recommendId 必须对应 options 里某一项；recommendWhy 说明为何优先该选项。
5. 已覆盖的维度不要再问（含服务端预填/推断的维）。
6. 最终产出是 Brief，不是继续发散选题。
7. 当 6 维都已覆盖，或继续问也榨不出新信息时，设 done=true，不要硬凑问题。
8. 问 out_of_scope 时：选项与 recommended 必须锚定当前想法标题/描述与已覆盖维（tech、who_when、time 等），写出具体砍项；禁止只丢「登录 / 云同步 / 协作」万能三件套。
9. 问 who_when 时：选项与 recommended 必须写出具体受众 + 打开时机，并锚定想法标题/摘要与问卷 intents、time、helpWith；禁止只给无想法锚点的「自己 / 朋友 / 陌生人」万能三件套。
10. 服务端可能已根据问卷/想法预填部分维；只对「未覆盖维度」列表里的项提问，禁止复问已推断内容。
11. ${COPY_PLAIN_LANGUAGE}
12. 只输出 JSON，不要 Markdown。`;
}

export function buildPolishUserPrompt(req: PolishNextRequest): string {
  const budget = polishBudget(req.source);
  const remaining = Math.max(0, budget - req.askedCount);
  const uncovered = uncoveredDimensions(req.coverage);
  const uncoveredLabels = uncovered
    .map((id) => `${id}（${POLISH_DIMENSION_META[id].label}）`)
    .join("、");

  const historyText =
    req.history.length === 0
      ? "尚无问答"
      : req.history
          .map(
            (h, i) =>
              `${i + 1}. [${h.dimension}] Q: ${h.question}\n   A: ${h.answer}${h.usedRecommended ? "（采用推荐）" : ""}`,
          )
          .join("\n");

  const profile = req.answers
    ? `\n问卷画像（可参考，勿重复已覆盖维）：\n${answersToPromptContext(req.answers)}\n`
    : "";

  return `来源：${req.source === "from_path1" ? "Path1 选题后再打磨" : "直接打磨"}
提问配额：已问 ${req.askedCount} / 上限 ${budget}，剩余 ${remaining}

想法：
- 标题：${req.idea.title}
- 描述：${req.idea.summary}
${profile}
维度覆盖：
${formatPolishContext(req.coverage, req.history)}

未覆盖维度：${uncoveredLabels || "无"}

历史问答：
${historyText}

请决定下一问或结束。严格 JSON：
{
  "done": false,
  "dimension": "success",
  "title": "短标题（中文，像维度名）",
  "intro": "一两句背景：为什么问这个、要决什么",
  "options": [
    { "id": "A", "label": "选项描述" },
    { "id": "B", "label": "选项描述" },
    { "id": "C", "label": "选项描述" }
  ],
  "recommendId": "A",
  "recommendWhy": "为何优先 A（一两句）",
  "recommended": "可直接当作答案提交的完整句子（具体，可写进 Brief）"
}

规则：
- 若未覆盖维度为空，或剩余配额为 0：{"done": true}
- done=false 时必须给齐上述字段；dimension 必须属于未覆盖列表
- 覆盖表里已有内容（含服务端推断预填）视为已覆盖，禁止再问
- options 2–4 个；id 用 A/B/C/D；recommendId 必须命中其中一个
- 若下一问是 out_of_scope：结合想法与已有覆盖写具体非目标（如「不做排行榜/私信/多端同步」），勿复用通用登录三件套
- 若下一问是 who_when：选项须点名具体受众与打开时刻并挂上想法（如「自己做周报前打开」「发给组里同事对一下进度时用」）；勿只写空泛的自己/朋友/陌生人
- 不要输出 JSON 以外的解释`;
}

export function normalizePolishQuestion(raw: unknown): {
  done: boolean;
  dimension?: PolishDimensionId;
  title?: string;
  intro?: string;
  options?: Array<{ id: string; label: string }>;
  recommendId?: string;
  recommendWhy?: string;
  recommended?: string;
} {
  if (!raw || typeof raw !== "object") {
    return { done: true };
  }
  const obj = raw as Record<string, unknown>;
  const done = Boolean(obj.done);
  if (done) return { done: true };

  const dimension = String(obj.dimension ?? "").trim() as PolishDimensionId;
  const valid = (
    Object.keys(POLISH_DIMENSION_META) as PolishDimensionId[]
  ).includes(dimension);

  const title = String(
    obj.title ?? obj.prompt ?? obj.question ?? "",
  ).trim();
  const intro = String(obj.intro ?? obj.context ?? obj.body ?? "").trim();
  const recommended = String(
    obj.recommended ?? obj.suggestion ?? obj.defaultAnswer ?? "",
  ).trim();
  const recommendId = String(
    obj.recommendId ?? obj.recommend ?? obj.recommendedId ?? "",
  )
    .trim()
    .toUpperCase();
  const recommendWhy = String(
    obj.recommendWhy ?? obj.reason ?? obj.why ?? "",
  ).trim();

  let options: Array<{ id: string; label: string }> = [];
  if (Array.isArray(obj.options)) {
    options = obj.options
      .map((item, index) => {
        if (!item || typeof item !== "object") {
          const label = String(item ?? "").trim();
          if (!label) return null;
          return {
            id: String.fromCharCode(65 + index),
            label,
          };
        }
        const o = item as Record<string, unknown>;
        const id = String(o.id ?? o.key ?? String.fromCharCode(65 + index))
          .trim()
          .toUpperCase();
        const label = String(o.label ?? o.text ?? o.title ?? "").trim();
        if (!id || !label) return null;
        return { id, label };
      })
      .filter((x): x is { id: string; label: string } => Boolean(x))
      .slice(0, 4);
  }

  if (!valid || !title || !recommended || options.length < 2) {
    return { done: true };
  }

  const matchedRecommend =
    options.find((o) => o.id === recommendId)?.id ?? options[0]!.id;

  return {
    done: false,
    dimension,
    title,
    intro: intro || POLISH_DIMENSION_META[dimension].hint,
    options,
    recommendId: matchedRecommend,
    recommendWhy: recommendWhy || `优先 ${matchedRecommend}，更贴当前体量。`,
    recommended,
  };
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

  const lines = [`# Brief：${idea.title}`, ""];
  if (hasDistinctSummary(idea)) {
    lines.push(`> ${idea.summary.trim()}`, "");
  }
  return [
    ...lines,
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
