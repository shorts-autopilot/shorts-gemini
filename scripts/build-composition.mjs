#!/usr/bin/env node
/**
 * Deterministic composition builder.
 * Merges aligned-plan.json + selection.json + audio-meta.json + templates/ into
 * build/<slug>/composition/index.html with copied CSS and JS assets.
 *
 * Gemini output is data only. It never supplies HTML, CSS, GSAP, or caption text.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(SCRIPT_DIR, "..");

export const ALLOWED_TEMPLATES = [
  "hero-dolly",
  "whip-action",
  "snap-closeup",
  "orbit-high",
  "side-track",
  "drop-reveal",
  "pattern-interrupt",
  "outro-freeze",
];
export const ALLOWED_PALETTES = [
  "pastel-day",
  "neon-lab",
  "golden-hour",
  "supermarket-pop",
  "library-warm",
  "sky-arcade",
];
export const ALLOWED_MOTIONS = [
  "dolly-in",
  "dolly-out",
  "pan-left",
  "pan-right",
  "tilt-up",
  "tilt-down",
  "zoom-punch",
  "handheld-bob",
  "freeze-tilt",
];
export const ALLOWED_CAMERA_INTENSITIES = ["subtle", "medium", "intense"];
export const ALLOWED_ACTION_TYPES = [
  "walk-bounce",
  "stomp-heavy",
  "sprint-lean",
  "slip-fall",
  "jump-launch",
  "idle-bob",
  "tremble-nervous",
  "victory-pose",
  "freeze-shock",
];
export const ALLOWED_EXPRESSIONS = ["smile", "smug", "panic", "shock", "focused", "dizzy", "triumph", "deadpan"];
export const ALLOWED_LIGHTING = [
  "warm-sun",
  "cool-desat",
  "cyan-bounce",
  "golden-rim",
  "neon-glow",
  "warning-red",
  "spotlight-dark",
];
export const ALLOWED_EFFECTS = [
  "shake",
  "speedlines",
  "vignette",
  "flash",
  "particles-stars",
  "particles-bubbles",
  "particles-dust",
  "confetti",
];
export const PARTICLE_FLAGS = ["particles-stars", "particles-bubbles", "particles-dust", "confetti"];
export const ALLOWED_SET_THEMES = [
  "plaza-day",
  "supermarket-aisle",
  "science-lab",
  "wooden-bridge",
  "library-hall",
  "ice-cream-street",
  "rooftop-sky",
];
export const ALLOWED_CAMERA_ANGLES = [
  "eye-level",
  "low-angle",
  "high-orbit",
  "over-shoulder",
  "wide-side",
  "close-up-face",
  "dutch-tilt",
];
export const ALLOWED_CAMERA_MOVES = [
  "dolly-in",
  "dolly-out",
  "orbit-left",
  "orbit-right",
  "pan-track",
  "whip-snap",
  "tilt-up",
  "tilt-down",
  "freeze-lock",
];
export const ALLOWED_PROP_IDS = [
  "none",
  "golden-broom",
  "taco",
  "banana-peel",
  "shopping-cart",
  "red-button",
  "blue-button",
  "giant-boots",
  "ice-cream-tower",
  "receipt",
];
export const ALLOWED_NPC_MODES = [
  "none",
  "rival-slip",
  "bystanders-clap",
  "cashier-shock",
  "friend-panic",
  "duo-side-by-side",
];
export const ALLOWED_FRAMING_STYLES = [
  "center",
  "rule-of-thirds-left",
  "rule-of-thirds-right",
  "foreground-peek",
  "over-shoulder-depth",
  "low-wide-env",
];
export const ALLOWED_LIGHTING_MOODS = [
  "bright-day",
  "golden-hour",
  "cool-shadow",
  "dramatic-spotlight",
  "neon-cyan",
  "warning-red",
  "cozy-warm",
];
export const ALLOWED_FOREGROUND_PROPS = [
  "none",
  "doorframe",
  "bushes",
  "lamp-post",
  "bookshelf-edge",
  "counter-edge",
  "bench-corner",
];

const TOYBOX_JS_FILES = ["textures.js", "character-rig.js", "environments.js", "engine.js"];
const THREE_MODULE_PATH = path.join(SCRIPT_DIR, "..", "node_modules", "three", "build", "three.module.js");
const FORBIDDEN_IN_VENDOR = [
  [/@keyframes\b/i, "@keyframes"],
  [/\bMath\s*\.\s*random\b/, "Math.random"],
  [/\bsetInterval\b/, "setInterval"],
  [/\bsetTimeout\b/, "setTimeout"],
  [/\brequestAnimationFrame\b/, "requestAnimationFrame"],
  [/\bDate\s*\.\s*now\b/, "Date.now"],
];

/** Replace the few library-only uses of wall-clock, timer and random helpers with fixed stubs.
 *  The Toybox engine never calls those paths; this keeps the built vendor file free of them too. */
export function sanitizeThreeBundle(code) {
  const stubs = [
    "var __tbxSeed=1;",
    "function __tbxRand(){__tbxSeed=(__tbxSeed*1664525+1013904223)>>>0;return __tbxSeed/4294967296}",
    "function __tbxNoTimer(){return 0}",
    "function __tbxNoRaf(){return 0}",
    "function __tbxNow(){return 0}",
  ].join("");
  const clean = String(code)
    .replace(/\bMath\s*\.\s*random\b/g, "__tbxRand")
    .replace(/\bDate\s*\.\s*now\b/g, "__tbxNow")
    .replace(/\bsetInterval\b/g, "__tbxNoTimer")
    .replace(/\bsetTimeout\b/g, "__tbxNoTimer")
    .replace(/\brequestAnimationFrame\b/g, "__tbxNoRaf");
  return stubs + clean;
}

/** Bundle the local Three.js module build into one classic script that defines global THREE. */
function buildThreeBundle() {
  if (!fs.existsSync(THREE_MODULE_PATH)) {
    throw new Error(`three module build not found at ${THREE_MODULE_PATH}; run npm ci first`);
  }
  const result = buildSync({
    entryPoints: [THREE_MODULE_PATH],
    bundle: true,
    format: "iife",
    globalName: "THREE",
    platform: "browser",
    target: ["es2020"],
    minify: true,
    legalComments: "none",
    write: false,
    logLevel: "silent",
  });
  const output = result.outputFiles && result.outputFiles[0] ? result.outputFiles[0].text : "";
  if (!output) throw new Error("esbuild returned an empty Three.js bundle");
  const clean = sanitizeThreeBundle(output);
  for (const [pattern, label] of FORBIDDEN_IN_VENDOR) {
    if (pattern.test(clean)) throw new Error(`bundled Three.js still contains forbidden ${label}`);
  }
  if (!/\bTHREE\b/.test(clean)) throw new Error("bundled Three.js does not define the THREE global");
  return clean;
}

/** Each scene keeps its named signature look even if Gemini does not request those flags. */
export const TEMPLATE_SIGNATURE_EFFECTS = {
  "hero-dolly": [],
  "whip-action": ["speedlines", "flash", "shake"],
  "snap-closeup": ["vignette"],
  "orbit-high": ["particles-stars"],
  "side-track": [],
  "drop-reveal": ["particles-dust", "shake"],
  "pattern-interrupt": ["vignette", "flash"],
  "outro-freeze": ["vignette", "shake"],
};


function round3(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1000) / 1000;
}

function format3(value) {
  return round3(value).toFixed(3);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function upperRunsIn(text) {
  const runs = [];
  const chars = Array.from(String(text));
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    const isUpper = ch.toUpperCase() === ch && ch.toLowerCase() !== ch;
    if (!isUpper) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < chars.length) {
      const c = chars[j];
      if (!(c.toUpperCase() === c && c.toLowerCase() !== c)) break;
      j += 1;
    }
    const run = chars.slice(i, j).join("");
    if (run.length >= 2) runs.push(run);
    i = j;
  }
  return runs;
}

function highlightTargetsForWords(words) {
  const targets = new Set();
  for (const word of words) {
    targets.add(word.text);
    for (const run of upperRunsIn(word.text)) targets.add(run);
  }
  return targets;
}

function renderWordInner(text, originalUpper, highlightWord) {
  if (originalUpper) return escapeHtml(text);
  // Colour uppercase runs inside mixed tokens such as "Wait—WHOSE" without changing the text.
  let result = "";
  let i = 0;
  const chars = Array.from(String(text));
  while (i < chars.length) {
    const ch = chars[i];
    const isUpper = ch.toUpperCase() === ch && ch.toLowerCase() !== ch;
    if (!isUpper) {
      result += escapeHtml(ch);
      i += 1;
      continue;
    }
    let j = i;
    while (j < chars.length) {
      const c = chars[j];
      if (!(c.toUpperCase() === c && c.toLowerCase() !== c)) break;
      j += 1;
    }
    const run = chars.slice(i, j).join("");
    if (run.length >= 2) {
      const hl = run === highlightWord ? " is-highlight-seg" : "";
      result += `<span class="stress-seg${hl}">${escapeHtml(run)}</span>`;
    } else {
      result += escapeHtml(run);
    }
    i = j;
  }
  return result;
}

function sizeClassFor(text) {
  const len = String(text).length;
  if (len <= 12) return "cap-size-xl";
  if (len <= 18) return "cap-size-lg";
  if (len <= 26) return "cap-size-md";
  if (len <= 36) return "cap-size-sm";
  return "cap-size-xs";
}

/* Only a short story-world stat becomes a corner badge. App-style HUD labels such as
   "CLOSE-UP", "ORBIT 360°" or "FREEZE FRAME" are hidden. */
const STORY_STAT_BADGE_RE = /^(?:VIP|(?:[★$€£#]\s?)?\d+(?:[.,]\d+)?\s?(?:★|%|‰|dB|x|×|kg|g|mg|ml|l|L|km|cm|mm|m|s|sec|min|h|hr|°C|°F|°|K|k|M|B)?(?:\s(?:dB|x|×|kg|g|mg|ml|km|cm|mm|s|sec|min|hr|VIP))?)$/;

export function isStoryStatBadge(text) {
  const value = String(text ?? "").trim();
  if (!value || value.length > 12) return false;
  return STORY_STAT_BADGE_RE.test(value);
}

function buildBadgeHtml(badgeText) {
  if (!badgeText) return "";
  // Draw the star as a CSS shape so the stat badge never depends on a fallback font glyph.
  const star = '<span class="badge-star" aria-hidden="true"></span>';
  const inner = String(badgeText)
    .split("★")
    .map((part) => escapeHtml(part))
    .join(star);
  return `<div class="ui-badge"><span class="badge-label">${inner}</span></div>`;
}

function buildSpeedlines(seedKey) {
  const rng = mulberry32(hashString(`${seedKey}|speedlines`));
  const lines = [];
  for (let i = 0; i < 10; i += 1) {
    const top = pickInt(rng, 250, 1300);
    const left = i % 2 === 0 ? pickInt(rng, 20, 420) : pickInt(rng, 420, 720);
    const width = pickInt(rng, 220, 480);
    const height = pickInt(rng, 5, 11);
    lines.push(
      `<span class="speedline${i % 2 === 0 ? "" : " sl-alt"}" style="left:${left}px;top:${top}px;width:${width}px;height:${height}px"></span>`
    );
  }
  return lines.join("");
}

function buildParticleGroups(effectFlags, seedKey, templateId) {
  const groups = [];
  for (const flag of effectFlags) {
    if (!PARTICLE_FLAGS.includes(flag)) continue;
    const kind = flag === "confetti" ? "confetti" : flag.replace("particles-", "");
    const rng = mulberry32(hashString(`${seedKey}|${flag}`));
    const parts = [];
    for (let i = 0; i < 8; i += 1) {
      let x;
      let y;
      let w;
      let h;
      if (kind === "dust" && templateId === "drop-reveal") {
        x = pickInt(rng, 290, 760);
        y = pickInt(rng, 1030, 1250);
        w = pickInt(rng, 10, 26);
        h = w;
      } else {
        x = pickInt(rng, 80, 1000);
        y = pickInt(rng, 250, 1330);
        if (kind === "bubbles") {
          w = pickInt(rng, 28, 68);
          h = w;
        } else if (kind === "stars") {
          w = pickInt(rng, 16, 34);
          h = w;
        } else if (kind === "confetti") {
          w = pickInt(rng, 16, 28);
          h = pickInt(rng, 10, 18);
        } else {
          w = pickInt(rng, 10, 24);
          h = w;
        }
      }
      parts.push(
        `<span class="particle kind-${kind}" data-particle-kind="${kind}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></span>`
      );
    }
    groups.push(`<div class="particle-group" data-kind="${kind}">${parts.join("")}</div>`);
  }
  return groups.join("");
}

function buildCaptionClips(alignedPlan, selection, totalR) {
  const htmlParts = [];
  const captionData = [];
  const selectionByIndex = new Map(selection.beats.map((beat) => [beat.beat_index, beat]));

  for (const beat of alignedPlan.beats) {
    const beatIndex = Number(beat.beat_index);
    const selBeat = selectionByIndex.get(beatIndex);
    const beatNumber = String(beatIndex + 1).padStart(2, "0");
    const highlightWord = selBeat.highlight_word;
    const beatStartR = round3(beat.start_sec);
    const beatEndR = round3(beat.end_sec);
    let previousEnd = beatStartR;

    for (const chunk of beat.caption_chunks) {
      const chunkIndex = Number(chunk.chunk_index ?? 0);
      let start = round3(Math.max(beatStartR, previousEnd, Number(chunk.start)));
      let end = round3(Math.max(Number(chunk.end), start + 0.033));
      if (end > beatEndR + 0.033) end = round3(Math.min(totalR, beatEndR + 0.033));
      if (end <= start) end = round3(Math.min(totalR, start + 0.033));
      if (end <= start) start = round3(Math.max(0, totalR - 0.033));
      if (end <= start) end = totalR;
      const duration = round3(end - start);
      previousEnd = end;

      const clipId = `cap-${beatNumber}-${String(chunkIndex + 1).padStart(2, "0")}`;
      const wordsHtml = chunk.words
        .map((word, wordIndex) => {
          const classes = ["cap-word"];
          if (word.original_upper) classes.push("stress");
          if (word.text === highlightWord) classes.push("is-highlight");
          return `<span class="${classes.join(" ")}" data-word-index="${wordIndex}">${renderWordInner(word.text, Boolean(word.original_upper), highlightWord)}</span>`;
        })
        .join(" ");

      htmlParts.push(
        [
          `<section id="${clipId}" class="clip caption-clip cap-beat-${beatNumber} ${sizeClassFor(chunk.text)}"`,
          `  data-role="captions" data-track-kind="captions" data-track-index="2"`,
          `  data-beat-index="${beatIndex}" data-chunk-index="${chunkIndex}"`,
          `  data-start="${format3(start)}" data-duration="${format3(duration)}"`,
          `  data-caption-text="${escapeHtml(chunk.text)}">`,
          `  <div class="cap-inner"><div class="cap-chunk">${wordsHtml}</div></div>`,
          `</section>`,
        ].join("\n")
      );

      captionData.push({
        beatId: beatNumber,
        beatIndex,
        chunkIndex,
        clipId,
        start,
        end,
        duration,
        text: chunk.text,
        words: chunk.words.map((word) => ({
          text: word.text,
          start: round3(word.start),
          end: round3(word.end),
        })),
      });
    }
  }
  return { htmlParts, captionData };
}

function replaceTokens(templateText, values, label) {
  const replaced = templateText.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, key) => {
    if (!Object.prototype.hasOwnProperty.call(values, key)) {
      throw new Error(`Unknown placeholder ${match} in ${label}`);
    }
    return String(values[key]);
  });
  if (replaced.includes("{{") || replaced.includes("}}")) {
    throw new Error(`Unreplaced or stray double braces remain in ${label}`);
  }
  return replaced;
}

function readJson(filePath, label) {
  if (!fs.existsSync(filePath)) throw new Error(`${label} not found: ${filePath}`);
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function validateInputs(alignedPlan, selection, audioMeta, slug) {
  if (selection.slug !== slug) throw new Error(`selection slug "${selection.slug}" does not match "${slug}"`);
  if (!ALLOWED_PALETTES.includes(selection.global_palette)) {
    throw new Error(`invalid global_palette: ${selection.global_palette}`);
  }
  if (!Array.isArray(alignedPlan.beats) || alignedPlan.beats.length === 0) {
    throw new Error("aligned-plan has no beats");
  }
  if (!Array.isArray(selection.beats) || selection.beats.length !== alignedPlan.beats.length) {
    throw new Error(`selection has ${selection.beats?.length ?? 0} beats; aligned-plan has ${alignedPlan.beats.length}`);
  }
  if (!Array.isArray(audioMeta.beats) || audioMeta.beats.length !== alignedPlan.beats.length) {
    throw new Error(`audio-meta has ${audioMeta.beats?.length ?? 0} beats; aligned-plan has ${alignedPlan.beats.length}`);
  }
  if (!(Number(audioMeta.total_duration) > 0)) throw new Error("audio-meta.total_duration must be positive");

  const metaByIndex = new Map(audioMeta.beats.map((b) => [Number(b.beat_index), b]));
  for (let i = 0; i < alignedPlan.beats.length; i += 1) {
    const beat = alignedPlan.beats[i];
    const selBeat = selection.beats[i];
    if (Number(beat.beat_index) !== i) throw new Error(`aligned-plan beat ${i} has beat_index ${beat.beat_index}`);
    if (Number(selBeat.beat_index) !== i) throw new Error(`selection beat ${i} has beat_index ${selBeat.beat_index}`);
    if (!ALLOWED_TEMPLATES.includes(selBeat.template_id)) throw new Error(`invalid template_id: ${selBeat.template_id}`);
    if (!ALLOWED_MOTIONS.includes(selBeat.motion_preset)) throw new Error(`invalid motion_preset: ${selBeat.motion_preset}`);
    if (!ALLOWED_CAMERA_INTENSITIES.includes(selBeat.camera_intensity)) {
      throw new Error(`invalid camera_intensity: ${selBeat.camera_intensity}`);
    }
    if (!ALLOWED_ACTION_TYPES.includes(selBeat.action_type)) {
      throw new Error(`invalid action_type: ${selBeat.action_type}`);
    }
    if (!ALLOWED_EXPRESSIONS.includes(selBeat.expression)) {
      throw new Error(`invalid expression: ${selBeat.expression}`);
    }
    if (!ALLOWED_LIGHTING.includes(selBeat.lighting_grade)) throw new Error(`invalid lighting_grade: ${selBeat.lighting_grade}`);
    if (!Array.isArray(selBeat.effect_flags)) throw new Error("effect_flags must be an array");
    for (const flag of selBeat.effect_flags) {
      if (!ALLOWED_EFFECTS.includes(flag)) throw new Error(`invalid effect flag: ${flag}`);
    }
    if (!ALLOWED_SET_THEMES.includes(selBeat.set_theme)) throw new Error(`invalid set_theme: ${selBeat.set_theme}`);
    if (!ALLOWED_CAMERA_ANGLES.includes(selBeat.camera_angle)) throw new Error(`invalid camera_angle: ${selBeat.camera_angle}`);
    if (!ALLOWED_CAMERA_MOVES.includes(selBeat.camera_move)) throw new Error(`invalid camera_move: ${selBeat.camera_move}`);
    if (!ALLOWED_PROP_IDS.includes(selBeat.prop_id)) throw new Error(`invalid prop_id: ${selBeat.prop_id}`);
    if (!ALLOWED_NPC_MODES.includes(selBeat.npc_mode)) throw new Error(`invalid npc_mode: ${selBeat.npc_mode}`);
    if (!ALLOWED_FRAMING_STYLES.includes(selBeat.framing_style)) {
      throw new Error(`invalid framing_style: ${selBeat.framing_style}`);
    }
    if (!ALLOWED_LIGHTING_MOODS.includes(selBeat.lighting_mood)) {
      throw new Error(`invalid lighting_mood: ${selBeat.lighting_mood}`);
    }
    if (!ALLOWED_FOREGROUND_PROPS.includes(selBeat.foreground_prop)) {
      throw new Error(`invalid foreground_prop: ${selBeat.foreground_prop}`);
    }
    const metaBeat = metaByIndex.get(i);
    if (!metaBeat) throw new Error(`audio-meta is missing beat_index ${i}`);
    if (Math.abs(Number(metaBeat.start_sec) - Number(beat.start_sec)) > 0.001 || Math.abs(Number(metaBeat.end_sec) - Number(beat.end_sec)) > 0.001) {
      throw new Error(`aligned-plan beat ${i} timings do not match audio-meta`);
    }
    const allWords = beat.caption_chunks.flatMap((chunk) => chunk.words.map((w) => ({ text: w.text })));
    const validTargets = highlightTargetsForWords(allWords);
    if (!validTargets.has(selBeat.highlight_word)) {
      throw new Error(
        `beat ${i} highlight_word "${selBeat.highlight_word}" is not an exact word or uppercase run from its caption chunks`
      );
    }
  }
}

export function buildComposition({ slug, projectRoot = PROJECT_ROOT }) {
  const buildDir = path.join(projectRoot, "build", slug);
  const alignedPlan = readJson(path.join(buildDir, "aligned-plan.json"), "aligned-plan.json");
  const selection = readJson(path.join(buildDir, "selection.json"), "selection.json");
  const audioMeta = readJson(path.join(buildDir, "audio-meta.json"), "audio-meta.json");
  validateInputs(alignedPlan, selection, audioMeta, slug);

  const templatesRoot = path.join(projectRoot, "templates");
  const baseTemplate = fs.readFileSync(path.join(templatesRoot, "base.html"), "utf8");
  const totalR = round3(audioMeta.total_duration);
  const totalStr = format3(audioMeta.total_duration);
  const beats = alignedPlan.beats;
  const selectionByIndex = new Map(selection.beats.map((beat) => [beat.beat_index, beat]));

  // Scene windows cover the whole audio timeline, including pads and gaps.
  const boundaries = [0];
  for (let i = 1; i < beats.length; i += 1) {
    const midpoint = (Number(beats[i - 1].end_sec) + Number(beats[i].start_sec)) / 2;
    const minimum = boundaries[i - 1] + 0.1;
    const value = round3(Math.min(totalR - 0.1 * (beats.length - i), Math.max(minimum, midpoint)));
    boundaries.push(value);
  }
  boundaries.push(totalR);

  const { htmlParts: captionHtml, captionData } = buildCaptionClips(alignedPlan, selection, totalR);
  const captionsByBeat = new Map();
  for (const caption of captionData) {
    if (!captionsByBeat.has(caption.beatIndex)) captionsByBeat.set(caption.beatIndex, []);
    captionsByBeat.get(caption.beatIndex).push(caption);
  }

  const sceneHtml = [];
  const sceneData = [];
  const toyboxBeats = [];
  for (let i = 0; i < beats.length; i += 1) {
    const beat = beats[i];
    const selBeat = selectionByIndex.get(beat.beat_index);
    const beatIndex = Number(beat.beat_index);
    const beatNumber = String(beatIndex + 1).padStart(2, "0");
    const beatId = `b${beatNumber}`;
    const templateId = selBeat.template_id;
    const sceneStart = boundaries[i];
    const sceneEnd = boundaries[i + 1];
    const sceneDuration = round3(sceneEnd - sceneStart);
    if (sceneDuration <= 0) throw new Error(`beat ${beatIndex} has no scene window`);

    const sceneTemplate = fs.readFileSync(path.join(templatesRoot, "scenes", `${templateId}.html`), "utf8");
    const selectedEffects = [...selBeat.effect_flags];
    const effectiveEffects = [...new Set([...selectedEffects, ...TEMPLATE_SIGNATURE_EFFECTS[templateId]])];
    const hasParticles = effectiveEffects.some((flag) => PARTICLE_FLAGS.includes(flag));
    const badgeCandidate = String(selBeat.badge_text ?? "").trim();
    const badgeText = isStoryStatBadge(badgeCandidate) ? badgeCandidate : "";
    const seedKey = `${slug}|${beatIndex}|${templateId}|${selBeat.motion_preset}`;
    // Keep the scene wrapper free of effect classes. Grade lighting is a pseudo-element
    // and flash, vignette, speed-lines and particles live in dedicated child overlays.
    const sceneClasses = `grade-${selBeat.lighting_grade}`;
    const particlesHtml = hasParticles ? buildParticleGroups(effectiveEffects, seedKey, templateId) : "";
    const speedlinesHtml = effectiveEffects.includes("speedlines") ? buildSpeedlines(seedKey) : "";
    const beatCaptions = captionsByBeat.get(beatIndex) || [];
    const wordTimings = [];
    for (const caption of beatCaptions) {
      for (let wordIndex = 0; wordIndex < caption.words.length; wordIndex += 1) {
        const word = caption.words[wordIndex];
        wordTimings.push({
          clipId: caption.clipId,
          wordIndex,
          text: word.text,
          start: round3(word.start),
          end: round3(word.end),
        });
      }
    }

    const values = {
      BEAT_ID: beatId,
      BEAT_INDEX: String(beatIndex),
      BEAT_NUMBER: beatNumber,
      SCENE_START: format3(sceneStart),
      SCENE_DURATION: format3(sceneDuration),
      TEMPLATE_ID: templateId,
      SCENE_CLASSES: sceneClasses,
      LIGHTING_GRADE: selBeat.lighting_grade,
      BADGE_TEXT: escapeHtml(badgeText),
      BADGE_HTML: buildBadgeHtml(badgeText),
      ACTION_TYPE: selBeat.action_type,
      EXPRESSION: selBeat.expression,
      PARTICLE_GROUPS: particlesHtml,
      SPEEDLINES: speedlinesHtml,
      FX_PARTICLES_CLASS: hasParticles ? "fx-particles-on" : "",
    };
    sceneHtml.push(replaceTokens(sceneTemplate, values, `templates/scenes/${templateId}.html`).trim());

    const beatCaptionsForRuntime = beatCaptions.map((caption) => ({
      clipId: caption.clipId,
      start: caption.start,
      end: caption.end,
    }));

    sceneData.push({
      beatId,
      beatIndex,
      templateId,
      start: sceneStart,
      duration: sceneDuration,
      motionPreset: selBeat.motion_preset,
      cameraIntensity: selBeat.camera_intensity,
      actionType: selBeat.action_type,
      expression: selBeat.expression,
      lightingGrade: selBeat.lighting_grade,
      effectFlags: effectiveEffects,
      selectedEffectFlags: selectedEffects,
      highlightWord: selBeat.highlight_word,
      badgeText,
      speechStart: round3(beat.start_sec),
      speechEnd: round3(beat.end_sec),
      sceneStart,
      sceneEnd,
      sceneDuration,
      captions: beatCaptionsForRuntime,
      wordTimings,
    });

    toyboxBeats.push({
      beat_index: beatIndex,
      beatId,
      template_id: templateId,
      start: sceneStart,
      duration: sceneDuration,
      set_theme: selBeat.set_theme,
      camera_angle: selBeat.camera_angle,
      camera_move: selBeat.camera_move,
      camera_intensity: selBeat.camera_intensity,
      action_type: selBeat.action_type,
      expression: selBeat.expression,
      prop_id: selBeat.prop_id,
      npc_mode: selBeat.npc_mode,
      framing_style: selBeat.framing_style,
      lighting_mood: selBeat.lighting_mood,
      foreground_prop: selBeat.foreground_prop,
      lighting_grade: selBeat.lighting_grade,
      effect_flags: effectiveEffects,
    });
  }

  const serializeForScript = (value) =>
    JSON.stringify(value)
      .replace(/</g, "\\u003c")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  const beatInitCalls = sceneData
    .map((beatConfig) => `      window.ShortRuntime.initBeat(tl, ${serializeForScript(beatConfig)});`)
    .join("\n");

  const toyboxConfig = {
    totalDuration: totalR,
    palette: selection.global_palette,
    beats: toyboxBeats,
  };
  const baseValues = {
    TITLE: escapeHtml(alignedPlan.title || slug),
    SLUG: slug,
    PALETTE: selection.global_palette,
    TOTAL_DURATION: totalStr,
    SCENE_CLIPS: sceneHtml.map((block) => block.replace(/^/gm, "      ")).join("\n"),
    CAPTION_CLIPS: captionHtml.map((block) => block.replace(/^/gm, "      ")).join("\n"),
    BEAT_INIT_CALLS: beatInitCalls,
    TOYBOX_CONFIG: serializeForScript(toyboxConfig),
  };
  const indexHtml = replaceTokens(baseTemplate, baseValues, "templates/base.html");

  // Bundle Three.js locally so headless Chrome never fetches a CDN at render time.
  const threeBundle = buildThreeBundle();
  const compositionDir = path.join(buildDir, "composition");
  fs.rmSync(compositionDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(compositionDir, "styles"), { recursive: true });
  fs.mkdirSync(path.join(compositionDir, "js", "toybox3d"), { recursive: true });
  fs.mkdirSync(path.join(compositionDir, "vendor"), { recursive: true });
  fs.writeFileSync(path.join(compositionDir, "index.html"), indexHtml, "utf8");
  fs.writeFileSync(path.join(compositionDir, "vendor", "three.min.js"), threeBundle, "utf8");
  fs.copyFileSync(path.join(templatesRoot, "styles", "core.css"), path.join(compositionDir, "styles", "core.css"));
  fs.copyFileSync(path.join(templatesRoot, "styles", "captions.css"), path.join(compositionDir, "styles", "captions.css"));
  for (const file of TOYBOX_JS_FILES) {
    const source = path.join(templatesRoot, "js", "toybox3d", file);
    if (!fs.existsSync(source)) throw new Error(`missing Toybox 3D module: ${source}`);
    fs.copyFileSync(source, path.join(compositionDir, "js", "toybox3d", file));
  }
  fs.copyFileSync(path.join(templatesRoot, "js", "timeline-runtime.js"), path.join(compositionDir, "js", "timeline-runtime.js"));

  return {
    slug,
    compositionDir,
    indexFile: path.join(compositionDir, "index.html"),
    totalDuration: round3(audioMeta.total_duration),
    sceneCount: sceneData.length,
    captionClipCount: captionData.length,
    palette: selection.global_palette,
  };
}

function parseArgs(argv) {
  let slug = process.env.SLUG || "";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--slug" && argv[i + 1]) slug = argv[++i];
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node scripts/build-composition.mjs --slug <slug>  (or SLUG=<slug>)");
      process.exit(0);
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  slug = slug.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("pass --slug <slug> or set SLUG");
  return { slug };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  try {
    const { slug } = parseArgs(process.argv.slice(2));
    const result = buildComposition({ slug });
    console.log(JSON.stringify({ ok: true, ...result }, null, 2));
  } catch (error) {
    console.error(`build-composition: ${error.message}`);
    process.exit(1);
  }
}
