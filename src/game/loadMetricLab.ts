import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface LoadedMetricLab {
  group: THREE.Group;
  size: THREE.Vector3;
  center: THREE.Vector3;
  spatialGrid: LabSpatialGrid;
}

const METRIC_LAB_URL = '/assets/models/metric_lab.glb';

let cachedTemplatePromise: Promise<THREE.Group> | null = null;
const cachedSpatialGrids = new Map<number, LabSpatialGrid>();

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
            // Metric Lab relies on baked PBR lighting, PMREM reflections & contact shadows for smooth FPS
            obj.receiveShadow = false;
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

/**
 * Baked 2D XZ spatial triangle grid for Metric Lab.
 * Replaces expensive brute-force Three.js Raycaster traversals across 138k+ triangles
 * with O(1) cell lookups and allocation-free typed-array intersection math.
 */
export class LabSpatialGrid {
  private readonly cellSize = 1.6;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly cols: number;
  private readonly rows: number;

  private readonly v0x: Float32Array;
  private readonly v0y: Float32Array;
  private readonly v0z: Float32Array;
  private readonly v1x: Float32Array;
  private readonly v1y: Float32Array;
  private readonly v1z: Float32Array;
  private readonly v2x: Float32Array;
  private readonly v2y: Float32Array;
  private readonly v2z: Float32Array;
  private readonly triMinY: Float32Array;
  private readonly triMaxY: Float32Array;
  private readonly triNx: Float32Array;
  private readonly triNz: Float32Array;

  private readonly floorCellStart: Int32Array;
  private readonly floorCellEnd: Int32Array;
  private readonly floorIndices: Uint32Array;

  private readonly wallCellStart: Int32Array;
  private readonly wallCellEnd: Int32Array;
  private readonly wallIndices: Uint32Array;

  private readonly visitStamp: Uint32Array;
  private stamp = 1;

  constructor(group: THREE.Group, bounds: THREE.Box3) {
    this.minX = bounds.min.x - 1.0;
    this.minZ = bounds.min.z - 1.0;
    const maxX = bounds.max.x + 1.0;
    const maxZ = bounds.max.z + 1.0;
    this.cols = Math.max(1, Math.ceil((maxX - this.minX) / this.cellSize));
    this.rows = Math.max(1, Math.ceil((maxZ - this.minZ) / this.cellSize));
    const numCells = this.cols * this.rows;

    // Pass 1: count triangles
    let totalTris = 0;
    const meshList: { mesh: THREE.Mesh; isGlass: boolean; triCount: number }[] = [];
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const geom = obj.geometry;
        const pos = geom.attributes.position;
        if (!pos) return;
        const triCount = geom.index ? Math.floor(geom.index.count / 3) : Math.floor(pos.count / 3);
        if (triCount <= 0) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const isGlass = mats.some(
          (m) => m && (m.transparent || /Stasis_glass/i.test(m.name || ''))
        );
        meshList.push({ mesh: obj, isGlass, triCount });
        totalTris += triCount;
      }
    });

    this.v0x = new Float32Array(totalTris);
    this.v0y = new Float32Array(totalTris);
    this.v0z = new Float32Array(totalTris);
    this.v1x = new Float32Array(totalTris);
    this.v1y = new Float32Array(totalTris);
    this.v1z = new Float32Array(totalTris);
    this.v2x = new Float32Array(totalTris);
    this.v2y = new Float32Array(totalTris);
    this.v2z = new Float32Array(totalTris);
    this.triMinY = new Float32Array(totalTris);
    this.triMaxY = new Float32Array(totalTris);
    this.triNx = new Float32Array(totalTris);
    this.triNz = new Float32Array(totalTris);
    this.visitStamp = new Uint32Array(totalTris);

    const floorBuckets: number[][] = Array.from({ length: numCells }, () => []);
    const wallBuckets: number[][] = Array.from({ length: numCells }, () => []);

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const norm = new THREE.Vector3();

    let tIdx = 0;
    let totalFloorRefs = 0;
    let totalWallRefs = 0;

    for (const entry of meshList) {
      const { mesh, isGlass, triCount } = entry;
      const geom = mesh.geometry;
      const pos = geom.attributes.position;
      const index = geom.index;
      const matW = mesh.matrixWorld;

      for (let i = 0; i < triCount; i++) {
        const i0 = index ? index.getX(i * 3) : i * 3;
        const i1 = index ? index.getX(i * 3 + 1) : i * 3 + 1;
        const i2 = index ? index.getX(i * 3 + 2) : i * 3 + 2;

        a.fromBufferAttribute(pos, i0).applyMatrix4(matW);
        b.fromBufferAttribute(pos, i1).applyMatrix4(matW);
        c.fromBufferAttribute(pos, i2).applyMatrix4(matW);

        ab.subVectors(b, a);
        ac.subVectors(c, a);
        norm.crossVectors(ab, ac);
        const nLen = norm.length();
        if (nLen < 1e-8) continue;
        norm.multiplyScalar(1 / nLen);

        const idx = tIdx++;
        this.v0x[idx] = a.x;
        this.v0y[idx] = a.y;
        this.v0z[idx] = a.z;
        this.v1x[idx] = b.x;
        this.v1y[idx] = b.y;
        this.v1z[idx] = b.z;
        this.v2x[idx] = c.x;
        this.v2y[idx] = c.y;
        this.v2z[idx] = c.z;
        this.triMinY[idx] = Math.min(a.y, b.y, c.y);
        this.triMaxY[idx] = Math.max(a.y, b.y, c.y);
        this.triNx[idx] = norm.x;
        this.triNz[idx] = norm.z;

        const absNy = Math.abs(norm.y);
        const isFloor = !isGlass && absNy >= 0.35;
        const isWall = absNy <= 0.72;
        if (!isFloor && !isWall) continue;

        const minTx = Math.min(a.x, b.x, c.x);
        const maxTx = Math.max(a.x, b.x, c.x);
        const minTz = Math.min(a.z, b.z, c.z);
        const maxTz = Math.max(a.z, b.z, c.z);

        const c0 = Math.max(0, Math.min(this.cols - 1, Math.floor((minTx - this.minX) / this.cellSize)));
        const c1 = Math.max(0, Math.min(this.cols - 1, Math.floor((maxTx - this.minX) / this.cellSize)));
        const r0 = Math.max(0, Math.min(this.rows - 1, Math.floor((minTz - this.minZ) / this.cellSize)));
        const r1 = Math.max(0, Math.min(this.rows - 1, Math.floor((maxTz - this.minZ) / this.cellSize)));

        for (let r = r0; r <= r1; r++) {
          const rowOff = r * this.cols;
          for (let col = c0; col <= c1; col++) {
            const cell = rowOff + col;
            if (isFloor) {
              floorBuckets[cell].push(idx);
              totalFloorRefs++;
            }
            if (isWall) {
              wallBuckets[cell].push(idx);
              totalWallRefs++;
            }
          }
        }
      }
    }

    // Flatten CSR grids for compact, zero-allocation queries
    this.floorCellStart = new Int32Array(numCells);
    this.floorCellEnd = new Int32Array(numCells);
    this.floorIndices = new Uint32Array(totalFloorRefs);
    let fCursor = 0;
    for (let cell = 0; cell < numCells; cell++) {
      this.floorCellStart[cell] = fCursor;
      const list = floorBuckets[cell];
      for (let k = 0; k < list.length; k++) {
        this.floorIndices[fCursor++] = list[k];
      }
      this.floorCellEnd[cell] = fCursor;
    }

    this.wallCellStart = new Int32Array(numCells);
    this.wallCellEnd = new Int32Array(numCells);
    this.wallIndices = new Uint32Array(totalWallRefs);
    let wCursor = 0;
    for (let cell = 0; cell < numCells; cell++) {
      this.wallCellStart[cell] = wCursor;
      const list = wallBuckets[cell];
      for (let k = 0; k < list.length; k++) {
        this.wallIndices[wCursor++] = list[k];
      }
      this.wallCellEnd[cell] = wCursor;
    }
  }

  private nextStamp(): number {
    this.stamp++;
    if (this.stamp >= 0xfffffffe) {
      this.visitStamp.fill(0);
      this.stamp = 1;
    }
    return this.stamp;
  }

  private getCellIndex(x: number, z: number): number {
    const col = Math.floor((x - this.minX) / this.cellSize);
    const row = Math.floor((z - this.minZ) / this.cellSize);
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return -1;
    return row * this.cols + col;
  }

  public queryFloorY(x: number, z: number, refY: number, maxStepUp = 1.25): number {
    const cell = this.getCellIndex(x, z);
    if (cell < 0) return 0;

    const startY = refY + maxStepUp;
    const start = this.floorCellStart[cell];
    const end = this.floorCellEnd[cell];
    let bestY = 0;
    let found = false;

    for (let k = start; k < end; k++) {
      const t = this.floorIndices[k];
      if (this.triMinY[t] > startY || this.triMaxY[t] < -0.25) continue;

      const ax = this.v0x[t];
      const az = this.v0z[t];
      const bx = this.v1x[t];
      const bz = this.v1z[t];
      const cx = this.v2x[t];
      const cz = this.v2z[t];

      const v0x = bx - ax;
      const v0z = bz - az;
      const v1x = cx - ax;
      const v1z = cz - az;
      const denom = v0x * v1z - v1x * v0z;
      if (Math.abs(denom) < 1e-6) continue;

      const px = x - ax;
      const pz = z - az;
      const invDenom = 1 / denom;
      const u = (px * v1z - v1x * pz) * invDenom;
      const v = (v0x * pz - px * v0z) * invDenom;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;

      const w = 1 - u - v;
      const hitY = w * this.v0y[t] + u * this.v1y[t] + v * this.v2y[t];
      if (hitY >= -0.2 && hitY <= startY && (!found || hitY > bestY)) {
        bestY = hitY;
        found = true;
      }
    }

    return found ? Math.max(0, bestY) : 0;
  }

  public queryCeilingY(x: number, z: number, feetY: number): number {
    const cell = this.getCellIndex(x, z);
    if (cell < 0) return 20.5;

    const startY = feetY + 1.0;
    const start = this.floorCellStart[cell];
    const end = this.floorCellEnd[cell];
    let bestY = 20.5;

    for (let k = start; k < end; k++) {
      const t = this.floorIndices[k];
      if (this.triMaxY[t] <= startY + 0.2 || this.triMinY[t] >= bestY) continue;

      const ax = this.v0x[t];
      const az = this.v0z[t];
      const bx = this.v1x[t];
      const bz = this.v1z[t];
      const cx = this.v2x[t];
      const cz = this.v2z[t];

      const v0x = bx - ax;
      const v0z = bz - az;
      const v1x = cx - ax;
      const v1z = cz - az;
      const denom = v0x * v1z - v1x * v0z;
      if (Math.abs(denom) < 1e-6) continue;

      const px = x - ax;
      const pz = z - az;
      const invDenom = 1 / denom;
      const u = (px * v1z - v1x * pz) * invDenom;
      const v = (v0x * pz - px * v0z) * invDenom;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;

      const w = 1 - u - v;
      const hitY = w * this.v0y[t] + u * this.v1y[t] + v * this.v2y[t];
      if (hitY > startY + 0.2 && hitY < bestY) {
        bestY = hitY;
      }
    }

    return bestY;
  }

  /**
   * Resolves horizontal capsule vs wall/console/reactor collision by slicing solid wall
   * triangles at torso height (pos.y + 1.32) into exact 2D XZ line segments.
   */
  public resolveHorizontalCollision(pos: THREE.Vector3, radius: number): boolean {
    let collided = false;
    const sliceY = pos.y + 1.32;
    const rSq = radius * radius;
    const padR = radius + 0.12;

    for (let pass = 0; pass < 2; pass++) {
      let pushedThisPass = false;
      const stamp = this.nextStamp();

      const c0 = Math.max(0, Math.min(this.cols - 1, Math.floor((pos.x - padR - this.minX) / this.cellSize)));
      const c1 = Math.max(0, Math.min(this.cols - 1, Math.floor((pos.x + padR - this.minX) / this.cellSize)));
      const r0 = Math.max(0, Math.min(this.rows - 1, Math.floor((pos.z - padR - this.minZ) / this.cellSize)));
      const r1 = Math.max(0, Math.min(this.rows - 1, Math.floor((pos.z + padR - this.minZ) / this.cellSize)));

      for (let row = r0; row <= r1; row++) {
        const rowOff = row * this.cols;
        for (let col = c0; col <= c1; col++) {
          const cell = rowOff + col;
          const start = this.wallCellStart[cell];
          const end = this.wallCellEnd[cell];

          for (let k = start; k < end; k++) {
            const t = this.wallIndices[k];
            if (this.visitStamp[t] === stamp) continue;
            this.visitStamp[t] = stamp;

            if (sliceY < this.triMinY[t] || sliceY > this.triMaxY[t]) continue;

            const ay = this.v0y[t];
            const by = this.v1y[t];
            const cy = this.v2y[t];
            const da = ay - sliceY;
            const db = by - sliceY;
            const dc = cy - sliceY;

            let p0x = 0;
            let p0z = 0;
            let p1x = 0;
            let p1z = 0;
            let count = 0;

            if ((da <= 0 && db >= 0) || (da >= 0 && db <= 0)) {
              const denom = da - db;
              if (Math.abs(denom) > 1e-6) {
                const frac = da / denom;
                p0x = this.v0x[t] + frac * (this.v1x[t] - this.v0x[t]);
                p0z = this.v0z[t] + frac * (this.v1z[t] - this.v0z[t]);
                count = 1;
              }
            }
            if ((db <= 0 && dc >= 0) || (db >= 0 && dc <= 0)) {
              const denom = db - dc;
              if (Math.abs(denom) > 1e-6) {
                const frac = db / denom;
                const ix = this.v1x[t] + frac * (this.v2x[t] - this.v1x[t]);
                const iz = this.v1z[t] + frac * (this.v2z[t] - this.v1z[t]);
                if (count === 0) {
                  p0x = ix;
                  p0z = iz;
                  count = 1;
                } else {
                  p1x = ix;
                  p1z = iz;
                  count = 2;
                }
              }
            }
            if (count < 2 && ((dc <= 0 && da >= 0) || (dc >= 0 && da <= 0))) {
              const denom = dc - da;
              if (Math.abs(denom) > 1e-6) {
                const frac = dc / denom;
                const ix = this.v2x[t] + frac * (this.v0x[t] - this.v2x[t]);
                const iz = this.v2z[t] + frac * (this.v0z[t] - this.v2z[t]);
                if (count === 0) {
                  p0x = ix;
                  p0z = iz;
                  count = 1;
                } else {
                  p1x = ix;
                  p1z = iz;
                  count = 2;
                }
              }
            }
            if (count < 2) continue;

            // Closest point on 2D segment (p0 -> p1) to (pos.x, pos.z)
            const segX = p1x - p0x;
            const segZ = p1z - p0z;
            const segLenSq = segX * segX + segZ * segZ;
            let cx = p0x;
            let cz = p0z;
            if (segLenSq > 1e-8) {
              const proj = Math.max(0, Math.min(1, ((pos.x - p0x) * segX + (pos.z - p0z) * segZ) / segLenSq));
              cx = p0x + segX * proj;
              cz = p0z + segZ * proj;
            }

            const dx = pos.x - cx;
            const dz = pos.z - cz;
            const dSq = dx * dx + dz * dz;
            if (dSq < rSq) {
              if (dSq > 1e-8) {
                const d = Math.sqrt(dSq);
                const push = radius - d;
                pos.x += (dx / d) * push;
                pos.z += (dz / d) * push;
              } else {
                const nLen = Math.hypot(this.triNx[t], this.triNz[t]) || 1;
                pos.x += (this.triNx[t] / nLen) * radius;
                pos.z += (this.triNz[t] / nLen) * radius;
              }
              collided = true;
              pushedThisPass = true;
            }
          }
        }
      }
      if (!pushedThisPass) break;
    }

    return collided;
  }

  /**
   * Checks whether a 3D segment (e.g. projectile step) hits any Metric Lab wall, ceiling, or floor.
   * Writes the intersection point into `outHit` when blocked.
   */
  public isSegmentBlocked(from: THREE.Vector3, to: THREE.Vector3, outHit: THREE.Vector3): boolean {
    const dirX = to.x - from.x;
    const dirY = to.y - from.y;
    const dirZ = to.z - from.z;
    const segLenSq = dirX * dirX + dirY * dirY + dirZ * dirZ;
    if (segLenSq < 1e-6) return false;

    const minX = Math.min(from.x, to.x) - 0.1;
    const maxX = Math.max(from.x, to.x) + 0.1;
    const minY = Math.min(from.y, to.y) - 0.1;
    const maxY = Math.max(from.y, to.y) + 0.1;
    const minZ = Math.min(from.z, to.z) - 0.1;
    const maxZ = Math.max(from.z, to.z) + 0.1;

    const c0 = Math.max(0, Math.min(this.cols - 1, Math.floor((minX - this.minX) / this.cellSize)));
    const c1 = Math.max(0, Math.min(this.cols - 1, Math.floor((maxX - this.minX) / this.cellSize)));
    const r0 = Math.max(0, Math.min(this.rows - 1, Math.floor((minZ - this.minZ) / this.cellSize)));
    const r1 = Math.max(0, Math.min(this.rows - 1, Math.floor((maxZ - this.minZ) / this.cellSize)));

    const stamp = this.nextStamp();
    let bestT = 1.0001;

    for (let row = r0; row <= r1; row++) {
      const rowOff = row * this.cols;
      for (let col = c0; col <= c1; col++) {
        const cell = rowOff + col;

        // Check both wall and floor buckets for full solid coverage
        for (let bType = 0; bType < 2; bType++) {
          const start = bType === 0 ? this.wallCellStart[cell] : this.floorCellStart[cell];
          const end = bType === 0 ? this.wallCellEnd[cell] : this.floorCellEnd[cell];
          const indices = bType === 0 ? this.wallIndices : this.floorIndices;

          for (let k = start; k < end; k++) {
            const t = indices[k];
            if (this.visitStamp[t] === stamp) continue;
            this.visitStamp[t] = stamp;

            if (this.triMaxY[t] < minY || this.triMinY[t] > maxY) continue;

            // Moller-Trumbore double-sided segment intersection (0 <= hitT <= 1)
            const ax = this.v0x[t];
            const ay = this.v0y[t];
            const az = this.v0z[t];
            const e1x = this.v1x[t] - ax;
            const e1y = this.v1y[t] - ay;
            const e1z = this.v1z[t] - az;
            const e2x = this.v2x[t] - ax;
            const e2y = this.v2y[t] - ay;
            const e2z = this.v2z[t] - az;

            const px = dirY * e2z - dirZ * e2y;
            const py = dirZ * e2x - dirX * e2z;
            const pz = dirX * e2y - dirY * e2x;
            const det = e1x * px + e1y * py + e1z * pz;
            if (Math.abs(det) < 1e-7) continue;

            const invDet = 1 / det;
            const tvecX = from.x - ax;
            const tvecY = from.y - ay;
            const tvecZ = from.z - az;
            const u = (tvecX * px + tvecY * py + tvecZ * pz) * invDet;
            if (u < 0 || u > 1) continue;

            const qx = tvecY * e1z - tvecZ * e1y;
            const qy = tvecZ * e1x - tvecX * e1z;
            const qz = tvecX * e1y - tvecY * e1x;
            const v = (dirX * qx + dirY * qy + dirZ * qz) * invDet;
            if (v < 0 || u + v > 1) continue;

            const hitT = (e2x * qx + e2y * qy + e2z * qz) * invDet;
            if (hitT >= 0 && hitT < bestT) {
              bestT = hitT;
            }
          }
        }
      }
    }

    if (bestT <= 1.0) {
      outHit.set(
        from.x + dirX * bestT,
        from.y + dirY * bestT,
        from.z + dirZ * bestT
      );
      return true;
    }
    return false;
  }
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
 * hero traversal and Sock Monster combat, placing the main lab floor cleanly at y = 0,
 * and returns the cached O(1) spatial collision grid for zero-lag gameplay.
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
      obj.receiveShadow = false;
      obj.castShadow = false;
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => m.clone());
      } else if (obj.material) {
        obj.material = obj.material.clone();
      }
    }
  });

  let spatialGrid = cachedSpatialGrids.get(scaleFactor);
  if (!spatialGrid) {
    spatialGrid = new LabSpatialGrid(group, box);
    cachedSpatialGrids.set(scaleFactor, spatialGrid);
  }

  return { group, size, center, spatialGrid };
}

export function disposeClonedMetricLabMaterials(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => m?.dispose());
    }
  });
}
