import { useEffect, useRef } from 'react';
import { soundEngine, type VoiceActivityState } from '../api/soundEngine';

interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

interface Palette {
  line: RgbTuple;
  dot: RgbTuple;
  orange: RgbTuple;
  pink: RgbTuple;
  violet: RgbTuple;
  // Pre-formatted resting colors avoid per-frame rgba() string allocations inside batched draw paths.
  restingGuide: (scale: number) => string;
  restingLine: (scale: number) => string;
  restingDot: (scale: number) => string;
  restingWave: (scale: number) => string;
}

interface MeshNode {
  bx: number;
  by: number;
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  kind: 'dot' | 'cross' | 'plain' | 'corner';
  energy: number;
  phase: number;
  glitchUntil: number;
  glitchDx: number;
  glitchDy: number;
}

interface MeshEdge {
  a: number;
  b: number;
  dashed: boolean;
  energy: number;
}

interface SignalPulse {
  edgeIndex: number;
  progress: number;
  speed: number;
  reverse: boolean;
}

interface RippleWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  strength: number;
  speed: number;
}

interface WaveformBarGroup {
  x: number;
  y: number;
  horizontal: boolean;
  bars: readonly number[];
  phaseOffset: number;
}

interface NormalizedNodeSpec {
  u: number;
  v: number;
  kind?: MeshNode['kind'];
}

// Full-height left-wing architectural blueprint geometry (mirrored cleanly for the right wing with subtle organic asymmetry).
const WING_NODES: readonly NormalizedNodeSpec[] = [
  // Upper zone
  { u: -0.02, v: -0.02, kind: 'plain' },
  { u: 0.065, v: 0.1, kind: 'dot' },
  { u: 0.16, v: 0.05, kind: 'plain' },
  { u: 0.245, v: -0.01, kind: 'plain' },
  { u: 0.205, v: 0.115, kind: 'plain' },
  { u: 0.02, v: 0.23, kind: 'dot' },
  { u: 0.115, v: 0.195, kind: 'plain' },
  { u: 0.165, v: 0.24, kind: 'plain' },
  { u: 0.24, v: 0.23, kind: 'cross' },
  // Middle zone
  { u: 0.095, v: 0.33, kind: 'plain' },
  { u: 0.045, v: 0.39, kind: 'plain' },
  { u: 0.2, v: 0.37, kind: 'dot' },
  { u: -0.02, v: 0.49, kind: 'plain' },
  { u: 0.115, v: 0.47, kind: 'plain' },
  { u: 0.245, v: 0.46, kind: 'corner' },
  { u: 0.055, v: 0.58, kind: 'dot' },
  { u: 0.165, v: 0.57, kind: 'plain' },
  // Lower zone extending seamlessly to the bottom edge
  { u: -0.02, v: 0.69, kind: 'plain' },
  { u: 0.105, v: 0.7, kind: 'cross' },
  { u: 0.225, v: 0.69, kind: 'plain' },
  { u: 0.04, v: 0.81, kind: 'plain' },
  { u: 0.16, v: 0.82, kind: 'dot' },
  { u: 0.245, v: 0.86, kind: 'plain' },
  { u: -0.01, v: 0.96, kind: 'plain' },
  { u: 0.095, v: 0.94, kind: 'dot' },
  { u: 0.195, v: 1.02, kind: 'plain' },
];

const WING_EDGES: readonly (readonly [number, number, boolean?])[] = [
  // Upper mesh
  [0, 1],
  [1, 2],
  [2, 3],
  [1, 4],
  [2, 4],
  [3, 4],
  [1, 5],
  [1, 6],
  [4, 6],
  [4, 7],
  [4, 8],
  [5, 6],
  [6, 7],
  [7, 8],
  // Middle transition
  [5, 9],
  [6, 9],
  [7, 9],
  [7, 11],
  [9, 11],
  [5, 10],
  [9, 10],
  [5, 12],
  [10, 12],
  [10, 13],
  [11, 13, true],
  [11, 14, true],
  [12, 15],
  [13, 15],
  [13, 16],
  [14, 16],
  // Lower mesh
  [12, 17],
  [15, 17],
  [15, 18],
  [16, 18],
  [16, 19],
  [18, 19, true],
  [17, 20],
  [18, 20],
  [18, 21],
  [19, 21],
  [19, 22],
  [21, 22, true],
  [17, 23],
  [20, 23],
  [20, 24],
  [21, 24],
  [21, 25],
  [24, 25],
];

// Minimal airy corner constellation for compact mobile screens so >62% of the center stays completely open.
const COMPACT_WING_NODES: readonly NormalizedNodeSpec[] = [
  { u: -0.04, v: -0.02, kind: 'plain' },
  { u: 0.09, v: 0.08, kind: 'dot' },
  { u: 0.19, v: 0.02, kind: 'plain' },
  { u: 0.02, v: 0.2, kind: 'plain' },
  { u: 0.14, v: 0.19, kind: 'cross' },
  { u: 0.07, v: 0.32, kind: 'dot' },
  // Light bottom-corner balance
  { u: -0.03, v: 0.84, kind: 'plain' },
  { u: 0.1, v: 0.9, kind: 'dot' },
  { u: 0.16, v: 1.02, kind: 'plain' },
];

const COMPACT_WING_EDGES: readonly (readonly [number, number, boolean?])[] = [
  [0, 1],
  [1, 2],
  [0, 3],
  [1, 3],
  [1, 4],
  [3, 5],
  [4, 5, true],
  [6, 7],
  [7, 8],
];

const WAVE_TOP: readonly number[] = [0.28, 0.52, 0.85, 0.42, 0.96, 0.62, 0.36, 0.78, 0.5, 0.3];
const WAVE_BOT: readonly number[] = [0.34, 0.66, 0.48, 0.92, 0.58, 0.82, 0.38, 0.68, 0.44, 0.28];
const WAVE_HORIZ: readonly number[] = [0.25, 0.46, 0.72, 0.38, 0.88, 0.54, 0.96, 0.42, 0.78, 0.6, 0.34, 0.68, 0.4, 0.24];

const CURSOR_RADIUS = 215;
const CURSOR_RADIUS_SQ = CURSOR_RADIUS * CURSOR_RADIUS;
const CURSOR_PUSH = 24;
const SPRING_K = 52;
const SPRING_DAMPING = 6.8;

function parseHexToRgb(value: string, fallback: RgbTuple): RgbTuple {
  const cleaned = value.trim().replace(/^#/, '');
  if (cleaned.length !== 6) {
    return fallback;
  }
  const parsed = Number.parseInt(cleaned, 16);
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return { r: (parsed >> 16) & 255, g: (parsed >> 8) & 255, b: parsed & 255 };
}

function readThemePalette(): Palette {
  const styles = getComputedStyle(document.documentElement);
  const line = parseHexToRgb(styles.getPropertyValue('--color-ink-icon'), { r: 161, g: 161, b: 170 });
  const lineSoft = parseHexToRgb(styles.getPropertyValue('--color-hairline-strong'), { r: 212, g: 212, b: 216 });
  const dot = parseHexToRgb(styles.getPropertyValue('--color-ink-faint'), { r: 113, g: 113, b: 122 });
  const orange = parseHexToRgb(styles.getPropertyValue('--color-vice-orange'), { r: 255, g: 122, b: 24 });
  const pink = parseHexToRgb(styles.getPropertyValue('--color-vice-pink'), { r: 236, g: 72, b: 153 });
  const violet = parseHexToRgb(styles.getPropertyValue('--color-vice-violet'), { r: 139, g: 92, b: 246 });

  return {
    line,
    dot,
    orange,
    pink,
    violet,
    restingGuide: (s) => `rgba(${lineSoft.r},${lineSoft.g},${lineSoft.b},${(0.5 * s).toFixed(3)})`,
    restingLine: (s) => `rgba(${line.r},${line.g},${line.b},${(0.42 * s).toFixed(3)})`,
    restingDot: (s) => `rgba(${dot.r},${dot.g},${dot.b},${(0.56 * s).toFixed(3)})`,
    restingWave: (s) => `rgba(${line.r},${line.g},${line.b},${(0.4 * s).toFixed(3)})`,
  };
}

function mixRgb(a: RgbTuple, b: RgbTuple, t: number, alpha: number): string {
  const k = Math.max(0, Math.min(1, t));
  return `rgba(${Math.round(a.r + (b.r - a.r) * k)},${Math.round(a.g + (b.g - a.g) * k)},${Math.round(a.b + (b.b - a.b) * k)},${alpha.toFixed(3)})`;
}

function sampleViceRgb(palette: Palette, t: number): RgbTuple {
  const k = Math.max(0, Math.min(1, t));
  if (k < 0.5) {
    const u = k * 2;
    return {
      r: palette.orange.r + (palette.pink.r - palette.orange.r) * u,
      g: palette.orange.g + (palette.pink.g - palette.orange.g) * u,
      b: palette.orange.b + (palette.pink.b - palette.orange.b) * u,
    };
  }
  const u = (k - 0.5) * 2;
  return {
    r: palette.pink.r + (palette.violet.r - palette.pink.r) * u,
    g: palette.pink.g + (palette.violet.g - palette.pink.g) * u,
    b: palette.pink.b + (palette.violet.b - palette.pink.b) * u,
  };
}

function seededSigned(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return (x - Math.floor(x)) * 2 - 1;
}

function buildGeometry(width: number, height: number, isCompact: boolean, palette: Palette) {
  const nodes: MeshNode[] = [];
  const edges: MeshEdge[] = [];
  const isWideDesktop = width >= 1280;
  // Pull side wings closer to the outer edges so the central content column breathes generously.
  const wingScaleX = isCompact ? width : isWideDesktop ? width * 0.8 : width * 0.66;
  const wingScaleY = Math.max(height, isCompact ? 620 : 720);
  const nodeSpecs = isCompact ? COMPACT_WING_NODES : WING_NODES;
  const edgeSpecs = isCompact ? COMPACT_WING_EDGES : WING_EDGES;
  const baseOpacityScale = isCompact ? 0.42 : 0.78;

  const addWing = (mirrored: boolean) => {
    const offset = nodes.length;
    const wingSeed = mirrored ? 53.7 : 11.3;
    for (let i = 0; i < nodeSpecs.length; i++) {
      const spec = nodeSpecs[i];
      // Keep outer bleed nodes anchored off-edge while giving interior nodes strong organic hand-drafted irregularity.
      const isLeftBleed = spec.u <= 0;
      const isVerticalBleed = spec.v <= 0 || spec.v >= 1;
      const jitterU = isLeftBleed ? 0 : seededSigned(wingSeed + i * 3.17) * (isCompact ? 0.024 : 0.036);
      const jitterV = isVerticalBleed ? 0 : seededSigned(wingSeed + i * 7.43 + 9.2) * (isCompact ? 0.038 : 0.052);
      const clampedU = isLeftBleed ? spec.u : Math.max(0.015, Math.min(isCompact ? 0.21 : 0.275, spec.u + jitterU));
      const clampedV = isVerticalBleed ? spec.v : Math.max(0.03, Math.min(0.97, spec.v + jitterV));
      const rawX = clampedU * wingScaleX;
      const bx = mirrored ? width - rawX : rawX;
      const by = clampedV * wingScaleY;
      nodes.push({
        bx,
        by,
        x: bx,
        y: by,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
        kind: spec.kind ?? 'plain',
        energy: 0,
        phase: (offset + i) * 0.91 + (mirrored ? 1.7 : 0),
        glitchUntil: 0,
        glitchDx: 0,
        glitchDy: 0,
      });
    }

    for (let i = 0; i < edgeSpecs.length; i++) {
      const [a, b, dashed] = edgeSpecs[i];
      const organicDash = Boolean(dashed) || (!isCompact && mirrored && i % 9 === 4);
      edges.push({ a: offset + a, b: offset + b, dashed: organicDash, energy: 0 });
    }
  };

  addWing(false);
  addWing(true);

  const waveforms: WaveformBarGroup[] = isCompact
    ? [
        { x: 13, y: 118, horizontal: false, bars: WAVE_TOP.slice(0, 5), phaseOffset: 0 },
        { x: width - 13, y: 138, horizontal: false, bars: WAVE_TOP.slice(1, 6), phaseOffset: 2.1 },
      ]
    : [
        { x: Math.max(22, width * 0.02), y: wingScaleY * 0.15, horizontal: false, bars: WAVE_TOP, phaseOffset: 0 },
        { x: Math.max(26, width * 0.025), y: wingScaleY * 0.47, horizontal: false, bars: WAVE_BOT.slice(0, 8), phaseOffset: 1.4 },
        { x: Math.max(20, width * 0.018), y: wingScaleY * 0.82, horizontal: false, bars: WAVE_BOT, phaseOffset: 2.8 },
        { x: width - Math.max(24, width * 0.024), y: wingScaleY * 0.21, horizontal: false, bars: WAVE_TOP.slice(1, 10), phaseOffset: 1.9 },
        { x: width - Math.max(20, width * 0.019), y: wingScaleY * 0.56, horizontal: false, bars: WAVE_BOT.slice(1, 9), phaseOffset: 3.5 },
        { x: width - Math.max(26, width * 0.025), y: wingScaleY * 0.87, horizontal: false, bars: WAVE_BOT.slice(0, 9), phaseOffset: 4.3 },
        ...(isWideDesktop
          ? [
              { x: wingScaleX * 0.27, y: wingScaleY * 0.145, horizontal: true, bars: WAVE_HORIZ, phaseOffset: 0.9 },
              { x: width - wingScaleX * 0.265, y: wingScaleY * 0.78, horizontal: true, bars: WAVE_HORIZ.slice(0, 10), phaseOffset: 2.4 },
            ]
          : []),
      ];

  const wingEdgeLeft = wingScaleX * 0.275;
  const guideLines = isCompact
    ? { xLeft: [] as number[], xRight: [] as number[], yLeft: [] as number[], yRight: [] as number[], wingEdgeLeft: 0 }
    : {
        xLeft: [wingScaleX * 0.06, wingScaleX * 0.195, wingEdgeLeft],
        xRight: [width - wingEdgeLeft, width - wingScaleX * 0.175, width - wingScaleX * 0.075],
        yLeft: [wingScaleY * 0.1, wingScaleY * 0.24, wingScaleY * 0.39, wingScaleY * 0.55, wingScaleY * 0.71, wingScaleY * 0.87],
        yRight: [wingScaleY * 0.13, wingScaleY * 0.28, wingScaleY * 0.43, wingScaleY * 0.59, wingScaleY * 0.75, wingScaleY * 0.9],
        wingEdgeLeft,
      };

  const glitchCandidates = nodes.filter((n) => n.kind === 'cross' || n.kind === 'dot' || n.kind === 'corner');

  return {
    nodes,
    edges,
    waveforms,
    guideLines,
    glitchCandidates,
    baseOpacityScale,
    restingGuideColor: palette.restingGuide(baseOpacityScale),
    restingLineColor: palette.restingLine(baseOpacityScale),
    restingDotColor: palette.restingDot(baseOpacityScale),
    restingWaveColor: palette.restingWave(baseOpacityScale),
  };
}

// Batched, adaptive-FPS vector Canvas 2D acoustic blueprint spanning the full Y-axis with water-surface cursor ripples and subtle idle signals.
export function LivingBlueprintBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      return;
    }

    const palette = readThemePalette();
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let isCompact = width < 768;
    let hasFinePointer = finePointerQuery.matches && !isCompact;
    let scene = buildGeometry(width, height, isCompact, palette);

    const pulses: SignalPulse[] = [];
    const ripples: RippleWave[] = [];

    let pointerX = -9999;
    let pointerY = -9999;
    let prevPointerX = -9999;
    let prevPointerY = -9999;
    let pointerActive = false;

    let voiceActivity: VoiceActivityState = soundEngine.getVoiceActivity();
    let smoothedVoiceBoost = 0;
    let needsHighFps = false;
    let hasCompactMotion = false;

    let rafId: number | null = null;
    let lastTime = 0;
    let nextPulseAt = performance.now() + 350;
    let nextGlitchAt = performance.now() + 4200;
    let resizeTimer: number | null = null;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      isCompact = width < 768;
      hasFinePointer = finePointerQuery.matches && !isCompact;
      // Cap DPR at 1.5 to cut fill-rate ~44% on 2x displays while keeping hairline vectors crisp.
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene = buildGeometry(width, height, isCompact, palette);
    };

    const spawnPulse = () => {
      if (scene.edges.length === 0 || pulses.length >= (isCompact ? 2 : 8)) {
        return;
      }
      pulses.push({
        edgeIndex: Math.floor(Math.random() * scene.edges.length),
        progress: 0,
        speed: 0.44 + Math.random() * 0.38,
        reverse: Math.random() < 0.5,
      });
    };

    const spawnGlitch = (now: number) => {
      const candidates = scene.glitchCandidates;
      if (candidates.length === 0) {
        return;
      }
      const target = candidates[Math.floor(Math.random() * candidates.length)];
      target.glitchUntil = now + 115 + Math.random() * 55;
      target.glitchDx = (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 0.9);
      target.glitchDy = (Math.random() - 0.5) * 1.4;
      target.energy = Math.max(target.energy, 0.72);
    };

    const drawMarker = (node: MeshNode, mx: number, my: number, color: string) => {
      const e = node.energy;
      if (node.kind === 'dot' || node.kind === 'plain') {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(mx, my, node.kind === 'plain' ? 1.8 * e : 2.5 + e * 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (node.kind === 'cross') {
        const arm = 5.2 + e * 2.0;
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(mx - arm, my);
        ctx.lineTo(mx + arm, my);
        ctx.moveTo(mx, my - arm);
        ctx.lineTo(mx, my + arm);
        ctx.stroke();
      } else if (node.kind === 'corner') {
        const arm = 6.5;
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(mx, my + arm);
        ctx.lineTo(mx, my);
        ctx.lineTo(mx + arm, my);
        ctx.stroke();
      }
    };

    const drawFrame = (now: number, dt: number, animate: boolean) => {
      const tSec = now * 0.001;
      const scale = scene.baseOpacityScale;
      ctx.clearRect(0, 0, width, height);

      const targetBoost = voiceActivity === 'recording' ? 1 : voiceActivity === 'speaking' ? 0.8 : 0;
      smoothedVoiceBoost += (targetBoost - smoothedVoiceBoost) * Math.min(1, dt * 4.5);

      let activeMotion = ripples.length > 0 || voiceActivity !== 'idle' || smoothedVoiceBoost > 0.02;

      if (animate) {
        if (now >= nextPulseAt) {
          spawnPulse();
          if (!isCompact && Math.random() < 0.42) {
            spawnPulse();
          }
          nextPulseAt = now + (750 + Math.random() * 1100) * (voiceActivity === 'idle' ? 1 : 0.55);
        }
        if (now >= nextGlitchAt) {
          spawnGlitch(now);
          nextGlitchAt = now + 4800 + Math.random() * 4400;
        }

        const pointerNearWing =
          hasFinePointer &&
          pointerActive &&
          (pointerX < scene.guideLines.wingEdgeLeft + CURSOR_RADIUS ||
            pointerX > width - scene.guideLines.wingEdgeLeft - CURSOR_RADIUS);
        if (pointerNearWing) {
          activeMotion = true;
        }

        const pvx = pointerNearWing && prevPointerX > -1000 ? Math.max(-42, Math.min(42, pointerX - prevPointerX)) : 0;
        const pvy = pointerNearWing && prevPointerY > -1000 ? Math.max(-42, Math.min(42, pointerY - prevPointerY)) : 0;
        prevPointerX = pointerX;
        prevPointerY = pointerY;

        for (let i = ripples.length - 1; i >= 0; i--) {
          ripples[i].radius += ripples[i].speed * dt;
          if (ripples[i].radius >= ripples[i].maxRadius) {
            ripples.splice(i, 1);
          }
        }

        const decay = 1 - Math.min(1, dt * 3.0);
        for (let i = 0; i < scene.nodes.length; i++) {
          const node = scene.nodes[i];
          let targetOx = 0;
          let targetOy = 0;
          let targetEnergy = 0;

          if (pointerNearWing) {
            const dx = node.bx - pointerX;
            const dy = node.by - pointerY;
            const distSq = dx * dx + dy * dy;
            if (distSq < CURSOR_RADIUS_SQ && distSq > 0.01) {
              const dist = Math.sqrt(distSq);
              const falloff = 1 - dist / CURSOR_RADIUS;
              const smooth = falloff * falloff;
              const invDist = 1 / dist;
              targetOx = dx * invDist * smooth * CURSOR_PUSH;
              targetOy = dy * invDist * smooth * CURSOR_PUSH;
              node.vx += pvx * smooth * 2.8;
              node.vy += pvy * smooth * 2.8;
              targetEnergy = Math.min(1, smooth * 1.05);
            }
          }

          for (let r = 0; r < ripples.length; r++) {
            const rp = ripples[r];
            const dx = node.bx - rp.x;
            const dy = node.by - rp.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const band = Math.abs(dist - rp.radius);
            if (band < 70 && dist > 0.5) {
              const wave = Math.cos((band / 70) * Math.PI * 0.5) * (1 - rp.radius / rp.maxRadius);
              const impulse = (wave * rp.strength * dt * 22) / dist;
              node.vx += dx * impulse;
              node.vy += dy * impulse;
              const boost = Math.min(1, wave * 1.25);
              if (boost > targetEnergy) {
                targetEnergy = boost;
              }
            }
          }

          if (
            targetOx !== 0 ||
            targetOy !== 0 ||
            Math.abs(node.ox) > 0.05 ||
            Math.abs(node.oy) > 0.05 ||
            Math.abs(node.vx) > 0.05 ||
            Math.abs(node.vy) > 0.05
          ) {
            node.vx += ((targetOx - node.ox) * SPRING_K - node.vx * SPRING_DAMPING) * dt;
            node.vy += ((targetOy - node.oy) * SPRING_K - node.vy * SPRING_DAMPING) * dt;
            node.ox += node.vx * dt;
            node.oy += node.vy * dt;
            activeMotion = true;
          } else {
            node.ox = 0;
            node.oy = 0;
            node.vx = 0;
            node.vy = 0;
          }

          node.x = node.bx + node.ox + Math.sin(tSec * 0.55 + node.phase) * 1.05;
          node.y = node.by + node.oy + Math.cos(tSec * 0.48 + node.phase * 1.3) * 1.05;
          node.energy = targetEnergy > node.energy ? targetEnergy : node.energy * decay;
          if (node.energy > 0.015 || now < node.glitchUntil) {
            activeMotion = true;
          }
        }

        const edgeDecay = 1 - Math.min(1, dt * 4.2);
        for (let i = 0; i < scene.edges.length; i++) {
          const edge = scene.edges[i];
          const edgeTarget = Math.max(scene.nodes[edge.a].energy, scene.nodes[edge.b].energy) * 0.78;
          edge.energy = edgeTarget > edge.energy ? edgeTarget : edge.energy * edgeDecay;
        }

        for (let i = pulses.length - 1; i >= 0; i--) {
          pulses[i].progress += pulses[i].speed * dt;
          if (pulses[i].progress >= 1.25) {
            pulses.splice(i, 1);
          }
        }
      }

      needsHighFps = activeMotion && !isCompact;
      hasCompactMotion = activeMotion || pulses.length > 0;

      // 1. Batched orthogonal full-height guide hairlines (1 draw call).
      if (!isCompact) {
        const edgeX = scene.guideLines.wingEdgeLeft;
        ctx.lineWidth = 0.75;
        ctx.setLineDash([]);
        ctx.strokeStyle = scene.restingGuideColor;
        ctx.beginPath();
        for (const gx of scene.guideLines.xLeft) {
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, height);
        }
        for (const gx of scene.guideLines.xRight) {
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, height);
        }
        for (const gy of scene.guideLines.yLeft) {
          ctx.moveTo(0, gy);
          ctx.lineTo(edgeX, gy);
        }
        for (const gy of scene.guideLines.yRight) {
          ctx.moveTo(width - edgeX, gy);
          ctx.lineTo(width, gy);
        }
        ctx.stroke();
      }

      // 2. Crisp dual-ring expanding click ripple wavefronts.
      for (const rp of ripples) {
        const life = 1 - rp.radius / rp.maxRadius;
        const vice = sampleViceRgb(palette, life);
        ctx.lineWidth = 1.45;
        ctx.strokeStyle = mixRgb(vice, palette.line, 0.18, life * life * 0.46);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
        ctx.stroke();

        if (rp.radius > 34) {
          ctx.lineWidth = 0.95;
          ctx.strokeStyle = mixRgb(palette.violet, vice, 0.45, life * life * 0.22);
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.radius * 0.82, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 3. Batched resting mesh edges (2 draw calls total: solid + dashed).
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = scene.restingLineColor;
      ctx.setLineDash([]);
      ctx.beginPath();
      for (let i = 0; i < scene.edges.length; i++) {
        const edge = scene.edges[i];
        if (!edge.dashed && edge.energy <= 0.015) {
          const a = scene.nodes[edge.a];
          const b = scene.nodes[edge.b];
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();

      ctx.lineWidth = 1.0;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (let i = 0; i < scene.edges.length; i++) {
        const edge = scene.edges[i];
        if (edge.dashed && edge.energy <= 0.015) {
          const a = scene.nodes[edge.a];
          const b = scene.nodes[edge.b];
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();

      // Draw only energized edges individually with vivid Vice gradient tint.
      for (let i = 0; i < scene.edges.length; i++) {
        const edge = scene.edges[i];
        if (edge.energy <= 0.015) {
          continue;
        }
        const a = scene.nodes[edge.a];
        const b = scene.nodes[edge.b];
        const e = edge.energy;
        ctx.lineWidth = (edge.dashed ? 1.0 : 1.15) + e * 0.85;
        ctx.setLineDash(edge.dashed ? [4, 4] : []);
        ctx.strokeStyle = mixRgb(palette.line, sampleViceRgb(palette, (i * 0.17 + tSec * 0.08) % 1), Math.min(1, e * 0.95), (0.4 + e * 0.5) * scale);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // 4. Traveling luminous Vice signal pulses along random edges.
      for (const pulse of pulses) {
        const edge = scene.edges[pulse.edgeIndex];
        if (!edge) {
          continue;
        }
        const from = pulse.reverse ? scene.nodes[edge.b] : scene.nodes[edge.a];
        const to = pulse.reverse ? scene.nodes[edge.a] : scene.nodes[edge.b];
        const head = Math.max(0, Math.min(1, pulse.progress));
        const tail = Math.max(0, Math.min(1, pulse.progress - 0.34));
        if (head - tail <= 0.01) {
          continue;
        }
        const hx = from.x + (to.x - from.x) * head;
        const hy = from.y + (to.y - from.y) * head;
        const tx = from.x + (to.x - from.x) * tail;
        const ty = from.y + (to.y - from.y) * tail;
        const fade = pulse.progress > 0.9 ? Math.max(0, 1 - (pulse.progress - 0.9) / 0.35) : 1;

        const grad = ctx.createLinearGradient(tx, ty, hx, hy);
        grad.addColorStop(0, mixRgb(palette.violet, palette.pink, 0.5, 0));
        grad.addColorStop(0.55, mixRgb(palette.pink, palette.orange, 0.45, 0.68 * fade * scale));
        grad.addColorStop(1, mixRgb(palette.orange, palette.pink, 0.15, 0.98 * fade * scale));
        ctx.lineWidth = 1.95;
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.fillStyle = mixRgb(palette.orange, palette.pink, 0.35, 0.95 * fade * scale);
        ctx.beginPath();
        ctx.arc(hx, hy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Batched resting node dots & crosshairs/corners (2 draw calls) + individual energized/glitching markers.
      ctx.fillStyle = scene.restingDotColor;
      ctx.beginPath();
      for (let i = 0; i < scene.nodes.length; i++) {
        const node = scene.nodes[i];
        if (node.kind === 'dot' && node.energy <= 0.015 && now >= node.glitchUntil) {
          ctx.moveTo(node.x + 2.45, node.y);
          ctx.arc(node.x, node.y, 2.45, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      ctx.lineWidth = 1.2;
      ctx.strokeStyle = scene.restingDotColor;
      ctx.beginPath();
      for (let i = 0; i < scene.nodes.length; i++) {
        const node = scene.nodes[i];
        if (node.energy > 0.015 || now < node.glitchUntil) {
          continue;
        }
        if (node.kind === 'cross') {
          ctx.moveTo(node.x - 5.2, node.y);
          ctx.lineTo(node.x + 5.2, node.y);
          ctx.moveTo(node.x, node.y - 5.2);
          ctx.lineTo(node.x, node.y + 5.2);
        } else if (node.kind === 'corner') {
          ctx.moveTo(node.x, node.y + 6.5);
          ctx.lineTo(node.x, node.y);
          ctx.lineTo(node.x + 6.5, node.y);
        }
      }
      ctx.stroke();

      for (let i = 0; i < scene.nodes.length; i++) {
        const node = scene.nodes[i];
        const isGlitching = animate && now < node.glitchUntil;
        if (node.energy <= 0.015 && !isGlitching) {
          continue;
        }
        if (node.kind === 'plain' && node.energy < 0.2) {
          continue;
        }
        if (isGlitching) {
          drawMarker(node, node.x - node.glitchDx, node.y - node.glitchDy, mixRgb(palette.violet, palette.pink, 0.2, 0.55));
          drawMarker(node, node.x + node.glitchDx, node.y + node.glitchDy, mixRgb(palette.orange, palette.pink, 0.6, 0.55));
        }
        drawMarker(
          node,
          node.x,
          node.y,
          mixRgb(palette.dot, sampleViceRgb(palette, (i * 0.23 + 0.3) % 1), node.energy * 0.9, (0.46 + node.energy * 0.46) * scale),
        );
      }

      // 6. Breathing acoustic mini-waveforms (batched into 1 stroke when idle; Vice-tinted when voice is active).
      ctx.lineWidth = 1.1;
      const voiceActive = smoothedVoiceBoost >= 0.02;
      const waveFreq = voiceActive ? 1.25 + smoothedVoiceBoost * 4.4 : 1.25;
      const waveMix = smoothedVoiceBoost * 0.78;
      const waveAlpha = (0.34 + smoothedVoiceBoost * 0.3) * scale;
      if (!voiceActive) {
        ctx.strokeStyle = scene.restingWaveColor;
        ctx.beginPath();
      }
      for (const group of scene.waveforms) {
        const count = group.bars.length;
        const startOffset = -((count - 1) * 5.5) / 2;
        const maxLen = group.horizontal ? 18 : 16;
        const denom = Math.max(1, count - 1);
        for (let i = 0; i < count; i++) {
          let wave = 1;
          if (voiceActive || animate) {
            wave = 0.72 + 0.28 * Math.sin(tSec * waveFreq + group.phaseOffset + i * 0.68);
            if (voiceActive) {
              wave += smoothedVoiceBoost * 0.34 * Math.abs(Math.sin(tSec * 5.8 + i * 1.15));
            }
          }
          const half = group.bars[i] * maxLen * wave * 0.5;
          if (voiceActive) {
            ctx.strokeStyle = mixRgb(palette.line, sampleViceRgb(palette, i / denom), waveMix, waveAlpha);
            ctx.beginPath();
          }
          if (group.horizontal) {
            const bx = group.x + startOffset + i * 5.5;
            ctx.moveTo(bx, group.y - half);
            ctx.lineTo(bx, group.y + half);
          } else {
            const by = group.y + startOffset + i * 5.5;
            ctx.moveTo(group.x - half, by);
            ctx.lineTo(group.x + half, by);
          }
          if (voiceActive) {
            ctx.stroke();
          }
        }
      }
      if (!voiceActive) {
        ctx.stroke();
      }
    };

    const tick = (now: number) => {
      const elapsed = lastTime > 0 ? now - lastTime : 16.6;
      // Adaptive pacing: ~28 fps at rest on desktop; instant 60 fps during interaction; sleeps at 0% CPU on mobile when settled.
      if (!needsHighFps && elapsed < 34) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, elapsed / 1000));
      lastTime = now;
      drawFrame(now, dt, true);
      if (isCompact && !hasCompactMotion) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (prefersReducedMotion || document.hidden || rafId !== null) {
        return;
      }
      lastTime = 0;
      rafId = requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !hasFinePointer) {
        return;
      }
      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerActive = true;
      if (
        pointerX < scene.guideLines.wingEdgeLeft + CURSOR_RADIUS ||
        pointerX > width - scene.guideLines.wingEdgeLeft - CURSOR_RADIUS
      ) {
        needsHighFps = true;
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (prefersReducedMotion || ripples.length >= 3) {
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(
          'button, a, input, select, textarea, label, [role="button"], [role="tab"], [role="switch"], [role="combobox"], [role="option"], [contenteditable="true"], .studio-interactive-row',
        )
      ) {
        return;
      }
      ripples.push({
        x: event.clientX,
        y: event.clientY,
        radius: 6,
        maxRadius: isCompact ? 260 : 440,
        strength: isCompact ? 24 : 42,
        speed: isCompact ? 340 : 440,
      });
      if (!isCompact) {
        needsHighFps = true;
      } else {
        hasCompactMotion = true;
        startLoop();
      }
    };

    const handlePointerLeave = () => {
      pointerActive = false;
      pointerX = -9999;
      pointerY = -9999;
      prevPointerX = -9999;
      prevPointerY = -9999;
    };

    const handleResize = () => {
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      resizeTimer = window.setTimeout(() => {
        resize();
        if (prefersReducedMotion || isCompact) {
          stopLoop();
          drawFrame(performance.now(), 0.016, false);
        } else {
          startLoop();
        }
      }, 120);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (!isCompact || hasCompactMotion) {
        startLoop();
      }
    };

    const unsubscribeSound = soundEngine.subscribe(() => {
      voiceActivity = soundEngine.getVoiceActivity();
      if (isCompact && voiceActivity !== 'idle') {
        hasCompactMotion = true;
        startLoop();
      }
    });

    resize();
    if (prefersReducedMotion || isCompact) {
      // Mobile draws one crisp static frame and wakes rAF exclusively during tap ripples or active voice playback.
      drawFrame(performance.now(), 0.016, false);
    } else {
      startLoop();
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopLoop();
      unsubscribeSound();
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
      style={{ contain: 'strict', transform: 'translateZ(0)' }}
      aria-hidden="true"
    />
  );
}
