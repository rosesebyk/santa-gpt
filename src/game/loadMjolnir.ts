import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const MJOLNIR_GLB_URL = '/assets/models/mjolnir.glb';
const DEFAULT_TARGET_HEIGHT = 0.96;
const DEFAULT_HANDLE_OFFSET = 0.26;

interface MjolnirTemplateResult {
  root: THREE.Group;
  headCenter: THREE.Vector3;
}

let templatePromise: Promise<MjolnirTemplateResult> | null = null;

/**
 * Loads, normalizes, and caches `/assets/models/mjolnir.glb` once per session.
 * The normalized group places the handle grip near (0, 0, 0), pommel bottom at
 * y = -0.26, and the hammer head up toward y = +0.70 (total height = 0.96).
 */
export function loadMjolnirTemplate(): Promise<MjolnirTemplateResult> {
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<MjolnirTemplateResult>((resolve, reject) => {
    loader.load(
      MJOLNIR_GLB_URL,
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            // Keep viewmodel & projectiles shadow-free for smooth frame rates
            obj.castShadow = false;
            obj.receiveShadow = false;
            obj.userData.sharedAsset = true;
          }
        });

        // Match the orientation and handle centering from the gauntlet viewmodel spec
        model.rotation.z = Math.PI / 2;
        model.updateMatrixWorld(true);

        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
        const scale = DEFAULT_TARGET_HEIGHT / maxDim;
        model.scale.setScalar(scale);
        model.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        model.position.x -= scaledCenter.x;
        model.position.z -= scaledCenter.z;
        model.position.y -= scaledBox.min.y + DEFAULT_HANDLE_OFFSET;
        model.updateMatrixWorld(true);

        // Estimate hammer head center (~78% up from pommel bottom)
        const finalBox = new THREE.Box3().setFromObject(model);
        const finalSize = new THREE.Vector3();
        finalBox.getSize(finalSize);
        const headCenter = new THREE.Vector3(0, finalBox.min.y + finalSize.y * 0.78, 0);

        const root = new THREE.Group();
        root.userData.sharedAsset = true;
        root.add(model);
        resolve({ root, headCenter });
      },
      undefined,
      (err) => {
        templatePromise = null;
        reject(err);
      }
    );
  });

  return templatePromise;
}

export interface CloneMjolnirOptions {
  /** Desired height in world units (defaults to 0.96). */
  targetHeight?: number;
  /** Tune PBR materials so the metallic head reads crisply without an envMap. */
  brightenMetals?: boolean;
  /** Optional subtle cool emissive bounce for dark night scenes. */
  emissiveTintHex?: number;
  emissiveIntensity?: number;
}

/**
 * Returns a fresh `THREE.Group` instance cloned from the cached Mjolnir template.
 * All geometries and texture maps remain marked `userData.sharedAsset = true` so
 * transient callers (like thrown projectiles) do not dispose shared GPU buffers.
 */
export async function cloneMjolnir(
  options: CloneMjolnirOptions = {}
): Promise<{ group: THREE.Group; headCenter: THREE.Vector3 }> {
  const { root, headCenter } = await loadMjolnirTemplate();
  const cloned = root.clone(true);
  const scaleRatio = (options.targetHeight ?? DEFAULT_TARGET_HEIGHT) / DEFAULT_TARGET_HEIGHT;
  if (scaleRatio !== 1) {
    cloned.scale.setScalar(scaleRatio);
  }

  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.userData.sharedAsset = true;

      if (options.brightenMetals && obj.material) {
        const cloneMat = (mat: THREE.Material): THREE.Material => {
          if (!(mat instanceof THREE.MeshStandardMaterial)) return mat;
          const m = mat.clone();
          m.userData.sharedTexture = true;
          const isTexturedStrap = m.name === 'Material.004' || Boolean(m.map);
          const isLeather = m.name === 'Material.003';
          if (!isTexturedStrap && !isLeather) {
            // Cap pure metalness so brushed steel reflects diffuse + specular cleanly
            m.metalness = Math.min(m.metalness, 0.56);
            m.roughness = Math.max(m.roughness, 0.34);
            if (options.emissiveTintHex !== undefined) {
              m.emissive.setHex(options.emissiveTintHex);
              m.emissiveIntensity = options.emissiveIntensity ?? 0.22;
            }
          } else if (isLeather) {
            m.roughness = Math.max(m.roughness, 0.58);
          }
          return m;
        };

        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(cloneMat);
        } else {
          obj.material = cloneMat(obj.material);
        }
      }
    }
  });

  const wrapper = new THREE.Group();
  wrapper.userData.sharedAsset = true;
  wrapper.add(cloned);
  return {
    group: wrapper,
    headCenter: headCenter.clone().multiplyScalar(scaleRatio),
  };
}

/**
 * Safely disposes cloned materials created by `cloneMjolnir({ brightenMetals: true })`
 * without touching shared GLB geometries or embedded textures.
 */
export function disposeClonedMjolnirMaterials(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m && m.userData?.sharedTexture) {
          m.dispose();
        }
      });
    }
  });
}

/**
 * Builds Thoran's custom armored steel gauntlet hand & riveted forearm
 * matching the exact proportions from the Mjolnir gauntlet viewmodel design.
 */
export function buildArmoredGauntletHand(): THREE.Group {
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x76828a,
    roughness: 0.44,
    metalness: 0.52,
  });
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x4c565e,
    roughness: 0.5,
    metalness: 0.45,
  });
  const silverCapMat = new THREE.MeshStandardMaterial({
    color: 0x87939c,
    roughness: 0.38,
    metalness: 0.58,
  });
  const underSleeveMat = new THREE.MeshStandardMaterial({
    color: 0x2e2b30,
    roughness: 0.88,
    metalness: 0.06,
  });

  const handGroup = new THREE.Group();
  handGroup.position.set(0.01, 0.04, 0);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.145, 0.105), underSleeveMat);
  palm.position.set(0.025, 0, 0);
  handGroup.add(palm);

  const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.145, 0.112), steelMat);
  backPlate.position.set(0.072, 0, 0);
  backPlate.rotation.z = -0.08;
  handGroup.add(backPlate);

  [0.056, 0.019, -0.019, -0.056].forEach((fy) => {
    const fGroup = new THREE.Group();
    fGroup.position.set(0.052, fy, 0.045);

    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.031, 0.036), steelMat);
    seg1.position.set(-0.02, 0, 0.015);
    seg1.rotation.y = 0.35;
    fGroup.add(seg1);

    const kSpike = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.028, 6), silverCapMat);
    kSpike.position.set(0.01, 0, 0.025);
    kSpike.rotation.x = Math.PI / 2;
    fGroup.add(kSpike);

    const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.028, 0.032), steelDarkMat);
    seg2.position.set(-0.072, 0, -0.012);
    seg2.rotation.y = -0.55;
    fGroup.add(seg2);

    handGroup.add(fGroup);
  });

  const thumb1 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.036, 0.04), steelMat);
  thumb1.position.set(-0.02, 0.07, -0.042);
  thumb1.rotation.set(0.3, -0.4, 0.35);
  handGroup.add(thumb1);

  const thumb2 = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.03, 0.034), steelDarkMat);
  thumb2.position.set(-0.055, 0.065, 0.005);
  thumb2.rotation.set(0, 0.6, 0.2);
  handGroup.add(thumb2);

  const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.088, 0.085, 10), steelMat);
  wristCuff.position.set(0.04, -0.115, 0);
  wristCuff.rotation.z = 0.28;
  handGroup.add(wristCuff);

  const wristSpike = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 6), silverCapMat);
  wristSpike.position.set(0.118, -0.095, 0.035);
  wristSpike.rotation.z = -1.1;
  handGroup.add(wristSpike);

  const forearmGroup = new THREE.Group();
  forearmGroup.position.set(0.095, -0.25, 0);
  forearmGroup.rotation.z = 0.38;

  const sleeveCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.078, 0.098, 0.32, 12),
    underSleeveMat
  );
  forearmGroup.add(sleeveCore);

  [0.08, -0.01, -0.1].forEach((py, i) => {
    const rTop = 0.084 + i * 0.008;
    const rBot = 0.092 + i * 0.008;
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, 0.078, 10),
      i % 2 === 0 ? steelMat : steelDarkMat
    );
    plate.position.y = py;
    forearmGroup.add(plate);

    [-0.075, 0.075].forEach((rz) => {
      const riv = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), silverCapMat);
      riv.position.set(rBot * 0.86, py, rz * 0.55);
      forearmGroup.add(riv);
    });
  });

  handGroup.add(forearmGroup);
  return handGroup;
}
