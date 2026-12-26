import * as THREE from 'three';

function createBeveledPlate(w: number, h: number, d: number, bevel = 0.008): THREE.ExtrudeGeometry {
  const hw = w * 0.5 - bevel;
  const hh = h * 0.5 - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-hw * 0.85, -hh);
  shape.lineTo(hw * 0.85, -hh);
  shape.lineTo(hw, -hh * 0.45);
  shape.lineTo(hw, hh * 0.45);
  shape.lineTo(hw * 0.85, hh);
  shape.lineTo(-hw * 0.85, hh);
  shape.lineTo(-hw, hh * 0.45);
  shape.lineTo(-hw, -hh * 0.45);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, d - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geom.center();
  return geom;
}

function createFingerSegment(w: number, h: number, d: number): THREE.ExtrudeGeometry {
  return createBeveledPlate(w, h, d, Math.min(w, d) * 0.22);
}

export interface IrumbuFingerJoint {
  basePivot: THREE.Group;
  midPivot: THREE.Group;
  tipPivot: THREE.Group;
}

export interface IrumbuGauntletParts {
  root: THREE.Group;
  handGroup: THREE.Group;
  fingerJoints: IrumbuFingerJoint[];
  thumbMid: THREE.Group;
  thumbTip: THREE.Group;
  cyanGlowMat: THREE.MeshStandardMaterial;
  emberGlowMat: THREE.MeshStandardMaterial;
  blastGroup: THREE.Group;
  shockRing: THREE.Mesh;
  shockRingMat: THREE.MeshBasicMaterial;
  blastCore: THREE.Mesh;
  blastCoreMat: THREE.MeshBasicMaterial;
}

/**
 * Builds Irumbu Man's sculpted beveled-plate Repulsor Gauntlet viewmodel
 * with clearcoat candy-crimson armor, burnished gold trim, dorsal wrist
 * ridges, articulated 3-segment fingers, palm repulsor emitter, and shock-ring VFX.
 */
export function createIrumbuGauntletViewmodel(): IrumbuGauntletParts {
  const root = new THREE.Group();

  // Tuned crimson & gold PBR materials so beveled edges read vividly in the night city
  const crimsonCoatMat = new THREE.MeshPhysicalMaterial({
    color: 0x8f1018,
    emissive: 0x2a0508,
    emissiveIntensity: 0.35,
    metalness: 0.56,
    roughness: 0.24,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });

  const crimsonDeepMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c090e,
    emissive: 0x1a0305,
    emissiveIntensity: 0.3,
    metalness: 0.54,
    roughness: 0.28,
    clearcoat: 0.58,
    clearcoatRoughness: 0.18,
  });

  const goldAccentMat = new THREE.MeshPhysicalMaterial({
    color: 0xd99b26,
    emissive: 0x3b2406,
    emissiveIntensity: 0.28,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  const darkJointMat = new THREE.MeshStandardMaterial({
    color: 0x242833,
    metalness: 0.58,
    roughness: 0.42,
  });

  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x00c8e8,
    emissiveIntensity: 0.75,
    roughness: 0.15,
    metalness: 0.1,
  });

  const emberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff8a1a,
    emissive: 0xff5a00,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.1,
  });

  const armAssembly = new THREE.Group();

  // 1. Shoulder & upper arm sweeping in from foreground
  const shoulderGroup = new THREE.Group();
  shoulderGroup.position.set(-0.26, -0.34, 0.22);
  shoulderGroup.rotation.set(0.32, 0.28, -0.52);

  const shoulderCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.135, 0.34, 12),
    darkJointMat
  );
  shoulderGroup.add(shoulderCore);

  const shoulderPauldron = new THREE.Mesh(
    createBeveledPlate(0.28, 0.26, 0.18, 0.022),
    crimsonCoatMat
  );
  shoulderPauldron.position.set(-0.02, 0.08, 0.04);
  shoulderGroup.add(shoulderPauldron);

  const bicepPlate = new THREE.Mesh(
    createBeveledPlate(0.22, 0.22, 0.16, 0.018),
    crimsonDeepMat
  );
  bicepPlate.position.set(0.03, -0.05, 0.02);
  shoulderGroup.add(bicepPlate);

  const bicepGoldTrim = new THREE.Mesh(
    createBeveledPlate(0.16, 0.06, 0.165, 0.01),
    goldAccentMat
  );
  bicepGoldTrim.position.set(0.02, 0.0, 0.025);
  shoulderGroup.add(bicepGoldTrim);

  armAssembly.add(shoulderGroup);

  // 2. Sculpted forearm bracer & elbow
  const forearmGroup = new THREE.Group();
  forearmGroup.position.set(-0.04, -0.09, 0.06);
  forearmGroup.rotation.set(-0.78, 0.1, -0.14);

  const forearmCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.076, 0.102, 0.34, 12),
    darkJointMat
  );
  forearmGroup.add(forearmCore);

  const dorsalBracer = new THREE.Mesh(
    createBeveledPlate(0.228, 0.29, 0.135, 0.024),
    crimsonCoatMat
  );
  dorsalBracer.position.set(0, 0.005, 0.048);
  forearmGroup.add(dorsalBracer);

  const upperShield = new THREE.Mesh(
    createBeveledPlate(0.192, 0.185, 0.072, 0.02),
    crimsonCoatMat
  );
  upperShield.position.set(0, 0.045, 0.088);
  upperShield.rotation.x = -0.08;
  forearmGroup.add(upperShield);

  const dorsalPort = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.006, 10),
    darkJointMat
  );
  dorsalPort.rotation.x = Math.PI / 2;
  dorsalPort.position.set(0.022, 0.055, 0.12);
  forearmGroup.add(dorsalPort);

  [-0.104, 0.104].forEach((sx, i) => {
    const sideFlange = new THREE.Mesh(
      createBeveledPlate(0.05, 0.26, 0.14, 0.012),
      i === 0 ? crimsonDeepMat : crimsonCoatMat
    );
    sideFlange.position.set(sx, -0.01, 0.01);
    sideFlange.rotation.y = i === 0 ? -0.35 : 0.35;
    forearmGroup.add(sideFlange);
  });

  const underBracer = new THREE.Mesh(
    createBeveledPlate(0.15, 0.24, 0.06, 0.012),
    crimsonDeepMat
  );
  underBracer.position.set(0, -0.02, -0.072);
  forearmGroup.add(underBracer);

  // 3. Wrist & dorsal hand gauntlet
  const handGroup = new THREE.Group();
  handGroup.position.set(0, 0.195, 0.02);
  handGroup.rotation.set(0.76, 0.04, 0.06);

  const wristJoint = new THREE.Mesh(
    new THREE.CylinderGeometry(0.076, 0.088, 0.055, 12),
    darkJointMat
  );
  wristJoint.position.set(0, -0.045, 0);
  handGroup.add(wristJoint);

  for (let r = 0; r < 3; r++) {
    const ridge = new THREE.Mesh(
      createBeveledPlate(0.148 - r * 0.008, 0.024, 0.068, 0.006),
      crimsonCoatMat
    );
    ridge.position.set(0, -0.025 + r * 0.022, 0.014);
    handGroup.add(ridge);
  }

  const handCore = new THREE.Mesh(
    createBeveledPlate(0.168, 0.135, 0.056, 0.012),
    darkJointMat
  );
  handCore.position.set(0, 0.065, 0);
  handGroup.add(handCore);

  const dorsalSpecs = [
    { x: -0.052, w: 0.044, rotZ: 0.14 },
    { x: -0.018, w: 0.044, rotZ: 0.04 },
    { x: 0.018, w: 0.044, rotZ: -0.04 },
    { x: 0.054, w: 0.044, rotZ: -0.14 },
  ];
  dorsalSpecs.forEach((ds) => {
    const plate = new THREE.Mesh(
      createBeveledPlate(ds.w, 0.115, 0.032, 0.007),
      crimsonCoatMat
    );
    plate.position.set(ds.x, 0.068, 0.022);
    plate.rotation.z = ds.rotZ;
    handGroup.add(plate);
  });

  // Palm-side crimson plate + Repulsor Core
  const palmPlate = new THREE.Mesh(
    createBeveledPlate(0.164, 0.128, 0.024, 0.008),
    crimsonDeepMat
  );
  palmPlate.position.set(0, 0.065, -0.022);
  handGroup.add(palmPlate);

  const repulsorGroup = new THREE.Group();
  repulsorGroup.position.set(0, 0.065, -0.036);
  repulsorGroup.rotation.y = Math.PI;

  const outerBezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.006, 8, 20),
    goldAccentMat
  );
  repulsorGroup.add(outerBezel);

  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.033, 0.0035, 6, 10, Math.PI * 0.36),
      cyanGlowMat
    );
    arc.rotation.z = i * (Math.PI / 2) + 0.16;
    arc.position.z = 0.003;
    repulsorGroup.add(arc);
  }

  const coreDisc = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), emberGlowMat);
  coreDisc.position.z = 0.004;
  repulsorGroup.add(coreDisc);
  handGroup.add(repulsorGroup);

  // 4. 5 faceted splayed articulated fingers
  const fingerJoints: IrumbuFingerJoint[] = [];
  const fingerSpecs = [
    { x: -0.062, y: 0.132, len: [0.056, 0.044, 0.036], w: 0.036, splay: 0.22 },
    { x: -0.02, y: 0.138, len: [0.062, 0.048, 0.038], w: 0.038, splay: 0.05 },
    { x: 0.024, y: 0.134, len: [0.056, 0.044, 0.035], w: 0.036, splay: -0.14 },
    { x: 0.066, y: 0.124, len: [0.046, 0.036, 0.028], w: 0.032, splay: -0.34 },
  ];

  fingerSpecs.forEach((spec) => {
    const basePivot = new THREE.Group();
    basePivot.position.set(spec.x, spec.y, -0.002);
    basePivot.rotation.z = spec.splay;

    const j1 = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.w * 0.36, spec.w * 0.36, spec.w * 0.85, 8),
      darkJointMat
    );
    j1.rotation.z = Math.PI / 2;
    basePivot.add(j1);

    const seg1 = new THREE.Mesh(
      createFingerSegment(spec.w, spec.len[0], spec.w * 0.92),
      crimsonCoatMat
    );
    seg1.position.y = spec.len[0] * 0.5;
    basePivot.add(seg1);

    const midPivot = new THREE.Group();
    midPivot.position.y = spec.len[0];
    const j2 = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.w * 0.32, spec.w * 0.32, spec.w * 0.78, 8),
      darkJointMat
    );
    j2.rotation.z = Math.PI / 2;
    midPivot.add(j2);

    const seg2 = new THREE.Mesh(
      createFingerSegment(spec.w * 0.92, spec.len[1], spec.w * 0.86),
      crimsonCoatMat
    );
    seg2.position.y = spec.len[1] * 0.5;
    midPivot.add(seg2);

    const tipPivot = new THREE.Group();
    tipPivot.position.y = spec.len[1];
    const j3 = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.w * 0.28, spec.w * 0.28, spec.w * 0.72, 8),
      darkJointMat
    );
    j3.rotation.z = Math.PI / 2;
    tipPivot.add(j3);

    const seg3 = new THREE.Mesh(
      createFingerSegment(spec.w * 0.84, spec.len[2], spec.w * 0.78),
      crimsonCoatMat
    );
    seg3.position.y = spec.len[2] * 0.5;
    tipPivot.add(seg3);

    midPivot.add(tipPivot);
    basePivot.add(midPivot);
    handGroup.add(basePivot);

    fingerJoints.push({ basePivot, midPivot, tipPivot });
  });

  // Thumb on left side matching user's viewmodel spec
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-0.088, 0.042, 0.006);
  thumbBase.rotation.set(0.08, 0.22, 0.82);

  const thumbSaddle = new THREE.Mesh(
    createFingerSegment(0.044, 0.056, 0.042),
    crimsonCoatMat
  );
  thumbSaddle.position.y = 0.022;
  thumbBase.add(thumbSaddle);

  const thumbMid = new THREE.Group();
  thumbMid.position.y = 0.05;
  const tj1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.032, 8),
    darkJointMat
  );
  tj1.rotation.z = Math.PI / 2;
  thumbMid.add(tj1);

  const thumbSeg1 = new THREE.Mesh(
    createFingerSegment(0.038, 0.048, 0.036),
    crimsonCoatMat
  );
  thumbSeg1.position.y = 0.024;
  thumbMid.add(thumbSeg1);

  const thumbTip = new THREE.Group();
  thumbTip.position.y = 0.048;
  const tj2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.028, 8),
    darkJointMat
  );
  tj2.rotation.z = Math.PI / 2;
  thumbTip.add(tj2);

  const thumbSeg2 = new THREE.Mesh(
    createFingerSegment(0.034, 0.038, 0.032),
    crimsonCoatMat
  );
  thumbSeg2.position.y = 0.019;
  thumbTip.add(thumbSeg2);

  thumbMid.add(thumbTip);
  thumbBase.add(thumbMid);
  handGroup.add(thumbBase);

  forearmGroup.add(handGroup);
  armAssembly.add(forearmGroup);
  root.add(armAssembly);

  // 5. Repulsor blast shock-ring & ember core VFX
  const blastGroup = new THREE.Group();
  blastGroup.position.set(0, 0.065, -0.06);
  blastGroup.visible = false;

  const shockRingMat = new THREE.MeshBasicMaterial({
    color: 0x7df9ff,
    transparent: true,
    opacity: 0.9,
  });
  const shockRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.065, 0.008, 8, 22),
    shockRingMat
  );
  blastGroup.add(shockRing);

  const blastCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffd27d,
    transparent: true,
    opacity: 0.95,
  });
  const blastCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 12, 12),
    blastCoreMat
  );
  blastGroup.add(blastCore);

  handGroup.add(blastGroup);

  return {
    root,
    handGroup,
    fingerJoints,
    thumbMid,
    thumbTip,
    cyanGlowMat,
    emberGlowMat,
    blastGroup,
    shockRing,
    shockRingMat,
    blastCore,
    blastCoreMat,
  };
}
