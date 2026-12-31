/* Articulated blocky toy character rig and prop builders.
   Every pose is a pure function of localTime and beatDuration so any seek gives the same frame. */
(function () {
  "use strict";

  const PALETTES = {
    "pastel-day": {
      shirt: 0xff5d8f,
      pants: 0x30439c,
      hair: 0x3a2757,
      skin: 0xf4b58e,
      accent: 0xffd23f,
      shoe: 0xffffff,
      dark: 0x1c1327,
    },
    "neon-lab": {
      shirt: 0x2e7cf6,
      pants: 0x141a44,
      hair: 0x1c1148,
      skin: 0xf4b58e,
      accent: 0x3df5ff,
      shoe: 0xe8fbff,
      dark: 0x101733,
    },
    "golden-hour": {
      shirt: 0xff8a4c,
      pants: 0x3a2a6b,
      hair: 0x341b2b,
      skin: 0xf4b58e,
      accent: 0xffe066,
      shoe: 0xfff4e0,
      dark: 0x2a1525,
    },
    "supermarket-pop": {
      shirt: 0xff4d6d,
      pants: 0x1c3c8c,
      hair: 0x2a2140,
      skin: 0xf4b58e,
      accent: 0xffd23f,
      shoe: 0xffffff,
      dark: 0x1b2148,
    },
    "library-warm": {
      shirt: 0xc46a3f,
      pants: 0x2c2a4a,
      hair: 0x2b1a20,
      skin: 0xf4b58e,
      accent: 0xffb86b,
      shoe: 0xf5e6cf,
      dark: 0x2a1810,
    },
    "sky-arcade": {
      shirt: 0xff6bd6,
      pants: 0x18205e,
      hair: 0x1e1840,
      skin: 0xf4b58e,
      accent: 0x4dfff3,
      shoe: 0xffffff,
      dark: 0x121737,
    },
  };

  const DEFAULT_PALETTE = "pastel-day";

  function getPalette(name) {
    return PALETTES[name] || PALETTES[DEFAULT_PALETTE];
  }

  function lambert(color, extra) {
    return new THREE.MeshLambertMaterial(Object.assign({ color: color }, extra || {}));
  }

  function basic(color, extra) {
    return new THREE.MeshBasicMaterial(Object.assign({ color: color }, extra || {}));
  }

  function addBox(parent, w, h, d, material, x, y, z, rx, ry, rz) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    if (rx) mesh.rotation.x = rx;
    if (ry) mesh.rotation.y = ry;
    if (rz) mesh.rotation.z = rz;
    parent.add(mesh);
    return mesh;
  }

  function addCylinder(parent, rTop, rBottom, h, material, x, y, z, rx, ry, rz, segments) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments || 12), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    if (rx) mesh.rotation.x = rx;
    if (ry) mesh.rotation.y = ry;
    if (rz) mesh.rotation.z = rz;
    parent.add(mesh);
    return mesh;
  }

  function addSphere(parent, r, material, x, y, z, seg) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, seg || 12, seg || 10), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    parent.add(mesh);
    return mesh;
  }

  function buildCharacterRig(options) {
    const opts = options || {};
    const basePalette = getPalette(opts.palette);
    const palette = Object.assign({}, basePalette, {
      shirt: opts.shirtColor !== undefined ? opts.shirtColor : basePalette.shirt,
      pants: opts.pantsColor !== undefined ? opts.pantsColor : basePalette.pants,
      hair: opts.hairColor !== undefined ? opts.hairColor : basePalette.hair,
      skin: opts.skinColor !== undefined ? opts.skinColor : basePalette.skin,
      shoe: opts.shoeColor !== undefined ? opts.shoeColor : basePalette.shoe,
      accent: opts.accentColor !== undefined ? opts.accentColor : basePalette.accent,
    });
    const mSkin = lambert(palette.skin);
    const mShirt = lambert(palette.shirt);
    const mPants = lambert(palette.pants);
    const mHair = lambert(palette.hair);
    const mShoe = lambert(palette.shoe);
    const mAccent = lambert(palette.accent);
    const mDark = lambert(palette.dark);

    const root = new THREE.Group();
    root.name = "toybox-character";

    // Ground contact blob: fake soft shadow, cheaper than shadow maps on CPU WebGL.
    const shadowMat = basic(0x04061a, { transparent: true, opacity: 0.3, depthWrite: false });
    const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), shadowMat);
    shadowBlob.rotation.x = -Math.PI / 2;
    shadowBlob.position.y = 0.02;
    shadowBlob.scale.set(1, 0.62, 1);
    shadowBlob.renderOrder = 1;
    root.add(shadowBlob);

    const body = new THREE.Group();
    body.name = "body";
    root.add(body);

    // Legs: pivot at hip top, foot at bottom.
    const legGeo = new THREE.BoxGeometry(0.4, 0.92, 0.44);
    const footGeo = new THREE.BoxGeometry(0.46, 0.22, 0.62);
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.25, 1.12, 0);
    body.add(leftLegPivot);
    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.25, 1.12, 0);
    body.add(rightLegPivot);
    [leftLegPivot, rightLegPivot].forEach(function (pivot) {
      const leg = new THREE.Mesh(legGeo, mPants);
      leg.position.y = -0.46;
      pivot.add(leg);
      const foot = new THREE.Mesh(footGeo, mShoe);
      foot.position.set(0, -0.99, 0.08);
      pivot.add(foot);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.48), mDark);
      cuff.position.y = -0.86;
      pivot.add(cuff);
    });

    // Torso pivot at hips.
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 1.12, 0);
    body.add(torsoPivot);
    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.15, 0.6), mShirt);
    torsoMesh.position.y = 0.6;
    torsoPivot.add(torsoMesh);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.14, 0.62), mDark);
    belt.position.y = 0.1;
    torsoPivot.add(belt);
    const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(1.01, 0.2, 0.615), mAccent);
    chestStripe.position.y = 0.78;
    torsoPivot.add(chestStripe);
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.05), mAccent);
    emblem.position.set(0, 0.44, 0.31);
    emblem.rotation.z = Math.PI / 4;
    torsoPivot.add(emblem);

    // Head pivot at neck. Front face (+Z) gets the expression decal.
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.17, 0);
    torsoPivot.add(headPivot);
    const faceMaterial = new THREE.MeshBasicMaterial({
      map: opts.faceTexture || window.ToyboxTextures.makeFaceTexture(opts.expression || "smile"),
    });
    const sideSkin = lambert(palette.skin);
    const headMats = [sideSkin, sideSkin, sideSkin, sideSkin, faceMaterial, sideSkin];
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.92, 0.88), headMats);
    headMesh.position.y = 0.48;
    headPivot.add(headMesh);
    const hairTop = addBox(headPivot, 1.04, 0.2, 0.94, mHair, 0, 0.93, 0);
    const hairBack = addBox(headPivot, 1.04, 0.64, 0.2, mHair, 0, 0.58, -0.42);
    const fringe = addBox(headPivot, 0.98, 0.15, 0.1, mHair, 0, 0.85, 0.42);
    const earL = addBox(headPivot, 0.12, 0.24, 0.22, sideSkin, -0.53, 0.46, 0.02);
    const earR = addBox(headPivot, 0.12, 0.24, 0.22, sideSkin, 0.53, 0.46, 0.02);
    hairTop.name = "hairTop";
    hairBack.name = "hairBack";
    fringe.name = "fringe";
    earL.name = "earL";
    earR.name = "earR";

    // Arms: pivot at shoulder, sleeve + forearm + hand, right hand has a prop mount.
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.66, 1.05, 0);
    torsoPivot.add(leftArmPivot);
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.66, 1.05, 0);
    torsoPivot.add(rightArmPivot);
    [leftArmPivot, rightArmPivot].forEach(function (pivot) {
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.56, 0.36), mShirt);
      sleeve.position.y = -0.26;
      pivot.add(sleeve);
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.3), mSkin);
      forearm.position.y = -0.72;
      pivot.add(forearm);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.36), mSkin);
      hand.position.y = -1.0;
      pivot.add(hand);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.38), mAccent);
      cuff.position.y = -0.5;
      pivot.add(cuff);
    });
    const rightHandMount = new THREE.Group();
    rightHandMount.position.set(0, -1.02, 0.16);
    rightArmPivot.add(rightHandMount);

    const rig = {
      root: root,
      body: body,
      torsoPivot: torsoPivot,
      headPivot: headPivot,
      leftArmPivot: leftArmPivot,
      rightArmPivot: rightArmPivot,
      leftLegPivot: leftLegPivot,
      rightLegPivot: rightLegPivot,
      rightHandMount: rightHandMount,
      shadowBlob: shadowBlob,
      headMesh: headMesh,
      faceMaterial: faceMaterial,
      palette: palette,
      paletteName: opts.palette || DEFAULT_PALETTE,
      role: opts.role || "hero",
      currentExpression: opts.expression || "smile",
      activeAction: "idle-bob",
      baseHand: { y: -1.02, z: 0.16 },
      prop: null,
      boots: [],
    };

    rig.setFaceTexture = function (texture) {
      if (!texture) return;
      rig.faceMaterial.map = texture;
      rig.faceMaterial.needsUpdate = true;
    };
    rig.setExpression = function (expression) {
      const next = expression || "smile";
      if (rig.currentExpression === next && rig.faceMaterial.map) return;
      rig.currentExpression = next;
      rig.setFaceTexture(window.ToyboxTextures.makeFaceTexture(next));
    };

    return rig;
  }

  /* ---------- Multi-character role rigs ---------- */

  const ROLE_LOOKS = {
    rival: { shirt: 0xe0522d, pants: 0x23252f, hair: 0x241a1a, skin: 0xf0ad84, accent: 0xffb300, shoe: 0x2c2c36 },
    "npc-1": { shirt: 0x1f9e9e, pants: 0x8a9099, hair: 0x3b2a20, skin: 0xf2b48c, accent: 0x4dd6e8, shoe: 0xe8f4f4 },
    "npc-2": { shirt: 0x8a4fd0, pants: 0x6b4423, hair: 0xf0c94a, skin: 0xf6c09a, accent: 0xffd23f, shoe: 0xfff0c2 },
  };

  function createCharacterRig(options) {
    const opts = options || {};
    const role = opts.role || "hero";
    const look = ROLE_LOOKS[role] || {};
    return buildCharacterRig({
      palette: opts.palette,
      expression: opts.expression,
      faceTexture: opts.faceTexture,
      role: role,
      shirtColor: opts.shirtColor !== undefined ? opts.shirtColor : look.shirt,
      pantsColor: opts.pantsColor !== undefined ? opts.pantsColor : look.pants,
      hairColor: opts.hairColor !== undefined ? opts.hairColor : look.hair,
      skinColor: opts.skinColor !== undefined ? opts.skinColor : look.skin,
      accentColor: opts.accentColor !== undefined ? opts.accentColor : look.accent,
      shoeColor: opts.shoeColor !== undefined ? opts.shoeColor : look.shoe,
    });
  }

  /* ---------- Prop builders ---------- */

  function propMaterial(palette) {
    return {
      lambert: function (color, extra) {
        return lambert(color, extra);
      },
      basic: function (color, extra) {
        return basic(color, extra);
      },
      palette: palette,
    };
  }

  function buildHeldProp(propId, rig) {
    const p = rig.palette;
    const group = new THREE.Group();
    group.name = "prop-" + propId;
    const dark = lambert(p.dark);

    if (propId === "golden-broom") {
      addCylinder(group, 0.055, 0.055, 1.75, lambert(0x9a6226), 0, 0.55, 0, 0, 0, 0, 8);
      addCylinder(group, 0.075, 0.075, 0.16, lambert(0xffe066), 0, -0.28, 0, 0, 0, 0, 8);
      const head = addBox(group, 0.62, 0.34, 0.22, lambert(0xffd23f), 0, -0.5, 0, 0, 0, 0);
      addBox(group, 0.68, 0.1, 0.24, lambert(0xffb300), 0, -0.66, 0);
      addBox(group, 0.2, 0.3, 0.24, lambert(0xffe98a), -0.22, -0.52, 0);
      addBox(group, 0.2, 0.3, 0.24, lambert(0xffe98a), 0.22, -0.52, 0);
      head.name = "broomHead";
      group.position.set(0, 0.28, 0);
      group.rotation.set(-0.1, 0, -0.08);
    } else if (propId === "taco") {
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.56, 14, 1, false, 0, Math.PI),
        lambert(0xf7c948, { side: THREE.DoubleSide })
      );
      shell.rotation.z = Math.PI / 2;
      shell.rotation.y = Math.PI / 2;
      shell.position.y = 0.06;
      group.add(shell);
      addBox(group, 0.4, 0.12, 0.28, lambert(0x5fbf4a), 0, 0.16, 0.02);
      addBox(group, 0.36, 0.1, 0.24, lambert(0xe84a4a), 0.02, 0.24, -0.02, 0, 0, 0.1);
      addBox(group, 0.32, 0.08, 0.2, lambert(0xff8a3c), -0.02, 0.3, 0.02);
      group.scale.setScalar(1.05);
      group.position.set(0, 0.02, 0.34);
      group.rotation.set(0.15, 0, -0.2);
    } else if (propId === "ice-cream-tower") {
      addCylinder(group, 0.035, 0.2, 0.42, lambert(0xd6953f), 0, 0.16, 0, 0, 0, 0, 12);
      addBox(group, 0.4, 0.06, 0.4, lambert(0xb87a2e), 0, -0.06, 0);
      addSphere(group, 0.3, lambert(0xff8fb8), 0, 0.5, 0, 12);
      addSphere(group, 0.27, lambert(0x8fe3c0), 0.04, 0.86, 0.02, 12);
      addSphere(group, 0.23, lambert(0xfff0c2), -0.03, 1.16, 0.01, 12);
      addSphere(group, 0.095, lambert(0xe84a4a), 0.0, 1.39, 0.02, 10);
      group.position.set(0, 0.02, 0.32);
      group.rotation.set(0, 0, 0.1);
    } else if (propId === "receipt") {
      const paper = new THREE.MeshBasicMaterial({ map: window.ToyboxTextures.makeReceiptTexture() });
      const side = lambert(0xfffdf4);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.36, 0.03), [side, side, side, side, paper, side]);
      strip.position.set(0, -0.5, 0);
      group.add(strip);
      addBox(group, 0.44, 0.08, 0.1, dark, 0, 0.2, 0);
      group.position.set(0, -0.05, 0.14);
      group.rotation.set(0.06, 0, -0.06);
    }

    return group;
  }

  function buildGroundProp(propId, rig) {
    const p = rig.palette;
    const group = new THREE.Group();
    group.name = "prop-" + propId;

    if (propId === "banana-peel") {
      const peel = lambert(0xffe14d);
      const tip = lambert(0x6b4a1f);
      addCylinder(group, 0.05, 0.07, 0.18, peel, 0, 0.09, 0, 0, 0, 0, 8);
      for (let i = 0; i < 3; i += 1) {
        const angle = (i / 3) * Math.PI * 2 + 0.35;
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.24), peel);
        const pivot = new THREE.Group();
        pivot.rotation.y = angle;
        flap.position.set(0.33, 0.06 + i * 0.015, 0);
        flap.rotation.z = -0.32;
        pivot.add(flap);
        const tipBox = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.26), tip);
        tipBox.position.set(0.66, 0.19 + i * 0.015, 0);
        pivot.add(tipBox);
        group.add(pivot);
      }
      group.position.set(0.95, 0, 0.9);
      group.rotation.y = 0.4;
    } else if (propId === "shopping-cart") {
      const metal = lambert(0xd9e2ef);
      const metalDark = lambert(0x8b98ad);
      const handle = lambert(p.shirt);
      const w = 0.78;
      const d = 1.0;
      const h = 0.58;
      const baseY = 0.46;
      addBox(group, w, 0.06, d, metalDark, 0, baseY, 0);
      for (let i = 0; i < 4; i += 1) {
        const y = baseY + 0.12 + i * 0.17;
        addBox(group, 0.05, 0.05, d, metal, -w / 2, y, 0);
        addBox(group, 0.05, 0.05, d, metal, w / 2, y, 0);
        addBox(group, w, 0.05, 0.05, metal, 0, y, -d / 2);
        addBox(group, w, 0.05, 0.05, metal, 0, y, d / 2);
      }
      // Vertical corner bars.
      [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].forEach(function (c) {
        addBox(group, 0.06, h + 0.1, 0.06, metalDark, c[0], baseY + 0.28, c[1]);
      });
      // Push handle at the right-back corner.
      addBox(group, 0.06, 0.06, 0.9, metalDark, w / 2 + 0.16, 1.15, 0.28, 0.35, 0, 0);
      addBox(group, 0.08, 0.08, 0.5, handle, w / 2 + 0.16, 1.28, 0.62);
      // Wheels.
      [[-w / 2 + 0.12, -d / 2 + 0.18], [w / 2 - 0.12, -d / 2 + 0.18], [-w / 2 + 0.12, d / 2 - 0.18], [w / 2 - 0.12, d / 2 - 0.18]].forEach(function (c) {
        addCylinder(group, 0.11, 0.11, 0.08, lambert(0x232838), c[0], 0.11, c[1], 0, 0, Math.PI / 2, 12);
      });
      // A few colorful groceries inside the basket.
      addBox(group, 0.38, 0.4, 0.34, lambert(0xffd23f), -0.14, baseY + 0.36, -0.16, 0, 0.2, 0);
      addBox(group, 0.3, 0.32, 0.3, lambert(0xff6b6b), 0.16, baseY + 0.42, 0.12, 0, -0.15, 0.1);
      addBox(group, 0.24, 0.28, 0.24, lambert(0x4dfff3), 0.08, baseY + 0.4, -0.26, 0, 0.3, 0);
      group.position.set(1.55, 0, 0.15);
      group.rotation.y = -0.55;
    } else if (propId === "red-button" || propId === "blue-button") {
      const isRed = propId === "red-button";
      const domeColor = isRed ? 0xff3b4e : 0x2f7dff;
      const glowColor = isRed ? 0xff8a95 : 0x86b7ff;
      const base = lambert(0x27324d);
      const plate = lambert(0xbfc9dc);
      addBox(group, 0.9, 0.78, 0.9, base, 0, 0.39, 0);
      addBox(group, 1.02, 0.12, 1.02, plate, 0, 0.84, 0);
      addBox(group, 0.78, 0.08, 0.78, lambert(p.accent), 0, 0.13, 0);
      addCylinder(group, 0.4, 0.44, 0.16, lambert(0x1b2438), 0, 0.98, 0, 0, 0, 0, 16);
      const dome = addSphere(group, 0.34, lambert(domeColor, { emissive: domeColor, emissiveIntensity: 0.35 }), 0, 1.16, 0, 16);
      dome.scale.set(1, 0.72, 1);
      addSphere(group, 0.12, basic(glowColor), -0.12, 1.32, 0.12, 8);
      const signMat = new THREE.MeshBasicMaterial({
        map: window.ToyboxTextures.makeSignTexture("DO NOT PRESS", "#ffe066", "#14182a"),
      });
      const side = lambert(0xffe066);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.4, 0.06), [side, side, side, side, signMat, side]);
      sign.position.set(0, 0.44, 0.48);
      group.add(sign);
      addBox(group, 0.1, 0.24, 0.08, lambert(0x27324d), 0, 0.58, 0.44);
      group.position.set(-1.62, 0, 0.0);
      group.rotation.y = 0.34;
    }

    return group;
  }

  function attachProp(rig, scene, propId) {
    if (!rig || !propId || propId === "none") return null;
    if (propId === "giant-boots") {
      const boots = [];
      [rig.leftLegPivot, rig.rightLegPivot].forEach(function (legPivot, index) {
        const boot = new THREE.Group();
        boot.name = "giant-boot-" + index;
        addBox(boot, 0.62, 0.4, 0.9, lambert(0xff4d5e), 0, -0.98, 0.14);
        addBox(boot, 0.66, 0.16, 0.62, lambert(0xffd23f), 0, -0.76, 0.0);
        addBox(boot, 0.56, 0.2, 0.24, lambert(0xffffff), 0, -1.12, 0.55);
        addBox(boot, 0.64, 0.1, 0.94, lambert(0x2a2030), 0, -1.2, 0.14);
        legPivot.add(boot);
        boots.push(boot);
      });
      rig.boots = boots;
      rig.prop = { id: propId, group: boots[0] };
      return boots[0];
    }
    const held = ["golden-broom", "taco", "ice-cream-tower", "receipt"].indexOf(propId) !== -1;
    const group = held ? buildHeldProp(propId, rig) : buildGroundProp(propId, rig);
    if (!group) return null;
    if (held) rig.rightHandMount.add(group);
    else if (scene) scene.add(group);
    rig.prop = { id: propId, group: group };
    return group;
  }

  /* ---------- Actions ---------- */

  function clamp01(value) {
    return value < 0 ? 0 : value > 1 ? 1 : value;
  }

  function smooth(value) {
    const x = clamp01(value);
    return x * x * (3 - 2 * x);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function resetPose(rig) {
    const body = rig.body;
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    body.scale.set(1, 1, 1);
    rig.torsoPivot.position.set(0, 1.12, 0);
    rig.torsoPivot.rotation.set(0, 0, 0);
    rig.torsoPivot.scale.set(1, 1, 1);
    rig.headPivot.rotation.set(0, 0, 0);
    rig.leftArmPivot.rotation.set(0, 0, 0);
    rig.rightArmPivot.rotation.set(0, 0, 0);
    rig.leftLegPivot.rotation.set(0, 0, 0);
    rig.rightLegPivot.rotation.set(0, 0, 0);
    rig.shadowBlob.position.set(0, 0.02, 0);
    rig.shadowBlob.scale.set(1, 0.62, 1);
    rig.shadowBlob.material.opacity = 0.3;
  }

  function setShadowForHeight(rig, height) {
    const s = 1 / (1 + Math.max(0, height) * 0.5);
    rig.shadowBlob.scale.set(s, 0.62 * s, 1);
    rig.shadowBlob.material.opacity = 0.3 * (0.45 + 0.55 * s);
  }

  function applyActorAction(rig, actionType, localTime, beatDuration) {
    if (!rig) return;
    const t = Math.max(0, Number(localTime) || 0);
    const dur = Math.max(0.2, Number(beatDuration) || 0.2);
    const p = clamp01(t / dur);
    const action = actionType || "idle-bob";
    resetPose(rig);

    if (action === "walk-bounce") {
      const phase = t * 7.4;
      const swing = Math.sin(phase);
      const lift = Math.abs(Math.sin(phase));
      rig.leftLegPivot.rotation.x = swing * 0.62;
      rig.rightLegPivot.rotation.x = -swing * 0.62;
      rig.leftArmPivot.rotation.x = -swing * 0.55;
      rig.rightArmPivot.rotation.x = swing * 0.55;
      rig.leftArmPivot.rotation.z = -0.08;
      rig.rightArmPivot.rotation.z = 0.08;
      rig.body.position.y = lift * 0.11;
      rig.body.position.z = lerp(-0.35, 0.35, p);
      rig.body.rotation.x = 0.05;
      rig.torsoPivot.rotation.y = swing * 0.12;
      rig.headPivot.rotation.y = -swing * 0.06;
      rig.headPivot.rotation.z = swing * 0.04;
      setShadowForHeight(rig, lift * 0.11);
      return;
    }

    if (action === "stomp-heavy") {
      const period = 0.85;
      const c = (t % period) / period;
      let lift = 0;
      let squash = 0;
      let armOut = 0;
      let lean = 0;
      if (c < 0.5) {
        lift = smooth(c / 0.5);
        armOut = lift;
        lean = -0.08 * lift;
      } else if (c < 0.62) {
        const u = (c - 0.5) / 0.12;
        lift = 1 - u * u;
        armOut = 1 - u * 0.6;
        lean = -0.08 * (1 - u);
      } else if (c < 0.8) {
        const u = (c - 0.62) / 0.18;
        squash = Math.sin(Math.PI * u);
      } else {
        const u = (c - 0.8) / 0.2;
        squash = 0.28 * (1 - smooth(u));
      }
      rig.rightLegPivot.rotation.x = -0.98 * lift;
      rig.rightLegPivot.rotation.z = 0.06 * lift;
      rig.leftLegPivot.rotation.z = -0.05 * lift;
      rig.leftArmPivot.rotation.z = -0.55 * armOut;
      rig.rightArmPivot.rotation.z = 0.55 * armOut;
      rig.leftArmPivot.rotation.x = -0.3 * armOut;
      rig.rightArmPivot.rotation.x = -0.3 * armOut;
      rig.body.position.y = 0.17 * lift - 0.03 * squash;
      rig.body.rotation.x = lean;
      rig.torsoPivot.rotation.x = lean * 0.6;
      rig.body.scale.set(1 + 0.16 * squash, 1 - 0.19 * squash, 1 + 0.08 * squash);
      rig.headPivot.rotation.x = 0.06 * squash;
      setShadowForHeight(rig, 0.17 * lift);
      return;
    }

    if (action === "sprint-lean") {
      const phase = t * 13.2;
      const swing = Math.sin(phase);
      const lift = Math.abs(Math.sin(phase));
      rig.body.rotation.x = 0.12;
      rig.body.position.y = lift * 0.09;
      rig.body.position.z = lerp(-0.55, 0.55, p);
      rig.torsoPivot.rotation.x = 0.36;
      rig.torsoPivot.rotation.y = swing * 0.14;
      rig.headPivot.rotation.x = -0.22;
      rig.leftLegPivot.rotation.x = swing * 0.98;
      rig.rightLegPivot.rotation.x = -swing * 0.98;
      rig.leftArmPivot.rotation.x = -swing * 0.95 - 0.15;
      rig.rightArmPivot.rotation.x = swing * 0.95 - 0.15;
      rig.leftArmPivot.rotation.z = -0.24;
      rig.rightArmPivot.rotation.z = 0.24;
      setShadowForHeight(rig, lift * 0.09);
      return;
    }

    if (action === "slip-fall") {
      const fallStart = 0.14;
      const fallEnd = 0.62;
      let fallen = 0;
      let kick = 0;
      if (p < fallStart) {
        const u = smooth(p / fallStart);
        fallen = 0.12 * u;
        kick = 0.3 * u;
        rig.body.rotation.x = 0.12 * u;
        rig.torsoPivot.rotation.x = -0.18 * u;
      } else if (p < fallEnd) {
        const u = (p - fallStart) / (fallEnd - fallStart);
        fallen = 0.12 + 0.88 * u * u;
        kick = 0.3 + 0.7 * Math.sin(u * Math.PI);
        rig.body.rotation.x = -1.25 * fallen;
        rig.body.position.y = 0.1 * Math.sin(u * Math.PI);
      } else {
        const u = smooth((p - fallEnd) / 0.2);
        fallen = 1 - 0.02 * Math.sin((p - fallEnd) * 22) * (1 - u);
        kick = 0.45 * (1 - u) + 0.12;
        rig.body.rotation.x = -1.25 * fallen;
        rig.body.position.y = 0.03 * Math.abs(Math.sin((p - fallEnd) * 16)) * (1 - u);
        rig.headPivot.rotation.x = 0.18;
      }
      const flail = 1.55 + 0.35 * Math.sin(t * 15);
      rig.leftArmPivot.rotation.z = -(flail + 0.35 * fallen);
      rig.rightArmPivot.rotation.z = flail + 0.35 * fallen;
      rig.leftArmPivot.rotation.x = -0.35 - 0.4 * kick;
      rig.rightArmPivot.rotation.x = -0.25 - 0.45 * kick;
      rig.leftLegPivot.rotation.x = -0.85 * kick;
      rig.rightLegPivot.rotation.x = -0.7 * kick;
      rig.leftLegPivot.rotation.z = -0.14 * fallen;
      rig.rightLegPivot.rotation.z = 0.14 * fallen;
      rig.shadowBlob.scale.set(1 + 0.55 * fallen, 0.62 - 0.12 * fallen, 1);
      rig.shadowBlob.material.opacity = 0.3 + 0.08 * fallen;
      return;
    }

    if (action === "jump-launch") {
      const crouchEnd = 0.16;
      const landStart = 0.86;
      let height = 0;
      let stretch = 0;
      let crouch = 0;
      if (p < crouchEnd) {
        crouch = smooth(p / crouchEnd);
      } else if (p < landStart) {
        const u = (p - crouchEnd) / (landStart - crouchEnd);
        height = 1.75 * 4 * u * (1 - u);
        stretch = Math.sin(Math.PI * u);
        rig.body.position.y = height;
      } else {
        const u = (p - landStart) / (1 - landStart);
        crouch = Math.sin(Math.PI * u);
      }
      rig.body.scale.set(1 + 0.13 * crouch - 0.08 * stretch, 1 - 0.16 * crouch + 0.12 * stretch, 1 + 0.06 * crouch - 0.05 * stretch);
      rig.leftArmPivot.rotation.z = -(0.25 + 2.35 * stretch);
      rig.rightArmPivot.rotation.z = 0.25 + 2.35 * stretch;
      rig.leftArmPivot.rotation.x = -0.35 * stretch;
      rig.rightArmPivot.rotation.x = -0.35 * stretch;
      rig.leftLegPivot.rotation.x = 0.42 * stretch;
      rig.rightLegPivot.rotation.x = -0.35 * stretch;
      rig.torsoPivot.rotation.x = 0.05 * crouch - 0.08 * stretch;
      rig.headPivot.rotation.x = -0.1 * stretch;
      rig.body.position.y = Math.max(0, rig.body.position.y);
      setShadowForHeight(rig, height);
      return;
    }

    if (action === "tremble-nervous") {
      const s38 = Math.sin(t * 38);
      const s31 = Math.sin(t * 31 + 0.7);
      const s41 = Math.sin(t * 38 + 1.3);
      rig.body.position.x = s41 * 0.028;
      rig.body.position.y = Math.abs(s38) * 0.02;
      rig.body.rotation.z = s41 * 0.018;
      rig.torsoPivot.rotation.z = s38 * 0.04;
      rig.torsoPivot.rotation.y = s31 * 0.05;
      rig.headPivot.rotation.z = -s38 * 0.05;
      rig.headPivot.rotation.x = s31 * 0.03;
      rig.leftArmPivot.rotation.z = -(0.28 + s38 * 0.09);
      rig.rightArmPivot.rotation.z = 0.28 + s38 * 0.09;
      rig.leftArmPivot.rotation.x = 0.3 + s31 * 0.08;
      rig.rightArmPivot.rotation.x = 0.3 - s31 * 0.08;
      rig.leftLegPivot.rotation.z = -0.05 * s38;
      rig.rightLegPivot.rotation.z = 0.05 * s38;
      rig.shadowBlob.position.x = s41 * 0.02;
      return;
    }

    if (action === "victory-pose") {
      const bounce = Math.abs(Math.sin(t * 6.4));
      const pump = Math.sin(t * 6.4 + 0.4);
      rig.body.position.y = 0.08 + bounce * 0.16;
      rig.body.rotation.x = -0.05;
      rig.torsoPivot.rotation.x = -0.07;
      rig.torsoPivot.rotation.z = 0.03 * Math.sin(t * 6.4);
      rig.headPivot.rotation.x = -0.08;
      rig.leftArmPivot.rotation.z = -(2.5 + pump * 0.16);
      rig.rightArmPivot.rotation.z = 2.5 + pump * 0.16;
      rig.leftArmPivot.rotation.x = -0.15;
      rig.rightArmPivot.rotation.x = -0.15;
      rig.leftLegPivot.rotation.z = -0.07;
      rig.rightLegPivot.rotation.z = 0.07;
      setShadowForHeight(rig, 0.08 + bounce * 0.16);
      return;
    }

    if (action === "freeze-shock") {
      const decay = Math.exp(-t * 7);
      const pulse = 0.075 * decay * Math.cos(t * 26);
      const pop = 0.12 * decay;
      rig.body.position.y = 0.05 * decay;
      rig.body.scale.set(1 + pulse, 1 + pulse * 1.5, 1 + pulse);
      rig.body.rotation.x = -0.04;
      rig.torsoPivot.rotation.x = -0.05;
      rig.headPivot.rotation.x = -0.12;
      rig.leftArmPivot.rotation.z = -(1.32 + pop);
      rig.rightArmPivot.rotation.z = 1.32 + pop;
      rig.leftArmPivot.rotation.x = -0.32;
      rig.rightArmPivot.rotation.x = -0.32;
      rig.leftLegPivot.rotation.z = -0.09;
      rig.rightLegPivot.rotation.z = 0.09;
      setShadowForHeight(rig, 0.05 * decay);
      return;
    }

    // idle-bob (default)
    const breath = Math.sin(t * 3.2);
    rig.body.position.y = 0.04 + breath * 0.05;
    rig.torsoPivot.scale.set(1 + breath * 0.012, 1 + breath * 0.028, 1 + breath * 0.012);
    rig.torsoPivot.rotation.y = Math.sin(t * 1.6) * 0.06;
    rig.headPivot.rotation.z = Math.sin(t * 1.6 + 0.6) * 0.075;
    rig.headPivot.rotation.y = Math.sin(t * 1.1) * 0.05;
    rig.leftArmPivot.rotation.z = -(0.07 + breath * 0.035);
    rig.rightArmPivot.rotation.z = 0.07 + breath * 0.035;
    rig.leftArmPivot.rotation.x = 0.04 * Math.sin(t * 1.6 + 0.8);
    rig.rightArmPivot.rotation.x = -0.04 * Math.sin(t * 1.6 + 0.8);
    setShadowForHeight(rig, 0.04 + breath * 0.05);
  }

  /* ---------- NPC mode staging ----------
     npcRigs is an object keyed by role: { rival, "npc-1", "npc-2" }.
     It hides every secondary rig and moves the hero only as each mode requires. */
  function applyNpcMode(npcRigs, npcMode, localTime, beatDuration, heroRig) {
    if (!npcRigs) return;
    const t = Math.max(0, Number(localTime) || 0);
    const dur = Math.max(0.1, Number(beatDuration) || 0.1);
    const mode = npcMode || "none";
    const rival = npcRigs.rival || null;
    const npc1 = npcRigs["npc-1"] || null;
    const npc2 = npcRigs["npc-2"] || null;

    [rival, npc1, npc2].forEach(function (rig) {
      if (!rig) return;
      rig.root.visible = false;
      rig.root.position.set(0, 0, 0);
      rig.root.rotation.set(0, 0, 0);
    });
    if (heroRig) {
      heroRig.root.position.set(0, 0, 0);
      heroRig.root.rotation.set(0, 0, 0);
    }
    if (mode === "none") return;

    if (mode === "rival-slip") {
      if (rival) {
        rival.root.visible = true;
        rival.root.position.set(1.35, 0, -0.3);
        rival.root.rotation.y = -0.28;
        rival.setExpression("panic");
        applyActorAction(rival, "slip-fall", t, dur);
      }
      if (heroRig) {
        heroRig.root.position.set(-0.9, 0, 0);
        heroRig.root.rotation.y = 0.12;
      }
      return;
    }

    if (mode === "bystanders-clap") {
      const clap = Math.abs(Math.sin(t * 9));
      const cast = [
        { rig: npc1, x: -2.1, z: 0.4, ry: 0.72, expr: "smile", phase: 0 },
        { rig: npc2, x: 2.1, z: 0.4, ry: -0.72, expr: "triumph", phase: 0.18 },
      ];
      cast.forEach(function (item) {
        const rig = item.rig;
        if (!rig) return;
        rig.root.visible = true;
        rig.root.position.set(item.x, 0, item.z);
        rig.root.rotation.y = item.ry;
        rig.setExpression(item.expr);
        applyActorAction(rig, "idle-bob", t + item.phase, dur);
        const beat = Math.abs(Math.sin(t * 9 + item.phase * 2));
        const armZ = 2.12 + 0.62 * beat;
        rig.leftArmPivot.rotation.z = -armZ;
        rig.rightArmPivot.rotation.z = armZ;
        rig.leftArmPivot.rotation.x = -0.28;
        rig.rightArmPivot.rotation.x = -0.28;
        rig.body.position.y = 0.05 + 0.06 * clap;
        rig.torsoPivot.rotation.x = 0.04 * beat;
      });
      return;
    }

    if (mode === "cashier-shock") {
      if (npc1) {
        npc1.root.visible = true;
        npc1.root.position.set(0, 0, -1.2);
        npc1.setExpression("shock");
        applyActorAction(npc1, "idle-bob", t, dur);
        const flinch = Math.exp(-t * 2.6);
        const shake = Math.sin(t * 24) * 0.05;
        npc1.body.rotation.x = -0.32 * (0.55 + 0.45 * flinch) + shake * 0.4;
        npc1.body.position.z = -0.12 - 0.28 * flinch;
        npc1.body.position.y = 0.05 + 0.03 * flinch;
        // Raised shoulders: lift the torso pivot and pull the arms up and out.
        npc1.torsoPivot.position.y = 1.12 + 0.12 + 0.04 * Math.sin(t * 9);
        npc1.leftArmPivot.rotation.z = -(0.62 + 0.18 * flinch);
        npc1.rightArmPivot.rotation.z = 0.62 + 0.18 * flinch;
        npc1.leftArmPivot.rotation.x = -0.6;
        npc1.rightArmPivot.rotation.x = -0.6;
        npc1.headPivot.rotation.x = -0.1 + shake;
      }
      if (heroRig) {
        heroRig.root.position.set(-0.85, 0, 0);
        heroRig.root.rotation.y = 0.08;
      }
      return;
    }

    if (mode === "friend-panic") {
      if (npc1) {
        npc1.root.visible = true;
        npc1.root.position.set(1.4, 0, 0.2);
        npc1.root.rotation.y = -0.12;
        npc1.setExpression("panic");
        applyActorAction(npc1, "tremble-nervous", t, dur);
        const paddle = Math.sin(t * 15);
        const paddle2 = Math.sin(t * 13 + 1.1);
        npc1.leftArmPivot.rotation.x = -0.75 + paddle * 0.75;
        npc1.rightArmPivot.rotation.x = -0.75 + paddle2 * 0.75;
        npc1.leftArmPivot.rotation.z = -(0.55 + 0.35 * Math.abs(paddle));
        npc1.rightArmPivot.rotation.z = 0.55 + 0.35 * Math.abs(paddle2);
        npc1.headPivot.rotation.z = Math.sin(t * 15 + 0.4) * 0.1;
        npc1.body.position.y = 0.04 + Math.abs(Math.sin(t * 9)) * 0.07;
      }
      if (heroRig) {
        heroRig.root.position.set(-0.35, 0, 0);
        heroRig.root.rotation.y = 0.06;
      }
      return;
    }

    if (mode === "duo-side-by-side") {
      if (heroRig) heroRig.root.position.set(-0.9, 0, 0);
      if (npc1) {
        npc1.root.visible = true;
        npc1.root.position.set(0.9, 0, 0.05);
        npc1.root.rotation.y = 0;
        npc1.setExpression("smile");
        const action = heroRig && heroRig.activeAction ? heroRig.activeAction : "idle-bob";
        applyActorAction(npc1, action, t + 0.35, dur);
      }
      return;
    }
  }

  window.ToyboxCharacters = {
    PALETTES: PALETTES,
    ROLE_LOOKS: ROLE_LOOKS,
    getPalette: getPalette,
    buildCharacterRig: buildCharacterRig,
    createCharacterRig: createCharacterRig,
    attachProp: attachProp,
    applyActorAction: applyActorAction,
    applyNpcMode: applyNpcMode,
    resetPose: resetPose,
  };
})();
