/* Low-poly Toybox 3D sets. Each builder returns one THREE.Group with its own sky, fog and lights.
   Geometry is built once at init from fixed numbers so every seek shows the same stage. */
(function () {
  "use strict";

  function lambert(color, extra) {
    return new THREE.MeshLambertMaterial(Object.assign({ color: color }, extra || {}));
  }

  function basic(color, extra) {
    return new THREE.MeshBasicMaterial(Object.assign({ color: color }, extra || {}));
  }

  function box(parent, w, h, d, material, x, y, z, rx, ry, rz) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    if (rx) mesh.rotation.x = rx;
    if (ry) mesh.rotation.y = ry;
    if (rz) mesh.rotation.z = rz;
    parent.add(mesh);
    return mesh;
  }

  function cylinder(parent, rTop, rBottom, h, material, x, y, z, segments, rx, ry, rz) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments || 12), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    if (rx) mesh.rotation.x = rx;
    if (ry) mesh.rotation.y = ry;
    if (rz) mesh.rotation.z = rz;
    parent.add(mesh);
    return mesh;
  }

  function sphere(parent, radius, material, x, y, z, widthSeg, heightSeg) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, widthSeg || 14, heightSeg || 10), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    parent.add(mesh);
    return mesh;
  }

  function addLights(group, opts) {
    // Stage lights are owned by the engine lighting mood presets. Keep the set's
    // original light recipe as data so set tuning stays documented.
    group.userData.envLights = opts;
  }

  function addGround(group, theme, width, depth, cx, cz, y, repeatX, repeatY, tint) {
    const base = window.ToyboxTextures.makeGroundTexture(theme);
    const tex = base.clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    const material = new THREE.MeshLambertMaterial({ map: tex, color: tint === undefined ? 0xffffff : tint });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx || 0, y || 0, cz || 0);
    group.add(mesh);
    return mesh;
  }

  function addSign(group, text, bg, fg, w, h, x, y, z, ry) {
    const face = new THREE.MeshBasicMaterial({ map: window.ToyboxTextures.makeSignTexture(text, bg, fg) });
    const side = lambert(bg);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), [side, side, side, side, face, side]);
    mesh.position.set(x, y, z);
    if (ry) mesh.rotation.y = ry;
    group.add(mesh);
    return mesh;
  }

  function addInstances(group, geometry, material, items) {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    items.forEach(function (item, index) {
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(item.rx || 0, item.ry || 0, item.rz || 0);
      dummy.scale.set(item.sx || 1, item.sy || 1, item.sz || 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      if (item.color !== undefined) mesh.setColorAt(index, color.setHex(item.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    return mesh;
  }

  function addFloater(group, mesh, baseY, amp, speed, phase, spin) {
    if (!group.userData.floaters) group.userData.floaters = [];
    group.userData.floaters.push({
      mesh: mesh,
      baseY: baseY,
      baseRotY: mesh.rotation.y,
      amp: amp,
      speed: speed,
      phase: phase,
      spin: spin || 0,
    });
  }

  /* ---------- plaza-day ---------- */

  function buildPlaza(group) {
    addGround(group, "plaza-day", 100, 100, 0, -18, 0, 14, 14, 0xffffff);
    // Stone fountain centerpiece.
    const stone = lambert(0xd9d2c2);
    const stoneDark = lambert(0xb9b09e);
    const water = basic(0x55d4ff, { transparent: true, opacity: 0.9 });
    cylinder(group, 1.4, 1.55, 0.34, stone, 1.7, 0.17, -5.6, 20);
    cylinder(group, 0.95, 1.05, 0.28, stoneDark, 1.7, 0.46, -5.6, 18);
    cylinder(group, 0.82, 0.82, 0.08, water, 1.7, 0.62, -5.6, 18);
    cylinder(group, 0.17, 0.22, 1.15, stone, 1.7, 1.16, -5.6, 12);
    cylinder(group, 0.55, 0.2, 0.16, stoneDark, 1.7, 1.74, -5.6, 16);
    cylinder(group, 0.46, 0.46, 0.07, water, 1.7, 1.84, -5.6, 16);
    sphere(group, 0.17, stone, 1.7, 2.02, -5.6, 12, 8);
    // Park benches.
    const wood = lambert(0xb96b3c);
    const iron = lambert(0x343c52);
    [
      { x: -2.75, z: -4.0, ry: 0.5 },
      { x: 2.9, z: -2.9, ry: -0.55 },
    ].forEach(function (spot) {
      const bench = new THREE.Group();
      box(bench, 1.75, 0.14, 0.55, wood, 0, 0.56, 0);
      box(bench, 1.75, 0.5, 0.12, wood, 0, 0.95, -0.22);
      box(bench, 0.12, 0.56, 0.5, iron, -0.68, 0.28, 0);
      box(bench, 0.12, 0.56, 0.5, iron, 0.68, 0.28, 0);
      box(bench, 0.12, 0.52, 0.1, iron, -0.68, 0.92, -0.24);
      box(bench, 0.12, 0.52, 0.1, iron, 0.68, 0.92, -0.24);
      bench.position.set(spot.x, 0, spot.z);
      bench.rotation.y = spot.ry;
      group.add(bench);
    });
    // Blocky trees.
    const trunk = lambert(0x7a4a2c);
    const leafA = lambert(0x4fbf6a);
    const leafB = lambert(0x69d67f);
    [
      { x: -3.6, z: -7.4, s: 1.0 },
      { x: 3.4, z: -8.4, s: 1.15 },
      { x: -2.0, z: -10.6, s: 0.9 },
      { x: 4.6, z: -4.8, s: 0.85 },
    ].forEach(function (spot, index) {
      const tree = new THREE.Group();
      cylinder(tree, 0.2, 0.26, 1.7 * spot.s, trunk, 0, 0.85 * spot.s, 0, 10);
      box(tree, 1.7 * spot.s, 1.15 * spot.s, 1.7 * spot.s, leafA, 0, 2.25 * spot.s, 0, 0, index * 0.4, 0);
      box(tree, 1.2 * spot.s, 0.95 * spot.s, 1.2 * spot.s, leafB, 0, 3.2 * spot.s, 0, 0, index * 0.3 + 0.5, 0);
      box(tree, 0.7 * spot.s, 0.55 * spot.s, 0.7 * spot.s, leafA, 0.1, 3.95 * spot.s, 0, 0, 0.3, 0);
      tree.position.set(spot.x, 0, spot.z);
      group.add(tree);
    });
    // Lamp posts.
    const pole = lambert(0x2c3345);
    const lampGlow = basic(0xffe58a);
    [
      { x: 2.35, z: -2.2 },
      { x: -2.6, z: -6.2 },
      { x: 0.2, z: -9.0 },
    ].forEach(function (spot) {
      cylinder(group, 0.07, 0.09, 3.4, pole, spot.x, 1.7, spot.z, 8);
      box(group, 0.5, 0.1, 0.1, pole, spot.x + 0.18, 3.4, spot.z);
      sphere(group, 0.2, lampGlow, spot.x + 0.36, 3.28, spot.z, 10, 8);
    });
    // Low flower planters.
    const planter = lambert(0xf2e4cf);
    const blooms = [0xff6b9d, 0xffd23f, 0x8f7bff];
    [
      { x: -2.3, z: -1.6 },
      { x: 3.1, z: -6.4 },
    ].forEach(function (spot, i) {
      box(group, 0.9, 0.42, 0.9, planter, spot.x, 0.21, spot.z);
      box(group, 0.72, 0.14, 0.72, lambert(0x6b4630), spot.x, 0.46, spot.z);
      sphere(group, 0.16, lambert(blooms[i % 3]), spot.x - 0.18, 0.62, spot.z + 0.12, 8, 6);
      sphere(group, 0.14, lambert(blooms[(i + 1) % 3]), spot.x + 0.16, 0.6, spot.z - 0.08, 8, 6);
    });
    // Blocky clouds.
    const cloud = basic(0xffffff, { transparent: true, opacity: 0.86 });
    [
      { x: -4.5, y: 7.2, z: -17, w: 3.6 },
      { x: 3.8, y: 8.1, z: -19, w: 4.4 },
      { x: 0.2, y: 9.0, z: -22, w: 3.0 },
    ].forEach(function (c, i) {
      const m = box(group, c.w, 0.7, 1.0, cloud, c.x, c.y, c.z);
      box(group, c.w * 0.6, 0.55, 0.9, cloud, c.x - c.w * 0.25, c.y + 0.45, c.z);
      addFloater(group, m, c.y, 0.16, 0.35 + i * 0.06, i * 1.7, 0);
    });
    // Extra depth: street curb, background buildings and more lamp posts and trees.
    const curb = lambert(0xcfc7b6);
    box(group, 26, 0.18, 1.4, curb, 0, 0.09, -11.8);
    box(group, 4.0, 0.18, 28, curb, -11.5, 0.09, -9.0);
    box(group, 4.0, 0.18, 28, curb, 11.5, 0.09, -9.0);
    const bldgColors = [0xe8b18a, 0xa7c7e8, 0xf0cf8a, 0xc9a6e0, 0x99d4b0];
    const bldgSpots = [
      [-13, 5.2, -19], [-8.6, 7.4, -21], [-4.4, 4.6, -23], [0.2, 6.2, -24],
      [4.8, 8.0, -22], [9.0, 5.4, -20], [13.4, 6.6, -19],
    ];
    const bldgs = [];
    bldgSpots.forEach(function (s, i) {
      bldgs.push({ x: s[0], y: s[1] / 2, z: s[2], sx: 3.2, sy: s[1], sz: 3.0, color: bldgColors[i % bldgColors.length] });
    });
    addInstances(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), bldgs);
    [
      [-4.4, 1.8, -21.44], [-4.4, 3.0, -21.44], [0.2, 2.2, -22.44],
      [0.2, 4.0, -22.44], [4.8, 2.4, -20.44], [4.8, 4.6, -20.44],
    ].forEach(function (w) {
      box(group, 0.6, 0.7, 0.08, basic(0xfff3c4), w[0], w[1], w[2]);
    });
    [-5.2, 5.4].forEach(function (x, i) {
      cylinder(group, 0.07, 0.09, 3.2, pole, x, 1.6, -12.6 + i * 0.4, 8);
      sphere(group, 0.19, lampGlow, x, 3.32, -12.6 + i * 0.4, 10, 8);
    });
    [-6.6, 6.8].forEach(function (x, i) {
      cylinder(group, 0.2, 0.26, 1.8, trunk, x, 0.9, -14.2 - i * 0.4, 10);
      box(group, 1.9, 1.1, 1.9, leafA, x, 2.4, -14.2 - i * 0.4, 0, 0.5 + i * 0.3, 0);
      box(group, 1.3, 0.9, 1.3, leafB, x, 3.3, -14.2 - i * 0.4, 0, 0.9 + i * 0.2, 0);
    });
    addLights(group, {
      hemiSky: 0xdff2ff,
      hemiGround: 0xffd7b0,
      hemiIntensity: 1.05,
      sunColor: 0xfff1cf,
      sunIntensity: 1.55,
      sunPos: [5, 10, 7],
      fillColor: 0xffd0e4,
      fillIntensity: 0.4,
    });
  }

  /* ---------- supermarket-aisle ---------- */

  function buildSupermarket(group) {
    addGround(group, "supermarket-aisle", 100, 100, 0, -18, 0, 16, 16, 0xffffff);
    const shelfMat = lambert(0xe4e9f2);
    const shelfDark = lambert(0xb9c3d6);
    const boxUnit = new THREE.BoxGeometry(0.34, 0.5, 0.4);
    const snackMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const snackColors = [0xff4d5f, 0xffc93c, 0x3d8bff, 0x3ecf7a, 0xff8a3c, 0x9a6bff, 0x19c8d8, 0xff6bb5];
    [-1, 1].forEach(function (side) {
      const xBack = side * 2.86;
      const xShelf = side * 2.45;
      const xItem = side * 2.26;
      box(group, 0.26, 4.3, 9.0, shelfDark, xBack, 2.15, -5.0);
      const items = [];
      for (let level = 0; level < 5; level += 1) {
        const shelfY = 0.5 + level * 0.84;
        box(group, 0.92, 0.12, 9.0, shelfMat, xShelf, shelfY, -5.0);
        const stripColor = level % 2 === 0 ? 0xff5d73 : 0x3d8bff;
        box(group, 0.06, 0.13, 9.02, lambert(stripColor), side * 1.99, shelfY - 0.02, -5.0);
        for (let slot = 0; slot < 7; slot += 1) {
          const z = -0.85 - slot * 1.22 - (level % 2) * 0.25;
          const colorIndex = (level * 7 + slot * 3 + (side > 0 ? 2 : 0)) % snackColors.length;
          items.push({
            x: xItem,
            y: shelfY + 0.37,
            z: z,
            color: snackColors[colorIndex],
            ry: side > 0 ? -Math.PI / 2 : Math.PI / 2,
            sy: 0.85 + ((level + slot) % 3) * 0.14,
          });
        }
      }
      addInstances(group, boxUnit, snackMat, items);
    });
    // End wall and aisle sign (high enough to stay visible above the hero's head).
    box(group, 12, 7.0, 0.4, lambert(0xcbd8e8), 0, 3.5, -11.0);
    box(group, 12, 0.7, 0.5, lambert(0xff5d73), 0, 5.95, -10.9);
    addSign(group, "AISLE 3", "#1d5fd0", "#ffffff", 2.8, 0.85, 0, 4.72, -10.72);
    // Checkout counter at the end of the right lane.
    const counter = lambert(0x3f6fb8);
    box(group, 1.25, 0.82, 2.4, counter, 1.52, 0.41, -3.1);
    box(group, 1.05, 0.08, 2.1, lambert(0x2b3348), 1.52, 0.86, -3.1);
    box(group, 0.42, 0.34, 0.34, lambert(0xe4e9f2), 1.3, 1.06, -2.3);
    box(group, 0.3, 0.22, 0.06, basic(0x7bffd8), 1.3, 1.28, -2.3);
    // Overhead fluorescent strip lights.
    const strip = basic(0xffffff);
    for (let i = 0; i < 5; i += 1) {
      box(group, 0.32, 0.08, 2.4, strip, i % 2 === 0 ? -0.85 : 0.85, 4.95, -0.8 - i * 2.1);
    }
    box(group, 5.2, 0.12, 11.5, lambert(0xeef3fa), 0, 5.15, -5.2);
    // Extra depth: floor lane stripes, end-cap shelves, ceiling beams and a checkout sign.
    const laneStripe = lambert(0xffe066);
    for (let i = 0; i < 4; i += 1) {
      box(group, 0.1, 0.02, 7.4, laneStripe, -0.9 + i * 0.6, 0.015, -4.4);
    }
    [-2.1, 2.1].forEach(function (x, i) {
      box(group, 1.8, 1.9, 0.8, shelfDark, x, 0.95, -9.9);
      box(group, 1.6, 0.1, 0.9, shelfMat, x, 1.92, -9.9);
      box(group, 0.5, 0.36, 0.45, lambert(i === 0 ? 0xff4d5f : 0xffc93c), x - 0.28, 2.16, -9.9);
      box(group, 0.5, 0.36, 0.45, lambert(i === 0 ? 0x3d8bff : 0x3ecf7a), x + 0.28, 2.16, -9.9);
    });
    for (let i = 0; i < 4; i += 1) {
      box(group, 5.0, 0.16, 0.22, lambert(0xd7deea), 0, 4.86, -1.8 - i * 2.2);
    }
    box(group, 0.3, 0.34, 0.06, basic(0xffe066), 1.52, 1.28, -3.1);
    addSign(group, "CHECKOUT", "#ffe066", "#14182a", 1.7, 0.42, 1.52, 3.6, -10.72);
    addLights(group, {
      hemiSky: 0xf2f9ff,
      hemiGround: 0xb8c8da,
      hemiIntensity: 1.15,
      sunColor: 0xffffff,
      sunIntensity: 1.2,
      sunPos: [2, 9, 6],
      fillColor: 0x9fd8ff,
      fillIntensity: 0.55,
    });
  }

  /* ---------- science-lab ---------- */

  function buildScienceLab(group) {
    addGround(group, "science-lab", 100, 100, 0, -18, 0, 14, 14, 0xffffff);
    const wall = lambert(0x14305e);
    const wallDark = lambert(0x0c2146);
    const cyan = basic(0x3df5ff);
    const pink = basic(0xff5ad8);
    // Back wall panels with glowing strips.
    box(group, 12, 6.4, 0.4, wall, 0, 3.2, -9.0);
    box(group, 12, 1.0, 0.12, wallDark, 0, 0.5, -8.76);
    box(group, 3.0, 0.12, 0.08, cyan, -1.8, 4.4, -8.74);
    box(group, 3.0, 0.12, 0.08, cyan, 1.8, 4.4, -8.74);
    box(group, 0.14, 2.2, 0.08, pink, -3.4, 2.6, -8.74);
    box(group, 0.14, 2.2, 0.08, pink, 3.4, 2.6, -8.74);
    addSign(group, "TOYBOX LAB", "#102a55", "#7ff4ff", 3.0, 0.9, 0, 5.55, -8.72);
    // Central pedestal with a glowing button.
    const pedestal = lambert(0x1b3566);
    const plate = lambert(0x2a4f8c);
    box(group, 1.0, 0.9, 1.0, pedestal, 1.65, 0.45, -2.6);
    box(group, 1.16, 0.12, 1.16, plate, 1.65, 0.96, -2.6);
    cylinder(group, 0.42, 0.46, 0.1, cyan, 1.65, 1.07, -2.6, 18);
    cylinder(group, 0.38, 0.42, 0.14, lambert(0x14264a), 1.65, 1.14, -2.6, 18);
    const dome = sphere(group, 0.32, lambert(0xff3b4e, { emissive: 0xff3b4e, emissiveIntensity: 0.45 }), 1.65, 1.32, -2.6, 16, 10);
    dome.scale.set(1, 0.72, 1);
    sphere(group, 0.1, basic(0xffb3bd), 1.53, 1.46, -2.48, 8, 6);
    // Side consoles.
    [-1, 1].forEach(function (side) {
      box(group, 1.2, 1.05, 3.2, wallDark, side * 3.5, 0.52, -3.2);
      box(group, 1.0, 0.08, 2.8, basic(side < 0 ? 0x2ad9ff : 0xff5ad8), side * 3.5, 1.09, -3.2);
      box(group, 1.3, 0.16, 3.4, plate, side * 3.5, 0.08, -3.2);
    });
    // Glowing pad under the hero.
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.26, 40), basic(0x53eaff, { transparent: true, opacity: 0.65, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.03, 0);
    group.add(ring);
    // Floating crates and data books.
    const crateColors = [0x9a6bff, 0x2ad9ff, 0xff8a3c, 0x3ecf7a, 0xff5ad8];
    const crates = [
      { x: -2.5, y: 3.3, z: -3.6, s: 0.62 },
      { x: 2.5, y: 4.1, z: -4.6, s: 0.52 },
      { x: -1.4, y: 4.5, z: -5.6, s: 0.46 },
      { x: 0.7, y: 2.9, z: -6.2, s: 0.56 },
      { x: 2.8, y: 2.3, z: -1.6, s: 0.4 },
    ];
    crates.forEach(function (c, i) {
      const m = box(group, c.s, c.s, c.s, lambert(crateColors[i % crateColors.length]), c.x, c.y, c.z, 0.3 * i, 0.5 * i, 0.2 * i);
      box(m, c.s * 1.04, c.s * 0.16, c.s * 1.04, basic(crateColors[(i + 2) % crateColors.length]), 0, c.s * 0.3, 0);
      addFloater(group, m, c.y, 0.2 + (i % 3) * 0.06, 0.9 + i * 0.13, i * 1.3, 0.3);
    });
    // Overhead hanging lamp.
    cylinder(group, 0.05, 0.05, 1.4, lambert(0x0c1a34), 0, 5.8, -2.0, 8);
    cylinder(group, 0.14, 0.62, 0.42, lambert(0x25457a), 0, 4.98, -2.0, 16);
    sphere(group, 0.2, basic(0xc8fbff), 0, 4.72, -2.0, 12, 8);
    // Extra depth: server racks, wall pipes, a side workbench and floor grid strips.
    const rack = lambert(0x10264c);
    [-2.6, 2.6].forEach(function (x) {
      box(group, 1.4, 2.3, 0.8, rack, x, 1.15, -7.9);
      for (let i = 0; i < 4; i += 1) {
        box(group, 0.16, 0.08, 0.05, basic(i % 2 === 0 ? 0x3df5ff : 0xff5ad8), x - 0.45 + i * 0.3, 1.9 - (i % 2) * 0.3, -7.72);
      }
    });
    cylinder(group, 0.08, 0.08, 6.6, lambert(0x1b3566), 0, 4.9, -8.3, 10, 0, 0, Math.PI / 2);
    box(group, 2.0, 0.16, 1.1, plate, -2.5, 0.9, -4.9);
    [-3.3, -1.7].forEach(function (x) {
      box(group, 0.18, 0.86, 0.18, pedestal, x, 0.43, -4.9);
    });
    box(group, 0.5, 0.3, 0.4, lambert(0x9a6bff), -2.8, 1.13, -4.9, 0, 0.2, 0);
    box(group, 0.4, 0.24, 0.34, lambert(0x2ad9ff), -2.2, 1.1, -4.9, 0, -0.15, 0);
    for (let i = 0; i < 5; i += 1) {
      box(group, 7.2, 0.02, 0.08, basic(0x1e5a8a), 0, 0.02, 0.8 - i * 1.8);
    }
    addLights(group, {
      hemiSky: 0x8fdcff,
      hemiGround: 0x152448,
      hemiIntensity: 1.0,
      sunColor: 0xcdefff,
      sunIntensity: 1.35,
      sunPos: [4, 9, 6],
      fillColor: 0xff7be0,
      fillIntensity: 0.45,
    });
  }

  /* ---------- wooden-bridge ---------- */

  function buildWoodenBridge(group) {
    // Water far below the bridge deck.
    const water = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), lambert(0x3b8fd6));
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -1.5, -18);
    group.add(water);
    // Deck.
    addGround(group, "wooden-bridge", 4.4, 36, 0, -11, 0.0, 3, 22, 0xffffff);
    const beam = lambert(0x5c3a1e);
    const plankDark = lambert(0x7c4c28);
    box(group, 4.5, 0.42, 36, beam, 0, -0.26, -11);
    box(group, 0.2, 0.42, 36, plankDark, -2.24, -0.2, -11);
    box(group, 0.2, 0.42, 36, plankDark, 2.24, -0.2, -11);
    // Railing posts and rails.
    const postMat = lambert(0x9c6236);
    const railMat = lambert(0x74461f);
    const posts = [];
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 12; i += 1) {
        posts.push({ x: side * 2.12, y: 0.52, z: 4.0 - i * 2.4, sy: 1 });
      }
      box(group, 0.14, 0.14, 27, railMat, side * 2.12, 1.06, -9.2);
      box(group, 0.12, 0.12, 27, railMat, side * 2.12, 0.58, -9.2);
      box(group, 0.2, 0.2, 0.2, lambert(0x5c3a1e), side * 2.12, 1.16, 4.0);
      box(group, 0.2, 0.2, 0.2, lambert(0x5c3a1e), side * 2.12, 1.16, -22.4);
    }
    addInstances(group, new THREE.BoxGeometry(0.16, 1.08, 0.16), postMat, posts);
    // Distant blocky town.
    const townColors = [0xe58f7a, 0xf0c36a, 0x7fb5e6, 0xb58fe0, 0x6fcf9a, 0xff9fb5, 0x8ed4d8, 0xf2a25e, 0xa7b8f0];
    const town = [];
    const townSpots = [
      [-7.2, 6.4, -17], [-4.4, 9.0, -21], [-1.6, 5.2, -19], [1.2, 8.2, -22],
      [4.0, 6.8, -18], [6.8, 10.0, -21], [-9.2, 4.6, -20], [9.0, 5.4, -19],
      [2.6, 4.2, -15], [-2.8, 4.0, -14],
    ];
    townSpots.forEach(function (spot, i) {
      town.push({ x: spot[0], y: spot[1] / 2, z: spot[2], sx: 1.9, sy: spot[1], sz: 1.9, color: townColors[i % townColors.length] });
    });
    addInstances(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), town);
    // A few windows on the nearest houses.
    const windowGlow = basic(0xfff0b0);
    [[-2.8, 2.2, -13.0], [-2.8, 2.9, -13.0], [2.6, 2.4, -14.0], [-4.4, 5.2, -20.0], [4.0, 4.0, -17.0]].forEach(function (w) {
      box(group, 0.42, 0.5, 0.08, windowGlow, w[0], w[1], w[2]);
    });
    // Floating clouds.
    const cloud = basic(0xffffff, { transparent: true, opacity: 0.9 });
    [
      { x: -5.5, y: 8.8, z: -24, w: 4.4 },
      { x: 4.6, y: 9.8, z: -26, w: 5.0 },
      { x: -0.4, y: 11.2, z: -28, w: 3.6 },
    ].forEach(function (c, i) {
      const m = box(group, c.w, 0.8, 1.1, cloud, c.x, c.y, c.z);
      box(group, c.w * 0.6, 0.6, 1.0, cloud, c.x + c.w * 0.2, c.y + 0.5, c.z);
      addFloater(group, m, c.y, 0.2, 0.3 + i * 0.05, i * 1.9, 0);
    });
    // Extra depth: bridge pylons, lantern posts, corner towers and rolling hills.
    const pylon = lambert(0x6a4324);
    [[-2.4, 1], [2.4, 1], [-2.4, -8], [2.4, -8], [-2.4, -16], [2.4, -16]].forEach(function (p) {
      box(group, 0.42, 3.6, 0.42, pylon, p[0], -2.1, p[1]);
    });
    for (let i = 0; i < 4; i += 1) {
      const z = 2.2 - i * 7.2;
      [-2.28, 2.28].forEach(function (x) {
        cylinder(group, 0.06, 0.08, 1.5, postMat, x, 1.82, z, 8);
        sphere(group, 0.16, basic(0xffe58a), x, 2.62, z, 10, 8);
      });
    }
    // Corner towers sit far down the bridge so side cameras never see a post in front of the hero.
    [[-3.1, -10.5], [3.1, -10.5], [-3.1, -18.5], [3.1, -18.5]].forEach(function (c) {
      box(group, 0.7, 2.6, 0.7, postMat, c[0], 1.3, c[1]);
      box(group, 0.9, 0.24, 0.9, plankDark, c[0], 2.72, c[1]);
    });
    sphere(group, 9.0, lambert(0x4f9a63), -18, -3.2, -34, 16, 10);
    sphere(group, 11.0, lambert(0x5fb072), 17, -4.0, -38, 16, 10);
    sphere(group, 7.5, lambert(0x5fb072), 2, -3.6, -40, 16, 10);
    addLights(group, {
      hemiSky: 0xd8f1ff,
      hemiGround: 0x8a5a3a,
      hemiIntensity: 1.05,
      sunColor: 0xfff3d6,
      sunIntensity: 1.55,
      sunPos: [6, 10, 7],
      fillColor: 0x8fc9ff,
      fillIntensity: 0.45,
    });
  }

  /* ---------- library-hall ---------- */

  function buildLibrary(group) {
    addGround(group, "library-hall", 100, 100, 0, -18, 0, 10, 14, 0xffffff);
    const woodDark = lambert(0x4e2f1b);
    const woodMid = lambert(0x7a4a2c);
    const woodWarm = lambert(0x996036);
    const bookMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const bookColors = [0xd94f4f, 0xe8a33d, 0x4f8fd9, 0x57b86a, 0xb06bd9, 0xe07a9a, 0x3fb8b0, 0xf0d07a, 0x8a5a3a];
    [-1, 1].forEach(function (side) {
      box(group, 0.3, 5.6, 10.4, woodDark, side * 2.9, 2.8, -4.6);
      const books = [];
      for (let level = 0; level < 6; level += 1) {
        const shelfY = 0.5 + level * 0.88;
        box(group, 0.9, 0.14, 10.2, woodMid, side * 2.5, shelfY, -4.6);
        box(group, 0.06, 0.14, 10.22, woodWarm, side * 2.03, shelfY - 0.02, -4.6);
        for (let slot = 0; slot < 34; slot += 1) {
          if ((slot + level * 3) % 11 === 7) continue;
          const z = 0.32 - slot * 0.3;
          const height = 0.5 + ((slot * 3 + level * 5 + (side > 0 ? 2 : 0)) % 4) * 0.045;
          books.push({
            x: side * 2.28,
            y: shelfY + 0.07 + height / 2,
            z: z,
            sx: 0.34,
            sy: height,
            sz: 0.2,
            color: bookColors[(slot * 5 + level * 3 + (side > 0 ? 4 : 0)) % bookColors.length],
          });
        }
      }
      addInstances(group, new THREE.BoxGeometry(1, 1, 1), bookMat, books);
      // End panels and cornice.
      [0.62, -4.6, -9.82].forEach(function (z) {
        box(group, 1.0, 5.7, 0.22, woodDark, side * 2.5, 2.85, z);
      });
      box(group, 1.1, 0.28, 10.8, woodWarm, side * 2.5, 5.7, -4.6);
    });
    // Back wall with a glowing arched window.
    box(group, 14, 7.0, 0.4, lambert(0x35201a), 0, 3.5, -10.8);
    const window = box(group, 2.4, 3.2, 0.1, basic(0xffe2a8), 0, 3.9, -10.56);
    window.name = "libraryWindow";
    box(group, 2.9, 0.28, 0.18, woodDark, 0, 5.62, -10.5);
    box(group, 2.9, 0.28, 0.18, woodDark, 0, 2.2, -10.5);
    box(group, 0.22, 0.3, 0.18, woodDark, -1.35, 3.9, -10.5);
    box(group, 0.22, 0.3, 0.18, woodDark, 1.35, 3.9, -10.5);
    box(group, 0.12, 3.2, 0.16, woodDark, 0, 3.9, -10.48);
    box(group, 2.4, 0.12, 0.16, woodDark, 0, 3.9, -10.48);
    // Reading table with books and a lamp.
    const table = new THREE.Group();
    box(table, 2.2, 0.14, 1.0, woodWarm, 0, 0.95, 0);
    [[-0.95, -0.38], [0.95, -0.38], [-0.95, 0.38], [0.95, 0.38]].forEach(function (leg) {
      box(table, 0.14, 0.9, 0.14, woodDark, leg[0], 0.45, leg[1]);
    });
    box(table, 0.62, 0.12, 0.44, lambert(0xd94f4f), -0.42, 1.08, 0.05, 0, 0.2, 0);
    box(table, 0.56, 0.1, 0.4, lambert(0x4f8fd9), -0.42, 1.19, 0.08, 0, -0.1, 0);
    box(table, 0.5, 0.09, 0.38, lambert(0xe8a33d), -0.44, 1.29, 0.06, 0, 0.12, 0);
    cylinder(table, 0.05, 0.07, 0.42, woodDark, 0.62, 1.23, -0.06, 8);
    cylinder(table, 0.28, 0.12, 0.24, basic(0xffd58a, { transparent: true, opacity: 0.85 }), 0.62, 1.55, -0.06, 14, 0, 0, 0);
    table.position.set(0, 0, -6.6);
    group.add(table);
    // Warm slanted light beams.
    const beamMat = basic(0xffd27a, { transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    [
      { x: 0.8, rz: 0.42, z: -6.2, rot: 0.14 },
      { x: -0.5, rz: 0.36, z: -6.8, rot: 0.1 },
    ].forEach(function (b) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 7.5), beamMat);
      beam.position.set(b.x, 4.5, b.z);
      beam.rotation.set(-0.28, 0.12, b.rz);
      group.add(beam);
    });
    // Extra depth: balcony rail, wall columns, side reading lamps and book stacks.
    [-2.95, 2.95].forEach(function (x) {
      box(group, 0.5, 6.4, 0.5, woodDark, x, 3.2, -10.4);
      box(group, 0.66, 0.22, 0.66, woodWarm, x, 6.3, -10.4);
    });
    box(group, 9.2, 0.22, 0.5, woodWarm, 0, 5.05, -9.6);
    for (let i = 0; i < 11; i += 1) {
      box(group, 0.09, 0.55, 0.09, woodDark, -4.2 + i * 0.84, 5.45, -9.6);
    }
    box(group, 9.2, 0.12, 0.16, woodDark, 0, 5.75, -9.6);
    [-1, 1].forEach(function (side) {
      const lx = side * 2.9;
      cylinder(group, 0.05, 0.07, 0.5, woodDark, lx, 1.55, -2.2, 8);
      cylinder(group, 0.24, 0.1, 0.2, basic(0xffd58a, { transparent: true, opacity: 0.85 }), lx, 1.88, -2.2, 12);
      box(group, 0.7, 0.16, 0.5, lambert(bookColors[(side + 3 + bookColors.length) % bookColors.length]), side * 4.2, 0.08, -6.2, 0, side * 0.3, 0);
      box(group, 0.62, 0.14, 0.44, lambert(bookColors[(side + 5 + bookColors.length) % bookColors.length]), side * 4.2, 0.23, -6.2, 0, side * 0.5, 0);
      box(group, 0.54, 0.12, 0.4, lambert(bookColors[(side + 7 + bookColors.length) % bookColors.length]), side * 4.2, 0.36, -6.2, 0, side * 0.7, 0);
    });
    [-2.4, 2.4].forEach(function (x, i) {
      box(group, 1.2, 1.6, 0.1, woodDark, x, 4.2, -10.55);
      box(group, 0.95, 1.3, 0.06, basic(i === 0 ? 0xd9b78a : 0xb5c8b0), x, 4.2, -10.48);
    });
    addLights(group, {
      hemiSky: 0xffe0b0,
      hemiGround: 0x3a2216,
      hemiIntensity: 0.95,
      sunColor: 0xffd08a,
      sunIntensity: 1.7,
      sunPos: [-6, 9, 5],
      fillColor: 0xff9f6b,
      fillIntensity: 0.35,
    });
  }

  /* ---------- ice-cream-street ---------- */

  function buildIceCreamStreet(group) {
    addGround(group, "ice-cream-street", 100, 100, 0, -18, 0, 14, 14, 0xffffff);
    // Pastel storefront on the right.
    const facade = lambert(0xffd1e8);
    const trim = lambert(0xff8fb8);
    const cream = lambert(0xfff6fb);
    box(group, 3.8, 4.8, 0.7, facade, 2.7, 2.4, -6.8);
    box(group, 4.0, 0.3, 0.9, trim, 2.7, 4.85, -6.8);
    box(group, 2.0, 1.7, 0.12, basic(0xbfe9ff), 2.5, 2.0, -6.4);
    box(group, 0.14, 1.8, 0.2, cream, 2.5, 2.0, -6.36);
    box(group, 2.0, 0.14, 0.2, cream, 2.5, 2.7, -6.36);
    box(group, 2.4, 0.9, 0.75, cream, 2.2, 0.45, -6.1);
    box(group, 2.5, 0.14, 0.88, trim, 2.2, 0.95, -6.1);
    // Striped awning sloping toward the camera.
    for (let i = 0; i < 6; i += 1) {
      const stripe = box(group, 0.46, 0.1, 1.5, lambert(i % 2 === 0 ? 0xff7fb0 : 0xffffff), 0.95 + i * 0.46, 3.55, -5.75, 0.3, 0, 0);
      stripe.name = "awning-" + i;
    }
    box(group, 2.9, 0.26, 0.14, trim, 2.1, 4.12, -6.42);
    addSign(group, "ICE CREAM", "#ff6fa8", "#ffffff", 2.3, 0.72, 2.3, 4.95, -6.35);
    // Streetlamp on the left.
    const pole = lambert(0x3a4660);
    cylinder(group, 0.07, 0.1, 3.9, pole, -2.35, 1.95, -2.9, 10);
    box(group, 0.6, 0.1, 0.1, pole, -2.08, 3.86, -2.9);
    sphere(group, 0.25, basic(0xfff3b0), -1.78, 3.74, -2.9, 12, 8);
    cylinder(group, 0.16, 0.24, 0.14, pole, -1.78, 3.96, -2.9, 10);
    // Picnic table on the left.
    const table = new THREE.Group();
    const pinkWood = lambert(0xff9cc4);
    const whiteWood = lambert(0xfff4fa);
    box(table, 1.9, 0.12, 0.9, pinkWood, 0, 0.86, 0);
    box(table, 1.9, 0.1, 0.34, whiteWood, 0, 0.48, 0.62);
    box(table, 1.9, 0.1, 0.34, whiteWood, 0, 0.48, -0.62);
    [[-0.7, -0.32], [0.7, -0.32], [-0.7, 0.32], [0.7, 0.32]].forEach(function (leg) {
      box(table, 0.12, 0.86, 0.12, whiteWood, leg[0], 0.43, leg[1]);
    });
    sphere(table, 0.16, lambert(0xfff0c2), 0.3, 0.99, 0.05, 10, 8);
    sphere(table, 0.13, lambert(0x8fe3c0), 0.3, 1.18, 0.05, 10, 8);
    table.position.set(-2.55, 0, -5.0);
    table.rotation.y = -0.4;
    group.add(table);
    // Distant pastel buildings and bushes.
    box(group, 2.6, 5.4, 0.8, lambert(0xc5e8ff), -4.3, 2.7, -9.6);
    box(group, 2.8, 0.3, 0.95, lambert(0x8fc7ff), -4.3, 5.45, -9.6);
    box(group, 1.2, 1.4, 0.12, basic(0xfff0b0), -4.3, 2.2, -9.14);
    const bush = lambert(0x5ecf8a);
    box(group, 1.0, 0.7, 0.8, bush, -3.1, 0.35, -7.6);
    box(group, 0.8, 0.9, 0.7, lambert(0x74dd9c), -3.0, 0.9, -7.7);
    box(group, 0.9, 0.62, 0.8, bush, 0.3, 0.31, -8.3);
    // Clouds.
    const cloud = basic(0xffffff, { transparent: true, opacity: 0.9 });
    [
      { x: -3.8, y: 7.4, z: -17, w: 3.4 },
      { x: 3.2, y: 8.4, z: -19, w: 3.8 },
    ].forEach(function (c, i) {
      const m = box(group, c.w, 0.66, 1.0, cloud, c.x, c.y, c.z);
      box(group, c.w * 0.6, 0.5, 0.9, cloud, c.x + c.w * 0.2, c.y + 0.42, c.z);
      addFloater(group, m, c.y, 0.16, 0.32 + i * 0.05, i * 1.8, 0);
    });
    // Extra depth: curb, bollards, string lights, more storefronts and a street tree.
    const curbMat = lambert(0xe9d9e6);
    box(group, 26, 0.16, 1.0, curbMat, 0, 0.08, -9.4);
    [-1.9, 1.9].forEach(function (x) {
      box(group, 0.5, 0.5, 0.5, curbMat, x, 0.25, -10.4);
    });
    [-3.4, 0.4, 3.8].forEach(function (x) {
      cylinder(group, 0.1, 0.12, 0.72, lambert(0x3a4660), x, 0.36, -8.9, 10);
      sphere(group, 0.15, lambert(0xff8fb8), x, 0.8, -8.9, 10, 8);
    });
    [-5.6, 5.4].forEach(function (x) {
      cylinder(group, 0.07, 0.09, 3.4, pole, x, 1.7, -7.4, 8);
    });
    for (let i = 0; i < 7; i += 1) {
      const u = i / 6;
      const lx = -5.6 + u * 11.0;
      const ly = 3.3 - Math.sin(u * Math.PI) * 0.7;
      sphere(group, 0.13, basic(i % 2 === 0 ? 0xfff0b0 : 0xffb3d1), lx, ly, -7.4, 8, 6);
    }
    box(group, 3.0, 4.2, 0.8, lambert(0xffe2b8), -5.0, 2.1, -11.2);
    box(group, 3.2, 0.28, 0.95, lambert(0xffb86b), -5.0, 4.3, -11.2);
    box(group, 1.6, 1.5, 0.1, basic(0xbff0ff), -5.0, 2.0, -10.74);
    box(group, 3.4, 5.0, 0.8, lambert(0xd6d0ff), 0.4, 2.5, -12.6);
    box(group, 3.6, 0.3, 0.95, lambert(0xa79bff), 0.4, 5.1, -12.6);
    cylinder(group, 0.16, 0.2, 1.5, lambert(0x8a5a3a), -4.2, 0.75, -2.4, 10);
    sphere(group, 0.95, lambert(0x7fd69a), -4.2, 2.25, -2.4, 12, 9);
    sphere(group, 0.7, lambert(0x95e6ad), -3.85, 2.85, -2.35, 12, 9);
    addLights(group, {
      hemiSky: 0xdff4ff,
      hemiGround: 0xffd0e2,
      hemiIntensity: 1.1,
      sunColor: 0xfff4dc,
      sunIntensity: 1.5,
      sunPos: [5, 10, 7],
      fillColor: 0xffb8d8,
      fillIntensity: 0.42,
    });
  }

  /* ---------- rooftop-sky ---------- */

  function buildRooftopSky(group) {
    // Rooftop slab.
    addGround(group, "rooftop-sky", 16, 30, 0, -5, 0.0, 7, 13, 0xffffff);
    const slab = lambert(0x1b2440);
    box(group, 16, 0.8, 30, slab, 0, -0.42, -5);
    const parapet = lambert(0x2f3d62);
    box(group, 0.5, 0.8, 30, parapet, -7.7, 0.4, -5);
    box(group, 0.5, 0.8, 30, parapet, 7.7, 0.4, -5);
    box(group, 16, 0.8, 0.5, parapet, 0, 0.4, -19.8);
    // AC units and vents.
    box(group, 1.5, 1.1, 1.2, lambert(0x4a5a82), -4.6, 0.55, -6.6);
    box(group, 1.7, 0.16, 1.4, lambert(0x2a3554), -4.6, 1.16, -6.6);
    cylinder(group, 0.34, 0.34, 0.14, lambert(0x1d2742), -4.6, 1.28, -6.6, 14, 0, 0, 0);
    box(group, 1.2, 1.5, 1.2, lambert(0x46557c), 4.9, 0.75, -8.2);
    cylinder(group, 0.24, 0.3, 0.9, lambert(0x6d7fa8), 4.9, 1.95, -8.2, 10);
    // Distant skyline.
    const cityColors = [0x2b3f78, 0x3a2f6e, 0x254a7a, 0x4a3560, 0x1e3466, 0x3d4c86, 0x523a74];
    const city = [];
    const spots = [
      [-10, 7, -25], [-6.5, 11, -28], [-3, 6, -26], [0.5, 9, -29], [4, 7.5, -26],
      [7.5, 12, -28], [11, 8, -25], [-8, 5, -22], [8.4, 5.5, -22], [2.2, 5, -23],
    ];
    spots.forEach(function (s, i) {
      city.push({ x: s[0], y: s[1] / 2, z: s[2], sx: 2.2, sy: s[1], sz: 2.2, color: cityColors[i % cityColors.length] });
    });
    addInstances(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), city);
    // Window dots on the skyline.
    const win = basic(0xffd98a);
    [[-3.0, 3.5, -24.9], [-3.0, 4.3, -24.9], [0.5, 5.2, -27.9], [0.5, 6.2, -27.9], [4.0, 4.1, -24.9], [7.5, 6.4, -27.9], [-6.5, 6.2, -27.9]].forEach(function (p) {
      box(group, 0.34, 0.42, 0.08, win, p[0], p[1], p[2]);
    });
    // Floating obby platforms.
    const obby = [
      { x: 2.9, y: 2.0, z: -4.6, w: 1.7, color: 0xff6b9d, glow: 0xffb3d1 },
      { x: -2.9, y: 3.0, z: -5.8, w: 1.5, color: 0x3ddcff, glow: 0xb8f6ff },
      { x: 1.5, y: 4.2, z: -7.8, w: 1.35, color: 0xffd23f, glow: 0xfff0b0 },
      { x: -1.6, y: 5.0, z: -9.0, w: 1.25, color: 0x5ee089, glow: 0xc2ffd6 },
      { x: 3.4, y: 5.6, z: -10.2, w: 1.5, color: 0xb07bff, glow: 0xe3ccff },
      { x: 0.1, y: 2.5, z: -9.4, w: 1.4, color: 0xff8a3c, glow: 0xffd0a8 },
    ];
    obby.forEach(function (b, i) {
      const platform = new THREE.Group();
      box(platform, b.w, 0.28, b.w, lambert(b.color), 0, 0, 0);
      box(platform, b.w * 0.86, 0.05, b.w * 0.86, basic(b.glow), 0, 0.17, 0);
      platform.position.set(b.x, b.y, b.z);
      platform.rotation.y = i * 0.22;
      group.add(platform);
      addFloater(group, platform, b.y, 0.14 + (i % 3) * 0.04, 1.0 + i * 0.12, i * 1.1, 0.18);
    });
    // Glowing rooftop sign.
    const signGroup = new THREE.Group();
    addSign(signGroup, "OBBY", "#ff4f8b", "#ffffff", 3.6, 1.2, 0, 0, 0);
    cylinder(signGroup, 0.06, 0.06, 1.7, lambert(0x1d2742), -1.3, -1.35, 0, 8);
    cylinder(signGroup, 0.06, 0.06, 1.7, lambert(0x1d2742), 1.3, -1.35, 0, 8);
    box(signGroup, 0.5, 0.5, 0.14, basic(0xffe066), -2.15, 0.25, 0);
    box(signGroup, 0.36, 0.36, 0.14, basic(0x4dfff3), 2.15, 0.12, 0);
    signGroup.position.set(0, 4.9, -13.0);
    group.add(signGroup);
    addFloater(group, signGroup, 4.9, 0.08, 0.8, 0.4, 0);
    // Low golden sun disc.
    sphere(group, 2.0, basic(0xfff0b0), 5.5, 9.2, -30, 20, 14);
    // Extra depth: water tower, antenna mast, roof hatch, vents and more skyline towers.
    cylinder(group, 0.9, 1.0, 1.8, lambert(0x5a4a3e), -6.2, 2.9, -15.0, 12);
    cylinder(group, 1.0, 1.05, 0.2, lambert(0x3f342c), -6.2, 3.85, -15.0, 12);
    [[-6.8, -14.4], [-5.6, -14.4], [-6.8, -15.6], [-5.6, -15.6]].forEach(function (p) {
      cylinder(group, 0.08, 0.1, 2.2, lambert(0x2a2220), p[0], 1.1, p[1], 8);
    });
    cylinder(group, 0.05, 0.07, 5.6, lambert(0x2f3d62), 6.0, 2.8, -12.5, 8);
    box(group, 0.9, 0.08, 0.08, lambert(0x2f3d62), 6.0, 5.0, -12.5);
    box(group, 0.9, 0.08, 0.08, lambert(0x2f3d62), 6.0, 4.4, -12.5);
    sphere(group, 0.14, basic(0xff5a5a), 6.0, 5.64, -12.5, 8, 6);
    box(group, 1.3, 0.2, 1.3, lambert(0x3d4c74), 3.0, 0.1, -3.4);
    box(group, 1.1, 0.12, 1.1, lambert(0x24304e), 3.0, 0.22, -3.4);
    cylinder(group, 0.3, 0.34, 0.36, lambert(0x6d7fa8), -2.6, 0.18, -10.2, 12);
    cylinder(group, 0.24, 0.28, 0.3, lambert(0x6d7fa8), 2.3, 0.15, -11.6, 12);
    const extraTowers = [];
    const extraSpots = [[-14, 11, -34], [-4, 13, -36], [6, 10.5, -35], [14, 14, -36], [-1.5, 8, -33], [10, 7.5, -32]];
    const extraColors = [0x26386e, 0x34306a, 0x2c4c80, 0x3a2f60, 0x22407a, 0x46508c];
    extraSpots.forEach(function (s, i) {
      extraTowers.push({ x: s[0], y: s[1] / 2, z: s[2], sx: 2.8, sy: s[1], sz: 2.8, color: extraColors[i % extraColors.length] });
    });
    addInstances(group, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), extraTowers);
    [[-3.6, 4.4, -10.6, 1.2, 0x3ddcff], [3.9, 3.4, -12.0, 1.15, 0xff6b9d], [0.6, 6.2, -12.4, 1.1, 0xffd23f]].forEach(function (b, i) {
      const platform = new THREE.Group();
      box(platform, b[3], 0.24, b[3], lambert(b[4]), 0, 0, 0);
      box(platform, b[3] * 0.86, 0.05, b[3] * 0.86, basic(0xffffff, { transparent: true, opacity: 0.35 }), 0, 0.15, 0);
      platform.position.set(b[0], b[1], b[2]);
      platform.rotation.y = i * 0.3;
      group.add(platform);
      addFloater(group, platform, b[1], 0.12, 0.9 + i * 0.1, i * 1.5 + 0.4, 0.15);
    });
    addLights(group, {
      hemiSky: 0x9fe8ff,
      hemiGround: 0xffb066,
      hemiIntensity: 1.0,
      sunColor: 0xffd08a,
      sunIntensity: 1.7,
      sunPos: [6, 9, 8],
      fillColor: 0x7fe4ff,
      fillIntensity: 0.5,
    });
  }

  const BUILDERS = {
    "plaza-day": buildPlaza,
    "supermarket-aisle": buildSupermarket,
    "science-lab": buildScienceLab,
    "wooden-bridge": buildWoodenBridge,
    "library-hall": buildLibrary,
    "ice-cream-street": buildIceCreamStreet,
    "rooftop-sky": buildRooftopSky,
  };

  function buildEnvironment(theme) {
    const key = BUILDERS[theme] ? theme : "plaza-day";
    const group = new THREE.Group();
    group.name = "env-" + key;
    group.userData.floaters = [];
    BUILDERS[key](group);
    const fogColors = {
      "plaza-day": { color: 0xffdcec, near: 26, far: 85 },
      "supermarket-aisle": { color: 0xd6e6f2, near: 24, far: 70 },
      "science-lab": { color: 0x0b1c3c, near: 22, far: 75 },
      "wooden-bridge": { color: 0xc6e7ff, near: 30, far: 100 },
      "library-hall": { color: 0x40261a, near: 20, far: 68 },
      "ice-cream-street": { color: 0xe3f2ff, near: 26, far: 85 },
      "rooftop-sky": { color: 0xffb26e, near: 26, far: 95 },
    };
    const fogSpec = fogColors[key] || fogColors["plaza-day"];
    return {
      theme: key,
      group: group,
      background: window.ToyboxTextures.makeSkyTexture(key),
      fog: new THREE.Fog(fogSpec.color, fogSpec.near, fogSpec.far),
      floaters: group.userData.floaters,
    };
  }

  window.ToyboxEnvironments = {
    THEMES: Object.keys(BUILDERS),
    buildEnvironment: buildEnvironment,
  };
})();
