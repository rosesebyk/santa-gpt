import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Play, Rocket, Zap } from 'lucide-react';
import { HOLO_HEROES, HOLO_HERO_LIST } from '../data/holoHeroes';
import type { HeroId } from '../data/storyData';
import { cloneMjolnir, disposeClonedMjolnirMaterials } from '../game/loadMjolnir';
import {
  cloneIronMan,
  createStudioSoftboxEnv,
  disposeClonedIronManMaterials,
} from '../game/loadIronMan';
import { cloneKingThor, disposeClonedKingThorMaterials } from '../game/loadKingThor';

interface HeroSelectScreenProps {
  selectedHero: HeroId;
  selectedLevel: 1 | 2;
  onSelectHero: (hero: HeroId) => void;
  onSelectLevel: (level: 1 | 2) => void;
  onRevisitComic: () => void;
  onConfirmHero: () => void;
}

type SelectTab = 'loadout' | 'defender' | 'abilities';

export function HeroSelectScreen({
  selectedHero,
  selectedLevel,
  onSelectHero,
  onSelectLevel,
  onRevisitComic,
  onConfirmHero,
}: HeroSelectScreenProps) {
  const [activeTab, setActiveTab] = useState<SelectTab>('defender');
  const [charImgSrc, setCharImgSrc] = useState(HOLO_HEROES[selectedHero].charImg);
  const [weaponImgSrc, setWeaponImgSrc] = useState(HOLO_HEROES[selectedHero].weaponImg);
  const [fading, setFading] = useState(false);
  const [mjolnirReady, setMjolnirReady] = useState(false);
  const [ironManReady, setIronManReady] = useState(false);
  const [kingThorReady, setKingThorReady] = useState(false);

  const stageRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const charWrapRef = useRef<HTMLDivElement | null>(null);
  const weaponWrapRef = useRef<HTMLDivElement | null>(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const selectedHeroRef = useRef<HeroId>(selectedHero);
  const matsRef = useRef<{
    ringOuter?: THREE.MeshBasicMaterial;
    ringMid?: THREE.MeshBasicMaterial;
    tick?: THREE.MeshBasicMaterial;
    floorGlow?: THREE.MeshBasicMaterial;
    chev?: THREE.MeshBasicMaterial;
    wRing?: THREE.MeshBasicMaterial;
    mote?: THREE.PointsMaterial;
  }>({});

  const heroData = HOLO_HEROES[selectedHero];
  const isThoran = selectedHero === 'thoran';

  // Smooth hologram crossfade when hero changes
  useEffect(() => {
    selectedHeroRef.current = selectedHero;
    setFading(true);
    const timer = window.setTimeout(() => {
      const next = HOLO_HEROES[selectedHero];
      setCharImgSrc(next.charImg);
      setWeaponImgSrc(next.weaponImg);
      setFading(false);
    }, 95);

    const m = matsRef.current;
    const h = HOLO_HEROES[selectedHero];
    m.ringOuter?.color.setHex(h.primaryHex);
    m.ringMid?.color.setHex(h.secondaryHex);
    m.tick?.color.setHex(h.primaryHex);
    m.floorGlow?.color.setHex(h.primaryHex);
    m.chev?.color.setHex(h.primaryHex);
    m.wRing?.color.setHex(h.primaryHex);
    m.mote?.color.setHex(h.primaryHex);

    return () => window.clearTimeout(timer);
  }, [selectedHero]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'a' || k === '1' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        onSelectHero('thoran');
      } else if (k === 'b' || k === '2' || e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        onSelectHero('agni');
      } else if (e.key === 'Enter') {
        onConfirmHero();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSelectHero, onConfirmHero]);

  // Interactive Three.js pedestal + 2.5D breathing/parallax animation loop
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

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
    let moteGeo: THREE.BufferGeometry | null = null;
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
      camera.position.set(0.35, 1.55, 6.2);
      camera.lookAt(-0.15, 0.25, 0);

      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'default' });
      const gl = renderer.getContext();
      const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.96;

      envRT = createStudioSoftboxEnv(renderer);
      scene.environment = envRT.texture;

      const initialHero = HOLO_HEROES[selectedHero];
      const stageGroup = new THREE.Group();
      stageGroup.position.set(-0.55, -1.02, 0);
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
        targetHeight: 1.12,
        brightenMetals: true,
        emissiveTintHex: 0x163d52,
        emissiveIntensity: 0.24,
      })
        .then(({ group }) => {
          if (unmounted) {
            disposeClonedMjolnirMaterials(group);
            return;
          }
          group.position.set(1.02, 1.02, 0.22);
          group.rotation.z = 0.2;
          group.visible = selectedHeroRef.current === 'thoran';
          stageGroup.add(group);
          mjolnirGroup = group;
          setMjolnirReady(true);
        })
        .catch(() => {
          // Keep 2D fallback image if GLB fails
        });

      cloneIronMan(2.18)
        .then((group) => {
          if (unmounted) {
            disposeClonedIronManMaterials(group);
            return;
          }
          group.position.set(0, 0.02, 0);
          group.visible = selectedHeroRef.current === 'agni';
          stageGroup.add(group);
          ironManGroup = group;
          setIronManReady(true);
        })
        .catch(() => {
          // Keep 2D fallback image if GLB fails
        });

      cloneKingThor(2.18)
        .then((group) => {
          if (unmounted) {
            disposeClonedKingThorMaterials(group);
            return;
          }
          group.position.set(0, 0.02, 0);
          group.visible = selectedHeroRef.current === 'thoran';
          stageGroup.add(group);
          kingThorGroup = group;
          setKingThorReady(true);
        })
        .catch(() => {
          // Keep 2D fallback image if GLB fails
        });

      const floorGlowGeo = new THREE.CircleGeometry(1.5, 48);
      const floorGlowMat = new THREE.MeshBasicMaterial({
        color: initialHero.primaryHex,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
      });
      const floorGlow = new THREE.Mesh(floorGlowGeo, floorGlowMat);
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.y = -0.02;
      stageGroup.add(floorGlow);
      disposables.push(floorGlowGeo, floorGlowMat);

      const ringOuterGeo = new THREE.RingGeometry(1.36, 1.44, 64);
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

      const ringMidGeo = new THREE.RingGeometry(0.98, 1.04, 64);
      const ringMatMid = new THREE.MeshBasicMaterial({
        color: initialHero.secondaryHex,
        transparent: true,
        opacity: 0.48,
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
        tick.position.set(Math.cos(ang) * 1.2, 0, Math.sin(ang) * 1.2);
        tick.rotation.y = -ang + Math.PI / 2;
        tickGroup.add(tick);
      }
      stageGroup.add(tickGroup);
      disposables.push(longTickGeo, shortTickGeo, tickMat);

      const chevShape = new THREE.Shape();
      chevShape.moveTo(-0.32, 0);
      chevShape.lineTo(0, 0.22);
      chevShape.lineTo(0.32, 0);
      chevShape.lineTo(0.24, -0.06);
      chevShape.lineTo(0, 0.11);
      chevShape.lineTo(-0.24, -0.06);
      chevShape.closePath();
      const chevGeo = new THREE.ShapeGeometry(chevShape);
      const chevMat = new THREE.MeshBasicMaterial({
        color: initialHero.primaryHex,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      [1.72, 1.98].forEach((cz) => {
        const chev = new THREE.Mesh(chevGeo, chevMat);
        chev.rotation.x = -Math.PI / 2;
        chev.position.set(0, 0.02, cz);
        stageGroup.add(chev);
      });
      disposables.push(chevGeo, chevMat);

      const wRingGeo = new THREE.RingGeometry(0.42, 0.46, 48);
      const wRingMat = new THREE.MeshBasicMaterial({
        color: initialHero.primaryHex,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
      });
      wRing = new THREE.Mesh(wRingGeo, wRingMat);
      wRing.rotation.x = -Math.PI / 2;
      // Place mini weapon ring right beside/inside the main hero circle pedestal edge
      wRing.position.set(1.02, 0.68, 0.22);
      stageGroup.add(wRing);
      disposables.push(wRingGeo, wRingMat);

      const moteCount = isSoftwareGl ? 32 : 64;
      moteGeo = new THREE.BufferGeometry();
      const motePos = new Float32Array(moteCount * 3);
      for (let i = 0; i < moteCount; i++) {
        motePos[i * 3] = (Math.random() - 0.5) * 4.5;
        motePos[i * 3 + 1] = Math.random() * 3.8;
        motePos[i * 3 + 2] = (Math.random() - 0.5) * 3.5;
      }
      moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
      const moteMat = new THREE.PointsMaterial({
        color: initialHero.primaryHex,
        size: 0.045,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const motes = new THREE.Points(moteGeo, moteMat);
      stageGroup.add(motes);
      disposables.push(moteGeo, moteMat);

      matsRef.current = {
        ringOuter: ringMatOuter,
        ringMid: ringMatMid,
        tick: tickMat,
        floorGlow: floorGlowMat,
        chev: chevMat,
        wRing: wRingMat,
        mote: moteMat,
      };
    } catch {
      renderer = null;
    }

    const onResize = () => {
      if (!renderer || !camera || !stage) return;
      const nw = stage.clientWidth || window.innerWidth;
      const nh = stage.clientHeight || window.innerHeight;
      if (!nw || !nh) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    const charAnchorVec = new THREE.Vector3();
    const weaponAnchorVec = new THREE.Vector3();
    const startTime = performance.now();
    let rafId = 0;
    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const t = (now - startTime) * 0.001;
      const mx = mouseRef.current.x;
      const my = mouseRef.current.y;
      const viewW = stage.clientWidth || window.innerWidth;
      const viewH = stage.clientHeight || window.innerHeight;

      if (renderer && scene && camera) {
        if (tickGroup) tickGroup.rotation.y = t * 0.18;
        if (ringMid) ringMid.rotation.z = -t * 0.25;
        if (wRing) {
          wRing.visible = selectedHeroRef.current === 'thoran';
          if (wRing.visible) wRing.rotation.z = t * 0.7;
        }
        if (mjolnirGroup) {
          mjolnirGroup.visible = selectedHeroRef.current === 'thoran';
          if (mjolnirGroup.visible) {
            mjolnirGroup.position.y = 1.02 + Math.sin(t * 2.1 + 1.0) * 0.05;
            mjolnirGroup.rotation.y = t * 0.85 + mx * 0.35;
            mjolnirGroup.rotation.z = 0.2 + Math.sin(t * 0.9) * 0.06;
          }
        }
        if (ironManGroup) {
          ironManGroup.visible = selectedHeroRef.current === 'agni';
          if (ironManGroup.visible) {
            ironManGroup.position.y = 0.02 + Math.sin(t * 1.9) * 0.025;
            ironManGroup.rotation.y = t * 0.42 + mx * 0.32;
          }
        }
        if (kingThorGroup) {
          kingThorGroup.visible = selectedHeroRef.current === 'thoran';
          if (kingThorGroup.visible) {
            kingThorGroup.position.y = 0.02 + Math.sin(t * 1.9) * 0.025;
            kingThorGroup.rotation.y = t * 0.42 + mx * 0.32;
          }
        }
        if (moteGeo) {
          const posAttr = moteGeo.attributes.position as THREE.BufferAttribute;
          const posArr = posAttr.array as Float32Array;
          for (let i = 0; i < posArr.length; i += 3) {
            posArr[i + 1] += 0.0045;
            if (posArr[i + 1] > 3.8) posArr[i + 1] = 0;
          }
          posAttr.needsUpdate = true;
        }
        camera.position.x += (0.28 + mx * 0.28 - camera.position.x) * 0.06;
        camera.position.y += (1.52 - my * 0.12 - camera.position.y) * 0.06;
        camera.lookAt(-0.15, 0.22, 0);
        camera.updateMatrixWorld();
        renderer.render(scene, camera);

        // Project exact 3D pedestal center so hero feet stand dead-center INSIDE the circle
        charAnchorVec.set(-0.55, -1.02, 0).project(camera);
        const charX = (charAnchorVec.x * 0.5 + 0.5) * viewW;
        const charY = (-charAnchorVec.y * 0.5 + 0.5) * viewH;

        // Project exact 3D mini weapon ring center so weapon hovers directly ON TOP of its ring
        weaponAnchorVec.set(-0.55 + 1.02, -1.02 + 0.68, 0.22).project(camera);
        const weapX = (weaponAnchorVec.x * 0.5 + 0.5) * viewW;
        const weapY = (-weaponAnchorVec.y * 0.5 + 0.5) * viewH;

        if (charWrapRef.current) {
          const breathY = Math.sin(t * 1.7) * 4;
          const breathScale = 1 + Math.sin(t * 1.7) * 0.012;
          const rotY = mx * 8 + Math.sin(t * 0.7) * 2;
          const rotX = -my * 3;
          charWrapRef.current.style.transform = `translate3d(${charX}px, ${charY + breathY}px, 0) translate(-50%, -91%) perspective(1100px) rotateY(${rotY}deg) rotateX(${rotX}deg) scaleY(${breathScale})`;
        }

        if (weaponWrapRef.current) {
          const wFloatY = Math.sin(t * 2.1 + 1.0) * 8;
          const wRotY = Math.sin(t * 1.1) * 12 + mx * 10;
          const wRotZ = Math.sin(t * 0.9) * 3;
          weaponWrapRef.current.style.transform = `translate3d(${weapX}px, ${weapY + wFloatY}px, 0) translate(-50%, -62%) perspective(1100px) rotateY(${wRotY}deg) rotateZ(${wRotZ}deg)`;
        }
      } else {
        // Fallback centering if WebGL unavailable
        if (charWrapRef.current) {
          charWrapRef.current.style.transform = `translate3d(${viewW * 0.4}px, ${viewH * 0.85}px, 0) translate(-50%, -91%)`;
        }
        if (weaponWrapRef.current) {
          weaponWrapRef.current.style.transform = `translate3d(${viewW * 0.52}px, ${viewH * 0.62}px, 0) translate(-50%, -62%)`;
        }
      }
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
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
    // Mount pedestal once and recolor materials via effect when selectedHero changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const detailTitle = activeTab === 'loadout' ? 'ARMOR & SPECS' : 'COMBAT ABILITIES';
  const detailRows = activeTab === 'loadout' ? heroData.stats : heroData.abilities;

  const tabs: { id: SelectTab; label: string }[] = [
    { id: 'loadout', label: 'LOADOUT' },
    { id: 'defender', label: 'CHARACTER' },
    { id: 'abilities', label: 'ABILITIES' },
  ];

  const cycleTab = (dir: -1 | 1) => {
    const idx = tabs.findIndex((t) => t.id === activeTab);
    setActiveTab(tabs[(idx + dir + tabs.length) % tabs.length].id);
  };

  return (
    <section
      ref={stageRef}
      id="screen-select"
      className={`relative w-full h-screen overflow-hidden select-none font-rajdhani text-[#e2f5ff] animate-screen-in ${
        isThoran ? 'holo-theme-cyan' : 'holo-theme-amber'
      }`}
      style={{
        background: 'radial-gradient(circle at 38% 54%, #0b2239 0%, #051120 48%, #02070f 100%)',
      }}
    >
      {/* 3D Pedestal & Energy Motes Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block z-[1]" />

      {/* Atmospheric Vignette */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-[2]"
        style={{
          background: 'radial-gradient(ellipse at 42% 52%, transparent 35%, rgba(1, 5, 12, 0.72) 100%)',
        }}
      />

      {/* 2.5D Parallax Hologram Projection Layer */}
      <div className="absolute inset-0 pointer-events-none z-[4] hidden sm:block">
        <div
          ref={charWrapRef}
          className="absolute left-0 top-0 w-[300px] h-[300px] lg:w-[400px] lg:h-[400px] transition-opacity duration-200 will-change-transform"
          style={{
            opacity:
              fading || (isThoran ? kingThorReady : ironManReady) ? 0 : 1,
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
            alt={`${heroData.name} hologram`}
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
          className="absolute left-0 top-0 w-[130px] h-[130px] lg:w-[168px] lg:h-[168px] transition-opacity duration-200 hidden md:block will-change-transform"
          style={{ opacity: fading || !isThoran || mjolnirReady ? 0 : 1 }}
        >
          {isThoran && (
            <img
              src={weaponImgSrc}
              alt={heroData.weaponName}
              onError={() => {
                if (weaponImgSrc !== heroData.weaponFallbackImg) {
                  setWeaponImgSrc(heroData.weaponFallbackImg);
                }
              }}
              className="w-full h-full object-contain holo-weapon-mask"
              style={{
                filter: `contrast(1.14) brightness(1.20) saturate(1.12) drop-shadow(0 0 18px ${heroData.glowRgba})`,
              }}
            />
          )}
        </div>

        <div
          aria-hidden="true"
          className="absolute inset-0 holo-scanlines pointer-events-none mix-blend-screen opacity-45"
        />
      </div>

      {/* HUD Chrome Layer */}
      <div className="relative z-[5] w-full h-full pointer-events-none flex flex-col justify-between px-5 sm:px-8 py-5 sm:py-6">
        {/* Top Bar */}
        <header className="flex flex-col items-center gap-1.5 pointer-events-auto">
          <div className="font-orbitron text-[10px] tracking-[0.28em] text-[#7dd3fc]/65 uppercase text-center">
            {selectedLevel === 1
              ? 'PROLOGUE COMPLETE • LEVEL 1: METRIC LAB'
              : 'PROLOGUE COMPLETE • LEVEL 2: CHRISTMAS CITY'}
          </div>
          <div className="flex items-center gap-5 sm:gap-7">
            <button
              type="button"
              onClick={() => cycleTab(-1)}
              aria-label="Previous tab"
              className="font-orbitron text-[10px] font-bold text-[#030914] bg-[#94d2f0]/75 px-1.5 py-0.5 rounded-[4px] tracking-[0.08em] shadow-[0_0_10px_rgba(56,189,248,0.35)] hover:bg-[#bae6fd] transition-colors"
            >
              LB
            </button>
            <div className="flex items-center gap-6 sm:gap-8">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`font-orbitron text-[10.5px] sm:text-[11px] font-semibold tracking-[0.16em] flex flex-col items-center gap-1.5 transition-colors ${
                      isActive
                        ? 'text-[#e0f7ff] [text-shadow:0_0_12px_rgba(56,224,255,0.8)]'
                        : 'text-[#a5d7f5]/50 hover:text-[#bae6fd]'
                    }`}
                  >
                    <span
                      className={`rounded-full grid place-items-center border-[1.5px] transition-all ${
                        isActive
                          ? 'w-[22px] h-[22px] border-[#4deeea] shadow-[0_0_14px_rgba(77,238,234,0.85),inset_0_0_8px_rgba(77,238,234,0.5)]'
                          : 'w-[14px] h-[14px] border-[#7dd3fc]/35'
                      }`}
                    >
                      {isActive && (
                        <span className="w-2 h-2 rounded-full bg-[#e0faff] shadow-[0_0_8px_#fff]" />
                      )}
                    </span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => cycleTab(1)}
              aria-label="Next tab"
              className="font-orbitron text-[10px] font-bold text-[#030914] bg-[#94d2f0]/75 px-1.5 py-0.5 rounded-[4px] tracking-[0.08em] shadow-[0_0_10px_rgba(56,189,248,0.35)] hover:bg-[#bae6fd] transition-colors"
            >
              RB
            </button>
          </div>
        </header>

        {/* Middle Row */}
        <main className="flex-1 flex flex-col md:flex-row items-center justify-between gap-6 relative py-3">
          {/* Left Hero Caption */}
          <section className="self-start md:mt-5 max-w-[340px] pointer-events-none">
            <div
              className="inline-flex items-center gap-1.5 font-orbitron text-[10px] font-bold tracking-[0.18em] px-2.5 py-1 holo-clip-slant-sm mb-2 border"
              style={{
                color: heroData.accentCss,
                borderColor: heroData.theme === 'cyan' ? 'rgba(77,238,234,0.45)' : 'rgba(251,191,36,0.45)',
                background: heroData.theme === 'cyan' ? 'rgba(6,26,46,0.72)' : 'rgba(32,16,8,0.72)',
              }}
            >
              {isThoran ? (
                <Zap className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Rocket className="w-3 h-3" aria-hidden="true" />
              )}
              <span>{heroData.role}</span>
            </div>
            <h1
              className="font-orbitron text-[28px] sm:text-[34px] font-extrabold tracking-[0.1em] leading-[1.05] text-[#f0fbff]"
              style={{ textShadow: `0 0 24px ${heroData.glowRgba}` }}
            >
              {heroData.name}
            </h1>
            <p className="mt-2 text-[15px] leading-[1.38] text-[#cbe6f8]/80 font-medium">
              {heroData.desc}
            </p>
          </section>

          {/* Right Angled Tron Selector Cluster */}
          <aside className="relative w-full max-w-[400px] flex flex-col items-end gap-3 pointer-events-auto md:pr-3">
            {/* Decorative Hex Grid SVG */}
            <svg
              aria-hidden="true"
              className="hidden md:block absolute -right-4 -top-9 w-[240px] h-[360px] opacity-40 pointer-events-none -z-10"
              viewBox="0 0 240 360"
              fill="none"
            >
              <g stroke={heroData.accentCss} strokeWidth="1" opacity="0.55">
                <polygon points="120,20 155,40 155,80 120,100 85,80 85,40" />
                <polygon points="190,60 225,80 225,120 190,140 155,120 155,80" />
                <polygon points="120,100 155,120 155,160 120,180 85,160 85,120" />
                <polygon points="190,140 225,160 225,200 190,220 155,200 155,160" />
                <polygon points="120,180 155,200 155,240 120,260 85,240 85,200" />
                <polygon points="190,220 225,240 225,280 190,300 155,280 155,240" />
                <polygon points="120,260 155,280 155,320 120,340 85,320 85,280" />
              </g>
            </svg>

            {/* Glowing Skewed Bracket */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute -left-5 -top-3 -bottom-3 w-7 border-l-2 border-t-2 border-b-2 -skew-y-6 pointer-events-none transition-colors"
              style={{
                borderColor: heroData.accentCss,
                filter: `drop-shadow(0 0 8px ${heroData.glowRgba})`,
              }}
            />

            <div
              aria-hidden="true"
              className="self-center text-sm opacity-85 tracking-[0.2em]"
              style={{ color: heroData.accentCss, textShadow: `0 0 10px ${heroData.glowRgba}` }}
            >
              ⌃
            </div>

            <div className="w-full flex flex-col gap-3">
              {HOLO_HERO_LIST.map((hero, idx) => {
                const isSelected = selectedHero === hero.id;
                const isAmber = hero.theme === 'amber';
                const keyChar = idx === 0 ? 'A' : 'B';

                return (
                  <button
                    key={hero.id}
                    id={`card-${hero.id}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectHero(hero.id)}
                    className={`w-full text-left px-5 py-3.5 holo-clip-slant-lg border-[1.5px] flex items-center justify-between transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7df9ff] ${
                      isSelected
                        ? 'text-white md:-translate-x-3 md:scale-[1.03]'
                        : 'bg-[#061628]/70 border-[#4deeea]/40 text-[#d2f0ff]/85 hover:bg-[#0e3052]/80 hover:border-[#6ef5f5] md:hover:-translate-x-1.5'
                    }`}
                    style={
                      isSelected
                        ? isAmber
                          ? {
                              background:
                                'linear-gradient(90deg, rgba(245,158,11,0.34) 0%, rgba(120,40,28,0.72) 100%)',
                              borderColor: '#fbbf24',
                              boxShadow:
                                '0 0 24px rgba(251,191,36,0.42), inset 0 0 18px rgba(251,191,36,0.22)',
                            }
                          : {
                              background:
                                'linear-gradient(90deg, rgba(56,214,235,0.34) 0%, rgba(15,76,117,0.72) 100%)',
                              borderColor: '#7df9ff',
                              boxShadow:
                                '0 0 24px rgba(77,238,234,0.45), inset 0 0 18px rgba(77,238,234,0.25)',
                            }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-6 h-6 rounded-full border-[1.5px] grid place-items-center font-orbitron text-[11px] font-bold shrink-0 ${
                          isSelected
                            ? isAmber
                              ? 'bg-[#fef3c7] text-[#2d0a04] border-white shadow-[0_0_10px_#fbbf24]'
                              : 'bg-[#e0fbff] text-[#030914] border-white shadow-[0_0_10px_#7df9ff]'
                            : 'border-[#7df9ff]/60 text-[#7df9ff] bg-[#030f1c]/70'
                        }`}
                      >
                        {keyChar}
                      </span>
                      <div>
                        <div className="font-orbitron text-[15px] sm:text-[16px] font-bold tracking-[0.14em]">
                          {hero.name}
                        </div>
                        <div className="text-[12px] tracking-[0.1em] text-[#a5e1f8]/75 uppercase">
                          {hero.shortSub}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Loadout / Specs Detail Panel */}
            <div
              className="w-full px-4 py-3.5 bg-[#04101e]/85 border holo-clip-slant flex flex-col gap-2"
              style={{
                borderColor: heroData.theme === 'cyan' ? 'rgba(77,238,234,0.32)' : 'rgba(251,191,36,0.35)',
              }}
            >
              <div
                className="flex items-center justify-between font-orbitron text-[10.5px] tracking-[0.16em] border-b pb-1.5"
                style={{
                  color: heroData.accentBrightCss,
                  borderColor:
                    heroData.theme === 'cyan' ? 'rgba(77,238,234,0.18)' : 'rgba(251,191,36,0.2)',
                }}
              >
                <span>{detailTitle}</span>
                <span>{heroData.weaponName}</span>
              </div>
              {detailRows.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between text-[14px]">
                  <span
                    className="font-orbitron text-[10.5px] font-bold tracking-[0.08em]"
                    style={{ color: heroData.accentCss }}
                  >
                    {k}
                  </span>
                  <span className="text-[#e2f5ff] font-semibold">{v}</span>
                </div>
              ))}
            </div>

            <div
              aria-hidden="true"
              className="self-center text-sm opacity-85 tracking-[0.2em]"
              style={{ color: heroData.accentCss, textShadow: `0 0 10px ${heroData.glowRgba}` }}
            >
              ⌄
            </div>
          </aside>
        </main>

        {/* Bottom Bar */}
        <footer className="flex flex-wrap items-center justify-between gap-3 pointer-events-auto">
          <button
            id="btn-back-to-comic"
            type="button"
            onClick={onRevisitComic}
            className="inline-flex items-center gap-2.5 px-5 py-2.5 font-orbitron text-[11px] sm:text-[12px] font-bold tracking-[0.14em] border-[1.5px] border-[#4deeea]/45 bg-[#051424]/85 text-[#cceeff] holo-clip-slant-sm transition-colors hover:bg-[#103050]/90 hover:border-[#7df9ff] hover:text-white whitespace-nowrap"
          >
            <span className="w-5 h-5 rounded-full border border-[#7df9ff]/60 grid place-items-center text-[10px] text-[#7df9ff] bg-[#030f1c]/70">
              B
            </span>
            <span>REVISIT COMIC</span>
          </button>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <div className="inline-flex items-center border border-[#4deeea]/40 bg-[#051424]/85 holo-clip-slant-sm overflow-hidden">
              <button
                type="button"
                onClick={() => onSelectLevel(1)}
                className={`px-3 py-2 font-orbitron text-[10px] font-bold tracking-[0.12em] transition-colors ${
                  selectedLevel === 1
                    ? 'bg-[#22b8cf]/35 text-white'
                    : 'text-[#a5e1f8]/65 hover:text-white'
                }`}
              >
                LVL 1: LAB
              </button>
              <button
                type="button"
                onClick={() => onSelectLevel(2)}
                className={`px-3 py-2 font-orbitron text-[10px] font-bold tracking-[0.12em] transition-colors ${
                  selectedLevel === 2
                    ? 'bg-[#22b8cf]/35 text-white'
                    : 'text-[#a5e1f8]/65 hover:text-white'
                }`}
              >
                LVL 2: CITY
              </button>
            </div>
            <span
              id="selected-hero-label"
              className="font-orbitron text-[11px] tracking-[0.14em] text-[#a5e1f8]/80 whitespace-nowrap"
            >
              SELECTED:{' '}
              <strong style={{ color: heroData.accentBrightCss }}>{heroData.name}</strong>
            </span>
            <button
              id="btn-confirm-hero"
              type="button"
              onClick={onConfirmHero}
              className="inline-flex items-center gap-2 px-6 py-2.5 font-orbitron text-[11px] sm:text-[12px] font-bold tracking-[0.14em] holo-clip-slant-sm border-[1.5px] transition-all hover:scale-[1.03] active:scale-[0.98] whitespace-nowrap"
              style={
                isThoran
                  ? {
                      background: 'linear-gradient(90deg, #38d6eb 0%, #22b8cf 100%)',
                      color: '#02101d',
                      borderColor: '#a5f3fc',
                      boxShadow: '0 0 22px rgba(56,214,235,0.5)',
                    }
                  : {
                      background: 'linear-gradient(90deg, #fbbf24 0%, #f59e0b 100%)',
                      color: '#1c0d02',
                      borderColor: '#fde68a',
                      boxShadow: '0 0 22px rgba(251,191,36,0.48)',
                    }
              }
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>CONFIRM HERO</span>
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}
