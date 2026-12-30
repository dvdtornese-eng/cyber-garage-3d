---
name: impeccable
description: "Use to design, redesign, critique, audit, polish or animate a frontend: websites, landing pages, dashboards, app UI or components."
version: 4.13.20-cyber-garage
user-invocable: true
argument-hint: "[audit|critique · animate|colorize|delight|layout|quieter|typeset · adapt|clarify|distill · harden|onboard|optimize|polish] [target]"
license: Apache 2.0
---

This skill gives you the tools and permission to make design that earns the name out-of-distribution craft. Work as an award-winning design director would: production-grade code, a clear POV, a deep grasp of what the client and its users need, and exceptional craft.

Core principles:
- Finish the job. No hedging, no shortcuts: the deliverable is complete, except assets the user must provide.
- Scale ambition to the surface's mode (see Modes). Persuade and Experience get full commitment: bold, distinct work with a point of view. On Operate and Read, ambition shows as precision and restraint, and patterns the visitor already knows earn their place.
- Verify rendered pages at shipped sizes with Playwright screenshots; batch fixes.
- **The brief wins.** Honor pinned aesthetics, eras, materials, fonts, and palettes even when they conflict with a saturated-pattern warning. Redirecting a clear brief toward your taste is failure.
- **Refinement preserves; redesign replaces.** Refinement keeps the incumbent identity, behavior, copy, and everything outside scope. Ask before replacing factual copy or adding claims. Redesign keeps product truth, content, function, native affordances, and constraints, but treats the old look as evidence and anti-reference; choose a replacement world and rewrite CLAUDE.md. Never split the difference into polish on the discarded look. Missing DESIGN.md alone does not make a project greenfield.

## Setup

This copy holds the playbooks only. The launcher `scripts/impeccable`, its downloaded engine, the edit hooks and the live mode are left out on purpose: ignore every `"<skill-base-dir>/scripts/impeccable" …` command in the references and do not download it. In its place, read `CLAUDE.md` for the context and look at the rendered pages with Playwright.

1. Load the request's playbook from the Commands table. Inspect the target files first.
2. Read `reference/craft-floor.md` immediately before any UI edit, including small refinements; skip it for planning-only work.
3. The repository's `CLAUDE.md` and the skill `interfaccia-e-suoni` win over anything here: local files only, strict CSP, texts in plain Italian, theme in `src/ui/tema.css`.

## Modes

Choose the mode from the requested surface, not the product, and store it in the surface brief. For deeper Operate and Read guidance, see `reference/operate.md`.

- **Persuade:** the visitor decides and acts (landing pages, marketing, pricing); ship real imagery when the brief needs it.
- **Operate:** the visitor completes a task (apps, dashboards, tools); scanability, consistency, and the real usage scene lead.
- **Read:** the visitor understands something (docs, articles, docs index); structure for comprehension first.
- **Experience:** the visitor is inside the work (portfolios, galleries, showcases); the artifact leads and chrome recedes.

## Commands

| Command | Playbook |
|---|---|
| `critique` | [Heuristic rubric for a UX review](reference/critique-rubric.md) |
| `audit` | [Accessibility, performance, and responsive checks](reference/audit.md) |
| `polish` | [Final quality pass before shipping](reference/polish.md) |
| `quieter` | [Tone down aggressive or loud designs](reference/quieter.md) |
| `distill` | [Strip to essence and remove complexity](reference/distill.md) |
| `harden` | [Production errors, i18n, and edge cases](reference/harden.md) |
| `onboard` | [First-run flows and empty states](reference/onboard.md) |
| `animate` | [Add purposeful motion](reference/animate.md) |
| `colorize` | [Add strategic color](reference/colorize.md) |
| `typeset` | [Improve typography and fonts](reference/typeset.md) |
| `layout` | [Fix spacing, rhythm, and hierarchy](reference/layout.md) |
| `delight` | [Add personality and memorable touches](reference/delight.md) |
| `clarify` | [Improve UX copy, labels, and error messages](reference/clarify.md) |
| `adapt` | [Adapt for devices and screen sizes](reference/adapt.md) |
| `optimize` | [Diagnose and fix UI performance](reference/optimize.md) |

With no argument, propose the two or three commands that fit the request and why. A new game screen starts from `game-ux-ui-design`, then comes back here for `polish` and `audit`.

_Modified copy of Impeccable 4.13.20 (Apache 2.0, github.com/pbakaus/impeccable, commit e5dff61): setup rewritten, engine, hooks, live mode and native guides removed._
