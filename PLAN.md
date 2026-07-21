# RevisionApp — Build Plan

A revision & academics tracker PWA for iPhone 17 / iOS 26, standalone (Add‑to‑Home‑Screen).
Headline feature: **tangible, growing worlds** you cultivate by spending real revision time toward custom goals.

Target user: the app's owner (single‑user, local‑first). No accounts, no backend required for the core product.
Toolchain confirmed present: Node v24.18, Python 3.14.3, OpenSSL 3.5.7 on Windows; deploy target iPhone 17 / iOS 26.

> This plan bakes in every relevant lesson from `dev-workflow-playbook` and `ios-web-landmines`. See the **Landmine Compliance Checklist** at the end — nothing ships that regresses a hard‑won fix.

---

## 1. Product vision & core loop

**The loop we are engineering for retention:**

```
set a goal  →  pick a world (planet / forest / house)  →  revise (timer runs)
     ↑                                                              ↓
 come back  ←  celebration + streak + the world visibly grows  ←  session ends
```

Every minute of focused revision is deposited into a *specific* goal (e.g. "A‑Level Physics — Waves"). That goal owns a small living world. Time → progress → the world grows one visible step → a celebration fires → confidence and streak tick up → the user wants the next step. The world is never a dead end: past 100% it keeps flourishing with diminishing‑but‑present rewards, and (optionally) gently loses *vitality* — never progress — when neglected, which pulls the user back.

**Design pillars**
1. **Tangible** — progress is a thing you can *see* accreting, not a number in a table.
2. **Honest** — progress is derived from real logged time; the model can always be recomputed from raw sessions.
3. **Celebratory** — milestones are events (motion, particles, sound, iOS haptic).
4. **Consistent & premium** — one design system, reactive everywhere, buttery on device.
5. **Yours** — deeply customizable; your data is exportable JSON you own.

---

## 2. Feature set

### MVP (must ship first, in phase order)
- Subjects → Goals(topics) → Sessions hierarchy, all id‑referenced.
- Timer: stopwatch + Pomodoro, attributes time to the active goal.
- Manual session entry / edit (for offline or forgotten sessions).
- The three worlds (planet / forest / house) rendering deterministically from progress.
- Progression math with staged milestones + celebration on stage‑up.
- Home dashboard (today, streak, active goals as living worlds).
- IndexedDB persistence; full JSON export/import with round‑trip integrity.
- iOS PWA shell: manifest, service worker, viewport architecture, install.

### Premium features to recreate (differentiators of paid trackers)
- **Pomodoro** with customizable focus/break/long‑break, auto‑cycle, session goals.
- **Statistics** — per‑subject time split (donut/bars), GitHub‑style calendar heatmap, time‑of‑day distribution, rolling‑7‑day trend, all hand‑rolled SVG (no dependency, offline‑safe).
- **Streaks & daily/weekly goals** with a streak‑freeze token mechanic.
- **XP & levels** (global) + **achievements/badges** (first hour, 10h/100h, 7/30/100‑day streaks, complete a world, complete a subject, night‑owl, comeback, deep‑focus).
- **Spaced‑repetition / confidence** — per‑session self‑rating drives a confidence EMA and optional review scheduling ("Waves due for review").
- **Exam mode & smart plan** — exam dates → suggested daily distribution weighted by remaining target, confidence, and days‑to‑exam; per‑topic **readiness %**.
- **Templates** — GCSE / A‑Level / IB / Uni subject packs with suggested topics and hour estimates, so setup is one tap.
- **Customization** — per‑subject accent, app theme (light / dark / auto / AMOLED‑black), celebration intensity, sound pack, world type per goal, target vs endless mode, decay on/off.
- **Notes, tags, resource links** per goal; reorder / favorite / archive.
- **Backup/restore** — export JSON, import JSON, "download backup" and auto‑reminder to back up.

### Deliberately out of scope (and why)
- **Leaderboards / social** — needs a server; kills local‑first simplicity. Skip.
- **Reliable push reminders** — iOS freezes backgrounded PWA JS; local timers can't fire notifications (see §9). Provide in‑app agenda instead; document optional push‑server add‑on as a *later* module, not a promise.
- **Cloud sync** — later, optional; JSON export covers backup/portability now.

---

## 3. The progression system (the headline — get this right)

### 3.1 From time to progress
Each goal stores raw sessions; progress is **derived** (and cached as a rollup, invalidated on session write — memoized, never recomputed inside loops per the durability lessons).

```
goalMinutes(goal)     = Σ session.durationSec / 60   for sessions where session.goalId == goal.id
```

Two goal modes (user choice per goal):

- **Target mode** (default for exam topics): user sets `targetHours` (from a template estimate or a slider, e.g. "Waves ≈ 15h").
  `p = clamp(goalMinutes / (targetHours*60), 0, 1)`  → the world *completes* at p=1, then enters a **flourish overflow** state that keeps adding minor rewards (extra moons, denser canopy, garden expansions) so effort past 100% still shows.
- **Endless mode** (ongoing subjects): no target; a stage every `stageHours` (e.g. every 3h), unbounded growth. `p` is fractional progress toward the *next* stage.

### 3.2 Stages = celebration moments
A world has **N discrete stages** (default 8 to 100%, then overflow tiers). Continuous `p` gives smooth in‑between growth; crossing a stage boundary is the *event*:

```
stage      = floor(p * N)            // target mode
stageProg  = fract(p * N)            // 0..1 within the current stage, drives tweening
onStageUp(goal, newStage) → celebrate(): particle burst + haptic + sound + toast + XP + maybe an achievement
```

Because stages are deterministic from `p`, and `p` is derived from stored sessions, we can **replay** the whole growth from raw data — nothing about the visual is lost on export/import. We store only `{seed, mode, targetHours|stageHours}` per goal; everything visual is a pure function of those + derived minutes.

### 3.3 Anti‑gaming (personal‑tool pragmatism)
This is a single‑user tool, so we don't need adversarial defenses, but we add light friction so the numbers stay meaningful to *you*:
- Timer detects long idle (no visibility / no interaction) and offers to trim the tail on session save.
- Optional "active ping" during Pomodoro; unanswered long stretches get flagged.
- Manual entries are marked `manual: true` and visually distinguished in history.

### 3.4 Confidence & spaced repetition (premium overlay)
- Each session ends with an optional 1–5 self‑rating → per‑goal **confidence EMA** (`conf = conf*(1-α) + rating/5*α`).
- Confidence feeds an SM‑2‑lite review interval; goals surface a "due for review" nudge when interval elapses.
- **Readiness %** = blend of progress `p`, confidence, and recency (freshness). Shown as a meter and used by exam smart‑plan.

### 3.5 Vitality / decay (optional, gentle, cosmetic only)
- Separate `vitality` (0..1) decays slowly with days since last session; revising restores it.
- Vitality drives **weather/season only** (forest greener when fresh → autumnal when neglected; planet clouds/night‑lights dim; house lights off / garden droops). **It never reduces progress `p`.** Off by default; opt‑in in settings so it motivates without punishing.

### 3.6 Exam smart‑plan
Given goals with `examDate`, remaining target, and confidence, distribute a suggested daily minute budget:
```
weight(goal) = remainingMinutes * (1 - readiness) * urgency(daysToExam)
suggest(goal, day) ∝ weight(goal)   // normalized to the user's daily goal
```
Renders as "Today's plan": Physics‑Waves 25 min, Maths‑Integration 40 min… Tapping one starts a timer pre‑attributed to that goal.

---

## 4. World rendering (the visual payoff)

### 4.1 Technology choice: **SVG + seeded PRNG**, Canvas only for particles
- SVG is crisp on retina, **deterministic**, cheap to snapshot, trivially themeable, and animatable with CSS transforms/opacity. No WebGL/GLSL (the playbook's shader landmines cost real cycles; organic growth doesn't need it).
- A per‑goal `seed` drives a small PRNG (**mulberry32**) so every world is unique but *stable* across reloads and re‑imports (placement of craters/trees/bricks is reproducible from the seed alone).
- Canvas 2D used **only** for the celebration confetti/particle burst (short‑lived, `requestAnimationFrame`, then torn down).

```js
function mulberry32(seed){ return function(){ let t=seed+=0x6D2B79F5; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }; }
```

### 4.2 Each world is a pure function `render(p, seed) → SVG`
Render **once per stage change** (or per progress tick during an active session), never per animation frame. Between renders, animate existing nodes via CSS transitions (transform/opacity). This keeps tab renders in the **<70ms** budget even with a screen full of worlds.

**Planet** — accretion metaphor
| stage | adds |
|------|------|
| 0 | bare rocky core |
| 1 | more mass, first craters |
| 2 | thin atmosphere halo |
| 3 | oceans appear (seeded continents via blob noise) |
| 4 | clouds drift (CSS‑animated layer) |
| 5 | polar ice caps + green landmass |
| 6 | a moon enters orbit |
| 7 | night‑side city lights + rings |
| overflow | extra moons, aurora, brighter cities |

**Forest** — growth metaphor
| stage | adds |
|------|------|
| 0 | bare soil, one sprout |
| 1 | a few saplings (seeded positions) |
| 2 | first full trees |
| 3 | grass + flowers |
| 4 | a winding stream |
| 5 | denser canopy, hills behind |
| 6 | wildlife (deer/birds) |
| 7 | sun rays, butterflies, a cabin |
| overflow | waterfall, denser wildlife, fireflies at dusk |

**House** — construction metaphor (naturally staged)
| stage | adds |
|------|------|
| 0 | foundation slab |
| 1 | timber frame |
| 2 | walls |
| 3 | roof |
| 4 | door + windows |
| 5 | chimney + path |
| 6 | garden + fence |
| 7 | smoke from chimney, warm window light, a tree |
| overflow | extension, pond, string lights |

Season/weather (vitality) and day/night (time of day) are **overlay layers** toggled on top of any world, so they compose without new render paths.

### 4.3 Celebration system
- `celebrate(level)` → Canvas confetti burst sized to the event (stage‑up < world‑complete < subject‑complete), a spring‑scale "pop" on the world, a toast, XP fly‑up, sound, and the iOS haptic hack (§9).
- Respect `prefers-reduced-motion` and a "celebration intensity" setting (Off / Subtle / Full).

### 4.4 Rendering discipline (from the playbook)
- Use the `h()` hyperscript helper for **all** DOM; never `el.append(cond ? node : null)` (renders literal "null" — bit IronLog twice). Grep for that pattern before every ship.
- Keep `h(...)` nesting **≤3 levels**; deep nesting caused silent missing‑paren SyntaxErrors that killed the whole script. Build worlds from small named functions returning nodes, composed shallowly.
- After every feature batch: verify boot with `!!window.__app` before moving on.

---

## 5. UI/UX & design system

### 5.1 Navigation & layout
- Bottom tab bar (thumb‑reachable): **Home · Timer · Stats · Goals · Settings**.
- App shell is fixed; only the content `main` scrolls internally (viewport architecture in §9). Large‑title headers that collapse on scroll (iOS‑native feel), safe‑area aware.

### 5.2 Screens
- **Home** — today's minutes vs daily goal ring, current streak, "Today's plan" (exam smart‑plan), and a horizontally‑scrollable rail of **active goal worlds** (each a live SVG card; tap → focus view with a big world + "Revise now").
- **Timer** — big dial, goal selector, Pomodoro/stopwatch toggle, live world preview growing as you go, end‑of‑session rating + notes.
- **Stats** — heatmap, subject split, trend, time‑of‑day, achievements grid, exam countdowns.
- **Goals** — manage subjects/goals, templates, per‑goal settings (world type, mode, target, accent, tags, notes, resources, archive).
- **Settings** — theme, accent, daily goal, Pomodoro config, celebration intensity, sound, decay toggle, export/import, backup reminder, APP_VER display.

### 5.3 Design system (tokens, consistency)
- **Tokens** as CSS custom properties: spacing scale, radii, elevation, type scale, motion durations/easings, and a semantic color layer (`--bg`, `--surface`, `--text`, `--muted`, `--accent`) mapped from theme + per‑subject accent.
- Themes: light / dark / auto (`prefers-color-scheme`) / AMOLED‑black. Accent is per‑subject so each subject *feels* distinct while staying in one system.
- **Motion language**: one spring for "pop/celebrate", one ease for transitions, consistent durations. All motion gated by `prefers-reduced-motion` and the intensity setting.
- Typography: system font stack (`-apple-system`) for native feel and zero web‑font weight.

### 5.4 Feedback: sound + haptic (iOS reality)
- **Haptic**: `navigator.vibrate` does **not** exist in iOS WebKit. Use the hidden `<input type="checkbox" switch>` + programmatic `.click()` trick for a system haptic on iOS 17.4+/18. Wrap in `haptic()` with a settings gate.
- **Sound**: WebAudio one‑shots (soft chime on stage‑up, richer flourish on completion) — the only *reliable* alert channel on iOS. Ship a tiny built‑in synth (no audio files to cache).

### 5.5 Accessibility
- `-webkit-text-size-adjust:100%` (rotation text‑autosizing bug).
- Respect reduced motion; sufficient contrast in all four themes; hit targets ≥44pt; VoiceOver labels on interactive nodes and on each world ("Waves world, stage 5 of 8, 62% to mastery").

---

## 6. Technical architecture

**Stack: dependency‑free, no build step, single‑file app logic.** Vanilla JS + a tiny `h()` helper + a minimal reactive store. Rationale: offline‑first is trivial, the SW has almost nothing to cache, and there's no toolchain to break on device. (Charts hand‑rolled in SVG, so no Chart.js dependency — avoids the SW‑caching‑a‑CDN‑lib complexity IronLog had.)

**File layout** (the "single file" is the app logic; a PWA legally needs a few sidecars):
```
RevisionApp/
├─ index.html            ← the entire app (inline CSS + JS), the single file
├─ sw.js                 ← service worker (MUST be a real same-origin file; no blob/inline)
├─ manifest.webmanifest  ← PWA manifest
├─ icons/                ← icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon-180.png
├─ serve.mjs             ← Node HTTPS dev server for on-device LAN testing
├─ certs/                ← self-signed cert + local CA (gitignored)
└─ PLAN.md               ← this file
```

**Reactive core**
```js
const S = { /* in-memory state loaded from IDB on boot */ };
function render(){ /* re-render ONLY the active screen via h() */ }
function commit(mutator){ mutator(S); persist(S);         // write-through to IDB
                          invalidateRollups(); render(); } // targeted, memoized
window.__app = { S, db, buildExportData, applyImport, seedSynthetic, render, celebrate, APP_VER };
```
- **`window.__app` exposed from day one** — every automated preview test drives the app through it (like `__il`/`__game`).
- Full re‑render is scoped to the current screen; the heavy world SVGs update through a dedicated `updateWorld(goal)` that diffs stage and animates, so state changes don't repaint every world.

---

## 7. Data model (IndexedDB) — durability rules baked in

**Reference everything by id** (sessions→goalId→subjectId). Renames/edits then apply to all history for free; deletes are id rewrites/tombstones, not cascading rewrites.

```
DB "RevisionApp", version bumped only additively.

subjects:     { id, name, color, examBoard, icon, order, createdAt, edited }
goals:        { id, subjectId, name, worldType:'planet'|'forest'|'house',
                seed, mode:'target'|'endless', targetHours|stageHours,
                examDate?, confidence, vitality, tags[], notes, resources[],
                favorite, archived, order, createdAt, edited }
sessions:     { id, goalId, subjectId, start, end, durationSec,
                kind:'pomodoro'|'stopwatch'|'manual', rating?, notes, createdAt }
reviews:      { id, goalId, dueDate, intervalDays, ease, lastReviewed }   // spaced-rep
achievements: { id, type, unlockedAt, goalId? }
kv:           { key, value }   // APP_VER, theme, accent, dailyGoalMin, pomodoro,
                               // xp, streak{count,lastDay,freezes}, soundOn, decayOn,
                               // deadSeeds[] (tombstones), schemaVersion, lastBackupAt
```

**Durability rules (from the landmines — these made IronLog bulletproof):**
- **Additive schema only.** New fields never remove old ones.
- **Import fills missing fields via `{...defaults, ...record}`** so old backups load into new versions cleanly.
- **Seed/template migrations guarded by an `edited` flag** on user‑touched records (never clobber user edits on upgrade).
- **Deleted seed templates tombstoned** in `kv.deadSeeds` (included in backups) so boot backfill doesn't resurrect them.
- **Memoize hot per‑goal rollups** (total minutes, stage, readiness) with **explicit invalidation** on session write — a naive Σ inside a 12k‑session stress loop would wreck perf.

---

## 8. Persistence & JSON export/import

- Thin promise‑wrapped IndexedDB layer (`get/put/getAll/tx`), single versioned `onupgradeneeded` that creates stores + indexes (`sessions.by_goal`, `sessions.by_day`, `goals.by_subject`).
- **Export**: one JSON blob = `{ schemaVersion, exportedAt, appVer, subjects, goals, sessions, reviews, achievements, kv }`. Offer "Download backup" (Blob → `<a download>`), and copy‑to‑clipboard.
- **Import**: validate shape → per‑record `{...defaults, ...record}` → respect `deadSeeds` → write in **one transaction** → reload state.
- **Round‑trip integrity test** (automated): export → wipe → import → export again → compare with an **order‑insensitive JSON normalize** (spread‑defaults reorder keys, so a raw `stringify` compare false‑negatives — normalize/sort keys first).

---

## 9. PWA & iOS‑specific engineering (the landmine zone)

### 9.1 Viewport — the worst offender; do NOT improvise
Reproduce IronLog's **confirmed‑fixed** architecture; do not regress to `dvh`/`innerHeight` sizing:
- App shell: `body{ position:fixed; inset:0 }` — **no height units anywhere**. The document itself never scrolls, so Safari's collapsing chrome can't reflow anything.
- Content scrolls inside an internal `main{ overflow:auto; -webkit-overflow-scrolling:touch }`.
- A **grow‑only "healer"** that, in standalone mode, targets `screen.width/height` chosen by orientation media query (the *only* honest dimensions on iOS — `innerHeight`/`visualViewport.height`/`100dvh` can all under‑report by ~93pt on iPhone 17). Cap growth ~140px; add **explicit home‑indicator clearance** because the bottom inset reports 0 in the bug state.
- `viewport-fit=cover`; use `env(safe-area-inset-*)` for padding (top inset *is* honest even when heights lie).
- `html{ -webkit-text-size-adjust:100% }` to kill landscape→portrait font inflation.

### 9.2 Keyboard panning
iOS pans the page on focus and can leave it panned after dismissal:
```
focusin  → target.scrollIntoView({block:'center'})   // inside the internal scroller
focusout → main.scrollTo(0,0)
```

### 9.3 Haptics & notifications — set expectations correctly
- **Haptics**: no `navigator.vibrate`. Hidden `<input type=checkbox switch>` + `.click()` = a real system haptic (iOS 17.4+). This is the *only* vibration path.
- **Notifications**: reliable reminders are **not possible in a fully‑local PWA**. Web Push on iOS needs HTTPS + Home‑Screen install (iOS 16.4+) **and a push server**, and iOS **freezes backgrounded page JS** so timer‑driven local notifications never fire. → Ship **in‑app agenda/reminders** now; document an *optional* push‑server module as a clearly‑labeled later add‑on, never a core promise.

### 9.4 Service worker & offline
- `sw.js` is a **real same‑origin file** (no blob/inline registration — iOS rejects those).
- **Network‑first** fetch handler: always fresh when online, full offline fallback from cache. Side effect: offline serves a stale copy — hence version discipline below.
- SWs require a **secure context**: `https://` or `localhost`. Over a LAN IP the SW won't register → we serve dev over **HTTPS** (§10).

### 9.5 Version discipline (non‑negotiable)
The phone runs stale copies constantly (SW cache when the dev server is off; iOS resumes standalone webviews without reloading).
- **Bump `APP_VER` on every change**, shown in Settings.
- **Never debug a "still broken" report** until the version on‑device is confirmed: server up → force‑quit → relaunch → check Settings. If a fix "didn't arrive", it almost certainly was never loaded.
- `viewport-fit=cover` + `apple-mobile-web-app-*` metas are baked at Add‑to‑Home‑Screen time; changing them requires **remove + re‑add** the home‑screen icon.

---

## 10. Dev & deploy workflow

### 10.1 Local HTTPS server for on‑device testing (Windows → iPhone over LAN)
SW + install want HTTPS on the LAN IP. Using confirmed‑present OpenSSL 3.5.7 + Node 24.18:
1. Generate a local CA + a server cert for the Windows machine's LAN IP (SAN = the `192.168.x.x` address).
2. `serve.mjs` = Node `https` static server on `0.0.0.0:<port>` serving the project, correct MIME types, no‑cache headers in dev.
3. On the iPhone: install the CA profile (Settings → General → VPN & Device Management), then enable full trust (Settings → General → About → Certificate Trust Settings). One‑time.
4. Visit `https://192.168.x.x:<port>` in Safari → Share → **Add to Home Screen**.

### 10.2 Writing the code (harness‑safe, from the playbook)
- **Never** big Bash heredocs (they get mangled — `unexpected EOF` mid‑content). Write chunks to scratchpad with the Write tool, then `cat part1 part2 >> target`. Never heredoc >50 lines.
- **Never** bulk‑edit source with PowerShell `Get-Content -Raw` + `Set-Content` (PS 5.1 ANSI read → em‑dash mojibake; `-Encoding utf8` then adds a BOM). Use the **Edit tool**, or `[System.IO.File]::ReadAllText/WriteAllText` with `UTF8Encoding($false)`.
- Watch reserved‑word variable names in any shader‑ish code — N/A here since we're SVG, but the general rule (avoid `active`, `filter`, `input`, `output`, `sample`) stays.
- To locate a syntax error in the inline script: fetch page source, inject the extracted JS as a `<script>`, catch the window `error` event for lineno/col, map back to the file line.

### 10.3 Debug handle
Expose `window.__app` from the first commit; drive all automated testing through it.

---

## 11. Testing & QA

### 11.1 Functional loop (per feature batch)
`preview_eval`‑click every tab; after each batch verify boot (`!!window.__app`) and zero console errors **in a fresh tab** (see artifacts below).

### 11.2 Stress test (the IronLog bar)
- Inject ~600 synthetic goals worth of sessions (~12k rows) into IndexedDB in **one transaction**, reload, time each tab render — **all <70ms**.
- Worlds must stay smooth: confirm world SVGs re‑render on stage change only, not per frame.
- Export → import round‑trip with order‑insensitive normalize compare (§8).
- Wipe test data via `indexedDB.deleteDatabase` **from a different same‑origin page** (open connections block deletion), then verify a clean boot.

### 11.3 Preview‑environment artifacts (don't chase ghosts)
- **Hidden tab** freezes CSS transitions at their *start* values and throttles 1s intervals to ~1/min → check `document.visibilityState` **first** when UI looks stuck. Running CSS transitions override even inline styles; `getAnimations()` reveals them.
- `preview_resize` changes metrics **without** firing a resize event (real devices do) — dispatch `resize` manually to test listeners; don't conclude they're broken.
- **Screenshot timeout = occluded preview window** → restart the preview server for a fresh visible tab.
- `read_console_messages` returns a buffer that **survives reloads/navigations** → a fixed error keeps reappearing. Confirm fixes in a **fresh tab**, or register your own `window.onerror` array in the eval and read that.
- `body.textContent` includes inline `<script>` source — never use it to detect rendered error text.

---

## 12. Build phases (ordered, each with a verification gate)

> Each phase ends with: bump `APP_VER`, verify boot via `window.__app`, zero console errors in a fresh tab, commit‑point.

**Phase 0 — Scaffold & shell**
`index.html` with the fixed viewport architecture, `h()` helper, reactive store, bottom tabs, theme tokens, IDB open/upgrade, `manifest`, `sw.js`, icons, `serve.mjs` + certs. Gate: installs to Home Screen, boots offline, `window.__app` present, viewport correct on device.

**Phase 1 — Data spine**
Subjects/Goals/Sessions CRUD, id‑referencing, rollup memoization, export/import + round‑trip test. Gate: stress test passes, round‑trip clean.

**Phase 2 — Timer**
Stopwatch + Pomodoro, goal attribution, idle trim, end‑of‑session rating/notes → writes sessions, updates rollups. Gate: a session moves a goal's derived progress correctly.

**Phase 3 — Worlds (the payoff)**
SVG planet/forest/house renderers + mulberry32 seeding + stage tables; `updateWorld` diff/animate. Gate: worlds deterministic across reload/import; render <70ms with a screen full.

**Phase 4 — Progression & celebration**
Stage‑up detection, celebrate() (confetti + haptic + sound + toast + XP), achievements, streaks, daily goal ring. Gate: crossing a stage fires exactly one celebration; achievements unlock once (idempotent).

**Phase 5 — Stats**
Hand‑rolled SVG heatmap, subject split, trend, time‑of‑day, achievements grid. Gate: numbers reconcile with raw sessions; renders <70ms at stress scale.

**Phase 6 — Premium overlays**
Confidence EMA + spaced‑rep reviews, exam mode + smart‑plan, templates (GCSE/A‑Level/IB/Uni), vitality/decay (opt‑in), full customization (themes, accents, intensity, sound, world type). Gate: smart‑plan sums to the daily goal; decay never reduces `p`.

**Phase 7 — Polish & harden**
Reduced‑motion paths, VoiceOver labels, AMOLED theme, backup reminders, empty states, onboarding, final landmine sweep (grep for `? node : null`, confirm APP_VER bump flow, re‑run full stress + round‑trip). Gate: the full Landmine Compliance Checklist passes on device.

---

## 13. Risks & open decisions

| Risk / decision | Recommendation |
|---|---|
| Time‑gaming a running timer | Idle trim + manual flagging; it's a personal tool, keep friction light. |
| Decay demotivating | Off by default; cosmetic‑only; never touches progress. |
| Worlds getting visually samey | Seeded variety + weather/day‑night overlays + overflow tiers; add more world types later (city, aquarium, garden, mountain). |
| Reminder notifications expectation | Be explicit: in‑app agenda now; push server is an optional later module. |
| Target‑hours estimation is guesswork | Provide template estimates + endless mode for anything you can't estimate. |
| Chart dependency vs offline | Hand‑roll SVG charts — no CDN lib to cache, no SW complexity. |

**Two choices worth your call before Phase 3** (defaults chosen if you don't weigh in):
1. **World set** — ship all three (planet/forest/house) in MVP *(default)*, or start with one and add the others in Phase 6?
2. **Vitality/decay** — ship as an opt‑in setting *(default)*, or defer entirely to a later phase?

---

## 14. Landmine Compliance Checklist (ship‑gate)

**From `dev-workflow-playbook`:**
- [ ] No Bash heredocs >50 lines; large files assembled via Write‑chunks + `cat`.
- [ ] `h()` nesting ≤3 levels; boot verified (`!!window.__app`) after every batch.
- [ ] No `append(cond ? node : null)` anywhere (grep before ship).
- [ ] Source never bulk‑edited via PS `Get-Content -Raw`/`Set-Content`; Edit tool or UTF8‑no‑BOM writer only.
- [ ] `window.__app` exposed from day one; all automated tests run through it.
- [ ] Stress test: ~12k rows in one tx, every tab <70ms.
- [ ] Export→import round‑trip with order‑insensitive normalize compare.
- [ ] Test‑DB wiped from a *different* same‑origin page, clean boot verified.
- [ ] Console‑buffer / hidden‑tab / resize‑event / screenshot‑timeout artifacts accounted for (fresh‑tab verification).
- [ ] `APP_VER` bumped every change; "still broken" never debugged before on‑device version confirmed.

**From `ios-web-landmines`:**
- [ ] Viewport = `body{position:fixed;inset:0}` + internal‑scroll `main` + grow‑only healer to `screen.*` in standalone; **no** dvh/innerHeight sizing; home‑indicator clearance added.
- [ ] `-webkit-text-size-adjust:100%`; `viewport-fit=cover`; safe‑area insets used.
- [ ] Keyboard: focusin scrollIntoView(center) / focusout scrollTo(0,0).
- [ ] Haptic via hidden `<input type=checkbox switch>` `.click()`; **no** reliance on `navigator.vibrate`.
- [ ] Sound is the reliable feedback channel; notifications not promised for local‑only.
- [ ] `sw.js` real same‑origin file, network‑first; served over HTTPS for on‑device SW/install.
- [ ] Data: reference‑by‑id, additive schema, `{...defaults, ...record}` import, `edited`‑guarded seed migrations, tombstoned deleted seeds, memoized rollups with explicit invalidation.
