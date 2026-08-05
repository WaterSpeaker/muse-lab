import OpenAI from "openai";
import {
  buildPrdSystemPrompt,
  buildPrdUserPrompt,
  buildSystemPrompt,
  buildUserPrompt,
  extractJsonArray,
  extractJsonObject,
  normalizeIdeas,
  normalizeMiniPrd,
} from "./prompt";
import { buildTemplateBatch, buildTemplateIdea } from "./templates";
import { timeLabel } from "./quiz";
import {
  IDEA_BATCH_SIZE,
  type GenerateRequest,
  type Idea,
  type MiniPrd,
  type PrdRequest,
  type TimeId,
} from "./types";

const TEMPLATE_SEED_COUNT = 1;

function getClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("缺少 OPENAI_API_KEY");
  }
  return new OpenAI({
    apiKey,
    baseURL: process.env.OPENAI_BASE_URL || undefined,
  });
}

async function generateLlmIdeas(
  answers: GenerateRequest["answers"],
  count: number,
  feedback?: string,
  avoidTitles?: string[],
): Promise<Idea[]> {
  const client = getClient();
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.95,
    max_tokens: 3500,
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

  const ideas = normalizeIdeas(parsed, "llm");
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

export async function generateIdeas(req: GenerateRequest): Promise<Idea[]> {
  const { answers, feedback, round } = req;
  const total = IDEA_BATCH_SIZE;

  if (!process.env.OPENAI_API_KEY) {
    return mockIdeas(req, total);
  }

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
      const extra = await generateLlmIdeas(
        answers,
        total - mixed.length,
        feedback,
        mixed.map((s) => s.title),
      );
      return [...mixed, ...extra].slice(0, total);
    }
    return mixed;
  }

  return generateLlmIdeas(answers, total, feedback);
}

function mockMiniPrd(req: PrdRequest): MiniPrd {
  const { idea, answers } = req;
  const level = timeLabel(answers);
  const time = (answers.time || "weekend") as TimeId;
  const focus = answers.focus.trim() || "你反复关注的事";

  const base: MiniPrd = {
    goal: `做出「${idea.title}」：${idea.summary.replace(/。$/, "")}，并在「${level}」内能演示完整主路径。`,
    whoWhen: `写给想把「${focus}」变成可分享作品的人；自己用或演示给朋友看时打开。`,
    happyPath: `打开应用 → 完成「${idea.title}」的核心操作一次 → 立刻看到可见结果 → 刷新后结果还在 → 能在 30 秒内向别人讲清楚这是什么。`,
    mvp: [
      `围绕「${idea.title}」的一条主操作路径`,
      "结果可保存到本地，刷新不丢",
      "有清晰空态与至少一条示例数据",
      "界面足够演示：别人扫一眼能懂",
    ],
    outOfScope: [
      "账号登录与云同步",
      "多人协作 / 评论 / 社交动态",
      "复杂后台与付费第三方重依赖",
      "与主路径无关的第二幕功能",
    ],
    tech: "单页前端（Next.js 或纯 HTML + JS）+ 本地 localStorage；能静态部署就静态部署，后端能免则免。",
    doneLooksLike: `现场演示主路径跑通，数据刷新仍在，体量对齐「${level}」，别人能看懂并愿意点一下。`,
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
      doneLooksLike: `当晚能演示主路径；刷新数据还在。对齐「${level}」，别加第二幕。`,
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
  req: PrdRequest,
  withJsonFormat: boolean,
): Promise<string> {
  const client = getClient();
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.6,
    max_tokens: 3500,
    messages: [
      { role: "system", content: buildPrdSystemPrompt() },
      { role: "user", content: buildPrdUserPrompt(req) },
    ],
    ...(withJsonFormat ? { response_format: { type: "json_object" as const } } : {}),
  });

  return completion.choices[0]?.message?.content ?? "";
}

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
  if (!process.env.OPENAI_API_KEY) {
    return mockMiniPrd(req);
  }

  try {
    // 先走 json_object；部分代理不支持时再裸请求一次
    let content = "";
    try {
      content = await callPrdLlm(req, true);
    } catch (err) {
      console.warn("Brief json_object 模式失败，改用普通补全", err);
      content = await callPrdLlm(req, false);
    }

    const prd = parsePrdContent(content);
    if (prd) return prd;

    console.warn(
      "Brief JSON 解析失败，回退 mock。原始片段：",
      content.slice(0, 400),
    );
    return mockMiniPrd(req);
  } catch (err) {
    console.error("Brief 生成失败，回退 mock", err);
    return mockMiniPrd(req);
  }
}
