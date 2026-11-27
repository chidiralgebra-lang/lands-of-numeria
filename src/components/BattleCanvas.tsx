import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AttackStyle, HeroDef, MonsterDef } from '../types/game';
import {
  BattleLightingRig,
  BattlePose,
  buildHero3D,
  buildMonster3D,
  CharacterRig3D,
  createBattleLightingRig,
  createProjectile3D,
  detectSoftwareWebGL,
  detectWebGLSupport,
  disposeObject3D,
  updateCharacterRigAnimation,
} from './Character3D';
import { HeroPortraitSvg, MonsterBadgeSvg } from './CharacterSvg';

export interface BattleCanvasHandle {
  triggerHeroAttack: (damage: number, style: AttackStyle, isCrit?: boolean) => void;
  triggerMonsterAttack: (damage: number, shielded?: boolean) => void;
  triggerVictory: () => void;
  triggerDefeat: () => void;
  resetPose: () => void;
}

interface BattleCanvasProps {
  hero: HeroDef;
  equippedAccessory?: string | null;
  monster: MonsterDef;
  bgImage: string;
  fallbackGradient: string;
  accentColor: string;
  reducedMotion: boolean;
  animationQuality: 'penuh' | 'hemat';
  shieldActive?: boolean;
}

interface ActiveProjectile {
  mesh: THREE.Group;
  from: THREE.Vector3;
  to: THREE.Vector3;
  arcHeight: number;
  elapsed: number;
  duration: number;
  spinSpeed: number;
  onImpact: () => void;
}

interface SparkParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
}

interface ImpactRing {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  elapsed: number;
  duration: number;
  maxScale: number;
}

interface FloatingTextSlot {
  active: boolean;
  text: string;
  color: string;
  isCrit: boolean;
  worldPos: THREE.Vector3;
  vy: number;
  life: number;
  maxLife: number;
}

interface FallbackFloater {
  id: number;
  text: string;
  color: string;
  side: 'hero' | 'monster';
  isCrit?: boolean;
}

const MAX_SPARKS = 140;
const MAX_MOTES = 32;
const FLOAT_SLOT_COUNT = 8;
const HERO_ROT_Y = Math.PI * 0.42;
const MONSTER_ROT_Y = -Math.PI * 0.42;

function getProjectileColor(style: AttackStyle, hero: HeroDef): string {
  if (style === 'tebasan') return '#fbbf24';
  if (style === 'panah_cahaya') return '#34d399';
  if (style === 'mantra_angka') return '#a78bfa';
  return hero.accentColor || '#38bdf8';
}

export const BattleCanvas = forwardRef<BattleCanvasHandle, BattleCanvasProps>(
  (
    {
      hero,
      equippedAccessory = null,
      monster,
      bgImage,
      fallbackGradient,
      accentColor,
      reducedMotion,
      animationQuality,
      shieldActive = false,
    },
    ref
  ) => {
    const [useFallback2D, setUseFallback2D] = useState<boolean>(() => !detectWebGLSupport());
    const [bgLoadError, setBgLoadError] = useState(false);

    // Fallback 2D combat states (only active when WebGL is unavailable or lost)
    const [fbHeroPose, setFbHeroPose] = useState<BattlePose>('idle');
    const [fbMonsterPose, setFbMonsterPose] = useState<BattlePose>('idle');
    const [fbFloaters, setFbFloaters] = useState<FallbackFloater[]>([]);

    const stageRef = useRef<HTMLDivElement | null>(null);
    const webglMountRef = useRef<HTMLDivElement | null>(null);
    const floatSlotRefs = useRef<(HTMLDivElement | null)[]>([]);

    // Live prop refs read inside animation loop (avoids recreating WebGL renderer on prop changes)
    const heroRef = useRef<HeroDef>(hero);
    const accessoryRef = useRef<string | null>(equippedAccessory);
    const monsterRef = useRef<MonsterDef>(monster);
    const accentRef = useRef<string>(accentColor);
    const reducedMotionRef = useRef<boolean>(reducedMotion);
    const qualityRef = useRef<'penuh' | 'hemat'>(animationQuality);
    const shieldActiveRef = useRef<boolean>(shieldActive);
    const useFallbackRef = useRef<boolean>(useFallback2D);

    heroRef.current = hero;
    accessoryRef.current = equippedAccessory;
    monsterRef.current = monster;
    accentRef.current = accentColor;
    reducedMotionRef.current = reducedMotion;
    qualityRef.current = animationQuality;
    shieldActiveRef.current = shieldActive;
    useFallbackRef.current = useFallback2D;

    // Reset bg error when bgImage changes
    useEffect(() => {
      setBgLoadError(false);
    }, [bgImage]);

    // Shared mutable combat & 3D scene state
    const simRef = useRef({
      scene: null as THREE.Scene | null,
      camera: null as THREE.PerspectiveCamera | null,
      renderer: null as THREE.WebGLRenderer | null,
      lightRig: null as BattleLightingRig | null,
      heroRig: null as CharacterRig3D | null,
      monsterRig: null as CharacterRig3D | null,
      sparkMesh: null as THREE.InstancedMesh | null,
      moteMesh: null as THREE.InstancedMesh | null,
      moteMaterial: null as THREE.MeshBasicMaterial | null,

      heroPose: 'idle' as BattlePose,
      heroPoseTimer: 0,
      heroPoseDuration: 0.45,
      heroHitFlash: 0,
      heroEntryX: -1.4,

      monsterPose: 'idle' as BattlePose,
      monsterPoseTimer: 0,
      monsterPoseDuration: 0.45,
      monsterHitFlash: 0,
      monsterEntryX: 1.4,

      shieldFlashTimer: 0,
      hitstopTimer: 0,
      shakeIntensity: 0,

      baseSpreadX: 2.55,
      baseCamZ: 8.4,
      baseCamY: 2.15,
      lookY: 1.5,

      pointerTargetX: 0,
      pointerTargetY: 0,
      pointerX: 0,
      pointerY: 0,

      projectiles: [] as ActiveProjectile[],
      rings: [] as ImpactRing[],
      sparks: Array.from({ length: MAX_SPARKS }, (): SparkParticle => ({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color('#ffffff'),
        life: 0,
        maxLife: 0.6,
        size: 0.1,
        gravity: 6.5,
      })),
      moteSeeds: Array.from({ length: MAX_MOTES }, (_, i) => ({
        x: ((i % 8) - 3.5) * 1.45 + Math.sin(i * 1.7) * 0.5,
        y: 0.35 + (i % 5) * 0.68,
        z: -1.8 + ((i * 37) % 10) * 0.36,
        phase: i * 0.91,
        speed: 0.45 + (i % 4) * 0.18,
        scale: 0.032 + (i % 3) * 0.015,
      })),
      floatSlots: Array.from({ length: FLOAT_SLOT_COUNT }, (): FloatingTextSlot => ({
        active: false,
        text: '',
        color: '#ffffff',
        isCrit: false,
        worldPos: new THREE.Vector3(),
        vy: 1.0,
        life: 0,
        maxLife: 1.0,
      })),
    });

    const spawnSparks = (
      originX: number,
      originY: number,
      originZ: number,
      colorHex: string,
      count: number,
      options?: { upward?: boolean; speedScale?: number; sizeScale?: number; gravity?: number }
    ) => {
      const sim = simRef.current;
      const effectiveCount =
        reducedMotionRef.current
          ? Math.min(8, Math.ceil(count * 0.35))
          : qualityRef.current === 'hemat'
          ? Math.ceil(count * 0.55)
          : count;
      const baseColor = new THREE.Color(colorHex);
      const speedScale = options?.speedScale ?? 1;
      const sizeScale = options?.sizeScale ?? 1;
      const gravity = options?.gravity ?? 6.8;
      let spawned = 0;

      for (let i = 0; i < sim.sparks.length && spawned < effectiveCount; i++) {
        const sp = sim.sparks[i];
        if (sp.active) continue;
        sp.active = true;
        sp.pos.set(
          originX + (Math.random() - 0.5) * 0.45,
          originY + (Math.random() - 0.5) * 0.45,
          originZ + (Math.random() - 0.5) * 0.35
        );
        const theta = Math.random() * Math.PI * 2;
        const speed = (1.6 + Math.random() * 3.8) * speedScale;
        if (options?.upward) {
          sp.vel.set(
            Math.cos(theta) * speed * 0.65,
            (1.9 + Math.random() * 2.9) * speedScale,
            Math.sin(theta) * speed * 0.55
          );
        } else {
          sp.vel.set(
            Math.cos(theta) * speed,
            (0.8 + Math.random() * 2.8) * speedScale,
            Math.sin(theta) * speed * 0.75
          );
        }
        sp.color.copy(baseColor);
        if (Math.random() > 0.55) {
          sp.color.lerp(new THREE.Color('#ffffff'), 0.45);
        }
        sp.maxLife = 0.42 + Math.random() * 0.42;
        sp.life = sp.maxLife;
        sp.size = (0.065 + Math.random() * 0.085) * sizeScale;
        sp.gravity = gravity;
        spawned++;
      }
    };

    const spawnImpactRing = (x: number, y: number, z: number, colorHex: string, maxScale = 1.6) => {
      const sim = simRef.current;
      if (!sim.scene || reducedMotionRef.current) return;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const geo = new THREE.RingGeometry(0.28, 0.44, 24);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z + 0.25);
      sim.scene.add(mesh);
      sim.rings.push({
        mesh,
        material: mat,
        elapsed: 0,
        duration: 0.36,
        maxScale,
      });
    };

    const spawnFloatingText = (
      text: string,
      color: string,
      side: 'hero' | 'monster',
      isCrit = false
    ) => {
      if (useFallbackRef.current) {
        const id = Date.now() + Math.random();
        setFbFloaters((prev) => [...prev.slice(-4), { id, text, color, side, isCrit }]);
        window.setTimeout(() => {
          setFbFloaters((prev) => prev.filter((f) => f.id !== id));
        }, 950);
        return;
      }

      const sim = simRef.current;
      const slot = sim.floatSlots.find((s) => !s.active) || sim.floatSlots[0];
      const rig = side === 'hero' ? sim.heroRig : sim.monsterRig;
      const worldX = rig ? rig.root.position.x : side === 'hero' ? -sim.baseSpreadX : sim.baseSpreadX;
      const worldY = rig ? Math.min(2.85, rig.headHeight + 0.32) : 2.35;

      slot.active = true;
      slot.text = text;
      slot.color = color;
      slot.isCrit = isCrit;
      slot.worldPos.set(worldX, worldY, 0.35);
      slot.vy = isCrit ? 1.15 : 0.92;
      slot.maxLife = isCrit ? 1.15 : 0.95;
      slot.life = slot.maxLife;

      const idx = sim.floatSlots.indexOf(slot);
      const el = floatSlotRefs.current[idx];
      if (el) {
        el.textContent = text;
        el.style.color = color;
        el.style.fontSize = isCrit ? '1.25rem' : '1.05rem';
      }
    };

    const clearProjectiles = () => {
      const sim = simRef.current;
      for (const proj of sim.projectiles) {
        sim.scene?.remove(proj.mesh);
        disposeObject3D(proj.mesh);
      }
      sim.projectiles.length = 0;

      for (const ring of sim.rings) {
        sim.scene?.remove(ring.mesh);
        ring.mesh.geometry.dispose();
        ring.material.dispose();
      }
      sim.rings.length = 0;
    };

    useImperativeHandle(ref, () => ({
      triggerHeroAttack(damage: number, style: AttackStyle, isCrit = false) {
        if (useFallbackRef.current) {
          setFbHeroPose('attack');
          window.setTimeout(() => {
            setFbMonsterPose('hit');
            spawnFloatingText(
              isCrit ? `KRITIS! -${damage}` : `-${damage}`,
              isCrit ? '#fde047' : '#ffffff',
              'monster',
              isCrit
            );
          }, 180);
          window.setTimeout(() => {
            setFbHeroPose('idle');
            setFbMonsterPose('idle');
          }, 560);
          return;
        }

        const sim = simRef.current;
        const heroX = sim.heroRig ? sim.heroRig.root.position.x : -sim.baseSpreadX;
        const monsterX = sim.monsterRig ? sim.monsterRig.root.position.x : sim.baseSpreadX;
        const projColor = getProjectileColor(style, heroRef.current);

        sim.heroPose = 'attack';
        sim.heroPoseDuration = 0.52;
        sim.heroPoseTimer = 0.52;

        // Cast sparks from hero weapon
        spawnSparks(heroX + 0.75, 1.35, 0.25, projColor, 10, { speedScale: 0.7, gravity: 2.5 });

        const onImpact = () => {
          if (sim.monsterPose !== 'defeat') {
            sim.monsterPose = 'hit';
            sim.monsterPoseDuration = 0.44;
            sim.monsterPoseTimer = 0.44;
          }
          sim.monsterHitFlash = 0.3;
          sim.hitstopTimer = reducedMotionRef.current ? 0 : isCrit ? 0.055 : 0.035;
          sim.shakeIntensity = reducedMotionRef.current ? 0 : isCrit ? 0.34 : 0.18;

          const impactX = sim.monsterRig ? sim.monsterRig.root.position.x : sim.baseSpreadX;
          spawnSparks(impactX, 1.35, 0.2, isCrit ? '#fbbf24' : projColor, isCrit ? 34 : 22, {
            speedScale: isCrit ? 1.25 : 1.0,
            sizeScale: isCrit ? 1.2 : 1.0,
          });
          spawnImpactRing(impactX, 1.35, 0.2, isCrit ? '#fde047' : projColor, isCrit ? 2.15 : 1.55);
          spawnFloatingText(
            isCrit ? `KRITIS! -${damage}` : `-${damage}`,
            isCrit ? '#fde047' : '#ffffff',
            'monster',
            isCrit
          );
        };

        if (sim.scene) {
          const mesh = createProjectile3D(style, projColor, isCrit);
          const from = new THREE.Vector3(heroX + 0.85, 1.35, 0.2);
          const to = new THREE.Vector3(monsterX - 0.25, 1.35, 0.15);
          mesh.position.copy(from);
          sim.scene.add(mesh);
          sim.projectiles.push({
            mesh,
            from,
            to,
            arcHeight: style === 'panah_cahaya' ? 0.32 : style === 'tebasan' ? 0.22 : 0.85,
            elapsed: 0,
            duration: reducedMotionRef.current ? 0.16 : 0.3,
            spinSpeed: style === 'panah_cahaya' ? 2.5 : 11.5,
            onImpact,
          });
        } else {
          onImpact();
        }
      },

      triggerMonsterAttack(damage: number, shielded = false) {
        if (useFallbackRef.current) {
          setFbMonsterPose('attack');
          window.setTimeout(() => {
            if (!shielded) setFbHeroPose('hit');
            spawnFloatingText(
              shielded ? 'PERISAI!' : `-${damage}`,
              shielded ? '#38bdf8' : '#fb7185',
              'hero',
              false
            );
          }, 180);
          window.setTimeout(() => {
            setFbMonsterPose('idle');
            setFbHeroPose('idle');
          }, 560);
          return;
        }

        const sim = simRef.current;
        const heroX = sim.heroRig ? sim.heroRig.root.position.x : -sim.baseSpreadX;
        const monsterX = sim.monsterRig ? sim.monsterRig.root.position.x : sim.baseSpreadX;
        const blastColor = monsterRef.current.accentColor || '#fb7185';

        sim.monsterPose = 'attack';
        sim.monsterPoseDuration = 0.52;
        sim.monsterPoseTimer = 0.52;

        const onImpact = () => {
          const impactX = sim.heroRig ? sim.heroRig.root.position.x : -sim.baseSpreadX;
          if (shielded) {
            sim.shieldFlashTimer = 0.65;
            sim.shakeIntensity = reducedMotionRef.current ? 0 : 0.1;
            spawnSparks(impactX + 0.2, 1.25, 0.25, '#38bdf8', 26, { speedScale: 1.05 });
            spawnImpactRing(impactX + 0.2, 1.25, 0.25, '#38bdf8', 1.85);
            spawnFloatingText('PERISAI!', '#38bdf8', 'hero', false);
          } else {
            if (sim.heroPose !== 'defeat') {
              sim.heroPose = 'hit';
              sim.heroPoseDuration = 0.44;
              sim.heroPoseTimer = 0.44;
            }
            sim.heroHitFlash = 0.3;
            sim.hitstopTimer = reducedMotionRef.current ? 0 : 0.035;
            sim.shakeIntensity = reducedMotionRef.current ? 0 : 0.24;
            spawnSparks(impactX, 1.25, 0.2, '#fb7185', 22, { speedScale: 1.0 });
            spawnImpactRing(impactX, 1.25, 0.2, '#fb7185', 1.5);
            spawnFloatingText(`-${damage}`, '#fb7185', 'hero', false);
          }
        };

        if (sim.scene) {
          const mesh = createProjectile3D('monster_blast', blastColor, false);
          const from = new THREE.Vector3(monsterX - 0.85, 1.4, 0.2);
          const to = new THREE.Vector3(heroX + 0.25, 1.25, 0.15);
          mesh.position.copy(from);
          sim.scene.add(mesh);
          sim.projectiles.push({
            mesh,
            from,
            to,
            arcHeight: 0.72,
            elapsed: 0,
            duration: reducedMotionRef.current ? 0.16 : 0.32,
            spinSpeed: -10.5,
            onImpact,
          });
        } else {
          onImpact();
        }
      },

      triggerVictory() {
        if (useFallbackRef.current) {
          setFbHeroPose('victory');
          setFbMonsterPose('defeat');
          return;
        }
        const sim = simRef.current;
        sim.heroPose = 'victory';
        sim.heroPoseDuration = 1.6;
        sim.heroPoseTimer = 1.6;

        sim.monsterPose = 'defeat';
        sim.monsterPoseDuration = 1.05;
        sim.monsterPoseTimer = 1.05;
        sim.monsterHitFlash = 0.28;

        const mX = sim.monsterRig ? sim.monsterRig.root.position.x : sim.baseSpreadX;
        const hX = sim.heroRig ? sim.heroRig.root.position.x : -sim.baseSpreadX;

        // Monster defeat dissolve burst
        spawnSparks(mX, 1.25, 0.1, monsterRef.current.accentColor || '#f43f5e', 38, {
          upward: true,
          speedScale: 1.15,
          sizeScale: 1.2,
          gravity: 1.4,
        });
        spawnSparks(mX, 1.0, 0.1, monsterRef.current.primaryColor || '#a855f7', 22, {
          upward: true,
          speedScale: 0.85,
          sizeScale: 1.05,
          gravity: 1.2,
        });
        spawnImpactRing(mX, 1.2, 0.1, '#fde047', 2.4);

        // Hero celebration gold sparkles
        spawnSparks(hX, 1.4, 0.15, '#fde047', 26, {
          upward: true,
          speedScale: 0.95,
          sizeScale: 1.0,
          gravity: 2.2,
        });
      },

      triggerDefeat() {
        if (useFallbackRef.current) {
          setFbHeroPose('defeat');
          setFbMonsterPose('victory');
          return;
        }
        const sim = simRef.current;
        sim.heroPose = 'defeat';
        sim.heroPoseDuration = 1.05;
        sim.heroPoseTimer = 1.05;
        sim.heroHitFlash = 0.28;

        sim.monsterPose = 'victory';
        sim.monsterPoseDuration = 1.6;
        sim.monsterPoseTimer = 1.6;

        const hX = sim.heroRig ? sim.heroRig.root.position.x : -sim.baseSpreadX;
        spawnSparks(hX, 1.1, 0.1, heroRef.current.accentColor || '#38bdf8', 32, {
          upward: true,
          speedScale: 0.95,
          sizeScale: 1.1,
          gravity: 1.6,
        });
      },

      resetPose() {
        if (useFallbackRef.current) {
          setFbHeroPose('idle');
          setFbMonsterPose('idle');
          setFbFloaters([]);
          return;
        }
        const sim = simRef.current;
        clearProjectiles();
        sim.heroPose = 'idle';
        sim.heroPoseTimer = 0;
        sim.heroHitFlash = 0;
        sim.monsterPose = 'idle';
        sim.monsterPoseTimer = 0;
        sim.monsterHitFlash = 0;
        sim.shieldFlashTimer = 0;
        sim.shakeIntensity = 0;
        sim.hitstopTimer = 0;
        for (let i = 0; i < sim.floatSlots.length; i++) {
          sim.floatSlots[i].active = false;
          const el = floatSlotRefs.current[i];
          if (el) el.style.opacity = '0';
        }
      },
    }));

    // Initialize Three.js transparent WebGL Battle Stage once
    useEffect(() => {
      if (useFallback2D) return;
      const mount = webglMountRef.current;
      if (!mount) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const sim = simRef.current;

      const scene = new THREE.Scene();
      sim.scene = scene;

      const width = Math.max(240, mount.clientWidth);
      const height = Math.max(160, mount.clientHeight);
      const camera = new THREE.PerspectiveCamera(33, width / height, 0.1, 60);
      sim.camera = camera;

      const updateResponsiveFraming = (w: number, h: number) => {
        const aspect = w / Math.max(1, h);
        camera.aspect = aspect;
        // Adapt camera distance and horizontal character spread across ultra-wide desktop and mobile
        if (aspect < 2.15) {
          sim.baseCamZ = THREE.MathUtils.clamp(8.3 * (2.2 / Math.max(aspect, 1.15)), 8.3, 12.6);
          sim.baseSpreadX = 2.18;
          sim.lookY = 1.48;
        } else if (aspect > 3.4) {
          sim.baseCamZ = 8.05;
          sim.baseSpreadX = 2.85;
          sim.lookY = 1.5;
        } else {
          sim.baseCamZ = 8.25;
          sim.baseSpreadX = 2.55;
          sim.lookY = 1.5;
        }
        sim.baseCamY = 2.16;
        camera.position.set(0, sim.baseCamY, sim.baseCamZ);
        camera.lookAt(0, sim.lookY, 0);
        camera.updateProjectionMatrix();
      };
      updateResponsiveFraming(width, height);

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          alpha: true,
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
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      sim.renderer = renderer;
      mount.appendChild(renderer.domElement);

      // Studio PBR Environment Reflection (RoomEnvironment via PMREM)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmrem.dispose();

      // Dynamic Arena Lighting (Ambient + Hemisphere + Shadow Key + Fill + Area Rim Light)
      const lightRig = createBattleLightingRig(scene, accentRef.current, isSoftwareGl);
      sim.lightRig = lightRig;

      // Initial Hero & Monster 3D Rigs
      const heroRig = buildHero3D(heroRef.current, accessoryRef.current);
      heroRig.root.position.set(-sim.baseSpreadX - 1.1, 0, 0);
      heroRig.root.rotation.y = HERO_ROT_Y;
      scene.add(heroRig.root);
      sim.heroRig = heroRig;
      sim.heroEntryX = -1.1;

      const monsterRig = buildMonster3D(monsterRef.current);
      monsterRig.root.position.set(sim.baseSpreadX + 1.1, 0, 0);
      monsterRig.root.rotation.y = MONSTER_ROT_Y;
      scene.add(monsterRig.root);
      sim.monsterRig = monsterRig;
      sim.monsterEntryX = 1.1;

      // 3D Instanced Hit Sparks & Defeat Dissolve Particles (1 draw call)
      const sparkGeo = new THREE.OctahedronGeometry(1, 0);
      const sparkMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      });
      const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
      sparkMesh.frustumCulled = false;
      sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(sparkMesh);
      sim.sparkMesh = sparkMesh;

      // 3D Ambient Area Motes (1 draw call)
      const moteGeo = new THREE.OctahedronGeometry(1, 0);
      const moteMat = new THREE.MeshBasicMaterial({
        color: accentRef.current || '#38bdf8',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, MAX_MOTES);
      moteMesh.frustumCulled = false;
      moteMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(moteMesh);
      sim.moteMesh = moteMesh;
      sim.moteMaterial = moteMat;

      // Context Lost / Restored Handling
      let contextLostFallbackTimer = 0;
      const handleContextLost = (e: Event) => {
        e.preventDefault();
        window.clearTimeout(contextLostFallbackTimer);
        contextLostFallbackTimer = window.setTimeout(() => {
          setUseFallback2D(true);
        }, 1200);
      };
      const handleContextRestored = () => {
        window.clearTimeout(contextLostFallbackTimer);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

      // Pre-allocated scratch objects (zero per-frame heap allocation)
      const dummy = new THREE.Object3D();
      const projVec = new THREE.Vector3();
      const tmpPos = new THREE.Vector3();

      // Hide unused spark instances initially
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      for (let i = 0; i < MAX_SPARKS; i++) {
        sparkMesh.setMatrixAt(i, dummy.matrix);
        sparkMesh.setColorAt(i, sim.sparks[i].color);
      }
      sparkMesh.instanceMatrix.needsUpdate = true;

      let disposed = false;
      let frameId = 0;
      let lastTime = performance.now();
      let elapsed = 0;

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
        const rawDt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        // Brief impact hitstop freeze for crunchy combat feedback
        let dt = rawDt;
        if (sim.hitstopTimer > 0) {
          sim.hitstopTimer = Math.max(0, sim.hitstopTimer - rawDt);
          dt = rawDt * 0.14;
        }
        elapsed += dt;

        // Smooth entry glide to battle stances
        sim.heroEntryX = THREE.MathUtils.damp(sim.heroEntryX, 0, 7.5, rawDt);
        sim.monsterEntryX = THREE.MathUtils.damp(sim.monsterEntryX, 0, 7.5, rawDt);

        // Pose timers (victory & defeat hold their final poses)
        if (sim.heroPoseTimer > 0) {
          sim.heroPoseTimer = Math.max(0, sim.heroPoseTimer - dt);
          if (sim.heroPoseTimer === 0 && (sim.heroPose === 'attack' || sim.heroPose === 'hit')) {
            sim.heroPose = 'idle';
          }
        }
        if (sim.monsterPoseTimer > 0) {
          sim.monsterPoseTimer = Math.max(0, sim.monsterPoseTimer - dt);
          if (
            sim.monsterPoseTimer === 0 &&
            (sim.monsterPose === 'attack' || sim.monsterPose === 'hit')
          ) {
            sim.monsterPose = 'idle';
          }
        }

        if (sim.heroHitFlash > 0) sim.heroHitFlash = Math.max(0, sim.heroHitFlash - rawDt);
        if (sim.monsterHitFlash > 0) sim.monsterHitFlash = Math.max(0, sim.monsterHitFlash - rawDt);
        if (sim.shieldFlashTimer > 0) sim.shieldFlashTimer = Math.max(0, sim.shieldFlashTimer - rawDt);
        if (sim.shakeIntensity > 0) {
          sim.shakeIntensity = Math.max(0, sim.shakeIntensity - rawDt * 1.45);
        }

        // Update 3D Hero & Monster Rigs
        if (sim.heroRig) {
          updateCharacterRigAnimation(sim.heroRig, {
            pose: sim.heroPose,
            poseTimer: sim.heroPoseTimer,
            poseDuration: sim.heroPoseDuration,
            hitFlash: sim.heroHitFlash,
            time: elapsed,
            dt,
            reducedMotion: reducedMotionRef.current,
            facingDir: 1,
            baseX: -sim.baseSpreadX,
            entryOffsetX: sim.heroEntryX,
            shieldVisible: shieldActiveRef.current || sim.shieldFlashTimer > 0,
          });
        }

        if (sim.monsterRig) {
          updateCharacterRigAnimation(sim.monsterRig, {
            pose: sim.monsterPose,
            poseTimer: sim.monsterPoseTimer,
            poseDuration: sim.monsterPoseDuration,
            hitFlash: sim.monsterHitFlash,
            time: elapsed,
            dt,
            reducedMotion: reducedMotionRef.current,
            facingDir: -1,
            baseX: sim.baseSpreadX,
            entryOffsetX: sim.monsterEntryX,
            shieldVisible: false,
          });
        }

        // Update Active 3D Projectiles
        for (let i = sim.projectiles.length - 1; i >= 0; i--) {
          const p = sim.projectiles[i];
          p.elapsed += rawDt;
          const t = Math.min(1, p.elapsed / p.duration);
          tmpPos.lerpVectors(p.from, p.to, t);
          tmpPos.y += Math.sin(t * Math.PI) * p.arcHeight;
          p.mesh.position.copy(tmpPos);
          p.mesh.rotation.z += p.spinSpeed * rawDt;
          p.mesh.rotation.y += p.spinSpeed * 0.45 * rawDt;

          if (t >= 1) {
            scene.remove(p.mesh);
            disposeObject3D(p.mesh);
            sim.projectiles.splice(i, 1);
            p.onImpact();
          }
        }

        // Update 3D Shockwave Impact Rings
        for (let i = sim.rings.length - 1; i >= 0; i--) {
          const r = sim.rings[i];
          r.elapsed += rawDt;
          const t = Math.min(1, r.elapsed / r.duration);
          const s = 0.4 + t * r.maxScale;
          r.mesh.scale.set(s, s, 1);
          r.material.opacity = (1 - t) * 0.85;
          if (t >= 1) {
            scene.remove(r.mesh);
            r.mesh.geometry.dispose();
            r.material.dispose();
            sim.rings.splice(i, 1);
          }
        }

        // Update 3D Instanced Sparks
        let sparksDirty = false;
        for (let i = 0; i < MAX_SPARKS; i++) {
          const sp = sim.sparks[i];
          if (!sp.active) continue;
          sparksDirty = true;
          sp.life -= rawDt;
          if (sp.life <= 0) {
            sp.active = false;
            dummy.position.set(0, -100, 0);
            dummy.scale.setScalar(0);
            dummy.updateMatrix();
            sparkMesh.setMatrixAt(i, dummy.matrix);
          } else {
            sp.vel.y -= sp.gravity * rawDt;
            sp.pos.addScaledVector(sp.vel, rawDt);
            const ratio = sp.life / sp.maxLife;
            dummy.position.copy(sp.pos);
            dummy.rotation.set(elapsed * 5 + i, elapsed * 4, i);
            dummy.scale.setScalar(sp.size * ratio);
            dummy.updateMatrix();
            sparkMesh.setMatrixAt(i, dummy.matrix);
            sparkMesh.setColorAt(i, sp.color);
          }
        }
        if (sparksDirty) {
          sparkMesh.instanceMatrix.needsUpdate = true;
          if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
        }

        // Update 3D Ambient Area Motes
        const showMotes = qualityRef.current === 'penuh' && !reducedMotionRef.current;
        moteMesh.visible = showMotes;
        if (showMotes) {
          for (let i = 0; i < MAX_MOTES; i++) {
            const m = sim.moteSeeds[i];
            const driftY = ((m.y + elapsed * m.speed * 0.32) % 3.6) + 0.15;
            const driftX = m.x + Math.sin(elapsed * m.speed + m.phase) * 0.28;
            dummy.position.set(driftX, driftY, m.z);
            dummy.rotation.set(elapsed * 0.8 + m.phase, elapsed * 1.1, 0);
            const twinkle = 0.65 + Math.sin(elapsed * 2.4 + m.phase) * 0.35;
            dummy.scale.setScalar(m.scale * twinkle);
            dummy.updateMatrix();
            moteMesh.setMatrixAt(i, dummy.matrix);
          }
          moteMesh.instanceMatrix.needsUpdate = true;
        }

        // Smooth Interactive Camera Parallax + Combat Shake
        sim.pointerX = THREE.MathUtils.damp(sim.pointerX, sim.pointerTargetX, 5.5, rawDt);
        sim.pointerY = THREE.MathUtils.damp(sim.pointerY, sim.pointerTargetY, 5.5, rawDt);

        const shakeX =
          sim.shakeIntensity > 0 ? (Math.random() - 0.5) * 2 * sim.shakeIntensity : 0;
        const shakeY =
          sim.shakeIntensity > 0 ? (Math.random() - 0.5) * 2 * sim.shakeIntensity : 0;

        camera.position.set(
          sim.pointerX * 0.55 + shakeX,
          sim.baseCamY + sim.pointerY * 0.22 + shakeY,
          sim.baseCamZ
        );
        camera.lookAt(shakeX * 0.25, sim.lookY + shakeY * 0.2, 0);

        renderer.render(scene, camera);

        // Project 3D Floating Damage Numbers onto 2D viewport coordinates
        const viewW = mount.clientWidth;
        const viewH = mount.clientHeight;
        for (let i = 0; i < FLOAT_SLOT_COUNT; i++) {
          const slot = sim.floatSlots[i];
          const el = floatSlotRefs.current[i];
          if (!el) continue;
          if (!slot.active) {
            if (el.style.opacity !== '0') el.style.opacity = '0';
            continue;
          }
          slot.life -= rawDt;
          if (slot.life <= 0) {
            slot.active = false;
            el.style.opacity = '0';
            continue;
          }
          slot.worldPos.y += slot.vy * rawDt;
          projVec.copy(slot.worldPos).project(camera);
          const sx = (projVec.x * 0.5 + 0.5) * viewW;
          const sy = (-projVec.y * 0.5 + 0.5) * viewH;
          const progress = 1 - slot.life / slot.maxLife;
          const popScale = progress < 0.16 ? 0.72 + (progress / 0.16) * 0.44 : 1.16 - progress * 0.16;
          const alpha = slot.life < 0.3 ? slot.life / 0.3 : 1;
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${popScale.toFixed(3)})`;
          el.style.opacity = alpha.toFixed(3);
        }

        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      };

      tick();

      const ro = new ResizeObserver(() => {
        if (disposed || !mount) return;
        const w = Math.max(240, mount.clientWidth);
        const h = Math.max(160, mount.clientHeight);
        updateResponsiveFraming(w, h);
        renderer.setSize(w, h);
      });
      ro.observe(mount);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        window.clearTimeout(contextLostFallbackTimer);
        ro.disconnect();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        clearProjectiles();
        if (sim.heroRig) {
          scene.remove(sim.heroRig.root);
          sim.heroRig.dispose();
          sim.heroRig = null;
        }
        if (sim.monsterRig) {
          scene.remove(sim.monsterRig.root);
          sim.monsterRig.dispose();
          sim.monsterRig = null;
        }
        sparkGeo.dispose();
        sparkMat.dispose();
        moteGeo.dispose();
        moteMat.dispose();
        lightRig.dispose();
        envTarget.dispose();
        renderer.dispose();

        if (renderer.domElement.parentNode === mount) {
          mount.removeChild(renderer.domElement);
        }
        sim.scene = null;
        sim.camera = null;
        sim.renderer = null;
        sim.lightRig = null;
        sim.sparkMesh = null;
        sim.moteMesh = null;
        sim.moteMaterial = null;
      };
    }, [useFallback2D]);

    // Hot-swap 3D Hero rig when hero selection, team turn, accessory, or teacher custom colors change
    useEffect(() => {
      if (useFallback2D) return;
      const sim = simRef.current;
      if (!sim.scene) return;

      if (sim.heroRig) {
        sim.scene.remove(sim.heroRig.root);
        sim.heroRig.dispose();
      }
      const nextHero = buildHero3D(hero, equippedAccessory);
      nextHero.root.position.set(-sim.baseSpreadX - 0.75, 0, 0);
      nextHero.root.rotation.y = HERO_ROT_Y;
      sim.scene.add(nextHero.root);
      sim.heroRig = nextHero;
      sim.heroEntryX = -0.75;
    }, [
      useFallback2D,
      hero.id,
      hero.archetype,
      hero.primaryColor,
      hero.secondaryColor,
      hero.accentColor,
      equippedAccessory,
    ]);

    // Hot-swap 3D Monster rig when monster or teacher custom monster colors change
    useEffect(() => {
      if (useFallback2D) return;
      const sim = simRef.current;
      if (!sim.scene) return;

      if (sim.monsterRig) {
        sim.scene.remove(sim.monsterRig.root);
        sim.monsterRig.dispose();
      }
      const nextMonster = buildMonster3D(monster);
      nextMonster.root.position.set(sim.baseSpreadX + 0.75, 0, 0);
      nextMonster.root.rotation.y = MONSTER_ROT_Y;
      sim.scene.add(nextMonster.root);
      sim.monsterRig = nextMonster;
      sim.monsterEntryX = 0.75;
    }, [
      useFallback2D,
      monster.id,
      monster.archetype,
      monster.tier,
      monster.primaryColor,
      monster.accentColor,
    ]);

    // Update Rim Light & ambient motes when area accent color changes
    useEffect(() => {
      if (useFallback2D) return;
      const sim = simRef.current;
      sim.lightRig?.updateAccent(accentColor);
      sim.moteMaterial?.color.set(accentColor || '#38bdf8');
    }, [useFallback2D, accentColor]);

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      if (reducedMotionRef.current || useFallbackRef.current) return;
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      simRef.current.pointerTargetX = THREE.MathUtils.clamp(nx, -1, 1);
      simRef.current.pointerTargetY = THREE.MathUtils.clamp(ny, -1, 1);
    };

    const handlePointerLeave = () => {
      simRef.current.pointerTargetX = 0;
      simRef.current.pointerTargetY = 0;
    };

    return (
      <div
        ref={stageRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative w-full h-full overflow-hidden select-none"
        style={{ background: fallbackGradient }}
      >
        {/* Layer 0: Area Background Photo + Atmospheric Ground Scrim */}
        {!bgLoadError && bgImage && (
          <img
            src={bgImage}
            alt=""
            aria-hidden="true"
            onError={() => setBgLoadError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to top, rgba(2,6,23,0.72) 0%, rgba(2,6,23,0.16) 38%, rgba(2,6,23,0.34) 100%)',
          }}
        />

        {/* Layer 1: Transparent Three.js WebGL 3D Canvas OR Automatic 2D Fallback */}
        {!useFallback2D ? (
          <div ref={webglMountRef} className="absolute inset-0 z-10" />
        ) : (
          <div className="absolute inset-0 z-10 flex items-end justify-around px-6 pb-4 sm:px-14 sm:pb-6 pointer-events-none">
            {/* Fallback 2D Hero */}
            <div
              className={`relative transition-transform duration-300 ${
                fbHeroPose === 'attack'
                  ? 'translate-x-10 -translate-y-2 scale-105'
                  : fbHeroPose === 'hit'
                  ? '-translate-x-5 brightness-125'
                  : fbHeroPose === 'victory'
                  ? '-translate-y-4 scale-105'
                  : fbHeroPose === 'defeat'
                  ? 'translate-y-4 rotate-[-25deg] opacity-40 scale-75'
                  : ''
              }`}
            >
              {shieldActive && (
                <div className="absolute -inset-2 rounded-full border-2 border-sky-400/80 bg-sky-400/15" />
              )}
              <HeroPortraitSvg
                heroId={hero.id}
                className="w-28 h-28 sm:w-32 sm:h-32"
              />
            </div>

            {/* Fallback 2D Monster */}
            <div
              className={`relative transition-transform duration-300 ${
                fbMonsterPose === 'attack'
                  ? '-translate-x-10 -translate-y-2 scale-105'
                  : fbMonsterPose === 'hit'
                  ? 'translate-x-5 brightness-125'
                  : fbMonsterPose === 'victory'
                  ? '-translate-y-4 scale-105'
                  : fbMonsterPose === 'defeat'
                  ? 'translate-y-4 rotate-[25deg] opacity-30 scale-75'
                  : ''
              }`}
            >
              <MonsterBadgeSvg
                archetype={monster.archetype}
                className={monster.tier === 'boss' ? 'w-32 h-32 sm:w-36 sm:h-36' : 'w-28 h-28 sm:w-32 sm:h-32'}
              />
            </div>
          </div>
        )}

        {/* Layer 2: Real-Time 3D-Projected Floating Damage Numbers (Zero React Re-renders) */}
        {!useFallback2D ? (
          <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden">
            {Array.from({ length: FLOAT_SLOT_COUNT }).map((_, i) => (
              <div
                key={i}
                ref={(el) => {
                  floatSlotRefs.current[i] = el;
                }}
                className="absolute top-0 left-0 font-display font-extrabold tracking-tight whitespace-nowrap drop-shadow-[0_2px_6px_rgba(2,6,23,0.95)]"
                style={{ opacity: 0, willChange: 'transform, opacity' }}
              />
            ))}
          </div>
        ) : (
          <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden">
            {fbFloaters.map((f) => (
              <div
                key={f.id}
                className={`absolute top-1/3 font-display font-extrabold drop-shadow-[0_2px_6px_rgba(2,6,23,0.95)] animate-bounce ${
                  f.side === 'hero' ? 'left-1/4' : 'right-1/4'
                } ${f.isCrit ? 'text-xl' : 'text-lg'}`}
                style={{ color: f.color }}
              >
                {f.text}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
);

BattleCanvas.displayName = 'BattleCanvas';
