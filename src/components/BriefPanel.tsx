"use client";

import { useEffect, useId, useState } from "react";
import { formatPrdMarkdown } from "@/lib/prompt";
import type { Idea, MiniPrd } from "@/lib/types";

const SECTIONS: {
  key: keyof Pick<
    MiniPrd,
    "goal" | "whoWhen" | "happyPath" | "tech" | "doneLooksLike"
  >;
  label: string;
}[] = [
  { key: "goal", label: "一句话目标" },
  { key: "whoWhen", label: "谁在什么场景用" },
  { key: "happyPath", label: "主路径" },
  { key: "tech", label: "技术建议" },
  { key: "doneLooksLike", label: "怎样算做完" },
];

const LOADING_STEPS = [
  { at: 0, label: "读选题与画像…" },
  { at: 18, label: "收束主路径…" },
  { at: 42, label: "写下 MVP 与不做清单…" },
  { at: 68, label: "拆实施步骤…" },
  { at: 88, label: "收尾验收标准…" },
] as const;

/** 假进度：约 18s 爬到 92%，完成后跳到 100% */
function useBriefProgress(active: boolean) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!active) {
      setProgress(0);
      return;
    }

    setProgress(6);
    const started = Date.now();
    const durationMs = 18000;

    const id = window.setInterval(() => {
      const t = Math.min(1, (Date.now() - started) / durationMs);
      // ease-out：前快后慢，卡在 92% 等真实结果
      const eased = 1 - Math.pow(1 - t, 2.2);
      setProgress(Math.min(92, Math.round(6 + eased * 86)));
    }, 120);

    return () => window.clearInterval(id);
  }, [active]);

  return progress;
}

function loadingLabel(progress: number): string {
  let label: string = LOADING_STEPS[0]!.label;
  for (const step of LOADING_STEPS) {
    if (progress >= step.at) label = step.label;
  }
  return label;
}

type Props = {
  idea: Idea;
  prd: MiniPrd | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
};

export function BriefPanel({
  idea,
  prd,
  busy,
  error,
  onClose,
  onRetry,
}: Props) {
  const titleId = useId();
  const [copied, setCopied] = useState(false);
  const showLoading = busy && !prd;
  const progress = useBriefProgress(showLoading);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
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
        className="absolute inset-0 bg-black/70"
        aria-label="关闭 Brief"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="brief-panel anim-rise relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[14px] sm:rounded-[14px]"
      >
        <div className="flex items-start justify-between gap-5 border-b border-[color:var(--color-border)] px-5 py-5 md:px-6">
          <div className="min-w-0">
            <p className="label-micro text-[color:var(--color-muted)]">
              Brief
            </p>
            <h2
              id={titleId}
              className="type-heading mt-2 text-xl leading-snug md:text-2xl"
            >
              {idea.title}
            </h2>
            <p className="type-muted mt-2 leading-relaxed">{idea.summary}</p>
          </div>
          <button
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
            <div
              className="space-y-6"
              role="status"
              aria-live="polite"
              aria-busy="true"
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                  <span className="text-[color:var(--color-muted)]">
                    {loadingLabel(progress)}
                  </span>
                  <span className="label-micro tabular-nums text-[color:var(--color-ink)]">
                    {progress}%
                  </span>
                </div>
                <div className="brief-progress-track h-1.5 overflow-hidden rounded-[5px]">
                  <div
                    className="brief-progress-bar h-full rounded-[5px]"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="type-muted mt-3 text-[11px]">
                  通常需要十几秒，写完可直接复制进agent
                </p>
              </div>

              <div className="space-y-4" aria-hidden="true">
                {[72, 56, 88, 64].map((w, i) => (
                  <div key={i} className="space-y-2">
                    <div className="brief-skeleton h-3 w-24 rounded-[5px]" />
                    <div
                      className="brief-skeleton h-3 rounded-[5px]"
                      style={{ width: `${w}%` }}
                    />
                    <div
                      className="brief-skeleton h-3 rounded-[5px]"
                      style={{ width: `${Math.max(40, w - 18)}%` }}
                    />
                  </div>
                ))}
              </div>
            </div>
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
              {SECTIONS.map((section) => (
                <section key={section.key}>
                  <h3 className="label-micro text-[color:var(--color-muted)]">
                    {section.label}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[color:var(--color-ink)]">
                    {prd[section.key]}
                  </p>
                </section>
              ))}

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

              <section>
                <h3 className="label-micro text-[color:var(--color-muted)]">
                  明确不做
                </h3>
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

        <div className="flex flex-wrap items-center gap-5 border-t border-[color:var(--color-border)] px-5 py-4 md:px-6">
          <button
            type="button"
            className="btn-primary"
            disabled={!prd || busy}
            onClick={copyBrief}
          >
            {busy && !prd
              ? "生成中…"
              : copied
                ? "已复制"
                : "复制到我的agent"}
            {!(busy && !prd) && !copied && (
              <span aria-hidden="true">→</span>
            )}
          </button>
          {error && prd && (
            <p className="text-sm text-[color:var(--color-danger)]">{error}</p>
          )}
          <p className="label-micro text-[color:var(--color-muted)]">
            {busy && !prd
              ? "正在写 Brief，稍等一下"
              : "粘贴进agent"}
          </p>
        </div>
      </div>
    </div>
  );
}
