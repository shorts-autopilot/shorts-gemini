/* Shared deterministic GSAP runtime.
   Everything here writes explicit start and end values at absolute times on the paused master
   timeline. Motion is driven only by GSAP fromTo tweens, fixed offset tables and beat data.
   No wall-clock state, no unseeded randomness, no DOM measurement. */
(function () {
  "use strict";

  const INTENSITY = { subtle: 0.6, medium: 1.0, intense: 1.5 };
  const DEPTH = { bg: 0.35, mid: 0.7, actor: 1.0 };
  const SHAKE_OFFSETS = [1, -1, 0.8, -0.7, 0.5, -0.4, 0.2, 0];
  const SHAKE_Y_OFFSETS = [-0.6, 0.5, -0.4, 0.35, -0.25, 0.2, -0.1, 0];
  const SHAKE_ROT_OFFSETS = [0.7, -0.6, 0.5, -0.4, 0.3, -0.25, 0.12, 0];
  const HANDHELD_X = [0.8, -0.9, 0.7, -0.6, 0.85, -0.75, 0.5, -0.45, 0.3, -0.25];
  const HANDHELD_Y = [-0.6, 0.7, -0.5, 0.45, -0.7, 0.55, -0.35, 0.3, -0.2, 0.15];
  const HANDHELD_ROT = [0.6, -0.7, 0.5, -0.4, 0.6, -0.5, 0.3, -0.25, 0.18, -0.12];
  const SPRINT_JITTER = [0, 16, -10, 12, -14, 8, -6, 10, -12, 5];
  const SPRINT_BOB = [0, -10, -4, -12, -6, -10, -3, -11, -5, -9];
  const TREMBLE_X = [5, -4, 3, -5, 4, -3, 2, -4, 5, -2, 3, -5];

  function has(list, value) {
    return Array.isArray(list) && list.indexOf(value) !== -1;
  }

  function toyboxActive() {
    return !!(window.Toybox3D && typeof window.Toybox3D.renderAtTime === "function" && window.TOYBOX_CONFIG);
  }

  function addFromTo(tl, el, fromVars, toVars, at, renderNow) {
    if (!el) return;
    const to = Object.assign({}, toVars);
    to.immediateRender = renderNow === true;
    tl.fromTo(el, fromVars, to, at);
  }

  function bodyPose(overrides) {
    return Object.assign({ x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, overrides || {});
  }

  function limbPose(overrides) {
    return Object.assign({ x: 0, y: 0, rotation: 0 }, overrides || {});
  }

  function torsoPose(overrides) {
    return Object.assign({ y: 0, rotation: 0, scaleX: 1, scaleY: 1 }, overrides || {});
  }

  function headPose(overrides) {
    return Object.assign({ x: 0, y: 0, rotation: 0 }, overrides || {});
  }

  function shadowPose(overrides) {
    return Object.assign({ x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1 }, overrides || {});
  }

  /* ---------- Camera motion with three-layer parallax ---------- */

  function applyCameraMotion(tl, sceneEl, motionPreset, intensity, start, duration) {
    if (!sceneEl) return;
    const m = INTENSITY[intensity] || 1.0;
    const dur = Math.max(0.1, Number(duration) || 0.1);
    const preset = motionPreset || "dolly-in";
    const layers = [
      { el: sceneEl.querySelector(".layer-bg"), depth: DEPTH.bg },
      { el: sceneEl.querySelector(".layer-mid"), depth: DEPTH.mid },
      { el: sceneEl.querySelector(".layer-actor"), depth: DEPTH.actor },
    ].filter((layer) => layer.el);
    if (layers.length === 0) return;

    const zoomScale = (base, depth) => 1 + (base - 1) * depth;

    if (preset === "zoom-punch") {
      const snap = Math.min(0.18, dur * 0.5);
      const rest = Math.max(0, dur - snap);
      layers.forEach((layer) => {
        const d = layer.depth;
        addFromTo(
          tl,
          layer.el,
          { x: 0, y: 0, scale: zoomScale(1.35, d), rotation: 0 },
          { x: 0, y: 0, scale: zoomScale(1.08, d), rotation: 0, duration: snap, ease: "power3.out" },
          start,
          true
        );
        if (rest > 0.02) {
          addFromTo(
            tl,
            layer.el,
            { x: 0, y: 0, scale: zoomScale(1.08, d), rotation: 0 },
            { x: 0, y: 0, scale: zoomScale(1.15, d), rotation: 0, duration: rest, ease: "sine.inOut" },
            start + snap,
            false
          );
        }
      });
      return;
    }

    if (preset === "freeze-tilt") {
      const snap = Math.min(0.15, Math.max(0.05, dur * 0.35));
      const rest = Math.max(0, dur - snap);
      layers.forEach((layer) => {
        const d = layer.depth;
        const from = { x: 0, y: 0, rotation: 0, scale: 1 };
        const locked = { x: 0, y: 0, rotation: -4 * m * d, scale: 1 + 0.12 * d };
        addFromTo(
          tl,
          layer.el,
          from,
          Object.assign({}, locked, { duration: snap, ease: "power3.out" }),
          start,
          true
        );
        if (rest > 0.02) {
          addFromTo(
            tl,
            layer.el,
            Object.assign({}, locked),
            Object.assign({}, locked, { duration: rest, ease: "none" }),
            start + snap,
            false
          );
        }
      });
      return;
    }

    if (preset === "handheld-bob") {
      const steps = Math.max(1, Math.ceil((dur - 0.001) / 0.35));
      const beatEnd = start + dur;
      layers.forEach((layer) => {
        const d = layer.depth;
        for (let i = 0; i < steps; i += 1) {
          const at = start + i * 0.35;
          if (at >= beatEnd - 0.01) break;
          const stepDur = Math.min(0.35, beatEnd - at);
          const a = i % HANDHELD_X.length;
          const b = (i + 1) % HANDHELD_X.length;
          const from = {
            x: HANDHELD_X[a] * 18 * m * d,
            y: HANDHELD_Y[a] * 14 * m * d,
            rotation: HANDHELD_ROT[a] * 1.6 * m * d,
            scale: 1.03 + (i % 2) * 0.012 * m * d,
          };
          const to = {
            x: HANDHELD_X[b] * 18 * m * d,
            y: HANDHELD_Y[b] * 14 * m * d,
            rotation: HANDHELD_ROT[b] * 1.6 * m * d,
            scale: 1.03 + ((i + 1) % 2) * 0.012 * m * d,
            duration: stepDur,
            ease: "sine.inOut",
          };
          addFromTo(tl, layer.el, from, to, at, i === 0);
        }
      });
      return;
    }

    layers.forEach((layer) => {
      const d = layer.depth;
      let from;
      let to;
      let ease = "sine.inOut";
      if (preset === "dolly-out") {
        from = { x: 0, y: -14 * m * d, scale: 1 + 0.16 * m * d, rotation: 0 };
        to = { x: 0, y: 0, scale: 1, rotation: 0, duration: dur, ease: ease };
      } else if (preset === "pan-left") {
        from = { x: 45 * m * d, y: 0, scale: 1.03, rotation: 0 };
        to = { x: -45 * m * d, y: 0, scale: 1.03, rotation: 0, duration: dur, ease: ease };
      } else if (preset === "pan-right") {
        from = { x: -45 * m * d, y: 0, scale: 1.03, rotation: 0 };
        to = { x: 45 * m * d, y: 0, scale: 1.03, rotation: 0, duration: dur, ease: ease };
      } else if (preset === "tilt-up") {
        from = { x: 0, y: 50 * m * d, scale: 1.02, rotation: 0 };
        to = { x: 0, y: -50 * m * d, scale: 1.02, rotation: 0, duration: dur, ease: ease };
      } else if (preset === "tilt-down") {
        from = { x: 0, y: -50 * m * d, scale: 1.02, rotation: 0 };
        to = { x: 0, y: 50 * m * d, scale: 1.02, rotation: 0, duration: dur, ease: ease };
      } else {
        // dolly-in (default)
        from = { x: 0, y: 0, scale: 1.0, rotation: 0 };
        to = { x: 0, y: -18 * m * d, scale: 1 + 0.14 * m * d, rotation: 0, duration: dur, ease: ease };
      }
      addFromTo(tl, layer.el, from, to, start, true);
    });
  }

  /* ---------- Actor rig actions ---------- */

  function applyActorAction(tl, actorEl, actionType, start, duration) {
    if (!actorEl) return;
    const dur = Math.max(0.1, Number(duration) || 0.1);
    const end = start + dur;
    const action = actionType || "idle-bob";
    const els = {
      body: actorEl.querySelector(".actor-body"),
      torso: actorEl.querySelector(".actor-torso"),
      head: actorEl.querySelector(".actor-head"),
      legL: actorEl.querySelector(".actor-leg-l"),
      legR: actorEl.querySelector(".actor-leg-r"),
      armL: actorEl.querySelector(".actor-arm-l"),
      armR: actorEl.querySelector(".actor-arm-r"),
      shadow: actorEl.querySelector(".actor-shadow"),
    };
    const seen = {};
    function seg(name, from, to, at, d, ease) {
      const el = els[name];
      if (!el || !(d > 0.008)) return;
      const toVars = Object.assign({}, to, { duration: d, ease: ease || "sine.inOut" });
      addFromTo(tl, el, from, toVars, at, !seen[name]);
      seen[name] = true;
    }
    function poseSeg(fromPose, toPose, at, d, ease) {
      Object.keys(fromPose).forEach((name) => {
        if (toPose[name]) seg(name, fromPose[name], toPose[name], at, d, ease);
      });
    }

    if (action === "walk-bounce") {
      const walkPose = (phase) => {
        const s = phase === 0 ? 1 : -1;
        return {
          body: bodyPose({ y: phase === 0 ? 0 : -20 }),
          torso: torsoPose({ rotation: phase === 0 ? -2 : 2 }),
          head: headPose({ rotation: phase === 0 ? -2 : 2 }),
          legL: limbPose({ rotation: 24 * s, y: phase === 0 ? 0 : -4 }),
          legR: limbPose({ rotation: -24 * s, y: phase === 0 ? -4 : 0 }),
          armL: limbPose({ rotation: -22 * s }),
          armR: limbPose({ rotation: 22 * s }),
          shadow: shadowPose({
            scaleX: phase === 0 ? 1.04 : 0.86,
            scaleY: phase === 0 ? 1 : 0.9,
            opacity: phase === 0 ? 1 : 0.82,
          }),
        };
      };
      const steps = Math.max(1, Math.ceil((dur - 0.001) / 0.32));
      for (let i = 0; i < steps; i += 1) {
        const at = start + i * 0.32;
        if (at >= end - 0.01) break;
        const d = Math.min(0.32, end - at);
        poseSeg(walkPose(i % 2), walkPose((i + 1) % 2), at, d, "sine.inOut");
      }
      return;
    }

    if (action === "stomp-heavy") {
      const settled = {
        body: bodyPose({}),
        torso: torsoPose({}),
        head: headPose({}),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({}),
        armR: limbPose({}),
        shadow: shadowPose({}),
      };
      const lifted = {
        body: bodyPose({ y: -16, rotation: -3 }),
        torso: torsoPose({ rotation: -3 }),
        head: headPose({ rotation: -4 }),
        legL: limbPose({ rotation: 4 }),
        legR: limbPose({ rotation: -42, y: -12 }),
        armL: limbPose({ rotation: -22 }),
        armR: limbPose({ rotation: 22 }),
        shadow: shadowPose({ scaleX: 0.9, scaleY: 0.92, opacity: 0.9 }),
      };
      const contact = {
        body: bodyPose({ y: 0, rotation: 0 }),
        torso: torsoPose({ rotation: 0 }),
        head: headPose({ rotation: 0 }),
        legL: limbPose({ rotation: 0 }),
        legR: limbPose({ rotation: 0, y: 0 }),
        armL: limbPose({ rotation: 0 }),
        armR: limbPose({ rotation: 0 }),
        shadow: shadowPose({ scaleX: 1.08, scaleY: 0.96, opacity: 1 }),
      };
      const squashed = {
        body: bodyPose({ y: 10, rotation: 0, scaleX: 1.12, scaleY: 0.88 }),
        torso: torsoPose({ scaleX: 1.05, scaleY: 0.94 }),
        head: headPose({ rotation: 4 }),
        legL: limbPose({ rotation: 0 }),
        legR: limbPose({ rotation: 0, y: 0 }),
        armL: limbPose({ rotation: 12 }),
        armR: limbPose({ rotation: -12 }),
        shadow: shadowPose({ scaleX: 1.16, scaleY: 0.92, opacity: 1 }),
      };
      const rebound = {
        body: bodyPose({ y: -8, rotation: 0, scaleX: 0.96, scaleY: 1.06 }),
        torso: torsoPose({ scaleX: 0.98, scaleY: 1.03 }),
        head: headPose({ rotation: -2 }),
        legL: limbPose({ rotation: 0 }),
        legR: limbPose({ rotation: 0, y: 0 }),
        armL: limbPose({ rotation: -8 }),
        armR: limbPose({ rotation: 8 }),
        shadow: shadowPose({ scaleX: 0.92, scaleY: 0.98, opacity: 0.95 }),
      };
      const cycle = [
        { d: 0.35, ease: "power1.out", pose: lifted },
        { d: 0.12, ease: "power3.in", pose: contact },
        { d: 0.12, ease: "power2.out", pose: squashed },
        { d: 0.14, ease: "sine.out", pose: rebound },
        { d: 0.12, ease: "sine.inOut", pose: settled },
      ];
      let cursor = start;
      let current = settled;
      let index = 0;
      while (cursor < end - 0.01) {
        const step = cycle[index % cycle.length];
        const d = Math.min(step.d, end - cursor);
        if (d < 0.015) break;
        poseSeg(current, step.pose, cursor, d, step.ease);
        cursor += d;
        current = step.pose;
        index += 1;
      }
      return;
    }

    if (action === "sprint-lean") {
      const sprintPose = (index) => {
        const s = index % 2 === 0 ? 1 : -1;
        const jx = SPRINT_JITTER[index % SPRINT_JITTER.length];
        const by = SPRINT_BOB[index % SPRINT_BOB.length];
        const torsoRot = index === 0 ? 12 : index % 2 === 0 ? 10 : 14;
        return {
          body: bodyPose({ x: jx, y: by, rotation: 4 }),
          torso: torsoPose({ rotation: torsoRot }),
          head: headPose({ rotation: 6 + s * 2 }),
          legL: limbPose({ rotation: 44 * s, y: s > 0 ? 0 : -6 }),
          legR: limbPose({ rotation: -44 * s, y: s > 0 ? -6 : 0 }),
          armL: limbPose({ rotation: -48 * s }),
          armR: limbPose({ rotation: 48 * s }),
          shadow: shadowPose({
            x: jx * 0.8,
            scaleX: by < -6 ? 0.82 : 1.04,
            scaleY: by < -6 ? 0.88 : 1,
            opacity: 0.88,
          }),
        };
      };
      const steps = Math.max(1, Math.ceil((dur - 0.001) / 0.2));
      for (let i = 0; i < steps; i += 1) {
        const at = start + i * 0.2;
        if (at >= end - 0.01) break;
        const d = Math.min(0.2, end - at);
        poseSeg(sprintPose(i), sprintPose(i + 1), at, d, "sine.inOut");
      }
      return;
    }

    if (action === "slip-fall") {
      const startPose = {
        body: bodyPose({}),
        torso: torsoPose({}),
        head: headPose({}),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({}),
        armR: limbPose({}),
        shadow: shadowPose({}),
      };
      const anticipation = {
        body: bodyPose({ x: 0, y: -8, rotation: 4 }),
        torso: torsoPose({ rotation: 3 }),
        head: headPose({ rotation: 2 }),
        legL: limbPose({ rotation: -8 }),
        legR: limbPose({ rotation: -12 }),
        armL: limbPose({ rotation: -28 }),
        armR: limbPose({ rotation: 28 }),
        shadow: shadowPose({ scaleX: 1.02, scaleY: 0.96, opacity: 0.95 }),
      };
      const fallen = {
        body: bodyPose({ x: -14, y: 150, rotation: -28 }),
        torso: torsoPose({ rotation: -4 }),
        head: headPose({ rotation: 12 }),
        legL: limbPose({ rotation: -55 }),
        legR: limbPose({ rotation: -55 }),
        armL: limbPose({ rotation: -120 }),
        armR: limbPose({ rotation: 120 }),
        shadow: shadowPose({ x: -14, scaleX: 1.3, scaleY: 0.78, opacity: 0.65 }),
      };
      const settle = {
        body: bodyPose({ x: -12, y: 136, rotation: -24 }),
        torso: torsoPose({ rotation: -3 }),
        head: headPose({ rotation: 10 }),
        legL: limbPose({ rotation: -50 }),
        legR: limbPose({ rotation: -49 }),
        armL: limbPose({ rotation: -106 }),
        armR: limbPose({ rotation: 106 }),
        shadow: shadowPose({ x: -12, scaleX: 1.24, scaleY: 0.82, opacity: 0.62 }),
      };
      const hold = {
        body: bodyPose({ x: -12, y: 140, rotation: -25 }),
        torso: torsoPose({ rotation: -3 }),
        head: headPose({ rotation: 11 }),
        legL: limbPose({ rotation: -52 }),
        legR: limbPose({ rotation: -50 }),
        armL: limbPose({ rotation: -110 }),
        armR: limbPose({ rotation: 110 }),
        shadow: shadowPose({ x: -12, scaleX: 1.26, scaleY: 0.8, opacity: 0.6 }),
      };
      const t1 = dur * 0.16;
      const t2 = dur * 0.44;
      const t3 = dur * 0.18;
      const t4 = dur - t1 - t2 - t3;
      poseSeg(startPose, anticipation, start, t1, "power1.out");
      poseSeg(anticipation, fallen, start + t1, t2, "power2.in");
      poseSeg(fallen, settle, start + t1 + t2, t3, "power2.out");
      poseSeg(settle, hold, start + t1 + t2 + t3, t4, "sine.inOut");
      return;
    }

    if (action === "jump-launch") {
      const startPose = {
        body: bodyPose({}),
        torso: torsoPose({}),
        head: headPose({}),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({}),
        armR: limbPose({}),
        shadow: shadowPose({}),
      };
      const squash = {
        body: bodyPose({ y: 18, scaleX: 1.12, scaleY: 0.84 }),
        torso: torsoPose({ scaleY: 0.94 }),
        head: headPose({ rotation: 3 }),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({ rotation: 20 }),
        armR: limbPose({ rotation: -20 }),
        shadow: shadowPose({ scaleX: 1.1, scaleY: 0.92, opacity: 1 }),
      };
      const launch = {
        body: bodyPose({ y: -260, scaleX: 0.85, scaleY: 1.2 }),
        torso: torsoPose({ scaleX: 0.95, scaleY: 1.06 }),
        head: headPose({ rotation: -4 }),
        legL: limbPose({ rotation: -16 }),
        legR: limbPose({ rotation: 16 }),
        armL: limbPose({ rotation: -140 }),
        armR: limbPose({ rotation: 140 }),
        shadow: shadowPose({ scaleX: 0.55, scaleY: 0.6, opacity: 0.5 }),
      };
      const hang = {
        body: bodyPose({ y: -246, scaleX: 0.86, scaleY: 1.18 }),
        torso: torsoPose({ scaleX: 0.96, scaleY: 1.03 }),
        head: headPose({ rotation: 0 }),
        legL: limbPose({ rotation: -10 }),
        legR: limbPose({ rotation: 10 }),
        armL: limbPose({ rotation: -130 }),
        armR: limbPose({ rotation: 130 }),
        shadow: shadowPose({ scaleX: 0.5, scaleY: 0.55, opacity: 0.42 }),
      };
      const landing = {
        body: bodyPose({ y: 0, scaleX: 1.06, scaleY: 0.9 }),
        torso: torsoPose({ scaleX: 1.03, scaleY: 0.94 }),
        head: headPose({ rotation: 4 }),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({ rotation: 10 }),
        armR: limbPose({ rotation: -10 }),
        shadow: shadowPose({ scaleX: 1.15, scaleY: 0.9, opacity: 1 }),
      };
      let parts;
      if (dur >= 1.05) {
        const squashD = 0.15;
        const launchD = 0.4;
        const hangD = dur - 0.15 - 0.4 - 0.24 - 0.16;
        parts = [squashD, launchD, hangD, 0.24, 0.16];
      } else {
        parts = [dur * 0.18, dur * 0.34, dur * 0.18, dur * 0.18, dur * 0.12];
      }
      const t0 = start;
      const t1 = t0 + parts[0];
      const t2 = t1 + parts[1];
      const t3 = t2 + parts[2];
      const t4 = t3 + parts[3];
      poseSeg(startPose, squash, t0, parts[0], "power2.out");
      poseSeg(squash, launch, t1, parts[1], "power3.out");
      poseSeg(launch, hang, t2, parts[2], "sine.inOut");
      poseSeg(hang, landing, t3, parts[3], "power2.in");
      poseSeg(landing, startPose, t4, parts[4], "power2.out");
      return;
    }

    if (action === "tremble-nervous") {
      const poseFor = (index) => {
        const bx = TREMBLE_X[index % TREMBLE_X.length];
        const ax = TREMBLE_X[(index + 3) % TREMBLE_X.length];
        return {
          body: bodyPose({ x: bx, rotation: bx * 0.2 }),
          head: headPose({ rotation: -bx * 0.35 }),
          armL: limbPose({}),
          armR: limbPose({ x: ax, rotation: ax * 0.9 }),
          shadow: shadowPose({ x: bx * 0.7, scaleX: 0.98, scaleY: 0.98, opacity: 0.95 }),
        };
      };
      const steps = Math.max(1, Math.ceil((dur - 0.001) / 0.07));
      for (let i = 0; i < steps; i += 1) {
        const at = start + i * 0.07;
        if (at >= end - 0.01) break;
        const d = Math.min(0.07, end - at);
        poseSeg(poseFor(i), poseFor(i + 1), at, d, "none");
      }
      return;
    }

    if (action === "victory-pose") {
      const startPose = {
        body: bodyPose({}),
        torso: torsoPose({}),
        head: headPose({}),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({}),
        armR: limbPose({}),
        shadow: shadowPose({}),
      };
      const popPose = {
        body: bodyPose({ y: -10, scaleX: 1.04, scaleY: 1.06 }),
        torso: torsoPose({ scaleY: 1.02 }),
        head: headPose({ rotation: -4 }),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({ rotation: 146 }),
        armR: limbPose({ rotation: -146 }),
        shadow: shadowPose({ scaleX: 0.92, scaleY: 0.94, opacity: 0.9 }),
      };
      const pumpUp = {
        body: bodyPose({ y: -16, scaleX: 1.05, scaleY: 1.08 }),
        torso: torsoPose({ scaleY: 1.04 }),
        head: headPose({ rotation: 4 }),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({ rotation: 152 }),
        armR: limbPose({ rotation: -152 }),
        shadow: shadowPose({ scaleX: 0.88, scaleY: 0.9, opacity: 0.85 }),
      };
      const pumpDown = {
        body: bodyPose({ y: -8, scaleX: 1.02, scaleY: 1.03 }),
        torso: torsoPose({ scaleY: 1.01 }),
        head: headPose({ rotation: -2 }),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({ rotation: 138 }),
        armR: limbPose({ rotation: -138 }),
        shadow: shadowPose({ scaleX: 0.98, scaleY: 0.98, opacity: 0.94 }),
      };
      const popDur = Math.min(0.18, Math.max(0.05, dur * 0.2));
      poseSeg(startPose, popPose, start, popDur, "back.out(1.8)");
      let cursor = start + popDur;
      let current = popPose;
      let up = true;
      while (cursor < end - 0.01) {
        const target = up ? pumpUp : pumpDown;
        const d = Math.min(0.45, end - cursor);
        if (d < 0.015) break;
        poseSeg(current, target, cursor, d, "sine.inOut");
        cursor += d;
        current = target;
        up = !up;
      }
      return;
    }

    if (action === "freeze-shock") {
      const startPose = {
        body: bodyPose({}),
        torso: torsoPose({}),
        head: headPose({}),
        legL: limbPose({}),
        legR: limbPose({}),
        armL: limbPose({}),
        armR: limbPose({}),
        shadow: shadowPose({}),
      };
      const snapped = {
        body: bodyPose({ y: -6, scaleX: 1.1, scaleY: 1.1 }),
        torso: torsoPose({ scaleX: 1.03, scaleY: 1.03 }),
        head: headPose({}),
        legL: limbPose({ rotation: -6 }),
        legR: limbPose({ rotation: 6 }),
        armL: limbPose({ x: -6, rotation: 34 }),
        armR: limbPose({ x: 6, rotation: -34 }),
        shadow: shadowPose({ scaleX: 0.9, scaleY: 0.9, opacity: 0.9 }),
      };
      const released = {
        body: bodyPose({ y: 0, scaleX: 1, scaleY: 1 }),
        torso: torsoPose({ scaleX: 1, scaleY: 1 }),
        head: headPose({}),
        legL: limbPose({ rotation: -4 }),
        legR: limbPose({ rotation: 4 }),
        armL: limbPose({ x: -4, rotation: 30 }),
        armR: limbPose({ x: 4, rotation: -30 }),
        shadow: shadowPose({ scaleX: 1, scaleY: 1, opacity: 1 }),
      };
      const snapDur = Math.min(0.08, Math.max(0.03, dur * 0.3));
      poseSeg(startPose, snapped, start, snapDur, "power3.out");
      const rest = end - (start + snapDur);
      if (rest > 0.02) {
        const releaseDur = Math.min(0.14, rest * 0.5);
        poseSeg(snapped, released, start + snapDur, releaseDur, "power2.out");
        const holdStart = start + snapDur + releaseDur;
        if (end - holdStart > 0.015) poseSeg(released, released, holdStart, end - holdStart, "none");
      }
      return;
    }

    // idle-bob (default)
    const basePose = {
      body: bodyPose({}),
      torso: torsoPose({}),
      head: headPose({ rotation: -3 }),
      armL: limbPose({}),
      armR: limbPose({}),
      shadow: shadowPose({}),
    };
    const inhalePose = {
      body: bodyPose({ y: -5, scaleX: 0.995, scaleY: 1.04 }),
      torso: torsoPose({ y: -2, scaleY: 1.03 }),
      head: headPose({ rotation: 4 }),
      armL: limbPose({ rotation: 4 }),
      armR: limbPose({ rotation: -4 }),
      shadow: shadowPose({ scaleX: 0.97, scaleY: 0.96 }),
    };
    let cursor = start;
    let current = basePose;
    let inhaling = true;
    while (cursor < end - 0.01) {
      const target = inhaling ? inhalePose : basePose;
      const d = Math.min(0.6, end - cursor);
      if (d < 0.015) break;
      poseSeg(current, target, cursor, d, "sine.inOut");
      cursor += d;
      current = target;
      inhaling = !inhaling;
    }
  }

  /* ---------- Reactive effects ---------- */

  function applyEffects(tl, sceneEl, effectFlags, start, duration) {
    if (!sceneEl) return;
    const flags = Array.isArray(effectFlags) ? effectFlags : [];
    const dur = Math.max(0.1, Number(duration) || 0.1);
    const end = start + dur;
    const stage = sceneEl.querySelector(".scene-stage");
    const actor = sceneEl.querySelector(".layer-actor");
    const action = actor ? actor.getAttribute("data-action") || "" : "";
    const shakeSeen = {};

    function shakeWindow(at, total, amplitude) {
      if (!stage) return;
      const windowDur = Math.min(total, end - at);
      if (!(windowDur > 0.04)) return;
      const stepDur = windowDur / SHAKE_OFFSETS.length;
      let prevX = 0;
      let prevY = 0;
      let prevRot = 0;
      for (let i = 0; i < SHAKE_OFFSETS.length; i += 1) {
        const stepAt = at + i * stepDur;
        const x = SHAKE_OFFSETS[i] * amplitude;
        const y = SHAKE_Y_OFFSETS[i] * amplitude * 0.6;
        const rotation = SHAKE_ROT_OFFSETS[i] * amplitude * 0.05;
        addFromTo(
          tl,
          stage,
          { x: prevX, y: prevY, rotation: prevRot },
          { x: x, y: y, rotation: rotation, duration: stepDur, ease: "power1.out" },
          stepAt,
          !shakeSeen.stage
        );
        shakeSeen.stage = true;
        prevX = x;
        prevY = y;
        prevRot = rotation;
      }
    }

    if (has(flags, "shake")) shakeWindow(start, 0.35, 16);

    if (action === "stomp-heavy") {
      for (let cycle = 0; ; cycle += 1) {
        const impactAt = start + 0.47 + cycle * 0.85;
        if (impactAt + 0.22 > end) break;
        shakeWindow(impactAt, 0.22, 11);
      }
    }

    const flashEl = sceneEl.querySelector(".fx-flash-overlay");
    if (has(flags, "flash") && flashEl) {
      let flashAt = start;
      if (sceneEl.classList.contains("template-pattern-interrupt") && dur > 0.6) {
        flashAt = Math.min(start + 0.38, start + dur * 0.35);
      }
      const flashDur = Math.min(0.18, end - flashAt);
      if (flashDur > 0.04) {
        addFromTo(
          tl,
          flashEl,
          { opacity: 0.85 },
          { opacity: 0, duration: flashDur, ease: "power2.out" },
          flashAt,
          false
        );
      }
    }

    const speedBox = sceneEl.querySelector(".fx-speedlines");
    if (has(flags, "speedlines") && speedBox) {
      const inDur = Math.min(0.22, Math.max(0.05, dur * 0.3));
      const rest = dur - inDur;
      addFromTo(tl, speedBox, { opacity: 0 }, { opacity: 0.8, duration: inDur, ease: "power1.out" }, start, true);
      if (rest > 0.02) {
        addFromTo(
          tl,
          speedBox,
          { opacity: 0.8 },
          { opacity: 0.72, duration: rest, ease: "sine.inOut" },
          start + inDur,
          false
        );
      }
      addFromTo(
        tl,
        speedBox,
        { x: -36, y: 0, rotation: -1.5 },
        { x: 36, y: -8, rotation: 1.5, duration: dur, ease: "sine.inOut" },
        start,
        true
      );
      const lines = sceneEl.querySelectorAll(".fx-speedlines .speedline");
      lines.forEach((line, i) => {
        const dir = i % 2 === 0 ? 1 : -1;
        const fromX = -dir * (120 + (i % 4) * 30);
        const toX = dir * (160 + (i % 5) * 35);
        const delay = start + Math.min(0.02 * (i % 6), dur * 0.12);
        const d = Math.max(0.08, end - delay);
        addFromTo(
          tl,
          line,
          { x: fromX, y: ((i % 3) - 1) * 18, opacity: 0 },
          { x: toX, y: -((i % 3) - 1) * 24, opacity: 0.95, duration: d, ease: "power1.out" },
          delay,
          false
        );
      });
    }

    const vignetteEl = sceneEl.querySelector(".fx-vignette-overlay");
    if (has(flags, "vignette") && vignetteEl) {
      const isPattern = sceneEl.classList.contains("template-pattern-interrupt");
      const isOutro = sceneEl.classList.contains("template-outro-freeze");
      const peak = isPattern ? 0.95 : isOutro ? 0.88 : 0.75;
      const settle = isPattern ? 0.6 : isOutro ? 0.72 : 0.5;
      const peakDur = isPattern ? Math.min(0.38, dur * 0.35) : dur * 0.45;
      const rest = dur - peakDur;
      addFromTo(
        tl,
        vignetteEl,
        { opacity: 0.3 },
        { opacity: peak, duration: peakDur, ease: "sine.out" },
        start,
        true
      );
      if (rest > 0.02) {
        addFromTo(
          tl,
          vignetteEl,
          { opacity: peak },
          { opacity: settle, duration: rest, ease: "sine.inOut" },
          start + peakDur,
          false
        );
      }
    }

    const particleFlags = ["particles-stars", "particles-bubbles", "particles-dust", "confetti"];
    const wantsParticles = particleFlags.some((flag) => has(flags, flag));
    if (wantsParticles) {
      const particles = sceneEl.querySelectorAll(".fx-particles .particle");
      particles.forEach((particle, i) => {
        const kind = particle.getAttribute("data-particle-kind") || "stars";
        const dx = ((i % 5) - 2) * 70;
        let dy;
        let rot;
        let liftEase;
        if (kind === "bubbles") {
          dy = -(180 + (i % 4) * 55);
          rot = (i % 2 === 0 ? 1 : -1) * 12;
          liftEase = "sine.out";
        } else if (kind === "dust") {
          dy = -(24 + (i % 4) * 38);
          rot = ((i % 3) - 1) * 22;
          liftEase = "power2.out";
        } else if (kind === "confetti") {
          dy = -(130 + (i % 4) * 48);
          rot = 220 + (i % 3) * 90;
          liftEase = "power2.out";
        } else {
          dy = -(130 + (i % 4) * 42);
          rot = (i % 2 === 0 ? 1 : -1) * (25 + (i % 3) * 12);
          liftEase = "sine.out";
        }
        const delay = start + Math.min(0.03 * (i % 5), dur * 0.2);
        const remain = end - delay;
        if (remain < 0.08) return;
        const d1 = Math.max(0.05, remain * 0.72);
        const d2 = remain - d1;
        addFromTo(
          tl,
          particle,
          { x: 0, y: 0, rotation: 0, scale: 0.55, opacity: 0 },
          { x: dx, y: dy, rotation: rot, scale: 1, opacity: 0.92, duration: d1, ease: liftEase },
          delay,
          false
        );
        if (d2 > 0.02) {
          const fallY = kind === "confetti" ? dy + 190 : dy * 1.14;
          addFromTo(
            tl,
            particle,
            { x: dx * 0.94, y: dy * 0.94, rotation: rot * 0.86, scale: 1, opacity: 0.92 },
            { x: dx * 1.14, y: fallY, rotation: rot * 1.3, scale: 0.82, opacity: 0, duration: d2, ease: "power1.in" },
            delay + d1,
            false
          );
        }
      });
    }
  }

  /* ---------- Badge and Whisper-synced captions ---------- */

  function applyBadgeAndCaptions(tl, badgeEl, wordTimings, beatStart, beatDuration) {
    const start = Number(beatStart) || 0;
    const dur = Math.max(0.1, Number(beatDuration) || 0.1);
    const end = start + dur;
    if (badgeEl) {
      const popAt = start + Math.min(0.05, dur * 0.08);
      const popDur = Math.min(0.18, Math.max(0.05, dur * 0.3));
      const settleDur = Math.min(0.12, Math.max(0.04, dur * 0.2));
      addFromTo(tl, badgeEl, { y: 0 }, { y: -14, duration: dur, ease: "sine.inOut" }, start, true);
      addFromTo(
        tl,
        badgeEl,
        { scale: 0.6, opacity: 0 },
        { scale: 1.05, opacity: 1, duration: popDur, ease: "back.out(2)" },
        popAt,
        true
      );
      const settleAt = popAt + popDur;
      if (end - settleAt > 0.03) {
        const d = Math.min(settleDur, end - settleAt);
        addFromTo(tl, badgeEl, { scale: 1.05 }, { scale: 1.0, duration: d, ease: "power1.out" }, settleAt, false);
      }
    }

    const timings = Array.isArray(wordTimings) ? wordTimings : [];
    timings.forEach((timing) => {
      if (!timing) return;
      const clip = document.getElementById(timing.clipId);
      if (!clip) return;
      const words = clip.querySelectorAll(".cap-word");
      const wordEl = words[timing.wordIndex];
      if (!wordEl) return;
      const wStart = Math.max(start + 0.002, Number(timing.start));
      const rawEnd = Number(timing.end);
      const wEnd = Math.min(end - 0.008, Math.max(wStart + 0.04, rawEnd));
      const available = wEnd - wStart;
      if (!(available > 0.03)) return;
      const baseClass = timing.baseClass || wordEl.getAttribute("class") || "cap-word";
      const activeClass = baseClass + " is-active";
      const up = Math.min(0.08, available * 0.42);
      const down = Math.max(0.03, available - up);
      addFromTo(tl, wordEl, { scale: 1.0 }, { scale: 1.18, duration: up, ease: "back.out(2)" }, wStart, false);
      if (down > 0.015) {
        addFromTo(
          tl,
          wordEl,
          { scale: 1.18 },
          { scale: 1.0, duration: down, ease: "power1.out" },
          wStart + up,
          false
        );
      }
      tl.set(wordEl, { attr: { class: activeClass } }, wStart);
      tl.set(wordEl, { attr: { class: baseClass } }, wEnd);
    });
  }

  /* ---------- Caption clip entrance and template accents ---------- */

  function animateCaptionClip(tl, caption) {
    if (!caption) return;
    const clip = document.getElementById(caption.clipId);
    if (!clip) return;
    const inner = clip.querySelector(".cap-inner");
    if (!inner) return;
    const start = Number(caption.start);
    const end = Number(caption.end);
    const duration = end - start;
    if (!(duration > 0.02)) return;
    const enter = Math.min(0.16, Math.max(0.05, duration * 0.42));
    addFromTo(
      tl,
      inner,
      { x: 0, y: 26, scale: 0.9, opacity: 0 },
      { x: 0, y: 0, scale: 1, opacity: 1, duration: enter, ease: "back.out(1.7)" },
      start,
      true
    );
  }

  function applyTemplateAccents(tl, sceneEl, start, duration) {
    const dur = Math.max(0.1, Number(duration) || 0.1);
    const end = start + dur;
    const ringA = sceneEl.querySelector(".focus-ring-a");
    const ringB = sceneEl.querySelector(".focus-ring-b");
    if (ringA) {
      addFromTo(
        tl,
        ringA,
        { rotation: 0, scale: 0.92 },
        { rotation: 26, scale: 1.05, duration: dur, ease: "sine.inOut" },
        start,
        true
      );
    }
    if (ringB) {
      addFromTo(
        tl,
        ringB,
        { rotation: 0, scale: 1.08 },
        { rotation: -22, scale: 0.98, duration: dur, ease: "sine.inOut" },
        start,
        true
      );
    }
    const chime = sceneEl.querySelector(".chime");
    if (chime) {
      const at = Math.min(start + 0.38, Math.max(start, end - 0.3));
      const d = Math.min(0.26, Math.max(0.08, end - at));
      addFromTo(
        tl,
        chime,
        { scale: 0.35, rotation: -30, opacity: 0 },
        { scale: 1, rotation: 0, opacity: 1, duration: d, ease: "back.out(2)" },
        at,
        false
      );
    }
    const arrow = sceneEl.querySelector(".drop-arrow");
    if (arrow) {
      addFromTo(
        tl,
        arrow,
        { x: 0, y: 0, scale: 1 },
        { x: 0, y: 18, scale: 1.06, duration: dur, ease: "sine.inOut" },
        start,
        true
      );
    }
    const frame = sceneEl.querySelector(".warning-frame");
    if (frame) {
      addFromTo(
        tl,
        frame,
        { scale: 0.985 },
        { scale: 1.015, duration: dur, ease: "sine.inOut" },
        start,
        true
      );
    }
    const meter = sceneEl.querySelector(".badge-meter-fill");
    if (meter) {
      addFromTo(
        tl,
        meter,
        { scaleX: 0.06 },
        { scaleX: 1, duration: Math.max(0.1, dur * 0.86), ease: "power1.inOut" },
        start + Math.min(0.1, dur * 0.1),
        true
      );
    }
  }

  /* ---------- Per-beat initialization ---------- */

  function initBeat(tl, beat) {
    if (!tl || !beat) return;
    const numberId = String((Number(beat.beatIndex) || 0) + 1).padStart(2, "0");
    const sceneEl =
      (beat.sceneId && document.getElementById(beat.sceneId)) ||
      document.getElementById("scene-" + beat.beatId) ||
      document.getElementById("scene-" + numberId);
    if (!sceneEl) return;
    const start = Number(beat.start !== undefined ? beat.start : beat.sceneStart);
    const duration = Math.max(
      0.1,
      Number(beat.duration !== undefined ? beat.duration : beat.sceneEnd - beat.sceneStart)
    );
    // In 3D mode the Toybox engine owns camera, actor and 3D particles. The GSAP
    // tweens here keep driving overlay effects, the badge and whisper-timed captions.
    if (!toyboxActive()) {
      applyCameraMotion(tl, sceneEl, beat.motionPreset, beat.cameraIntensity, start, duration);
      applyActorAction(tl, sceneEl.querySelector(".layer-actor"), beat.actionType, start, duration);
    }
    applyEffects(tl, sceneEl, beat.effectFlags || [], start, duration);
    applyBadgeAndCaptions(tl, sceneEl.querySelector(".layer-badge"), beat.wordTimings || [], start, duration);
    applyTemplateAccents(tl, sceneEl, start, duration);
    (beat.captions || []).forEach((caption) => animateCaptionClip(tl, caption));
  }

  function populateTimeline(tl, data) {
    (data && data.beats ? data.beats : []).forEach((beat) => initBeat(tl, beat));
  }

  /* The 3D stage is driven by a linear numeric time proxy on the paused master timeline.
     Seeking the timeline to any time re-renders the exact same WebGL frame. */
  function initToybox(tl, config) {
    if (!tl || !config || !window.Toybox3D || typeof window.Toybox3D.init !== "function") return null;
    window.Toybox3D.init(config);
    const proxy = { t: 0 };
    const total = Math.max(0.1, Number(config.totalDuration) || 0.1);
    tl.fromTo(
      proxy,
      { t: 0 },
      {
        t: total,
        duration: total,
        ease: "none",
        immediateRender: false,
        onUpdate: function () {
          window.Toybox3D.renderAtTime(proxy.t);
        },
      },
      0
    );
    window.Toybox3D.renderAtTime(0);
    return proxy;
  }

  window.ShortRuntime = {
    initBeat: initBeat,
    initToybox: initToybox,
    populateTimeline: populateTimeline,
    isToyboxActive: toyboxActive,
    applyCameraMotion: applyCameraMotion,
    applyActorAction: applyActorAction,
    applyEffects: applyEffects,
    applyBadgeAndCaptions: applyBadgeAndCaptions,
    _constants: { INTENSITY: INTENSITY, DEPTH: DEPTH, SHAKE_OFFSETS: SHAKE_OFFSETS },
  };
})();
