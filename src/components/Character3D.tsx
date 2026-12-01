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
  leftArmGroup?: THREE.Group;
  rightArmGroup?: THREE.Group;
  capeGroup?: THREE.Group;
  leftWing?: THREE.Group;
  rightWing?: THREE.Group;
  tailGroup?: THREE.Group;
  tongueObj?: THREE.Object3D;
  auraGroup?: THREE.Group;
  digitOrbitGroup?: THREE.Group;
  ambientOrbitGroup?: THREE.Group;
  blinkEyelids: THREE.Object3D[];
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

// Module-level cached procedural textures (never disposed per-rig so shared memory stays tiny)
const sharedTextures = new Set<THREE.Texture>();
let cachedShadowTex: THREE.CanvasTexture | null = null;
let cachedBatikPgriTex: THREE.CanvasTexture | null = null;
let cachedCobraBellyTex: THREE.CanvasTexture | null = null;
const cachedEyeTextures = new Map<string, THREE.CanvasTexture>();
const cachedDigitTextures = new Map<string, THREE.CanvasTexture>();
const cachedPatternTextures = new Map<string, THREE.CanvasTexture>();

export function registerSharedTexture(tex: THREE.CanvasTexture): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedTextures.add(tex);
  return tex;
}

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
  cachedShadowTex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  return cachedShadowTex;
}

function getEyeTexture(irisHex: string, verticalSlit = false): THREE.CanvasTexture {
  const key = `${irisHex}_${verticalSlit ? 'slit' : 'round'}`;
  const hit = cachedEyeTextures.get(key);
  if (hit) return hit;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Warm sclera with soft depth vignette
    const scl = ctx.createRadialGradient(64, 60, 12, 64, 64, 64);
    scl.addColorStop(0, verticalSlit ? '#fef9c3' : '#ffffff');
    scl.addColorStop(0.75, verticalSlit ? '#fde047' : '#e2e8f0');
    scl.addColorStop(1, '#94a3b8');
    ctx.fillStyle = scl;
    ctx.fillRect(0, 0, size, size);

    // Iris with layered radial gradient & limbal ring
    const irisGrad = ctx.createRadialGradient(64, 64, 8, 64, 64, 34);
    irisGrad.addColorStop(0, '#ffffff');
    irisGrad.addColorStop(0.18, irisHex);
    irisGrad.addColorStop(0.82, irisHex);
    irisGrad.addColorStop(1, '#020617');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.fill();

    // Subtle iris fibers
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 14);
      ctx.lineTo(64 + Math.cos(a) * 30, 64 + Math.sin(a) * 30);
      ctx.stroke();
    }

    // Pupil (round human or sharp reptile/feline vertical slit)
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    if (verticalSlit) {
      ctx.ellipse(64, 64, 6.5, 29, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(64, 64, 15.5, 0, Math.PI * 2);
    }
    ctx.fill();

    // Dual realistic specular catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(53, 52, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.arc(75, 74, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  cachedEyeTextures.set(key, tex);
  return tex;
}

/**
 * Official PGRI Batik (Kusuma Bangsa) procedural fabric pattern in crisp black, white, and silver-gray
 */
function getBatikPgriTexture(): THREE.CanvasTexture {
  if (cachedBatikPgriTex) return cachedBatikPgriTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Crisp off-white cotton base
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, size, size);

    // Subtle woven cotton grain
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    for (let i = 0; i < size; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }

    // Traditional PGRI bold black diagonal lattice & diamond medallions
    const cell = 64;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const cx = x + cell / 2;
        const cy = y + cell / 2;

        // Bold diagonal black batik ribbon
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.moveTo(cx, y + 3);
        ctx.lineTo(x + cell - 3, cy);
        ctx.lineTo(cx, y + cell - 3);
        ctx.lineTo(x + 3, cy);
        ctx.closePath();
        ctx.fill();

        // Inner white Kusuma floral star
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(cx, y + 12);
        ctx.lineTo(x + cell - 12, cy);
        ctx.lineTo(cx, y + cell - 12);
        ctx.lineTo(x + 12, cy);
        ctx.closePath();
        ctx.fill();

        // Stylized black-and-gray filigree petals (PGRI motif signature)
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 2.4;
        for (let p = 0; p < 4; p++) {
          const ang = (p * Math.PI) / 2;
          ctx.beginPath();
          ctx.ellipse(
            cx + Math.cos(ang) * 9,
            cy + Math.sin(ang) * 9,
            6.5,
            3.2,
            ang,
            0,
            Math.PI * 2
          );
          ctx.stroke();
        }

        // Gray accent dots along diamond borders
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
        ctx.fill();

        // Corner black leaf accents
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.arc(x + cell, y, 6, 0, Math.PI * 2);
        ctx.arc(x, y + cell, 6, 0, Math.PI * 2);
        ctx.arc(x + cell, y + cell, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedBatikPgriTex = tex;
  return tex;
}

function getDigitMedallionTexture(digit: string): THREE.CanvasTexture {
  const hit = cachedDigitTextures.get(digit);
  if (hit) return hit;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(0.75, '#0f172a');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(64, 64, 46, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = '800 68px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(digit, 64, 68);
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  cachedDigitTextures.set(digit, tex);
  return tex;
}

function getLeopardRosetteTexture(baseHex: string): THREE.CanvasTexture {
  const key = `leopard_${baseHex}`;
  const hit = cachedPatternTextures.get(key);
  if (hit) return hit;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    // Subtle warm fur strands
    ctx.strokeStyle = 'rgba(255, 247, 214, 0.14)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 240; i++) {
      const x = ((i * 53) % size);
      const y = ((i * 89) % size);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 5, y + 7);
      ctx.stroke();
    }

    // Authentic leopard rosette clusters (dark brown broken ring + warm ochre core)
    const spots = [
      [34, 38, 16], [108, 28, 15], [186, 42, 17], [234, 96, 14],
      [64, 102, 18], [148, 92, 16], [28, 164, 15], [104, 166, 19],
      [188, 156, 17], [236, 214, 14], [58, 224, 16], [146, 228, 15],
    ];
    for (const [sx, sy, sr] of spots) {
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#291002';
      ctx.lineWidth = 5;
      ctx.setLineDash([sr * 0.85, 5]);
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 0.78, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedPatternTextures.set(key, tex);
  return tex;
}

function getReptileScaleTexture(primaryHex: string, rimHex: string): THREE.CanvasTexture {
  const key = `scales_${primaryHex}_${rimHex}`;
  const hit = cachedPatternTextures.get(key);
  if (hit) return hit;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, size, size);
    const step = 24;
    for (let row = 0; row < size / step + 1; row++) {
      const y = row * step;
      const ox = (row % 2) * (step / 2);
      for (let col = -1; col < size / step + 1; col++) {
        const x = col * step + ox;
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath();
        ctx.arc(x, y + 3, step * 0.52, 0, Math.PI);
        ctx.fill();

        ctx.strokeStyle = rimHex;
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, step * 0.48, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedPatternTextures.set(key, tex);
  return tex;
}

function getCobraBellyTexture(): THREE.CanvasTexture {
  if (cachedCobraBellyTex) return cachedCobraBellyTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 16) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, y + 2, size, 6);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(0, y + 13, size, 3);
    }
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  cachedCobraBellyTex = tex;
  return tex;
}

function getGraniteRuneTexture(baseHex: string, runeHex: string): THREE.CanvasTexture {
  const key = `granite_${baseHex}_${runeHex}`;
  const hit = cachedPatternTextures.get(key);
  if (hit) return hit;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    // Rough stone speckles
    for (let i = 0; i < 360; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(15,23,42,0.34)' : 'rgba(226,232,240,0.18)';
      ctx.fillRect(x, y, 4 + (i % 5), 4 + (i % 4));
    }
    // Deep fractures with subtle arcane glow
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(20, 40);
    ctx.lineTo(95, 110);
    ctx.lineTo(140, 195);
    ctx.moveTo(220, 30);
    ctx.lineTo(155, 118);
    ctx.lineTo(185, 225);
    ctx.stroke();

    ctx.strokeStyle = runeHex;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedPatternTextures.set(key, tex);
  return tex;
}

function getSnowWolfFurTexture(baseHex: string): THREE.CanvasTexture {
  const key = `wolf_${baseHex}`;
  const hit = cachedPatternTextures.get(key);
  if (hit) return hit;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 420; i++) {
      const x = (i * 47) % size;
      const y = (i * 97) % size;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(248,250,252,0.28)' : 'rgba(15,23,42,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 3, y + 10);
      ctx.stroke();
    }
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedPatternTextures.set(key, tex);
  return tex;
}

let cachedWebGLSupport: boolean | null = null;
let cachedSoftwareWebGL: boolean | null = null;

export function detectWebGLSupport(): boolean {
  if (cachedWebGLSupport !== null) return cachedWebGLSupport;
  if (typeof document === 'undefined') {
    cachedWebGLSupport = false;
    return false;
  }
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) {
      cachedWebGLSupport = false;
      return false;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    cachedSoftwareWebGL = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedWebGLSupport = true;
    return true;
  } catch {
    cachedWebGLSupport = false;
    cachedSoftwareWebGL = true;
    return false;
  }
}

export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareWebGL !== null) return cachedSoftwareWebGL;
  detectWebGLSupport();
  return cachedSoftwareWebGL ?? true;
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
        if (std.map && !sharedTextures.has(std.map)) textures.add(std.map);
        if (std.emissiveMap && !sharedTextures.has(std.emissiveMap)) textures.add(std.emissiveMap);
        if (std.normalMap && !sharedTextures.has(std.normalMap)) textures.add(std.normalMap);
        if (std.roughnessMap && !sharedTextures.has(std.roughnessMap)) textures.add(std.roughnessMap);
        if (std.alphaMap && !sharedTextures.has(std.alphaMap)) textures.add(std.alphaMap);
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
  const ambient = new THREE.AmbientLight(0xdbeafe, 0.46);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.78);
  hemi.position.set(0, 12, 0);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.95);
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

  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.68);
  fillLight.position.set(-5.5, 4.2, 4.5);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(new THREE.Color(accentColor || '#38bdf8'), 1.45);
  rimLight.position.set(0, 5.2, -7.2);
  scene.add(rimLight);

  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.36 });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 12), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.005;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  return {
    ambient,
    hemi,
    keyLight,
    rimLight,
    fillLight,
    shadowPlane,
    updateAccent: (hexColor: string) => {
      rimLight.color.set(hexColor || '#38bdf8');
    },
    dispose: () => {
      scene.remove(ambient, hemi, keyLight, fillLight, rimLight, shadowPlane);
      shadowPlane.geometry.dispose();
      shadowMat.dispose();
    },
  };
}

function makeMatTracker() {
  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const baseEmissives = new Map<THREE.MeshStandardMaterial, { color: number; intensity: number }>();

  const mat = (params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial(params);
    flashMaterials.push(m);
    baseEmissives.set(m, {
      color: m.emissive.getHex(),
      intensity: m.emissiveIntensity,
    });
    return m;
  };

  // Map physical material specs onto fast MeshStandardMaterial with boosted envMapIntensity
  // so WebGL compiles one shared PBR shader program instead of slow clearcoat uber-shaders
  const physMat = (params: THREE.MeshPhysicalMaterialParameters): THREE.MeshStandardMaterial => {
    const {
      clearcoat,
      clearcoatRoughness: _cr,
      sheen: _s,
      sheenRoughness: _sr,
      sheenColor: _sc,
      transmission: _tr,
      thickness: _th,
      ior: _ior,
      reflectivity: _ref,
      iridescence: _ir,
      ...stdParams
    } = params;
    const m = new THREE.MeshStandardMaterial({
      envMapIntensity: clearcoat ? 1.32 : 1.15,
      ...stdParams,
    });
    flashMaterials.push(m);
    baseEmissives.set(m, {
      color: m.emissive.getHex(),
      intensity: m.emissiveIntensity,
    });
    return m;
  };

  return { mat, physMat, flashMaterials, baseEmissives };
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

function createContactShadowMesh(radiusX: number, radiusZ: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.015;
  return mesh;
}

/**
 * Adds a realistic 3D eyeball (curved textured sclera+iris+pupil+catchlights + clearcoat + eyelid)
 */
function addRealisticEyes(
  headGroup: THREE.Group,
  options: {
    xSpacing: number;
    y: number;
    z: number;
    radius: number;
    irisHex: string;
    verticalSlit?: boolean;
    browHex?: string;
    eyelidHex?: string;
    blinkCollector?: THREE.Object3D[];
    glowing?: boolean;
  }
) {
  const eyeTex = getEyeTexture(options.irisHex, Boolean(options.verticalSlit));
  const eyeMat = new THREE.MeshStandardMaterial({
    map: eyeTex,
    roughness: 0.08,
    metalness: 0.08,
    envMapIntensity: 1.4,
    emissive: options.glowing ? new THREE.Color(options.irisHex) : new THREE.Color(0x000000),
    emissiveIntensity: options.glowing ? 0.85 : 0,
  });

  const lidMat = new THREE.MeshStandardMaterial({
    color: options.eyelidHex || '#d49a74',
    roughness: 0.75,
  });
  const browMat = new THREE.MeshStandardMaterial({
    color: options.browHex || '#3b2010',
    roughness: 0.85,
  });

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(options.radius, 14, 12), eyeMat);
    eye.position.set(side * options.xSpacing, options.y, options.z);
    // Rotate sphere so UV center faces +Z directly toward the viewer
    eye.rotation.y = -Math.PI / 2;
    headGroup.add(eye);

    // Upper eyelid arch for subtle blink animation
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(options.radius * 1.08, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
      lidMat
    );
    lid.position.set(side * options.xSpacing, options.y + options.radius * 0.14, options.z + 0.002);
    lid.rotation.x = -0.35;
    headGroup.add(lid);
    if (options.blinkCollector) {
      options.blinkCollector.push(lid);
    }

    if (options.browHex) {
      const brow = new THREE.Mesh(
        new THREE.BoxGeometry(options.radius * 2.25, options.radius * 0.42, options.radius * 0.55),
        browMat
      );
      brow.position.set(side * options.xSpacing, options.y + options.radius * 1.38, options.z + options.radius * 0.35);
      brow.rotation.z = side * (options.verticalSlit ? -0.18 : -0.1);
      headGroup.add(brow);
    }
  }
}

/**
 * Builds an articulated humanoid arm with shoulder, upper arm, elbow, forearm, and hand gripping a socket
 */
function buildArticulatedArm(
  side: -1 | 1,
  sleeveMat: THREE.Material,
  forearmMat: THREE.Material,
  handMat: THREE.Material,
  options?: { upperLen?: number; lowerLen?: number; thickness?: number; elbowBend?: number }
): { armGroup: THREE.Group; handSocket: THREE.Group } {
  const upperLen = options?.upperLen ?? 0.34;
  const lowerLen = options?.lowerLen ?? 0.32;
  const r = options?.thickness ?? 0.088;

  const armGroup = new THREE.Group();

  const shoulder = new THREE.Mesh(new THREE.SphereGeometry(r * 1.18, 12, 10), sleeveMat);
  armGroup.add(shoulder);

  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.92, upperLen * 0.65, 6, 10), sleeveMat);
  upper.position.y = -upperLen * 0.5;
  armGroup.add(upper);

  const elbowGroup = new THREE.Group();
  elbowGroup.position.set(0, -upperLen, 0);
  elbowGroup.rotation.x = options?.elbowBend ?? -0.58;
  armGroup.add(elbowGroup);

  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.82, lowerLen * 0.65, 6, 10), forearmMat);
  forearm.position.y = -lowerLen * 0.5;
  elbowGroup.add(forearm);

  const handSocket = new THREE.Group();
  handSocket.position.set(0, -lowerLen - 0.03, 0.02);
  elbowGroup.add(handSocket);

  // Palm + curled fingers wrapping naturally around weapon grip
  const palm = new THREE.Mesh(new THREE.SphereGeometry(r * 0.88, 10, 8), handMat);
  palm.scale.set(0.95, 1.05, 1.1);
  handSocket.add(palm);

  const fingers = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, r * 1.45, 8), handMat);
  fingers.rotation.z = Math.PI / 2;
  fingers.position.set(side * -0.02, -0.02, 0.045);
  handSocket.add(fingers);

  return { armGroup, handSocket };
}

/**
 * Builds an articulated humanoid leg planted solidly at y = 0
 */
function buildArticulatedLeg(
  thighMat: THREE.Material,
  bootMat: THREE.Material,
  kneeAccentMat?: THREE.Material,
  scale = 1
): THREE.Group {
  const leg = new THREE.Group();
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * scale, 0.24 * scale, 6, 10), thighMat);
  thigh.position.y = 0.66 * scale;
  leg.add(thigh);

  if (kneeAccentMat) {
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.115 * scale, 10, 8), kneeAccentMat);
    knee.position.set(0, 0.48 * scale, 0.03 * scale);
    leg.add(knee);
  }

  const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * scale, 0.088 * scale, 0.36 * scale, 10), bootMat);
  shin.position.y = 0.28 * scale;
  leg.add(shin);

  const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.2 * scale, 0.13 * scale, 0.32 * scale), bootMat);
  bootFoot.position.set(0, 0.065 * scale, 0.06 * scale);
  leg.add(bootFoot);

  return leg;
}

/**
 * Adds a contoured anatomical human head with jaw, brow, nose, cheeks, ears, mouth, and realistic eyes
 */
function buildSculptedHumanHead(options: {
  skinMat: THREE.Material;
  irisHex: string;
  browHex: string;
  lipHex?: string;
  eyelidHex?: string;
  feminine?: boolean;
  elfEars?: boolean;
  blinkCollector: THREE.Object3D[];
}): THREE.Group {
  const head = new THREE.Group();
  const f = Boolean(options.feminine);

  // Cranium
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 16), options.skinMat);
  cranium.scale.set(f ? 0.92 : 0.98, 1.06, 0.98);
  cranium.position.y = 0.04;
  head.add(cranium);

  // Sculpted jaw & chin
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), options.skinMat);
  jaw.scale.set(f ? 0.84 : 0.96, 0.78, 0.86);
  jaw.position.set(0, -0.1, 0.045);
  head.add(jaw);

  // Subtle 3D nose bridge
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.095, 6), options.skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.025, 0.25);
  head.add(nose);

  // Sculpted ears (or long pointed Elf ears for Guardian!)
  for (const side of [-1, 1]) {
    if (options.elfEars) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.29, 6), options.skinMat);
      ear.position.set(side * 0.31, 0.05, -0.02);
      ear.rotation.z = -side * 1.18;
      ear.rotation.y = -side * 0.32;
      head.add(ear);
    } else {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), options.skinMat);
      ear.scale.set(0.45, 1.2, 0.75);
      ear.position.set(side * 0.245, 0.0, 0.0);
      head.add(ear);
    }
  }

  // Expressive mouth line
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(f ? 0.08 : 0.095, 0.018, 0.02),
    new THREE.MeshStandardMaterial({ color: options.lipHex || '#9a3412', roughness: 0.65 })
  );
  mouth.position.set(0, -0.118, 0.218);
  head.add(mouth);

  // Realistic layered 3D eyes
  addRealisticEyes(head, {
    xSpacing: 0.092,
    y: 0.032,
    z: 0.205,
    radius: f ? 0.046 : 0.042,
    irisHex: options.irisHex,
    browHex: options.browHex,
    eyelidHex: options.eyelidHex || '#d49a74',
    blinkCollector: options.blinkCollector,
  });

  return head;
}

/**
 * Adds optional Hero cosmetic accessories onto headGroup or bodyGroup
 */
function attachHeroAccessory(
  accessoryId: string | null | undefined,
  headGroup: THREE.Group,
  bodyGroup: THREE.Group,
  mat: ReturnType<typeof makeMatTracker>['mat'],
  orbitParts: THREE.Object3D[]
): THREE.Group | undefined {
  if (!accessoryId) return undefined;

  if (accessoryId === 'mahkota_bintang') {
    const crown = new THREE.Group();
    const goldMat = mat({
      color: '#fbbf24',
      metalness: 0.88,
      roughness: 0.18,
      emissive: '#d97706',
      emissiveIntensity: 0.28,
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 24), goldMat);
    band.rotation.x = Math.PI / 2;
    crown.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 4), goldMat);
      spike.position.set(Math.cos(a) * 0.22, 0.08, Math.sin(a) * 0.22);
      crown.add(spike);
    }
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.068, 0),
      mat({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 1.35, roughness: 0.1 })
    );
    gem.position.set(0, 0.12, 0.22);
    crown.add(gem);
    crown.position.set(0, 0.35, 0);
    headGroup.add(crown);
    return undefined;
  }

  if (accessoryId === 'kacamata_peneliti') {
    const glasses = new THREE.Group();
    const frameMat = mat({ color: '#f59e0b', metalness: 0.85, roughness: 0.2 });
    const lensMat = mat({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.52,
      roughness: 0.08,
    });
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.011, 8, 20), frameMat);
      ring.position.set(side * 0.092, 0.032, 0.262);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.064, 18), lensMat);
      lens.position.set(side * 0.092, 0.032, 0.262);
      glasses.add(ring, lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.014), frameMat);
    bridge.position.set(0, 0.035, 0.264);
    glasses.add(bridge);
    headGroup.add(glasses);
    return undefined;
  }

  if (accessoryId === 'aura_pelangi') {
    const aura = new THREE.Group();
    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.022, 8, 36),
      mat({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 1.25, roughness: 0.2 })
    );
    ring1.rotation.x = Math.PI / 2 - 0.18;
    ring1.position.y = 1.05;
    aura.add(ring1);
    const colors = ['#38bdf8', '#a855f7', '#fbbf24', '#34d399'];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 0),
        mat({ color: colors[i], emissive: colors[i], emissiveIntensity: 1.5, roughness: 0.12 })
      );
      orb.position.set(Math.cos(a) * 0.78, 1.05 + Math.sin(a) * 0.14, Math.sin(a) * 0.78);
      aura.add(orb);
      orbitParts.push(orb);
    }
    bodyGroup.add(aura);
    return aura;
  }

  if (accessoryId === 'sayap_daun') {
    const aura = new THREE.Group();
    const leafMat = mat({
      color: '#fde047',
      emissive: '#eab308',
      emissiveIntensity: 0.85,
      metalness: 0.6,
      roughness: 0.25,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 4), leafMat);
      leaf.position.set(Math.cos(a) * 0.68, 0.92 + (i % 2) * 0.24, Math.sin(a) * 0.68);
      leaf.rotation.z = 0.6;
      aura.add(leaf);
      orbitParts.push(leaf);
    }
    bodyGroup.add(aura);
    return aura;
  }

  return undefined;
}

/**
 * Builds high-fidelity anatomical 3D models for all 4 Heroes
 */
export function buildHero3D(hero: HeroDef, equippedAccessory?: string | null): CharacterRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const { mat, physMat, flashMaterials, baseEmissives } = makeMatTracker();
  const visualId: HeroId = hero.visualId || hero.id;
  const primary = hero.primaryColor || '#2563eb';
  const secondary = hero.secondaryColor || '#f59e0b';
  const accent = hero.accentColor || '#60a5fa';

  const blinkEyelids: THREE.Object3D[] = [];
  const flameParts: THREE.Object3D[] = [];
  const orbitParts: THREE.Object3D[] = [];
  let headGroup: THREE.Group;
  let weaponGroup: THREE.Group | undefined;
  let leftArmGroup: THREE.Group | undefined;
  let rightArmGroup: THREE.Group | undefined;
  let capeGroup: THREE.Group | undefined;
  let ambientOrbitGroup: THREE.Group | undefined;

  const skinMale = mat({ color: '#eab084', roughness: 0.66, metalness: 0.02 });
  const skinFemale = mat({ color: '#f7cbb0', roughness: 0.6, metalness: 0.02 });
  const darkLeather = mat({ color: '#3b2314', roughness: 0.84, metalness: 0.06 });
  const steelMat = physMat({ color: '#e2e8f0', metalness: 0.9, roughness: 0.18, clearcoat: 0.35 });
  const darkSteel = mat({ color: '#475569', metalness: 0.82, roughness: 0.3 });
  const goldMat = physMat({ color: secondary, metalness: 0.88, roughness: 0.18, clearcoat: 0.3 });
  const primaryArmor = physMat({ color: primary, metalness: 0.72, roughness: 0.24, clearcoat: 0.2 });
  const primaryCloth = mat({ color: primary, roughness: 0.82, metalness: 0.04 });

  if (visualId === 'ksatria') {
    // =========================================================================
    // 1. KSATRIA (KNIGHT) — Polished steel armor, gold-trimmed pauldrons,
    //    open-face plumed helm, flowing cape, natural steel broadsword grip
    // =========================================================================
    const leftLeg = buildArticulatedLeg(darkSteel, steelMat, goldMat, 1.04);
    leftLeg.position.x = -0.17;
    const rightLeg = buildArticulatedLeg(darkSteel, steelMat, goldMat, 1.04);
    rightLeg.position.x = 0.17;
    bodyGroup.add(leftLeg, rightLeg);

    // Sculpted breastplate & layered waist tassets
    const cuirass = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.66, 12), steelMat);
    cuirass.position.y = 1.18;
    cuirass.scale.set(1.06, 1, 0.76);
    bodyGroup.add(cuirass);

    const chestEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
    chestEmblem.scale.set(1, 1.2, 0.35);
    chestEmblem.position.set(0, 1.24, 0.25);
    bodyGroup.add(chestEmblem);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.265, 0.12, 12), darkLeather);
    belt.position.y = 0.86;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.05), goldMat);
    buckle.position.set(0, 0.86, 0.25);
    bodyGroup.add(belt, buckle);

    // Armored skirt tassets
    for (let i = -1; i <= 1; i++) {
      const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.05), primaryArmor);
      tasset.position.set(i * 0.18, 0.72, 0.2);
      tasset.rotation.x = -0.14;
      bodyGroup.add(tasset);
    }

    // Gold-trimmed layered pauldrons
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), steelMat);
      pauldron.position.set(side * 0.38, 1.44, 0);
      pauldron.rotation.z = -side * 0.36;
      const trim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.025, 8, 20), goldMat);
      trim.position.set(side * 0.38, 1.4, 0);
      trim.rotation.x = Math.PI / 2;
      trim.rotation.y = side * 0.34;
      bodyGroup.add(pauldron, trim);
    }

    // Flowing cloth cape behind shoulders
    capeGroup = new THREE.Group();
    capeGroup.position.set(0, 1.46, -0.22);
    const capeMain = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 1.22, 4, 4),
      mat({ color: primary, roughness: 0.88, metalness: 0.04, side: THREE.DoubleSide })
    );
    capeMain.position.set(0, -0.6, -0.06);
    capeMain.rotation.x = 0.16;
    const capeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.06, 0.02),
      goldMat
    );
    capeTrim.position.set(0, -1.18, -0.15);
    capeGroup.add(capeMain, capeTrim);
    bodyGroup.add(capeGroup);

    // Neck & Contoured Male Head inside Open Knight Helmet
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.16, 10), skinMale);
    neck.position.y = 1.54;
    bodyGroup.add(neck);

    headGroup = buildSculptedHumanHead({
      skinMat: skinMale,
      irisHex: '#2563eb',
      browHex: '#3b2010',
      eyelidHex: '#c88c62',
      blinkCollector: blinkEyelids,
    });
    headGroup.position.y = 1.82;
    bodyGroup.add(headGroup);

    // Open-face Steel Knight Helmet + Cheek Guards + Golden Plume Crest
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.285, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      steelMat
    );
    helmDome.position.y = 0.05;
    const helmBrow = new THREE.Mesh(new THREE.TorusGeometry(0.278, 0.024, 8, 22, Math.PI * 1.15), goldMat);
    helmBrow.rotation.x = Math.PI / 2;
    helmBrow.rotation.z = -Math.PI * 0.08;
    helmBrow.position.set(0, 0.1, 0.02);
    headGroup.add(helmDome, helmBrow);

    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.24, 0.16), steelMat);
      cheek.position.set(side * 0.24, -0.04, 0.07);
      cheek.rotation.y = side * 0.25;
      headGroup.add(cheek);
    }
    const backGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.22, 12, 1, true, Math.PI * 0.62, Math.PI * 0.76), steelMat);
    backGuard.position.set(0, -0.03, -0.02);
    headGroup.add(backGuard);

    // Swept metallic-feather helmet crest plume
    const crestCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.34, 0.08),
      new THREE.Vector3(0, 0.48, -0.06),
      new THREE.Vector3(0, 0.36, -0.34),
      new THREE.Vector3(0, 0.14, -0.44),
    ]);
    const plume = new THREE.Mesh(
      new THREE.TubeGeometry(crestCurve, 14, 0.062, 8, false),
      mat({ color: secondary, roughness: 0.45, metalness: 0.35 })
    );
    headGroup.add(plume);

    // Left Arm + Royal Heater Shield
    const leftArm = buildArticulatedArm(-1, darkSteel, steelMat, steelMat, { elbowBend: -0.75 });
    leftArm.armGroup.position.set(-0.39, 1.4, 0);
    leftArm.armGroup.rotation.z = 0.18;
    const shieldBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.07), primaryArmor);
    const shieldRim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.66, 0.045), goldMat);
    shieldRim.position.z = -0.015;
    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goldMat);
    shieldBoss.position.z = 0.05;
    const knightShield = new THREE.Group();
    knightShield.add(shieldBody, shieldRim, shieldBoss);
    knightShield.position.set(-0.08, 0.04, 0.08);
    knightShield.rotation.y = -0.35;
    leftArm.handSocket.add(knightShield);
    bodyGroup.add(leftArm.armGroup);
    leftArmGroup = leftArm.armGroup;

    // Right Arm naturally gripping Broadsword
    const rightArm = buildArticulatedArm(1, darkSteel, steelMat, steelMat, { elbowBend: -0.88 });
    rightArm.armGroup.position.set(0.39, 1.4, 0);
    rightArm.armGroup.rotation.z = -0.15;
    bodyGroup.add(rightArm.armGroup);
    rightArmGroup = rightArm.armGroup;
    weaponGroup = rightArm.armGroup;

    const sword = new THREE.Group();
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.28, 8), darkLeather);
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), goldMat);
    pommel.position.y = -0.17;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.055, 0.075), goldMat);
    guard.position.y = 0.15;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.095, 1.06, 0.026), steelMat);
    blade.position.y = 0.7;
    const fuller = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.88, 0.034),
      mat({ color: accent, emissive: accent, emissiveIntensity: 0.7, roughness: 0.2 })
    );
    fuller.position.y = 0.66;
    const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.22, 4), steelMat);
    bladeTip.rotation.y = Math.PI / 4;
    bladeTip.scale.set(1, 1, 0.35);
    bladeTip.position.y = 1.34;
    sword.add(grip, pommel, guard, blade, fuller, bladeTip);
    sword.rotation.x = Math.PI * 0.44;
    sword.position.set(0, 0.02, 0.04);
    rightArm.handSocket.add(sword);
  } else if (visualId === 'penyihir') {
    // =========================================================================
    // 2. PENYIHIR (MAGE) — Layered wavy long hair, classic pointed wizard hat,
    //    layered silk purple robes, glowing crystal staff + floating magic sparks
    // =========================================================================
    const robeSilk = mat({ color: primary, roughness: 0.82, metalness: 0.06 });
    const innerRobe = mat({ color: '#1e1b4b', roughness: 0.78, metalness: 0.08 });
    const hairMat = mat({ color: '#3b0764', roughness: 0.64, metalness: 0.12 });
    const hairHighlight = mat({ color: '#6b21a8', roughness: 0.58, metalness: 0.14 });
    const crystalMat = physMat({
      color: '#ecfeff',
      emissive: secondary,
      emissiveIntensity: 1.75,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
    });

    // Layered flowing robe skirt resting cleanly at y = 0
    const skirtLower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.56, 0.94, 18), robeSilk);
    skirtLower.position.y = 0.47;
    bodyGroup.add(skirtLower);

    const innerPanel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.92, 12, 1, false, -0.42, 0.84), innerRobe);
    innerPanel.position.set(0, 0.47, 0.04);
    bodyGroup.add(innerPanel);

    const waistSash = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.045, 8, 22), goldMat);
    waistSash.rotation.x = Math.PI / 2;
    waistSash.position.y = 0.94;
    bodyGroup.add(waistSash);

    // Fitted mage bodice + layered shoulder mantle
    const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.54, 14), robeSilk);
    bodice.position.y = 1.21;
    bodice.scale.set(1.0, 1, 0.82);
    const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.34, 14, 1, true), innerRobe);
    mantle.position.y = 1.38;
    const collarGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), crystalMat);
    collarGem.position.set(0, 1.44, 0.22);
    bodyGroup.add(bodice, mantle, collarGem);

    // Flowing back cape & wavy hair locks
    capeGroup = new THREE.Group();
    capeGroup.position.set(0, 1.48, -0.18);
    const backHairMain = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 1.05, 12), hairMat);
    backHairMain.scale.set(1.15, 1, 0.48);
    backHairMain.position.set(0, -0.35, -0.06);
    capeGroup.add(backHairMain);
    for (const side of [-1, 1]) {
      const waveLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.72, 6, 10), hairHighlight);
      waveLock.position.set(side * 0.24, -0.32, -0.02);
      waveLock.rotation.z = side * 0.14;
      capeGroup.add(waveLock);
    }
    bodyGroup.add(capeGroup);

    // Neck & Feminine Sculpted Face
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.09, 0.16, 10), skinFemale);
    neck.position.y = 1.54;
    bodyGroup.add(neck);

    headGroup = buildSculptedHumanHead({
      skinMat: skinFemale,
      irisHex: '#06b6d4',
      browHex: '#3b0764',
      lipHex: '#be123c',
      eyelidHex: '#e2ad8e',
      feminine: true,
      blinkCollector: blinkEyelids,
    });
    headGroup.position.y = 1.8;
    bodyGroup.add(headGroup);

    // Front face-framing wavy hair locks
    for (const side of [-1, 1]) {
      const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.34, 6, 8), hairMat);
      sideLock.position.set(side * 0.21, -0.08, 0.08);
      sideLock.rotation.z = side * 0.12;
      headGroup.add(sideLock);
    }
    const bangs = new THREE.Mesh(new THREE.SphereGeometry(0.265, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), hairMat);
    bangs.position.y = 0.06;
    headGroup.add(bangs);

    // Classic Pointed Wizard Hat with contoured brim & glowing band
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.21, -0.02);
    hatGroup.rotation.x = -0.08;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.04, 24), robeSilk);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.275, 0.08, 18), crystalMat);
    band.position.y = 0.05;
    const coneLower = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.26, 0.42, 14), robeSilk);
    coneLower.position.y = 0.26;
    const coneTip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 12), robeSilk);
    coneTip.position.set(0, 0.62, -0.1);
    coneTip.rotation.x = -0.44;
    hatGroup.add(brim, band, coneLower, coneTip);
    headGroup.add(hatGroup);

    // Left casting arm
    const leftArm = buildArticulatedArm(-1, robeSilk, innerRobe, skinFemale, { thickness: 0.076, elbowBend: -0.65 });
    leftArm.armGroup.position.set(-0.31, 1.4, 0);
    leftArm.armGroup.rotation.z = 0.25;
    bodyGroup.add(leftArm.armGroup);
    leftArmGroup = leftArm.armGroup;

    // Right arm naturally gripping Arcane Crystal Staff
    const rightArm = buildArticulatedArm(1, robeSilk, innerRobe, skinFemale, { thickness: 0.076, elbowBend: -0.92 });
    rightArm.armGroup.position.set(0.31, 1.4, 0);
    rightArm.armGroup.rotation.z = -0.16;
    bodyGroup.add(rightArm.armGroup);
    rightArmGroup = rightArm.armGroup;
    weaponGroup = rightArm.armGroup;

    const staff = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 1.92, 10), darkLeather);
    shaft.position.y = 0.24;
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 20), goldMat);
    crownRing.position.y = 1.24;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 1), crystalMat);
    orb.position.y = 1.24;
    orbitParts.push(orb);
    staff.add(shaft, crownRing, orb);
    staff.rotation.x = Math.PI * 0.48;
    staff.position.set(0, 0.02, 0.03);
    rightArm.handSocket.add(staff);

    // Soft orbiting magic particles around the mage's staff & body
    ambientOrbitGroup = new THREE.Group();
    ambientOrbitGroup.position.set(0.36, 1.55, 0.25);
    const sparkMat = mat({ color: '#67e8f9', emissive: secondary, emissiveIntensity: 1.8, roughness: 0.1 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), sparkMat);
      p.position.set(Math.cos(a) * 0.34, Math.sin(a * 2) * 0.22, Math.sin(a) * 0.34);
      ambientOrbitGroup.add(p);
    }
    bodyGroup.add(ambientOrbitGroup);
  } else if (visualId === 'penjelajah') {
    // =========================================================================
    // 3. PENJELAJAH (RANGER) — Forest-green hood, light leather/cloth tactical
    //    tunic, back arrow quiver, both hands naturally gripping & aiming bow
    // =========================================================================
    const forestCloth = mat({ color: primary, roughness: 0.82, metalness: 0.04 });
    const darkGreen = mat({ color: '#064e3b', roughness: 0.85, metalness: 0.04 });
    const leatherJerkin = mat({ color: '#78350f', roughness: 0.74, metalness: 0.08 });
    const auburnHair = mat({ color: '#9a3412', roughness: 0.66, metalness: 0.08 });

    const leftLeg = buildArticulatedLeg(darkGreen, darkLeather, undefined, 0.98);
    leftLeg.position.x = -0.15;
    const rightLeg = buildArticulatedLeg(darkGreen, darkLeather, undefined, 0.98);
    rightLeg.position.x = 0.15;
    bodyGroup.add(leftLeg, rightLeg);

    // Tactical tunic & leather cross-strap
    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.68, 12), forestCloth);
    tunic.position.y = 1.14;
    tunic.scale.set(1.0, 1, 0.8);
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.23, 0.44, 12), leatherJerkin);
    vest.position.y = 1.2;
    vest.scale.set(1.02, 1, 0.82);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.64, 0.32), darkLeather);
    strap.position.set(0, 1.2, 0.02);
    strap.rotation.z = -0.62;
    bodyGroup.add(tunic, vest, strap);

    // Leather Quiver filled with fletched arrows slung diagonally on back
    const quiver = new THREE.Group();
    quiver.position.set(-0.18, 1.32, -0.24);
    quiver.rotation.z = 0.45;
    quiver.rotation.x = 0.14;
    const qTube = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.56, 10), leatherJerkin);
    quiver.add(qTube);
    const fletchMat = mat({ color: secondary, roughness: 0.6 });
    const shaftWood = mat({ color: '#fef3c7', roughness: 0.7 });
    for (let i = 0; i < 4; i++) {
      const ax = ((i % 2) - 0.5) * 0.06;
      const az = (Math.floor(i / 2) - 0.5) * 0.06;
      const arr = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6), shaftWood);
      arr.position.set(ax, 0.34, az);
      const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.09, 4), fletchMat);
      fletch.position.set(ax, 0.44, az);
      quiver.add(arr, fletch);
    }
    bodyGroup.add(quiver);

    // Light ranger cloaklet
    capeGroup = new THREE.Group();
    capeGroup.position.set(0, 1.46, -0.2);
    const cloak = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.92, 3, 3),
      mat({ color: primary, roughness: 0.86, side: THREE.DoubleSide })
    );
    cloak.position.set(0, -0.45, -0.05);
    cloak.rotation.x = 0.18;
    capeGroup.add(cloak);
    bodyGroup.add(capeGroup);

    // Neck & Feminine Archer Face framed by Forest-Green Hood
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.09, 0.15, 10), skinFemale);
    neck.position.y = 1.54;
    bodyGroup.add(neck);

    headGroup = buildSculptedHumanHead({
      skinMat: skinFemale,
      irisHex: '#d97706',
      browHex: '#7c2d12',
      lipHex: '#be123c',
      eyelidHex: '#dda484',
      feminine: true,
      blinkCollector: blinkEyelids,
    });
    headGroup.position.y = 1.79;
    bodyGroup.add(headGroup);

    // Auburn hair locks peeking inside hood
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.24, 6, 8), auburnHair);
      lock.position.set(side * 0.19, -0.05, 0.08);
      headGroup.add(lock);
    }

    // Sculpted pointed forest-green hood draped around head
    const hoodShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.72),
      forestCloth
    );
    hoodShell.position.set(0, 0.05, -0.04);
    hoodShell.rotation.x = -0.32;
    const hoodTail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 10), darkGreen);
    hoodTail.position.set(0, 0.14, -0.28);
    hoodTail.rotation.x = -1.18;
    headGroup.add(hoodShell, hoodTail);

    // Left Arm extended forward holding the Recurve Wooden Bow
    const leftArm = buildArticulatedArm(-1, forestCloth, leatherJerkin, skinFemale, { thickness: 0.076, elbowBend: -0.28 });
    leftArm.armGroup.position.set(-0.29, 1.38, 0.02);
    leftArm.armGroup.rotation.x = -1.32;
    leftArm.armGroup.rotation.y = 0.25;
    bodyGroup.add(leftArm.armGroup);
    leftArmGroup = leftArm.armGroup;
    weaponGroup = leftArm.armGroup;

    // Curved Wooden Recurve Bow + Bowstring + Nocked Glowing Arrow
    const bowWood = mat({ color: '#92400e', roughness: 0.56, metalness: 0.12 });
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.62, -0.22),
      new THREE.Vector3(0, 0.34, 0.08),
      new THREE.Vector3(0, 0, 0.14),
      new THREE.Vector3(0, -0.34, 0.08),
      new THREE.Vector3(0, -0.62, -0.22),
    ]);
    const bowGroup = new THREE.Group();
    const bowArc = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 22, 0.032, 8, false), bowWood);
    const stringMat = mat({ color: '#f8fafc', roughness: 0.4 });
    const upperStr = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.66, 6), stringMat);
    upperStr.position.set(0, 0.31, -0.24);
    upperStr.rotation.x = 0.08;
    const lowerStr = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.66, 6), stringMat);
    lowerStr.position.set(0, -0.31, -0.24);
    lowerStr.rotation.x = -0.08;
    const arrowShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.86, 6),
      mat({ color: '#fef08a', emissive: accent, emissiveIntensity: 0.75, roughness: 0.25 })
    );
    arrowShaft.rotation.x = Math.PI / 2;
    arrowShaft.position.set(0, 0, 0.16);
    const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 5), steelMat);
    arrowTip.rotation.x = Math.PI / 2;
    arrowTip.position.set(0, 0, 0.62);
    bowGroup.add(bowArc, upperStr, lowerStr, arrowShaft, arrowTip);
    bowGroup.rotation.x = Math.PI * 0.45;
    bowGroup.position.set(0, -0.02, 0.04);
    leftArm.handSocket.add(bowGroup);

    // Right Arm drawn back naturally toward the bowstring
    const rightArm = buildArticulatedArm(1, forestCloth, leatherJerkin, skinFemale, { thickness: 0.076, elbowBend: -1.45 });
    rightArm.armGroup.position.set(0.29, 1.38, 0.02);
    rightArm.armGroup.rotation.x = -0.65;
    rightArm.armGroup.rotation.z = -0.35;
    bodyGroup.add(rightArm.armGroup);
    rightArmGroup = rightArm.armGroup;
  } else {
    // =========================================================================
    // 4. PENJAGA HUTAN (GUARDIAN) — Male Elf with long pointed ears, golden hair,
    //    woodland green-brown leather tunic, sharp steel battle axe gripped naturally
    // =========================================================================
    const woodlandGreen = mat({ color: secondary, roughness: 0.82, metalness: 0.05 });
    const leatherTunic = mat({ color: '#713f12', roughness: 0.76, metalness: 0.08 });
    const goldenHair = physMat({ color: '#eab308', roughness: 0.44, metalness: 0.22 });

    const leftLeg = buildArticulatedLeg(woodlandGreen, darkLeather, undefined, 1.02);
    leftLeg.position.x = -0.17;
    const rightLeg = buildArticulatedLeg(woodlandGreen, darkLeather, undefined, 1.02);
    rightLeg.position.x = 0.17;
    bodyGroup.add(leftLeg, rightLeg);

    // Layered woodland leather & forest tunic
    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.25, 0.68, 12), woodlandGreen);
    tunic.position.y = 1.18;
    tunic.scale.set(1.04, 1, 0.78);
    const chestArmor = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.23, 0.42, 12), leatherTunic);
    chestArmor.position.y = 1.24;
    chestArmor.scale.set(1.06, 1, 0.82);
    const leafGuard = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), leatherTunic);
    leafGuard.scale.set(1.2, 0.62, 1.0);
    leafGuard.position.set(-0.36, 1.44, 0);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.26, 0.11, 12), darkLeather);
    belt.position.y = 0.88;
    bodyGroup.add(tunic, chestArmor, leafGuard, belt);

    // Neck & Chiseled Male Elf Head with Long Pointed Ears & Swept Golden Hair
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.105, 0.16, 10), skinMale);
    neck.position.y = 1.54;
    bodyGroup.add(neck);

    headGroup = buildSculptedHumanHead({
      skinMat: skinMale,
      irisHex: '#10b981',
      browHex: '#92400e',
      eyelidHex: '#c88c62',
      elfEars: true,
      blinkCollector: blinkEyelids,
    });
    headGroup.position.y = 1.82;
    bodyGroup.add(headGroup);

    // Layered golden elf hair
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.278, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      goldenHair
    );
    hairCrown.position.y = 0.06;
    headGroup.add(hairCrown);
    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.25, 6), goldenHair);
      tuft.position.set(i * 0.085, 0.22 - Math.abs(i) * 0.025, 0.1 - Math.abs(i) * 0.04);
      tuft.rotation.x = -0.38;
      tuft.rotation.z = -i * 0.2;
      headGroup.add(tuft);
    }
    const backMane = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.28, 6, 10), goldenHair);
    backMane.position.set(0, -0.02, -0.18);
    headGroup.add(backMane);

    // Left arm
    const leftArm = buildArticulatedArm(-1, woodlandGreen, leatherTunic, skinMale, { elbowBend: -0.62 });
    leftArm.armGroup.position.set(-0.36, 1.4, 0);
    leftArm.armGroup.rotation.z = 0.22;
    bodyGroup.add(leftArm.armGroup);
    leftArmGroup = leftArm.armGroup;

    // Right arm naturally gripping Heavy Steel Battle Axe
    const rightArm = buildArticulatedArm(1, woodlandGreen, leatherTunic, skinMale, { elbowBend: -0.88 });
    rightArm.armGroup.position.set(0.36, 1.4, 0);
    rightArm.armGroup.rotation.z = -0.16;
    bodyGroup.add(rightArm.armGroup);
    rightArmGroup = rightArm.armGroup;
    weaponGroup = rightArm.armGroup;

    const axe = new THREE.Group();
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 1.56, 10), darkLeather);
    haft.position.y = 0.36;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.18, 8), darkSteel);
    collar.position.y = 0.96;

    // Sculpted curved battle-axe blade via ExtrudeGeometry with sharp bevel
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.16);
    bladeShape.quadraticCurveTo(0.24, -0.24, 0.42, -0.34);
    bladeShape.quadraticCurveTo(0.52, 0, 0.42, 0.34);
    bladeShape.quadraticCurveTo(0.24, 0.24, 0, 0.16);
    bladeShape.closePath();
    const axeBladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.016,
      bevelSegments: 2,
    });
    axeBladeGeo.center();
    const axeBlade = new THREE.Mesh(axeBladeGeo, steelMat);
    axeBlade.position.set(0.2, 0.96, 0);

    const backSpike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 5), darkSteel);
    backSpike.rotation.z = Math.PI / 2;
    backSpike.position.set(-0.14, 0.96, 0);

    axe.add(haft, collar, axeBlade, backSpike);
    axe.rotation.x = Math.PI * 0.45;
    axe.position.set(0, 0.02, 0.04);
    rightArm.handSocket.add(axe);
  }

  const auraGroup = attachHeroAccessory(equippedAccessory, headGroup, bodyGroup, mat, orbitParts);

  // Protective 3D Energy Shield Dome (toggled when player activates Shield)
  const shieldMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.26,
    roughness: 0.1,
    metalness: 0.18,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shieldDome = new THREE.Mesh(new THREE.SphereGeometry(1.24, 24, 18), shieldMat);
  shieldDome.position.y = 1.15;
  shieldDome.visible = false;
  shieldDome.renderOrder = 3;
  root.add(shieldDome);

  enableShadows(bodyGroup);
  const contactShadow = createContactShadowMesh(0.76, 0.56);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    headGroup,
    weaponGroup,
    leftArmGroup,
    rightArmGroup,
    capeGroup,
    auraGroup,
    ambientOrbitGroup,
    blinkEyelids,
    flameParts,
    orbitParts,
    contactShadow,
    shieldDome,
    flashMaterials,
    baseEmissives,
    isFloating: false,
    baseY: 0,
    baseScale: 1.0,
    headHeight: 2.38,
    dispose: () => disposeObject3D(root),
  };
}

/**
 * Builds high-fidelity anatomical, PBR-textured 3D models for all 11 Monsters & Bosses
 */
export function buildMonster3D(monster: MonsterDef): CharacterRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const { mat, physMat, flashMaterials, baseEmissives } = makeMatTracker();
  const arch: MonsterArchetype = monster.archetype;
  const primary = monster.primaryColor || '#f59e0b';
  const accent = monster.accentColor || '#fde047';
  const isBoss = monster.tier === 'boss';

  const blinkEyelids: THREE.Object3D[] = [];
  const flameParts: THREE.Object3D[] = [];
  const orbitParts: THREE.Object3D[] = [];
  let headGroup: THREE.Group | undefined;
  let weaponGroup: THREE.Group | undefined;
  let leftWing: THREE.Group | undefined;
  let rightWing: THREE.Group | undefined;
  let tailGroup: THREE.Group | undefined;
  let tongueObj: THREE.Object3D | undefined;
  let digitOrbitGroup: THREE.Group | undefined;
  let ambientOrbitGroup: THREE.Group | undefined;
  let isFloating = false;
  let baseY = 0;
  let headHeight = 2.2;
  let baseScale = isBoss ? 1.12 : 0.98;
  let shadowRadius = isBoss ? 1.08 : 0.85;

  const boneMat = mat({ color: '#f8fafc', roughness: 0.35, metalness: 0.08 });
  const clawMat = mat({ color: '#e2e8f0', roughness: 0.25, metalness: 0.25 });

  if (arch === 'penjaga_sudut') {
    // =========================================================================
    // 1. PENJAGA SUDUT — Giant Green-Yellow Cobra: wide flared hood, striped
    //    yellow ventral scales, vertical viper eyes, twin fangs, dynamic forked tongue
    // =========================================================================
    const scaleMat = physMat({
      map: getReptileScaleTexture(primary, '#facc15'),
      roughness: 0.38,
      metalness: 0.14,
      clearcoat: 0.25,
    });
    const bellyMat = mat({
      map: getCobraBellyTexture(),
      roughness: 0.55,
      metalness: 0.05,
    });

    // Coiled muscular serpent base seated firmly at y = 0
    const coilLower = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.23, 12, 28), scaleMat);
    coilLower.rotation.x = Math.PI / 2;
    coilLower.position.y = 0.22;
    const coilUpper = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.18, 10, 24), scaleMat);
    coilUpper.rotation.x = Math.PI / 2;
    coilUpper.position.set(0.05, 0.5, -0.04);
    bodyGroup.add(coilLower, coilUpper);

    // Rising S-curved Cobra Neck
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.45, -0.1),
      new THREE.Vector3(0, 1.05, -0.26),
      new THREE.Vector3(0, 1.68, -0.02),
      new THREE.Vector3(0, 2.02, 0.2),
    ]);
    const neckTube = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 18, 0.21, 12, false), scaleMat);
    bodyGroup.add(neckTube);

    // Wide flared Cobra Hood (contoured heart-shaped shield behind neck)
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(0, -0.58);
    hoodShape.bezierCurveTo(0.62, -0.45, 0.78, 0.18, 0.45, 0.56);
    hoodShape.quadraticCurveTo(0, 0.72, -0.45, 0.56);
    hoodShape.bezierCurveTo(-0.78, 0.18, -0.62, -0.45, 0, -0.58);
    const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    hoodGeo.center();
    const hood = new THREE.Mesh(hoodGeo, scaleMat);
    hood.position.set(0, 1.54, -0.1);
    hood.rotation.x = 0.16;
    bodyGroup.add(hood);

    // Textured striped yellow belly plate down front of hood & neck
    const bellyStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.09), bellyMat);
    bellyStrip.position.set(0, 1.48, 0.02);
    bellyStrip.rotation.x = 0.14;
    bodyGroup.add(bellyStrip);

    // Viper Head + Vertical Slit Eyes + Twin Fangs + Animated Crimson Forked Tongue
    headGroup = new THREE.Group();
    headGroup.position.set(0, 2.04, 0.24);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.58), scaleMat);
    skull.position.z = 0.06;
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 6), scaleMat);
    snout.rotation.x = Math.PI / 2;
    snout.scale.set(1.1, 1, 0.65);
    snout.position.set(0, 0.0, 0.36);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.42), bellyMat);
    lowerJaw.position.set(0, -0.14, 0.16);
    lowerJaw.rotation.x = 0.22;
    headGroup.add(skull, snout, lowerJaw);

    addRealisticEyes(headGroup, {
      xSpacing: 0.165,
      y: 0.06,
      z: 0.26,
      radius: 0.068,
      irisHex: '#facc15',
      verticalSlit: true,
      browHex: '#052e16',
      eyelidHex: primary,
      blinkCollector: blinkEyelids,
      glowing: true,
    });

    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.18, 6), boneMat);
      fang.rotation.x = Math.PI + 0.18;
      fang.position.set(side * 0.1, -0.12, 0.36);
      headGroup.add(fang);
    }

    // Dynamic Red Forked Tongue
    const tongueGroup = new THREE.Group();
    const tongueMat = mat({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.35, roughness: 0.3 });
    const tStem = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.018, 0.28), tongueMat);
    tStem.position.z = 0.14;
    const forkL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.016, 0.14), tongueMat);
    forkL.position.set(-0.045, 0, 0.32);
    forkL.rotation.y = -0.45;
    const forkR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.016, 0.14), tongueMat);
    forkR.position.set(0.045, 0, 0.32);
    forkR.rotation.y = 0.45;
    tongueGroup.add(tStem, forkL, forkR);
    tongueGroup.position.set(0, -0.07, 0.36);
    headGroup.add(tongueGroup);
    tongueObj = tongueGroup;

    bodyGroup.add(headGroup);
    headHeight = 2.45;
    shadowRadius = 0.95;
  } else if (arch === 'naga_geometri') {
    // =========================================================================
    // 2. NAGA GEOMETRI — Great Red Four-Legged Dragon with boned membrane wings,
    //    golden belly scales, sturdy horns, and long spiked tail
    // =========================================================================
    const dragonScale = physMat({
      map: getReptileScaleTexture(primary, '#fbbf24'),
      roughness: 0.42,
      metalness: 0.18,
      clearcoat: 0.2,
    });
    const wingMembrane = mat({
      color: '#7f1d1d',
      roughness: 0.65,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    const goldBelly = mat({ color: accent, roughness: 0.4, metalness: 0.35 });
    const hornMat = mat({ color: '#fef3c7', roughness: 0.38, metalness: 0.15 });

    // Muscular crimson torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.44, 0.92, 8, 14), dragonScale);
    torso.rotation.x = Math.PI * 0.44;
    torso.position.set(0, 1.02, -0.06);
    bodyGroup.add(torso);

    // Segmented golden belly armor plates
    for (let i = 0; i < 5; i++) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.54 - i * 0.04, 0.12, 0.24), goldBelly);
      plate.position.set(0, 0.78 + i * 0.11, 0.34 - i * 0.18);
      plate.rotation.x = -0.35;
      bodyGroup.add(plate);
    }

    // 4 Articulated Clawed Dragon Legs planted firmly on y = 0
    const legCoords: Array<[number, number]> = [
      [-0.42, 0.42],
      [0.42, 0.42],
      [-0.44, -0.48],
      [0.44, -0.48],
    ];
    for (const [lx, lz] of legCoords) {
      const leg = new THREE.Group();
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.34, 6, 8), dragonScale);
      thigh.position.y = 0.62;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.4, 8), dragonScale);
      shin.position.y = 0.24;
      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.32), dragonScale);
      paw.position.set(0, 0.05, 0.08);
      leg.add(thigh, shin, paw);
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 5), clawMat);
        claw.rotation.x = Math.PI / 2;
        claw.position.set(c * 0.075, 0.04, 0.26);
        leg.add(claw);
      }
      leg.position.set(lx, 0, lz);
      bodyGroup.add(leg);
    }

    // Arched Neck & Fierce Horned Dragon Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.72, 10), dragonScale);
    neck.position.set(0, 1.56, 0.44);
    neck.rotation.x = 0.42;
    bodyGroup.add(neck);

    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.92, 0.68);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.62), dragonScale);
    const upperJaw = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.44), dragonScale);
    upperJaw.position.set(0, 0.02, 0.44);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.4), goldBelly);
    lowerJaw.position.set(0, -0.14, 0.36);
    lowerJaw.rotation.x = 0.22;
    headGroup.add(skull, upperJaw, lowerJaw);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.56, 7), hornMat);
      horn.position.set(side * 0.2, 0.26, -0.22);
      horn.rotation.x = -0.82;
      horn.rotation.z = -side * 0.28;
      headGroup.add(horn);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 5), boneMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.11, -0.09, 0.55);
      headGroup.add(fang);
    }
    addRealisticEyes(headGroup, {
      xSpacing: 0.18,
      y: 0.08,
      z: 0.26,
      radius: 0.068,
      irisHex: '#fbbf24',
      verticalSlit: true,
      browHex: '#450a0a',
      eyelidHex: primary,
      blinkCollector: blinkEyelids,
      glowing: true,
    });
    bodyGroup.add(headGroup);

    // Pair of Boned Membrane Wings
    const buildDragonWing = (side: -1 | 1): THREE.Group => {
      const wg = new THREE.Group();
      const armBone = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 1.28, 8), dragonScale);
      armBone.position.set(side * 0.58, 0.44, -0.08);
      armBone.rotation.z = -side * 0.92;
      wg.add(armBone);

      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.lineTo(side * 1.15, 0.85);
      wingShape.lineTo(side * 1.65, 0.32);
      wingShape.quadraticCurveTo(side * 1.12, -0.15, side * 0.85, -0.35);
      wingShape.quadraticCurveTo(side * 0.45, -0.12, 0, -0.32);
      wingShape.closePath();
      const mem = new THREE.Mesh(new THREE.ShapeGeometry(wingShape), wingMembrane);
      mem.position.set(0, 0.05, -0.06);
      wg.add(mem);

      // Wing finger ribs
      for (const [tx, ty] of [
        [side * 1.15, 0.85],
        [side * 1.62, 0.32],
        [side * 0.85, -0.32],
      ]) {
        const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.05, 6), dragonScale);
        rib.position.set(tx * 0.62, ty * 0.62 + 0.1, -0.05);
        rib.rotation.z = Math.atan2(ty, tx) - Math.PI / 2;
        wg.add(rib);
      }
      wg.position.set(side * 0.32, 1.38, -0.08);
      return wg;
    };
    leftWing = buildDragonWing(-1);
    rightWing = buildDragonWing(1);
    bodyGroup.add(leftWing, rightWing);

    // Long Spiked Tail
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.88, -0.78);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.16, -0.68),
      new THREE.Vector3(0.24, 0.14, -1.28),
      new THREE.Vector3(0.05, 0.42, -1.72),
    ]);
    const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.13, 8, false), dragonScale);
    tailGroup.add(tailMesh);
    for (let s = 0; s < 5; s++) {
      const pt = tailCurve.getPoint((s + 1) / 6);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 5), hornMat);
      spike.position.set(pt.x, pt.y + 0.15, pt.z);
      spike.rotation.x = -0.35;
      tailGroup.add(spike);
    }
    bodyGroup.add(tailGroup);

    headHeight = 2.58;
    shadowRadius = 1.22;
  } else if (arch === 'slime_angka') {
    // =========================================================================
    // 3. SLIME ANGKA — Muscular Rosette-Spotted Leopard with Flaming Tail
    // =========================================================================
    const leopardMat = mat({
      map: getLeopardRosetteTexture(primary),
      roughness: 0.78,
      metalness: 0.04,
    });
    const bellyCream = mat({ color: '#fef3c7', roughness: 0.82 });

    // Muscular feline body
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), leopardMat);
    chest.scale.set(0.95, 1.0, 1.15);
    chest.position.set(0, 0.88, 0.26);
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), leopardMat);
    haunch.scale.set(0.9, 0.96, 1.18);
    haunch.position.set(0, 0.84, -0.36);
    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.65, 12), leopardMat);
    waist.rotation.x = Math.PI / 2;
    waist.position.set(0, 0.86, -0.05);
    bodyGroup.add(chest, haunch, waist);

    // 4 Muscular Feline Legs
    const legPts: Array<[number, number]> = [
      [-0.28, 0.42],
      [0.28, 0.42],
      [-0.26, -0.48],
      [0.26, -0.48],
    ];
    for (const [lx, lz] of legPts) {
      const leg = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.34, 6, 8), leopardMat);
      upper.position.y = 0.56;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.36, 8), leopardMat);
      lower.position.y = 0.22;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), leopardMat);
      paw.scale.set(1, 0.55, 1.25);
      paw.position.set(0, 0.055, 0.05);
      leg.add(upper, lower, paw);
      leg.position.set(lx, 0, lz);
      bodyGroup.add(leg);
    }

    // Leopard Head
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.24, 0.66);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 14), leopardMat);
    skull.scale.set(1.06, 0.94, 1.08);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.24), bellyCream);
    muzzle.position.set(0, -0.08, 0.28);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.05, 4), mat({ color: '#291002', roughness: 0.4 }));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, -0.02, 0.41);
    headGroup.add(skull, muzzle, nose);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), leopardMat);
      ear.scale.set(0.85, 1.0, 0.45);
      ear.position.set(side * 0.22, 0.26, -0.04);
      headGroup.add(ear);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.1, 5), boneMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.07, -0.17, 0.32);
      headGroup.add(fang);
    }
    addRealisticEyes(headGroup, {
      xSpacing: 0.125,
      y: 0.06,
      z: 0.26,
      radius: 0.058,
      irisHex: '#f59e0b',
      verticalSlit: true,
      browHex: '#291002',
      eyelidHex: primary,
      blinkCollector: blinkEyelids,
      glowing: true,
    });
    bodyGroup.add(headGroup);

    // Long Curved Leopard Tail with Blazing 3D Flame Tip
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.92, -0.72);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.28, -0.52),
      new THREE.Vector3(0.08, 0.85, -0.78),
      new THREE.Vector3(0, 1.38, -0.56),
    ]);
    const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.072, 8, false), leopardMat);
    tailGroup.add(tailMesh);

    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.62, 8),
      mat({ color: '#ea580c', emissive: '#f97316', emissiveIntensity: 1.65, roughness: 0.2, transparent: true, opacity: 0.9 })
    );
    flameOuter.position.set(0, 1.56, -0.56);
    const flameCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.42, 7),
      mat({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 2.0, roughness: 0.1 })
    );
    flameCore.position.set(0, 1.5, -0.56);
    tailGroup.add(flameOuter, flameCore);
    flameParts.push(flameOuter, flameCore);
    bodyGroup.add(tailGroup);

    headHeight = 1.82;
    shadowRadius = 0.98;
  } else if (arch === 'raja_slime') {
    // =========================================================================
    // 4. RAJA SLIME — Majestic Lion Boss with Dynamic Blazing Layered Fire Mane
    //    and Roaring Fanged Jaw
    // =========================================================================
    const lionCoat = mat({ color: primary, roughness: 0.78, metalness: 0.05 });
    const muzzleCream = mat({ color: '#fef3c7', roughness: 0.8 });
    const fireOuter = mat({
      color: '#dc2626',
      emissive: '#ea580c',
      emissiveIntensity: 1.45,
      roughness: 0.25,
    });
    const fireGold = mat({
      color: '#fde047',
      emissive: accent,
      emissiveIntensity: 1.85,
      roughness: 0.15,
    });

    // Regal heavy lion torso & proud chest
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.54, 14, 12), lionCoat);
    chest.scale.set(1.02, 1.04, 1.15);
    chest.position.set(0, 1.08, 0.24);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.86, 12), lionCoat);
    back.rotation.x = Math.PI / 2;
    back.position.set(0, 1.0, -0.22);
    bodyGroup.add(chest, back);

    // 4 Powerful Lion Legs
    for (const [lx, lz] of [
      [-0.35, 0.44],
      [0.35, 0.44],
      [-0.32, -0.52],
      [0.32, -0.52],
    ]) {
      const leg = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.42, 6, 8), lionCoat);
      upper.position.y = 0.64;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.42, 8), lionCoat);
      lower.position.y = 0.24;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lionCoat);
      paw.scale.set(1, 0.55, 1.25);
      paw.position.set(0, 0.06, 0.06);
      leg.add(upper, lower, paw);
      leg.position.set(lx, 0, lz);
      bodyGroup.add(leg);
    }

    // Roaring Lion Head + 16 Layered Dynamic Fire-Mane Blades
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.56, 0.66);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.64, 5), i % 2 === 0 ? fireOuter : fireGold);
      blade.position.set(Math.cos(a) * 0.48, Math.sin(a) * 0.48, -0.06);
      blade.rotation.z = a - Math.PI / 2;
      blade.rotation.x = -0.18;
      headGroup.add(blade);
      flameParts.push(blade);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.22;
      const innerBlade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.46, 5), fireGold);
      innerBlade.position.set(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.06);
      innerBlade.rotation.z = a - Math.PI / 2;
      headGroup.add(innerBlade);
      flameParts.push(innerBlade);
    }

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), lionCoat);
    skull.scale.set(1.06, 0.98, 1.05);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.28), muzzleCream);
    snout.position.set(0, -0.06, 0.32);
    const roarJaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.26), muzzleCream);
    roarJaw.position.set(0, -0.22, 0.28);
    roarJaw.rotation.x = 0.36;
    const mouthCavity = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.14, 0.18),
      mat({ color: '#450a0a', roughness: 0.7 })
    );
    mouthCavity.position.set(0, -0.14, 0.28);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.06, 4), mat({ color: '#451a03', roughness: 0.45 }));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.02, 0.47);
    headGroup.add(skull, snout, roarJaw, mouthCavity, nose);

    for (const side of [-1, 1]) {
      const upperFang = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 5), boneMat);
      upperFang.rotation.x = Math.PI;
      upperFang.position.set(side * 0.095, -0.16, 0.38);
      const lowerFang = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.1, 5), boneMat);
      lowerFang.position.set(side * 0.08, -0.19, 0.35);
      headGroup.add(upperFang, lowerFang);
    }
    addRealisticEyes(headGroup, {
      xSpacing: 0.145,
      y: 0.08,
      z: 0.3,
      radius: 0.066,
      irisHex: '#fde047',
      verticalSlit: true,
      browHex: '#7c2d12',
      eyelidHex: primary,
      blinkCollector: blinkEyelids,
      glowing: true,
    });
    bodyGroup.add(headGroup);

    // Lion Tail with Fiery Tuft
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 1.0, -0.78);
    const tCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.22, -0.52),
      new THREE.Vector3(0, 0.72, -0.68),
    ]);
    tailGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tCurve, 12, 0.065, 8, false), lionCoat));
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 7), fireGold);
    tuft.position.set(0, 0.88, -0.68);
    tailGroup.add(tuft);
    flameParts.push(tuft);
    bodyGroup.add(tailGroup);

    headHeight = 2.38;
    shadowRadius = 1.18;
  } else if (arch === 'kelelawar_pecahan') {
    // =========================================================================
    // 5. KELELAWAR PECAHAN — Flying Purple Bat with Realistic Flapping Membrane
    //    Wings, Wide Ears, and Prominent Long White Fangs
    // =========================================================================
    isFloating = true;
    baseY = 1.08;
    const furMat = mat({ color: primary, roughness: 0.84, metalness: 0.06 });
    const innerEarMat = mat({ color: '#c084fc', roughness: 0.65 });
    const wingMemMat = mat({
      color: '#4c1d95',
      roughness: 0.62,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), furMat);
    torso.scale.set(0.92, 1.24, 0.85);
    bodyGroup.add(torso);

    // Bat Head + Large Cupped Ears + Prominent Long Ivory Fangs
    headGroup = new THREE.Group();
    headGroup.position.set(0, 0.52, 0.06);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), furMat);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.22), furMat);
    snout.position.set(0, -0.05, 0.26);
    const openMouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.12, 0.14),
      mat({ color: '#2e1065', roughness: 0.8 })
    );
    openMouth.position.set(0, -0.14, 0.24);
    headGroup.add(skull, snout, openMouth);

    for (const side of [-1, 1]) {
      const earOuter = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 6), furMat);
      earOuter.scale.set(1.0, 1.0, 0.45);
      earOuter.position.set(side * 0.24, 0.36, -0.02);
      earOuter.rotation.z = -side * 0.36;
      const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 5), innerEarMat);
      earInner.scale.set(1, 1, 0.3);
      earInner.position.set(side * 0.24, 0.35, 0.05);
      earInner.rotation.z = -side * 0.36;
      headGroup.add(earOuter, earInner);

      // Long prominent white vampire fangs
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.28, 6), boneMat);
      fang.rotation.x = Math.PI + 0.08;
      fang.position.set(side * 0.088, -0.22, 0.31);
      headGroup.add(fang);
    }

    addRealisticEyes(headGroup, {
      xSpacing: 0.13,
      y: 0.06,
      z: 0.26,
      radius: 0.064,
      irisHex: '#fde047',
      verticalSlit: true,
      browHex: '#1e1b4b',
      eyelidHex: primary,
      blinkCollector: blinkEyelids,
      glowing: true,
    });
    bodyGroup.add(headGroup);

    // Wide Articulated Bat Membrane Wings
    const buildBatWing = (side: -1 | 1): THREE.Group => {
      const wg = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.15);
      shape.lineTo(side * 0.85, 0.72);
      shape.lineTo(side * 1.58, 0.38);
      shape.quadraticCurveTo(side * 1.18, 0.0, side * 1.05, -0.34);
      shape.quadraticCurveTo(side * 0.68, -0.05, side * 0.48, -0.36);
      shape.quadraticCurveTo(side * 0.22, -0.1, 0, -0.26);
      shape.closePath();
      const mem = new THREE.Mesh(new THREE.ShapeGeometry(shape), wingMemMat);
      wg.add(mem);

      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.15, 6), furMat);
      bone.position.set(side * 0.45, 0.42, 0.02);
      bone.rotation.z = -side * 0.88;
      wg.add(bone);

      wg.position.set(side * 0.28, 0.22, -0.04);
      return wg;
    };
    leftWing = buildBatWing(-1);
    rightWing = buildBatWing(1);
    bodyGroup.add(leftWing, rightWing);

    headHeight = 2.15;
    shadowRadius = 0.78;
  } else if (arch === 'golem_pecahan') {
    // =========================================================================
    // 6. GOLEM PECAHAN — Towering Humanoid of Rough Cracked Granite Boulders
    //    with Glowing Rune-Carved Core & Eyes
    // =========================================================================
    const graniteMat = mat({
      map: getGraniteRuneTexture(primary, accent),
      roughness: 0.94,
      metalness: 0.06,
    });
    const darkRock = mat({ color: '#334155', roughness: 0.95, metalness: 0.05 });
    const runeGlow = mat({
      color: '#e0f2fe',
      emissive: accent,
      emissiveIntensity: 1.9,
      roughness: 0.12,
    });

    // Massive Stone Pillar Legs
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.52), darkRock);
      foot.position.set(0, 0.13, 0.06);
      const shin = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), graniteMat);
      shin.scale.set(0.95, 1.5, 0.95);
      shin.position.y = 0.52;
      leg.add(foot, shin);
      leg.position.x = side * 0.38;
      bodyGroup.add(leg);
    }

    // Hulking Cracked Torso Split Around Blazing Rune Core
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 0.62), darkRock);
    pelvis.position.y = 0.96;
    const chestL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), graniteMat);
    chestL.position.set(-0.34, 1.52, 0);
    const chestR = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), graniteMat);
    chestR.position.set(0.34, 1.52, 0);
    const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), runeGlow);
    coreCrystal.position.set(0, 1.48, 0.24);
    orbitParts.push(coreCrystal);
    bodyGroup.add(pelvis, chestL, chestR, coreCrystal);

    // Massive Boulder Arms
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), graniteMat);
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.72, 0.4), graniteMat);
      forearm.position.set(side * 0.12, -0.58, 0.12);
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), darkRock);
      fist.position.set(side * 0.14, -1.04, 0.18);
      const knuckleRune = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.08), runeGlow);
      knuckleRune.position.set(side * 0.14, -0.96, 0.42);
      arm.add(shoulder, forearm, fist, knuckleRune);
      arm.position.set(side * 0.88, 1.66, 0);
      bodyGroup.add(arm);
      if (side === 1) weaponGroup = arm;
    }

    // Chiseled Monolith Head with Glowing Carved Rune Eyes
    headGroup = new THREE.Group();
    headGroup.position.set(0, 2.16, 0.06);
    const monolith = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.52), graniteMat);
    const browSlab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.58), darkRock);
    browSlab.position.y = 0.2;
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.065, 0.06), runeGlow);
    eyeL.position.set(-0.14, 0.05, 0.26);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.065, 0.06), runeGlow);
    eyeR.position.set(0.14, 0.05, 0.26);
    const foreheadRune = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), runeGlow);
    foreheadRune.position.set(0, 0.18, 0.3);
    headGroup.add(monolith, browSlab, eyeL, eyeR, foreheadRune);
    bodyGroup.add(headGroup);

    headHeight = 2.68;
    shadowRadius = 1.15;
  } else if (arch === 'serigala_persamaan') {
    // =========================================================================
    // 7. SERIGALA PERSAMAAN — Fierce Gray Dire Wolf with Sharp Fangs & Claws,
    //    Thick Fur Mantle Dusted with Snow Along Back & Head
    // =========================================================================
    const wolfFur = mat({
      map: getSnowWolfFurTexture(primary),
      roughness: 0.86,
      metalness: 0.03,
    });
    const snowMat = physMat({
      color: '#f8fafc',
      emissive: '#bae6fd',
      emissiveIntensity: 0.18,
      roughness: 0.65,
      metalness: 0.04,
      clearcoat: 0.2,
    });

    // Muscular wolf torso + thick snow-blanketed dorsal ridge
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.88, 8, 12), wolfFur);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.88, -0.04);
    const ruff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), wolfFur);
    ruff.scale.set(0.95, 0.92, 0.82);
    ruff.position.set(0, 1.0, 0.36);

    // Sculpted Snow Mantle draped along back & shoulders
    const snowBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.78, 6, 10), snowMat);
    snowBack.rotation.x = Math.PI / 2;
    snowBack.scale.set(1.04, 1.0, 0.42);
    snowBack.position.set(0, 1.18, -0.02);
    const snowShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), snowMat);
    snowShoulder.position.set(0, 1.08, 0.36);
    bodyGroup.add(torso, ruff, snowBack, snowShoulder);

    // 4 Articulated Wolf Legs with Sharp Ice-White Claws
    for (const [lx, lz] of [
      [-0.27, 0.42],
      [0.27, 0.42],
      [-0.25, -0.46],
      [0.25, -0.46],
    ]) {
      const leg = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 6, 8), wolfFur);
      upper.position.y = 0.56;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.072, 0.36, 8), wolfFur);
      lower.position.y = 0.22;
      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.24), wolfFur);
      paw.position.set(0, 0.045, 0.06);
      leg.add(upper, lower, paw);
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 4), clawMat);
        claw.rotation.x = Math.PI / 2;
        claw.position.set(c * 0.055, 0.035, 0.21);
        leg.add(claw);
      }
      leg.position.set(lx, 0, lz);
      bodyGroup.add(leg);
    }

    // Fierce Lupine Head with Snow Cap, Snarling Jaw & Sharp Fangs
    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.32, 0.66);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), wolfFur);
    const headSnow = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), snowMat);
    headSnow.position.y = 0.06;
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.38), wolfFur);
    snout.position.set(0, -0.04, 0.32);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.32), wolfFur);
    lowerJaw.position.set(0, -0.17, 0.28);
    lowerJaw.rotation.x = 0.26;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), mat({ color: '#0f172a', roughness: 0.3 }));
    nose.position.set(0, 0.02, 0.52);
    headGroup.add(skull, headSnow, snout, lowerJaw, nose);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 6), wolfFur);
      ear.position.set(side * 0.18, 0.34, -0.04);
      ear.rotation.z = -side * 0.18;
      headGroup.add(ear);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.13, 5), boneMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.072, -0.15, 0.4);
      headGroup.add(fang);
    }
    addRealisticEyes(headGroup, {
      xSpacing: 0.12,
      y: 0.07,
      z: 0.24,
      radius: 0.058,
      irisHex: '#38bdf8',
      verticalSlit: true,
      browHex: '#1e293b',
      eyelidHex: primary,
      blinkCollector: blinkEyelids,
      glowing: true,
    });
    bodyGroup.add(headGroup);

    // Bushy Snow-Tipped Wolf Tail
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.9, -0.68);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.78, 8), wolfFur);
    tail.rotation.x = -1.15;
    tail.position.set(0, 0.12, -0.34);
    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 7), snowMat);
    tailTip.rotation.x = -1.15;
    tailTip.position.set(0, 0.28, -0.64);
    tailGroup.add(tail, tailTip);
    bodyGroup.add(tailGroup);

    headHeight = 1.88;
    shadowRadius = 0.98;
  } else if (arch === 'raksasa_aljabar') {
    // =========================================================================
    // 8. RAKSASA ALJABAR — Towering Human Giant in Thick White Snow-Furred Robe
    //    holding an Ice-Crystal Staff surrounded by Swirling Snowflakes
    // =========================================================================
    baseScale = 1.24;
    const whiteRobe = mat({ color: '#f8fafc', roughness: 0.84, metalness: 0.04 });
    const furTrim = mat({ color: '#e0f2fe', roughness: 0.95, metalness: 0.02 });
    const frostBlue = mat({ color: '#0284c7', roughness: 0.58, metalness: 0.18 });
    const skinMat = mat({ color: '#d8a684', roughness: 0.68 });
    const iceCrystal = physMat({
      color: '#e0f2fe',
      emissive: accent,
      emissiveIntensity: 1.65,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
    });

    // Thick layered winter robe resting flush at y = 0
    const robeSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.62, 1.15, 16), whiteRobe);
    robeSkirt.position.y = 0.575;
    const robeTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.38, 0.72, 14), whiteRobe);
    robeTorso.position.y = 1.48;
    const frostSash = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.5, 0.68), frostBlue);
    frostSash.position.set(0, 0.96, 0.08);
    const furMantle = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.14, 10, 20), furTrim);
    furMantle.rotation.x = Math.PI / 2;
    furMantle.position.y = 1.8;
    bodyGroup.add(robeSkirt, robeTorso, frostSash, furMantle);

    // Sculpted Giant Head with Frost-White Beard
    headGroup = buildSculptedHumanHead({
      skinMat,
      irisHex: '#38bdf8',
      browHex: '#f8fafc',
      eyelidHex: '#c48d6b',
      blinkCollector: blinkEyelids,
    });
    headGroup.position.y = 2.16;
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 8), furTrim);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.26, 0.12);
    const hairFrost = new THREE.Mesh(
      new THREE.SphereGeometry(0.275, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      furTrim
    );
    hairFrost.position.y = 0.06;
    headGroup.add(beard, hairFrost);
    bodyGroup.add(headGroup);

    // Articulated Heavy Arms + Ice-Crystal Staff
    const leftArm = buildArticulatedArm(-1, whiteRobe, furTrim, skinMat, {
      upperLen: 0.42,
      lowerLen: 0.38,
      thickness: 0.11,
      elbowBend: -0.5,
    });
    leftArm.armGroup.position.set(-0.54, 1.72, 0);
    leftArm.armGroup.rotation.z = 0.2;
    bodyGroup.add(leftArm.armGroup);

    const rightArm = buildArticulatedArm(1, whiteRobe, furTrim, skinMat, {
      upperLen: 0.42,
      lowerLen: 0.38,
      thickness: 0.11,
      elbowBend: -0.85,
    });
    rightArm.armGroup.position.set(0.54, 1.72, 0);
    rightArm.armGroup.rotation.z = -0.14;
    bodyGroup.add(rightArm.armGroup);
    weaponGroup = rightArm.armGroup;

    const staff = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.35, 8), frostBlue);
    pole.position.y = 0.35;
    const crystalMain = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), iceCrystal);
    crystalMain.position.y = 1.62;
    const crystalRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 8, 20), iceCrystal);
    crystalRing.position.y = 1.62;
    orbitParts.push(crystalMain, crystalRing);
    staff.add(pole, crystalMain, crystalRing);
    staff.rotation.x = Math.PI * 0.48;
    rightArm.handSocket.add(staff);

    // Swirling 3D Snowflake Crystals orbiting around Raksasa Aljabar
    ambientOrbitGroup = new THREE.Group();
    ambientOrbitGroup.position.y = 1.45;
    const flakeMat = mat({ color: '#ffffff', emissive: '#7dd3fc', emissiveIntensity: 1.3, roughness: 0.1 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rad = 0.92 + (i % 3) * 0.18;
      const flake = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), flakeMat);
      flake.scale.set(1.2, 1.2, 0.25);
      flake.position.set(Math.cos(a) * rad, Math.sin(a * 2) * 0.55, Math.sin(a) * rad);
      ambientOrbitGroup.add(flake);
      orbitParts.push(flake);
    }
    bodyGroup.add(ambientOrbitGroup);

    headHeight = 2.65;
    shadowRadius = 1.22;
  } else if (arch === 'burung_teka_teki') {
    // =========================================================================
    // 9. BURUNG TEKA-TEKI — Majestic Scarlet Phoenix with Layered Feathered Wings
    //    and Cascading Blazing Flame Tail
    // =========================================================================
    isFloating = true;
    baseY = 1.05;
    const scarletFeather = physMat({ color: primary, roughness: 0.52, metalness: 0.14, clearcoat: 0.15 });
    const goldFeather = mat({ color: accent, emissive: '#f59e0b', emissiveIntensity: 0.65, roughness: 0.35 });
    const flameMat = mat({ color: '#f97316', emissive: '#fbbf24', emissiveIntensity: 1.7, roughness: 0.18 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), scarletFeather);
    body.scale.set(0.88, 1.35, 1.05);
    const breast = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), goldFeather);
    breast.position.set(0, 0.05, 0.2);
    bodyGroup.add(body, breast);

    // Regal Crested Phoenix Head
    headGroup = new THREE.Group();
    headGroup.position.set(0, 0.62, 0.14);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), scarletFeather);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 6), goldFeather);
    beak.rotation.x = Math.PI * 0.56;
    beak.position.set(0, -0.02, 0.3);
    headGroup.add(head, beak);

    // Swept golden head crest plumes
    for (let c = -1; c <= 1; c++) {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.42, 5), goldFeather);
      crest.position.set(c * 0.07, 0.3, -0.14);
      crest.rotation.x = -0.68;
      crest.rotation.z = -c * 0.2;
      headGroup.add(crest);
    }
    addRealisticEyes(headGroup, {
      xSpacing: 0.125,
      y: 0.04,
      z: 0.18,
      radius: 0.052,
      irisHex: '#fef08a',
      browHex: '#7f1d1d',
      eyelidHex: primary,
      blinkCollector: blinkEyelids,
      glowing: true,
    });
    bodyGroup.add(headGroup);

    // Layered Feathered Wings
    const buildPhoenixWing = (side: -1 | 1): THREE.Group => {
      const wg = new THREE.Group();
      for (let f = 0; f < 5; f++) {
        const len = 1.28 - f * 0.14;
        const feather = new THREE.Mesh(
          new THREE.ConeGeometry(0.14, len, 5),
          f % 2 === 0 ? scarletFeather : goldFeather
        );
        feather.scale.set(1.0, 1.0, 0.25);
        feather.position.set(side * (0.45 + f * 0.16), 0.35 - f * 0.15, -0.04 - f * 0.03);
        feather.rotation.z = -side * (1.08 + f * 0.16);
        wg.add(feather);
      }
      wg.position.set(side * 0.26, 0.24, -0.04);
      return wg;
    };
    leftWing = buildPhoenixWing(-1);
    rightWing = buildPhoenixWing(1);
    bodyGroup.add(leftWing, rightWing);

    // Long Flowing Flame Tail Plumes
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, -0.32, -0.25);
    for (let t = -1; t <= 1; t++) {
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.15 - Math.abs(t) * 0.18, 6), t === 0 ? flameMat : goldFeather);
      plume.rotation.x = -2.25;
      plume.rotation.z = t * 0.26;
      plume.position.set(t * 0.18, -0.24, -0.42);
      tailGroup.add(plume);
      flameParts.push(plume);
    }
    bodyGroup.add(tailGroup);

    headHeight = 2.25;
    shadowRadius = 0.85;
  } else if (arch === 'penyihir_logika') {
    // =========================================================================
    // 10. PENYIHIR LOGIKA — Enigmatic Dark-Robed Sorcerer in Pointed Black Hat
    //     holding a Deep-Glowing Purple Crystal Staff
    // =========================================================================
    const darkRobe = mat({ color: '#0f172a', roughness: 0.86, metalness: 0.08 });
    const shadowVelvet = mat({ color: '#020617', roughness: 0.9, metalness: 0.06 });
    const purpleTrim = mat({ color: accent, emissive: accent, emissiveIntensity: 0.75, roughness: 0.3 });
    const crystalMat = physMat({
      color: '#f3e8ff',
      emissive: accent,
      emissiveIntensity: 2.0,
      roughness: 0.06,
      metalness: 0.2,
      clearcoat: 1.0,
    });

    const robeLower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.62, 1.05, 16), darkRobe);
    robeLower.position.y = 0.525;
    const robeUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.66, 14), darkRobe);
    robeUpper.position.y = 1.32;
    const trimStripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.48, 0.58), purpleTrim);
    trimStripe.position.set(0, 0.86, 0.06);
    const highCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.26, 0.34, 12, 1, true, Math.PI * 0.4, Math.PI * 1.2),
      shadowVelvet
    );
    highCollar.position.y = 1.72;
    bodyGroup.add(robeLower, robeUpper, trimStripe, highCollar);

    // Shadowed Face + Glowing Amethyst Eyes + Crooked Pointed Sorcerer Hat
    headGroup = new THREE.Group();
    headGroup.position.y = 1.9;
    const faceShadow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), shadowVelvet);
    headGroup.add(faceShadow);
    addRealisticEyes(headGroup, {
      xSpacing: 0.095,
      y: 0.02,
      z: 0.21,
      radius: 0.048,
      irisHex: '#c084fc',
      eyelidHex: '#020617',
      blinkCollector: blinkEyelids,
      glowing: true,
    });

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.64, 0.045, 22), shadowVelvet);
    brim.position.y = 0.2;
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.27, 0.07, 16), purpleTrim);
    hatBand.position.y = 0.24;
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.88, 12), shadowVelvet);
    hatCone.position.set(0, 0.66, -0.06);
    hatCone.rotation.x = -0.24;
    headGroup.add(brim, hatBand, hatCone);
    bodyGroup.add(headGroup);

    const leftArm = buildArticulatedArm(-1, darkRobe, shadowVelvet, mat({ color: '#94a3b8', roughness: 0.7 }), {
      elbowBend: -0.68,
    });
    leftArm.armGroup.position.set(-0.36, 1.54, 0);
    leftArm.armGroup.rotation.z = 0.22;
    bodyGroup.add(leftArm.armGroup);

    const rightArm = buildArticulatedArm(1, darkRobe, shadowVelvet, mat({ color: '#94a3b8', roughness: 0.7 }), {
      elbowBend: -0.9,
    });
    rightArm.armGroup.position.set(0.36, 1.54, 0);
    rightArm.armGroup.rotation.z = -0.15;
    bodyGroup.add(rightArm.armGroup);
    weaponGroup = rightArm.armGroup;

    const staff = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 2.05, 8), mat({ color: '#334155', metalness: 0.6, roughness: 0.35 }));
    pole.position.y = 0.3;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), crystalMat);
    crystal.position.y = 1.42;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 8, 20), purpleTrim);
    ring.position.y = 1.42;
    orbitParts.push(crystal, ring);
    staff.add(pole, crystal, ring);
    staff.rotation.x = Math.PI * 0.48;
    rightArm.handSocket.add(staff);

    // Floating dark-violet arcane sparks
    ambientOrbitGroup = new THREE.Group();
    ambientOrbitGroup.position.set(0.4, 1.65, 0.22);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), crystalMat);
      orb.position.set(Math.cos(a) * 0.38, Math.sin(a * 2) * 0.22, Math.sin(a) * 0.38);
      ambientOrbitGroup.add(orb);
    }
    bodyGroup.add(ambientOrbitGroup);

    headHeight = 2.68;
    shadowRadius = 1.02;
  } else {
    // =========================================================================
    // 11. RAJA MATEMATIKA — Authoritative Male Teacher in Official Batik PGRI
    //     (black-white-gray motif), black trousers, black kopiah (peci),
    //     holding a wooden pointer stick, with 3D digits 0–9 orbiting overhead!
    // =========================================================================
    baseScale = 1.15;
    const batikMat = mat({
      map: getBatikPgriTexture(),
      roughness: 0.78,
      metalness: 0.04,
    });
    const trousersMat = mat({ color: '#111827', roughness: 0.74, metalness: 0.06 });
    const shoeMat = physMat({ color: '#09090b', roughness: 0.22, metalness: 0.25, clearcoat: 0.45 });
    const kopiahMat = mat({ color: '#09090b', roughness: 0.92, metalness: 0.02 });
    const skinTeacher = mat({ color: '#d69e74', roughness: 0.64, metalness: 0.02 });
    const woodStickMat = physMat({ color: '#78350f', roughness: 0.44, metalness: 0.08, clearcoat: 0.25 });

    // Tailored Black Trousers & Polished Black Dress Shoes planted at y = 0
    const leftLeg = buildArticulatedLeg(trousersMat, shoeMat, undefined, 1.04);
    leftLeg.position.x = -0.16;
    const rightLeg = buildArticulatedLeg(trousersMat, shoeMat, undefined, 1.04);
    rightLeg.position.x = 0.16;
    bodyGroup.add(leftLeg, rightLeg);

    // Formal Batik PGRI Long-Sleeve Shirt Torso + Collar + Belt
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.72, 14), batikMat);
    torso.position.y = 1.22;
    torso.scale.set(1.06, 1, 0.76);
    bodyGroup.add(torso);

    // Shirt collar & crisp placket line
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.19, 0.12, 12), batikMat);
    collar.position.y = 1.56;
    const placket = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.62, 0.025),
      mat({ color: '#0f172a', roughness: 0.8 })
    );
    placket.position.set(0, 1.24, 0.228);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.278, 0.09, 14), shoeMat);
    belt.position.y = 0.86;
    const beltBuckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.075, 0.04),
      physMat({ color: '#cbd5e1', metalness: 0.9, roughness: 0.18 })
    );
    beltBuckle.position.set(0, 0.86, 0.27);
    bodyGroup.add(collar, placket, belt, beltBuckle);

    // Neck & Authoritative Mature Male Teacher Head + Neat Mustache + Glasses + Black Kopiah
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.108, 0.16, 10), skinTeacher);
    neck.position.y = 1.62;
    bodyGroup.add(neck);

    headGroup = buildSculptedHumanHead({
      skinMat: skinTeacher,
      irisHex: '#1e293b',
      browHex: '#111827',
      lipHex: '#7c2d12',
      eyelidHex: '#be845b',
      blinkCollector: blinkEyelids,
    });
    headGroup.position.y = 1.88;
    bodyGroup.add(headGroup);

    // Neat dignified mustache & side hair
    const mustache = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.028, 0.032),
      mat({ color: '#111827', roughness: 0.9 })
    );
    mustache.position.set(0, -0.078, 0.228);
    headGroup.add(mustache);

    // Subtle authoritative teacher glasses
    const frameMat = physMat({ color: '#cbd5e1', metalness: 0.88, roughness: 0.18 });
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.009, 8, 18), frameMat);
      rim.position.set(side * 0.092, 0.032, 0.258);
      headGroup.add(rim);
    }
    const glassBridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.01, 0.012), frameMat);
    glassBridge.position.set(0, 0.035, 0.26);
    headGroup.add(glassBridge);

    // Classic Black Velvet Indonesian Kopiah (Peci)
    const kopiah = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.258, 0.24, 18), kopiahMat);
    kopiah.scale.set(0.95, 1.0, 1.18);
    kopiah.position.set(0, 0.25, -0.01);
    const kopiahCrease = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.02, 0.44),
      mat({ color: '#1f2937', roughness: 0.85 })
    );
    kopiahCrease.position.set(0, 0.372, -0.01);
    headGroup.add(kopiah, kopiahCrease);

    // Left Arm in Batik PGRI Sleeve (authoritative pose resting near waist)
    const leftArm = buildArticulatedArm(-1, batikMat, batikMat, skinTeacher, { elbowBend: -0.78 });
    leftArm.armGroup.position.set(-0.37, 1.48, 0);
    leftArm.armGroup.rotation.z = 0.16;
    bodyGroup.add(leftArm.armGroup);

    // Right Arm in Batik PGRI Sleeve naturally gripping Wooden Pointer Stick
    const rightArm = buildArticulatedArm(1, batikMat, batikMat, skinTeacher, { elbowBend: -0.92 });
    rightArm.armGroup.position.set(0.37, 1.48, 0);
    rightArm.armGroup.rotation.z = -0.14;
    bodyGroup.add(rightArm.armGroup);
    weaponGroup = rightArm.armGroup;

    const pointerStick = new THREE.Group();
    const stickBody = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.032, 1.38, 10), woodStickMat);
    stickBody.position.y = 0.56;
    const stickFerrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.035, 0.09, 10),
      physMat({ color: '#fbbf24', metalness: 0.85, roughness: 0.2 })
    );
    stickFerrule.position.y = -0.12;
    pointerStick.add(stickBody, stickFerrule);
    pointerStick.rotation.x = Math.PI * 0.42;
    pointerStick.position.set(0, 0.02, 0.04);
    rightArm.handSocket.add(pointerStick);

    // Continuously Orbiting Halo of 3D Numerals 0 through 9 floating above his Kopiah!
    digitOrbitGroup = new THREE.Group();
    digitOrbitGroup.position.set(0, 2.52, 0);
    digitOrbitGroup.rotation.x = 0.18;

    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.016, 8, 40),
      mat({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 1.2, roughness: 0.2 })
    );
    haloRing.rotation.x = Math.PI / 2;
    digitOrbitGroup.add(haloRing);

    const rimMat = physMat({ color: '#f59e0b', metalness: 0.85, roughness: 0.2 });
    for (let d = 0; d <= 9; d++) {
      const ang = (d / 10) * Math.PI * 2;
      const dTex = getDigitMedallionTexture(String(d));
      const faceMat = mat({
        map: dTex,
        emissiveMap: dTex,
        emissive: new THREE.Color('#fde047'),
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.2,
      });
      // 3D beveled circular numeral disc (front & back readable from every angle!)
      const tile = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.145, 0.042, 16),
        [rimMat, faceMat, faceMat]
      );
      tile.rotation.x = Math.PI / 2;
      tile.rotation.z = -ang;
      tile.position.set(Math.cos(ang) * 0.76, Math.sin(ang * 2) * 0.05, Math.sin(ang) * 0.76);
      digitOrbitGroup.add(tile);
    }
    bodyGroup.add(digitOrbitGroup);

    headHeight = 2.95;
    shadowRadius = 0.92;
  }

  bodyGroup.scale.setScalar(baseScale);
  bodyGroup.position.y = baseY;
  enableShadows(bodyGroup);

  const contactShadow = createContactShadowMesh(shadowRadius, shadowRadius * 0.72);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    headGroup,
    weaponGroup,
    leftWing,
    rightWing,
    tailGroup,
    tongueObj,
    digitOrbitGroup,
    ambientOrbitGroup,
    blinkEyelids,
    flameParts,
    orbitParts,
    contactShadow,
    flashMaterials,
    baseEmissives,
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
    emissiveIntensity: 1.85,
    roughness: 0.1,
    metalness: 0.2,
  });
  const outerMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.35,
    transparent: true,
    opacity: 0.86,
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
    facingDir: 1 | -1;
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

  // Natural idle breathing & floating hover
  const breath = reducedMotion ? 0 : Math.sin(time * 2.8 + (facingDir > 0 ? 0 : 1.5));
  const floatBob = rig.isFloating && !reducedMotion ? Math.sin(time * 2.5) * 0.15 : 0;
  targetY += floatBob + breath * 0.022;

  if (pose === 'idle') {
    targetScaleY = rig.baseScale * (1 + breath * 0.018);
    targetScaleX = rig.baseScale * (1 - breath * 0.009);
    targetScaleZ = rig.baseScale * (1 - breath * 0.009);
  } else if (pose === 'attack') {
    const lungeArc = Math.sin(progress * Math.PI);
    targetX += facingDir * lungeArc * 1.45;
    targetZ += lungeZ * lungeArc;
    targetY += lungeArc * 0.22;
    targetRotZ = -facingDir * lungeArc * 0.22;
    targetScaleX = rig.baseScale * (1 + lungeArc * 0.06);
    targetScaleY = rig.baseScale * (1 - lungeArc * 0.04);
  } else if (pose === 'hit') {
    const decay = 1 - progress;
    const shake = reducedMotion ? 0 : Math.sin(time * 58) * 0.14 * decay;
    targetX += -facingDir * 0.48 * decay + shake;
    targetZ += -lungeZ * 0.22 * decay;
    targetRotZ = facingDir * 0.22 * decay;
    targetScaleX = rig.baseScale * (1 - 0.07 * decay);
    targetScaleY = rig.baseScale * (1 + 0.07 * decay);
  } else if (pose === 'victory') {
    const hop = reducedMotion ? 0 : Math.abs(Math.sin(time * 6.8)) * 0.52;
    targetY += hop;
    targetScaleY = rig.baseScale * (1 + (hop > 0.1 ? 0.05 : -0.03));
    targetRotZ = reducedMotion ? 0 : Math.sin(time * 6.8) * 0.07;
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

  // Contact shadow grounding
  const shadowScale =
    pose === 'defeat'
      ? Math.max(0.1, 1 - progress)
      : Math.max(0.55, 1 - Math.max(0, rig.bodyGroup.position.y - rig.baseY) * 0.45);
  rig.contactShadow.scale.set(shadowScale, shadowScale, 1);

  // Articulated weapon arm swing & victory salute
  if (rig.weaponGroup) {
    let targetWeaponX = reducedMotion ? 0 : Math.sin(time * 2.2) * 0.08;
    if (pose === 'attack') {
      targetWeaponX = -Math.sin(progress * Math.PI) * 1.38;
    } else if (pose === 'victory') {
      targetWeaponX = -0.92 + Math.sin(time * 8.5) * 0.22;
    }
    rig.weaponGroup.rotation.x = THREE.MathUtils.damp(rig.weaponGroup.rotation.x, targetWeaponX, 15, dt);
  }

  // Flowing cape / hair sway
  if (rig.capeGroup && !reducedMotion) {
    const sway = pose === 'attack' ? 0.34 : 0.1;
    rig.capeGroup.rotation.x = 0.08 + Math.sin(time * 3.2) * sway;
    rig.capeGroup.rotation.z = Math.cos(time * 2.1) * 0.05;
  }

  // Alive head turn & natural periodic eye blinking
  if (rig.headGroup && !reducedMotion) {
    rig.headGroup.rotation.y = Math.sin(time * 1.6) * 0.08;
    rig.headGroup.rotation.x = pose === 'hit' ? -0.22 : Math.sin(time * 2.5) * 0.04;
  }
  if (rig.blinkEyelids.length > 0 && !reducedMotion) {
    const blinkCycle = (time + (facingDir > 0 ? 0 : 1.7)) % 4.2;
    const isBlinking = blinkCycle > 4.04;
    const targetLidRot = isBlinking ? 0.85 : -0.35;
    for (let i = 0; i < rig.blinkEyelids.length; i++) {
      rig.blinkEyelids[i].rotation.x = THREE.MathUtils.damp(
        rig.blinkEyelids[i].rotation.x,
        targetLidRot,
        32,
        dt
      );
    }
  }

  // Dynamic forked cobra tongue flick
  if (rig.tongueObj && !reducedMotion) {
    const flick = Math.sin(time * 4.5);
    const extended = flick > 0.35 ? (flick - 0.35) / 0.65 : 0;
    rig.tongueObj.scale.set(1, 1, 0.15 + extended * 1.15);
    rig.tongueObj.rotation.y = Math.sin(time * 28) * 0.16 * extended;
  }

  // Realistic wing flapping (Dragon, Bat, Phoenix)
  if (rig.leftWing && rig.rightWing) {
    const flapSpeed = pose === 'attack' ? 14 : 6.0;
    const flapAmp = reducedMotion ? 0.06 : pose === 'attack' ? 0.56 : 0.36;
    const flap = Math.sin(time * flapSpeed) * flapAmp;
    rig.leftWing.rotation.y = flap;
    rig.rightWing.rotation.y = -flap;
  }

  // Tail sway
  if (rig.tailGroup && !reducedMotion) {
    rig.tailGroup.rotation.y = Math.sin(time * 3.4) * 0.24;
  }

  // Continuously orbiting 0-9 numerals above Raja Matematika
  if (rig.digitOrbitGroup && !reducedMotion) {
    rig.digitOrbitGroup.rotation.y += dt * 0.95;
  }

  // Swirling snow crystals / arcane magic particles
  if (rig.ambientOrbitGroup && !reducedMotion) {
    rig.ambientOrbitGroup.rotation.y += dt * 1.45;
  }

  if (rig.auraGroup && !reducedMotion) {
    rig.auraGroup.rotation.y += dt * 1.15;
  }

  for (let i = 0; i < rig.orbitParts.length; i++) {
    const part = rig.orbitParts[i];
    if (!reducedMotion) {
      part.rotation.y += dt * 2.1;
      part.rotation.x += dt * 1.05;
    }
  }

  // Dynamic flickering flames (Leopard tail, Lion mane, Phoenix tail)
  for (let i = 0; i < rig.flameParts.length; i++) {
    const fl = rig.flameParts[i];
    const flicker = reducedMotion ? 1 : 0.88 + Math.sin(time * 15 + i * 1.7) * 0.18;
    fl.scale.set(1, flicker, 1);
  }

  // Protective 3D Shield Dome
  if (rig.shieldDome) {
    rig.shieldDome.visible = shieldVisible;
    if (shieldVisible && !reducedMotion) {
      rig.shieldDome.rotation.y += dt * 0.9;
      const pulse = 1 + Math.sin(time * 5) * 0.03;
      rig.shieldDome.scale.set(pulse, pulse * 1.05, pulse);
    }
  }

  // Red impact hit flash on materials
  const flashStrength = THREE.MathUtils.clamp(hitFlash / 0.28, 0, 1);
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
 * Interactive standalone 3D Character viewer component (supports turntable drag rotation,
 * studio PBR lighting, and live accessory/color updates for PlayerSetupScreen & Editors).
 */
interface Character3DProps {
  hero?: HeroDef;
  equippedAccessory?: string | null;
  monster?: MonsterDef;
  pose?: BattlePose;
  accentColor?: string;
  interactiveRotate?: boolean;
  className?: string;
}

export const Character3D: React.FC<Character3DProps> = ({
  hero,
  equippedAccessory = null,
  monster,
  pose = 'idle',
  accentColor = '#38bdf8',
  interactiveRotate = false,
  className = 'w-full h-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const poseRef = useRef<BattlePose>(pose);
  poseRef.current = pose;

  const dragRef = useRef({
    dragging: false,
    lastX: 0,
    targetYaw: hero ? 0.25 : -0.25,
    curYaw: hero ? 0.25 : -0.25,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !detectWebGLSupport()) return;
    if (!hero && !monster) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const scene = new THREE.Scene();
    const width = Math.max(120, container.clientWidth);
    const height = Math.max(120, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 1.85, 5.2);
    camera.lookAt(0, 1.18, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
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
    dragRef.current.targetYaw = hero ? 0.25 : -0.25;
    dragRef.current.curYaw = dragRef.current.targetYaw;
    rig.root.rotation.y = dragRef.current.curYaw;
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

      if (!dragRef.current.dragging && interactiveRotate) {
        dragRef.current.targetYaw += dt * 0.28;
      }
      dragRef.current.curYaw = THREE.MathUtils.damp(
        dragRef.current.curYaw,
        dragRef.current.targetYaw,
        8,
        dt
      );
      rig.root.rotation.y = dragRef.current.curYaw;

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
  }, [hero, equippedAccessory, monster, accentColor, interactiveRotate]);

  return (
    <div
      ref={containerRef}
      className={`${className} ${interactiveRotate ? 'cursor-grab active:cursor-grabbing' : ''}`}
      onPointerDown={(e) => {
        if (!interactiveRotate) return;
        dragRef.current.dragging = true;
        dragRef.current.lastX = e.clientX;
      }}
      onPointerMove={(e) => {
        if (!interactiveRotate || !dragRef.current.dragging) return;
        const dx = e.clientX - dragRef.current.lastX;
        dragRef.current.lastX = e.clientX;
        dragRef.current.targetYaw += dx * 0.012;
      }}
      onPointerUp={() => {
        dragRef.current.dragging = false;
      }}
      onPointerLeave={() => {
        dragRef.current.dragging = false;
      }}
    />
  );
};
