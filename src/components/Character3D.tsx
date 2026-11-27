import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AttackStyle, HeroDef, HeroId, MonsterArchetype, MonsterDef } from '../types/game';

export type BattlePose = 'idle' | 'attack' | 'hit' | 'victory' | 'defeat';

export interface CharacterRig3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup?: THREE.Group;
  weaponGroup?: THREE.Group;
  leftWing?: THREE.Group;
  rightWing?: THREE.Group;
  tailGroup?: THREE.Group;
  auraGroup?: THREE.Group;
  flameParts: THREE.Object3D[];
  orbitParts: THREE.Object3D[];
  contactShadow: THREE.Mesh;
  shieldDome?: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: Map<THREE.MeshStandardMaterial, { color: number; intensity: number }>;
  isFloating: boolean;
  baseY: number;
  baseScale: number;
  headHeight: number;
  dispose: () => void;
}

const _hitColor = new THREE.Color('#ef4444');
const _tmpColor = new THREE.Color();

let cachedShadowTex: THREE.CanvasTexture | null = null;

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
    grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.34)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedShadowTex = tex;
  return tex;
}

export function detectWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function disposeObject3D(object: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of list) {
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map && std.map !== cachedShadowTex) textures.add(std.map);
        if (std.emissiveMap) textures.add(std.emissiveMap);
        if (std.normalMap) textures.add(std.normalMap);
        if (std.roughnessMap) textures.add(std.roughnessMap);
        if (std.alphaMap) textures.add(std.alphaMap);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
}

export interface BattleLightingRig {
  ambient: THREE.AmbientLight;
  hemi: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  shadowPlane: THREE.Mesh;
  updateAccent: (hexColor: string) => void;
  dispose: () => void;
}

export function createBattleLightingRig(
  scene: THREE.Scene,
  accentColor: string,
  isSoftwareGl: boolean
): BattleLightingRig {
  const ambient = new THREE.AmbientLight(0xdbeafe, 0.42);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xc7d2fe, 0x1e293b, 0.72);
  hemi.position.set(0, 12, 0);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.85);
  keyLight.position.set(3.8, 8.5, 6.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.camera.left = -7;
  keyLight.shadow.camera.right = 7;
  keyLight.shadow.camera.top = 6;
  keyLight.shadow.camera.bottom = -3;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 3;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
  fillLight.position.set(-5.5, 4.2, 4.5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(new THREE.Color(accentColor || '#38bdf8'), 1.35);
  rimLight.position.set(0, 5.2, -7.2);
  scene.add(rimLight);

  const shadowGeo = new THREE.PlaneGeometry(24, 14);
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.34, depthWrite: false });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0;
  shadowPlane.receiveShadow = !isSoftwareGl;
  scene.add(shadowPlane);

  return {
    ambient,
    hemi,
    keyLight,
    rimLight,
    fillLight,
    shadowPlane,
    updateAccent(hexColor: string) {
      try {
        rimLight.color.set(hexColor || '#38bdf8');
      } catch {
        rimLight.color.set('#38bdf8');
      }
    },
    dispose() {
      scene.remove(ambient, hemi, keyLight, fillLight, rimLight, shadowPlane);
      shadowGeo.dispose();
      shadowMat.dispose();
    },
  };
}

interface RigBuilderCtx {
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: Map<THREE.MeshStandardMaterial, { color: number; intensity: number }>;
  flameParts: THREE.Object3D[];
  orbitParts: THREE.Object3D[];
  mat: (
    color: string | number,
    opts?: {
      roughness?: number;
      metalness?: number;
      emissive?: string | number;
      emissiveIntensity?: number;
      flatShading?: boolean;
      transparent?: boolean;
      opacity?: number;
      side?: THREE.Side;
      flashable?: boolean;
    }
  ) => THREE.MeshStandardMaterial;
  mesh: (
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    pos?: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number],
    castShadow?: boolean
  ) => THREE.Mesh;
}

function createRigBuilderCtx(): RigBuilderCtx {
  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const baseEmissives = new Map<THREE.MeshStandardMaterial, { color: number; intensity: number }>();
  const flameParts: THREE.Object3D[] = [];
  const orbitParts: THREE.Object3D[] = [];

  const mat: RigBuilderCtx['mat'] = (color, opts = {}) => {
    const emissiveHex = opts.emissive !== undefined ? new THREE.Color(opts.emissive).getHex() : 0x000000;
    const emissiveIntensity = opts.emissiveIntensity ?? (opts.emissive !== undefined ? 0.65 : 0);
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.52,
      metalness: opts.metalness ?? 0.12,
      emissive: emissiveHex,
      emissiveIntensity,
      flatShading: opts.flatShading ?? false,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      side: opts.side ?? THREE.FrontSide,
    });
    if (opts.flashable !== false) {
      flashMaterials.push(m);
      baseEmissives.set(m, { color: emissiveHex, intensity: emissiveIntensity });
    }
    return m;
  };

  const mesh: RigBuilderCtx['mesh'] = (
    geo,
    material,
    pos = [0, 0, 0],
    rot = [0, 0, 0],
    scale = [1, 1, 1],
    castShadow = true
  ) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.scale.set(scale[0], scale[1], scale[2]);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    return m;
  };

  return { flashMaterials, baseEmissives, flameParts, orbitParts, mat, mesh };
}

function createContactShadowMesh(radiusX: number, radiusZ: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.015;
  m.renderOrder = 1;
  return m;
}

function addStylizedFace(
  ctx: RigBuilderCtx,
  headGroup: THREE.Group,
  opts: {
    skinColor: string;
    irisColor: string;
    browColor: string;
    headRadius?: number;
    stern?: boolean;
    feminine?: boolean;
  }
) {
  const r = opts.headRadius ?? 0.36;
  const skinMat = ctx.mat(opts.skinColor, { roughness: 0.68, metalness: 0.02 });
  const headMesh = ctx.mesh(new THREE.SphereGeometry(r, 18, 16), skinMat, [0, 0, 0], [0, 0, 0], [0.96, 1.02, 0.96]);
  headGroup.add(headMesh);

  // Subtle nose
  headGroup.add(
    ctx.mesh(new THREE.ConeGeometry(r * 0.12, r * 0.22, 6), skinMat, [0, -r * 0.05, r * 0.94], [Math.PI * 0.45, 0, 0], [1, 1, 1], false)
  );

  // Eyes
  const scleraMat = ctx.mat('#f8fafc', { roughness: 0.2, metalness: 0.05, flashable: false });
  const irisMat = ctx.mat(opts.irisColor, {
    roughness: 0.18,
    metalness: 0.1,
    emissive: opts.irisColor,
    emissiveIntensity: 0.22,
    flashable: false,
  });
  const pupilMat = ctx.mat('#020617', { roughness: 0.1, metalness: 0.1, flashable: false });
  const browMat = ctx.mat(opts.browColor, { roughness: 0.75, metalness: 0.05 });

  [-1, 1].forEach((side) => {
    const ex = side * r * 0.36;
    const ey = r * 0.07;
    const ez = r * 0.84;
    headGroup.add(
      ctx.mesh(new THREE.SphereGeometry(r * 0.17, 10, 10), scleraMat, [ex, ey, ez], [0, 0, 0], [1.05, 0.95, 0.5], false)
    );
    headGroup.add(
      ctx.mesh(new THREE.SphereGeometry(r * 0.11, 10, 10), irisMat, [ex, ey, ez + r * 0.07], [0, 0, 0], [1, 1, 0.45], false)
    );
    headGroup.add(
      ctx.mesh(new THREE.SphereGeometry(r * 0.055, 8, 8), pupilMat, [ex, ey, ez + r * 0.1], [0, 0, 0], [1, 1, 0.4], false)
    );
    // Eyebrow
    const browTilt = opts.stern ? -side * 0.24 : side * 0.08;
    headGroup.add(
      ctx.mesh(
        new THREE.BoxGeometry(r * 0.34, r * 0.075, r * 0.08),
        browMat,
        [ex, ey + r * 0.22, ez + r * 0.03],
        [0, 0, browTilt],
        [1, 1, 1],
        false
      )
    );
  });

  if (opts.feminine) {
    const blushMat = ctx.mat('#fb7185', { roughness: 0.8, transparent: true, opacity: 0.35, flashable: false });
    [-1, 1].forEach((side) => {
      headGroup.add(
        ctx.mesh(
          new THREE.SphereGeometry(r * 0.12, 8, 8),
          blushMat,
          [side * r * 0.5, -r * 0.12, r * 0.76],
          [0, 0, 0],
          [1.2, 0.65, 0.3],
          false
        )
      );
    });
  }
}

function createExtrudedWingGeo(points: Array<[number, number]>, depth = 0.07): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  points.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function addHeroAccessories(
  ctx: RigBuilderCtx,
  headGroup: THREE.Group,
  bodyGroup: THREE.Group,
  equippedAccessory: string | null,
  headTopY: number
): THREE.Group | undefined {
  if (!equippedAccessory) return undefined;

  if (equippedAccessory === 'mahkota_bintang') {
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, headTopY + 0.14, 0);
    const goldMat = ctx.mat('#fbbf24', { roughness: 0.22, metalness: 0.88, emissive: '#f59e0b', emissiveIntensity: 0.25 });
    const gemMat = ctx.mat('#38bdf8', { roughness: 0.12, metalness: 0.2, emissive: '#38bdf8', emissiveIntensity: 0.9 });
    crownGroup.add(ctx.mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 20), goldMat, [0, 0, 0], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      crownGroup.add(
        ctx.mesh(new THREE.ConeGeometry(0.055, 0.18, 4), goldMat, [Math.cos(a) * 0.22, 0.1, Math.sin(a) * 0.22])
      );
    }
    const starGem = ctx.mesh(new THREE.OctahedronGeometry(0.09, 0), gemMat, [0, 0.24, 0]);
    crownGroup.add(starGem);
    ctx.orbitParts.push(starGem);
    headGroup.add(crownGroup);
    return undefined;
  }

  if (equippedAccessory === 'kacamata_peneliti') {
    const frameMat = ctx.mat('#fbbf24', { roughness: 0.25, metalness: 0.85 });
    const lensMat = ctx.mat('#38bdf8', {
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.55,
      emissive: '#38bdf8',
      emissiveIntensity: 0.35,
      flashable: false,
    });
    const glassGroup = new THREE.Group();
    glassGroup.position.set(0, 0.03, 0.37);
    [-0.14, 0.14].forEach((gx) => {
      glassGroup.add(ctx.mesh(new THREE.TorusGeometry(0.095, 0.016, 8, 18), frameMat, [gx, 0, 0]));
      glassGroup.add(ctx.mesh(new THREE.CircleGeometry(0.085, 14), lensMat, [gx, 0, -0.005], [0, 0, 0], [1, 1, 1], false));
    });
    glassGroup.add(ctx.mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), frameMat, [0, 0.01, 0]));
    headGroup.add(glassGroup);
    return undefined;
  }

  if (equippedAccessory === 'aura_pelangi' || equippedAccessory === 'sayap_daun') {
    const auraGroup = new THREE.Group();
    auraGroup.position.set(0, 1.05, 0);
    const isLeaf = equippedAccessory === 'sayap_daun';
    const ringColor = isLeaf ? '#34d399' : '#38bdf8';
    const moteColor = isLeaf ? '#fde047' : '#c084fc';
    const ringMat = ctx.mat(ringColor, {
      roughness: 0.2,
      metalness: 0.5,
      emissive: ringColor,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.72,
      flashable: false,
    });
    const moteMat = ctx.mat(moteColor, {
      roughness: 0.25,
      metalness: 0.6,
      emissive: moteColor,
      emissiveIntensity: 0.9,
      flashable: false,
    });
    auraGroup.add(
      ctx.mesh(new THREE.TorusGeometry(0.82, 0.025, 8, 32), ringMat, [0, -0.25, 0], [Math.PI * 0.46, 0.18, 0], [1, 1, 1], false)
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const geo = isLeaf ? new THREE.ConeGeometry(0.07, 0.22, 4) : new THREE.OctahedronGeometry(0.075, 0);
      const m = ctx.mesh(geo, moteMat, [Math.cos(a) * 0.88, Math.sin(a * 2) * 0.24, Math.sin(a) * 0.88], [0.3, a, 0.4], [1, 1, 1], false);
      auraGroup.add(m);
    }
    bodyGroup.add(auraGroup);
    return auraGroup;
  }

  return undefined;
}

export function buildHero3D(hero: HeroDef, equippedAccessory: string | null): CharacterRig3D {
  const ctx = createRigBuilderCtx();
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const contactShadow = createContactShadowMesh(0.88, 0.55);
  root.add(contactShadow);

  const visualId: HeroId = hero.visualId || hero.id;
  const primary = hero.primaryColor || '#2563eb';
  const secondary = hero.secondaryColor || '#f59e0b';
  const accent = hero.accentColor || '#60a5fa';

  const headGroup = new THREE.Group();
  const weaponGroup = new THREE.Group();
  let headTopY = 0.42;

  if (visualId === 'ksatria') {
    // === KNIGHT (Steel & Custom Primary Plate Armor, Gold Trim, Cape, Broadsword) ===
    const armorMat = ctx.mat('#cbd5e1', { roughness: 0.26, metalness: 0.82 });
    const darkSteelMat = ctx.mat('#475569', { roughness: 0.36, metalness: 0.72 });
    const trimGoldMat = ctx.mat(secondary, { roughness: 0.24, metalness: 0.86 });
    const capeMat = ctx.mat(primary, { roughness: 0.78, metalness: 0.05, side: THREE.DoubleSide });
    const leatherMat = ctx.mat('#78350f', { roughness: 0.82, metalness: 0.05 });

    // Armored Legs & Sabatons grounded at y = 0
    [-0.22, 0.22].forEach((lx) => {
      bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.22, 0.14, 0.32), darkSteelMat, [lx, 0.07, 0.04]));
      bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.58, 10), armorMat, [lx, 0.42, 0]));
      bodyGroup.add(ctx.mesh(new THREE.SphereGeometry(0.125, 10, 8), trimGoldMat, [lx, 0.45, 0.07], [0, 0, 0], [1, 0.85, 0.7]));
    });

    // Sculpted Breastplate & Belt
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.76, 8), armorMat, [0, 1.08, 0]));
    bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.54, 0.38, 0.46), armorMat, [0, 1.18, 0.04]));
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.35, 0.38, 0.14, 10), leatherMat, [0, 0.74, 0]));
    bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.16, 0.16, 0.08), trimGoldMat, [0, 0.74, 0.36]));
    // Chest emblem cross
    bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.08, 0.34, 0.06), trimGoldMat, [0, 1.16, 0.29]));
    bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.28, 0.07, 0.06), trimGoldMat, [0, 1.22, 0.29]));

    // Flowing Cape
    const capeGeo = createExtrudedWingGeo(
      [
        [-0.36, 0],
        [0.36, 0],
        [0.54, -1.25],
        [-0.54, -1.25],
      ],
      0.06
    );
    const cape = ctx.mesh(capeGeo, capeMat, [0, 1.4, -0.26], [0.22, 0, 0]);
    bodyGroup.add(cape);

    // Shoulder Pauldrons
    [-0.5, 0.5].forEach((sx) => {
      bodyGroup.add(ctx.mesh(new THREE.SphereGeometry(0.22, 12, 10), armorMat, [sx, 1.38, 0], [0, 0, sx > 0 ? -0.3 : 0.3], [1.15, 0.85, 1.05]));
      bodyGroup.add(ctx.mesh(new THREE.TorusGeometry(0.19, 0.028, 8, 16), trimGoldMat, [sx, 1.31, 0], [Math.PI / 2, 0, 0]));
    });

    // Left Shield Arm + Heater Shield
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.5, 1.28, 0.08);
    leftArm.add(ctx.mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.52, 8), darkSteelMat, [0, -0.22, 0.08], [0.4, 0, 0.2]));
    const shieldGeo = createExtrudedWingGeo(
      [
        [-0.28, 0.34],
        [0.28, 0.34],
        [0.26, -0.06],
        [0, -0.4],
        [-0.26, -0.06],
      ],
      0.08
    );
    leftArm.add(ctx.mesh(shieldGeo, capeMat, [-0.14, -0.28, 0.28], [0, -0.55, 0]));
    leftArm.add(ctx.mesh(new THREE.OctahedronGeometry(0.11, 0), trimGoldMat, [-0.17, -0.24, 0.34], [0, -0.55, 0]));
    bodyGroup.add(leftArm);

    // Head + Open Barbute Helmet + Golden Plume
    headGroup.position.set(0, 1.82, 0);
    addStylizedFace(ctx, headGroup, {
      skinColor: '#f5c299',
      irisColor: primary,
      browColor: '#451a03',
      headRadius: 0.34,
      stern: true,
    });
    headGroup.add(
      ctx.mesh(
        new THREE.SphereGeometry(0.38, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        armorMat,
        [0, 0.03, -0.02]
      )
    );
    headGroup.add(ctx.mesh(new THREE.TorusGeometry(0.35, 0.032, 8, 22), trimGoldMat, [0, 0.07, 0.01], [Math.PI * 0.45, 0, 0]));
    // Swept Plume
    const plumeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.38, 0.02),
      new THREE.Vector3(0, 0.58, -0.24),
      new THREE.Vector3(0, 0.42, -0.52),
    ]);
    headGroup.add(ctx.mesh(new THREE.TubeGeometry(plumeCurve, 12, 0.095, 8, false), trimGoldMat));
    headTopY = 0.56;
    bodyGroup.add(headGroup);

    // Right Weapon Arm + Broadsword
    weaponGroup.position.set(0.5, 1.3, 0.06);
    weaponGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.09, 0.085, 0.48, 8), darkSteelMat, [0, -0.18, 0.14], [-0.8, 0, -0.12]));
    const sword = new THREE.Group();
    sword.position.set(0.08, -0.32, 0.38);
    sword.rotation.set(0.52, 0, -0.1);
    sword.add(ctx.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8), leatherMat, [0, -0.12, 0]));
    sword.add(ctx.mesh(new THREE.SphereGeometry(0.065, 10, 10), trimGoldMat, [0, -0.3, 0]));
    sword.add(ctx.mesh(new THREE.BoxGeometry(0.46, 0.08, 0.09), trimGoldMat, [0, 0.06, 0]));
    const bladeMat = ctx.mat('#f1f5f9', { roughness: 0.16, metalness: 0.94, emissive: accent, emissiveIntensity: 0.16 });
    sword.add(ctx.mesh(new THREE.BoxGeometry(0.13, 1.2, 0.045), bladeMat, [0, 0.68, 0]));
    sword.add(ctx.mesh(new THREE.ConeGeometry(0.095, 0.28, 4), bladeMat, [0, 1.42, 0], [0, Math.PI / 4, 0]));
    weaponGroup.add(sword);
    bodyGroup.add(weaponGroup);
  } else if (visualId === 'penyihir') {
    // === MAGE (Flowing Silk Robe, Pointed Wizard Hat, Arcane Crystal Staff) ===
    const robeMat = ctx.mat(primary, { roughness: 0.72, metalness: 0.08 });
    const tabardMat = ctx.mat(secondary, { roughness: 0.5, metalness: 0.2 });
    const goldMat = ctx.mat('#fbbf24', { roughness: 0.25, metalness: 0.85 });
    const hairMat = ctx.mat('#3b0764', { roughness: 0.65, metalness: 0.12 });
    const woodMat = ctx.mat('#5c2d16', { roughness: 0.86, metalness: 0.04 });
    const orbMat = ctx.mat(secondary, {
      roughness: 0.08,
      metalness: 0.15,
      emissive: secondary,
      emissiveIntensity: 1.05,
    });

    // Boots peeking below robe
    [-0.18, 0.18].forEach((lx) => {
      bodyGroup.add(ctx.mesh(new THREE.SphereGeometry(0.12, 10, 8), ctx.mat('#1e1b4b', { roughness: 0.65 }), [lx, 0.08, 0.1], [0, 0, 0], [1, 0.7, 1.4]));
    });

    // Layered Flowing Robe Skirt & Bodice
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.28, 0.62, 1.38, 14), robeMat, [0, 0.74, 0]));
    bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.24, 1.18, 0.06), tabardMat, [0, 0.78, 0.34], [-0.18, 0, 0]));
    bodyGroup.add(ctx.mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 18), goldMat, [0, 1.04, 0], [Math.PI / 2, 0, 0]));
    // Collar mantle
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.22, 12), robeMat, [0, 1.38, 0]));

    // Head + Cascading Hair + Pointed Wizard Hat
    headGroup.position.set(0, 1.78, 0);
    addStylizedFace(ctx, headGroup, {
      skinColor: '#fbd3b6',
      irisColor: secondary,
      browColor: '#581c87',
      headRadius: 0.33,
      feminine: true,
    });
    // Cascading back & side hair
    headGroup.add(ctx.mesh(new THREE.SphereGeometry(0.37, 14, 12), hairMat, [0, -0.06, -0.1], [0, 0, 0], [1.05, 1.25, 0.9]));
    [-0.31, 0.31].forEach((hx) => {
      headGroup.add(ctx.mesh(new THREE.CapsuleGeometry(0.085, 0.42, 6, 8), hairMat, [hx, -0.26, 0.08], [0, 0, hx > 0 ? -0.14 : 0.14]));
    });
    // Wide Hat Brim + Crooked Pointed Cone
    headGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.06, 20), robeMat, [0, 0.24, 0], [-0.08, 0, 0.05]));
    headGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.1, 16), tabardMat, [0, 0.3, 0], [-0.08, 0, 0.05]));
    headGroup.add(ctx.mesh(new THREE.BoxGeometry(0.12, 0.12, 0.08), goldMat, [0, 0.31, 0.38]));
    headGroup.add(ctx.mesh(new THREE.ConeGeometry(0.36, 0.85, 14), robeMat, [-0.05, 0.7, -0.06], [-0.2, 0, 0.14]));
    headTopY = 1.05;
    bodyGroup.add(headGroup);

    // Left Casting Arm
    bodyGroup.add(ctx.mesh(new THREE.ConeGeometry(0.14, 0.46, 10), robeMat, [-0.46, 1.18, 0.14], [0.6, 0, 0.35]));

    // Right Arm + Arcane Staff
    weaponGroup.position.set(0.46, 1.22, 0.1);
    weaponGroup.add(ctx.mesh(new THREE.ConeGeometry(0.14, 0.44, 10), robeMat, [0.04, -0.12, 0.1], [-0.7, 0, -0.25]));
    const staff = new THREE.Group();
    staff.position.set(0.14, -0.16, 0.32);
    staff.rotation.set(0.24, 0, -0.08);
    staff.add(ctx.mesh(new THREE.CylinderGeometry(0.042, 0.052, 2.05, 10), woodMat, [0, 0.08, 0]));
    staff.add(ctx.mesh(new THREE.TorusGeometry(0.17, 0.032, 8, 16, Math.PI * 1.4), goldMat, [0, 1.18, 0], [0, 0, -Math.PI * 0.2]));
    const orb = ctx.mesh(new THREE.OctahedronGeometry(0.17, 1), orbMat, [0, 1.24, 0]);
    staff.add(orb);
    ctx.orbitParts.push(orb);
    const orbRing = ctx.mesh(
      new THREE.TorusGeometry(0.26, 0.018, 6, 20),
      ctx.mat(accent, { emissive: accent, emissiveIntensity: 0.9, roughness: 0.2 }),
      [0, 1.24, 0],
      [Math.PI / 3, 0.4, 0],
      [1, 1, 1],
      false
    );
    staff.add(orbRing);
    ctx.orbitParts.push(orbRing);
    weaponGroup.add(staff);
    bodyGroup.add(weaponGroup);
  } else if (visualId === 'penjelajah') {
    // === RANGER / ARCHER (Hood, Cloak, Quiver, Recurve Light Bow) ===
    const tunicMat = ctx.mat(primary, { roughness: 0.74, metalness: 0.06 });
    const leatherMat = ctx.mat('#78350f', { roughness: 0.84, metalness: 0.05 });
    const bowWoodMat = ctx.mat(secondary, { roughness: 0.4, metalness: 0.35 });
    const glowArrowMat = ctx.mat(accent, { roughness: 0.15, metalness: 0.2, emissive: accent, emissiveIntensity: 1.0 });

    // Agile Boots & Legs
    [-0.19, 0.19].forEach((lx) => {
      bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.44, 10), leatherMat, [lx, 0.22, 0]));
      bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.09, 0.095, 0.32, 10), ctx.mat('#1e293b', { roughness: 0.75 }), [lx, 0.56, 0]));
    });

    // Tunic & Leather Harness
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.78, 10), tunicMat, [0, 1.04, 0]));
    bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.11, 0.76, 0.42), leatherMat, [0, 1.06, 0.03], [0, 0, 0.55]));
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.11, 12), leatherMat, [0, 0.74, 0]));

    // Back Quiver + Fletched Arrows
    const quiver = new THREE.Group();
    quiver.position.set(-0.22, 1.18, -0.32);
    quiver.rotation.set(0.18, 0, -0.45);
    quiver.add(ctx.mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.66, 8), leatherMat));
    [-0.04, 0, 0.04].forEach((ax) => {
      quiver.add(ctx.mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 6), ctx.mat('#fef3c7', { roughness: 0.5 }), [ax, 0.42, 0]));
      quiver.add(ctx.mesh(new THREE.ConeGeometry(0.04, 0.1, 4), glowArrowMat, [ax, 0.52, 0]));
    });
    bodyGroup.add(quiver);

    // Ranger Cloak
    const cloakGeo = createExtrudedWingGeo(
      [
        [-0.32, 0],
        [0.32, 0],
        [0.44, -1.05],
        [-0.44, -1.05],
      ],
      0.05
    );
    bodyGroup.add(ctx.mesh(cloakGeo, ctx.mat('#064e3b', { roughness: 0.8 }), [0, 1.36, -0.22], [0.22, 0, 0]));

    // Head + Pointed Hood
    headGroup.position.set(0, 1.76, 0);
    addStylizedFace(ctx, headGroup, {
      skinColor: '#f2bc91',
      irisColor: '#d97706',
      browColor: '#92400e',
      headRadius: 0.32,
      feminine: true,
    });
    headGroup.add(
      ctx.mesh(new THREE.SphereGeometry(0.39, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.72), tunicMat, [0, 0.03, -0.05], [-0.25, 0, 0])
    );
    headGroup.add(ctx.mesh(new THREE.ConeGeometry(0.24, 0.52, 10), tunicMat, [0, 0.18, -0.36], [-1.1, 0, 0]));
    headTopY = 0.46;
    bodyGroup.add(headGroup);

    // Weapon Group: Extended Bow Arm + Recurve Bow + Glowing Arrow
    weaponGroup.position.set(0.38, 1.24, 0.16);
    weaponGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.48, 8), tunicMat, [0, -0.04, 0.2], [Math.PI * 0.48, 0, 0]));
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0.06, -0.02, 0.48);
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.78, -0.22),
      new THREE.Vector3(0, -0.4, 0.16),
      new THREE.Vector3(0, 0, 0.22),
      new THREE.Vector3(0, 0.4, 0.16),
      new THREE.Vector3(0, 0.78, -0.22),
    ]);
    bowGroup.add(ctx.mesh(new THREE.TubeGeometry(bowCurve, 18, 0.042, 8, false), bowWoodMat));
    // Bowstring
    const stringMat = ctx.mat('#e2e8f0', { roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.25, flashable: false });
    bowGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.54, 6), stringMat, [0, 0, -0.22], [0, 0, 0], [1, 1, 1], false));
    // Nocked Glowing Arrow
    bowGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 6), glowArrowMat, [0, 0, 0.18], [Math.PI / 2, 0, 0]));
    bowGroup.add(ctx.mesh(new THREE.ConeGeometry(0.07, 0.2, 4), glowArrowMat, [0, 0, 0.68], [Math.PI / 2, 0, 0]));
    weaponGroup.add(bowGroup);
    bodyGroup.add(weaponGroup);
  } else {
    // === PENJAGA HUTAN (Male Elf with Long Pointed Ears & Heavy Woodland Battle Axe) ===
    const tunicMat = ctx.mat(secondary, { roughness: 0.74, metalness: 0.08 });
    const hairMat = ctx.mat(primary, { roughness: 0.52, metalness: 0.16 });
    const leatherMat = ctx.mat('#78350f', { roughness: 0.85, metalness: 0.06 });
    const bladeMat = ctx.mat('#e2e8f0', { roughness: 0.2, metalness: 0.9, emissive: accent, emissiveIntensity: 0.18 });
    const gemMat = ctx.mat(accent, { roughness: 0.12, metalness: 0.2, emissive: accent, emissiveIntensity: 0.9 });

    // Woodland Boots & Tunic
    [-0.2, 0.2].forEach((lx) => {
      bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.45, 10), leatherMat, [lx, 0.225, 0]));
      bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.1, 0.105, 0.32, 10), ctx.mat('#334155', { roughness: 0.75 }), [lx, 0.56, 0]));
    });
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.8, 10), tunicMat, [0, 1.08, 0]));
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.12, 12), leatherMat, [0, 0.74, 0]));
    bodyGroup.add(ctx.mesh(new THREE.OctahedronGeometry(0.085, 0), gemMat, [0, 0.74, 0.38]));
    bodyGroup.add(ctx.mesh(new THREE.SphereGeometry(0.21, 10, 8), leatherMat, [-0.46, 1.38, 0], [0, 0, 0.25], [1.1, 0.8, 1]));

    // Head + Long Pointed Elf Ears + Swept Amber Hair
    headGroup.position.set(0, 1.8, 0);
    addStylizedFace(ctx, headGroup, {
      skinColor: '#f2bc91',
      irisColor: '#10b981',
      browColor: '#92400e',
      headRadius: 0.34,
      stern: true,
    });
    const earMat = ctx.mat('#f2bc91', { roughness: 0.68, metalness: 0.02 });
    [-1, 1].forEach((side) => {
      headGroup.add(
        ctx.mesh(new THREE.ConeGeometry(0.09, 0.54, 6), earMat, [side * 0.48, 0.04, -0.02], [0, 0, -side * 1.25])
      );
    });
    // Swept Spiky Hair Crown
    headGroup.add(ctx.mesh(new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, [0, 0.05, -0.02]));
    [-0.18, 0, 0.18].forEach((sx, i) => {
      headGroup.add(ctx.mesh(new THREE.ConeGeometry(0.11, 0.3, 6), hairMat, [sx, 0.34, -0.08 - i * 0.02], [-0.45, 0, -sx * 0.6]));
    });
    headTopY = 0.5;
    bodyGroup.add(headGroup);

    // Weapon Group: Woodland Battle Axe
    weaponGroup.position.set(0.48, 1.28, 0.08);
    weaponGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.085, 0.08, 0.46, 8), tunicMat, [0, -0.16, 0.14], [-0.75, 0, -0.1]));
    const axe = new THREE.Group();
    axe.position.set(0.08, -0.28, 0.38);
    axe.rotation.set(0.45, 0, -0.12);
    axe.add(ctx.mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.65, 8), leatherMat, [0, 0.38, 0]));
    const axeBladeGeo = createExtrudedWingGeo(
      [
        [0, 0.28],
        [0.44, 0.44],
        [0.54, 0],
        [0.44, -0.44],
        [0, -0.24],
      ],
      0.06
    );
    axe.add(ctx.mesh(axeBladeGeo, bladeMat, [0, 0.92, 0], [0, Math.PI / 2, 0]));
    axe.add(ctx.mesh(new THREE.OctahedronGeometry(0.095, 0), gemMat, [0, 0.92, 0.04]));
    weaponGroup.add(axe);
    bodyGroup.add(weaponGroup);
  }

  const auraGroup = addHeroAccessories(ctx, headGroup, bodyGroup, equippedAccessory, headTopY);

  // Protective Shield Dome (toggled visible when hero activates shield!)
  const shieldDome = ctx.mesh(
    new THREE.SphereGeometry(1.38, 22, 18),
    ctx.mat('#38bdf8', {
      roughness: 0.1,
      metalness: 0.2,
      emissive: '#38bdf8',
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      flashable: false,
    }),
    [0, 1.15, 0],
    [0, 0, 0],
    [1, 1.05, 1],
    false
  );
  shieldDome.visible = false;
  shieldDome.renderOrder = 4;
  bodyGroup.add(shieldDome);

  return {
    root,
    bodyGroup,
    headGroup,
    weaponGroup,
    auraGroup,
    flameParts: ctx.flameParts,
    orbitParts: ctx.orbitParts,
    contactShadow,
    shieldDome,
    flashMaterials: ctx.flashMaterials,
    baseEmissives: ctx.baseEmissives,
    isFloating: false,
    baseY: 0,
    baseScale: 1,
    headHeight: 2.35,
    dispose: () => disposeObject3D(root),
  };
}

export function buildMonster3D(monster: MonsterDef): CharacterRig3D {
  const ctx = createRigBuilderCtx();
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const arch: MonsterArchetype = monster.archetype;
  const primary = monster.primaryColor || '#f59e0b';
  const accent = monster.accentColor || '#fde047';
  const isBoss = monster.tier === 'boss';

  const contactShadow = createContactShadowMesh(isBoss ? 1.18 : 0.92, isBoss ? 0.72 : 0.56);
  root.add(contactShadow);

  let headGroup: THREE.Group | undefined;
  let weaponGroup: THREE.Group | undefined;
  let leftWing: THREE.Group | undefined;
  let rightWing: THREE.Group | undefined;
  let tailGroup: THREE.Group | undefined;
  let auraGroup: THREE.Group | undefined;
  let isFloating = false;
  let baseY = 0;
  let headHeight = isBoss ? 2.65 : 2.25;

  const addGlowingEyes = (
    parent: THREE.Group,
    posY: number,
    posZ: number,
    spreadX: number,
    radius: number,
    eyeColor: string
  ) => {
    const eMat = ctx.mat(eyeColor, {
      roughness: 0.12,
      metalness: 0.1,
      emissive: eyeColor,
      emissiveIntensity: 1.1,
      flashable: false,
    });
    const pMat = ctx.mat('#020617', { roughness: 0.1, flashable: false });
    [-1, 1].forEach((s) => {
      parent.add(ctx.mesh(new THREE.SphereGeometry(radius, 10, 8), eMat, [s * spreadX, posY, posZ], [0, 0, 0], [1.15, 0.85, 0.6], false));
      parent.add(ctx.mesh(new THREE.BoxGeometry(radius * 0.35, radius * 1.35, radius * 0.4), pMat, [s * spreadX, posY, posZ + radius * 0.5], [0, 0, 0], [1, 1, 1], false));
    });
  };

  if (arch === 'slime_angka' || arch === 'raja_slime') {
    // === MACAN TUTUL EKOR API (slime_angka) & SINGA SURAI API (raja_slime) ===
    const isLion = arch === 'raja_slime';
    const furMat = ctx.mat(primary, { roughness: 0.74, metalness: 0.05 });
    const bellyMat = ctx.mat('#fef3c7', { roughness: 0.78, metalness: 0.02 });
    const spotMat = ctx.mat('#451a03', { roughness: 0.85, metalness: 0.04 });
    const flameOuterMat = ctx.mat(accent, { roughness: 0.2, emissive: '#f97316', emissiveIntensity: 1.1 });
    const flameInnerMat = ctx.mat('#fef08a', { roughness: 0.15, emissive: '#fde047', emissiveIntensity: 1.4, flashable: false });

    // 4 Feline Legs grounded at y = 0
    const legCoords: Array<[number, number]> = [
      [-0.36, 0.44],
      [0.36, 0.44],
      [-0.34, -0.44],
      [0.34, -0.44],
    ];
    legCoords.forEach(([lx, lz]) => {
      bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.68, 8), furMat, [lx, 0.36, lz]));
      bodyGroup.add(ctx.mesh(new THREE.SphereGeometry(0.125, 8, 8), bellyMat, [lx, 0.08, lz + 0.06], [0, 0, 0], [1, 0.65, 1.3]));
    });

    // Muscular Feline Torso
    bodyGroup.add(ctx.mesh(new THREE.CapsuleGeometry(0.38, 0.72, 8, 12), furMat, [0, 0.84, 0], [Math.PI / 2, 0, 0]));
    bodyGroup.add(ctx.mesh(new THREE.CapsuleGeometry(0.28, 0.56, 6, 10), bellyMat, [0, 0.72, 0.04], [Math.PI / 2, 0, 0]));

    if (!isLion) {
      // Leopard rosette spots
      [
        [-0.36, 0.92, 0.15],
        [0.36, 0.9, -0.1],
        [-0.35, 0.86, -0.25],
        [0.35, 0.94, 0.22],
        [0, 1.2, -0.1],
      ].forEach(([sx, sy, sz]) => {
        bodyGroup.add(ctx.mesh(new THREE.SphereGeometry(0.085, 8, 6), spotMat, [sx, sy, sz], [0, 0, 0], [1, 0.8, 1], false));
      });
    }

    // Feline Head
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.24, 0.68);
    headGroup.add(ctx.mesh(new THREE.SphereGeometry(isLion ? 0.42 : 0.36, 14, 12), furMat));
    headGroup.add(ctx.mesh(new THREE.SphereGeometry(0.22, 10, 8), bellyMat, [0, -0.1, 0.32], [0, 0, 0], [1.15, 0.82, 0.9]));
    headGroup.add(ctx.mesh(new THREE.ConeGeometry(0.08, 0.1, 4), spotMat, [0, -0.02, 0.5], [Math.PI, 0, 0]));
    // Rounded ears
    [-0.28, 0.28].forEach((ex) => {
      headGroup!.add(ctx.mesh(new THREE.SphereGeometry(0.12, 8, 8), furMat, [ex, 0.32, -0.02], [0, 0, 0], [1, 1.1, 0.55]));
    });
    // Twin fangs
    const fangMat = ctx.mat('#ffffff', { roughness: 0.2, metalness: 0.1 });
    [-0.1, 0.1].forEach((fx) => {
      headGroup!.add(ctx.mesh(new THREE.ConeGeometry(0.038, 0.15, 6), fangMat, [fx, -0.22, 0.42], [Math.PI, 0, 0]));
    });
    addGlowingEyes(headGroup, 0.08, 0.34, 0.16, 0.08, '#fef08a');

    if (isLion) {
      // Blazing Fire Mane Ring around Lion Head
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const spike = ctx.mesh(
          new THREE.ConeGeometry(0.16, 0.46, 5),
          i % 2 === 0 ? flameOuterMat : flameInnerMat,
          [Math.cos(a) * 0.42, Math.sin(a) * 0.42, -0.04],
          [0, 0, a - Math.PI / 2]
        );
        headGroup.add(spike);
        ctx.flameParts.push(spike);
      }
    }
    bodyGroup.add(headGroup);

    // Curved Flame Tail
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.92, -0.58);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.25, -0.45),
      new THREE.Vector3(0, 0.72, -0.56),
    ]);
    tailGroup.add(ctx.mesh(new THREE.TubeGeometry(tailCurve, 12, 0.065, 8, false), furMat));
    const tailFlame = ctx.mesh(new THREE.ConeGeometry(0.22, 0.56, 7), flameOuterMat, [0, 0.95, -0.56]);
    const tailCore = ctx.mesh(new THREE.ConeGeometry(0.12, 0.34, 6), flameInnerMat, [0, 0.9, -0.54]);
    tailGroup.add(tailFlame, tailCore);
    ctx.flameParts.push(tailFlame, tailCore);
    bodyGroup.add(tailGroup);
    headHeight = isLion ? 2.15 : 1.95;
  } else if (arch === 'kelelawar_pecahan') {
    // === KELELAWAR UNGU BERTARING ===
    isFloating = true;
    baseY = 0.72;
    const batMat = ctx.mat(primary, { roughness: 0.62, metalness: 0.14 });
    const wingMembraneMat = ctx.mat('#4c1d95', { roughness: 0.58, metalness: 0.12, side: THREE.DoubleSide });
    const fangMat = ctx.mat('#ffffff', { roughness: 0.18, metalness: 0.1 });

    bodyGroup.add(ctx.mesh(new THREE.SphereGeometry(0.46, 14, 12), batMat, [0, 0.9, 0], [0, 0, 0], [0.95, 1.15, 0.88]));
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.05, 0.12);
    [-0.28, 0.28].forEach((ex) => {
      headGroup!.add(ctx.mesh(new THREE.ConeGeometry(0.14, 0.52, 5), batMat, [ex, 0.45, -0.05], [0, 0, ex > 0 ? -0.25 : 0.25]));
    });
    addGlowingEyes(headGroup, 0.06, 0.38, 0.17, 0.09, '#fef08a');
    // Long prominent twin fangs
    [-0.14, 0.14].forEach((fx) => {
      headGroup!.add(ctx.mesh(new THREE.ConeGeometry(0.05, 0.28, 6), fangMat, [fx, -0.22, 0.36], [Math.PI, 0, 0]));
    });
    bodyGroup.add(headGroup);

    const wingGeo = createExtrudedWingGeo(
      [
        [0, 0.25],
        [0.65, 0.68],
        [1.32, 0.38],
        [1.05, -0.26],
        [0.68, -0.12],
        [0.35, -0.34],
        [0, -0.12],
      ],
      0.045
    );
    leftWing = new THREE.Group();
    leftWing.position.set(-0.36, 0.96, -0.08);
    leftWing.add(ctx.mesh(wingGeo, wingMembraneMat, [0, 0, 0], [0, Math.PI, 0]));
    bodyGroup.add(leftWing);

    rightWing = new THREE.Group();
    rightWing.position.set(0.36, 0.96, -0.08);
    rightWing.add(ctx.mesh(wingGeo, wingMembraneMat, [0, 0, 0], [0, 0, 0]));
    bodyGroup.add(rightWing);
    headHeight = 2.45;
  } else if (arch === 'golem_pecahan') {
    // === GOLEM BATU MANUSIA (Boss) ===
    const stoneMat = ctx.mat(primary, { roughness: 0.88, metalness: 0.12, flatShading: true });
    const darkStoneMat = ctx.mat('#334155', { roughness: 0.92, metalness: 0.1, flatShading: true });
    const coreMat = ctx.mat(accent, { roughness: 0.12, metalness: 0.25, emissive: accent, emissiveIntensity: 1.3 });

    // Heavy Stone Legs
    [-0.36, 0.36].forEach((lx) => {
      bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.38, 0.72, 0.42), darkStoneMat, [lx, 0.36, 0]));
    });
    // Massive Faceted Torso + Glowing Rune Core
    bodyGroup.add(ctx.mesh(new THREE.DodecahedronGeometry(0.76, 0), stoneMat, [0, 1.32, 0], [0.1, 0.3, 0], [1.15, 1.05, 0.85]));
    const core = ctx.mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat, [0, 1.32, 0.56]);
    bodyGroup.add(core);
    ctx.orbitParts.push(core);

    // Heavy Stone Arms
    [-0.95, 0.95].forEach((ax) => {
      const arm = new THREE.Group();
      arm.position.set(ax, 1.56, 0.08);
      arm.add(ctx.mesh(new THREE.DodecahedronGeometry(0.3, 0), stoneMat, [0, 0, 0]));
      arm.add(ctx.mesh(new THREE.BoxGeometry(0.36, 0.78, 0.38), darkStoneMat, [ax > 0 ? 0.06 : -0.06, -0.56, 0.14], [-0.22, 0, 0]));
      arm.add(ctx.mesh(new THREE.DodecahedronGeometry(0.24, 0), coreMat, [ax > 0 ? 0.06 : -0.06, -0.96, 0.24], [0, 0, 0], [0.6, 0.6, 0.6]));
      if (ax > 0) weaponGroup = arm;
      bodyGroup.add(arm);
    });

    // Angular Stone Head
    headGroup = new THREE.Group();
    headGroup.position.set(0, 2.12, 0.12);
    headGroup.add(ctx.mesh(new THREE.BoxGeometry(0.56, 0.46, 0.5), stoneMat));
    addGlowingEyes(headGroup, 0.04, 0.26, 0.15, 0.08, accent);
    bodyGroup.add(headGroup);
    headHeight = 2.65;
  } else if (arch === 'penjaga_sudut') {
    // === ULAR KOBRA BESAR HIJAU KUNING ===
    const scaleMat = ctx.mat(primary, { roughness: 0.44, metalness: 0.16 });
    const bellyMat = ctx.mat(accent, { roughness: 0.5, metalness: 0.14 });
    const tongueMat = ctx.mat('#ef4444', { roughness: 0.35, emissive: '#ef4444', emissiveIntensity: 0.4 });

    // Coiled Serpentine Base
    bodyGroup.add(ctx.mesh(new THREE.TorusGeometry(0.68, 0.2, 10, 24), scaleMat, [0, 0.2, 0], [Math.PI / 2, 0, 0]));
    bodyGroup.add(ctx.mesh(new THREE.TorusGeometry(0.46, 0.17, 10, 20), scaleMat, [0, 0.46, -0.05], [Math.PI / 2, 0, 0]));

    // Upright S-Curved Cobra Neck
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.45, -0.1),
      new THREE.Vector3(0, 1.05, -0.22),
      new THREE.Vector3(0, 1.68, 0.08),
      new THREE.Vector3(0, 1.92, 0.26),
    ]);
    bodyGroup.add(ctx.mesh(new THREE.TubeGeometry(neckCurve, 18, 0.2, 10, false), scaleMat));

    // Flared Cobra Hood + Golden Belly Ribs
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.72, 0.16);
    const hoodGeo = createExtrudedWingGeo(
      [
        [0, 0.52],
        [0.64, 0.28],
        [0.72, -0.12],
        [0.42, -0.58],
        [-0.42, -0.58],
        [-0.72, -0.12],
        [-0.64, 0.28],
      ],
      0.14
    );
    headGroup.add(ctx.mesh(hoodGeo, scaleMat, [0, -0.05, -0.06]));
    headGroup.add(ctx.mesh(new THREE.BoxGeometry(0.38, 0.92, 0.1), bellyMat, [0, -0.12, 0.04]));
    // Cobra Head + Slit Eyes + Forked Tongue
    headGroup.add(ctx.mesh(new THREE.SphereGeometry(0.32, 12, 10), scaleMat, [0, 0.22, 0.18], [0, 0, 0], [1.15, 0.8, 1.35]));
    addGlowingEyes(headGroup, 0.26, 0.48, 0.16, 0.075, '#fef08a');
    const tongue = ctx.mesh(new THREE.BoxGeometry(0.05, 0.03, 0.36), tongueMat, [0, 0.06, 0.62], [0.25, 0, 0]);
    headGroup.add(tongue);
    ctx.flameParts.push(tongue);
    bodyGroup.add(headGroup);
    headHeight = 2.45;
  } else if (arch === 'naga_geometri') {
    // === NAGA MERAH (4 KAKI & 2 SAYAP — Boss) ===
    const dragonMat = ctx.mat(primary, { roughness: 0.42, metalness: 0.24 });
    const bellyMat = ctx.mat(accent, { roughness: 0.36, metalness: 0.45 });
    const wingMat = ctx.mat('#991b1b', { roughness: 0.55, metalness: 0.16, side: THREE.DoubleSide });

    // 4 Grounded Dragon Legs
    [
      [-0.42, 0.48],
      [0.42, 0.48],
      [-0.44, -0.48],
      [0.44, -0.48],
    ].forEach(([lx, lz]) => {
      bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.7, 8), dragonMat, [lx, 0.35, lz]));
      bodyGroup.add(ctx.mesh(new THREE.ConeGeometry(0.12, 0.24, 5), bellyMat, [lx, 0.08, lz + 0.12], [Math.PI * 0.45, 0, 0]));
    });

    // Muscular Dragon Body + Gold Belly
    bodyGroup.add(ctx.mesh(new THREE.CapsuleGeometry(0.46, 0.85, 8, 12), dragonMat, [0, 0.88, 0], [Math.PI / 2, 0, 0]));
    bodyGroup.add(ctx.mesh(new THREE.CapsuleGeometry(0.32, 0.7, 6, 10), bellyMat, [0, 0.72, 0.02], [Math.PI / 2, 0, 0]));

    // Arched Neck + Horned Dragon Head
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.56, 0.64);
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.72, 10), dragonMat, [0, 1.25, 0.46], [0.42, 0, 0]));
    headGroup.add(ctx.mesh(new THREE.BoxGeometry(0.44, 0.36, 0.62), dragonMat, [0, 0, 0.14]));
    headGroup.add(ctx.mesh(new THREE.BoxGeometry(0.34, 0.16, 0.44), bellyMat, [0, -0.14, 0.22]));
    [-0.18, 0.18].forEach((hx) => {
      headGroup!.add(ctx.mesh(new THREE.ConeGeometry(0.08, 0.56, 6), bellyMat, [hx, 0.32, -0.18], [-0.55, 0, hx > 0 ? -0.3 : 0.3]));
    });
    addGlowingEyes(headGroup, 0.08, 0.36, 0.19, 0.085, '#fef08a');
    bodyGroup.add(headGroup);

    // 2 Wide Articulated Dragon Wings
    const dWingGeo = createExtrudedWingGeo(
      [
        [0, 0.22],
        [0.72, 0.96],
        [1.56, 0.68],
        [1.36, -0.16],
        [0.84, 0.04],
        [0.44, -0.28],
        [0, -0.12],
      ],
      0.06
    );
    leftWing = new THREE.Group();
    leftWing.position.set(-0.36, 1.24, 0.04);
    leftWing.add(ctx.mesh(dWingGeo, wingMat, [0, 0, 0], [0.15, Math.PI + 0.2, 0]));
    bodyGroup.add(leftWing);

    rightWing = new THREE.Group();
    rightWing.position.set(0.36, 1.24, 0.04);
    rightWing.add(ctx.mesh(dWingGeo, wingMat, [0, 0, 0], [0.15, -0.2, 0]));
    bodyGroup.add(rightWing);

    // Spiked Tail
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.84, -0.64);
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.12, -0.58),
      new THREE.Vector3(0, 0.24, -1.02),
    ]);
    tailGroup.add(ctx.mesh(new THREE.TubeGeometry(tCurve, 12, 0.1, 8, false), dragonMat));
    tailGroup.add(ctx.mesh(new THREE.ConeGeometry(0.14, 0.32, 4), bellyMat, [0, 0.3, -1.12], [-Math.PI / 2, 0, 0]));
    bodyGroup.add(tailGroup);
    headHeight = 2.4;
  } else if (arch === 'serigala_persamaan') {
    // === SERIGALA ABU-ABU SALJU ===
    const furMat = ctx.mat(primary, { roughness: 0.78, metalness: 0.05 });
    const snowMat = ctx.mat(accent, { roughness: 0.45, metalness: 0.12, emissive: '#bae6fd', emissiveIntensity: 0.18 });
    const fangMat = ctx.mat('#ffffff', { roughness: 0.16, metalness: 0.1 });

    // 4 Wolf Legs + Frost Claws
    [
      [-0.32, 0.45],
      [0.32, 0.45],
      [-0.3, -0.45],
      [0.3, -0.45],
    ].forEach(([lx, lz]) => {
      bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.72, 8), furMat, [lx, 0.36, lz]));
      bodyGroup.add(ctx.mesh(new THREE.ConeGeometry(0.075, 0.18, 4), fangMat, [lx, 0.06, lz + 0.1], [Math.PI * 0.45, 0, 0]));
    });

    // Wolf Torso + Sculpted Snow Mantle
    bodyGroup.add(ctx.mesh(new THREE.CapsuleGeometry(0.36, 0.78, 8, 12), furMat, [0, 0.86, 0], [Math.PI / 2, 0, 0]));
    bodyGroup.add(ctx.mesh(new THREE.CapsuleGeometry(0.32, 0.68, 6, 10), snowMat, [0, 1.06, 0.04], [Math.PI / 2, 0, 0], [1.05, 1, 0.62]));

    // Wolf Head + Snout + Pointed Ears + Fangs
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.24, 0.66);
    headGroup.add(ctx.mesh(new THREE.SphereGeometry(0.35, 12, 10), furMat));
    headGroup.add(ctx.mesh(new THREE.ConeGeometry(0.2, 0.46, 6), furMat, [0, -0.06, 0.38], [Math.PI / 2, 0, 0]));
    [-0.22, 0.22].forEach((ex) => {
      headGroup!.add(ctx.mesh(new THREE.ConeGeometry(0.11, 0.36, 5), furMat, [ex, 0.36, -0.04], [0, 0, ex > 0 ? -0.18 : 0.18]));
    });
    [-0.09, 0.09].forEach((fx) => {
      headGroup!.add(ctx.mesh(new THREE.ConeGeometry(0.036, 0.16, 5), fangMat, [fx, -0.18, 0.46], [Math.PI, 0, 0]));
    });
    addGlowingEyes(headGroup, 0.08, 0.31, 0.15, 0.078, '#38bdf8');
    bodyGroup.add(headGroup);

    // Bushy Snow-Tipped Tail
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.9, -0.6);
    tailGroup.add(ctx.mesh(new THREE.ConeGeometry(0.17, 0.68, 8), snowMat, [0, 0.14, -0.28], [-1.05, 0, 0]));
    bodyGroup.add(tailGroup);
    headHeight = 1.95;
  } else if (arch === 'raksasa_aljabar') {
    // === RAKSASA JUBAH PUTIH TONGKAT SALJU (Boss) ===
    const robeMat = ctx.mat(primary, { roughness: 0.65, metalness: 0.1 });
    const iceMat = ctx.mat(accent, { roughness: 0.15, metalness: 0.25, emissive: accent, emissiveIntensity: 0.95 });
    const beardMat = ctx.mat('#ffffff', { roughness: 0.78, metalness: 0.04 });

    // Towering Frost Robe
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.46, 0.78, 1.75, 12), robeMat, [0, 0.88, 0]));
    bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.32, 1.56, 0.1), iceMat, [0, 0.88, 0.56], [-0.16, 0, 0]));
    [-0.64, 0.64].forEach((sx) => {
      bodyGroup.add(ctx.mesh(new THREE.DodecahedronGeometry(0.28, 0), robeMat, [sx, 1.62, 0]));
    });

    // Giant Head + Flowing White Beard
    headGroup = new THREE.Group();
    headGroup.position.set(0, 2.08, 0.04);
    addStylizedFace(ctx, headGroup, {
      skinColor: '#e2a87c',
      irisColor: '#0284c7',
      browColor: '#f8fafc',
      headRadius: 0.36,
      stern: true,
    });
    headGroup.add(ctx.mesh(new THREE.ConeGeometry(0.28, 0.62, 7), beardMat, [0, -0.36, 0.22], [Math.PI, 0, 0]));
    headGroup.add(ctx.mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 18), iceMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]));
    bodyGroup.add(headGroup);

    // Frost Staff
    weaponGroup = new THREE.Group();
    weaponGroup.position.set(0.66, 1.48, 0.14);
    const staff = new THREE.Group();
    staff.position.set(0.12, -0.18, 0.28);
    staff.add(ctx.mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.35, 8), ctx.mat('#0284c7', { roughness: 0.3, metalness: 0.6 }), [0, 0.08, 0]));
    const iceGem = ctx.mesh(new THREE.OctahedronGeometry(0.24, 0), iceMat, [0, 1.38, 0]);
    staff.add(iceGem);
    ctx.orbitParts.push(iceGem);
    weaponGroup.add(staff);
    bodyGroup.add(weaponGroup);
    headHeight = 2.75;
  } else if (arch === 'burung_teka_teki') {
    // === BURUNG PHOENIX MERAH EKOR API ===
    isFloating = true;
    baseY = 0.62;
    const phoenixMat = ctx.mat(primary, { roughness: 0.42, metalness: 0.18 });
    const goldFlameMat = ctx.mat(accent, { roughness: 0.2, emissive: '#f97316', emissiveIntensity: 1.05 });

    bodyGroup.add(ctx.mesh(new THREE.SphereGeometry(0.42, 14, 12), phoenixMat, [0, 0.9, 0], [0, 0, 0], [0.9, 1.25, 1.05]));
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.56, 0.22);
    headGroup.add(ctx.mesh(new THREE.SphereGeometry(0.28, 12, 10), phoenixMat));
    headGroup.add(ctx.mesh(new THREE.ConeGeometry(0.12, 0.34, 5), goldFlameMat, [0, -0.02, 0.34], [Math.PI * 0.56, 0, 0]));
    // Phoenix Crown Crest
    [-0.08, 0, 0.08].forEach((cx, i) => {
      const crest = ctx.mesh(new THREE.ConeGeometry(0.07, 0.38 + i * 0.05, 5), goldFlameMat, [cx, 0.32, -0.1], [-0.45, 0, -cx * 1.4]);
      headGroup!.add(crest);
      ctx.flameParts.push(crest);
    });
    addGlowingEyes(headGroup, 0.05, 0.22, 0.15, 0.07, '#fef08a');
    bodyGroup.add(headGroup);

    // Wide Fiery Wings
    const pWingGeo = createExtrudedWingGeo(
      [
        [0, 0.26],
        [0.62, 0.84],
        [1.42, 0.56],
        [1.16, 0.12],
        [1.26, -0.14],
        [0.72, -0.24],
        [0, -0.14],
      ],
      0.055
    );
    leftWing = new THREE.Group();
    leftWing.position.set(-0.34, 1.04, -0.04);
    leftWing.add(ctx.mesh(pWingGeo, phoenixMat, [0, 0, 0], [0, Math.PI, 0]));
    leftWing.add(ctx.mesh(pWingGeo, goldFlameMat, [-0.14, 0.04, -0.04], [0, Math.PI, 0], [0.82, 0.72, 0.8]));
    bodyGroup.add(leftWing);

    rightWing = new THREE.Group();
    rightWing.position.set(0.34, 1.04, -0.04);
    rightWing.add(ctx.mesh(pWingGeo, phoenixMat));
    rightWing.add(ctx.mesh(pWingGeo, goldFlameMat, [0.14, 0.04, -0.04], [0, 0, 0], [0.82, 0.72, 0.8]));
    bodyGroup.add(rightWing);

    // Triple Fiery Tail Plumes
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.56, -0.34);
    [-0.22, 0, 0.22].forEach((tx) => {
      const plume = ctx.mesh(new THREE.ConeGeometry(0.14, 0.92, 6), goldFlameMat, [tx, -0.26, -0.26], [-2.25, 0, tx * 0.7]);
      tailGroup!.add(plume);
      ctx.flameParts.push(plume);
    });
    bodyGroup.add(tailGroup);
    headHeight = 2.45;
  } else if (arch === 'penyihir_logika') {
    // === PENYIHIR JUBAH HITAM TONGKAT SIHIR (Boss) ===
    isFloating = true;
    baseY = 0.26;
    const cloakMat = ctx.mat(primary, { roughness: 0.72, metalness: 0.15 });
    const arcaneMat = ctx.mat(accent, { roughness: 0.18, metalness: 0.25, emissive: accent, emissiveIntensity: 1.1 });

    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.34, 0.68, 1.56, 12), cloakMat, [0, 0.8, 0]));
    bodyGroup.add(ctx.mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 20), arcaneMat, [0, 1.48, 0], [Math.PI / 2, 0, 0]));

    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.86, 0);
    headGroup.add(ctx.mesh(new THREE.SphereGeometry(0.32, 12, 10), ctx.mat('#cbd5e1', { roughness: 0.65 })));
    addGlowingEyes(headGroup, 0.04, 0.28, 0.13, 0.075, accent);
    // Dark Pointed Hat with Glowing Band
    headGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.7, 0.74, 0.06, 18), cloakMat, [0, 0.24, 0], [-0.08, 0, 0]));
    headGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.1, 16), arcaneMat, [0, 0.3, 0], [-0.08, 0, 0]));
    headGroup.add(ctx.mesh(new THREE.ConeGeometry(0.36, 0.92, 12), cloakMat, [0, 0.76, -0.08], [-0.22, 0, 0.1]));
    bodyGroup.add(headGroup);

    weaponGroup = new THREE.Group();
    weaponGroup.position.set(0.54, 1.32, 0.14);
    const staff = new THREE.Group();
    staff.position.set(0.1, -0.14, 0.26);
    staff.add(ctx.mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.2, 8), ctx.mat('#334155', { roughness: 0.35, metalness: 0.75 }), [0, 0.08, 0]));
    const diamond = ctx.mesh(new THREE.OctahedronGeometry(0.24, 0), arcaneMat, [0, 1.32, 0], [0, 0, 0], [0.85, 1.35, 0.85]);
    staff.add(diamond);
    ctx.orbitParts.push(diamond);
    weaponGroup.add(staff);
    bodyGroup.add(weaponGroup);
    headHeight = 2.85;
  } else {
    // === RAJA MATEMATIKA: MALAIKAT BERSAYAP PUTIH (Final Boss) ===
    isFloating = true;
    baseY = 0.42;
    const whiteMat = ctx.mat(primary, { roughness: 0.42, metalness: 0.14 });
    const goldMat = ctx.mat(accent, { roughness: 0.22, metalness: 0.85, emissive: '#f59e0b', emissiveIntensity: 0.38 });
    const wingFeatherMat = ctx.mat('#ffffff', {
      roughness: 0.35,
      metalness: 0.08,
      emissive: '#e0f2fe',
      emissiveIntensity: 0.26,
      side: THREE.DoubleSide,
    });

    // Celestial Robe & Gold Sash
    bodyGroup.add(ctx.mesh(new THREE.CylinderGeometry(0.36, 0.66, 1.62, 16), whiteMat, [0, 0.82, 0]));
    bodyGroup.add(ctx.mesh(new THREE.BoxGeometry(0.24, 1.56, 0.08), goldMat, [0, 0.82, 0.44], [-0.14, 0, 0]));
    bodyGroup.add(ctx.mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 22), goldMat, [0, 1.52, 0], [Math.PI / 2, 0, 0]));

    // Serene Head + Golden Hair + Levitating Halo
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.94, 0);
    addStylizedFace(ctx, headGroup, {
      skinColor: '#fde2c4',
      irisColor: '#0284c7',
      browColor: '#b45309',
      headRadius: 0.34,
    });
    headGroup.add(ctx.mesh(new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), goldMat, [0, 0.05, -0.02]));
    const halo = ctx.mesh(
      new THREE.TorusGeometry(0.36, 0.04, 10, 26),
      ctx.mat('#fde047', { roughness: 0.16, metalness: 0.8, emissive: '#fde047', emissiveIntensity: 1.15, flashable: false }),
      [0, 0.54, 0],
      [Math.PI / 2, 0, 0],
      [1, 1, 1],
      false
    );
    headGroup.add(halo);
    ctx.orbitParts.push(halo);
    bodyGroup.add(headGroup);

    // Majestic White Feathered Angel Wings
    const angelWingGeo = createExtrudedWingGeo(
      [
        [0, 0.28],
        [0.58, 0.98],
        [1.44, 0.84],
        [1.62, 0.24],
        [1.38, -0.22],
        [0.98, -0.44],
        [0.44, -0.34],
        [0, -0.14],
      ],
      0.06
    );
    leftWing = new THREE.Group();
    leftWing.position.set(-0.32, 1.38, -0.18);
    leftWing.add(ctx.mesh(angelWingGeo, wingFeatherMat, [0, 0, 0], [0.1, Math.PI + 0.18, 0]));
    bodyGroup.add(leftWing);

    rightWing = new THREE.Group();
    rightWing.position.set(0.32, 1.38, -0.18);
    rightWing.add(ctx.mesh(angelWingGeo, wingFeatherMat, [0, 0, 0], [0.1, -0.18, 0]));
    bodyGroup.add(rightWing);

    // Celestial Golden Geometric Rune Ring behind back
    auraGroup = new THREE.Group();
    auraGroup.position.set(0, 1.35, -0.35);
    auraGroup.add(
      ctx.mesh(new THREE.TorusGeometry(0.95, 0.028, 8, 36), goldMat, [0, 0, 0], [0, 0, 0], [1, 1, 1], false)
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      auraGroup.add(ctx.mesh(new THREE.OctahedronGeometry(0.09, 0), goldMat, [Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0]));
    }
    bodyGroup.add(auraGroup);
    headHeight = 2.85;
  }

  // Subtle Boss Ground Ring for boss-tier monsters
  if (isBoss && !auraGroup) {
    auraGroup = new THREE.Group();
    auraGroup.position.set(0, 0.06, 0);
    const bossRingMat = ctx.mat(accent, {
      roughness: 0.25,
      metalness: 0.5,
      emissive: accent,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.45,
      flashable: false,
    });
    auraGroup.add(
      ctx.mesh(new THREE.TorusGeometry(1.08, 0.028, 8, 32), bossRingMat, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 1], false)
    );
    root.add(auraGroup);
  }

  const baseScale = isBoss ? 1.06 : 0.96;
  bodyGroup.scale.setScalar(baseScale);

  return {
    root,
    bodyGroup,
    headGroup,
    weaponGroup,
    leftWing,
    rightWing,
    tailGroup,
    auraGroup,
    flameParts: ctx.flameParts,
    orbitParts: ctx.orbitParts,
    contactShadow,
    flashMaterials: ctx.flashMaterials,
    baseEmissives: ctx.baseEmissives,
    isFloating,
    baseY,
    baseScale,
    headHeight: headHeight * baseScale,
    dispose: () => disposeObject3D(root),
  };
}

export function createProjectile3D(
  style: AttackStyle | 'monster_blast',
  color: string,
  isCrit = false
): THREE.Group {
  const group = new THREE.Group();
  const scale = isCrit ? 1.32 : 1.0;

  const coreMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: color,
    emissiveIntensity: 1.8,
    roughness: 0.1,
    metalness: 0.2,
  });
  const outerMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.2,
    roughness: 0.2,
    metalness: 0.35,
    transparent: true,
    opacity: 0.85,
  });

  if (style === 'tebasan') {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 8, 22, Math.PI * 0.9), outerMat);
    arc.rotation.z = -Math.PI * 0.45;
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.04, 6, 18, Math.PI * 0.8), coreMat);
    inner.rotation.z = -Math.PI * 0.4;
    group.add(arc, inner);
  } else if (style === 'panah_cahaya') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 8), outerMat);
    shaft.rotation.z = -Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 6), coreMat);
    tip.rotation.z = -Math.PI / 2;
    tip.position.x = 0.56;
    group.add(shaft, tip);
  } else if (style === 'mantra_angka') {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 8, 22), outerMat);
    group.add(star, ring);
  } else {
    // bola_energi or monster_blast
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), coreMat);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.036, 8, 22), outerMat);
    ringA.rotation.x = Math.PI / 3;
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.036, 8, 22), outerMat);
    ringB.rotation.y = Math.PI / 3;
    group.add(core, ringA, ringB);
  }

  group.scale.setScalar(scale);
  return group;
}

export function updateCharacterRigAnimation(
  rig: CharacterRig3D,
  params: {
    pose: BattlePose;
    poseTimer: number;
    poseDuration: number;
    hitFlash: number;
    time: number;
    dt: number;
    reducedMotion: boolean;
    facingDir: 1 | -1; // 1 = Hero (left facing right), -1 = Monster (right facing left)
    baseX: number;
    baseZ?: number;
    lungeZ?: number;
    entryOffsetX: number;
    shieldVisible?: boolean;
  }
) {
  const {
    pose,
    poseTimer,
    poseDuration,
    hitFlash,
    time,
    dt,
    reducedMotion,
    facingDir,
    baseX,
    baseZ = 0,
    lungeZ = 0,
    entryOffsetX,
    shieldVisible = false,
  } = params;

  const progress = poseDuration > 0 ? THREE.MathUtils.clamp(1 - poseTimer / poseDuration, 0, 1) : 0;

  let targetX = baseX + entryOffsetX;
  let targetZ = baseZ;
  let targetY = rig.baseY;
  let targetRotZ = 0;
  let targetRotX = 0;
  let targetScaleX = rig.baseScale;
  let targetScaleY = rig.baseScale;
  let targetScaleZ = rig.baseScale;

  // Idle breathing & float
  const breath = reducedMotion ? 0 : Math.sin(time * 3.1 + (facingDir > 0 ? 0 : 1.4));
  const floatBob = rig.isFloating && !reducedMotion ? Math.sin(time * 2.4) * 0.14 : 0;
  targetY += floatBob + breath * 0.025;

  if (pose === 'idle') {
    targetScaleY = rig.baseScale * (1 + breath * 0.022);
    targetScaleX = rig.baseScale * (1 - breath * 0.012);
    targetScaleZ = rig.baseScale * (1 - breath * 0.012);
  } else if (pose === 'attack') {
    const lungeArc = Math.sin(progress * Math.PI);
    targetX += facingDir * lungeArc * 1.45;
    targetZ += lungeZ * lungeArc;
    targetY += lungeArc * 0.22;
    targetRotZ = -facingDir * lungeArc * 0.24;
    targetScaleX = rig.baseScale * (1 + lungeArc * 0.08);
    targetScaleY = rig.baseScale * (1 - lungeArc * 0.05);
  } else if (pose === 'hit') {
    const decay = 1 - progress;
    const shake = reducedMotion ? 0 : Math.sin(time * 58) * 0.14 * decay;
    targetX += -facingDir * 0.48 * decay + shake;
    targetZ += -lungeZ * 0.22 * decay;
    targetRotZ = facingDir * 0.22 * decay;
    targetScaleX = rig.baseScale * (1 - 0.08 * decay);
    targetScaleY = rig.baseScale * (1 + 0.08 * decay);
  } else if (pose === 'victory') {
    const hop = reducedMotion ? 0 : Math.abs(Math.sin(time * 6.8)) * 0.56;
    targetY += hop;
    targetScaleY = rig.baseScale * (1 + (hop > 0.1 ? 0.06 : -0.04));
    targetRotZ = reducedMotion ? 0 : Math.sin(time * 6.8) * 0.08;
  } else if (pose === 'defeat') {
    const fall = Math.min(1, progress * 2.2);
    targetY = Math.max(-0.25, rig.baseY * (1 - fall) - 0.18 * fall);
    targetRotZ = facingDir * fall * 1.15;
    targetRotX = -0.35 * fall;
    const shrink = Math.max(0.08, 1 - Math.max(0, progress - 0.25) * 1.15);
    targetScaleX = rig.baseScale * shrink;
    targetScaleY = rig.baseScale * shrink;
    targetScaleZ = rig.baseScale * shrink;
  }

  const dampRate = pose === 'hit' ? 24 : 13;
  rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, targetX, dampRate, dt);
  rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, targetZ, dampRate, dt);
  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, targetY, dampRate, dt);
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, targetRotZ, dampRate, dt);
  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, targetRotX, dampRate, dt);
  rig.bodyGroup.scale.set(
    THREE.MathUtils.damp(rig.bodyGroup.scale.x, targetScaleX, dampRate, dt),
    THREE.MathUtils.damp(rig.bodyGroup.scale.y, targetScaleY, dampRate, dt),
    THREE.MathUtils.damp(rig.bodyGroup.scale.z, targetScaleZ, dampRate, dt)
  );

  // Contact shadow shrinks softly when jumping or defeated
  const shadowScale =
    pose === 'defeat'
      ? Math.max(0.1, 1 - progress)
      : Math.max(0.55, 1 - Math.max(0, rig.bodyGroup.position.y - rig.baseY) * 0.45);
  rig.contactShadow.scale.set(shadowScale, shadowScale, 1);

  // Weapon swing & victory raise
  if (rig.weaponGroup) {
    let targetWeaponX = reducedMotion ? 0 : Math.sin(time * 2.4) * 0.07;
    if (pose === 'attack') {
      targetWeaponX = -Math.sin(progress * Math.PI) * 1.45;
    } else if (pose === 'victory') {
      targetWeaponX = -0.85 + Math.sin(time * 9) * 0.25;
    }
    rig.weaponGroup.rotation.x = THREE.MathUtils.damp(rig.weaponGroup.rotation.x, targetWeaponX, 16, dt);
  }

  // Head subtle alive nod
  if (rig.headGroup && !reducedMotion) {
    rig.headGroup.rotation.y = Math.sin(time * 1.7) * 0.08;
    rig.headGroup.rotation.x = pose === 'hit' ? -0.25 : Math.sin(time * 2.8) * 0.04;
  }

  // Wing flapping
  if (rig.leftWing && rig.rightWing) {
    const flapSpeed = pose === 'attack' ? 14 : 6.2;
    const flapAmp = reducedMotion ? 0.06 : pose === 'attack' ? 0.58 : 0.34;
    const flap = Math.sin(time * flapSpeed) * flapAmp;
    rig.leftWing.rotation.y = flap;
    rig.rightWing.rotation.y = -flap;
  }

  // Tail sway
  if (rig.tailGroup && !reducedMotion) {
    rig.tailGroup.rotation.y = Math.sin(time * 3.6) * 0.24;
  }

  // Aura & orbiting gems rotation
  if (rig.auraGroup && !reducedMotion) {
    rig.auraGroup.rotation.y += dt * 1.1;
  }
  for (let i = 0; i < rig.orbitParts.length; i++) {
    const part = rig.orbitParts[i];
    if (!reducedMotion) {
      part.rotation.y += dt * 2.2;
      part.rotation.x += dt * 1.1;
    }
  }
  for (let i = 0; i < rig.flameParts.length; i++) {
    const fl = rig.flameParts[i];
    const flicker = reducedMotion ? 1 : 0.9 + Math.sin(time * 14 + i * 1.7) * 0.16;
    fl.scale.set(1, flicker, 1);
  }

  // Shield Dome visibility & pulse
  if (rig.shieldDome) {
    rig.shieldDome.visible = shieldVisible;
    if (shieldVisible && !reducedMotion) {
      rig.shieldDome.rotation.y += dt * 0.9;
      const pulse = 1 + Math.sin(time * 5) * 0.03;
      rig.shieldDome.scale.set(pulse, pulse * 1.05, pulse);
    }
  }

  // Red Hit Flash on materials
  const flashStrength = THREE.MathUtils.clamp(hitFlash / 0.26, 0, 1);
  for (let i = 0; i < rig.flashMaterials.length; i++) {
    const m = rig.flashMaterials[i];
    const base = rig.baseEmissives.get(m);
    if (!base) continue;
    if (flashStrength > 0.01) {
      _tmpColor.setHex(base.color).lerp(_hitColor, flashStrength);
      m.emissive.copy(_tmpColor);
      m.emissiveIntensity = THREE.MathUtils.lerp(base.intensity, 1.45, flashStrength);
    } else if (m.emissiveIntensity !== base.intensity || m.emissive.getHex() !== base.color) {
      m.emissive.setHex(base.color);
      m.emissiveIntensity = base.intensity;
    }
  }
}

/**
 * Standalone interactive 3D Character viewer component (can render any HeroDef or MonsterDef
 * on a transparent WebGL canvas with studio PBR lighting and idle animation).
 */
interface Character3DProps {
  hero?: HeroDef;
  equippedAccessory?: string | null;
  monster?: MonsterDef;
  pose?: BattlePose;
  accentColor?: string;
  className?: string;
}

export const Character3D: React.FC<Character3DProps> = ({
  hero,
  equippedAccessory = null,
  monster,
  pose = 'idle',
  accentColor = '#38bdf8',
  className = 'w-full h-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const poseRef = useRef<BattlePose>(pose);
  poseRef.current = pose;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !detectWebGLSupport()) return;
    if (!hero && !monster) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const scene = new THREE.Scene();
    const width = Math.max(120, container.clientWidth);
    const height = Math.max(120, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 1.85, 5.1);
    camera.lookAt(0, 1.15, 0);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const lightRig = createBattleLightingRig(scene, accentColor, isSoftwareGl);
    const rig = hero ? buildHero3D(hero, equippedAccessory) : buildMonster3D(monster!);
    rig.root.rotation.y = hero ? 0.35 : -0.35;
    scene.add(rig.root);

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
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      updateCharacterRigAnimation(rig, {
        pose: poseRef.current,
        poseTimer: 0,
        poseDuration: 0.45,
        hitFlash: 0,
        time: elapsed,
        dt,
        reducedMotion: false,
        facingDir: hero ? 1 : -1,
        baseX: 0,
        entryOffsetX: 0,
      });

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const ro = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(120, container.clientWidth);
      const h = Math.max(120, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      rig.dispose();
      lightRig.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [hero, equippedAccessory, monster, accentColor]);

  return <div ref={containerRef} className={className} />;
};
