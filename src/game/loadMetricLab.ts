import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface LoadedMetricLab {
  group: THREE.Group;
  size: THREE.Vector3;
  center: THREE.Vector3;
}

const METRIC_LAB_URL = '/assets/models/metric_lab.glb';

let cachedTemplatePromise: Promise<THREE.Group> | null = null;

function loadMetricLabTemplate(): Promise<THREE.Group> {
  if (cachedTemplatePromise) return cachedTemplatePromise;

  const loader = new GLTFLoader();
  cachedTemplatePromise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(
      METRIC_LAB_URL,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.userData.sharedAsset = true;
            obj.receiveShadow = true;
            // Keep shadows crisp without overloading GPU on dense lab props
            obj.castShadow = false;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
                m.userData.sharedTexture = true;
                if (m.map) {
                  m.map.colorSpace = THREE.SRGBColorSpace;
                  m.map.needsUpdate = true;
                }
                if (m.emissiveMap) {
                  m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
                  m.emissiveMap.needsUpdate = true;
                }
                // Slightly boost environment reflections on matte/brushed dark lab surfaces
                if (!m.transparent) {
                  m.envMapIntensity = Math.max(m.envMapIntensity ?? 1, 1.35);
                }
              }
            });
          }
        });
        resolve(root);
      },
      undefined,
      (err) => {
        cachedTemplatePromise = null;
        reject(err);
      }
    );
  });

  return cachedTemplatePromise;
}

export function createMetricLabEnv(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x162438);

  const pGeo = new THREE.PlaneGeometry(12, 8);
  const topMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide });
  const topL = new THREE.Mesh(pGeo, topMat);
  topL.position.set(0, 6, 0);
  topL.rotation.x = Math.PI / 2;
  envScene.add(topL);

  const warmMat = new THREE.MeshBasicMaterial({ color: 0xffedd5, side: THREE.DoubleSide });
  const warmL = new THREE.Mesh(pGeo, warmMat);
  warmL.position.set(6, 2, 4);
  warmL.lookAt(0, 0, 0);
  envScene.add(warmL);

  const coolMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
  const coolL = new THREE.Mesh(pGeo, coolMat);
  coolL.position.set(-6, 2, -4);
  coolL.lookAt(0, 0, 0);
  envScene.add(coolL);

  const envRT = pmrem.fromScene(envScene, 0.04);
  pGeo.dispose();
  topMat.dispose();
  warmMat.dispose();
  coolMat.dispose();
  pmrem.dispose();
  return envRT;
}

/**
 * Clones the loaded Metric Lab 3D model scaled up generously for first-person
 * hero traversal and Sock Monster combat, placing the main lab floor cleanly at y = 0.
 */
export async function cloneMetricLab(scaleFactor = 3.2): Promise<LoadedMetricLab> {
  const template = await loadMetricLabTemplate();
  const group = template.clone(true);

  group.scale.setScalar(scaleFactor);
  // Raw floor surface sits at y = 0.03; shifting by -0.03 * scaleFactor places main floor at y = 0
  group.position.set(0, -0.03 * scaleFactor, 0);
  group.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.userData.sharedAsset = true;
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => m.clone());
      } else if (obj.material) {
        obj.material = obj.material.clone();
      }
    }
  });

  return { group, size, center };
}

export function disposeClonedMetricLabMaterials(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => m?.dispose());
    }
  });
}
