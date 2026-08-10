"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BriefPanel } from "@/components/BriefPanel";
import { LoadingProgress } from "@/components/LoadingProgress";
import {
  applyPolishAnswer,
  buildPolishHighlights,
  polishBriefLoadingSteps,
  polishBudget,
  polishIdeaLabel,
} from "@/lib/polish";
import type {
  Idea,
  MiniPrd,
  PolishCoverage,
  PolishNextResponse,
  PolishQA,
  PolishQuestion,
  PolishSource,
  PrdResponse,
  QuizAnswers,
} from "@/lib/types";

type Props = {
  source: PolishSource;
  idea: Pick<Idea, "title" | "summary">;
  initialCoverage: PolishCoverage;
  answers?: QuizAnswers;
  /** 从 Brief「再打磨」进入：继续追问，不因预填直接出 Brief */
  continueGrill?: boolean;
  onBack: () => void;
};

export function PolishGrill({
  source,
  idea,
  initialCoverage,
  answers,
  continueGrill = false,
  onBack,
}: Props) {
  const budget = polishBudget(source);
  const [coverage, setCoverage] = useState<PolishCoverage>(initialCoverage);
  const [history, setHistory] = useState<PolishQA[]>([]);
  const [askedCount, setAskedCount] = useState(0);
  const [question, setQuestion] = useState<PolishQuestion | null>(null);
  const [answer, setAnswer] = useState("");
  const [remaining, setRemaining] = useState(budget);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canOfferBrief, setCanOfferBrief] = useState(false);

  const [prd, setPrd] = useState<MiniPrd | null>(null);
  const [prdBusy, setPrdBusy] = useState(false);
  const [prdError, setPrdError] = useState<string | null>(null);
  const [showBrief, setShowBrief] = useState(false);
  /** Survives modal close so reopen never re-hits /api/prd */
  const prdRef = useRef<MiniPrd | null>(null);

  const bootRef = useRef(false);
  const fullIdea: Idea = {
    id: `polish-${source}`,
    title: idea.title,
    summary: idea.summary,
    source: "llm",
  };

  function openCachedBrief() {
    if (!prdRef.current) return;
    setPrd(prdRef.current);
    setPrdError(null);
    setPrdBusy(false);
    setShowBrief(true);
  }

  const generateBrief = useCallback(
    async (cov: PolishCoverage, hist: PolishQA[], force = false) => {
      if (!force && prdRef.current) {
        setPrd(prdRef.current);
        setPrdError(null);
        setPrdBusy(false);
        setShowBrief(true);
        return;
      }

      setPrdBusy(true);
      setPrdError(null);
      if (force) {
        prdRef.current = null;
        setPrd(null);
      }
      setShowBrief(true);

      try {
        const res = await fetch("/api/prd", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idea,
            answers,
            polish: {
              source,
              coverage: cov,
              history: hist,
            },
          }),
        });
        const data = (await res.json()) as PrdResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Brief 生成失败");
        }
        prdRef.current = data.prd;
        setPrd(data.prd);
      } catch (e) {
        setPrdError(e instanceof Error ? e.message : "Brief 生成失败");
      } finally {
        setPrdBusy(false);
      }
    },
    [answers, idea, source],
  );

  const fetchNext = useCallback(
    async (
      nextCoverage: PolishCoverage,
      nextHistory: PolishQA[],
      nextAsked: number,
    ): Promise<"done" | "ok"> => {
      setBusy(true);
      setError(null);
      setQuestion(null);

      try {
        const res = await fetch("/api/polish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({
            source,
            idea: {
              title: idea.title,
              summary: idea.summary?.trim() || idea.title,
            },
            coverage: nextCoverage,
            history: nextHistory,
            askedCount: nextAsked,
            answers,
            continueGrill,
          }),
        });
        const data = (await res.json()) as PolishNextResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "下一问生成失败");
        }

        setRemaining(data.remaining);
        setAskedCount(data.askedCount);
        // 本地刚写入的作答优先，避免被响应里较旧的 coverage 盖掉
        const syncedCoverage: PolishCoverage = {
          ...(data.coverage ?? {}),
          ...nextCoverage,
        };
        setCoverage(syncedCoverage);

        if (data.suggestFinish) {
          setCanOfferBrief(true);
        }

        if (data.done) {
          setQuestion(null);
          await generateBrief(syncedCoverage, nextHistory);
          return "done";
        }

        if (data.question) {
          setQuestion(data.question);
          setAnswer("");
          return "ok";
        }

        setError("下一问生成失败，请重试");
        return "ok";
      } catch (e) {
        const timedOut =
          (e instanceof DOMException &&
            (e.name === "TimeoutError" || e.name === "AbortError")) ||
          (e instanceof Error && /timeout|aborted|timed out/i.test(e.message));
        setError(
          timedOut
            ? "模型响应超时，请重试"
            : e instanceof Error
              ? e.message
              : "下一问生成失败",
        );
        return "ok";
      } finally {
        setBusy(false);
      }
    },
    [answers, continueGrill, generateBrief, idea, source],
  );

  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    void fetchNext(initialCoverage, [], 0);
  }, [fetchNext, initialCoverage]);

  function useRecommended() {
    if (!question) return;
    const line = question.recommended.trim();
    if (!line) return;
    setAnswer((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return line;
      if (trimmed.split("\n").some((l) => l.trim() === line)) return prev;
      return `${trimmed}\n${line}`;
    });
    setError(null);
  }

  async function submitAnswer(usedRecommended: boolean) {
    if (!question) return;
    const text = answer.trim();
    if (!text) {
      setError("请填写或采用推荐答案");
      return;
    }

    const qa: PolishQA = {
      dimension: question.dimension,
      question: `${question.title}：${question.intro}`,
      answer: text,
      usedRecommended,
    };
    const nextCoverage = applyPolishAnswer(coverage, question.dimension, text);
    const nextHistory = [...history, qa];
    const nextAsked = askedCount + 1;

    setCoverage(nextCoverage);
    setHistory(nextHistory);
    setAskedCount(nextAsked);
    setAnswer("");
    setQuestion(null);

    // Soft/hard done both auto-open Brief inside fetchNext — no confirm page
    await fetchNext(nextCoverage, nextHistory, nextAsked);
  }

  /** Early exit to Brief; fold in current textarea answer if present. */
  async function goToBrief() {
    if (prdBusy) return;

    if (question) {
      const text = answer.trim();
      if (text) {
        const qa: PolishQA = {
          dimension: question.dimension,
          question: `${question.title}：${question.intro}`,
          answer: text,
          usedRecommended: text === question.recommended.trim(),
        };
        const nextCoverage = applyPolishAnswer(
          coverage,
          question.dimension,
          text,
        );
        const nextHistory = [...history, qa];
        setCoverage(nextCoverage);
        setHistory(nextHistory);
        setAskedCount(askedCount + 1);
        setAnswer("");
        setQuestion(null);
        await generateBrief(nextCoverage, nextHistory);
        return;
      }
    }

    await generateBrief(coverage, history);
  }

  const questionNumber = askedCount + 1;
  const comparedToPriorBrief = continueGrill || source === "from_path1";
  const polishHighlights = buildPolishHighlights(history, {
    comparedToPriorBrief,
  });
  const briefLoadingSteps = polishBriefLoadingSteps(history);
  const showRepollishExpect = comparedToPriorBrief;

  function optionLine(opt: { id: string; label: string }) {
    return `${opt.id}. ${opt.label}`;
  }

  function answerHasOption(
    text: string,
    opt: { id: string; label: string },
  ): boolean {
    return text.split("\n").some((line) => {
      const t = line.trim();
      return (
        t === optionLine(opt) ||
        t === opt.id ||
        t.startsWith(`${opt.id}.`) ||
        t.startsWith(`${opt.id}、`)
      );
    });
  }

  function pickOption(opt: { id: string; label: string }) {
    const line = optionLine(opt);
    setAnswer((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return line;
      if (answerHasOption(trimmed, opt)) return prev;
      return `${trimmed}\n${line}`;
    });
    setError(null);
  }

  if (busy && !question && !showBrief) {
    return (
      <section className="content-column">
        <div className="anim-rise">
          <h2 className="surface-heading">正在准备下一问</h2>
          {showRepollishExpect && (
            <p className="type-muted mt-3 leading-relaxed">
              再 2–3 题，把「谁在何时用 / 怎样算做完 / 明确不做」从模型猜的，改成按你的原话写。
            </p>
          )}
          <p className="type-muted mt-6 flex items-center gap-3">
            <span className="loading-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            通常几秒内出现
          </p>
        </div>
      </section>
    );
  }

  if (!busy && !question && !showBrief && error) {
    return (
      <section className="content-column">
        <div className="anim-rise">
          <h2 className="surface-heading">下一问没有出来</h2>
          <p className="type-muted mt-3">{error}</p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <button type="button" className="btn-quiet" onClick={onBack}>
              ← 返回
            </button>
            <button
              type="button"
              className="btn-primary btn-quiz-nav"
              onClick={() => void fetchNext(coverage, history, askedCount)}
            >
              重试
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (prdBusy && showBrief && !prd) {
    return (
      <section className="content-column">
        <div className="mb-8 anim-rise">
          <h2 className="surface-heading">正在写 Brief</h2>
          <p className="type-muted mt-3">
            {history.length > 0
              ? "按你刚答的，把场景 / 验收 / 不做写进开工说明。"
              : "把打磨结论收成可丢进 agent 的开工说明。"}
          </p>
        </div>
        <LoadingProgress
          active
          durationMs={18000}
          steps={briefLoadingSteps}
          hint="通常需要十几秒"
          showEta={false}
        />
      </section>
    );
  }

  const briefPanel = showBrief ? (
    <BriefPanel
      idea={fullIdea}
      prd={prd}
      busy={prdBusy}
      error={prdError}
      polishHighlights={polishHighlights}
      onClose={() => {
        setShowBrief(false);
        // Keep prd / prdError so reopen or retry stays available
      }}
      onRetry={() => {
        void generateBrief(coverage, history, true);
      }}
    />
  ) : null;

  // Stage 2 finished (or Brief failed): keep a durable reopen / retry entry
  if (!question && !busy && (prd || prdError)) {
    return (
      <section className="content-column">
        <div className="anim-rise">
          <h2 className="surface-heading">
            {prd ? "Brief 已就绪" : "Brief 还没写出来"}
          </h2>
          <p className="type-muted mt-3 break-words leading-relaxed">
            「{polishIdeaLabel(idea)}」
          </p>
          {prd ? (
            <p className="type-muted mt-4 max-w-xl leading-relaxed">
              {polishHighlights
                ? `${polishHighlights.summary}。关掉弹窗后可随时再打开，不会重复生成。`
                : "打磨结束。关掉弹窗后可随时再打开，不会重复生成。"}
            </p>
          ) : (
            <p className="mt-4 text-sm text-[color:var(--color-danger)]">
              {prdError}
            </p>
          )}
          <div className="mt-10 flex flex-wrap items-center justify-between gap-5">
            <button type="button" className="btn-quiet" onClick={onBack}>
              ← 返回
            </button>
            {prd ? (
              <button
                type="button"
                className="btn-primary btn-quiz-nav"
                onClick={openCachedBrief}
              >
                查看 Brief
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary btn-quiz-nav"
                disabled={prdBusy}
                onClick={() => void generateBrief(coverage, history, true)}
              >
                重试 Brief
              </button>
            )}
          </div>
        </div>
        {briefPanel}
      </section>
    );
  }

  return (
    <section className="content-column">
      <div className="mb-8 anim-rise">
        <h2 className="surface-heading">打磨你的想法</h2>
        <p className="type-muted mt-3 break-words leading-relaxed">
          「{polishIdeaLabel(idea)}」
        </p>
        {showRepollishExpect && (
          <p className="type-muted mt-3 leading-relaxed">
            再 2–3 题，把「谁在何时用 / 怎样算做完 / 明确不做」从模型猜的，改成按你的原话写。
          </p>
        )}
      </div>

      <div className="mb-8 flex items-center gap-4">
        <div className="progress-track min-w-0 flex-1">
          <span
            className="progress-fill"
            style={{
              transform: `scaleX(${Math.min(1, askedCount / budget)})`,
            }}
          />
        </div>
        <span className="label-micro shrink-0 tabular-nums text-[color:var(--color-muted)]">
          剩余 {remaining}
        </span>
      </div>

      {question && (
        <div className="anim-rise stack-element" key={question.title + question.intro}>
          <p className="label-micro text-[color:var(--color-muted)]">
            ❓ Q{questionNumber} — {question.title}
          </p>
          <h3 className="type-heading mt-2 text-xl md:text-2xl">
            {question.title}
          </h3>
          {question.intro && (
            <p className="type-muted mt-3 leading-relaxed">
              {question.intro}
            </p>
          )}

          <div className="stack-element mt-6">
            {question.options.map((opt) => {
              const selected = answerHasOption(answer, opt);
              return (
              <button
                key={opt.id}
                type="button"
                className="option-chip w-full px-5 py-4 text-left"
                data-selected={selected}
                aria-pressed={selected}
                onClick={() => pickOption(opt)}
              >
                <span className="label-micro mr-3 tabular-nums text-[color:var(--color-muted)]">
                  {opt.id}.
                </span>
                {opt.label}
              </button>
              );
            })}
          </div>

          <div className="polish-hint mt-8">
            <p className="label-micro text-[color:var(--color-muted)]">
              推荐
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[color:var(--color-ink)]">
              <span className="font-medium">{question.recommendId}</span>
              {question.recommendWhy ? `。${question.recommendWhy}` : ""}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[color:var(--color-muted)]">
              可填入：{question.recommended}
            </p>
            <button
              type="button"
              className="btn-ghost btn-ghost-compact mt-4"
              onClick={useRecommended}
            >
              采用推荐
            </button>
          </div>

          <div className="mt-8">
            <label
              htmlFor="polish-answer"
              className="label-micro text-[color:var(--color-muted)]"
            >
              你的回答
            </label>
            <textarea
              id="polish-answer"
              className="field-input mt-3 min-h-32"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="点选项填入，或在此写出完整决定…"
            />
          </div>
        </div>
      )}

      {error && (
        <p className="mt-4 text-sm text-[color:var(--color-danger)]">{error}</p>
      )}

      <div className="mt-10 flex flex-wrap items-center justify-between gap-5">
        <button
          type="button"
          className="btn-quiet"
          disabled={busy || prdBusy}
          onClick={onBack}
        >
          ← 返回
        </button>
        <div className="flex flex-wrap items-center gap-4">
          {prd && !question && (
            <button
              type="button"
              className="btn-primary btn-quiz-nav"
              disabled={prdBusy}
              onClick={openCachedBrief}
            >
              查看 Brief
            </button>
          )}
          {question && (
            <>
              {canOfferBrief && !prd && (
                <button
                  type="button"
                  className="btn-quiet"
                  disabled={busy || prdBusy}
                  onClick={() => void goToBrief()}
                >
                  直接出 Brief
                </button>
              )}
              <button
                type="button"
                className="btn-primary btn-quiz-nav"
                disabled={busy || prdBusy || !answer.trim()}
                onClick={() =>
                  void submitAnswer(
                    answer.trim() === question.recommended.trim(),
                  )
                }
              >
                下一题
                <span aria-hidden="true">→</span>
              </button>
            </>
          )}
        </div>
      </div>

      {briefPanel}
    </section>
  );
}
