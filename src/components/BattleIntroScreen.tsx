import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FastForward, Swords } from 'lucide-react';
import { resolveAreaBgImage } from '../data/worldData';
import { AreaDef, HeroDef, LevelDef, MonsterDef } from '../types/game';
import { soundEngine } from '../utils/audioEngine';
import {
  buildBattleEnvironment3D,
  resolveBattleBiome,
} from './BattleEnvironment3D';
import {
  buildHero3D,
  buildMonster3D,
  detectSoftwareWebGL,
  detectWebGLSupport,
  updateCharacterRigAnimation,
} from './Character3D';
import { HeroPortraitSvg, MonsterBadgeSvg } from './CharacterSvg';

interface BattleIntroScreenProps {
  area: AreaDef;
  level: LevelDef;
  hero: HeroDef;
  equippedAccessory?: string | null;
  monster: MonsterDef;
  reducedMotion: boolean;
  animationQuality: 'penuh' | 'hemat';
  onComplete: () => void;
}

type IntroPhase = 'entry' | 'faceoff' | 'start';

interface DustParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
}

const MAX_DUST = 72;
const HERO_TARGET_X = -2.52;
const HERO_TARGET_Z = 0.58;
const HERO_START_X = -8.2;
const HERO_START_Z = 2.65;
const MONSTER_X = 2.52;
const MONSTER_Z = -0.58;
const HERO_ROT_Y = Math.PI * 0.46;
const MONSTER_ROT_Y = -Math.PI * 0.38;

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

export const BattleIntroScreen: React.FC<BattleIntroScreenProps> = ({
  area,
  level,
  hero,
  equippedAccessory = null,
  monster,
  reducedMotion,
  animationQuality,
  onComplete,
}) => {
  const [useFallback2D, setUseFallback2D] = useState<boolean>(() => !detectWebGLSupport());
  const [phase, setPhase] = useState<IntroPhase>('entry');
  const [entered, setEntered] = useState(false);
  const [exiting, setExiting] = useState(false);

  const webglMountRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onCompleteRef.current();
    }, 180);
  }, []);

  // Smooth fade-in from WorldMapScreen
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Keyboard skip (Escape / Space / Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        soundEngine.playMenuClick();
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finishIntro]);

  // Fallback 2D timeline when WebGL is unsupported
  useEffect(() => {
    if (!useFallback2D) return;
    soundEngine.playEncounterWhoosh();
    const t1 = window.setTimeout(() => {
      setPhase('faceoff');
      soundEngine.playEncounterSting();
    }, reducedMotion ? 550 : 1800);
    const t2 = window.setTimeout(() => {
      setPhase('start');
    }, reducedMotion ? 1150 : 3300);
    const t3 = window.setTimeout(() => {
      finishIntro();
    }, reducedMotion ? 1700 : 4100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [useFallback2D, reducedMotion, finishIntro]);

  // Main 3D Cinematic Intro Scene
  useEffect(() => {
    if (useFallback2D) return;
    const mount = webglMountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const biome = resolveBattleBiome(area.id, area.bgImage);

    const scene = new THREE.Scene();
    const width = Math.max(300, mount.clientWidth);
    const height = Math.max(200, mount.clientHeight);
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 110);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: false,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setUseFallback2D(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const env = buildBattleEnvironment3D(scene, biome, {
      isSoftwareGl,
      maxAnisotropy,
      heroBaseX: HERO_TARGET_X,
      heroBaseZ: HERO_TARGET_Z,
      monsterBaseX: MONSTER_X,
      monsterBaseZ: MONSTER_Z,
    });

    // Build Hero & Monster 3D models matching BattleArenaScreen 100%
    const heroRig = buildHero3D(hero, equippedAccessory);
    heroRig.root.position.set(
      reducedMotion ? HERO_TARGET_X : HERO_START_X,
      0,
      reducedMotion ? HERO_TARGET_Z : HERO_START_Z
    );
    heroRig.root.rotation.y = HERO_ROT_Y;
    scene.add(heroRig.root);

    const monsterRig = buildMonster3D(monster);
    monsterRig.root.position.set(MONSTER_X, 0, MONSTER_Z);
    monsterRig.root.rotation.y = MONSTER_ROT_Y;
    scene.add(monsterRig.root);

    // 3D Instanced Footstep & Landing Dust Particles
    const dustColor =
      biome === 'forest'
        ? '#bbf7d0'
        : biome === 'cavern'
        ? '#c4b5fd'
        : biome === 'peaks'
        ? '#f1f5f9'
        : biome === 'castle'
        ? '#fed7aa'
        : '#bae6fd';

    const dustGeo = new THREE.DodecahedronGeometry(1, 0);
    const dustMat = new THREE.MeshStandardMaterial({
      color: dustColor,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, MAX_DUST);
    dustMesh.frustumCulled = false;
    dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(dustMesh);

    const dustPool: DustParticle[] = Array.from({ length: MAX_DUST }, () => ({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.5,
      size: 0.12,
    }));

    const spawnDustBurst = (x: number, z: number, count: number, power = 1) => {
      if (reducedMotion) return;
      const limit = animationQuality === 'hemat' ? Math.ceil(count * 0.55) : count;
      let spawned = 0;
      for (let i = 0; i < MAX_DUST && spawned < limit; i++) {
        const p = dustPool[i];
        if (p.active) continue;
        p.active = true;
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.45 + Math.random() * 1.15) * power;
        p.pos.set(x + (Math.random() - 0.5) * 0.25, 0.08, z + (Math.random() - 0.5) * 0.25);
        p.vel.set(Math.cos(ang) * spd - 0.45, 0.55 + Math.random() * 0.85, Math.sin(ang) * spd);
        p.maxLife = 0.36 + Math.random() * 0.28;
        p.life = p.maxLife;
        p.size = (0.09 + Math.random() * 0.11) * power;
        spawned++;
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Play initial encounter whoosh audio cue
    soundEngine.playEncounterWhoosh();

    // Timeline milestones (shortened smoothly for reducedMotion)
    const phase1End = reducedMotion ? 0.55 : 2.15;
    const phase2End = reducedMotion ? 1.25 : 3.7;
    const totalDuration = reducedMotion ? 1.85 : 4.35;

    // Pre-allocated scratch math helpers (zero GC inside animation loop)
    const dummy = new THREE.Object3D();
    const camPos = new THREE.Vector3(-5.8, 1.42, 6.2);
    const camLook = new THREE.Vector3(-4.5, 1.15, 1.8);
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    // Hide unused dust instances initially
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < MAX_DUST; i++) {
      dustMesh.setMatrixAt(i, dummy.matrix);
    }
    dustMesh.instanceMatrix.needsUpdate = true;

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let stepAccum = 0;
    let stepIndex = 0;
    let currentPhase: IntroPhase = 'entry';
    let landingBurstDone = false;
    let monsterTauntTimer = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      // Update Biome 3D Environment
      env.update(elapsed, dt, { reducedMotion, quality: animationQuality });

      // Phase transitions & Audio cues
      if (elapsed >= phase1End && currentPhase === 'entry') {
        currentPhase = 'faceoff';
        setPhase('faceoff');
        monsterTauntTimer = 0.65;
        if (!landingBurstDone) {
          landingBurstDone = true;
          spawnDustBurst(HERO_TARGET_X, HERO_TARGET_Z, 16, 1.25);
          soundEngine.playFootstep(0.88);
          window.setTimeout(() => {
            if (!disposed) soundEngine.playEncounterSting();
          }, 120);
        }
      } else if (elapsed >= phase2End && currentPhase === 'faceoff') {
        currentPhase = 'start';
        setPhase('start');
        env.impactLight.position.set(0, 2.2, 0.5);
        env.impactLight.color.set('#fde047');
        env.impactLight.intensity = 6.5;
      }

      if (env.impactLight.intensity > 0.05) {
        env.impactLight.intensity = THREE.MathUtils.damp(env.impactLight.intensity, 0, 7, dt);
      }

      // =====================================================================
      // 1. HERO ENTRANCE STRIDE -> STANCE ANIMATION
      // =====================================================================
      if (elapsed < phase1End && !reducedMotion) {
        const u = easeOutCubic(elapsed / phase1End);
        const hx = THREE.MathUtils.lerp(HERO_START_X, HERO_TARGET_X, u);
        // Subtle inward curved arc along Z as hero sprints onto the pedestal
        const hz =
          THREE.MathUtils.lerp(HERO_START_Z, HERO_TARGET_Z, u) + Math.sin(u * Math.PI) * 0.42;

        heroRig.root.position.set(hx, 0, hz);

        // Face running tangent while sprinting, smoothly turning to Monster on arrival
        const runHeading = Math.atan2(HERO_TARGET_X - HERO_START_X, HERO_TARGET_Z - HERO_START_Z);
        const turnBlend = Math.max(0, (u - 0.72) / 0.28);
        heroRig.root.rotation.y = THREE.MathUtils.lerp(runHeading, HERO_ROT_Y, turnBlend);

        // Athletic running stride bounce, forward lean & weapon pump
        const strideFade = 1 - Math.max(0, (u - 0.85) / 0.15);
        const strideWave = Math.sin(elapsed * 14.5);
        const strideHop = Math.abs(strideWave) * 0.28 * strideFade;
        heroRig.bodyGroup.position.y = heroRig.baseY + strideHop;
        heroRig.bodyGroup.rotation.z = -0.17 * strideFade + strideWave * 0.05 * strideFade;
        heroRig.bodyGroup.rotation.x = 0.08 * strideFade;
        heroRig.bodyGroup.scale.set(
          heroRig.baseScale * (1 + strideHop * 0.14),
          heroRig.baseScale * (1 - strideHop * 0.1),
          heroRig.baseScale
        );
        if (heroRig.weaponGroup) {
          heroRig.weaponGroup.rotation.x = strideWave * 0.45 * strideFade;
        }
        if (heroRig.auraGroup) {
          heroRig.auraGroup.rotation.y += dt * 1.4;
        }
        heroRig.contactShadow.scale.setScalar(Math.max(0.55, 1 - strideHop * 0.9));

        // Footstep dust & audio trigger on stride cadence
        stepAccum += dt;
        if (stepAccum >= 0.28 && u < 0.92) {
          stepAccum = 0;
          stepIndex++;
          spawnDustBurst(hx - 0.2, hz + 0.1, 6, 0.85);
          soundEngine.playFootstep(stepIndex % 2 === 0 ? 1.06 : 0.94);
        }
      } else {
        // Planted into ready battle stance facing the Monster
        heroRig.root.rotation.y = THREE.MathUtils.damp(heroRig.root.rotation.y, HERO_ROT_Y, 9, dt);
        updateCharacterRigAnimation(heroRig, {
          pose: 'idle',
          poseTimer: 0,
          poseDuration: 0.45,
          hitFlash: 0,
          time: elapsed,
          dt,
          reducedMotion,
          facingDir: 1,
          baseX: HERO_TARGET_X,
          baseZ: HERO_TARGET_Z,
          lungeZ: -0.5,
          entryOffsetX: 0,
          shieldVisible: false,
        });
      }

      // =====================================================================
      // 2. MONSTER IDLE & FACE-OFF INTIMIDATION FLARE
      // =====================================================================
      if (monsterTauntTimer > 0) {
        monsterTauntTimer = Math.max(0, monsterTauntTimer - dt);
      }
      updateCharacterRigAnimation(monsterRig, {
        pose: monsterTauntTimer > 0 && !reducedMotion ? 'attack' : 'idle',
        poseTimer: monsterTauntTimer,
        poseDuration: 0.65,
        hitFlash: 0,
        time: elapsed,
        dt,
        reducedMotion,
        facingDir: -1,
        baseX: MONSTER_X,
        baseZ: MONSTER_Z,
        lungeZ: 0.32,
        entryOffsetX: 0,
        shieldVisible: false,
      });

      // =====================================================================
      // 3. UPDATE 3D FOOTSTEP DUST PARTICLES
      // =====================================================================
      let dustDirty = false;
      for (let i = 0; i < MAX_DUST; i++) {
        const p = dustPool[i];
        if (!p.active) continue;
        dustDirty = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          dummy.position.set(0, -100, 0);
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          dustMesh.setMatrixAt(i, dummy.matrix);
        } else {
          p.vel.y -= 1.8 * dt;
          p.pos.addScaledVector(p.vel, dt);
          if (p.pos.y < 0.05) p.pos.y = 0.05;
          const ratio = p.life / p.maxLife;
          dummy.position.copy(p.pos);
          dummy.rotation.set(elapsed * 2 + i, elapsed * 1.5, i);
          dummy.scale.setScalar(p.size * (0.45 + (1 - ratio) * 0.9) * ratio);
          dummy.updateMatrix();
          dustMesh.setMatrixAt(i, dummy.matrix);
        }
      }
      if (dustDirty) {
        dustMesh.instanceMatrix.needsUpdate = true;
      }

      // =====================================================================
      // 4. CINEMATIC 3-PHASE CAMERA CHOREOGRAPHY
      // =====================================================================
      const aspect = Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight);
      const finalCamZ = aspect < 1.8 ? 10.2 : 8.65;

      if (reducedMotion) {
        targetPos.set(0, 2.52, finalCamZ);
        targetLook.set(0, 1.46, 0);
      } else if (elapsed < phase1End) {
        // Phase 1: Low-angle sweeping arena reveal tracking Hero's dash onto the pedestal
        const p = easeInOutQuad(elapsed / phase1End);
        targetPos.set(
          THREE.MathUtils.lerp(-5.6, -3.5, p),
          THREE.MathUtils.lerp(1.45, 1.78, p),
          THREE.MathUtils.lerp(6.4, 5.2, p)
        );
        targetLook.set(
          THREE.MathUtils.lerp(heroRig.root.position.x + 1.4, -0.4, p),
          THREE.MathUtils.lerp(1.15, 1.38, p),
          THREE.MathUtils.lerp(heroRig.root.position.z - 0.5, 0.0, p)
        );
      } else if (elapsed < phase2End) {
        // Phase 2: Dramatic over-the-shoulder -> mid-arena Hero vs Monster confrontation sweep
        const p = easeInOutQuad((elapsed - phase1End) / (phase2End - phase1End));
        targetPos.set(
          THREE.MathUtils.lerp(-3.4, 1.15, p),
          THREE.MathUtils.lerp(1.78, 2.25, p),
          THREE.MathUtils.lerp(5.1, 7.2, p)
        );
        targetLook.set(
          THREE.MathUtils.lerp(0.65, 0.15, p),
          THREE.MathUtils.lerp(1.42, 1.48, p),
          THREE.MathUtils.lerp(-0.25, 0.0, p)
        );
      } else {
        // Phase 3: Seamless settle directly into BattleArenaScreen's establishing camera framing
        const p = easeOutCubic((elapsed - phase2End) / Math.max(0.1, totalDuration - phase2End));
        targetPos.set(
          THREE.MathUtils.lerp(1.15, 0, p),
          THREE.MathUtils.lerp(2.25, 2.52, p),
          THREE.MathUtils.lerp(7.2, finalCamZ, p)
        );
        targetLook.set(
          THREE.MathUtils.lerp(0.15, 0, p),
          THREE.MathUtils.lerp(1.48, 1.46, p),
          0
        );
      }

      const lambda = reducedMotion ? 10 : 4.8;
      camPos.x = THREE.MathUtils.damp(camPos.x, targetPos.x, lambda, dt);
      camPos.y = THREE.MathUtils.damp(camPos.y, targetPos.y, lambda, dt);
      camPos.z = THREE.MathUtils.damp(camPos.z, targetPos.z, lambda, dt);
      camLook.x = THREE.MathUtils.damp(camLook.x, targetLook.x, lambda, dt);
      camLook.y = THREE.MathUtils.damp(camLook.y, targetLook.y, lambda, dt);
      camLook.z = THREE.MathUtils.damp(camLook.z, targetLook.z, lambda, dt);

      camera.position.copy(camPos);
      camera.lookAt(camLook);

      renderer.render(scene, camera);

      if (elapsed >= totalDuration) {
        finishIntro();
        return;
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const ro = new ResizeObserver(() => {
      if (disposed || !mount) return;
      const w = Math.max(300, mount.clientWidth);
      const h = Math.max(200, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(mount);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      scene.remove(heroRig.root);
      scene.remove(monsterRig.root);
      heroRig.dispose();
      monsterRig.dispose();
      env.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [useFallback2D, area.id, area.bgImage, hero, equippedAccessory, monster, reducedMotion, animationQuality, finishIntro]);

  const isBoss = monster.tier === 'boss';

  return (
    <div
      className={`fixed inset-0 z-50 bg-slate-950 text-slate-100 overflow-hidden select-none transition-opacity duration-200 ${
        entered && !exiting ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Full-Viewport 3D Cinematic Entrance Canvas OR Automatic 2D Fallback */}
      {!useFallback2D ? (
        <div ref={webglMountRef} className="absolute inset-0 z-0" />
      ) : (
        <div
          className="absolute inset-0 z-0 flex items-center justify-around px-8"
          style={{ background: area.fallbackGradient }}
        >
          <img
            src={resolveAreaBgImage(area.bgImage)}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
          />
          <div
            className={`relative z-10 transition-all duration-700 ${
              phase === 'entry' ? '-translate-x-24 opacity-40' : 'translate-x-0 opacity-100'
            }`}
          >
            <HeroPortraitSvg heroId={hero.id} className="w-36 h-36 sm:w-44 sm:h-44" />
          </div>
          <div className="relative z-10">
            <MonsterBadgeSvg
              archetype={monster.archetype}
              className={isBoss ? 'w-44 h-44 sm:w-52 sm:h-52' : 'w-36 h-36 sm:w-44 sm:h-44'}
            />
          </div>
        </div>
      )}

      {/* Subtle Cinematic Letterbox Strips (solid dark edges, zero backdrop-blur over WebGL) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-14 sm:h-16 bg-gradient-to-b from-slate-950/90 to-transparent z-10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-32 sm:h-36 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-transparent z-10"
      />

      {/* Top-Left Region Subtitle & Top-Right Subtle Skip Button */}
      <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between gap-4">
        <div className="pointer-events-none">
          <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
            {area.name}
          </div>
          <div className="text-sm sm:text-base font-display font-bold text-white drop-shadow-[0_2px_6px_rgba(2,6,23,0.9)]">
            {level.name}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playMenuClick();
            finishIntro();
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-950/85 hover:bg-slate-800 border border-slate-700 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer"
        >
          <span>Lewati</span>
          <FastForward className="w-3.5 h-3.5 text-amber-300" />
        </button>
      </div>

      {/* Phase 2 & 3: Clean Non-Intrusive RPG Encounter Banner (Lower Third) */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-7 sm:bottom-10 z-20 flex flex-col items-center px-4 text-center transition-all duration-500 ${
          phase === 'entry'
            ? 'opacity-0 translate-y-4'
            : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="max-w-2xl w-full rounded-2xl bg-slate-950/88 border border-slate-700/90 px-6 py-4 shadow-2xl">
          <div className="flex items-center justify-center gap-2 text-[11px] uppercase tracking-[0.2em] font-bold text-slate-300 mb-1.5">
            <span>{area.name}</span>
            <span className="text-slate-600">·</span>
            <span className={isBoss ? 'text-rose-400' : 'text-sky-300'}>
              {isBoss ? 'Pertarungan Bos Wilayah' : 'Pertarungan Arena'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 font-display">
            <span className="text-xl sm:text-2xl md:text-3xl font-extrabold text-sky-300">
              {hero.name}
            </span>
            <span className="inline-flex items-center gap-1 text-sm sm:text-base font-black text-amber-400 tracking-widest">
              <Swords className="w-4 h-4 sm:w-5 sm:h-5" />
              VS
            </span>
            <span className="text-xl sm:text-2xl md:text-3xl font-extrabold text-rose-300">
              {monster.name}
            </span>
          </div>

          <div
            className={`mt-2 font-display font-black tracking-[0.26em] text-sm sm:text-base transition-all duration-300 ${
              phase === 'start'
                ? 'text-amber-300 scale-110'
                : 'text-slate-200 scale-100'
            }`}
          >
            {phase === 'start' ? 'MULAI!' : 'BERSIAP!'}
          </div>
        </div>
      </div>
    </div>
  );
};
