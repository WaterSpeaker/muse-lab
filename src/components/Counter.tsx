"use client";

export function Counter({ total }: { total: number }) {
  return (
    <p className="label-micro text-[color:var(--color-muted)]">
      共生成{" "}
      <span className="tabular-nums text-[color:var(--color-ink)]">
        {total.toLocaleString("zh-CN")}
      </span>{" "}
      次灵感
    </p>
  );
}
