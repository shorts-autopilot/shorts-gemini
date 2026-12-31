#!/usr/bin/env node
/**
 * Strict post-build content validator. Exits non-zero if any required check fails.
 * Checks: template tokens, root attributes/duration, scene clip count, every caption
 * chunk verbatim inside a caption clip, and forbidden nondeterministic code.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(SCRIPT_DIR, "..");

const REQUIRED_LOCAL_SCRIPTS = [
  "./vendor/three.min.js",
  "./js/toybox3d/textures.js",
  "./js/toybox3d/character-rig.js",
  "./js/toybox3d/environments.js",
  "./js/toybox3d/engine.js",
  "./js/timeline-runtime.js",
];
const TOYBOX_BEAT_FIELDS = [
  "set_theme",
  "camera_angle",
  "camera_move",
  "prop_id",
  "npc_mode",
  "framing_style",
  "lighting_mood",
  "foreground_prop",
];

function decodeHtml(text) {
  return String(text)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function getAttr(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i");
  const match = tag.match(re);
  return match ? decodeHtml(match[1]) : null;
}

function walkTextFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTextFiles(full, out);
    else if (/\.(html|js|css|mjs)$/i.test(entry.name)) out.push(full);
  }
  return out;
}

export function validateComposition({ slug, projectRoot = PROJECT_ROOT }) {
  const errors = [];
  const buildDir = path.join(projectRoot, "build", slug);
  const compositionDir = path.join(buildDir, "composition");
  const indexPath = path.join(compositionDir, "index.html");
  const planPath = path.join(buildDir, "plan.json");
  const metaPath = path.join(buildDir, "audio-meta.json");
  const selectionPath = path.join(buildDir, "selection.json");

  for (const [label, file] of [
    ["index.html", indexPath],
    ["plan.json", planPath],
    ["audio-meta.json", metaPath],
    ["selection.json", selectionPath],
  ]) {
    if (!fs.existsSync(file)) errors.push(`missing required file: ${label} (${file})`);
  }
  if (errors.length) return { ok: false, errors, warnings: [] };

  const html = fs.readFileSync(indexPath, "utf8");
  const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
  const audioMeta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
  const selection = JSON.parse(fs.readFileSync(selectionPath, "utf8"));

  // 1. Leftover template tokens in the rendered HTML.
  if (html.includes("{{") || html.includes("}}")) {
    const samples = [];
    const re = /\{\{[^{}]{0,60}\}\}|\{\{|\}\}/g;
    let match;
    while ((match = re.exec(html)) && samples.length < 5) samples.push(match[0]);
    errors.push(`leftover "{{" or "}}" template token in index.html: ${samples.join(", ")}`);
  }

  // 2. Root element attributes and duration.
  const rootMatch = html.match(/<div\b[^>]*\bid="root"[^>]*>/i);
  if (!rootMatch) {
    errors.push('root element with id="root" not found');
  } else {
    const rootTag = rootMatch[0];
    const compositionId = getAttr(rootTag, "data-composition-id");
    if (!compositionId) errors.push("root element is missing data-composition-id");
    if (compositionId && compositionId !== "short-composition") {
      errors.push(`root data-composition-id is "${compositionId}", expected "short-composition"`);
    }
    const dataStart = getAttr(rootTag, "data-start");
    if (dataStart !== "0") errors.push(`root data-start is "${dataStart}", expected "0"`);
    const width = getAttr(rootTag, "data-width");
    const height = getAttr(rootTag, "data-height");
    if (width !== "1080") errors.push(`root data-width is "${width}", expected "1080"`);
    if (height !== "1920") errors.push(`root data-height is "${height}", expected "1920"`);
    const durationRaw = getAttr(rootTag, "data-duration");
    const duration = Number(durationRaw);
    const audioDuration = Number(audioMeta.total_duration);
    if (!Number.isFinite(duration) || duration <= 0) {
      errors.push(`root data-duration is not a positive number: "${durationRaw}"`);
    } else if (!Number.isFinite(audioDuration) || audioDuration <= 0) {
      errors.push(`audio-meta.json total_duration is invalid: "${audioMeta.total_duration}"`);
    } else if (Math.abs(duration - audioDuration) > 0.05) {
      errors.push(
        `duration drift: root data-duration=${duration.toFixed(3)}s vs audio-meta total_duration=${audioDuration.toFixed(3)}s ` +
          `(difference ${Math.abs(duration - audioDuration).toFixed(3)}s > 0.05s)`
      );
    }
  }

  // 2b. Toybox 3D stage: canvas, local script order, engine bundle and config.
  const canvasTagMatch = html.match(/<canvas\b[^>]*\bid="toybox-canvas"[^>]*>/i);
  if (!canvasTagMatch) {
    errors.push('3D canvas with id="toybox-canvas" not found in index.html');
  } else {
    const canvasWidth = getAttr(canvasTagMatch[0], "width");
    const canvasHeight = getAttr(canvasTagMatch[0], "height");
    if (canvasWidth !== "1080" || canvasHeight !== "1920") {
      errors.push(`#toybox-canvas is ${canvasWidth}x${canvasHeight}, expected 1080x1920`);
    }
  }
  const localScripts = [];
  const scriptRe = /<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi;
  let scriptMatch;
  while ((scriptMatch = scriptRe.exec(html))) {
    const src = scriptMatch[1];
    if (!/^https?:\/\//i.test(src)) localScripts.push(src);
  }
  const scriptOrderOk =
    localScripts.length === REQUIRED_LOCAL_SCRIPTS.length &&
    REQUIRED_LOCAL_SCRIPTS.every((src, index) => localScripts[index] === src);
  if (!scriptOrderOk) {
    errors.push(
      `local script order is [${localScripts.join(", ")}], expected [${REQUIRED_LOCAL_SCRIPTS.join(", ")}]`
    );
  }
  for (const rel of REQUIRED_LOCAL_SCRIPTS) {
    if (!fs.existsSync(path.join(compositionDir, rel))) errors.push(`missing 3D asset: ${rel}`);
  }
  const enginePath = path.join(compositionDir, "js", "toybox3d", "engine.js");
  if (fs.existsSync(enginePath) && !/window\.Toybox3D\s*=/.test(fs.readFileSync(enginePath, "utf8"))) {
    errors.push("window.Toybox3D is not defined in js/toybox3d/engine.js");
  }
  const runtimePath = path.join(compositionDir, "js", "timeline-runtime.js");
  if (fs.existsSync(runtimePath) && !/window\.Toybox3D\.renderAtTime\s*\(/.test(fs.readFileSync(runtimePath, "utf8"))) {
    errors.push("timeline-runtime.js does not drive window.Toybox3D.renderAtTime");
  }
  if (!/window\.ShortRuntime\.initToybox\s*\(\s*tl\s*,\s*window\.TOYBOX_CONFIG\s*\)/.test(html)) {
    errors.push("index.html does not call window.ShortRuntime.initToybox(tl, window.TOYBOX_CONFIG)");
  }
  const configMatch = html.match(/^[ \t]*window\.TOYBOX_CONFIG\s*=\s*(\{.*\});[ \t]*$/m);
  let toyboxConfig = null;
  if (!configMatch) {
    errors.push("window.TOYBOX_CONFIG assignment not found in index.html");
  } else {
    try {
      toyboxConfig = JSON.parse(configMatch[1]);
    } catch (error) {
      errors.push(`window.TOYBOX_CONFIG is not valid JSON: ${error.message}`);
    }
  }
  if (toyboxConfig) {
    const configDuration = Number(toyboxConfig.totalDuration);
    const audioDuration = Number(audioMeta.total_duration);
    if (!(configDuration > 0) || !(audioDuration > 0) || Math.abs(configDuration - audioDuration) > 0.05) {
      errors.push(`window.TOYBOX_CONFIG totalDuration=${toyboxConfig.totalDuration} does not match audio-meta ${audioMeta.total_duration}`);
    }
    const cfgBeats = Array.isArray(toyboxConfig.beats) ? toyboxConfig.beats : [];
    const planBeatCount = Array.isArray(plan.beats) ? plan.beats.length : 0;
    if (cfgBeats.length !== planBeatCount) {
      errors.push(`window.TOYBOX_CONFIG beat count ${cfgBeats.length} does not equal plan beat count ${planBeatCount}`);
    }
    for (let i = 0; i < cfgBeats.length; i += 1) {
      const cfgBeat = cfgBeats[i] || {};
      const selBeat = selection.beats && selection.beats[i];
      for (const field of TOYBOX_BEAT_FIELDS) {
        if (typeof cfgBeat[field] !== "string" || !cfgBeat[field]) {
          errors.push(`window.TOYBOX_CONFIG beat ${i} is missing ${field}`);
        } else if (selBeat && cfgBeat[field] !== selBeat[field]) {
          errors.push(`window.TOYBOX_CONFIG beat ${i} ${field} "${cfgBeat[field]}" does not match selection "${selBeat[field]}"`);
        }
      }
      if (!(Number(cfgBeat.duration) > 0)) errors.push(`window.TOYBOX_CONFIG beat ${i} has invalid duration`);
      if (!Array.isArray(cfgBeat.effect_flags)) errors.push(`window.TOYBOX_CONFIG beat ${i} is missing effect_flags`);
    }
  }

  // 3. Scene clip count and timing.
  const sceneTags = html.match(/<section\b[^>]*\bdata-role="scene"[^>]*>/g) || [];
  const planBeats = plan.beats || [];
  if (sceneTags.length !== planBeats.length) {
    errors.push(`scene clip count ${sceneTags.length} does not equal plan beat count ${planBeats.length}`);
  }
  if (selection.beats && selection.beats.length !== planBeats.length) {
    errors.push(`selection beat count ${selection.beats.length} does not equal plan beat count ${planBeats.length}`);
  }
  sceneTags.forEach((tag, index) => {
    if (!/\bclass="[^"]*\bclip\b[^"]*"/.test(tag)) errors.push(`scene clip ${index + 1} is missing class="clip"`);
    const start = Number(getAttr(tag, "data-start"));
    const duration = Number(getAttr(tag, "data-duration"));
    if (!Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0) {
      errors.push(`scene clip ${index + 1} has invalid data-start/data-duration`);
    }
    const beatIndex = getAttr(tag, "data-beat-index");
    if (beatIndex !== String(index)) errors.push(`scene clip ${index + 1} has data-beat-index "${beatIndex}", expected "${index}"`);
    if (/\bfx-flash\b/.test(getAttr(tag, "class") || "")) {
      errors.push(`scene clip ${index + 1} has fx-flash on the scene wrapper; effects must use child overlays`);
    }
  });

  // 3b. Every scene must keep the layered stage hooks and actor data attributes.
  const sceneBlocks = [];
  const sceneBlockRe = /<section\b[^>]*\bdata-role="scene"[^>]*>([\s\S]*?)<\/section>/g;
  let sceneBlockMatch;
  while ((sceneBlockMatch = sceneBlockRe.exec(html))) sceneBlocks.push(sceneBlockMatch[1]);
  const requiredSceneHooks = [
    'class="scene-stage"',
    'class="layer-bg"',
    'class="layer-mid"',
    'class="layer-ground"',
    'class="layer-actor"',
    'class="actor-shadow"',
    'class="actor-body"',
    'class="actor-leg actor-leg-l"',
    'class="actor-leg actor-leg-r"',
    'class="actor-torso"',
    'class="actor-arm actor-arm-l"',
    'class="actor-arm actor-arm-r"',
    'class="actor-head"',
    'class="actor-face"',
    'class="layer-badge"',
    'class="layer-fx"',
    'class="fx-speedlines"',
    'class="fx-particles',
    'class="fx-vignette-overlay"',
    'class="fx-flash-overlay"',
  ];
  sceneBlocks.forEach((block, index) => {
    for (const hook of requiredSceneHooks) {
      if (!block.includes(hook)) errors.push(`scene clip ${index + 1} is missing required layer hook ${hook}`);
    }
    if (!/\bdata-action="[^"]+"/.test(block)) errors.push(`scene clip ${index + 1} is missing data-action`);
    if (!/\bdata-expression="[^"]+"/.test(block)) errors.push(`scene clip ${index + 1} is missing data-expression`);
  });

  // 4. Every caption chunk from plan.json must appear verbatim in a caption clip.
  const captionBlockRe = /<section\b[^>]*\bdata-role="captions"[^>]*>([\s\S]*?)<\/section>/g;
  const captionClips = [];
  let clipMatch;
  while ((clipMatch = captionBlockRe.exec(html))) {
    const openTag = clipMatch[0].slice(0, clipMatch[0].indexOf(">") + 1);
    const body = clipMatch[1];
    const chunkMatch = body.match(/<div\b[^>]*class="[^"]*\bcap-chunk\b[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const renderedText = chunkMatch ? decodeHtml(chunkMatch[1].replace(/<[^>]+>/g, "")) : "";
    const attrText = getAttr(openTag, "data-caption-text");
    captionClips.push({
      start: getAttr(openTag, "data-start"),
      duration: getAttr(openTag, "data-duration"),
      beatIndex: getAttr(openTag, "data-beat-index"),
      textAttr: attrText,
      textRendered: renderedText,
      openTag,
    });
  }

  const expectedChunks = planBeats.flatMap((beat) =>
    (beat.caption_chunks || []).map((chunk) => ({ beatIndex: String(beat.beat_index), text: chunk.text }))
  );
  if (captionClips.length !== expectedChunks.length) {
    errors.push(`caption clip count ${captionClips.length} does not equal plan caption chunk count ${expectedChunks.length}`);
  }
  let searchFrom = 0;
  for (const expected of expectedChunks) {
    let foundIndex = -1;
    for (let i = searchFrom; i < captionClips.length; i += 1) {
      if (captionClips[i].textRendered === expected.text && captionClips[i].textAttr === expected.text) {
        foundIndex = i;
        break;
      }
    }
    if (foundIndex === -1) {
      const anywhere = captionClips.some((c) => c.textRendered === expected.text || c.textAttr === expected.text);
      errors.push(
        `caption chunk missing verbatim in caption clips: beat ${expected.beatIndex} "${expected.text}"` +
          (anywhere ? " (found out of order or with mismatched rendered/attribute text)" : "")
      );
    } else {
      const clip = captionClips[foundIndex];
      if (!/\bclass="[^"]*\bclip\b[^"]*"/.test(clip.openTag)) {
        errors.push(`caption clip for "${expected.text}" is missing class="clip"`);
      }
      if (!(Number(clip.duration) > 0) || !Number.isFinite(Number(clip.start))) {
        errors.push(`caption clip for "${expected.text}" has invalid data-start/data-duration`);
      }
      searchFrom = foundIndex + 1;
    }
  }

  // 5. Forbidden nondeterministic output in HTML/CSS/JS assets.
  const sourceFiles = walkTextFiles(compositionDir);
  for (const file of sourceFiles) {
    const text = fs.readFileSync(file, "utf8");
    const rel = path.relative(compositionDir, file).split(path.sep).join("/");
    if (/@keyframes\b/i.test(text)) errors.push(`forbidden @keyframes found in ${rel}`);
    if (/\bMath\s*\.\s*random\b/.test(text)) errors.push(`forbidden Math.random found in ${rel}`);
    if (/\bsetInterval\b/.test(text)) errors.push(`forbidden setInterval found in ${rel}`);
    if (/\bsetTimeout\b/.test(text)) errors.push(`forbidden setTimeout found in ${rel}`);
    if (/\brequestAnimationFrame\b/.test(text)) errors.push(`forbidden requestAnimationFrame found in ${rel}`);
    if (/\bDate\s*\.\s*now\b/.test(text)) errors.push(`forbidden Date.now found in ${rel}`);
  }

  // 6. Timeline registration must exist in the rendered HTML.
  if (!html.includes('window.__timelines["short-composition"] = tl')) {
    errors.push('paused master timeline is not registered on window.__timelines["short-composition"]');
  }

  const warnings = [];
  if (selection.global_palette) {
    const paletteClass = `palette-${selection.global_palette}`;
    if (!html.includes(paletteClass)) warnings.push(`root palette class ${paletteClass} was not found`);
  }

  return {
    ok: errors.length === 0,
    slug,
    errors,
    warnings,
    summary: {
      beats: planBeats.length,
      sceneClips: sceneTags.length,
      captionChunks: expectedChunks.length,
      captionClips: captionClips.length,
      rootDuration: Number(getAttr(rootMatch ? rootMatch[0] : "", "data-duration")),
      audioDuration: Number(audioMeta.total_duration),
    },
  };
}

function parseArgs(argv) {
  let slug = process.env.SLUG || "";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--slug" && argv[i + 1]) slug = argv[++i];
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node scripts/validate-composition.mjs --slug <slug>  (or SLUG=<slug>)");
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
    const result = validateComposition({ slug });
    if (result.ok) {
      for (const warning of result.warnings) console.error(`validate-composition: WARNING: ${warning}`);
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.error(`validate-composition: FAILED for ${slug}`);
      for (const error of result.errors) console.error(`  - ${error}`);
      console.error(JSON.stringify(result.summary || {}, null, 2));
      process.exit(1);
    }
  } catch (error) {
    console.error(`validate-composition: ${error.message}`);
    process.exit(1);
  }
}
