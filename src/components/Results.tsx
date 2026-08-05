"use client";

import { useCallback, useRef, useState } from "react";
import { BriefPanel } from "@/components/BriefPanel";
import { LoadingProgress } from "@/components/LoadingProgress";
import type { Idea, MiniPrd, PrdResponse, QuizAnswers } from "@/lib/types";

type Props = {
  ideas: Idea[];
  answers: QuizAnswers;
  timeLabel: string;
  busy?: boolean;
  error?: string | null;
  onRegenerate: (feedback: string) => void;
  onRestart: () => void;
};

const REGENERATE_STEPS = [
  { at: 0, label: "读你的意见…" },
  { at: 18, label: "按新方向重对齐…" },
  { at: 40, label: "起草下一批评选…" },
  { at: 62, label: "筛掉重复和跑偏的…" },
  { at: 84, label: "收束成一批新灵感…" },
] as const;

export function Results({
  ideas,
  answers,
  timeLabel,
  busy,
  error,
  onRegenerate,
  onRestart,
}: Props) {
  const [feedback, setFeedback] = useState("");
  const [selected, setSelected] = useState<Idea | null>(null);
  const [prd, setPrd] = useState<MiniPrd | null>(null);
  const [prdBusy, setPrdBusy] = useState(false);
  const [prdError, setPrdError] = useState<string | null>(null);
  const cacheRef = useRef<Map<string, MiniPrd>>(new Map());

  const loadPrd = useCallback(
    async (idea: Idea, force = false) => {
      if (!force) {
        const cached = cacheRef.current.get(idea.id);
        if (cached) {
          setPrd(cached);
          setPrdError(null);
          setPrdBusy(false);
          return;
        }
      }

      setPrdBusy(true);
      setPrdError(null);
      if (force) setPrd(null);

      try {
        const res = await fetch("/api/prd", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idea: { title: idea.title, summary: idea.summary },
            answers,
          }),
        });
        const data = (await res.json()) as PrdResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Brief 生成失败");
        }
        cacheRef.current.set(idea.id, data.prd);
        setPrd(data.prd);
      } catch (e) {
        setPrdError(e instanceof Error ? e.message : "Brief 生成失败");
      } finally {
        setPrdBusy(false);
      }
    },
    [answers],
  );

  function openBrief(idea: Idea) {
    setSelected(idea);
    setPrd(cacheRef.current.get(idea.id) ?? null);
    setPrdError(null);
    void loadPrd(idea);
  }

  function handleRegenerate() {
    setSelected(null);
    setPrd(null);
    setPrdError(null);
    onRegenerate(feedback);
  }

  if (busy) {
    return (
      <section className="mx-auto w-full max-w-2xl">
        <div className="mb-8 anim-rise">
          <p className="label-micro text-[color:var(--color-muted)]">
            Regenerating
          </p>
          <h2 className="type-heading mt-3 text-[clamp(1.75rem,4vw,2.5rem)] leading-[1.15]">
            正在按意见再生成
          </h2>
          <p className="type-muted mt-3">
            会参考你刚留下的方向，重新起草一批选题。
          </p>
        </div>
        <LoadingProgress
          active
          durationMs={22000}
          steps={REGENERATE_STEPS}
          hint="通常需要十几到二十秒，写完自动更新结果"
        />
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-3xl">
      <div className="mb-10 anim-rise">
        <p className="label-micro text-[color:var(--color-muted)]">Your Batch</p>
        <h2 className="type-heading mt-3 text-[clamp(2rem,5vw,3rem)] leading-[1.1]">
          {ideas.length} 个可以开工的选题
        </h2>
        <p className="type-muted mt-4 max-w-xl">
          全部按「{timeLabel}」体量生成。点一个选题生成 Brief；不满意就留下意见再来一批。
        </p>
      </div>

      <ol className="space-y-3" style={{ gap: "var(--space-element)" }}>
        {ideas.map((idea, index) => (
          <li key={idea.id}>
            <button
              type="button"
              className="idea-row anim-rise w-full px-5 py-5 text-left"
              style={{ animationDelay: `${Math.min(index, 8) * 0.04}s` }}
              onClick={() => openBrief(idea)}
            >
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="label-micro tabular-nums text-[color:var(--color-ink)]">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="label-micro text-[color:var(--color-ink)]">
                  生成 Brief →
                </span>
              </div>
              <h3 className="type-heading text-[1.25rem] leading-snug md:text-[1.35rem]">
                {idea.title}
              </h3>
              <p className="type-muted mt-2 leading-relaxed">
                {idea.summary}
              </p>
            </button>
          </li>
        ))}
      </ol>

      <div className="surface-dark mt-16 px-6 py-8 md:px-8">
        <h3 className="type-heading text-xl md:text-2xl">
          都不太对？再来一批
        </h3>
        <p className="type-muted mt-2">
          说说哪里不对劲，或你更想要什么方向。
        </p>
        <textarea
          className="field-input mt-5 min-h-24"
          placeholder="例如：再生活化一点 / 想做给朋友用的 / 别太工具感…"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
        />
        {error && (
          <p className="mt-3 text-sm text-[color:var(--color-danger)]">{error}</p>
        )}
        <div className="mt-5 flex flex-wrap gap-5">
          <button
            type="button"
            className="btn-primary"
            onClick={handleRegenerate}
          >
            按意见再生成
            <span aria-hidden="true">→</span>
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={onRestart}
          >
            重新答题
          </button>
        </div>
      </div>

      {selected && (
        <BriefPanel
          idea={selected}
          prd={prd}
          busy={prdBusy}
          error={prdError}
          onClose={() => {
            setSelected(null);
            setPrd(null);
            setPrdError(null);
          }}
          onRetry={() => {
            if (!selected) return;
            void loadPrd(selected, true);
          }}
        />
      )}
    </section>
  );
}
