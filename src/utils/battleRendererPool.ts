import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { detectSoftwareWebGL, detectWebGLSupport } from '../components/Character3D';

export interface PooledBattleRenderer {
  renderer: THREE.WebGLRenderer;
  envTexture: THREE.Texture;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  isWarm: boolean;
}

interface InternalPoolEntry extends PooledBattleRenderer {
  envTarget: THREE.WebGLRenderTarget;
}

let pool: InternalPoolEntry | null = null;
let prewarmScheduled = false;

function isContextUsable(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    return Boolean(gl && !gl.isContextLost());
  } catch {
    return false;
  }
}

function destroyPool(): void {
  if (!pool) return;
  try {
    pool.envTarget.dispose();
  } catch {
    // ignore
  }
  try {
    pool.renderer.dispose();
  } catch {
    // ignore
  }
  pool = null;
}

function createPool(width: number, height: number): InternalPoolEntry | null {
  if (!detectWebGLSupport()) return null;

  const isSoftwareGl = detectSoftwareWebGL();
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(Math.max(240, width), Math.max(160, height), false);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  // Build studio PBR RoomEnvironment PMREM once and reuse across all battles
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  roomEnv.dispose();
  pmrem.dispose();

  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const entry: InternalPoolEntry = {
    renderer,
    envTarget,
    envTexture: envTarget.texture,
    isSoftwareGl,
    maxAnisotropy,
    isWarm: false,
  };

  // Invalidate pool cleanly if the browser permanently drops the WebGL context
  renderer.domElement.addEventListener(
    'webglcontextlost',
    () => {
      if (pool === entry) {
        pool = null;
      }
    },
    false
  );

  pool = entry;
  return entry;
}

/**
 * Acquires the singleton battle WebGLRenderer + pre-generated RoomEnvironment texture.
 * Reusing the same WebGL context keeps GPU shader programs compiled across BattleIntroScreen
 * and BattleCanvas so entering the question arena renders on frame 1 with zero delay.
 */
export function acquireBattleRenderer(
  width: number,
  height: number
): PooledBattleRenderer | null {
  if (pool && !isContextUsable(pool.renderer)) {
    destroyPool();
  }
  const active = pool || createPool(width, height);
  if (!active) return null;

  const w = Math.max(240, width);
  const h = Math.max(160, height);
  active.renderer.setPixelRatio(
    active.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
  );
  active.renderer.setSize(w, h, false);
  return active;
}

/**
 * Marks the pooled renderer's WebGL shader cache as warmed up.
 */
export function markBattleRendererWarm(): void {
  if (pool) {
    pool.isWarm = true;
  }
}

/**
 * Detaches the pooled canvas from a screen mount without destroying the WebGL context,
 * compiled shader cache, or RoomEnvironment texture.
 */
export function releaseBattleRenderer(mount: HTMLElement | null): void {
  if (!pool) return;
  const dom = pool.renderer.domElement;
  if (mount && dom.parentNode === mount) {
    mount.removeChild(dom);
  }
  try {
    pool.renderer.renderLists.dispose();
  } catch {
    // ignore
  }
}

/**
 * Pre-initializes the pooled WebGLRenderer and RoomEnvironment PMREM during idle time
 * (e.g. on Title Menu or World Map) so the first battle arena mounts instantaneously.
 */
export function prewarmBattleRenderer(): void {
  if (typeof window === 'undefined' || pool || prewarmScheduled) return;
  if (!detectWebGLSupport()) return;
  prewarmScheduled = true;

  const runWarmup = () => {
    if (!pool) {
      createPool(640, 320);
    }
  };

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };

  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(runWarmup, { timeout: 1200 });
  } else {
    window.setTimeout(runWarmup, 180);
  }
}
