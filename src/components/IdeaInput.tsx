"use client";

import { useState } from "react";

type Props = {
  onSubmit: (ideaText: string) => void;
  onBack: () => void;
};

export function IdeaInput({ onSubmit, onBack }: Props) {
  const [text, setText] = useState("");
  const ready = Boolean(text.trim());

  return (
    <section className="content-column">
      <div className="mb-8 anim-rise">
        <h2 className="surface-heading">先用一句话说清你的想法</h2>
        <p className="type-muted mt-3">
          做什么、给谁用、做成什么样——想到多少写多少，后面会帮你补齐。
        </p>
      </div>

      <textarea
        className="field-input anim-rise min-h-40"
        placeholder="例如：做一个给徒步朋友用的路线备忘单页，当晚能演示…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />

      <div className="mt-10 flex items-center justify-between gap-5">
        <button type="button" className="btn-quiet" onClick={onBack}>
          ← 返回
        </button>
        <button
          type="button"
          className="btn-primary btn-quiz-nav"
          disabled={!ready}
          onClick={() => onSubmit(text.trim())}
        >
          开始打磨
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );
}
