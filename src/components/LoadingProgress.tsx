"use client";

import { useEffect, useState } from "react";

export type ProgressStep = {
  at: number;
  label: string;
};

type Props = {
  active: boolean;
  /** 假进度爬满到 92% 的时长（毫秒） */
  durationMs?: number;
  steps: readonly ProgressStep[];
  hint?: string;
  /** 是否显示预计剩余时间 */
  showEta?: boolean;
};

/** 假进度：在 duration 内爬到 92%，完成后由父级卸载 */
export function useFakeProgress(active: boolean, durationMs = 20000) {
  const [progress, setProgress] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!active) {
      setProgress(0);
      setElapsedMs(0);
      return;
    }

    setProgress(6);
    setElapsedMs(0);
    const started = Date.now();

    const id = window.setInterval(() => {
      const elapsed = Date.now() - started;
      setElapsedMs(elapsed);
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 2.2);
      setProgress(Math.min(92, Math.round(6 + eased * 86)));
    }, 120);

    return () => window.clearInterval(id);
  }, [active, durationMs]);

  const remainSec = Math.max(
    1,
    Math.ceil(((durationMs - elapsedMs) / durationMs) * (durationMs / 1000)),
  );

  return { progress, remainSec, elapsedMs };
}

function labelFor(progress: number, steps: readonly ProgressStep[]): string {
  let label = steps[0]?.label ?? "加载中…";
  for (const step of steps) {
    if (progress >= step.at) label = step.label;
  }
  return label;
}

export function LoadingProgress({
  active,
  durationMs = 20000,
  steps,
  hint = "通常需要十几秒，请稍候",
  showEta = true,
}: Props) {
  const { progress, remainSec } = useFakeProgress(active, durationMs);
  if (!active) return null;

  const stepLabel = labelFor(progress, steps);

  return (
    <div className="space-y-5">
      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {stepLabel}
      </div>
      <div aria-hidden="true">
        <div className="mb-2 flex items-center justify-between gap-3 text-sm">
          <span className="text-[color:var(--color-muted)]">{stepLabel}</span>
          <span className="label-micro tabular-nums text-[color:var(--color-ink)]">
            {progress}%
          </span>
        </div>
        <div className="progress-track progress-track-thick">
          <span
            className="progress-fill"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
          <p className="type-muted text-[length:var(--text-caption)]">{hint}</p>
          {showEta && (
            <p className="label-micro text-[color:var(--color-muted)]">
              预计还需约 {remainSec}s
            </p>
          )}
        </div>
      </div>

      <div className="space-y-3" aria-hidden="true">
        {[78, 54, 92, 66].map((w, i) => (
          <div key={i} className="space-y-2">
            <div className="brief-skeleton h-3 w-28 rounded-[5px]" />
            <div
              className="brief-skeleton h-3 rounded-[5px]"
              style={{ width: `${w}%` }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
