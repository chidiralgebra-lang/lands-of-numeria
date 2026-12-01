import * as THREE from 'three';
import { disposeObject3D, registerSharedTexture } from './Character3D';

const cachedSkyTextures = new Map<BattleBiomeId, THREE.CanvasTexture>();
const cachedGroundTextures = new Map<BattleBiomeId, THREE.CanvasTexture>();
const cachedRuneTextures = new Map<string, THREE.CanvasTexture>();

export type BattleBiomeId = 'forest' | 'cavern' | 'peaks' | 'castle' | 'tower' | 'citadel';

export interface BattleEnvironmentHandle {
  biome: BattleBiomeId;
  root: THREE.Group;
  lightsGroup: THREE.Group;
  impactLight: THREE.PointLight;
  heroPadCenter: THREE.Vector3;
  monsterPadCenter: THREE.Vector3;
  update: (
    time: number,
    dt: number,
    options: { reducedMotion: boolean; quality: 'penuh' | 'hemat' }
  ) => void;
  dispose: () => void;
}

interface BiomeLightingSpec {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  ambientColor: number;
  ambientIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillColor: number;
  fillIntensity: number;
  rimColor: number;
  rimIntensity: number;
  stars: boolean;
}

const BIOME_SPECS: Record<BattleBiomeId, BiomeLightingSpec> = {
  forest: {
    skyTop: '#0b2d24',
    skyMid: '#1f5c43',
    skyHorizon: '#6ee7b7',
    fogColor: '#194534',
    fogDensity: 0.029,
    ambientColor: 0xdcfce7,
    ambientIntensity: 0.42,
    hemiSky: 0xbbf7d0,
    hemiGround: 0x143322,
    hemiIntensity: 0.85,
    keyColor: 0xfff0b8,
    keyIntensity: 2.15,
    keyPos: [5.5, 11.5, 6.0],
    fillColor: 0x6ee7b7,
    fillIntensity: 0.58,
    rimColor: 0xfde047,
    rimIntensity: 1.15,
    stars: false,
  },
  cavern: {
    skyTop: '#050714',
    skyMid: '#1a1438',
    skyHorizon: '#2e1d5e',
    fogColor: '#161233',
    fogDensity: 0.036,
    ambientColor: 0xc4b5fd,
    ambientIntensity: 0.36,
    hemiSky: 0x818cf8,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.72,
    keyColor: 0xd8b4fe,
    keyIntensity: 1.65,
    keyPos: [3.5, 10.0, 5.5],
    fillColor: 0x38bdf8,
    fillIntensity: 0.65,
    rimColor: 0x38bdf8,
    rimIntensity: 1.4,
    stars: false,
  },
  peaks: {
    skyTop: '#1d4ed8',
    skyMid: '#38bdf8',
    skyHorizon: '#e0f2fe',
    fogColor: '#b9dff8',
    fogDensity: 0.02,
    ambientColor: 0xe0f2fe,
    ambientIntensity: 0.52,
    hemiSky: 0xf0f9ff,
    hemiGround: 0x334155,
    hemiIntensity: 0.95,
    keyColor: 0xffffff,
    keyIntensity: 2.25,
    keyPos: [7.0, 12.0, 6.5],
    fillColor: 0x93c5fd,
    fillIntensity: 0.72,
    rimColor: 0x7dd3fc,
    rimIntensity: 1.15,
    stars: false,
  },
  castle: {
    skyTop: '#0b0f1f',
    skyMid: '#272343',
    skyHorizon: '#7c2d12',
    fogColor: '#1d192c',
    fogDensity: 0.028,
    ambientColor: 0xfde68a,
    ambientIntensity: 0.34,
    hemiSky: 0x94a3b8,
    hemiGround: 0x1c1917,
    hemiIntensity: 0.72,
    keyColor: 0xffd29d,
    keyIntensity: 1.9,
    keyPos: [4.8, 10.5, 6.2],
    fillColor: 0x6366f1,
    fillIntensity: 0.52,
    rimColor: 0xf59e0b,
    rimIntensity: 1.45,
    stars: true,
  },
  tower: {
    skyTop: '#020617',
    skyMid: '#0f172a',
    skyHorizon: '#0e4a6e',
    fogColor: '#0b223d',
    fogDensity: 0.024,
    ambientColor: 0xbae6fd,
    ambientIntensity: 0.38,
    hemiSky: 0x38bdf8,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.78,
    keyColor: 0xe0f2fe,
    keyIntensity: 1.85,
    keyPos: [4.5, 11.0, 6.0],
    fillColor: 0x818cf8,
    fillIntensity: 0.68,
    rimColor: 0x38bdf8,
    rimIntensity: 1.5,
    stars: true,
  },
  citadel: {
    skyTop: '#090414',
    skyMid: '#3b0764',
    skyHorizon: '#881337',
    fogColor: '#260a2e',
    fogDensity: 0.024,
    ambientColor: 0xfecdd3,
    ambientIntensity: 0.4,
    hemiSky: 0xfda4af,
    hemiGround: 0x1e1b4b,
    hemiIntensity: 0.8,
    keyColor: 0xfef08a,
    keyIntensity: 2.0,
    keyPos: [4.5, 11.5, 6.0],
    fillColor: 0xc084fc,
    fillIntensity: 0.68,
    rimColor: 0xf43f5e,
    rimIntensity: 1.55,
    stars: true,
  },
};

export function resolveBattleBiome(areaId?: string, bgImage?: string): BattleBiomeId {
  const id = (areaId || '').toLowerCase();
  const bg = (bgImage || '').toLowerCase();

  if (id.includes('hutan') || bg.includes('forest')) return 'forest';
  if (id.includes('gua') || bg.includes('cavern')) return 'cavern';
  if (id.includes('gunung') || bg.includes('peaks')) return 'peaks';
  if (id.includes('kastil') || bg.includes('castle')) return 'castle';
  if (id.includes('menara') || bg.includes('tower')) return 'tower';
  if (id.includes('dimensi') || bg.includes('title_backdrop') || bg.includes('citadel')) {
    return 'citadel';
  }
  return 'forest';
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createSkyDomeTexture(
  biome: BattleBiomeId,
  spec: BiomeLightingSpec
): THREE.CanvasTexture {
  const cached = cachedSkyTextures.get(biome);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, spec.skyTop);
    grad.addColorStop(0.46, spec.skyMid);
    grad.addColorStop(0.68, spec.skyHorizon);
    grad.addColorStop(1.0, spec.fogColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Soft horizon glow band
    const glow = ctx.createRadialGradient(256, 330, 12, 256, 330, 260);
    glow.addColorStop(0, 'rgba(255,255,255,0.22)');
    glow.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 512, 512);

    if (spec.stars) {
      const rand = seededRand(404);
      for (let i = 0; i < 180; i++) {
        const x = rand() * 512;
        const y = rand() * 270;
        const r = 0.6 + rand() * 1.6;
        ctx.fillStyle = `rgba(248, 250, 252, ${(0.35 + rand() * 0.65).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  cachedSkyTextures.set(biome, tex);
  return tex;
}

function createArenaGroundTexture(
  biome: BattleBiomeId,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const cached = cachedGroundTextures.get(biome);
  if (cached) {
    if (cached.anisotropy !== maxAnisotropy) {
      cached.anisotropy = maxAnisotropy;
    }
    return cached;
  }
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(biome.charCodeAt(0) * 97 + biome.length * 31);

  if (ctx) {
    if (biome === 'forest') {
      ctx.fillStyle = '#334e38';
      ctx.fillRect(0, 0, size, size);
      // Organic moss & soil patches
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle =
          rand() > 0.45
            ? `rgba(22, 101, 52, ${(0.22 + rand() * 0.35).toFixed(2)})`
            : `rgba(100, 116, 139, ${(0.25 + rand() * 0.3).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(rand() * size, rand() * size, 10 + rand() * 28, 0, Math.PI * 2);
        ctx.fill();
      }
      // Flagstone clearing tiles
      ctx.strokeStyle = 'rgba(20, 48, 30, 0.72)';
      ctx.lineWidth = 4;
      for (let y = 0; y < size; y += 64) {
        const offset = (y / 64) % 2 === 0 ? 0 : 32;
        for (let x = -32; x < size + 32; x += 64) {
          ctx.fillStyle = rand() > 0.35 ? 'rgba(100, 116, 108, 0.38)' : 'rgba(71, 85, 80, 0.42)';
          ctx.fillRect(x + offset + 3, y + 3, 58, 58);
          ctx.strokeRect(x + offset + 3, y + 3, 58, 58);
        }
      }
    } else if (biome === 'cavern') {
      ctx.fillStyle = '#1e1b33';
      ctx.fillRect(0, 0, size, size);
      // Basalt rock grain & glowing mineral seams
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle =
          rand() > 0.5
            ? `rgba(49, 46, 129, ${(0.22 + rand() * 0.25).toFixed(2)})`
            : `rgba(15, 23, 42, ${(0.35 + rand() * 0.35).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(rand() * size, rand() * size, 8 + rand() * 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.26)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        let px = rand() * size;
        let py = rand() * size;
        ctx.moveTo(px, py);
        for (let s = 0; s < 4; s++) {
          px += (rand() - 0.5) * 90;
          py += (rand() - 0.5) * 90;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    } else if (biome === 'peaks') {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, 0, size, size);
      // Stone tiles with frost & snow seams
      for (let y = 0; y < size; y += 64) {
        const offset = (y / 64) % 2 === 0 ? 0 : 32;
        for (let x = -32; x < size + 32; x += 64) {
          const shade = Math.floor(125 + rand() * 40);
          ctx.fillStyle = `rgb(${shade}, ${shade + 12}, ${shade + 26})`;
          ctx.fillRect(x + offset + 2, y + 2, 60, 60);
          ctx.strokeStyle = 'rgba(240, 249, 255, 0.72)';
          ctx.lineWidth = 3;
          ctx.strokeRect(x + offset + 2, y + 2, 60, 60);
        }
      }
      // Snow drifts
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = `rgba(241, 245, 249, ${(0.22 + rand() * 0.38).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(rand() * size, rand() * size, 12 + rand() * 34, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (biome === 'castle') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 64) {
        const offset = (y / 64) % 2 === 0 ? 0 : 32;
        for (let x = -32; x < size + 32; x += 64) {
          const v = Math.floor(54 + rand() * 26);
          ctx.fillStyle = `rgb(${v + 8}, ${v + 6}, ${v + 12})`;
          ctx.fillRect(x + offset + 2, y + 2, 60, 60);
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.lineWidth = 3.5;
          ctx.strokeRect(x + offset + 2, y + 2, 60, 60);
        }
      }
      // Warm torchlight stone wear & geometric border lines
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, size - 40, size - 40);
    } else {
      // tower / citadel: polished astral observatory marble + concentric math dial
      const isCitadel = biome === 'citadel';
      ctx.fillStyle = isCitadel ? '#1d102b' : '#0f172a';
      ctx.fillRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const ringColor = isCitadel ? 'rgba(251, 191, 36, 0.45)' : 'rgba(56, 189, 248, 0.45)';
      const subColor = isCitadel ? 'rgba(244, 63, 94, 0.28)' : 'rgba(129, 140, 248, 0.28)';

      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 3;
      [68, 128, 186, 236].forEach((r) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Radial astrolabe degree lines
      ctx.strokeStyle = subColor;
      ctx.lineWidth = 2;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 68, cy + Math.sin(ang) * 68);
        ctx.lineTo(cx + Math.cos(ang) * 236, cy + Math.sin(ang) * 236);
        ctx.stroke();
      }

      // Geometric inscribed octagon
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const px = cx + Math.cos(ang) * 186;
        const py = cy + Math.sin(ang) * 186;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  tex.anisotropy = maxAnisotropy;
  if (biome !== 'tower' && biome !== 'citadel') {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
  }
  cachedGroundTextures.set(biome, tex);
  return tex;
}

function createRuneTabletTexture(symbol: string, accentHex: string): THREE.CanvasTexture {
  const key = `${symbol}_${accentHex}`;
  const cached = cachedRuneTextures.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 64px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(symbol, 64, 66);
  }
  const tex = registerSharedTexture(new THREE.CanvasTexture(canvas));
  cachedRuneTextures.set(key, tex);
  return tex;
}

function addBattlePad(
  parent: THREE.Group,
  x: number,
  z: number,
  radius: number,
  stoneColor: string,
  trimColor: string,
  glowColor: string
): void {
  const padGroup = new THREE.Group();
  padGroup.position.set(x, 0, z);

  // Main carved pedestal top flush at y = 0
  const baseMat = new THREE.MeshStandardMaterial({
    color: stoneColor,
    roughness: 0.82,
    metalness: 0.12,
  });
  const topSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.12, 0.22, 16),
    baseMat
  );
  topSlab.position.y = -0.11;
  topSlab.receiveShadow = true;
  topSlab.castShadow = true;
  padGroup.add(topSlab);

  // Beveled outer stone collar
  const collarMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.52,
    metalness: 0.35,
  });
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.96, 0.055, 8, 28),
    collarMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = -0.02;
  collar.receiveShadow = true;
  padGroup.add(collar);

  // Glowing arcane/battle glyph ring flush on top (polygonOffset avoids Z-fighting)
  const ringMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.72, radius * 0.84, 32),
    ringMat
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  padGroup.add(ring);

  parent.add(padGroup);
}

/**
 * Composite 6-part stylized ancient forest tree (gnarled trunk + splayed roots + tiered canopies)
 */
function createAncientTree(scale: number, seed: number): THREE.Group {
  const rand = seededRand(seed);
  const group = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#4a3222',
    roughness: 0.92,
    metalness: 0.02,
  });
  const leafDark = new THREE.MeshStandardMaterial({
    color: '#14532d',
    roughness: 0.78,
    metalness: 0.04,
  });
  const leafBright = new THREE.MeshStandardMaterial({
    color: rand() > 0.5 ? '#15803d' : '#166534',
    roughness: 0.72,
    metalness: 0.05,
  });

  // Primary gnarled trunk
  const trunkH = 3.2 + rand() * 1.4;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.48, trunkH, 7),
    barkMat
  );
  trunk.position.y = trunkH / 2 - 0.1;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // 3 Splayed roots anchored into ground
  for (let r = 0; r < 3; r++) {
    const ang = (r / 3) * Math.PI * 2 + rand() * 0.5;
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 6), barkMat);
    root.position.set(Math.cos(ang) * 0.42, 0.22, Math.sin(ang) * 0.42);
    root.rotation.z = -Math.cos(ang) * 0.72;
    root.rotation.x = Math.sin(ang) * 0.72;
    root.castShadow = true;
    group.add(root);
  }

  // Tiered low-poly leaf canopy group (animated by breeze)
  const canopy = new THREE.Group();
  canopy.name = 'canopy';
  canopy.position.y = trunkH - 0.15;

  const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), leafDark);
  crown1.scale.set(1.18, 0.72, 1.12);
  crown1.castShadow = true;
  canopy.add(crown1);

  const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.18, 0), leafBright);
  crown2.position.set(0.55, 0.62, 0.25);
  crown2.scale.set(1.05, 0.78, 1.0);
  crown2.castShadow = true;
  canopy.add(crown2);

  const crown3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), leafBright);
  crown3.position.set(-0.62, 0.45, -0.3);
  crown3.scale.set(1.0, 0.75, 1.0);
  canopy.add(crown3);

  group.add(canopy);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Composite multi-shard glowing crystal cluster for Cavern biome
 */
function createCrystalCluster(
  primaryHex: string,
  emissiveHex: string,
  scale: number,
  seed: number,
  emissiveTracker: THREE.MeshStandardMaterial[]
): THREE.Group {
  const rand = seededRand(seed);
  const group = new THREE.Group();

  const crystalMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: emissiveHex,
    emissiveIntensity: 0.95,
    roughness: 0.16,
    metalness: 0.28,
  });
  emissiveTracker.push(crystalMat);

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.9,
    metalness: 0.08,
  });

  // Base rock collar
  const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), rockMat);
  baseRock.scale.set(1.25, 0.45, 1.15);
  baseRock.position.y = 0.12;
  baseRock.receiveShadow = true;
  group.add(baseRock);

  const shardCount = 4;
  for (let i = 0; i < shardCount; i++) {
    const h = i === 0 ? 2.1 + rand() * 0.7 : 0.9 + rand() * 1.1;
    const rad = i === 0 ? 0.28 : 0.16 + rand() * 0.1;
    const shardGroup = new THREE.Group();

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.78, rad, h * 0.78, 6), crystalMat);
    shaft.position.y = (h * 0.78) / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.78, h * 0.28, 6), crystalMat);
    tip.position.y = h * 0.78 + (h * 0.28) / 2;
    shardGroup.add(shaft, tip);

    if (i > 0) {
      const ang = (i / (shardCount - 1)) * Math.PI * 2 + rand() * 0.6;
      shardGroup.position.set(Math.cos(ang) * 0.34, 0, Math.sin(ang) * 0.34);
      shardGroup.rotation.z = -Math.cos(ang) * (0.28 + rand() * 0.22);
      shardGroup.rotation.x = Math.sin(ang) * (0.28 + rand() * 0.22);
    }
    group.add(shardGroup);
  }

  group.scale.setScalar(scale);
  return group;
}

/**
 * Composite Gothic Fortress Pillar + optional brazier for Castle biome
 */
function createGothicPillar(height: number, withBanner = false): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.84,
    metalness: 0.1,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.65,
    metalness: 0.2,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 1.15), trimMat);
  plinth.position.y = 0.225;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, height, 8), stoneMat);
  shaft.position.y = 0.45 + height / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;

  const capital = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.38, 1.18), trimMat);
  capital.position.y = 0.45 + height + 0.19;
  capital.castShadow = true;

  group.add(plinth, shaft, capital);

  if (withBanner) {
    const bannerMat = new THREE.MeshStandardMaterial({
      color: '#991b1b',
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const goldRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.92, 8),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.8, roughness: 0.22 })
    );
    goldRod.rotation.z = Math.PI / 2;
    goldRod.position.set(0, 0.45 + height * 0.72, 0.46);

    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.85), bannerMat);
    cloth.name = 'banner';
    cloth.position.set(0, 0.45 + height * 0.72 - 0.95, 0.47);
    group.add(goldRod, cloth);
  }

  return group;
}

/**
 * Composite Forged-Iron Brazier with animated layered 3D flames
 */
function createFireBrazier(flameCollector: THREE.Object3D[]): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.42,
    metalness: 0.78,
  });

  // Base pedestal + 3 legs
  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.16, 8), ironMat);
  baseRing.position.y = 0.08;
  baseRing.castShadow = true;
  group.add(baseRing);

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.95, 8), ironMat);
  stand.position.y = 0.55;
  stand.castShadow = true;
  group.add(stand);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.26, 0.34, 10), ironMat);
  bowl.position.y = 1.12;
  bowl.castShadow = true;
  group.add(bowl);

  const ember = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 8),
    new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 1.8,
      roughness: 0.4,
    })
  );
  ember.scale.set(1, 0.42, 1);
  ember.position.y = 1.24;
  group.add(ember);

  const outerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.95, 7),
    new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.85,
    })
  );
  outerFlame.position.y = 1.65;
  group.add(outerFlame);
  flameCollector.push(outerFlame);

  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.62, 7),
    new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.95,
    })
  );
  innerFlame.position.y = 1.54;
  group.add(innerFlame);
  flameCollector.push(innerFlame);

  return group;
}

/**
 * Composite multi-puff 3D cloud for Peaks biome
 */
function createCloudBank(scale: number, seed: number): THREE.Group {
  const rand = seededRand(seed);
  const group = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    emissive: '#bae6fd',
    emissiveIntensity: 0.16,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.88,
  });

  const puffs = [
    { x: 0, y: 0.15, z: 0, r: 1.15 },
    { x: -1.1, y: -0.05, z: 0.15, r: 0.85 },
    { x: 1.15, y: -0.02, z: -0.1, r: 0.9 },
    { x: 0.35, y: 0.32, z: -0.35, r: 0.78 },
    { x: -0.45, y: 0.25, z: 0.32, r: 0.72 },
  ];
  for (const p of puffs) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(p.r, 1), cloudMat);
    mesh.position.set(p.x, p.y, p.z);
    mesh.scale.set(1.25 + rand() * 0.2, 0.52 + rand() * 0.12, 0.95);
    group.add(mesh);
  }
  group.scale.setScalar(scale);
  return group;
}

export function buildBattleEnvironment3D(
  scene: THREE.Scene,
  biome: BattleBiomeId,
  options: {
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    heroBaseX: number;
    heroBaseZ: number;
    monsterBaseX: number;
    monsterBaseZ: number;
  }
): BattleEnvironmentHandle {
  const {
    isSoftwareGl,
    maxAnisotropy,
    heroBaseX,
    heroBaseZ,
    monsterBaseX,
    monsterBaseZ,
  } = options;
  const spec = BIOME_SPECS[biome];
  const root = new THREE.Group();
  const lightsGroup = new THREE.Group();
  scene.add(root);
  scene.add(lightsGroup);

  // Scene Fog & Background
  scene.background = new THREE.Color(spec.fogColor);
  scene.fog = new THREE.FogExp2(spec.fogColor, spec.fogDensity);

  // Sky Dome (BackSide sphere with vertical horizon gradient, unaffected by fog)
  const skyTex = createSkyDomeTexture(biome, spec);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(52, 24, 16),
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  root.add(skyDome);

  // Synchronized Region Lighting Rig (shared by terrain, props, Hero & Monster!)
  const ambient = new THREE.AmbientLight(spec.ambientColor, spec.ambientIntensity);
  lightsGroup.add(ambient);

  const hemi = new THREE.HemisphereLight(spec.hemiSky, spec.hemiGround, spec.hemiIntensity);
  hemi.position.set(0, 16, 0);
  lightsGroup.add(hemi);

  const keyLight = new THREE.DirectionalLight(spec.keyColor, spec.keyIntensity);
  keyLight.position.set(...spec.keyPos);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 34;
  keyLight.shadow.camera.left = -9;
  keyLight.shadow.camera.right = 9;
  keyLight.shadow.camera.top = 8;
  keyLight.shadow.camera.bottom = -5;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.022;
  keyLight.shadow.radius = 2.8;
  lightsGroup.add(keyLight);

  const fillLight = new THREE.DirectionalLight(spec.fillColor, spec.fillIntensity);
  fillLight.position.set(-7.5, 5.2, 5.0);
  lightsGroup.add(fillLight);

  const rimLight = new THREE.DirectionalLight(spec.rimColor, spec.rimIntensity);
  rimLight.position.set(0, 5.5, -8.5);
  lightsGroup.add(rimLight);

  // Dedicated dynamic impact flash light (flares on 3D hits)
  const impactLight = new THREE.PointLight(0xffffff, 0, 11, 2);
  impactLight.position.set(0, 2, 0);
  lightsGroup.add(impactLight);

  // Tracked animated biome elements
  const swayCanopies: Array<{ obj: THREE.Object3D; phase: number }> = [];
  const pulsingCrystalMats: THREE.MeshStandardMaterial[] = [];
  const flameObjects: THREE.Object3D[] = [];
  const flickerLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];
  const driftingClouds: Array<{ obj: THREE.Object3D; speed: number; minX: number; maxX: number }> = [];
  const rotatingRings: Array<{ obj: THREE.Object3D; speedX: number; speedY: number; speedZ: number }> = [];
  const floatingRunes: Array<{ obj: THREE.Object3D; baseY: number; phase: number }> = [];
  const wavingBanners: Array<{ obj: THREE.Object3D; phase: number }> = [];

  // Shared Ground Material & Stage Base
  const groundTex = createArenaGroundTexture(biome, maxAnisotropy);
  const heroPadCenter = new THREE.Vector3(heroBaseX, 0, heroBaseZ);
  const monsterPadCenter = new THREE.Vector3(monsterBaseX, 0, monsterBaseZ);

  // =========================================================================
  // BUILD BIOME-SPECIFIC 3D TERRAIN, PLATFORMS & PERIMETER PROPS
  // =========================================================================
  if (biome === 'forest') {
    // Extended mossy forest ground to horizon
    const outerGround = new THREE.Mesh(
      new THREE.CircleGeometry(46, 36),
      new THREE.MeshStandardMaterial({
        color: '#1b3b28',
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.14;
    outerGround.receiveShadow = true;
    root.add(outerGround);

    // Mossy stone battle clearing slab (top at y = -0.02)
    const clearing = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 7.6, 0.24, 24),
      new THREE.MeshStandardMaterial({
        map: groundTex,
        roughness: 0.88,
        metalness: 0.04,
      })
    );
    clearing.position.set(0, -0.14, -0.2);
    clearing.receiveShadow = true;
    root.add(clearing);

    // Twin Hero & Monster mossy battle pads flush at y = 0
    addBattlePad(root, heroBaseX, heroBaseZ, 1.55, '#526058', '#22c55e', '#34d399');
    addBattlePad(root, monsterBaseX, monsterBaseZ, 1.75, '#475550', '#16a34a', '#fbbf24');

    // Ancient fantasy trees framing perimeter naturally
    const treePlacements = [
      { x: -7.8, z: -2.5, s: 1.15 },
      { x: -6.2, z: -6.2, s: 1.35 },
      { x: -2.8, z: -7.8, s: 1.25 },
      { x: 1.4, z: -8.2, s: 1.38 },
      { x: 5.8, z: -6.4, s: 1.28 },
      { x: 8.2, z: -2.8, s: 1.15 },
      { x: -9.5, z: 1.2, s: 1.05 },
      { x: 9.8, z: 1.0, s: 1.1 },
      { x: -11.0, z: -8.5, s: 1.55 },
      { x: 11.2, z: -9.0, s: 1.5 },
    ];
    treePlacements.forEach((tp, idx) => {
      const tree = createAncientTree(tp.s, 100 + idx * 17);
      tree.position.set(tp.x, -0.12, tp.z);
      tree.rotation.y = idx * 1.1;
      root.add(tree);
      const canopy = tree.getObjectByName('canopy');
      if (canopy) swayCanopies.push({ obj: canopy, phase: idx * 0.8 });
    });

    // Mossy perimeter boulders & instanced fern tufts
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.9,
      metalness: 0.05,
    });
    const rockPositions = [
      [-5.2, -3.4, 0.85],
      [5.4, -3.6, 0.95],
      [-0.4, -5.8, 1.1],
      [-6.8, 0.6, 0.72],
      [6.9, 0.3, 0.82],
    ];
    rockPositions.forEach(([rx, rz, rs], i) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      rock.position.set(rx, rs * 0.32 - 0.1, rz);
      rock.scale.set(1.3, 0.72, 1.0);
      rock.rotation.set(0.2, i * 1.3, 0.1);
      rock.castShadow = true;
      rock.receiveShadow = true;
      root.add(rock);
    });

    // Instanced ferns/grass tufts around clearing edge
    const tuftGeo = new THREE.ConeGeometry(0.18, 0.55, 5);
    const tuftMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.82,
      metalness: 0.02,
    });
    const tuftCount = 34;
    const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const rand = seededRand(777);
    for (let i = 0; i < tuftCount; i++) {
      const ang = (i / tuftCount) * Math.PI * 2;
      const rad = 5.4 + rand() * 3.8;
      dummy.position.set(Math.cos(ang) * rad, 0.12, Math.sin(ang) * rad - 0.4);
      dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI, (rand() - 0.5) * 0.35);
      dummy.scale.setScalar(0.75 + rand() * 0.65);
      dummy.updateMatrix();
      tuftMesh.setMatrixAt(i, dummy.matrix);
      color.set(rand() > 0.4 ? '#22c55e' : '#15803d').offsetHSL(0, 0, (rand() - 0.5) * 0.08);
      tuftMesh.setColorAt(i, color);
    }
    tuftMesh.instanceMatrix.needsUpdate = true;
    if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
    tuftMesh.computeBoundingSphere();
    root.add(tuftMesh);

    // Dappled warm golden sunbeam shafts slanting through the canopy
    const shaftMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.075,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    [-3.2, 0.8, 4.2].forEach((sx, idx) => {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.1, 13, 12, 1, true), shaftMat);
      shaft.position.set(sx, 5.2, -2.5 - idx * 0.8);
      shaft.rotation.z = -0.34;
      root.add(shaft);
    });
  } else if (biome === 'cavern') {
    // Subterranean basalt cavern floor
    const outerFloor = new THREE.Mesh(
      new THREE.CircleGeometry(42, 32),
      new THREE.MeshStandardMaterial({
        color: '#111024',
        roughness: 0.92,
        metalness: 0.1,
      })
    );
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.14;
    outerFloor.receiveShadow = true;
    root.add(outerFloor);

    // Raised carved cavern slate platform
    const stageDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(6.6, 7.5, 0.28, 12),
      new THREE.MeshStandardMaterial({
        map: groundTex,
        roughness: 0.78,
        metalness: 0.16,
      })
    );
    stageDeck.position.set(0, -0.16, -0.2);
    stageDeck.receiveShadow = true;
    root.add(stageDeck);

    addBattlePad(root, heroBaseX, heroBaseZ, 1.55, '#272448', '#818cf8', '#38bdf8');
    addBattlePad(root, monsterBaseX, monsterBaseZ, 1.75, '#2a1f45', '#a855f7', '#e879f9');

    // Glowing Crystal Clusters + Real-time Colored Point Lights
    const crystalSpots: Array<[number, number, number, string, string]> = [
      [-5.6, -2.4, 1.05, '#38bdf8', '#0284c7'],
      [-4.2, -5.4, 1.35, '#a855f7', '#7e22ce'],
      [0.4, -6.5, 1.45, '#38bdf8', '#0ea5e9'],
      [4.8, -5.2, 1.3, '#e879f9', '#a21caf'],
      [6.2, -2.1, 1.08, '#a855f7', '#7e22ce'],
      [-7.2, 1.2, 0.95, '#6366f1', '#4338ca'],
      [7.4, 1.0, 0.95, '#38bdf8', '#0284c7'],
    ];
    crystalSpots.forEach(([cx, cz, cs, c1, c2], idx) => {
      const cluster = createCrystalCluster(c1, c2, cs, 220 + idx * 13, pulsingCrystalMats);
      cluster.position.set(cx, -0.12, cz);
      cluster.rotation.y = idx * 0.9;
      root.add(cluster);
    });

    const leftCrystalLight = new THREE.PointLight(0x38bdf8, 4.8, 14, 1.7);
    leftCrystalLight.position.set(-5.2, 1.8, -2.0);
    lightsGroup.add(leftCrystalLight);
    flickerLights.push({ light: leftCrystalLight, baseIntensity: 4.8, phase: 0.5 });

    const rightCrystalLight = new THREE.PointLight(0xc084fc, 5.2, 14, 1.7);
    rightCrystalLight.position.set(5.2, 2.0, -2.4);
    lightsGroup.add(rightCrystalLight);
    flickerLights.push({ light: rightCrystalLight, baseIntensity: 5.2, phase: 2.3 });

    // Stalagmites & overhead cavern arch stalactites
    const stalMat = new THREE.MeshStandardMaterial({
      color: '#1e1b38',
      roughness: 0.9,
      metalness: 0.1,
    });
    const rand = seededRand(303);
    for (let i = 0; i < 16; i++) {
      const ang = -Math.PI * 0.95 + (i / 15) * Math.PI * 0.9;
      const dist = 7.4 + rand() * 4.5;
      const h = 2.0 + rand() * 3.8;
      const stal = new THREE.Mesh(new THREE.ConeGeometry(0.55 + rand() * 0.5, h, 6), stalMat);
      stal.position.set(Math.cos(ang) * dist, h / 2 - 0.16, Math.sin(ang) * dist);
      stal.castShadow = true;
      root.add(stal);
    }
    // Overhead cavern vault ridge in distance
    for (let i = 0; i < 9; i++) {
      const sx = -8.5 + i * 2.15;
      const h = 1.6 + rand() * 2.4;
      const stalactite = new THREE.Mesh(new THREE.ConeGeometry(0.45 + rand() * 0.35, h, 6), stalMat);
      stalactite.position.set(sx, 7.2 - h / 2, -7.8 - rand() * 2.5);
      stalactite.rotation.x = Math.PI;
      root.add(stalactite);
    }
  } else if (biome === 'peaks') {
    // High-altitude cliff stone terrace jutting above chasm
    const cliffBodyMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.88,
      metalness: 0.08,
    });
    const terraceTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 5.4, 2.6, 12),
      [
        cliffBodyMat,
        new THREE.MeshStandardMaterial({
          map: groundTex,
          roughness: 0.78,
          metalness: 0.06,
        }),
        cliffBodyMat,
      ]
    );
    terraceTop.position.set(0, -1.32, -0.2);
    terraceTop.receiveShadow = true;
    root.add(terraceTop);

    // Sub-cliff jagged rock spire descending into clouds
    const cliffUnder = new THREE.Mesh(new THREE.ConeGeometry(5.6, 9.5, 9), cliffBodyMat);
    cliffUnder.rotation.x = Math.PI;
    cliffUnder.position.set(0, -7.2, -0.2);
    root.add(cliffUnder);

    addBattlePad(root, heroBaseX, heroBaseZ, 1.55, '#cbd5e1', '#38bdf8', '#38bdf8');
    addBattlePad(root, monsterBaseX, monsterBaseZ, 1.75, '#94a3b8', '#6366f1', '#818cf8');

    // Broken alpine ruin pillars & snow-capped stone markers around terrace edge
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.62,
      metalness: 0.05,
    });
    const ruinSpots = [
      { x: -5.4, z: -2.6, h: 2.8 },
      { x: -3.2, z: -5.2, h: 1.9 },
      { x: 0.2, z: -5.8, h: 3.3 },
      { x: 3.8, z: -5.0, h: 2.2 },
      { x: 5.6, z: -2.4, h: 2.7 },
    ];
    ruinSpots.forEach((rp, idx) => {
      const pGroup = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 0.95), cliffBodyMat);
      base.position.y = 0.175;
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.68, rp.h, 0.68), cliffBodyMat);
      col.position.y = 0.35 + rp.h / 2;
      col.castShadow = true;
      col.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), snowCapMat);
      cap.scale.set(1.15, 0.42, 1.15);
      cap.position.y = 0.35 + rp.h + 0.08;
      pGroup.add(base, col, cap);
      pGroup.position.set(rp.x, -0.02, rp.z);
      pGroup.rotation.y = idx * 0.45;
      root.add(pGroup);
    });

    // Distant jagged snow-capped alpine mountain range
    const mtnRockMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.9,
      metalness: 0.04,
    });
    const mountainDefs = [
      { x: -18, z: -22, r: 9.5, h: 19 },
      { x: -8, z: -25, r: 10.5, h: 22 },
      { x: 4, z: -27, r: 11.5, h: 24 },
      { x: 16, z: -23, r: 9.5, h: 20 },
      { x: -24, z: -15, r: 7.5, h: 15 },
      { x: 24, z: -16, r: 8.0, h: 16 },
    ];
    mountainDefs.forEach((m) => {
      const mGroup = new THREE.Group();
      const peak = new THREE.Mesh(new THREE.ConeGeometry(m.r, m.h, 6), mtnRockMat);
      peak.position.y = m.h / 2;
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(m.r * 0.42, m.h * 0.42, 6), snowCapMat);
      snowCap.position.y = m.h * 0.79;
      mGroup.add(peak, snowCap);
      mGroup.position.set(m.x, -11.5, m.z);
      root.add(mGroup);
    });

    // Drifting 3D cloud layers below and behind the terrace
    const cloudDefs = [
      { x: -11, y: -2.6, z: -9.5, s: 1.6, spd: 0.35 },
      { x: -2, y: -3.2, z: -12.0, s: 2.1, spd: 0.25 },
      { x: 8, y: -2.4, z: -10.5, s: 1.75, spd: 0.32 },
      { x: -15, y: 1.8, z: -16.5, s: 2.2, spd: 0.22 },
      { x: 5, y: 2.8, z: -18.5, s: 2.4, spd: 0.18 },
      { x: 16, y: -1.8, z: -13.0, s: 1.85, spd: 0.28 },
    ];
    cloudDefs.forEach((cd, idx) => {
      const cloud = createCloudBank(cd.s, 500 + idx * 19);
      cloud.position.set(cd.x, cd.y, cd.z);
      root.add(cloud);
      driftingClouds.push({ obj: cloud, speed: cd.spd, minX: -24, maxX: 24 });
    });
  } else if (biome === 'castle') {
    // Grand fortress stone courtyard floor
    const courtyard = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 48),
      new THREE.MeshStandardMaterial({
        map: groundTex,
        roughness: 0.84,
        metalness: 0.1,
      })
    );
    courtyard.rotation.x = -Math.PI / 2;
    courtyard.position.y = -0.04;
    courtyard.receiveShadow = true;
    root.add(courtyard);

    addBattlePad(root, heroBaseX, heroBaseZ, 1.55, '#475569', '#f59e0b', '#fbbf24');
    addBattlePad(root, monsterBaseX, monsterBaseZ, 1.75, '#334155', '#dc2626', '#f97316');

    // Gothic colonnade pillars + waving crimson banners
    const pillarSpots = [
      { x: -6.2, z: -2.8, h: 4.8, banner: true },
      { x: -4.2, z: -6.4, h: 5.4, banner: true },
      { x: 0.0, z: -7.2, h: 5.8, banner: false },
      { x: 4.2, z: -6.4, h: 5.4, banner: true },
      { x: 6.2, z: -2.8, h: 4.8, banner: true },
    ];
    pillarSpots.forEach((ps, idx) => {
      const pillar = createGothicPillar(ps.h, ps.banner);
      pillar.position.set(ps.x, -0.04, ps.z);
      root.add(pillar);
      const banner = pillar.getObjectByName('banner');
      if (banner) wavingBanners.push({ obj: banner, phase: idx * 1.1 });
    });

    // Rear castle battlements & towers silhouette
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.9,
      metalness: 0.08,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 5.2, 1.4), wallMat);
    backWall.position.set(0, 2.5, -10.2);
    backWall.receiveShadow = true;
    root.add(backWall);

    // Crenellations along top of fortress wall
    for (let x = -12; x <= 12; x += 2.0) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 1.5), wallMat);
      merlon.position.set(x, 5.55, -10.2);
      root.add(merlon);
    }

    // Flanking fortress watchtowers
    [-11.5, 11.5].forEach((tx) => {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 11.5, 10), wallMat);
      tower.position.set(tx, 5.6, -10.5);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.6, 3.6, 10),
        new THREE.MeshStandardMaterial({ color: '#312e81', roughness: 0.72, metalness: 0.2 })
      );
      roof.position.set(tx, 13.0, -10.5);
      root.add(tower, roof);
    });

    // 4 Forged-iron fire braziers + 2 flickering warm PointLights
    const brazierSpots: Array<[number, number]> = [
      [-4.4, -2.0],
      [4.4, -2.0],
      [-2.2, -5.6],
      [2.2, -5.6],
    ];
    brazierSpots.forEach(([bx, bz]) => {
      const brazier = createFireBrazier(flameObjects);
      brazier.position.set(bx, -0.04, bz);
      root.add(brazier);
    });

    const leftTorch = new THREE.PointLight(0xff9233, 6.2, 14, 1.7);
    leftTorch.position.set(-4.4, 2.1, -1.8);
    lightsGroup.add(leftTorch);
    flickerLights.push({ light: leftTorch, baseIntensity: 6.2, phase: 0.3 });

    const rightTorch = new THREE.PointLight(0xff9233, 6.2, 14, 1.7);
    rightTorch.position.set(4.4, 2.1, -1.8);
    lightsGroup.add(rightTorch);
    flickerLights.push({ light: rightTorch, baseIntensity: 6.2, phase: 2.1 });
  } else {
    // 'tower' (Menara Logika) & 'citadel' (Dimensi Tantangan)
    const isCitadel = biome === 'citadel';
    const primaryGlow = isCitadel ? '#fbbf24' : '#38bdf8';
    const secondaryGlow = isCitadel ? '#f43f5e' : '#a78bfa';

    // Elevated circular astral observatory marble-obsidian platform
    const rimMetalMat = new THREE.MeshStandardMaterial({
      color: isCitadel ? '#d97706' : '#0284c7',
      roughness: 0.25,
      metalness: 0.82,
    });
    const deckMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.38,
      metalness: 0.28,
    });
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 6.4, 0.52, 32),
      [rimMetalMat, deckMat, rimMetalMat]
    );
    deck.position.set(0, -0.28, -0.2);
    deck.receiveShadow = true;
    root.add(deck);

    // Outer metallic observatory halo ring
    const deckHalo = new THREE.Mesh(new THREE.TorusGeometry(7.35, 0.12, 10, 48), rimMetalMat);
    deckHalo.rotation.x = Math.PI / 2;
    deckHalo.position.set(0, -0.04, -0.2);
    root.add(deckHalo);

    addBattlePad(
      root,
      heroBaseX,
      heroBaseZ,
      1.55,
      isCitadel ? '#2a163b' : '#172554',
      primaryGlow,
      primaryGlow
    );
    addBattlePad(
      root,
      monsterBaseX,
      monsterBaseZ,
      1.75,
      isCitadel ? '#3b1024' : '#1e1b4b',
      secondaryGlow,
      secondaryGlow
    );

    // 8 Arcane Observatory Obelisk Spires around the deck perimeter
    const spireMat = new THREE.MeshStandardMaterial({
      color: isCitadel ? '#1f102e' : '#0f172a',
      roughness: 0.35,
      metalness: 0.6,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: primaryGlow,
      emissive: primaryGlow,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.3,
    });
    pulsingCrystalMats.push(tipMat);

    for (let i = 0; i < 8; i++) {
      const ang = -Math.PI * 0.92 + (i / 7) * Math.PI * 0.84;
      const sx = Math.cos(ang) * 7.25;
      const sz = Math.sin(ang) * 7.25 - 0.2;
      const spireGroup = new THREE.Group();

      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 3.1, 6), spireMat);
      col.position.y = 1.55;
      col.castShadow = true;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), tipMat);
      crystal.position.y = 3.55;
      spireGroup.add(col, crystal);
      spireGroup.position.set(sx, -0.04, sz);
      root.add(spireGroup);
    }

    // 3 Giant Rotating Glowing Astral Energy Rings behind the arena
    const ringMatA = new THREE.MeshStandardMaterial({
      color: primaryGlow,
      emissive: primaryGlow,
      emissiveIntensity: 1.3,
      roughness: 0.2,
      metalness: 0.75,
    });
    const ringMatB = new THREE.MeshStandardMaterial({
      color: secondaryGlow,
      emissive: secondaryGlow,
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.75,
    });

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.085, 10, 64), ringMatA);
    ring1.position.set(0, 3.6, -7.8);
    ring1.rotation.set(0.32, 0.15, 0);
    root.add(ring1);
    rotatingRings.push({ obj: ring1, speedX: 0.12, speedY: 0.28, speedZ: 0.18 });

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.07, 10, 56), ringMatB);
    ring2.position.set(0, 3.6, -7.8);
    ring2.rotation.set(-0.52, 0.4, 0.2);
    root.add(ring2);
    rotatingRings.push({ obj: ring2, speedX: -0.22, speedY: -0.18, speedZ: 0.26 });

    const ring3 = new THREE.Mesh(new THREE.TorusGeometry(8.4, 0.055, 8, 64), ringMatA);
    ring3.position.set(0, 2.4, -5.2);
    ring3.rotation.set(Math.PI / 2 - 0.18, 0, 0);
    root.add(ring3);
    rotatingRings.push({ obj: ring3, speedX: 0, speedY: 0, speedZ: 0.14 });

    // 6 Floating Mathematical Rune Tablets (π, Σ, √, ∞, Δ, ∫)
    const symbols = ['π', 'Σ', '√', '∞', 'Δ', '∫'];
    const runePos: Array<[number, number, number]> = [
      [-5.6, 2.55, -3.5],
      [-3.1, 3.45, -5.8],
      [0.0, 4.1, -6.5],
      [3.2, 3.35, -5.7],
      [5.7, 2.6, -3.4],
      [-0.2, 2.65, -8.2],
    ];
    runePos.forEach(([rx, ry, rz], idx) => {
      const rTex = createRuneTabletTexture(symbols[idx], idx % 2 === 0 ? primaryGlow : secondaryGlow);
      const rMat = new THREE.MeshStandardMaterial({
        map: rTex,
        emissiveMap: rTex,
        emissive: new THREE.Color(idx % 2 === 0 ? primaryGlow : secondaryGlow),
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.4,
      });
      const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.88, 0.12), rMat);
      tablet.position.set(rx, ry, rz);
      tablet.lookAt(0, ry - 0.2, 5);
      root.add(tablet);
      floatingRunes.push({ obj: tablet, baseY: ry, phase: idx * 1.05 });
    });

    // Mystical observatory PointLights
    const obsLightA = new THREE.PointLight(new THREE.Color(primaryGlow), 4.6, 16, 1.7);
    obsLightA.position.set(-4.5, 2.8, -3.0);
    lightsGroup.add(obsLightA);
    flickerLights.push({ light: obsLightA, baseIntensity: 4.6, phase: 0.4 });

    const obsLightB = new THREE.PointLight(new THREE.Color(secondaryGlow), 4.8, 16, 1.7);
    obsLightB.position.set(4.5, 2.8, -3.0);
    lightsGroup.add(obsLightB);
    flickerLights.push({ light: obsLightB, baseIntensity: 4.8, phase: 2.0 });
  }

  // =========================================================================
  // BIOME-THEMED ATMOSPHERIC INSTANCED PARTICLES (Fireflies / Snow / Embers / Stardust)
  // =========================================================================
  const PARTICLE_COUNT = 54;
  const particleColor =
    biome === 'forest'
      ? '#bef264'
      : biome === 'cavern'
      ? '#c084fc'
      : biome === 'peaks'
      ? '#f8fafc'
      : biome === 'castle'
      ? '#fb923c'
      : biome === 'citadel'
      ? '#fde047'
      : '#38bdf8';

  const particleGeo =
    biome === 'peaks'
      ? new THREE.IcosahedronGeometry(1, 0)
      : new THREE.OctahedronGeometry(1, 0);
  const particleMat = new THREE.MeshBasicMaterial({
    color: particleColor,
    transparent: true,
    opacity: biome === 'peaks' ? 0.78 : 0.72,
    depthWrite: false,
  });
  const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
  particleMesh.frustumCulled = false;
  particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(particleMesh);

  const pRand = seededRand(909 + biome.length * 41);
  const particleSeeds = Array.from({ length: PARTICLE_COUNT }, () => ({
    x: (pRand() - 0.5) * 16,
    y: 0.25 + pRand() * 5.2,
    z: -7.5 + pRand() * 10.5,
    speed: 0.38 + pRand() * 0.75,
    phase: pRand() * Math.PI * 2,
    size: biome === 'peaks' ? 0.032 + pRand() * 0.032 : 0.036 + pRand() * 0.036,
  }));

  // Pre-allocated scratch Object3D for zero-GC updates
  const _dummy = new THREE.Object3D();

  const update = (
    time: number,
    dt: number,
    opts: { reducedMotion: boolean; quality: 'penuh' | 'hemat' }
  ) => {
    const { reducedMotion, quality } = opts;

    // 1. Forest canopy gentle breeze sway
    if (!reducedMotion && swayCanopies.length > 0) {
      for (let i = 0; i < swayCanopies.length; i++) {
        const c = swayCanopies[i];
        c.obj.rotation.z = Math.sin(time * 0.85 + c.phase) * 0.045;
        c.obj.rotation.x = Math.cos(time * 0.65 + c.phase) * 0.03;
      }
    }

    // 2. Cavern / Tower pulsing crystals
    if (pulsingCrystalMats.length > 0) {
      for (let i = 0; i < pulsingCrystalMats.length; i++) {
        const pulse = reducedMotion ? 1.0 : 0.9 + Math.sin(time * 2.1 + i * 0.9) * 0.35;
        pulsingCrystalMats[i].emissiveIntensity = pulse;
      }
    }

    // 3. Castle flickering brazier flames & PointLights
    if (flameObjects.length > 0) {
      for (let i = 0; i < flameObjects.length; i++) {
        const f = flameObjects[i];
        const flick = reducedMotion ? 1 : 0.88 + Math.sin(time * 15 + i * 2.1) * 0.16;
        f.scale.set(1, flick, 1);
      }
    }
    if (flickerLights.length > 0) {
      for (let i = 0; i < flickerLights.length; i++) {
        const fl = flickerLights[i];
        const wave = reducedMotion
          ? 0
          : Math.sin(time * 9.5 + fl.phase) * 0.45 + Math.cos(time * 16.2 + fl.phase) * 0.25;
        fl.light.intensity = fl.baseIntensity + wave;
      }
    }

    // 4. Castle banners subtle wind wave
    if (!reducedMotion && wavingBanners.length > 0) {
      for (let i = 0; i < wavingBanners.length; i++) {
        const b = wavingBanners[i];
        b.obj.rotation.x = Math.sin(time * 2.2 + b.phase) * 0.08;
      }
    }

    // 5. Peaks drifting 3D cloud layers
    if (!reducedMotion && driftingClouds.length > 0) {
      for (let i = 0; i < driftingClouds.length; i++) {
        const cl = driftingClouds[i];
        cl.obj.position.x += cl.speed * dt;
        if (cl.obj.position.x > cl.maxX) cl.obj.position.x = cl.minX;
      }
    }

    // 6. Tower / Citadel rotating energy rings & levitating mathematical runes
    if (!reducedMotion && rotatingRings.length > 0) {
      for (let i = 0; i < rotatingRings.length; i++) {
        const r = rotatingRings[i];
        r.obj.rotation.x += r.speedX * dt;
        r.obj.rotation.y += r.speedY * dt;
        r.obj.rotation.z += r.speedZ * dt;
      }
    }
    if (!reducedMotion && floatingRunes.length > 0) {
      for (let i = 0; i < floatingRunes.length; i++) {
        const fr = floatingRunes[i];
        fr.obj.position.y = fr.baseY + Math.sin(time * 1.45 + fr.phase) * 0.22;
        fr.obj.rotation.y += dt * 0.35;
      }
    }

    // 7. Biome atmospheric particles
    const activeCount = reducedMotion ? 0 : quality === 'hemat' ? 24 : PARTICLE_COUNT;
    particleMesh.visible = activeCount > 0;
    if (activeCount > 0) {
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        if (i >= activeCount) {
          _dummy.scale.setScalar(0);
          _dummy.updateMatrix();
          particleMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const p = particleSeeds[i];
        let px = p.x;
        let py = p.y;
        const pz = p.z;

        if (biome === 'peaks') {
          // Wind-blown diagonal snow/mist
          px = (((p.x + time * p.speed * 1.85 + 8) % 16) + 16) % 16 - 8;
          py = (((p.y - time * p.speed * 0.72) % 5.4) + 5.4) % 5.4 + 0.1;
        } else if (biome === 'castle') {
          // Rising warm embers
          px = p.x + Math.sin(time * p.speed + p.phase) * 0.45;
          py = ((p.y + time * p.speed * 0.75) % 5.4) + 0.15;
        } else {
          // Floating fireflies / cavern mana spores / astral stardust
          px = p.x + Math.sin(time * p.speed + p.phase) * 0.55;
          py = ((p.y + time * p.speed * 0.25) % 5.2) + 0.25;
        }

        const twinkle = 0.65 + Math.sin(time * 3.2 + p.phase) * 0.35;
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(time * 0.9 + p.phase, time * 1.1, 0);
        _dummy.scale.setScalar(p.size * twinkle);
        _dummy.updateMatrix();
        particleMesh.setMatrixAt(i, _dummy.matrix);
      }
      particleMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    scene.remove(root);
    scene.remove(lightsGroup);
    disposeObject3D(root);
    lightsGroup.clear();
  };

  return {
    biome,
    root,
    lightsGroup,
    impactLight,
    heroPadCenter,
    monsterPadCenter,
    update,
    dispose,
  };
}
