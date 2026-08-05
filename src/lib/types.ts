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

export type GenerateRequest = {
  answers: QuizAnswers;
  feedback?: string;
  round: number;
};

export type GenerateResponse = {
  ideas: Idea[];
  totalGenerations: number;
};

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

export type PrdRequest = {
  idea: Pick<Idea, "title" | "summary">;
  answers: QuizAnswers;
};

export type PrdResponse = {
  prd: MiniPrd;
};

/** 每批生成的选题数量 */
export const IDEA_BATCH_SIZE = 5;
