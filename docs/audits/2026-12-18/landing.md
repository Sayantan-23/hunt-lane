# Landing page audit — 2026-12-18

Read-only audit of the public site (`frontend-next/src/app/(web)/`, `src/styles/web/`), measured against the portfolio in `~/Projects/portfolio` as the quality bar (proportions, UX, structure, not only looks).

## Fix order

1. **Quick fixes, independent of any rebuild:** "Add to Chrome" only scrolls (HIGH 5) · OG/Twitter tags, favicon, robots, sitemap, `metadataBase` (HIGH 6) · mobile menu never closes (MEDIUM 7) · reduced-motion hydration mismatch (MEDIUM 8) · Contact dead end without `SUPPORT_EMAIL` (MEDIUM 13) · `<main>`, skip link, heading order (MEDIUM 14).
2. **Decide with the user:** follow the portfolio's look (e.g. sans-only, its colour) or only its proportions and rhythm.
3. **Rebuild the landing** on one container, one fluid type scale, one section rhythm and light + dark themes. Keep the parts listed in §3 below. Move the sub-pages onto the shared `subpage-header.tsx`.

---

## HuntLane landing audit, measured against the portfolio

Date: 2026-12-18. This was a read-only audit; no files were edited.
- HuntLane: http://localhost:8080 (dev server).
- Portfolio: the dev server that was already running at http://127.0.0.1:3000. A second server could not start because Next refused to run two at once.

---

### 1. The portfolio's system, as rules

| Concern | Rule (measured at 1440 unless noted) |
|---|---|
| Measure | One container: `width: min(100% - 2*--pad, 1320px)`, with `--pad: clamp(1.25rem, 4vw, 2.5rem)` (20–40 px, fluid). Every section hangs on the same left edge. |
| Type family | One sans (Manrope, weight 750 for display) plus one mono for labels (IBM Plex Mono at .72rem, tracking .14em, uppercase). No serif. |
| Type scale | Body 16/1.6. Lede `clamp(1.08rem, 1.5vw, 1.28rem)`, which is 20.5 px. h1 `clamp(2.8rem, 22cqi, 10rem)`, which is **147 px**. h2 `clamp(2.9rem, 8vw, 7.4rem)`, which is **115 px**. Row headings 1.4–3.8rem. Every size is a fluid clamp and none is a fixed px. |
| Hierarchy ratio | h1 is 9.2× body and h2 is 7.2× body; on mobile h1 is 46.8 px (2.9×). Display type has tight leading (.95–1.0) and negative tracking (-.05em). |
| Section rhythm | `.section { padding-block: clamp(4.5rem, 10vw, 8rem) }`, which is 72–128 px. A label (shape glyph plus mono name) sits above a two-line indented h2, followed by content. Each section has one signature effect. |
| Section count | Hero, shape strip, About, Experience, Toolkit (full-bleed dark band), Education (full-bleed tone band), the "See what I'm building" link, and a dark contact footer. That is 6 content blocks. Bands are full-bleed and never inset cards. |
| Hero | `min-height: calc(100svh - 4.25rem)` (832 of 900 px). Content fills it: the role line, the name, a lede at max 31rem, **2 CTAs** (one filled, one line), and a 3-item spec row. The art on the right is real interactive artwork, not product chrome. |
| Header | Full-width sticky bar, 68 px, with `color-mix` paper at 88% plus a blur. Brand on the left, centred nav with an active state (`aria-current`), and on the right the theme switch and one CTA. A 2 px scroll-progress bar sits on the bottom edge. On mobile the menu is a full-screen `<dialog>` with links at `clamp(2.2rem, 11vw, 3.4rem)`. |
| Theme | Light and dark are both first-class. A pre-paint head script follows the system or the saved choice, and the switch is in the header. Both screenshot sets look designed. |
| Motion | One entrance (the name letters) plus one effect per section. Everything sits under `prefers-reduced-motion: no-preference`. |
| Footer | Full-height dark close: a giant stepped line, the email, GitHub and LinkedIn rows, a form, and a thin colophon. |
| Basics | `<main id="main">` plus a skip link. Full OG and Twitter tags with a generated 1200×630 image. Favicon, robots and sitemap are present. CLS is 0.0002. LCP is the h1. Only 8 small client components; the rest is server-rendered. |

---

### 2. Where HuntLane's landing falls short

#### HIGH

1. **The type scale has no hierarchy.**
   - The h1 is 52.8 px (3.3× body) against the portfolio's 147 px (9.2×). Section h2s are 40–48 px (2.5×) against 115 px (7.2×).
   - On a 390 px phone the h1 is 32 px, so the LCP element is a steps-strip sentence, not the headline.
   - The largest type on the page is the decorative interstitial at 108 px, not the hero.
   - Files: `styles/web/landing.css:385` (`.hero h1 clamp(2rem,4vw,3.3rem)`), `:1509` (`.sec-head h2 clamp(1.9rem,3vw,2.55rem)`), `:1986`, `:2423`.
   - Fix: adopt one fluid display scale, for example h1 `clamp(3rem, 8vw, 7.5rem)` and h2 `clamp(2.6rem, 6vw, 5.5rem)`, and use it everywhere.
2. **The hero is mostly empty and the art is a fake-product collage.**
   - At 1440 the copy block covers y=355–620 of an 824 px hero. The remaining roughly 60% is a radial-gradient "atmosphere" plus five tilted mini mockups (popup, résumé, letter, board column, phone) with two floating stat badges.
   - That collage is the standard templated SaaS hero. At 1024 the phone is clipped off the right edge (`hl-1024-light-fold.png`). At 390 the mockups shrink to unreadable 8.5–10 px text.
   - Files: `components/web/landing/hero.tsx:63-103`, `landing.css:333-400` (`.hero::before` gradients at `:349`).
   - Fix: let the headline own the hero (large type plus lede, 2 CTAs, and a 3-fact spec row as the portfolio does), and show **one** real product surface at legible size, or none.
3. **The public site has no dark mode and no theme switch.**
   - `theme.css:9` says "Light-only v1". The app's `THEME_SCRIPT` still puts `.dark` on `<html>`, so a dark-OS visitor gets a light landing and then a dark app after login. All six dark screenshots are identical to the light ones.
   - Fix: add the `.dark` token block for `[data-theme-scope='web']` (map onto the app's dark tokens) and a header switch.
4. **There is no consistent left edge or section grammar.**
   - Capture is visual-left with the heading pushed right, Personas is left-aligned, Documents is centred, Track is an inset rounded card, the interstitial is centred, FAQ is left, and the closing is centred.
   - The container is a fixed 1180 px with fixed 28/18 px gutters (`theme.css:87`, `landing.css:56-60`, `:1304`), against the portfolio's 1320 px with a fluid pad.
   - Fix: one `.wrap` (`min(100% - 2*clamp(1.25rem,4vw,2.5rem), 1320px)`), every section head left-aligned on the same edge, and one label-plus-heading pattern.
5. **The "Add to Chrome" CTA does not install anything.**
   - Both instances link to the `#extension` anchor on the page: `hero.tsx:57` and `closing-section.tsx:45`.
   - A primary-level CTA that only scrolls breaks the promise in its label.
   - Fix: link to the store listing, or rename it to "See the extension" and demote it to a text link until there is a listing.
6. **Social, SEO and favicon basics are missing.**
   - There are no `og:*` or `twitter:*` tags and no OG image.
   - `/favicon.ico` and `/robots.txt` both return 404, and there is no sitemap.
   - `metadataBase` is hard-coded to `http://localhost:8080` (`app/layout.tsx:16`), and the root description is stale ("Ghost-proof job application tracker.", `:15`).
   - Fix: add `openGraph`/`twitter` metadata, `app/opengraph-image.tsx`, `app/icon.svg`, `robots.ts` and `sitemap.ts`, and set `metadataBase` from env. The portfolio's `app/` has all of these and can serve as the template.

#### MEDIUM

7. **The mobile menu is a `<details>` dropdown that never closes on its own.**
   - Measured: it stays open after Escape and after following a link to `/about`, because the layout persists across client navigation.
   - Targets are 40 px, below the 44 px guideline.
   - File: `components/layout/web/web-nav.tsx:34-44`.
   - Fix: a small client `SiteMenu` (Radix dialog, as the app already uses) that closes on route change and Escape, with 44 px targets and a full-screen panel as in the portfolio.
8. **There is a hydration mismatch when the visitor prefers reduced motion.**
   - Confirmed in the console: "A tree hydrated but some attributes of the server rendered HTML didn't match". It shows as the red "1 Issue" badge in the dev overlay.
   - Cause: `useReducedMotion()` is null on the server and true on the client, and its result picks the inline `style`.
   - Files: `components/web/landing/interstitial.tsx:49,74` and `pipeline-section.tsx:45,80,183`.
   - Fix: always render the motion values and turn them off in CSS with `@media (prefers-reduced-motion: reduce)`, or gate the branch on a mounted flag.
9. **The interstitial is a 629 px screen for one slogan.**
   - It has fixed `padding: 200px 0` (`landing.css:2279`), so the scroll reads as a dead zone between Track and FAQ.
   - Fix: delete it, or fold the line into the closing.
10. **Too many templated set-pieces are stacked together.**
    - The list: an icon-step row with lucide icons (`steps-strip.tsx`), a glow behind every visual (`.viz-glow`), the inset rounded dark panel with a ghost wordmark (`landing.css:1906-1925`), the kinetic interstitial, the FAQ accordion, a centred closing CTA, and a giant ghost "HUNTLANE" footer wordmark.
    - Each one is fine. Together they read as a SaaS template, against the portfolio's "one signature per section".
    - Fix: keep at most 3 signatures, for example the capture flip-deck, the Track board, and the closing line.
11. **The headline copy follows one formula.**
    - All 7 headings are a serif roman clause plus an italic indigo payoff: "Yours won't.", "one click.", "Every tailored draft.", "you.", "nothing goes cold.", "answered straight.", "stays warm."
    - That pattern-repetition reads as AI-written.
    - The hero headline is also abstract. "Applications go quiet." does not name the product category; the 16.5 px deck does all the explaining.
    - Fix: say what it is in the h1 (for example "Track every job application, and know when one has gone cold") and keep the italic accent to one place.
12. **The sub-pages share the shell but not the header grammar.**
    - The nav, footer and closing are shared, which is good.
    - The h1 sizes differ: About 60.8 px, Contact 46.4 px, FAQ and legal 54.4 px.
    - The h1 positions differ: About sits at top 328 with an art collage, the others at 201.
    - Contact is centred while the others are left-aligned.
    - There are four separate clamps: `subpages.css:32`, `pages/about.css:21`, `pages/contact.css:34`, `pages/legal.css:35`.
    - Fix: one `SubpageHeader` with one h1 clamp. `components/web/subpage-header.tsx` already exists, so reuse it on About and Contact.
13. **The contact page is a dead end when `SUPPORT_EMAIL` is unset.**
    - The page shows only "Contact HuntLane" and a "Read the FAQ" link (`app/(web)/contact/page.tsx:13-35`). This is what the dev stack shows right now.
    - Fix: give `SUPPORT_EMAIL` a default in `.env.example`, or hide the Contact link when no email is configured.
14. **Landmarks and headings are incomplete.**
    - The landing has no `<main>`: `app/(web)/page.tsx:24` is a `<div className="landing">`.
    - No public page has a skip link.
    - The footer column titles are `<h4>` straight after `<h2>` (`web-footer.tsx:23,30,37`).
    - Fix: change the div to `<main id="main">`, add a skip link in `WebShell`, and make the footer titles `<h2 className=...>` or `<p>`.
15. **Section spacing is fixed rather than fluid.**
    - Sections use `--sec-pad: 96px` (60 px on mobile; `landing.css:16,315`).
    - The interstitial (200 px) and the closing (`clamp(96px,12vw,148px)`) are separate one-offs.
    - Fix: use one `clamp(4.5rem, 10vw, 8rem)`.

#### LOW

16. **The type scale has sprawled.** `landing.css` uses 27 distinct `font-size` values, including 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14 and 14.5 px. Fix: collapse them to about 6 tokens.
17. **The page is heavily client-rendered.** 11 of 16 landing/mini components are `'use client'`, and the `motion` library is loaded for reveals that `IntersectionObserver` plus CSS already handles (`use-reveal.ts`). Dev-mode transfer was about 5.0 MB of JS against about 3.9 MB for the portfolio; this is not a production figure. Fix: return static sections to server components.
18. **The backdrop texture shows through behind text.** The fixed backdrop has a baseline rule every 160 px plus a multiplied paper-noise PNG (`landing.css:20-50`). The rules are visible crossing behind headings on the sub-pages (`hl-sub-about-1440.png`, `hl-sub-privacy-1440.png`) and the noise reads as blotchy. Fix: drop the rules and halve the noise.
19. **The nav lacks state.** It has no active link state (`aria-current`) and no scroll progress. Fix: mirror the portfolio's `.nav a[aria-current]`.
20. **Some copy is stale.** The FAQ says "Gemini drafts…" (`faq-section.tsx`), but the app now supports user-owned providers. The footer reads "© 2026" as hard-coded text. Fix: update both.
21. **One label repeats.** "Start free" appears 3 times (nav, hero, closing). That is fine, but nothing on the page carries a secondary "see it work" path. Fix: consider a short demo link.

Checks that passed:
- CLS was 0 on both sites.
- No broken internal links: all 8 public routes returned 200.
- Apart from the reduced-motion hydration warning, no console errors.
- The collage is correctly `aria-hidden`.
- The FAQ uses native `<details>`.

---

### 3. Recommendation: rebuild the landing page, keep the parts

**Targeted fixes are not enough for the landing page itself.** The main gaps are its foundations:
- the type scale (#1)
- the hero composition (#2)
- the container and alignment grammar (#4)
- dark mode (#3)
- the template set-pieces (#10, #11)

Fixing those touches almost every rule in the 2,818-line `landing.css` anyway. Patching would keep the collage and centring habits that make the page feel templated, while a rebuild against a written rule set (section 1, adapted to HuntLane's tokens) can be smaller than what exists now.

What to keep and reuse:
- `WebShell` and the route structure.
- The capture flip-deck and the Track board as the two product signatures.
- The mini components, shown one at a time at legible size.
- The FAQ data and the legal pages' content.

Suggested order:
1. Do the cheap, independent fixes now, without waiting for the redesign: #5, #6, #7, #8, #13, #14.
2. Write a short `web` design-rules doc (one container, one fluid scale, the section grammar, one signature per section, and the dark tokens), modelled on the portfolio's `globals.css`.
3. Rebuild the landing sections on that doc:
   - a hero that names the product,
   - 3–4 sections,
   - full-bleed bands,
   - the closing line.
4. Migrate the sub-page headers onto the same `SubpageHeader` and scale.

This decision is the user's to make. The design-direction choices (serif or sans, how far to follow the portfolio's look as opposed to its proportions) should be brainstormed with the user before anyone builds.
