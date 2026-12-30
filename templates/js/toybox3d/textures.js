/* Toybox 3D canvas textures. Pure Canvas2D drawing with fixed shapes and colors.
   No external image downloads and no unseeded randomness. Every texture is cached. */
(function () {
  "use strict";

  const faceCache = {};
  const groundCache = {};
  const signCache = {};
  const skyCache = {};
  const miscCache = {};

  const INK = "#1c1327";
  const SKIN = "#f4b58e";
  const MOUTH = "#3a1a26";
  const TONGUE = "#ff6b81";
  const WHITE = "#ffffff";

  function createCanvas(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function toTexture(canvas, repeat) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    if (repeat) {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
    }
    texture.needsUpdate = true;
    return texture;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function ellipse(ctx, x, y, rx, ry, fill, stroke, lineWidth) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = lineWidth || 5;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function strokePath(ctx, points, color, width, close) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    if (close) ctx.closePath();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function curve(ctx, sx, sy, cx, cy, ex, ey, color, width) {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.lineCap = "round";
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function brow(ctx, x1, y1, x2, y2, width) {
    strokePath(ctx, [[x1, y1], [x2, y2]], "#2a1a33", width || 9);
  }

  function drawEyeBall(ctx, x, y, rx, ry, pupilRx, pupilRy, pupilX, pupilY) {
    ellipse(ctx, x, y, rx, ry, WHITE, INK, 6);
    ellipse(ctx, pupilX === undefined ? x : pupilX, pupilY === undefined ? y : pupilY, pupilRx, pupilRy, INK);
    ellipse(ctx, (pupilX === undefined ? x : pupilX) + 6, (pupilY === undefined ? y : pupilY) - 7, 5, 5, WHITE);
  }

  function drawFaceBase(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, "#ffd3b2");
    grad.addColorStop(0.55, SKIN);
    grad.addColorStop(1, "#e89a74");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ellipse(ctx, 128, 276, 190, 74, "rgba(190, 96, 66, 0.18)");
  }

  function drawCheeks(ctx, alpha) {
    ellipse(ctx, 56, 152, 18, 10, "rgba(255, 105, 120, " + alpha + ")");
    ellipse(ctx, 200, 152, 18, 10, "rgba(255, 105, 120, " + alpha + ")");
  }

  /* ---------- Face decals ---------- */

  function drawSmile(ctx) {
    drawCheeks(ctx, 0.34);
    curve(ctx, 62, 76, 88, 60, 114, 74, "#2a1a33", 9);
    curve(ctx, 194, 76, 168, 60, 142, 74, "#2a1a33", 9);
    drawEyeBall(ctx, 88, 112, 27, 31, 13, 17, 90, 114);
    drawEyeBall(ctx, 168, 112, 27, 31, 13, 17, 170, 114);
    ctx.beginPath();
    ctx.moveTo(80, 160);
    ctx.quadraticCurveTo(128, 214, 176, 160);
    ctx.quadraticCurveTo(128, 176, 80, 160);
    ctx.closePath();
    ctx.fillStyle = MOUTH;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ellipse(ctx, 128, 190, 22, 11, TONGUE);
    ellipse(ctx, 128, 164, 38, 9, WHITE);
    ctx.restore();
  }

  function drawSmug(ctx) {
    brow(ctx, 58, 82, 112, 68, 10);
    brow(ctx, 148, 84, 194, 92, 9);
    ellipse(ctx, 88, 116, 26, 15, INK);
    ellipse(ctx, 93, 111, 5, 5, WHITE);
    ellipse(ctx, 168, 118, 24, 11, INK);
    ellipse(ctx, 173, 114, 4, 4, WHITE);
    curve(ctx, 78, 104, 92, 100, 112, 102, "#2a1a33", 8);
    curve(ctx, 148, 104, 168, 100, 190, 106, "#2a1a33", 8);
    curve(ctx, 88, 178, 132, 202, 178, 164, INK, 10);
    strokePath(ctx, [[178, 164], [186, 154]], INK, 9);
    drawCheeks(ctx, 0.22);
  }

  function drawPanic(ctx) {
    brow(ctx, 56, 88, 108, 68, 9);
    brow(ctx, 200, 88, 148, 68, 9);
    drawEyeBall(ctx, 88, 110, 29, 33, 8, 10, 90, 116);
    drawEyeBall(ctx, 168, 110, 29, 33, 8, 10, 170, 116);
    ellipse(ctx, 128, 184, 18, 24, MOUTH, INK, 5);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(128, 184, 18, 24, 0, 0, Math.PI * 2);
    ctx.clip();
    ellipse(ctx, 128, 203, 14, 9, TONGUE);
    ctx.restore();
    // Sweat drop near the right temple.
    ctx.beginPath();
    ctx.moveTo(214, 62);
    ctx.quadraticCurveTo(230, 88, 214, 98);
    ctx.quadraticCurveTo(198, 88, 214, 62);
    ctx.closePath();
    ctx.fillStyle = "#8fe6ff";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  function drawShock(ctx) {
    brow(ctx, 54, 62, 108, 48, 10);
    brow(ctx, 202, 62, 148, 48, 10);
    drawEyeBall(ctx, 88, 108, 32, 36, 7, 9, 90, 112);
    drawEyeBall(ctx, 168, 108, 32, 36, 7, 9, 170, 112);
    ellipse(ctx, 128, 188, 26, 31, MOUTH, INK, 6);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(128, 188, 26, 31, 0, 0, Math.PI * 2);
    ctx.clip();
    ellipse(ctx, 128, 208, 17, 11, TONGUE);
    ctx.restore();
    strokePath(ctx, [[34, 34], [48, 22]], "#2a1a33", 6);
    strokePath(ctx, [[222, 34], [208, 22]], "#2a1a33", 6);
  }

  function drawFocused(ctx) {
    brow(ctx, 54, 74, 112, 98, 13);
    brow(ctx, 202, 74, 144, 98, 13);
    ellipse(ctx, 88, 114, 24, 12, INK);
    ellipse(ctx, 85, 111, 4, 4, WHITE);
    ellipse(ctx, 168, 114, 24, 12, INK);
    ellipse(ctx, 165, 111, 4, 4, WHITE);
    curve(ctx, 94, 172, 128, 188, 162, 172, INK, 10);
    curve(ctx, 92, 184, 128, 180, 164, 184, INK, 10);
  }

  function drawDizzy(ctx) {
    strokePath(ctx, [[66, 90], [110, 134]], INK, 13);
    strokePath(ctx, [[110, 90], [66, 134]], INK, 13);
    strokePath(ctx, [[146, 90], [190, 134]], INK, 13);
    strokePath(ctx, [[190, 90], [146, 134]], INK, 13);
    ctx.beginPath();
    ctx.moveTo(82, 184);
    ctx.quadraticCurveTo(96, 162, 110, 182);
    ctx.quadraticCurveTo(124, 202, 138, 180);
    ctx.quadraticCurveTo(152, 160, 170, 182);
    ctx.lineCap = "round";
    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ellipse(ctx, 40, 62, 8, 8, "#ffe066");
    ellipse(ctx, 216, 62, 8, 8, "#ffe066");
  }

  function drawTriumph(ctx) {
    drawCheeks(ctx, 0.4);
    curve(ctx, 62, 78, 88, 58, 114, 78, "#2a1a33", 9);
    curve(ctx, 194, 78, 168, 58, 142, 78, "#2a1a33", 9);
    curve(ctx, 62, 118, 88, 84, 114, 118, INK, 12);
    curve(ctx, 142, 118, 168, 84, 194, 118, INK, 12);
    ctx.beginPath();
    ctx.moveTo(76, 154);
    ctx.quadraticCurveTo(128, 218, 180, 154);
    ctx.quadraticCurveTo(128, 178, 76, 154);
    ctx.closePath();
    ctx.fillStyle = MOUTH;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(84, 158);
    ctx.quadraticCurveTo(128, 176, 172, 158);
    ctx.lineTo(168, 170);
    ctx.quadraticCurveTo(128, 186, 88, 170);
    ctx.closePath();
    ctx.fillStyle = WHITE;
    ctx.fill();
    ellipse(ctx, 128, 196, 22, 11, TONGUE);
    ctx.restore();
  }

  function drawDeadpan(ctx) {
    brow(ctx, 60, 84, 114, 88, 9);
    brow(ctx, 196, 84, 142, 88, 9);
    ellipse(ctx, 88, 118, 25, 14, INK);
    ellipse(ctx, 168, 118, 25, 14, INK);
    ellipse(ctx, 92, 114, 4, 4, WHITE);
    ellipse(ctx, 172, 114, 4, 4, WHITE);
    ctx.fillStyle = SKIN;
    ctx.fillRect(60, 96, 58, 20);
    ctx.fillRect(140, 96, 58, 20);
    strokePath(ctx, [[62, 112], [114, 114]], "#2a1a33", 9);
    strokePath(ctx, [[142, 114], [194, 112]], "#2a1a33", 9);
    strokePath(ctx, [[94, 182], [162, 182]], INK, 10);
  }

  const FACE_PAINTERS = {
    smile: drawSmile,
    smug: drawSmug,
    panic: drawPanic,
    shock: drawShock,
    focused: drawFocused,
    dizzy: drawDizzy,
    triumph: drawTriumph,
    deadpan: drawDeadpan,
  };

  function makeFaceTexture(expression) {
    const key = FACE_PAINTERS[expression] ? expression : "smile";
    if (faceCache[key]) return faceCache[key];
    const canvas = createCanvas(256, 256);
    const ctx = canvas.getContext("2d");
    drawFaceBase(ctx);
    FACE_PAINTERS[key](ctx);
    const texture = toTexture(canvas, false);
    faceCache[key] = texture;
    return texture;
  }

  /* ---------- Ground textures ---------- */

  function drawPlazaGround(ctx) {
    ctx.fillStyle = "#e8c8a2";
    ctx.fillRect(0, 0, 512, 512);
    const tones = ["#f2d6b4", "#e9c6a0", "#f6dfc1", "#e3bd94"];
    const bw = 128;
    const bh = 64;
    for (let row = 0; row < 8; row += 1) {
      const offset = row % 2 === 0 ? 0 : bw / 2;
      for (let col = -1; col < 5; col += 1) {
        const x = col * bw + offset;
        const y = row * bh;
        ctx.fillStyle = tones[(row * 3 + col * 5 + 400) % tones.length];
        ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      }
    }
    ctx.strokeStyle = "#c79a72";
    ctx.lineWidth = 5;
    for (let row = 0; row <= 8; row += 1) {
      ctx.beginPath();
      ctx.moveTo(0, row * bh);
      ctx.lineTo(512, row * bh);
      ctx.stroke();
    }
  }

  function drawSupermarketGround(ctx) {
    ctx.fillStyle = "#eef4fa";
    ctx.fillRect(0, 0, 512, 512);
    const tones = ["#f7fbff", "#e6f0f8", "#edf5fb", "#dfeaf4"];
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        ctx.fillStyle = tones[(row + col * 2) % tones.length];
        ctx.fillRect(col * 128 + 4, row * 128 + 4, 120, 120);
      }
    }
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 6;
    for (let i = 0; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 128, 0);
      ctx.lineTo(i * 128, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * 128);
      ctx.lineTo(512, i * 128);
      ctx.stroke();
    }
    ctx.fillStyle = "#7bdff2";
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        ctx.fillRect(i * 128 + 56, j * 128 + 56, 16, 16);
      }
    }
  }

  function drawLabGround(ctx) {
    ctx.fillStyle = "#0d1b38";
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "rgba(58, 205, 255, 0.32)";
    ctx.lineWidth = 3;
    for (let i = 0; i <= 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 64, 0);
      ctx.lineTo(i * 64, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * 64);
      ctx.lineTo(512, i * 64);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(80, 235, 255, 0.85)";
    ctx.lineWidth = 6;
    for (let i = 0; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 256, 0);
      ctx.lineTo(i * 256, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * 256);
      ctx.lineTo(512, i * 256);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(120, 240, 255, 0.55)";
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        ctx.fillRect(i * 128 + 59, j * 128 + 59, 10, 10);
      }
    }
  }

  function drawPlanks(ctx, base, tones, seam, plankH, seedOffset) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    const count = 512 / plankH;
    for (let i = 0; i < count; i += 1) {
      ctx.fillStyle = tones[(i + seedOffset) % tones.length];
      ctx.fillRect(0, i * plankH + 2, 512, plankH - 4);
      ctx.strokeStyle = "rgba(60, 34, 14, 0.22)";
      ctx.lineWidth = 2;
      for (let g = 0; g < 3; g += 1) {
        const gy = i * plankH + 14 + g * (plankH / 3.4);
        ctx.beginPath();
        for (let x = 0; x <= 512; x += 32) {
          const yy = gy + Math.sin((x + i * 47 + g * 31) * 0.035) * 3;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      ctx.fillStyle = seam;
      ctx.fillRect(0, i * plankH - 2, 512, 5);
      ctx.fillStyle = "rgba(40, 22, 10, 0.55)";
      ctx.fillRect(28, i * plankH + plankH / 2 - 2, 6, 6);
      ctx.fillRect(484, i * plankH + plankH / 2 - 2, 6, 6);
    }
    // Staggered butt joints.
    ctx.strokeStyle = seam;
    ctx.lineWidth = 4;
    for (let i = 0; i < count; i += 1) {
      const x = ((i * 197 + seedOffset * 83) % 420) + 40;
      ctx.beginPath();
      ctx.moveTo(x, i * plankH);
      ctx.lineTo(x, (i + 1) * plankH);
      ctx.stroke();
    }
  }

  function drawIceCreamGround(ctx) {
    ctx.fillStyle = "#ffdbe8";
    ctx.fillRect(0, 0, 512, 512);
    const tones = ["#ffe6f0", "#ffd0e0", "#d9f4ef", "#fff3d6"];
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        ctx.fillStyle = tones[(row * 2 + col + 3) % tones.length];
        roundRect(ctx, col * 128 + 7, row * 128 + 7, 114, 114, 18);
        ctx.fill();
      }
    }
    ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        ellipse(ctx, i * 128 + 64, j * 128 + 64, 7, 7, "rgba(255, 255, 255, 0.8)");
      }
    }
  }

  function drawRooftopGround(ctx) {
    ctx.fillStyle = "#27324f";
    ctx.fillRect(0, 0, 512, 512);
    const tones = ["#2d3a5a", "#243050", "#31405f", "#222d4a"];
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        ctx.fillStyle = tones[(row + col * 3) % tones.length];
        ctx.fillRect(col * 128 + 3, row * 128 + 3, 122, 122);
      }
    }
    ctx.strokeStyle = "rgba(80, 220, 255, 0.28)";
    ctx.lineWidth = 4;
    for (let i = 0; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 128, 0);
      ctx.lineTo(i * 128, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * 128);
      ctx.lineTo(512, i * 128);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255, 214, 130, 0.45)";
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        ctx.fillRect(i * 128 + 12, j * 128 + 12, 8, 8);
        ctx.fillRect(i * 128 + 108, j * 128 + 108, 8, 8);
      }
    }
  }

  const GROUND_PAINTERS = {
    "plaza-day": drawPlazaGround,
    "supermarket-aisle": drawSupermarketGround,
    "science-lab": drawLabGround,
    "wooden-bridge": function (ctx) {
      drawPlanks(ctx, "#9d6538", ["#b57a48", "#a86e3e", "#c08452", "#9c6034"], "#5c3a1e", 64, 0);
    },
    "library-hall": function (ctx) {
      drawPlanks(ctx, "#6f4427", ["#8a5631", "#7a4a2a", "#95603a", "#6e4124"], "#3b2213", 85, 2);
    },
    "ice-cream-street": drawIceCreamGround,
    "rooftop-sky": drawRooftopGround,
  };

  function makeGroundTexture(theme) {
    const key = GROUND_PAINTERS[theme] ? theme : "plaza-day";
    if (groundCache[key]) return groundCache[key];
    const canvas = createCanvas(512, 512);
    const ctx = canvas.getContext("2d");
    GROUND_PAINTERS[key](ctx);
    const texture = toTexture(canvas, true);
    groundCache[key] = texture;
    return texture;
  }

  /* ---------- Sky backgrounds ---------- */

  const SKY_STOPS = {
    "plaza-day": ["#4fb0ff", "#9fdcff", "#ffe1ee"],
    "supermarket-aisle": ["#e9f4ff", "#d5e8f7", "#c1d8ea"],
    "science-lab": ["#050d24", "#0d2c5c", "#123a6b"],
    "wooden-bridge": ["#3d9bf2", "#8fd0ff", "#e6f6ff"],
    "library-hall": ["#2a1810", "#5a351c", "#7a4a28"],
    "ice-cream-street": ["#44aef8", "#9fdcff", "#ffe6f2"],
    "rooftop-sky": ["#1f7fd6", "#54c9e6", "#ffb45e"],
  };

  function makeSkyTexture(theme) {
    const key = SKY_STOPS[theme] ? theme : "plaza-day";
    if (skyCache[key]) return skyCache[key];
    const canvas = createCanvas(512, 1024);
    const ctx = canvas.getContext("2d");
    const stops = SKY_STOPS[key];
    const grad = ctx.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.58, stops[1]);
    grad.addColorStop(1, stops[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 1024);
    if (key === "plaza-day" || key === "ice-cream-street" || key === "wooden-bridge") {
      const sun = ctx.createRadialGradient(388, 248, 10, 388, 248, 190);
      sun.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      sun.addColorStop(0.28, "rgba(255, 240, 170, 0.75)");
      sun.addColorStop(1, "rgba(255, 240, 170, 0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, 512, 560);
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      roundRect(ctx, 60, 330, 150, 34, 17);
      ctx.fill();
      roundRect(ctx, 100, 372, 96, 26, 13);
      ctx.fill();
      roundRect(ctx, 300, 520, 120, 28, 14);
      ctx.fill();
    }
    if (key === "rooftop-sky") {
      const sun = ctx.createRadialGradient(128, 760, 20, 128, 760, 260);
      sun.addColorStop(0, "rgba(255, 244, 196, 0.95)");
      sun.addColorStop(0.35, "rgba(255, 190, 96, 0.55)");
      sun.addColorStop(1, "rgba(255, 190, 96, 0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 420, 512, 604);
    }
    if (key === "library-hall") {
      const glow = ctx.createRadialGradient(256, 360, 30, 256, 360, 360);
      glow.addColorStop(0, "rgba(255, 196, 110, 0.4)");
      glow.addColorStop(1, "rgba(255, 196, 110, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 512, 800);
    }
    const texture = toTexture(canvas, false);
    skyCache[key] = texture;
    return texture;
  }

  /* ---------- Signs and labels ---------- */

  function makeSignTexture(text, bgColor, fgColor) {
    const label = String(text).slice(0, 24);
    const bg = bgColor || "#101828";
    const fg = fgColor || "#ffffff";
    const key = label + "|" + bg + "|" + fg;
    if (signCache[key]) return signCache[key];
    const canvas = createCanvas(512, 256);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bg;
    roundRect(ctx, 8, 8, 496, 240, 44);
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.stroke();
    let size = 104;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    do {
      ctx.font = "900 " + size + "px Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif";
      if (ctx.measureText(label).width <= 430) break;
      size -= 4;
    } while (size > 34);
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(8, size * 0.14);
    ctx.strokeStyle = "rgba(8, 10, 24, 0.85)";
    ctx.strokeText(label, 256, 136);
    ctx.fillStyle = fg;
    ctx.fillText(label, 256, 136);
    const texture = toTexture(canvas, false);
    signCache[key] = texture;
    return texture;
  }

  /* ---------- Receipt paper ---------- */

  function makeReceiptTexture() {
    if (miscCache.receipt) return miscCache.receipt;
    const canvas = createCanvas(256, 512);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fffdf4";
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = "#f1ead6";
    ctx.fillRect(0, 0, 256, 22);
    ctx.fillStyle = "#30364a";
    ctx.font = "900 40px Arial, 'Liberation Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TOYBOX", 128, 72);
    ctx.fillStyle = "#8b93a8";
    ctx.fillRect(40, 88, 176, 6);
    const widths = [150, 118, 164, 132, 96, 148, 120, 104];
    for (let i = 0; i < widths.length; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? "#6b7389" : "#9aa2b6";
      ctx.fillRect(34, 116 + i * 34, widths[i], 10);
      ctx.fillRect(196, 116 + i * 34, 26, 10);
    }
    ctx.fillStyle = "#30364a";
    ctx.fillRect(34, 404, 188, 8);
    ctx.font = "900 44px Arial, 'Liberation Sans', sans-serif";
    ctx.fillText("$9.99", 128, 470);
    const texture = toTexture(canvas, false);
    miscCache.receipt = texture;
    return texture;
  }

  window.ToyboxTextures = {
    makeFaceTexture: makeFaceTexture,
    makeGroundTexture: makeGroundTexture,
    makeSignTexture: makeSignTexture,
    makeSkyTexture: makeSkyTexture,
    makeReceiptTexture: makeReceiptTexture,
  };
})();
