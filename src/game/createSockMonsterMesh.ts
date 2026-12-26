import * as THREE from 'three';

interface KnitTexturePair {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

const knitCache = new Map<string, KnitTexturePair>();

function createKnitTextures(
  isRibbedCuff: boolean,
  stripeColor: 'red' | 'teal'
): KnitTexturePair {
  const key = `${isRibbedCuff ? 'cuff' : 'body'}-${stripeColor}`;
  const cached = knitCache.get(key);
  if (cached) return cached;

  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cctx = colCanvas.getContext('2d')!;

  const bmpCanvas = document.createElement('canvas');
  bmpCanvas.width = size;
  bmpCanvas.height = size;
  const bctx = bmpCanvas.getContext('2d')!;

  cctx.fillStyle = isRibbedCuff ? '#d8dde8' : '#7b8496';
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, size, size);

  const cols = isRibbedCuff ? 36 : 28;
  const rows = isRibbedCuff ? 30 : 38;
  const cw = size / cols;
  const rh = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const band = Math.floor(c / 4) % 2;
      const isStripe = !isRibbedCuff && band === 1 && c > 2 && c < cols - 2;
      const x = c * cw;
      const y = r * rh;
      const jitter = (Math.sin(c * 13.7 + r * 7.3) * 0.5 + 0.5) * 20 - 10;

      if (isStripe) {
        if (stripeColor === 'red') {
          const rr = Math.min(255, Math.max(185, 224 + jitter));
          const gg = Math.max(28, Math.min(72, 48 + jitter * 0.35));
          const bb = Math.max(36, Math.min(82, 58 + jitter * 0.35));
          cctx.fillStyle = `rgb(${rr | 0},${gg | 0},${bb | 0})`;
        } else {
          const rr = Math.max(24, Math.min(64, 42 + jitter * 0.35));
          const gg = Math.min(255, Math.max(168, 206 + jitter));
          const bb = Math.min(255, Math.max(176, 212 + jitter));
          cctx.fillStyle = `rgb(${rr | 0},${gg | 0},${bb | 0})`;
        }
      } else if (isRibbedCuff) {
        const v = Math.min(242, Math.max(188, 216 + jitter * 0.8));
        cctx.fillStyle = `rgb(${v | 0},${(v + 3) | 0},${(v + 8) | 0})`;
      } else {
        const v = Math.min(185, Math.max(108, 142 + jitter * 0.9));
        cctx.fillStyle = `rgb(${v | 0},${(v + 5) | 0},${(v + 14) | 0})`;
      }

      if (isRibbedCuff) {
        const ribBright = c % 2 === 0 ? 1.12 : 0.68;
        bctx.fillStyle = c % 2 === 0 ? '#e5e5e5' : '#404040';
        bctx.fillRect(x + 1, y + 1, cw - 2, rh - 1);
        cctx.fillRect(x, y, cw, rh);
        if (ribBright < 1) {
          cctx.fillStyle = 'rgba(0,0,0,0.32)';
          cctx.fillRect(x, y, cw, rh);
        }
      } else {
        cctx.fillRect(x, y, cw + 0.5, rh + 0.5);
        bctx.beginPath();
        bctx.moveTo(x + cw * 0.15, y + rh * 0.1);
        bctx.lineTo(x + cw * 0.5, y + rh * 0.85);
        bctx.lineTo(x + cw * 0.85, y + rh * 0.1);
        bctx.lineWidth = Math.max(1.2, cw * 0.22);
        bctx.strokeStyle = '#dcdcdc';
        bctx.stroke();
      }
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bump = new THREE.CanvasTexture(bmpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 2);

  const pair = { map, bump };
  knitCache.set(key, pair);
  return pair;
}

// Shared static geometry & materials reused across all Sock Monsters for zero-lag spawning
let sharedTubeGeo: THREE.TubeGeometry | null = null;
let sharedToeGeo: THREE.SphereGeometry | null = null;
let sharedCuffMat: THREE.MeshStandardMaterial | null = null;
let sharedDarkWoolMat: THREE.MeshStandardMaterial | null = null;
let sharedChromeMat: THREE.MeshStandardMaterial | null = null;
let sharedLeatherMat: THREE.MeshStandardMaterial | null = null;
let sharedEyeWhiteMat: THREE.MeshStandardMaterial | null = null;
let sharedIrisMat: THREE.MeshStandardMaterial | null = null;
let sharedPupilMat: THREE.MeshBasicMaterial | null = null;
let sharedGlintMat: THREE.MeshBasicMaterial | null = null;
let sharedMouthSlitMat: THREE.MeshBasicMaterial | null = null;
let sharedStitchMat: THREE.MeshStandardMaterial | null = null;

function ensureSharedAssets() {
  if (sharedTubeGeo) return;
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.17, 0.38),
    new THREE.Vector3(0.0, 0.18, 0.16),
    new THREE.Vector3(0.0, 0.24, -0.06),
    new THREE.Vector3(0.0, 0.54, -0.08),
    new THREE.Vector3(0.0, 0.88, -0.03),
    new THREE.Vector3(0.0, 1.15, 0.02),
  ]);
  sharedTubeGeo = new THREE.TubeGeometry(spineCurve, 30, 0.205, 16, false);
  sharedToeGeo = new THREE.SphereGeometry(0.205, 16, 12);

  const cuffKnit = createKnitTextures(true, 'red');
  const bodyBump = createKnitTextures(false, 'red').bump;

  sharedCuffMat = new THREE.MeshStandardMaterial({
    map: cuffKnit.map,
    bumpMap: cuffKnit.bump,
    bumpScale: 0.03,
    roughness: 0.88,
    metalness: 0.04,
    emissive: 0x262d3d,
    emissiveIntensity: 0.35,
  });
  sharedDarkWoolMat = new THREE.MeshStandardMaterial({
    color: 0x4b5568,
    bumpMap: bodyBump,
    bumpScale: 0.022,
    roughness: 0.88,
    metalness: 0.05,
    emissive: 0x161b26,
    emissiveIntensity: 0.3,
  });
  sharedChromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.16,
    metalness: 0.72,
    emissive: 0x334155,
    emissiveIntensity: 0.25,
  });
  sharedLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x2c242b,
    roughness: 0.5,
    metalness: 0.18,
  });
  sharedEyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    roughness: 0.16,
    metalness: 0.04,
    emissive: 0xfde68a,
    emissiveIntensity: 0.65,
  });
  sharedIrisMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.22,
    metalness: 0.1,
  });
  sharedPupilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
  sharedGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  sharedMouthSlitMat = new THREE.MeshBasicMaterial({ color: 0x090608 });
  sharedStitchMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.55,
    metalness: 0.15,
    emissive: 0x475569,
    emissiveIntensity: 0.3,
  });
}

export interface RealisticSockMonsterParts {
  root: THREE.Group;
  bodyRoot: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  mouthGroup: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
}

/**
 * Builds the realistic procedural knit-wool Sock Monster with curved tube body,
 * ribbed folded cuff, studded punk leather strap, chrome safety pin, glossy
 * eyes, furrowed eyebrows, and stitched mouth.
 */
export function createRealisticSockMonster(
  variant: 'red' | 'teal',
  shadowTex: THREE.CanvasTexture
): RealisticSockMonsterParts {
  ensureSharedAssets();

  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  // Scale to ~1.92m tall so enemies feel menacing and easy to aim at in FPS view
  bodyRoot.scale.setScalar(1.48);
  root.add(bodyRoot);

  // Grounded contact shadow decal + crisp threat ring so monsters stand out from afar
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.85, 1.85),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  root.add(shadow);

  const ringColor = variant === 'red' ? 0xfb7185 : 0x2dd4bf;
  const threatRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.82, 24),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  threatRing.rotation.x = -Math.PI / 2;
  threatRing.position.y = 0.06;
  root.add(threatRing);

  // Per-enemy body material with subtle moonlit bounce so colors read clearly at night
  const bodyKnit = createKnitTextures(false, variant);
  const baseEmissiveHex = variant === 'red' ? 0x45121e : 0x0d363b;
  const bodyMat = new THREE.MeshStandardMaterial({
    map: bodyKnit.map,
    bumpMap: bodyKnit.bump,
    bumpScale: 0.026,
    roughness: 0.84,
    metalness: 0.04,
    emissive: baseEmissiveHex,
    emissiveIntensity: 0.36,
  });
  bodyMat.userData.baseEmissiveHex = baseEmissiveHex;
  bodyMat.userData.baseEmissiveIntensity = 0.36;

  // Curved knitted sock body
  const sockMesh = new THREE.Mesh(sharedTubeGeo!, bodyMat);
  sockMesh.castShadow = true;
  sockMesh.receiveShadow = false;
  bodyRoot.add(sockMesh);

  // Rounded toe & heel wool patches
  const toeCap = new THREE.Mesh(sharedToeGeo!, sharedDarkWoolMat!);
  toeCap.position.set(0, 0.17, 0.38);
  toeCap.scale.set(1.0, 0.94, 1.12);
  bodyRoot.add(toeCap);

  const heelPatch = new THREE.Mesh(sharedToeGeo!, sharedDarkWoolMat!);
  heelPatch.position.set(0, 0.22, -0.09);
  heelPatch.scale.set(1.04, 0.98, 1.08);
  bodyRoot.add(heelPatch);

  // Ribbed folded cuff at top
  const cuffGroup = new THREE.Group();
  cuffGroup.position.set(0, 1.14, 0.02);
  cuffGroup.rotation.x = 0.14;

  const cuffOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.235, 0.228, 0.26, 20),
    sharedCuffMat!
  );
  const cuffRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.23, 0.028, 8, 20),
    sharedCuffMat!
  );
  cuffRim.rotation.x = Math.PI / 2;
  cuffRim.position.y = 0.13;
  const cuffHole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.06, 16),
    sharedMouthSlitMat!
  );
  cuffHole.position.y = 0.11;
  cuffGroup.add(cuffOuter, cuffRim, cuffHole);

  // Studded punk leather strap around cuff
  const strap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.242, 0.242, 0.048, 20),
    sharedLeatherMat!
  );
  strap.position.y = -0.07;
  cuffGroup.add(strap);

  const studGeo = new THREE.ConeGeometry(0.016, 0.026, 4);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const stud = new THREE.Mesh(studGeo, sharedChromeMat!);
    stud.position.set(Math.sin(ang) * 0.252, -0.07, Math.cos(ang) * 0.252);
    stud.rotation.x = Math.PI / 2;
    stud.rotation.z = -ang;
    cuffGroup.add(stud);
  }

  // Chrome safety pin accent
  const pinGroup = new THREE.Group();
  pinGroup.position.set(0.17, 0.03, 0.175);
  pinGroup.rotation.set(0.05, 0.68, -0.22);
  const pinBar1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.16, 6),
    sharedChromeMat!
  );
  const pinBar2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.15, 6),
    sharedChromeMat!
  );
  pinBar2.position.set(0.022, 0, 0);
  const pinCoil = new THREE.Mesh(
    new THREE.TorusGeometry(0.012, 0.005, 6, 10),
    sharedChromeMat!
  );
  pinCoil.position.set(0.011, 0.08, 0);
  const pinClasp = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.026, 0.018),
    sharedChromeMat!
  );
  pinClasp.position.set(0.011, -0.078, 0);
  pinGroup.add(pinBar1, pinBar2, pinCoil, pinClasp);
  cuffGroup.add(pinGroup);

  bodyRoot.add(cuffGroup);

  // Expressive face (eyes + furrowed knit eyebrows + jagged stitched mouth)
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 0.78, 0.185);
  bodyRoot.add(faceGroup);

  const createEye = (xSign: number) => {
    const eg = new THREE.Group();
    eg.position.set(xSign * 0.082, 0.05, 0.01);
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.054, 14, 10),
      sharedEyeWhiteMat!
    );
    sclera.scale.set(1.0, 0.85, 0.75);
    const iris = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 8),
      sharedIrisMat!
    );
    iris.position.set(-xSign * 0.006, -0.004, 0.028);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 8, 8),
      sharedPupilMat!
    );
    pupil.position.set(-xSign * 0.008, -0.004, 0.044);
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 6, 6),
      sharedGlintMat!
    );
    glint.position.set(-xSign * 0.016, 0.008, 0.053);
    eg.add(sclera, iris, pupil, glint);
    return eg;
  };

  faceGroup.add(createEye(-1), createEye(1));

  const browGeo = new THREE.SphereGeometry(0.026, 10, 8);
  const browL = new THREE.Mesh(browGeo, sharedDarkWoolMat!);
  browL.scale.set(2.4, 0.85, 1.15);
  browL.position.set(-0.08, 0.095, 0.025);
  browL.rotation.z = -0.26;
  const browR = new THREE.Mesh(browGeo, sharedDarkWoolMat!);
  browR.scale.set(2.4, 0.85, 1.15);
  browR.position.set(0.08, 0.095, 0.025);
  browR.rotation.z = 0.26;
  faceGroup.add(browL, browR);

  // Jagged stitched mouth that opens wide during snarl attacks
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.085, 0.018);
  const mouthSlit = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.028, 0.03),
    sharedMouthSlitMat!
  );
  mouthGroup.add(mouthSlit);

  const stitchGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.044, 5);
  for (let i = -4; i <= 4; i++) {
    const st = new THREE.Mesh(stitchGeo, sharedStitchMat!);
    st.position.set(i * 0.023, 0, 0.016);
    st.rotation.z = i % 2 === 0 ? 0.42 : -0.42;
    mouthGroup.add(st);
  }
  faceGroup.add(mouthGroup);

  return { root, bodyRoot, bodyMat, mouthGroup, browL, browR };
}
