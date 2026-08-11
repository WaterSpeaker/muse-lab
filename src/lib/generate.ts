import OpenAI from "openai";
import {
  allDimensionsCovered,
  applyPreQuestionInference,
  mockNextPolishQuestion,
  mergeHistoryIntoCoverage,
  remainingQuestions,
  uncoveredDimensions,
} from "./polish";
import {
  buildPolishSystemPrompt,
  buildPolishUserPrompt,
  buildPrdSystemPrompt,
  buildPrdUserPrompt,
  buildReviewSystemPrompt,
  buildReviewUserPrompt,
  buildSystemPrompt,
  buildUserPrompt,
  extractJsonArray,
  extractJsonObject,
  normalizeIdeaScores,
  normalizeIdeas,
  normalizeMiniPrd,
  normalizePolishQuestion,
} from "./prompt";
import {
  heuristicScoreIdeas,
  sanitizeIdeasForReview,
  selectPresentIdeas,
} from "./review";
import { buildTemplateBatch, buildTemplateIdea } from "./templates";
import { timeLabel } from "./quiz";
import {
  IDEA_CANDIDATE_COUNT,
  IDEA_PRESENT_MAX,
  type GenerateRequest,
  type Idea,
  type IdeaScore,
  type MiniPrd,
  type PolishNextRequest,
  type PolishNextResponse,
  type PolishQuestion,
  type PrdRequest,
  type TimeId,
} from "./types";

const TEMPLATE_SEED_COUNT = 1;
/** 打磨下一问应秒级返回；超时后回退 mock，避免前端一直转圈 */
const POLISH_LLM_TIMEOUT_MS = 12_000;
/** 选题 / 评审单次调用上限，避免拖死 Vercel 函数 */
const GENERATE_LLM_TIMEOUT_MS = 25_000;
const REVIEW_LLM_TIMEOUT_MS = 20_000;
const PRD_LLM_TIMEOUT_MS = 25_000;

function getClient(options?: {
  timeoutMs?: number;
  maxRetries?: number;
}): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("缺少 OPENAI_API_KEY");
  }
  return new OpenAI({
    apiKey,
    baseURL: process.env.OPENAI_BASE_URL || undefined,
    timeout: options?.timeoutMs,
    maxRetries: options?.maxRetries,
  });
}

function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; code?: string; message?: string; status?: number };
  return (
    e.name === "AbortError" ||
    e.name === "APIUserAbortError" ||
    e.name === "TimeoutError" ||
    e.code === "ETIMEDOUT" ||
    e.code === "ECONNABORTED" ||
    /timeout|timed out|aborted/i.test(e.message ?? "")
  );
}

async function generateLlmIdeas(
  answers: GenerateRequest["answers"],
  count: number,
  feedback?: string,
  avoidTitles?: string[],
): Promise<Idea[]> {
  const client = getClient({
    timeoutMs: GENERATE_LLM_TIMEOUT_MS,
    maxRetries: 0,
  });
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.95,
    max_tokens: 2800,
    messages: [
      { role: "system", content: buildSystemPrompt() },
      {
        role: "user",
        content: buildUserPrompt({ answers, count, feedback, avoidTitles }),
      },
    ],
    response_format: { type: "json_object" },
  });

  const content = completion.choices[0]?.message?.content ?? "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = extractJsonArray(content);
  }

  if (!Array.isArray(parsed) && parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    parsed = obj.ideas ?? obj.data ?? Object.values(obj)[0];
  }

  const ideas = normalizeIdeas(parsed, "llm", answers.focus);
  if (ideas.length === 0) {
    throw new Error("模型未返回可用选题");
  }
  return ideas.slice(0, count);
}

function mockIdeas(req: GenerateRequest, count: number): Idea[] {
  const seeds = buildTemplateBatch(req.answers, Math.min(TEMPLATE_SEED_COUNT, count));
  const ideas: Idea[] = [...seeds];
  const intents = ["efficiency", "solve", "experience", "express", "connect"] as const;

  while (ideas.length < count) {
    const intent = intents[ideas.length % intents.length]!;
    const base = buildTemplateIdea(req.answers, intent);
    ideas.push({
      ...base,
      id: `mock-${Date.now()}-${ideas.length}`,
      source: "llm",
      title: `${base.title.replace(/\s·\s\d+$/, "")} · ${ideas.length + 1}`,
      summary: `${base.summary.replace(/。$/, "")}（变体切口 ${ideas.length + 1}）。`,
    });
  }

  return ideas.slice(0, count);
}

function insertSeeds(llmIdeas: Idea[], seeds: Idea[], total: number): Idea[] {
  const mixed = [...llmIdeas];
  for (const seed of seeds) {
    const insertAt = Math.floor(Math.random() * (mixed.length + 1));
    mixed.splice(insertAt, 0, seed);
  }
  // 去重标题（模板与 LLM 撞车时丢掉靠后的）
  const seen = new Set<string>();
  const unique: Idea[] = [];
  for (const idea of mixed) {
    const key = idea.title.trim();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(idea);
    if (unique.length >= total) break;
  }
  return unique;
}

async function generateCandidateIdeas(
  req: GenerateRequest,
): Promise<Idea[]> {
  const { answers, feedback, round } = req;
  const total = IDEA_CANDIDATE_COUNT;

  if (!process.env.OPENAI_API_KEY) {
    return mockIdeas(req, total);
  }

  try {
    // 第一轮：少量模板保底 + LLM 补满；再生成：全 LLM
    if (round <= 1) {
      const seeds = buildTemplateBatch(answers, TEMPLATE_SEED_COUNT);
      const llmIdeas = await generateLlmIdeas(
        answers,
        total - seeds.length,
        feedback,
        seeds.map((s) => s.title),
      );
      const mixed = insertSeeds(llmIdeas, seeds, total);
      if (mixed.length < total) {
        // 不够就用模板补齐，避免再打一轮拖垮函数时长
        const pad = mockIdeas(req, total - mixed.length);
        return [...mixed, ...pad].slice(0, total);
      }
      return mixed;
    }

    return await generateLlmIdeas(answers, total, feedback);
  } catch (err) {
    console.warn("选题 LLM 失败，回退模板", err);
    return mockIdeas(req, total);
  }
}

async function scoreIdeasWithLlm(
  answers: GenerateRequest["answers"],
  ideas: Idea[],
): Promise<IdeaScore[]> {
  const client = getClient({
    timeoutMs: REVIEW_LLM_TIMEOUT_MS,
    maxRetries: 0,
  });
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.2,
    max_tokens: 1800,
    messages: [
      { role: "system", content: buildReviewSystemPrompt() },
      {
        role: "user",
        content: buildReviewUserPrompt({
          answers,
          ideas: ideas.map(({ title, summary }) => ({ title, summary })),
        }),
      },
    ],
    response_format: { type: "json_object" },
  });

  const content = completion.choices[0]?.message?.content ?? "";
  let parsed: unknown;
  try {
    parsed = extractJsonObject(content);
  } catch {
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error("评审未返回合法 JSON");
    }
  }

  return normalizeIdeaScores(parsed, ideas.length);
}

async function reviewAndSelect(
  answers: GenerateRequest["answers"],
  candidates: Idea[],
): Promise<Idea[]> {
  if (candidates.length === 0) return [];

  // 先清洗标签清单标题，再评分/呈现
  const cleaned = sanitizeIdeasForReview(candidates, answers.focus);

  let scores: IdeaScore[];
  if (!process.env.OPENAI_API_KEY) {
    scores = heuristicScoreIdeas(cleaned, answers.focus, answers.helpWith);
  } else {
    try {
      scores = await scoreIdeasWithLlm(answers, cleaned);
    } catch (err) {
      console.warn("选题评审失败，回退启发式评分", err);
      scores = heuristicScoreIdeas(cleaned, answers.focus, answers.helpWith);
    }
  }

  return selectPresentIdeas(cleaned, scores, IDEA_PRESENT_MAX);
}

export async function generateIdeas(req: GenerateRequest): Promise<Idea[]> {
  const candidates = await generateCandidateIdeas(req);
  return reviewAndSelect(req.answers, candidates);
}

function mockMiniPrd(req: PrdRequest): MiniPrd {
  const { idea, answers, polish } = req;
  const level = answers ? timeLabel(answers) : polish?.coverage.time || "一个周末";
  const time = (answers?.time || "weekend") as TimeId;
  const focus =
    polish?.coverage.idea?.trim() ||
    answers?.focus?.trim() ||
    "你反复关注的事";
  const whoWhen =
    polish?.coverage.who_when?.trim() ||
    `写给想把「${focus}」变成可分享作品的人；自己用或演示给朋友看时打开。`;
  const doneLooksLike =
    polish?.coverage.success?.trim() ||
    `现场演示主路径跑通，数据刷新仍在，体量对齐「${level}」，别人能看懂并愿意点一下。`;
  const outFromPolish = polish?.coverage.out_of_scope?.trim();
  const techFromPolish = polish?.coverage.tech?.trim();

  const summaryBit = idea.summary.trim();
  const goalCore = summaryBit
    ? `做出「${idea.title}」：${summaryBit.replace(/。$/, "")}`
    : `做出「${idea.title}」`;
  const base: MiniPrd = {
    goal: `${goalCore}，并在「${level}」内能演示完整主路径。`,
    whoWhen,
    happyPath: `打开应用 → 完成「${idea.title}」的核心操作一次 → 立刻看到可见结果 → 刷新后结果还在 → 能在 30 秒内向别人讲清楚这是什么。`,
    mvp: [
      `围绕「${idea.title}」的一条主操作路径`,
      "结果可保存到本地，刷新不丢",
      "有清晰空态与至少一条示例数据",
      "界面足够演示：别人扫一眼能懂",
    ],
    outOfScope: outFromPolish
      ? outFromPolish.split(/[；;、]/).map((s) => s.trim()).filter(Boolean).slice(0, 5)
      : [
          "账号登录与云同步",
          "多人协作 / 评论 / 社交动态",
          "复杂后台与付费第三方重依赖",
          "与主路径无关的第二幕功能",
        ],
    tech:
      techFromPolish ||
      "单页前端（Next.js 或纯 HTML + JS）+ 本地 localStorage；能静态部署就静态部署，后端能免则免。",
    doneLooksLike,
    steps: [
      "搭单页壳：主操作区 + 结果展示区",
      "实现核心交互，先跑通 happy path",
      "用 localStorage 持久化关键数据",
      "补空态、示例数据与基础校验",
      "打磨演示脚本：从打开到「哇」不超过一分钟",
    ],
  };

  if (time === "night") {
    return {
      ...base,
      mvp: base.mvp.slice(0, 3),
      outOfScope: [...base.outOfScope, "精美动效与复杂筛选"].slice(0, 5),
      steps: [
        "最小页面骨架 + 主按钮/主输入",
        "实现唯一核心功能并本地保存",
        "塞 1–2 条示例，当晚能演示",
        "去掉一切非必要装饰与分支",
      ],
      doneLooksLike:
        polish?.coverage.success?.trim() ||
        `当晚能演示主路径；刷新数据还在。对齐「${level}」，别加第二幕。`,
    };
  }

  if (time === "week") {
    return {
      ...base,
      mvp: [...base.mvp, "一个轻量增强：筛选 / 导出 / 分享其一"].slice(0, 5),
      steps: [
        ...base.steps.slice(0, 4),
        "加一个轻量增强（筛选、导出或分享链接）",
        "打磨空态与演示节奏，准备给别人用",
      ],
    };
  }

  return base;
}

async function callPrdLlm(
  req: PrdRequest & { answers: QuizAnswersLike },
  withJsonFormat: boolean,
): Promise<string> {
  const client = getClient({
    timeoutMs: PRD_LLM_TIMEOUT_MS,
    maxRetries: 0,
  });
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.6,
    max_tokens: 2200,
    messages: [
      { role: "system", content: buildPrdSystemPrompt() },
      {
        role: "user",
        content: buildPrdUserPrompt({
          idea: req.idea,
          answers: req.answers,
          polish: req.polish,
        }),
      },
    ],
    ...(withJsonFormat ? { response_format: { type: "json_object" as const } } : {}),
  });

  return completion.choices[0]?.message?.content ?? "";
}

/** 宽松：generate 里 answers 已保证存在 */
type QuizAnswersLike = NonNullable<PrdRequest["answers"]>;

function parsePrdContent(content: string): MiniPrd | null {
  if (!content.trim()) return null;

  let parsed: unknown;
  try {
    parsed = extractJsonObject(content);
  } catch {
    return null;
  }

  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (obj.prd && typeof obj.prd === "object") {
      parsed = obj.prd;
    } else if (obj.brief && typeof obj.brief === "object") {
      parsed = obj.brief;
    } else if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
      parsed = obj.data;
    }
  }

  return normalizeMiniPrd(parsed);
}

export async function generateMiniPrd(req: PrdRequest): Promise<MiniPrd> {
  if (!req.answers) {
    throw new Error("Brief 需要用户画像或打磨推断后的 answers");
  }

  const fullReq = { ...req, answers: req.answers };

  if (!process.env.OPENAI_API_KEY) {
    return mockMiniPrd(fullReq);
  }

  try {
    // 先走 json_object；部分代理不支持时再裸请求一次
    let content = "";
    try {
      content = await callPrdLlm(fullReq, true);
    } catch (err) {
      console.warn("Brief json_object 模式失败，改用普通补全", err);
      content = await callPrdLlm(fullReq, false);
    }

    const prd = parsePrdContent(content);
    if (prd) return prd;

    console.warn(
      "Brief JSON 解析失败，回退 mock。原始片段：",
      content.slice(0, 400),
    );
    return mockMiniPrd(fullReq);
  } catch (err) {
    console.error("Brief 生成失败，回退 mock", err);
    return mockMiniPrd(fullReq);
  }
}

async function callPolishLlm(
  req: PolishNextRequest,
  withJsonFormat: boolean,
): Promise<string> {
  const client = getClient({
    timeoutMs: POLISH_LLM_TIMEOUT_MS,
    maxRetries: 0,
  });
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.55,
    max_tokens: 900,
    messages: [
      { role: "system", content: buildPolishSystemPrompt() },
      { role: "user", content: buildPolishUserPrompt(req) },
    ],
    ...(withJsonFormat ? { response_format: { type: "json_object" as const } } : {}),
  });

  return completion.choices[0]?.message?.content ?? "";
}

export async function generateNextPolishQuestion(
  req: PolishNextRequest,
): Promise<PolishNextResponse> {
  const remaining = remainingQuestions(req.source, req.askedCount);
  // 再打磨时跳过自动预填；始终合并历史作答，避免漏维或重复问
  const baseCoverage = req.continueGrill
    ? { ...req.coverage }
    : applyPreQuestionInference(
        req.coverage,
        req.history,
        req.answers,
        req.idea,
      );
  const coverage = mergeHistoryIntoCoverage(baseCoverage, req.history);
  const reqWithCoverage: PolishNextRequest = { ...req, coverage };

  if (remaining <= 0) {
    return {
      done: true,
      hardStop: true,
      coverage,
      askedCount: req.askedCount,
      remaining: 0,
      path: "path2",
      source: req.source,
    };
  }

  if (allDimensionsCovered(coverage)) {
    return {
      done: true,
      hardStop: false,
      coverage,
      askedCount: req.askedCount,
      remaining,
      path: "path2",
      source: req.source,
    };
  }

  // 仍有未覆盖维时，后续路径必须给出 question，禁止空 done
  const ensureQuestion = (res: PolishNextResponse): PolishNextResponse => {
    if (!res.done && res.question) return res;
    if (res.hardStop) return res;
    if (uncoveredDimensions(res.coverage ?? coverage).length === 0) {
      return {
        ...res,
        done: true,
        hardStop: false,
        coverage: res.coverage ?? coverage,
        askedCount: req.askedCount,
        remaining,
        path: "path2",
        source: req.source,
      };
    }
    return mockNextPolishQuestion({
      ...reqWithCoverage,
      coverage: res.coverage ?? coverage,
    });
  };

  if (!process.env.OPENAI_API_KEY) {
    return ensureQuestion(mockNextPolishQuestion(reqWithCoverage));
  }

  try {
    let content = "";
    try {
      content = await callPolishLlm(reqWithCoverage, true);
    } catch (err) {
      // 超时直接走外层 mock，避免再等一轮
      if (isTimeoutError(err)) throw err;
      console.warn("打磨 json_object 失败，改用普通补全", err);
      content = await callPolishLlm(reqWithCoverage, false);
    }

    let parsed: unknown;
    try {
      parsed = extractJsonObject(content);
    } catch {
      if (!content.trim()) throw new Error("模型返回为空");
      parsed = JSON.parse(content);
    }

    const normalized = normalizePolishQuestion(parsed);
    if (normalized.done || !normalized.dimension) {
      // 模型建议收束，但仍有未覆盖维 → 继续出题，并提示可直接出 Brief
      if (uncoveredDimensions(coverage).length > 0) {
        return ensureQuestion({
          ...mockNextPolishQuestion(reqWithCoverage),
          suggestFinish: true,
        });
      }
      return {
        done: true,
        hardStop: false,
        coverage,
        askedCount: req.askedCount,
        remaining,
        path: "path2",
        source: req.source,
      };
    }

    // 模型问了已覆盖维 → 回退 mock
    if (coverage[normalized.dimension]?.trim()) {
      return ensureQuestion(mockNextPolishQuestion(reqWithCoverage));
    }

    if (
      !normalized.title ||
      !normalized.recommended ||
      !normalized.options?.length ||
      !normalized.recommendId ||
      !normalized.recommendWhy
    ) {
      return ensureQuestion(mockNextPolishQuestion(reqWithCoverage));
    }

    const question: PolishQuestion = {
      dimension: normalized.dimension,
      title: normalized.title,
      intro: normalized.intro || "",
      options: normalized.options,
      recommendId: normalized.recommendId,
      recommendWhy: normalized.recommendWhy,
      recommended: normalized.recommended,
    };

    return {
      done: false,
      hardStop: false,
      question,
      coverage,
      askedCount: req.askedCount,
      remaining,
      path: "path2",
      source: req.source,
    };
  } catch (err) {
    console.warn("打磨下一问失败，回退 mock", err);
    return ensureQuestion(mockNextPolishQuestion(reqWithCoverage));
  }
}
