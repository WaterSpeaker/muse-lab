import type { Idea, IntentId, QuizAnswers, TimeId } from "./types";

export type TemplateSkeleton = {
  intent: IntentId;
  titlePattern: string;
  /** 按时间难度给出不同描述切口 */
  summaryByTime: Record<TimeId, string>;
};

/** 从 focus 拆多角度的分隔符：顿号/逗号/分号/竖线等 */
const FOCUS_SPLIT_RE = /[,，、/;；|｜]+/;

/** 把用户 focus 拆成多个角度（去空） */
export function splitFocusAngles(focus: string): string[] {
  return focus
    .split(FOCUS_SPLIT_RE)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * 从 focus 只取一个角度做标题切口。
 * index 用于同批模板错开角度；缺省随机。
 */
export function pickFocusAngle(focus: string, index?: number): string {
  const angles = splitFocusAngles(focus);
  const fallback = focus.trim().slice(0, 18) || "你的主题";
  if (angles.length === 0) return fallback;
  if (angles.length === 1) return angles[0]!.slice(0, 18);
  const i =
    index != null && Number.isFinite(index)
      ? Math.abs(Math.floor(index)) % angles.length
      : Math.floor(Math.random() * angles.length);
  return angles[i]!.slice(0, 18);
}

/**
 * 标题是否像「标签1、标签2、标签3 …」的兴趣清单复述。
 * 至少两个顿号/逗号，且串起多段短词。
 */
export function looksLikeTagListTitle(title: string): boolean {
  const t = title.trim();
  if (!t) return false;
  const seps = t.match(/[、，,]/g);
  if (!seps || seps.length < 2) return false;
  return /(?:[^\s、，,]{1,12}[、，,]\s*){2,}[^\s、，,]{1,12}/.test(t);
}

/**
 * 若标题是标签清单，用 focus 的单一 angle 重写；保留后缀产品名（如「互动漫游」）。
 */
export function sanitizeIdeaTitle(title: string, focus: string): string {
  const cleaned = title.trim();
  if (!cleaned || !looksLikeTagListTitle(cleaned)) return cleaned;

  const angle = pickFocusAngle(focus);
  const withoutList = cleaned
    .replace(/^(?:[^\s、，,]{1,16}[、，,]\s*){2,}[^\s、，,]{1,16}\s*/, "")
    .trim();

  if (
    withoutList &&
    !looksLikeTagListTitle(withoutList) &&
    withoutList.length <= 14
  ) {
    return `${angle} ${withoutList}`.replace(/\s+/g, " ").trim().slice(0, 18);
  }
  return angle.slice(0, 18);
}

/** 5 个兜底模板，一对一绑定 Q3；描述按用户时间等级对齐 */
export const TEMPLATES: TemplateSkeleton[] = [
  {
    intent: "efficiency",
    titlePattern: "{angle} 速办台",
    summaryByTime: {
      night: "把「{angle}」里最高频的一步收成单页小工具：输入 → 一键出结果，今晚就能用。",
      weekend: "围绕「{angle}」做个人自动化小台：常用模板 + 本地历史，周末跑通主路径。",
      week: "做一个轻量「{angle}」效率站：模板、历史与简单导出，两周内可日常自用。",
      other: "按你的时间，把「{angle}」重复劳动压成一个够用的小自动化。",
    },
  },
  {
    intent: "solve",
    titlePattern: "{angle} 救急工具",
    summaryByTime: {
      night: "抓住「{angle}」里一个痛点：单页输入输出 Demo，今晚能演示给别人看。",
      weekend: "做一个别人也能用的「{angle}」小工具：示例数据 + 说明，周末可分享试用。",
      week: "打磨成可外发的「{angle}」实用工具站：多场景示例与清晰空态，约两周可交付。",
      other: "对准「{angle}」的真实卡点，做一把规模匹配你时间的轻量工具。",
    },
  },
  {
    intent: "experience",
    titlePattern: "{angle} 互动漫游",
    summaryByTime: {
      night: "用 3–5 个可点节点，把对「{angle}」的热情做成今晚可玩的互动小页。",
      weekend: "围绕「{angle}」做一段可逛的互动体验：分支选择 + 微交互，周末可重玩。",
      week: "做成可分享的「{angle}」完整体验：引导、节奏与彩蛋，约两周打磨到位。",
      other: "把「{angle}」做成匹配你时间的轻互动，而不是说明书。",
    },
  },
  {
    intent: "express",
    titlePattern: "{angle} 档案馆",
    summaryByTime: {
      night: "挑 3 条与「{angle}」相关的精选，做成今晚能逛的单页个人档案。",
      weekend: "搭一座「{angle}」表达小站：封面叙事 + 可追加条目，周末气质成型。",
      week: "做成可长期更新的「{angle}」个人站：关于页与分享入口，约两周可上线。",
      other: "用你对「{angle}」的关注，做一座规模合适的个人表达页。",
    },
  },
  {
    intent: "connect",
    titlePattern: "{angle} 双人小局",
    summaryByTime: {
      night: "围绕「{angle}」做一局双人小互动：链接/口令邀请，今晚能玩通一局。",
      weekend: "轻量连接玩法：双方各贡献一点「{angle}」内容并看到合集，周末可反复开局。",
      week: "固定「发起 → 回应 → 回顾」的「{angle}」小局模板，约两周可给朋友常用。",
      other: "先服务两个人的一次「{angle}」互动，不做重社区。",
    },
  },
];

function fill(pattern: string, angle: string): string {
  const short = angle.trim().slice(0, 18) || "你的主题";
  return pattern.replaceAll("{angle}", short).replaceAll("{focus}", short);
}

export function pickTemplateIntent(intents: IntentId[]): IntentId {
  const concrete = intents.filter((id) => id !== "other");
  const pool = concrete.length > 0 ? concrete : (["express"] as IntentId[]);
  return pool[Math.floor(Math.random() * pool.length)]!;
}

export function buildTemplateIdea(
  answers: QuizAnswers,
  intent: IntentId = pickTemplateIntent(answers.intents),
  angleIndex?: number,
): Idea {
  const skeleton =
    TEMPLATES.find((t) => t.intent === intent) ?? TEMPLATES[3]!;
  const focus = answers.focus.trim() || "个人主题";
  const angle = pickFocusAngle(focus, angleIndex);
  const time = answers.time || "other";
  const summaryPattern =
    skeleton.summaryByTime[time] ?? skeleton.summaryByTime.other;
  const help = answers.helpWith?.trim();
  let summary = fill(summaryPattern, angle);
  if (help) {
    summary = `${summary.replace(/。$/, "")}；可发挥你常被求助的点：${help.slice(0, 24)}。`;
  }

  return {
    id: `tpl-${skeleton.intent}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: fill(skeleton.titlePattern, angle),
    summary,
    source: "template",
    intentTag: skeleton.intent,
  };
}

/** 第一轮插入的兜底模板数量（其余由 LLM 补满） */
export function buildTemplateBatch(answers: QuizAnswers, count = 2): Idea[] {
  const concrete = answers.intents.filter((id) => id !== "other");
  const intents: IntentId[] =
    concrete.length > 0
      ? concrete.slice(0, count)
      : (["express", "solve"] as IntentId[]);

  while (intents.length < count) {
    intents.push(pickTemplateIntent(answers.intents));
  }

  return intents.slice(0, count).map((intent, i) => {
    return buildTemplateIdea(answers, intent, i);
  });
}
