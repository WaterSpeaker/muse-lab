export type MotivationId =
  | "learn"
  | "real_product"
  | "fun_work"
  | "other";

export type SkillId =
  | "chat_only"
  | "demo"
  | "shipped"
  | "other";

export type IntentId =
  | "efficiency"
  | "solve"
  | "experience"
  | "express"
  | "connect"
  | "other";

export type TimeId =
  | "night"
  | "weekend"
  | "week"
  | "other";

export type QuizAnswers = {
  motivations: MotivationId[];
  motivationOther?: string;
  skill: SkillId;
  skillOther?: string;
  intents: IntentId[];
  intentOther?: string;
  time: TimeId;
  timeOther?: string;
  focus: string;
  helpWith?: string;
};

export type Idea = {
  id: string;
  title: string;
  summary: string;
  source: "template" | "llm";
  intentTag?: IntentId;
};

/** 副标题应是主标题的扩充；空或与标题同文时不展示 */
export function hasDistinctSummary(
  idea: Pick<Idea, "title" | "summary">,
): boolean {
  const title = idea.title.trim();
  const summary = idea.summary.trim();
  return Boolean(summary) && summary !== title;
}

export type GenerateRequest = {
  answers: QuizAnswers;
  feedback?: string;
  round: number;
  /** 默认 true：先推第一批再补全；false 则等齐一次性 JSON */
  stream?: boolean;
};

export type GenerateResponse = {
  ideas: Idea[];
  totalGenerations: number;
  /** Vercel 实际执行区域，如 hkg1 */
  region?: string | null;
};

/** NDJSON 流式事件（/api/generate stream 模式） */
export type GenerateStreamEvent =
  | {
      type: "partial";
      ideas: Idea[];
      totalGenerations: number;
      region?: string | null;
    }
  | {
      type: "final";
      ideas: Idea[];
      totalGenerations: number;
      region?: string | null;
    }
  | { type: "error"; error: string };

/** 点击选题后生成的 Brief */
export type MiniPrd = {
  goal: string;
  whoWhen: string;
  happyPath: string;
  mvp: string[];
  outOfScope: string[];
  tech: string;
  doneLooksLike: string;
  steps: string[];
};

/** Path 2 打磨：固定 6 维（决策树固定，问法动态） */
export type PolishDimensionId =
  | "idea"
  | "who_when"
  | "success"
  | "out_of_scope"
  | "time"
  | "tech";

export type PolishSource = "direct" | "from_path1";

/** 已覆盖维度 → 答案摘要（跳过且不占配额） */
export type PolishCoverage = Partial<Record<PolishDimensionId, string>>;

export type PolishQA = {
  dimension: PolishDimensionId;
  question: string;
  answer: string;
  usedRecommended: boolean;
};

/** Grill-me 风格选项 */
export type PolishOption = {
  id: string;
  label: string;
};

export type PolishQuestion = {
  dimension: PolishDimensionId;
  /** 短标题，如「做成什么样算成功」 */
  title: string;
  /** 题干介绍 / 背景 */
  intro: string;
  /** 2–4 个选项（A/B/C…） */
  options: PolishOption[];
  /** 推荐选项 id，如 A */
  recommendId: string;
  /** 为什么推荐该选项 */
  recommendWhy: string;
  /** 可一键填入输入框的完整推荐答句 */
  recommended: string;
};

export type PolishNextRequest = {
  source: PolishSource;
  idea: Pick<Idea, "title" | "summary">;
  coverage: PolishCoverage;
  history: PolishQA[];
  /** 已消耗配额的提问数（跳过的维度不计） */
  askedCount: number;
  /** Path 1 画像；direct 可缺省 */
  answers?: QuizAnswers;
  /**
   * 再打磨 / 继续追问：跳过出题前自动预填，避免六维被填满后直接出 Brief。
   */
  continueGrill?: boolean;
};

export type PolishNextResponse = {
  /** 模型建议结束，或触达硬上限（无下一问） */
  done: boolean;
  hardStop: boolean;
  /**
   * 模型认为可以收束 Brief，但仍返回下一问供继续追问。
   * 前端可据此展示「直接出 Brief」，且一旦为 true 可保持到结束。
   */
  suggestFinish?: boolean;
  question?: PolishQuestion;
  coverage: PolishCoverage;
  askedCount: number;
  remaining: number;
  /** 轻量路径标记，便于区分完成来源 */
  path: "path2";
  source: PolishSource;
};

/** Brief 请求：Path 1 需 answers；Path 2 可带 polish */
export type PrdRequest = {
  idea: Pick<Idea, "title" | "summary">;
  answers?: QuizAnswers;
  polish?: {
    source: PolishSource;
    coverage: PolishCoverage;
    history: PolishQA[];
  };
};

export type PrdResponse = {
  prd: MiniPrd;
};

/** Path 2 提问上限 */
export const POLISH_BUDGET_DIRECT = 8;
export const POLISH_BUDGET_FROM_PATH1 = 5;

export const POLISH_DIMENSIONS: PolishDimensionId[] = [
  "idea",
  "who_when",
  "success",
  "out_of_scope",
  "time",
  "tech",
];

/** 每轮候选选题数量（启发式筛选后呈现） */
export const IDEA_CANDIDATE_COUNT = 6;

/** 流式首包：先尽快吐出的条数 */
export const IDEA_FAST_COUNT = 2;

/** 最终呈现给用户的上限；评审后不足则有几个展示几个，不硬补 */
export const IDEA_PRESENT_MAX = 5;

/** @deprecated 使用 IDEA_PRESENT_MAX；保留别名以免旧引用炸掉 */
export const IDEA_BATCH_SIZE = IDEA_PRESENT_MAX;

/** 单条选题评分（评审用） */
export type IdeaScore = {
  index: number;
  match: number;
  feasible: number;
  note?: string;
};
