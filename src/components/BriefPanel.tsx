"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LoadingProgress } from "@/components/LoadingProgress";
import type {
  PolishBriefSection,
  PolishHighlights,
  PolishSectionHighlight,
} from "@/lib/polish";
import { formatPrdMarkdown } from "@/lib/prompt";
import { hasDistinctSummary, type Idea, type MiniPrd } from "@/lib/types";

const SECTIONS: {
  key: keyof Pick<
    MiniPrd,
    "goal" | "whoWhen" | "happyPath" | "tech" | "doneLooksLike"
  >;
  label: string;
  highlightKey?: PolishBriefSection;
}[] = [
  { key: "goal", label: "一句话目标", highlightKey: "goal" },
  { key: "whoWhen", label: "谁在什么场景用", highlightKey: "whoWhen" },
  { key: "happyPath", label: "主路径" },
  { key: "tech", label: "技术建议", highlightKey: "tech" },
  { key: "doneLooksLike", label: "怎样算做完", highlightKey: "doneLooksLike" },
];

const LOADING_STEPS = [
  { at: 0, label: "读选题与画像…" },
  { at: 18, label: "收束主路径…" },
  { at: 42, label: "写下 MVP 与不做清单…" },
  { at: 68, label: "拆实施步骤…" },
  { at: 88, label: "收尾验收标准…" },
] as const;

type Props = {
  idea: Idea;
  prd: MiniPrd | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
  /** 仅阶段一 Brief → 进入阶段二时传入；阶段二完成后的 Brief 不传 */
  onPolish?: () => void;
  /** 阶段二打磨后生成的 Brief：增量感知（无则不展示） */
  polishHighlights?: PolishHighlights | null;
};

function SectionHeading({
  label,
  highlight,
}: {
  label: string;
  highlight?: PolishSectionHighlight;
}) {
  return (
    <div>
      <h3 className="label-micro text-[color:var(--color-muted)]">{label}</h3>
      {highlight && (
        <p className="brief-polish-quote text-xs leading-snug">
          来自你的回答 · 「{highlight.quote}」
        </p>
      )}
    </div>
  );
}

export function BriefPanel({
  idea,
  prd,
  busy,
  error,
  onClose,
  onRetry,
  onPolish,
  polishHighlights,
}: Props) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  const showLoading = busy && !prd;
  const highlights =
    polishHighlights && polishHighlights.count > 0 ? polishHighlights : null;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], textarea, input, select, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  useEffect(() => {
    setCopied(false);
  }, [idea.id, prd]);

  async function copyBrief() {
    if (!prd) return;
    const text = formatPrdMarkdown(idea, prd);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        className="brief-backdrop"
        aria-label="关闭 Brief"
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="brief-panel anim-rise relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[14px] sm:rounded-[14px]"
      >
        <div className="flex items-start justify-between gap-5 border-b border-[color:var(--color-border)] px-5 py-5 md:px-6">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="type-heading text-xl leading-snug md:text-2xl"
            >
              {idea.title}
            </h2>
            {hasDistinctSummary(idea) && (
              <p className="type-muted mt-2 leading-relaxed">{idea.summary}</p>
            )}
            {highlights && (
              <span className="brief-polish-badge label-micro">
                打磨后 · 已按你的回答收紧
              </span>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            className="brief-close shrink-0"
            onClick={onClose}
            aria-label="关闭"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 md:px-6">
          {showLoading && (
            <LoadingProgress
              active
              durationMs={18000}
              steps={LOADING_STEPS}
              hint="通常需要十几秒，写完可直接复制进 agent"
              showEta={false}
            />
          )}
          {error && !prd && !busy && (
            <div className="space-y-3">
              <p className="text-sm text-[color:var(--color-danger)]">{error}</p>
              <button type="button" className="btn-ghost" onClick={onRetry}>
                重试
              </button>
            </div>
          )}
          {prd && (
            <div className="space-y-6">
              {highlights && (
                <div className="brief-polish-banner">
                  <p className="label-micro text-[color:var(--color-highlighter-green)]">
                    比打磨前更准
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[color:var(--color-ink)]">
                    {highlights.summary}
                  </p>
                  <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-[color:var(--color-muted)]">
                    {highlights.items.map((item) => (
                      <li key={item.section}>
                        <span className="text-[color:var(--color-ink)]">
                          {item.shortLabel}
                        </span>
                        {" · "}「{item.quote}」
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {SECTIONS.map((section) => {
                const hl = section.highlightKey
                  ? highlights?.bySection[section.highlightKey]
                  : undefined;
                return (
                  <section
                    key={section.key}
                    className={hl ? "brief-polished-section" : undefined}
                  >
                    <SectionHeading label={section.label} highlight={hl} />
                    <p className="mt-2 text-sm leading-relaxed text-[color:var(--color-ink)]">
                      {prd[section.key]}
                    </p>
                  </section>
                );
              })}

              <section>
                <h3 className="label-micro text-[color:var(--color-muted)]">
                  MVP 做这些
                </h3>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[color:var(--color-ink)]">
                  {prd.mvp.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ol>
              </section>

              <section
                className={
                  highlights?.bySection.outOfScope
                    ? "brief-polished-section"
                    : undefined
                }
              >
                <SectionHeading
                  label="明确不做"
                  highlight={highlights?.bySection.outOfScope}
                />
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[color:var(--color-ink)]">
                  {prd.outOfScope.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ol>
              </section>

              <section>
                <h3 className="label-micro text-[color:var(--color-muted)]">
                  实施步骤
                </h3>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[color:var(--color-ink)]">
                  {prd.steps.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ol>
              </section>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-[color:var(--color-border)] px-5 py-4 md:px-6">
          <button
            type="button"
            className="btn-primary"
            disabled={!prd || busy}
            onClick={() => void copyBrief()}
          >
            {busy && !prd ? "生成中…" : "复制到我的 agent"}
          </button>
          {onPolish && (
            <button
              type="button"
              className="btn-ghost"
              disabled={busy && !prd}
              onClick={onPolish}
            >
              再打磨一下 Brief
            </button>
          )}
          {error && prd && (
            <p className="text-sm text-[color:var(--color-danger)]">{error}</p>
          )}
        </div>
      </div>

      {copied && (
        <div
          className="copy-toast"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          已复制
        </div>
      )}
    </div>
  );
}
