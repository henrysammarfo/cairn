# Cairn UI/UX v2: Research and Design Spec

Written Wed Dec 23, 2026, 17:30 GMT (Africa/Accra). Research and spec only. **No file in \`/workspace/cairn\` was changed.** Day 2 UI work stays on hold until Henry sends his tweaks to the 9 preview screens.
Scope rule from Henry: look **only** at Grand Prize and 1st-place winners, use **pitch-black \`#000000\` dark** and **pure-white \`#FFFFFF\` light**, write plain everyday copy on every user-facing screen, and keep protocol terms in \`/docs\`.

---

## 1. Executive takeaway: the gap between the Cairn v1 previews and the winners

I measured the v1 preview files in \`/workspace/cairn-ui-previews/\` (HTML word counts, H1 text, CSS tokens) and looked at the rendered PNGs for 01, 04, 05, 06, 07 and 09. I compared them with screenshots of the live sites of 4 verified Grand/1st-place winners, taken at 1440×900 with headless Chrome.

| Dimension | Cairn v1 previews (measured) | Grand / 1st-place winners (observed) |
|---|---|---|
| Hero headline | **16 words, 3 clauses**: "Pledge tokenized T-Bills as collateral. Keep yield flowing. Pin every delegated signature to exact contract code." | **3–8 words**: Cards402 "Virtual Visa cards, issued to agents." (5) · Alloy "Built from many. Managed as one." (6) · Nora "Brazilian Real stablecoin economics. Built for partners." (8) · Olio "Private Business Payments" (3) |
| Words on the landing page | **461 words**; the other 8 screens run 247–444 words each | A winner's first screen holds the mark, nav, headline, one sub of about 20–35 words, 1–2 CTAs and one product visual |
| Jargon on user screens | Landing has 12 jargon hits, Architecture 18, Upgrades 22 (CAP-xx, WASM, epoch, stroops, hashes, contract IDs). Stat tiles read "Protocol 30", "CAP-85 / 86", "0 bypassed". Labels read "Design Preview · Sample Data" | Headlines and subs use everyday words. Cards402's hero never says "x402" or "Soroban". Nora says "Brazilian Real stablecoin". Alloy explains in plain words ("Redeem anytime… no manager can switch it off") |
| Things competing above the fold | Eyebrow pill, 3-line H1, lede, 2 CTAs, 3 check items, a "15-Second Proof" card with tabs, a code block "PIN CHECK · LIENVAULT", a "View on stellar.expert" link, then 4 stat tiles, 3 feature cards, a 5-row proof table and a scope/roadmap box | **One idea per first screen**: copy on the left, **one** product object on the right (Cards402: a single frosted card; Alloy: one fund card; Nora: one big BRS coin). Supporting proof sits below the fold |
| CTAs | "Open Interactive Sandbox", "Launch Console", "Simulate All 7 Live On-Chain Attacks" | 2–3 words, verb first: "Get started", "Explore funds", "Join the network", "Read the docs" |
| Dark mode | **Slate navy \`#0B0F17\`** canvas with \`#111827\` surfaces (preview 09) | Pitch or near-black: Cards402's hero is near-black with white type and one green accent word |
| Light mode | Off-white \`#FAFAFB\` canvas with grey-blue cards | Clean white or near-white (Alloy is pale, Nora is white) |
| Tables and cards | Dense 7–8 column tables (roles, liens), drawers with SHA-256 strings, struct diffs, step pills on every attack card | Few columns, large numbers, lots of space; details open on demand |
| Status chrome | "TESTNET", "Ledger #1,842,918", "Judge Sandbox Key", "Connect Varial", a yellow banner on every app page, "Design Preview · Sample Data" watermarks | Quiet nav with 4–6 short links and one CTA |
| Feel | Reads like a protocol spec pasted into a dashboard | Calm, confident, understood in about 3 seconds |

**Top 5 concrete differences**
1. **Headline length.** Cairn's hero is 16 words in 3 clauses. Winners use 3–8 words, often as a two-beat line ("Built from many. Managed as one.").
2. **Jargon placement.** Cairn prints CAP-85/86/71, WASM pins, epochs and hashes on the landing page and every app screen. Winners keep the user surface in plain words and put technical depth in docs or detail views.
3. **First-screen density.** Cairn stacks about 8 competing blocks above and just below the fold. Winners show one headline, one sub, one CTA pair and one product visual.
4. **Palette polarity.** Cairn's dark mode is navy slate \`#0B0F17\` and its light canvas is \`#FAFAFB\`. Henry wants \`#000000\` and \`#FFFFFF\`, and Cards402 shows how near-black plus white type plus one accent reads as premium.
5. **Labels and chrome.** Cairn's CTAs are long ("Simulate All 7 Live On-Chain Attacks"), and status pills, ledger numbers, sandbox keys and "Sample Data" watermarks clutter the chrome. Winners use short CTAs and quiet navigation.

---

## 2. Henry's UI/UX bookmarks: full digest

**What I read:** \`/workspace/x-acc2/bookmark-resource-bank.md\`, \`/workspace/x-acc2/bookmarks.txt\` (all 99 lines) and the raw bookmark objects in \`/workspace/x-acc2/raw.json\` (\`bm\`, 99 posts, including full note-tweet text and expanded URLs). I searched them with a design keyword regex: design, UI, UX, frontend, typography, font, landing, animation, motion, shader, component, Figma, Dribbble, Pinterest, Framer, Tailwind, layout, inspiration, dark mode, and similar. I also checked \`/workspace/x-all-accounts-resource-bank.md\` (bookmarks of @_henrysammarfo and @tryopalasia), \`/workspace/x-all/bm3c.txt\` and \`/workspace/x-all/acc4c.txt\`. I ran targeted \`rg\` over \`likes.txt\`, \`search1.txt\` and \`search2.txt\`.

**Finding:** across all three accounts there is **exactly one bookmarked UI/UX post**. Most bookmarks are entertainment, memes, news, hackathons or grants. The earlier bank summary was right about the count, but I checked every bookmark myself rather than trusting it. The richer design material is in Henry's **likes** and **home timeline**, listed separately below so it isn't mistaken for bookmarks.

### 2a. Bookmarked UI/UX posts (1)
| # | Author / post | Link | What it says | Actionable lesson for Cairn |
|---|---|---|---|---|
| 1 | @UxDamini_, Dec 22 2026 | https://x.com/UxDamini_/status/2135281498672832800 → https://uxdamini-skills.pages.dev | "Tired of AI-generated UI animations that all look the same? … generic transitions, unnecessary glows, and robotic movements give it away every single time." Promises physics-based spring animations, smooth natural transitions, realistic cursor interactions and 60/120fps exports. | No generic glows or robotic linear moves. Use springs and short, physical motion. **I read the skill itself** (the public file at \`https://uxdamini-skills.pages.dev/assets/SKILL.md\` plus \`references/choreography.md\` in the ZIP). Its rules: "Avoid purple by default." Pair a clean sans with a restrained italic serif for emphasis. Keep consistent outer margins, padding and gaps. Hold each readable result. **Timing: 90–140 ms for presses, 260–440 ms for UI movement, 480–750 ms for scene changes; stagger related layers by 45–85 ms; hold short phrases at least 1.2 s.** Use a quick-arrival ease \`1−(1−u)³\`. Apply small overshoot to a moving object, **never to text**. Hero: put the product action opposite the copy on wide screens and stack it below on narrow screens; reserve the media area before load; animate one example in 4–7 s with a quiet end hold; pause offscreen; provide a reduced-motion still. Dashboards: animate the filter before the chart updates. Always honour reduced motion with a static readable view. Check frames for clipping, overlapping type and distracting shadows. |

### 2b. UI/UX material in Henry's likes and timeline (not bookmarks, but relevant)
| Source | Author / post | Links | Lesson |
|---|---|---|---|
| Like | @VullnetAdemaj "15 websites every vibe coder should bookmark" https://x.com/VullnetAdemaj/status/2126444958798475277 | supply.madebyoversight.com (templates / /components / /sections), getshipframe.com, 60fps.design, godly.website, cta.gallery, devault.design, inspora.design, scrolltide.co, footer.design, on.design, backgrounds.supply, grainient.supply, 3dicons.co | A reference shelf for layouts, CTAs, footers, scroll motion and backgrounds. **godly.website** now serves "Recent — Design Inspiration" (recent.design). The page is rendered client-side, so no rules could be extracted from it. I did not open the other galleries, to save usage. |
| Like | @Only_Beebah "O figma you know ball" (quote of a Figma post) | n/a | No design content to extract. |
| Timeline | @viktoroddy (MotionSites founder) | https://github.com/Motionsites-AI/pregap-cd-shop | Points to the official MotionSites GitHub org (see §4). |
| Timeline | @md_kasif_uddin "vibe coders, this is how your site stops looking vibe coded" | https://asciiui.site | Not opened (usage). |
| Timeline | @rom1trs product-ad prompt template | n/a | A good prompt pattern: fixed slots for product, 3 short on-screen phrases of 2–3 words, 4 hex colours, a 3-word mood, and "Look at your own frames before you finish and fix what looks wrong." |

### 2c. Design-system source checked
- **Vercel Geist Colors**, https://vercel.com/geist/colors: use solid grey for borders by default. Draw each border once, because overlapping alpha borders make intersections stand out. Keep shadows translucent so they blend instead of leaving a grey halo. Use two backgrounds: the default, plus a secondary used sparingly. Steps 1–3 are component background, hover and active; steps 4–6 are default, hover and active borders; steps 9–10 are secondary and primary text.

---

## 3. Grand / 1st-place winners: UI/UX teardown (Grand and 1st only)

**Placement checks**
- Colosseum Crypto World's Fair **Grand Champion = Nora Finance** (verified on https://blog.colosseum.com/announcing-the-winners-of-crypto-worlds-fair/ and a SuperteamBR post naming @norafinancexyz).
- **Ren and Trajan are Tempo track winners.** That track lists 10 projects at $10k each with no ranking, so they are **excluded**.
- **Harvo**: its placement isn't stated in the local files, so it is excluded.
- Stellar 1st places come from \`first-place-winners-playbook.md\`.

| Winner | Event / placement | URL inspected | Hero headline (words) | Above-the-fold layout | UX secrets |
|---|---|---|---|---|---|
| **Nora Finance** | Colosseum World's Fair, **Grand Champion** | https://norafinance.xyz (screenshot) | "Brazilian Real stablecoin economics. Built for partners." (8) | White page. Left: small "NEW · BRS now bridges to Stellar" chip, big headline with the second phrase in deep green, one sub, lime primary pill "Join the network →" and an outline "Read the docs". Right: **one** large brand coin. Below: a partner logo strip. Nav has 6 short links, "Partner sign in" and one CTA | A complex B2B stablecoin pitch becomes one plain sentence about who benefits. One accent colour, one hero object, and a generous white field. Below the fold, each point is one numbered sentence plus a small product mock |
| **Cards402** | Stellar Hacks: Agents, **1st** | https://cards402.com (screenshot) | "Virtual Visa cards, issued to agents." (5; "agents." in italic green) | **Near-black** canvas. Floating dark pill nav with 5 links and a white pill "Get started →". Left: mono eyebrow "• LIVE ON STELLAR MAINNET", a large serif headline, a 2-line sub of about 25 words, a white pill CTA and a ghost "Open dashboard". Right: one frosted glass card object. Below: a 4-stat strip (time to card ≈60s, network, custody, pricing) | Explains a crypto payment flow as "One Stellar transaction in, one real card number out." Technical steps (POST /v1/orders, Soroban watcher) appear only further down, aimed at developers. Editorial serif plus sans, monochrome plus one accent |
| **Alloy on Stellar** | HackMeridian 2026, **1st (Scale)** | https://alloy-stellar.vercel.app (screenshot) | "Built from many. Managed as one." (6, two beats, second line purple) | Pale lavender field. Mono eyebrow "PORTFOLIOS, FORGED ON STELLAR". Headline, a 3-line plain sub, "Explore funds →" plus "Watch the demo", and a "Live on • Mainnet • Testnet" line. Right: one fund card with NAV and holdings chips. Below: a 3-stat strip | A two-beat headline states the value without any protocol words. The product card shows the real thing (a fund with its holdings). Stats are few and large |
| **Olio** | APAC Stellar Hackathon, **1st** | https://oliopay.xyz (screenshot + text) | "Private Business Payments" (3, from page text) | The screenshot shows a full-bleed classical painting with a translucent glass panel, the logo top-left and "Sign in" top-right. **No headline was visible** in the captured frame, even after a 25 s wait, so it may be an intro state. I make no claim about its final hero | The page copy turns privacy into a human problem: "A customer who finds your address can see what everyone else pays you." It uses three plain pillars (Private / Provable / Verified) and "From invoice to proof, in five steps." |
| Nest | HackMeridian 2026, 1st | No public live URL in its README (localhost only) | n/a | Not inspected | From the README (playbook): a one-line pitch plus a "What works" table |
| Wraith | Stellar Hacks: Real-World ZK, 1st | README only (explorer links) | n/a | Not inspected | Proof-first README |

**Other 1st/Champion winners listed but not inspected (usage, or no live site recorded):** Pacta, Pera Wallet (Istanbul), AbotPera (Philippines Champion), The Simple Fund, Lance (HackMeridian 2025), PayZoll, Blend Pool Creator, DeFi Quest, xbid.ai (xbid.ai exists but was skipped), Splicers.

**Shared winner pattern, in one line:** a short plain headline, one calm visual, one clear action, one accent, and technical depth kept one click away.

---

## 4. MotionSites AI

- **Verified URL:** **https://motionsites.ai**. Title: "MotionSites.ai: Premium AI Website Prompts & 3D Templates". Operated by Viktor Oddy. The gallery lists designs such as Orsa, Mina, Sentinel, Pregap, Zenith, Folio and Ambrel, each with an "Unlock prompt".
- **How it works:** you browse finished designs, open one, copy its long structured build prompt and paste it into an AI builder (Lovable, Bolt, Cursor, v0, Claude). A third-party review (stork.ai) says the free account includes a few prompts and the full library is paid. **I did not buy or unlock anything.**
- **Free official source used:** https://github.com/Motionsites-AI/claude-skill ("MotionSites Web Builder", a free Claude skill, MIT for instructions and code). I downloaded its latest release ZIP to \`/workspace/uiux-research/ms/\` and read \`references/craft.md\`, \`references/spec-template.md\` and \`references/review.md\`.
- **Key insight:** quality is decided in a **precise spec written before any code**. Every element gets real values: sizes, weights, tracking, colour with opacity, spacing, and motion delay, duration and easing. No adjective stands alone. Then you **screenshot the result, look at it, and fix the two weakest points**.
- **Prompt anatomy (from the spec template):** 0 Brief (concept, aesthetic, *one signature idea*, "add nothing not listed") → 1 Stack → 2 Fonts table → 3 Colour tokens (page background equals the media edge colour; \`html,body{background}\` as the first rule) → 4 Global utilities → 5 Assets → 6 Layers → 7 Navbar → 8 Hero content table (copy, size, weight, leading, tracking, colour, motion) → 9 Sections → 10 Motion table → 11 Interaction → 12 Responsive → 13 Constraints and acceptance.
- **Craft rules that fit Cairn:**
  - One idea per first screen: mark, nav, one headline, one sub, 1–2 CTAs, one media or product plane. No card or stat grids in the first viewport.
  - Headline of 3–9 words over 2–3 lines. Sub of 15–30 words. CTA of 2–3 words, verb first.
  - Palette: 1 background, 1 foreground, 1–2 greys, at most 1 accent used on no more than 3 element types. Build hierarchy with opacity (100/80/60/40), not new colours.
  - Dark bases listed include **\`#000\`**, \`#050505\` and \`#0a0a0a\`.
  - Banned by default: purple/indigo gradients, glow orbs, blobs, heavy shadows.
  - Display type at 72–96 px on desktop and 36–48 px on mobile, weight 400–500, line-height 0.95–1.05, tracking −0.02 to −0.05em.
  - Entrance order: nav → eyebrow → H1 → sub → CTA, 0.1–0.2 s apart, finished by about 1.5 s, easing \`cubic-bezier(0.22,1,0.36,1)\`.
  - Hovers stay small (scale ≤1.05, 150–300 ms); \`:active\` scale 0.97.
  - Nothing pulses forever. Always include a reduced-motion branch, and the rest state must be visible if JS fails.
  - Gutters 20–24 px on mobile and 48–64 px on desktop. Section padding 128–176 px.
  - Review rubric: 3-second test, signature, typography, space, colour, motion, mobile, copy, polish. Aim for an average of 8 or more with no score under 7.
- **Adapt, don't clone:** take the structure, spacing, type scale and motion discipline. Replace the brand, copy, product visual and colours with Cairn's. Henry's black/white polarity overrides MotionSites' "near-black / off-white" defaults.

### 4a. Adapted prompt: Cairn landing hero
\`\`\`
# Cairn · "Lock part. Keep the rest moving."
## Brief
Build ONE full-viewport hero for Cairn, a treasury app that lets a business pledge part of its
token holdings as collateral while the rest keeps earning and stays spendable. Audience: finance
teams and hackathon judges. Aesthetic: calm, precise, premium, spacious, monochrome.
Signature idea: one clean "balance split" visual — a single horizontal bar that divides into
"Locked" and "Free to use", animating once on load.
Fidelity: build exactly as specified. Add no cards, stat grids, badges, code blocks, gradients or
glows not listed here. No protocol names (CAP-xx, SEP-xx, WASM, epoch) anywhere on this screen.
## Theme tokens
Dark (default):  --bg #000000; --fg #FFFFFF; --muted rgba(255,255,255,.64); --faint rgba(255,255,255,.42);
                 --line rgba(255,255,255,.10); --surface #0A0A0A; primary button = white fill, black text.
Light:           --bg #FFFFFF; --fg #0A0A0A; --muted rgba(0,0,0,.64); --faint rgba(0,0,0,.45);
                 --line #EAEAEA; --surface #FAFAFA; primary button = black fill, white text.
Accent: one only (e.g. #34D399 dark / #047857 light) used on at most 3 things: status dot, the "Free" part of the bar, one italic accent word.
html,body{background:var(--bg);color:var(--fg)}  /* first rule */
## Type
Inter (or Geist) only. H1 clamp(40px,6vw,80px), weight 500, line-height 1.02, tracking -0.035em.
Sub 18px/28px, muted, max-width 30rem. Nav 14px.
## Navbar (64px, transparent, bottom hairline --line)
Left: Cairn wordmark. Centre: How it works · App · Docs. Right: theme toggle (icon) + "Open app" pill.
## Hero (two columns ≥1024px; stacked on mobile, copy first)
Eyebrow: small dot + "Built on Stellar" (13px, faint).
H1: "Lock part of your treasury. / Keep the rest moving." (break by hand into 2 lines)
Sub: "Pledge only the shares you choose as collateral. Everything else stays free to use." (≤16 words)
Primary CTA: "Open app"   Secondary: "How it works" (text link with →)
Right: the balance-split card — surface --surface, 1px --line, radius 20px, padding 28px;
  label "Your holdings" + big number; a 12px-tall bar split 40% locked / 60% free; two rows
  "Locked as collateral" and "Free to use" with amounts. No hashes, no IDs.
## Motion
Entrance: nav → eyebrow → H1 → sub → CTAs → card, 120ms apart, 700ms each,
cubic-bezier(0.22,1,0.36,1), from opacity 0 + translateY 16px. Bar split animates once (600ms).
Hover: buttons opacity/colour only, 150ms. Nothing loops. prefers-reduced-motion: show final state.
## Acceptance
At 1440×900 the first screen shows only nav, eyebrow, 2-line headline, one sub, two CTAs and one card,
with large empty space around them. At 375px nothing overflows horizontally.
Then screenshot desktop + mobile, look at them, and fix the two weakest points.
\`\`\`

### 4b. Adapted prompt: Cairn app screen (e.g. /app/lab "Safety checks")
\`\`\`
# Cairn App · Safety checks
Build the /app/lab screen in the existing Cairn app shell. Same tokens as the landing (pitch-black
dark / pure-white light). Layout: slim left sidebar (5 items, plain names: Home, Collateral, Access,
Updates, Safety checks, Proofs), content max-width 1040px, 48px side padding.
Header: H1 "Safety checks" (32px/500) + sub "Try to break Cairn. Every attempt should be stopped."
One primary button top-right: "Run all".
Body: a single list (not a card grid). Each row 72px tall, hairline divider, left: plain attack name
("Reusing an old approval"), middle: nothing until run, right: a small "Run" text button.
After run: a status pill "Stopped" (green dot) and a "Details" link that expands the technical
reason, error name and code. Technical names live only inside the expanded Details.
Empty/result summary line at top: "7 of 7 stopped".
Motion: row result fades in 200ms; expand 260ms ease-out; reduced-motion safe.
Do not add banners, ledger numbers, watermarks, code blocks or extra columns.
\`\`\`

---

## 5. Cairn v2 UI/UX spec (ready for Day 2)

### 5.1 Colour tokens
\`\`\`css
:root, [data-theme="light"] {
  --bg-canvas: #FFFFFF;          /* pure white */
  --bg-surface: #FFFFFF;
  --bg-subtle: #F6F6F6;          /* hover / inset areas only */
  --border-hairline: #EAEAEA;
  --border-strong: #D4D4D4;
  --ink-primary: #0A0A0A;        /* ink black */
  --ink-secondary: #525252;      /* ~7:1 on white */
  --ink-muted: #737373;          /* ~4.7:1, captions only */
  --btn-primary-bg: #0A0A0A;  --btn-primary-fg: #FFFFFF;
  --accent: #047857;             /* one accent, ≤3 uses */
  --ok: #047857; --warn: #B45309; --bad: #B91C1C;
  --shadow-popover: 0 4px 16px rgba(0,0,0,.08);
}
[data-theme="dark"] {
  --bg-canvas: #000000;          /* pitch black */
  --bg-surface: #0A0A0A;
  --bg-subtle: #141414;
  --border-hairline: rgba(255,255,255,.10);
  --border-strong: rgba(255,255,255,.18);
  --ink-primary: #FFFFFF;
  --ink-secondary: #A3A3A3;
  --ink-muted: #8A8A8A;
  --btn-primary-bg: #FFFFFF;  --btn-primary-fg: #000000;
  --accent: #34D399;
  --ok: #34D399; --warn: #FBBF24; --bad: #F87171;
  --shadow-popover: none;        /* use borders for depth on black */
}
html, body { background: var(--bg-canvas); color: var(--ink-primary); }
\`\`\`
Rules: the primary button is **inverse** (white on black, black on white), like Cards402 and Nora. The accent appears only on status dots, one key number or one accent word. Status colours appear only in small pills or dots, never as large tinted banners. Draw each border once (Geist). No gradients, glow orbs or purple.

### 5.2 Type, spacing, shape, motion
- **Font:** Inter or Geist for everything. Optional: one italic serif (Instrument Serif) for a single accent word in the hero, as Cards402 does. Mono only inside "Technical details" and \`/docs\`.
- **Scale:** hero H1 \`clamp(40px, 6vw, 80px)\`, weight 500, line-height 1.02, tracking −0.035em. Page H1 32/38, weight 500. Section H2 24/30. Body 16/26. Small 14/22. Caption 13. App numbers use \`tabular-nums\`.
- **Spacing:** 4-pt base. Sections 96–128 px apart on desktop and 64 px on mobile. Gutters 24 px mobile, 48–64 px desktop. Card padding 24–28 px.
- **Widths:** marketing max 1120 px; app content max 1040 px; text blocks max 30–36 rem.
- **Radii:** buttons and pills 999 px; cards 16–20 px; inputs 10 px; modals 20 px.
- **Elevation:** light mode uses hairline borders plus a very soft shadow for popovers only. Dark mode uses borders only.
- **Motion:** presses 90–140 ms; UI movement 200–300 ms; entrances 600–800 ms with \`cubic-bezier(0.22,1,0.36,1)\`, staggered 60–120 ms and done by about 1.5 s. Optional springs: stiffness 300, damping 30, no bounce on text. Hovers change colour or opacity only. Nothing loops or pulses. Under \`prefers-reduced-motion\`, show the final state with no movement.
- **Density budget:** at most 1 headline, 1 sub and 2 CTAs per screen header. At most 4 columns in any default table view; the rest goes in a row detail. At most 3 feature items per section. No watermarks, ledger numbers or "sample data" labels in the chrome; put network status in one small dot in the footer or settings.

### 5.3 Plain-English copy rewrite (every user-facing route)
Rule: headlines of 3–8 words, subs of 20 words or fewer, one primary CTA of 1–3 words. \`CAP-85\`, \`CAP-86\`, \`CAP-71\`, \`CAP-84\`, \`SEP-41\`, \`MuxedAddress\`, WASM hashes, contract IDs, epochs and stroops appear **only** in \`/docs\` or inside a collapsed **"Technical details"** disclosure.

| Route | v1 now | v2 headline | v2 subhead | Primary CTA | Moves to /docs or "Technical details" |
|---|---|---|---|---|---|
| \`/\` | "Pledge tokenized T-Bills as collateral. Keep yield flowing. Pin every delegated signature to exact contract code." + proof widget, code block, 4 jargon stat tiles, proof table | **Lock part of your treasury. Keep the rest moving.** | Pledge only the shares you choose. The rest stays free to use. | **Open app** | Protocol 30, CAP-85/86, CAP-71, WASM pin, CPU/fee table, Rust snippets, roadmap. Below the fold: 3 plain points ("Lock only what you pledge", "Give helpers safe limits", "Update safely") |
| \`/architecture\` | "Architecture" + CAP-85/71/84 paragraph, ASCII contract graph, attack/guard/Rust-test table | **How Cairn keeps your money safe** | Three simple checks work together to protect every pledge. | **See it in the app** | The contract graph, CAP numbers and test table go to \`/docs/architecture\`. The page shows 3 plain steps with a simple diagram labelled "Your account", "Your pledge", "Your funds" |
| \`/app\` | "Treasury overview" + 4 blank KPI cards + Day 1 banner | **Home** | See what's locked, what's free, and who can act for you. | **New pledge** | "Oracle and beacon" tile becomes "Price check" inside details. Remove the banner |
| \`/app/roles\` | "Delegated roles" + WASM hash / epoch table; modal with CAP-71 binding, stroops, 64-hex pin | **Access** | Choose who can act for you, and what they're allowed to do. | **Add person or bot** | WASM pin, epoch, stroops, key addresses. "Emergency Epoch Bump" becomes **"Remove all access"** |
| \`/app/liens\` | "Collateral liens" + LTV/oracle table, SHA-256, KYC gate errors | **Collateral** | See each pledge, how much is locked, and how safe it is. | **New pledge** | LTV becomes "Safety level". SHA-256, oracle staleness and error names go in details. "Release Partial Freeze" becomes **"Unlock"** |
| \`/app/upgrades\` | "Fleet Upgrades & Migration" + beacon timeline, struct diffs, hashes | **Updates** | Move your accounts to the newest version, or keep one as it is. | **Review update** | CAP-85/86, beacon, WASM hashes, struct diffs. "Pin Selected Vault" becomes **"Keep this version"** |
| \`/app/lab\` | "Adversarial Attack Lab" + 7 cards with CAP labels, error codes, 3-step pills | **Safety checks** | Try to break Cairn. Every attempt should be stopped. | **Run all** | CAP labels, error names and codes, tx links. Attack names in plain words, e.g. "Reusing an old approval", "Spending past the limit", "Moving locked funds", "Cashing out without approval", "Using an old price", "Running outdated code" |
| \`/app/audit\` | "Audit and proofs" + empty table with \`null\` / undeployed | **Proofs** | Every action is recorded here, with a link anyone can check. | **View on explorer** (only when records exist) | Hashes shown shortened, with full values in details. Empty state: "No records yet. They'll appear after the first action." |

Nav labels: How it works · App · Docs. App sidebar: Home · Collateral · Access · Updates · Safety checks · Proofs.

### 5.4 Quality gate before Henry sees v2
1. Screenshot every route at 1440×900 and 375×812, in both themes, and look at each image.
2. The hero headline is 8 words or fewer, and the first screen has one idea.
3. \`rg -n 'CAP-|SEP-|WASM|epoch|stroop|Muxed' \` on user-facing components finds matches only inside "Technical details" or \`/docs\`.
4. Dark canvas computes to \`rgb(0, 0, 0)\` and light canvas to \`rgb(255, 255, 255)\`.
5. Body text contrast is at least 4.5:1. There is no horizontal overflow at 375 px. Reduced motion works.
6. Score with the MotionSites rubric: average 8 or more, nothing under 7.

---

## 6. Reusable design prompt template (any future project or bot account)
\`\`\`
ROLE: You are a senior product designer and front-end engineer. Design quality gets the same rigour as backend docs.

INPUTS: product {{name}}, what it does in one plain sentence {{...}}, who uses it {{...}}, references {{winner sites / bookmarks}}, stack {{...}}.

HARD RULES (Henry):
- Study only Grand Prize and 1st-place winners and the owner's saved design references.
- Dark mode canvas #000000; light mode canvas #FFFFFF. One accent colour at most.
- User-facing copy uses plain everyday words. Headlines 3–8 words, subs ≤20 words, CTAs 1–3 words, verb first.
- All protocol names, IDs, hashes and error codes go in /docs or a collapsed "Technical details".
- One idea per screen. Lots of empty space. Never cramped. Simple, calm, a little delightful.
- Never clone a reference. Keep its structure and craft, and change brand, copy and content.

SPEC BEFORE CODE (fill every field with real values):
1. Tokens: bg, surface, subtle, hairline, strong border, ink, secondary, muted, primary button (inverse), accent, status.
2. Type: family, hero clamp(), weights, line-height, tracking; body size; mono only for technical details.
3. Layout: max widths, gutters, section spacing, radii, grid per breakpoint.
4. Each screen: headline / sub / primary CTA / one visual / what is hidden under details.
5. Motion table: element, trigger, delay, duration, easing, from→to. Reduced-motion branch.
6. States: empty, loading, error, success, hover, focus, disabled, in plain words.
7. Do-not list: gradients, glows, jargon, watermarks, dense tables, more than 2 CTAs.

BUILD → SCREENSHOT (desktop + mobile, both themes) → LOOK → fix the two weakest rubric points → repeat once.
RUBRIC (1–10): first-glance clarity, simplicity, typography, space, colour, motion restraint, mobile, plain copy, polish.
\`\`\`

---

## 7. Sources and skipped links
- **Inspected live:** motionsites.ai; github.com/Motionsites-AI (+ claude-skill release ZIP); uxdamini-skills.pages.dev (+ assets/SKILL.md, ZIP); cards402.com; alloy-stellar.vercel.app; oliopay.xyz; norafinance.xyz; vercel.com/geist/colors; godly.website (client-rendered, no content); blog.colosseum.com winners post.
- **Skipped to save usage or not reachable as content:** the other 13 galleries in the liked "15 websites" list, asciiui.site, xbid.ai, and Nest (no public live URL). The UxDamini download buttons are gated behind a follow-and-paste step, but the skill files are served publicly under \`/assets/\`, which is where I read them.
- Working files and screenshots: \`/workspace/uiux-research/\`.


---

## 9. Owner Approval & Day 2 Lock-In (Dec 23, 2026)

- **Approved Logo:** **Option A (Stacked Stones)** — hand-built monochrome geometric vector SVG (`32×32` viewBox, three stacked rounded stones widest at the base). Used across header, app sidebar, mobile top bar, `/docs`, `public/favicon.svg`, and `public/manifest.webmanifest`.
- **Approved UI:** All 11 Cairn v2 screens approved by Henry Sam Marfo (`t36u`, Dec 23, 2026).
- **Iconography rule:** Single consistent monoline SVG icon set (Lucide paths, `1.6px` stroke, round caps/joins) across every screen. Zero AI-generated logos, zero emojis as UI icons, zero unrelated graphics.
- **Polish fixes applied in `apps/web`:**
  1. Open padlock icon (`unlock`) on **Free to use** across hero card, App Home, and mobile.
  2. Unlocked `$0` pledges in Collateral display `—` instead of `High` safety level.
- **Owner approval gate:** Any future visual/logo redesign requires rendering fresh screenshots and getting owner sign-off before shipping production UI changes.
