/* Toybox 3D engine. One shared WebGL renderer, pre-built sets, rigs and particles.
   There is no animation loop: the paused master GSAP timeline calls renderAtTime(seconds),
   so forward, backward and exact-timestamp seeks all draw the same frame. */
(function () {
  "use strict";

  const WIDTH = 1080;
  const HEIGHT = 1920;
  const UP = new THREE.Vector3(0, 1, 0);

  const INTENSITY = { subtle: 0.6, medium: 1.0, intense: 1.5 };
  const MOVES = [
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
  const ANGLE_PRESETS = {
    "eye-level": { pos: [0, 2.35, 9.6], target: [0, 2.05, 0], fov: 46, roll: 0, orbitScale: 1, panScale: 1 },
    "low-angle": { pos: [0, 0.85, 8.8], target: [0, 2.65, 0], fov: 52, roll: 0, orbitScale: 1, panScale: 1 },
    "high-orbit": { pos: [0.9, 5.6, 8.4], target: [0, 1.65, 0], fov: 46, roll: 0, orbitScale: 1, panScale: 1 },
    "over-shoulder": { pos: [3.5, 3.25, 7.3], target: [0, 2.0, 0], fov: 44, roll: 0, orbitScale: 1, panScale: 0.8 },
    "wide-side": { pos: [8.6, 2.55, 3.0], target: [0, 2.0, 0], fov: 46, roll: 0, orbitScale: 0.65, panScale: 0.65 },
    "close-up-face": { pos: [0, 2.82, 3.45], target: [0, 2.74, 0], fov: 38, roll: 0, orbitScale: 0.32, panScale: 0.4 },
    "dutch-tilt": { pos: [0.8, 2.7, 9.2], target: [0, 2.05, 0], fov: 48, roll: 0.22, orbitScale: 1, panScale: 1 },
  };

  const LIGHTING_MOODS = {
    "bright-day": {
      sky: 0x87ceeb, fog: 0xcdeeff, fogNear: 14, fogFar: 42,
      hemiSky: 0xffffff, hemiGround: 0x7a9972, hemiIntensity: 0.95,
      key: 0xfff6e5, keyIntensity: 1.25, keyPos: [5, 10, 7], rim: 0xffffff, rimIntensity: 0.4,
    },
    "golden-hour": {
      sky: 0xf5a66c, fog: 0xf7c59f, fogNear: 12, fogFar: 36,
      hemiSky: 0xffe4c4, hemiGround: 0x6b4f3d, hemiIntensity: 0.75,
      key: 0xffaa55, keyIntensity: 1.55, keyPos: [6, 7.5, 6], rim: 0xffd9a0, rimIntensity: 0.75,
    },
    "cool-shadow": {
      sky: 0x4e6278, fog: 0x5e738c, fogNear: 10, fogFar: 32,
      hemiSky: 0xa8c0d8, hemiGround: 0x2c3540, hemiIntensity: 0.65,
      key: 0xc9def5, keyIntensity: 1.0, keyPos: [4, 9, 6], rim: 0x7ec8ff, rimIntensity: 0.6,
    },
    "dramatic-spotlight": {
      sky: 0x161826, fog: 0x161826, fogNear: 8, fogFar: 24,
      hemiSky: 0x303850, hemiGround: 0x101018, hemiIntensity: 0.3,
      key: 0xffffff, keyIntensity: 2.1, keyPos: [1.2, 12, 2.2], rim: 0xffe066, rimIntensity: 0.9,
    },
    "neon-cyan": {
      sky: 0x0f1f2e, fog: 0x102a3d, fogNear: 10, fogFar: 30,
      hemiSky: 0x5eead4, hemiGround: 0x1e293b, hemiIntensity: 0.6,
      key: 0x67e8f9, keyIntensity: 1.4, keyPos: [4, 8.5, 6], rim: 0xf472b6, rimIntensity: 0.8,
    },
    "warning-red": {
      sky: 0x2a0f12, fog: 0x3b1216, fogNear: 8, fogFar: 25,
      hemiSky: 0xff9999, hemiGround: 0x2b0a0d, hemiIntensity: 0.45,
      key: 0xff4d4d, keyIntensity: 1.7, keyPos: [3, 10, 5], rim: 0xffaa00, rimIntensity: 0.7,
    },
    "cozy-warm": {
      sky: 0x3d2c22, fog: 0x4a3529, fogNear: 10, fogFar: 28,
      hemiSky: 0xffdfb8, hemiGround: 0x3b281e, hemiIntensity: 0.7,
      key: 0xffcc88, keyIntensity: 1.35, keyPos: [-4, 8, 6], rim: 0xffeed6, rimIntensity: 0.5,
    },
  };
  const FRAMING_STYLES = [
    "center",
    "rule-of-thirds-left",
    "rule-of-thirds-right",
    "foreground-peek",
    "over-shoulder-depth",
    "low-wide-env",
  ];
  const NPC_MODES = ["none", "rival-slip", "bystanders-clap", "cashier-shock", "friend-panic", "duo-side-by-side"];
  const FOREGROUND_PROPS = [
    "none",
    "doorframe",
    "bushes",
    "lamp-post",
    "bookshelf-edge",
    "counter-edge",
    "bench-corner",
  ];
  const skyTextureCache = {};

  const state = {
    initialized: false,
    renderer: null,
    scene: null,
    camera: null,
    totalDuration: 0,
    paletteName: "pastel-day",
    palette: null,
    beats: [],
    environments: {},
    activeIndex: -1,
    activeStage: null,
    activeEnv: null,
    lights: null,
    fgProps: {},
    last: null,
  };

  function clamp(value, lo, hi) {
    return value < lo ? lo : value > hi ? hi : value;
  }

  function smooth(value) {
    const x = clamp(value, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hasFlag(list, value) {
    return Array.isArray(list) && list.indexOf(value) !== -1;
  }

  function pickAngle(value) {
    return Object.prototype.hasOwnProperty.call(ANGLE_PRESETS, value) ? value : "eye-level";
  }

  function pickMove(value) {
    return MOVES.indexOf(value) !== -1 ? value : "dolly-in";
  }

  /* ---------- Renderer ---------- */

  function createRenderer(canvas) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance",
      });
    } catch (error) {
      throw new Error("Toybox3D could not create a WebGL renderer: " + (error && error.message ? error.message : String(error)));
    }
    renderer.setPixelRatio(1);
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.shadowMap.enabled = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x0a0d1e, 1);
    return renderer;
  }

  /* ---------- Deterministic 3D particles ---------- */

  function buildParticleRig(effectFlags, palette) {
    const flags = Array.isArray(effectFlags) ? effectFlags : [];
    const kinds = [];
    if (flags.indexOf("particles-stars") !== -1) kinds.push("stars");
    if (flags.indexOf("particles-bubbles") !== -1) kinds.push("bubbles");
    if (flags.indexOf("particles-dust") !== -1) kinds.push("dust");
    if (flags.indexOf("confetti") !== -1) kinds.push("confetti");
    const group = new THREE.Group();
    group.name = "toybox-particles";
    const items = [];
    if (kinds.length) {
      const colors = [palette.accent, 0xffffff, palette.shirt, 0xffe066, 0x3ddcff, 0xff6b9d];
      const geos = {
        stars: new THREE.OctahedronGeometry(0.12, 0),
        bubbles: new THREE.SphereGeometry(0.13, 8, 6),
        dust: new THREE.BoxGeometry(0.075, 0.075, 0.075),
        confetti: new THREE.BoxGeometry(0.16, 0.055, 0.11),
      };
      for (let i = 0; i < 20; i += 1) {
        const kind = kinds[i % kinds.length];
        let material;
        if (kind === "bubbles") {
          material = new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.55, depthWrite: false });
        } else if (kind === "dust") {
          material = new THREE.MeshBasicMaterial({ color: 0xfff0cc, transparent: true, opacity: 0.8 });
        } else {
          material = new THREE.MeshBasicMaterial({ color: colors[i % colors.length] });
        }
        const mesh = new THREE.Mesh(geos[kind], material);
        group.add(mesh);
        items.push({
          mesh: mesh,
          kind: kind,
          index: i,
          angle: i * 2.399963 + (i % 3) * 0.4,
          radius: 1.35 + (i % 5) * 0.3,
          base: (i % 7) * 0.62,
          speed: 0.55 + (i % 4) * 0.17,
          spin: (i % 2 === 0 ? 1 : -1) * (0.9 + (i % 3) * 0.35),
          phase: i * 0.83,
        });
      }
    }
    return { group: group, items: items, active: kinds.length > 0 };
  }

  function updateParticles(particles, localTime, progress) {
    if (!particles || !particles.active) {
      if (particles) particles.group.visible = false;
      return;
    }
    particles.group.visible = true;
    for (let n = 0; n < particles.items.length; n += 1) {
      const item = particles.items[n];
      const mesh = item.mesh;
      if (item.kind === "stars") {
        const y = 0.45 + ((item.base + localTime * item.speed) % 4.3);
        const ang = item.angle + localTime * 0.75 * item.spin;
        mesh.position.set(Math.cos(ang) * item.radius, y, Math.sin(ang) * item.radius - 1.0);
        const s = 0.85 + 0.3 * Math.sin(localTime * 5 + item.phase);
        mesh.scale.set(s, s, s);
        mesh.rotation.set(localTime * 1.8 * item.spin, localTime * 2.1 * item.spin + item.phase, item.phase);
      } else if (item.kind === "bubbles") {
        const y = 0.4 + ((item.base * 0.8 + localTime * item.speed * 0.8) % 4.4);
        const ang = item.angle + localTime * 0.5 * item.spin;
        mesh.position.set(
          Math.cos(ang) * item.radius + Math.sin(localTime * 1.8 + item.phase) * 0.16,
          y,
          Math.sin(ang) * item.radius - 1.1
        );
        const s = 0.9 + 0.25 * Math.sin(localTime * 3 + item.phase);
        mesh.scale.set(s, s, s);
        mesh.rotation.y = localTime * item.spin;
      } else if (item.kind === "dust") {
        const r = 0.65 + (item.index % 4) * 0.28 + 0.16 * Math.sin(localTime * 2.2 + item.phase);
        const ang = item.angle + localTime * 1.5 * item.spin;
        const y = 0.12 + 0.34 * (0.5 + 0.5 * Math.sin(localTime * 2.6 + item.phase * 2)) + progress * 0.15;
        mesh.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        mesh.rotation.set(item.phase, localTime * item.spin, item.phase * 2);
      } else {
        const y = 4.9 - ((item.base * 0.55 + localTime * item.speed * 1.9) % 4.4);
        const ang = item.angle + localTime * 0.55 * item.spin;
        const r = item.radius * 1.05;
        mesh.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r * 0.8 - 1.0);
        mesh.rotation.set(localTime * item.spin * 2.4 + item.phase, localTime * item.spin * 1.3, localTime * item.spin * 1.7);
      }
    }
  }

  function updateFloaters(env, globalTime) {
    const list = env && env.floaters ? env.floaters : [];
    for (let i = 0; i < list.length; i += 1) {
      const f = list[i];
      f.mesh.position.y = f.baseY + Math.sin(globalTime * f.speed + f.phase) * f.amp;
      if (f.spin) f.mesh.rotation.y = f.baseRotY + Math.sin(globalTime * f.speed * 0.7 + f.phase) * f.spin;
    }
  }

  /* ---------- Lighting moods (real Three.js lights, fog and sky) ---------- */

  function moodSkyTexture(mood) {
    if (skyTextureCache[mood]) return skyTextureCache[mood];
    const spec = LIGHTING_MOODS[mood] || LIGHTING_MOODS["bright-day"];
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    const top = new THREE.Color(spec.sky);
    const mid = new THREE.Color(spec.sky).lerp(new THREE.Color(spec.fog), 0.55);
    const bottom = new THREE.Color(spec.fog).lerp(new THREE.Color(0xffffff), mood === "bright-day" ? 0.18 : 0.06);
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#" + top.getHexString());
    grad.addColorStop(0.62, "#" + mid.getHexString());
    grad.addColorStop(1, "#" + bottom.getHexString());
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 512);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    skyTextureCache[mood] = texture;
    return texture;
  }

  /* Apply one lighting mood preset to the shared stage lights, fog and sky gradient.
     Pure assignment: every seek with the same beat mood draws the same lighting. */
  function applyLightingMood(scene, lights, mood) {
    const key = LIGHTING_MOODS[mood] ? mood : "bright-day";
    const spec = LIGHTING_MOODS[key];
    if (!scene || !lights) return key;
    scene.background = moodSkyTexture(key);
    if (!scene.fog || !(scene.fog instanceof THREE.Fog)) {
      scene.fog = new THREE.Fog(spec.fog, spec.fogNear, spec.fogFar);
    }
    scene.fog.color.setHex(spec.fog);
    scene.fog.near = spec.fogNear;
    scene.fog.far = spec.fogFar;
    if (lights.hemi) {
      lights.hemi.color.setHex(spec.hemiSky);
      lights.hemi.groundColor.setHex(spec.hemiGround);
      lights.hemi.intensity = spec.hemiIntensity;
    }
    if (lights.key) {
      lights.key.color.setHex(spec.key);
      lights.key.intensity = spec.keyIntensity;
      const kp = spec.keyPos || [5, 10, 7];
      lights.key.position.set(kp[0], kp[1], kp[2]);
    }
    if (lights.rim) {
      lights.rim.color.setHex(spec.rim);
      lights.rim.intensity = spec.rimIntensity;
    }
    return key;
  }

  /* ---------- Camera framing styles ---------- */

  /* Shift the solved camera and look target so the hero sits off-center,
     peeks past a foreground prop, shoots over a shoulder or shows more set. */
  function applyFramingStyle(cameraPos, lookTarget, framingStyle) {
    const style = FRAMING_STYLES.indexOf(framingStyle) !== -1 ? framingStyle : "center";
    const result = { rollAdd: 0, fovAdd: 0 };
    if (style === "rule-of-thirds-left") {
      lookTarget.x += 0.75;
    } else if (style === "rule-of-thirds-right") {
      lookTarget.x -= 0.75;
    } else if (style === "foreground-peek") {
      cameraPos.z += 0.95;
      cameraPos.x += 0.5;
      cameraPos.y += 0.12;
      lookTarget.x += 0.18;
      result.rollAdd = 0.04;
    } else if (style === "over-shoulder-depth") {
      cameraPos.y += 0.5;
      cameraPos.x += 0.85;
      lookTarget.x -= 0.3;
      lookTarget.y += 0.08;
    } else if (style === "low-wide-env") {
      cameraPos.y -= 0.9;
      result.fovAdd = 10;
    }
    return result;
  }

  /* ---------- Foreground lens-edge framing props ---------- */

  function fgMesh(parent, geometry, material, x, y, z, rx, ry, rz) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x || 0, y || 0, z || 0);
    if (rx) mesh.rotation.x = rx;
    if (ry) mesh.rotation.y = ry;
    if (rz) mesh.rotation.z = rz;
    parent.add(mesh);
    return mesh;
  }

  /* Build one dark lens-edge silhouette in camera space. Props sit just in front of
     the lens (z = -1.2) at the left or right edge, below the face and caption zones. */
  function createForegroundProp(propType) {
    const group = new THREE.Group();
    group.name = "fg-" + (propType || "none");
    const type = FOREGROUND_PROPS.indexOf(propType) !== -1 ? propType : "none";
    if (type === "none") {
      group.visible = false;
      return group;
    }
    const z = -1.2;
    const wood = new THREE.MeshLambertMaterial({ color: 0x2a1a12 });
    const woodEdge = new THREE.MeshBasicMaterial({ color: 0x120b08 });
    const woodLight = new THREE.MeshLambertMaterial({ color: 0x3f2a1c });
    const leafDark = new THREE.MeshLambertMaterial({ color: 0x14351f });
    const leafMid = new THREE.MeshLambertMaterial({ color: 0x1c4428 });
    const metal = new THREE.MeshLambertMaterial({ color: 0x1a1e26 });
    const counter = new THREE.MeshLambertMaterial({ color: 0x2a2f3a });
    const counterEdge = new THREE.MeshLambertMaterial({ color: 0x3a4250 });

    if (type === "doorframe") {
      fgMesh(group, new THREE.BoxGeometry(0.085, 1.44, 0.12), wood, -0.266, 0, z);
      fgMesh(group, new THREE.BoxGeometry(0.016, 1.44, 0.13), woodEdge, -0.228, 0, z);
      fgMesh(group, new THREE.BoxGeometry(0.36, 0.09, 0.12), wood, -0.12, 0.512, z);
      fgMesh(group, new THREE.BoxGeometry(0.36, 0.016, 0.13), woodEdge, -0.12, 0.47, z);
    } else if (type === "bushes") {
      fgMesh(group, new THREE.SphereGeometry(0.072, 7, 5), leafDark, -0.266, -0.452, z);
      fgMesh(group, new THREE.SphereGeometry(0.046, 6, 4), leafMid, -0.208, -0.474, z + 0.02);
      fgMesh(group, new THREE.SphereGeometry(0.076, 7, 5), leafMid, 0.266, -0.456, z);
      fgMesh(group, new THREE.SphereGeometry(0.05, 6, 4), leafDark, 0.202, -0.476, z + 0.02);
    } else if (type === "lamp-post") {
      fgMesh(group, new THREE.CylinderGeometry(0.012, 0.016, 1.32, 8), metal, 0.268, -0.02, z);
      fgMesh(group, new THREE.BoxGeometry(0.055, 0.05, 0.055), metal, 0.268, -0.5, z);
      fgMesh(group, new THREE.BoxGeometry(0.085, 0.014, 0.014), metal, 0.232, 0.512, z);
      fgMesh(group, new THREE.SphereGeometry(0.032, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), 0.2, 0.492, z);
      fgMesh(group, new THREE.SphereGeometry(0.062, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.22, depthWrite: false }), 0.2, 0.492, z);
    } else if (type === "bookshelf-edge") {
      fgMesh(group, new THREE.BoxGeometry(0.055, 1.38, 0.14), wood, -0.268, 0, z);
      fgMesh(group, new THREE.BoxGeometry(0.1, 0.02, 0.145), woodEdge, -0.242, 0.2, z);
      fgMesh(group, new THREE.BoxGeometry(0.1, 0.02, 0.145), woodEdge, -0.242, -0.18, z);
      const spines = [0x6a3030, 0x6b5424, 0x2c4468, 0x36552f, 0x543a66];
      for (let i = 0; i < spines.length; i += 1) {
        const h = 0.1 + (i % 3) * 0.024;
        fgMesh(group, new THREE.BoxGeometry(0.022, h, 0.07), new THREE.MeshLambertMaterial({ color: spines[i] }), -0.226, 0.26 - i * 0.115, z + 0.055);
      }
    } else if (type === "counter-edge") {
      fgMesh(group, new THREE.BoxGeometry(0.36, 0.11, 0.18), counter, -0.14, -0.455, z + 0.05, 0, -0.32, 0);
      fgMesh(group, new THREE.BoxGeometry(0.37, 0.025, 0.19), counterEdge, -0.14, -0.398, z + 0.05, 0, -0.32, 0);
      fgMesh(group, new THREE.BoxGeometry(0.06, 0.2, 0.06), woodEdge, -0.28, -0.5, z);
    } else if (type === "bench-corner") {
      fgMesh(group, new THREE.BoxGeometry(0.34, 0.055, 0.16), woodLight, 0.17, -0.452, z + 0.05, 0, 0.36, 0);
      fgMesh(group, new THREE.BoxGeometry(0.34, 0.014, 0.17), woodEdge, 0.17, -0.422, z + 0.05, 0, 0.36, 0);
      fgMesh(group, new THREE.BoxGeometry(0.05, 0.22, 0.05), wood, 0.31, -0.5, z + 0.02, 0, 0.36, 0);
      fgMesh(group, new THREE.BoxGeometry(0.05, 0.16, 0.13), wood, 0.325, -0.34, z + 0.02, 0, 0.36, 0);
    }
    return group;
  }

  /* ---------- Camera solver ---------- */

  function computeCamera(beat, localTime, progress, globalTime) {
    const preset = ANGLE_PRESETS[pickAngle(beat.camera_angle)];
    const move = pickMove(beat.camera_move);
    const m = INTENSITY[beat.camera_intensity] || 1;
    const e = smooth(progress);
    const orbitScale = preset.orbitScale;
    const panScale = preset.panScale;

    let angle = 0;
    let scale = 1;
    let dx = 0;
    let tiltCamY = 0;
    let tiltTargetY = 0;
    let fov = preset.fov;
    let roll = preset.roll || 0;

    if (move === "dolly-in") {
      scale = lerp(1 + 0.24 * m, 1 - 0.18 * m, e);
    } else if (move === "dolly-out") {
      scale = lerp(1 - 0.16 * m, 1 + 0.28 * m, e);
    } else if (move === "orbit-left") {
      angle = lerp(0.55 * m * orbitScale, -0.55 * m * orbitScale, e);
      scale = 1 + 0.03 * Math.sin(Math.PI * progress);
    } else if (move === "orbit-right") {
      angle = lerp(-0.55 * m * orbitScale, 0.55 * m * orbitScale, e);
      scale = 1 + 0.03 * Math.sin(Math.PI * progress);
    } else if (move === "pan-track") {
      dx = lerp(-1.35 * m * panScale, 1.35 * m * panScale, e);
    } else if (move === "whip-snap") {
      const u = clamp(progress / 0.42, 0, 1);
      const snap = 1 - Math.pow(1 - u, 4);
      angle = lerp(-0.85 * m * orbitScale, 0.55 * m * orbitScale, snap);
      scale = lerp(1 + 0.32 * m, 1 - 0.1 * m, snap);
      dx = lerp(-0.55 * m * panScale, 0.35 * m * panScale, snap);
    } else if (move === "tilt-up") {
      tiltCamY = lerp(-1.3 * m, 1.5 * m, e);
      tiltTargetY = lerp(-0.35 * m, 0.55 * m, e);
    } else if (move === "tilt-down") {
      tiltCamY = lerp(1.35 * m, -1.05 * m, e);
      tiltTargetY = lerp(0.5 * m, -0.3 * m, e);
    } else if (move === "freeze-lock") {
      const u = clamp(progress / 0.14, 0, 1);
      const snap = 1 - Math.pow(1 - u, 3);
      scale = lerp(1 + 0.24 * m, 1 - 0.05 * m, snap);
    }

    const target = new THREE.Vector3(preset.target[0], preset.target[1] + tiltTargetY, preset.target[2]);
    const offset = new THREE.Vector3(
      preset.pos[0] - preset.target[0],
      preset.pos[1] - preset.target[1] + tiltCamY,
      preset.pos[2] - preset.target[2]
    );
    if (angle !== 0) offset.applyAxisAngle(UP, angle);
    offset.multiplyScalar(scale);
    const pos = target.clone().add(offset);
    if (dx !== 0) {
      pos.x += dx;
      target.x += dx * 0.72;
    }

    // Framing style offsets the solved target and camera before breathing and shake.
    const framing = applyFramingStyle(pos, target, beat.framing_style);
    roll += framing.rollAdd || 0;
    fov += framing.fovAdd || 0;

    // Slow shared camera breathing gives every setup a little life.
    pos.x += Math.sin(globalTime * 0.9 + 0.3) * 0.03;
    pos.y += Math.sin(globalTime * 1.3 + 0.5) * 0.035;
    if (move === "freeze-lock") {
      pos.x += Math.sin(globalTime * 1.6) * 0.05;
      target.y += Math.sin(globalTime * 2.0) * 0.02;
    }
    if (preset.roll) roll += Math.sin(globalTime * 2.1 + 0.4) * 0.03 * m;

    if (hasFlag(beat.effect_flags, "shake")) {
      const amp = 0.085 * m;
      const fade = Math.max(0.3, 1 - 0.5 * progress);
      pos.x += (Math.sin(localTime * 47.3) * 0.65 + Math.sin(localTime * 31.1 + 1.3) * 0.35) * amp * fade;
      pos.y += (Math.sin(localTime * 41.7 + 0.6) * 0.65 + Math.sin(localTime * 27.3 + 2.1) * 0.35) * amp * fade;
      target.x += Math.sin(localTime * 39.1 + 0.4) * amp * 0.45 * fade;
      target.y += Math.sin(localTime * 33.7 + 1.9) * amp * 0.35 * fade;
      roll += Math.sin(localTime * 36.5 + 0.2) * 0.018 * m * fade;
    }

    if (beat.camera_intensity === "intense") {
      fov += Math.sin(progress * Math.PI) * (move === "whip-snap" ? 3.5 : 1.5);
    }

    pos.y = Math.max(0.4, pos.y);
    target.y = Math.max(1.0, target.y);
    return { pos: pos, target: target, fov: fov, roll: roll };
  }

  /* ---------- Init and render ---------- */

  function init(config) {
    if (state.initialized) return state.last;
    if (!config || !Array.isArray(config.beats) || config.beats.length === 0) {
      throw new Error("Toybox3D.init needs a config with at least one beat");
    }
    const canvas = document.getElementById("toybox-canvas");
    if (!canvas) throw new Error("Toybox3D could not find #toybox-canvas");

    const renderer = createRenderer(canvas);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, WIDTH / HEIGHT, 0.1, 180);
    camera.position.set(0, 2.35, 9.6);
    camera.lookAt(0, 2.05, 0);
    scene.add(camera);

    // Shared stage lights, re-tuned per beat by applyLightingMood.
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x7a9972, 0.95);
    hemiLight.name = "mood-hemi";
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.25);
    keyLight.name = "mood-key";
    keyLight.position.set(5, 10, 7);
    keyLight.target.position.set(0, 2.0, 0);
    scene.add(keyLight.target);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.4);
    rimLight.name = "mood-rim";
    rimLight.position.set(-4.5, 6.5, -6.5);
    rimLight.target.position.set(0, 2.0, 0);
    scene.add(rimLight.target);
    scene.add(rimLight);
    const lights = { hemi: hemiLight, key: keyLight, rim: rimLight };
    scene.fog = new THREE.Fog(0xcdeeff, 14, 42);

    // Foreground lens-edge props live in camera space and are toggled per beat.
    const fgProps = {};
    FOREGROUND_PROPS.forEach(function (type) {
      const prop = createForegroundProp(type);
      prop.visible = false;
      camera.add(prop);
      fgProps[type] = prop;
    });

    const paletteName = config.palette && window.ToyboxCharacters.PALETTES[config.palette]
      ? config.palette
      : "pastel-day";
    const palette = window.ToyboxCharacters.getPalette(paletteName);

    const beats = [];
    let cursor = 0;
    let totalDuration = Number(config.totalDuration);
    const environments = {};
    const sources = config.beats.slice().sort(function (a, b) {
      return Number(a.start) - Number(b.start);
    });

    for (let i = 0; i < sources.length; i += 1) {
      const raw = sources[i];
      const start = Math.max(cursor, Number(raw.start) || 0);
      const duration = Math.max(0.05, Number(raw.duration) || 0.05);
      const theme = window.ToyboxEnvironments.THEMES.indexOf(raw.set_theme) !== -1 ? raw.set_theme : "plaza-day";
      const expression = raw.expression || "smile";
      const propId = raw.prop_id || "none";
      const effectFlags = Array.isArray(raw.effect_flags) ? raw.effect_flags.slice() : [];

      if (!environments[theme]) {
        const env = window.ToyboxEnvironments.buildEnvironment(theme);
        env.group.visible = false;
        scene.add(env.group);
        environments[theme] = env;
      }
      const env = environments[theme];

      const stage = new THREE.Group();
      stage.name = "stage-" + (i + 1);
      const rig = window.ToyboxCharacters.buildCharacterRig({
        expression: expression,
        palette: paletteName,
        faceTexture: window.ToyboxTextures.makeFaceTexture(expression),
      });
      stage.add(rig.root);
      const npcRigs = {};
      ["rival", "npc-1", "npc-2"].forEach(function (role) {
        const npc = window.ToyboxCharacters.createCharacterRig({
          role: role,
          palette: paletteName,
          expression: "smile",
        });
        npc.root.visible = false;
        stage.add(npc.root);
        npcRigs[role] = npc;
      });
      window.ToyboxCharacters.attachProp(rig, stage, propId);
      const particles = buildParticleRig(effectFlags, palette);
      stage.add(particles.group);
      stage.visible = false;
      scene.add(stage);

      beats.push({
        beat_index: raw.beat_index === undefined ? i : raw.beat_index,
        beatId: raw.beatId || "b" + String(i + 1).padStart(2, "0"),
        start: start,
        duration: duration,
        set_theme: theme,
        camera_angle: pickAngle(raw.camera_angle),
        camera_move: pickMove(raw.camera_move),
        camera_intensity: INTENSITY[raw.camera_intensity] ? raw.camera_intensity : "medium",
        action_type: raw.action_type || "idle-bob",
        expression: expression,
        prop_id: propId,
        npc_mode: NPC_MODES.indexOf(raw.npc_mode) !== -1 ? raw.npc_mode : "none",
        framing_style: FRAMING_STYLES.indexOf(raw.framing_style) !== -1 ? raw.framing_style : "center",
        lighting_mood: LIGHTING_MOODS[raw.lighting_mood] ? raw.lighting_mood : "bright-day",
        foreground_prop: FOREGROUND_PROPS.indexOf(raw.foreground_prop) !== -1 ? raw.foreground_prop : "none",
        lighting_grade: raw.lighting_grade || "warm-sun",
        effect_flags: effectFlags,
        template_id: raw.template_id || "hero-dolly",
        stage: stage,
        rig: rig,
        npcRigs: npcRigs,
        particles: particles,
        env: env,
      });
      cursor = start + duration;
    }

    if (!(totalDuration > 0)) totalDuration = cursor;
    totalDuration = Math.max(totalDuration, cursor, 0.1);

    state.renderer = renderer;
    state.scene = scene;
    state.camera = camera;
    state.totalDuration = totalDuration;
    state.paletteName = paletteName;
    state.palette = palette;
    state.beats = beats;
    state.environments = environments;
    state.lights = lights;
    state.fgProps = fgProps;
    state.activeIndex = -1;
    state.activeStage = null;
    state.activeEnv = null;
    state.initialized = true;

    renderAtTime(0);
    return state.last;
  }

  function beatIndexAt(t) {
    const beats = state.beats;
    for (let i = 0; i < beats.length; i += 1) {
      const beat = beats[i];
      if (t >= beat.start - 0.000001 && t < beat.start + beat.duration - 0.000001) return i;
    }
    if (t < beats[0].start) return 0;
    return beats.length - 1;
  }

  function npcDebug(rig) {
    if (!rig) return null;
    return {
      visible: !!rig.root.visible,
      x: Number(rig.root.position.x.toFixed(3)),
      z: Number(rig.root.position.z.toFixed(3)),
      ry: Number(rig.root.rotation.y.toFixed(3)),
      armLZ: Number(rig.leftArmPivot.rotation.z.toFixed(3)),
      armRZ: Number(rig.rightArmPivot.rotation.z.toFixed(3)),
      bodyRotX: Number(rig.body.rotation.x.toFixed(3)),
      expression: rig.currentExpression || null,
    };
  }

  function renderAtTime(globalTimeSec) {
    if (!state.initialized) return null;
    const raw = Number(globalTimeSec);
    const t = clamp(Number.isFinite(raw) ? raw : 0, 0, state.totalDuration);
    const index = beatIndexAt(t);
    const rec = state.beats[index];
    const localTime = clamp(t - rec.start, 0, rec.duration);
    const progress = rec.duration > 0 ? clamp(localTime / rec.duration, 0, 1) : 0;

    if (state.activeIndex !== index) {
      if (state.activeStage) state.activeStage.visible = false;
      if (state.activeEnv) state.activeEnv.group.visible = false;
      rec.stage.visible = true;
      rec.env.group.visible = true;
      FOREGROUND_PROPS.forEach(function (type) {
        const prop = state.fgProps[type];
        if (prop) prop.visible = type === rec.foreground_prop;
      });
      state.activeIndex = index;
      state.activeStage = rec.stage;
      state.activeEnv = rec.env;
    }

    applyLightingMood(state.scene, state.lights, rec.lighting_mood);
    updateFloaters(rec.env, t);
    window.ToyboxCharacters.applyActorAction(rec.rig, rec.action_type, localTime, rec.duration);
    rec.rig.activeAction = rec.action_type;
    window.ToyboxCharacters.applyNpcMode(rec.npcRigs, rec.npc_mode, localTime, rec.duration, rec.rig);
    updateParticles(rec.particles, localTime, progress);

    const cam = computeCamera(rec, localTime, progress, t);
    const camera = state.camera;
    camera.position.copy(cam.pos);
    if (camera.fov !== cam.fov) {
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
    }
    // Keep lens-edge props at the same screen size and edge position at any FOV.
    const fgScale = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((46 * Math.PI) / 360);
    FOREGROUND_PROPS.forEach(function (type) {
      const prop = state.fgProps[type];
      if (prop) prop.scale.setScalar(fgScale);
    });
    camera.up.set(0, 1, 0);
    camera.lookAt(cam.target);
    if (cam.roll) camera.rotateZ(cam.roll);

    state.renderer.render(state.scene, camera);

    const rig = rec.rig;
    state.last = {
      beatIndex: index,
      beat_index: rec.beat_index,
      globalTime: Number(t.toFixed(4)),
      localTime: Number(localTime.toFixed(4)),
      progress: Number(progress.toFixed(4)),
      setTheme: rec.set_theme,
      cameraAngle: rec.camera_angle,
      cameraMove: rec.camera_move,
      actionType: rec.action_type,
      expression: rec.expression,
      propId: rec.prop_id,
      npcMode: rec.npc_mode,
      framingStyle: rec.framing_style,
      lightingMood: rec.lighting_mood,
      foregroundProp: rec.foreground_prop,
      camera: {
        x: Number(cam.pos.x.toFixed(4)),
        y: Number(cam.pos.y.toFixed(4)),
        z: Number(cam.pos.z.toFixed(4)),
        targetX: Number(cam.target.x.toFixed(4)),
        targetY: Number(cam.target.y.toFixed(4)),
        targetZ: Number(cam.target.z.toFixed(4)),
        fov: Number(cam.fov.toFixed(4)),
        roll: Number(cam.roll.toFixed(4)),
      },
      pose: {
        bodyY: Number(rig.body.position.y.toFixed(4)),
        bodyRotX: Number(rig.body.rotation.x.toFixed(4)),
        armLZ: Number(rig.leftArmPivot.rotation.z.toFixed(4)),
        armRZ: Number(rig.rightArmPivot.rotation.z.toFixed(4)),
        legLX: Number(rig.leftLegPivot.rotation.x.toFixed(4)),
        legRX: Number(rig.rightLegPivot.rotation.x.toFixed(4)),
      },
      npcs: {
        rival: npcDebug(rec.npcRigs.rival),
        npc1: npcDebug(rec.npcRigs["npc-1"]),
        npc2: npcDebug(rec.npcRigs["npc-2"]),
      },
      lighting: {
        mood: rec.lighting_mood,
        hemiIntensity: Number(state.lights.hemi.intensity.toFixed(3)),
        keyIntensity: Number(state.lights.key.intensity.toFixed(3)),
        rimIntensity: Number(state.lights.rim.intensity.toFixed(3)),
        fogColor: state.scene.fog ? state.scene.fog.color.getHexString() : null,
        fogNear: state.scene.fog ? state.scene.fog.near : null,
        fogFar: state.scene.fog ? state.scene.fog.far : null,
      },
    };
    return state.last;
  }

  function getDebugState() {
    return state.last ? JSON.parse(JSON.stringify(state.last)) : null;
  }

  window.Toybox3D = {
    init: init,
    renderAtTime: renderAtTime,
    getDebugState: getDebugState,
    applyLightingMood: applyLightingMood,
    applyFramingStyle: applyFramingStyle,
    createForegroundProp: createForegroundProp,
    LIGHTING_MOODS: LIGHTING_MOODS,
    FRAMING_STYLES: FRAMING_STYLES,
    NPC_MODES: NPC_MODES,
    FOREGROUND_PROPS: FOREGROUND_PROPS,
    getBeatCount: function () {
      return state.beats.length;
    },
    isInitialized: function () {
      return state.initialized;
    },
    _state: state,
  };
})();
