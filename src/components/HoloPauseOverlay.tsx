import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { HOLO_HEROES, HOLO_HERO_LIST } from '../data/holoHeroes';
import type { GameOverlayState, HeroId, HudSnapshot } from '../data/storyData';
import { cloneMjolnir, disposeClonedMjolnirMaterials } from '../game/loadMjolnir';
import {
  cloneIronMan,
  createStudioSoftboxEnv,
  disposeClonedIronManMaterials,
} from '../game/loadIronMan';
import { cloneKingThor, disposeClonedKingThorMaterials } from '../game/loadKingThor';

interface HoloPauseOverlayProps {
  overlay: Exclude<GameOverlayState, 'none'>;
  level: 1 | 2;
  hero: HeroId;
  hud: HudSnapshot;
  onResume: () => void;
  onNextLevel?: () => void;
  onSwitchHero: () => void;
  onRestart: () => void;
}

interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  decay: number;
  colorCore: string;
  colorEdge: string;
}

interface ActiveProjectile {
  hero: HeroId;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  onDone: () => void;
}

export function HoloPauseOverlay({
  overlay,
  level,
  hero,
  hud,
  onResume,
  onNextLevel,
  onSwitchHero,
  onRestart,
}: HoloPauseOverlayProps) {
  const [previewHero, setPreviewHero] = useState<HeroId>(hero);
  const [stance, setStance] = useState<'normal' | 'windup'>('normal');
  const [weaponHidden, setWeaponHidden] = useState(false);
  const [bannerText, setBannerText] = useState<string | null>(null);
  const [charImgSrc, setCharImgSrc] = useState(HOLO_HEROES[hero].charImg);
  const [weaponImgSrc, setWeaponImgSrc] = useState(HOLO_HEROES[hero].weaponImg);
  const [mjolnirReady, setMjolnirReady] = useState(false);
  const [ironManReady, setIronManReady] = useState(false);
  const [kingThorReady, setKingThorReady] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const webglRef = useRef<HTMLCanvasElement | null>(null);
  const fxRef = useRef<HTMLCanvasElement | null>(null);
  const charWrapRef = useRef<HTMLDivElement | null>(null);
  const weaponWrapRef = useRef<HTMLDivElement | null>(null);

  const previewHeroRef = useRef<HeroId>(hero);
  const stanceRef = useRef<'normal' | 'windup'>('normal');
  const stanceBlendRef = useRef(0);
  const weaponHiddenRef = useRef(false);
  const mouseRef = useRef({ x: 0, y: 0 });
  const projectileRef = useRef<ActiveProjectile | null>(null);
  const particlesRef = useRef<FxParticle[]>([]);
  const actionTimerRef = useRef<number>(0);
  const matsRef = useRef<{
    ringOuter?: THREE.MeshBasicMaterial;
    tick?: THREE.MeshBasicMaterial;
    wRing?: THREE.MeshBasicMaterial;
  }>({});

  const heroData = HOLO_HEROES[previewHero];
  const isAmber = heroData.theme === 'amber';

  useEffect(() => {
    setPreviewHero(hero);
  }, [hero]);

  useEffect(() => {
    previewHeroRef.current = previewHero;
    const h = HOLO_HEROES[previewHero];
    setCharImgSrc(h.charImg);
    setWeaponImgSrc(h.weaponImg);
    setStance('normal');
    stanceRef.current = 'normal';
    matsRef.current.ringOuter?.color.setHex(h.primaryHex);
    matsRef.current.tick?.color.setHex(h.primaryHex);
    matsRef.current.wRing?.color.setHex(h.primaryHex);
  }, [previewHero]);

  useEffect(() => {
    stanceRef.current = stance;
  }, [stance]);

  useEffect(() => {
    weaponHiddenRef.current = weaponHidden;
  }, [weaponHidden]);

  // Keyboard hero-preview switching (A/B)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'a') setPreviewHero('thoran');
      if (k === 'b') setPreviewHero('agni');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Three.js pedestal + 2.5D stance animation + FX canvas projectile loop
  useEffect(() => {
    const stage = stageRef.current;
    const webglCanvas = webglRef.current;
    const fxCanvas = fxRef.current;
    if (!stage || !webglCanvas || !fxCanvas) return;

    const resizeFx = () => {
      fxCanvas.width = stage.clientWidth || window.innerWidth;
      fxCanvas.height = stage.clientHeight || window.innerHeight;
    };
    resizeFx();

    const onMouseMove = (e: MouseEvent) => {
      mouseRef.current.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      mouseRef.current.y = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener('mousemove', onMouseMove);

    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;
    let tickGroup: THREE.Group | null = null;
    let ringMid: THREE.Mesh | null = null;
    let wRing: THREE.Mesh | null = null;
    let mjolnirGroup: THREE.Group | null = null;
    let ironManGroup: THREE.Group | null = null;
    let kingThorGroup: THREE.Group | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let unmounted = false;
    const disposables: { dispose: () => void }[] = [];

    try {
      const w = stage.clientWidth || window.innerWidth;
      const h = stage.clientHeight || window.innerHeight;
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 60);
      camera.position.set(0.28, 1.52, 6.2);
      camera.lookAt(-0.18, 0.22, 0);

      renderer = new THREE.WebGLRenderer({
        canvas: webglCanvas,
        antialias: false,
        alpha: true,
        powerPreference: 'default',
      });
      renderer.setPixelRatio(1);
      renderer.setSize(w, h);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.96;

      envRT = createStudioSoftboxEnv(renderer);
      scene.environment = envRT.texture;

      const initialHero = HOLO_HEROES[previewHeroRef.current];
      const stageGroup = new THREE.Group();
      stageGroup.position.set(-0.92, -1.04, 0);
      scene.add(stageGroup);

      // Lightweight 3-point lighting so the 3D Mjolnir steel & leather gleam crisply
      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0b1a2e, 1.35);
      scene.add(hemi);
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
      keyLight.position.set(2.4, 3.2, 4.0);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight(0x4deeea, 1.65);
      rimLight.position.set(-2.2, 2.0, -2.5);
      scene.add(rimLight);

      cloneMjolnir({
        targetHeight: 1.08,
        brightenMetals: true,
        emissiveTintHex: 0x163d52,
        emissiveIntensity: 0.24,
      })
        .then(({ group }) => {
          if (unmounted) {
            disposeClonedMjolnirMaterials(group);
            return;
          }
          group.position.set(0.98, 1.0, 0.22);
          group.rotation.z = 0.2;
          group.visible = previewHeroRef.current === 'thoran' && !weaponHiddenRef.current;
          stageGroup.add(group);
          mjolnirGroup = group;
          setMjolnirReady(true);
        })
        .catch(() => {
          // Keep 2D fallback image if GLB fails
        });

      cloneIronMan(2.14)
        .then((group) => {
          if (unmounted) {
            disposeClonedIronManMaterials(group);
            return;
          }
          group.position.set(0, 0.02, 0);
          group.visible = previewHeroRef.current === 'agni';
          stageGroup.add(group);
          ironManGroup = group;
          setIronManReady(true);
        })
        .catch(() => {
          // Keep 2D fallback image if GLB fails
        });

      cloneKingThor(2.14)
        .then((group) => {
          if (unmounted) {
            disposeClonedKingThorMaterials(group);
            return;
          }
          group.position.set(0, 0.02, 0);
          group.visible = previewHeroRef.current === 'thoran';
          stageGroup.add(group);
          kingThorGroup = group;
          setKingThorReady(true);
        })
        .catch(() => {
          // Keep 2D fallback image if GLB fails
        });

      const ringOuterGeo = new THREE.RingGeometry(1.32, 1.4, 64);
      const ringMatOuter = new THREE.MeshBasicMaterial({
        color: initialHero.primaryHex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      });
      const ringOuter = new THREE.Mesh(ringOuterGeo, ringMatOuter);
      ringOuter.rotation.x = -Math.PI / 2;
      stageGroup.add(ringOuter);
      disposables.push(ringOuterGeo, ringMatOuter);

      const ringMidGeo = new THREE.RingGeometry(0.92, 0.99, 64);
      const ringMatMid = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      ringMid = new THREE.Mesh(ringMidGeo, ringMatMid);
      ringMid.rotation.x = -Math.PI / 2;
      ringMid.position.y = 0.01;
      stageGroup.add(ringMid);
      disposables.push(ringMidGeo, ringMatMid);

      tickGroup = new THREE.Group();
      tickGroup.position.y = 0.015;
      const tickMat = new THREE.MeshBasicMaterial({
        color: initialHero.primaryHex,
        transparent: true,
        opacity: 0.65,
      });
      const longTickGeo = new THREE.BoxGeometry(0.03, 0.01, 0.14);
      const shortTickGeo = new THREE.BoxGeometry(0.03, 0.01, 0.07);
      for (let i = 0; i < 36; i++) {
        const ang = (i / 36) * Math.PI * 2;
        const tick = new THREE.Mesh(i % 3 === 0 ? longTickGeo : shortTickGeo, tickMat);
        tick.position.set(Math.cos(ang) * 1.16, 0, Math.sin(ang) * 1.16);
        tick.rotation.y = -ang + Math.PI / 2;
        tickGroup.add(tick);
      }
      stageGroup.add(tickGroup);
      disposables.push(longTickGeo, shortTickGeo, tickMat);

      const wRingGeo = new THREE.RingGeometry(0.42, 0.46, 48);
      const wRingMat = new THREE.MeshBasicMaterial({
        color: initialHero.primaryHex,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      });
      wRing = new THREE.Mesh(wRingGeo, wRingMat);
      wRing.rotation.x = -Math.PI / 2;
      wRing.position.set(0.98, 0.66, 0.22);
      stageGroup.add(wRing);
      disposables.push(wRingGeo, wRingMat);

      matsRef.current = { ringOuter: ringMatOuter, tick: tickMat, wRing: wRingMat };
    } catch {
      renderer = null;
    }

    const onResize = () => {
      resizeFx();
      if (!renderer || !camera || !stage) return;
      const nw = stage.clientWidth || window.innerWidth;
      const nh = stage.clientHeight || window.innerHeight;
      if (!nw || !nh) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    const fctx = fxCanvas.getContext('2d');
    const spawnBurst = (x: number, y: number, colorCore: string, colorEdge: string, count: number) => {
      const arr = particlesRef.current;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.6 + Math.random() * 5.2;
        arr.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 2 + Math.random() * 4.2,
          life: 1,
          decay: 0.025 + Math.random() * 0.025,
          colorCore,
          colorEdge,
        });
      }
    };

    const charAnchorVec = new THREE.Vector3();
    const weaponAnchorVec = new THREE.Vector3();
    let lastTime = performance.now();
    const startTime = lastTime;
    let rafId = 0;
    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;
      const t = (now - startTime) * 0.001;
      const viewW = stage.clientWidth || window.innerWidth;
      const viewH = stage.clientHeight || window.innerHeight;

      const targetBlend = stanceRef.current === 'windup' ? 1 : 0;
      stanceBlendRef.current += (targetBlend - stanceBlendRef.current) * 0.14;
      const sb = stanceBlendRef.current;
      const mx = mouseRef.current.x;
      const isThoran = previewHeroRef.current === 'thoran';

      if (renderer && scene && camera) {
        if (tickGroup) tickGroup.rotation.y = t * (0.2 + sb * 0.35);
        if (ringMid) ringMid.rotation.z = -t * 0.3;
        if (wRing) {
          wRing.visible = isThoran;
          if (isThoran) wRing.rotation.z = t * 0.7;
        }
        if (mjolnirGroup) {
          const show3d = isThoran && !weaponHiddenRef.current;
          mjolnirGroup.visible = show3d;
          if (show3d) {
            const floatY = Math.sin(t * 2.2) * 0.045 * (1 - sb * 0.6);
            mjolnirGroup.position.set(0.98 - sb * 0.14, 1.0 + floatY + sb * 0.48, 0.22);
            mjolnirGroup.rotation.y = t * 0.85 + mx * 0.3 - sb * 0.5;
            mjolnirGroup.rotation.z = 0.2 + sb * 0.65;
            mjolnirGroup.scale.setScalar(1 + sb * 0.14);
          }
        }
        if (ironManGroup) {
          ironManGroup.visible = !isThoran;
          if (!isThoran) {
            const hoverFloat = Math.sin(t * 2.4) * 0.04 * sb + Math.sin(t * 1.8) * 0.015 * (1 - sb);
            ironManGroup.position.y = 0.02 + sb * 0.22 + hoverFloat;
            ironManGroup.rotation.x = sb * 0.14;
            ironManGroup.rotation.y = (1 - sb) * (t * 0.38 + mx * 0.25) + sb * 0.52;
          }
        }
        if (kingThorGroup) {
          kingThorGroup.visible = isThoran;
          if (isThoran) {
            const hoverFloat = Math.sin(t * 2.4) * 0.04 * sb + Math.sin(t * 1.8) * 0.015 * (1 - sb);
            kingThorGroup.position.y = 0.02 + sb * 0.2 + hoverFloat;
            kingThorGroup.rotation.x = sb * 0.1;
            kingThorGroup.rotation.y = (1 - sb) * (t * 0.38 + mx * 0.25) - sb * 0.42;
          }
        }
        camera.updateMatrixWorld();
        renderer.render(scene, camera);

        // Lock hero feet dead-center INSIDE the 3D circle pedestal
        charAnchorVec.set(-0.92, -1.04, 0).project(camera);
        const charX = (charAnchorVec.x * 0.5 + 0.5) * viewW;
        const charY = (-charAnchorVec.y * 0.5 + 0.5) * viewH;

        // Lock weapon directly ON TOP of its mini glowing ring
        weaponAnchorVec.set(-0.92 + 0.98, -1.04 + 0.66, 0.22).project(camera);
        const weapX = (weaponAnchorVec.x * 0.5 + 0.5) * viewW;
        const weapY = (-weaponAnchorVec.y * 0.5 + 0.5) * viewH;

        if (charWrapRef.current) {
          const breathY = Math.sin(t * 1.8) * 4;
          const charLeanZ = isThoran ? -sb * 6 : sb * 4;
          const charRotY = mx * 6 + (isThoran ? -sb * 12 : sb * 10);
          const charScale = 1 + sb * 0.03;
          charWrapRef.current.style.transform = `translate3d(${charX}px, ${charY + breathY - sb * 6}px, 0) translate(-50%, -91%) perspective(1100px) rotateY(${charRotY}deg) rotateZ(${charLeanZ}deg) scale(${charScale})`;
        }

        if (weaponWrapRef.current) {
          const floatY = Math.sin(t * 2.2) * 7 * (1 - sb * 0.6);
          let wx = 0;
          let wy = floatY;
          let wScale = 1;
          let wRotY = Math.sin(t * 1.1) * 10;
          let wRotZ = 0;
          let wRotX = 0;
          if (isThoran) {
            wx = -sb * 26;
            wy = floatY - sb * 82;
            wRotZ = -sb * 42;
            wRotY = wRotY - sb * 18;
            wScale = 1 + sb * 0.14;
          } else {
            wx = sb * 34;
            wy = floatY - sb * 20;
            wRotX = sb * 14;
            wRotY = -sb * 22;
            wRotZ = sb * 12;
            wScale = 1 + sb * 0.28;
          }
          weaponWrapRef.current.style.transform = `translate3d(${weapX + wx}px, ${weapY + wy}px, 0) translate(-50%, -62%) perspective(1100px) rotateX(${wRotX}deg) rotateY(${wRotY}deg) rotateZ(${wRotZ}deg) scale(${wScale})`;
        }
      }

      if (fctx) {
        fctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
        const p = projectileRef.current;
        if (p) {
          p.t += dt / p.dur;
          const prog = Math.min(p.t, 1);
          const ease = 1 - Math.pow(1 - prog, 2);
          const cx = p.sx + (p.tx - p.sx) * ease;
          const cy = p.sy + (p.ty - p.sy) * ease - Math.sin(prog * Math.PI) * 32;

          if (p.hero === 'agni') {
            const grad = fctx.createRadialGradient(cx, cy, 4, cx, cy, 48);
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.28, '#fde047');
            grad.addColorStop(0.62, 'rgba(249, 115, 22, 0.85)');
            grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
            fctx.fillStyle = grad;
            fctx.beginPath();
            fctx.arc(cx, cy, 48, 0, Math.PI * 2);
            fctx.fill();
            spawnBurst(cx, cy, '#fef08a', '#f97316', 3);
          } else {
            fctx.save();
            fctx.translate(cx, cy);
            fctx.rotate(prog * Math.PI * 5);
            fctx.shadowColor = '#4deeea';
            fctx.shadowBlur = 24;
            fctx.fillStyle = '#e0fbff';
            fctx.fillRect(-26, -16, 52, 32);
            fctx.fillStyle = '#38bdf8';
            fctx.fillRect(-5, 16, 10, 34);
            fctx.restore();
            spawnBurst(cx, cy, '#e0fbff', '#38bdf8', 3);
          }

          if (prog >= 1) {
            spawnBurst(
              p.tx,
              p.ty,
              p.hero === 'thoran' ? '#e0fbff' : '#fef08a',
              p.hero === 'thoran' ? '#38bdf8' : '#ef4444',
              42
            );
            const done = p.onDone;
            projectileRef.current = null;
            done();
          }
        }

        const arr = particlesRef.current;
        for (let i = arr.length - 1; i >= 0; i--) {
          const pt = arr[i];
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.life -= pt.decay;
          if (pt.life <= 0) {
            arr.splice(i, 1);
            continue;
          }
          fctx.globalAlpha = pt.life;
          fctx.fillStyle = pt.life > 0.5 ? pt.colorCore : pt.colorEdge;
          fctx.beginPath();
          fctx.arc(pt.x, pt.y, pt.r * pt.life, 0, Math.PI * 2);
          fctx.fill();
        }
        fctx.globalAlpha = 1;
      }
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(actionTimerRef.current);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('resize', onResize);
      matsRef.current = {};
      if (mjolnirGroup) {
        disposeClonedMjolnirMaterials(mjolnirGroup);
        mjolnirGroup = null;
      }
      if (ironManGroup) {
        disposeClonedIronManMaterials(ironManGroup);
        ironManGroup = null;
      }
      if (kingThorGroup) {
        disposeClonedKingThorMaterials(kingThorGroup);
        kingThorGroup = null;
      }
      envRT?.dispose();
      disposables.forEach((d) => d.dispose());
      renderer?.dispose();
    };
  }, []);

  const fireAndExecute = (
    btnEl: HTMLButtonElement | null,
    label: string,
    action: () => void
  ) => {
    if (projectileRef.current || bannerText) return;
    const isThoran = previewHeroRef.current === 'thoran';
    const originEl = isThoran ? weaponWrapRef.current : charWrapRef.current;
    const showOrigin = originEl && window.getComputedStyle(originEl).display !== 'none';

    if (!btnEl || !showOrigin) {
      setBannerText(label);
      actionTimerRef.current = window.setTimeout(() => {
        setBannerText(null);
        action();
      }, 360);
      return;
    }

    setStance('windup');
    const oRect = originEl.getBoundingClientRect();
    const bRect = btnEl.getBoundingClientRect();
    if (isThoran) setWeaponHidden(true);

    projectileRef.current = {
      hero: previewHeroRef.current,
      sx: oRect.left + oRect.width * (isThoran ? 0.5 : 0.56),
      sy: oRect.top + oRect.height * (isThoran ? 0.45 : 0.42),
      tx: bRect.left + bRect.width * 0.35,
      ty: bRect.top + bRect.height * 0.5,
      t: 0,
      dur: 0.32,
      onDone: () => {
        setBannerText(label);
        actionTimerRef.current = window.setTimeout(() => {
          setBannerText(null);
          setWeaponHidden(false);
          action();
        }, 420);
      },
    };
  };

  const areaLabel = level === 1 ? 'LEVEL 1 • METRIC LAB' : 'LEVEL 2 • CHRISTMAS CITY';

  const title =
    overlay === 'victory'
      ? level === 1
        ? 'METRIC LAB CLEARED!'
        : 'CHRISTMAS CITY SAVED!'
      : overlay === 'defeat'
        ? level === 1
          ? 'LAB OVERRUN'
          : 'CITY OVERRUN'
        : 'GAME PAUSED';

  const topEyebrow =
    overlay === 'victory'
      ? `VICTORY • ${areaLabel}`
      : overlay === 'defeat'
        ? `DEFEAT • ${areaLabel}`
        : `MISSION PAUSED • ${areaLabel}`;

  return (
    <div
      ref={stageRef}
      id="pause-overlay"
      className={`fixed inset-0 z-30 overflow-hidden select-none font-rajdhani text-[#e2f5ff] ${
        isAmber ? 'holo-theme-amber' : 'holo-theme-cyan'
      }`}
    >
      {/* Dimmed tinted scrim over paused live game canvas */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-[1]"
        style={{
          background:
            'radial-gradient(circle at 35% 54%, rgba(8, 32, 56, 0.70) 0%, rgba(2, 8, 18, 0.88) 72%, rgba(1, 5, 12, 0.96) 100%)',
        }}
      />

      {/* 3D Glowing Pedestal */}
      <canvas
        ref={webglRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full block z-[2] pointer-events-none"
      />

      {/* 2.5D Interactive Hero & Weapon Stance Stage */}
      <div className="absolute inset-0 pointer-events-none z-[3] hidden md:block">
        <div
          ref={charWrapRef}
          className="absolute left-0 top-0 w-[300px] h-[300px] lg:w-[390px] lg:h-[390px] transition-opacity duration-200 will-change-transform"
          style={{
            opacity:
              previewHero === 'thoran'
                ? kingThorReady
                  ? 0
                  : 1
                : ironManReady
                  ? 0
                  : 1,
          }}
        >
          <div
            aria-hidden="true"
            className="absolute -inset-[24%] pointer-events-none -z-10"
            style={{
              background: `radial-gradient(ellipse 58% 66% at 50% 40%, ${heroData.glowCore} 0%, ${heroData.glowMid} 46%, transparent 78%)`,
            }}
          />
          <img
            src={charImgSrc}
            alt={heroData.name}
            onError={() => {
              if (charImgSrc !== heroData.charFallbackImg) setCharImgSrc(heroData.charFallbackImg);
            }}
            className="w-full h-full object-contain holo-char-mask"
            style={{
              filter: `contrast(1.12) brightness(1.22) saturate(1.12) drop-shadow(0 0 22px ${heroData.glowRgba})`,
            }}
          />
        </div>

        <div
          ref={weaponWrapRef}
          className="absolute left-0 top-0 w-[132px] h-[132px] lg:w-[165px] lg:h-[165px] transition-opacity duration-150 will-change-transform"
          style={{ opacity: weaponHidden || previewHero !== 'thoran' ? 0 : 1 }}
        >
          {previewHero === 'thoran' && (
            <>
              <div
                aria-hidden="true"
                className={`absolute left-1/2 top-1/2 w-[140px] h-[140px] rounded-full border-2 pointer-events-none transition-opacity duration-200 ${
                  stance === 'windup'
                    ? 'opacity-95 animate-holo-charge'
                    : 'opacity-0 -translate-x-1/2 -translate-y-1/2 scale-60'
                }`}
                style={{
                  borderColor: heroData.accentBrightCss,
                  boxShadow: `0 0 24px ${heroData.glowRgba}, inset 0 0 18px ${heroData.glowRgba}`,
                }}
              />
              <img
                src={weaponImgSrc}
                alt={heroData.weaponName}
                onError={() => {
                  if (weaponImgSrc !== heroData.weaponFallbackImg) {
                    setWeaponImgSrc(heroData.weaponFallbackImg);
                  }
                }}
                className="w-full h-full object-contain holo-weapon-mask transition-opacity duration-150"
                style={{
                  opacity: mjolnirReady ? 0 : 1,
                  filter: `contrast(1.14) brightness(1.22) saturate(1.15) drop-shadow(0 0 18px ${heroData.glowRgba})`,
                }}
              />
            </>
          )}
        </div>
      </div>

      {/* Main UI Chrome */}
      <div className="relative z-[5] w-full h-full pointer-events-none flex flex-col justify-between px-5 sm:px-9 py-5 sm:py-6">
        <header className="flex flex-wrap items-center justify-between gap-3 pointer-events-auto">
          <div className="font-orbitron text-[10.5px] tracking-[0.26em] text-[#a5e1f8]/75">
            {topEyebrow}
          </div>
          <div className="flex items-center gap-2.5">
            {HOLO_HERO_LIST.map((h, i) => {
              const active = previewHero === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setPreviewHero(h.id)}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 font-orbitron text-[10.5px] font-bold tracking-[0.14em] holo-clip-slant-sm border transition-all"
                  style={
                    active
                      ? {
                          background: isAmber ? 'rgba(110,42,16,0.85)' : 'rgba(18,62,98,0.88)',
                          borderColor: heroData.accentBrightCss,
                          color: '#ffffff',
                          boxShadow: `0 0 16px ${heroData.glowRgba}`,
                        }
                      : {
                          background: 'rgba(5,20,36,0.78)',
                          borderColor: 'rgba(77,238,234,0.35)',
                          color: 'rgba(205,238,255,0.78)',
                        }
                  }
                >
                  <span
                    className="w-[18px] h-[18px] rounded-full grid place-items-center text-[9.5px] text-[#030914]"
                    style={{ background: active ? heroData.accentBrightCss : '#7dd3fc' }}
                  >
                    {i === 0 ? 'A' : 'B'}
                  </span>
                  <span>{h.name}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Right-side Pause Panel */}
        <main className="flex-1 flex items-center justify-center md:justify-end md:pr-8 lg:pr-12">
          <section className="relative w-full max-w-[410px] pointer-events-auto">
            <div
              aria-hidden="true"
              className="hidden sm:block absolute -left-4 top-1.5 bottom-1.5 w-[18px] border-l-2 border-t-2 border-b-2 pointer-events-none"
              style={{
                borderColor: heroData.accentCss,
                filter: `drop-shadow(0 0 8px ${heroData.glowRgba})`,
              }}
            />
            <div
              className="relative px-6 py-6 sm:px-7 sm:py-7 holo-clip-panel border-[1.5px] flex flex-col gap-4 overflow-hidden"
              style={{
                background: isAmber ? 'rgba(22,12,8,0.88)' : 'rgba(4,16,30,0.88)',
                borderColor: isAmber ? 'rgba(251,191,36,0.44)' : 'rgba(77,238,234,0.4)',
                boxShadow: `0 0 34px rgba(4,24,44,0.8), inset 0 0 24px ${isAmber ? 'rgba(251,191,36,0.08)' : 'rgba(77,238,234,0.08)'}`,
              }}
            >
              <svg
                aria-hidden="true"
                className="absolute -right-5 -top-4 w-[160px] h-[200px] opacity-22 pointer-events-none"
                viewBox="0 0 160 200"
                fill="none"
              >
                <g stroke={heroData.accentCss} strokeWidth="1">
                  <polygon points="80,15 110,32 110,66 80,83 50,66 50,32" />
                  <polygon points="125,48 155,65 155,99 125,116 95,99 95,65" />
                  <polygon points="80,83 110,100 110,134 80,151 50,134 50,100" />
                </g>
              </svg>

              <div
                className="flex flex-col gap-1 border-b pb-3"
                style={{
                  borderColor: isAmber ? 'rgba(251,191,36,0.38)' : 'rgba(77,238,234,0.38)',
                }}
              >
                <span
                  className="font-orbitron text-[10px] font-bold tracking-[0.24em]"
                  style={{ color: heroData.accentBrightCss }}
                >
                  ACTIVE DEFENDER: {heroData.name}
                </span>
                <h2
                  className="font-orbitron text-[26px] sm:text-[30px] font-extrabold tracking-[0.1em] text-[#f4fbff]"
                  style={{ textShadow: `0 0 20px ${heroData.glowRgba}` }}
                >
                  {title}
                </h2>
                {overlay === 'paused' ? (
                  <div className="text-[13px] font-semibold tracking-[0.08em] text-[#bae6fd]/80">
                    {stance === 'windup'
                      ? heroData.windupStatus
                      : 'STANCE: READY • HOVER AN OPTION'}
                  </div>
                ) : level === 1 ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-orbitron font-bold tracking-[0.08em] tabular-nums mt-1">
                    <span style={{ color: heroData.accentBrightCss }}>
                      SOCKS: {Math.min(hud.kills, hud.targetKills)} / {hud.targetKills}
                    </span>
                    <span className="text-[#34d399]">NEXT: CHRISTMAS CITY</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-orbitron font-bold tracking-[0.08em] tabular-nums mt-1">
                    <span className="text-[#fb923c]">
                      PRESENTS: {hud.presentsCollected} / {hud.totalPresents}
                    </span>
                    <span style={{ color: heroData.accentBrightCss }}>
                      SOCKS: {Math.min(hud.kills, hud.targetKills)} / {hud.targetKills}
                    </span>
                    <span className={hud.bossDefeated ? 'text-[#34d399]' : 'text-[#fb7185]'}>
                      BOSS: {hud.bossDefeated ? 'DEFEATED' : '0 / 1'}
                    </span>
                  </div>
                )}
              </div>

              <div
                className="flex flex-col gap-3"
                onMouseLeave={() => setStance('normal')}
              >
                {overlay === 'victory' && level === 1 && onNextLevel && (
                  <button
                    id="btn-next-level"
                    type="button"
                    onMouseEnter={() => setStance('windup')}
                    onClick={(e) =>
                      fireAndExecute(
                        e.currentTarget,
                        'DEPLOYING TO LEVEL 2: CHRISTMAS CITY...',
                        onNextLevel
                      )
                    }
                    className="w-full px-5 py-3.5 flex items-center justify-between font-orbitron text-[13px] sm:text-[14px] font-bold tracking-[0.14em] text-[#e2f5ff] border-[1.5px] holo-clip-slant transition-all hover:-translate-x-2 hover:scale-[1.02] hover:text-white"
                    style={{
                      background: isAmber
                        ? 'linear-gradient(90deg, rgba(245,158,11,0.34) 0%, rgba(120,40,28,0.68) 100%)'
                        : 'linear-gradient(90deg, rgba(56,214,235,0.34) 0%, rgba(15,76,117,0.68) 100%)',
                      borderColor: heroData.accentBrightCss,
                    }}
                  >
                    <span>PLAY LEVEL 2</span>
                    <span
                      className="font-rajdhani text-[11.5px] font-bold tracking-[0.12em] opacity-85"
                      style={{ color: heroData.accentBrightCss }}
                    >
                      CHRISTMAS CITY
                    </span>
                  </button>
                )}

                {overlay === 'paused' && (
                  <button
                    id="btn-resume"
                    type="button"
                    onMouseEnter={() => setStance('normal')}
                    onClick={onResume}
                    className="w-full px-5 py-3.5 flex items-center justify-between font-orbitron text-[13px] sm:text-[14px] font-bold tracking-[0.14em] text-[#e2f5ff] border-[1.5px] holo-clip-slant transition-all hover:-translate-x-2 hover:scale-[1.02] hover:text-white"
                    style={{
                      background: isAmber
                        ? 'linear-gradient(90deg, rgba(245,158,11,0.34) 0%, rgba(120,40,28,0.68) 100%)'
                        : 'linear-gradient(90deg, rgba(56,214,235,0.34) 0%, rgba(15,76,117,0.68) 100%)',
                      borderColor: heroData.accentBrightCss,
                    }}
                  >
                    <span>RESUME</span>
                    <span
                      className="font-rajdhani text-[11.5px] font-bold tracking-[0.12em] opacity-85"
                      style={{ color: heroData.accentBrightCss }}
                    >
                      CONTINUE FIGHT
                    </span>
                  </button>
                )}

                <button
                  id="btn-switch-char"
                  type="button"
                  onMouseEnter={() => setStance('windup')}
                  onClick={(e) =>
                    fireAndExecute(e.currentTarget, 'OPENING DEFENDER SELECT...', onSwitchHero)
                  }
                  className="w-full px-5 py-3.5 flex items-center justify-between font-orbitron text-[13px] sm:text-[14px] font-bold tracking-[0.14em] text-[#e2f5ff] bg-[#081c30]/80 border-[1.5px] holo-clip-slant transition-all hover:-translate-x-2 hover:scale-[1.02] hover:bg-[#123e64]/85 hover:text-white"
                  style={{
                    borderColor: isAmber ? 'rgba(251,191,36,0.42)' : 'rgba(77,238,234,0.38)',
                  }}
                >
                  <span>SWITCH HERO</span>
                  <span
                    className="font-rajdhani text-[11.5px] font-bold tracking-[0.12em] opacity-85"
                    style={{ color: heroData.accentBrightCss }}
                  >
                    {heroData.hoverHint}
                  </span>
                </button>

                <button
                  id="btn-restart"
                  type="button"
                  onMouseEnter={() => setStance('windup')}
                  onClick={(e) =>
                    fireAndExecute(e.currentTarget, `RESTARTING LEVEL ${level}...`, onRestart)
                  }
                  className="group w-full px-5 py-3.5 flex items-center justify-between font-orbitron text-[13px] sm:text-[14px] font-bold tracking-[0.14em] text-[#e2f5ff] bg-[#081c30]/80 border-[1.5px] holo-clip-slant transition-all hover:-translate-x-2 hover:scale-[1.02] hover:border-[#fb7185] hover:bg-[#78142c]/80 hover:shadow-[0_0_24px_rgba(244,63,94,0.48)] hover:text-white"
                  style={{
                    borderColor: isAmber ? 'rgba(251,191,36,0.42)' : 'rgba(77,238,234,0.38)',
                  }}
                >
                  <span>RESTART LEVEL {level}</span>
                  <span
                    className="font-rajdhani text-[11.5px] font-bold tracking-[0.12em] opacity-85 group-hover:text-[#fda4af]"
                    style={{ color: heroData.accentBrightCss }}
                  >
                    {heroData.hoverHint}
                  </span>
                </button>
              </div>
            </div>
          </section>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 font-orbitron text-[10px] sm:text-[10.5px] tracking-[0.16em] text-[#a5e1f8]/70">
          <span>{overlay === 'paused' ? 'ESC TO RESUME' : 'SELECT AN OPTION'}</span>
          <span>HOVER SWITCH OR RESTART TO CHARGE • CLICK TO FIRE</span>
        </footer>
      </div>

      {/* Projectile & Impact FX Canvas */}
      <canvas
        ref={fxRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none z-[8]"
      />

      {/* Transition Flash Banner */}
      {bannerText && (
        <div className="absolute inset-0 z-[12] grid place-items-center bg-[#020812]/82">
          <div
            className="px-10 py-5 border-[1.5px] holo-clip-slant-lg font-orbitron text-[16px] sm:text-[18px] font-extrabold tracking-[0.18em] text-white"
            style={{
              background: isAmber ? 'rgba(32,16,8,0.94)' : 'rgba(6,24,42,0.94)',
              borderColor: heroData.accentBrightCss,
              boxShadow: `0 0 36px ${heroData.glowRgba}`,
              textShadow: `0 0 14px ${heroData.glowRgba}`,
            }}
          >
            {bannerText}
          </div>
        </div>
      )}
    </div>
  );
}
