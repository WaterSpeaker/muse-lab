import type {
  IntentId,
  MotivationId,
  QuizAnswers,
  SkillId,
  TimeId,
} from "./types";

export type Option<T extends string> = {
  id: T;
  label: string;
  allowsOther?: boolean;
};

export const MOTIVATION_OPTIONS: Option<MotivationId>[] = [
  { id: "learn", label: "学习 AI 和编程" },
  { id: "real_product", label: "做一个真正有用的产品" },
  { id: "fun_work", label: "创造一个有趣的作品" },
  { id: "other", label: "其他", allowsOther: true },
];

export const SKILL_OPTIONS: Option<SkillId>[] = [
  { id: "chat_only", label: "没写过代码，只会跟 AI 聊天" },
  { id: "demo", label: "跑通过 demo" },
  { id: "shipped", label: "独立 vibe 过完整的产品" },
  { id: "other", label: "其他", allowsOther: true },
];

export const INTENT_OPTIONS: Option<IntentId>[] = [
  { id: "efficiency", label: "A. 提高效率（自动化重复工作）" },
  { id: "solve", label: "B. 解决问题（实用工具）" },
  { id: "experience", label: "C. 创造一种新体验（游戏 / 艺术 / 互动）" },
  { id: "express", label: "D. 记录和表达人生（个人站 / 数字档案 / 故事）" },
  { id: "connect", label: "E. 连接人与人（社区 / 社交 / 分享）" },
  { id: "other", label: "其他", allowsOther: true },
];

export const TIME_OPTIONS: Option<TimeId>[] = [
  { id: "night", label: "一个晚上" },
  { id: "weekend", label: "一个周末" },
  { id: "week", label: "两周左右" },
  { id: "other", label: "其他", allowsOther: true },
];

export const TIME_SCOPE: Record<TimeId, string> = {
  night: "一晚上能做完，必须有可演示结果",
  weekend: "一个周末能做完，主路径跑通即可",
  week: "大约两周能做完，可以稍完整但仍保持轻量",
  other: "规模对齐用户自述的时间，宁小勿大",
};

export const EMPTY_ANSWERS: QuizAnswers = {
  motivations: [],
  skill: "" as SkillId,
  intents: [],
  time: "" as TimeId,
  focus: "",
  helpWith: "",
};

export function toggleMulti<T extends string>(
  current: T[],
  id: T,
  max: number,
): T[] {
  if (current.includes(id)) {
    return current.filter((item) => item !== id);
  }
  if (current.length >= max) {
    return [...current.slice(1), id];
  }
  return [...current, id];
}

export function validateAnswers(answers: QuizAnswers): string | null {
  if (answers.motivations.length === 0 || answers.motivations.length > 2) {
    return "请选择 1–2 个动机";
  }
  if (answers.motivations.includes("other") && !answers.motivationOther?.trim()) {
    return "请补充你的动机";
  }
  if (!answers.skill) {
    return "请选择你的 Vibe Coding 基础";
  }
  if (answers.skill === "other" && !answers.skillOther?.trim()) {
    return "请补充你的基础情况";
  }
  if (answers.intents.length === 0 || answers.intents.length > 2) {
    return "请选择 1–2 个想改变的方向";
  }
  if (answers.intents.includes("other") && !answers.intentOther?.trim()) {
    return "请补充你想改变的方向";
  }
  if (!answers.time) {
    return "请选择愿意投入的时间";
  }
  if (answers.time === "other" && !answers.timeOther?.trim()) {
    return "请补充你的时间安排";
  }
  if (!answers.focus.trim()) {
    return "请填写你最近反复关注的事情";
  }
  return null;
}

export function timeLabel(answers: QuizAnswers): string {
  if (answers.time === "other" && answers.timeOther?.trim()) {
    return answers.timeOther.trim();
  }
  return TIME_OPTIONS.find((o) => o.id === answers.time)?.label ?? "你选的时间";
}

export function answersToPromptContext(answers: QuizAnswers): string {
  const motivationLabels = answers.motivations
    .map((id) => {
      const label = MOTIVATION_OPTIONS.find((o) => o.id === id)?.label ?? id;
      return id === "other" && answers.motivationOther
        ? `${label}：${answers.motivationOther}`
        : label;
    })
    .join("；");

  const skillLabel =
    answers.skill === "other" && answers.skillOther
      ? `其他：${answers.skillOther}`
      : (SKILL_OPTIONS.find((o) => o.id === answers.skill)?.label ?? answers.skill);

  const intentLabels = answers.intents
    .map((id) => {
      const label = INTENT_OPTIONS.find((o) => o.id === id)?.label ?? id;
      return id === "other" && answers.intentOther
        ? `${label}：${answers.intentOther}`
        : label;
    })
    .join("；");

  const timeText = timeLabel(answers);
  const scope = TIME_SCOPE[answers.time] ?? TIME_SCOPE.other;

  return [
    `动机：${motivationLabels}`,
    `Vibe Coding 基础：${skillLabel}`,
    `想改变的方向：${intentLabels}`,
    `难度/时间等级：${timeText}`,
    `规模约束：${scope}`,
    `最近一年反复关注：${answers.focus.trim()}`,
    answers.helpWith?.trim()
      ? `别人常找你帮忙的事：${answers.helpWith.trim()}`
      : "别人常找你帮忙的事：未填写",
  ].join("\n");
}
