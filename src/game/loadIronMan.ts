import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const IRON_MAN_GLB_URL = '/assets/models/iron_man.glb';
const DEFAULT_TARGET_HEIGHT = 2.18;

let templatePromise: Promise<THREE.Group> | null = null;
const cleanedTextureCache = new WeakMap<THREE.Texture, THREE.CanvasTexture>();

function cleanArmorTexture(tex: THREE.Texture): THREE.Texture {
  const cached = cleanedTextureCache.get(tex);
  if (cached) return cached;

  const img = tex.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | { width?: number; height?: number }
    | undefined;
  if (!img || typeof document === 'undefined') return tex;

  const cw = (img as { width?: number }).width || 512;
  const ch = (img as { height?: number }).height || 512;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return tex;

  try {
    ctx.drawImage(img as CanvasImageSource, 0, 0, cw, ch);
    const imgData = ctx.getImageData(0, 0, cw, ch);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      // Clean soot/grime on crimson & titanium gold plates while keeping dark inner joints
      if (r > b + 18 && maxC > 48) {
        if (g < r * 0.45 && b < r * 0.45) {
          r = Math.min(200, Math.max(r * 0.92, 92));
          g = Math.min(22, g * 0.38);
          b = Math.min(20, b * 0.35);
        } else if (g > r * 0.52 && b < g * 0.85) {
          r = Math.min(220, Math.max(r * 0.95, 145));
          g = Math.min(175, Math.max(g * 0.92, 108));
          b = Math.min(60, b * 0.52);
        }
      } else if (sat < 0.22 && maxC > 65 && maxC < 165) {
        r = Math.min(220, r * 0.98);
        g = Math.min(220, g * 0.98);
        b = Math.min(225, b * 1.02);
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    return tex;
  }

  const cleanTex = new THREE.CanvasTexture(canvas);
  cleanTex.flipY = tex.flipY;
  cleanTex.colorSpace = THREE.SRGBColorSpace;
  cleanTex.wrapS = tex.wrapS;
  cleanTex.wrapT = tex.wrapT;
  cleanTex.needsUpdate = true;
  cleanedTextureCache.set(tex, cleanTex);
  return cleanTex;
}

/**
 * Generates a lightweight 5-softbox studio PMREM environment texture for
 * glossy metallic reflections on Iron Man Mark 7 and Mjolnir.
 * Callers own and must dispose the returned RenderTarget on unmount.
 */
export function createStudioSoftboxEnv(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x070a12);

  const addSoftbox = (color: number, w: number, h: number, pos: THREE.Vector3) => {
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    plane.position.copy(pos);
    plane.lookAt(0, 0, 0);
    envScene.add(plane);
    return plane;
  };

  const boxes = [
    addSoftbox(0xffffff, 8, 8, new THREE.Vector3(0, 11, 2)),
    addSoftbox(0xffe8c2, 7, 9, new THREE.Vector3(9, 4, 8)),
    addSoftbox(0x93c5fd, 7, 9, new THREE.Vector3(-9, 3, 6)),
    addSoftbox(0xf59e0b, 8, 5, new THREE.Vector3(0, 5, -10)),
    addSoftbox(0x38bdf8, 5, 5, new THREE.Vector3(-6, -4, -8)),
  ];

  const envRT = pmremGenerator.fromScene(envScene, 0.035);
  boxes.forEach((b) => {
    b.geometry.dispose();
    (b.material as THREE.Material).dispose();
  });
  pmremGenerator.dispose();
  return envRT;
}

/**
 * Loads, cleans textures, and normalizes `/assets/models/iron_man.glb` once per session.
 * The normalized group centers X/Z at 0 and rests feet flush at y = 0.
 */
export function loadIronManTemplate(): Promise<THREE.Group> {
  if (templatePromise) return templatePromise;

  const loader = new GLTFLoader();
  templatePromise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(
      IRON_MAN_GLB_URL,
      (gltf) => {
        const model = gltf.scene;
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
        model.position.y -= scaledBox.min.y;
        model.updateMatrixWorld(true);

        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false;
            obj.receiveShadow = false;
            obj.userData.sharedAsset = true;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (m instanceof THREE.MeshStandardMaterial && m.map) {
                m.map = cleanArmorTexture(m.map);
                m.needsUpdate = true;
              }
            });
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

export async function cloneIronMan(targetHeight = DEFAULT_TARGET_HEIGHT): Promise<THREE.Group> {
  const root = await loadIronManTemplate();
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
          m.roughnessMap = null;
          m.roughness = 0.2;
          m.metalness = 0.78;
          m.envMapIntensity = 1.25;
          if ('clearcoat' in m) {
            (m as THREE.MeshPhysicalMaterial).clearcoat = 1.0;
            (m as THREE.MeshPhysicalMaterial).clearcoatRoughness = 0.06;
          }
          m.emissiveIntensity = 1.5;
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

export function disposeClonedIronManMaterials(group: THREE.Object3D): void {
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
