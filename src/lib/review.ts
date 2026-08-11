import { looksLikeTagListTitle, sanitizeIdeaTitle } from "./templates";
import type { Idea, IdeaScore } from "./types";
import { IDEA_PRESENT_MAX } from "./types";

/** 低于此分的维度视为不合格，不进入呈现池 */
export const REVIEW_MIN_MATCH = 3;
export const REVIEW_MIN_FEASIBLE = 3;

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s·\-_/\\|，。、“”‘’（）()【】\[\]《》<>！？!?：:、,.]+/g, "")
    .trim();
}

/** 粗粒度主题指纹：标题前缀 + 摘要前若干字，用于批次区分度 */
function ideaFingerprint(idea: Idea): string {
  const title = normalizeText(idea.title).slice(0, 10);
  const summary = normalizeText(idea.summary).slice(0, 18);
  return `${title}|${summary}`;
}

function charOverlapRatio(a: string, b: string): number {
  if (!a || !b) return 0;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  if (longer.includes(shorter) && shorter.length >= 4) return 1;
  const set = new Set(shorter);
  let hit = 0;
  for (const ch of longer) {
    if (set.has(ch)) hit += 1;
  }
  return hit / Math.max(longer.length, 1);
}

export function isTooSimilar(candidate: Idea, selected: Idea[]): boolean {
  const candTitle = normalizeText(candidate.title);
  const candFp = ideaFingerprint(candidate);

  for (const other of selected) {
    const otherTitle = normalizeText(other.title);
    if (!candTitle || !otherTitle) continue;
    if (candTitle === otherTitle) return true;
    if (
      candTitle.length >= 4 &&
      otherTitle.length >= 4 &&
      (candTitle.includes(otherTitle) || otherTitle.includes(candTitle))
    ) {
      return true;
    }
    if (charOverlapRatio(candTitle, otherTitle) >= 0.72) return true;
    if (charOverlapRatio(candFp, ideaFingerprint(other)) >= 0.78) return true;
  }
  return false;
}

/**
 * 按匹配度+可实现性筛选，再贪心保证批次区分度。
 * 最多返回 maxPresent 条；合格且彼此可区分的不足时不硬补。
 */
export function selectPresentIdeas(
  ideas: Idea[],
  scores: IdeaScore[],
  maxPresent: number = IDEA_PRESENT_MAX,
): Idea[] {
  if (ideas.length === 0) return [];

  const scoreByIndex = new Map(scores.map((s) => [s.index, s]));
  const ranked = ideas
    .map((idea, index) => {
      const score = scoreByIndex.get(index) ?? {
        index,
        match: 1,
        feasible: 1,
      };
      return { idea, score, index };
    })
    .filter(
      ({ score }) =>
        score.match >= REVIEW_MIN_MATCH &&
        score.feasible >= REVIEW_MIN_FEASIBLE,
    )
    .sort((a, b) => {
      const sumA = a.score.match + a.score.feasible;
      const sumB = b.score.match + b.score.feasible;
      if (sumB !== sumA) return sumB - sumA;
      if (b.score.match !== a.score.match) return b.score.match - a.score.match;
      return a.index - b.index;
    });

  const selected: Idea[] = [];
  for (const row of ranked) {
    if (selected.length >= maxPresent) break;
    if (isTooSimilar(row.idea, selected)) continue;
    selected.push(row.idea);
  }
  return selected;
}

/** 评审前清洗：标签清单标题用单一 angle 重写，避免漏网呈现 */
export function sanitizeIdeasForReview(ideas: Idea[], focus: string): Idea[] {
  if (!focus.trim()) return ideas;
  return ideas.map((idea) => {
    const title = sanitizeIdeaTitle(idea.title, focus);
    return title === idea.title ? idea : { ...idea, title };
  });
}

/** 无 LLM 评审时的启发式打分（mock / 评审失败回退） */
export function heuristicScoreIdeas(
  ideas: Idea[],
  focus: string,
  helpWith?: string,
): IdeaScore[] {
  const focusKey = normalizeText(focus).slice(0, 12);
  const helpKey = normalizeText(helpWith ?? "").slice(0, 12);
  const focusAngles = focus
    .split(/[,，、/;；|｜]+/)
    .map((s) => normalizeText(s))
    .filter(Boolean);

  return ideas.map((idea, index) => {
    const blob = normalizeText(`${idea.title}${idea.summary}`);
    let match = 3;
    // 单一角度命中即可加分；整串 focus 归一后很难命中
    const angleHit = focusAngles.some(
      (a) => a.length >= 2 && blob.includes(a.slice(0, Math.min(4, a.length))),
    );
    if (angleHit || (focusKey && blob.includes(focusKey.slice(0, Math.min(4, focusKey.length))))) {
      match += 1;
    }
    if (helpKey && helpKey.length >= 2 && blob.includes(helpKey.slice(0, 4))) {
      match += 1;
    }
    // 变体切口通常个性化弱一点
    if (/变体切口/.test(idea.summary)) match -= 1;
    // 标签清单标题：重罚，尽量不呈现
    if (looksLikeTagListTitle(idea.title)) {
      match = 1;
    }

    let feasible = 4;
    if (/平台|社区后台|推荐算法|复杂鉴权|微服务/.test(idea.summary)) {
      feasible -= 2;
    }
    if (/今晚|单页|本地|一键|一局/.test(idea.summary)) feasible += 1;

    return {
      index,
      match: Math.min(5, Math.max(1, match)),
      feasible: Math.min(5, Math.max(1, feasible)),
      note: looksLikeTagListTitle(idea.title)
        ? "标签清单标题，重罚"
        : "启发式评分",
    };
  });
}
