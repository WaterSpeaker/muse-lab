import { TIME_OPTIONS, timeLabel } from "./quiz";
import {
  POLISH_BUDGET_DIRECT,
  POLISH_BUDGET_FROM_PATH1,
  POLISH_DIMENSIONS,
  type Idea,
  type PolishCoverage,
  type PolishDimensionId,
  type PolishNextRequest,
  type PolishNextResponse,
  type PolishQA,
  type PolishQuestion,
  type PolishSource,
  type QuizAnswers,
  type TimeId,
} from "./types";

export const POLISH_DIMENSION_META: Record<
  PolishDimensionId,
  { label: string; hint: string }
> = {
  idea: {
    label: "一句话想法",
    hint: "用一句话说清要做什么",
  },
  who_when: {
    label: "给谁用 / 什么场景",
    hint: "谁、在什么时刻打开它",
  },
  success: {
    label: "做成什么样算成功",
    hint: "可演示的成功标准",
  },
  out_of_scope: {
    label: "明确不做（非目标）",
    hint: "主动砍掉容易膨胀的部分",
  },
  time: {
    label: "时间体量",
    hint: "一晚上 / 一个周末 / 两周左右",
  },
  tech: {
    label: "技术 / 交付约束",
    hint: "栈、存储、能不能静态部署",
  },
};

export function polishBudget(source: PolishSource): number {
  return source === "from_path1"
    ? POLISH_BUDGET_FROM_PATH1
    : POLISH_BUDGET_DIRECT;
}

export function uncoveredDimensions(
  coverage: PolishCoverage,
): PolishDimensionId[] {
  return POLISH_DIMENSIONS.filter((id) => !coverage[id]?.trim());
}

export function allDimensionsCovered(coverage: PolishCoverage): boolean {
  return uncoveredDimensions(coverage).length === 0;
}

/** 把历史作答合并进 coverage，避免只存在于 history 时被重复提问 */
export function mergeHistoryIntoCoverage(
  coverage: PolishCoverage,
  history: PolishQA[],
): PolishCoverage {
  const next: PolishCoverage = { ...coverage };
  for (const h of history) {
    const text = h.answer.trim();
    if (!text) continue;
    if (!next[h.dimension]?.trim()) {
      next[h.dimension] = text;
    }
  }
  return next;
}

function polishContextBlob(
  coverage: PolishCoverage,
  history: PolishQA[],
  idea?: Pick<Idea, "title" | "summary">,
): string {
  return [
    idea?.title,
    idea?.summary,
    coverage.idea,
    coverage.who_when,
    coverage.tech,
    coverage.time,
    coverage.success,
    coverage.out_of_scope,
    ...history.map((h) => h.answer),
  ]
    .filter(Boolean)
    .join("\n");
}

/** 技能 → 技术约束（与 Path1 种子一致） */
export function techFromSkill(answers?: QuizAnswers): string | null {
  if (!answers?.skill) return null;
  if (answers.skill === "chat_only") {
    return "尽量无代码感：单页 + AI 辅助写前端，本地存储，静态部署；不做登录与重后端";
  }
  if (answers.skill === "demo") {
    return "单页前端 + localStorage，可静态部署；能免后端则免";
  }
  if (answers.skill === "shipped") {
    return "轻量单页优先；必要时极简后端，仍避免鉴权/重数据库";
  }
  if (answers.skill === "other" && answers.skillOther?.trim()) {
    return `对齐基础：${answers.skillOther.trim()}；优先单页 + 本地存储`;
  }
  return null;
}

/**
 * 从选题推断「一句话想法」。
 * 仅在有 title/summary 时返回；否则 null。
 */
export function inferIdea(
  coverage: PolishCoverage,
  idea?: Pick<Idea, "title" | "summary">,
): string | null {
  if (coverage.idea?.trim()) return coverage.idea.trim();
  if (!idea) return null;
  const title = idea.title?.trim() || "";
  const summary = idea.summary?.trim() || "";
  if (!title && !summary) return null;
  if (title && summary) return `${title}：${summary}`;
  return title || summary;
}

/**
 * 从问卷时间体量推断「时间体量」。
 */
export function inferTime(
  coverage: PolishCoverage,
  answers?: QuizAnswers,
): string | null {
  if (coverage.time?.trim()) return coverage.time.trim();
  if (!answers?.time) return null;
  return timeLabel(answers);
}

/**
 * 从技能画像推断「技术 / 交付约束」。
 */
export function inferTech(
  coverage: PolishCoverage,
  answers?: QuizAnswers,
): string | null {
  if (coverage.tech?.trim()) return coverage.tech.trim();
  return techFromSkill(answers);
}

/**
 * 从问卷 helpWith / 强受众信号推断「给谁用 / 什么场景」。
 * 仅高置信；弱信号返回 null。
 */
export function inferWhoWhen(
  coverage: PolishCoverage,
  history: PolishQA[],
  answers?: QuizAnswers,
  idea?: Pick<Idea, "title" | "summary">,
): string | null {
  if (coverage.who_when?.trim()) return coverage.who_when.trim();

  const help = answers?.helpWith?.trim();
  if (help) {
    return `围绕「${help}」这类事；第一用户是自己或常找你帮忙的人，需要时打开。`;
  }

  const blob = polishContextBlob(coverage, history, idea);
  const ideaBlob = [idea?.title, idea?.summary, coverage.idea]
    .filter(Boolean)
    .join("\n");
  const intents = answers?.intents ?? [];
  const focus = answers?.focus?.trim();

  // 想法原文已写清「给谁用 / 什么场景」
  const explicitWho = ideaBlob.match(
    /(?:主要)?给([^，。；;\n]{1,16})用[^，。；;\n]{0,24}|面向([^，。；;\n]{1,16})[^，。；;\n]{0,20}|第一用户[是为]([^，。；;\n]{1,20})|写给([^，。；;\n]{1,16})/,
  );
  if (explicitWho?.[0]) {
    const line = explicitWho[0].trim();
    if (/打开|场景|时/.test(ideaBlob)) {
      const moment = ideaBlob.match(
        /(?:在|当)([^，。；;\n]{2,20})(?:时|时候)?打开/,
      );
      if (moment) {
        return `${line}；${moment[0].trim()}。`.replace(/。。$/, "。");
      }
    }
    return `${line}；需要时打开。`;
  }

  if (
    /主要给自己|写给自己|仅自己用|自己用|个人用|私密|单机|不涉及他人|个人工具|写给自己看/.test(
      blob,
    )
  ) {
    return "主要给自己用；想理清或演示时打开。";
  }

  // connect + 分享/好友信号 → 近圈分享受众
  const connectHeavy =
    intents.includes("connect") || /社交|社区|分享|好友|连接/.test(ideaBlob);
  if (
    connectHeavy &&
    /分享|好友|朋友|同事|发给|转给|一起用/.test(blob)
  ) {
    return "给身边朋友或同事用；想分享或一起看结果时打开。";
  }

  if (
    /给(?:身边)?朋友|给同事|朋友\/同事|身边朋友/.test(blob) ||
    (/朋友|同事/.test(blob) && /打开|场景|用/.test(blob))
  ) {
    return "给身边朋友或同事用，解决一个具体痛点时打开。";
  }

  // 效率/解决问题 + focus 已像「帮谁/痛点」表述 → 自己或常找你帮忙的人
  const toolish =
    intents.some((i) => i === "efficiency" || i === "solve") ||
    /工具|效率|自动化|清单|记录|解决/.test(ideaBlob);
  if (
    toolish &&
    focus &&
    focus.length >= 4 &&
    /帮|解决|痛点|重复|每次|效率|自动化|整理|提醒|同事|朋友/.test(focus)
  ) {
    const clip = focus.length > 36 ? `${focus.slice(0, 35)}…` : focus;
    return `自己或常找你帮忙的人，遇到「${clip}」这类事时打开。`;
  }

  // 表达/个人档案类 + 明显个人向
  if (
    intents.includes("express") &&
    /日记|档案|个人站|博客|回忆|手账|笔记/.test(blob)
  ) {
    return "主要给自己用；想记录或回顾时打开。";
  }

  return null;
}

/**
 * 从时间体量 / 明确成功句推断「做成什么样算成功」。
 * 仅高置信；弱信号返回 null。
 */
export function inferSuccess(
  coverage: PolishCoverage,
  history: PolishQA[],
  answers?: QuizAnswers,
  idea?: Pick<Idea, "title" | "summary">,
): string | null {
  if (coverage.success?.trim()) return coverage.success.trim();

  const historyHit = history
    .map((h) => h.answer.trim())
    .find((a) => /做成.+算成功|验收标准|可演示|主路径跑通/.test(a));
  if (historyHit) {
    return historyHit.length > 80 ? historyHit.slice(0, 79) + "…" : historyHit;
  }

  const blob = polishContextBlob(coverage, history, idea);
  const explicit = blob.match(
    /(?:做成.+?算成功|验收标准[：:]\s*)([^。\n；;]{4,50})/,
  );
  if (explicit?.[0]) {
    const line = explicit[0].trim();
    return line.length > 80 ? line.slice(0, 79) + "…" : line;
  }

  // 时间体量 SCOPE 已隐含可演示 / 主路径验收时，可预填
  if (answers?.time === "night") {
    return "一晚上内主路径可演示，30 秒能讲明白这是什么。";
  }
  if (answers?.time === "weekend") {
    return "一个周末内主路径跑通一次，能演示核心流程。";
  }
  if (answers?.time === "week") {
    return "约两周内主路径完整可演示，核心流程可反复跑通。";
  }

  return null;
}

/**
 * 从已有覆盖 / 历史 / 问卷推断「明确不做」。
 * 仅在信号足够强时返回具体句子；否则 null（仍需提问）。
 */
export function inferOutOfScope(
  coverage: PolishCoverage,
  history: PolishQA[],
  answers?: QuizAnswers,
  idea?: Pick<Idea, "title" | "summary">,
): string | null {
  if (coverage.out_of_scope?.trim()) {
    return coverage.out_of_scope.trim();
  }

  const historyCuts = history
    .map((h) => h.answer.trim())
    .filter((a) => /不做|非目标|砍掉|不涉及|排除/.test(a));
  if (historyCuts.length) {
    const hit = historyCuts.find((a) => /不做/.test(a)) || historyCuts[0]!;
    return hit.length > 80 ? hit.slice(0, 79) + "…" : hit;
  }

  const blob = polishContextBlob(coverage, history, idea);
  const tech = coverage.tech?.trim() || "";
  const who = coverage.who_when?.trim() || "";

  const techCutsAuth =
    /不做登录|无鉴权|免鉴权|避免鉴权|不做账号|无账号/.test(tech) ||
    /不做登录|无鉴权|免鉴权|避免鉴权/.test(blob);
  const techLocal =
    /本地存储|localStorage|静态部署|免后端|无后端|单页/.test(tech) ||
    /本地|静态|免后端/.test(blob);
  const solo =
    /自己|私密|单机|仅自己|个人用|不涉及他人|写给自己|主要给自己/.test(
      who || blob,
    );
  const skillCuts =
    answers?.skill === "chat_only" || answers?.skill === "demo";

  // 高置信：技术句已明确砍登录 / 鉴权
  if (techCutsAuth) {
    if (solo) {
      return "不做账号登录、云同步、多人协作与公开分发；只服务个人本地场景。";
    }
    return "不做账号登录、云同步与重后端；优先本地存储与静态部署。";
  }

  // 高置信：chat_only / demo 已种子轻量技术 → 非目标可直接写死
  if (skillCuts && (techLocal || Boolean(tech))) {
    if (solo) {
      return "不做账号登录、云同步、多人协作与公开分发；保持单页本地可演示。";
    }
    return "不做账号登录、云同步与重后端；优先单页 + 本地存储 + 静态部署。";
  }

  // 高置信：solo 场景 + 本地/轻量技术
  if (solo && (techLocal || tech)) {
    return "不做多人协作、公开分发、账号体系与社交功能；只给自己或极近圈使用。";
  }

  // 中高：solo alone（who_when 已答）也够砍社交/协作
  if (solo && who) {
    return "不做多人协作、公开分发与社交功能；聚焦个人使用场景。";
  }

  // 想法原文已写非目标
  const ideaCut = blob.match(
    /(?:不做|非目标|明确不做)[：:：]?\s*([^。\n；;]{4,40})/,
  );
  if (ideaCut?.[0]) {
    const line = ideaCut[0].trim();
    return /不做|非目标/.test(line) ? line : `不做${ideaCut[1]!.trim()}`;
  }

  return null;
}

function inferDimension(
  id: PolishDimensionId,
  coverage: PolishCoverage,
  history: PolishQA[],
  answers?: QuizAnswers,
  idea?: Pick<Idea, "title" | "summary">,
): string | null {
  switch (id) {
    case "idea":
      return inferIdea(coverage, idea);
    case "time":
      return inferTime(coverage, answers);
    case "tech":
      return inferTech(coverage, answers);
    case "who_when":
      return inferWhoWhen(coverage, history, answers, idea);
    case "success":
      return inferSuccess(coverage, history, answers, idea);
    case "out_of_scope":
      return inferOutOfScope(coverage, history, answers, idea);
  }
}

/**
 * 出题前全局闸门：对所有未覆盖维做高置信推断并预填（不占提问配额）。
 * 顺序固定，使 out_of_scope 能吃到刚填的 tech / who_when；最多两轮至稳定。
 */
export function applyPreQuestionInference(
  coverage: PolishCoverage,
  history: PolishQA[],
  answers?: QuizAnswers,
  idea?: Pick<Idea, "title" | "summary">,
): PolishCoverage {
  let next: PolishCoverage = { ...coverage };
  // idea/time/tech/who_when 先于 out_of_scope，便于连锁推断
  const order: PolishDimensionId[] = [
    "idea",
    "time",
    "tech",
    "who_when",
    "success",
    "out_of_scope",
  ];

  for (let pass = 0; pass < 2; pass++) {
    let changed = false;
    for (const id of order) {
      if (next[id]?.trim()) continue;
      const inferred = inferDimension(id, next, history, answers, idea);
      if (inferred?.trim()) {
        next = { ...next, [id]: inferred.trim() };
        changed = true;
      }
    }
    if (!changed) break;
  }

  return next;
}

/**
 * @deprecated 请用 applyPreQuestionInference；保留作兼容，行为等同全局闸门。
 */
export function applyOutOfScopeInference(
  coverage: PolishCoverage,
  history: PolishQA[],
  answers?: QuizAnswers,
  idea?: Pick<Idea, "title" | "summary">,
): PolishCoverage {
  return applyPreQuestionInference(coverage, history, answers, idea);
}

/** Path 1 → Path 2：根据选题 + 问卷预填已覆盖维（跳过且不占配额） */
export function seedCoverageFromPath1(
  idea: Pick<Idea, "title" | "summary">,
  answers: QuizAnswers,
): PolishCoverage {
  return applyPreQuestionInference({}, [], answers, idea);
}

/**
 * 再打磨用种子：只保留问卷可直接确定的 idea / time / tech，
 * 不预填 who_when / success / out_of_scope，保证还能进入阶段二追问。
 */
export function seedCoverageForRepollish(
  idea: Pick<Idea, "title" | "summary">,
  answers: QuizAnswers,
): PolishCoverage {
  const coverage: PolishCoverage = {
    idea: idea.summary.trim()
      ? `${idea.title}：${idea.summary}`
      : idea.title,
    time: timeLabel(answers),
  };
  const tech = techFromSkill(answers);
  if (tech) coverage.tech = tech;
  return coverage;
}

/** 再打磨时去掉「用户没答过」的预填维，只保留历史里确认过的 + 可选保留维 */
export function peelUnansweredCoverage(
  coverage: PolishCoverage,
  history: PolishQA[],
  keep: PolishDimensionId[] = ["idea", "time", "tech"],
): PolishCoverage {
  const answered = new Set(
    history.filter((h) => h.answer.trim()).map((h) => h.dimension),
  );
  const next: PolishCoverage = {};
  for (const id of POLISH_DIMENSIONS) {
    const value = coverage[id]?.trim();
    if (!value) continue;
    if (answered.has(id) || keep.includes(id)) {
      next[id] = value;
    }
  }
  return next;
}

/** 直接进 Path 2：用户已描述想法时预填 idea 维 */
export function seedCoverageFromIdea(
  ideaText: string,
): { idea: Pick<Idea, "title" | "summary">; coverage: PolishCoverage } {
  const text = ideaText.trim();
  const firstLine = text.split(/\n/)[0]?.trim() || text;
  // 标题尽量保留完整；仅超长时截断，全文进 summary
  const titleMax = 64;
  const title =
    firstLine.length > titleMax
      ? `${firstLine.slice(0, titleMax - 1)}…`
      : firstLine;
  // summary：多行用全文；单行被截断时用完整首行；短句与 title 对齐，避免空 summary 导致接口 400
  let summary = "";
  if (text.length > firstLine.length) {
    summary = text;
  } else if (firstLine.length > titleMax) {
    summary = firstLine;
  } else {
    summary = firstLine;
  }
  const idea = { title, summary };
  const coverage = applyPreQuestionInference(
    { idea: text },
    [],
    undefined,
    idea,
  );
  return { idea, coverage };
}

/** 打磨页副标题：优先展示更完整的想法文案 */
export function polishIdeaLabel(
  idea: Pick<Idea, "title" | "summary">,
): string {
  const title = idea.title?.trim() || "";
  const summary = idea.summary?.trim() || "";
  if (!title) return summary;
  if (!summary) return title;
  // 标题被截断时用完整 summary（或 summary 首行）
  if (/…$|\.\.\.$/.test(title)) {
    return summary.split(/\n/)[0]?.trim() || summary;
  }
  return title;
}

export function remainingQuestions(
  source: PolishSource,
  askedCount: number,
): number {
  return Math.max(0, polishBudget(source) - askedCount);
}

/** 从打磨答案推断 Brief 用的部分画像（direct Path 2 无问卷时） */
export function inferAnswersFromPolish(
  coverage: PolishCoverage,
  history: PolishQA[],
  base?: QuizAnswers,
): QuizAnswers {
  const timeAnswer =
    coverage.time?.trim() ||
    history.find((h) => h.dimension === "time")?.answer.trim() ||
    "";

  let time: TimeId = base?.time || "weekend";
  let timeOther = base?.timeOther;
  if (/一晚|晚上|night/i.test(timeAnswer)) {
    time = "night";
  } else if (/周末|weekend/i.test(timeAnswer)) {
    time = "weekend";
  } else if (/两周|一周|week/i.test(timeAnswer)) {
    time = "week";
  } else if (timeAnswer) {
    time = "other";
    timeOther = timeAnswer;
  }

  const focus =
    coverage.idea?.trim() ||
    history.find((h) => h.dimension === "idea")?.answer.trim() ||
    base?.focus ||
    "用户自述的想法";

  return {
    motivations: base?.motivations?.length
      ? base.motivations
      : ["real_product"],
    motivationOther: base?.motivationOther,
    skill: base?.skill || "demo",
    skillOther: base?.skillOther,
    intents: base?.intents?.length ? base.intents : ["solve"],
    intentOther: base?.intentOther,
    time,
    timeOther,
    focus,
    helpWith:
      base?.helpWith ||
      coverage.who_when ||
      history.find((h) => h.dimension === "who_when")?.answer,
  };
}

export function formatPolishContext(
  coverage: PolishCoverage,
  history: PolishQA[],
): string {
  const lines: string[] = [];
  for (const id of POLISH_DIMENSIONS) {
    const meta = POLISH_DIMENSION_META[id];
    const covered = coverage[id]?.trim();
    if (covered) {
      lines.push(`${meta.label}：${covered}`);
      continue;
    }
    const fromHistory = history
      .filter((h) => h.dimension === id)
      .map((h) => h.answer.trim())
      .filter(Boolean);
    if (fromHistory.length) {
      lines.push(`${meta.label}：${fromHistory.join("；")}`);
    } else {
      lines.push(`${meta.label}：尚未明确`);
    }
  }
  return lines.join("\n");
}

/** 按想法 + 问卷画像生成差异化的「给谁用 / 什么场景」选项（避免固定自己/朋友/陌生人三件套） */
function mockWhoWhenQuestion(
  idea: Pick<Idea, "title" | "summary">,
  coverage: PolishCoverage,
  history: PolishQA[],
  answers?: QuizAnswers,
): PolishQuestion {
  const title = idea.title || "这个想法";
  const blob = [
    idea.title,
    idea.summary,
    coverage.idea,
    coverage.tech,
    coverage.time,
    coverage.success,
    coverage.out_of_scope,
    ...history.map((h) => h.answer),
  ]
    .filter(Boolean)
    .join("\n");

  const isNight =
    answers?.time === "night" || /一晚|晚上|night/i.test(coverage.time || "");
  const wantsConnect =
    answers?.intents?.includes("connect") ||
    /社交|社区|分享|好友|连接/.test(blob);
  const isTool =
    answers?.intents?.some((i) => i === "efficiency" || i === "solve") ||
    /工具|效率|自动化|清单|记录/.test(blob);
  const isExperience =
    answers?.intents?.includes("experience") ||
    /游戏|体验|互动|艺术/.test(blob);
  const isExpress =
    answers?.intents?.includes("express") ||
    /日记|档案|个人站|博客|回忆|手账|笔记/.test(blob);
  const help = answers?.helpWith?.trim();
  const focus = answers?.focus?.trim();
  const soloSignal = /自己|私密|单机|仅自己|个人|不涉及他人|写给自己/.test(
    blob,
  );

  type Opt = { id: string; label: string; full: string };
  const picks: Opt[] = [];

  // A：默认最近用户（vibe coding 时间体量优先），除非 connect 很重
  if (help) {
    const clip = help.length > 28 ? `${help.slice(0, 27)}…` : help;
    picks.push({
      id: "A",
      label: `自己或常找你帮忙的人，遇到「${clip}」时打开「${title}」`,
      full: `围绕「${clip}」；第一用户是自己或常找你帮忙的人，需要时打开「${title}」。`,
    });
  } else if (wantsConnect && !soloSignal) {
    picks.push({
      id: "A",
      label: `给身边朋友/同事用「${title}」，想分享或一起看结果时打开`,
      full: `给身边朋友或同事用「${title}」；想分享或一起看结果时打开。`,
    });
  } else if (isExpress) {
    picks.push({
      id: "A",
      label: `主要给自己用「${title}」，想记录或回顾时打开`,
      full: `主要给自己用「${title}」；想记录或回顾时打开。`,
    });
  } else if (isExperience) {
    picks.push({
      id: "A",
      label: `先给自己玩「${title}」，想换口气或演示时打开`,
      full: `先给自己玩「${title}」；想换口气或演示主路径时打开。`,
    });
  } else if (isTool) {
    const hook = focus
      ? focus.length > 24
        ? `${focus.slice(0, 23)}…`
        : focus
      : title;
    picks.push({
      id: "A",
      label: `自己先用「${title}」，碰到「${hook}」这类事时打开`,
      full: `自己或常找你帮忙的人，遇到「${hook}」这类事时打开「${title}」。`,
    });
  } else {
    picks.push({
      id: "A",
      label: `主要给自己用「${title}」，想理清或演示时打开`,
      full: `主要给自己用「${title}」；想理清或演示时打开。`,
    });
  }

  // B：近圈 / 对照受众
  if (wantsConnect && picks[0] && /自己/.test(picks[0].label)) {
    picks.push({
      id: "B",
      label: `给身边朋友试用「${title}」，解决一个具体痛点时打开`,
      full: `给身边朋友或同事试用「${title}」，解决一个具体痛点时打开。`,
    });
  } else if (!wantsConnect) {
    picks.push({
      id: "B",
      label: `给身边朋友/同事用「${title}」，解决一个具体痛点`,
      full: `给身边朋友或同事用「${title}」，解决一个具体痛点时打开。`,
    });
  } else {
    picks.push({
      id: "B",
      label: `先自己跑通「${title}」，再发给 1–2 个熟人试`,
      full: `先自己跑通「${title}」主路径，再发给 1–2 个熟人试用并收集反馈。`,
    });
  }

  // C：公开分发（一晚上体量默认劝退）
  if (isNight) {
    picks.push({
      id: "C",
      label: "面向不特定陌生人公开分发（一晚上体量通常撑不住）",
      full: "面向不特定陌生人公开分发（风险：增长、鉴权与反馈成本易撑破一晚上体量）。",
    });
  } else if (wantsConnect) {
    picks.push({
      id: "C",
      label: `面向不特定陌生人公开分发「${title}」`,
      full: `面向不特定陌生人公开分发「${title}」（需接受增长与轻运营成本）。`,
    });
  } else {
    picks.push({
      id: "C",
      label: `面向不特定陌生人，公开分发「${title}」`,
      full: `面向不特定陌生人公开分发「${title}」（第一版通常过重）。`,
    });
  }

  // D：体验/工具可再补一条更贴场景的打开时机
  if (isExperience && picks.length < 4) {
    picks.push({
      id: "D",
      label: `和朋友当面一起玩「${title}」时打开`,
      full: `和身边朋友当面一起体验「${title}」时打开；不做公开社区。`,
    });
  } else if (isTool && help && picks.length < 4) {
    picks.push({
      id: "D",
      label: "只给自己用，不打算给别人看",
      full: `「${title}」只给自己用；理清或加快某件具体事时打开，不涉及他人。`,
    });
  }

  const options = picks.slice(0, 4).map(({ id, label }) => ({ id, label }));
  const recommended = picks[0]!.full;
  const why = isNight
    ? "一晚上体量优先最近用户；公开分发会拖进增长与鉴权。"
    : wantsConnect && !soloSignal
      ? "连接向想法也先钉死近圈分享场景，避免一上来做陌生人平台。"
      : help
        ? "问卷已有「想帮谁」信号，受众与打开时机可直接锚定。"
        : "第一版用户离你最近，反馈快；选项已挂上当前想法，避免空泛的自己/朋友/陌生人。";

  return {
    dimension: "who_when",
    title: "给谁用 / 什么场景",
    intro: `明确「${title}」的第一用户和打开时机，避免做成「谁都能用」的空壳。`,
    options,
    recommendId: "A",
    recommendWhy: why,
    recommended,
  };
}

/** 按想法 + 已有覆盖生成差异化的「明确不做」选项（避免万能登录/同步/协作三件套） */
function mockOutOfScopeQuestion(
  idea: Pick<Idea, "title" | "summary">,
  coverage: PolishCoverage,
  history: PolishQA[],
  answers?: QuizAnswers,
): PolishQuestion {
  const title = idea.title || "这个想法";
  const blob = [
    idea.title,
    idea.summary,
    coverage.idea,
    coverage.who_when,
    coverage.tech,
    coverage.time,
    coverage.success,
    ...history.map((h) => h.answer),
  ]
    .filter(Boolean)
    .join("\n");

  const isNight =
    answers?.time === "night" || /一晚|晚上|night/i.test(coverage.time || "");
  const isSolo = /自己|私密|单机|仅自己|个人|不涉及他人/.test(
    coverage.who_when || blob,
  );
  const wantsConnect =
    answers?.intents?.includes("connect") ||
    /社交|社区|分享|好友|连接/.test(blob);
  const isTool =
    answers?.intents?.some((i) => i === "efficiency" || i === "solve") ||
    /工具|效率|自动化|清单|记录/.test(blob);
  const isExperience =
    answers?.intents?.includes("experience") ||
    /游戏|体验|互动|艺术/.test(blob);
  const techLocal = /本地|静态|localStorage|免后端|单页/.test(
    coverage.tech || "",
  );

  type Opt = { id: string; label: string; full: string };
  const picks: Opt[] = [];

  if (isSolo) {
    picks.push({
      id: "A",
      label: `「${title}」不做多人协作、公开分发与账号体系`,
      full: `「${title}」不做多人协作、公开分发与账号体系；只服务个人场景。`,
    });
  } else if (wantsConnect) {
    picks.push({
      id: "A",
      label: "可轻分享，但不做登录、关注流、私信与推荐",
      full: "第一版可轻量分享链接，但不做账号登录、关注流、私信与推荐算法。",
    });
  } else if (isTool) {
    picks.push({
      id: "A",
      label: `「${title}」不做社交、增长漏斗与复杂权限`,
      full: `「${title}」不做社交动态、增长漏斗、复杂权限与通知系统。`,
    });
  } else if (isExperience) {
    picks.push({
      id: "A",
      label: "不做排行榜、成就体系、联机对战与账号",
      full: "不做排行榜、成就体系、联机对战与账号登录；先保证单人主路径好玩。",
    });
  } else {
    picks.push({
      id: "A",
      label: `围绕「${title}」砍掉登录、云同步与协作`,
      full: `围绕「${title}」不做账号登录、云同步与多人协作。`,
    });
  }

  if (isNight) {
    picks.push({
      id: "B",
      label: "一晚上体量：再砍算法、推送、后台任务",
      full: "一晚上体量下，再砍推荐算法、推送通知与任何后台定时任务。",
    });
  } else if (techLocal) {
    picks.push({
      id: "B",
      label: "已定本地/静态：再砍云端同步与多端一致",
      full: "技术已偏本地/静态，再明确不做云端同步、多端实时一致与付费墙。",
    });
  } else if (wantsConnect) {
    picks.push({
      id: "B",
      label: "不做实时聊天房间与内容审核后台",
      full: "不做实时聊天房间、内容审核后台与运营看板。",
    });
  } else {
    picks.push({
      id: "B",
      label: "不做推荐算法、复杂权限、通知系统",
      full: "不做推荐算法、复杂权限模型与通知系统。",
    });
  }

  // 第三条：对照想法再砍一个「容易膨胀」的方向
  if (/AI|模型|生成|聊天/.test(blob)) {
    picks.push({
      id: "C",
      label: "不做多模型切换、提示词市场与用量计费",
      full: "不做多模型切换、提示词市场、用量计费与对话历史云端归档。",
    });
  } else if (/数据|图表|看板|分析/.test(blob)) {
    picks.push({
      id: "C",
      label: "不做自定义报表引擎与团队权限",
      full: "不做自定义报表引擎、团队权限与数据仓库接入。",
    });
  } else {
    picks.push({
      id: "C",
      label: "几乎什么都想做，先不砍",
      full: "暂不主动砍范围（风险：容易超出可用时间）。",
    });
  }

  // 若 C 已是「先不砍」，可再加一条更贴想法的备选；否则补一个「先不砍」
  if (!picks.some((p) => /先不砍/.test(p.label))) {
    picks.push({
      id: "D",
      label: "几乎什么都想做，先不砍",
      full: "暂不主动砍范围（风险：容易超出可用时间）。",
    });
  }

  const options = picks.slice(0, 4).map(({ id, label }) => ({ id, label }));
  const recommended = picks[0]!.full;
  const why = isNight
    ? "可用时间很紧，先砍最吃工期的账号/协作/云能力。"
    : wantsConnect
      ? "连接向想法最容易滑向完整社交产品；先保住轻分享、砍掉平台负担。"
      : isSolo
        ? "个人场景下公开分发与协作是噪音，不是主路径。"
        : "选项锚定当前想法与已有约束；万能登录三件套往往不够具体。";

  return {
    dimension: "out_of_scope",
    title: "明确不做（非目标）",
    intro: `围绕「${title}」主动砍掉容易膨胀的部分，控制项目时间。`,
    options,
    recommendId: "A",
    recommendWhy: why,
    recommended,
  };
}

function mockQuestionFor(
  dimension: PolishDimensionId,
  idea: Pick<Idea, "title" | "summary">,
  coverage: PolishCoverage = {},
  history: PolishQA[] = [],
  answers?: QuizAnswers,
): PolishQuestion {
  const title = idea.title || "这个想法";
  switch (dimension) {
    case "idea":
      return {
        dimension,
        title: "一句话想法",
        intro: "先把要做什么说死，后面的场景和体量才站得住。",
        options: [
          {
            id: "A",
            label: `做「${title}」的可演示主路径，当晚能讲清楚`,
          },
          {
            id: "B",
            label: `做成完整产品雏形，含次要流程和打磨`,
          },
          {
            id: "C",
            label: `先做探索性原型，不承诺可演示结果`,
          },
        ],
        recommendId: "A",
        recommendWhy: "对齐 vibe coding 的时间体量；B 容易膨胀，C 难验收。",
        recommended: `${title}——做成一个当晚能演示的主路径。`,
      };
    case "who_when":
      return mockWhoWhenQuestion(idea, coverage, history, answers);
    case "success":
      return {
        dimension,
        title: "做成什么样算成功",
        intro: "要有可演示的验收标准，避免「感觉不错但说不清」。",
        options: [
          {
            id: "A",
            label: "主路径跑通一次，30 秒能讲明白这是什么",
          },
          {
            id: "B",
            label: "核心数据本地可存，刷新后还在",
          },
          {
            id: "C",
            label: "能发给朋友试用并收到一句有效反馈",
          },
        ],
        recommendId: "A",
        recommendWhy: "体量可控、当晚可验收；B/C 可作加分，不作硬门槛。",
        recommended:
          "主路径跑通一次，刷新数据还在，30 秒能讲明白这是什么。",
      };
    case "out_of_scope":
      return mockOutOfScopeQuestion(idea, coverage, history, answers);
    case "time":
      return {
        dimension,
        title: "时间体量",
        intro: "体量必须先钉死，后面功能取舍才有尺子。",
        options: TIME_OPTIONS.map((o, i) => ({
          id: String.fromCharCode(65 + i),
          label: o.label,
        })),
        recommendId: "B",
        recommendWhy: "一个周末通常够跑通主路径，又不会空到只能做玩具。",
        recommended: "一个周末",
      };
    case "tech":
      return {
        dimension,
        title: "技术 / 交付约束",
        intro: "约束栈与部署方式，避免开工后才发现依赖太重。",
        options: [
          {
            id: "A",
            label: "单页前端 + localStorage，静态部署",
          },
          {
            id: "B",
            label: "单页 + 极简后端（仅必要时）",
          },
          {
            id: "C",
            label: "完整后端 + 数据库 + 鉴权",
          },
        ],
        recommendId: "A",
        recommendWhy: "最贴 vibe coding；C 与时间体量冲突。",
        recommended: "单页前端 + localStorage，静态部署；能免后端则免。",
      };
  }
}

/** 无 LLM 时的下一题 / 结束判定 */
export function mockNextPolishQuestion(
  req: PolishNextRequest,
): PolishNextResponse {
  const budget = polishBudget(req.source);
  const askedCount = Math.max(0, req.askedCount);
  const remaining = Math.max(0, budget - askedCount);
  const base = req.continueGrill
    ? { ...req.coverage }
    : applyPreQuestionInference(
        req.coverage,
        req.history,
        req.answers,
        req.idea,
      );
  const coverage = mergeHistoryIntoCoverage(base, req.history);
  const uncovered = uncoveredDimensions(coverage);

  if (remaining <= 0) {
    return {
      done: true,
      hardStop: true,
      coverage,
      askedCount,
      remaining: 0,
      path: "path2",
      source: req.source,
    };
  }

  if (uncovered.length === 0) {
    return {
      done: true,
      hardStop: false,
      coverage,
      askedCount,
      remaining,
      path: "path2",
      source: req.source,
    };
  }

  const nextDim = uncovered[0]!;
  return {
    done: false,
    hardStop: false,
    question: mockQuestionFor(
      nextDim,
      req.idea,
      coverage,
      req.history,
      req.answers,
    ),
    coverage,
    askedCount,
    remaining,
    path: "path2",
    source: req.source,
  };
}

export function applyPolishAnswer(
  coverage: PolishCoverage,
  dimension: PolishDimensionId,
  answer: string,
): PolishCoverage {
  return {
    ...coverage,
    [dimension]: answer.trim(),
  };
}

/** Brief 里可挂「来自你的回答」的 section */
export type PolishBriefSection =
  | "goal"
  | "whoWhen"
  | "tech"
  | "doneLooksLike"
  | "outOfScope";

export type PolishSectionHighlight = {
  section: PolishBriefSection;
  /** 顶部总结用短名，如「场景」 */
  shortLabel: string;
  /** 用户原话短截断 */
  quote: string;
};

export type PolishHighlights = {
  count: number;
  summary: string;
  bySection: Partial<Record<PolishBriefSection, PolishSectionHighlight>>;
  /** 稳定顺序，供顶部清单渲染 */
  items: PolishSectionHighlight[];
};

/** 打磨维 → Brief section（仅清晰映射；time / happyPath 等不挂） */
const POLISH_TO_BRIEF: Partial<
  Record<
    PolishDimensionId,
    { section: PolishBriefSection; shortLabel: string }
  >
> = {
  idea: { section: "goal", shortLabel: "目标" },
  who_when: { section: "whoWhen", shortLabel: "场景" },
  success: { section: "doneLooksLike", shortLabel: "验收" },
  out_of_scope: { section: "outOfScope", shortLabel: "不做清单" },
  tech: { section: "tech", shortLabel: "技术" },
};

/** 总结条展示顺序：先核心三问，再目标 / 技术 */
const HIGHLIGHT_ORDER: PolishDimensionId[] = [
  "who_when",
  "success",
  "out_of_scope",
  "idea",
  "tech",
];

/** 去掉选项前缀（A. / B、等），让 Brief 微标更像用户原话 */
export function stripPolishOptionPrefix(text: string): string {
  return text
    .trim()
    .replace(/^[A-D][\.、．)\s]+/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function clipPolishQuote(text: string, max = 28): string {
  const t = stripPolishOptionPrefix(text);
  if (!t) return "";
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

/** 取某维最近一次用户打磨原话（只认 history，不认预填 coverage） */
export function latestUserPolishAnswer(
  history: PolishQA[],
  dimension: PolishDimensionId,
): string | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i]!;
    if (h.dimension !== dimension) continue;
    const text = h.answer.trim();
    if (text) return text;
  }
  return null;
}

/**
 * 从打磨 history 生成 Brief 增量感知（阶段二完成后用）。
 * 只统计用户实际答过的维；无则返回 null（阶段一 Brief 不传）。
 * @param comparedToPriorBrief 阶段1已出过 Brief 再打磨时为 true，文案用「比打磨前更准」
 */
export function buildPolishHighlights(
  history: PolishQA[],
  opts?: { comparedToPriorBrief?: boolean },
): PolishHighlights | null {
  const bySection: Partial<
    Record<PolishBriefSection, PolishSectionHighlight>
  > = {};
  const items: PolishSectionHighlight[] = [];

  for (const dim of HIGHLIGHT_ORDER) {
    const meta = POLISH_TO_BRIEF[dim];
    if (!meta) continue;
    const answer = latestUserPolishAnswer(history, dim);
    if (!answer) continue;
    const quote = clipPolishQuote(answer);
    if (!quote) continue;
    if (bySection[meta.section]) continue;
    const item: PolishSectionHighlight = {
      section: meta.section,
      shortLabel: meta.shortLabel,
      quote,
    };
    bySection[meta.section] = item;
    items.push(item);
  }

  if (items.length === 0) return null;

  const joined = items.map((i) => i.shortLabel).join(" / ");
  const summary = opts?.comparedToPriorBrief
    ? `比打磨前更准了 ${items.length} 处：${joined}`
    : `按你的回答写进了 ${items.length} 处：${joined}`;

  return {
    count: items.length,
    summary,
    bySection,
    items,
  };
}

/**
 * 阶段二生成 Brief 的 loading 文案：点名吸收用户原话。
 * 无用户作答时退回通用步骤。
 */
export function polishBriefLoadingSteps(
  history: PolishQA[],
): { at: number; label: string }[] {
  const named: string[] = [];
  const makers: {
    dim: PolishDimensionId;
    make: (q: string) => string;
  }[] = [
    {
      dim: "who_when",
      make: (q) => `正在把「${q}」写进场景…`,
    },
    {
      dim: "success",
      make: (q) => `正在按「${q}」写验收…`,
    },
    {
      dim: "out_of_scope",
      make: (q) => `正在把「${q}」收进不做清单…`,
    },
    {
      dim: "idea",
      make: (q) => `正在用「${q}」钉死目标…`,
    },
    {
      dim: "tech",
      make: (q) => `正在把「${q}」写进技术建议…`,
    },
  ];

  for (const { dim, make } of makers) {
    const answer = latestUserPolishAnswer(history, dim);
    if (!answer) continue;
    const q = clipPolishQuote(answer, 16);
    if (q) named.push(make(q));
  }

  const fallbacks = [
    "收束主路径…",
    "写下 MVP 与边界…",
    "拆实施步骤…",
    "收尾可演示标准…",
  ];
  const labels = [...named];
  for (const f of fallbacks) {
    if (labels.length >= 5) break;
    // 避免与已有点名句重复语义过近
    if (named.length > 0 && f === "收尾可演示标准…" && named.some((l) => /验收/.test(l))) {
      continue;
    }
    labels.push(f);
  }
  while (labels.length < 3) {
    labels.push(fallbacks[labels.length] ?? "收成可开工的 Brief…");
  }

  const ats = [0, 22, 48, 72, 90];
  return labels.slice(0, 5).map((label, i) => ({
    at: ats[i] ?? i * 20,
    label,
  }));
}
