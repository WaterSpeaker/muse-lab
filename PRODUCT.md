# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: people who want to vibe coding tonight or over a weekend, but don't know what to build. They need a concrete, time-aligned idea they can start immediately—not a vague inspiration board.

## Product Purpose

Muse Lab turns a short quiz into a batch of vibe coding project ideas sized to the user's available time. Success is the user leaving with at least one usable topic they feel ready to start; generating or opening a Mini Brief is helpful but not required for success.

## Positioning

Ideas are constrained by motivation, skill baseline, intent, and an explicit time budget (evening / weekend / ~two weeks), so outputs stay finishable rather than generic "build an AI app" lists.

## Operating Context

Single-page web flow: landing → 6-question quiz → 5 ideas → optional feedback regenerate → optional Mini Brief (PRD) for a selected idea. No account. Chinese-first copy. Typical session is about two minutes to first ideas.

## Capabilities and Constraints

- Confirmed: quiz → idea batch (5) → regenerate with free-text feedback → Mini Brief for a chosen idea; generation counter; API rate limits.
- Optional infra: OpenAI-compatible key (falls back to local templates); Upstash Redis (falls back to in-process counter).
- Explicitly out of scope for now: accounts, saved history, community/social features.
- Undecided: none material beyond future scope expansion.

## Brand Commitments

- Product name: **Muse Lab**
- Voice / locale: Chinese-first
- Attribution: © Chen WANG
- Access: no login required
- No additional binding brand or legal commitments at this time

## Evidence on Hand

- Live product UI and copy in `src/` (landing, quiz, results, brief)
- README describes local run, env vars, and Vercel deploy
- No testimonials, case studies, or press assets—do not fabricate

## Product Principles

1. Time-fit over volume: every idea must be believable for the chosen time budget (时间体量). Never say「时间盒」in user-facing copy—use「时间体量」「可用时间」or「项目时间」.
2. Leave with a topic: the job is done when the user can start building, not when they finish reading a brief.
3. Frictionless start: no login, short quiz, Chinese-first language.
4. Honest scope: don't invent social proof, accounts, or features the product doesn't have.
5. Prefer concrete, personalable cuts over generic AI-app tropes.
