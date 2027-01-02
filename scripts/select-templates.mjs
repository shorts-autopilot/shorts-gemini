#!/usr/bin/env node
/**
 * One Gemini request per story. Gemini returns strict JSON art direction only.
 * Template IDs, motion presets, lighting grades, palettes and effect flags are enums.
 * The returned JSON is validated with Ajv before it is written to build/<slug>/selection.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(SCRIPT_DIR, "..");

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
export const RETRY_DELAYS_MS = [5000, 15000, 45000, 90000];
// Exit code for a persistent HTTP 503 (Gemini overloaded). The workflow defers the video and retries it at the end.
export const GEMINI_OVERLOAD_EXIT_CODE = 75;

const ALLOWED = {
  global_palettes: ["pastel-day", "neon-lab", "golden-hour", "supermarket-pop", "library-warm", "sky-arcade"],
  template_ids: [
    "hero-dolly",
    "whip-action",
    "snap-closeup",
    "orbit-high",
    "side-track",
    "drop-reveal",
    "pattern-interrupt",
    "outro-freeze",
  ],
  motion_presets: ["dolly-in", "dolly-out", "pan-left", "pan-right", "tilt-up", "tilt-down", "zoom-punch", "handheld-bob", "freeze-tilt"],
  camera_intensities: ["subtle", "medium", "intense"],
  action_types: [
    "walk-bounce",
    "stomp-heavy",
    "sprint-lean",
    "slip-fall",
    "jump-launch",
    "idle-bob",
    "tremble-nervous",
    "victory-pose",
    "freeze-shock",
  ],
  expressions: ["smile", "smug", "panic", "shock", "focused", "dizzy", "triumph", "deadpan"],
  lighting_grades: ["warm-sun", "cool-desat", "cyan-bounce", "golden-rim", "neon-glow", "warning-red", "spotlight-dark"],
  effect_flags: ["shake", "speedlines", "vignette", "flash", "particles-stars", "particles-bubbles", "particles-dust", "confetti"],
  set_themes: [
    "plaza-day",
    "supermarket-aisle",
    "science-lab",
    "wooden-bridge",
    "library-hall",
    "ice-cream-street",
    "rooftop-sky",
  ],
  camera_angles: ["eye-level", "low-angle", "high-orbit", "over-shoulder", "wide-side", "close-up-face", "dutch-tilt"],
  camera_moves: ["dolly-in", "dolly-out", "orbit-left", "orbit-right", "pan-track", "whip-snap", "tilt-up", "tilt-down", "freeze-lock"],
  prop_ids: [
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
  ],
  npc_modes: ["none", "rival-slip", "bystanders-clap", "cashier-shock", "friend-panic", "duo-side-by-side"],
  framing_styles: [
    "center",
    "rule-of-thirds-left",
    "rule-of-thirds-right",
    "foreground-peek",
    "over-shoulder-depth",
    "low-wide-env",
  ],
  lighting_moods: [
    "bright-day",
    "golden-hour",
    "cool-shadow",
    "dramatic-spotlight",
    "neon-cyan",
    "warning-red",
    "cozy-warm",
  ],
  foreground_props: [
    "none",
    "doorframe",
    "bushes",
    "lamp-post",
    "bookshelf-edge",
    "counter-edge",
    "bench-corner",
  ],
};

const TEMPLATE_GUIDE = [
  "hero-dolly: eye-level glide/dolly with a floating UI badge/counter.",
  "whip-action: fast whip-pan/impact shake with speed-lines and flash.",
  "snap-closeup: tight close-up snap-zoom with rim-light and focus ring.",
  "orbit-high: high-angle clockwise/counter-clockwise simulated parallax orbit.",
  "side-track: side-angle tracking shot with horizontal parallax layers.",
  "drop-reveal: vertical tilt/launch/drop motion with dust/burst particles.",
  "pattern-interrupt: dim vignette hold, chime/flash beat, contrast bloom.",
  "outro-freeze: freeze-frame tilt, warning vignette, zoom pulse end beat.",
];

const ACTION_GUIDE = [
  "walk-bounce: confident or casual walking with an alternating leg/arm swing and bouncy body.",
  "stomp-heavy: heavy slow step, slam down, and body squash impact.",
  "sprint-lean: fast running with a forward-leaning torso and pumping arms.",
  "slip-fall: slipping, legs kicking up, arms flailing, and falling backward.",
  "jump-launch: squash, then a big upward jump or launch with a stretched body.",
  "idle-bob: standing still with gentle breathing and a slow head tilt.",
  "tremble-nervous: nervous shaking and small rapid trembles.",
  "victory-pose: triumphant raised arms, hands on hips, and a proud pulse.",
  "freeze-shock: sudden rigid shock snap with a wide-eyed frozen pose.",
];

const EXPRESSION_GUIDE = [
  "smile: happy ordinary smile.",
  "smug: confident smirk.",
  "panic: worried wide eyes and open mouth.",
  "shock: huge wide eyes and big open mouth.",
  "focused: narrowed determined eyes and firm mouth.",
  "dizzy: swirl or crossed eyes and wobbly mouth.",
  "triumph: joyful closed-eye celebration.",
  "deadpan: flat unimpressed eyes and straight mouth.",
];

const SET_THEME_GUIDE = [
  "plaza-day: sunny town plaza with a stone fountain, benches, trees and lamp posts.",
  "supermarket-aisle: colorful supermarket aisle with tall stocked shelves, glossy tiles and a checkout.",
  "science-lab: cool blue lab with a pedestal button, floating crates and a hanging lamp.",
  "wooden-bridge: planked bridge with railings and a sunny blocky town behind it.",
  "library-hall: warm tall bookshelves, reading table and golden light beams.",
  "ice-cream-street: pastel ice-cream storefront with a striped awning and picnic table.",
  "rooftop-sky: high rooftop with floating obby platforms, a glowing sign and a golden sky.",
];

const CAMERA_ANGLE_GUIDE = [
  "eye-level: straight-on camera at chest height.",
  "low-angle: camera low near the ground looking up at the hero.",
  "high-orbit: camera high above looking down at the set and hero.",
  "over-shoulder: camera off to one side and slightly high for a three-quarter view.",
  "wide-side: camera far to the side for a profile view across the set.",
  "close-up-face: tight camera close to the hero's face.",
  "dutch-tilt: tilted camera with a slanted horizon.",
];

const CAMERA_MOVE_GUIDE = [
  "dolly-in: camera pushes closer to the hero during the beat.",
  "dolly-out: camera pulls back from the hero during the beat.",
  "orbit-left: camera sweeps around the hero to the left.",
  "orbit-right: camera sweeps around the hero to the right.",
  "pan-track: camera slides sideways with the hero and follows.",
  "whip-snap: very fast whip swing that snaps into place early in the beat.",
  "tilt-up: camera rises and tilts up toward the top of the scene.",
  "tilt-down: camera drops and tilts down toward the ground.",
  "freeze-lock: quick snap into a tight locked frame that holds still.",
];

const PROP_GUIDE = [
  "none: no extra prop when the shot direction has no clear object.",
  "golden-broom: a golden broom held in the hero's hand.",
  "taco: a taco held in the hero's hand.",
  "banana-peel: a banana peel on the ground near the hero's feet.",
  "shopping-cart: a shopping cart beside the hero.",
  "red-button: a big glowing red button on a pedestal with a DO NOT PRESS sign.",
  "blue-button: a big glowing blue button on a pedestal with a DO NOT PRESS sign.",
  "giant-boots: oversized red and gold boots on the hero's feet.",
  "ice-cream-tower: a tall three-scoop ice-cream tower held in the hero's hand.",
  "receipt: a long paper receipt held in the hero's hand.",
];

const NPC_MODE_GUIDE = [
  "none: solo hero beat with no secondary characters.",
  "rival-slip: a red-jacket rival slips and falls beside the hero (use for a rival, bully, competitor or prank victim).",
  "bystanders-clap: two bystanders stand left and right and clap for the hero (use for a crowd, audience, onlookers or cheering people).",
  "cashier-shock: a cashier behind the counter flinches in shock (use for a cashier, clerk, shop worker or checkout reaction).",
  "friend-panic: a friend beside the hero paddles their arms in panic (use for a friend, sidekick or helper who panics).",
  "duo-side-by-side: hero and a friend stand side by side facing the camera (use when two characters appear together as a pair).",
];

const FRAMING_STYLE_GUIDE = [
  "center: straight-on centered hero framing.",
  "rule-of-thirds-left: hero sits on the left third of the frame with open space on the right.",
  "rule-of-thirds-right: hero sits on the right third of the frame with open space on the left.",
  "foreground-peek: camera pulls back and sideways behind a foreground prop for a peeking frame.",
  "over-shoulder-depth: camera rises and angles diagonally past a shoulder or NPC into the scene.",
  "low-wide-env: low camera with a wider lens that shows more of the 3D set.",
];

const LIGHTING_MOOD_GUIDE = [
  "bright-day: sunny blue sky, bright white daylight and soft shadows.",
  "golden-hour: warm orange sunset sky with golden key light and long warm shadows.",
  "cool-shadow: cool blue-grey overcast light with soft bluish shadows.",
  "dramatic-spotlight: near-black stage with a hard white spotlight from above and a gold rim.",
  "neon-cyan: dark night stage with cyan key light and pink neon rim.",
  "warning-red: dark red emergency light with a hot red key and amber rim.",
  "cozy-warm: dim warm indoor light with soft cream highlights.",
];

const FOREGROUND_PROP_GUIDE = [
  "none: no foreground frame prop.",
  "doorframe: dark wooden doorframe beam at the far left edge.",
  "bushes: dark low-poly bushes in the lower-left and lower-right corners.",
  "lamp-post: slim lamp post with a faint glowing bulb at the far right edge.",
  "bookshelf-edge: dark bookshelf edge with colored book spines at the far left edge.",
  "counter-edge: dark angled counter corner along the bottom-left foreground.",
  "bench-corner: wooden bench corner in the bottom-right foreground.",
];

export function buildRequestPayload(alignedPlan) {
  // Only these fields are sent to Gemini: slug, beat_index, shot_direction, interrupt, caption_chunks.
  return {
    slug: alignedPlan.slug,
    beats: alignedPlan.beats.map((beat) => ({
      beat_index: beat.beat_index,
      shot_direction: beat.shot_direction,
      interrupt: beat.interrupt,
      caption_chunks: beat.caption_chunks.map((chunk) => ({
        text: chunk.text,
        start: chunk.start,
        end: chunk.end,
        words: chunk.words.map((word) => ({
          text: word.text,
          original_upper: word.original_upper,
          start: word.start,
          end: word.end,
        })),
      })),
    })),
  };
}

export function buildPrompt(payload) {
  const allowedJson = JSON.stringify(ALLOWED, null, 2);
  return [
    "You are the art director for a 1080x1920 stylized 3D toybox motion-graphics Short (a blocky toy hero in a low-poly Three.js set with a real perspective camera).",
    "Choose visual treatments ONLY. Return exactly one JSON object. No markdown, no code fences, no notes, no HTML, no CSS, no GSAP.",
    "",
    "HARD RULES:",
    `1. "slug" must be exactly ${JSON.stringify(payload.slug)}.`,
    `2. "beats" must contain exactly ${payload.beats.length} objects, in order, with beat_index 0 through ${payload.beats.length - 1}.`,
    "3. Read each beat's shot_direction carefully. Base every choice on the place, camera movement, camera angle, body action, speed, impact, objects and emotion words in that shot_direction. global_palette, template_id, motion_preset, camera_intensity, action_type, expression, lighting_grade, set_theme, camera_angle, camera_move, prop_id, npc_mode, framing_style, lighting_mood, foreground_prop and each effect flag MUST be copied from the ALLOWED VALUES below.",
    "4. camera_intensity MUST reflect how strong or fast the camera move is: subtle for gentle or slow moves, medium for normal moves, intense for fast, steep, whip, snap or crash moves.",
    "5. action_type MUST be the closest match for what the avatar's body does in the shot_direction. expression MUST be the closest match for the avatar's face or mood in the shot_direction. Always choose the nearest allowed value; never invent a new value.",
    "6. set_theme MUST be the closest 3D stage for the place where the beat happens. If no place is clear, keep the same set_theme as the previous beat or choose plaza-day for a new story.",
    "7. camera_angle MUST be the closest camera height and framing: eye-level for normal, low-angle for a low hero shot, high-orbit for a high or overhead view, over-shoulder for a three-quarter/side-behind view, wide-side for a wide side view, close-up-face for a face close-up, dutch-tilt for a tilted shot.",
    "8. camera_move MUST be the closest camera movement: dolly-in for push in/zoom in, dolly-out for pull back/zoom out, orbit-left or orbit-right for circle around, pan-track for tracking/following sideways, whip-snap for whip-pan/whip-cut, tilt-up for rising/tilting up, tilt-down for dropping/tilting down, freeze-lock for freeze-frame or locked hold.",
    "9. prop_id MUST be the closest story object that appears or is clearly implied in the shot_direction (for example broom, taco, banana peel, shopping cart, red button, blue button, giant boots, ice-cream tower, receipt). Use \"none\" when no listed prop fits. Never invent a new prop.",
    "10. effect_flags is an array of 0 to 4 unique allowed flags. Pick effects that support the shot direction and mood.",
    "11. highlight_word MUST be copied EXACTLY from that beat's caption_chunks words (same case and punctuation), preferably an uppercase stressed word. An uppercase run inside a mixed word is also valid (for example WHOSE from Wait—WHOSE). Never invent, translate, merge, or reword a caption word.",
    "12. badge_text is optional: only a short story-world stat of at most 12 characters (for example \"3.2★\", \"5.0★\", \"120 dB\", \"VIP\" or \"1.2★\"), with no <, >, tabs or newlines. Do NOT use camera or HUD labels such as \"CLOSE-UP\", \"ORBIT 360°\" or \"FREEZE FRAME\"; the build hides those. Use null when no story stat applies.",
    "13. If interrupt is \"pattern\", strongly prefer template_id \"pattern-interrupt\". If interrupt is \"outro\", strongly prefer \"outro-freeze\".",
    "14. Prefer motion_preset values that fit the chosen template and shot_direction. Vary templates across beats; avoid repeating the same template more than twice in a row.",
    "15. Never change caption wording, caption grouping, beat count, beat_index values, or shot_direction.",
    "16. npc_mode: when shot_direction mentions a rival, friend, cashier, bystander, crowd, audience, onlooker, clerk, sidekick or another character, set npc_mode to the matching option instead of \"none\": rival fall/trip/prank -> \"rival-slip\"; crowd/audience/onlookers cheering or clapping -> \"bystanders-clap\"; cashier/checkout/clerk -> \"cashier-shock\"; panicking friend/helper -> \"friend-panic\"; hero and friend together as a pair -> \"duo-side-by-side\". Keep \"none\" only for a solo hero beat.",
    "17. framing_style: stagger framing across beats. NEVER repeat the exact same set_theme + camera_angle + framing_style on consecutive beats when the shot direction implies a new location, reaction or angle. Use rule-of-thirds-left or rule-of-thirds-right for off-center shots, foreground-peek when a foreground object frames the view, over-shoulder-depth for a three-quarter or reaction view over a shoulder or NPC, low-wide-env for wide establishing or landscape shots, and center only for straight-on hero shots.",
    "18. lighting_mood: when shot_direction mentions a dramatic reveal, warning, alarm, danger, interrupt, night, neon, sunset, golden light, cozy indoor warmth or a sudden mood change, switch lighting_mood to fit it (\"dramatic-spotlight\", \"warning-red\", \"neon-cyan\", \"golden-hour\", \"cozy-warm\", \"cool-shadow\"). Do not keep the same lighting_mood on a beat that describes a strong lighting change.",
    "19. foreground_prop: choose a foreground prop only when shot_direction implies a doorway, bushes, lamp post, bookshelf, counter, bench or foreground frame object, or when framing_style is \"foreground-peek\". Otherwise use \"none\".",
    "",
    "TEMPLATE GUIDE:",
    ...TEMPLATE_GUIDE.map((line) => `- ${line}`),
    "",
    "ACTION TYPE GUIDE:",
    ...ACTION_GUIDE.map((line) => `- ${line}`),
    "",
    "EXPRESSION GUIDE:",
    ...EXPRESSION_GUIDE.map((line) => `- ${line}`),
    "",
    "SET THEME GUIDE (3D stage):",
    ...SET_THEME_GUIDE.map((line) => `- ${line}`),
    "",
    "CAMERA ANGLE GUIDE (3D camera placement):",
    ...CAMERA_ANGLE_GUIDE.map((line) => `- ${line}`),
    "",
    "CAMERA MOVE GUIDE (3D camera motion over the beat):",
    ...CAMERA_MOVE_GUIDE.map((line) => `- ${line}`),
    "",
    "PROP GUIDE (3D story prop):",
    ...PROP_GUIDE.map((line) => `- ${line}`),
    "",
    "NPC MODE GUIDE (3D secondary characters):",
    ...NPC_MODE_GUIDE.map((line) => `- ${line}`),
    "",
    "FRAMING STYLE GUIDE (3D hero placement):",
    ...FRAMING_STYLE_GUIDE.map((line) => `- ${line}`),
    "",
    "LIGHTING MOOD GUIDE (real 3D lights, fog and sky):",
    ...LIGHTING_MOOD_GUIDE.map((line) => `- ${line}`),
    "",
    "FOREGROUND PROP GUIDE (3D lens-edge framing):",
    ...FOREGROUND_PROP_GUIDE.map((line) => `- ${line}`),
    "",
    "REQUIRED JSON SHAPE:",
    "{",
    '  "slug": "story-slug",',
    '  "global_palette": "one allowed palette",',
    '  "beats": [',
    "    {",
    '      "beat_index": 0,',
    '      "template_id": "one allowed template",',
    '      "motion_preset": "one allowed motion preset",',
    '      "camera_intensity": "one allowed camera intensity",',
    '      "action_type": "one allowed action type",',
    '      "expression": "one allowed expression",',
    '      "lighting_grade": "one allowed lighting grade",',
    '      "set_theme": "one allowed set theme",',
    '      "camera_angle": "one allowed camera angle",',
    '      "camera_move": "one allowed camera move",',
    '      "prop_id": "one allowed prop id",',
    '      "npc_mode": "one allowed npc mode",',
    '      "framing_style": "one allowed framing style",',
    '      "lighting_mood": "one allowed lighting mood",',
    '      "foreground_prop": "one allowed foreground prop",',
    '      "effect_flags": ["allowed flag"],',
    '      "highlight_word": "EXACT_WORD_FROM_CAPTION",',
    '      "badge_text": "optional short badge or null"',
    "    }",
    "  ]",
    "}",
    "",
    "ALLOWED VALUES:",
    allowedJson,
    "",
    "STORY INPUT (JSON):",
    JSON.stringify(payload, null, 2),
  ].join("\n");
}

export function geminiFinishReason(responseJson) {
  return responseJson?.candidates?.[0]?.finishReason || null;
}

export function extractGeminiText(responseJson) {
  const candidate = responseJson?.candidates?.[0];
  if (!candidate) {
    const block = responseJson?.promptFeedback?.blockReason;
    throw new Error(`Gemini returned no candidates${block ? ` (blockReason: ${block})` : ""}`);
  }
  const parts = candidate?.content?.parts || [];
  const text = parts
    .filter((part) => typeof part?.text === "string" && part.thought !== true)
    .map((part) => part.text)
    .join("");
  if (!text.trim()) {
    const reason = candidate?.finishReason ? ` (finishReason: ${candidate.finishReason})` : "";
    throw new Error(`Gemini returned an empty response${reason}`);
  }
  return text;
}

function stripTrailingCommas(json) {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < json.length; i += 1) {
    const ch = json[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ",") {
      let next = i + 1;
      while (next < json.length && /\s/.test(json[next])) next += 1;
      if (json[next] === "}" || json[next] === "]") continue;
    }
    out += ch;
  }
  return out;
}

function balancedObjectAt(text, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

export function parseJsonOnly(text) {
  const cleaned = String(text).replace(/^\uFEFF/, "").trim();
  const fence = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const unwrapped = fence ? fence[1].trim() : cleaned;
  let firstError = null;
  const tryParse = (candidate) => {
    if (typeof candidate !== "string" || !candidate.trim()) return undefined;
    for (const variant of [candidate, stripTrailingCommas(candidate)]) {
      try {
        return JSON.parse(variant);
      } catch (error) {
        if (!firstError) firstError = error;
      }
    }
    return undefined;
  };
  const direct = tryParse(unwrapped);
  if (direct !== undefined) return direct;
  // JSON mode may still wrap the object in prose. Try each balanced object in order.
  for (let start = unwrapped.indexOf("{"); start !== -1; start = unwrapped.indexOf("{", start + 1)) {
    const balanced = balancedObjectAt(unwrapped, start);
    if (!balanced) continue;
    const parsed = tryParse(balanced);
    if (parsed !== undefined) return parsed;
  }
  throw new Error(`Gemini response was not valid JSON: ${firstError ? firstError.message : "no JSON object found"}`);
}

export const MAX_REPAIR_ANSWER_CHARS = 8000;
export const MAX_REPAIR_ERROR_CHARS = 1500;

/** Add the rejection reason and previous answer so Gemini can correct its own JSON on the next try. */
export function buildRepairPrompt(prompt, previousText, errorMessage) {
  const answer = String(previousText ?? "").trim();
  const clippedAnswer =
    answer.length > MAX_REPAIR_ANSWER_CHARS
      ? `${answer.slice(0, MAX_REPAIR_ANSWER_CHARS)}\n...[answer cut here]`
      : answer;
  const clippedError = String(errorMessage ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_REPAIR_ERROR_CHARS);
  const lines = [
    prompt,
    "",
    "REPAIR REQUIRED:",
    `Your previous answer was rejected: ${clippedError || "unknown validation error"}`,
  ];
  if (clippedAnswer) {
    lines.push("", "YOUR PREVIOUS ANSWER (may be cut):", clippedAnswer);
  }
  lines.push(
    "",
    "Return the COMPLETE corrected JSON object for the whole story.",
    "Keep every correct field, fix every listed problem, and copy values only from ALLOWED VALUES.",
    "Return JSON only: no markdown, no code fences, no notes."
  );
  return lines.join("\n");
}

export async function callGeminiJson({
  prompt,
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  retryDelaysMs = RETRY_DELAYS_MS,
  log = (message) => console.error(message),
  interpret = parseJsonOnly,
}) {
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  if (typeof fetchImpl !== "function") throw new Error("fetch is not available in this Node.js runtime");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const basePrompt = prompt;
  let activePrompt = prompt;
  const body = {
    systemInstruction: {
      parts: [
        {
          text:
            "You are a strict JSON API and art director for stylized 3D toybox motion-graphics Shorts. " +
            "Read every beat's [shot direction] carefully: its place, camera movement and angle, body action, speed, impact, objects and emotion. " +
            "Pick the closest allowed set_theme, camera_angle, camera_move, prop_id, npc_mode, framing_style, lighting_mood, foreground_prop, action_type, camera_intensity, and expression for that beat, plus the template, motion preset, lighting grade and effects. " +
            "Use npc_mode for any rival, friend, cashier, bystander or pair in the shot, vary set_theme + camera_angle + framing_style across consecutive beats, switch lighting_mood for dramatic reveals, warnings or interrupts, and add a foreground_prop only when the shot calls for lens-edge depth. " +
            "Return only one JSON object that follows the requested JSON shape and uses only allowed enum values.",
        },
      ],
    },
    contents: [{ role: "user", parts: [{ text: activePrompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      // Do NOT add responseJsonSchema here. Gemini rejects large enum schemas with HTTP 400
      // "schema produces a constraint that has too many states for serving". The prompt lists
      // the exact JSON shape and allowed values, and Ajv validates the answer locally.
      temperature: 0.35,
      topP: 0.9,
      maxOutputTokens: 8192,
      // Keep hidden thinking from using up the output budget and cutting the JSON short.
      thinkingConfig: { thinkingBudget: 0 },
    },
  };
  const maxRetries = retryDelaysMs.length;
  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const retry = async (message) => {
      if (attempt >= maxRetries) return false;
      const delay = retryDelaysMs[attempt];
      log(`select-templates: ${message}, retry ${attempt + 1}/${maxRetries} in ${delay / 1000}s`);
      await sleep(delay);
      return true;
    };

    let response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(body),
      });
    } catch (error) {
      lastError = new Error(`Gemini request failed: ${error.message}`);
      if (await retry("network error")) continue;
      throw lastError;
    }

    if (response.ok) {
      let data;
      try {
        data = await response.json();
      } catch (error) {
        lastError = new Error(`Gemini returned an unreadable HTTP response: ${error.message}`);
        if (await retry("unreadable response")) continue;
        throw lastError;
      }
      const finishReason = geminiFinishReason(data);
      let text;
      try {
        text = extractGeminiText(data);
      } catch (error) {
        lastError = error;
        if (await retry(`empty response (finishReason: ${finishReason ?? "unknown"})`)) continue;
        throw lastError;
      }
      try {
        const value = await interpret(text);
        return { value, text, finishReason, attempts: attempt + 1 };
      } catch (error) {
        // Broken, truncated, or invalid answers are retried with the rejection reason so Gemini can fix them.
        const reason = finishReason ? ` (finishReason: ${finishReason})` : "";
        lastError = new Error(`${error.message}${reason}`);
        if (attempt < maxRetries) {
          activePrompt = buildRepairPrompt(basePrompt, text, lastError.message);
          body.contents[0].parts[0].text = activePrompt;
        }
        if (await retry(lastError.message)) continue;
        throw lastError;
      }
    }

    const errorText = await response.text().catch(() => "");
    const detail = errorText.replace(/\s+/g, " ").slice(0, 400);
    lastError = new Error(`Gemini HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
    lastError.httpStatus = response.status;

    // Some models cannot turn thinking off. Drop the hint once and retry the same attempt.
    if (response.status === 400 && /thinking/i.test(detail) && body.generationConfig.thinkingConfig) {
      delete body.generationConfig.thinkingConfig;
      log("select-templates: model rejected thinkingConfig; retrying without it");
      attempt -= 1;
      continue;
    }

    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable) throw lastError;
    if (await retry(`HTTP ${response.status}`)) continue;
  }
  throw lastError || new Error("Gemini request failed");
}

function foldWord(word) {
  return String(word)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc\u2032]/g, "'")
    .replace(/[^\p{L}\p{N}']/gu, "")
    .replace(/^'+|'+$/g, "");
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

const MAX_REPORTED_VALIDATION_ERRORS = 12;

function describeValidationError(err) {
  const params = err.params || {};
  const notes = [];
  if (Array.isArray(params.allowedValues)) notes.push(`allowed: ${params.allowedValues.join(", ")}`);
  if (params.additionalProperty) notes.push(`remove property: ${params.additionalProperty}`);
  if (params.missingProperty) notes.push(`add missing property: ${params.missingProperty}`);
  if (typeof params.limit === "number") notes.push(`limit: ${params.limit}`);
  if (typeof params.type === "string") notes.push(`expected type: ${params.type}`);
  const suffix = notes.length ? ` [${notes.join("; ")}]` : "";
  return `${err.instancePath || "/"} ${err.message}${suffix}`;
}

export function validateSelection(rawSelection, alignedPlan, schemaPath) {
  const resolvedSchemaPath = schemaPath || path.join(PROJECT_ROOT, "schemas", "gemini-selection.schema.json");
  const schema = JSON.parse(fs.readFileSync(resolvedSchemaPath, "utf8"));
  const ajv = new Ajv({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);
  if (!validate(rawSelection)) {
    const errors = validate.errors || [];
    const details = errors.slice(0, MAX_REPORTED_VALIDATION_ERRORS).map(describeValidationError).join("; ");
    const extra = errors.length > MAX_REPORTED_VALIDATION_ERRORS
      ? `; ...and ${errors.length - MAX_REPORTED_VALIDATION_ERRORS} more`
      : "";
    throw new Error(`Gemini selection failed schema validation: ${details}${extra}`);
  }

  const selection = JSON.parse(JSON.stringify(rawSelection));
  if (selection.slug !== alignedPlan.slug) {
    throw new Error(`Gemini slug "${selection.slug}" does not match story slug "${alignedPlan.slug}"`);
  }
  if (selection.beats.length !== alignedPlan.beats.length) {
    throw new Error(`Gemini returned ${selection.beats.length} beats; story has ${alignedPlan.beats.length}`);
  }

  const warnings = [];
  const allowedTemplates = new Set(ALLOWED.template_ids);
  for (let i = 0; i < alignedPlan.beats.length; i += 1) {
    const planBeat = alignedPlan.beats[i];
    const beat = selection.beats[i];
    if (beat.beat_index !== i) {
      throw new Error(`Gemini beat ${i} has beat_index ${beat.beat_index}; expected ${i}`);
    }
    if (!allowedTemplates.has(beat.template_id)) {
      throw new Error(`Gemini beat ${i} has disallowed template_id "${beat.template_id}"`);
    }
    const words = planBeat.caption_chunks.flatMap((chunk) => chunk.words.map((w) => w.text));
    const targets = new Set(words);
    for (const word of words) for (const run of upperRunsIn(word)) targets.add(run);
    if (!targets.has(beat.highlight_word)) {
      // Be forgiving only for case/punctuation drift; never accept a word that is not in the caption.
      const folded = foldWord(beat.highlight_word);
      const matches = [...targets].filter((word) => foldWord(word) === folded);
      if (matches.length === 1) {
        warnings.push(`beat ${i}: highlight_word "${beat.highlight_word}" canonicalized to exact caption token "${matches[0]}"`);
        beat.highlight_word = matches[0];
      } else {
        throw new Error(
          `Gemini beat ${i} highlight_word "${beat.highlight_word}" is not an exact caption word. ` +
            `Use one of: ${[...targets].join(", ")}`
        );
      }
    }
  }
  return { selection, warnings };
}

function parseArgs(argv) {
  let slug = process.env.SLUG || "";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--slug" && argv[i + 1]) slug = argv[++i];
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: GEMINI_API_KEY=... node scripts/select-templates.mjs --slug <slug>  (or SLUG=<slug>)");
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
  (async () => {
    let slug;
    try {
      slug = parseArgs(process.argv.slice(2)).slug;
    } catch (error) {
      console.error(`select-templates: ${error.message}`);
      process.exit(1);
    }

    const apiKey = (process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      console.error(
        "select-templates: GEMINI_API_KEY is missing. Add it as a GitHub Actions secret or export it locally. " +
          "Never commit keys to the repository."
      );
      process.exit(1);
    }

    const buildDir = path.join(PROJECT_ROOT, "build", slug);
    const alignedPath = path.join(buildDir, "aligned-plan.json");
    if (!fs.existsSync(alignedPath)) {
      console.error(`select-templates: ${alignedPath} not found. Run align-whisper.py first.`);
      process.exit(1);
    }
    const alignedPlan = JSON.parse(fs.readFileSync(alignedPath, "utf8"));
    const model = (process.env.GEMINI_MODEL || "").trim() || DEFAULT_GEMINI_MODEL;
    const payload = buildRequestPayload(alignedPlan);
    const prompt = buildPrompt(payload);

    try {
      console.error(`select-templates: one request for ${slug} using ${model} (${alignedPlan.beats.length} beats)`);
      const { value, attempts } = await callGeminiJson({
        prompt,
        apiKey,
        model,
        interpret: (text) => validateSelection(parseJsonOnly(text), alignedPlan),
      });
      const { selection, warnings } = value;
      for (const warning of warnings) console.error(`select-templates: WARNING: ${warning}`);
      const outPath = path.join(buildDir, "selection.json");
      fs.writeFileSync(outPath, JSON.stringify(selection, null, 2) + "\n", "utf8");
      console.log(
        JSON.stringify(
          {
            ok: true,
            slug,
            model,
            attempts,
            palette: selection.global_palette,
            templates: selection.beats.map((b) => b.template_id),
            output: outPath,
          },
          null,
          2
        )
      );
    } catch (error) {
      console.error(`select-templates: ${error.message}`);
      if (error.httpStatus === 503) {
        console.error(`select-templates: Gemini is overloaded (HTTP 503); marking ${slug} for a retry at the end of the run.`);
        process.exit(GEMINI_OVERLOAD_EXIT_CODE);
      }
      process.exit(1);
    }
  })();
}
