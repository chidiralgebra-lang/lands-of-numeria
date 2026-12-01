import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { AttackStyle, HeroDef, MonsterDef } from '../types/game';
import {
  acquireBattleRenderer,
  markBattleRendererWarm,
  releaseBattleRenderer,
} from '../utils/battleRendererPool';
import {
  BattleBiomeId,
  BattleEnvironmentHandle,
  buildBattleEnvironment3D,
  resolveBattleBiome,
} from './BattleEnvironment3D';
import {
  BattlePose,
  buildHero3D,
  buildMonster3D,
  CharacterRig3D,
  createProjectile3D,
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
  areaId?: string;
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

type CameraMode = 'idle' | 'hero_attack' | 'monster_attack' | 'victory' | 'defeat';

interface ActiveProjectile {
  mesh: THREE.Group;
  from: THREE.Vector3;
  to: THREE.Vector3;
  arcHeight: number;
  elapsed: number;
  duration: number;
  spinSpeed: number;
  trailColor: string;
  trailAccum: number;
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

interface SlashArcVfx {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  elapsed: number;
  duration: number;
  spinDir: number;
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

const MAX_SPARKS = 180;
const FLOAT_SLOT_COUNT = 8;

// Spatial battle stage coordinates (Hero left-foreground, Monster right-midground on y = 0)
const HERO_BASE_Z = 0.58;
const MONSTER_BASE_Z = -0.58;
const HERO_ROT_Y = Math.PI * 0.46;
const MONSTER_ROT_Y = -Math.PI * 0.38;

function getProjectileColor(style: AttackStyle, hero: HeroDef): string {
  if (style === 'tebasan') return '#fbbf24';
  if (style === 'panah_cahaya') return '#34d399';
  if (style === 'mantra_angka') return '#a78bfa';
  return hero.accentColor || '#38bdf8';
}

export const BattleCanvas = forwardRef<BattleCanvasHandle, BattleCanvasProps>(
  (
    {
      areaId,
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

    // Fallback 2D combat states (only active when WebGL is unavailable or permanently lost)
    const [fbHeroPose, setFbHeroPose] = useState<BattlePose>('idle');
    const [fbMonsterPose, setFbMonsterPose] = useState<BattlePose>('idle');
    const [fbFloaters, setFbFloaters] = useState<FallbackFloater[]>([]);

    const stageRef = useRef<HTMLDivElement | null>(null);
    const webglMountRef = useRef<HTMLDivElement | null>(null);
    const floatSlotRefs = useRef<(HTMLDivElement | null)[]>([]);
    const builtHeroKeyRef = useRef<string>('');
    const builtMonsterKeyRef = useRef<string>('');

    const biomeId: BattleBiomeId = resolveBattleBiome(areaId, bgImage);
    const currentHeroKey = `${hero.id}|${hero.visualId || ''}|${hero.archetype}|${hero.primaryColor}|${hero.secondaryColor}|${hero.accentColor}|${equippedAccessory || ''}`;
    const currentMonsterKey = `${monster.id}|${monster.archetype}|${monster.tier}|${monster.primaryColor}|${monster.accentColor}`;

    // Live prop refs read inside animation loop
    const biomeRef = useRef<BattleBiomeId>(biomeId);
    const heroRef = useRef<HeroDef>(hero);
    const accessoryRef = useRef<string | null>(equippedAccessory);
    const monsterRef = useRef<MonsterDef>(monster);
    const reducedMotionRef = useRef<boolean>(reducedMotion);
    const qualityRef = useRef<'penuh' | 'hemat'>(animationQuality);
    const shieldActiveRef = useRef<boolean>(shieldActive);
    const useFallbackRef = useRef<boolean>(useFallback2D);

    biomeRef.current = biomeId;
    heroRef.current = hero;
    accessoryRef.current = equippedAccessory;
    monsterRef.current = monster;
    reducedMotionRef.current = reducedMotion;
    qualityRef.current = animationQuality;
    shieldActiveRef.current = shieldActive;
    useFallbackRef.current = useFallback2D;

    useEffect(() => {
      setBgLoadError(false);
    }, [bgImage]);

    // Shared mutable 3D battle simulation state
    const simRef = useRef({
      scene: null as THREE.Scene | null,
      camera: null as THREE.PerspectiveCamera | null,
      renderer: null as THREE.WebGLRenderer | null,
      env: null as BattleEnvironmentHandle | null,
      isSoftwareGl: false,
      maxAnisotropy: 4,

      heroRig: null as CharacterRig3D | null,
      monsterRig: null as CharacterRig3D | null,
      sparkMesh: null as THREE.InstancedMesh | null,

      heroPose: 'idle' as BattlePose,
      heroPoseTimer: 0,
      heroPoseDuration: 0.45,
      heroHitFlash: 0,
      heroEntryX: -1.35,

      monsterPose: 'idle' as BattlePose,
      monsterPoseTimer: 0,
      monsterPoseDuration: 0.45,
      monsterHitFlash: 0,
      monsterEntryX: 1.35,

      shieldFlashTimer: 0,
      hitstopTimer: 0,
      shakeIntensity: 0,
      impactFlashIntensity: 0,

      // Dynamic Camera state
      camMode: 'idle' as CameraMode,
      camModeTimer: 0,
      camCurPos: new THREE.Vector3(0, 2.55, 8.8),
      camCurLook: new THREE.Vector3(0, 1.45, 0),
      baseSpreadX: 2.55,
      baseCamZ: 8.65,
      baseCamY: 2.55,
      lookY: 1.45,

      pointerTargetX: 0,
      pointerTargetY: 0,
      pointerX: 0,
      pointerY: 0,

      projectiles: [] as ActiveProjectile[],
      rings: [] as ImpactRing[],
      slashes: [] as SlashArcVfx[],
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
      options?: {
        upward?: boolean;
        speedScale?: number;
        sizeScale?: number;
        gravity?: number;
        spread?: number;
        lifeScale?: number;
      }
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
      const spread = options?.spread ?? 0.42;
      const lifeScale = options?.lifeScale ?? 1;
      let spawned = 0;

      for (let i = 0; i < sim.sparks.length && spawned < effectiveCount; i++) {
        const sp = sim.sparks[i];
        if (sp.active) continue;
        sp.active = true;
        sp.pos.set(
          originX + (Math.random() - 0.5) * spread,
          originY + (Math.random() - 0.5) * spread,
          originZ + (Math.random() - 0.5) * spread
        );
        const theta = Math.random() * Math.PI * 2;
        const speed = (1.5 + Math.random() * 3.8) * speedScale;
        if (options?.upward) {
          sp.vel.set(
            Math.cos(theta) * speed * 0.62,
            (1.8 + Math.random() * 2.9) * speedScale,
            Math.sin(theta) * speed * 0.58
          );
        } else {
          sp.vel.set(
            Math.cos(theta) * speed,
            (0.75 + Math.random() * 2.6) * speedScale,
            Math.sin(theta) * speed * 0.8
          );
        }
        sp.color.copy(baseColor);
        if (Math.random() > 0.55) {
          sp.color.lerp(new THREE.Color('#ffffff'), 0.45);
        }
        sp.maxLife = (0.36 + Math.random() * 0.42) * lifeScale;
        sp.life = sp.maxLife;
        sp.size = (0.062 + Math.random() * 0.08) * sizeScale;
        sp.gravity = gravity;
        spawned++;
      }
    };

    const spawnImpactRing = (x: number, y: number, z: number, colorHex: string, maxScale = 1.65) => {
      const sim = simRef.current;
      if (!sim.scene || reducedMotionRef.current) return;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const geo = new THREE.RingGeometry(0.28, 0.45, 24);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z + 0.12);
      if (sim.camera) mesh.lookAt(sim.camera.position);
      sim.scene.add(mesh);
      sim.rings.push({
        mesh,
        material: mat,
        elapsed: 0,
        duration: 0.38,
        maxScale,
      });
    };

    const spawnSlashArc = (x: number, y: number, z: number, colorHex: string, isCrit: boolean) => {
      const sim = simRef.current;
      if (!sim.scene || reducedMotionRef.current) return;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const geo = new THREE.RingGeometry(0.65, isCrit ? 1.18 : 0.98, 22, 1, -0.9, Math.PI * 0.95);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z + 0.2);
      mesh.rotation.set(0.22, -0.35, -0.65);
      sim.scene.add(mesh);
      sim.slashes.push({
        mesh,
        material: mat,
        elapsed: 0,
        duration: 0.28,
        spinDir: 1,
      });
    };

    const triggerImpactFlash = (x: number, y: number, z: number, colorHex: string, power = 11) => {
      const sim = simRef.current;
      if (!sim.env) return;
      sim.env.impactLight.position.set(x, y + 0.35, z + 0.4);
      sim.env.impactLight.color.set(colorHex);
      sim.env.impactLight.intensity = power;
      sim.impactFlashIntensity = power;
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
      const rig = side === 'hero' ? sim.heroRig : sim.monsterRig;
      const worldX = rig ? rig.root.position.x : side === 'hero' ? -sim.baseSpreadX : sim.baseSpreadX;
      const worldZ = rig ? rig.root.position.z : side === 'hero' ? HERO_BASE_Z : MONSTER_BASE_Z;
      const worldY = rig ? Math.min(2.9, rig.headHeight + 0.32) : 2.35;

      const slot = sim.floatSlots.find((s) => !s.active) || sim.floatSlots[0];
      slot.active = true;
      slot.text = text;
      slot.color = color;
      slot.isCrit = isCrit;
      slot.worldPos.set(worldX, worldY, worldZ + 0.25);
      slot.vy = isCrit ? 1.15 : 0.92;
      slot.maxLife = isCrit ? 1.18 : 0.96;
      slot.life = slot.maxLife;

      const idx = sim.floatSlots.indexOf(slot);
      const el = floatSlotRefs.current[idx];
      if (el) {
        el.textContent = text;
        el.style.color = color;
        el.style.fontSize = isCrit ? '1.25rem' : '1.05rem';
      }
    };

    const clearVfxMeshes = () => {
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

      for (const slash of sim.slashes) {
        sim.scene?.remove(slash.mesh);
        slash.mesh.geometry.dispose();
        slash.material.dispose();
      }
      sim.slashes.length = 0;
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
        const heroZ = sim.heroRig ? sim.heroRig.root.position.z : HERO_BASE_Z;
        const monsterX = sim.monsterRig ? sim.monsterRig.root.position.x : sim.baseSpreadX;
        const monsterZ = sim.monsterRig ? sim.monsterRig.root.position.z : MONSTER_BASE_Z;
        const projColor = getProjectileColor(style, heroRef.current);

        sim.heroPose = 'attack';
        sim.heroPoseDuration = 0.54;
        sim.heroPoseTimer = 0.54;

        // Dynamic camera focus zoom-in on Hero attack
        if (!reducedMotionRef.current && sim.camMode !== 'victory' && sim.camMode !== 'defeat') {
          sim.camMode = 'hero_attack';
          sim.camModeTimer = 0.72;
        }

        // Launch sparks from hero weapon
        spawnSparks(heroX + 0.75, 1.35, heroZ - 0.15, projColor, 12, {
          speedScale: 0.72,
          gravity: 2.5,
        });

        const onImpact = () => {
          if (sim.monsterPose !== 'defeat') {
            sim.monsterPose = 'hit';
            sim.monsterPoseDuration = 0.45;
            sim.monsterPoseTimer = 0.45;
          }
          sim.monsterHitFlash = 0.32;
          sim.hitstopTimer = reducedMotionRef.current ? 0 : isCrit ? 0.055 : 0.036;
          sim.shakeIntensity = reducedMotionRef.current ? 0 : isCrit ? 0.36 : 0.2;

          const impactX = sim.monsterRig ? sim.monsterRig.root.position.x : sim.baseSpreadX;
          const impactZ = sim.monsterRig ? sim.monsterRig.root.position.z : MONSTER_BASE_Z;
          const hitColor = isCrit ? '#fde047' : projColor;

          triggerImpactFlash(impactX, 1.4, impactZ, hitColor, isCrit ? 15 : 10);
          if (style === 'tebasan' || style === 'mantra_angka') {
            spawnSlashArc(impactX - 0.2, 1.38, impactZ + 0.25, hitColor, isCrit);
          }
          spawnSparks(impactX, 1.38, impactZ, hitColor, isCrit ? 38 : 24, {
            speedScale: isCrit ? 1.28 : 1.0,
            sizeScale: isCrit ? 1.2 : 1.0,
          });
          spawnImpactRing(impactX, 1.38, impactZ, hitColor, isCrit ? 2.25 : 1.6);
          spawnFloatingText(
            isCrit ? `KRITIS! -${damage}` : `-${damage}`,
            isCrit ? '#fde047' : '#ffffff',
            'monster',
            isCrit
          );
        };

        if (sim.scene) {
          const mesh = createProjectile3D(style, projColor, isCrit);
          const from = new THREE.Vector3(heroX + 0.8, 1.38, heroZ - 0.1);
          const to = new THREE.Vector3(monsterX - 0.25, 1.35, monsterZ + 0.1);
          mesh.position.copy(from);
          sim.scene.add(mesh);
          sim.projectiles.push({
            mesh,
            from,
            to,
            arcHeight: style === 'panah_cahaya' ? 0.32 : style === 'tebasan' ? 0.25 : 0.9,
            elapsed: 0,
            duration: reducedMotionRef.current ? 0.16 : 0.31,
            spinSpeed: style === 'panah_cahaya' ? 2.8 : 12.0,
            trailColor: projColor,
            trailAccum: 0,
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
        const heroZ = sim.heroRig ? sim.heroRig.root.position.z : HERO_BASE_Z;
        const monsterX = sim.monsterRig ? sim.monsterRig.root.position.x : sim.baseSpreadX;
        const monsterZ = sim.monsterRig ? sim.monsterRig.root.position.z : MONSTER_BASE_Z;
        const blastColor = monsterRef.current.accentColor || '#fb7185';

        sim.monsterPose = 'attack';
        sim.monsterPoseDuration = 0.54;
        sim.monsterPoseTimer = 0.54;

        if (!reducedMotionRef.current && sim.camMode !== 'victory' && sim.camMode !== 'defeat') {
          sim.camMode = 'monster_attack';
          sim.camModeTimer = 0.72;
        }

        const onImpact = () => {
          const impactX = sim.heroRig ? sim.heroRig.root.position.x : -sim.baseSpreadX;
          const impactZ = sim.heroRig ? sim.heroRig.root.position.z : HERO_BASE_Z;
          if (shielded) {
            sim.shieldFlashTimer = 0.68;
            sim.shakeIntensity = reducedMotionRef.current ? 0 : 0.11;
            triggerImpactFlash(impactX + 0.15, 1.3, impactZ + 0.2, '#38bdf8', 11);
            spawnSparks(impactX + 0.2, 1.3, impactZ + 0.15, '#38bdf8', 28, { speedScale: 1.05 });
            spawnImpactRing(impactX + 0.2, 1.3, impactZ + 0.15, '#38bdf8', 1.9);
            spawnFloatingText('PERISAI!', '#38bdf8', 'hero', false);
          } else {
            if (sim.heroPose !== 'defeat') {
              sim.heroPose = 'hit';
              sim.heroPoseDuration = 0.45;
              sim.heroPoseTimer = 0.45;
            }
            sim.heroHitFlash = 0.32;
            sim.hitstopTimer = reducedMotionRef.current ? 0 : 0.036;
            sim.shakeIntensity = reducedMotionRef.current ? 0 : 0.25;
            triggerImpactFlash(impactX, 1.28, impactZ + 0.15, '#fb7185', 11);
            spawnSparks(impactX, 1.28, impactZ, '#fb7185', 24, { speedScale: 1.0 });
            spawnImpactRing(impactX, 1.28, impactZ, '#fb7185', 1.55);
            spawnFloatingText(`-${damage}`, '#fb7185', 'hero', false);
          }
        };

        if (sim.scene) {
          const mesh = createProjectile3D('monster_blast', blastColor, false);
          const from = new THREE.Vector3(monsterX - 0.8, 1.42, monsterZ + 0.12);
          const to = new THREE.Vector3(heroX + 0.25, 1.25, heroZ - 0.1);
          mesh.position.copy(from);
          sim.scene.add(mesh);
          sim.projectiles.push({
            mesh,
            from,
            to,
            arcHeight: 0.78,
            elapsed: 0,
            duration: reducedMotionRef.current ? 0.16 : 0.33,
            spinSpeed: -11.0,
            trailColor: blastColor,
            trailAccum: 0,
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
        sim.heroPoseDuration = 1.8;
        sim.heroPoseTimer = 1.8;

        sim.monsterPose = 'defeat';
        sim.monsterPoseDuration = 1.05;
        sim.monsterPoseTimer = 1.05;
        sim.monsterHitFlash = 0.3;

        sim.camMode = 'victory';
        sim.camModeTimer = 0; // hold victory camera angle

        const mX = sim.monsterRig ? sim.monsterRig.root.position.x : sim.baseSpreadX;
        const mZ = sim.monsterRig ? sim.monsterRig.root.position.z : MONSTER_BASE_Z;
        const hX = sim.heroRig ? sim.heroRig.root.position.x : -sim.baseSpreadX;
        const hZ = sim.heroRig ? sim.heroRig.root.position.z : HERO_BASE_Z;

        triggerImpactFlash(mX, 1.4, mZ, '#fde047', 14);
        spawnSparks(mX, 1.25, mZ, monsterRef.current.accentColor || '#f43f5e', 42, {
          upward: true,
          speedScale: 1.15,
          sizeScale: 1.2,
          gravity: 1.4,
        });
        spawnSparks(mX, 1.0, mZ, monsterRef.current.primaryColor || '#a855f7', 24, {
          upward: true,
          speedScale: 0.85,
          sizeScale: 1.05,
          gravity: 1.2,
        });
        spawnImpactRing(mX, 1.2, mZ, '#fde047', 2.45);

        // Hero golden celebration sparkles
        spawnSparks(hX, 1.45, hZ, '#fde047', 30, {
          upward: true,
          speedScale: 0.95,
          sizeScale: 1.0,
          gravity: 2.1,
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
        sim.heroHitFlash = 0.3;

        sim.monsterPose = 'victory';
        sim.monsterPoseDuration = 1.8;
        sim.monsterPoseTimer = 1.8;

        sim.camMode = 'defeat';
        sim.camModeTimer = 0;

        const hX = sim.heroRig ? sim.heroRig.root.position.x : -sim.baseSpreadX;
        const hZ = sim.heroRig ? sim.heroRig.root.position.z : HERO_BASE_Z;
        spawnSparks(hX, 1.1, hZ, heroRef.current.accentColor || '#38bdf8', 32, {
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
        clearVfxMeshes();
        sim.heroPose = 'idle';
        sim.heroPoseTimer = 0;
        sim.heroHitFlash = 0;
        sim.monsterPose = 'idle';
        sim.monsterPoseTimer = 0;
        sim.monsterHitFlash = 0;
        sim.shieldFlashTimer = 0;
        sim.shakeIntensity = 0;
        sim.hitstopTimer = 0;
        sim.impactFlashIntensity = 0;
        sim.camMode = 'idle';
        sim.camModeTimer = 0;
        for (let i = 0; i < sim.floatSlots.length; i++) {
          sim.floatSlots[i].active = false;
          const el = floatSlotRefs.current[i];
          if (el) el.style.opacity = '0';
        }
      },
    }));

    // Initialize Unified 3D Battle World WebGLRenderer once
    useEffect(() => {
      if (useFallback2D) return;
      const mount = webglMountRef.current;
      if (!mount) return;

      const sim = simRef.current;

      const scene = new THREE.Scene();
      sim.scene = scene;

      const width = Math.max(240, mount.clientWidth);
      const height = Math.max(160, mount.clientHeight);
      const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 110);
      sim.camera = camera;

      const updateResponsiveFraming = (w: number, h: number) => {
        const aspect = w / Math.max(1, h);
        camera.aspect = aspect;
        if (aspect < 2.15) {
          sim.baseCamZ = THREE.MathUtils.clamp(8.9 * (2.2 / Math.max(aspect, 1.15)), 8.9, 13.0);
          sim.baseSpreadX = 2.22;
          sim.baseCamY = 2.62;
          sim.lookY = 1.44;
        } else if (aspect > 3.4) {
          sim.baseCamZ = 8.45;
          sim.baseSpreadX = 2.72;
          sim.baseCamY = 2.48;
          sim.lookY = 1.48;
        } else {
          sim.baseCamZ = 8.65;
          sim.baseSpreadX = 2.52;
          sim.baseCamY = 2.52;
          sim.lookY = 1.46;
        }
        camera.updateProjectionMatrix();
      };
      updateResponsiveFraming(width, height);
      sim.camCurPos.set(0, sim.baseCamY, sim.baseCamZ);
      sim.camCurLook.set(0, sim.lookY, 0);
      camera.position.copy(sim.camCurPos);
      camera.lookAt(sim.camCurLook);

      // Acquire pooled warm WebGLRenderer + cached RoomEnvironment PMREM (zero cold-start delay!)
      const pooled = acquireBattleRenderer(width, height);
      if (!pooled) {
        setUseFallback2D(true);
        return;
      }
      const { renderer, envTexture, isSoftwareGl, maxAnisotropy } = pooled;
      sim.isSoftwareGl = isSoftwareGl;
      sim.renderer = renderer;
      sim.maxAnisotropy = maxAnisotropy;
      mount.appendChild(renderer.domElement);
      scene.environment = envTexture;

      // Build Initial 3D Biome Environment (cached procedural textures per biome)
      sim.env = buildBattleEnvironment3D(scene, biomeRef.current, {
        isSoftwareGl,
        maxAnisotropy: sim.maxAnisotropy,
        heroBaseX: -sim.baseSpreadX,
        heroBaseZ: HERO_BASE_Z,
        monsterBaseX: sim.baseSpreadX,
        monsterBaseZ: MONSTER_BASE_Z,
      });

      // Build Initial 3D Hero & Monster directly on their battle pedestals for instant frame-1 presence
      const initialHero = heroRef.current;
      const initialAcc = accessoryRef.current;
      const heroRig = buildHero3D(initialHero, initialAcc);
      heroRig.root.position.set(-sim.baseSpreadX, 0, HERO_BASE_Z);
      heroRig.root.rotation.y = HERO_ROT_Y;
      scene.add(heroRig.root);
      sim.heroRig = heroRig;
      sim.heroEntryX = 0;
      builtHeroKeyRef.current = `${initialHero.id}|${initialHero.visualId || ''}|${initialHero.archetype}|${initialHero.primaryColor}|${initialHero.secondaryColor}|${initialHero.accentColor}|${initialAcc || ''}`;

      const initialMonster = monsterRef.current;
      const monsterRig = buildMonster3D(initialMonster);
      monsterRig.root.position.set(sim.baseSpreadX, 0, MONSTER_BASE_Z);
      monsterRig.root.rotation.y = MONSTER_ROT_Y;
      scene.add(monsterRig.root);
      sim.monsterRig = monsterRig;
      sim.monsterEntryX = 0;
      builtMonsterKeyRef.current = `${initialMonster.id}|${initialMonster.archetype}|${initialMonster.tier}|${initialMonster.primaryColor}|${initialMonster.accentColor}`;

      // 3D Instanced Combat Sparks, Projectile Trails & Dissolve Particles (1 draw call)
      const sparkGeo = new THREE.OctahedronGeometry(1, 0);
      const sparkMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
      sparkMesh.frustumCulled = false;
      sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(sparkMesh);
      sim.sparkMesh = sparkMesh;

      // Only pre-warm shaders if the pooled WebGL context has not compiled them yet
      if (!isSoftwareGl && !pooled.isWarm) {
        renderer.compile(scene, camera);
        markBattleRendererWarm();
      }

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

      // Pre-allocated scratch math helpers (zero GC inside animation loop)
      const dummy = new THREE.Object3D();
      const projVec = new THREE.Vector3();
      const tmpPos = new THREE.Vector3();
      const targetCamPos = new THREE.Vector3();
      const targetCamLook = new THREE.Vector3();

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

        // Impact hitstop time dilation for tactile combat hits
        let dt = rawDt;
        if (sim.hitstopTimer > 0) {
          sim.hitstopTimer = Math.max(0, sim.hitstopTimer - rawDt);
          dt = rawDt * 0.14;
        }
        elapsed += dt;

        // Smooth entry glide to battle pedestals
        sim.heroEntryX = THREE.MathUtils.damp(sim.heroEntryX, 0, 7.2, rawDt);
        sim.monsterEntryX = THREE.MathUtils.damp(sim.monsterEntryX, 0, 7.2, rawDt);

        // Pose timers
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

        if (sim.camModeTimer > 0) {
          sim.camModeTimer = Math.max(0, sim.camModeTimer - rawDt);
          if (
            sim.camModeTimer === 0 &&
            (sim.camMode === 'hero_attack' || sim.camMode === 'monster_attack')
          ) {
            sim.camMode = 'idle';
          }
        }

        if (sim.heroHitFlash > 0) sim.heroHitFlash = Math.max(0, sim.heroHitFlash - rawDt);
        if (sim.monsterHitFlash > 0) sim.monsterHitFlash = Math.max(0, sim.monsterHitFlash - rawDt);
        if (sim.shieldFlashTimer > 0) sim.shieldFlashTimer = Math.max(0, sim.shieldFlashTimer - rawDt);
        if (sim.shakeIntensity > 0) {
          sim.shakeIntensity = Math.max(0, sim.shakeIntensity - rawDt * 1.45);
        }

        // Decay 3D Impact Flash Light
        if (sim.impactFlashIntensity > 0.05 && sim.env) {
          sim.impactFlashIntensity = THREE.MathUtils.damp(sim.impactFlashIntensity, 0, 11, rawDt);
          sim.env.impactLight.intensity = sim.impactFlashIntensity;
        } else if (sim.env && sim.env.impactLight.intensity !== 0) {
          sim.impactFlashIntensity = 0;
          sim.env.impactLight.intensity = 0;
        }

        // Update 3D Biome Environment animations (canopy sway, crystals, clouds, braziers, runes, snow/fireflies)
        sim.env?.update(elapsed, dt, {
          reducedMotion: reducedMotionRef.current,
          quality: qualityRef.current,
        });

        // Update Hero (left-foreground) & Monster (right-midground) 3D rigs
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
            baseZ: HERO_BASE_Z,
            lungeZ: -0.58,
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
            baseZ: MONSTER_BASE_Z,
            lungeZ: 0.58,
            entryOffsetX: sim.monsterEntryX,
            shieldVisible: false,
          });
        }

        // Update Active 3D Projectiles & Emit 3D Flight Trails
        for (let i = sim.projectiles.length - 1; i >= 0; i--) {
          const p = sim.projectiles[i];
          p.elapsed += rawDt;
          const t = Math.min(1, p.elapsed / p.duration);
          tmpPos.lerpVectors(p.from, p.to, t);
          tmpPos.y += Math.sin(t * Math.PI) * p.arcHeight;
          p.mesh.position.copy(tmpPos);
          p.mesh.rotation.z += p.spinSpeed * rawDt;
          p.mesh.rotation.y += p.spinSpeed * 0.45 * rawDt;

          // Emit 3D trail particles behind flying projectile
          p.trailAccum += rawDt;
          if (!reducedMotionRef.current && p.trailAccum >= 0.022) {
            p.trailAccum = 0;
            spawnSparks(tmpPos.x, tmpPos.y, tmpPos.z, p.trailColor, 2, {
              speedScale: 0.25,
              sizeScale: 0.72,
              gravity: 0.4,
              spread: 0.14,
              lifeScale: 0.55,
            });
          }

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
          r.mesh.lookAt(camera.position);
          r.material.opacity = (1 - t) * 0.85;
          if (t >= 1) {
            scene.remove(r.mesh);
            r.mesh.geometry.dispose();
            r.material.dispose();
            sim.rings.splice(i, 1);
          }
        }

        // Update 3D Slash Arcs
        for (let i = sim.slashes.length - 1; i >= 0; i--) {
          const sl = sim.slashes[i];
          sl.elapsed += rawDt;
          const t = Math.min(1, sl.elapsed / sl.duration);
          const s = 0.75 + t * 0.95;
          sl.mesh.scale.set(s, s, 1);
          sl.mesh.rotation.z += rawDt * 7.5 * sl.spinDir;
          sl.material.opacity = (1 - t) * 0.9;
          if (t >= 1) {
            scene.remove(sl.mesh);
            sl.mesh.geometry.dispose();
            sl.material.dispose();
            sim.slashes.splice(i, 1);
          }
        }

        // Update 3D Instanced Hit Sparks & Trails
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

        // =====================================================================
        // DYNAMIC COMBAT CAMERA (Idle Sway + Attack Zoom + Victory/Defeat Angles)
        // =====================================================================
        sim.pointerX = THREE.MathUtils.damp(sim.pointerX, sim.pointerTargetX, 5.2, rawDt);
        sim.pointerY = THREE.MathUtils.damp(sim.pointerY, sim.pointerTargetY, 5.2, rawDt);

        const idleSwayX = reducedMotionRef.current ? 0 : Math.sin(elapsed * 0.52) * 0.24;
        const idleBreathY = reducedMotionRef.current ? 0 : Math.sin(elapsed * 0.88) * 0.075;

        targetCamPos.set(
          idleSwayX + sim.pointerX * 0.58,
          sim.baseCamY + idleBreathY + sim.pointerY * 0.2,
          sim.baseCamZ
        );
        targetCamLook.set(0, sim.lookY, 0);

        if (!reducedMotionRef.current) {
          if (sim.camMode === 'hero_attack') {
            targetCamPos.x -= 0.72;
            targetCamPos.y -= 0.14;
            targetCamPos.z -= 1.15;
            targetCamLook.x -= 0.42;
            targetCamLook.y += 0.06;
            targetCamLook.z += 0.18;
          } else if (sim.camMode === 'monster_attack') {
            targetCamPos.x += 0.72;
            targetCamPos.y += 0.06;
            targetCamPos.z -= 0.85;
            targetCamLook.x += 0.45;
            targetCamLook.y += 0.08;
            targetCamLook.z -= 0.2;
          } else if (sim.camMode === 'victory') {
            const orbitX = Math.sin(elapsed * 0.9) * 0.65;
            targetCamPos.set(-sim.baseSpreadX + 1.15 + orbitX, 2.08, sim.baseCamZ - 2.35);
            targetCamLook.set(-sim.baseSpreadX * 0.72, 1.48, HERO_BASE_Z);
          } else if (sim.camMode === 'defeat') {
            targetCamPos.set(0.85, sim.baseCamY + 0.35, sim.baseCamZ + 0.75);
            targetCamLook.set(sim.baseSpreadX * 0.45, 1.35, MONSTER_BASE_Z);
          }
        }

        const camLambda = sim.camMode === 'idle' ? 3.8 : 5.4;
        sim.camCurPos.x = THREE.MathUtils.damp(sim.camCurPos.x, targetCamPos.x, camLambda, rawDt);
        sim.camCurPos.y = THREE.MathUtils.damp(sim.camCurPos.y, targetCamPos.y, camLambda, rawDt);
        sim.camCurPos.z = THREE.MathUtils.damp(sim.camCurPos.z, targetCamPos.z, camLambda, rawDt);

        sim.camCurLook.x = THREE.MathUtils.damp(sim.camCurLook.x, targetCamLook.x, camLambda, rawDt);
        sim.camCurLook.y = THREE.MathUtils.damp(sim.camCurLook.y, targetCamLook.y, camLambda, rawDt);
        sim.camCurLook.z = THREE.MathUtils.damp(sim.camCurLook.z, targetCamLook.z, camLambda, rawDt);

        const shakeX =
          sim.shakeIntensity > 0 ? (Math.random() - 0.5) * 2 * sim.shakeIntensity : 0;
        const shakeY =
          sim.shakeIntensity > 0 ? (Math.random() - 0.5) * 2 * sim.shakeIntensity : 0;

        camera.position.set(
          sim.camCurPos.x + shakeX,
          sim.camCurPos.y + shakeY,
          sim.camCurPos.z
        );
        camera.lookAt(
          sim.camCurLook.x + shakeX * 0.25,
          sim.camCurLook.y + shakeY * 0.2,
          sim.camCurLook.z
        );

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
          const popScale =
            progress < 0.16 ? 0.72 + (progress / 0.16) * 0.44 : 1.16 - progress * 0.16;
          const alpha = slot.life < 0.3 ? slot.life / 0.3 : 1;
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(
            1
          )}px, 0) translate(-50%, -50%) scale(${popScale.toFixed(3)})`;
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
        renderer.setSize(w, h, false);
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

        clearVfxMeshes();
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
        if (sim.env) {
          sim.env.dispose();
          sim.env = null;
        }
        sparkGeo.dispose();
        sparkMat.dispose();
        // Detach canvas without destroying pooled WebGLRenderer / shaders / PMREM for instant next battle!
        releaseBattleRenderer(mount);
        builtHeroKeyRef.current = '';
        builtMonsterKeyRef.current = '';

        sim.scene = null;
        sim.camera = null;
        sim.renderer = null;
        sim.sparkMesh = null;
      };
    }, [useFallback2D]);

    // Hot-swap 3D Biome Environment when moving to another region
    useEffect(() => {
      if (useFallback2D) return;
      const sim = simRef.current;
      if (!sim.scene) return;
      if (sim.env && sim.env.biome === biomeId) return;

      if (sim.env) {
        sim.env.dispose();
      }
      sim.env = buildBattleEnvironment3D(sim.scene, biomeId, {
        isSoftwareGl: sim.isSoftwareGl,
        maxAnisotropy: sim.maxAnisotropy,
        heroBaseX: -sim.baseSpreadX,
        heroBaseZ: HERO_BASE_Z,
        monsterBaseX: sim.baseSpreadX,
        monsterBaseZ: MONSTER_BASE_Z,
      });
    }, [useFallback2D, biomeId]);

    // Hot-swap 3D Hero rig ONLY when hero/accessory/colors actually change after initial mount
    useEffect(() => {
      if (useFallback2D) return;
      const sim = simRef.current;
      if (!sim.scene) return;
      if (builtHeroKeyRef.current === currentHeroKey && sim.heroRig) return;

      if (sim.heroRig) {
        sim.scene.remove(sim.heroRig.root);
        sim.heroRig.dispose();
      }
      const nextHero = buildHero3D(hero, equippedAccessory);
      nextHero.root.position.set(-sim.baseSpreadX - 0.55, 0, HERO_BASE_Z);
      nextHero.root.rotation.y = HERO_ROT_Y;
      sim.scene.add(nextHero.root);
      sim.heroRig = nextHero;
      sim.heroEntryX = -0.55;
      builtHeroKeyRef.current = currentHeroKey;
    }, [useFallback2D, currentHeroKey]);

    // Hot-swap 3D Monster rig ONLY when monster/colors actually change after initial mount
    useEffect(() => {
      if (useFallback2D) return;
      const sim = simRef.current;
      if (!sim.scene) return;
      if (builtMonsterKeyRef.current === currentMonsterKey && sim.monsterRig) return;

      if (sim.monsterRig) {
        sim.scene.remove(sim.monsterRig.root);
        sim.monsterRig.dispose();
      }
      const nextMonster = buildMonster3D(monster);
      nextMonster.root.position.set(sim.baseSpreadX + 0.55, 0, MONSTER_BASE_Z);
      nextMonster.root.rotation.y = MONSTER_ROT_Y;
      sim.scene.add(nextMonster.root);
      sim.monsterRig = nextMonster;
      sim.monsterEntryX = 0.55;
      builtMonsterKeyRef.current = currentMonsterKey;
    }, [useFallback2D, currentMonsterKey]);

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

    // Keep accentColor referenced cleanly for fallback styling
    const fallbackRingColor = accentColor || '#38bdf8';

    return (
      <div
        ref={stageRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative w-full h-full overflow-hidden select-none"
        style={{ background: fallbackGradient }}
      >
        {/* Instant backdrop layer behind WebGL canvas so zero blank frames ever appear */}
        {!bgLoadError && bgImage && (
          <img
            src={bgImage}
            alt=""
            aria-hidden="true"
            onError={() => setBgLoadError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
          />
        )}
        {/* Unified Full 3D WebGL Battle Scene OR Automatic 2D Fallback when WebGL is unavailable */}
        {!useFallback2D ? (
          <div ref={webglMountRef} className="absolute inset-0 z-10" />
        ) : (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(to top, rgba(2,6,23,0.72) 0%, rgba(2,6,23,0.16) 38%, rgba(2,6,23,0.34) 100%)',
              }}
            />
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
                  <div
                    className="absolute -inset-2 rounded-full border-2 bg-sky-400/15"
                    style={{ borderColor: fallbackRingColor }}
                  />
                )}
                <HeroPortraitSvg heroId={hero.id} className="w-28 h-28 sm:w-32 sm:h-32" />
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
                  className={
                    monster.tier === 'boss'
                      ? 'w-32 h-32 sm:w-36 sm:h-36'
                      : 'w-28 h-28 sm:w-32 sm:h-32'
                  }
                />
              </div>
            </div>
          </>
        )}

        {/* Real-Time 3D-Projected Floating Damage Numbers (Zero React Re-renders) */}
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
