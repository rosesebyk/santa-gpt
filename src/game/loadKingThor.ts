import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const KING_THOR_GLB_URL = '/assets/models/king_thor.glb';
const DEFAULT_TARGET_HEIGHT = 2.18;

let templatePromise: Promise<THREE.Group> | null = null;

/**
 * Loads and normalizes `/assets/models/king_thor.glb` once per session.
 * Scales by vertical height (`size.y`) so King Thor stands the exact same height
 * as Iron Man on the pedestal, centered on X/Z with boots flush at y = 0.
 */
export function loadKingThorTemplate(): Promise<THREE.Group> {
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(
      KING_THOR_GLB_URL,
      (gltf) => {
        const model = gltf.scene;
        model.updateMatrixWorld(true);

        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const heightDim = rawSize.y || Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
        const scale = DEFAULT_TARGET_HEIGHT / heightDim;
        model.scale.setScalar(scale);
        model.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        model.position.x -= scaledCenter.x;
        model.position.z -= scaledCenter.z;
        model.position.y -= scaledBox.min.y;
        model.updateMatrixWorld(true);

        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false;
            obj.receiveShadow = false;
            obj.userData.sharedAsset = true;
          }
        });

        const root = new THREE.Group();
        root.userData.sharedAsset = true;
        root.add(model);
        resolve(root);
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

export async function cloneKingThor(targetHeight = DEFAULT_TARGET_HEIGHT): Promise<THREE.Group> {
  const root = await loadKingThorTemplate();
  const cloned = root.clone(true);
  const ratio = targetHeight / DEFAULT_TARGET_HEIGHT;
  if (ratio !== 1) {
    cloned.scale.setScalar(ratio);
  }

  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.userData.sharedAsset = true;

      if (obj.material) {
        const cloneMat = (mat: THREE.Material): THREE.Material => {
          if (!(mat instanceof THREE.MeshStandardMaterial)) return mat;
          const m = mat.clone();
          m.userData.sharedTexture = true;
          m.side = THREE.DoubleSide;
          m.envMapIntensity = 1.15;
          if (m.name.includes('Hair')) {
            // Cutout transparency prevents hair card depth-sorting flicker while spinning
            m.alphaTest = 0.2;
            m.transparent = false;
            m.depthWrite = true;
          } else if (m.name.includes('Equip_06') && m.transparent) {
            m.alphaTest = 0.08;
          }
          m.needsUpdate = true;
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
  return wrapper;
}

export function disposeClonedKingThorMaterials(group: THREE.Object3D): void {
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
