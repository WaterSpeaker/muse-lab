import type { Idea, IntentId, QuizAnswers, TimeId } from "./types";

export type TemplateSkeleton = {
  intent: IntentId;
  titlePattern: string;
  /** 按时间难度给出不同描述切口 */
  summaryByTime: Record<TimeId, string>;
};

/** 5 个兜底模板，一对一绑定 Q3；描述按用户时间等级对齐 */
export const TEMPLATES: TemplateSkeleton[] = [
  {
    intent: "efficiency",
    titlePattern: "{focus} 速办台",
    summaryByTime: {
      night: "把「{focus}」里最高频的一步收成单页小工具：输入 → 一键出结果，今晚就能用。",
      weekend: "围绕「{focus}」做个人自动化小台：常用模板 + 本地历史，周末跑通主路径。",
      week: "做一个轻量「{focus}」效率站：模板、历史与简单导出，两周内可日常自用。",
      other: "按你的时间，把「{focus}」重复劳动压成一个够用的小自动化。",
    },
  },
  {
    intent: "solve",
    titlePattern: "{focus} 救急工具",
    summaryByTime: {
      night: "抓住「{focus}」里一个痛点：单页输入输出 Demo，今晚能演示给别人看。",
      weekend: "做一个别人也能用的「{focus}」小工具：示例数据 + 说明，周末可分享试用。",
      week: "打磨成可外发的「{focus}」实用工具站：多场景示例与清晰空态，约两周可交付。",
      other: "对准「{focus}」的真实卡点，做一把规模匹配你时间的轻量工具。",
    },
  },
  {
    intent: "experience",
    titlePattern: "{focus} 互动漫游",
    summaryByTime: {
      night: "用 3–5 个可点节点，把对「{focus}」的热情做成今晚可玩的互动小页。",
      weekend: "围绕「{focus}」做一段可逛的互动体验：分支选择 + 微交互，周末可重玩。",
      week: "做成可分享的「{focus}」完整体验：引导、节奏与彩蛋，约两周打磨到位。",
      other: "把「{focus}」做成匹配你时间的轻互动，而不是说明书。",
    },
  },
  {
    intent: "express",
    titlePattern: "{focus} 档案馆",
    summaryByTime: {
      night: "挑 3 条与「{focus}」相关的精选，做成今晚能逛的单页个人档案。",
      weekend: "搭一座「{focus}」表达小站：封面叙事 + 可追加条目，周末气质成型。",
      week: "做成可长期更新的「{focus}」个人站：关于页与分享入口，约两周可上线。",
      other: "用你对「{focus}」的关注，做一座规模合适的个人表达页。",
    },
  },
  {
    intent: "connect",
    titlePattern: "{focus} 双人小局",
    summaryByTime: {
      night: "围绕「{focus}」做一局双人小互动：链接/口令邀请，今晚能玩通一局。",
      weekend: "轻量连接玩法：双方各贡献一点「{focus}」内容并看到合集，周末可反复开局。",
      week: "固定「发起 → 回应 → 回顾」的「{focus}」小局模板，约两周可给朋友常用。",
      other: "先服务两个人的一次「{focus}」互动，不做重社区。",
    },
  },
];

function fill(pattern: string, focus: string): string {
  const short = focus.trim().slice(0, 18) || "你的主题";
  return pattern.replaceAll("{focus}", short);
}

export function pickTemplateIntent(intents: IntentId[]): IntentId {
  const concrete = intents.filter((id) => id !== "other");
  const pool = concrete.length > 0 ? concrete : (["express"] as IntentId[]);
  return pool[Math.floor(Math.random() * pool.length)]!;
}

export function buildTemplateIdea(
  answers: QuizAnswers,
  intent: IntentId = pickTemplateIntent(answers.intents),
): Idea {
  const skeleton =
    TEMPLATES.find((t) => t.intent === intent) ?? TEMPLATES[3]!;
  const focus = answers.focus.trim() || "个人主题";
  const time = answers.time || "other";
  const summaryPattern =
    skeleton.summaryByTime[time] ?? skeleton.summaryByTime.other;
  const help = answers.helpWith?.trim();
  let summary = fill(summaryPattern, focus);
  if (help) {
    summary = `${summary.replace(/。$/, "")}；可发挥你常被求助的点：${help.slice(0, 24)}。`;
  }

  return {
    id: `tpl-${skeleton.intent}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: fill(skeleton.titlePattern, focus),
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
    const idea = buildTemplateIdea(answers, intent);
    if (i > 0 && idea.title === intents[0]) {
      // no-op; ids already unique
    }
    return idea;
  });
}
