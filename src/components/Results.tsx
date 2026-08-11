"use client";

import { useCallback, useRef, useState } from "react";
import { BriefPanel } from "@/components/BriefPanel";
import { LoadingProgress } from "@/components/LoadingProgress";
import {
  hasDistinctSummary,
  type Idea,
  type MiniPrd,
  type PrdResponse,
  type QuizAnswers,
} from "@/lib/types";

type Props = {
  ideas: Idea[];
  answers: QuizAnswers;
  busy?: boolean;
  error?: string | null;
  /** 首批已出、正在补全更多选题 */
  filling?: boolean;
  onRegenerate: (feedback: string) => void;
  onRestart: () => void;
  /** Path 1 → Path 2：先打磨再出 Brief */
  onPolish?: (idea: Idea) => void;
};

const REGENERATE_STEPS = [
  { at: 0, label: "读你的意见…" },
  { at: 28, label: "先起草新的首批…" },
  { at: 62, label: "去掉重复切口…" },
  { at: 86, label: "马上更新名单…" },
] as const;

export function Results({
  ideas,
  answers,
  busy,
  error,
  filling,
  onRegenerate,
  onRestart,
  onPolish,
}: Props) {
  const [feedback, setFeedback] = useState("");
  const [selected, setSelected] = useState<Idea | null>(null);
  const [prd, setPrd] = useState<MiniPrd | null>(null);
  const [prdBusy, setPrdBusy] = useState(false);
  const [prdError, setPrdError] = useState<string | null>(null);
  /** Per-idea Brief cache — generate once; reopen uses this */
  const cacheRef = useRef<Map<string, MiniPrd>>(new Map());
  const [cachedIds, setCachedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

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
      if (force) {
        cacheRef.current.delete(idea.id);
        setCachedIds((prev) => {
          if (!prev.has(idea.id)) return prev;
          const next = new Set(prev);
          next.delete(idea.id);
          return next;
        });
        setPrd(null);
      }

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
        setCachedIds((prev) => {
          if (prev.has(idea.id)) return prev;
          const next = new Set(prev);
          next.add(idea.id);
          return next;
        });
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
    const cached = cacheRef.current.get(idea.id);
    setSelected(idea);
    setPrd(cached ?? null);
    setPrdError(null);
    if (cached) {
      setPrdBusy(false);
      return;
    }
    void loadPrd(idea);
  }

  function handleRegenerate() {
    setSelected(null);
    setPrd(null);
    setPrdError(null);
    cacheRef.current.clear();
    setCachedIds(new Set());
    onRegenerate(feedback);
  }

  if (busy && ideas.length === 0) {
    return (
      <section className="content-column">
        <div className="mb-8 anim-rise">
          <h2 className="surface-heading">正在按意见再生成</h2>
          <p className="type-muted mt-3">
            会参考你刚留下的方向，先出首批再补全。
          </p>
        </div>
        <LoadingProgress
          active
          durationMs={12000}
          steps={REGENERATE_STEPS}
          hint="通常几秒到十几秒先更新第一批"
        />
      </section>
    );
  }

  return (
    <section className="content-column">
      <div className="mb-10 anim-rise">
        <h2 className="surface-heading text-[clamp(2rem,5vw,3rem)]">
          {ideas.length > 0
            ? `${ideas.length} 个可以开工的选题`
            : "这批评选后没有足够好的选题"}
        </h2>
        {filling && ideas.length > 0 && (
          <p className="type-muted mt-4 flex items-center gap-3">
            <span className="loading-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            正在补充更多选题…
          </p>
        )}
        {ideas.length === 0 && (
          <p className="type-muted mt-4">
            候选都未过匹配度 / 可实现性门槛，或区分度不够。说说你想要的方向，再生成一批。
          </p>
        )}
      </div>

      {ideas.length > 0 && (
        <ol className="stack-element">
          {ideas.map((idea, index) => (
            <li
              key={idea.id}
              className="idea-row anim-rise px-5 py-5"
              data-selected={selected?.id === idea.id}
              style={{
                animationDelay: `${Math.min(index, 8) * 0.04}s`,
                cursor: "default",
              }}
            >
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="label-micro tabular-nums text-[color:var(--color-ink)]">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <h3 className="idea-title">{idea.title}</h3>
              {hasDistinctSummary(idea) && (
                <p className="type-muted mt-2 leading-relaxed">
                  {idea.summary}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                {cachedIds.has(idea.id) ? (
                  <button
                    type="button"
                    className="btn-quiet"
                    onClick={() => openBrief(idea)}
                  >
                    查看 Brief
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => openBrief(idea)}
                  >
                    生成 Brief
                    <span aria-hidden="true">→</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      <div
        className={`surface-dark px-6 py-8 md:px-8 ${ideas.length > 0 ? "mt-16" : "mt-10"}`}
      >
        <h3 className="type-heading text-xl md:text-2xl">都不太对？再来一批</h3>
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
            disabled={Boolean(busy || filling)}
            onClick={handleRegenerate}
          >
            按意见再生成
            <span aria-hidden="true">→</span>
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={Boolean(busy || filling)}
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
          onPolish={
            onPolish
              ? () => {
                  const idea = selected;
                  setSelected(null);
                  setPrd(null);
                  setPrdError(null);
                  onPolish(idea);
                }
              : undefined
          }
        />
      )}
    </section>
  );
}
