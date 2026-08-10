"use client";

import { useMemo, useState } from "react";
import { LoadingProgress } from "@/components/LoadingProgress";
import {
  EMPTY_ANSWERS,
  INTENT_OPTIONS,
  MOTIVATION_OPTIONS,
  SKILL_OPTIONS,
  TIME_OPTIONS,
  toggleMulti,
  validateAnswers,
} from "@/lib/quiz";
import type {
  IntentId,
  MotivationId,
  QuizAnswers,
  SkillId,
  TimeId,
} from "@/lib/types";

const STEPS = [
  {
    key: "motivation",
    title: "你希望通过 Vibe Coding 获得什么？",
    hint: "最多选两个，必填",
  },
  {
    key: "skill",
    title: "你的 Vibe Coding 基础？",
    hint: "单选，必填",
  },
  {
    key: "intent",
    title: "如果做一个东西，你最想改变什么？",
    hint: "最多选两个，必填",
  },
  {
    key: "time",
    title: "你愿意投入多少时间？",
    hint: "单选，必填",
  },
  {
    key: "focus",
    title: "最近一年，你反复关注什么？",
    hint: "文本输入，必填",
  },
  {
    key: "help",
    title: "如果别人找你帮忙，通常会找你解决什么？",
    hint: "文本输入，选填",
  },
] as const;

const GENERATE_STEPS = [
  { at: 0, label: "读你的画像…" },
  { at: 14, label: "对齐时间体量…" },
  { at: 32, label: "扩写候选选题…" },
  { at: 54, label: "按匹配度打分…" },
  { at: 74, label: "筛可实现与区分度…" },
  { at: 90, label: "收束可开工名单…" },
] as const;

type Props = {
  onComplete: (answers: QuizAnswers) => void;
  busy?: boolean;
};

export function Quiz({ onComplete, busy }: Props) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>(EMPTY_ANSWERS);
  const [error, setError] = useState<string | null>(null);

  const progress = ((step + 1) / STEPS.length) * 100;
  const current = STEPS[step]!;
  const generating = Boolean(busy);

  const canNext = useMemo(() => {
    switch (current.key) {
      case "motivation":
        return (
          answers.motivations.length > 0 &&
          answers.motivations.length <= 2 &&
          (!answers.motivations.includes("other") ||
            Boolean(answers.motivationOther?.trim()))
        );
      case "skill":
        return (
          Boolean(answers.skill) &&
          (answers.skill !== "other" || Boolean(answers.skillOther?.trim()))
        );
      case "intent":
        return (
          answers.intents.length > 0 &&
          answers.intents.length <= 2 &&
          (!answers.intents.includes("other") ||
            Boolean(answers.intentOther?.trim()))
        );
      case "time":
        return (
          Boolean(answers.time) &&
          (answers.time !== "other" || Boolean(answers.timeOther?.trim()))
        );
      case "focus":
        return Boolean(answers.focus.trim());
      case "help":
        return true;
      default:
        return false;
    }
  }, [answers, current.key]);

  function goNext() {
    setError(null);
    if (step < STEPS.length - 1) {
      setStep((s) => s + 1);
      return;
    }
    const invalid = validateAnswers(answers);
    if (invalid) {
      setError(invalid);
      return;
    }
    onComplete(answers);
  }

  if (generating) {
    return (
      <section className="content-column">
        <div className="mb-8 anim-rise">
          <h2 className="surface-heading">正在生成灵感</h2>
          <p className="type-muted mt-3">
            探索你的可能性，找到下一个值得创造的东西。
          </p>
        </div>
        <LoadingProgress
          active
          durationMs={30000}
          steps={GENERATE_STEPS}
          hint="通常需要二十到三十秒，写完自动跳转结果"
        />
      </section>
    );
  }

  return (
    <section className="content-column">
      <div className="mb-6">
        <h2 className="surface-heading">{current.title}</h2>
        <p className="type-muted mt-3">{current.hint}</p>
      </div>

      <div className="mb-8 flex items-center gap-4">
        <div className="progress-track min-w-0 flex-1">
          <span
            className="progress-fill"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
        <span className="label-micro shrink-0 tabular-nums text-[color:var(--color-muted)]">
          {step + 1} / {STEPS.length}
        </span>
      </div>

      <div className="anim-rise stack-element" key={current.key}>
        {current.key === "motivation" && (
          <>
            {MOTIVATION_OPTIONS.map((opt) => (
              <OptionButton
                key={opt.id}
                label={opt.label}
                selected={answers.motivations.includes(opt.id)}
                onClick={() =>
                  setAnswers((prev) => ({
                    ...prev,
                    motivations: toggleMulti<MotivationId>(
                      prev.motivations,
                      opt.id,
                      2,
                    ),
                  }))
                }
              />
            ))}
            {answers.motivations.includes("other") && (
              <OtherInput
                value={answers.motivationOther ?? ""}
                onChange={(motivationOther) =>
                  setAnswers((prev) => ({ ...prev, motivationOther }))
                }
                placeholder="说说你的动机…"
              />
            )}
          </>
        )}

        {current.key === "skill" && (
          <>
            {SKILL_OPTIONS.map((opt) => (
              <OptionButton
                key={opt.id}
                label={opt.label}
                selected={answers.skill === opt.id}
                onClick={() =>
                  setAnswers((prev) => ({ ...prev, skill: opt.id as SkillId }))
                }
              />
            ))}
            {answers.skill === "other" && (
              <OtherInput
                value={answers.skillOther ?? ""}
                onChange={(skillOther) =>
                  setAnswers((prev) => ({ ...prev, skillOther }))
                }
                placeholder="描述一下你的基础…"
              />
            )}
          </>
        )}

        {current.key === "intent" && (
          <>
            {INTENT_OPTIONS.map((opt) => (
              <OptionButton
                key={opt.id}
                label={opt.label}
                selected={answers.intents.includes(opt.id)}
                onClick={() =>
                  setAnswers((prev) => ({
                    ...prev,
                    intents: toggleMulti<IntentId>(prev.intents, opt.id, 2),
                  }))
                }
              />
            ))}
            {answers.intents.includes("other") && (
              <OtherInput
                value={answers.intentOther ?? ""}
                onChange={(intentOther) =>
                  setAnswers((prev) => ({ ...prev, intentOther }))
                }
                placeholder="你最想改变什么…"
              />
            )}
          </>
        )}

        {current.key === "time" && (
          <>
            {TIME_OPTIONS.map((opt) => (
              <OptionButton
                key={opt.id}
                label={opt.label}
                selected={answers.time === opt.id}
                onClick={() =>
                  setAnswers((prev) => ({ ...prev, time: opt.id as TimeId }))
                }
              />
            ))}
            {answers.time === "other" && (
              <OtherInput
                value={answers.timeOther ?? ""}
                onChange={(timeOther) =>
                  setAnswers((prev) => ({ ...prev, timeOther }))
                }
                placeholder="你大概能投入多久…"
              />
            )}
          </>
        )}

        {current.key === "focus" && (
          <textarea
            className="field-input min-h-36"
            placeholder="不限于工作，任何让你愿意花时间研究的话题。如：徒步、心理学、创业..."
            value={answers.focus}
            onChange={(e) =>
              setAnswers((prev) => ({ ...prev, focus: e.target.value }))
            }
          />
        )}

        {current.key === "help" && (
          <textarea
            className="field-input min-h-36"
            placeholder="如：找我聊人生、向我咨询旅行建议等"
            value={answers.helpWith ?? ""}
            onChange={(e) =>
              setAnswers((prev) => ({ ...prev, helpWith: e.target.value }))
            }
          />
        )}
      </div>

      {error && (
        <p className="mt-4 text-sm text-[color:var(--color-danger)]">{error}</p>
      )}

      <div className="mt-10 flex items-center justify-between gap-5">
        <button
          type="button"
          className="btn-quiet"
          disabled={step === 0 || busy}
          onClick={() => {
            setError(null);
            setStep((s) => Math.max(0, s - 1));
          }}
        >
          ← 上一题
        </button>
        <button
          type="button"
          className="btn-primary btn-quiz-nav"
          disabled={!canNext || busy}
          onClick={goNext}
        >
          {step === STEPS.length - 1 ? "生成灵感" : "下一题"}
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );
}

function OptionButton({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-selected={selected}
      aria-pressed={selected}
      className="option-chip w-full px-5 py-4 text-left"
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function OtherInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <input
      className="field-input"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
