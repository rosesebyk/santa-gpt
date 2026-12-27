import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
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
  createAlertIconTexture,
  createAwningTexture,
  createBossChassisTexture,
  createBossDisplayTexture,
  createBrickBumpTexture,
  createBrickFacadeTexture,
  createClockFaceTexture,
  createCobbleBumpTexture,
  createCobbleRoadTexture,
  createHammerRuneTexture,
  createIcePondTexture,
  createRadialTexture,
  createRoofSlateTexture,
  createSignboardTexture,
  createSkyDomeTexture,
  createSnowflakeTexture,
  createSnowGroundTexture,
  createSockKnitTexture,
  createWarmWindowTexture,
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
}

interface PresentItem {
  mesh: THREE.Group;
  x: number;
  z: number;
  baseY: number;
  collected: boolean;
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

interface BossHazard {
  kind: 'rain' | 'wall';
  warningMesh: THREE.Mesh;
  activeMesh: THREE.Object3D | null;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  radius: number;
  halfW: number;
  halfD: number;
  warnTimer: number;
  activeTimer: number;
  triggered: boolean;
  hitPlayer: boolean;
}

interface BossEntity {
  mesh: THREE.Group;
  drumGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  sirenL: THREE.Mesh;
  sirenR: THREE.Mesh;
  dialA: THREE.Mesh;
  dialB: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  hp: number;
  maxHp: number;
  attackCd: number;
  patternIndex: number;
  attackLabel: string;
  labelTimer: number;
  hitFlash: number;
  bubbleAccum: number;
}

interface CitizenEntity {
  mesh: THREE.Group;
  bodyGroup: THREE.Group;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  alertSprite: THREE.Sprite;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  walkSpeed: number;
  animPhase: number;
  state: 'walk' | 'scared' | 'happy';
  fallBackTimer: number;
  scaredTimer: number;
  baseYaw: number;
  isKid?: boolean;
  persona?: 'man' | 'woman' | 'girl' | 'boy';
}

interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onDialogue: (speaker: string, text: string) => void;
  onDamage: () => void;
  onHitConfirm?: (isKill: boolean) => void;
  onVictory: () => void;
  onDefeat: () => void;
  onPauseRequest: () => void;
  onContextLost: (lost: boolean) => void;
}

const PRESENT_COORDS: [number, number][] = [
  [-9, -15],
  [9, -15],
  [-9, 14],
  [9, 15],
  [-20, -20],
  [20, -20],
  [-20, 20],
  [0, -30],
];

const ENEMY_COORDS: [number, number][] = [
  [-9, -22],
  [11, -24],
  [-25, -4],
  [24, 5],
  [-10, 25],
  [12, 26],
  [-30, 12],
  [29, -12],
];

const BUILDING_SPECS: Array<{
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
  mortar: string;
  awning: string;
  sign: string;
  signBg: string;
  roof: string;
  rotY: number;
  style: 'gable' | 'turret' | 'mansard' | 'stepped' | 'chalet' | 'clock' | 'bay' | 'timber' | 'arch' | 'loft';
}> = [
  // 4 Iconic Central Plaza Shops (each unique silhouette & open walk-in interior!)
  { x: -13, z: -18.5, w: 9.8, d: 10.2, h: 10.8, color: '#8f3f30', mortar: '#e5dacd', awning: '#b91c1c', sign: 'BAKERY', signBg: '#7f1d1d', roof: '#2a3545', rotY: 0, style: 'gable' },
  { x: 13, z: -18.5, w: 9.8, d: 10.2, h: 11.4, color: '#245864', mortar: '#cbd5e1', awning: '#0f766e', sign: 'TOY SHOP', signBg: '#134e4a', roof: '#1d3242', rotY: 0, style: 'turret' },
  { x: -13, z: 18.5, w: 10.4, d: 9.8, h: 9.6, color: '#2f6a4f', mortar: '#dde7df', awning: '#15803d', sign: 'GROCERY', signBg: '#14532d', roof: '#26342e', rotY: Math.PI, style: 'mansard' },
  { x: 13, z: 18.5, w: 9.6, d: 10.0, h: 10.8, color: '#7d5436', mortar: '#e6d8c7', awning: '#92400e', sign: 'BOOKS', signBg: '#78350f', roof: '#342723', rotY: Math.PI, style: 'stepped' },
  // 6 Distinct Mid-Town European Townhouses
  { x: -24, z: -12, w: 8.2, d: 7.8, h: 8.8, color: '#8c3f58', mortar: '#f1dce5', awning: '#be185d', sign: 'SWEETS', signBg: '#9f1239', roof: '#382532', rotY: Math.PI / 2, style: 'chalet' },
  { x: 24, z: -12, w: 8.2, d: 7.8, h: 10.4, color: '#2f4e6b', mortar: '#d6e2ef', awning: '#1e3a8a', sign: 'CLOCKS', signBg: '#1e3a8a', roof: '#1e2c3d', rotY: -Math.PI / 2, style: 'clock' },
  { x: -24, z: 12, w: 8.4, d: 7.6, h: 9.2, color: '#5c3f6e', mortar: '#e8dff0', awning: '#0f766e', sign: 'GIFTS', signBg: '#065f46', roof: '#2c253d', rotY: Math.PI / 2, style: 'bay' },
  { x: 24, z: 12, w: 8.8, d: 7.6, h: 9.6, color: '#784e30', mortar: '#e8ddd0', awning: '#b45309', sign: 'INN', signBg: '#7c2d12', roof: '#33241c', rotY: -Math.PI / 2, style: 'timber' },
  { x: -12, z: -32, w: 8.6, d: 7.8, h: 9.4, color: '#6f3230', mortar: '#e4d5cf', awning: '#991b1b', sign: 'CAFE', signBg: '#7f1d1d', roof: '#262b36', rotY: Math.PI / 2, style: 'arch' },
  { x: 12, z: -32, w: 8.6, d: 7.8, h: 9.8, color: '#2b5955', mortar: '#d4e2df', awning: '#0d9488', sign: 'CRAFTS', signBg: '#115e59', roof: '#223332', rotY: -Math.PI / 2, style: 'loft' },
];

const SIDE_HOUSE_SPECS = [
  // Outer neighborhood Alpine cottages framing Christmas City
  { x: -37, z: -18, w: 7.4, d: 6.8, h: 5.5, color: '#8f4739', roof: '#283342', rotY: Math.PI / 2 },
  { x: -37, z: -31, w: 7.0, d: 6.4, h: 5.0, color: '#3b6064', roof: '#3b2b22', rotY: Math.PI / 2 },
  { x: 37, z: -18, w: 7.2, d: 6.8, h: 5.3, color: '#6b4f6e', roof: '#2a3444', rotY: -Math.PI / 2 },
  { x: 37, z: -31, w: 7.4, d: 6.6, h: 5.7, color: '#8a6240', roof: '#3a2a20', rotY: -Math.PI / 2 },
  { x: -37, z: 18, w: 7.2, d: 6.6, h: 5.2, color: '#476a6f', roof: '#272c36', rotY: Math.PI / 2 },
  { x: -37, z: 31, w: 7.0, d: 6.4, h: 5.4, color: '#7f3f38', roof: '#3b2a22', rotY: Math.PI / 2 },
  { x: 37, z: 18, w: 7.4, d: 6.6, h: 5.2, color: '#85583a', roof: '#253140', rotY: -Math.PI / 2 },
  { x: 37, z: 31, w: 7.0, d: 6.2, h: 4.9, color: '#554971', roof: '#362620', rotY: -Math.PI / 2 },
  // Flanking southern cottages closing the town vista
  { x: -16, z: 36, w: 7.8, d: 6.6, h: 5.8, color: '#7c3f34', roof: '#253140', rotY: Math.PI },
  { x: 16, z: 36, w: 7.6, d: 6.6, h: 5.6, color: '#2f5d62', roof: '#3b2920', rotY: Math.PI },
];

const CITIZEN_SPAWNS: Array<{
  x: number;
  z: number;
  coat: number;
  hat: number;
  scarf: number;
  isKid?: boolean;
  persona?: 'man' | 'woman' | 'girl' | 'boy';
  hairColor?: number;
  scale?: number;
  backpack?: number;
}> = [
  // Central Plaza Adults — Men & Women
  { x: -16, z: -4, coat: 0xbe123c, hat: 0xfef08a, scarf: 0xf8fafc, persona: 'woman', hairColor: 0x451a03 },
  { x: -29, z: -22, coat: 0x0f766e, hat: 0xf43f5e, scarf: 0xfbbf24, persona: 'man', hairColor: 0x1f2937 },
  { x: 14.5, z: -4.2, coat: 0x1d4ed8, hat: 0xf8fafc, scarf: 0xe11d48, persona: 'man', hairColor: 0x3b2416 },
  { x: 29, z: -22, coat: 0x7e22ce, hat: 0xfbbf24, scarf: 0xf8fafc, persona: 'woman', hairColor: 0x92400e },
  { x: -29, z: 4, coat: 0xb45309, hat: 0x5ed9d7, scarf: 0xf8fafc, persona: 'man', hairColor: 0x1e293b },
  { x: -29, z: 24, coat: 0x15803d, hat: 0xf43f5e, scarf: 0xfef08a, persona: 'woman', hairColor: 0x291a12 },
  { x: 29, z: 4, coat: 0x9f1239, hat: 0x93c5fd, scarf: 0xf8fafc, persona: 'woman', hairColor: 0xd97706 },
  { x: 29, z: 24, coat: 0x0369a1, hat: 0xfbbf24, scarf: 0xf43f5e, persona: 'man', hairColor: 0x451a03 },
  { x: -7.5, z: -2.2, coat: 0x6d28d9, hat: 0xf43f5e, scarf: 0xfef08a, persona: 'woman', hairColor: 0x1c1917 },
  { x: 7.5, z: -2.2, coat: 0xc2410c, hat: 0x5ed9d7, scarf: 0xf8fafc, persona: 'man', hairColor: 0x78350f },
  { x: -4.2, z: -21, coat: 0x047857, hat: 0xfef08a, scarf: 0xe11d48, persona: 'man', hairColor: 0x334155 },
  { x: 4.2, z: -21, coat: 0xbe185d, hat: 0xf8fafc, scarf: 0xfbbf24, persona: 'woman', hairColor: 0x3b2416 },
  { x: -12, z: 9.5, coat: 0x1e40af, hat: 0xfbbf24, scarf: 0xf8fafc, persona: 'man', hairColor: 0x1f2937 },
  { x: 12, z: 9.5, coat: 0xa21caf, hat: 0x5ed9d7, scarf: 0xfef08a, persona: 'woman', hairColor: 0xb45309 },
  // Outer District Women & Men (Restaurants, Velvet Salon, City Library, Flower Shop, Boutique, Music Shop, Diner!)
  { x: -24, z: -53.5, coat: 0x9f1239, hat: 0xfce7f3, scarf: 0xfef08a, persona: 'woman', hairColor: 0x291a12 }, // La Bella Bistro
  { x: -20.5, z: -54.0, coat: 0x1e3a8a, hat: 0xe2e8f0, scarf: 0xf43f5e, persona: 'man', hairColor: 0x3b2416 },
  { x: 24, z: -53.5, coat: 0x15803d, hat: 0xfef3c7, scarf: 0xdc2626, persona: 'man', hairColor: 0x1f2937 }, // Mario's Pizzeria
  { x: 20.5, z: -54.2, coat: 0xdb2777, hat: 0xfef08a, scarf: 0xf8fafc, persona: 'woman', hairColor: 0x92400e },
  { x: -24, z: 53.5, coat: 0xec4899, hat: 0xfce7f3, scarf: 0xf8fafc, persona: 'woman', hairColor: 0xd97706 }, // Velvet Salon
  { x: -20.8, z: 54.0, coat: 0x9333ea, hat: 0xfef08a, scarf: 0xfce7f3, persona: 'woman', hairColor: 0x1c1917 },
  { x: 24, z: 53.5, coat: 0x0f766e, hat: 0xfbbf24, scarf: 0xf8fafc, persona: 'man', hairColor: 0x451a03 }, // Starlight Diner
  { x: 20.2, z: 54.2, coat: 0xe11d48, hat: 0xf8fafc, scarf: 0xfef08a, persona: 'woman', hairColor: 0x78350f },
  { x: -60.0, z: -22.0, coat: 0x4338ca, hat: 0xfef3c7, scarf: 0xfbbf24, persona: 'woman', hairColor: 0x3b2416 }, // City Library
  { x: -60.0, z: 22.0, coat: 0x059669, hat: 0xfce7f3, scarf: 0xf43f5e, persona: 'woman', hairColor: 0xb45309 }, // Flower Shop
  { x: 62.0, z: -20.0, coat: 0xbe185d, hat: 0xf8fafc, scarf: 0xfbbf24, persona: 'woman', hairColor: 0x1c1917 }, // Boutique
  { x: 62.0, z: 20.0, coat: 0x0284c7, hat: 0xfef08a, scarf: 0xf8fafc, persona: 'man', hairColor: 0x451a03 }, // Music Shop
  // 16 Playful Winter Children — Boys & Girls!
  { x: -6.0, z: -8.2, coat: 0xf43f5e, hat: 0xfef08a, scarf: 0x5ed9d7, isKid: true, persona: 'girl', hairColor: 0x451a03, scale: 0.64, backpack: 0xf472b6 },
  { x: 6.1, z: -8.0, coat: 0x0ea5e9, hat: 0xf43f5e, scarf: 0xf8fafc, isKid: true, persona: 'boy', hairColor: 0x1e293b, scale: 0.62, backpack: 0xf59e0b },
  { x: 14.2, z: -0.5, coat: 0x10b981, hat: 0xfbbf24, scarf: 0xf8fafc, isKid: true, persona: 'girl', hairColor: 0x92400e, scale: 0.66, backpack: 0xa855f7 },
  { x: 15.8, z: -2.2, coat: 0xf59e0b, hat: 0xec4899, scarf: 0xf8fafc, isKid: true, persona: 'girl', hairColor: 0xd97706, scale: 0.62, backpack: 0x0f766e },
  { x: -10.5, z: -13.0, coat: 0xa855f7, hat: 0xfef08a, scarf: 0xf8fafc, isKid: true, persona: 'girl', hairColor: 0x291a12, scale: 0.65, backpack: 0xe11d48 },
  { x: -20.5, z: -22.5, coat: 0x2563eb, hat: 0x22c55e, scarf: 0xfef08a, isKid: true, persona: 'boy', hairColor: 0x3b2416, scale: 0.64, backpack: 0xf97316 },
  { x: 20.5, z: -22.0, coat: 0xe11d48, hat: 0x38bdf8, scarf: 0xf8fafc, isKid: true, persona: 'boy', hairColor: 0x1c1917, scale: 0.63, backpack: 0xfbbf24 },
  { x: -20.2, z: 24.0, coat: 0x14b8a6, hat: 0xf43f5e, scarf: 0xfef08a, isKid: true, persona: 'girl', hairColor: 0x78350f, scale: 0.67, backpack: 0xf472b6 },
  { x: -13.2, z: 10.6, coat: 0xf97316, hat: 0x5ed9d7, scarf: 0xf8fafc, isKid: true, persona: 'boy', hairColor: 0x451a03, scale: 0.61, backpack: 0x1e40af },
  { x: 13.5, z: 10.8, coat: 0xec4899, hat: 0xfef08a, scarf: 0x0ea5e9, isKid: true, persona: 'girl', hairColor: 0x92400e, scale: 0.65, backpack: 0x15803d },
  // Girls & Boys visiting new districts!
  { x: -26.5, z: -54.5, coat: 0xf472b6, hat: 0xfef08a, scarf: 0xf8fafc, isKid: true, persona: 'girl', hairColor: 0xd97706, scale: 0.64, backpack: 0x9333ea },
  { x: 26.5, z: -54.5, coat: 0x38bdf8, hat: 0xef4444, scarf: 0xfef08a, isKid: true, persona: 'boy', hairColor: 0x1e293b, scale: 0.63, backpack: 0x16a34a },
  { x: -26.2, z: 54.5, coat: 0xc084fc, hat: 0xfce7f3, scarf: 0xfef08a, isKid: true, persona: 'girl', hairColor: 0x3b2416, scale: 0.63, backpack: 0xec4899 },
  { x: -60.5, z: -18.5, coat: 0xfb7185, hat: 0xfef3c7, scarf: 0x0ea5e9, isKid: true, persona: 'girl', hairColor: 0x291a12, scale: 0.65, backpack: 0x6366f1 },
  { x: 61.5, z: -16.8, coat: 0xf43f5e, hat: 0xfce7f3, scarf: 0xfbbf24, isKid: true, persona: 'girl', hairColor: 0x92400e, scale: 0.64, backpack: 0xdb2777 },
  { x: 61.5, z: 16.5, coat: 0x22c55e, hat: 0xfef08a, scarf: 0xef4444, isKid: true, persona: 'boy', hairColor: 0x451a03, scale: 0.63, backpack: 0x2563eb },
];

const LAMP_COORDS: [number, number][] = [
  [-6.2, -10.5],
  [6.2, -10.5],
  [-6.2, 10.5],
  [6.2, 10.5],
  [-18, -6.2],
  [18, -6.2],
  [-18, 6.2],
  [18, 6.2],
  [-29, -8],
  [29, -8],
  [-29, 8],
  [29, 8],
  [-29, -24],
  [29, -24],
  [-29, 24],
  [29, 24],
  // North Ring Avenue (z = -56)
  [-48, -51],
  [-24, -51],
  [-8, -51],
  [8, -51],
  [24, -51],
  [44, -51],
  [60, -51],
  // South Ring Avenue (z = 56)
  [-48, 51],
  [-24, 51],
  [-8, 51],
  [8, 51],
  [24, 51],
  [44, 51],
  [60, 51],
  // West Promenade Avenue (x = -62)
  [-57, -38],
  [-57, -10],
  [-57, 10],
  [-57, 38],
  // East Station Boulevard (x = 64)
  [59, -38],
  [59, -10],
  [59, 10],
  [59, 38],
];

export class ChristmasCityEngine {
  private canvas: HTMLCanvasElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private isSoftwareGl = false;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private snowPoints: THREE.Points;
  private santaFlakesPoints: THREE.Points;
  private goldSparkPoints: THREE.Points;
  private auroraUniforms: { uTime: { value: number } } | null = null;

  private colliders: BoxCollider[] = [];
  private disposableTextures: THREE.Texture[] = [];
  private envRT: THREE.WebGLRenderTarget | null = null;
  private maxAniso = 1;
  private haloTex: THREE.CanvasTexture;
  private warmGroundTex: THREE.CanvasTexture;
  private cyanGlowTex: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;
  private alertIconTex: THREE.CanvasTexture;
  private brickBumpTex: THREE.CanvasTexture;
  private cobbleBumpTex: THREE.CanvasTexture;
  private shopWinTex: THREE.CanvasTexture;
  private aptWinTex: THREE.CanvasTexture;
  private stainedWinTex: THREE.CanvasTexture;
  private clockFaceTex: THREE.CanvasTexture;
  private icePondTex: THREE.CanvasTexture;
  private sockTexRed: THREE.CanvasTexture;
  private sockTexTeal: THREE.CanvasTexture;
  private bossChassisTex: THREE.CanvasTexture;
  private bossDisplayTex: THREE.CanvasTexture;
  private hammerRuneTex: THREE.CanvasTexture;

  private playerGroup: THREE.Group | null = null;
  private viewmodelGroup: THREE.Group | null = null;
  private vmGlowRing: THREE.Object3D | null = null;
  private vmLight: THREE.PointLight | null = null;
  private vmHammerSlot: THREE.Group | null = null;
  private vmHammerFallback: THREE.Group | null = null;
  private mjolnirVmModel: THREE.Group | null = null;
  private mjolnirVmHeadCenter = new THREE.Vector3(0, 0.49, 0);
  private mjolnirProjTemplate: THREE.Group | null = null;
  private irumbuParts: IrumbuGauntletParts | null = null;
  private irumbuFireTime = -1;
  private treeStar: THREE.Group | null = null;
  private twinkleLights: Array<{ mat: THREE.MeshBasicMaterial; base: THREE.Color }> = [];
  private chimneyTops: THREE.Vector3[] = [];
  private smokeAccum = 0;

  private enemies: SockMonster[] = [];
  private citizens: CitizenEntity[] = [];
  private shopAnimators: Array<{
    actor: THREE.Object3D;
    armWave?: THREE.Object3D;
    kind: 'keeper' | 'cart';
    baseX: number;
    baseZ: number;
    range: number;
    phase: number;
  }> = [];
  private petEntities: Array<{
    mesh: THREE.Group;
    tail: THREE.Object3D;
    legs: THREE.Object3D[];
    kind: 'dog' | 'cat';
    homeX: number;
    homeZ: number;
    targetX: number;
    targetZ: number;
    speed: number;
    phase: number;
  }> = [];
  private trainGroup: THREE.Group | null = null;
  private trainWheels: THREE.Object3D[] = [];
  private trainZ = -48;
  private trainPauseTimer = 0;
  private trainSmokeAccum = 0;
  private barberPoles: THREE.Object3D[] = [];
  private crossingLights: Array<{ mat: THREE.MeshBasicMaterial; phase: number }> = [];
  private presents: PresentItem[] = [];
  private projectiles: Projectile[] = [];
  private vfxList: VfxItem[] = [];
  private bossHazards: BossHazard[] = [];
  private bossObj: BossEntity | null = null;

  private mode: 'playing' | 'paused' | 'ended' = 'playing';
  private hero: HeroId = 'thoran';
  private hp = 100;
  private readonly maxHp = 100;
  private energy = 0; // Charges from landing attacks & kills
  private stamina = 100;
  private sprintExhausted = false;
  private isSprinting = false;
  private dashTimer = 0;
  private dashCooldown = 0;
  private readonly dashMaxCooldown = 1.05;
  private dashDir = new THREE.Vector3();
  private flightFuel = 100;
  private reserveFlightBattery = 100; // Extra battery for Irimbu Man
  private weakenedTimer = 0; // 60s weaker attacks after Irimbu Man reserve kicks in
  private flying = false;
  private gentleDescent = false;
  private uncontrolledFall = false;
  private fallPeakY = 0;
  private cameraShake = 0;
  private presentsCollected = 0;
  private readonly totalPresents = PRESENT_COORDS.length;
  private kills = 0;
  private readonly targetKills = 6;
  private bossSpawned = false;
  private bossDefeated = false;

  private camYaw = 0;
  private camPitch = 0;
  private targetCamYaw = 0;
  private targetCamPitch = 0;
  private camRoll = 0;
  private velX = 0;
  private velZ = 0;
  private playerVelY = 0;
  private isGrounded = true;
  private walkBobTime = 0;
  private viewmodelSwing = 0;
  private vmFlare = 0;
  private flyBlend = 0;
  private attackCooldown = 0;
  private rangedCooldown = 0;
  private specialCooldown = 0;
  private draggingCam = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private keys: Record<string, boolean> = {};

  private rafId = 0;
  private lastHudKey = '';
  private lastTime = 0;
  private elapsedTime = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, hero: HeroId, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.hero = hero;
    this.callbacks = callbacks;

    // Detect software WebGL safely for multi-pass post-processing & shadow cost only
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.1)
    );
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.maxAniso = this.isSoftwareGl
      ? 1
      : Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1d3a);
    // Keep the entire playable city crisp while adding luminous winter twilight depth on far ridges
    this.scene.fog = new THREE.Fog(0x0e2242, 125, 315);

    if (!this.isSoftwareGl) {
      this.envRT = this.createNightCityEnv();
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.85;
    }

    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 320);
    this.scene.add(this.camera);

    // Pre-generate shared procedural PBR textures
    this.haloTex = this.trackTex(createRadialTexture('rgba(255, 224, 145, 0.95)', 'rgba(255, 165, 50, 0)'));
    this.warmGroundTex = this.trackTex(createRadialTexture('rgba(255, 195, 95, 0.36)', 'rgba(255, 150, 40, 0)'));
    this.cyanGlowTex = this.trackTex(createRadialTexture('rgba(125, 245, 244, 0.9)', 'rgba(14, 165, 164, 0)'));
    this.shadowTex = this.trackTex(createRadialTexture('rgba(6, 12, 24, 0.52)', 'rgba(6, 12, 24, 0)'));
    this.alertIconTex = this.trackTex(createAlertIconTexture());
    this.brickBumpTex = this.trackTex(createBrickBumpTexture());
    this.cobbleBumpTex = this.trackTex(createCobbleBumpTexture());
    this.shopWinTex = this.trackTex(createWarmWindowTexture('shop'));
    this.aptWinTex = this.trackTex(createWarmWindowTexture('apartment'));
    this.stainedWinTex = this.trackTex(createWarmWindowTexture('stained'));
    this.clockFaceTex = this.trackTex(createClockFaceTexture());
    this.icePondTex = this.trackTex(createIcePondTexture());
    this.sockTexRed = this.trackTex(createSockKnitTexture('#be123c', '#f8fafc', '#15803d'));
    this.sockTexTeal = this.trackTex(createSockKnitTexture('#0f766e', '#fde68a', '#1e293b'));
    this.bossChassisTex = this.trackTex(createBossChassisTexture());
    this.bossDisplayTex = this.trackTex(createBossDisplayTexture());
    this.hammerRuneTex = this.trackTex(createHammerRuneTexture());

    this.buildLights();
    this.buildSkyDome();
    this.buildWorld();
    this.snowPoints = this.buildSnow();
    this.santaFlakesPoints = this.buildSantaFlakes();
    this.goldSparkPoints = this.buildGoldSparks();

    this.bindEvents();
    this.reset(hero);
    this.preloadMjolnir();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.animate(this.lastTime);
  }

  private preloadMjolnir(): void {
    Promise.all([
      cloneMjolnir({
        targetHeight: 0.96,
        brightenMetals: true,
        emissiveTintHex: 0x16384a,
        emissiveIntensity: 0.28,
      }),
      cloneMjolnir({
        targetHeight: 1.08,
        brightenMetals: true,
        emissiveTintHex: 0x22a6b3,
        emissiveIntensity: 0.45,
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
        // Keep procedural fallback hammer silently if GLB fails to load
      });
  }

  private attachLoadedMjolnirToViewmodel(): void {
    if (this.hero !== 'thoran' || !this.mjolnirVmModel || !this.vmHammerSlot) return;
    if (this.mjolnirVmModel.parent === this.vmHammerSlot) return;
    if (this.vmHammerFallback) {
      this.vmHammerSlot.remove(this.vmHammerFallback);
    }
    this.vmHammerSlot.add(this.mjolnirVmModel);
    if (this.vmGlowRing) {
      this.vmGlowRing.position.copy(this.mjolnirVmHeadCenter);
    }
  }

  private createNightCityEnv(): THREE.WebGLRenderTarget {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x162947);

    const addPanel = (color: number, w: number, h: number, pos: THREE.Vector3) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
      );
      mesh.position.copy(pos);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
      return mesh;
    };

    const panels = [
      addPanel(0xdcebff, 16, 16, new THREE.Vector3(0, 12, 0)),       // Luminous moonlit sky zenith
      addPanel(0xfff6dc, 10, 10, new THREE.Vector3(10, 9, 8)),       // Crisp full moon highlight
      addPanel(0xffbe6b, 14, 10, new THREE.Vector3(-11, 4, 9)),      // Warm golden Christmas plaza bounce
      addPanel(0x3de8d0, 14, 8, new THREE.Vector3(-8, 7, -11)),      // Aurora borealis teal reflection
      addPanel(0x52719e, 18, 18, new THREE.Vector3(0, -10, 0)),      // Bright moonlit snow bounce below
    ];

    const rt = pmrem.fromScene(envScene, 0.04);
    panels.forEach((p) => {
      p.geometry.dispose();
      (p.material as THREE.Material).dispose();
    });
    pmrem.dispose();
    return rt;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.disposableTextures.push(tex);
    return tex;
  }

  private addCollider(x: number, z: number, w: number, d: number, h: number): void {
    this.colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      maxY: h,
    });
  }

  private addGroundGlow(x: number, z: number, size: number): void {
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        map: this.warmGroundTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(x, 0.06, z);
    this.scene.add(glow);
  }

  private buildSkyDome(): void {
    const skyTex = this.trackTex(createSkyDomeTexture());
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(220, 32, 18),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(sky);

    // Radiant winter full moon + dual atmospheric glow halos
    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(7.2, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false })
    );
    moonMesh.position.set(62, 84, -112);
    this.scene.add(moonMesh);

    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.haloTex,
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    moonHalo.scale.set(56, 56, 1);
    moonHalo.position.copy(moonMesh.position);
    this.scene.add(moonHalo);

    const moonCoreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.haloTex,
        color: 0xfff4cc,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    moonCoreGlow.scale.set(24, 24, 1);
    moonCoreGlow.position.copy(moonMesh.position);
    this.scene.add(moonCoreGlow);

    // Animated GLSL Aurora Borealis northern lights curtains rippling vibrantly across the twilight sky
    this.auroraUniforms = { uTime: { value: 0 } };
    const auroraMat = new THREE.ShaderMaterial({
      uniforms: this.auroraUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * 0.042) * 9.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float wave1 = sin(vUv.x * 11.0 + uTime * 0.42) * 0.5 + 0.5;
          float wave2 = sin(vUv.x * 26.0 - uTime * 0.62 + 1.4) * 0.5 + 0.5;
          float rays = sin(vUv.x * 68.0 + uTime * 0.9) * 0.5 + 0.5;
          float curtain = pow(max(0.0, 1.0 - abs(vUv.y - 0.34) * 1.85), 1.9);
          float alpha = curtain * (0.28 + 0.48 * wave1 * wave2 + 0.22 * rays * vUv.y);
          float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
          vec3 emerald = vec3(0.18, 0.96, 0.74);
          vec3 cyan = vec3(0.24, 0.66, 1.0);
          vec3 violet = vec3(0.56, 0.38, 0.98);
          vec3 col = mix(emerald, cyan, smoothstep(0.15, 0.62, vUv.y + wave2 * 0.2));
          col = mix(col, violet, smoothstep(0.58, 1.0, vUv.y));
          gl_FragColor = vec4(col, alpha * edgeFade * 0.56);
        }
      `,
    });
    const ribbon1 = new THREE.Mesh(new THREE.PlaneGeometry(250, 62, 36, 1), auroraMat);
    ribbon1.position.set(0, 68, -118);
    ribbon1.rotation.x = 0.28;
    this.scene.add(ribbon1);

    const ribbon2 = new THREE.Mesh(new THREE.PlaneGeometry(210, 52, 32, 1), auroraMat);
    ribbon2.position.set(-48, 76, -86);
    ribbon2.rotation.set(0.34, 0.55, 0);
    this.scene.add(ribbon2);
  }

  private buildLights(): void {
    // Luminous winter sky-to-snow bounce so shadows stay rich sapphire instead of crushed black
    this.scene.add(new THREE.HemisphereLight(0x8bb8ed, 0x364c6e, 1.05));

    // Crisp silver-blue moonlight casting clean shadows across the square (sole shadow caster for smooth FPS)
    const moon = new THREE.DirectionalLight(0xd8eaff, 1.25);
    moon.position.set(38, 66, 32);
    moon.castShadow = !this.isSoftwareGl;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.bias = -0.0004;
    moon.shadow.normalBias = 0.04;
    moon.shadow.camera.near = 10;
    moon.shadow.camera.far = 180;
    const d = 62;
    moon.shadow.camera.left = -d;
    moon.shadow.camera.right = d;
    moon.shadow.camera.top = d;
    moon.shadow.camera.bottom = -d;
    this.scene.add(moon);

    // Core warm golden holiday light pools illuminating cottages, tree, and glistening cobbles
    const warmPoolCoords: Array<[number, number, number, number, number]> = [
      [0, 8.0, -5.5, 42, 42],      // Grand Tree centerpiece
      [0, 12.0, -40, 34, 38],      // Clock Tower landmark glow
      [-14, 5.8, 0, 28, 32],       // West plaza shops
      [16, 5.6, 0, 28, 32],        // East plaza & frozen skating pond
      [-48.5, 6.0, 0, 28, 34],     // Winter Park
      [45.5, 5.6, 0, 28, 32],      // Station 1 platform
    ];
    warmPoolCoords.forEach(([lx, ly, lz, intensity, dist]) => {
      const pt = new THREE.PointLight(0xffb866, intensity, dist, 1.55);
      pt.position.set(lx, ly, lz);
      this.scene.add(pt);
    });

    // Warm golden edge rim light from opposite the moon for cinematic warm-vs-cool depth
    const rimLight = new THREE.DirectionalLight(0xffcb80, 0.44);
    rimLight.position.set(-42, 26, -34);
    this.scene.add(rimLight);
  }

  private buildWorld(): void {
    const snowTex = this.trackTex(createSnowGroundTexture());
    snowTex.repeat.set(14, 14);
    snowTex.anisotropy = this.maxAniso;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(310, 310),
      new THREE.MeshStandardMaterial({ map: snowTex, roughness: 0.78, metalness: 0.04 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Intersecting wet-sheen cobblestone snowy roads with crisp stone bump relief (full outer ring network!)
    this.cobbleBumpTex.anisotropy = this.maxAniso;
    const roadTexNS = this.trackTex(createCobbleRoadTexture());
    roadTexNS.repeat.set(1, 12);
    roadTexNS.anisotropy = this.maxAniso;
    const roadMatNS = new THREE.MeshStandardMaterial({
      map: roadTexNS,
      bumpMap: this.cobbleBumpTex,
      bumpScale: 0.14,
      roughness: 0.34,
      metalness: 0.32,
    });
    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 196), roadMatNS);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.y = 0.02;
    roadNS.receiveShadow = true;
    this.scene.add(roadNS);

    const roadTexEW = this.trackTex(createCobbleRoadTexture());
    roadTexEW.rotation = Math.PI / 2;
    roadTexEW.center.set(0.5, 0.5);
    roadTexEW.repeat.set(1, 12);
    roadTexEW.anisotropy = this.maxAniso;
    const roadMatEW = new THREE.MeshStandardMaterial({
      map: roadTexEW,
      bumpMap: this.cobbleBumpTex,
      bumpScale: 0.14,
      roughness: 0.34,
      metalness: 0.32,
    });
    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(196, 9.6), roadMatEW);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.y = 0.03;
    roadEW.receiveShadow = true;
    this.scene.add(roadEW);

    // Outer Ring Routes: North Ring (z=-56), South Ring (z=56), West Promenade (x=-62), East Boulevard (x=64)
    const addRoute = (rx: number, rz: number, rw: number, rd: number, horizontal: boolean) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(rw, rd),
        horizontal ? roadMatEW : roadMatNS
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(rx, horizontal ? 0.028 : 0.024, rz);
      m.receiveShadow = true;
      this.scene.add(m);
    };
    addRoute(0, -56, 152, 8.2, true);   // North Ring Avenue (Restaurants Route)
    addRoute(0, 56, 152, 8.2, true);    // South Ring Avenue (Salon & Diner Route)
    addRoute(-62, 0, 8.2, 122, false);  // West Promenade Avenue (Library & Flower Shop Route)
    addRoute(64, 0, 8.2, 122, false);   // East Station Boulevard (Boutique & Music Shop Route)

    // Realistic crisp pedestrian crosswalk zebra stripes at main intersections
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 });
    const addCrosswalk = (cx: number, cz: number, horizontal: boolean) => {
      for (let i = -3; i <= 3; i++) {
        const s = new THREE.Mesh(
          new THREE.PlaneGeometry(horizontal ? 2.2 : 0.52, horizontal ? 0.52 : 2.2),
          stripeMat
        );
        s.rotation.x = -Math.PI / 2;
        s.position.set(
          horizontal ? cx : cx + i * 1.12,
          0.045,
          horizontal ? cz + i * 1.12 : cz
        );
        this.scene.add(s);
      }
    };
    addCrosswalk(0, -10.2, false);
    addCrosswalk(0, 10.2, false);
    addCrosswalk(-10.2, 0, true);
    addCrosswalk(10.2, 0, true);
    addCrosswalk(0, -50.2, false);
    addCrosswalk(0, 50.2, false);
    addCrosswalk(-24, -51.4, false);
    addCrosswalk(24, -51.4, false);
    addCrosswalk(-24, 51.4, false);
    addCrosswalk(24, 51.4, false);
    addCrosswalk(-57.2, 0, true);
    addCrosswalk(59.2, 0, true);

    // Snow-topped stone curbs framing the central intersection & ring avenues
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    const curbSnowMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fb, roughness: 0.9 });
    [
      [-5.1, -30, 0.6, 42],
      [5.1, -30, 0.6, 42],
      [-5.1, 30, 0.6, 42],
      [5.1, 30, 0.6, 42],
      [-32, -5.1, 44, 0.6],
      [32, -5.1, 44, 0.6],
      [-32, 5.1, 44, 0.6],
      [32, 5.1, 44, 0.6],
      [-32, -60.4, 54, 0.55],
      [32, -60.4, 54, 0.55],
      [-32, 60.4, 54, 0.55],
      [32, 60.4, 54, 0.55],
      [-66.4, -28, 0.55, 48],
      [-66.4, 28, 0.55, 48],
      [68.4, -28, 0.55, 48],
      [68.4, 28, 0.55, 48],
    ].forEach(([cx, cz, cw, cd]) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.22, cd), curbMat);
      curb.position.set(cx, 0.11, cz);
      curb.receiveShadow = true;
      this.scene.add(curb);
      const top = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.05, 0.07, cd + 0.05), curbSnowMat);
      top.position.set(cx, 0.24, cz);
      this.scene.add(top);
    });

    // Grand centerpiece Christmas tree
    this.buildGrandChristmasTree(0, -5.5, 1.85);
    this.addGroundGlow(0, -5.5, 18);

    // 4 detailed courtyard decorated trees
    [
      [-7.2, -11.8, 0.72],
      [7.2, -11.8, 0.72],
      [-7.2, 11.8, 0.68],
      [7.2, 11.8, 0.68],
    ].forEach(([tx, tz, ts]) => this.buildCourtyardTree(tx, tz, ts));

    // Detailed Alpine/Tudor European Christmas buildings
    BUILDING_SPECS.forEach((b) => this.buildDetailedBuilding(b));

    // Cozy residential side houses for the townsfolk
    SIDE_HOUSE_SPECS.forEach((h) => this.buildSideHouse(h));

    // Iconic Christmas City Clock Tower anchoring the north vista
    this.buildClockTower(0, -47);

    // Major New Landmarks: St. Noel's Church, Vintage Auto Car Shop & Artisan Bakery
    this.buildChristmasChurch(-25.5, -31.5);
    this.buildCarShop(25.5, -31.5);
    this.buildBakeryLandmark(-25.5, 29.5);
    this.buildBakeryCart(-10.2, -12.8, Math.PI * 0.25);

    // Parked vintage holiday cars dusted with snow along the cobblestone streets
    this.buildVintageCar(-19.5, 3.6, Math.PI / 2, 0xb91c1c, true);
    this.buildVintageCar(20.5, 22.8, -Math.PI / 2, 0x1e3a8a, true);

    // Grand Winter Family Park (west avenue) & Christmas Express Train Station (east avenue)
    this.buildTownPark(-48.5, 0);
    this.buildTrainStation(45.2, 0);
    this.buildHolidayTrain(50.5);
    this.buildRailroadCrossing(50.5, 0);
    this.buildRailroadCrossing(50.5, -56);
    this.buildRailroadCrossing(50.5, 56);
    this.spawnFamiliesAndPets();

    // New Outer District Specific Landmarks: Restaurants, Hair & Beauty Salon, Public Library, Florist, Boutique & Music Shop!
    this.buildRestaurantBistro(-24, -66.5);
    this.buildPizzeria(24, -66.5);
    this.buildVelvetSalon(-24, 66.5);
    this.buildStarlightDiner(24, 66.5);
    this.buildCityLibrary(-73.5, -22);
    this.buildFlowerShop(-73.5, 22);
    this.buildBoutiqueShop(75.5, -20);
    this.buildMusicShop(75.5, 20);

    // Extra vintage holiday cars parked cleanly along the new ring avenues!
    this.buildVintageCar(-13, -53.2, Math.PI / 2, 0x0f766e, false);
    this.buildVintageCar(13, 53.2, -Math.PI / 2, 0x9f1239, true);
    this.buildVintageCar(-59.2, -32, 0, 0x334155, false);
    this.buildVintageCar(61.2, -32, Math.PI, 0xd97706, true);

    // Specific wooden directional street signposts at key route junctions
    this.buildDirectionPost(-5.8, -50.2, 0, '← BISTRO   PIZZERIA →');
    this.buildDirectionPost(5.8, 50.2, Math.PI, '← DINER     SALON →');
    this.buildDirectionPost(-5.8, -5.8, 0, '← PARK     STATION →');
    this.buildDirectionPost(-56.8, -5.8, Math.PI / 2, '← FLOWER    LIBRARY →');
    this.buildDirectionPost(58.8, 5.8, -Math.PI / 2, '← BOUTIQUE   MUSIC →');

    // Scenic Frozen Skating Pond illuminated with fairy-light arches
    this.buildFrozenPond(20.5, -1.5, 5.2);

    // Festive Wooden Christmas Market Stalls flanking the square
    this.buildMarketStall(-9.2, -5.2, Math.PI / 2, '#b91c1c', 'COCOA');
    this.buildMarketStall(9.2, -5.2, -Math.PI / 2, '#0f766e', 'COOKIES');
    this.buildMarketStall(-9.5, 5.2, Math.PI / 2, '#1e3a8a', 'GIFTS');
    this.buildMarketStall(9.5, 5.2, -Math.PI / 2, '#9a3412', 'CIDER');

    // Illuminated Town Entrance Garlands & Archways spanning the north/south & outer ring streets
    this.buildRoadArchway(0, -26);
    this.buildRoadArchway(0, 26);
    this.buildRoadArchway(0, -56);
    this.buildRoadArchway(0, 56);

    // Cheerful Snowman families around the plaza, pond & outer boulevards
    this.buildSnowman(-6.2, -14.2, 0.3);
    this.buildSnowman(15.2, -4.5, -0.8);
    this.buildSnowman(16.4, -3.2, -1.1, 0.72);
    this.buildSnowman(-15.5, 6.2, 0.9);
    this.buildSnowman(-35, -61.5, 0.4, 0.92);
    this.buildSnowman(35, 61.5, -0.5, 0.88);
    this.buildSnowman(-67, -6, 1.1, 0.9);

    // Ornate wrought-iron street lamps
    LAMP_COORDS.forEach(([lx, lz]) => this.buildStreetLamp(lx, lz));

    // Overhead crisscrossing plaza festoon string lights
    this.buildOverheadStringLights(-6.2, -10.5, 6.2, -10.5, 5.2);
    this.buildOverheadStringLights(-6.2, 10.5, 6.2, 10.5, 5.2);
    this.buildOverheadStringLights(-6.2, -10.5, -6.2, 10.5, 5.1);
    this.buildOverheadStringLights(6.2, -10.5, 6.2, 10.5, 5.1);
    this.buildOverheadStringLights(-6.2, -10.5, 6.2, 10.5, 5.6);
    this.buildOverheadStringLights(6.2, -10.5, -6.2, 10.5, 5.6);

    // Festive park benches & candy-cane bollards
    this.buildParkBench(-6.8, -5.5, Math.PI / 2);
    this.buildParkBench(6.8, -5.5, -Math.PI / 2);
    [
      [-4.4, -10.5],
      [4.4, -10.5],
      [-4.4, 10.5],
      [4.4, 10.5],
    ].forEach(([bx, bz]) => this.buildCandyCaneBollard(bx, bz));

    // Soft sculpted snow drifts around building corners
    [
      [-20, -10, 2.2],
      [20, -10, 2.0],
      [-21, 12, 2.4],
      [21, 12, 2.1],
      [-8, -28, 2.5],
      [8, -28, 2.3],
      [-28, -24, 2.0],
      [28, -24, 2.1],
    ].forEach(([dx, dz, dr]) => {
      const drift = new THREE.Mesh(
        new THREE.SphereGeometry(dr, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        curbSnowMat
      );
      drift.scale.set(1.5, 0.38, 1.2);
      drift.position.set(dx, 0, dz);
      drift.receiveShadow = true;
      this.scene.add(drift);
    });

    // Distant snowy pine forest ring framing the greatly expanded town!
    for (let i = 0; i < 56; i++) {
      const angle = (i / 56) * Math.PI * 2;
      const dist = 94 + (i % 3) * 8;
      // Leave clean rail & avenue corridors open at East/West/North/South!
      const px = Math.cos(angle) * dist;
      const pz = Math.sin(angle) * dist;
      if (Math.abs(px - 50.5) < 4.8) continue;
      this.buildBackgroundPine(px, pz, 1.35 + (i % 3) * 0.32);
    }

    // Encircling snow-capped Alpine mountain peaks for true horizon immersion
    this.buildAlpineMountains();
  }

  private createGabledRoofGroup(
    w: number,
    d: number,
    ridgeH: number,
    slateHex: string,
    snowMat: THREE.Material,
    timberMat: THREE.Material,
    withIcicles = true
  ): THREE.Group {
    const rg = new THREE.Group();
    const overhangW = w + 0.9;
    const overhangD = d + 1.1;

    // True triangular gabled A-frame volume via ExtrudeGeometry
    const tri = new THREE.Shape();
    tri.moveTo(-overhangW / 2, 0);
    tri.lineTo(0, ridgeH);
    tri.lineTo(overhangW / 2, 0);
    tri.closePath();

    const slateTex = this.trackTex(createRoofSlateTexture(slateHex));
    const slateMat = new THREE.MeshStandardMaterial({
      map: slateTex,
      roughness: 0.72,
      metalness: 0.08,
    });

    const roofGeo = new THREE.ExtrudeGeometry(tri, {
      depth: overhangD,
      bevelEnabled: false,
    });
    roofGeo.translate(0, 0, -overhangD / 2);
    const roofMesh = new THREE.Mesh(roofGeo, slateMat);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    rg.add(roofMesh);

    // Snow blanket slabs resting realistically on both roof slopes
    const slopeLen = Math.hypot(overhangW / 2, ridgeH) + 0.15;
    const slopeAng = Math.atan2(ridgeH, overhangW / 2);
    [-1, 1].forEach((side) => {
      const snowSlab = new THREE.Mesh(
        new THREE.BoxGeometry(slopeLen, 0.22, overhangD + 0.12),
        snowMat
      );
      snowSlab.position.set(side * (overhangW * 0.25), ridgeH * 0.52 + 0.1, 0);
      snowSlab.rotation.z = -side * slopeAng;
      rg.add(snowSlab);

      // Dark timber fascia edge along eaves
      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.34, overhangD + 0.2),
        timberMat
      );
      fascia.position.set(side * (overhangW / 2), -0.05, 0);
      rg.add(fascia);

      // Delicate glistening icicles hanging along roof eaves
      if (withIcicles) {
        const iceMat = new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.78,
          roughness: 0.08,
          metalness: 0.25,
        });
        const count = Math.floor(overhangD / 1.4);
        for (let i = 0; i < count; i++) {
          const iz = -overhangD / 2 + 0.7 + i * 1.4;
          const ilen = 0.28 + ((i * 37) % 10) * 0.032;
          const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.055, ilen, 5), iceMat);
          icicle.rotation.x = Math.PI;
          icicle.position.set(side * (overhangW / 2 + 0.06), -0.22 - ilen / 2, iz);
          rg.add(icicle);
        }
      }
    });

    // Timber ridge crest beam along the peak
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, overhangD + 0.25), timberMat);
    ridge.position.y = ridgeH + 0.08;
    rg.add(ridge);

    return rg;
  }

  private addEaveFairyLights(
    parent: THREE.Group,
    width: number,
    y: number,
    z: number,
    spacing = 0.85
  ): void {
    const colors = [0xffe89e, 0xf43f5e, 0x5ed9d7, 0xfbbf24];
    const count = Math.max(3, Math.floor(width / spacing));
    const cord = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.04, 0.04),
      new THREE.MeshBasicMaterial({ color: 0x0f172a })
    );
    cord.position.set(0, y, z);
    parent.add(cord);

    for (let i = 0; i <= count; i++) {
      const lx = -width / 2 + (i / count) * width;
      const dip = Math.sin((i / count) * Math.PI) * 0.14;
      const hex = colors[i % colors.length];
      const mat = new THREE.MeshBasicMaterial({ color: hex });
      this.twinkleLights.push({ mat, base: new THREE.Color(hex) });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), mat);
      bulb.position.set(lx, y - 0.08 - dip, z + 0.04);
      parent.add(bulb);
    }
  }

  private buildSideHouse(h: (typeof SIDE_HOUSE_SPECS)[number]): void {
    const g = new THREE.Group();
    const facadeTex = this.trackTex(createBrickFacadeTexture(h.color, '#e2e8f0'));
    const wallMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      bumpMap: this.brickBumpTex,
      bumpScale: 0.06,
      roughness: 0.86,
    });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.82 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 });
    const winMat = new THREE.MeshStandardMaterial({
      map: this.aptWinTex,
      emissive: 0xffa62b,
      emissiveMap: this.aptWinTex,
      emissiveIntensity: 1.5,
      roughness: 0.18,
      metalness: 0.2,
    });
    const garlandMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.85,
      roughness: 0.24,
    });

    // Raised stone foundation plinth with step
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(h.w + 0.45, 0.72, h.d + 0.45),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
    );
    plinth.position.y = 0.36;
    plinth.receiveShadow = true;
    g.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(h.w, h.h, h.d), wallMat);
    body.position.y = h.h / 2 + 0.4;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Corner half-timber framing posts & crossbeam cornice
    [
      [-h.w / 2, -h.d / 2],
      [h.w / 2, -h.d / 2],
      [-h.w / 2, h.d / 2],
      [h.w / 2, h.d / 2],
    ].forEach(([cx, cz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, h.h + 0.35, 0.32), timberMat);
      post.position.set(cx, h.h / 2 + 0.4, cz);
      g.add(post);
    });
    const belt = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.32, 0.26, h.d + 0.32), timberMat);
    belt.position.y = h.h + 0.3;
    g.add(belt);

    // Real extruded gabled A-frame slate roof with snow blanket & icicles
    const roof = this.createGabledRoofGroup(h.w, h.d, 3.3, h.roof, snowMat, timberMat, true);
    roof.position.y = h.h + 0.35;
    g.add(roof);

    // Glowing roofline fairy lights on front & back eaves
    this.addEaveFairyLights(g, h.w + 0.4, h.h + 0.28, h.d / 2 + 0.56, 0.9);
    this.addEaveFairyLights(g, h.w + 0.4, h.h + 0.28, -h.d / 2 - 0.56, 0.9);

    // Brick chimney with terracotta flue pot & snow cap
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 2.5, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x6b2f24, roughness: 0.9 })
    );
    const chimLocal = new THREE.Vector3(h.w * 0.24, h.h + 2.4, -h.d * 0.14);
    chimney.position.copy(chimLocal);
    g.add(chimney);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 1.18), snowMat);
    cap.position.set(chimLocal.x, chimLocal.y + 1.28, chimLocal.z);
    g.add(cap);
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.48, 8),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.78 })
    );
    pot.position.set(chimLocal.x, chimLocal.y + 1.56, chimLocal.z);
    g.add(pot);

    const worldChim = chimLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), h.rotY);
    worldChim.add(new THREE.Vector3(h.x, 1.85, h.z));
    this.chimneyTops.push(worldChim);

    // Covered front porch with timber posts, wreath door & glowing brass hanging lantern
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 2.15, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x5c2c16, roughness: 0.65 })
    );
    door.position.set(0, 1.52, h.d / 2 + 0.08);
    g.add(door);
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 6, 12), garlandMat);
    wreath.position.set(0, 1.98, h.d / 2 + 0.19);
    g.add(wreath);

    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 1.4), snowMat);
    porchRoof.position.set(0, 2.9, h.d / 2 + 0.65);
    porchRoof.rotation.x = 0.2;
    g.add(porchRoof);
    [-1.18, 1.18].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 0.18), timberMat);
      p.position.set(px, 1.55, h.d / 2 + 1.18);
      g.add(p);
    });
    const porchLantern = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16),
      new THREE.MeshBasicMaterial({ color: 0xffe8a3 })
    );
    porchLantern.position.set(0.85, 2.5, h.d / 2 + 0.9);
    g.add(porchLantern);
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.28, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 })
    );
    step.position.set(0, 0.14, h.d / 2 + 0.72);
    g.add(step);

    // Warm interior windows with timber frames, snow sills & window planter boxes
    [-h.w * 0.3, h.w * 0.3].forEach((wx) => {
      const fFrame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.52, 0.16), timberMat);
      fFrame.position.set(wx, 2.3, h.d / 2 + 0.05);
      const fWin = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.3), winMat);
      fWin.position.set(wx, 2.3, h.d / 2 + 0.14);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 0.32), snowMat);
      sill.position.set(wx, 1.5, h.d / 2 + 0.16);
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 0.26), garlandMat);
      box.position.set(wx, 1.66, h.d / 2 + 0.19);
      g.add(fFrame, fWin, sill, box);

      const bWin = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.3), winMat);
      bWin.position.set(wx, 2.3, -h.d / 2 - 0.06);
      bWin.rotation.y = Math.PI;
      g.add(bWin);
    });
    // Side windows + brass sconce accents
    [-1, 1].forEach((sx) => {
      const sFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.56, 1.48), timberMat);
      sFrame.position.set(sx * (h.w / 2 + 0.05), 2.35, 0);
      const sWin = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1.34), winMat);
      sWin.position.set(sx * (h.w / 2 + 0.14), 2.35, 0);
      sWin.rotation.y = sx * (Math.PI / 2);
      const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), brassMat);
      sconce.position.set(sx * (h.w / 2 + 0.14), 2.4, 1.25);
      g.add(sFrame, sWin, sconce);
    });

    // Cute snowy yard fence posts flanking entrance
    [-h.w * 0.36, h.w * 0.36].forEach((fx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.1), timberMat);
      rail.position.set(fx, 0.72, h.d / 2 + 1.35);
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), timberMat);
      p1.position.set(fx - 0.6, 0.48, h.d / 2 + 1.35);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), timberMat);
      p2.position.set(fx + 0.6, 0.48, h.d / 2 + 1.35);
      g.add(rail, p1, p2);
    });

    g.position.set(h.x, 0, h.z);
    g.rotation.y = h.rotY;
    this.scene.add(g);
    this.addGroundGlow(h.x, h.z, 13.5);

    const rotQuarter = Math.abs(Math.sin(h.rotY)) > 0.5;
    this.addCollider(
      h.x,
      h.z,
      (rotQuarter ? h.d : h.w) + 0.5,
      (rotQuarter ? h.w : h.d) + 0.5,
      h.h + 2.5
    );
  }

  private createShopkeeper(
    apronColor: number,
    shirtColor: number,
    hatType: 'chef' | 'cap' | 'beanie' | 'none' = 'none'
  ): { root: THREE.Group; armR: THREE.Group } {
    const root = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfcd5b5, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.8 });
    const apronMat = new THREE.MeshStandardMaterial({ color: apronColor, roughness: 0.85 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    // Torso & cozy shop apron
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.31, 0.92, 10), shirtMat);
    body.position.y = 1.05;
    body.castShadow = true;
    root.add(body);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.16), apronMat);
    apron.position.set(0, 0.98, 0.22);
    root.add(apron);

    // Legs
    [-0.14, 0.14].forEach((lx) => {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.09, 0.62, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
      );
      leg.position.set(lx, 0.31, 0);
      root.add(leg);
    });

    // Head + smiling eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
    head.position.y = 1.74;
    root.add(head);
    [-0.08, 0.08].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
      eye.position.set(ex, 1.76, 0.215);
      root.add(eye);
    });

    if (hatType === 'chef') {
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.24, 0.18, 12), whiteMat);
      band.position.y = 1.98;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), whiteMat);
      puff.scale.y = 0.72;
      puff.position.y = 2.16;
      root.add(band, puff);
    } else if (hatType === 'cap') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        apronMat
      );
      cap.position.y = 1.78;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.22), apronMat);
      brim.position.set(0, 1.84, 0.2);
      root.add(cap, brim);
    } else if (hatType === 'beanie') {
      const beanie = new THREE.Mesh(
        new THREE.SphereGeometry(0.255, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
        apronMat
      );
      beanie.position.y = 1.8;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      pom.position.y = 2.08;
      root.add(beanie, pom);
    }

    // Arms (right arm waves warmly toward customers!)
    const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.42, 4, 8), shirtMat);
    armL.position.set(-0.34, 1.15, 0.06);
    root.add(armL);

    const armR = new THREE.Group();
    armR.position.set(0.34, 1.38, 0);
    const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.42, 4, 8), shirtMat);
    armRMesh.position.y = -0.22;
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), skinMat);
    handR.position.y = -0.45;
    armR.add(armRMesh, handR);
    root.add(armR);

    return { root, armR };
  }

  private createShopperWithCart(coatColor: number, hatColor: number): THREE.Group {
    const group = new THREE.Group();

    // Shopper behind the cart
    const shopper = this.createShopkeeper(0xf8fafc, coatColor, 'beanie').root;
    shopper.position.set(0, 0, -0.82);
    group.add(shopper);

    // Shiny metallic grocery shopping cart in front!
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      metalness: 0.9,
      roughness: 0.2,
    });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.48, 0.92),
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.85,
        roughness: 0.25,
        wireframe: true,
      })
    );
    basket.position.set(0, 0.72, 0.16);
    group.add(basket);

    // Cart rim & handle bar
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.94), redMat);
    rim.position.set(0, 0.96, 0.16);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.72, 8), redMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, 1.05, -0.34);
    group.add(rim, handle);

    // Cart lower frame & 4 little caster wheels
    const baseFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.88), chromeMat);
    baseFrame.position.set(0, 0.24, 0.16);
    group.add(baseFrame);
    [
      [-0.26, -0.2],
      [0.26, -0.2],
      [-0.26, 0.52],
      [0.26, 0.52],
    ].forEach(([wx, wz]) => {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.09, wz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 6), chromeMat);
      leg.position.set(wx, 0.36, wz);
      group.add(wheel, leg);
    });

    // Colorful groceries inside the basket (milk, oranges, apples, green veggies, bread box!)
    const itemSpecs: Array<[number, number, number, number, number, number, number]> = [
      [-0.16, 0.72, 0.34, 0.16, 0.26, 0.16, 0xf8fafc], // milk carton
      [0.14, 0.68, 0.32, 0.22, 0.18, 0.22, 0xf97316],  // oranges
      [-0.12, 0.68, -0.02, 0.18, 0.2, 0.22, 0x22c55e], // greens
      [0.14, 0.76, -0.04, 0.18, 0.32, 0.18, 0xef4444], // cereal / apples
    ];
    itemSpecs.forEach(([ix, iy, iz, w, h, d, col]) => {
      const item = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
      );
      item.position.set(ix, iy, iz);
      group.add(item);
    });

    // Tiny scarf accent color based on hatColor
    const hatAcc = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.06, 6, 12),
      new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.85 })
    );
    hatAcc.rotation.x = Math.PI / 2;
    hatAcc.position.set(0, 1.5, -0.82);
    group.add(hatAcc);

    return group;
  }

  private populateShopInterior(
    parent: THREE.Group,
    sign: string,
    w: number,
    d: number,
    glassCaseMat: THREE.Material
  ): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e23, roughness: 0.76 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.82 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 });
    const counterZ = -d * 0.16;

    // Warm overhead pendant lamp illuminating everything inside the open shop!
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
    cord.position.set(0, 3.62, 0.3);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.28, 12), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.3 }));
    shade.position.set(0, 3.24, 0.3);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
    bulb.position.set(0, 3.12, 0.3);
    parent.add(cord, shade, bulb);

    const registerKeeper = (
      apron: number,
      shirt: number,
      hat: 'chef' | 'cap' | 'beanie' | 'none',
      kx: number,
      kz: number
    ) => {
      const k = this.createShopkeeper(apron, shirt, hat);
      k.root.position.set(kx, 0.2, kz);
      parent.add(k.root);
      this.shopAnimators.push({
        actor: k.root,
        armWave: k.armR,
        kind: 'keeper',
        baseX: kx,
        baseZ: kz,
        range: 0,
        phase: Math.random() * Math.PI * 2,
      });
    };

    if (sign === 'BAKERY') {
      // Glass pastry display counter full of golden loaves, croissants & frosted holiday cakes!
      const base = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.92, 1.15), woodMat);
      base.position.set(-0.4, 0.66, counterZ + 0.5);
      const glassTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.72, 1.05), glassCaseMat);
      glassTop.position.set(-0.4, 1.48, counterZ + 0.5);
      parent.add(base, glassTop);

      const loafMat = new THREE.MeshStandardMaterial({ color: 0xd9923b, roughness: 0.85 });
      for (let i = -2; i <= 2; i++) {
        const px = -0.4 + i * 0.85;
        if (Math.abs(i) === 1) {
          const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.26, 12), creamMat);
          cake.position.set(px, 1.28, counterZ + 0.5);
          const berry = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
          berry.position.set(px, 1.45, counterZ + 0.5);
          parent.add(cake, berry);
        } else {
          const loaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 4, 8), loafMat);
          loaf.rotation.z = Math.PI / 2;
          loaf.position.set(px, 1.24, counterZ + 0.5);
          parent.add(loaf);
        }
      }

      // Back wall wooden bread shelves loaded with pastries
      [1.2, 2.05, 2.85].forEach((sy) => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 2.0, 0.12, 0.65), darkWoodMat);
        shelf.position.set(0, sy, -d / 2 + 0.85);
        parent.add(shelf);
        for (let i = -3; i <= 3; i++) {
          const bun = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), i % 2 === 0 ? loafMat : creamMat);
          bun.scale.y = 0.68;
          bun.position.set(i * 0.82, sy + 0.2, -d / 2 + 0.85);
          parent.add(bun);
        }
      });
      registerKeeper(0xffffff, 0xb91c1c, 'chef', -0.4, counterZ - 0.65);
    } else if (sign === 'GROCERY') {
      // Stocked grocery produce aisles & checkout counter!
      const shelfColors = [0xf97316, 0x22c55e, 0xef4444, 0xfbbf24, 0x3b82f6, 0xe2e8f0];
      [-w * 0.3, w * 0.3].forEach((ax) => {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.35, 3.6), darkWoodMat);
        rack.position.set(ax, 1.38, -0.5);
        parent.add(rack);
        [0.95, 1.65, 2.25].forEach((sy, rIdx) => {
          [-1.1, 0, 1.1].forEach((iz, cIdx) => {
            const crate = new THREE.Mesh(
              new THREE.BoxGeometry(1.22, 0.36, 0.82),
              new THREE.MeshStandardMaterial({ color: shelfColors[(rIdx + cIdx) % shelfColors.length], roughness: 0.72 })
            );
            crate.position.set(ax, sy, -0.5 + iz);
            parent.add(crate);
          });
        });
      });
      // Checkout counter & cashier
      const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.96, 1.1), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 }));
      desk.position.set(0, 0.68, -d * 0.26);
      const reg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.4), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 }));
      reg.position.set(0.65, 1.36, -d * 0.26);
      parent.add(desk, reg);
      registerKeeper(0x16a34a, 0xf8fafc, 'cap', -0.2, -d * 0.36);

      // Animated shopper pushing a shiny grocery cart right down the open center aisle!
      const shopperCart = this.createShopperWithCart(0xe11d48, 0xfef08a);
      shopperCart.position.set(0, 0.16, 1.45);
      parent.add(shopperCart);
      this.shopAnimators.push({
        actor: shopperCart,
        kind: 'cart',
        baseX: 0,
        baseZ: 1.45,
        range: 1.55,
        phase: 0.4,
      });
    } else if (sign === 'TOY SHOP') {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.95, 1.1), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65 }));
      counter.position.set(0, 0.68, counterZ + 0.45);
      parent.add(counter);
      const toyColors = [0xf43f5e, 0xfbbf24, 0x38bdf8, 0xa855f7, 0x22c55e];
      [1.15, 2.05, 2.85].forEach((sy, r) => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 2.0, 0.12, 0.72), woodMat);
        shelf.position.set(0, sy, -d / 2 + 0.85);
        parent.add(shelf);
        for (let i = -3; i <= 3; i++) {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(0.46, 0.46, 0.46),
            new THREE.MeshStandardMaterial({ color: toyColors[(i + r + 10) % toyColors.length], roughness: 0.45 })
          );
          box.position.set(i * 0.82, sy + 0.3, -d / 2 + 0.85);
          parent.add(box);
        }
      });
      // Little toy train displayed on counter
      const engine = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.48, 0.42), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
      engine.position.set(-0.9, 1.38, counterZ + 0.45);
      parent.add(engine);
      registerKeeper(0xdc2626, 0x0f766e, 'beanie', 0.2, counterZ - 0.7);
    } else if (sign === 'BOOKS') {
      const bookColors = [0x991b1b, 0x1e3a8a, 0x14532d, 0x92400e, 0x581c87, 0xd97706];
      [-w * 0.34, w * 0.34].forEach((bx) => {
        const caseBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.95, 4.2), darkWoodMat);
        caseBody.position.set(bx, 1.68, -0.4);
        parent.add(caseBody);
        [0.85, 1.55, 2.25, 2.9].forEach((sy, r) => {
          for (let i = -3; i <= 3; i++) {
            const book = new THREE.Mesh(
              new THREE.BoxGeometry(0.84, 0.46, 0.28),
              new THREE.MeshStandardMaterial({ color: bookColors[(i + r + 10) % bookColors.length], roughness: 0.8 })
            );
            book.position.set(bx, sy, -0.4 + i * 0.5);
            parent.add(book);
          }
        });
      });
      const desk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.94, 1.15), woodMat);
      desk.position.set(0, 0.67, counterZ + 0.3);
      parent.add(desk);
      registerKeeper(0x78350f, 0xfef3c7, 'none', 0, counterZ - 0.75);
    } else if (sign === 'SWEETS') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 0.9, 1.1), new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.55 }));
      base.position.set(0, 0.65, counterZ + 0.5);
      const glassTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 0.68, 1.0), glassCaseMat);
      glassTop.position.set(0, 1.44, counterZ + 0.5);
      parent.add(base, glassTop);
      const candyCols = [0xef4444, 0x38bdf8, 0xfef08a, 0x4ade80, 0xf472b6];
      candyCols.forEach((col, i) => {
        const jar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.2, 0.38, 10),
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 })
        );
        jar.position.set(-1.35 + i * 0.68, 1.32, counterZ + 0.5);
        parent.add(jar);
      });
      registerKeeper(0xf43f5e, 0xffffff, 'chef', 0, counterZ - 0.65);
    } else {
      // Unique cozy counters & shelves for CLOCKS, GIFTS, INN, CAFE & CRAFTS
      const accentColor =
        sign === 'CLOCKS'
          ? 0x1e3a8a
          : sign === 'GIFTS'
            ? 0x065f46
            : sign === 'INN'
              ? 0x7c2d12
              : sign === 'CAFE'
                ? 0x451a03
                : 0x0d9488;
      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.54, 0.96, 1.1),
        new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.7 })
      );
      counter.position.set(0, 0.68, counterZ + 0.4);
      parent.add(counter);

      if (sign === 'CLOCKS') {
        [-1.8, 0, 1.8].forEach((cx) => {
          const face = new THREE.Mesh(
            new THREE.CircleGeometry(0.62, 16),
            new THREE.MeshStandardMaterial({ map: this.clockFaceTex, emissive: 0xffe4a0, emissiveMap: this.clockFaceTex, emissiveIntensity: 0.85 })
          );
          face.position.set(cx, 2.35, -d / 2 + 0.62);
          parent.add(face);
        });
      } else if (sign === 'INN') {
        // Warm glowing hearth fire on the back wall!
        const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.1, 0.7), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 }));
        hearth.position.set(0, 1.25, -d / 2 + 0.75);
        const fire = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.9, 0.2), new THREE.MeshBasicMaterial({ color: 0xff8c1a }));
        fire.position.set(0, 0.75, -d / 2 + 1.05);
        parent.add(hearth, fire);
      } else if (sign === 'CAFE') {
        const machine = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.65), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 }));
        machine.position.set(-0.9, 1.48, counterZ + 0.4);
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.22, 8), creamMat);
        cup.position.set(0.65, 1.28, counterZ + 0.4);
        parent.add(machine, cup);
      } else {
        // Gifts / Crafts displays
        const pCols = [0xe11d48, 0xfbbf24, 0x0ea5e9, 0x22c55e];
        pCols.forEach((col, i) => {
          const item = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.45 + (i % 2) * 0.2, 0.55),
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.48 })
          );
          item.position.set(-1.3 + i * 0.85, 1.38, counterZ + 0.4);
          parent.add(item);
        });
      }
      registerKeeper(accentColor, 0xfef3c7, sign === 'CAFE' ? 'cap' : 'beanie', 0, counterZ - 0.7);
    }
  }

  private buildDetailedBuilding(b: (typeof BUILDING_SPECS)[number]): void {
    const g = new THREE.Group();
    const facadeTex = this.trackTex(createBrickFacadeTexture(b.color, b.mortar));
    const wallMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      bumpMap: this.brickBumpTex,
      bumpScale: 0.08,
      roughness: 0.84,
    });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x321e12, roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.88,
      roughness: 0.28,
    });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });
    const glassCaseMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.28,
      metalness: 0.65,
      roughness: 0.08,
    });

    const shopH = 4.15;
    const upperH = b.h - shopH;

    // Warm tiled/wooden ground-floor interior slab (players can literally walk inside!)
    const floorMat = new THREE.MeshStandardMaterial({
      color: b.sign === 'GROCERY' || b.sign === 'TOY SHOP' ? 0xf8fafc : 0x92623a,
      roughness: 0.55,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.22, b.d), floorMat);
    floor.position.y = 0.11;
    floor.receiveShadow = true;
    g.add(floor);

    // Cream warm interior back/side lining so open storefronts feel super cozy & bright!
    const innerWallMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xffd28a,
      emissiveIntensity: 0.22,
      roughness: 0.85,
    });

    // Hollow ground floor: BACK, LEFT, RIGHT walls ONLY (Front is COMPLETELY OPEN!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(b.w, shopH, 0.45), wallMat);
    backWall.position.set(0, shopH / 2 + 0.1, -b.d / 2 + 0.22);
    backWall.castShadow = true;
    g.add(backWall);
    const backLining = new THREE.Mesh(new THREE.PlaneGeometry(b.w - 0.8, shopH - 0.3), innerWallMat);
    backLining.position.set(0, shopH / 2 + 0.1, -b.d / 2 + 0.47);
    g.add(backLining);

    [-1, 1].forEach((sx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, shopH, b.d), wallMat);
      sideWall.position.set(sx * (b.w / 2 - 0.22), shopH / 2 + 0.1, 0);
      sideWall.castShadow = true;
      g.add(sideWall);
      const sideLining = new THREE.Mesh(new THREE.PlaneGeometry(b.d - 0.8, shopH - 0.3), innerWallMat);
      sideLining.position.set(sx * (b.w / 2 - 0.47), shopH / 2 + 0.1, 0);
      sideLining.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(sideLining);
    });

    // Warm interior glowing ceiling plane right inside the shop opening
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(b.w - 0.5, b.d - 0.5),
      new THREE.MeshBasicMaterial({ color: 0xffe4b3 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = shopH - 0.08;
    g.add(ceiling);

    // Populate unique interior shelves, glass counters, props, shopkeeper & shopping carts!
    this.populateShopInterior(g, b.sign, b.w, b.d, glassCaseMat);

    // Upper solid stories above the wide open walk-in storefront beam
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(b.w, upperH, b.d), wallMat);
    upperBody.position.y = shopH + upperH / 2;
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    g.add(upperBody);

    // Corner half-timber framing posts & strong horizontal header beam
    [
      [-b.w / 2, -b.d / 2],
      [b.w / 2, -b.d / 2],
      [-b.w / 2, b.d / 2],
      [b.w / 2, b.d / 2],
    ].forEach(([cx, cz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.48, b.h + 0.2, 0.48), timberMat);
      post.position.set(cx, b.h / 2, cz);
      g.add(post);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.55, 0.44, b.d + 0.55), timberMat);
    lintel.position.y = shopH + 0.12;
    g.add(lintel);

    // Distinct Architectural Roof Styles — EVERY building looks unique!
    if (b.style === 'mansard') {
      const mansard = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.max(b.w, b.d) * 0.48, Math.max(b.w, b.d) * 0.68, 2.8, 4),
        new THREE.MeshStandardMaterial({ color: b.roof, roughness: 0.72 })
      );
      mansard.rotation.y = Math.PI / 4;
      mansard.scale.set(b.w / Math.max(b.w, b.d), 1, b.d / Math.max(b.w, b.d));
      mansard.position.y = b.h + 1.4;
      const capSnow = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, 0.24, b.d * 0.72), snowMat);
      capSnow.position.y = b.h + 2.85;
      g.add(mansard, capSnow);
    } else if (b.style === 'stepped') {
      const roof = this.createGabledRoofGroup(b.w - 0.1, b.d - 0.1, 3.6, b.roof, snowMat, timberMat, true);
      roof.position.y = b.h;
      g.add(roof);
      // Dutch stepped front brick gable parapet!
      [0, 1, 2].forEach((step) => {
        const tier = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * (0.85 - step * 0.24), 1.0, 0.55),
          wallMat
        );
        tier.position.set(0, b.h + 0.55 + step * 0.95, b.d / 2 - 0.12);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(b.w * (0.88 - step * 0.24), 0.16, 0.66), snowMat);
        cap.position.set(0, b.h + 1.08 + step * 0.95, b.d / 2 - 0.12);
        g.add(tier, cap);
      });
    } else if (b.style === 'turret') {
      const roof = this.createGabledRoofGroup(b.w, b.d, 3.9, b.roof, snowMat, timberMat, true);
      roof.position.y = b.h;
      g.add(roof);
      // Whimsical corner Toy-Shop spire turret!
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 5.4, 14), wallMat);
      turret.position.set(b.w / 2 - 0.4, b.h + 1.2, b.d / 2 - 0.4);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.15, 4.4, 14),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.6 })
      );
      cone.position.set(b.w / 2 - 0.4, b.h + 6.0, b.d / 2 - 0.4);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
      finial.position.set(b.w / 2 - 0.4, b.h + 8.35, b.d / 2 - 0.4);
      g.add(turret, cone, finial);
    } else if (b.style === 'clock') {
      const roof = this.createGabledRoofGroup(b.w, b.d, 3.6, b.roof, snowMat, timberMat, true);
      roof.position.y = b.h;
      g.add(roof);
      const miniTower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 2.2), stoneMat);
      miniTower.position.set(0, b.h + 1.8, b.d / 2 - 0.9);
      const clock = new THREE.Mesh(
        new THREE.CircleGeometry(1.15, 18),
        new THREE.MeshStandardMaterial({ map: this.clockFaceTex, emissive: 0xffe4a0, emissiveMap: this.clockFaceTex, emissiveIntensity: 0.95 })
      );
      clock.position.set(0, b.h + 2.0, b.d / 2 + 0.24);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.4, 4), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 }));
      cap.rotation.y = Math.PI / 4;
      cap.position.set(0, b.h + 4.8, b.d / 2 - 0.9);
      g.add(miniTower, clock, cap);
    } else if (b.style === 'chalet') {
      const roof = this.createGabledRoofGroup(b.w + 1.2, b.d + 0.8, 3.2, b.roof, snowMat, timberMat, true);
      roof.position.y = b.h;
      g.add(roof);
    } else {
      const ridgeH = b.style === 'timber' ? 4.4 : b.style === 'arch' ? 3.1 : 3.9;
      const roof = this.createGabledRoofGroup(b.w, b.d, ridgeH, b.roof, snowMat, timberMat, true);
      roof.position.y = b.h;
      g.add(roof);
    }

    // Lit Attic / Upper Floor Windows & distinct balcony or bay window!
    const aptWinMat = new THREE.MeshStandardMaterial({
      map: this.aptWinTex,
      emissive: 0xffa630,
      emissiveMap: this.aptWinTex,
      emissiveIntensity: 1.45,
      roughness: 0.18,
    });
    const awningTex = this.trackTex(createAwningTexture(b.awning));
    const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78 });
    const garlandMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
    const signTex = this.trackTex(createSignboardTexture(b.sign, b.signBg));
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0xffe4a0,
      emissiveMap: signTex,
      emissiveIntensity: 0.72,
      roughness: 0.4,
    });

    // Big glowing front fascia sign + sloped striped awning framing the OPEN entrance!
    const signPanel = new THREE.Mesh(new THREE.BoxGeometry(Math.min(5.2, b.w - 2.0), 1.12, 0.24), timberMat);
    signPanel.position.set(0, shopH + 0.86, b.d / 2 + 0.24);
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(4.85, b.w - 2.4), 0.92), signMat);
    signFace.position.set(0, shopH + 0.86, b.d / 2 + 0.38);
    g.add(signPanel, signFace);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(b.w - 0.5, 0.14, 1.8), awningMat);
    awning.position.set(0, shopH - 0.05, b.d / 2 + 0.92);
    awning.rotation.x = 0.26;
    g.add(awning);
    const awSnow = new THREE.Mesh(new THREE.BoxGeometry(b.w - 0.6, 0.13, 0.95), snowMat);
    awSnow.position.set(0, shopH + 0.16, b.d / 2 + 0.62);
    awSnow.rotation.x = 0.26;
    g.add(awSnow);

    const garland = new THREE.Mesh(new THREE.BoxGeometry(b.w - 0.2, 0.26, 0.26), garlandMat);
    garland.position.set(0, shopH + 0.24, b.d / 2 + 0.24);
    g.add(garland);
    this.addEaveFairyLights(g, b.w - 0.3, b.h + 0.05, b.d / 2 + 0.28, 0.88);

    // Subtle glass side wing panes flanking the wide open walk-in doorway
    [-b.w / 2 + 1.05, b.w / 2 - 1.05].forEach((px) => {
      const sidePane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, shopH - 0.5), glassCaseMat);
      sidePane.position.set(px, shopH / 2, b.d / 2 - 0.08);
      g.add(sidePane);
    });

    // Upper floor windows on all sides + bay window projection for 'bay' style
    const sides: Array<'front' | 'back' | 'east' | 'west'> = ['front', 'back', 'east', 'west'];
    sides.forEach((side) => {
      const fg = new THREE.Group();
      const span = side === 'front' || side === 'back' ? b.w : b.d;
      const depthOffset = (side === 'front' || side === 'back' ? b.d : b.w) / 2;

      [shopH + 2.25, shopH + 5.05].forEach((ry) => {
        if (ry < b.h - 0.6) {
          [-span * 0.28, 0, span * 0.28].forEach((wx) => {
            if (b.style === 'bay' && side === 'front' && wx === 0 && ry < shopH + 3.0) {
              const bay = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.35, 0.95), timberMat);
              bay.position.set(0, ry, 0.45);
              const bayWin = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.9), aptWinMat);
              bayWin.position.set(0, ry, 0.94);
              fg.add(bay, bayWin);
            } else {
              const frame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.85, 0.2), timberMat);
              frame.position.set(wx, ry, 0.06);
              const win = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.56), aptWinMat);
              win.position.set(wx, ry, 0.17);
              fg.add(frame, win);
              if (side === 'front' && wx === 0 && ry < shopH + 3.0 && b.style !== 'bay') {
                const balFloor = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 0.72), ironMat);
                balFloor.position.set(0, ry - 0.98, 0.38);
                const rail = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.08, 0.08), ironMat);
                rail.position.set(0, ry - 0.22, 0.72);
                fg.add(balFloor, rail);
              }
            }
          });
        }
      });

      if (side === 'front') fg.position.z = depthOffset;
      if (side === 'back') {
        fg.position.z = -depthOffset;
        fg.rotation.y = Math.PI;
      }
      if (side === 'east') {
        fg.position.x = depthOffset;
        fg.rotation.y = Math.PI / 2;
      }
      if (side === 'west') {
        fg.position.x = -depthOffset;
        fg.rotation.y = -Math.PI / 2;
      }
      g.add(fg);
    });

    // Chimney
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 3.1, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x6b2f24, roughness: 0.9 })
    );
    chimney.position.set(-b.w * 0.25, b.h + 2.8, -b.d * 0.18);
    g.add(chimney);
    this.chimneyTops.push(new THREE.Vector3(b.x, b.h + 4.5, b.z));

    // Warm interior golden shop glow spilling softly out onto the snow!
    const shopLight = new THREE.PointLight(0xffcb77, 11, 14, 1.9);
    shopLight.position.set(b.x, 2.8, b.z);
    this.scene.add(shopLight);

    g.position.set(b.x, 0, b.z);
    g.rotation.y = b.rotY;
    this.scene.add(g);
    this.addGroundGlow(b.x, b.z, Math.max(b.w, b.d) * 1.9);

    // HOLLOW U-SHAPED WALL COLLIDERS so players can literally walk INSIDE every shop!
    const cos = Math.cos(b.rotY);
    const sin = Math.sin(b.rotY);
    const addLocalWall = (lx: number, lz: number, lw: number, ld: number) => {
      const wx = b.x + lx * cos + lz * sin;
      const wz = b.z - lx * sin + lz * cos;
      const rotQuarter = Math.abs(sin) > 0.5;
      this.addCollider(wx, wz, rotQuarter ? ld : lw, rotQuarter ? lw : ld, b.h + 2.5);
    };
    addLocalWall(0, -b.d / 2 + 0.35, b.w + 0.4, 0.8); // Back wall
    addLocalWall(-b.w / 2 + 0.35, 0, 0.8, b.d + 0.2); // Left wall
    addLocalWall(b.w / 2 - 0.35, 0, 0.8, b.d + 0.2);  // Right wall
  }

  private buildChristmasChurch(x: number, z: number): void {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      bumpMap: this.brickBumpTex,
      bumpScale: 0.09,
      roughness: 0.82,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.82 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      metalness: 0.82,
      roughness: 0.22,
    });
    const stainedMat = new THREE.MeshStandardMaterial({
      map: this.stainedWinTex,
      emissive: 0xffe4a8,
      emissiveMap: this.stainedWinTex,
      emissiveIntensity: 1.05,
      roughness: 0.25,
    });
    const garlandMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });

    const w = 9.0;
    const d = 11.4;
    const wallH = 7.4;

    // Raised stone foundation & front steps
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.7, d + 0.8), trimMat);
    base.position.y = 0.35;
    base.receiveShadow = true;
    g.add(base);
    [0, 1].forEach((step) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(4.2 + step * 0.5, 0.24, 0.9 + step * 0.55), trimMat);
      s.position.set(0, 0.24 - step * 0.12, d / 2 + 0.55 + step * 0.45);
      g.add(s);
    });

    // Main nave body
    const nave = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), stoneMat);
    nave.position.y = 0.7 + wallH / 2;
    nave.castShadow = true;
    nave.receiveShadow = true;
    g.add(nave);

    // Steep snow-covered gabled slate roof
    const roof = this.createGabledRoofGroup(w + 0.3, d + 0.3, 4.4, '#1e293b', snowMat, trimMat, true);
    roof.position.y = 0.7 + wallH;
    g.add(roof);

    // Corner stone buttresses
    [-w / 2 - 0.12, w / 2 + 0.12].forEach((bx) => {
      [-3.8, 0, 3.8].forEach((bz) => {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.65, wallH - 0.8, 0.65), trimMat);
        buttress.position.set(bx, 0.7 + (wallH - 0.8) / 2, bz);
        buttress.castShadow = true;
        g.add(buttress);
      });
    });

    // Tall front Bell Steeple & Copper Spire + Glowing Golden Cross
    const steepleBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 8.8, 3.4), stoneMat);
    steepleBase.position.set(0, 0.7 + wallH + 2.8, d / 2 - 1.6);
    steepleBase.castShadow = true;
    g.add(steepleBase);

    const belfryTrim = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 3.8), trimMat);
    belfryTrim.position.set(0, 0.7 + wallH + 7.2, d / 2 - 1.6);
    g.add(belfryTrim);

    // Glowing belfry arch openings on all 4 sides
    const bellMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.95, 10), bellMat);
    bell.position.set(0, 0.7 + wallH + 5.8, d / 2 - 1.6);
    g.add(bell);

    // Steep copper spire + snow ring
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.45, roughness: 0.42 });
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.55, 6.4, 4), spireMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, 0.7 + wallH + 10.6, d / 2 - 1.6);
    spire.castShadow = true;
    g.add(spire);

    // Radiant golden cross atop the steeple
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.3, 0.24), goldMat);
    crossV.position.set(0, 0.7 + wallH + 14.6, d / 2 - 1.6);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.24, 0.24), goldMat);
    crossH.position.set(0, 0.7 + wallH + 14.95, d / 2 - 1.6);
    g.add(crossV, crossH);

    // Glowing circular stained-glass rose window on front facade
    const roseFrame = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.18, 8, 20), trimMat);
    roseFrame.position.set(0, 6.2, d / 2 + 0.08);
    const roseWin = new THREE.Mesh(new THREE.CircleGeometry(1.38, 20), stainedMat);
    roseWin.position.set(0, 6.2, d / 2 + 0.05);
    g.add(roseFrame, roseWin);

    // Arched oak double doors + holiday wreath + flanking warm sconce lanterns
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.2), timberMat);
    door.position.set(0, 2.3, d / 2 + 0.06);
    g.add(door);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.85, 3.5, 0.14), trimMat);
    doorFrame.position.set(0, 2.45, d / 2 + 0.02);
    g.add(doorFrame);
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.13, 8, 16), garlandMat);
    wreath.position.set(0, 3.45, d / 2 + 0.22);
    g.add(wreath);
    const wreathBow = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    wreathBow.position.set(0, 2.95, d / 2 + 0.28);
    g.add(wreathBow);

    [-2.0, 2.0].forEach((lx) => {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe4a0 }));
      lantern.position.set(lx, 3.1, d / 2 + 0.34);
      g.add(lantern);
    });

    // Arched glowing stained-glass windows along both sides
    [-1, 1].forEach((side) => {
      [-3.1, 0, 3.1].forEach((wz) => {
        const wf = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.4, 1.5), trimMat);
        wf.position.set(side * (w / 2 + 0.05), 4.3, wz);
        const wGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 3.1), stainedMat);
        wGlass.position.set(side * (w / 2 + 0.16), 4.3, wz);
        wGlass.rotation.y = side * (Math.PI / 2);
        g.add(wf, wGlass);
      });
    });

    // Warm golden eave lights + subtle night church glow
    this.addEaveFairyLights(g, w, 0.7 + wallH, d / 2 + 0.55, 0.75);
    const churchLight = new THREE.PointLight(0xffcb80, 12, 20, 1.9);
    churchLight.position.set(x, 6.2, z + d / 2 + 2.4);
    this.scene.add(churchLight);

    g.position.set(x, 0, z);
    this.scene.add(g);
    this.addGroundGlow(x, z + d / 2 + 1.5, 13);
    this.addCollider(x, z, w + 0.8, d + 0.8, wallH + 14);
  }

  private buildVintageCar(
    x: number,
    z: number,
    rotY: number,
    bodyColor: number,
    withRoofTree = false
  ): THREE.Group {
    const g = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      metalness: 0.58,
      roughness: 0.28,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.18,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.75,
      roughness: 0.12,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.12,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 });

    // Lower chassis & fenders
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.68, 4.3), paintMat);
    lower.position.y = 0.62;
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);

    // Classic rounded cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, 2.35), paintMat);
    cabin.position.set(0, 1.28, -0.22);
    cabin.castShadow = true;
    g.add(cabin);

    // Snow cap across cabin roof & hood
    const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.12, 2.15), snowMat);
    roofSnow.position.set(0, 1.67, -0.22);
    g.add(roofSnow);
    const hoodSnow = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 1.1), snowMat);
    hoodSnow.position.set(0, 0.99, 1.48);
    g.add(hoodSnow);

    // Windshield & side windows
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.54), glassMat);
    frontGlass.position.set(0, 1.28, 0.97);
    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.52), glassMat);
    backGlass.position.set(0, 1.28, -1.41);
    backGlass.rotation.y = Math.PI;
    g.add(frontGlass, backGlass);
    [-0.905, 0.905].forEach((sx) => {
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), glassMat);
      sideGlass.position.set(sx, 1.28, -0.22);
      sideGlass.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(sideGlass);
    });

    // Chrome bumpers + grille
    [-2.2, 2.2].forEach((bz) => {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.16, 0.18), chromeMat);
      bumper.position.set(0, 0.4, bz);
      g.add(bumper);
    });
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 0.08), chromeMat);
    grille.position.set(0, 0.62, 2.17);
    g.add(grille);

    // Warm glowing headlights & red taillights
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    [-0.72, 0.72].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), headMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(lx, 0.68, 2.17);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), tailMat);
      tl.position.set(lx, 0.68, -2.17);
      g.add(hl, tl);
    });

    // 4 wheels with chrome hubcaps
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14);
    const hubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.29, 10);
    [
      [-1.02, 1.32],
      [1.02, 1.32],
      [-1.02, -1.32],
      [1.02, -1.32],
    ].forEach(([wx, wz]) => {
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, 0.36, wz);
      const hub = new THREE.Mesh(hubGeo, chromeMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, 0.36, wz);
      g.add(tire, hub);
    });

    // Optional mini Christmas tree strapped to the roof!
    if (withRoofTree) {
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
      const tree = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.65, 8), pineMat);
      tree.rotation.x = Math.PI / 2;
      tree.position.set(0, 1.98, -0.2);
      g.add(tree);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.12), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
      strap.position.set(0, 1.82, -0.2);
      g.add(strap);
    }

    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
    this.addGroundGlow(x, z, 6.2);
    this.addCollider(x, z, Math.abs(Math.sin(rotY)) > 0.5 ? 4.4 : 2.3, Math.abs(Math.sin(rotY)) > 0.5 ? 2.3 : 4.4, 2.2);
    return g;
  }

  private buildCarShop(x: number, z: number): void {
    const g = new THREE.Group();
    const brickTex = this.trackTex(createBrickFacadeTexture('#334155', '#94a3b8'));
    const wallMat = new THREE.MeshStandardMaterial({
      map: brickTex,
      bumpMap: this.brickBumpTex,
      bumpScale: 0.08,
      roughness: 0.8,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.28 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.15 });
    const awningTex = this.trackTex(createAwningTexture('#b91c1c'));
    const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.75 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.26,
      metalness: 0.85,
      roughness: 0.1,
      side: THREE.DoubleSide,
    });

    const w = 11.4;
    const d = 8.4;
    const h = 6.2;

    // Bright showroom floor slab
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.28, d + 2.8), floorMat);
    floor.position.set(0, 0.14, 1.1);
    floor.receiveShadow = true;
    g.add(floor);

    // Back wall & side walls leaving front bay wide open for displaying the classic car!
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.45), wallMat);
    backWall.position.set(0, h / 2 + 0.14, -d / 2 + 0.22);
    backWall.castShadow = true;
    g.add(backWall);

    [-1, 1].forEach((side) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, h, d), wallMat);
      sideWall.position.set(side * (w / 2 - 0.22), h / 2 + 0.14, 0);
      sideWall.castShadow = true;
      g.add(sideWall);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, h, 0.55), steelMat);
      pillar.position.set(side * (w / 2 - 0.22), h / 2 + 0.14, d / 2 - 0.22);
      g.add(pillar);
    });

    // Center showroom steel mullion + transparent bay windows
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.2, h - 1.1), glassMat);
    frontGlass.position.set(0, 3.0, d / 2 - 0.08);
    g.add(frontGlass);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.18, h - 0.6, 0.18), steelMat);
    mullion.position.set(0, h / 2, d / 2 - 0.08);
    g.add(mullion);

    // Flat cornice roof + heavy snow cap
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 0.55, d + 1.4), steelMat);
    roof.position.set(0, h + 0.42, 0.3);
    roof.castShadow = true;
    g.add(roof);
    const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.26, d + 1.1), snowMat);
    roofSnow.position.set(0, h + 0.8, 0.3);
    g.add(roofSnow);

    // Striped front showroom canopy awning
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.22, 1.9), awningMat);
    awning.position.set(0, 4.9, d / 2 + 0.9);
    awning.rotation.x = 0.22;
    g.add(awning);

    // Glowing "CAR SHOP" rooftop signboard
    const signTex = this.trackTex(createSignboardTexture('CAR SHOP', '#991b1b'));
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0xffe4a0,
      emissiveMap: signTex,
      emissiveIntensity: 0.72,
      roughness: 0.35,
    });
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.55, 0.35), steelMat);
    signBox.position.set(0, h + 1.65, d / 2 + 0.2);
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.3), signMat);
    signFace.position.set(0, h + 1.65, d / 2 + 0.4);
    g.add(signBox, signFace);

    // Cozy interior glowing ceiling tube lights
    [-3.1, 3.1].forEach((lx) => {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.14, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
      );
      strip.position.set(lx, h - 0.1, 0.5);
      g.add(strip);
    });

    this.addEaveFairyLights(g, w + 0.4, h + 0.15, d / 2 + 0.95, 0.8);

    g.position.set(x, 0, z);
    this.scene.add(g);

    // Warm showroom display light illuminating the featured car inside
    const bayLight = new THREE.PointLight(0xffe0a3, 18, 22, 1.75);
    bayLight.position.set(x, 5.2, z + 1.6);
    this.scene.add(bayLight);

    // Display a gleaming red vintage car right inside the showroom bay & emerald sedan outside!
    const showroomCar = this.buildVintageCar(x - 2.3, z + 0.3, 0.32, 0xdc2626, false);
    showroomCar.position.y = 0.26;
    const secondCar = this.buildVintageCar(x + 2.6, z + 0.3, -0.25, 0xf59e0b, false);
    secondCar.position.y = 0.26;
    this.buildVintageCar(x + 0.2, z + 7.2, Math.PI / 2, 0x059669, true);

    this.addGroundGlow(x, z + 2.5, 16);
    this.addCollider(x, z - 0.4, w + 0.6, d + 0.2, h + 2.5);
  }

  private buildBakeryCart(x: number, z: number, rotY: number): void {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4727, roughness: 0.82 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8, roughness: 0.28 });
    const awningTex = this.trackTex(createAwningTexture('#b91c1c'));
    const canopyMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78 });
    const breadMat = new THREE.MeshStandardMaterial({ color: 0xd9923b, roughness: 0.85 });
    const cakeMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
    const cherryMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    // Cart body & spoked wheels
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 1.05), woodMat);
    body.position.y = 0.72;
    body.castShadow = true;
    g.add(body);
    [-0.95, 0.95].forEach((wx) => {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 6, 12), brassMat);
      wheel.position.set(wx, 0.34, 0.58);
      g.add(wheel);
    });

    // Display pastries (golden bread loaves + frosted holiday cake)
    [-0.55, 0, 0.55].forEach((bx, idx) => {
      if (idx === 1) {
        const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 12), cakeMat);
        cake.position.set(bx, 1.28, 0);
        const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), cherryMat);
        cherry.position.set(bx, 1.44, 0);
        g.add(cake, cherry);
      } else {
        const loaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.22, 4, 8), breadMat);
        loaf.rotation.z = Math.PI / 2;
        loaf.position.set(bx, 1.26, 0);
        g.add(loaf);
      }
    });

    // Corner poles & cute striped awning
    [-0.92, 0.92].forEach((px) => {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.4, 0.09), woodMat);
      pole.position.set(px, 1.78, -0.45);
      g.add(pole);
    });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 1.45), canopyMat);
    canopy.position.set(0, 2.48, 0.02);
    canopy.rotation.x = 0.22;
    g.add(canopy);

    // Warm little hanging cart lantern
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe49e })
    );
    lantern.position.set(0, 2.15, 0.48);
    g.add(lantern);

    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
    this.addGroundGlow(x, z, 4.4);
  }

  private buildBakeryLandmark(x: number, z: number): void {
    const g = new THREE.Group();
    const wallTex = this.trackTex(createBrickFacadeTexture('#9a4e32', '#f3e7d7'));
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      bumpMap: this.brickBumpTex,
      bumpScale: 0.08,
      roughness: 0.82,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x452211, roughness: 0.8 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 });
    const awningTex = this.trackTex(createAwningTexture('#dc2626'));
    const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78 });
    const glassCaseMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.28,
      metalness: 0.65,
      roughness: 0.08,
    });
    const pretzelMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.35,
    });

    const w = 8.8;
    const d = 7.6;
    const shopH = 4.1;
    const h = 6.8;

    // Open walk-in wooden bakery floor + hollow back/side walls
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.55 }));
    floor.position.y = 0.11;
    g.add(floor);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, shopH, 0.45), wallMat);
    backWall.position.set(0, shopH / 2, -d / 2 + 0.22);
    g.add(backWall);
    [-1, 1].forEach((sx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, shopH, d), wallMat);
      sideWall.position.set(sx * (w / 2 - 0.22), shopH / 2, 0);
      g.add(sideWall);
    });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.5, d - 0.5), new THREE.MeshBasicMaterial({ color: 0xffe4b3 }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = shopH - 0.08;
    g.add(ceiling);

    // Populate with glass pastry shelf, cakes, bread loaves & waving chef-hat baker!
    this.populateShopInterior(g, 'BAKERY', w, d, glassCaseMat);

    // Solid upper loft above open bakery storefront
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, h - shopH, d), wallMat);
    upper.position.y = shopH + (h - shopH) / 2;
    upper.castShadow = true;
    g.add(upper);

    // Gabled snow roof with steaming baker's oven chimney
    const roof = this.createGabledRoofGroup(w + 0.3, d + 0.3, 3.6, '#432818', snowMat, trimMat, true);
    roof.position.y = h;
    g.add(roof);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 1.15), wallMat);
    chimney.position.set(-w * 0.28, h + 2.4, -0.6);
    g.add(chimney);
    this.chimneyTops.push(new THREE.Vector3(x - w * 0.28, h + 3.9, z - 0.6));

    // Glowing "BAKERY" storefront signboard & giant golden pretzel emblem!
    const signTex = this.trackTex(createSignboardTexture('BAKERY', '#991b1b'));
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.05),
      new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffe4a0, emissiveMap: signTex, emissiveIntensity: 0.78 })
    );
    sign.position.set(0, 5.15, d / 2 + 0.16);
    g.add(sign);

    const pretzelL = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.13, 8, 14), pretzelMat);
    pretzelL.position.set(-0.34, 6.42, d / 2 + 0.24);
    const pretzelR = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.13, 8, 14), pretzelMat);
    pretzelR.position.set(0.34, 6.42, d / 2 + 0.24);
    g.add(pretzelL, pretzelR);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.18, 1.65), awningMat);
    awning.position.set(0, shopH - 0.05, d / 2 + 0.82);
    awning.rotation.x = 0.25;
    g.add(awning);

    this.addEaveFairyLights(g, w, h, d / 2 + 0.52, 0.78);
    g.position.set(x, 0, z);
    g.rotation.y = Math.PI;
    this.scene.add(g);

    const bakeryLight = new THREE.PointLight(0xffcb77, 13, 18, 1.85);
    bakeryLight.position.set(x, 3.2, z);
    this.scene.add(bakeryLight);

    // Outdoor pastry cart + extra rolling shopping cart shopper strolling outside Grocery Market!
    this.buildBakeryCart(x + 2.8, z - d / 2 - 2.1, Math.PI - 0.35);
    const plazaCartShopper = this.createShopperWithCart(0x0284c7, 0xf43f5e);
    plazaCartShopper.position.set(-8.6, 0, 12.2);
    plazaCartShopper.rotation.y = Math.PI / 2;
    this.scene.add(plazaCartShopper);
    this.shopAnimators.push({
      actor: plazaCartShopper,
      kind: 'cart',
      baseX: -8.6,
      baseZ: 12.2,
      range: 2.6,
      phase: 1.5,
    });

    this.addGroundGlow(x, z - d / 2 - 1.2, 12);
    // Hollow U-shaped colliders so players can walk right into the bakery!
    this.addCollider(x, z + d / 2 - 0.35, w + 0.4, 0.8, h + 3.0);
    this.addCollider(x - w / 2 + 0.35, z, 0.8, d + 0.2, h + 3.0);
    this.addCollider(x + w / 2 - 0.35, z, 0.8, d + 0.2, h + 3.0);
  }

  private buildDog(furColor: number, earColor: number, collarColor: number): {
    mesh: THREE.Group;
    tail: THREE.Object3D;
    legs: THREE.Object3D[];
  } {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: furColor, roughness: 0.88 });
    const earMat = new THREE.MeshStandardMaterial({ color: earColor, roughness: 0.9 });
    const noseMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const collarMat = new THREE.MeshStandardMaterial({ color: collarColor, roughness: 0.55 });

    // Body
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.44, 5, 10), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.42, 0);
    body.castShadow = true;
    g.add(body);

    // Head, snout, black nose & floppy ears
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), furMat);
    head.position.set(0, 0.58, 0.34);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.18), furMat);
    snout.position.set(0, 0.54, 0.5);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), noseMat);
    nose.position.set(0, 0.56, 0.59);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), noseMat);
    eyeL.position.set(-0.075, 0.62, 0.5);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.075;
    [-0.17, 0.17].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.12), earMat);
      ear.position.set(ex, 0.55, 0.32);
      ear.rotation.z = ex > 0 ? -0.35 : 0.35;
      g.add(ear);
    });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.032, 6, 12), collarMat);
    collar.rotation.x = Math.PI / 2 - 0.35;
    collar.position.set(0, 0.49, 0.26);
    const tag = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    tag.position.set(0, 0.36, 0.36);
    g.add(head, snout, nose, eyeL, eyeR, collar, tag);

    // 4 trotting legs
    const legs: THREE.Object3D[] = [];
    [
      [-0.11, 0.22],
      [0.11, 0.22],
      [-0.11, -0.2],
      [0.11, -0.2],
    ].forEach(([lx, lz]) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.34, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.32, 8), furMat);
      leg.position.y = -0.16;
      lg.add(leg);
      g.add(lg);
      legs.push(lg);
    });

    // Fast-wagging fluffy tail!
    const tail = new THREE.Group();
    tail.position.set(0, 0.5, -0.34);
    const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.26, 4, 8), earMat);
    tailMesh.rotation.x = -0.65;
    tailMesh.position.set(0, 0.14, -0.1);
    tail.add(tailMesh);
    g.add(tail);

    return { mesh: g, tail, legs };
  }

  private buildCat(furColor: number, accentColor: number, collarColor: number): {
    mesh: THREE.Group;
    tail: THREE.Object3D;
    legs: THREE.Object3D[];
  } {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: furColor, roughness: 0.85 });
    const accMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.88 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const noseMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
    const collarMat = new THREE.MeshStandardMaterial({ color: collarColor, roughness: 0.55 });

    // Sleek compact cat body
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.34, 5, 10), furMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.29, 0);
    body.castShadow = true;
    g.add(body);

    // Round face + pointy ears + glowing green cat eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 10), furMat);
    head.position.set(0, 0.42, 0.24);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), noseMat);
    nose.position.set(0, 0.4, 0.39);
    [-0.06, 0.06].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeMat);
      eye.position.set(ex, 0.44, 0.37);
      g.add(eye);
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 4), accMat);
      ear.position.set(ex * 1.6, 0.57, 0.24);
      g.add(ear);
    });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.024, 6, 12), collarMat);
    collar.rotation.x = Math.PI / 2 - 0.3;
    collar.position.set(0, 0.35, 0.18);
    g.add(head, nose, collar);

    const legs: THREE.Object3D[] = [];
    [
      [-0.08, 0.15],
      [0.08, 0.15],
      [-0.08, -0.15],
      [0.08, -0.15],
    ].forEach(([lx, lz]) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.22, lz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.22, 6), accMat);
      leg.position.y = -0.11;
      lg.add(leg);
      g.add(lg);
      legs.push(lg);
    });

    // Tall gracefully swaying cat tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.34, -0.25);
    const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.34, 4, 8), accMat);
    tailMesh.rotation.x = -0.35;
    tailMesh.position.set(0, 0.2, -0.06);
    tail.add(tailMesh);
    g.add(tail);

    return { mesh: g, tail, legs };
  }

  private buildTownPark(cx: number, cz: number): void {
    const g = new THREE.Group();
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.9 });
    const pathMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      bumpMap: this.cobbleBumpTex,
      bumpScale: 0.06,
      roughness: 0.68,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e23, roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.28 });
    const garlandMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });

    // Snowy park lawn pad + cross cobblestone walking paths
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 21.2), snowMat);
    lawn.position.y = 0.07;
    lawn.receiveShadow = true;
    g.add(lawn);
    const pathEW = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.17, 2.8), pathMat);
    pathEW.position.y = 0.09;
    const pathNS = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.17, 20.6), pathMat);
    pathNS.position.y = 0.09;
    g.add(pathEW, pathNS);

    // Ornate low wrought-iron park border fence (open on East side connecting straight to roadEW!)
    const addFence = (fx: number, fz: number, fw: number, fd: number) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.1, fd), ironMat);
      rail.position.set(fx, 0.85, fz);
      const base = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.12, fd), ironMat);
      base.position.set(fx, 0.3, fz);
      g.add(rail, base);
    };
    addFence(-7.5, 0, 0.14, 20.8);
    addFence(0, -10.4, 15.1, 0.14);
    addFence(0, 10.4, 15.1, 0.14);
    addFence(7.5, -6.2, 0.14, 8.4);
    addFence(7.5, 6.2, 0.14, 8.4);

    // Illuminated "WINTER PARK" Archway facing east onto the town road!
    const archGroup = new THREE.Group();
    [-2.0, 2.0].forEach((az) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.45), ironMat);
      pillar.position.set(7.5, 2.2, az);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe4a0 }));
      globe.position.set(7.5, 4.6, az);
      archGroup.add(pillar, globe);
    });
    const signTex = this.trackTex(createSignboardTexture('WINTER PARK', '#14532d'));
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.9, 4.2),
      new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffe4a0, emissiveMap: signTex, emissiveIntensity: 0.72 })
    );
    sign.position.set(7.5, 4.05, 0);
    archGroup.add(sign);
    g.add(archGroup);

    // Cozy Octagonal Wooden Park Gazebo with snow-capped roof & glowing fairy bulbs!
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.36, 8), woodMat);
    deck.position.y = 0.25;
    deck.receiveShadow = true;
    g.add(deck);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.1, 8), woodMat);
      post.position.set(Math.cos(a) * 2.8, 1.9, Math.sin(a) * 2.8);
      g.add(post);
      const bulbMat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffe49e : 0x5ed9d7 });
      this.twinkleLights.push({ mat: bulbMat, base: new THREE.Color(i % 2 === 0 ? 0xffe49e : 0x5ed9d7) });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), bulbMat);
      bulb.position.set(Math.cos(a) * 2.8, 3.42, Math.sin(a) * 2.8);
      g.add(bulb);
    }
    const gazRoof = new THREE.Mesh(new THREE.ConeGeometry(3.85, 2.2, 8), garlandMat);
    gazRoof.position.y = 4.55;
    gazRoof.castShadow = true;
    const gazSnow = new THREE.Mesh(new THREE.ConeGeometry(3.5, 0.9, 8), snowMat);
    gazSnow.position.y = 5.3;
    const gazStar = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    gazStar.position.y = 5.82;
    g.add(gazRoof, gazSnow, gazStar);

    g.position.set(cx, 0, cz);
    this.scene.add(g);

    // Park benches, decorated trees, snowman & warm cozy evening lamp glow
    this.buildParkBench(cx - 4.5, cz - 5.2, Math.PI * 0.25);
    this.buildParkBench(cx + 3.2, cz - 5.2, -Math.PI * 0.25);
    this.buildParkBench(cx - 4.5, cz + 5.2, Math.PI * 0.75);
    this.buildParkBench(cx + 3.2, cz + 5.2, -Math.PI * 0.75);
    this.buildCourtyardTree(cx - 4.6, cz - 8.2, 0.78);
    this.buildCourtyardTree(cx + 4.2, cz - 8.0, 0.72);
    this.buildCourtyardTree(cx - 4.8, cz + 8.0, 0.76);
    this.buildCourtyardTree(cx + 4.4, cz + 7.8, 0.7);
    this.buildSnowman(cx - 4.8, cz, Math.PI / 2, 0.95);

    const parkLight = new THREE.PointLight(0xffcb80, 14, 24, 1.85);
    parkLight.position.set(cx, 4.2, cz);
    this.scene.add(parkLight);
    this.addGroundGlow(cx, cz, 16);
  }

  private buildTrainStation(x: number, z: number): void {
    const g = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });

    const platW = 4.6;
    const platD = 18.0;

    // Raised station platform slab + yellow safety edge right next to the tracks!
    const platform = new THREE.Mesh(new THREE.BoxGeometry(platW, 0.55, platD), concreteMat);
    platform.position.y = 0.275;
    platform.receiveShadow = true;
    platform.castShadow = true;
    g.add(platform);

    const safety = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, platD - 0.4), yellowLineMat);
    safety.position.set(platW / 2 - 0.35, 0.56, 0);
    g.add(safety);

    // Classic Victorian iron shelter columns + overhanging snowy crimson station canopy!
    [-6.6, -2.2, 2.2, 6.6].forEach((cz) => {
      [-1.5, 1.3].forEach((cx) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.85, 8), steelMat);
        col.position.set(cx, 2.45, cz);
        g.add(col);
      });
    });

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(platW + 0.6, 0.35, platD - 1.2), redMat);
    canopy.position.set(0, 4.45, 0);
    canopy.castShadow = true;
    const canopySnow = new THREE.Mesh(new THREE.BoxGeometry(platW + 0.4, 0.24, platD - 1.4), snowMat);
    canopySnow.position.set(0, 4.72, 0);
    g.add(canopy, canopySnow);

    // Glowing overhead Platform Edison bulbs along the underside
    for (let bz = -7; bz <= 7; bz += 3.5) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe4a0 })
      );
      bulb.position.set(0.2, 4.18, bz);
      g.add(bulb);
    }

    // Station Name & Station Number / Platform Number glowing signboards!
    const stnTex = this.trackTex(createSignboardTexture('STATION 1', '#7f1d1d'));
    const stnSignMat = new THREE.MeshStandardMaterial({
      map: stnTex,
      emissive: 0xffe4a0,
      emissiveMap: stnTex,
      emissiveIntensity: 0.85,
    });
    const mainSign = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.25, 5.4), stnSignMat);
    mainSign.position.set(-platW / 2 - 0.15, 5.2, 0);
    const platSign1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.72, 2.6),
      new THREE.MeshStandardMaterial({
        map: this.trackTex(createSignboardTexture('PLATFORM 1', '#1e3a8a')),
        emissive: 0xbfdbfe,
        emissiveIntensity: 0.65,
      })
    );
    platSign1.position.set(1.2, 3.65, -4.4);
    const platSign2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.72, 2.6),
      new THREE.MeshStandardMaterial({
        map: this.trackTex(createSignboardTexture('NO. 1 EXPRESS', '#14532d')),
        emissive: 0xfef08a,
        emissiveIntensity: 0.65,
      })
    );
    platSign2.position.set(1.2, 3.65, 4.4);
    g.add(mainSign, platSign1, platSign2);

    // Classic illuminated hanging double-sided station clock!
    const clock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 0.2, 18),
      new THREE.MeshStandardMaterial({
        map: this.clockFaceTex,
        emissive: 0xffe4a0,
        emissiveMap: this.clockFaceTex,
        emissiveIntensity: 0.9,
      })
    );
    clock.rotation.z = Math.PI / 2;
    clock.position.set(1.4, 3.6, 0);
    g.add(clock);

    // Platform waiting benches + vintage wrapped luggage trunks
    [-5.0, 0.2, 5.0].forEach((bz) => {
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.1, 2.3),
        new THREE.MeshStandardMaterial({ color: 0x7c4727, roughness: 0.78 })
      );
      seat.position.set(-0.9, 1.0, bz);
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.62, 2.3),
        new THREE.MeshStandardMaterial({ color: 0x7c4727, roughness: 0.78 })
      );
      back.position.set(-1.26, 1.32, bz);
      [-0.85, 0.85].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.1), steelMat);
        leg.position.set(-0.9, 0.78, bz + lz);
        g.add(leg);
      });
      g.add(seat, back);
    });

    // Cozy stacked holiday suitcases on the platform
    [
      [-1.0, -7.8, 0.9, 0.45, 0.6, 0xb91c1c],
      [-1.0, -7.8, 0.62, 0.36, 0.44, 0xd97706],
    ].forEach(([lx, lz, w, h, d, col], idx) => {
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
      );
      bag.position.set(lx, 0.55 + h / 2 + idx * 0.42, lz);
      g.add(bag);
    });

    // Station access stairs on west edge facing roadEW
    const stair = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 4.2), concreteMat);
    stair.position.set(-platW / 2 - 0.55, 0.14, 0);
    g.add(stair);

    g.position.set(x, 0, z);
    this.scene.add(g);

    const stnLight = new THREE.PointLight(0xffcb77, 16, 22, 1.8);
    stnLight.position.set(x, 4.2, z);
    this.scene.add(stnLight);
    this.addGroundGlow(x, z, 16);
    this.addCollider(x - 1.5, z, 1.5, platD - 0.5, 4.8);
  }

  private buildHolidayTrain(trackX: number): void {
    // Long dual steel railway tracks & wooden sleepers extending horizon-to-horizon!
    const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.25 });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.9 });
    const gravelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95 });

    const bed = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 310), gravelMat);
    bed.position.set(trackX, 0.06, 0);
    this.scene.add(bed);

    [-1.08, 1.08].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 310), railMat);
      rail.position.set(trackX + rx, 0.24, 0);
      this.scene.add(rail);
    });
    for (let tz = -152; tz <= 152; tz += 1.8) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.1, 0.34), tieMat);
      tie.position.set(trackX, 0.14, tz);
      this.scene.add(tie);
    }

    // Build detailed sculpted Holiday Express Steam Train + 3 illuminated coaches!
    const train = new THREE.Group();
    const locoIron = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.3 });
    const crimson = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.35, roughness: 0.42 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.22 });
    const emerald = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.45 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 });
    const winGlow = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    this.trainWheels = [];

    const addWheels = (cz: number, count: number, radius: number, spacing: number) => {
      for (let i = 0; i < count; i++) {
        const wz = cz - ((count - 1) / 2) * spacing + i * spacing;
        [-1.12, 1.12].forEach((wx) => {
          const wMesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.22, 14), brass);
          wMesh.rotation.z = Math.PI / 2;
          wMesh.position.set(wx, 0.28 + radius, wz);
          const hub = new THREE.Mesh(new THREE.BoxGeometry(0.28, radius * 1.1, 0.14), crimson);
          wMesh.add(hub);
          train.add(wMesh);
          this.trainWheels.push(wMesh);
        });
      }
    };

    // --- 1. Steam Locomotive (leading at front +Z) ---
    const locoBase = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.65, 8.2), locoIron);
    locoBase.position.set(0, 1.12, 0);
    train.add(locoBase);
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 5.2, 16), locoIron);
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 2.35, 1.1);
    boiler.castShadow = true;
    train.add(boiler);
    // Brass boiler bands & smokestack
    [-0.5, 1.1, 2.7].forEach((bz) => {
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.06, 8, 18), brass);
      band.position.set(0, 2.35, bz);
      train.add(band);
    });
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.3, 1.35, 12), locoIron);
    stack.position.set(0, 3.65, 2.8);
    train.add(stack);
    // Locomotive cab + warm windows + snow-dusted roof
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.72, 2.55, 2.8), crimson);
    cab.position.set(0, 2.65, -2.55);
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 3.2), snowMat);
    cabRoof.position.set(0, 4.0, -2.55);
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.9, 1.4), winGlow);
    cabWin.position.set(0, 2.95, -2.55);
    train.add(cab, cabRoof, cabWin);
    // Cowcatcher & blazing golden cyclops headlight
    const catcher = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.4, 4), crimson);
    catcher.rotation.x = Math.PI / 2;
    catcher.position.set(0, 0.85, 4.55);
    const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfff8d6 }));
    headlamp.position.set(0, 2.55, 3.8);
    train.add(catcher, headlamp);
    const headLight = new THREE.PointLight(0xffebb0, 24, 24, 1.6);
    headLight.position.set(0, 2.55, 5.2);
    train.add(headLight);
    addWheels(0.2, 4, 0.48, 1.65);

    // --- 2. Three Illuminated Holiday Passenger Coaches ---
    [
      { z: -9.6, mat: crimson },
      { z: -18.8, mat: emerald },
      { z: -28.0, mat: crimson },
    ].forEach(({ z, mat }, idx) => {
      const car = new THREE.Mesh(new THREE.BoxGeometry(2.68, 2.55, 8.2), mat);
      car.position.set(0, 2.38, z);
      car.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.22, 8.24), brass);
      trim.position.set(0, 1.25, z);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.34, 8.48), snowMat);
      roof.position.set(0, 3.8, z);
      train.add(car, trim, roof);

      // Warm glowing windows along both sides of every carriage
      [-2.5, 0, 2.5].forEach((wz) => {
        const wStrip = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.92, 1.55), winGlow);
        wStrip.position.set(0, 2.58, z + wz);
        train.add(wStrip);
      });
      // Connecting coupler bar
      const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 1.2), locoIron);
      coupler.position.set(0, 1.05, z + 4.5);
      train.add(coupler);

      // Rear glowing red lantern on the last caboose!
      if (idx === 2) {
        const tailLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
        tailLamp.position.set(0, 1.85, z - 4.25);
        train.add(tailLamp);
      }
      addWheels(z, 4, 0.38, 1.9);
    });

    train.position.set(trackX, 0, this.trainZ);
    this.trainGroup = train;
    this.scene.add(train);
  }

  private spawnFamiliesAndPets(): void {
    this.petEntities.forEach((p) => this.scene.remove(p.mesh));
    this.petEntities = [];

    const petDefs: Array<{
      x: number;
      z: number;
      kind: 'dog' | 'cat';
      fur: number;
      acc: number;
      collar: number;
    }> = [
      // Families + Dogs & Cats in Winter Park!
      { x: -46.2, z: -2.8, kind: 'dog', fur: 0xd99b43, acc: 0xb45309, collar: 0xe11d48 },
      { x: -50.8, z: 3.4, kind: 'cat', fur: 0xf97316, acc: 0xc2410c, collar: 0x38bdf8 },
      { x: -45.8, z: 4.5, kind: 'dog', fur: 0xe2e8f0, acc: 0x64748b, collar: 0x22c55e },
      { x: -51.4, z: -4.2, kind: 'cat', fur: 0x1e293b, acc: 0xf8fafc, collar: 0xfbbf24 },
      // Dogs & Cats with families in the Central Plaza & by the Frozen Pond!
      { x: 13.8, z: 2.2, kind: 'dog', fur: 0x92400e, acc: 0x451a03, collar: 0xf43f5e },
      { x: -14.2, z: -2.8, kind: 'cat', fur: 0xfef3c7, acc: 0xd97706, collar: 0x10b981 },
      { x: -6.2, z: 4.2, kind: 'dog', fur: 0xeab308, acc: 0xb45309, collar: 0x2563eb },
      // Loyal dog waiting at Train Station Platform 1 with passengers!
      { x: 44.5, z: -3.2, kind: 'dog', fur: 0xc28342, acc: 0x78350f, collar: 0xdc2626 },
      // Extra pets strolling near La Bella Bistro patio & City Library!
      { x: -20.5, z: -59.5, kind: 'cat', fur: 0xf8fafc, acc: 0x94a3b8, collar: 0xe11d48 },
      { x: -65.2, z: -16.5, kind: 'dog', fur: 0x92400e, acc: 0x451a03, collar: 0xfbbf24 },
      { x: -20.0, z: 59.8, kind: 'cat', fur: 0x475569, acc: 0xfef3c7, collar: 0xec4899 },
    ];

    petDefs.forEach((pd) => {
      const pet =
        pd.kind === 'dog'
          ? this.buildDog(pd.fur, pd.acc, pd.collar)
          : this.buildCat(pd.fur, pd.acc, pd.collar);
      pet.mesh.position.set(pd.x, 0, pd.z);
      this.scene.add(pet.mesh);
      this.petEntities.push({
        mesh: pet.mesh,
        tail: pet.tail,
        legs: pet.legs,
        kind: pd.kind,
        homeX: pd.x,
        homeZ: pd.z,
        targetX: pd.x + (Math.random() - 0.5) * 4,
        targetZ: pd.z + (Math.random() - 0.5) * 4,
        speed: pd.kind === 'dog' ? 2.6 : 1.7,
        phase: Math.random() * Math.PI * 2,
      });
    });

    // Articulated cozy families (women, girls, men & boys!) in Winter Park & Station 1
    const extraFamilies: Array<{
      x: number;
      z: number;
      coat: number;
      hat: number;
      scarf: number;
      persona: 'man' | 'woman' | 'girl' | 'boy';
      hairColor: number;
      scale?: number;
    }> = [
      // Park family 1 (mom, dad & daughter!)
      { x: -46.8, z: -3.4, coat: 0x9f1239, hat: 0xfce7f3, scarf: 0xf8fafc, persona: 'woman', hairColor: 0x3b2416 },
      { x: -45.6, z: -3.5, coat: 0xec4899, hat: 0xfef08a, scarf: 0xf8fafc, persona: 'girl', hairColor: 0x3b2416, scale: 0.64 },
      { x: -47.9, z: -3.7, coat: 0x0f766e, hat: 0xe2e8f0, scarf: 0xfbbf24, persona: 'man', hairColor: 0x1f2937 },
      // Park family 2 (woman & boy)
      { x: -50.2, z: 3.8, coat: 0x7e22ce, hat: 0xfef08a, scarf: 0xf8fafc, persona: 'woman', hairColor: 0x92400e },
      { x: -49.1, z: 4.1, coat: 0x22c55e, hat: 0xfef08a, scarf: 0xf8fafc, persona: 'boy', hairColor: 0x451a03, scale: 0.62 },
      // Train station waiting passengers (man, woman & young girl!)
      { x: 44.3, z: -2.4, coat: 0x7c2d12, hat: 0x5ed9d7, scarf: 0xf8fafc, persona: 'man', hairColor: 0x1c1917 },
      { x: 44.4, z: 3.8, coat: 0xdb2777, hat: 0xfce7f3, scarf: 0xfef08a, persona: 'woman', hairColor: 0x291a12 },
      { x: 44.7, z: 2.7, coat: 0xa855f7, hat: 0xfef08a, scarf: 0xf8fafc, persona: 'girl', hairColor: 0x291a12, scale: 0.63 },
    ];
    extraFamilies.forEach((fm) => {
      const fig = this.buildPersonFigure(fm.coat, fm.hat, fm.scarf, fm.persona, fm.hairColor, fm.scale ?? 1);
      fig.root.position.set(fm.x, 0, fm.z);
      fig.root.lookAt(fm.x > 0 ? 50.5 : -48.5, 0, fm.z);
      this.scene.add(fig.root);
    });
  }

  private buildPersonFigure(
    coat: number,
    hat: number,
    scarf: number,
    persona: 'man' | 'woman' | 'girl' | 'boy',
    hairColor: number,
    scale = 1,
    backpack?: number
  ): {
    root: THREE.Group;
    bodyGroup: THREE.Group;
    armL: THREE.Group;
    armR: THREE.Group;
    legL: THREE.Group;
    legR: THREE.Group;
  } {
    const isKid = persona === 'girl' || persona === 'boy';
    const isFemale = persona === 'woman' || persona === 'girl';
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const skinMat = new THREE.MeshStandardMaterial({ color: isFemale ? 0xfce0c8 : 0xfcd5b5, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: isFemale ? 0x334155 : 0x1e293b, roughness: 0.88 });
    const bootMat = new THREE.MeshStandardMaterial({ color: isFemale ? 0x451a03 : 0x2b1810, roughness: 0.78 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const coatMat = new THREE.MeshStandardMaterial({ color: coat, roughness: 0.78 });
    const hatMat = new THREE.MeshStandardMaterial({ color: hat, roughness: 0.85 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: scarf, roughness: 0.84 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.72 });
    const furTrimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.94 });

    // Grounded contact shadow decal
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    root.add(shadow);

    // Legs + sleek boots
    const makeLeg = (sx: number): THREE.Group => {
      const lg = new THREE.Group();
      lg.position.set(sx, 0.72, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(isFemale ? 0.095 : 0.11, isFemale ? 0.085 : 0.1, 0.56, 8), pantsMat);
      leg.position.y = -0.28;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(isFemale ? 0.19 : 0.22, 0.17, 0.32), bootMat);
      boot.position.set(0, -0.62, 0.05);
      lg.add(leg, boot);
      return lg;
    };
    const legL = makeLeg(isFemale ? -0.14 : -0.16);
    const legR = makeLeg(isFemale ? 0.14 : 0.16);
    bodyGroup.add(legL, legR);

    // Distinct silhouette: flared belted A-line coat/skirt for women & girls vs straight puffer coat for men & boys
    if (isFemale) {
      const upperTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.48, 10), coatMat);
      upperTorso.position.y = 1.29;
      upperTorso.castShadow = true;
      const skirtCoat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.43, 0.52, 12), coatMat);
      skirtCoat.position.y = 0.84;
      skirtCoat.castShadow = true;
      const hemFur = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.05, 6, 14), furTrimMat);
      hemFur.rotation.x = Math.PI / 2;
      hemFur.position.y = 0.59;
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.09, 10), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
      belt.position.y = 1.07;
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.06), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.2 }));
      buckle.position.set(0, 1.07, 0.225);
      bodyGroup.add(upperTorso, skirtCoat, hemFur, belt, buckle);
    } else {
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.88, 10), coatMat);
      torso.position.y = 1.12;
      torso.castShadow = true;
      bodyGroup.add(torso);
    }

    // Cozy knitted scarf ring
    const scarfMesh = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 6, 12), scarfMat);
    scarfMesh.rotation.x = Math.PI / 2;
    scarfMesh.position.y = 1.54;
    bodyGroup.add(scarfMesh);

    const headRadius = isKid ? 0.305 : 0.255;
    const headY = isKid ? 1.85 : 1.82;
    const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 12, 10), skinMat);
    head.position.y = headY;
    head.castShadow = true;
    bodyGroup.add(head);

    // Eyes, smile & soft rosy cheeks for women/girls/kids
    [-0.085, 0.085].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(isKid ? 0.038 : 0.031, 6, 6), eyeMat);
      eye.position.set(ex, headY + 0.02, headRadius * 0.9);
      bodyGroup.add(eye);
    });
    if (isFemale || isKid) {
      const cheekMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
      [-0.135, 0.135].forEach((cx) => {
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(isKid ? 0.044 : 0.034, 6, 6), cheekMat);
        cheek.position.set(cx, headY - 0.06, headRadius * 0.84);
        bodyGroup.add(cheek);
      });
    }
    if (isFemale) {
      const lips = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.03), new THREE.MeshBasicMaterial({ color: 0xe11d48 }));
      lips.position.set(0, headY - 0.095, headRadius * 0.93);
      bodyGroup.add(lips);

      if (isKid) {
        // Adorable twin braided pigtails with bright hair ribbons!
        [-1, 1].forEach((side) => {
          const braid = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.34, 5, 8), hairMat);
          braid.position.set(side * (headRadius + 0.03), headY - 0.06, -0.05);
          braid.rotation.z = side * 0.28;
          const bow = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), scarfMat);
          bow.position.set(side * (headRadius + 0.02), headY + 0.08, -0.04);
          bodyGroup.add(braid, bow);
        });
      } else {
        // Flowing sculpted wavy hair cascading past the shoulders!
        const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 6, 10), hairMat);
        backHair.position.set(0, headY - 0.15, -0.13);
        backHair.scale.set(1.12, 1.0, 0.72);
        bodyGroup.add(backHair);
        [-1, 1].forEach((side) => {
          const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.28, 4, 8), hairMat);
          lock.position.set(side * 0.21, headY - 0.12, 0.04);
          bodyGroup.add(lock);
        });
        // Stylish winter crossbody handbag
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.24), new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.45 }));
        bag.position.set(0.32, 0.96, 0.08);
        bodyGroup.add(bag);
      }
    }

    // Backpacks for children
    if (isKid && backpack !== undefined) {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.46, 0.22),
        new THREE.MeshStandardMaterial({ color: backpack, roughness: 0.78 })
      );
      pack.position.set(0, 1.18, -0.32);
      bodyGroup.add(pack);
    }

    // Hat: chic tilted French beret for women, fluffy pom-pom beanie for men/girls/boys
    if (persona === 'woman') {
      const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.13, 14), hatMat);
      beret.position.set(0.03, headY + 0.22, -0.02);
      beret.rotation.z = -0.18;
      const stem = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), hatMat);
      stem.position.set(0.06, headY + 0.3, -0.02);
      bodyGroup.add(beret, stem);
    } else {
      const hatMesh = new THREE.Mesh(
        new THREE.SphereGeometry(headRadius + 0.015, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hatMat
      );
      hatMesh.position.y = headY + 0.05;
      const brim = new THREE.Mesh(new THREE.TorusGeometry(headRadius - 0.01, 0.055, 6, 12), furTrimMat);
      brim.rotation.x = Math.PI / 2;
      brim.position.y = headY + 0.12;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(isKid ? 0.1 : 0.075, 8, 8), furTrimMat);
      pom.position.y = headY + (isKid ? 0.42 : 0.36);
      bodyGroup.add(hatMesh, brim, pom);
    }

    // Swinging coat arms + fur cuffs & mittens
    const makeArm = (sx: number): THREE.Group => {
      const ag = new THREE.Group();
      ag.position.set(sx, 1.44, 0);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(isFemale ? 0.082 : 0.095, 0.44, 4, 8), coatMat);
      sleeve.position.y = -0.26;
      const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), isFemale ? furTrimMat : scarfMat);
      mitten.position.y = -0.54;
      ag.add(sleeve, mitten);
      return ag;
    };
    const armL = makeArm(isFemale ? -0.32 : -0.37);
    const armR = makeArm(isFemale ? 0.32 : 0.37);
    bodyGroup.add(armL, armR);

    if (scale !== 1) root.scale.setScalar(scale);
    return { root, bodyGroup, armL, armR, legL, legR };
  }

  private buildDirectionPost(x: number, z: number, rotY: number, label: string): void {
    const g = new THREE.Group();
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.28 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8), ironMat);
    post.position.y = 1.8;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8 }));
    cap.position.y = 3.66;
    const boardTex = this.trackTex(createSignboardTexture(label, '#14532d'));
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.62, 0.14),
      new THREE.MeshStandardMaterial({ map: boardTex, emissive: 0xffe49e, emissiveMap: boardTex, emissiveIntensity: 0.55 })
    );
    board.position.y = 3.05;
    g.add(post, cap, board);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
  }

  private buildRailroadCrossing(trackX: number, z: number): void {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.86 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.3 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });

    // Wooden plank deck level across the steel tracks
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 9.8), woodMat);
    deck.position.set(0, 0.12, 0);
    g.add(deck);

    // Classic X-buck warning posts + alternating flashing red lamps on both sides
    [-3.1, 3.1].forEach((sx, sideIdx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.1, 8), ironMat);
      pole.position.set(sx, 2.05, 5.1 * (sideIdx === 0 ? -1 : 1));
      g.add(pole);

      // Raised striped crossing gate arm (open while heroes fight & drive!)
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 4.0), redMat);
      arm.position.set(sx, 2.4, 5.1 * (sideIdx === 0 ? -1 : 1));
      arm.rotation.x = sideIdx === 0 ? 1.15 : -1.15;
      for (let st = -1.4; st <= 1.4; st += 0.9) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.38), whiteMat);
        stripe.position.z = st;
        arm.add(stripe);
      }
      g.add(arm);

      [-0.36, 0.36].forEach((lx, lIdx) => {
        const mat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
        this.crossingLights.push({ mat, phase: lIdx * Math.PI + sideIdx * 0.5 });
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mat);
        lamp.position.set(sx + lx, 3.35, 5.1 * (sideIdx === 0 ? -1 : 1));
        g.add(lamp);
      });
    });

    g.position.set(trackX, 0, z);
    this.scene.add(g);
  }

  private buildOpenShellLandmark(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    wallHex: string,
    mortarHex: string,
    roofHex: string,
    floorColor: number,
    sign: string,
    signBg: string,
    rotY: number,
    awningHex: string
  ): THREE.Group {
    const g = new THREE.Group();
    const wallTex = this.trackTex(createBrickFacadeTexture(wallHex, mortarHex));
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      bumpMap: this.brickBumpTex,
      bumpScale: 0.08,
      roughness: 0.84,
    });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.78 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });
    const innerMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xffd28a,
      emissiveIntensity: 0.24,
      roughness: 0.84,
    });

    const shopH = 4.35;
    const upperH = Math.max(2.6, h - shopH);

    // Warm interior ground slab
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.22, d),
      new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.52 })
    );
    floor.position.y = 0.11;
    floor.receiveShadow = true;
    g.add(floor);

    // Hollow U-shaped ground floor (front completely open to walk inside!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, shopH, 0.48), wallMat);
    backWall.position.set(0, shopH / 2 + 0.1, -d / 2 + 0.24);
    backWall.castShadow = true;
    const backLining = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.8, shopH - 0.3), innerMat);
    backLining.position.set(0, shopH / 2 + 0.1, -d / 2 + 0.5);
    g.add(backWall, backLining);

    [-1, 1].forEach((sx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.48, shopH, d), wallMat);
      sideWall.position.set(sx * (w / 2 - 0.24), shopH / 2 + 0.1, 0);
      sideWall.castShadow = true;
      const sideLining = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.8, shopH - 0.3), innerMat);
      sideLining.position.set(sx * (w / 2 - 0.5), shopH / 2 + 0.1, 0);
      sideLining.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(sideWall, sideLining);
    });

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.6, d - 0.6),
      new THREE.MeshBasicMaterial({ color: 0xffe4b3 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = shopH - 0.06;
    g.add(ceil);

    // Upper solid stories with glowing windows
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), wallMat);
    upper.position.y = shopH + upperH / 2;
    upper.castShadow = true;
    g.add(upper);

    const winTex = this.trackTex(createWarmWindowTexture('apartment'));
    const winMat = new THREE.MeshStandardMaterial({
      map: winTex,
      emissive: 0xffd080,
      emissiveMap: winTex,
      emissiveIntensity: 0.9,
    });
    const winCols = w >= 12 ? 3 : 2;
    for (let i = 0; i < winCols; i++) {
      const wx = -w * 0.3 + (i / Math.max(1, winCols - 1)) * (w * 0.6);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.75, Math.min(2.1, upperH * 0.58)), winMat);
      win.position.set(wx, shopH + upperH * 0.52, d / 2 + 0.04);
      g.add(win);
    }

    // Striped awning + glowing storefront signboard
    const awningTex = this.trackTex(createAwningTexture(awningHex));
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.3, 0.18, 1.9),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.68 })
    );
    awning.position.set(0, shopH - 0.15, d / 2 + 0.78);
    awning.rotation.x = 0.34;
    g.add(awning);

    const signTex = this.trackTex(createSignboardTexture(sign, signBg));
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(w - 0.6, 8.6), 1.15, 0.24),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: 0xffe49e,
        emissiveMap: signTex,
        emissiveIntensity: 0.75,
      })
    );
    signBoard.position.set(0, shopH + 0.85, d / 2 + 0.2);
    g.add(signBoard);

    // Gabled snowy roof
    const roof = this.createGabledRoofGroup(w + 0.1, d + 0.1, 3.2, roofHex, snowMat, timberMat, true);
    roof.position.y = h;
    g.add(roof);

    // Hollow U-shaped world colliders (back, left, right walls only!)
    const addLocalCol = (lx: number, lz: number, cw: number, cd: number) => {
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const wx = x + lx * cos + lz * sin;
      const wz = z - lx * sin + lz * cos;
      const bw = Math.abs(Math.cos(rotY)) > 0.5 ? cw : cd;
      const bd = Math.abs(Math.cos(rotY)) > 0.5 ? cd : cw;
      this.addCollider(wx, wz, bw, bd, h);
    };
    addLocalCol(0, -d / 2 + 0.3, w, 0.7);
    addLocalCol(-w / 2 + 0.3, 0, 0.7, d);
    addLocalCol(w / 2 - 0.3, 0, 0.7, d);

    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
    return g;
  }

  private buildRestaurantBistro(x: number, z: number): void {
    const g = this.buildOpenShellLandmark(
      x, z, 12.6, 9.8, 9.4,
      '#6b1d2f', '#f3e2e6', '#2a222b', 0xf1f5f9,
      'LA BELLA BISTRO', '#4c0519', 0, '#9f1239'
    );
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a2a14, roughness: 0.75 });
    const whiteCloth = new THREE.MeshStandardMaterial({ color: 0xfefefe, roughness: 0.6 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.22 });
    const candleMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });

    // Inside: 3 candlelit fine-dining tables + chairs + golden chandelier + wine wall!
    const addDiningTable = (tx: number, tz: number) => {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 0.82, 10), woodMat);
      ped.position.set(tx, 0.52, tz);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 14), whiteCloth);
      top.position.set(tx, 0.96, tz);
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.22, 8), candleMat);
      candle.position.set(tx, 1.12, tz);
      g.add(ped, top, candle);
      [-1.08, 1.08].forEach((cx) => {
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.52, 0.45), new THREE.MeshStandardMaterial({ color: 0x881337 }));
        chair.position.set(tx + cx, 0.36, tz);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.45), woodMat);
        back.position.set(tx + cx + (cx > 0 ? 0.2 : -0.2), 0.78, tz);
        g.add(chair, back);
      });
    };
    addDiningTable(-3.4, 0.8);
    addDiningTable(0.0, 1.2);
    addDiningTable(3.4, 0.8);
    // Heated outdoor patio dining tables right on the front snow terrace!
    addDiningTable(-3.2, 7.2);
    addDiningTable(3.2, 7.2);

    // Grand golden bistro chandelier + wine bottle rack on back wall
    const chand = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 16), goldMat);
    chand.rotation.x = Math.PI / 2;
    chand.position.set(0, 3.6, 0.5);
    g.add(chand);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), candleMat);
      bulb.position.set(Math.cos(a) * 0.95, 3.65, 0.5 + Math.sin(a) * 0.95);
      g.add(bulb);
    }
    const rack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.5, 0.65), woodMat);
    rack.position.set(0, 1.45, -4.1);
    g.add(rack);
    const chef = this.createShopkeeper(0xffffff, 0x881337, 'chef');
    chef.root.position.set(0, 0.2, -2.9);
    g.add(chef.root);
    this.shopAnimators.push({ actor: chef.root, armWave: chef.armR, kind: 'keeper', baseX: 0, baseZ: -2.9, range: 0, phase: 0.3 });
  }

  private buildPizzeria(x: number, z: number): void {
    const g = this.buildOpenShellLandmark(
      x, z, 12.2, 9.6, 8.8,
      '#9a3412', '#fde68a', '#3b2416', 0xfef3c7,
      "MARIO'S PIZZERIA", '#14532d', 0, '#16a34a'
    );
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.9 });
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    const counterMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const redCloth = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });

    // Glowing wood-fired brick pizza dome oven right inside the open pizzeria!
    const oven = new THREE.Mesh(new THREE.SphereGeometry(1.65, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), brickMat);
    oven.position.set(-2.8, 1.1, -3.1);
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 2.2), brickMat);
    base.position.set(-2.8, 0.6, -3.1);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 0.2), fireMat);
    glow.position.set(-2.8, 1.38, -2.02);
    g.add(oven, base, glow);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.0, 1.15), counterMat);
    counter.position.set(1.2, 0.62, -1.6);
    g.add(counter);

    // Little golden pizzas on the counter!
    [-0.6, 1.2, 3.0].forEach((px) => {
      const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
      pie.position.set(px, 1.18, -1.6);
      g.add(pie);
    });

    // Red-cloth Italian dining tables inside + outdoor sidewalk table
    [-3.2, 3.2].forEach((tx) => {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 1.2), redCloth);
      tbl.position.set(tx, 0.92, 2.2);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.85, 8), brickMat);
      leg.position.set(tx, 0.48, 2.2);
      g.add(tbl, leg);
    });
    const outTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.1, 12), redCloth);
    outTbl.position.set(0, 0.92, 7.0);
    const outLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.85, 8), brickMat);
    outLeg.position.set(0, 0.48, 7.0);
    g.add(outTbl, outLeg);

    const chef = this.createShopkeeper(0xffffff, 0x16a34a, 'chef');
    chef.root.position.set(1.2, 0.2, -2.85);
    g.add(chef.root);
    this.shopAnimators.push({ actor: chef.root, armWave: chef.armR, kind: 'keeper', baseX: 1.2, baseZ: -2.85, range: 0, phase: 1.1 });
  }

  private buildVelvetSalon(x: number, z: number): void {
    const g = this.buildOpenShellLandmark(
      x, z, 11.4, 9.2, 9.0,
      '#be185d', '#fce7f3', '#3b1d36', 0xfce7f3,
      'VELVET SALON', '#831843', Math.PI, '#ec4899'
    );
    const mirrorGlow = new THREE.MeshBasicMaterial({ color: 0xfff1f2 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.88, roughness: 0.2 });
    const chairMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.42 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.18 });

    // Iconic spinning red-white-blue barber/salon pole right by the entrance!
    const polePivot = new THREE.Group();
    const poleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.35, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    const stripeR = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 6, 12), new THREE.MeshStandardMaterial({ color: 0xe11d48 }));
    stripeR.rotation.x = 0.72;
    stripeR.position.y = 0.22;
    const stripeB = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 6, 12), new THREE.MeshStandardMaterial({ color: 0x2563eb }));
    stripeB.rotation.x = 0.72;
    stripeB.position.y = -0.22;
    polePivot.add(poleBody, stripeR, stripeB);
    polePivot.position.set(5.2, 2.35, 4.9);
    g.add(polePivot);
    this.barberPoles.push(polePivot);

    // 3 illuminated vanity mirrors + velvet styling chairs inside!
    [-3.1, 0, 3.1].forEach((mx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.05, 0.12), frameMat);
      frame.position.set(mx, 2.0, -4.0);
      const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.76), mirrorGlow);
      mirror.position.set(mx, 2.0, -3.92);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.18, 0.78), chairMat);
      seat.position.set(mx, 0.68, -2.5);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.72, 0.14), chairMat);
      back.position.set(mx, 1.08, -2.12);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.26, 0.62, 10), chromeMat);
      ped.position.set(mx, 0.36, -2.5);
      g.add(frame, mirror, seat, back, ped);
    });

    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.0, 0.9), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    desk.position.set(3.2, 0.6, 2.4);
    g.add(desk);

    const stylist = this.createShopkeeper(0xfce7f3, 0xec4899, 'none');
    stylist.root.position.set(0, 0.2, -1.6);
    g.add(stylist.root);
    this.shopAnimators.push({ actor: stylist.root, armWave: stylist.armR, kind: 'keeper', baseX: 0, baseZ: -1.6, range: 0, phase: 2.0 });
  }

  private buildStarlightDiner(x: number, z: number): void {
    const g = this.buildOpenShellLandmark(
      x, z, 12.0, 9.2, 8.2,
      '#0f766e', '#e2e8f0', '#1e293b', 0xe2e8f0,
      'STARLIGHT DINER', '#0f766e', Math.PI, '#ef4444'
    );
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.18 });
    const boothMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const neonBand = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.2, 9.4), new THREE.MeshBasicMaterial({ color: 0x5ed9d7 }));
    neonBand.position.y = 4.42;
    g.add(neonBand);

    // Classic chrome counter + red spinning barstools
    const counter = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.05, 1.1), chromeMat);
    counter.position.set(0, 0.65, -1.7);
    g.add(counter);
    [-2.4, -1.2, 0, 1.2, 2.4].forEach((sx) => {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 12), boothMat);
      stool.position.set(sx, 0.78, -0.55);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.72, 8), chromeMat);
      leg.position.set(sx, 0.36, -0.55);
      g.add(stool, leg);
    });
    // Retro glowing jukebox corner!
    const juke = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.7), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    juke.position.set(-4.6, 1.05, -3.5);
    g.add(juke);

    const server = this.createShopkeeper(0xef4444, 0xf8fafc, 'cap');
    server.root.position.set(0, 0.2, -2.8);
    g.add(server.root);
    this.shopAnimators.push({ actor: server.root, armWave: server.armR, kind: 'keeper', baseX: 0, baseZ: -2.8, range: 0, phase: 0.9 });
  }

  private buildCityLibrary(x: number, z: number): void {
    const g = this.buildOpenShellLandmark(
      x, z, 14.4, 10.6, 11.2,
      '#cbd5e1', '#f8fafc', '#1e293b', 0x7c5333,
      'CITY LIBRARY', '#1e3a8a', Math.PI / 2, '#1e40af'
    );
    const colMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.68 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const bookColors = [0x991b1b, 0x1e3a8a, 0x14532d, 0x92400e, 0x581c87, 0xd97706];

    // Monumental 4 classical limestone front columns flanking the grand open entryway!
    [-5.6, -2.6, 2.6, 5.6].forEach((cx) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 4.3, 14), colMat);
      col.position.set(cx, 2.25, 5.3);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.95), colMat);
      cap.position.set(cx, 4.38, 5.3);
      g.add(col, cap);
    });

    // Tall floor-to-ceiling bookshelves stuffed with colorful volumes
    [-5.6, 5.6].forEach((bx) => {
      const caseBody = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.6, 6.2), woodMat);
      caseBody.position.set(bx, 1.9, -0.5);
      g.add(caseBody);
      [0.8, 1.5, 2.2, 2.9, 3.5].forEach((sy, r) => {
        for (let i = -5; i <= 5; i++) {
          const bk = new THREE.Mesh(
            new THREE.BoxGeometry(0.96, 0.46, 0.36),
            new THREE.MeshStandardMaterial({ color: bookColors[(i + r + 20) % bookColors.length] })
          );
          bk.position.set(bx, sy, -0.5 + i * 0.5);
          g.add(bk);
        }
      });
    });

    // Long oak reading tables with glowing emerald banker lamps!
    [-2.4, 2.4].forEach((tx) => {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.4), woodMat);
      tbl.position.set(tx, 0.92, 0.8);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 1.1), woodMat);
      legL.position.set(tx - 1.1, 0.45, 0.8);
      const legR = legL.clone();
      legR.position.x = tx + 1.1;
      const shade = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.25), lampMat);
      shade.position.set(tx, 1.25, 0.8);
      g.add(tbl, legL, legR, shade);
    });

    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.0, 1.2), woodMat);
    desk.position.set(0, 0.62, -2.8);
    g.add(desk);
    const lib = this.createShopkeeper(0x1e3a8a, 0xfef3c7, 'none');
    lib.root.position.set(0, 0.2, -3.9);
    g.add(lib.root);
    this.shopAnimators.push({ actor: lib.root, armWave: lib.armR, kind: 'keeper', baseX: 0, baseZ: -3.9, range: 0, phase: 1.5 });
  }

  private buildFlowerShop(x: number, z: number): void {
    const g = this.buildOpenShellLandmark(
      x, z, 10.6, 8.8, 8.4,
      '#15803d', '#dcfce7', '#14532d', 0xf0fdf4,
      'FLOWER SHOP', '#065f46', Math.PI / 2, '#16a34a'
    );
    const bloomCols = [0xf43f5e, 0xfbbf24, 0xec4899, 0xa855f7, 0xf8fafc, 0xf97316];
    const bucketMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.3 });
    for (let i = -3; i <= 3; i++) {
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.55, 10), bucketMat);
      bucket.position.set(i * 1.15, 0.42, 4.9);
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 8, 8),
        new THREE.MeshStandardMaterial({ color: bloomCols[(i + 10) % bloomCols.length], roughness: 0.65 })
      );
      bloom.position.set(i * 1.15, 0.85, 4.9);
      g.add(bucket, bloom);
    }
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.92, 1.0), new THREE.MeshStandardMaterial({ color: 0x78350f }));
    counter.position.set(0, 0.6, -1.8);
    g.add(counter);
    const florist = this.createShopkeeper(0x16a34a, 0xfce7f3, 'none');
    florist.root.position.set(0, 0.2, -2.9);
    g.add(florist.root);
    this.shopAnimators.push({ actor: florist.root, armWave: florist.armR, kind: 'keeper', baseX: 0, baseZ: -2.9, range: 0, phase: 2.3 });
  }

  private buildBoutiqueShop(x: number, z: number): void {
    const g = this.buildOpenShellLandmark(
      x, z, 10.6, 8.8, 9.2,
      '#475569', '#f8fafc', '#1e293b', 0xfafaf9,
      'WINTER BOUTIQUE', '#701a75', -Math.PI / 2, '#9333ea'
    );
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.88, roughness: 0.2 });
    const dressCols = [0xe11d48, 0xa855f7, 0x0ea5e9, 0xfbbf24];
    [-3.2, -1.1, 1.1, 3.2].forEach((dx, i) => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.24, 0.9, 8), goldMat);
      stand.position.set(dx, 0.52, -2.4);
      const dress = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 1.25, 10),
        new THREE.MeshStandardMaterial({ color: dressCols[i], roughness: 0.55 })
      );
      dress.position.set(dx, 1.4, -2.4);
      g.add(stand, dress);
    });
    const keeper = this.createShopkeeper(0x9333ea, 0xfce7f3, 'none');
    keeper.root.position.set(0, 0.2, 0.6);
    g.add(keeper.root);
    this.shopAnimators.push({ actor: keeper.root, armWave: keeper.armR, kind: 'keeper', baseX: 0, baseZ: 0.6, range: 0, phase: 0.6 });
  }

  private buildMusicShop(x: number, z: number): void {
    const g = this.buildOpenShellLandmark(
      x, z, 10.8, 8.8, 9.0,
      '#1e3a8a', '#dbeafe', '#1e293b', 0x5c3a21,
      'MUSIC SHOP', '#172554', -Math.PI / 2, '#2563eb'
    );
    const guitarMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42 });
    const neckMat = new THREE.MeshStandardMaterial({ color: 0x3b2214 });
    [-3.0, -1.0, 1.0, 3.0].forEach((gx) => {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), guitarMat);
      body.scale.set(0.85, 1.2, 0.35);
      body.position.set(gx, 2.25, -3.75);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.95, 0.08), neckMat);
      neck.position.set(gx, 2.95, -3.75);
      g.add(body, neck);
    });
    // Electric keyboard display table
    const keyTbl = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 1.0), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    keyTbl.position.set(0, 0.6, -1.1);
    const keys = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.52), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    keys.position.set(0, 1.12, -1.1);
    g.add(keyTbl, keys);
    const keeper = this.createShopkeeper(0x1e3a8a, 0xfbbf24, 'beanie');
    keeper.root.position.set(0, 0.2, -2.5);
    g.add(keeper.root);
    this.shopAnimators.push({ actor: keeper.root, armWave: keeper.armR, kind: 'keeper', baseX: 0, baseZ: -2.5, range: 0, phase: 1.8 });
  }

  private buildClockTower(x: number, z: number): void {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      bumpMap: this.brickBumpTex,
      bumpScale: 0.1,
      roughness: 0.88,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      metalness: 0.68,
      roughness: 0.36,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.9,
      roughness: 0.2,
    });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });

    // Wide stepped cathedral plinth
    const base = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.8, 9.6), darkStoneMat);
    base.position.y = 0.9;
    g.add(base);

    // Main lower stone hall with Gothic corner buttresses
    const hall = new THREE.Mesh(new THREE.BoxGeometry(7.8, 12.2, 7.8), stoneMat);
    hall.position.y = 7.4;
    hall.castShadow = true;
    hall.receiveShadow = true;
    g.add(hall);
    [-3.95, 3.95].forEach((bx) => {
      [-3.95, 3.95].forEach((bz) => {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.95, 13.5, 0.95), darkStoneMat);
        buttress.position.set(bx, 6.75, bz);
        g.add(buttress);
      });
    });

    // Radiant stained-glass rose window facing the plaza
    const roseMat = new THREE.MeshStandardMaterial({
      map: this.stainedWinTex,
      emissive: 0xffa62b,
      emissiveMap: this.stainedWinTex,
      emissiveIntensity: 1.7,
      roughness: 0.2,
    });
    const roseFrame = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.24, 10, 24), darkStoneMat);
    roseFrame.position.set(0, 8.2, 3.96);
    const roseGlass = new THREE.Mesh(new THREE.CircleGeometry(1.98, 24), roseMat);
    roseGlass.position.set(0, 8.2, 3.98);
    g.add(roseFrame, roseGlass);

    // Grand wooden arched doors
    const archDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 4.1, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x3b1d0f, roughness: 0.65 })
    );
    archDoor.position.set(0, 3.2, 3.95);
    g.add(archDoor);

    // Upper clock belfry chamber with snow ledge
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.55, 8.5), snowMat);
    ledge.position.y = 13.7;
    g.add(ledge);

    const belfry = new THREE.Mesh(new THREE.BoxGeometry(6.6, 6.2, 6.6), stoneMat);
    belfry.position.y = 17.0;
    belfry.castShadow = true;
    g.add(belfry);

    // 4 glowing illuminated golden astronomical clock faces facing N/S/E/W
    const clockMat = new THREE.MeshStandardMaterial({
      map: this.clockFaceTex,
      emissive: 0xfde68a,
      emissiveMap: this.clockFaceTex,
      emissiveIntensity: 1.45,
      roughness: 0.22,
    });
    [
      [0, 17.1, 3.36, 0],
      [0, 17.1, -3.36, Math.PI],
      [3.36, 17.1, 0, Math.PI / 2],
      [-3.36, 17.1, 0, -Math.PI / 2],
    ].forEach(([cx, cy, cz, ry]) => {
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.16, 8, 24), goldMat);
      bezel.position.set(cx, cy, cz);
      bezel.rotation.y = ry;
      const face = new THREE.Mesh(new THREE.CircleGeometry(1.82, 24), clockMat);
      face.position.set(cx, cy, cz);
      face.rotation.y = ry;
      g.add(bezel, face);
    });

    // Hanging bronze bell cupola beneath copper patina spire
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 2.2, 8), darkStoneMat);
    cupola.position.y = 21.1;
    g.add(cupola);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.9, 1.2, 12), goldMat);
    bell.position.y = 20.9;
    g.add(bell);

    // Towering patinated copper spire + golden star finial beacon
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.8, 9.6, 8), copperMat);
    spire.position.y = 26.8;
    spire.castShadow = true;
    g.add(spire);
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.62), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    finial.position.y = 32.1;
    g.add(finial);
    const beaconHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.haloTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beaconHalo.scale.set(5.5, 5.5, 1);
    beaconHalo.position.y = 32.1;
    g.add(beaconHalo);

    g.position.set(x, 0, z);
    this.scene.add(g);
    this.addGroundGlow(x, z, 22);
    this.addCollider(x, z, 9.2, 9.2, 24);
  }

  private buildFrozenPond(x: number, z: number, radius: number): void {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });

    // Low snow-capped circular stone rim
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.55, 8, 28), stoneMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.28;
    g.add(rim);
    const rimSnow = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.36, 6, 28), snowMat);
    rimSnow.rotation.x = Math.PI / 2;
    rimSnow.position.y = 0.62;
    g.add(rimSnow);

    // Glossy crystalline reflective frozen pond surface
    const ice = new THREE.Mesh(
      new THREE.CircleGeometry(radius - 0.15, 28),
      new THREE.MeshStandardMaterial({
        map: this.icePondTex,
        roughness: 0.08,
        metalness: 0.58,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.34,
      })
    );
    ice.rotation.x = -Math.PI / 2;
    ice.position.y = 0.18;
    ice.receiveShadow = true;
    g.add(ice);

    // 4 lantern posts framing the ice pond with draped fairy lights
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(a) * (radius + 0.3);
      const pz = Math.sin(a) * (radius + 0.3);
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, 3.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.85 })
      );
      post.position.set(px, 1.6, pz);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe8a3 })
      );
      bulb.position.set(px, 3.3, pz);
      g.add(post, bulb);
    }

    g.position.set(x, 0, z);
    this.scene.add(g);
  }

  private buildMarketStall(x: number, z: number, rotY: number, color: string, label: string): void {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c341d, roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });
    const awningTex = this.trackTex(createAwningTexture(color));
    const canopyMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.8 });

    // Wooden counter & shelf base
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 1.5), woodMat);
    base.position.y = 0.525;
    base.castShadow = true;
    g.add(base);
    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.12, 1.75),
      new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.7 })
    );
    counterTop.position.y = 1.1;
    g.add(counterTop);

    // Corner support posts
    [-1.45, 1.45].forEach((px) => {
      [-0.62, 0.62].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.75, 0.14), woodMat);
        post.position.set(px, 1.38, pz);
        g.add(post);
      });
    });

    // Slanted striped stall canopy + snow cap
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.14, 2.35), canopyMat);
    roof.position.set(0, 2.8, 0.08);
    roof.rotation.x = 0.18;
    g.add(roof);
    const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.25), snowMat);
    roofSnow.position.set(0, 2.94, -0.35);
    roofSnow.rotation.x = 0.18;
    g.add(roofSnow);

    // Signboard banner on front fascia
    const sTex = this.trackTex(createSignboardTexture(label, color));
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.55),
      new THREE.MeshStandardMaterial({ map: sTex, emissive: 0xffe8a3, emissiveMap: sTex, emissiveIntensity: 0.35 })
    );
    sign.position.set(0, 2.55, 1.05);
    g.add(sign);

    // Little glowing counter mugs/goods & hanging Edison bulbs
    const itemCols = [0xf43f5e, 0xfbbf24, 0x5ed9d7];
    [-0.9, 0, 0.9].forEach((ix, idx) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.34, 0.42),
        new THREE.MeshStandardMaterial({ color: itemCols[idx], roughness: 0.45 })
      );
      box.position.set(ix, 1.34, 0.1);
      g.add(box);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xffe8a3 })
      );
      bulb.position.set(ix, 2.48, 0.72);
      g.add(bulb);
    });

    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
    this.addGroundGlow(x, z, 6.2);
    this.addCollider(x, z, 2.2, 3.0, 2.8);
  }

  private buildRoadArchway(x: number, z: number): void {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
    const garlandMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });

    [-5.1, 5.1].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 6.2, 0.85), stoneMat);
      pillar.position.set(px, 3.1, 0);
      pillar.castShadow = true;
      g.add(pillar);
    });

    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(5.1, 0.34, 8, 24, Math.PI),
      garlandMat
    );
    arch.position.y = 5.4;
    g.add(arch);

    const colors = [0xffe89e, 0xf43f5e, 0x5ed9d7, 0xfbbf24];
    for (let i = 1; i < 12; i++) {
      const a = (i / 12) * Math.PI;
      const hex = colors[i % colors.length];
      const mat = new THREE.MeshBasicMaterial({ color: hex });
      this.twinkleLights.push({ mat, base: new THREE.Color(hex) });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), mat);
      bulb.position.set(Math.cos(a) * 5.05, 5.4 + Math.sin(a) * 5.05, 0.35);
      g.add(bulb);
    }

    g.position.set(x, 0, z);
    this.scene.add(g);
  }

  private buildSnowman(x: number, z: number, rotY: number, scale = 1): void {
    const g = new THREE.Group();
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), snowMat);
    s1.position.y = 0.52;
    const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), snowMat);
    s2.position.y = 1.24;
    const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), snowMat);
    s3.position.y = 1.82;
    g.add(s1, s2, s3);

    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 })
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.82, 0.38);
    g.add(nose);

    [-0.1, 0.1].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), darkMat);
      eye.position.set(ex, 1.9, 0.27);
      g.add(eye);
    });

    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.08, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.8 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.56;
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 12), darkMat);
    hatBrim.position.y = 2.08;
    const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.44, 12), darkMat);
    hatTop.position.y = 2.32;
    g.add(scarf, hatBrim, hatTop);

    g.scale.setScalar(scale);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
  }

  private buildAlpineMountains(): void {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.96 });
    const peakMat = new THREE.MeshStandardMaterial({ color: 0xdce8f8, roughness: 0.88 });
    const count = 24;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.12;
      const dist = 152 + (i % 3) * 20;
      const h = 52 + ((i * 29) % 40);
      const r = 32 + ((i * 17) % 18);

      const mg = new THREE.Group();
      const base = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
      base.position.y = h / 2 - 2;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.48, h * 0.46, 7), peakMat);
      cap.position.y = h * 0.76 - 2;
      mg.add(base, cap);
      mg.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      mg.rotation.y = angle * 1.7;
      this.scene.add(mg);
    }
  }

  private buildGrandChristmasTree(x: number, z: number, scale: number): void {
    const g = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 });

    // Octagonal stone planter base with snow rim
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.1 * scale, 2.35 * scale, 0.55 * scale, 8), stoneMat);
    base.position.y = 0.275 * scale;
    base.receiveShadow = true;
    g.add(base);
    const baseSnow = new THREE.Mesh(new THREE.CylinderGeometry(2.0 * scale, 2.0 * scale, 0.14 * scale, 8), snowMat);
    baseSnow.position.y = 0.58 * scale;
    g.add(baseSnow);

    // Decorative stacked presents around trunk base
    const decorColors = [0xf43f5e, 0x0ea5a4, 0xf59e0b, 0x8b5cf6];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.65 * scale, 0.5 * scale, 0.65 * scale),
        new THREE.MeshStandardMaterial({ color: decorColors[i % decorColors.length], roughness: 0.4 })
      );
      box.position.set(Math.cos(a) * 1.45 * scale, 0.84 * scale, Math.sin(a) * 1.45 * scale);
      box.rotation.y = a;
      g.add(box);
    }

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32 * scale, 0.46 * scale, 1.9 * scale, 10),
      new THREE.MeshStandardMaterial({ color: 0x4a2a14, roughness: 0.9 })
    );
    trunk.position.y = 1.0 * scale;
    g.add(trunk);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x0d4f38, roughness: 0.85 });
    const baubleColors = [0xf43f5e, 0xfbbf24, 0x5ed9d7, 0xfef08a];
    const tiers = 7;

    for (let i = 0; i < tiers; i++) {
      const rad = (2.6 - i * 0.33) * scale;
      const tierY = (1.95 + i * 0.92) * scale;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, 1.7 * scale, 16), pineMat);
      cone.position.y = tierY;
      cone.rotation.y = i * 0.38;
      cone.castShadow = true;
      g.add(cone);

      // Subtle snow dusting rim on every other tier
      const frost = new THREE.Mesh(
        new THREE.TorusGeometry(rad * 0.88, 0.08 * scale, 6, 16),
        snowMat
      );
      frost.rotation.x = Math.PI / 2;
      frost.position.y = tierY - 0.72 * scale;
      g.add(frost);

      // Metallic baubles + twinkling fairy bulbs
      const orbCount = Math.max(4, 10 - i);
      for (let j = 0; j < orbCount; j++) {
        const a = (j / orbCount) * Math.PI * 2 + i * 0.55;
        const isLight = j % 2 === 0;
        if (isLight) {
          const hex = baubleColors[(i + j) % baubleColors.length];
          const mat = new THREE.MeshBasicMaterial({ color: hex });
          this.twinkleLights.push({ mat, base: new THREE.Color(hex) });
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085 * scale, 8, 8), mat);
          bulb.position.set(
            Math.cos(a) * rad * 0.84,
            tierY - 0.35 * scale,
            Math.sin(a) * rad * 0.84
          );
          g.add(bulb);
        } else {
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.13 * scale, 10, 10),
            new THREE.MeshStandardMaterial({
              color: baubleColors[(i + j) % baubleColors.length],
              metalness: 0.82,
              roughness: 0.18,
            })
          );
          orb.position.set(
            Math.cos(a) * rad * 0.82,
            tierY - 0.42 * scale,
            Math.sin(a) * rad * 0.82
          );
          g.add(orb);
        }
      }
    }

    // Gleaming dual-octahedron Bethlehem Star topper
    const starGroup = new THREE.Group();
    const starMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const s1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.45 * scale), starMat);
    const s2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.42 * scale), starMat);
    s2.rotation.set(Math.PI / 4, Math.PI / 4, 0);
    starGroup.add(s1, s2);
    starGroup.position.y = 8.45 * scale;
    g.add(starGroup);
    this.treeStar = starGroup;

    const starHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.haloTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    starHalo.scale.set(3.4 * scale, 3.4 * scale, 1);
    starHalo.position.y = 8.45 * scale;
    g.add(starHalo);

    g.position.set(x, 0, z);
    this.scene.add(g);
    this.addCollider(x, z, 2.3 * scale, 2.3 * scale, 6.5 * scale);
  }

  private buildCourtyardTree(x: number, z: number, scale: number): void {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22 * scale, 0.3 * scale, 1.4 * scale, 8),
      new THREE.MeshStandardMaterial({ color: 0x4a2a14, roughness: 0.9 })
    );
    trunk.position.y = 0.7 * scale;
    g.add(trunk);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x105139, roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef5fc, roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
      const rad = (1.85 - i * 0.36) * scale;
      const tierY = (1.65 + i * 1.05) * scale;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, 1.65 * scale, 12), pineMat);
      cone.position.y = tierY;
      cone.castShadow = true;
      g.add(cone);

      const cap = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.86, 0.08 * scale, 6, 12), snowMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.y = tierY - 0.65 * scale;
      g.add(cap);

      for (let j = 0; j < 4; j++) {
        const a = (j / 4) * Math.PI * 2 + i * 0.7;
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.11 * scale, 8, 8),
          new THREE.MeshBasicMaterial({ color: (i + j) % 2 === 0 ? 0xfbbf24 : 0xf43f5e })
        );
        orb.position.set(
          Math.cos(a) * rad * 0.82,
          tierY - 0.38 * scale,
          Math.sin(a) * rad * 0.82
        );
        g.add(orb);
      }
    }
    const topper = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26 * scale),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    topper.position.y = 5.8 * scale;
    g.add(topper);
    g.position.set(x, 0, z);
    this.scene.add(g);
    this.addCollider(x, z, 1.4 * scale, 1.4 * scale, 4.5 * scale);
  }

  private buildBackgroundPine(x: number, z: number, scale: number): void {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25 * scale, 0.35 * scale, 1.8 * scale, 6),
      new THREE.MeshStandardMaterial({ color: 0x3a2010, roughness: 0.92 })
    );
    trunk.position.y = 0.9 * scale;
    g.add(trunk);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x0c3a2b, roughness: 0.92 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe2ecf7, roughness: 0.92 });
    for (let i = 0; i < 4; i++) {
      const rad = (2.5 - i * 0.48) * scale;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, 3.0 * scale, 8), pineMat);
      cone.position.y = (2.2 + i * 1.8) * scale;
      g.add(cone);

      const cap = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.82, 0.1 * scale, 5, 8), snowMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.y = (1.1 + i * 1.8) * scale;
      g.add(cap);
    }
    g.position.set(x, 0, z);
    this.scene.add(g);
  }

  private buildStreetLamp(x: number, z: number): void {
    const g = new THREE.Group();
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.82,
      roughness: 0.32,
    });

    // Ornate flared pedestal base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.9, 8), ironMat);
    base.position.y = 0.45;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 4.1, 8), ironMat);
    pole.position.y = 2.8;
    pole.castShadow = true;
    g.add(pole);

    // Festive collar wreath + red bow on mid-pole
    const wreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.08, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 })
    );
    wreath.position.set(0, 3.35, 0.16);
    g.add(wreath);
    const bow = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.45 })
    );
    bow.position.set(0, 3.12, 0.24);
    g.add(bow);

    // Lantern housing cap & glass bulb
    const lanternBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.16, 6), ironMat);
    lanternBottom.position.y = 4.78;
    const bulb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.42, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe8aa })
    );
    bulb.position.y = 5.05;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.32, 6), ironMat);
    cap.position.y = 5.42;
    g.add(lanternBottom, bulb, cap);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.haloTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    halo.scale.set(3.2, 3.2, 1);
    halo.position.y = 5.05;
    g.add(halo);

    g.position.set(x, 0, z);
    this.scene.add(g);
    this.addGroundGlow(x, z, 8.8);
  }

  private buildOverheadStringLights(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    height: number
  ): void {
    const start = new THREE.Vector3(x1, height, z1);
    const end = new THREE.Vector3(x2, height, z2);
    const mid = start.clone().lerp(end, 0.5);
    mid.y -= 0.72;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);

    const cord = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 14, 0.025, 4, false),
      new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );
    this.scene.add(cord);

    const bulbColors = [0xffdf80, 0xf43f5e, 0x5ed9d7, 0xfbbf24];
    const bulbCount = 9;
    for (let i = 1; i < bulbCount; i++) {
      const p = curve.getPoint(i / bulbCount);
      const col = bulbColors[i % bulbColors.length];
      const mat = new THREE.MeshBasicMaterial({ color: col });
      this.twinkleLights.push({ mat, base: new THREE.Color(col) });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), mat);
      bulb.position.copy(p);
      this.scene.add(bulb);
    }
  }

  private buildParkBench(x: number, z: number, rotY: number): void {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3f20, roughness: 0.85 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.35 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.65), woodMat);
    seat.position.y = 0.55;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.6, 0.12), woodMat);
    back.position.set(0, 0.95, -0.28);
    back.rotation.x = -0.18;
    const snowStrip = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.4), snowMat);
    snowStrip.position.set(0, 0.63, 0.06);
    g.add(seat, back, snowStrip);

    [-0.85, 0.85].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.62), ironMat);
      leg.position.set(lx, 0.29, 0);
      g.add(leg);
    });

    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
  }

  private buildCandyCaneBollard(x: number, z: number): void {
    const g = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35 });
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.22, 10),
        i % 2 === 0 ? redMat : whiteMat
      );
      seg.position.y = 0.11 + i * 0.22;
      g.add(seg);
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), redMat);
    cap.position.y = 1.42;
    g.add(cap);
    g.position.set(x, 0, z);
    this.scene.add(g);
  }

  private buildSnow(): THREE.Points {
    const count = 460;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 124;
      pos[i * 3 + 1] = Math.random() * 36;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 124;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const snow = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: this.trackTex(createRadialTexture('rgba(255,255,255,0.98)', 'rgba(220,238,255,0)')),
        size: 0.58,
        transparent: true,
        depthWrite: false,
      })
    );
    this.scene.add(snow);
    return snow;
  }

  private buildSantaFlakes(): THREE.Points {
    // Festive 6-point crystal Christmas snowflakes drifting through the city
    const count = 120;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xfef08a),
      new THREE.Color(0xfda4af),
      new THREE.Color(0x99f6e4),
    ];

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 116;
      pos[i * 3 + 1] = Math.random() * 32;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 116;
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const flakeTex = this.trackTex(createSnowflakeTexture('#ffffff'));
    const flakes = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: flakeTex,
        size: 0.82,
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scene.add(flakes);
    return flakes;
  }

  private buildGoldSparks(): THREE.Points {
    // Soft glowing holiday sparkle motes rising gently across the plaza
    const count = 70;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 70;
      pos[i * 3 + 1] = 0.5 + Math.random() * 14;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const sparks = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: this.haloTex,
        size: 0.44,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scene.add(sparks);
    return sparks;
  }

  private spawnCitizens(): void {
    this.citizens.forEach((c) => this.scene.remove(c.mesh));
    this.citizens = [];

    CITIZEN_SPAWNS.forEach((sp) => {
      const persona = sp.persona ?? (sp.isKid ? 'girl' : 'man');
      const hairColor = sp.hairColor ?? 0x3b2416;
      const fig = this.buildPersonFigure(
        sp.coat,
        sp.hat,
        sp.scarf,
        persona,
        hairColor,
        sp.scale ?? 1,
        sp.backpack
      );

      // Startled '!' panic icon sprite (hidden until scared!)
      const alertSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.alertIconTex,
          transparent: true,
          depthWrite: false,
        })
      );
      alertSprite.scale.set(sp.isKid ? 0.92 : 0.75, sp.isKid ? 0.92 : 0.75, 1);
      alertSprite.position.set(0, 2.75, 0);
      alertSprite.visible = false;
      fig.root.add(alertSprite);

      fig.root.position.set(sp.x, 0, sp.z);
      this.scene.add(fig.root);

      this.citizens.push({
        mesh: fig.root,
        bodyGroup: fig.bodyGroup,
        armL: fig.armL,
        armR: fig.armR,
        legL: fig.legL,
        legR: fig.legR,
        alertSprite,
        homeX: sp.x,
        homeZ: sp.z,
        targetX: sp.x + (Math.random() - 0.5) * 6,
        targetZ: sp.z + (Math.random() - 0.5) * 6,
        walkSpeed: (sp.isKid ? 2.55 : persona === 'woman' ? 2.15 : 2.0) + Math.random() * 0.9,
        animPhase: Math.random() * Math.PI * 2,
        state: 'walk',
        fallBackTimer: 0,
        scaredTimer: 0,
        baseYaw: 0,
        isKid: sp.isKid,
        persona,
      });
    });
  }

  private createArticulatedHero(heroType: HeroId): THREE.Group {
    const root = new THREE.Group();
    const isThoran = heroType === 'thoran';
    const armorMat = new THREE.MeshStandardMaterial({
      color: isThoran ? 0x1e293b : 0x991b1b,
      metalness: 0.78,
      roughness: 0.22,
    });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 0.48), armorMat);
    torso.position.y = 1.45;
    root.add(torso);
    return root;
  }

  private buildFirstPersonViewmodel(hero: HeroId): void {
    if (this.viewmodelGroup) {
      this.camera.remove(this.viewmodelGroup);
    }
    const vm = new THREE.Group();
    const isThoran = hero === 'thoran';
    this.vmGlowRing = null;

    if (this.vmLight) {
      this.camera.remove(this.vmLight);
    }
    const handLight = new THREE.PointLight(isThoran ? 0x5ed9d7 : 0xffb347, 2.6, 3.2, 1.5);
    handLight.position.set(0.35, -0.18, -0.62);
    this.camera.add(handLight);
    this.vmLight = handLight;

    if (isThoran) {
      this.irumbuParts = null;
      this.irumbuFireTime = -1;
      // THORAN: Custom armored steel gauntlet hand & riveted forearm + Mjolnir GLB
      const thoranRig = new THREE.Group();
      thoranRig.position.set(0.02, 0.06, -0.02);
      thoranRig.rotation.set(-0.18, -0.42, 0.14);
      thoranRig.scale.setScalar(0.68);

      const handGroup = buildArmoredGauntletHand();
      thoranRig.add(handGroup);

      const hammerSlot = new THREE.Group();
      this.vmHammerSlot = hammerSlot;
      thoranRig.add(hammerSlot);

      // Lightweight procedural hammer shown only until /assets/models/mjolnir.glb finishes loading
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

      // Glowing crackling cyan storm halo anchored on the hammer head center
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
      // IRUMBU MAN: Sculpted beveled-plate candy-crimson & gold Repulsor Gauntlet viewmodel (sleek FPS scale)
      const parts = createIrumbuGauntletViewmodel();
      parts.root.position.set(-0.08, 0.02, -0.02);
      parts.root.scale.setScalar(0.56);
      this.irumbuParts = parts;
      this.irumbuFireTime = -1;
      vm.add(parts.root);
    }

    vm.position.set(0.36, -0.3, -0.56);
    this.camera.add(vm);
    this.viewmodelGroup = vm;
  }

  private spawnPresents(): void {
    this.presents.forEach((p) => this.scene.remove(p.mesh));
    this.presents = [];

    PRESENT_COORDS.forEach(([px, pz], i) => {
      const g = new THREE.Group();
      const boxColor = i % 2 === 0 ? 0xf43f5e : 0x0ea5a4;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 1.05, 1.12),
        new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.38, metalness: 0.16 })
      );
      box.castShadow = true;
      g.add(box);

      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.24, 1.22),
        new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.32, metalness: 0.2 })
      );
      lid.position.y = 0.56;
      g.add(lid);

      const ribbonMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.3,
        metalness: 0.7,
        roughness: 0.2,
      });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.24, 0.18), ribbonMat);
      r1.position.y = 0.08;
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.24, 1.25), ribbonMat);
      r2.position.y = 0.08;
      g.add(r1, r2);

      // Double-loop festive ribbon bow
      const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.06, 6, 12), ribbonMat);
      bowL.position.set(-0.18, 0.82, 0);
      bowL.rotation.set(0.25, 0.2, -0.4);
      const bowR = bowL.clone();
      bowR.position.x = 0.18;
      bowR.rotation.z = 0.4;
      g.add(bowL, bowR);

      g.position.set(px, 0.88, pz);
      this.scene.add(g);
      this.presents.push({ mesh: g, x: px, z: pz, baseY: 0.88, collected: false });
    });
  }

  private spawnSockMonsters(): void {
    this.enemies.forEach((e) => this.scene.remove(e.mesh));
    this.enemies = [];

    ENEMY_COORDS.forEach(([sx, sz], i) => {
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
        hp: 60,
        maxHp: 60,
        attackCd: 0,
        hitFlash: 0,
        snarlTime: 0,
        dead: false,
        patrolAngle: Math.random() * Math.PI * 2,
        hopPhase: Math.random() * Math.PI * 2,
      });
    });
  }

  private spawnWashingMachineBoss(): void {
    if (this.bossSpawned) return;
    this.bossSpawned = true;
    audioFx.play('boss_spawn');

    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      map: this.bossChassisTex,
      metalness: 0.62,
      roughness: 0.28,
      emissive: 0x162438,
      emissiveIntensity: 0.22,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.88,
      roughness: 0.14,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.72,
      roughness: 0.32,
    });

    // Heavy damper piston legs & bolted feet
    [-1.4, 1.4].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.95, 10), darkMetalMat);
      leg.position.set(lx, 0.48, 0);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 1.85), chromeMat);
      foot.position.set(lx, 0.16, 0.2);
      g.add(leg, foot);
    });

    // Main armored industrial chassis
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.4, 3.6), bodyMat);
    body.position.y = 2.95;
    body.castShadow = true;
    g.add(body);

    // Side steam exhaust pipes
    [-2.42, 2.42].forEach((px) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.2, 10), chromeMat);
      pipe.position.set(px, 4.0, -0.7);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 6, 12), darkMetalMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(px, 5.62, -0.7);
      g.add(pipe, rim);
    });

    // Deep circular chrome front door bezel & spinning glowing vortex drum
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.24, 12, 28), chromeMat);
    bezel.position.set(0, 2.65, 1.82);
    g.add(bezel);

    // Bezel rivets
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), darkMetalMat);
      rivet.position.set(Math.cos(a) * 1.48, 2.65 + Math.sin(a) * 1.48, 2.04);
      g.add(rivet);
    }

    // Recessed glowing drum group (rotates rapidly!)
    const drumGroup = new THREE.Group();
    drumGroup.position.set(0, 2.65, 1.66);

    const drumBack = new THREE.Mesh(
      new THREE.CylinderGeometry(1.36, 1.36, 0.25, 24),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5a4,
        emissive: 0x5ed9d7,
        emissiveIntensity: 1.45,
      })
    );
    drumBack.rotation.x = Math.PI / 2;
    drumGroup.add(drumBack);

    // Tumbling socks + vortex paddles inside the drum
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const paddle = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 1.15, 0.22),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      );
      paddle.position.set(Math.cos(a) * 0.65, Math.sin(a) * 0.65, 0.12);
      paddle.rotation.z = a;
      drumGroup.add(paddle);

      const miniSock = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18, 0.42, 4, 8),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0xf43f5e : 0xfbbf24,
          roughness: 0.7,
        })
      );
      miniSock.position.set(Math.cos(a + 0.8) * 0.55, Math.sin(a + 0.8) * 0.55, 0.22);
      miniSock.rotation.z = a + 1.2;
      drumGroup.add(miniSock);
    }
    g.add(drumGroup);

    // Semi-transparent glass cover glint
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(1.34, 24),
      new THREE.MeshStandardMaterial({
        color: 0xa5f3fc,
        transparent: true,
        opacity: 0.22,
        metalness: 0.9,
        roughness: 0.08,
      })
    );
    glass.position.set(0, 2.65, 1.98);
    g.add(glass);

    // Top control console with glowing digital display & rotating dial knobs
    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.95, 1.2), darkMetalMat);
    consoleBox.position.set(0, 5.15, 1.38);
    g.add(consoleBox);

    const display = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.54),
      new THREE.MeshBasicMaterial({ map: this.bossDisplayTex })
    );
    display.position.set(-0.65, 5.18, 1.995);
    g.add(display);

    const dialA = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12), chromeMat);
    dialA.rotation.x = Math.PI / 2;
    dialA.position.set(0.95, 5.18, 2.02);
    const dialB = dialA.clone();
    dialB.position.x = 1.65;
    g.add(dialA, dialB);

    // Twin flashing crimson warning sirens on roof
    const sirenMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const sirenL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), sirenMat.clone());
    sirenL.position.set(-1.55, 5.88, 1.38);
    const sirenR = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), sirenMat.clone());
    sirenR.position.set(1.55, 5.88, 1.38);
    g.add(sirenL, sirenR);

    // Articulated mechanical claw arms holding giant socks
    const makeArm = (side: -1 | 1): THREE.Group => {
      const ag = new THREE.Group();
      ag.position.set(side * 2.45, 3.3, 0.35);
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), chromeMat);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.85, 8), darkMetalMat);
      upper.rotation.z = side * 0.45;
      upper.position.set(side * 0.65, -0.55, 0.35);
      const claw = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), chromeMat);
      claw.position.set(side * 1.15, -1.25, 0.72);
      const heldSock = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.24, 0.65, 5, 8),
        new THREE.MeshStandardMaterial({
          map: side === -1 ? this.sockTexRed : this.sockTexTeal,
          roughness: 0.85,
        })
      );
      heldSock.position.set(side * 1.25, -1.55, 1.05);
      heldSock.rotation.x = 0.6;
      ag.add(shoulder, upper, claw, heldSock);
      return ag;
    };

    const armL = makeArm(-1);
    const armR = makeArm(1);
    g.add(armL, armR);

    // Glowing cyan energy ring framing the spinning drum + crimson arena danger ring under the boss
    const drumGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.08, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x7df5f4, transparent: true, opacity: 0.85 })
    );
    drumGlowRing.position.set(0, 2.65, 2.02);
    g.add(drumGlowRing);

    const dangerRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.65, 36),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    dangerRing.rotation.x = -Math.PI / 2;
    dangerRing.position.y = 0.12;
    g.add(dangerRing);

    // Tall translucent crimson beacon beam so the Giant Washing Machine boss is always easy to spot
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 1.45, 42, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beacon.position.set(0, 24, 0);
    g.add(beacon);

    g.position.set(0, 0, -24);
    this.scene.add(g);
    this.bossObj = {
      mesh: g,
      drumGroup,
      armL,
      armR,
      sirenL,
      sirenR,
      dialA,
      dialB,
      bodyMat,
      hp: 300,
      maxHp: 300,
      attackCd: 1.5,
      patternIndex: 0,
      attackLabel: 'INCOMING!',
      labelTimer: 1.5,
      hitFlash: 0,
      bubbleAccum: 0,
    };

    this.callbacks.onDialogue(
      'GIANT WASHING MACHINE',
      'AGGRESSIVE SPIN CYCLE! Prepare to be socked!'
    );
    this.emitHud();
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
    let cur = new THREE.Vector3(target.x + (Math.random() - 0.5) * 0.8, target.y + 8.5, target.z + (Math.random() - 0.5) * 0.8);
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
    this.bossHazards.forEach((h) => {
      this.scene.remove(h.warningMesh);
      if (h.activeMesh) this.scene.remove(h.activeMesh);
    });
    this.bossHazards = [];
    if (this.bossObj) {
      this.scene.remove(this.bossObj.mesh);
      this.bossObj = null;
    }
  }

  public reset(hero: HeroId): void {
    audioFx.init();
    this.clearDynamicEntities();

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
    this.flying = false;
    this.gentleDescent = false;
    this.uncontrolledFall = false;
    this.fallPeakY = 0;
    this.cameraShake = 0;
    this.presentsCollected = 0;
    this.kills = 0;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.camYaw = 0;
    this.camPitch = 0;
    this.targetCamYaw = 0;
    this.targetCamPitch = 0;
    this.camRoll = 0;
    this.velX = 0;
    this.velZ = 0;
    this.playerVelY = 0;
    this.isGrounded = true;
    this.walkBobTime = 0;
    this.viewmodelSwing = 0;
    this.vmFlare = 0;
    this.flyBlend = 0;
    this.attackCooldown = 0;
    this.rangedCooldown = 0;
    this.specialCooldown = 0;
    this.draggingCam = false;
    this.keys = {};

    if (this.playerGroup) this.scene.remove(this.playerGroup);

    this.playerGroup = this.createArticulatedHero(hero);
    this.playerGroup.position.set(0, 0, 14);
    this.playerGroup.visible = false;
    this.scene.add(this.playerGroup);

    this.buildFirstPersonViewmodel(hero);

    this.spawnPresents();
    this.spawnSockMonsters();
    this.spawnCitizens();
    this.emitHud();

    this.callbacks.onDialogue(
      hero === 'thoran' ? 'THORAN' : 'IRUMBU MAN',
      'Patrol Christmas City! Defeat 6 Sock Monsters and collect presents.'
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

  private getLookDir(): THREE.Vector3 {
    const cosP = Math.cos(this.camPitch);
    return new THREE.Vector3(
      -Math.sin(this.camYaw) * cosP,
      -Math.sin(this.camPitch),
      -Math.cos(this.camYaw) * cosP
    ).normalize();
  }

  private resolveBuildingCollisions(pos: THREE.Vector3, radius: number): void {
    for (const c of this.colliders) {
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
      }
    }
    pos.x = Math.max(-86, Math.min(86, pos.x));
    pos.z = Math.max(-86, Math.min(86, pos.z));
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
    if (this.bossDefeated && this.presentsCollected >= this.totalPresents) {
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
      // Check horizontal cylinder distance + full vertical sock body height so chest/head shots always register!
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
        // Crisp knockback push away from impact
        if (hDist > 0.01) {
          e.mesh.position.x += ((e.mesh.position.x - center.x) / hDist) * 0.78;
          e.mesh.position.z += ((e.mesh.position.z - center.z) / hDist) * 0.78;
        }
        if (e.hp <= 0) {
          e.dead = true;
          killedAny = true;
          chargeGain += 15;
          this.cameraShake = Math.max(this.cameraShake, 0.12);
          const burstPos = e.mesh.position.clone().add(new THREE.Vector3(0, 1.1, 0));
          this.spawnBurstParticles(burstPos, e.baseColor, 14);
          this.spawnImpactRing(new THREE.Vector3(burstPos.x, 0.25, burstPos.z), e.baseColor, 3.4);
          this.scene.remove(e.mesh);
          this.kills++;
          if (this.kills >= this.targetKills && !this.bossSpawned) {
            this.spawnWashingMachineBoss();
          }
        }
      }
    });

    if (this.bossObj) {
      const bhDist = Math.hypot(
        this.bossObj.mesh.position.x - center.x,
        this.bossObj.mesh.position.z - center.z
      );
      const bossInHeight = center.y >= this.bossObj.mesh.position.y - 1.5 && center.y <= this.bossObj.mesh.position.y + 6.5;
      if (bhDist < radius + 3.0 && bossInHeight) {
        hitAny = true;
        this.bossObj.hp -= dmg;
        this.bossObj.hitFlash = 0.14;
        this.bossObj.bodyMat.emissive.setHex(0x5ed9d7);
        this.bossObj.bodyMat.emissiveIntensity = 0.85;
        chargeGain += 14;
        audioFx.play('hit');
        if (this.bossObj.hp <= 0) {
          killedAny = true;
          this.cameraShake = Math.max(this.cameraShake, 0.34);
          const bp = this.bossObj.mesh.position.clone().add(new THREE.Vector3(0, 2.5, 0));
          this.spawnBurstParticles(bp, 0x5ed9d7, 24);
          this.spawnBurstParticles(bp, 0xfbbf24, 16);
          this.spawnImpactRing(new THREE.Vector3(bp.x, 0.35, bp.z), 0x7df5f4, 9.5);
          this.scene.remove(this.bossObj.mesh);
          this.bossObj = null;
          this.bossHazards.forEach((h) => {
            this.scene.remove(h.warningMesh);
            if (h.activeMesh) this.scene.remove(h.activeMesh);
          });
          this.bossHazards = [];
          this.bossDefeated = true;
          const won = this.checkVictoryCondition();
          if (!won) {
            const remaining = this.totalPresents - this.presentsCollected;
            this.callbacks.onDialogue(
              this.hero === 'thoran' ? 'THORAN' : 'IRUMBU MAN',
              `Giant Washing Machine defeated! Collect the remaining ${remaining} present${remaining === 1 ? '' : 's'} to finish!`
            );
          }
          this.emitHud();
        }
      }
    }

    if (hitAny) {
      this.callbacks.onHitConfirm?.(killedAny);
    }

    if (chargesSpecial && chargeGain > 0) {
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
      const strikePos = this.playerGroup.position.clone().add(new THREE.Vector3(0, 1.15, 0)).addScaledVector(dir, 2.6);
      this.spawnImpactRing(new THREE.Vector3(strikePos.x, 0.32, strikePos.z), 0x5ed9d7, 3.8);
      this.spawnImpactRing(new THREE.Vector3(strikePos.x, 0.36, strikePos.z), 0xffffff, 2.2);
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
      // Mjolnir Throw long-range attack using real loaded 3D GLB hammer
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
      // Dual Solar Salvo long-range attack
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
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 2.1, 30, 14),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pillar.position.set(strikePos.x, 15, strikePos.z);
    pillar.userData.fadeOut = true;
    pillar.userData.baseOpacity = 0.92;
    this.scene.add(pillar);
    this.vfxList.push({ mesh: pillar, life: 0.56, maxLife: 0.56 });
    this.spawnLightningBolt(new THREE.Vector3(strikePos.x, 0.2, strikePos.z), color);
    this.spawnLightningBolt(new THREE.Vector3(strikePos.x + 1.2, 0.2, strikePos.z - 0.8), 0xffffff);
    this.spawnImpactRing(new THREE.Vector3(strikePos.x, 0.18, strikePos.z), color, 9.2);
    this.spawnImpactRing(new THREE.Vector3(strikePos.x, 0.35, strikePos.z), 0xffffff, 6.8);
    this.spawnBurstParticles(new THREE.Vector3(strikePos.x, 1.8, strikePos.z), color, 24);
    this.damageEnemiesInRadius(strikePos, 8.2, this.getEffectiveDamage(120), false);
    this.emitHud();
  }

  private spawnBossRainAttack(): void {
    if (!this.playerGroup || !this.bossObj) return;
    this.bossObj.attackLabel = 'SOCK RAIN!';
    this.bossObj.labelTimer = 2.2;
    audioFx.play('boss_warn');

    const count = 5;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const dist = i === 0 ? 0.5 : 3.2 + Math.random() * 4.5;
      const tx = Math.max(-44, Math.min(44, this.playerGroup.position.x + Math.cos(ang) * dist));
      const tz = Math.max(-44, Math.min(44, this.playerGroup.position.z + Math.sin(ang) * dist));

      const warnRing = new THREE.Mesh(
        new THREE.CircleGeometry(2.6, 24),
        new THREE.MeshBasicMaterial({
          color: 0xff2244,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      warnRing.rotation.x = -Math.PI / 2;
      warnRing.position.set(tx, 0.12, tz);
      this.scene.add(warnRing);

      this.bossHazards.push({
        kind: 'rain',
        warningMesh: warnRing,
        activeMesh: null,
        pos: new THREE.Vector3(tx, 0, tz),
        dir: new THREE.Vector3(0, -1, 0),
        radius: 2.6,
        halfW: 2.6,
        halfD: 2.6,
        warnTimer: 1.15,
        activeTimer: 0.65,
        triggered: false,
        hitPlayer: false,
      });
    }
  }

  private spawnBossShockWall(): void {
    if (!this.playerGroup || !this.bossObj) return;
    this.bossObj.attackLabel = 'SHOCK WALL!';
    this.bossObj.labelTimer = 2.4;
    audioFx.play('boss_warn');

    const origin = this.bossObj.mesh.position.clone();
    origin.y = 0;
    const dir = this.playerGroup.position.clone().sub(origin).setY(0).normalize();
    const angle = Math.atan2(dir.x, dir.z);

    // Glowing red rectangular ground lane telegraph
    const warnLane = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 24),
      new THREE.MeshBasicMaterial({
        color: 0xff1e42,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    warnLane.rotation.x = -Math.PI / 2;
    warnLane.rotation.z = -angle;
    warnLane.position.set(origin.x + dir.x * 13, 0.11, origin.z + dir.z * 13);
    this.scene.add(warnLane);

    this.bossHazards.push({
      kind: 'wall',
      warningMesh: warnLane,
      activeMesh: null,
      pos: origin.clone().addScaledVector(dir, 2.2),
      dir,
      radius: 0,
      halfW: 7.0,
      halfD: 1.2,
      warnTimer: 1.25,
      activeTimer: 1.5,
      triggered: false,
      hitPlayer: false,
    });
  }

  private spawnBossBarrage(): void {
    if (!this.playerGroup || !this.bossObj) return;
    this.bossObj.attackLabel = 'SPIN BARRAGE!';
    this.bossObj.labelTimer = 1.6;
    audioFx.play('boss_warn');

    const origin = this.bossObj.mesh.position.clone().add(new THREE.Vector3(0, 2.6, 0));
    const baseAim = this.playerGroup.position
      .clone()
      .add(new THREE.Vector3(0, 1.3, 0))
      .sub(origin)
      .normalize();

    [-0.36, -0.18, 0, 0.18, 0.36].forEach((spread) => {
      const aim = baseAim.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
      const projMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      projMesh.position.copy(origin).addScaledVector(aim, 2.2);
      this.scene.add(projMesh);
      this.projectiles.push({
        mesh: projMesh,
        vel: aim.multiplyScalar(18),
        dmg: 12,
        life: 3.0,
        fromPlayer: false,
      });
    });
  }

  private isNearPresent(): boolean {
    if (!this.playerGroup) return false;
    return this.presents.some(
      (p) =>
        !p.collected &&
        Math.hypot(this.playerGroup!.position.x - p.x, this.playerGroup!.position.z - p.z) < 3.4
    );
  }

  private tryCollectPresent(): void {
    if (!this.playerGroup) return;
    let collectedAny = false;
    this.presents.forEach((p) => {
      if (
        !p.collected &&
        Math.hypot(this.playerGroup!.position.x - p.x, this.playerGroup!.position.z - p.z) < 3.4
      ) {
        p.collected = true;
        collectedAny = true;
        this.spawnBurstParticles(p.mesh.position.clone(), 0xfbbf24, 8);
        this.scene.remove(p.mesh);
        this.presentsCollected++;
        this.hp = Math.min(this.maxHp, this.hp + 15);
        this.energy = Math.min(100, this.energy + 25);
        audioFx.play('collect');
      }
    });
    if (collectedAny) {
      if (this.presentsCollected >= this.totalPresents) {
        const won = this.checkVictoryCondition();
        if (!won) {
          this.callbacks.onDialogue(
            this.hero === 'thoran' ? 'THORAN' : 'IRUMBU MAN',
            this.bossSpawned
              ? 'All presents recovered! Now defeat the Giant Washing Machine!'
              : 'All presents recovered! Defeat 6 Sock Monsters to summon the boss!'
          );
        }
      }
      this.emitHud();
    }
  }

  private emitHud(force = false): void {
    const remainingPresents = Math.max(0, this.totalPresents - this.presentsCollected);
    const bossHpVal = this.bossObj ? Math.max(0, this.bossObj.hp) : 0;
    const bossSpawned = this.bossSpawned && Boolean(this.bossObj);
    const nearPresent = this.isNearPresent();
    const dashPct = Math.round(Math.max(0, Math.min(1, 1 - this.dashCooldown / this.dashMaxCooldown)) * 50);
    const hudKey = `${Math.round(this.hp)}|${Math.round(this.energy)}|${Math.round(this.stamina)}|${this.isSprinting ? 1 : 0}|${this.dashTimer > 0 ? 1 : 0}|${dashPct}|${Math.round(this.flightFuel)}|${Math.round(this.reserveFlightBattery)}|${Math.ceil(this.weakenedTimer)}|${this.flying ? 1 : 0}|${this.gentleDescent ? 1 : 0}|${this.presentsCollected}|${this.kills}|${bossSpawned ? 1 : 0}|${this.bossDefeated ? 1 : 0}|${Math.round(bossHpVal)}|${nearPresent ? 1 : 0}`;
    if (!force && hudKey === this.lastHudKey) return;
    this.lastHudKey = hudKey;

    let objective = 'Defeat 6 Sock Monsters & the Washing Machine Boss.';
    if (this.bossDefeated) {
      objective =
        remainingPresents > 0
          ? `Boss defeated! Collect remaining ${remainingPresents} present${remainingPresents === 1 ? '' : 's'}!`
          : 'Christmas City Saved!';
    } else if (this.bossSpawned && this.bossObj) {
      objective = 'FINAL BOSS: Defeat the Giant Washing Machine!';
    } else if (remainingPresents === 0) {
      objective = 'Defeat 6 Sock Monsters to summon the Washing Machine Boss!';
    }

    this.callbacks.onHudUpdate({
      level: 2,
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
      presentsCollected: this.presentsCollected,
      totalPresents: this.totalPresents,
      kills: this.kills,
      targetKills: this.targetKills,
      bossSpawned,
      bossDefeated: this.bossDefeated,
      bossHp: bossHpVal,
      bossMaxHp: this.bossObj ? this.bossObj.maxHp : 300,
      bossAttackLabel: this.bossObj && this.bossObj.labelTimer > 0 ? this.bossObj.attackLabel : 'BOSS',
      nearPresent,
      objective,
    });
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer?.setSize(window.innerWidth, window.innerHeight);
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
        // Manually stopping flight activates a smooth, safe gentle descent
        this.flying = false;
        this.uncontrolledFall = false;
        if (this.playerGroup && this.playerGroup.position.y > 0.4) {
          this.gentleDescent = true;
          this.playerVelY = Math.max(this.playerVelY, -2.5);
        }
      } else if (this.flightFuel >= 15) {
        this.flying = true;
        this.gentleDescent = false;
        this.uncontrolledFall = false;
        this.fallPeakY = 0;
        audioFx.play('flight_start');
        if (this.hero === 'thoran' && this.playerGroup && this.playerGroup.position.y < 1.2) {
          this.playerVelY = 0;
          this.playerGroup.position.y = Math.max(this.playerGroup.position.y, 1.5);
          this.isGrounded = false;
          this.spawnImpactRing(
            new THREE.Vector3(this.playerGroup.position.x, 0.2, this.playerGroup.position.z),
            0x7df5f4,
            3.2
          );
        }
      }
      this.emitHud();
    } else if (e.code === 'KeyQ') {
      this.specialAttack();
    } else if (e.code === 'KeyE') {
      this.tryCollectPresent();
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
    // Skip heavy city simulation & re-rendering while paused so the Pause overlay stays silky smooth
    if (this.mode === 'paused') {
      this.scheduleNextFrame();
      return;
    }
    this.elapsedTime += dt;
    if (this.auroraUniforms) {
      this.auroraUniforms.uTime.value = this.elapsedTime;
    }

    // Gentle drifting snowfall
    const snowArr = this.snowPoints.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < snowArr.length; i += 3) {
      snowArr[i + 1] -= 3.0 * dt;
      snowArr[i] += Math.sin(this.elapsedTime * 0.6 + i) * 0.28 * dt;
      if (snowArr[i + 1] < 0) snowArr[i + 1] = 36;
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;

    // Festive swirling Christmas "Santa Flakes"
    const flakeArr = this.santaFlakesPoints.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < flakeArr.length; i += 3) {
      flakeArr[i + 1] -= 1.85 * dt;
      flakeArr[i] += Math.sin(this.elapsedTime * 0.9 + i * 0.35) * 0.85 * dt;
      flakeArr[i + 2] += Math.cos(this.elapsedTime * 0.7 + i * 0.25) * 0.65 * dt;
      if (flakeArr[i + 1] < 0.2) flakeArr[i + 1] = 32;
    }
    this.santaFlakesPoints.geometry.attributes.position.needsUpdate = true;

    // Soft warm holiday sparkles drifting upward
    const sparkArr = this.goldSparkPoints.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < sparkArr.length; i += 3) {
      sparkArr[i + 1] += 0.55 * dt;
      sparkArr[i] += Math.sin(this.elapsedTime * 1.1 + i) * 0.3 * dt;
      if (sparkArr[i + 1] > 14.5) sparkArr[i + 1] = 0.5;
    }
    this.goldSparkPoints.geometry.attributes.position.needsUpdate = true;

    // Cozy drifting chimney smoke puffs from the side houses (throttled for zero GC stutter)
    this.smokeAccum += dt;
    if (this.smokeAccum >= 1.1 && this.chimneyTops.length > 0 && this.vfxList.length < 28) {
      this.smokeAccum = 0;
      const top = this.chimneyTops[Math.floor(Math.random() * this.chimneyTops.length)];
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.4 + Math.random() * 0.25, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.34 })
      );
      puff.position.copy(top);
      puff.userData.vel = new THREE.Vector3(0.4 + Math.random() * 0.5, 1.5, (Math.random() - 0.5) * 0.4);
      puff.userData.noGravity = true;
      this.scene.add(puff);
      this.vfxList.push({ mesh: puff, life: 2.2, maxLife: 2.2, scaleGrow: 1.4 });
    }

    // Tree star rotation & soft fairy-light twinkle
    if (this.treeStar) this.treeStar.rotation.y += dt * 0.85;
    if (this.twinkleLights.length > 0) {
      for (let i = 0; i < this.twinkleLights.length; i += 2) {
        const pulse = 0.68 + Math.sin(this.elapsedTime * 3.0 + i * 0.9) * 0.32;
        const entry = this.twinkleLights[i];
        entry.mat.color.copy(entry.base).multiplyScalar(pulse);
      }
    }

    // Bobbing presents
    this.presents.forEach((p, i) => {
      if (!p.collected) {
        p.mesh.rotation.y += dt * 1.1;
        p.mesh.position.y = p.baseY + Math.sin(this.elapsedTime * 2.2 + i) * 0.14;
      }
    });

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

      // Extra smooth damped camera turning
      const lookSmooth = 1 - Math.exp(-11.5 * dt);
      this.camYaw += (this.targetCamYaw - this.camYaw) * lookSmooth;
      this.camPitch += (this.targetCamPitch - this.camPitch) * lookSmooth;

      // Movement input vector
      const fwd = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
      const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      const move = new THREE.Vector3();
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

      // Sprint stamina system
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

      // Flight fuel system (+ Irimbu Man reserve battery!)
      if (this.flying) {
        this.flightFuel = Math.max(0, this.flightFuel - 17 * dt);
        if (this.flightFuel <= 0) {
          if (this.hero === 'agni' && this.reserveFlightBattery >= 100) {
            // Irimbu Man's second flight battery refills 50%, weakening attacks for 60s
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
            // Flight meter empty — uncontrolled fall!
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

      // Smooth accelerated velocity + crisp burst Dash override
      if (this.dashTimer > 0) {
        const dashSpeed = this.flying ? 32 : 30;
        this.velX = this.dashDir.x * dashSpeed;
        this.velZ = this.dashDir.z * dashSpeed;
      } else {
        const targetSpeed = this.flying ? 16.5 : this.isSprinting ? 17.8 : 10.5;
        const targetVelX = isMoving ? move.x * targetSpeed : 0;
        const targetVelZ = isMoving ? move.z * targetSpeed : 0;
        const accelRate = this.flying ? 4.8 : isMoving ? 8.2 : 7.0;
        const vBlend = 1 - Math.exp(-accelRate * dt);
        this.velX += (targetVelX - this.velX) * vBlend;
        this.velZ += (targetVelZ - this.velZ) * vBlend;
      }

      this.playerGroup.position.x += this.velX * dt;
      this.playerGroup.position.z += this.velZ * dt;
      const horizSpeed = Math.hypot(this.velX, this.velZ);
      if (horizSpeed > 0.5) {
        this.walkBobTime += dt * (this.isSprinting ? 13.5 : 9.5);
      }
      this.playerGroup.rotation.y = this.camYaw + Math.PI;

      // Vertical flight vs gentle glide descent vs gravity fall damage
      if (this.flying) {
        let vy = 0;
        if (this.keys['Space']) vy += 11;
        if (this.keys['ControlLeft'] || this.keys['ControlRight']) vy -= 11;
        if (vy === 0) {
          vy = Math.sin(this.elapsedTime * 3.0) * 0.65;
        }
        this.playerGroup.position.y = Math.max(
          0.6,
          Math.min(26, this.playerGroup.position.y + vy * dt)
        );
        this.fallPeakY = this.playerGroup.position.y;
      } else if (this.gentleDescent) {
        // Controlled soft landing — zero fall damage!
        this.playerVelY += (-3.8 - this.playerVelY) * (1 - Math.exp(-6 * dt));
        this.playerGroup.position.y += this.playerVelY * dt;
        if (this.playerGroup.position.y <= 0) {
          this.playerGroup.position.y = 0;
          this.playerVelY = 0;
          this.isGrounded = true;
          this.gentleDescent = false;
          this.uncontrolledFall = false;
          this.fallPeakY = 0;
        }
      } else {
        this.fallPeakY = Math.max(this.fallPeakY, this.playerGroup.position.y);
        this.playerVelY -= 25 * dt;
        this.playerGroup.position.y += this.playerVelY * dt;
        if (this.playerGroup.position.y <= 0) {
          const hitHeight = this.fallPeakY;
          const impactSpeed = Math.abs(this.playerVelY);
          const shouldTakeFallDamage =
            hitHeight > 4.2 && (this.uncontrolledFall || impactSpeed > 15.5);

          this.playerGroup.position.y = 0;
          this.playerVelY = 0;
          this.isGrounded = true;

          if (shouldTakeFallDamage) {
            const rawFallDmg = Math.max(8, (hitHeight - 3.8) * 3.4);
            const finalDmg =
              this.hero === 'agni'
                ? Math.min(30, Math.round(rawFallDmg * 0.45)) // Armored suit reduces fall damage!
                : Math.min(68, Math.round(rawFallDmg));
            audioFx.play('fall_impact');
            this.cameraShake = Math.max(this.cameraShake, 0.28);
            this.spawnImpactRing(
              new THREE.Vector3(this.playerGroup.position.x, 0.14, this.playerGroup.position.z),
              0xe2e8f0,
              4.2
            );
            this.spawnBurstParticles(
              new THREE.Vector3(this.playerGroup.position.x, 0.4, this.playerGroup.position.z),
              0xe2e8f0,
              10
            );
            this.damagePlayer(finalDmg);
            this.callbacks.onDialogue(
              this.hero === 'thoran' ? 'THORAN' : 'IRUMBU MAN',
              this.hero === 'agni'
                ? `Armor suit absorbed the drop! (-${finalDmg} HP from ${Math.round(hitHeight)}m)`
                : `Hard landing from ${Math.round(hitHeight)}m! (-${finalDmg} HP)`
            );
          }

          this.uncontrolledFall = false;
          this.gentleDescent = false;
          this.fallPeakY = 0;
        }
      }
      this.resolveBuildingCollisions(this.playerGroup.position, 0.75);

      // Realistic knit sock monster squash-and-stretch hop, patrol, chase & snarl attack
      this.enemies.forEach((e) => {
        if (e.dead) return;
        e.hopPhase += dt * 5.6;
        const hop = Math.abs(Math.sin(e.hopPhase));
        e.bodyRoot.position.y = hop * 0.34;
        const squash = 1.0 + (hop < 0.16 ? 0.11 : -0.04 * hop);
        e.bodyRoot.scale.set(1.48 * squash, 1.48 * (2.0 - squash), 1.48 * squash);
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
        if (d < 16) {
          const dir = this.playerGroup!.position.clone().sub(e.mesh.position).setY(0).normalize();
          if (d > 1.8) {
            e.mesh.position.addScaledVector(dir, 5.2 * dt);
            e.mesh.lookAt(
              this.playerGroup!.position.x,
              e.mesh.position.y,
              this.playerGroup!.position.z
            );
          } else {
            e.attackCd -= dt;
            if (e.attackCd <= 0) {
              e.attackCd = 1.2;
              e.snarlTime = 1.0;
              this.damagePlayer(8);
            }
          }
        } else {
          e.patrolAngle += dt * 0.8;
          const nextX = e.homeX + Math.cos(e.patrolAngle) * 2.5;
          const nextZ = e.homeZ + Math.sin(e.patrolAngle) * 2.5;
          e.mesh.lookAt(nextX, e.mesh.position.y, nextZ);
          e.mesh.position.x = nextX;
          e.mesh.position.z = nextZ;
        }
      });

      // Winter citizens strolling around & reacting fearfully to the boss
      this.citizens.forEach((c) => {
        if (this.bossDefeated) {
          c.state = 'happy';
          c.alertSprite.visible = false;
          c.animPhase += dt * 9.5;
          c.bodyGroup.rotation.x = 0;
          c.mesh.position.y = Math.abs(Math.sin(c.animPhase)) * 0.35;
          c.armL.rotation.x = -2.7 + Math.sin(c.animPhase) * 0.35;
          c.armR.rotation.x = -2.7 - Math.sin(c.animPhase) * 0.35;
          c.legL.rotation.x = 0;
          c.legR.rotation.x = 0;
          return;
        }

        // Check if the Giant Washing Machine boss is visible or dangerously close
        let threatPos: THREE.Vector3 | null = null;
        let threatDist = Infinity;
        let isBossThreat = false;

        if (this.bossObj) {
          const dBoss = c.mesh.position.distanceTo(this.bossObj.mesh.position);
          if (dBoss < 28) {
            threatPos = this.bossObj.mesh.position;
            threatDist = dBoss;
            isBossThreat = true;
          }
        }
        if (!threatPos) {
          for (const e of this.enemies) {
            if (e.dead) continue;
            const de = c.mesh.position.distanceTo(e.mesh.position);
            if (de < 7.5 && de < threatDist) {
              threatPos = e.mesh.position;
              threatDist = de;
            }
          }
        }

        if (threatPos) {
          const wasScared = c.state === 'scared';
          c.state = 'scared';
          c.scaredTimer = isBossThreat ? 2.8 : 1.0;
          c.alertSprite.visible = true;
          c.alertSprite.position.y = 2.7 + Math.abs(Math.sin(this.elapsedTime * 11)) * 0.2;

          // Instant startle recoil / fall back when first spotting the washing machine!
          if (!wasScared && isBossThreat) {
            c.fallBackTimer = 0.42;
          }

          const away = c.mesh.position.clone().sub(threatPos).setY(0).normalize();
          if (away.lengthSq() < 0.001) away.set(1, 0, 0);

          if (c.fallBackTimer > 0) {
            c.fallBackTimer -= dt;
            // Face the threat while recoiling backward in shock
            c.mesh.lookAt(threatPos.x, 0, threatPos.z);
            c.mesh.position.addScaledVector(away, 5.8 * dt);
            c.bodyGroup.rotation.x = -0.34;
            c.armL.rotation.x = -2.2;
            c.armR.rotation.x = -2.2;
          } else {
            // Sprint frantically away from the boss/threat!
            const sprintSpeed = isBossThreat ? (threatDist < 12 ? 9.6 : 7.4) : 4.8;
            c.mesh.position.addScaledVector(away, sprintSpeed * dt);
            c.mesh.lookAt(
              c.mesh.position.x + away.x * 4,
              0,
              c.mesh.position.z + away.z * 4
            );
            c.animPhase += dt * 15;
            c.bodyGroup.rotation.x = 0.16;
            c.mesh.position.y = Math.abs(Math.sin(c.animPhase)) * 0.16;
            c.armL.rotation.x = -1.9 + Math.sin(c.animPhase * 1.4) * 0.65;
            c.armR.rotation.x = -1.9 - Math.sin(c.animPhase * 1.4) * 0.65;
            c.legL.rotation.x = Math.sin(c.animPhase) * 0.85;
            c.legR.rotation.x = -Math.sin(c.animPhase) * 0.85;
          }
          this.resolveBuildingCollisions(c.mesh.position, 0.55);
          // Clamp citizens inside the snowy town
          c.mesh.position.x = Math.max(-52, Math.min(52, c.mesh.position.x));
          c.mesh.position.z = Math.max(-52, Math.min(52, c.mesh.position.z));
        } else if (c.scaredTimer > 0) {
          c.scaredTimer -= dt;
          c.alertSprite.visible = c.scaredTimer > 0.4;
          c.animPhase += dt * 8;
          c.bodyGroup.rotation.x = 0;
          c.armL.rotation.x = -1.1 + Math.sin(c.animPhase) * 0.4;
          c.armR.rotation.x = -1.1 - Math.sin(c.animPhase) * 0.4;
        } else {
          // Calm normal neighborhood strolling
          c.state = 'walk';
          c.alertSprite.visible = false;
          c.bodyGroup.rotation.x = 0;
          const dx = c.targetX - c.mesh.position.x;
          const dz = c.targetZ - c.mesh.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.7) {
            c.targetX = Math.max(-44, Math.min(44, c.homeX + (Math.random() - 0.5) * 14));
            c.targetZ = Math.max(-44, Math.min(44, c.homeZ + (Math.random() - 0.5) * 14));
          } else {
            const step = Math.min(dist, c.walkSpeed * dt);
            c.mesh.position.x += (dx / dist) * step;
            c.mesh.position.z += (dz / dist) * step;
            c.mesh.lookAt(c.targetX, 0, c.targetZ);
          }
          c.animPhase += dt * (c.isKid ? 8.8 : 5.8);
          c.mesh.position.y = Math.abs(Math.sin(c.animPhase)) * (c.isKid ? 0.14 : 0.06);
          c.armL.rotation.x = Math.sin(c.animPhase) * (c.isKid ? 0.65 : 0.42);
          c.armR.rotation.x = -Math.sin(c.animPhase) * (c.isKid ? 0.65 : 0.42);
          c.legL.rotation.x = -Math.sin(c.animPhase) * (c.isKid ? 0.62 : 0.45);
          c.legR.rotation.x = Math.sin(c.animPhase) * (c.isKid ? 0.62 : 0.45);
          this.resolveBuildingCollisions(c.mesh.position, c.isKid ? 0.4 : 0.55);
        }
      });

      // Animate indoor shopkeepers waving & grocery shoppers rolling shopping carts
      this.shopAnimators.forEach((sa) => {
        sa.phase += dt * (sa.kind === 'cart' ? 1.15 : 2.6);
        if (sa.kind === 'keeper') {
          sa.actor.position.y = 0.2 + Math.abs(Math.sin(sa.phase)) * 0.05;
          if (sa.armWave) {
            sa.armWave.rotation.z = -2.4 + Math.sin(sa.phase * 1.4) * 0.32;
          }
        } else {
          const offset = Math.sin(sa.phase) * sa.range;
          const dir = Math.cos(sa.phase) >= 0 ? 1 : -1;
          sa.actor.position.x = sa.baseX + offset;
          sa.actor.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
      });

      // Animate playful dogs & cats trotting near their families and wagging tails!
      this.petEntities.forEach((pet) => {
        pet.phase += dt * (pet.kind === 'dog' ? 11.5 : 6.2);
        pet.tail.rotation.y = Math.sin(pet.phase * (pet.kind === 'dog' ? 1.6 : 0.7)) * 0.65;
        if (this.bossDefeated) {
          pet.mesh.position.y = Math.abs(Math.sin(pet.phase)) * 0.25;
          return;
        }
        const dx = pet.targetX - pet.mesh.position.x;
        const dz = pet.targetZ - pet.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.35) {
          pet.targetX = pet.homeX + (Math.random() - 0.5) * 4.5;
          pet.targetZ = pet.homeZ + (Math.random() - 0.5) * 4.5;
        } else {
          const step = Math.min(dist, pet.speed * dt);
          pet.mesh.position.x += (dx / dist) * step;
          pet.mesh.position.z += (dz / dist) * step;
          pet.mesh.lookAt(pet.targetX, 0, pet.targetZ);
          pet.legs.forEach((lg, idx) => {
            lg.rotation.x = Math.sin(pet.phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.5;
          });
        }
      });

      // Continuously move the Holiday Express Train along the east track with Station 1 stop!
      if (this.trainGroup) {
        let trainSpeed = 14.5;
        if (this.trainPauseTimer > 0) {
          this.trainPauseTimer -= dt;
          trainSpeed = 0;
        } else if (Math.abs(this.trainZ - 11.5) < 16) {
          // Smooth realistic slowdown arriving into Station 1 / Platform 1
          const near = Math.abs(this.trainZ - 11.5) / 16;
          trainSpeed = Math.max(2.4, 14.5 * near);
          if (Math.abs(this.trainZ - 11.5) < 0.35 && this.trainZ < 11.8) {
            this.trainPauseTimer = 2.6;
            this.trainZ = 12.0; // advance past trigger so it departs cleanly
          }
        }
        this.trainZ += trainSpeed * dt;
        if (this.trainZ > 152) this.trainZ = -128;
        this.trainGroup.position.z = this.trainZ;

        // Spin brass wheels proportional to speed
        if (trainSpeed > 0.1) {
          const wSpin = trainSpeed * dt * 1.9;
          this.trainWheels.forEach((w) => {
            w.rotation.x += wSpin;
          });
        }

        // Puff cozy white steam plumes rising from the locomotive smokestack
        this.trainSmokeAccum += dt;
        if (this.trainSmokeAccum > 0.24) {
          this.trainSmokeAccum = 0;
          const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.32 + Math.random() * 0.22, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.42 })
          );
          puff.position.set(50.5 + (Math.random() - 0.5) * 0.25, 4.5, this.trainZ + 2.8);
          puff.userData.vel = new THREE.Vector3(
            (Math.random() - 0.5) * 0.4,
            1.9 + Math.random() * 0.8,
            -trainSpeed * 0.18
          );
          puff.userData.noGravity = true;
          this.scene.add(puff);
          this.vfxList.push({
            mesh: puff,
            life: 2.1,
            maxLife: 2.1,
            scaleGrow: 1.5,
          });
        }
      }

      // Spin Velvet Salon barber pole & alternate railroad crossing warning lamps!
      this.barberPoles.forEach((bp) => {
        bp.rotation.y += dt * 3.2;
      });
      this.crossingLights.forEach((cl) => {
        const on = Math.sin(this.elapsedTime * 6.5 + cl.phase) > 0;
        cl.mat.color.setHex(on ? 0xff2222 : 0x3b0808);
      });

      // Giant Washing Machine Boss animation, bubbles & telegraphed attack cycle
      if (this.bossObj) {
        this.bossObj.drumGroup.rotation.z += dt * 7.2;
        this.bossObj.dialA.rotation.z += dt * 3.0;
        this.bossObj.dialB.rotation.z -= dt * 4.2;
        this.bossObj.armL.rotation.x = Math.sin(this.elapsedTime * 3.4) * 0.35;
        this.bossObj.armR.rotation.x = -Math.sin(this.elapsedTime * 3.4) * 0.35;
        const sirenFlash = Math.sin(this.elapsedTime * 10) > 0;
        (this.bossObj.sirenL.material as THREE.MeshBasicMaterial).color.setHex(
          sirenFlash ? 0xf43f5e : 0x5ed9d7
        );
        (this.bossObj.sirenR.material as THREE.MeshBasicMaterial).color.setHex(
          sirenFlash ? 0x5ed9d7 : 0xf43f5e
        );
        this.bossObj.mesh.position.y = Math.abs(Math.sin(this.elapsedTime * 4.2)) * 0.16;
        this.bossObj.labelTimer = Math.max(0, this.bossObj.labelTimer - dt);

        this.bossObj.bubbleAccum += dt;
        if (this.bossObj.bubbleAccum > 0.24) {
          this.bossObj.bubbleAccum = 0;
          const bubble = new THREE.Mesh(
            new THREE.SphereGeometry(0.16 + Math.random() * 0.14, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xccf4f4, transparent: true, opacity: 0.72 })
          );
          bubble.position
            .copy(this.bossObj.mesh.position)
            .add(new THREE.Vector3((Math.random() - 0.5) * 2.2, 3.0, (Math.random() - 0.5) * 2.0));
          bubble.userData.vel = new THREE.Vector3(
            (Math.random() - 0.5) * 1.4,
            3.2 + Math.random() * 1.5,
            (Math.random() - 0.5) * 1.4
          );
          bubble.userData.noGravity = true;
          this.scene.add(bubble);
          this.vfxList.push({ mesh: bubble, life: 1.2, maxLife: 1.2 });
        }

        if (this.bossObj.hitFlash > 0) {
          this.bossObj.hitFlash -= dt;
          if (this.bossObj.hitFlash <= 0) {
            this.bossObj.bodyMat.emissive.setHex(0x162438);
            this.bossObj.bodyMat.emissiveIntensity = 0.22;
          }
        }
        const toPlayer = this.playerGroup.position.clone().sub(this.bossObj.mesh.position).setY(0);
        const dist = toPlayer.length();
        this.bossObj.mesh.lookAt(this.playerGroup.position.x, 0, this.playerGroup.position.z);
        if (dist > 11.5) {
          this.bossObj.mesh.position.addScaledVector(toPlayer.normalize(), 2.6 * dt);
        }

        this.bossObj.attackCd -= dt;
        if (this.bossObj.attackCd <= 0) {
          const pattern = this.bossObj.patternIndex % 3;
          this.bossObj.patternIndex++;
          if (pattern === 0) {
            this.spawnBossRainAttack();
            this.bossObj.attackCd = 3.2;
          } else if (pattern === 1) {
            this.spawnBossShockWall();
            this.bossObj.attackCd = 3.4;
          } else {
            this.spawnBossBarrage();
            this.bossObj.attackCd = 2.6;
          }
        }
      }

      // Boss Telegraphed Hazards (Raining Socks & Shock Wall)
      for (let i = this.bossHazards.length - 1; i >= 0; i--) {
        const h = this.bossHazards[i];
        if (!h.triggered) {
          h.warnTimer -= dt;
          const warnMat = h.warningMesh.material as THREE.MeshBasicMaterial;
          warnMat.opacity = 0.25 + Math.abs(Math.sin(this.elapsedTime * 14)) * 0.45;

          if (h.warnTimer <= 0) {
            h.triggered = true;
            if (h.kind === 'rain') {
              // Giant falling sock slams down onto target circle
              const sockGroup = new THREE.Group();
              const sockBody = new THREE.Mesh(
                new THREE.CapsuleGeometry(0.6, 1.5, 6, 10),
                new THREE.MeshStandardMaterial({
                  map: this.sockTexRed,
                  emissive: 0xf43f5e,
                  emissiveIntensity: 0.35,
                  roughness: 0.7,
                })
              );
              sockGroup.add(sockBody);
              sockGroup.position.set(h.pos.x, 18, h.pos.z);
              this.scene.add(sockGroup);
              h.activeMesh = sockGroup;
            } else {
              // Towering electrified Shock Wall surges forward
              this.scene.remove(h.warningMesh);
              audioFx.play('wall_boom');
              const wallGroup = new THREE.Group();
              const wallBody = new THREE.Mesh(
                new THREE.BoxGeometry(14, 3.6, 1.2),
                new THREE.MeshBasicMaterial({
                  color: 0xff2244,
                  transparent: true,
                  opacity: 0.78,
                })
              );
              wallBody.position.y = 1.8;
              const wallRim = new THREE.Mesh(
                new THREE.BoxGeometry(14.1, 0.28, 1.35),
                new THREE.MeshBasicMaterial({ color: 0x7df5f4 })
              );
              wallRim.position.y = 3.55;
              wallGroup.add(wallBody, wallRim);
              wallGroup.position.copy(h.pos);
              wallGroup.rotation.y = Math.atan2(h.dir.x, h.dir.z);
              this.scene.add(wallGroup);
              h.activeMesh = wallGroup;
            }
          }
        } else {
          h.activeTimer -= dt;
          if (h.kind === 'rain' && h.activeMesh) {
            h.activeMesh.position.y = Math.max(1.0, h.activeMesh.position.y - 36 * dt);
            h.activeMesh.rotation.z += dt * 6;
            if (h.activeMesh.position.y <= 1.1 && !h.hitPlayer) {
              h.hitPlayer = true;
              audioFx.play('wall_boom');
              this.spawnImpactRing(new THREE.Vector3(h.pos.x, 0.16, h.pos.z), 0xf43f5e, 3.2);
              const pDist = Math.hypot(
                this.playerGroup.position.x - h.pos.x,
                this.playerGroup.position.z - h.pos.z
              );
              if (pDist < h.radius && this.playerGroup.position.y < 3.0) {
                this.damagePlayer(18);
              }
            }
          } else if (h.kind === 'wall' && h.activeMesh) {
            h.pos.addScaledVector(h.dir, 17 * dt);
            h.activeMesh.position.copy(h.pos);
            if (!h.hitPlayer) {
              const rel = this.playerGroup.position.clone().sub(h.pos);
              const fwdDist = Math.abs(rel.x * h.dir.x + rel.z * h.dir.z);
              const rightVec = new THREE.Vector3(-h.dir.z, 0, h.dir.x);
              const sideDist = Math.abs(rel.x * rightVec.x + rel.z * rightVec.z);
              if (fwdDist < h.halfD + 0.5 && sideDist < h.halfW && this.playerGroup.position.y < 3.4) {
                h.hitPlayer = true;
                this.damagePlayer(22);
              }
            }
          }

          if (h.activeTimer <= 0) {
            if (h.kind === 'rain') this.scene.remove(h.warningMesh);
            if (h.activeMesh) this.scene.remove(h.activeMesh);
            this.bossHazards.splice(i, 1);
          }
        }
      }

      // Projectiles update with swept midpoint + endpoint checks so fast repulsors & Mjolnir never tunnel!
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        const prevPos = pr.mesh.position.clone();
        pr.mesh.position.addScaledVector(pr.vel, dt);
        const midPos = prevPos.clone().lerp(pr.mesh.position, 0.5);
        if (pr.fromPlayer && this.hero === 'thoran') {
          pr.mesh.rotation.x += dt * 10;
          pr.mesh.rotation.y += dt * 12;
        }
        pr.life -= dt;
        if (pr.fromPlayer) {
          const hit =
            this.damageEnemiesInRadius(midPos, 2.35, pr.dmg, true) ||
            this.damageEnemiesInRadius(pr.mesh.position, 2.35, pr.dmg, true);
          if (hit) {
            const fxCol = this.hero === 'thoran' ? 0x7df5f4 : 0xfbbf24;
            this.spawnBurstParticles(pr.mesh.position.clone(), fxCol, 6);
            this.spawnImpactRing(new THREE.Vector3(pr.mesh.position.x, 0.35, pr.mesh.position.z), fxCol, 2.0);
            pr.life = 0;
          }
        } else if (
          pr.mesh.position.distanceTo(
            this.playerGroup.position.clone().add(new THREE.Vector3(0, 1.2, 0))
          ) < 1.3
        ) {
          this.damagePlayer(pr.dmg);
          pr.life = 0;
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

      // VFX update & proper GPU disposal so gameplay never slows down over time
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

      // Smooth First-person camera with FOV boost (only rebuild projection matrix when FOV changes!)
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
      const lookDir = this.getLookDir();
      this.camera.lookAt(
        this.camera.position.x + lookDir.x * 20,
        this.camera.position.y + lookDir.y * 20,
        this.camera.position.z + lookDir.z * 20
      );
      this.camera.rotateZ(this.camRoll);

      // Animated high-detail hand & weapon viewmodel (+ Thoran Mjolnir Flight pose!)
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
          // Outstretched forward Mjolnir flight pose pulling the hero through the sky
          const tx = 0.36 + bobX - this.flyBlend * 0.16;
          const ty = -0.3 + breathe + Math.abs(bobY) * 0.4 - swingCurve * 0.055 + this.flyBlend * 0.1;
          const tz = -0.56 - swingCurve * 0.14 - this.flyBlend * 0.16;
          this.viewmodelGroup.position.set(tx, ty, tz);
          this.viewmodelGroup.rotation.set(
            -swingCurve * 0.92 - this.flyBlend * 0.95,
            swingCurve * 0.14,
            swingCurve * 0.11 + this.flyBlend * 0.12
          );
        } else {
          // Irumbu Man sculpted repulsor gauntlet flight tilt + recoil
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
        this.vmLight.intensity =
          2.4 + this.vmFlare * 3.8 + this.flyBlend * 2.2 + Math.sin(this.elapsedTime * 5) * 0.3;
      }

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.12) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
    }

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    if (this.mjolnirVmModel) {
      disposeClonedMjolnirMaterials(this.mjolnirVmModel);
      this.mjolnirVmModel = null;
    }
    if (this.mjolnirProjTemplate) {
      disposeClonedMjolnirMaterials(this.mjolnirProjTemplate);
      this.mjolnirProjTemplate = null;
    }
    this.disposableTextures.forEach((tex) => tex.dispose());
    this.envRT?.dispose();
    this.envRT = null;
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
