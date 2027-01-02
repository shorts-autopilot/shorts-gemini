#!/usr/bin/env bash
# HyperFrames checks, silent render, single FFmpeg audio mux, and ffprobe verification.
# Usage: bash scripts/finalize.sh <slug>   (or SLUG=<slug> bash scripts/finalize.sh)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SLUG="${1:-${SLUG:-}}"
if [[ ! "${SLUG}" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]]; then
  echo "finalize: pass a URL-safe slug as the first argument or set SLUG" >&2
  exit 1
fi

BUILD_DIR="${ROOT}/build/${SLUG}"
COMP_DIR="${BUILD_DIR}/composition"
OUT_DIR="${ROOT}/out"
FINAL_MP4="${OUT_DIR}/${SLUG}.mp4"
SILENT_MP4="${BUILD_DIR}/video-silent.mp4"
AUDIO_PATH="${BUILD_DIR}/audio/narration.wav"
QUALITY="${RENDER_QUALITY:-high}"
SPEED_FACTOR="${SPEED_FACTOR:-1.3}"
if [[ "${QUALITY}" != "draft" && "${QUALITY}" != "high" ]]; then
  echo "finalize: RENDER_QUALITY must be draft or high (got '${QUALITY}')" >&2
  exit 1
fi
if ! [[ "${SPEED_FACTOR}" =~ ^[0-9]+([.][0-9]+)?$ ]] || ! awk -v sp="${SPEED_FACTOR}" 'BEGIN { exit !(sp > 0) }'; then
  echo "finalize: SPEED_FACTOR must be a positive number (got '${SPEED_FACTOR}')" >&2
  exit 1
fi

for required in "${COMP_DIR}/index.html" "${COMP_DIR}/js/timeline-runtime.js" "${AUDIO_PATH}" "${BUILD_DIR}/audio-meta.json"; do
  if [[ ! -f "${required}" ]]; then
    echo "finalize: missing required file: ${required}" >&2
    exit 1
  fi
done
for tool in npx ffmpeg ffprobe node; do
  if ! command -v "${tool}" >/dev/null 2>&1; then
    echo "finalize: required tool not found on PATH: ${tool}" >&2
    exit 1
  fi
done
mkdir -p "${OUT_DIR}"
cd "${COMP_DIR}"

echo "==> hyperframes lint (${SLUG})"
npx hyperframes lint

echo "==> hyperframes check --json (${SLUG})"
CHECK_JSON="${BUILD_DIR}/hyperframes-check.json"
if ! npx hyperframes check --json > "${CHECK_JSON}"; then
  echo "finalize: hyperframes check failed; report follows" >&2
  cat "${CHECK_JSON}" >&2 || true
  exit 1
fi
cat "${CHECK_JSON}"
node - "${CHECK_JSON}" <<'NODE'
const fs = require("node:fs");
const file = process.argv[2];
let data;
try {
  data = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (error) {
  console.error(`finalize: hyperframes check did not return valid JSON: ${error.message}`);
  process.exit(1);
}
if (data && data.ok === false) {
  console.error("finalize: hyperframes check reported ok=false");
  process.exit(1);
}
NODE

echo "==> hyperframes render --quality ${QUALITY} (silent video)"
rm -f "${SILENT_MP4}"
npx hyperframes render --quality "${QUALITY}" --output "../video-silent.mp4"
if [[ ! -s "${SILENT_MP4}" ]]; then
  echo "finalize: silent render was not created" >&2
  exit 1
fi

SRC_SAMPLE_RATE="$(ffprobe -v error -select_streams a:0 -show_entries stream=sample_rate -of default=noprint_wrappers=1:nokey=1 "${AUDIO_PATH}" | head -n 1)"
if [ -z "${SRC_SAMPLE_RATE}" ] || ! [[ "${SRC_SAMPLE_RATE}" =~ ^[0-9]+$ ]]; then
  echo "finalize: could not detect source audio sample rate for ${AUDIO_PATH}" >&2
  exit 1
fi

# Standard output sample rate for AAC compatibility
OUT_SAMPLE_RATE=48000
TARGET_RATE="$(awk -v sr="${SRC_SAMPLE_RATE}" -v sp="${SPEED_FACTOR}" 'BEGIN { printf "%.0f", sr * sp }')"
echo "finalize: applying ${SPEED_FACTOR}x speed (no pitch preservation): src=${SRC_SAMPLE_RATE}Hz -> asetrate=${TARGET_RATE}Hz -> aresample=${OUT_SAMPLE_RATE}Hz"

echo "==> single FFmpeg mux (${SLUG}.mp4)"
rm -f "${FINAL_MP4}"
ffmpeg -y -hide_banner -loglevel error \
  -i "${SILENT_MP4}" \
  -i "${AUDIO_PATH}" \
  -filter:v "setpts=PTS/${SPEED_FACTOR}" \
  -filter:a "asetrate=${TARGET_RATE},aresample=${OUT_SAMPLE_RATE}" \
  -r 30 \
  -c:v libx264 -pix_fmt yuv420p -preset "${X264_PRESET:-medium}" -crf "${X264_CRF:-20}" \
  -c:a aac -b:a 192k \
  -movflags +faststart \
  -shortest \
  "${FINAL_MP4}"

echo "==> ffprobe verification"
RAW_AUDIO_DUR="$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${AUDIO_PATH}" | head -n 1)"
if [ -z "${RAW_AUDIO_DUR}" ] || ! awk -v d="${RAW_AUDIO_DUR}" 'BEGIN { exit !(d > 0) }'; then
  echo "finalize: could not read raw audio duration for ${AUDIO_PATH}" >&2
  exit 1
fi
EXPECTED_DUR="$(awk -v d="${RAW_AUDIO_DUR}" -v sp="${SPEED_FACTOR}" 'BEGIN { printf "%.6f", d / sp }')"
FFPROBE_JSON="${BUILD_DIR}/ffprobe-final.json"
ffprobe -v error -show_entries stream=codec_type,codec_name,width,height,duration,sample_rate:format=duration,size -of json "${FINAL_MP4}" > "${FFPROBE_JSON}"
node - "${FFPROBE_JSON}" "${FINAL_MP4}" "${RAW_AUDIO_DUR}" "${SPEED_FACTOR}" "${EXPECTED_DUR}" "${OUT_SAMPLE_RATE}" <<'NODE'
const fs = require("node:fs");
const [probeFile, outFile, rawAudioDurArg, speedFactorArg, expectedDurArg, outSampleRateArg] = process.argv.slice(2);
const probe = JSON.parse(fs.readFileSync(probeFile, "utf8"));
const errors = [];
const rawAudioDuration = Number(rawAudioDurArg);
const speedFactor = Number(speedFactorArg);
const expectedDuration = Number(expectedDurArg);
const outSampleRate = Number(outSampleRateArg);
const size = fs.statSync(outFile).size;
if (!(size > 100 * 1024)) errors.push(`file size ${size} bytes is not greater than 100 KB`);

const streams = Array.isArray(probe.streams) ? probe.streams : [];
const video = streams.find((s) => s.codec_type === "video");
const audio = streams.find((s) => s.codec_type === "audio");
if (!video) errors.push("no video stream found");
if (!audio) errors.push("no audio stream found");
if (video && (Number(video.width) !== 1080 || Number(video.height) !== 1920)) {
  errors.push(`resolution is ${video.width}x${video.height}, expected 1080x1920`);
}
if (video && video.codec_name !== "h264") {
  errors.push(`video codec is ${video.codec_name}, expected h264`);
}
if (audio && audio.codec_name !== "aac") {
  errors.push(`audio codec is ${audio.codec_name}, expected aac`);
}
if (audio && Number(audio.sample_rate) !== outSampleRate) {
  errors.push(`audio sample rate is ${audio.sample_rate}, expected ${outSampleRate}`);
}

const videoDuration = Number(video && video.duration);
const audioDuration = Number(audio && audio.duration);
const formatDuration = Number(probe.format && probe.format.duration);
if (!Number.isFinite(rawAudioDuration) || rawAudioDuration <= 0) {
  errors.push("raw audio duration is invalid");
}
if (!Number.isFinite(speedFactor) || speedFactor <= 0) {
  errors.push("speed factor is invalid");
}
if (!Number.isFinite(expectedDuration) || expectedDuration <= 0) {
  errors.push("expected duration is invalid");
}
if (!Number.isFinite(videoDuration) || videoDuration <= 0) {
  errors.push("could not read a positive final video duration");
}
if (!Number.isFinite(audioDuration) || audioDuration <= 0) {
  errors.push("could not read a positive final audio duration");
}
if (!Number.isFinite(formatDuration) || formatDuration <= 0) {
  errors.push("could not read a positive format duration");
}
if (Number.isFinite(videoDuration) && videoDuration > 0 && Number.isFinite(expectedDuration) && expectedDuration > 0 && Math.abs(videoDuration - expectedDuration) > 0.10) {
  errors.push(
    `final video duration ${videoDuration.toFixed(3)}s differs from expected ${expectedDuration.toFixed(3)}s by more than 0.10s`
  );
}
if (Number.isFinite(formatDuration) && formatDuration > 0 && Number.isFinite(expectedDuration) && expectedDuration > 0 && Math.abs(formatDuration - expectedDuration) > 0.10) {
  errors.push(
    `final format duration ${formatDuration.toFixed(3)}s differs from expected ${expectedDuration.toFixed(3)}s by more than 0.10s`
  );
}
if (Number.isFinite(videoDuration) && videoDuration > 0 && Number.isFinite(audioDuration) && audioDuration > 0 && Math.abs(videoDuration - audioDuration) > 0.05) {
  errors.push(
    `video duration ${videoDuration.toFixed(3)}s differs from audio duration ${audioDuration.toFixed(3)}s by more than 0.05s`
  );
}
if (errors.length) {
  console.error("finalize: ffprobe verification FAILED");
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
const durationDelta = videoDuration - expectedDuration;
console.log(
  `finalize: duration summary raw_dur=${rawAudioDuration.toFixed(6)} speed_factor=${speedFactor} expected_dur=${expectedDuration.toFixed(6)} final_video_dur=${videoDuration.toFixed(6)} final_audio_dur=${audioDuration.toFixed(6)} format_dur=${formatDuration.toFixed(6)} delta=${durationDelta.toFixed(6)}`
);
console.log(
  JSON.stringify(
    {
      ok: true,
      file: outFile,
      size_bytes: size,
      width: Number(video.width),
      height: Number(video.height),
      video_codec: video.codec_name,
      audio_codec: audio.codec_name,
      audio_sample_rate: Number(audio.sample_rate),
      raw_audio_duration: Number(rawAudioDuration.toFixed(3)),
      speed_factor: speedFactor,
      expected_duration: Number(expectedDuration.toFixed(3)),
      video_duration: Number(videoDuration.toFixed(3)),
      audio_duration: Number(audioDuration.toFixed(3)),
      format_duration: Number(formatDuration.toFixed(3)),
      duration_delta: Number(durationDelta.toFixed(3)),
    },
    null,
    2
  )
);
NODE

echo "==> done: ${FINAL_MP4}"
