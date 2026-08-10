---
name: Muse Lab
description: Night-studio vibe coding idea generator — dark verdant canvas, scarce highlighter accent.
colors:
  highlighter-green: "#2bee4b"
  press-black: "#121613"
  bone-white: "#fafffa"
  muted-sage: "#c8d2c8"
  slate-verdant: "#232924"
  shadow-moss: "#93b799"
  echo-green: "#c4e4c9"
  newsprint-gray: "#516254"
  typesetter-ink: "#000000"
  danger-coral: "#ff8f7a"
typography:
  display:
    fontFamily: "TWK Lausanne, Source Han Sans CN, PingFang SC, sans-serif"
    fontSize: "clamp(3.5rem, 12vw, 6rem)"
    fontWeight: 550
    lineHeight: 0.9
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "TWK Lausanne, Source Han Sans CN, PingFang SC, sans-serif"
    fontSize: "clamp(1.75rem, 4vw, 2.5rem)"
    fontWeight: 550
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "TWK Lausanne, Source Han Sans CN, PingFang SC, sans-serif"
    fontSize: "clamp(1.15rem, 2.5vw, 1.35rem)"
    fontWeight: 550
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  body:
    fontFamily: "TWK Lausanne, Source Han Sans CN, PingFang SC, sans-serif"
    fontSize: "18px"
    fontWeight: 350
    lineHeight: 1.35
    letterSpacing: "-0.02em"
  label:
    fontFamily: "TWK Lausanne, Source Han Sans CN, PingFang SC, sans-serif"
    fontSize: "11px"
    fontWeight: 550
    lineHeight: 1.1
    letterSpacing: "0.01em"
rounded:
  button: "5px"
  ghost: "10px"
  image: "14px"
  pill: "9999px"
spacing:
  element: "20px"
  section: "80px"
  content: "42rem"
  page: "1400px"
components:
  button-primary:
    backgroundColor: "{colors.highlighter-green}"
    textColor: "{colors.typesetter-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "20px 30px"
  button-primary-hover:
    backgroundColor: "{colors.highlighter-green}"
    textColor: "{colors.typesetter-ink}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.bone-white}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "20px 30px"
  option-chip:
    backgroundColor: "transparent"
    textColor: "{colors.bone-white}"
    rounded: "{rounded.ghost}"
    padding: "16px 20px"
  option-chip-selected:
    backgroundColor: "color-mix(in srgb, #2bee4b 12%, transparent)"
    textColor: "{colors.bone-white}"
    rounded: "{rounded.ghost}"
  field-input:
    backgroundColor: "{colors.slate-verdant}"
    textColor: "{colors.bone-white}"
    rounded: "{rounded.ghost}"
    padding: "16px 18px"
  idea-row:
    backgroundColor: "transparent"
    textColor: "{colors.bone-white}"
    rounded: "{rounded.image}"
    padding: "20px"
---

# Design System: Muse Lab

## Overview

**Creative North Star: "Night Studio"**

Muse Lab feels like a late-night workbench: near-black verdant canvas, bone-white type, and one scarce highlighter green that means “act now.” The UI stays editorial and calm so the quiz and idea list can scan fast—no dashboard chrome, no decorative glass, no purple AI defaults.

Density is deliberate: generous section rhythm, tight option stacks, one content column. Motion is a single rise entrance plus state transitions; shadows appear only on the primary CTA (and its hover lift).

**Key Characteristics:**
- Dark press-black canvas with bone / sage type
- Highlighter green as scarce accent + primary CTA only
- TWK Lausanne + Source Han Sans CN pairing (weight 350 body / 550 emphasis)
- Flat surfaces with hairline borders; lift reserved for the green button
- Chinese-first product copy; uppercase micro labels for UI chrome

## Colors

A nocturnal verdant palette: black-green ground, bone ink, sage mute, one electric green signal.

### Primary
- **Highlighter Green** (#2bee4b): Small highlights (underlines, progress fills, focus rings, selected borders) and the primary action button fill. Rarity is the point.

### Secondary
- **Shadow Moss** (#93b799) / **Echo Green** (#c4e4c9): Soft supporting greens for secondary emphasis if needed; never compete with the highlighter CTA.

### Neutral
- **Press Black** (#121613): Page canvas.
- **Bone White** (#fafffa): Primary text / ink on dark.
- **Muted Sage** (#c8d2c8): Secondary / hint text.
- **Slate Verdant** (#232924): Raised panels (footer, regenerate block, Brief sheet).
- **Newsprint Gray** (#516254): Inverse mute / placeholder mixes.
- **Typesetter Ink** (#000000): Text on highlighter CTA.
- **Danger Coral** (#ff8f7a): Errors only.

### Named Rules
**The Scarce Accent Rule.** Highlighter Green may ONLY appear as small-area highlights or the primary CTA. Never as a large flat fill, full-bleed band, or big surface.

**The Invert-on-Dark Rule.** On Press Black, type and hairlines invert to bone / sage; borders are translucent bone mixes (~18% / ~36%), not solid gray.

## Typography

**Display Font:** TWK Lausanne (with Source Han Sans CN / PingFang SC)
**Body Font:** Same stack — English Lausanne, Chinese Source Han
**Label Font:** Same stack at caption size, weight 550, uppercase

**Character:** Confident editorial sans: tight display tracking, light body weight (350), medium emphasis (550). Feels typeset, not “tech mono.”

### Hierarchy
- **Display** (550, clamp 3.5–6rem, lh 0.9, tracking -0.04em): Landing brand / hero only.
- **Headline** (550, clamp 1.75–2.5rem, lh 1.15): Quiz / results / loading surface titles.
- **Title** (550, ~1.15–1.35rem, lh 1.3): Idea titles inside rows.
- **Body** (350, 18px, lh 1.35): Supporting copy; keep measure comfortable in the content column.
- **Label** (550, 11px, uppercase, tracking 0.01em): Counters, step fractions, Brief section labels, button text.

### Named Rules
**The Two-Weight Rule.** Prefer 350 for reading and 550 for emphasis; don’t invent a third “bold for everything” layer.

**The No-Eyebrow Rule.** Don’t park a decorative kicker above a heading. Let the heading carry the section; put progress/meta beside the progress track or in labels that convey real state.

## Layout

Full-bleed dark canvas. Outer shell maxes at 1400px with 20px inline padding. Task content (quiz, loading, results, regenerate) shares one **content column** at 42rem so phase changes don’t reflow width. Element stack gap is 20px; major section breaks lean toward 80px. Mobile keeps the same column; forward quiz/polish CTAs shrink with `min(11rem, 42vw)` while back stays quiet text.

### Named Rules
**The One Column Rule.** Quiz → generate → results stay on the same content max-width. Don’t widen the results list for drama.

## Elevation & Depth

Flat-by-default. Depth comes from slate raised panels and hairline borders, not stacked cards. The only authored shadow is the CTA moss glow; hover may lift 1px.

### Shadow Vocabulary
- **CTA** (`1px 8px 20px 0 rgba(16, 94, 29, 0.45)`): Primary button only.
- **CTA hover** (`1px 10px 24px 0 rgba(16, 94, 29, 0.5)`): Slightly stronger moss glow + 1px lift.

### Named Rules
**The Flat-By-Default Rule.** Surfaces rest flat. Shadows appear only as a response on the primary CTA (and its hover), never as ambient card chrome.

## Shapes

Slightly soft industrial corners: buttons at 5px, chips/fields at 10px, idea rows / Brief sheet at 14px. Borders are 1px translucent bone hairlines; selected/hover states shift to highlighter green border + light green wash. No pills for primary actions; pills only if a true chip control needs full rounding.

## Components

### Buttons
- **Shape:** 5px radius, uppercase 11px / 550 label type, 20×30 padding.
- **Primary:** Highlighter fill, typesetter-ink text, CTA shadow; hover lifts 1px and brightens slightly; focus-visible 2px green ring.
- **Ghost:** Transparent + strong hairline; hover green-tint wash + green border. Reserved for secondary framed actions, not quiz/polish back.
- **Quiet:** Underlined muted text for back / adopt-recommend; no border box.
- **Quiz nav:** Forward CTA keeps `min-width: min(11rem, 42vw)`; back uses quiet text so it doesn’t twin the green button.

### Chips (option rows)
- **Style:** Full-width flat transparent hairline rows, 10px radius, body-sm type — the “pick” affordance.
- **State:** `aria-pressed` + selected green border/wash; hover softer green edge.

### Cards / Containers
- **Idea rows:** 14px radius, flat hairline; selected when Brief open.
- **Raised blocks:** Slate verdant + border (footer, regenerate, Brief panel)—no shadow.
- **Polish hint:** Top hairline only (no filled panel) so it doesn’t compete with the writing field.
- **Internal padding:** ~20px; no nested card-in-card.

### Inputs / Fields
- **Style:** Slate-verdant filled writing surface, transparent border at rest, 10px radius, 14px type — reads apart from outline option chips.
- **Focus:** Highlighter green border + focus-visible ring; caret is highlighter green.
- **Placeholder:** Dim newsprint mix.

### Navigation
- Header: brand mark (Muse underlined in green) + generation counter. Brand resets to landing. No mega-nav.

### Progress
- Thin track for quiz steps; thicker track for fake loading. Fill animates with `transform: scaleX`, never width.

### Brief dialog
- Modal sheet (mobile bottom / desktop centered), focus trap, Escape to close, backdrop fade. Reuses shared loading progress pattern.

## Do's and Don'ts

### Do:
- **Do** keep Highlighter Green scarce—CTA and micro signals only.
- **Do** use the shared content column and element/section spacing tokens.
- **Do** preserve TWK + Source Han stack and 350/550 weight roles.
- **Do** theme focus rings, selection, caret, and scrollbars to the palette.
- **Do** honor `prefers-reduced-motion` for rise / shimmer / backdrop.

### Don't:
- **Don't** flood large surfaces with green or invent purple/indigo AI gradients.
- **Don't** animate layout properties (`width`/`height`/`padding`) for progress—use transform/opacity.
- **Don't** add decorative eyebrows above headings or hero metric/stat strips.
- **Don't** put ambient shadows on idea rows, chips, or raised panels.
- **Don't** introduce login, history, or community chrome that PRODUCT.md excludes.
