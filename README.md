# Vertical Shorts Pipeline

Turn plain-text story scripts into rendered **1080×1920 MP4 Shorts** on GitHub Actions. The pipeline uses **Kokoro-82M** for CPU text-to-speech, **faster-whisper** for word timing, the **free Gemini API** for JSON-only art direction, **HyperFrames (HTML + GSAP)** with a deterministic **Toybox 3D** stage (a local Three.js WebGL scene seeked by timeline time) for motion graphics, and **FFmpeg** for one final audio mux.

No local PC, GPU, cloud 3D renderer, or video-diffusion model is required. Three.js runs in headless Chrome on the CPU-only runner with SwiftShader software WebGL.

> **Repository location:** This folder (`EXTRA STUFFS/`) is a self-contained repository. Copy or push its contents as the root of a new public GitHub repository. GitHub Actions reads `.github/workflows/` only from the repository root, not from a nested folder.

## What it makes

Stylized **Toybox 3D** motion-graphics Shorts: real 3D perspective sets, an articulated blocky toy hero with animated limbs and cartoon face decals, 3D props, a virtual camera that dollies, orbits, pans, tilts, whips or locks, lighting grades, vignettes, deterministic particles, UI badges, and bold kinetic captions over the 3D canvas. Scenes are rendered live frame by frame in headless Chrome; the pipeline does not use offline pre-rendered 3D animation or live gameplay footage.

Target pacing is naturally about 27–38 seconds, not an exact 30.000-second lock. Spoken words are never trimmed.

## Pipeline

1. **`scripts/parse-shots.mjs`** reads `inputs/<file>.txt` and writes `build/<slug>/plan.json` and `build/stories-index.json`. It preserves exact caption casing and punctuation and creates normalized words only for Whisper matching.
2. **`scripts/generate-tts.py`** synthesizes each beat with Kokoro-82M at 24 kHz mono, inserts deliberate gaps (0.22s normal, 0.45s before a pattern interrupt, 0.35s before an outro interrupt, 0.15s intro pad, 0.50s outro hold), and conforms the track to 48 kHz stereo WAV with optional gentle `atempo` inside ±8%. No words are cut. `audio-meta.json` records beat windows.
3. **`scripts/align-whisper.py`** transcribes the conformed narration with faster-whisper (`base`, CPU, `int8`, word timestamps), aligns normalized words inside each beat window, maps times back to the original caption words, and interpolates any missed word. Output: `aligned-plan.json`.
4. **`scripts/select-templates.mjs`** sends **one request per story** to Gemini with only the slug, beat index, shot direction, interrupt type, and caption chunks. Gemini returns strict JSON selecting fixed enum values. Ajv validates the result against `schemas/gemini-selection.schema.json`. Each beat also selects four 3D stage fields — `set_theme`, `camera_angle`, `camera_move` and `prop_id` — whose exact allowed values and guides are listed in the prompt. The request asks for `application/json` output with `maxOutputTokens: 8192` and `thinkingBudget: 0` so thinking cannot cut the JSON short (the thinking setting is dropped once if a model rejects it). It does **not** send `responseJsonSchema`: Gemini rejects large enum schemas with HTTP 400 `schema produces a constraint that has too many states for serving`. The prompt lists the exact JSON shape and allowed values, and Ajv validates the answer locally. Fenced or prose-wrapped JSON is unwrapped before parsing. Retries: network errors, HTTP 429/5xx, unreadable or empty responses, invalid or truncated JSON, and schema failures up to 4 times with 5s, 15s, 45s, and 90s backoff. After an invalid answer, the next request adds `REPAIR REQUIRED` with the rejection reason and the previous answer so Gemini can fix it. JSON errors include the answer's `finishReason` (for example `MAX_TOKENS`). Output: `selection.json`.
5. **`scripts/build-composition.mjs`** deterministically merges the plan, timings, selection, and pre-built templates into `build/<slug>/composition/index.html` plus copied CSS/JS assets. It also bundles the local Three.js module build with esbuild into `vendor/three.min.js` (no CDN fetch for Three.js), copies `templates/js/toybox3d/*.js`, and injects `window.TOYBOX_CONFIG = { totalDuration, palette, beats }` into `index.html`. Library-only timer/random helpers that the engine never calls are replaced with fixed stubs at bundle time, so the built vendor file also passes the forbidden-API scan. Gemini never writes HTML, CSS, GSAP, captions, or beat counts.
6. **`scripts/validate-composition.mjs`** fails on leftover `{{`/`}}` tokens, root duration drift over 0.05s, wrong scene clip count, missing or altered caption chunks, missing timeline registration, or forbidden `@keyframes`, `Math.random`, `setInterval`, `setTimeout`, `requestAnimationFrame`, or `Date.now` in the output composition. It also checks `#toybox-canvas` at 1080×1920, the exact local script order, `vendor/three.min.js`, `window.Toybox3D`, the `window.ShortRuntime.initToybox(tl, window.TOYBOX_CONFIG)` call, and that every `TOYBOX_CONFIG` beat matches `selection.json` for `set_theme`, `camera_angle`, `camera_move` and `prop_id`.
7. **`scripts/finalize.sh`** runs `npx hyperframes lint`, `npx hyperframes check --json`, renders a **silent** video, muxes narration once with FFmpeg (`-c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart`), and verifies size (>100 KB), 1080×1920, video and audio streams, and duration within ±0.05s.

Audio is never placed inside HyperFrames and FFmpeg at the same time. HyperFrames renders picture only; FFmpeg adds the single narration track.

## Repository layout

```
.
├── .github/workflows/render-shorts.yml
├── inputs/                        # add your .txt story files here
├── templates/
│   ├── base.html
│   ├── styles/core.css
│   ├── styles/captions.css
│   ├── js/timeline-runtime.js
│   ├── js/toybox3d/
│   │   ├── textures.js
│   │   ├── character-rig.js
│   │   ├── environments.js
│   │   └── engine.js
│   └── scenes/
│       ├── hero-dolly.html
│       ├── whip-action.html
│       ├── snap-closeup.html
│       ├── orbit-high.html
│       ├── side-track.html
│       ├── drop-reveal.html
│       ├── pattern-interrupt.html
│       └── outro-freeze.html
├── scripts/
│   ├── parse-shots.mjs
│   ├── generate-tts.py
│   ├── align-whisper.py
│   ├── select-templates.mjs
│   ├── build-composition.mjs
│   ├── validate-composition.mjs
│   └── finalize.sh
├── schemas/gemini-selection.schema.json
├── package.json
├── requirements.txt
└── README.md
```

## Input format

Each story starts with a standalone quoted title, immediately followed by a `[shot direction]` line. Every beat is a shot direction, a quoted narration line, and a `[caption / chunks / with slashes]` line:

```text
"Your Story Title"
[Vertical 9:16 medium close-up at eye level; camera pushes in slowly.]
"Your first narration line goes here."
[Your FIRST / narration LINE / goes HERE]
[Whip-cut on the stressed word into a wide side-angle tracking shot.]
"Your second narration line goes here."
[Your SECOND / narration LINE / goes HERE]
[Pattern interrupt: 0.5-second dim vignette hold before the next line.]
"Your third narration line goes here."
[Your THIRD / narration LINE / goes HERE]
[Outro interrupt: fast whip-pan straight down into a freeze-frame zoom pulse.]
"Wait—why is this happening?"
[Wait—WHY / is THIS / happening?]
```

- Slash chunks become separate kinetic caption clips.
- Words in `caption_raw` keep exact casing and punctuation. Fully uppercase words and mixed uppercase runs (for example `WHY` in `Wait—WHY`) get the palette accent color.
- A shot direction starting with `Pattern interrupt:` sets `interrupt = "pattern"`; `Outro interrupt:` sets `interrupt = "outro"`. Any other value is `"none"`.
- No sample stories are included. Add your own `.txt` files under `inputs/`.
- The parser fails fast on unmatched quotes/brackets, missing captions, empty narration, empty caption chunks, or incomplete beat triplets. Double curly braces `{{` / `}}` are reserved for template tokens and are rejected in story text.

## Setup (new public repository)

1. Create a new **public** GitHub repository and copy the contents of this folder to its root. Commit and push.
2. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).
3. Add the key as a GitHub Actions secret:
   - Repository → **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `GEMINI_API_KEY`
   - Value: your API key.
   Never commit the key. The workflow reads it only through `${{ secrets.GEMINI_API_KEY }}`.
4. (Optional) Add repository **variables** under the same settings page:
   - `GEMINI_MODEL` — default `gemini-3.8-flash` (a current Flash model as of December 2026). Override this if Google changes free-tier model access. Older `gemini-2.5-flash` is deprecated.
   - `WHISPER_MODEL` — default `base` (also used in the cache key). `KOKORO_VOICE` defaults to `af_heart`; `TARGET_DURATION` is optional.
5. Run the workflow:
   - **Actions → Render Shorts → Run workflow**
   - `input_file`: required path to your story file, for example `inputs/your-stories.txt`
   - `story_index`: optional 0-based index; blank renders every story in the file
   - `render_quality`: `draft` (default, faster testing) or `high`
   - Or push `.txt` file(s) under `inputs/**`. On a push, the workflow renders all stories in the single `.txt` file under `inputs/`. If `inputs/` holds more than one `.txt` file, start the workflow manually and set `input_file`.
6. Download artifacts from the workflow run: `short-<slug>` contains `out/<slug>.mp4`, `aligned-plan.json`, and `selection.json`.

The render jobs use `max-parallel: 1` to respect Gemini free-tier rate limits and avoid overlapping API spikes.

### Caches and CPU-only install

The workflow runs on `ubuntu-latest` (standard Linux CPU runner, about 16 GB RAM and 14 GB disk). It caches `node_modules`, pip packages, Kokoro weights, and faster-whisper weights. It installs `ffmpeg` and `espeak-ng`, installs CPU-only PyTorch `2.15.0` from `https://download.pytorch.org/whl/cpu` (pinned because torch 2.16 removed `torch.jit.script`, which Kokoro's `curated-transformers` dependency needs), then installs `requirements.txt`. No CUDA packages are requested.

Gemini model weights are not used locally. Kokoro and Whisper model weights are cached under `.cache/` in the workspace. Temporary WAV, composition, silent video, and frame files are removed at the end of each render job after artifacts are uploaded.

## Local run (optional)

A local run is optional; GitHub Actions is the supported path. You need Node.js 22.19+ (24 recommended), Python 3.11+, and `ffmpeg`/`ffprobe` with `espeak-ng`.

```bash
npm install
python -m pip install --index-url https://download.pytorch.org/whl/cpu "torch==2.15.0"
python -m pip install -r requirements.txt

node scripts/parse-shots.mjs inputs/your-stories.txt
export SLUG="your-story-slug"   # slug printed by parse-shots.mjs
python scripts/generate-tts.py --slug "$SLUG"
python scripts/align-whisper.py --slug "$SLUG"
GEMINI_API_KEY="your-key" GEMINI_MODEL=gemini-3.8-flash node scripts/select-templates.mjs --slug "$SLUG"
node scripts/build-composition.mjs --slug "$SLUG"
node scripts/validate-composition.mjs --slug "$SLUG"
RENDER_QUALITY=draft bash scripts/finalize.sh "$SLUG"
```

Output: `out/<slug>.mp4`. HyperFrames downloads or locates a headless browser for `check` and `render`; in GitHub Actions it uses the runner's Chrome or its managed browser. If a local machine has no browser, run `npx hyperframes doctor` for its report.

## Secrets, privacy, and quotas

- **Public repositories expose everything committed under `inputs/`**, including story titles, narration, captions, and shot directions. Commit only content you are happy to publish. Generated artifacts uploaded from a public repository are also visible to anyone who can download workflow artifacts.
- **The Gemini API free tier is not private.** Under Google's Gemini API Additional Terms, unpaid/free-tier prompts and responses may be used to improve Google products and machine-learning technologies, and human reviewers may read, annotate, or process them. **Do not submit sensitive, confidential, or personal information.** Use a paid tier if your data terms require it.
- The prompt sent to Gemini contains only the story slug, beat index, shot direction, interrupt type, and caption chunks. Narration is not sent, but caption chunks still contain the on-screen words, which usually reflect the narration.
- **Free quotas, rate limits, and model availability change over time.** The default model is `gemini-3.8-flash` as of December 2026; Google can change free-tier access or limits at any time. Override `GEMINI_MODEL` with a currently available Flash model in AI Studio if needed. Retry/backoff handles temporary 429/5xx responses, but exhausted quotas fail the job.
- Never commit API keys, `.env` files, generated WAVs, or build output.

## Template-first design

`schemas/gemini-selection.schema.json` enforces these fixed choices:

- **Palettes:** `pastel-day`, `neon-lab`, `golden-hour`, `supermarket-pop`, `library-warm`, `sky-arcade`
- **Templates:** `hero-dolly`, `whip-action`, `snap-closeup`, `orbit-high`, `side-track`, `drop-reveal`, `pattern-interrupt`, `outro-freeze`
- **Motion presets:** `dolly-in`, `dolly-out`, `pan-left`, `pan-right`, `tilt-up`, `tilt-down`, `zoom-punch`, `handheld-bob`, `freeze-tilt`
- **Camera intensity:** `subtle`, `medium`, `intense` (0.6x, 1.0x, 1.5x movement)
- **Action types:** `walk-bounce`, `stomp-heavy`, `sprint-lean`, `slip-fall`, `jump-launch`, `idle-bob`, `tremble-nervous`, `victory-pose`, `freeze-shock`
- **Expressions:** `smile`, `smug`, `panic`, `shock`, `focused`, `dizzy`, `triumph`, `deadpan`
- **Lighting grades:** `warm-sun`, `cool-desat`, `cyan-bounce`, `golden-rim`, `neon-glow`, `warning-red`, `spotlight-dark`
- **Set themes (3D stage):** `plaza-day`, `supermarket-aisle`, `science-lab`, `wooden-bridge`, `library-hall`, `ice-cream-street`, `rooftop-sky`
- **Camera angles:** `eye-level`, `low-angle`, `high-orbit`, `over-shoulder`, `wide-side`, `close-up-face`, `dutch-tilt`
- **Camera moves:** `dolly-in`, `dolly-out`, `orbit-left`, `orbit-right`, `pan-track`, `whip-snap`, `tilt-up`, `tilt-down`, `freeze-lock`
- **Props:** `none`, `golden-broom`, `taco`, `banana-peel`, `shopping-cart`, `red-button`, `blue-button`, `giant-boots`, `ice-cream-tower`, `receipt`
- **Effect flags:** `shake`, `speedlines`, `vignette`, `flash`, `particles-stars`, `particles-bubbles`, `particles-dust`, `confetti`

`build-composition.mjs` validates every selected value again and checks that `highlight_word` is an exact word from that beat's caption. Gemini reads each beat's `[shot direction]` and picks the closest `action_type`, `camera_intensity`, and `expression` along with the template, motion preset, lighting grade, and effects. Each scene template adds its own signature look (for example, `whip-action` always has speed-lines, flash, and shake; `drop-reveal` always has dust and landing shake; `pattern-interrupt` always has vignette and flash). Gemini effect flags add to those signatures.

Every beat still emits a scene clip with the layered hooks (`.layer-bg`, `.layer-mid`, `.layer-ground`, `.layer-actor`, `.layer-badge`, `.layer-fx`). In 3D mode the CSS art layers are hidden; the clip is a transparent overlay that carries the lighting grade (`::after`), vignette, flash, speed-lines, template accents and badge over the shared `#toybox-canvas`.

The Toybox 3D engine is split into four classic scripts (no ES-module CORS issues):

- `textures.js` draws every texture on a 2D canvas: 8 face decals, 7 tileable ground patterns, 7 sky gradients, signs and a receipt.
- `character-rig.js` builds the jointed blocky hero (root → body/shadow → torso → head, arms, legs) with a `rightHandMount`, attaches all 10 props, and applies all 9 actions as pure functions of local time (walk bounce, heavy stomp, sprint lean, slip fall, jump launch, idle bob, nervous tremble, victory pose, freeze shock).
- `environments.js` builds the 7 low-poly sets with sky, fog, hemisphere fill, directional lights and slowly bobbing set pieces.
- `engine.js` pre-builds each unique set once and one rig per beat, then `window.Toybox3D.renderAtTime(seconds)` selects the active beat, shows its set, applies the action, animates deterministic 3D particles, solves the camera from `camera_angle` + `camera_move` + `camera_intensity` + `shake`, and renders with one shared `1080×1920` antialiased `WebGLRenderer` (`preserveDrawingBuffer: true`, shadow maps off).

The build emits one `window.ShortRuntime.initBeat(tl, {...})` call per beat for captions, overlays and badge, and one `window.ShortRuntime.initToybox(tl, window.TOYBOX_CONFIG)` call for the 3D stage.

### HyperFrames and GSAP contract

- Root: `id="root"`, `data-composition-id="short-composition"`, `data-start="0"`, `data-width="1080"`, `data-height="1920"`, and `data-duration` locked to the measured final audio duration from `audio-meta.json` (3 decimals, far inside one frame at 30 fps).
- Every scene wrapper and caption clip has `class="clip"`, `data-start`, and `data-duration`; scenes also have `data-role="scene"` and captions `data-role="captions"` with `data-track-kind="captions"`.
- One paused GSAP master timeline is created in `index.html` and registered as `window.__timelines["short-composition"] = tl`.
- GSAP loads from a pinned CDN build (`gsap@3.14.2`). All motion uses explicit absolute values. There are no CSS `@keyframes`, wall-clock timers, DOM measurements in callbacks, or unseeded random calls. Particle and speed-line starting positions are generated at build time with a seeded PRNG; 2D trajectories use fixed offset tables and 3D particles use seeded index math in `engine.js`.
- `#toybox-canvas` sits at `z-index: 0`; scene overlays sit at `z-index: 1`; captions sit at `z-index: 30`. The caption pill stays at `bottom: 380px` with thick stroke and shadow so text reads cleanly over bright 3D sets.
- Deterministic 3D time: the paused master timeline tweens a numeric proxy `{ t: 0 } → { t: totalDuration }` with `ease: "none"`; its `onUpdate` calls `window.Toybox3D.renderAtTime(proxy.t)`. There is no WebGL animation loop. Seeking forward, backward, or to any exact timestamp produces the same 3D frame.
- Captions are centered at `bottom: 380px` inside side margins of 72px. Scene content and badges stay within the top 180px / bottom 340px / side 72px safe area. Background layers fill the frame edge to edge.

## Timing details

- Kokoro gaps: 0.15s intro pad, 0.22s between normal beats, 0.45s before a `pattern` beat, 0.35s before an `outro` beat, 0.50s trailing hold.
- Outside 20–45s raw narration, the script logs a warning but never trims words.
- If `TARGET_DURATION` is set, the script applies the needed `atempo` only inside `[0.92, 1.08]`. If the target cannot be reached in that range, it clamps, logs a warning, keeps all words, and continues; it never speeds up audio abruptly or inserts long dead silences. Changes below 1.5% are skipped.
- The final `narration.wav` is measured with `ffprobe`; that exact `T` is written to `audio-meta.json` and becomes the root `data-duration`.
- Whisper word matching lowercases and strips punctuation/dashes before comparing, so casing and punctuation changes do not break alignment. Dash-joined caption tokens such as `Wait—WHOSE` can match one Whisper token or a joined pair. Missing words are interpolated inside the beat window.

## Acceptance checks

Checked with synthetic timing and selection fixtures (no model downloads and no real Gemini call):

- Parser: `node scripts/parse-shots.mjs inputs/sample_batch.txt` returns 5 stories with 7 beats each (`ok: true`), keeping stressed uppercase words and mixed uppercase runs.
- Schema: Ajv accepts a valid 7-beat selection with the 4 new 3D fields and rejects an invalid value or a missing field for each of `set_theme`, `camera_angle`, `camera_move` and `prop_id`. `build-composition.mjs` also rejects invalid values for all four fields.
- Gemini contract (mocked `fetch`): the prompt lists every 3D enum value and guide; the request body has `responseMimeType: "application/json"`, `thinkingConfig: { thinkingBudget: 0 }`, `maxOutputTokens: 8192` and no `responseJsonSchema`. The tolerant JSON parser, `REPAIR REQUIRED` retry after a bad answer, HTTP 429/5xx backoff, `thinkingConfig` fallback and missing-key error from the earlier fix are unchanged and re-checked with mocked responses.
- Build + validate: a 7-beat story fixture (`the-star-rating-town`, 27 caption chunks) and a 10-beat showcase fixture that covers every theme, angle, move, action, expression and prop build with `validate-composition.mjs` returning `ok: true`, 0 errors and 0 forbidden APIs. `vendor/three.min.js` is bundled locally with esbuild and passes the same forbidden-API scan as first-party files.
- Negative checks (13/13 pass): injecting `Math.random` into `engine.js` or `requestAnimationFrame` into the vendor bundle, removing `#toybox-canvas`, reordering scripts, deleting `vendor/three.min.js`, removing the `initToybox` call, or mismatching a `TOYBOX_CONFIG` beat all fail validation.
- `npx hyperframes lint`: 0 errors (36 composition warnings). `npx hyperframes check --json`: `ok: true`, browser checks enabled (`browserSkipped: false`), runtime, layout, craft and contrast all ok.
- 3D motion proof, same beat (`npx hyperframes snapshot --at 0.1,0.85,1.6` on the science-lab beat): the canvas is never blank; the low-angle camera orbits from the hero's right to the left with clear set parallax; the stomp lift, arms, torso and props change between frames; the caption (`In this TOWN`, `everyone HAS`) and HUD badge (`DON'T PRESS`) stay sharp and readable over the 3D scene.
- Scene coverage: snapshots across a 10-beat showcase confirm all 7 sets (plaza, supermarket, science lab, wooden bridge, library, ice-cream street, rooftop), all 7 angles, all 9 moves, all 9 actions, all 8 faces and all 10 props render without page errors.
- Determinism: seeking 0.3 → 0.9 → 0.3 gives an identical canvas hash. A 30-frame sweep over the 10-beat showcase produced 30 distinct 3D frames, 30 distinct camera poses, beat order 0–9, zero page errors, and the same canvas hash when seeking forward then back to the same timestamp.
- `RENDER_QUALITY=draft bash scripts/finalize.sh the-star-rating-town` passes: lint + check, 393 silent frames rendered at 30 fps (13.1s video, software WebGL, 3m 28s on 2 CPU cores), one FFmpeg mux; ffprobe confirms 1080×1920, H.264 video + AAC audio, 10.5 MB, duration 13.100s (delta 0.000s). A frame extracted from the MP4 at 0.9s shows the 3D lab, hero, badge and caption text.

**Not run in the development sandbox:** real Kokoro TTS, real faster-whisper transcription, a real Gemini API call, and the GitHub Actions workflow itself. HyperFrames automatically launches Chrome with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` on CPU runners, so `.github/workflows/render-shorts.yml` needs no extra WebGL flags. The sandbox had no root access, so Chrome's missing shared libraries and fontconfig were supplied from a temporary local prefix for verification only; nothing outside the repository was changed for CI.

## Limitations

- This is a template system, not a generative video model. Gemini chooses looks only; it cannot invent new scenes or rewrite text.
- Free-tier Gemini quotas and model IDs can change. Update `GEMINI_MODEL` or the enum lists in the schema, scripts, and templates together if you add new options.
- 3D scenes are stylized low-poly primitives built in code (no imported model files) and drawn with software WebGL in headless Chrome. Rendering is CPU-bound.
- HyperFrames loads GSAP from jsDelivr at check/render time, so the runner needs network access to that CDN. Three.js itself is bundled locally into `vendor/three.min.js`.
- `mode`/permissions: the workflow only needs `contents: read`. It uploads artifacts and does not publish videos automatically.
