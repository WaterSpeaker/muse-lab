"use client";

import { useEffect, useState } from "react";
import { Counter } from "@/components/Counter";
import { Quiz } from "@/components/Quiz";
import { Results } from "@/components/Results";
import { timeLabel } from "@/lib/quiz";
import type { GenerateResponse, Idea, QuizAnswers } from "@/lib/types";

type Phase = "landing" | "quiz" | "results";

export default function HomePage() {
  const [phase, setPhase] = useState<Phase>("landing");
  const [answers, setAnswers] = useState<QuizAnswers | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [round, setRound] = useState(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/stats")
      .then((r) => r.json())
      .then((data: { totalGenerations?: number }) => {
        setTotal(Number(data.totalGenerations ?? 0));
      })
      .catch(() => undefined);
  }, []);

  async function generate(
    nextAnswers: QuizAnswers,
    nextRound: number,
    feedback?: string,
  ) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: nextAnswers,
          round: nextRound,
          feedback,
        }),
      });
      const data = (await res.json()) as GenerateResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "生成失败");
      }
      setIdeas(data.ideas);
      setTotal(data.totalGenerations);
      setRound(nextRound);
      setPhase("results");
    } catch (e) {
      setError(e instanceof Error ? e.message : "生成失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-[color:var(--color-canvas)] text-[color:var(--color-ink)]">
      <header className="page-shell flex w-full items-center justify-between gap-4 py-6 md:py-8">
        <button
          type="button"
          className="cursor-pointer text-left"
          onClick={() => {
            setPhase("landing");
            setError(null);
          }}
        >
          <span
            className="text-xl tracking-[-0.02em] md:text-2xl"
            style={{ fontFamily: '"TWK Lausanne", sans-serif', fontWeight: 550 }}
          >
            <span className="brand-underline">Muse</span> Lab
          </span>
        </button>
        <Counter total={total} />
      </header>

      <main className="flex-1">
        {phase === "landing" && (
          <section className="page-shell relative flex min-h-[72vh] flex-col justify-center pb-16 pt-8 md:pt-4">
            <div className="anim-rise max-w-4xl">
              <p className="label-micro text-[color:var(--color-muted)]">
                Vibe Coding Ideas
              </p>
              <h1 className="type-display mt-6 text-[clamp(3.5rem,12vw,8rem)]">
                Muse Lab
              </h1>
              <p className="anim-rise anim-rise-delay-1 mt-8 max-w-xl type-body text-[color:var(--color-muted)]">
                想 vibe coding，却不知道做什么？答 6 题，拿走一批对齐你时间的选题。
              </p>
              <div className="anim-rise anim-rise-delay-2 mt-10 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setPhase("quiz");
                    setError(null);
                  }}
                >
                  开始找灵感
                  <span aria-hidden="true">→</span>
                </button>
                <p className="label-micro text-[color:var(--color-muted)]">
                  大约 2 分钟 · 无需登录
                </p>
              </div>
            </div>
          </section>
        )}

        {phase === "quiz" && (
          <div className="page-shell pb-20 pt-6 md:pt-10">
            <Quiz
              busy={busy}
              onComplete={async (next) => {
                setAnswers(next);
                await generate(next, 1);
              }}
            />
            {error && (
              <p className="mx-auto mt-6 max-w-2xl text-sm text-[color:var(--color-danger)]">
                {error}
              </p>
            )}
          </div>
        )}

        {phase === "results" && (
          <div className="page-shell pb-20 pt-6 md:pt-10">
            {answers && (
              <Results
                ideas={ideas}
                answers={answers}
                timeLabel={timeLabel(answers)}
                busy={busy}
                error={error}
                onRestart={() => {
                  setPhase("quiz");
                  setAnswers(null);
                  setIdeas([]);
                  setRound(1);
                  setError(null);
                }}
                onRegenerate={async (feedback) => {
                  await generate(answers, round + 1, feedback);
                }}
              />
            )}
          </div>
        )}
      </main>

      {phase === "landing" && (
        <footer className="surface-dark mt-auto">
          <div className="page-shell flex h-20 items-center md:h-24">
            <p className="label-micro text-[color:var(--color-muted)]">
              © 2026 Chen WANG
            </p>
          </div>
        </footer>
      )}
    </div>
  );
}
