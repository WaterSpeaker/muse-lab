"use client";

import { useEffect, useState } from "react";
import { Counter } from "@/components/Counter";
import { IdeaInput } from "@/components/IdeaInput";
import { PolishGrill } from "@/components/PolishGrill";
import { Quiz } from "@/components/Quiz";
import { Results } from "@/components/Results";
import { StageSelect } from "@/components/StageSelect";
import {
  seedCoverageForRepollish,
  seedCoverageFromIdea,
} from "@/lib/polish";
import type {
  GenerateResponse,
  GenerateStreamEvent,
  Idea,
  PolishCoverage,
  PolishSource,
  QuizAnswers,
} from "@/lib/types";

type Phase =
  | "landing"
  | "stage"
  | "quiz"
  | "results"
  | "idea_input"
  | "polish";

type PolishSession = {
  source: PolishSource;
  idea: Pick<Idea, "title" | "summary">;
  coverage: PolishCoverage;
  answers?: QuizAnswers;
  /** Brief「再打磨」进入阶段二追问 */
  continueGrill?: boolean;
};

export default function HomePage() {
  const [phase, setPhase] = useState<Phase>("landing");
  const [answers, setAnswers] = useState<QuizAnswers | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [round, setRound] = useState(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  /** 首批已展示，正在流式补全 */
  const [filling, setFilling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [polishSession, setPolishSession] = useState<PolishSession | null>(
    null,
  );

  useEffect(() => {
    fetch("/api/stats")
      .then((r) => r.json())
      .then(
        (data: {
          totalGenerations?: number;
          region?: string | null;
        }) => {
          setTotal(Number(data.totalGenerations ?? 0));
          if (data.region) {
            console.info("[muse-lab] vercel region", data.region);
          }
        },
      )
      .catch(() => undefined);
  }, []);

  function resetToLanding() {
    setPhase("landing");
    setError(null);
    setPolishSession(null);
  }

  function startPolishFromPath1(idea: Idea, quizAnswers: QuizAnswers) {
    // 从结果 Brief「再打磨」进入：保留问卷种子，但不预填完六维，否则会立刻再生成 Brief
    setPolishSession({
      source: "from_path1",
      idea: { title: idea.title, summary: idea.summary },
      coverage: seedCoverageForRepollish(idea, quizAnswers),
      answers: quizAnswers,
      continueGrill: true,
    });
    setPhase("polish");
    setError(null);
  }

  function startPolishDirect(ideaText: string) {
    const seeded = seedCoverageFromIdea(ideaText);
    setPolishSession({
      source: "direct",
      idea: seeded.idea,
      coverage: seeded.coverage,
    });
    setPhase("polish");
    setError(null);
  }

  async function generate(
    nextAnswers: QuizAnswers,
    nextRound: number,
    feedback?: string,
  ) {
    setBusy(true);
    setFilling(false);
    setError(null);
    // 再生成时清空，进入等待态；首轮本来就是空的
    setIdeas([]);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: nextAnswers,
          round: nextRound,
          feedback,
          stream: true,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(data.error || "生成失败");
      }

      // 兼容非流式 JSON（旧部署 / stream:false）
      if (contentType.includes("application/json")) {
        const data = (await res.json()) as GenerateResponse & {
          error?: string;
        };
        setIdeas(data.ideas);
        setTotal(data.totalGenerations);
        setRound(nextRound);
        setPhase("results");
        setFilling(false);
        return;
      }

      if (!res.body) {
        throw new Error("生成失败");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let sawIdeas = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const event = JSON.parse(trimmed) as GenerateStreamEvent;
          if (event.type === "error") {
            throw new Error(event.error || "生成失败");
          }
          if (event.type === "partial") {
            sawIdeas = true;
            setIdeas(event.ideas);
            setTotal(event.totalGenerations);
            setRound(nextRound);
            setPhase("results");
            setBusy(false);
            setFilling(true);
            if (event.region) {
              console.info("[muse-lab] vercel region", event.region);
            }
          } else if (event.type === "final") {
            sawIdeas = true;
            setIdeas(event.ideas);
            setTotal(event.totalGenerations);
            setRound(nextRound);
            setPhase("results");
            setFilling(false);
            setBusy(false);
            if (event.region) {
              console.info("[muse-lab] vercel region", event.region);
            }
          }
        }
      }

      if (!sawIdeas) {
        throw new Error("生成失败，请稍后再试");
      }
    } catch (e) {
      const raw = e instanceof Error ? e.message : "生成失败";
      const message =
        /failed to fetch|networkerror|load failed|aborted/i.test(raw)
          ? "生成请求中断了（多半是超时或网络）。请再试一次；若反复失败，稍后再来。"
          : raw;
      setError(message);
      setFilling(false);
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
          onClick={resetToLanding}
        >
          <span className="brand-mark">
            <span className="brand-underline">Muse</span> Lab
          </span>
        </button>
        <Counter total={total} />
      </header>

      <main className="flex-1">
        {phase === "landing" && (
          <section className="page-shell relative flex min-h-[72vh] flex-col justify-center pb-16 pt-8 md:pt-4">
            <div className="anim-rise max-w-4xl">
              <h1 className="type-display max-w-[11ch]">Muse Lab</h1>
              <p className="anim-rise anim-rise-delay-1 mt-8 max-w-xl type-body text-[color:var(--color-muted)]">
                想 vibe coding？找方向或打磨已有想法，拿走一份能丢进 agent 的
                Brief。
              </p>
              <div className="anim-rise anim-rise-delay-2 mt-10 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setPhase("stage");
                    setError(null);
                  }}
                >
                  开始
                  <span aria-hidden="true">→</span>
                </button>
                <p className="label-micro text-[color:var(--color-muted)]">
                  大约 2 分钟 · 无需登录
                </p>
              </div>
            </div>
          </section>
        )}

        {phase === "stage" && (
          <div className="page-shell pb-20 pt-6 md:pt-10">
            <StageSelect
              onFindDirection={() => {
                setPhase("quiz");
                setError(null);
              }}
              onPolishIdea={() => {
                setPhase("idea_input");
                setError(null);
              }}
            />
          </div>
        )}

        {phase === "idea_input" && (
          <div className="page-shell pb-20 pt-6 md:pt-10">
            <IdeaInput
              onBack={() => setPhase("stage")}
              onSubmit={startPolishDirect}
            />
          </div>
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
                busy={busy}
                filling={filling}
                error={error}
                onRestart={() => {
                  setPhase("quiz");
                  setAnswers(null);
                  setIdeas([]);
                  setRound(1);
                  setError(null);
                  setFilling(false);
                }}
                onRegenerate={async (feedback) => {
                  await generate(answers, round + 1, feedback);
                }}
                onPolish={(idea) => startPolishFromPath1(idea, answers)}
              />
            )}
          </div>
        )}

        {phase === "polish" && polishSession && (
          <div className="page-shell pb-20 pt-6 md:pt-10">
            <PolishGrill
              key={`${polishSession.source}-${polishSession.idea.title}-${polishSession.continueGrill ? "repollish" : "fresh"}`}
              source={polishSession.source}
              idea={polishSession.idea}
              initialCoverage={polishSession.coverage}
              answers={polishSession.answers}
              continueGrill={polishSession.continueGrill}
              onBack={() => {
                if (polishSession.source === "from_path1") {
                  setPhase("results");
                } else {
                  setPhase("idea_input");
                }
                setPolishSession(null);
              }}
            />
          </div>
        )}
      </main>

      {phase === "landing" && (
        <footer className="surface-dark mt-auto">
          <div className="page-shell flex h-20 items-center md:h-24">
            <p className="label-micro text-[color:var(--color-muted)]">
              <a
                href="https://waterspeaker.github.io/AboutMe/"
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-[color:var(--color-ink)]"
              >
                © 2026 Chen WANG
                <span aria-hidden="true" className="mx-2">
                  ·
                </span>
                关于我
              </a>
            </p>
          </div>
        </footer>
      )}
    </div>
  );
}
