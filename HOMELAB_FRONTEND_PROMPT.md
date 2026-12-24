# Build the front end of a social network for homelabs

You are the lead engineer and designer. Build the complete, production-quality **front end** of the web app described below, in this repository, in one run. The real back end comes later, so build against a typed API contract and a realistic mock of it. Swapping the mock for the real API must need no changes to any screen.

You have the owner's permission to finish this without their input. Work until section 16 is met. Once the repository in section 0 works, do not stop to ask questions: choose the simpler option, record it in `docs/decisions.md`, and carry on.

Open `demo.html` before you design anything. It is attached, or already in the repository. It is an early click-through demo. Keep its idea (your server drawn as a rack) and its visual character. Do not copy its code.

---

## 0. Set up the repository first

1. If this session already has an empty or new repository for this project, use it. Otherwise create a new **private** GitHub repository called `homelab` on the owner's account, or `homelab-app` if that name is taken.
2. Put this file in the root and the demo at `reference/demo.html`. Add a `.gitignore` for Node, build output, test reports and `.env` files. Commit, and push to `main`.
3. Confirm that the push worked. **If you cannot create or push to a repository, stop and say so straight away.** Do not build with nowhere to save the work.

Never touch any of the owner's other repositories. The owner will run this on Windows, so every script must work there as well as here. If a browser or tool cannot be installed in this environment, carry on and list the checks you could not run.

---

## 1. The product

**One sentence:** show what you run at home, see what people with a setup like yours run, and find out what they gave up on.

**Who it is for:** people who run servers at home, from one Raspberry Pi to a full rack. Many are private by nature, dislike tracking, and will read your source code.

**The problem:** people post their setup on Reddit and it is gone in a day. Nobody can easily answer "what do people with a setup like mine run, and did they keep it?"

**Rules that shape everything:**

1. **Useful with zero other users.** A person's own rack page must be worth making and sharing on day one.
2. **It never connects to anyone's server.** People type in or paste what they want to show.
3. **Follow apps, not only people.** One person adding an app is noise. Many people doing it is useful.
4. **Quiet by default.** Notify straight away only when it is about you: someone copied from your rack, replied to you, or followed you. Everything else goes in one weekly roundup.
5. **Honest numbers.** Never show a trend from a small group. If fewer than 20 racks back a figure, say there isn't enough data yet. Keep that threshold in one config value.
6. **Privacy is a feature.** Never ask for or display IP addresses, hostnames, domains, ports, exact versions, or locations.

The name is undecided. Use "Homelab" as a working name, defined once in `app.config.ts` and used everywhere from there, including the manifest and metadata.

---

## 2. Your team: you are the only Opus

You are the **lead agent, running on Opus**. You own architecture, design direction, the API contract, integration and final judgement. You may run **up to 10 subagents at the same time** to complete, review and test work.

**Hard rules:**

- Every subagent runs on **Sonnet or Haiku**. Never start a subagent on Opus or any other model.
- Set the model explicitly **every time**: in the agent's definition file, and in the call that starts it. A subagent with no model set can inherit yours.
- Do not use forks of yourself, because a fork runs on your model.
- Subagents must not start subagents of their own.
- Never have more than 10 running at once. Fewer is fine. Do not invent work to fill slots.
- Do small jobs yourself. Delegate when a job is self-contained and worth the handover.

**First step after section 0:** check that these exist in `.claude/agents/`. Create any that are missing, one Markdown file each, with `name`, `description`, `model` and `tools` in the frontmatter. If newly written definitions are not picked up in this session, start a general-purpose subagent with the model set in the call and paste the role in as its brief.

| Agent | Model | Job | May edit code |
|---|---|---|---|
| `ui-builder` | sonnet | Components and screens from your spec | Yes, own folders only |
| `data-builder` | sonnet | API client, mock server, seed data, offline queue | Yes, own folders only |
| `pwa-builder` | sonnet | Manifest, service worker, install, push scaffolding | Yes, own folders only |
| `test-writer` | sonnet | Unit, component and end-to-end tests | Test files only |
| `a11y-reviewer` | sonnet | WCAG 2.2 audit, keyboard and semantics | Fixes only, on its own branch |
| `security-reviewer` | sonnet | Injection, headers, secrets, privacy, contract authorisation | Fixes only, on its own branch |
| `design-critic` | sonnet | Looks at screenshots against section 4 | Fixes only, on its own branch |
| `code-reviewer` | sonnet | Correctness, dead code, duplication, types | Fixes only, on its own branch |
| `viewport-checker` | haiku | Runs the screen-size matrix, reports overflow and clipping | Fixes only, on its own branch |
| `copy-checker` | haiku | Plain wording, consistency, placeholder text, broken links | Fixes only, on its own branch |

You may run several copies of a role, within the limit of 10.

**How to delegate well:**

- Give each subagent the goal, the exact files it owns, the contract it must follow, what done means, and what to report back. It cannot see your conversation.
- Two agents must never edit the same file at once. Split by folder, or give each its own git worktree.
- Settle the design tokens, API contract and folder structure **yourself, before** any parallel building starts.
- Reviewers report findings with file, line, how to reproduce, and severity. They may then fix a finding on their own branch and open a pull request (section 15).
- Whoever wrote the code never reviews it.
- Check claims yourself. "Tests pass" counts only when you have seen the output.

---

## 3. Technology

Before installing anything, check the current stable version and official docs. Do not rely on memory for versions or APIs, and confirm that every package name is real and maintained.

- **TypeScript** in strict mode. No `any`, and no `@ts-ignore` without a written reason.
- **React with React Router in framework mode**, server-rendered. Public pages must arrive as real HTML so that they load fast, work in search, and preview properly when shared.
- **React Aria Components** for complex controls (dialog, combobox, menu, tabs), styled entirely by us.
- **Plain CSS** with CSS Modules, custom properties, cascade layers and container queries. No Tailwind and no pre-styled component kit: they pull the result towards the look we are avoiding.
- **Zod** schemas as the single source of truth for data. Derive the TypeScript types and an **OpenAPI 3.1** file from them.
- **TanStack Query** for client-side server state. No global state library unless you can justify it in `docs/decisions.md`.
- **MSW** for the mock API, in the browser and in tests.
- **Vitest**, **Testing Library**, **Playwright**, **axe-core** and **Lighthouse CI**.
- **ESLint** (with accessibility rules), **Stylelint** and **Prettier**.
- **Docker**: a small multi-stage image running as a non-root user, plus a `compose.yaml`. This audience will expect to self-host it.

If two of these do not work together at current versions, choose the closest well-supported alternative and record why. Keep dependencies few: each one needs a reason.

---

## 4. Design: it must not look AI-made

AI-made sites look alike because nobody made any choices, so the defaults show. Every visual choice here must have a reason that comes from the subject: **server racks, patch panels, cable colours, equipment labels**.

### Direction

- **The rack is the picture.** Each app is a rack unit with a coloured tab, a faceplate and vents. Opening one slides out a drawer with its details. It has to be recognisable as a rack at a glance and pleasant to use on a phone.
- **Colour:** flat patch-cable yellow is the dominant ground, charcoal is the hardware, and one strong blue is for actions.
  - Light: ground `#ffd22e`, ink `#17150c`, panel `#ffffff`, action `#1447d4`
  - Dark: ground `#2a2306`, ink `#fff3c4`, panel `#3a310c`, action `#9db8ff`
  - Hardware in both: `#24262b`, `#363940`, `#454952`
  - Treat these as a starting point. Measure every pairing and adjust any that fails contrast.
- **Yellow is for the shell and key moments.** Long reading and dense lists sit on the panel colour, so the app does not tire the eyes.
- **Type:** Archivo (variable), self-hosted and subset, using its width axis for headings the way equipment labels do. Define a proper type scale. No more than one other typeface, and only with a reason.
- **Layout:** left-aligned, on a real grid, with varied section shapes. Density suits the audience: these people like information.
- **Motion:** only where it explains something, such as a unit sliding into the rack. Under 250 ms, and never required to understand what happened.

### Do not use

- Purple, indigo or blue-to-purple gradients, gradient text, glows, blurred blobs, glassmorphism
- A centred hero with two buttons and three identical feature cards
- Everything in rounded cards with the same soft shadow, or cards inside cards
- Coloured bars down the side of cards, tiny spaced-out capitals above headings, "01 / 02 / 03" numbering
- Emoji as icons, sparkle icons, stock illustrations, AI-made images
- Fade-and-slide on every section as you scroll
- Inter, Roboto or a system font by default
- Invented testimonials, user counts, press logos or awards
- Hype wording: "unlock", "supercharge", "seamless", "elevate", "effortless", "all-in-one"

### The details that show someone cared

- Designed **empty, loading, error, offline, not-found and no-permission** states for every screen. Each says what happened and what to do next.
- Skeletons that match the real layout, shown only if loading takes longer than about 300 ms.
- Works with a 2-character name, a 40-character name, 1 app and 120 apps.
- Real plurals, real dates in the viewer's locale, no "1 apps".
- Hover, focus, active, disabled and busy states on every control.
- Undo instead of "Are you sure?" where the action can be reversed.
- A drawn icon set and favicon in one consistent style, as SVG.
- A print stylesheet for the rack page.

### Wording

Plain English, short sentences, sentence case, "you" and "your". Buttons say what they do ("Add to rack"). Errors never blame the person. Use British/Irish spelling.

### Process

Before building screens, write `docs/design.md` with the tokens, type scale, spacing, and a short reason for each main choice. Build the **rack page** first, take screenshots at phone and desktop sizes, have `design-critic` review them, and revise. Only then build the other screens to match.

---

## 5. Screens

Every screen works on a phone, a laptop and a large monitor, signed out where it makes sense, and with JavaScript still loading.

**Public**

1. **Home:** says what this is in one sentence, shows a real interactive rack that people can change **without an account**, and offers a way to keep it by signing up.
2. **Rack page** `/@handle`: the rack, hardware summary, short bio, recent changes, what they stopped using and why, follow, compare, share, report.
3. **App page** `/apps/:slug`: what it does, how many racks run it, what it is often run with, what people moved to or from, why people keep it or drop it, similar apps, link to the official project.
4. **Explore:** search and filter by app, hardware type, size of setup and purpose. Filters live in the URL.
5. **Compare** `/compare/:a/:b`: shared apps, differences, and suggestions.
6. **About, Privacy, Terms, Accessibility statement, Changelog.** Mark legal text clearly as a draft needing review.

**Signed in**

7. **My rack editor:** add, edit, remove and reorder. New apps go to the **top** with a "New" mark. Show a preview of how others see it.
8. **Add an app:** fast search over the catalogue, plus a custom entry when it is missing.
9. **Import from Docker Compose:** see section 6.
10. **Want to try:** a saved list, with where each idea came from. "Installed it" moves the app into the rack and credits the person it came from.
11. **Weekly roundup:** built from the person's own rack. What similar setups added, what they are leaving, what people they follow changed. One page, never endless.
12. **Notifications:** only things about you, grouped, with controls per type.
13. **Invite:** a personal link and code, with a clear statement of what both people get (extra rack themes). No contact uploads, no pressure, no misleading counts.
14. **Settings:** profile, visibility (public, link only, private), appearance, accessibility, notifications, blocked people, export my data, delete my account.
15. **Sign in and sign up:** passkeys first, email link as the alternative. Allow paste and password managers everywhere. Never a puzzle CAPTCHA.
16. **First run:** rack made in under two minutes, every step skippable, ending on a page worth sharing.

**Moderation (basic):** report, block, mute, and a simple review queue screen behind a role check.

---

## 6. Features that need extra care

**Import from Docker Compose.** People paste or drop a `compose.yaml` and get their apps matched to the catalogue.

- Parse it **entirely in the browser**, in a Web Worker, with a safe YAML parser. Limit the size, and guard against alias expansion attacks.
- Keep **only** image names. Discard environment values, volumes, ports, labels, hostnames and comments immediately.
- Never send, log, store or cache the pasted text. Clear it from memory and from the field afterwards.
- Say this next to the box in plain words, and prove it with a test that watches network requests and storage.
- Show the matches for the person to confirm. Nothing is added without a tick.

**Privacy guard.** Any free-text field checks for things that look like IP addresses, domains, email addresses, tokens or keys, and warns before saving. The person can still choose to save, except for things that look like keys or passwords. The server must repeat this check, so record it in the contract. Add a gentle note when someone publicly lists a password manager or a remote-access tool.

**Sharing.** Each rack has a proper link preview: an image drawn from the rack, title and description. Offer copy link, the system share sheet where it exists, a downloadable image, and a README badge. Private racks must never produce a preview.

**Reordering.** Drag and drop is an extra. Move up, move down and move to top buttons must always exist and must announce the new position.

**Why people drop things.** When removing an app, optionally ask why, with a short list of reasons and a free-text line. This is the data nobody else has, so make it quick and never block the removal.

**Rack themes and appearance:** a few hardware finishes. Every one must pass contrast.

---

## 7. Built for the back end that comes later

- One module, `src/api`, is the only place that talks to the network. Screens never call `fetch`.
- Define an `ApiClient` interface from the Zod schemas. The mock and the real client both satisfy it. An environment variable picks which one is used.
- Validate every response at the boundary. A malformed response shows a proper error state and never crashes the page.
- Contract conventions: versioned under `/v1`, JSON, cursor pagination, errors as `application/problem+json` (RFC 9457), UTC ISO 8601 timestamps, opaque string IDs, `ETag` and `If-Match` for edits, `Idempotency-Key` on creates, and clear rate-limit responses.
- Sessions use `HttpOnly`, `Secure`, `SameSite` cookies. **Never put tokens in localStorage.** Include CSRF protection in the contract.
- For **every** endpoint, write down who is allowed to call it and on whose data. Hiding a button is not security: the server must check.
- The mock behaves like a real service: realistic delays, pagination, validation errors, 401, 403, 404, 409, 429 and 500, and a developer panel to force each one. The panel must not ship in production builds.
- Seed about 60 catalogue apps with real names and accurate one-line descriptions, and about 40 clearly fictional people with varied racks. Label seeded data in the interface while the mock is on. Do not use the logos of real projects: use our own coloured tabs.

**Write `docs/backend-handoff.md`** covering: the OpenAPI file and how it is generated, a proposed PostgreSQL schema with indexes and constraints, an authorisation table per endpoint, background jobs (weekly roundup, trend totals, image previews, push), how trend figures are calculated and the minimum group size, data retention and deletion, rate limits, and a suggested build order. Suggest a stack that one person can run in Docker, but do not build it.

---

## 8. Progressive web app

- **Manifest:** `id`, `name`, `short_name`, `description`, `start_url`, `scope`, `display: standalone`, theme and background colours, 192 and 512 icons plus maskable versions, app shortcuts, and **both narrow and wide screenshots** for the richer install screen.
- **Service worker** built with Workbox: precache the versioned shell, use stale-while-revalidate for the catalogue and fonts, and network-first for people's data with a clear "saved copy from…" label.
- **Never** let one account's cached data reach another. Clear private caches and IndexedDB on sign-out.
- **Offline:** open your own rack, view recently visited racks and edit your own. Queue edits in IndexedDB and show them as waiting.
- **Syncing:** do not depend on Background Sync, because iOS support is lacking. Replay the queue when the app opens, returns to the front or comes back online. Handle conflicts by showing both versions.
- **Updates:** tell the person a new version is ready and let them choose when to reload. Never reload while they are typing. Include a documented way to switch off a bad service worker.
- **Install:** offer it only after someone has got value, such as finishing a rack, and remember a "no". Use the browser prompt where it exists. On iOS, show short Add to Home Screen steps, since no prompt can be triggered there.
- **Push:** build the permission flow and the worker handler, with the server side left to the contract. Ask only after a tap and with a reason. On iOS it works only in the installed app, so explain that instead of showing a dead button.
- Respect safe areas, the on-screen keyboard and the back gesture. Accept shared text through `share_target` where it is supported.

---

## 9. Screens and devices

Design for the phone first, then use the extra room properly. A desktop layout must not be a stretched phone. Prefer container queries and fluid sizes. Set breakpoints where the content needs them, not by device name.

- **Phone:** bottom navigation within thumb reach, the rack full width, details in a sheet.
- **Tablet and small laptop:** navigation rail, rack beside details.
- **Desktop:** rack, details and context side by side, with keyboard support.
- **Ultrawide:** cap the reading width and use the space for comparison, without huge gaps.

Test this matrix:

| Size | Why |
|---|---|
| 320 × 568 | Smallest supported, and matches 400% zoom on a 1280 screen |
| 360 × 800, 390 × 844, 414 × 896 | Common phones, about 9:19.5 to 9:20 |
| 844 × 390 | Phone on its side |
| 768 × 1024, 820 × 1180, 1280 × 800 | Tablets, 3:4 and 16:10 |
| 1366 × 768, 1536 × 864 | Common laptops, 16:9 with little height |
| 1920 × 1080, 2560 × 1440 | Desktop monitors |
| 3440 × 1440 | Ultrawide, 21:9 |

At every size: no sideways page scroll, nothing cut off, no overlapping controls, no text under 13 px, and nothing hidden behind sticky bars or the keyboard. Support touch, mouse, trackpad, pen and keyboard. Nothing may depend on hover. Test in Chromium, Firefox and WebKit.

---

## 10. Accessibility

The target is **WCAG 2.2 level AA in full**, plus the AAA items marked below. Build it in from the first component. Do not add an accessibility overlay widget: fix the page instead.

**Structure:** semantic HTML first, ARIA only where HTML cannot do it. Landmarks, one `h1`, headings in order, skip link, `lang` set, a unique title per page. On route changes, move focus sensibly and announce the new page.

**Keyboard:** everything works without a mouse, in a logical order, with no traps. Dialogs hold focus and return it. Any single-key shortcuts can be turned off, and there is a list of shortcuts.

**The WCAG 2.2 additions:**

- Focused items are never hidden behind sticky bars (2.4.11, and aim for 2.4.12 AAA)
- Focus indicator at least 2 px thick with 3:1 contrast between states (2.4.13 AAA)
- Every drag action has a no-drag alternative (2.5.7)
- Targets at least 24 × 24 CSS px (2.5.8); aim for **44 × 44** on touch
- Help is in the same place on every page (3.2.6)
- Never ask for the same information twice in one process (3.3.7)
- Signing in needs no memory test or puzzle (3.3.8)

**Seeing:** text contrast 4.5:1, large text and interface parts 3:1. Never use colour alone, so rack units also have names and icons. Works at 200% text size, 400% zoom and with WCAG text spacing. Works in Windows High Contrast (`forced-colors`).

**Screen readers:** the rack is read as a named list with useful labels, for example "Jellyfin, media server, 2 of 7, expanded". Status messages use polite live regions. Decorative parts are hidden. Any chart has a text or table equivalent.

**Forms:** visible labels, correct `autocomplete` and input types, errors in text beside the field and linked to it, a summary for long forms, and nothing lost on a failed submit.

**Preferences, in Settings and remembered:** theme (system, light, dark), high contrast, reduced motion, text size, extra spacing, underlined links. Start from the system settings (`prefers-color-scheme`, `prefers-contrast`, `prefers-reduced-motion`). Avoid a flash of the wrong theme on load.

**Thinking and reading:** plain words, consistent navigation, no time limits, no autoplay, no flashing.

**Language:** keep all wording in message files, use logical CSS properties, and format dates and numbers with `Intl`, so that translation and right-to-left can come later.

**Testing:** run axe on every screen in every state and theme, plus keyboard-only end-to-end tests. Automated checks catch only part of this. Write `docs/accessibility-manual-tests.md` with the steps for a person to run using NVDA, VoiceOver and TalkBack, and **do not claim those were done**. The accessibility statement must say honestly what has and hasn't been tested.

---

## 11. Speed

Set these as budgets that fail the build:

- **LCP** 2.5 s or less, **CLS** 0.1 or less, on a mid-range phone profile with slowed network and CPU. **INP** 200 ms or less is the real-world target; use Total Blocking Time under 200 ms as the lab stand-in.
- First-load JavaScript for public pages under **130 KB** compressed. Split code by route.
- Lighthouse of at least 95 for performance, accessibility, best practices and SEO on Home, Rack and App pages.

Self-host and subset fonts, with matched fallbacks to avoid layout shift. Give all media fixed dimensions. Virtualise only genuinely long lists, and keep them accessible. Load no third-party scripts.

---

## 12. Security and privacy

- No secrets in the client. Anything in a build-time public variable is public.
- Strict **Content Security Policy** with nonces and no `unsafe-inline` scripts, plus HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy` and `frame-ancestors`. The README badge must be a plain image, so it needs no framing exception.
- Treat all people's text as text. No `dangerouslySetInnerHTML`. Allow only `https:` links, with `rel="noopener noreferrer nofollow ugc"`.
- Redirect only to allowed internal paths after sign-in.
- Validate in the client for kindness, and assume the server validates for safety.
- No analytics by default, no tracking cookies, no fingerprinting, and so no cookie banner. If counting visits is wanted later, use something self-hosted and cookie-free.
- Pin dependencies with a lockfile, run an audit, and fail on high-severity problems that affect the shipped app.
- Data export and account deletion are real screens in the contract, not a contact address.
- Do not log personal data. Error pages show a reference code, never a stack trace.

---

## 13. Code quality

- Organise by feature. Small modules, clear names, no dumping-ground `utils` file.
- Comments explain why, not what. No commented-out code, no leftover TODOs, no dead files, no unused dependencies.
- No duplicated components with small differences. No component over about 200 lines without a reason.
- Error boundaries per route, so one failure never blanks the app.
- No fake buttons. Every control works against the mock, or it isn't there.
- Commit in small, sensible steps with clear messages, and push your branches often so that no work is lost.

---

## 14. Order of work

1. **Plan (you).** Read the reference, check current docs, and write `docs/plan.md`, `docs/decisions.md` and `docs/design.md`. Create the agents.
2. **Foundation (you).** Project set-up, tokens, Zod schemas, `ApiClient`, folder structure, linting, and the test and CI set-up.
3. **The proof (you, plus one or two builders).** Build the rack page fully: every state, phone and desktop, keyboard, dark mode, tests. Have it reviewed. This sets the standard for everything else.
4. **Build in parallel.** Mock API and seed data, public screens, signed-in screens, PWA layer, tests. Integrate often through pull requests, and keep `main` working.
5. **Review in parallel.** Accessibility, security, design, code, viewports and wording.
6. **Fix and check again.** Fix everything critical or high, and medium where reasonable. Have a **different** agent confirm each fix. Then continue with the improvement rounds in section 15.
7. **Finish (you).** Run everything from a clean clone, click through the main journeys yourself, look at the screenshots yourself, and write the docs.

Main journeys to cover end to end:

- Visitor changes the demo rack, signs up and keeps it
- Paste a compose file, confirm the apps, see the rack, share it
- Find someone, save an app from their rack, mark it installed, and they get the credit
- Edit offline, reconnect, and see it sync
- Remove an app with a reason
- Read the weekly roundup when there is plenty of data and when there is not enough
- Make a rack private and confirm that its page and preview are gone
- Export data and delete the account

---

## 15. Pull requests and continuous improvement

**Every change after the first commit reaches `main` through a pull request**, on its own branch, with one problem or feature per pull request.

**To merge, all of these must be true:**

1. At least **two subagents** have reviewed it, and neither of them wrote it.
2. Tests, type checks and linting pass. Never skip, delete or weaken a test to get there.
3. **You, the Opus lead, do the final review** by reading the actual changes, not only the summaries. Only you merge.

GitHub may not let one account approve its own pull request, so record each review as a comment: which agent, what it checked, and its verdict. If `main` breaks, fix or revert it before anything else.

**Improvement rounds.** Once the main build works, run rounds in which the testing and reviewing agents look for bugs, security problems, accessibility issues and anything else that could go wrong. Fix what they find through the process above, then check again.

**New features.** An agent that finds something of real value, or a fix for a big problem, writes a short proposal: the problem, who it helps, the size of the change, and the risks.

1. A different reviewing agent approves or rejects it.
2. If approved, it comes to you for the final decision. Nothing is built before that.
3. It must fit the product rules in section 1. Approve **at most five** in total, and put other good ideas in `docs/ideas.md`.

**When to stop.** Stop after two rounds in a row with nothing critical, high or medium, or after **six rounds**, whichever comes first. Do not invent work to keep going. If usage is running low, stop early: push everything, make sure `main` works, and finish the documents.

**Never allowed:** deploying, making the repository public, spending money, creating accounts, committing secrets, force-pushing `main`, touching other repositories, running a subagent on Opus, or running more than 10 at once.

---

## 16. Definition of done

- [ ] Every screen in section 5 exists, works against the mock, and has all its states
- [ ] Type check, lint, unit, component, end-to-end and accessibility tests pass from a clean clone
- [ ] The size matrix passes in three browser engines, with screenshots saved in `docs/screenshots/`
- [ ] No known critical or serious accessibility problems
- [ ] Speed budgets met, with the reports saved
- [ ] Installs as an app in Chromium, works offline, and updates without losing work
- [ ] The compose import test proves that nothing pasted leaves the browser or is stored
- [ ] Turning on the real API client needs only configuration
- [ ] `README.md` gets a new developer running in under five minutes, on Windows, macOS and Linux
- [ ] `docs/backend-handoff.md`, the OpenAPI file and the manual accessibility steps are complete
- [ ] Nothing from the "Do not use" list appears anywhere
- [ ] Every subagent ran on Sonnet or Haiku
- [ ] Everything is merged to `main`, which works from a clean clone
- [ ] `docs/status.md` says what is done, what is left and what to do next, so a new session can pick it up

**Finish with a short, honest report:** what was built, how to run it, the actual test and budget results, what you could not verify (real iPhones, real screen readers, real push), known problems, every pull request merged, every feature added that I did not ask for, decisions I should look at, and the three most valuable next steps. If something is incomplete, say so plainly. Never describe a check as passed unless you ran it and saw it pass.
