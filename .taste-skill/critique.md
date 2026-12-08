# Redesign critique — CanvasCraft

## Landing page

ROUND 1
Seen in one second: a large type statement on a mostly quiet page, a small canvas card beneath it.
Idea (one sentence): On this page, the component library and style panel become the device that proves the builder works.
Live thing: the visitor can filter the command list with the keyboard, add blocks to a working mini-canvas, move its style sliders, and type a workspace name that is carried into the editor URL.
Layout words by section: hero=statement / commands=list / showcase=split / how-it-works=call-and-response / cta=full-bleed split.
Scores: design 5 → usability 7 → creativity 6 → content 6 → overall 5.9.
Caps applied: 4 FAILs (mono, contrast from a token collision, blank gaps, tablet overflow); cap design ≤ 6.
Top three problems:
1. `--accent` and `--muted` were overwritten by the shadcn HSL tokens, so the selected command row and the CTA were white on white — `desktop-page-01.jpg`, `desktop-page-02.jpg`. Fix: separate `--brand`/`--subtle-ink` from the shadcn variables.
2. The command list used monospace for IDs and counts, banned on a page — `desktop-page-01.jpg`. Fix: tabular figures in the text face; mono stays in the app screens only.
3. The hero gave 37% of the first screen to empty ground — `desktop-fold.jpg`. Fix: raise the h1 to 56px, add a real style-panel fragment on the right axis.

ROUND 2
Seen in one second: "Build websites. Skip the code." with a working panel on either side.
Scores: design 6.5 → usability 8 → creativity 7 → content 7 → overall 7.1.
Caps applied: no FAILs; design capped at 6.5 because the page carries interface fragments instead of photographs; creativity capped at 7 because the idea would also fit a competing builder.
Top three problems:
1. The selected command's 17px sentence was white on page white — `mobile-page-01.jpg`. Fix: move the sentence inside the accent block.
2. The live demo panel left a 400px blank stretch inside it — `desktop-page-01.jpg`. Fix: panel height 480px, content-driven.
3. A reveal wrapper could stay hidden in a full-page capture — `desktop-page-01.jpg`. Fix: 1200ms fallback that reveals content regardless of observer.

ROUND 3 (final)
Seen in one second: the headline, then a canvas fragment; five seconds in, a no-code builder with a live demo and an obvious action.
Idea: component library and style panel become the proof, not a screenshot.
Live thing: interactive command list, live mini-builder, workspace name carried into `/editor`.
Scores: design 6.5 → usability 8 → creativity 7 → content 7 → overall 7.1.
Caps applied: as round 2.
Top three problems:
1. No photographs or footage: defensible for a software product whose honest pictures are its own interface fragments. Six `data-ui` fragments carry the page.
2. No honest clip exists of a no-code canvas; no video is used rather than a stock stand-in.
3. The supporting sentence in the hero wraps with a short second line at 1440px — minor; phone layout is clean.

Final gate: `inspect.mjs` 0 FAIL / 2 WARN at 1440, 768, 390 on the production build; `lint.mjs` 0 FAIL / 0 WARN.

## Editor

ROUND 1
Seen in one second: a tinted bar, a component list, an empty canvas, a style panel.
Idea (one sentence): on this screen, the canvas becomes a single spine of blocks, each one selectable and editable in place.
Scores: design 5.5 → usability 6 → creativity 6 → content 6 → overall 5.9.
Caps applied: 1 FAIL (no h1 at 390px), two void warnings.
Top three problems:
1. Header squeezed the project name to zero width on a phone — `mobile-fold.jpg`. Fix: hide logo, device group, Export and dividers below their breakpoints; give the h1 a minimum width.
2. The empty state stretched to 420px with 60px of content — `desktop-fold.jpg`. Fix: reduce to 240px and add a working template picker.
3. No h1 named the screen — `desktop-fold.jpg`. Fix: project name becomes the header h1 at 18px.

ROUND 2 (final)
Seen in one second: a quiet builder with a clear canvas and a working style panel; five seconds in, the job is add a block, select it, edit it.
Scores: design 7.5 → usability 8 → creativity 6.5 → content 7 → overall 7.4.
Caps applied: none. One `hero-void` warning: the lower canvas is empty in the first-run state, which is the work area and is intentional.
Top three problems:
1. First-run canvas is deliberately empty — defended above.
2. Framed sheet is a researched style, not a novel visual idea — creativity held at 6.5.
3. Sample blocks ("My Site", "Type something...") are placeholders in the editor's default props; they are the product's own starter content, not customer proof.

Final gate: `inspect.mjs --app` 0 FAIL / 1 WARN at 1440, 768, 390 on the production build; `lint.mjs --app` 0 FAIL / 0 WARN.
