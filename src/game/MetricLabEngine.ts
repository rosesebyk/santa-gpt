import * as THREE from 'three';
import type { HeroId, HudSnapshot } from '../data/storyData';
import { audioFx } from './audioFx';
import {
  buildArmoredGauntletHand,
  cloneMjolnir,
  disposeClonedMjolnirMaterials,
} from './loadMjolnir';
import { createRealisticSockMonster } from './createSockMonsterMesh';
import {
  createIrumbuGauntletViewmodel,
  type IrumbuGauntletParts,
} from './createIrumbuGauntletViewmodel';
import {
  cloneMetricLab,
  createMetricLabEnv,
  disposeClonedMetricLabMaterials,
  type LabSpatialGrid,
} from './loadMetricLab';
import {
  createHammerRuneTexture,
  createRadialTexture,
} from './proceduralTextures';

interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

interface SockMonster {
  mesh: THREE.Group;
  bodyRoot: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  mouthGroup: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  baseColor: number;
  homeX: number;
  homeZ: number;
  hp: number;
  maxHp: number;
  attackCd: number;
  hitFlash: number;
  snarlTime: number;
  dead: boolean;
  patrolAngle: number;
  hopPhase: number;
  steerSign: 1 | -1;
}

interface Projectile {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  dmg: number;
  life: number;
  fromPlayer: boolean;
}

interface VfxItem {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  scaleGrow?: number;
}

export interface LabEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onDialogue: (speaker: string, text: string) => void;
  onDamage: () => void;
  onHitConfirm?: (isKill: boolean) => void;
  onVictory: () => void;
  onDefeat: () => void;
  onPauseRequest: () => void;
  onContextLost: (lost: boolean) => void;
}

// Zoomed 3.2x Metric Lab interior bounds: x in [-18, 18], z in [-25.9, 28.2], ceiling ~ 21
const LAB_SCALE = 3.2;

const LAB_COLLIDERS: BoxCollider[] = [
  // Central Stasis Reactor Core & Base
  { minX: -4.9, maxX: 4.9, minZ: -12.8, maxZ: -1.8, maxY: 16.5 },
  // Left workstation monitor desk
  { minX: -12.0, maxX: -3.6, minZ: 8.4, maxZ: 11.4, maxY: 5.5 },
  // Right console bay / lab bench
  { minX: 9.8, maxX: 14.2, minZ: -24.5, maxZ: 14.0, maxY: 8.6 },
];

const LAB_SOCK_COORDS: [number, number][] = [
  [-7.2, 5.5],
  [5.4, 5.0],
  [-10.5, -2.5],
  [5.8, -5.5],
  [-10.8, -11.5],
  [6.2, -13.5],
  [-6.5, -19.5],
  [4.8, -19.5],
];

export class MetricLabEngine {
  private canvas: HTMLCanvasElement;
  private hero: HeroId;
  private callbacks: LabEngineCallbacks;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private envRT: THREE.WebGLRenderTarget;

  private hammerRuneTex: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;
  private haloTex: THREE.CanvasTexture;
  private cyanGlowTex: THREE.CanvasTexture;

  private labGroup: THREE.Group | null = null;
  private labGrid: LabSpatialGrid | null = null;
  private stasisRing: THREE.Mesh | null = null;
  private isSoftwareGl = false;

  // Scratch vectors reused each frame to avoid GC stalls in animate()
  private readonly _fwd = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _move = new THREE.Vector3();
  private readonly _dir = new THREE.Vector3();
  private readonly _lookDir = new THREE.Vector3();
  private readonly _prevPos = new THREE.Vector3();
  private readonly _midPos = new THREE.Vector3();
  private readonly _wallHit = new THREE.Vector3();

  private playerGroup: THREE.Group | null = null;
  private viewmodelGroup: THREE.Group | null = null;
  private vmGlowRing: THREE.Group | null = null;
  private vmLight: THREE.PointLight | null = null;
  private vmHammerSlot: THREE.Group | null = null;
  private vmHammerFallback: THREE.Group | null = null;
  private mjolnirVmModel: THREE.Group | null = null;
  private mjolnirVmHeadCenter = new THREE.Vector3(0, 0.49, 0);
  private mjolnirProjTemplate: THREE.Group | null = null;
  private irumbuParts: IrumbuGauntletParts | null = null;
  private irumbuFireTime = -1;

  private enemies: SockMonster[] = [];
  private projectiles: Projectile[] = [];
  private vfxList: VfxItem[] = [];

  private mode: 'playing' | 'paused' | 'ended' = 'playing';
  private disposed = false;
  private rafId = 0;
  private lastHudKey = '';
  private lastTime = performance.now();
  private elapsedTime = 0;

  private camYaw = 0;
  private camPitch = 0.03;
  private targetCamYaw = 0;
  private targetCamPitch = 0.03;
  private camRoll = 0;
  private draggingCam = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private keys: Record<string, boolean> = {};

  private hp = 100;
  private maxHp = 100;
  private energy = 0;
  private stamina = 100;
  private sprintExhausted = false;
  private isSprinting = false;
  private dashTimer = 0;
  private dashCooldown = 0;
  private readonly dashMaxCooldown = 1.4;
  private dashDir = new THREE.Vector3();
  private flightFuel = 100;
  private reserveFlightBattery = 100;
  private weakenedTimer = 0;
  private kills = 0;
  private readonly targetKills = LAB_SOCK_COORDS.length;

  private velX = 0;
  private velZ = 0;
  private playerVelY = 0;
  private isGrounded = true;
  private flying = false;
  private flyBlend = 0;
  private gentleDescent = false;
  private uncontrolledFall = false;
  private fallPeakY = 0;
  private walkBobTime = 0;
  private viewmodelSwing = 0;
  private vmFlare = 0;
  private cameraShake = 0;
  private attackCooldown = 0;
  private rangedCooldown = 0;
  private specialCooldown = 0;
  private hudSyncAccum = 0;

  constructor(canvas: HTMLCanvasElement, hero: HeroId, callbacks: LabEngineCallbacks) {
    this.canvas = canvas;
    this.hero = hero;
    this.callbacks = callbacks;

    this.hammerRuneTex = createHammerRuneTexture();
    this.shadowTex = createRadialTexture('rgba(3, 8, 18, 0.55)', 'rgba(3, 8, 18, 0)');
    this.haloTex = createRadialTexture('rgba(255, 224, 130, 0.95)', 'rgba(251, 146, 60, 0)');
    this.cyanGlowTex = createRadialTexture('rgba(165, 243, 252, 0.96)', 'rgba(56, 189, 248, 0)');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1628);
    this.scene.fog = new THREE.FogExp2(0x0b1628, 0.0082);

    this.camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.08,
      240
    );
    this.scene.add(this.camera);

    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    let isSoftwareGl = false;
    if (probeGl) {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rStr = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rStr);
      probeGl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.isSoftwareGl = isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.1)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    // Contact blob shadows + baked PBR lighting provide crisp depth without costly shadow passes
    this.renderer.shadowMap.enabled = false;

    this.envRT = createMetricLabEnv(this.renderer);
    this.scene.environment = this.envRT.texture;

    this.buildEnvironment();
    this.preloadMjolnirModels();
    this.preloadMetricLabModel();
    this.reset(hero);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.bindEvents();
    this.scheduleNextFrame();
  }

  private buildEnvironment(): void {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x16243d, 1.32);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.65);
    keyLight.position.set(16, 26, 20);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x4deeea, 0.95);
    rimLight.position.set(-18, 14, -22);
    this.scene.add(rimLight);

    // Reactor core & bay illumination matching Metric Lab phosphor accents
    const stasisGlow = new THREE.PointLight(0x38e8ff, 3.2, 42, 1.4);
    stasisGlow.position.set(0, 9.2, -8.5);
    this.scene.add(stasisGlow);

    const frontBayGlow = new THREE.PointLight(0xffedd5, 2.2, 38, 1.4);
    frontBayGlow.position.set(-2, 10.5, 16);
    this.scene.add(frontBayGlow);

    // Fallback safety floor plane just beneath the Metric Lab floor (y = -0.04)
    const safetyFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 64),
      new THREE.MeshStandardMaterial({
        color: 0x162234,
        roughness: 0.72,
        metalness: 0.25,
      })
    );
    safetyFloor.rotation.x = -Math.PI / 2;
    safetyFloor.position.set(0, -0.04, 1);
    this.scene.add(safetyFloor);

    // Subtle stasis energy floor ring beneath the central borosilicate sphere
    const stasisRing = new THREE.Mesh(
      new THREE.RingGeometry(4.6, 5.2, 48),
      new THREE.MeshBasicMaterial({
        color: 0x38e8ff,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    stasisRing.rotation.x = -Math.PI / 2;
    stasisRing.position.set(0, 0.04, -8.5);
    this.scene.add(stasisRing);
    this.stasisRing = stasisRing;
  }

  private preloadMetricLabModel(): void {
    cloneMetricLab(LAB_SCALE)
      .then(({ group, spatialGrid }) => {
        if (this.disposed) {
          disposeClonedMetricLabMaterials(group);
          return;
        }
        this.labGroup = group;
        this.labGrid = spatialGrid;
        this.scene.add(group);
        if (!this.isSoftwareGl) {
          this.renderer.compile(this.scene, this.camera);
        }
      })
      .catch(() => {
        // Fallback safety deck remains playable even if GLB fails to stream
      });
  }

  private preloadMjolnirModels(): void {
    Promise.all([
      cloneMjolnir({
        targetHeight: 1.02,
        brightenMetals: true,
        emissiveTintHex: 0x163d52,
        emissiveIntensity: 0.26,
      }),
      cloneMjolnir({
        targetHeight: 1.35,
        brightenMetals: true,
        emissiveTintHex: 0x38bdf8,
        emissiveIntensity: 0.52,
      }),
    ])
      .then(([vmRes, projRes]) => {
        if (this.disposed) {
          disposeClonedMjolnirMaterials(vmRes.group);
          disposeClonedMjolnirMaterials(projRes.group);
          return;
        }
        this.mjolnirVmModel = vmRes.group;
        this.mjolnirVmHeadCenter.copy(vmRes.headCenter);
        this.mjolnirProjTemplate = projRes.group;
        this.attachLoadedMjolnirToViewmodel();
      })
      .catch(() => {
        // Procedural fallback remains active if GLB fails
      });
  }

  private attachLoadedMjolnirToViewmodel(): void {
    if (this.hero !== 'thoran' || !this.mjolnirVmModel || !this.vmHammerSlot) return;
    if (this.mjolnirVmModel.parent === this.vmHammerSlot) return;
    if (this.vmHammerFallback) {
      this.vmHammerFallback.visible = false;
    }
    this.vmHammerSlot.add(this.mjolnirVmModel);
    if (this.vmGlowRing) {
      this.vmGlowRing.position.copy(this.mjolnirVmHeadCenter);
    }
  }

  private buildHeroViewmodel(hero: HeroId): void {
    if (this.viewmodelGroup) {
      this.camera.remove(this.viewmodelGroup);
    }
    const vm = new THREE.Group();
    const isThoran = hero === 'thoran';

    const vmLight = new THREE.PointLight(isThoran ? 0x67e8f9 : 0xfbbf24, 1.35, 2.4);
    vmLight.position.set(0.18, 0.22, -0.35);
    vm.add(vmLight);
    this.vmLight = vmLight;

    if (isThoran) {
      this.irumbuParts = null;
      this.irumbuFireTime = -1;

      const thoranRig = new THREE.Group();
      thoranRig.position.set(0.02, 0.06, -0.02);
      thoranRig.rotation.set(-0.18, -0.42, 0.14);
      thoranRig.scale.setScalar(0.68);

      const handGroup = buildArmoredGauntletHand();
      thoranRig.add(handGroup);

      const hammerSlot = new THREE.Group();
      this.vmHammerSlot = hammerSlot;
      thoranRig.add(hammerSlot);

      const fallbackHammer = new THREE.Group();
      const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5c341d, roughness: 0.82 });
      const silverMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        metalness: 0.72,
        roughness: 0.28,
      });
      const runeMat = new THREE.MeshStandardMaterial({
        map: this.hammerRuneTex,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.42,
        metalness: 0.62,
        roughness: 0.28,
      });

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.74, 10), leatherMat);
      handle.position.y = 0.1;
      fallbackHammer.add(handle);

      const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.06, 8), silverMat);
      pommel.position.y = -0.26;
      fallbackHammer.add(pommel);

      const headCore = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.44), runeMat);
      headCore.position.y = 0.49;
      fallbackHammer.add(headCore);

      [-0.225, 0.225].forEach((fz) => {
        const face = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.045), silverMat);
        face.position.set(0, 0.49, fz);
        fallbackHammer.add(face);
      });

      this.vmHammerFallback = fallbackHammer;
      hammerSlot.add(fallbackHammer);

      const glowRing = new THREE.Group();
      glowRing.position.copy(this.mjolnirVmHeadCenter);
      const arcMat = new THREE.MeshBasicMaterial({
        color: 0x7df5f4,
        transparent: true,
        opacity: 0.78,
      });
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.008, 6, 20), arcMat);
      ring1.rotation.y = Math.PI / 2;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.007, 6, 20), arcMat);
      ring2.rotation.set(0.6, 0.4, 0.9);
      glowRing.add(ring1, ring2);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.cyanGlowTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.52,
        })
      );
      halo.scale.set(0.68, 0.68, 1);
      glowRing.add(halo);

      hammerSlot.add(glowRing);
      this.vmGlowRing = glowRing;
      this.attachLoadedMjolnirToViewmodel();

      vm.add(thoranRig);
    } else {
      this.vmHammerSlot = null;
      this.vmHammerFallback = null;
      // Sleek resized Irumbu Man Repulsor Gauntlet viewmodel
      const parts = createIrumbuGauntletViewmodel();
      parts.root.position.set(-0.08, 0.02, -0.02);
      parts.root.scale.setScalar(0.56);
      this.irumbuParts = parts;
      this.irumbuFireTime = -1;
      vm.add(parts.root);
    }

    vm.position.set(isThoran ? 0.36 : 0.34, isThoran ? -0.3 : -0.31, isThoran ? -0.56 : -0.58);
    this.camera.add(vm);
    this.viewmodelGroup = vm;
  }

  private spawnSockMonsters(): void {
    this.enemies.forEach((e) => this.scene.remove(e.mesh));
    this.enemies = [];

    LAB_SOCK_COORDS.forEach(([sx, sz], i) => {
      const isRed = i % 2 === 0;
      const baseColor = isRed ? 0xe11d48 : 0x0d9488;
      const parts = createRealisticSockMonster(isRed ? 'red' : 'teal', this.shadowTex);
      parts.root.position.set(sx, 0, sz);
      this.scene.add(parts.root);
      this.enemies.push({
        mesh: parts.root,
        bodyRoot: parts.bodyRoot,
        bodyMat: parts.bodyMat,
        mouthGroup: parts.mouthGroup,
        browL: parts.browL,
        browR: parts.browR,
        baseColor,
        homeX: sx,
        homeZ: sz,
        hp: 75,
        maxHp: 75,
        attackCd: 0,
        hitFlash: 0,
        snarlTime: 0,
        dead: false,
        patrolAngle: Math.random() * Math.PI * 2,
        hopPhase: Math.random() * Math.PI * 2,
        steerSign: i % 2 === 0 ? 1 : -1,
      });
    });
  }

  private spawnImpactRing(pos: THREE.Vector3, color: number, maxRadius: number): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.78, 28),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.15, pos.y), pos.z);
    ring.userData.fadeOut = true;
    ring.userData.baseOpacity = 0.92;
    this.scene.add(ring);
    this.vfxList.push({ mesh: ring, life: 0.34, maxLife: 0.34, scaleGrow: maxRadius });
  }

  private spawnBurstParticles(pos: THREE.Vector3, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const sz = 0.14 + Math.random() * 0.12;
      const p = new THREE.Mesh(
        new THREE.OctahedronGeometry(sz, 0),
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xffffff : color,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      p.position.copy(pos);
      p.userData.fadeOut = true;
      p.userData.baseOpacity = 0.95;
      p.userData.shrinkOut = true;
      this.scene.add(p);
      this.vfxList.push({ mesh: p, life: 0.34 + Math.random() * 0.16, maxLife: 0.5 });
      p.userData.vel = new THREE.Vector3(
        (Math.random() - 0.5) * 9.5,
        2.5 + Math.random() * 5.8,
        (Math.random() - 0.5) * 9.5
      );
    }
  }

  private spawnLightningBolt(target: THREE.Vector3, color = 0x7df5f4): void {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const segs = 5;
    let cur = new THREE.Vector3(
      target.x + (Math.random() - 0.5) * 0.8,
      target.y + 8.5,
      target.z + (Math.random() - 0.5) * 0.8
    );
    for (let i = 0; i < segs; i++) {
      const t = (i + 1) / segs;
      const next = new THREE.Vector3(
        target.x + (Math.random() - 0.5) * (1.2 * (1 - t)),
        target.y + 8.5 * (1 - t),
        target.z + (Math.random() - 0.5) * (1.2 * (1 - t))
      );
      const dir = next.clone().sub(cur);
      const len = dir.length();
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, len, 5), mat);
      seg.position.copy(cur).add(next).multiplyScalar(0.5);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      group.add(seg);
      cur = next;
    }
    group.userData.fadeOut = true;
    group.userData.baseOpacity = 0.95;
    this.scene.add(group);
    this.vfxList.push({ mesh: group, life: 0.2, maxLife: 0.2 });
  }

  private createEnergyBolt(
    coreHex: number,
    haloColor: number,
    dir: THREE.Vector3,
    scale = 1
  ): THREE.Group {
    const bolt = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.14 * scale, 0.95 * scale, 5, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    core.rotation.x = Math.PI / 2;
    bolt.add(core);

    const sheath = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24 * scale, 1.1 * scale, 5, 8),
      new THREE.MeshBasicMaterial({
        color: coreHex,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sheath.rotation.x = Math.PI / 2;
    bolt.add(sheath);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloColor === 0x5ed9d7 ? this.cyanGlowTex : this.haloTex,
        color: haloColor,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(1.65 * scale, 1.65 * scale, 1);
    bolt.add(halo);

    bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
    return bolt;
  }

  private clearDynamicEntities(): void {
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles = [];
    this.vfxList.forEach((v) => this.scene.remove(v.mesh));
    this.vfxList = [];
  }

  public reset(hero: HeroId): void {
    this.hero = hero;
    this.mode = 'playing';
    this.hp = this.maxHp;
    this.energy = 0;
    this.stamina = 100;
    this.sprintExhausted = false;
    this.isSprinting = false;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.flightFuel = 100;
    this.reserveFlightBattery = 100;
    this.weakenedTimer = 0;
    this.kills = 0;
    this.velX = 0;
    this.velZ = 0;
    this.playerVelY = 0;
    this.isGrounded = true;
    this.flying = false;
    this.flyBlend = 0;
    this.gentleDescent = false;
    this.uncontrolledFall = false;
    this.fallPeakY = 0;
    this.camYaw = 0;
    this.targetCamYaw = 0;
    this.camPitch = 0.03;
    this.targetCamPitch = 0.03;
    this.camRoll = 0;
    this.attackCooldown = 0;
    this.rangedCooldown = 0;
    this.specialCooldown = 0;
    this.keys = {};

    this.clearDynamicEntities();
    if (this.playerGroup) this.scene.remove(this.playerGroup);
    const pg = new THREE.Group();
    pg.position.set(0, 0, 20.5);
    this.scene.add(pg);
    this.playerGroup = pg;

    this.buildHeroViewmodel(hero);
    this.spawnSockMonsters();
    this.emitHud(true);
    this.callbacks.onDialogue(
      hero === 'thoran' ? 'THORAN' : 'IRUMBU MAN',
      'Sock Monsters broke into Metric Lab! Clear the facility to unlock Christmas City!'
    );
  }

  public setPaused(paused: boolean): void {
    if (this.mode === 'ended') return;
    this.mode = paused ? 'paused' : 'playing';
    if (paused && document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.keys = {};
    this.draggingCam = false;
  }

  private getLookDir(out: THREE.Vector3 = new THREE.Vector3()): THREE.Vector3 {
    const cosP = Math.cos(this.camPitch);
    return out
      .set(
        -Math.sin(this.camYaw) * cosP,
        -Math.sin(this.camPitch),
        -Math.cos(this.camYaw) * cosP
      )
      .normalize();
  }

  private getLabFloorY(x: number, z: number, refY: number, maxStepUp = 1.25): number {
    if (!this.labGrid) return 0;
    return this.labGrid.queryFloorY(x, z, refY, maxStepUp);
  }

  private getLabCeilingY(x: number, z: number, feetY: number): number {
    if (!this.labGrid) return 20.5;
    return this.labGrid.queryCeilingY(x, z, feetY);
  }

  private checkSegmentBlocked(
    from: THREE.Vector3,
    to: THREE.Vector3,
    outHit: THREE.Vector3
  ): boolean {
    if (!this.labGrid) return false;
    return this.labGrid.isSegmentBlocked(from, to, outHit);
  }

  private resolveLabCollisions(pos: THREE.Vector3, radius: number): boolean {
    let collided = false;

    if (this.labGrid) {
      collided = this.labGrid.resolveHorizontalCollision(pos, radius);
    } else {
      for (const c of LAB_COLLIDERS) {
        if (pos.y > c.maxY) continue;
        const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < radius * radius) {
          const d = Math.sqrt(dSq) || 0.001;
          const push = radius - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
          collided = true;
        }
      }
    }

    const clampedX = Math.max(-17.0, Math.min(17.0, pos.x));
    const clampedZ = Math.max(-24.4, Math.min(26.4, pos.z));
    if (clampedX !== pos.x || clampedZ !== pos.z) {
      collided = true;
      pos.x = clampedX;
      pos.z = clampedZ;
    }
    return collided;
  }

  private getEffectiveDamage(baseDmg: number): number {
    if (this.hero === 'agni' && this.weakenedTimer > 0) {
      return Math.max(1, Math.round(baseDmg * 0.7));
    }
    return baseDmg;
  }

  private triggerDash(): void {
    if (
      this.mode !== 'playing' ||
      !this.playerGroup ||
      this.dashCooldown > 0 ||
      this.dashTimer > 0 ||
      this.stamina < 10
    ) {
      return;
    }

    const fwd = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const move = new THREE.Vector3();
    if (this.keys['KeyW'] || this.keys['ArrowUp']) move.add(fwd);
    if (this.keys['KeyS'] || this.keys['ArrowDown']) move.sub(fwd);
    if (this.keys['KeyD'] || this.keys['ArrowRight']) move.add(right);
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) move.sub(right);
    if (move.lengthSq() === 0) move.copy(fwd);
    move.normalize();

    this.dashDir.copy(move);
    this.dashTimer = 0.22;
    this.dashCooldown = this.dashMaxCooldown;
    this.stamina = Math.max(0, this.stamina - 16);
    if (this.stamina <= 0) this.sprintExhausted = true;
    this.cameraShake = Math.max(this.cameraShake, 0.08);
    audioFx.play('dash');

    const ringColor = this.hero === 'thoran' ? 0x7df5f4 : 0xfbbf24;
    this.spawnImpactRing(
      new THREE.Vector3(
        this.playerGroup.position.x,
        Math.max(0.25, this.playerGroup.position.y + 0.3),
        this.playerGroup.position.z
      ),
      ringColor,
      2.6
    );
    this.emitHud();
  }

  private damagePlayer(dmg: number): void {
    if (this.mode !== 'playing') return;
    this.hp = Math.max(0, this.hp - dmg);
    audioFx.play('hit');
    this.callbacks.onDamage();
    if (this.hp <= 0) {
      this.mode = 'ended';
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
      this.callbacks.onDefeat();
    }
    this.emitHud();
  }

  private checkVictoryCondition(): boolean {
    if (this.mode === 'ended') return false;
    if (this.kills >= this.targetKills) {
      this.mode = 'ended';
      audioFx.play('victory');
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
      this.callbacks.onVictory();
      return true;
    }
    return false;
  }

  private damageEnemiesInRadius(
    center: THREE.Vector3,
    radius: number,
    dmg: number,
    chargesSpecial = true
  ): boolean {
    let hitAny = false;
    let killedAny = false;
    let chargeGain = 0;

    this.enemies.forEach((e) => {
      if (e.dead) return;
      const hDist = Math.hypot(e.mesh.position.x - center.x, e.mesh.position.z - center.z);
      const inHeight = center.y >= e.mesh.position.y - 1.2 && center.y <= e.mesh.position.y + 3.4;
      if (hDist < radius && inHeight) {
        hitAny = true;
        e.hp -= dmg;
        e.hitFlash = 0.16;
        e.bodyMat.emissive.setHex(0xffffff);
        e.bodyMat.emissiveIntensity = 1.05;
        chargeGain += 12;
        audioFx.play('hit');
        if (hDist > 0.01) {
          e.mesh.position.x += ((e.mesh.position.x - center.x) / hDist) * 0.78;
          e.mesh.position.z += ((e.mesh.position.z - center.z) / hDist) * 0.78;
          this.resolveLabCollisions(e.mesh.position, 0.9);
        }
        if (e.hp <= 0) {
          e.dead = true;
          killedAny = true;
          chargeGain += 15;
          this.cameraShake = Math.max(this.cameraShake, 0.12);
          const burstPos = e.mesh.position.clone().add(new THREE.Vector3(0, 1.1, 0));
          this.spawnBurstParticles(burstPos, e.baseColor, 14);
          this.spawnImpactRing(
            new THREE.Vector3(burstPos.x, e.mesh.position.y + 0.25, burstPos.z),
            e.baseColor,
            3.4
          );
          this.scene.remove(e.mesh);
          this.kills++;
          this.checkVictoryCondition();
        }
      }
    });

    if (hitAny) {
      this.callbacks.onHitConfirm?.(killedAny);
    }

    if (chargesSpecial && chargeGain > 0 && this.mode === 'playing') {
      const wasReady = this.energy >= 100;
      this.energy = Math.min(100, this.energy + chargeGain);
      if (!wasReady && this.energy >= 100) {
        audioFx.play('collect');
        this.callbacks.onDialogue(
          this.hero === 'thoran' ? 'THORAN' : 'IRUMBU MAN',
          'Special Attack READY! Press Q to unleash!'
        );
      }
    }

    return hitAny;
  }

  private basicAttack(): void {
    if (this.mode !== 'playing' || !this.playerGroup || this.attackCooldown > 0) return;
    this.attackCooldown = 0.24;
    this.viewmodelSwing = 1.0;
    this.vmFlare = 1.0;
    const dir = this.getLookDir();

    if (this.hero === 'thoran') {
      audioFx.play('hammer');
      this.cameraShake = Math.max(this.cameraShake, 0.055);
      const strikePos = this.playerGroup.position
        .clone()
        .add(new THREE.Vector3(0, 1.15, 0))
        .addScaledVector(dir, 2.6);
      const ringY = this.playerGroup.position.y + 0.32;
      this.spawnImpactRing(new THREE.Vector3(strikePos.x, ringY, strikePos.z), 0x5ed9d7, 3.8);
      this.spawnImpactRing(new THREE.Vector3(strikePos.x, ringY + 0.04, strikePos.z), 0xffffff, 2.2);
      const hit = this.damageEnemiesInRadius(strikePos, 4.4, this.getEffectiveDamage(40), true);
      if (hit) {
        this.cameraShake = Math.max(this.cameraShake, 0.11);
        this.spawnLightningBolt(strikePos, 0x7df5f4);
        this.spawnBurstParticles(strikePos, 0x7df5f4, 12);
      }
    } else {
      audioFx.play('repulsor');
      this.cameraShake = Math.max(this.cameraShake, 0.032);
      const bolt = this.createEnergyBolt(0xfbbf24, 0xfef08a, dir, 1.0);
      bolt.position
        .copy(this.camera.position)
        .addScaledVector(dir, 1.15)
        .add(new THREE.Vector3(0, -0.22, 0));
      this.scene.add(bolt);
      this.spawnBurstParticles(bolt.position.clone(), 0x7df5f4, 4);
      this.projectiles.push({
        mesh: bolt,
        vel: dir.clone().multiplyScalar(42),
        dmg: this.getEffectiveDamage(32),
        life: 1.6,
        fromPlayer: true,
      });
    }
  }

  private rangedAttack(): void {
    if (this.mode !== 'playing' || !this.playerGroup || this.rangedCooldown > 0) return;
    this.rangedCooldown = 0.65;
    this.viewmodelSwing = 0.9;
    this.vmFlare = 1.25;
    const dir = this.getLookDir();

    if (this.hero === 'thoran') {
      audioFx.play('mjolnir_throw');
      this.cameraShake = Math.max(this.cameraShake, 0.06);
      let thrownMesh: THREE.Object3D;
      if (this.mjolnirProjTemplate) {
        const proj = new THREE.Group();
        const hammerClone = this.mjolnirProjTemplate.clone(true);
        hammerClone.userData.sharedAsset = true;
        proj.add(hammerClone);

        const trailHalo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.cyanGlowTex,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            opacity: 0.92,
          })
        );
        trailHalo.scale.set(2.1, 2.1, 1);
        trailHalo.position.copy(this.mjolnirVmHeadCenter).multiplyScalar(1.1);
        proj.add(trailHalo);
        thrownMesh = proj;
      } else {
        thrownMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.36, 0),
          new THREE.MeshBasicMaterial({ color: 0x7df5f4 })
        );
      }
      thrownMesh.position
        .copy(this.camera.position)
        .addScaledVector(dir, 1.05)
        .add(new THREE.Vector3(0, -0.22, 0));
      this.scene.add(thrownMesh);
      this.projectiles.push({
        mesh: thrownMesh,
        vel: dir.clone().multiplyScalar(36),
        dmg: this.getEffectiveDamage(46),
        life: 2.0,
        fromPlayer: true,
      });
    } else {
      audioFx.play('repulsor');
      this.cameraShake = Math.max(this.cameraShake, 0.055);
      const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      [-0.28, 0.28].forEach((offset) => {
        const bolt = this.createEnergyBolt(0xf97316, 0xfbbf24, dir, 1.15);
        bolt.position
          .copy(this.camera.position)
          .addScaledVector(dir, 1.1)
          .addScaledVector(right, offset)
          .add(new THREE.Vector3(0, -0.22, 0));
        this.scene.add(bolt);
        this.spawnBurstParticles(bolt.position.clone(), 0xfbbf24, 3);
        this.projectiles.push({
          mesh: bolt,
          vel: dir.clone().multiplyScalar(46),
          dmg: this.getEffectiveDamage(28),
          life: 1.8,
          fromPlayer: true,
        });
      });
    }
  }

  private specialAttack(): void {
    if (
      this.mode !== 'playing' ||
      !this.playerGroup ||
      this.specialCooldown > 0 ||
      this.energy < 100
    ) {
      return;
    }
    this.energy = 0;
    this.specialCooldown = 1.1;
    this.viewmodelSwing = 1.35;
    this.vmFlare = 2.0;
    this.cameraShake = Math.max(this.cameraShake, 0.28);
    const dir = this.getLookDir();
    audioFx.play('ultimate');

    const color = this.hero === 'thoran' ? 0x7df5f4 : 0xfbbf24;
    const strikePos = this.playerGroup.position.clone().addScaledVector(dir, 7.5);
    const baseRingY = this.getLabFloorY(strikePos.x, strikePos.z, this.playerGroup.position.y, 1.4);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 2.1, 18, 14),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pillar.position.set(strikePos.x, baseRingY + 9, strikePos.z);
    pillar.userData.fadeOut = true;
    pillar.userData.baseOpacity = 0.92;
    this.scene.add(pillar);
    this.vfxList.push({ mesh: pillar, life: 0.56, maxLife: 0.56 });
    this.spawnLightningBolt(new THREE.Vector3(strikePos.x, baseRingY + 0.2, strikePos.z), color);
    this.spawnLightningBolt(
      new THREE.Vector3(strikePos.x + 1.2, baseRingY + 0.2, strikePos.z - 0.8),
      0xffffff
    );
    this.spawnImpactRing(new THREE.Vector3(strikePos.x, baseRingY + 0.18, strikePos.z), color, 9.2);
    this.spawnImpactRing(
      new THREE.Vector3(strikePos.x, baseRingY + 0.35, strikePos.z),
      0xffffff,
      6.8
    );
    this.spawnBurstParticles(new THREE.Vector3(strikePos.x, baseRingY + 1.8, strikePos.z), color, 24);
    this.damageEnemiesInRadius(strikePos, 8.2, this.getEffectiveDamage(120), false);
    this.emitHud();
  }

  private emitHud(force = false): void {
    const remaining = Math.max(0, this.targetKills - this.kills);
    const dashPct = Math.round(Math.max(0, Math.min(1, 1 - this.dashCooldown / this.dashMaxCooldown)) * 50);
    const hudKey = `${Math.round(this.hp)}|${Math.round(this.energy)}|${Math.round(this.stamina)}|${this.isSprinting ? 1 : 0}|${this.dashTimer > 0 ? 1 : 0}|${dashPct}|${Math.round(this.flightFuel)}|${Math.round(this.reserveFlightBattery)}|${Math.ceil(this.weakenedTimer)}|${this.flying ? 1 : 0}|${this.gentleDescent ? 1 : 0}|${this.kills}`;
    if (!force && hudKey === this.lastHudKey) return;
    this.lastHudKey = hudKey;

    const objective =
      remaining > 0
        ? `Clear Metric Lab: Defeat ${remaining} Sock Monster${remaining === 1 ? '' : 's'}`
        : 'Metric Lab Cleared! Advancing to Christmas City!';

    this.callbacks.onHudUpdate({
      level: 1,
      hp: this.hp,
      maxHp: this.maxHp,
      energy: this.energy,
      specialReady: this.energy >= 100,
      stamina: this.stamina,
      sprinting: this.isSprinting,
      dashing: this.dashTimer > 0,
      dashCooldownRatio: Math.max(0, Math.min(1, 1 - this.dashCooldown / this.dashMaxCooldown)),
      flightFuel: this.flightFuel,
      reserveFlightBattery: this.reserveFlightBattery,
      weakenedTimer: this.weakenedTimer,
      flying: this.flying,
      descending: this.gentleDescent,
      presentsCollected: 0,
      totalPresents: 0,
      kills: this.kills,
      targetKills: this.targetKills,
      bossSpawned: false,
      bossDefeated: false,
      bossHp: 0,
      bossMaxHp: 1,
      bossAttackLabel: '',
      nearPresent: false,
      objective,
    });
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    audioFx.init();
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        this.canvas.requestPointerLock();
      } catch {
        // Fallback drag-to-look works in sandboxed iframes
      }
    }
    if (e.button === 0) {
      this.draggingCam = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.basicAttack();
    } else if (e.button === 2) {
      this.rangedAttack();
    } else if (e.button === 1) {
      e.preventDefault();
      this.specialAttack();
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onMouseUp = (): void => {
    this.draggingCam = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    const locked = document.pointerLockElement === this.canvas;
    if (!locked && !this.draggingCam) return;
    const dx = locked ? e.movementX || 0 : e.clientX - this.lastMouseX;
    const dy = locked ? e.movementY || 0 : e.clientY - this.lastMouseY;
    this.targetCamYaw -= dx * 0.0028;
    this.targetCamPitch = Math.max(-1.1, Math.min(1.1, this.targetCamPitch + dy * 0.0024));
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys[e.code] = true;
    if (e.code === 'Escape' && this.mode === 'playing') {
      this.callbacks.onPauseRequest();
      return;
    }
    if (this.mode !== 'playing') return;
    if (e.code === 'Space' && this.isGrounded && !this.flying) {
      this.playerVelY = 10.5;
      this.isGrounded = false;
      this.gentleDescent = false;
      this.uncontrolledFall = false;
      this.fallPeakY = 0;
    } else if (e.code === 'KeyC') {
      this.triggerDash();
    } else if (e.code === 'KeyF') {
      if (this.flying) {
        this.flying = false;
        this.uncontrolledFall = false;
        if (this.playerGroup) {
          const floorY = this.getLabFloorY(
            this.playerGroup.position.x,
            this.playerGroup.position.z,
            this.playerGroup.position.y,
            0.45
          );
          if (this.playerGroup.position.y > floorY + 0.4) {
            this.gentleDescent = true;
            this.playerVelY = Math.max(this.playerVelY, -2.5);
          }
        }
      } else if (this.flightFuel >= 15) {
        this.flying = true;
        this.gentleDescent = false;
        this.uncontrolledFall = false;
        this.fallPeakY = 0;
        audioFx.play('flight_start');
        if (this.hero === 'thoran' && this.playerGroup && this.isGrounded) {
          const startY = this.playerGroup.position.y;
          this.playerVelY = 0;
          this.playerGroup.position.y = startY + 1.4;
          this.isGrounded = false;
          this.spawnImpactRing(
            new THREE.Vector3(this.playerGroup.position.x, startY + 0.2, this.playerGroup.position.z),
            0x7df5f4,
            3.2
          );
        }
      }
      this.emitHud();
    } else if (e.code === 'KeyQ') {
      this.specialAttack();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (!this.isSoftwareGl) {
      this.rafId = window.requestAnimationFrame(this.animate);
      return;
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.rafId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.rafId = window.setTimeout(() => this.animate(performance.now()), 80);
        }
      };
      this.rafId = window.setTimeout(poll, 5);
    } else {
      this.rafId = window.requestAnimationFrame(this.animate);
    }
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (this.mode === 'paused') {
      this.scheduleNextFrame();
      return;
    }
    this.elapsedTime += dt;

    if (this.stasisRing) {
      const mat = this.stasisRing.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.34 + Math.sin(this.elapsedTime * 2.6) * 0.14;
      this.stasisRing.rotation.z = this.elapsedTime * 0.35;
    }

    if (this.mode === 'playing' && this.playerGroup) {
      this.attackCooldown = Math.max(0, this.attackCooldown - dt);
      this.rangedCooldown = Math.max(0, this.rangedCooldown - dt);
      this.specialCooldown = Math.max(0, this.specialCooldown - dt);
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.weakenedTimer = Math.max(0, this.weakenedTimer - dt);
      this.cameraShake = Math.max(0, this.cameraShake - dt * 0.85);
      this.viewmodelSwing = Math.max(0, this.viewmodelSwing - dt * 4.5);
      this.vmFlare = Math.max(0, this.vmFlare - dt * 3.2);

      const lookSmooth = 1 - Math.exp(-11.5 * dt);
      this.camYaw += (this.targetCamYaw - this.camYaw) * lookSmooth;
      this.camPitch += (this.targetCamPitch - this.camPitch) * lookSmooth;

      const fwd = this._fwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
      const right = this._right.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      const move = this._move.set(0, 0, 0);
      let strafeInput = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) move.add(fwd);
      if (this.keys['KeyS'] || this.keys['ArrowDown']) move.sub(fwd);
      if (this.keys['KeyD'] || this.keys['ArrowRight']) {
        move.add(right);
        strafeInput += 1;
      }
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
        move.sub(right);
        strafeInput -= 1;
      }

      const isMoving = move.lengthSq() > 0;
      if (isMoving) move.normalize();

      const wantsSprint =
        Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']) &&
        isMoving &&
        !this.flying &&
        this.dashTimer <= 0;
      if (wantsSprint && !this.sprintExhausted && this.stamina > 0) {
        this.isSprinting = true;
        this.stamina = Math.max(0, this.stamina - 24 * dt);
        if (this.stamina <= 0) this.sprintExhausted = true;
      } else {
        this.isSprinting = false;
        this.stamina = Math.min(100, this.stamina + 22 * dt);
        if (this.sprintExhausted && this.stamina >= 18) this.sprintExhausted = false;
      }

      if (this.flying) {
        this.flightFuel = Math.max(0, this.flightFuel - 17 * dt);
        if (this.flightFuel <= 0) {
          if (this.hero === 'agni' && this.reserveFlightBattery >= 100) {
            this.reserveFlightBattery = 0;
            this.flightFuel = 50;
            this.weakenedTimer = 60;
            audioFx.play('battery_kick');
            this.spawnImpactRing(
              new THREE.Vector3(
                this.playerGroup.position.x,
                Math.max(0.4, this.playerGroup.position.y),
                this.playerGroup.position.z
              ),
              0xfbbf24,
              4.2
            );
            this.callbacks.onDialogue(
              'IRUMBU MAN',
              'Reserve battery kicked in! Thrusters back at 50% — attacks weaker for 60s!'
            );
          } else {
            this.flying = false;
            this.gentleDescent = false;
            this.uncontrolledFall = this.playerGroup.position.y > 0.8;
            this.fallPeakY = Math.max(this.fallPeakY, this.playerGroup.position.y);
            if (this.uncontrolledFall) {
              audioFx.play('boss_warn');
              this.callbacks.onDialogue(
                this.hero === 'thoran' ? 'THORAN' : 'IRUMBU MAN',
                this.hero === 'thoran'
                  ? 'Mjolnir storm power drained! Brace for impact!'
                  : 'Both batteries drained! Suit bracing for landing!'
              );
            }
          }
          this.emitHud();
        }
      } else {
        this.flightFuel = Math.min(100, this.flightFuel + 24 * dt);
        if (
          this.hero === 'agni' &&
          this.isGrounded &&
          this.weakenedTimer <= 0 &&
          this.reserveFlightBattery < 100
        ) {
          this.reserveFlightBattery = Math.min(100, this.reserveFlightBattery + 14 * dt);
        }
      }

      if (this.dashTimer > 0) {
        const dashSpeed = this.flying ? 30 : 28;
        this.velX = this.dashDir.x * dashSpeed;
        this.velZ = this.dashDir.z * dashSpeed;
      } else {
        const targetSpeed = this.flying ? 15.5 : this.isSprinting ? 17.0 : 10.2;
        const targetVelX = isMoving ? move.x * targetSpeed : 0;
        const targetVelZ = isMoving ? move.z * targetSpeed : 0;
        const accelRate = this.flying ? 4.8 : isMoving ? 8.2 : 7.0;
        const vBlend = 1 - Math.exp(-accelRate * dt);
        this.velX += (targetVelX - this.velX) * vBlend;
        this.velZ += (targetVelZ - this.velZ) * vBlend;
      }

      const prevPlayerY = this.playerGroup.position.y;
      this.playerGroup.position.x += this.velX * dt;
      this.playerGroup.position.z += this.velZ * dt;
      this.resolveLabCollisions(this.playerGroup.position, 0.78);

      const horizSpeed = Math.hypot(this.velX, this.velZ);
      if (horizSpeed > 0.5) {
        this.walkBobTime += dt * (this.isSprinting ? 13.5 : 9.5);
      }
      this.playerGroup.rotation.y = this.camYaw + Math.PI;

      const px = this.playerGroup.position.x;
      const pz = this.playerGroup.position.z;

      if (this.flying) {
        let vy = 0;
        if (this.keys['Space']) vy += 10.5;
        if (this.keys['ControlLeft'] || this.keys['ControlRight']) vy -= 10.5;
        if (vy === 0) {
          vy = Math.sin(this.elapsedTime * 3.0) * 0.6;
        }
        const floorBelow = this.getLabFloorY(px, pz, prevPlayerY, 0.45);
        const ceilAbove = this.getLabCeilingY(px, pz, prevPlayerY);
        const minFlightY = floorBelow + 0.15;
        const maxFlightY = Math.min(18.6, Math.max(minFlightY + 1.0, ceilAbove - 1.85));
        this.playerGroup.position.y = Math.max(
          minFlightY,
          Math.min(maxFlightY, prevPlayerY + vy * dt)
        );
        this.fallPeakY = this.playerGroup.position.y;
      } else if (this.gentleDescent) {
        this.playerVelY += (-3.8 - this.playerVelY) * (1 - Math.exp(-6 * dt));
        this.playerGroup.position.y += this.playerVelY * dt;
        const groundY = this.getLabFloorY(px, pz, prevPlayerY, 0.5);
        if (this.playerGroup.position.y <= groundY) {
          this.playerGroup.position.y = groundY;
          this.playerVelY = 0;
          this.isGrounded = true;
          this.gentleDescent = false;
          this.uncontrolledFall = false;
          this.fallPeakY = groundY;
        }
      } else if (this.isGrounded) {
        const groundY = this.getLabFloorY(px, pz, prevPlayerY, 1.3);
        if (groundY >= prevPlayerY - 1.25) {
          this.playerGroup.position.y = groundY;
          this.playerVelY = 0;
          this.fallPeakY = groundY;
        } else {
          // Walked off a high platform ledge — begin natural fall
          this.isGrounded = false;
          this.fallPeakY = prevPlayerY;
        }
      } else {
        this.fallPeakY = Math.max(this.fallPeakY, prevPlayerY);
        this.playerVelY -= 25 * dt;
        let nextY = prevPlayerY + this.playerVelY * dt;

        // Prevent head from clipping through underside of platforms/ceilings on jump
        if (this.playerVelY > 0) {
          const ceilY = this.getLabCeilingY(px, pz, prevPlayerY);
          if (nextY + 1.85 >= ceilY) {
            nextY = Math.max(prevPlayerY, ceilY - 1.85);
            this.playerVelY = 0;
          }
        }

        const groundY = this.getLabFloorY(px, pz, prevPlayerY, 0.55);
        if (this.playerVelY <= 0 && nextY <= groundY) {
          const hitHeight = Math.max(0, this.fallPeakY - groundY);
          const impactSpeed = Math.abs(this.playerVelY);
          const shouldTakeFallDamage =
            hitHeight > 4.2 && (this.uncontrolledFall || impactSpeed > 15.5);

          this.playerGroup.position.y = groundY;
          this.playerVelY = 0;
          this.isGrounded = true;

          if (shouldTakeFallDamage) {
            const rawFallDmg = Math.max(8, (hitHeight - 3.8) * 3.4);
            const finalDmg =
              this.hero === 'agni'
                ? Math.min(30, Math.round(rawFallDmg * 0.45))
                : Math.min(68, Math.round(rawFallDmg));
            audioFx.play('fall_impact');
            this.cameraShake = Math.max(this.cameraShake, 0.28);
            this.spawnImpactRing(
              new THREE.Vector3(px, groundY + 0.14, pz),
              0xe2e8f0,
              4.2
            );
            this.spawnBurstParticles(
              new THREE.Vector3(px, groundY + 0.4, pz),
              0xe2e8f0,
              10
            );
            this.damagePlayer(finalDmg);
          }

          this.uncontrolledFall = false;
          this.gentleDescent = false;
          this.fallPeakY = groundY;
        } else {
          this.playerGroup.position.y = nextY;
        }
      }

      // Knit Sock Monster squash-and-stretch hop, patrol, chase (with wall steering) & snarl attack
      this.enemies.forEach((e) => {
        if (e.dead) return;
        e.hopPhase += dt * 5.6;
        const hop = Math.abs(Math.sin(e.hopPhase));
        e.bodyRoot.position.y = hop * 0.34;
        const squash = 1.0 + (hop < 0.16 ? 0.11 : -0.04 * hop);
        e.bodyRoot.scale.set(1.56 * squash, 1.56 * (2.0 - squash), 1.56 * squash);
        e.bodyRoot.rotation.x = Math.sin(e.hopPhase) * 0.12;

        if (e.snarlTime > 0) {
          e.snarlTime = Math.max(0, e.snarlTime - dt * 2.4);
          const p = Math.sin(e.snarlTime * Math.PI);
          e.mouthGroup.scale.set(1 + p * 0.15, 1 + p * 1.45, 1);
          e.browL.rotation.z = -0.26 - p * 0.22;
          e.browR.rotation.z = 0.26 + p * 0.22;
        } else {
          e.mouthGroup.scale.set(1, 1, 1);
          e.browL.rotation.z = -0.26;
          e.browR.rotation.z = 0.26;
        }

        if (e.hitFlash > 0) {
          e.hitFlash -= dt;
          if (e.hitFlash <= 0) {
            e.bodyMat.emissive.setHex(e.bodyMat.userData.baseEmissiveHex ?? 0x000000);
            e.bodyMat.emissiveIntensity = e.bodyMat.userData.baseEmissiveIntensity ?? 0;
          }
        }

        const d = e.mesh.position.distanceTo(this.playerGroup!.position);
        const startX = e.mesh.position.x;
        const startZ = e.mesh.position.z;
        if (d < 19) {
          const dir = this._dir.subVectors(this.playerGroup!.position, e.mesh.position).setY(0);
          if (dir.lengthSq() > 0.0001) dir.normalize();
          if (d > 1.85) {
            e.mesh.position.addScaledVector(dir, 5.2 * dt);
            const hitWall = this.resolveLabCollisions(e.mesh.position, 0.95);
            const movedAlong =
              (e.mesh.position.x - startX) * dir.x + (e.mesh.position.z - startZ) * dir.z;
            if (hitWall && movedAlong < 1.8 * dt) {
              // Steer smoothly around walls/consoles instead of pressing into them
              const tangX = -dir.z * e.steerSign;
              const tangZ = dir.x * e.steerSign;
              e.mesh.position.x = startX + tangX * 4.4 * dt;
              e.mesh.position.z = startZ + tangZ * 4.4 * dt;
              this.resolveLabCollisions(e.mesh.position, 0.95);
              if (Math.hypot(e.mesh.position.x - startX, e.mesh.position.z - startZ) < 0.8 * dt) {
                e.steerSign = e.steerSign === 1 ? -1 : 1;
              }
            }
            e.mesh.lookAt(
              this.playerGroup!.position.x,
              e.mesh.position.y,
              this.playerGroup!.position.z
            );
          } else {
            e.attackCd -= dt;
            if (e.attackCd <= 0) {
              e.attackCd = 1.25;
              e.snarlTime = 1.0;
              this.damagePlayer(8);
            }
          }
        } else {
          e.patrolAngle += dt * 0.8;
          const nextX = e.homeX + Math.cos(e.patrolAngle) * 2.2;
          const nextZ = e.homeZ + Math.sin(e.patrolAngle) * 2.2;
          e.mesh.position.x = nextX;
          e.mesh.position.z = nextZ;
          this.resolveLabCollisions(e.mesh.position, 0.95);
          e.mesh.lookAt(
            e.mesh.position.x + Math.cos(e.patrolAngle + 0.2),
            e.mesh.position.y,
            e.mesh.position.z + Math.sin(e.patrolAngle + 0.2)
          );
        }

        const sockFloorY = this.getLabFloorY(
          e.mesh.position.x,
          e.mesh.position.z,
          e.mesh.position.y,
          1.2
        );
        e.mesh.position.y = sockFloorY;
      });

      // Swept projectile hit checks (including solid lab wall blocking)
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        this._prevPos.copy(pr.mesh.position);
        pr.mesh.position.addScaledVector(pr.vel, dt);
        this._midPos.copy(this._prevPos).lerp(pr.mesh.position, 0.5);
        if (pr.fromPlayer && this.hero === 'thoran') {
          pr.mesh.rotation.x += dt * 10;
          pr.mesh.rotation.y += dt * 12;
        }
        pr.life -= dt;
        if (pr.fromPlayer) {
          const hit =
            this.damageEnemiesInRadius(this._midPos, 2.35, pr.dmg, true) ||
            this.damageEnemiesInRadius(pr.mesh.position, 2.35, pr.dmg, true);
          if (hit) {
            const fxCol = this.hero === 'thoran' ? 0x7df5f4 : 0xfbbf24;
            this.spawnBurstParticles(pr.mesh.position.clone(), fxCol, 6);
            this.spawnImpactRing(
              new THREE.Vector3(pr.mesh.position.x, pr.mesh.position.y + 0.1, pr.mesh.position.z),
              fxCol,
              2.0
            );
            pr.life = 0;
          } else if (this.checkSegmentBlocked(this._prevPos, pr.mesh.position, this._wallHit)) {
            const fxCol = this.hero === 'thoran' ? 0x7df5f4 : 0xfbbf24;
            this.spawnBurstParticles(this._wallHit.clone(), fxCol, 5);
            pr.life = 0;
          }
        }
        if (pr.life <= 0) {
          this.scene.remove(pr.mesh);
          pr.mesh.traverse((child) => {
            if (child instanceof THREE.Mesh && !child.userData?.sharedAsset) {
              child.geometry?.dispose();
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              mats.forEach((m) => {
                if (m && !m.userData?.sharedTexture) m.dispose();
              });
            } else if (child instanceof THREE.Sprite) {
              child.material.dispose();
            }
          });
          this.projectiles.splice(i, 1);
        }
      }

      // VFX updates & clean GPU disposal
      for (let i = this.vfxList.length - 1; i >= 0; i--) {
        const v = this.vfxList[i];
        v.life -= dt;
        const progress = 1 - Math.max(0, v.life / v.maxLife);
        if (v.scaleGrow) {
          const s = 1 + progress * v.scaleGrow;
          v.mesh.scale.set(s, s, 1);
        }
        if (v.mesh.userData.shrinkOut) {
          const s = Math.max(0.05, 1 - progress * 0.92);
          v.mesh.scale.setScalar(s);
        }
        if (v.mesh.userData.fadeOut) {
          const baseOp = (v.mesh.userData.baseOpacity as number) ?? 0.9;
          const op = Math.max(0, baseOp * (1 - progress * progress));
          v.mesh.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              mats.forEach((m) => {
                if ('opacity' in m) m.opacity = op;
              });
            }
          });
        }
        const vel = v.mesh.userData.vel as THREE.Vector3 | undefined;
        if (vel) {
          if (!v.mesh.userData.noGravity) vel.y -= 14 * dt;
          v.mesh.position.addScaledVector(vel, dt);
        }
        if (v.life <= 0) {
          this.scene.remove(v.mesh);
          v.mesh.traverse((child) => {
            if (child instanceof THREE.Mesh && !child.userData?.sharedAsset) {
              child.geometry?.dispose();
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              mats.forEach((m) => {
                if (m && !m.userData?.sharedTexture) m.dispose();
              });
            } else if (child instanceof THREE.Sprite) {
              child.material.dispose();
            }
          });
          this.vfxList.splice(i, 1);
        }
      }

      const targetFov =
        this.dashTimer > 0 ? 76 : this.flying ? 71 : this.isSprinting ? 69 : 64;
      if (Math.abs(targetFov - this.camera.fov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-8 * dt));
        this.camera.updateProjectionMatrix();
      }

      const targetRoll = -strafeInput * (this.flying ? 0.045 : 0.022);
      this.camRoll += (targetRoll - this.camRoll) * (1 - Math.exp(-9 * dt));

      const bobY =
        horizSpeed > 0.6 && this.isGrounded && !this.flying && this.dashTimer <= 0
          ? Math.sin(this.walkBobTime) * (this.isSprinting ? 0.065 : 0.042)
          : 0;
      const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.8;
      const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.8;

      this.camera.position.set(
        this.playerGroup.position.x + shakeX,
        this.playerGroup.position.y + 1.68 + bobY + shakeY,
        this.playerGroup.position.z
      );
      const lookDir = this.getLookDir(this._lookDir);
      this.camera.lookAt(
        this.camera.position.x + lookDir.x * 20,
        this.camera.position.y + lookDir.y * 20,
        this.camera.position.z + lookDir.z * 20
      );
      this.camera.rotateZ(this.camRoll);

      const flyTarget = this.flying ? 1 : 0;
      this.flyBlend += (flyTarget - this.flyBlend) * (1 - Math.exp(-8 * dt));

      if (this.viewmodelGroup) {
        const bobX =
          horizSpeed > 0.6 && this.isGrounded && !this.flying
            ? Math.cos(this.walkBobTime * 0.5) * 0.018
            : 0;
        const swingCurve = Math.sin(this.viewmodelSwing * Math.PI);
        const breathe = Math.sin(this.elapsedTime * 2.2) * 0.008;

        if (this.hero === 'thoran') {
          const tx = 0.36 + bobX - this.flyBlend * 0.16;
          const ty =
            -0.3 + breathe + Math.abs(bobY) * 0.4 - swingCurve * 0.055 + this.flyBlend * 0.1;
          const tz = -0.56 - swingCurve * 0.14 - this.flyBlend * 0.16;
          this.viewmodelGroup.position.set(tx, ty, tz);
          this.viewmodelGroup.rotation.set(
            -swingCurve * 0.92 - this.flyBlend * 0.95,
            swingCurve * 0.14,
            swingCurve * 0.11 + this.flyBlend * 0.12
          );
        } else {
          this.viewmodelGroup.position.set(
            0.34 + bobX,
            -0.31 + breathe + Math.abs(bobY) * 0.4 - swingCurve * 0.04 - this.flyBlend * 0.03,
            -0.58 + swingCurve * 0.1
          );
          this.viewmodelGroup.rotation.set(
            -swingCurve * 0.18 + this.flyBlend * 0.32,
            swingCurve * 0.08,
            swingCurve * 0.06
          );
        }
      }

      if (this.irumbuParts && this.hero === 'agni') {
        const ip = this.irumbuParts;
        if (this.vmFlare > 0.7 && this.irumbuFireTime < 0) {
          this.irumbuFireTime = 0;
        }
        let curl = 0.08 + Math.sin(this.elapsedTime * 1.8) * 0.02;
        let flare = this.vmFlare * 1.8 + this.flyBlend * 1.25;
        if (this.irumbuFireTime >= 0) {
          this.irumbuFireTime += dt * 2.8;
          if (this.irumbuFireTime >= 1) {
            this.irumbuFireTime = -1;
            ip.blastGroup.visible = false;
          } else {
            const p = this.irumbuFireTime;
            const pulse = Math.sin(p * Math.PI);
            curl = 0.08 - pulse * 0.22;
            flare += pulse * 2.6;
            ip.blastGroup.visible = true;
            ip.blastGroup.position.z = -0.06 - p * 1.4;
            const s = 1 + p * 3.2;
            ip.shockRing.scale.set(s, s, 1);
            ip.shockRingMat.opacity = Math.max(0, 1 - p * 1.15);
            ip.blastCore.scale.setScalar(Math.max(0.2, 1.3 - p));
            ip.blastCoreMat.opacity = Math.max(0, 1 - p * 1.1);
          }
        }
        ip.fingerJoints.forEach((fj, idx) => {
          const offset = idx * 0.015;
          fj.basePivot.rotation.x = curl + offset;
          fj.midPivot.rotation.x = (curl + 0.08) * 1.1;
          fj.tipPivot.rotation.x = (curl + 0.06) * 0.9;
        });
        ip.thumbMid.rotation.x = curl * 0.5;
        ip.thumbTip.rotation.x = curl * 0.4;
        ip.cyanGlowMat.emissiveIntensity = 0.75 + flare;
        ip.emberGlowMat.emissiveIntensity = 0.9 + flare * 1.2;
      }

      if (this.vmGlowRing) {
        const spinBoost = this.flying ? 2.8 : 1;
        this.vmGlowRing.rotation.z += dt * (this.hero === 'thoran' ? 3.2 : 4.2) * spinBoost;
        const s =
          1 +
          this.vmFlare * 0.45 +
          this.flyBlend * 0.35 +
          Math.sin(this.elapsedTime * (this.flying ? 12 : 6)) * 0.07;
        this.vmGlowRing.scale.setScalar(s);
      }
      if (this.vmLight) {
        this.vmLight.intensity = 1.3 + this.vmFlare * 2.2 + this.flyBlend * 1.4;
      }

      this.hudSyncAccum += dt;
      if (this.hudSyncAccum >= 0.12) {
        this.hudSyncAccum = 0;
        this.emitHud();
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    if (this.labGroup) {
      disposeClonedMetricLabMaterials(this.labGroup);
      this.labGroup = null;
    }
    this.labGrid = null;
    if (this.mjolnirVmModel) {
      disposeClonedMjolnirMaterials(this.mjolnirVmModel);
      this.mjolnirVmModel = null;
    }
    if (this.mjolnirProjTemplate) {
      disposeClonedMjolnirMaterials(this.mjolnirProjTemplate);
      this.mjolnirProjTemplate = null;
    }

    this.envRT.dispose();
    this.hammerRuneTex.dispose();
    this.shadowTex.dispose();
    this.haloTex.dispose();
    this.cyanGlowTex.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !obj.userData?.sharedAsset) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m && !m.userData?.sharedTexture) m.dispose();
        });
      }
    });
    this.renderer.dispose();
  }
}
