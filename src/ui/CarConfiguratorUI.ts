import { clearChildren, el } from '../security/SafeDOM';
import {
  CAR_INTERIORS,
  CAR_PAINTS,
  CAR_WHEELS,
  CAR_WHEEL_SHEET_URL,
  CarBuildConfig,
  DEFAULT_CAR_CONFIG,
  higgsProxy
} from '../vehicles/CarConfigData';

type ConfigStep = 'colours' | 'wheels' | 'interior' | 'finish';

interface QueuedRequest {
  type: 'step' | 'colour' | 'wheel' | 'mat' | 'delta';
  step?: ConfigStep;
  index?: number;
  delta?: number;
}

interface ProcessedWheelAsset {
  rimUrl: string;
  caliperUrl: string;
  thumbUrl: string;
}

interface ProcessedAssetBundle {
  sideUrls: string[];
  topUrls: string[];
  interiorUrls: string[];
  swatchUrls: string[];
  wheels: ProcessedWheelAsset[];
}

interface LayoutMetrics {
  vw: number;
  vh: number;
  mob: boolean;
  tab: boolean;
  hdr: number;
  k: number;
  carW: number;
  boxW: number;
  boxH: number;
  boxLeft: number;
  boxTop: number;
  cy: number;
  oy: number;
  ox: number;
  hubX: number;
  hubY: number;
  rimRadius: number;
  spacing: number;
  slide: number;
  summaryCx: number;
  summaryCy: number;
  summaryTopW: number;
  summaryTopH: number;
}

const STEP_TAB_INDEX: Record<ConfigStep, number> = {
  colours: 2,
  wheels: 3,
  interior: 4,
  finish: 5
};

const STEP_NEXT: Record<ConfigStep, ConfigStep | null> = {
  colours: 'wheels',
  wheels: 'interior',
  interior: 'finish',
  finish: null
};

const WIPE_TABLE: Array<[number, number]> = [
  [0, 0],
  [0.03, 0.03],
  [0.086, 0.26],
  [0.157, 0.53],
  [0.229, 0.68],
  [0.3, 0.77],
  [0.371, 0.85],
  [0.443, 0.895],
  [0.57, 0.945],
  [0.72, 0.975],
  [1, 1]
];

const COLOUR_RADIUS_TABLE: Array<[number, number]> = [
  [0, 15],
  [0.25, 64],
  [0.53, 316]
];

const HUB_RADIUS_TABLE: Array<[number, number]> = [
  [0, 9],
  [0.07, 14],
  [0.15, 19],
  [0.22, 25],
  [0.28, 29],
  [0.37, 38],
  [0.43, 62],
  [0.52, 110],
  [0.58, 200],
  [0.65, 330]
];

const MAT_RADIUS_TABLE: Array<[number, number]> = [
  [0, 2.6],
  [0.15, 5],
  [0.22, 9],
  [0.3, 14],
  [0.39, 21],
  [0.45, 28],
  [0.54, 40],
  [0.62, 57],
  [0.69, 80],
  [0.77, 130],
  [0.84, 190],
  [0.92, 260],
  [0.99, 350]
];

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const outCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
const inOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const inOutQuart = (t: number): number => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);

// Exact cubic-bezier(.6, 0, .2, 1) solver via Newton-Raphson
function tickerBezier(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * 0.6;
  const bx = 3 * (0.2 - 0.6) - cx;
  const ax = 1 - cx - bx;
  const cy = 0;
  const by = 3 * 1 - cy;
  const ay = 1 - cy - by;
  let t = x;
  for (let i = 0; i < 6; i++) {
    const xt = ((ax * t + bx) * t + cx) * t - x;
    const dx = (3 * ax * t + 2 * bx) * t + cx;
    if (Math.abs(dx) < 1e-6) break;
    t = clamp(t - xt / dx, 0, 1);
  }
  return ((ay * t + by) * t + cy) * t;
}

function wipeEase(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  for (let i = 0; i < WIPE_TABLE.length - 1; i++) {
    const [t0, v0] = WIPE_TABLE[i];
    const [t1, v1] = WIPE_TABLE[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * f;
    }
  }
  return 1;
}

function sampleLogTable(table: Array<[number, number]>, sec: number): number {
  if (sec <= table[0][0]) return table[0][1];
  const last = table[table.length - 1];
  if (sec >= last[0]) return last[1];
  for (let i = 0; i < table.length - 1; i++) {
    const [t0, r0] = table[i];
    const [t1, r1] = table[i + 1];
    if (sec >= t0 && sec <= t1) {
      const f = (sec - t0) / (t1 - t0);
      return Math.exp(Math.log(r0) + (Math.log(r1) - Math.log(r0)) * f);
    }
  }
  return last[1];
}

function makeArrowSvg(size: number, strokeWidth = 1.5): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M4 12H20M20 12L14 6M20 12L14 18');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', String(strokeWidth));
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  return svg;
}

function loadCorsImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load configurator image: ${url}`));
    img.src = url;
  });
}

function canvasToBlobUrl(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          resolve(canvas.toDataURL(mime, quality));
        }
      },
      mime,
      quality
    );
  });
}

/**
 * Four-Step Sports-Car Configurator UI (Garden GT — Bengaluru Track Edition):
 * - 100% rAF tween engine using performance.now(), zero external libraries, zero innerHTML.
 * - Direct Higgsfield assets processed in-browser via canvas (levels clip on side views,
 *   red-caliper separation & 7x7 max dilation on wheels, 300x300 thumbs, 240x240 material swatches).
 * - Circle-reveal paint swaps, 2.23x wheel zoom + landing spin + motion-blur wheel swap,
 *   hub-origin cabin circle reveal + close-up dot-grow material swaps, and pale Finish wipe-in!
 * - Clicking "Drive in City →" spawns & enters the configured 3D Garden GT in Bengaluru.
 */
export class CarConfiguratorUI {
  public isOpen = false;
  public onDriveCar?: (config: CarBuildConfig) => void;
  public onClose?: () => void;

  private rootEl: HTMLDivElement;
  private appEl!: HTMLDivElement;
  private loaderEl!: HTMLDivElement;
  private darkEl!: HTMLDivElement;
  private lightEl!: HTMLDivElement;
  private darkHeader!: HTMLElement;
  private lightHeader!: HTMLElement;
  private darkPill!: HTMLDivElement;
  private lightPill!: HTMLDivElement;
  private darkTabs: HTMLButtonElement[] = [];
  private lightTabs: HTMLButtonElement[] = [];
  private worldEl!: HTMLDivElement;
  private layersEl!: HTMLDivElement;
  private paintLayers: HTMLDivElement[] = [];
  private paintSideImgs: HTMLImageElement[] = [];
  private rimboxEl!: HTMLDivElement;
  private wheelSlots: Array<{
    slotEl: HTMLDivElement;
    dipEl: HTMLDivElement;
    stacks: Array<{ stackEl: HTMLDivElement; rimImg: HTMLImageElement; calImg: HTMLImageElement }>;
  }> = [];
  private tickerEl!: HTMLDivElement;
  private trackEl!: HTMLDivElement;
  private tickerItems: HTMLButtonElement[] = [];
  private arrowEl!: HTMLDivElement;
  private wheelCardsEl!: HTMLDivElement;
  private wheelCardBtns: HTMLButtonElement[] = [];
  private wheelCardThumbImgs: HTMLImageElement[] = [];
  private interiorEl!: HTMLDivElement;
  private frameEl!: HTMLDivElement;
  private interiorShots: HTMLDivElement[] = [];
  private interiorImgs: HTMLImageElement[] = [];
  private matCardsEl!: HTMLDivElement;
  private matCardBtns: HTMLButtonElement[] = [];
  private matCardSwatches: Array<[HTMLDivElement, HTMLDivElement]> = [];
  private topboxEl!: HTMLDivElement;
  private topImgs: HTMLImageElement[] = [];
  private specsEl!: HTMLDivElement;
  private specColourText!: HTMLSpanElement;
  private specColourDot!: HTMLSpanElement;
  private specWheelText!: HTMLSpanElement;
  private specWheelThumb!: HTMLImageElement;
  private specMatText!: HTMLSpanElement;
  private specMatSwatchA!: HTMLDivElement;
  private specMatSwatchB!: HTMLDivElement;

  private config: CarBuildConfig;
  private step: ConfigStep = 'colours';
  private assets: ProcessedAssetBundle | null = null;
  private assetsPromise: Promise<ProcessedAssetBundle> | null = null;
  private assetsReady = false;

  // Animation state
  private zoom = 0;
  private push = 0;
  private tickerPos = 0;
  private rimAngle = 0;
  private activeFraming: 0 | 1 | 2 = 0;
  private paintZ = 2;
  private shotZ = 2;
  private metrics!: LayoutMetrics;

  // Request queue (1-deep, never dropped)
  private busy = false;
  private queued: QueuedRequest | null = null;
  private lastStepGestureMs = 0;

  // Wheel gesture recognition state
  private wheelLastEventMs = 0;
  private wheelGestureStartMs = 0;
  private wheelLastDir = 0;
  private wheelLastMag = 0;
  private touchStartX = 0;
  private touchStartY = 0;

  // Arrow cursor easing state
  private ptrX = 0;
  private ptrY = 0;
  private curX = 0;
  private curY = 0;
  private curAngle = 0;
  private curVis = 0;
  private arrowGhost = 1;
  private pointerInside = false;
  private rafCursorId = 0;
  private landingSpinCancel: (() => void) | null = null;
  private activeTweens = new Set<() => void>();

  constructor(initialConfig: CarBuildConfig = DEFAULT_CAR_CONFIG) {
    this.config = { ...initialConfig };
    this.tickerPos = this.config.paintIndex;

    this.rootEl = document.getElementById('car-config-modal') as HTMLDivElement;
    if (!this.rootEl) {
      this.rootEl = el('div', { id: 'car-config-modal', className: 'vanta-root hidden' });
      document.body.appendChild(this.rootEl);
    }

    this.buildDOM();
    this.bindEvents();
  }

  public getConfig(): CarBuildConfig {
    return { ...this.config };
  }

  public setOpen(open: boolean): void {
    if (this.isOpen === open) return;
    this.isOpen = open;
    this.rootEl.classList.toggle('hidden', !open);

    if (open) {
      this.cancelAllTweens();
      this.busy = false;
      this.queued = null;
      this.step = 'colours';
      this.zoom = 0;
      this.push = 0;
      this.rimAngle = 0;
      this.tickerPos = this.config.paintIndex;
      this.activeFraming = 0;
      this.recomputeLayout();
      this.resetVisualStateToColours();
      this.startCursorLoop();
      void this.ensureAssetsAndReveal();
    } else {
      this.cancelAllTweens();
      if (this.rafCursorId) {
        cancelAnimationFrame(this.rafCursorId);
        this.rafCursorId = 0;
      }
      this.appEl.classList.remove('ready');
    }
  }

  private cancelAllTweens(): void {
    if (this.landingSpinCancel) {
      this.landingSpinCancel();
      this.landingSpinCancel = null;
    }
    for (const cancel of Array.from(this.activeTweens)) {
      cancel();
    }
    this.activeTweens.clear();
  }

  /**
   * Core requestAnimationFrame tween helper driven purely by performance.now().
   */
  private tween(
    durationSec: number,
    onUpdate: (t: number, elapsedSec: number) => void,
    delaySec = 0
  ): Promise<void> {
    return new Promise((resolve) => {
      const startAt = performance.now() + delaySec * 1000;
      const durMs = Math.max(1, durationSec * 1000);
      let raf = 0;
      let cancelled = false;
      const cancel = () => {
        if (cancelled) return;
        cancelled = true;
        cancelAnimationFrame(raf);
        this.activeTweens.delete(cancel);
        resolve();
      };
      this.activeTweens.add(cancel);

      const frame = (now: number) => {
        if (cancelled) return;
        const elapsedMs = now - startAt;
        if (elapsedMs < 0) {
          raf = requestAnimationFrame(frame);
          return;
        }
        const t = clamp(elapsedMs / durMs, 0, 1);
        onUpdate(t, Math.min(durationSec, elapsedMs / 1000));
        if (t < 1) {
          raf = requestAnimationFrame(frame);
        } else {
          this.activeTweens.delete(cancel);
          resolve();
        }
      };
      raf = requestAnimationFrame(frame);
    });
  }

  private buildDOM(): void {
    clearChildren(this.rootEl);

    this.loaderEl = el(
      'div',
      { className: 'vanta-loader' },
      el('div', { className: 'vanta-loader-ring' }),
      el('div', { className: 'vanta-loader-text', text: 'PREPARING STUDIO CAR CONFIGURATOR…' })
    );

    // ---- DARK SCENE ----
    const darkHeaderPack = this.buildHeader('dark');
    this.darkHeader = darkHeaderPack.header;
    this.darkPill = darkHeaderPack.pill;
    this.darkTabs = darkHeaderPack.tabs;

    // 4 Paint Side Layers
    this.layersEl = el('div', { className: 'vanta-layers' });
    this.paintLayers = [];
    this.paintSideImgs = [];
    CAR_PAINTS.forEach((paint, idx) => {
      const img = el('img', {
        className: 'vanta-car-img',
        attrs: { alt: `Garden GT ${paint.name} side view`, draggable: 'false' }
      });
      const carbox = el('div', { className: 'vanta-carbox' }, img);
      const layer = el(
        'div',
        {
          className: 'vanta-paint-layer',
          style: { background: paint.stage, zIndex: idx === this.config.paintIndex ? '2' : '1' }
        },
        carbox
      );
      this.paintLayers.push(layer);
      this.paintSideImgs.push(img);
      this.layersEl.appendChild(layer);
    });

    // Wheel Rimbox Overlay (rear & front slots)
    this.rimboxEl = el('div', { className: 'vanta-carbox vanta-rimbox' });
    this.wheelSlots = [];
    const slotDefs = [
      { cls: 'rear', cx: 903, cy: 1333 },
      { cls: 'front', cx: 2920, cy: 1333 }
    ];
    const discR = (220 * 340) / 322;
    for (const sd of slotDefs) {
      const dipEl = el('div', { className: 'vanta-dip' });
      const stacks: Array<{ stackEl: HTMLDivElement; rimImg: HTMLImageElement; calImg: HTMLImageElement }> = [];
      const slotEl = el(
        'div',
        {
          className: `vanta-slot vanta-slot-${sd.cls}`,
          style: {
            left: `${((sd.cx - discR) / 3840) * 100}%`,
            top: `${((sd.cy - discR) / 2160) * 100}%`,
            width: `${((2 * discR) / 3840) * 100}%`,
            height: `${((2 * discR) / 2160) * 100}%`
          }
        },
        dipEl
      );
      CAR_WHEELS.forEach((wDef, wIdx) => {
        const rimImg = el('img', {
          className: 'vanta-rim',
          attrs: { alt: `${wDef.name} rim`, draggable: 'false' }
        });
        const calImg = el('img', {
          className: 'vanta-cal',
          attrs: { alt: '', draggable: 'false' }
        });
        const stackEl = el(
          'div',
          {
            className: 'vanta-rs',
            style: { opacity: wIdx === this.config.wheelIndex ? '1' : '0' }
          },
          rimImg,
          calImg
        );
        stacks.push({ stackEl, rimImg, calImg });
        slotEl.appendChild(stackEl);
      });
      this.wheelSlots.push({ slotEl, dipEl, stacks });
      this.rimboxEl.appendChild(slotEl);
    }

    this.worldEl = el('div', { className: 'vanta-world' }, this.layersEl, this.rimboxEl);

    // Colour Ticker
    this.trackEl = el('div', { className: 'vanta-track' });
    this.tickerItems = [];
    CAR_PAINTS.forEach((paint, idx) => {
      const item = el(
        'button',
        {
          className: `vanta-tk${idx < CAR_PAINTS.length - 1 ? ' has-sep' : ''}`,
          attrs: { type: 'button', 'data-paint-idx': String(idx) },
          onClick: (e: MouseEvent) => {
            e.stopPropagation();
            if (this.step === 'colours' && idx !== this.config.paintIndex) {
              this.enqueue({ type: 'colour', index: idx });
            }
          }
        },
        el('span', { className: 'vanta-tk-num', text: paint.num }),
        el('span', { className: 'vanta-tk-name', text: paint.name }),
        el('span', { className: 'vanta-tk-dot', style: { background: paint.dot } })
      );
      this.tickerItems.push(item);
      this.trackEl.appendChild(item);
    });
    this.tickerEl = el('div', { className: 'vanta-ticker' }, this.trackEl);

    // Orange-Red Pointer Arrow Cursor
    this.arrowEl = el('div', { className: 'vanta-arrow' });
    this.arrowEl.appendChild(makeArrowSvg(28, 1.6));

    // Wheel Cards (3)
    this.wheelCardsEl = el('div', { className: 'vanta-wheel-cards' });
    this.wheelCardBtns = [];
    this.wheelCardThumbImgs = [];
    CAR_WHEELS.forEach((wDef, idx) => {
      const thumb = el('img', {
        className: 'vanta-wc-thumb',
        attrs: { alt: wDef.name, draggable: 'false' }
      });
      const btn = el(
        'button',
        {
          className: `vanta-wc${idx === this.config.wheelIndex ? ' is-selected' : ''}`,
          attrs: { type: 'button', 'data-wheel-idx': String(idx) },
          onClick: (e: MouseEvent) => {
            e.stopPropagation();
            if (this.step === 'wheels' && idx !== this.config.wheelIndex) {
              this.enqueue({ type: 'wheel', index: idx });
            }
          }
        },
        el(
          'div',
          { className: 'vanta-wc-text' },
          el(
            'div',
            { className: 'vanta-wc-title' },
            el('span', { className: 'vanta-wc-num', text: wDef.num }),
            el('span', { text: wDef.name })
          ),
          el('div', { className: 'vanta-wc-sub', text: wDef.subtitle })
        ),
        thumb
      );
      this.wheelCardBtns.push(btn);
      this.wheelCardThumbImgs.push(thumb);
      this.wheelCardsEl.appendChild(btn);
    });

    // Interior Stage (5 shots inside #frame)
    this.frameEl = el('div', { className: 'vanta-frame' });
    this.interiorShots = [];
    this.interiorImgs = [];
    CAR_INTERIORS.forEach((mat, idx) => {
      const img = el('img', {
        className: 'vanta-shot-img',
        attrs: { alt: mat.fullName, draggable: 'false' }
      });
      const shot = el(
        'div',
        {
          className: 'vanta-shot',
          style: { zIndex: idx === this.config.interiorIndex ? '2' : '1' }
        },
        img
      );
      this.interiorShots.push(shot);
      this.interiorImgs.push(img);
      this.frameEl.appendChild(shot);
    });
    this.interiorEl = el('div', { className: 'vanta-interior' }, this.frameEl);

    // Interior Material Cards (5)
    this.matCardsEl = el('div', { className: 'vanta-mat-cards' });
    this.matCardBtns = [];
    this.matCardSwatches = [];
    CAR_INTERIORS.forEach((mat, idx) => {
      const swL = el('div', { className: 'vanta-sw-l' });
      const swR = el('div', { className: 'vanta-sw-r' });
      const btn = el(
        'button',
        {
          className: `vanta-mc${idx === this.config.interiorIndex ? ' is-selected' : ''}`,
          attrs: { type: 'button', 'data-mat-idx': String(idx) },
          onClick: (e: MouseEvent) => {
            e.stopPropagation();
            if (this.step === 'interior' && idx !== this.config.interiorIndex) {
              this.enqueue({ type: 'mat', index: idx });
            }
          }
        },
        el(
          'div',
          { className: 'vanta-mc-title' },
          el('div', { text: `${mat.num} ${mat.line1}` }),
          el('div', { text: mat.line2 })
        ),
        el('div', { className: 'vanta-mc-swatch' }, swL, swR)
      );
      this.matCardBtns.push(btn);
      this.matCardSwatches.push([swL, swR]);
      this.matCardsEl.appendChild(btn);
    });

    this.darkEl = el(
      'div',
      { className: 'vanta-dark' },
      this.darkHeader,
      this.worldEl,
      this.tickerEl,
      this.wheelCardsEl,
      this.interiorEl,
      this.matCardsEl,
      this.arrowEl
    );

    // ---- LIGHT FINISH SUMMARY PANEL ----
    const lightHeaderPack = this.buildHeader('light');
    this.lightHeader = lightHeaderPack.header;
    this.lightPill = lightHeaderPack.pill;
    this.lightTabs = lightHeaderPack.tabs;

    this.topboxEl = el('div', { className: 'vanta-topbox' });
    this.topImgs = [];
    CAR_PAINTS.forEach((paint, idx) => {
      const img = el('img', {
        className: 'vanta-top-img',
        style: { opacity: idx === this.config.paintIndex ? '1' : '0' },
        attrs: { alt: `Garden GT ${paint.name} top view`, draggable: 'false' }
      });
      this.topImgs.push(img);
      this.topboxEl.appendChild(img);
    });

    this.specColourText = el('span', { text: CAR_PAINTS[this.config.paintIndex].name });
    this.specColourDot = el('span', { className: 'vanta-spec-dot' });
    this.specWheelText = el('span', { text: CAR_WHEELS[this.config.wheelIndex].name });
    this.specWheelThumb = el('img', { className: 'vanta-spec-wthumb', attrs: { alt: 'Selected wheel' } });
    this.specMatText = el('span', { text: CAR_INTERIORS[this.config.interiorIndex].fullName });
    this.specMatSwatchA = el('div', { className: 'vanta-sw-l' });
    this.specMatSwatchB = el('div', { className: 'vanta-sw-r' });

    this.specsEl = el(
      'div',
      { className: 'vanta-specs' },
      el(
        'div',
        { className: 'vanta-spec-card' },
        el('div', { className: 'vanta-spec-label', text: 'TOP SPEED' }),
        el(
          'div',
          { className: 'vanta-spec-val' },
          '245 km/h ',
          el('span', { className: 'vanta-spec-sub', text: '(est.)' })
        )
      ),
      el(
        'div',
        { className: 'vanta-spec-card' },
        el('div', { className: 'vanta-spec-label', text: 'UPGRADES' }),
        el('div', { className: 'vanta-spec-val', text: 'Track Handling Package' }),
        el('div', { className: 'vanta-spec-sub', text: '+15% accel / +20% grip' })
      ),
      el(
        'div',
        { className: 'vanta-spec-card vanta-spec-row' },
        el(
          'div',
          {},
          el('div', { className: 'vanta-spec-label', text: 'COLOUR' }),
          el('div', { className: 'vanta-spec-val' }, this.specColourText)
        ),
        this.specColourDot
      ),
      el(
        'div',
        { className: 'vanta-spec-card vanta-spec-row' },
        el(
          'div',
          {},
          el('div', { className: 'vanta-spec-label', text: 'WHEELS' }),
          el('div', { className: 'vanta-spec-val' }, this.specWheelText)
        ),
        this.specWheelThumb
      ),
      el(
        'div',
        { className: 'vanta-spec-card vanta-spec-span2 vanta-spec-row' },
        el(
          'div',
          {},
          el('div', { className: 'vanta-spec-label', text: 'INTERIOR' }),
          el('div', { className: 'vanta-spec-val' }, this.specMatText)
        ),
        el('div', { className: 'vanta-spec-swatch' }, this.specMatSwatchA, this.specMatSwatchB)
      )
    );

    this.lightEl = el(
      'div',
      { className: 'vanta-light' },
      this.lightHeader,
      this.topboxEl,
      this.specsEl
    );

    this.appEl = el('div', { className: 'vanta-app' }, this.darkEl, this.lightEl);
    this.rootEl.append(this.loaderEl, this.appEl);
  }

  private buildHeader(theme: 'dark' | 'light'): {
    header: HTMLElement;
    pill: HTMLDivElement;
    tabs: HTMLButtonElement[];
  } {
    const brand = el('button', {
      className: 'vanta-brand',
      text: 'GARDEN GT',
      attrs: { type: 'button', title: 'Exit Car Configurator (Esc)' },
      onClick: () => {
        this.setOpen(false);
        this.onClose?.();
      }
    });

    const pill = el('div', { className: 'vanta-pill' });
    const tabDefs: Array<{ label: string; step: ConfigStep | null }> = [
      { label: 'Power', step: null },
      { label: 'Aero', step: null },
      { label: 'Colours', step: 'colours' },
      { label: 'Wheels', step: 'wheels' },
      { label: 'Interior', step: 'interior' },
      { label: 'Finish', step: 'finish' }
    ];

    const tabs: HTMLButtonElement[] = [];
    const tabBar = el('div', { className: 'vanta-tabbar' }, pill);
    for (const td of tabDefs) {
      const btn = el('button', {
        className: `vanta-tab${td.step ? '' : ' is-inert'}${td.step === 'colours' ? ' is-active' : ''}`,
        text: td.label,
        attrs: { type: 'button', 'data-step': td.step || '' },
        onClick: (e: MouseEvent) => {
          e.stopPropagation();
          if (td.step && td.step !== this.step) {
            this.enqueue({ type: 'step', step: td.step });
          }
        }
      });
      tabs.push(btn);
      tabBar.appendChild(btn);
    }

    const price = el('div', { className: 'vanta-price', text: '₹ 1,89,000' });

    const cta = el(
      'button',
      {
        id: theme === 'light' ? 'btn-vanta-drive' : 'btn-vanta-next',
        className: `vanta-next ${theme === 'light' ? 'is-checkout' : ''}`,
        attrs: { type: 'button' },
        onClick: (e: MouseEvent) => {
          e.stopPropagation();
          if (theme === 'light') {
            const chosen = { ...this.config };
            this.setOpen(false);
            this.onDriveCar?.(chosen);
          } else {
            const next = STEP_NEXT[this.step];
            if (next) this.enqueue({ type: 'step', step: next });
          }
        }
      },
      el('span', { text: theme === 'light' ? 'Drive in City' : 'Next step' }),
      makeArrowSvg(12, 1.8)
    );

    const header = el('header', { className: `vanta-header vanta-header-${theme}` }, brand, tabBar, price, cta);
    return { header, pill, tabs };
  }

  private async ensureAssetsAndReveal(): Promise<void> {
    if (!this.assetsReady) {
      this.loaderEl.classList.remove('hidden');
      this.appEl.classList.remove('ready');
      try {
        if (!this.assetsPromise) {
          this.assetsPromise = this.buildProcessedAssets();
        }
        const bundle = await this.assetsPromise;
        this.assets = bundle;
        await this.attachAndDecodeAssets(bundle);
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
        this.assetsReady = true;
      } catch (err) {
        console.error('CarConfigurator asset build error:', err);
        this.loaderEl.textContent = 'Unable to load car configurator assets. Tap GARDEN GT or Esc to return.';
        return;
      }
    }

    if (!this.isOpen) return;
    this.recomputeLayout();
    this.syncSummaryDOM();
    this.loaderEl.classList.add('hidden');
    requestAnimationFrame(() => {
      if (this.isOpen) this.appEl.classList.add('ready');
    });
  }

  private async buildProcessedAssets(): Promise<ProcessedAssetBundle> {
    // 1. Load all side views, wheel sheet, and interiors concurrently from images.higgs.ai
    const sideWidth = window.innerWidth <= 600 ? 1920 : 3840;
    const sideImgsPromise = Promise.all(CAR_PAINTS.map((p) => loadCorsImage(higgsProxy(p.sideUrl, sideWidth))));
    const wheelSheetPromise = loadCorsImage(higgsProxy(CAR_WHEEL_SHEET_URL, 2688));
    const interiorUrls = CAR_INTERIORS.map((m) => higgsProxy(m.url, 2688));
    const interiorImgsPromise = Promise.all(interiorUrls.map((u) => loadCorsImage(u)));
    const topUrls = CAR_PAINTS.map((p) => higgsProxy(p.topUrl, 2000));

    const [sideImgs, wheelSheet, interiorImgs] = await Promise.all([
      sideImgsPromise,
      wheelSheetPromise,
      interiorImgsPromise
    ]);

    // Precompute levels lookup: round((v - 10) * 255 / 245) clamped 0..255
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      lut[v] = clamp(Math.round(((v - 10) * 255) / 245), 0, 255);
    }

    // Process each side view onto canvas -> JPEG 0.92 blob URL
    const sideUrls: string[] = [];
    for (const img of sideImgs) {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const idata = ctx.getImageData(0, 0, c.width, c.height);
        const d = idata.data;
        for (let i = 0; i < d.length; i += 4) {
          d[i] = lut[d[i]];
          d[i + 1] = lut[d[i + 1]];
          d[i + 2] = lut[d[i + 2]];
        }
        ctx.putImageData(idata, 0, 0);
      }
      sideUrls.push(await canvasToBlobUrl(c, 'image/jpeg', 0.92));
    }

    // Process 3 wheels from wheel sheet (680x680 rim + caliper separation, 300x300 thumb)
    const sheetScale = wheelSheet.naturalWidth / 2688;
    const wheels: ProcessedWheelAsset[] = [];
    for (const wDef of CAR_WHEELS) {
      const cx = wDef.hubX * sheetScale;
      const cy = wDef.hubY * sheetScale;

      // Rim + Caliper crop (680x680)
      const sz = 680;
      const half = 340;
      const srcHalf = half * sheetScale;
      const srcC = document.createElement('canvas');
      srcC.width = sz;
      srcC.height = sz;
      const sctx = srcC.getContext('2d')!;
      sctx.drawImage(wheelSheet, cx - srcHalf, cy - srcHalf, srcHalf * 2, srcHalf * 2, 0, 0, sz, sz);
      const srcData = sctx.getImageData(0, 0, sz, sz).data;

      // Compute raw redness per pixel: clamp((R - 1.5*max(G,B) - 25) / 40, 0, 1)
      const redRaw = new Float32Array(sz * sz);
      for (let i = 0, p = 0; i < srcData.length; i += 4, p++) {
        const r = srcData[i];
        const g = srcData[i + 1];
        const b = srcData[i + 2];
        const val = (r - 1.5 * (g > b ? g : b) - 25) / 40;
        redRaw[p] = val <= 0 ? 0 : val >= 1 ? 1 : val;
      }

      // 7x7 max dilation weighted by 1 - 0.12 * max(|dx|, |dy|)
      const redGrown = new Float32Array(sz * sz);
      for (let y = 0; y < sz; y++) {
        const yMin = Math.max(0, y - 3);
        const yMax = Math.min(sz - 1, y + 3);
        for (let x = 0; x < sz; x++) {
          const xMin = Math.max(0, x - 3);
          const xMax = Math.min(sz - 1, x + 3);
          let best = 0;
          for (let ny = yMin; ny <= yMax; ny++) {
            const dy = Math.abs(ny - y);
            const rowOff = ny * sz;
            for (let nx = xMin; nx <= xMax; nx++) {
              const rVal = redRaw[rowOff + nx];
              if (rVal <= 0) continue;
              const dx = Math.abs(nx - x);
              const w = 1 - 0.12 * (dx > dy ? dx : dy);
              const cand = rVal * w;
              if (cand > best) best = cand;
            }
          }
          redGrown[y * sz + x] = best;
        }
      }

      const rimC = document.createElement('canvas');
      rimC.width = sz;
      rimC.height = sz;
      const rCtx = rimC.getContext('2d')!;
      const rimImgData = rCtx.createImageData(sz, sz);

      const calC = document.createElement('canvas');
      calC.width = sz;
      calC.height = sz;
      const cCtx = calC.getContext('2d')!;
      const calImgData = cCtx.createImageData(sz, sz);

      const rd = rimImgData.data;
      const cd = calImgData.data;

      for (let y = 0; y < sz; y++) {
        const dy = y - half;
        for (let x = 0; x < sz; x++) {
          const dx = x - half;
          const dist = Math.hypot(dx, dy);
          const roundA = clamp((330 - dist) / 6, 0, 1);
          const p = y * sz + x;
          const i = p * 4;
          const gRed = redGrown[p];
          const sr = srcData[i];
          const sg = srcData[i + 1];
          const sb = srcData[i + 2];

          // Rotating rim: blend toward dark disc grey rgb(34,33,34) by grown redness
          rd[i] = Math.round(sr + (34 - sr) * gRed);
          rd[i + 1] = Math.round(sg + (33 - sg) * gRed);
          rd[i + 2] = Math.round(sb + (34 - sb) * gRed);
          rd[i + 3] = Math.round(roundA * 255);

          // Static caliper: original pixels, alpha = roundAlpha * grownRedness
          cd[i] = sr;
          cd[i + 1] = sg;
          cd[i + 2] = sb;
          cd[i + 3] = Math.round(roundA * gRed * 255);
        }
      }
      rCtx.putImageData(rimImgData, 0, 0);
      cCtx.putImageData(calImgData, 0, 0);

      // Thumbnail (780x780 round alpha -> 300x300 high smoothing WebP)
      const tSrcSz = 780;
      const tHalf = 390;
      const tSrcHalf = tHalf * sheetScale;
      const tSrcC = document.createElement('canvas');
      tSrcC.width = tSrcSz;
      tSrcC.height = tSrcSz;
      const tsCtx = tSrcC.getContext('2d')!;
      tsCtx.drawImage(wheelSheet, cx - tSrcHalf, cy - tSrcHalf, tSrcHalf * 2, tSrcHalf * 2, 0, 0, tSrcSz, tSrcSz);
      const tsData = tsCtx.getImageData(0, 0, tSrcSz, tSrcSz);
      const td = tsData.data;
      for (let y = 0; y < tSrcSz; y++) {
        const dy = y - tHalf;
        for (let x = 0; x < tSrcSz; x++) {
          const dx = x - tHalf;
          const a = clamp((382 - Math.hypot(dx, dy)) / 4, 0, 1);
          td[(y * tSrcSz + x) * 4 + 3] = Math.round(a * 255);
        }
      }
      tsCtx.putImageData(tsData, 0, 0);

      const thumbC = document.createElement('canvas');
      thumbC.width = 300;
      thumbC.height = 300;
      const thCtx = thumbC.getContext('2d')!;
      thCtx.imageSmoothingEnabled = true;
      thCtx.imageSmoothingQuality = 'high';
      thCtx.drawImage(tSrcC, 0, 0, 300, 300);

      wheels.push({
        rimUrl: await canvasToBlobUrl(rimC, 'image/webp', 0.9),
        caliperUrl: await canvasToBlobUrl(calC, 'image/webp', 0.9),
        thumbUrl: await canvasToBlobUrl(thumbC, 'image/webp', 0.9)
      });
    }

    // Material swatches: 700x700 at (380, 560) scaled by naturalWidth / 2688 -> 240x240
    const swatchUrls: string[] = [];
    for (const img of interiorImgs) {
      const sc = img.naturalWidth / 2688;
      const scC = document.createElement('canvas');
      scC.width = 240;
      scC.height = 240;
      const scCtx = scC.getContext('2d')!;
      scCtx.imageSmoothingEnabled = true;
      scCtx.imageSmoothingQuality = 'high';
      scCtx.drawImage(img, 380 * sc, 560 * sc, 700 * sc, 700 * sc, 0, 0, 240, 240);
      swatchUrls.push(await canvasToBlobUrl(scC, 'image/webp', 0.9));
    }

    return { sideUrls, topUrls, interiorUrls, swatchUrls, wheels };
  }

  private async attachAndDecodeAssets(b: ProcessedAssetBundle): Promise<void> {
    const imgs: HTMLImageElement[] = [];

    b.sideUrls.forEach((url, i) => {
      this.paintSideImgs[i].src = url;
      imgs.push(this.paintSideImgs[i]);
    });
    b.topUrls.forEach((url, i) => {
      this.topImgs[i].src = url;
      imgs.push(this.topImgs[i]);
    });
    b.interiorUrls.forEach((url, i) => {
      this.interiorImgs[i].src = url;
      imgs.push(this.interiorImgs[i]);
    });
    b.wheels.forEach((w, wIdx) => {
      this.wheelCardThumbImgs[wIdx].src = w.thumbUrl;
      imgs.push(this.wheelCardThumbImgs[wIdx]);
      for (const slot of this.wheelSlots) {
        slot.stacks[wIdx].rimImg.src = w.rimUrl;
        slot.stacks[wIdx].calImg.src = w.caliperUrl;
        imgs.push(slot.stacks[wIdx].rimImg, slot.stacks[wIdx].calImg);
      }
    });
    b.swatchUrls.forEach((url, mIdx) => {
      const [swL, swR] = this.matCardSwatches[mIdx];
      swL.style.backgroundImage = `url("${url}")`;
      swR.style.backgroundImage = `url("${url}")`;
    });

    await Promise.all(
      imgs.map((img) =>
        img.decode ? img.decode().catch(() => undefined) : Promise.resolve()
      )
    );
  }

  private recomputeLayout(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mob = vw <= 600;
    const tab = vw <= 1100;
    const hdr = this.darkHeader.getBoundingClientRect().bottom || (mob ? 98 : tab ? 114 : 100);

    const avail = mob ? 0.36 * vh : tab ? 0.34 * vh : 0.42 * vh;
    const carW = Math.min((mob ? 0.94 : tab ? 0.8 : 0.55) * vw, (avail * 3296) / 961);
    const k = carW / 3296;
    const boxW = 3840 * k;
    const boxH = 2160 * k;
    const cy = mob ? hdr + 0.38 * (vh - hdr) : tab ? hdr + 0.43 * (vh - hdr) : 0.46 * vh;
    const boxLeft = vw / 2 - 1878 * k;
    const boxTop = cy - 1104 * k;
    const oy = boxTop + 1601 * k;
    const hubX = boxLeft + 2920 * k;
    const hubY = boxTop + 1333 * k;
    const target = tab ? 0.5 * vw : 0.36 * vw;
    const ox = (2.23 * hubX - target) / 1.23;
    const spacing = mob ? 130 : 242;
    const slide = tab ? 0.16 * vw : 0.3125 * vw;

    // Summary top-down car geometry
    const sumCarW = mob ? 0.86 * vw : tab ? Math.min(0.7 * vw, vh - hdr) : 0.41 * vw;
    const summaryTopW = sumCarW / ((2476 - 208) / 2688);
    const summaryTopH = (summaryTopW * 1131) / 2000;
    const summaryCx = tab ? 0.5 * vw : 0.305 * vw;
    const summaryCy = tab ? hdr + (mob ? 0.2 : 0.24) * (vh - hdr) + 10 : 0.56 * vh;

    this.metrics = {
      vw,
      vh,
      mob,
      tab,
      hdr,
      k,
      carW,
      boxW,
      boxH,
      boxLeft,
      boxTop,
      cy,
      oy,
      ox,
      hubX,
      hubY,
      rimRadius: 220 * k,
      spacing,
      slide,
      summaryCx,
      summaryCy,
      summaryTopW,
      summaryTopH
    };

    // Apply box placement to all 4 paint layers + rimbox
    const applyCarbox = (box: HTMLElement) => {
      box.style.left = `${boxLeft}px`;
      box.style.top = `${boxTop}px`;
      box.style.width = `${boxW}px`;
      box.style.height = `${boxH}px`;
    };
    this.paintLayers.forEach((layer) => {
      const box = layer.firstElementChild as HTMLElement | null;
      if (box) applyCarbox(box);
    });
    applyCarbox(this.rimboxEl);

    // Ticker vertical placement & item coordinates
    const tickerTop = Math.min(
      mob ? vh - 110 : vh - 130,
      mob ? oy + 60 : tab ? oy + 70 : vh * 0.57 + Math.max(0, oy - 0.57 * vh) + 40
    );
    this.tickerEl.style.top = `${tickerTop}px`;
    this.tickerItems.forEach((item, idx) => {
      item.style.left = `${idx * spacing}px`;
    });
    this.applyTickerTransform(this.tickerPos);

    // Wheel cards desktop position (tablet/mobile handled via CSS)
    if (!tab) {
      this.wheelCardsEl.style.top = `${Math.max(hdr + 20, 0.5 * vh - 176)}px`;
    } else {
      this.wheelCardsEl.style.top = '';
    }

    // Summary top-down box & specs positioning
    const carCenterRatio = (208 + 2476) / 2 / 2688;
    const topBoxLeft = summaryCx - summaryTopW * carCenterRatio;
    const topBoxTop = summaryCy - summaryTopH / 2;
    this.topboxEl.style.left = `${topBoxLeft}px`;
    this.topboxEl.style.top = `${topBoxTop}px`;
    this.topboxEl.style.width = `${summaryTopW}px`;
    this.topboxEl.style.height = `${summaryTopH}px`;

    if (!tab) {
      this.specsEl.style.width = `${0.37 * vw}px`;
      this.specsEl.style.right = `${0.038 * vw}px`;
      this.specsEl.style.top = `${0.56 * vh}px`;
      this.specsEl.style.marginTop = '';
    } else {
      this.specsEl.style.width = '';
      this.specsEl.style.right = '';
      this.specsEl.style.top = '';
      this.specsEl.style.marginTop = `${Math.max(hdr + 140, topBoxTop + summaryTopH + 18)}px`;
    }

    this.applyWorldCamera();
    this.positionPillInstant(this.step);
  }

  private applyWorldCamera(): void {
    const { ox, oy } = this.metrics;
    const s = 1 + 1.23 * this.zoom + this.push;
    this.worldEl.style.transform = `translate(${ox}px, ${oy}px) scale(${s}) translate(${-ox}px, ${-oy}px)`;
  }

  private getLiveHubScreenPos(): { x: number; y: number; rimR: number; scale: number } {
    const { ox, oy, hubX, hubY, rimRadius } = this.metrics;
    const s = 1 + 1.23 * this.zoom + this.push;
    return {
      x: ox + (hubX - ox) * s,
      y: oy + (hubY - oy) * s,
      rimR: rimRadius * s,
      scale: s
    };
  }

  private applyTickerTransform(pos: number): void {
    const { vw, spacing } = this.metrics;
    this.trackEl.style.transform = `translate3d(${vw / 2 - pos * spacing}px, 0, 0)`;
    this.tickerItems.forEach((item, idx) => {
      const d = Math.min(1, Math.abs(idx - pos));
      item.style.opacity = String(1 - 0.62 * d);
      item.style.transform = `scale(${1 - 0.14 * d})`;
      item.classList.toggle('is-centered', d < 0.35);
    });
  }

  private applyRimRotation(deg: number): void {
    this.rimAngle = deg;
    for (const slot of this.wheelSlots) {
      for (const st of slot.stacks) {
        st.rimImg.style.transform = `rotate(${deg}deg)`;
      }
    }
  }

  private applyShotFraming(framing: 0 | 1 | 2): void {
    this.activeFraming = framing;
    for (const shot of this.interiorShots) {
      const img = shot.firstElementChild as HTMLElement | null;
      if (!img) continue;
      if (framing === 0) {
        img.style.transformOrigin = '50% 50%';
        img.style.transform = 'scale(1)';
      } else if (framing === 1) {
        img.style.transformOrigin = '28% 38%';
        img.style.transform = 'scale(1.55)';
      } else {
        img.style.transformOrigin = '72% 62%';
        img.style.transform = 'scale(1.45)';
      }
    }
  }

  private positionPillInstant(step: ConfigStep): void {
    const idx = STEP_TAB_INDEX[step];
    const apply = (tabs: HTMLButtonElement[], pill: HTMLDivElement) => {
      tabs.forEach((t, i) => t.classList.toggle('is-active', i === idx));
      const tab = tabs[idx];
      if (!tab) return;
      pill.style.left = `${tab.offsetLeft}px`;
      pill.style.width = `${tab.offsetWidth}px`;
    };
    apply(this.darkTabs, this.darkPill);
    apply(this.lightTabs, this.lightPill);
  }

  private animatePillTo(step: ConfigStep, delaySec = 0): Promise<void> {
    const idx = STEP_TAB_INDEX[step];
    const startLeftD = parseFloat(this.darkPill.style.left) || this.darkTabs[idx].offsetLeft;
    const startWD = parseFloat(this.darkPill.style.width) || this.darkTabs[idx].offsetWidth;
    const endLeftD = this.darkTabs[idx].offsetLeft;
    const endWD = this.darkTabs[idx].offsetWidth;

    const startLeftL = parseFloat(this.lightPill.style.left) || this.lightTabs[idx].offsetLeft;
    const startWL = parseFloat(this.lightPill.style.width) || this.lightTabs[idx].offsetWidth;
    const endLeftL = this.lightTabs[idx].offsetLeft;
    const endWL = this.lightTabs[idx].offsetWidth;

    this.darkTabs.forEach((t, i) => t.classList.toggle('is-active', i === idx));
    this.lightTabs.forEach((t, i) => t.classList.toggle('is-active', i === idx));

    return this.tween(
      0.6,
      (t) => {
        const e = outCubic(t);
        this.darkPill.style.left = `${startLeftD + (endLeftD - startLeftD) * e}px`;
        this.darkPill.style.width = `${startWD + (endWD - startWD) * e}px`;
        this.lightPill.style.left = `${startLeftL + (endLeftL - startLeftL) * e}px`;
        this.lightPill.style.width = `${startWL + (endWL - startWL) * e}px`;
      },
      delaySec
    );
  }

  private resetVisualStateToColours(): void {
    this.paintZ = 2;
    this.paintLayers.forEach((layer, i) => {
      layer.style.display = i === this.config.paintIndex ? 'block' : 'none';
      layer.style.zIndex = i === this.config.paintIndex ? '2' : '1';
      layer.style.clipPath = 'none';
    });
    this.wheelSlots.forEach((slot) => {
      slot.dipEl.style.opacity = '0';
      slot.stacks.forEach((st, wIdx) => {
        st.stackEl.style.opacity = wIdx === this.config.wheelIndex ? '1' : '0';
        st.rimImg.style.filter = 'none';
        st.calImg.style.filter = 'none';
        st.rimImg.style.transform = 'rotate(0deg)';
      });
    });
    this.tickerEl.style.opacity = '1';
    this.tickerEl.style.pointerEvents = 'auto';
    this.applyTickerTransform(this.config.paintIndex);

    this.wheelCardBtns.forEach((btn, i) => {
      btn.style.opacity = '0';
      btn.style.pointerEvents = 'none';
      btn.classList.toggle('is-selected', i === this.config.wheelIndex);
    });
    this.interiorEl.style.clipPath = 'circle(0px at 50% 50%)';
    this.interiorEl.style.pointerEvents = 'none';
    this.frameEl.style.transform = 'scale(1)';
    this.applyShotFraming(0);
    this.interiorShots.forEach((shot, i) => {
      shot.style.display = i === this.config.interiorIndex ? 'block' : 'none';
      shot.style.zIndex = i === this.config.interiorIndex ? '2' : '1';
      shot.style.clipPath = 'none';
    });
    this.matCardBtns.forEach((btn, i) => {
      btn.style.opacity = '0';
      btn.style.pointerEvents = 'none';
      btn.classList.toggle('is-selected', i === this.config.interiorIndex);
    });
    this.lightEl.style.clipPath = 'inset(0 0 0 100%)';
    this.lightEl.style.pointerEvents = 'none';
    this.applyWorldCamera();
    this.positionPillInstant('colours');
  }

  private syncSummaryDOM(): void {
    const paint = CAR_PAINTS[this.config.paintIndex];
    const wheel = CAR_WHEELS[this.config.wheelIndex];
    const mat = CAR_INTERIORS[this.config.interiorIndex];

    this.topImgs.forEach((img, i) => {
      img.style.opacity = i === this.config.paintIndex ? '1' : '0';
    });
    this.specColourText.textContent = paint.name;
    this.specColourDot.style.background = paint.dot;
    this.specWheelText.textContent = wheel.name;
    if (this.assets) {
      this.specWheelThumb.src = this.assets.wheels[this.config.wheelIndex].thumbUrl;
      const sw = this.assets.swatchUrls[this.config.interiorIndex];
      this.specMatSwatchA.style.backgroundImage = `url("${sw}")`;
      this.specMatSwatchB.style.backgroundImage = `url("${sw}")`;
    }
    this.specMatText.textContent = mat.fullName;
  }

  private enqueue(req: QueuedRequest): void {
    if (!this.assetsReady || !this.isOpen) return;
    if (this.busy) {
      this.queued = req;
      return;
    }
    void this.runRequest(req);
  }

  private async runRequest(req: QueuedRequest): Promise<void> {
    this.busy = true;
    try {
      if (req.type === 'delta' && typeof req.delta === 'number') {
        await this.executeOptionDelta(req.delta);
      } else if (req.type === 'colour' && typeof req.index === 'number') {
        await this.transitionColour(req.index);
      } else if (req.type === 'wheel' && typeof req.index === 'number') {
        await this.transitionWheel(req.index);
      } else if (req.type === 'mat' && typeof req.index === 'number') {
        await this.transitionMaterial(req.index);
      } else if (req.type === 'step' && req.step) {
        await this.transitionStep(req.step);
      }
    } finally {
      this.busy = false;
      const next = this.queued;
      this.queued = null;
      if (next && this.isOpen) {
        void this.runRequest(next);
      }
    }
  }

  private async executeOptionDelta(delta: number): Promise<void> {
    if (this.step === 'colours') {
      const next = clamp(this.config.paintIndex + delta, 0, CAR_PAINTS.length - 1);
      if (next !== this.config.paintIndex) await this.transitionColour(next);
    } else if (this.step === 'wheels') {
      const next = clamp(this.config.wheelIndex + delta, 0, CAR_WHEELS.length - 1);
      if (next !== this.config.wheelIndex) await this.transitionWheel(next);
    } else if (this.step === 'interior') {
      const next = clamp(this.config.interiorIndex + delta, 0, CAR_INTERIORS.length - 1);
      if (next !== this.config.interiorIndex) await this.transitionMaterial(next);
    }
  }

  private async transitionColour(newIdx: number): Promise<void> {
    if (newIdx === this.config.paintIndex) return;
    const oldIdx = this.config.paintIndex;
    this.config.paintIndex = newIdx;

    const { vw, vh, cy } = this.metrics;
    const cx = vw / 2;
    const farthest = Math.max(
      Math.hypot(cx, cy),
      Math.hypot(vw - cx, cy),
      Math.hypot(cx, vh - cy),
      Math.hypot(vw - cx, vh - cy)
    );

    const newLayer = this.paintLayers[newIdx];
    const oldLayer = this.paintLayers[oldIdx];
    const startTicker = this.tickerPos;

    // Arrow ghost: 1 - 0.75 * sin(pi * t) over 0.55s starting at 0.05s
    const arrowP = this.tween(
      0.55,
      (t) => {
        this.arrowGhost = 1 - 0.75 * Math.sin(Math.PI * t);
      },
      0.05
    ).then(() => {
      this.arrowGhost = 1;
    });

    // Ticker glide over 0.62s with cubic-bezier(.6, 0, .2, 1)
    const tickerP = this.tween(0.62, (t) => {
      this.tickerPos = startTicker + (newIdx - startTicker) * tickerBezier(t);
      this.applyTickerTransform(this.tickerPos);
    });

    // Circle reveal after 0.1s delay over 0.53s using log-space radius table
    const circleP = this.tween(
      0.53,
      (t, sec) => {
        if (t === 0 || newLayer.style.display !== 'block') {
          newLayer.style.zIndex = String(++this.paintZ);
          newLayer.style.display = 'block';
        }
        const rReel = sampleLogTable(COLOUR_RADIUS_TABLE, sec);
        const rPx = (rReel / 316) * farthest;
        newLayer.style.clipPath = `circle(${rPx.toFixed(1)}px at ${cx}px ${cy}px)`;
      },
      0.1
    ).then(() => {
      newLayer.style.clipPath = 'none';
      oldLayer.style.display = 'none';
    });

    await Promise.all([arrowP, tickerP, circleP]);
  }

  private startWheelLandingSpin(): void {
    if (this.landingSpinCancel) {
      this.landingSpinCancel();
      this.landingSpinCancel = null;
    }
    const startAt = performance.now();
    const durMs = 3200;
    let raf = 0;
    let cancelled = false;
    const cancel = () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
    this.landingSpinCancel = cancel;

    const tick = (now: number) => {
      if (cancelled || !this.isOpen) return;
      const t = Math.min(3.2, (now - startAt) / 1000);
      const deg =
        t < 0.3
          ? (95 * t * t) / 0.6
          : 14.25 + 95 * (t - 0.3) - (95 * (t - 0.3) * (t - 0.3)) / 5.8;
      this.applyRimRotation(-deg);
      if (now - startAt < durMs) {
        raf = requestAnimationFrame(tick);
      } else {
        this.landingSpinCancel = null;
      }
    };
    raf = requestAnimationFrame(tick);
  }

  private async transitionWheel(newIdx: number): Promise<void> {
    if (newIdx === this.config.wheelIndex) return;
    if (this.landingSpinCancel) {
      this.landingSpinCancel();
      this.landingSpinCancel = null;
    }
    const oldIdx = this.config.wheelIndex;
    this.config.wheelIndex = newIdx;
    this.wheelCardBtns.forEach((btn, i) => btn.classList.toggle('is-selected', i === newIdx));

    const hub = this.getLiveHubScreenPos();
    const b = (hub.rimR / 220) / 0.55;
    const maxBlur = 3.2 * b;
    const startAngle = this.rimAngle;

    // 1. Dip disc pulse: 0 -> 0.85 -> 0 on sin(pi*t) over 0.36s starting 0.05s
    const dipP = this.tween(
      0.36,
      (t) => {
        const op = String(0.85 * Math.sin(Math.PI * t));
        for (const slot of this.wheelSlots) slot.dipEl.style.opacity = op;
      },
      0.05
    ).then(() => {
      for (const slot of this.wheelSlots) slot.dipEl.style.opacity = '0';
    });

    // 2. Old rim spin-up at 1400 deg/s^2 for 0.22s, blur 0 -> 3.2*b, brightness 1 -> 0.3, fade after 60%
    const oldP = this.tween(
      0.22,
      (t, sec) => {
        const ang = startAngle - 0.5 * 1400 * sec * sec;
        const blur = maxBlur * t;
        const bright = 1 - 0.7 * t;
        const op = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
        for (const slot of this.wheelSlots) {
          const st = slot.stacks[oldIdx];
          st.stackEl.style.opacity = String(clamp(op, 0, 1));
          st.rimImg.style.transform = `rotate(${ang}deg)`;
          st.rimImg.style.filter = `blur(${blur.toFixed(2)}px) brightness(${bright.toFixed(2)})`;
          st.calImg.style.filter = `brightness(${bright.toFixed(2)})`;
        }
      },
      0.12
    ).then(() => {
      for (const slot of this.wheelSlots) {
        const st = slot.stacks[oldIdx];
        st.stackEl.style.opacity = '0';
        st.rimImg.style.filter = 'none';
        st.calImg.style.filter = 'none';
      }
    });

    // 3. New rim enters at 0.17s from 210 deg, decelerates linearly to 0 deg over 0.3s
    const newP = this.tween(
      0.3,
      (t, sec) => {
        const rem = 0.3 - sec;
        const ang = 0.5 * 1400 * rem * rem * (210 / (0.5 * 1400 * 0.09));
        const blur = maxBlur * (1 - t);
        const bright = 0.3 + 0.7 * t;
        const op = clamp(t / 0.25, 0, 1);
        for (const slot of this.wheelSlots) {
          const st = slot.stacks[newIdx];
          st.stackEl.style.opacity = String(op);
          st.rimImg.style.transform = `rotate(${-ang}deg)`;
          st.rimImg.style.filter = `blur(${blur.toFixed(2)}px) brightness(${bright.toFixed(2)})`;
          st.calImg.style.filter = `brightness(${bright.toFixed(2)})`;
        }
      },
      0.17
    ).then(() => {
      this.rimAngle = 0;
      for (const slot of this.wheelSlots) {
        const st = slot.stacks[newIdx];
        st.stackEl.style.opacity = '1';
        st.rimImg.style.transform = 'rotate(0deg)';
        st.rimImg.style.filter = 'none';
        st.calImg.style.filter = 'none';
      }
    });

    await Promise.all([dipP, oldP, newP]);
  }

  private async transitionMaterial(newIdx: number): Promise<void> {
    if (newIdx === this.config.interiorIndex) return;
    const oldIdx = this.config.interiorIndex;
    this.config.interiorIndex = newIdx;
    this.matCardBtns.forEach((btn, i) => btn.classList.toggle('is-selected', i === newIdx));

    const { vw, vh } = this.metrics;
    const halfDiag = Math.hypot(vw, vh) * 0.5;
    const nextFraming: 1 | 2 = this.activeFraming === 1 ? 2 : 1;
    const newShot = this.interiorShots[newIdx];
    const oldShot = this.interiorShots[oldIdx];

    // At 0.13s hard-cut all shots to next close-up framing
    const cutP = this.tween(0.01, () => undefined, 0.13).then(() => {
      this.applyShotFraming(nextFraming);
      newShot.style.zIndex = String(++this.shotZ);
      newShot.style.display = 'block';
      newShot.style.clipPath = `circle(0px at 50% 50%)`;
    });

    // At 0.36s grow new shot through MAT_RADIUS_TABLE over 0.99s
    const growP = this.tween(
      0.99,
      (_t, sec) => {
        const rReel = sampleLogTable(MAT_RADIUS_TABLE, sec);
        const rPx = (rReel / 316) * halfDiag;
        newShot.style.clipPath = `circle(${rPx.toFixed(1)}px at 50% 50%)`;
      },
      0.36
    ).then(() => {
      newShot.style.clipPath = 'none';
      oldShot.style.display = 'none';
    });

    await Promise.all([cutP, growP]);
  }

  private setDarkSceneInstant(target: 'colours' | 'wheels' | 'interior'): void {
    if (this.landingSpinCancel) {
      this.landingSpinCancel();
      this.landingSpinCancel = null;
    }
    this.zoom = target === 'colours' ? 0 : 1;
    this.push = target === 'interior' ? 0.22 : 0;
    this.applyWorldCamera();

    this.tickerEl.style.opacity = target === 'colours' ? '1' : '0';
    this.tickerEl.style.pointerEvents = target === 'colours' ? 'auto' : 'none';

    this.wheelCardBtns.forEach((btn) => {
      btn.style.opacity = target === 'wheels' ? '1' : '0';
      btn.style.pointerEvents = target === 'wheels' ? 'auto' : 'none';
    });

    if (target === 'interior') {
      this.interiorEl.style.clipPath = 'none';
      this.interiorEl.style.pointerEvents = 'auto';
      this.frameEl.style.transformOrigin = '50% 50%';
      this.frameEl.style.transform = 'scale(1)';
      this.applyShotFraming(0);
    } else {
      this.interiorEl.style.clipPath = 'circle(0px at 50% 50%)';
      this.interiorEl.style.pointerEvents = 'none';
    }

    this.matCardBtns.forEach((btn) => {
      btn.style.opacity = target === 'interior' ? '1' : '0';
      btn.style.pointerEvents = target === 'interior' ? 'auto' : 'none';
    });
  }

  private async transitionStep(target: ConfigStep): Promise<void> {
    const from = this.step;
    if (from === target) return;

    // ---- ANY -> FINISH ----
    if (target === 'finish') {
      if (this.landingSpinCancel) {
        this.landingSpinCancel();
        this.landingSpinCancel = null;
      }
      this.syncSummaryDOM();
      this.lightEl.style.pointerEvents = 'auto';
      this.lightEl.scrollTop = 0;

      const fadeEls = [this.specColourDot, this.specWheelThumb, this.specMatSwatchA, this.specMatSwatchB];
      fadeEls.forEach((e) => { e.style.opacity = '0'; });

      const pillP = this.animatePillTo('finish', 0.05);
      const wipeP = this.tween(1.4, (t) => {
        const w = wipeEase(t);
        this.lightEl.style.clipPath = `inset(0 0 0 ${(100 * (1 - w)).toFixed(3)}%)`;
      });
      const slideP = this.tween(1.8, (t) => {
        const x = -this.metrics.slide * (1 - outCubic(t));
        this.topboxEl.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      });
      const detailP = this.tween(
        0.3,
        (t) => {
          fadeEls.forEach((e) => { e.style.opacity = String(t); });
        },
        0.45
      );
      const holdFinishP = this.tween(0.4, () => undefined, 1.4).then(() => {
        this.step = 'finish';
      });

      await Promise.all([pillP, wipeP, slideP, detailP, holdFinishP]);
      this.lightEl.style.clipPath = 'inset(0 0 0 0)';
      this.topboxEl.style.transform = 'translate3d(0, 0, 0)';
      return;
    }

    // ---- FINISH -> COLOURS / WHEELS / INTERIOR ----
    if (from === 'finish') {
      this.setDarkSceneInstant(target);
      this.positionPillInstant(target);
      this.step = target;

      const darkTargets = [this.worldEl, this.tickerEl, this.wheelCardsEl, this.interiorEl, this.matCardsEl];
      const wipeP = this.tween(1.4, (t) => {
        const w = wipeEase(t);
        this.lightEl.style.clipPath = `inset(0 ${(100 * w).toFixed(3)}% 0 0)`;
      });
      const slideP = this.tween(1.8, (t) => {
        const x = this.metrics.slide * (1 - outCubic(t));
        const tr = `${x.toFixed(2)}px 0`;
        darkTargets.forEach((elItem) => { elItem.style.translate = tr; });
      });

      await Promise.all([wipeP, slideP]);
      darkTargets.forEach((elItem) => { elItem.style.translate = '0px 0px'; });
      this.lightEl.style.clipPath = 'inset(0 0 0 100%)';
      this.lightEl.style.pointerEvents = 'none';
      return;
    }

    // ---- COLOURS -> WHEELS ----
    if (from === 'colours' && target === 'wheels') {
      this.step = 'wheels';
      const pillP = this.animatePillTo('wheels', 0);
      const tickerP = this.tween(0.6, (t) => {
        this.tickerEl.style.opacity = String(1 - t);
      }).then(() => {
        this.tickerEl.style.pointerEvents = 'none';
      });
      const zoomP = this.tween(
        1.25,
        (t) => {
          this.zoom = inOutQuart(t);
          this.applyWorldCamera();
        },
        0.6
      );
      const cardStaggers = [0, 0.1, 0.17];
      const cardsP = Promise.all(
        this.wheelCardBtns.map((btn, i) =>
          this.tween(
            0.5,
            (t) => {
              btn.style.opacity = String(outCubic(t));
            },
            0.71 + cardStaggers[i]
          ).then(() => {
            btn.style.pointerEvents = 'auto';
          })
        )
      );
      const spinTriggerP = this.tween(0.01, () => undefined, 1.58).then(() => {
        if (this.step === 'wheels') this.startWheelLandingSpin();
      });
      await Promise.all([pillP, tickerP, zoomP, cardsP, spinTriggerP]);
      return;
    }

    // ---- WHEELS -> COLOURS ----
    if (from === 'wheels' && target === 'colours') {
      if (this.landingSpinCancel) {
        this.landingSpinCancel();
        this.landingSpinCancel = null;
      }
      this.step = 'colours';
      const pillP = this.animatePillTo('colours', 0);
      const cardStaggers = [0.2, 0.13, 0];
      const cardsP = Promise.all(
        this.wheelCardBtns.map((btn, i) => {
          btn.style.pointerEvents = 'none';
          return this.tween(
            0.45,
            (t) => {
              btn.style.opacity = String(1 - outCubic(t));
            },
            cardStaggers[i]
          );
        })
      );
      const zoomP = this.tween(
        1.25,
        (t) => {
          this.zoom = 1 - inOutQuart(t);
          this.applyWorldCamera();
        },
        0.25
      );
      const tickerP = this.tween(
        0.6,
        (t) => {
          this.tickerEl.style.opacity = String(t);
        },
        1.5
      ).then(() => {
        this.tickerEl.style.pointerEvents = 'auto';
      });
      await Promise.all([pillP, cardsP, zoomP, tickerP]);
      return;
    }

    // ---- WHEELS -> INTERIOR ----
    if (from === 'wheels' && target === 'interior') {
      if (this.landingSpinCancel) {
        this.landingSpinCancel();
        this.landingSpinCancel = null;
      }
      this.step = 'interior';
      this.applyShotFraming(0);
      const cardStaggers = [0, 0.13, 0.2];
      const cardsOutP = Promise.all(
        this.wheelCardBtns.map((btn, i) => {
          btn.style.pointerEvents = 'none';
          return this.tween(
            0.5,
            (t) => {
              btn.style.opacity = String(1 - outCubic(t));
            },
            cardStaggers[i]
          );
        })
      );
      const pillP = this.animatePillTo('interior', 0.1);
      const pushP = this.tween(1.3, (t) => {
        this.push = 0.22 * outCubic(t);
        this.applyWorldCamera();
      });

      const diagCap = 1.2 * Math.hypot(this.metrics.vw, this.metrics.vh);
      const discP = this.tween(
        0.65,
        (_t, sec) => {
          const hub = this.getLiveHubScreenPos();
          const val = sampleLogTable(HUB_RADIUS_TABLE, sec);
          const rPx = Math.min(diagCap, (val / 25) * hub.rimR);
          this.interiorEl.style.clipPath = `circle(${rPx.toFixed(1)}px at ${hub.x.toFixed(1)}px ${hub.y.toFixed(1)}px)`;
          const fScale = Math.pow(Math.max(1, 330 / val), 0.45);
          this.frameEl.style.transformOrigin = `${hub.x.toFixed(1)}px ${hub.y.toFixed(1)}px`;
          this.frameEl.style.transform = `scale(${fScale.toFixed(4)})`;
        },
        0.42
      ).then(async () => {
        this.interiorEl.style.clipPath = 'none';
        this.interiorEl.style.pointerEvents = 'auto';
        this.frameEl.style.transformOrigin = '50% 50%';
        await this.tween(0.2, (t) => {
          const sc = 1.02 - 0.02 * outCubic(t);
          this.frameEl.style.transform = `scale(${sc.toFixed(4)})`;
        });
        this.frameEl.style.transform = 'scale(1)';
      });

      const matInP = Promise.all(
        this.matCardBtns.map((btn, i) =>
          this.tween(
            0.2,
            (t) => {
              btn.style.opacity = String(t);
            },
            0.5 + i * 0.075
          ).then(() => {
            btn.style.pointerEvents = 'auto';
          })
        )
      );

      await Promise.all([cardsOutP, pillP, pushP, discP, matInP]);
      return;
    }

    // ---- INTERIOR -> WHEELS ----
    if (from === 'interior' && target === 'wheels') {
      this.step = 'wheels';
      this.interiorEl.style.pointerEvents = 'none';
      const pillP = this.animatePillTo('wheels', 0.1);
      const matOutP = Promise.all(
        this.matCardBtns.map((btn, i) => {
          btn.style.pointerEvents = 'none';
          const rev = this.matCardBtns.length - 1 - i;
          return this.tween(
            0.2,
            (t) => {
              btn.style.opacity = String(1 - t);
            },
            rev * 0.06
          );
        })
      );

      const diagCap = 1.2 * Math.hypot(this.metrics.vw, this.metrics.vh);
      const revDiscP = this.tween(0.65, (t, sec) => {
        const hub = this.getLiveHubScreenPos();
        const revSec = Math.max(0, 0.65 - sec);
        const val = sampleLogTable(HUB_RADIUS_TABLE, revSec);
        let rPx = Math.min(diagCap, (val / 25) * hub.rimR);
        if (t > 0.85) {
          rPx *= 1 - (t - 0.85) / 0.15;
        }
        this.interiorEl.style.clipPath = `circle(${Math.max(0, rPx).toFixed(1)}px at ${hub.x.toFixed(1)}px ${hub.y.toFixed(1)}px)`;
        const fScale = Math.pow(Math.max(1, 330 / val), 0.45);
        this.frameEl.style.transformOrigin = `${hub.x.toFixed(1)}px ${hub.y.toFixed(1)}px`;
        this.frameEl.style.transform = `scale(${fScale.toFixed(4)})`;
      }).then(() => {
        this.interiorEl.style.clipPath = 'circle(0px at 50% 50%)';
        this.frameEl.style.transform = 'scale(1)';
      });

      const pushBackP = this.tween(
        1.1,
        (t) => {
          this.push = 0.22 * (1 - inOutCubic(t));
          this.applyWorldCamera();
        },
        0.3
      );

      const cardStaggers = [0, 0.1, 0.17];
      const wheelCardsInP = Promise.all(
        this.wheelCardBtns.map((btn, i) =>
          this.tween(
            0.45,
            (t) => {
              btn.style.opacity = String(outCubic(t));
            },
            0.75 + cardStaggers[i]
          ).then(() => {
            btn.style.pointerEvents = 'auto';
          })
        )
      );

      await Promise.all([pillP, matOutP, revDiscP, pushBackP, wheelCardsInP]);
      return;
    }

    // ---- MULTI-HOP (COLOURS -> INTERIOR or INTERIOR -> COLOURS) ----
    if (from === 'colours' && target === 'interior') {
      await this.transitionStep('wheels');
      await this.transitionStep('interior');
      return;
    }
    if (from === 'interior' && target === 'colours') {
      await this.transitionStep('wheels');
      await this.transitionStep('colours');
    }
  }

  private startCursorLoop(): void {
    const tick = () => {
      if (!this.isOpen) return;
      this.rafCursorId = requestAnimationFrame(tick);

      const { vw, mob } = this.metrics;
      const targetVis = this.step === 'colours' && !mob && this.pointerInside ? 1 : 0;
      const targetAngle = this.ptrX < vw * 0.5 ? 180 : 0;

      this.curX += (this.ptrX + 16 - this.curX) * 0.22;
      this.curY += (this.ptrY + 14 - this.curY) * 0.22;
      this.curAngle += (targetAngle - this.curAngle) * 0.18;
      this.curVis += (targetVis - this.curVis) * 0.12;

      this.arrowEl.style.transform = `translate3d(${this.curX.toFixed(1)}px, ${this.curY.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${this.curAngle.toFixed(1)}deg)`;
      this.arrowEl.style.opacity = (this.curVis * this.arrowGhost).toFixed(3);
    };
    this.rafCursorId = requestAnimationFrame(tick);
  }

  private tryStepGesture(delta: number): void {
    const now = performance.now();
    if (now - this.lastStepGestureMs < 1100 && !this.busy) {
      // Queue once if fired too soon
      const waitMs = 1100 - (now - this.lastStepGestureMs);
      this.queued = { type: 'delta', delta };
      if (!this.busy) {
        this.busy = true;
        window.setTimeout(() => {
          this.busy = false;
          const q = this.queued;
          this.queued = null;
          if (q && this.isOpen) {
            this.lastStepGestureMs = performance.now();
            void this.runRequest(q);
          }
        }, waitMs);
      }
      return;
    }
    this.lastStepGestureMs = now;
    this.enqueue({ type: 'delta', delta });
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      if (this.isOpen) this.recomputeLayout();
    });

    // Pointer tracking + stage left/right click to change colour in Colours step
    this.darkEl.addEventListener('pointermove', (e) => {
      this.ptrX = e.clientX;
      this.ptrY = e.clientY;
      this.pointerInside = true;
    });
    this.darkEl.addEventListener('pointerleave', () => {
      this.pointerInside = false;
    });
    this.darkEl.addEventListener('click', (e) => {
      if (!this.isOpen || this.step !== 'colours') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('header, .vanta-ticker, button')) return;
      const dir = e.clientX < this.metrics.vw * 0.5 ? -1 : 1;
      this.enqueue({ type: 'delta', delta: dir });
    });

    // Wheel gesture detection (never changes step — options only; native scroll in Finish on tablet/mobile)
    this.rootEl.addEventListener(
      'wheel',
      (e) => {
        if (!this.isOpen) return;
        if (this.step === 'finish') {
          if (!this.metrics.tab) e.preventDefault();
          return;
        }
        e.preventDefault();
        const mag = Math.abs(e.deltaY);
        if (mag < 2) return;
        const dir = e.deltaY > 0 ? 1 : -1;
        const now = performance.now();
        const isQuiet = now - this.wheelLastEventMs > 180;
        const dirChanged = dir !== this.wheelLastDir;
        const strongPush = mag >= 12 && mag > 1.6 * this.wheelLastMag && now - this.wheelGestureStartMs >= 250;

        this.wheelLastEventMs = now;
        this.wheelLastMag = mag;

        if (isQuiet || dirChanged || strongPush) {
          this.wheelGestureStartMs = now;
          this.wheelLastDir = dir;
          this.tryStepGesture(dir);
        }
      },
      { passive: false }
    );

    // Touch vertical swipe >= 50px (more vertical than 1.2x horizontal)
    this.rootEl.addEventListener(
      'touchstart',
      (e) => {
        if (!this.isOpen || e.touches.length !== 1) return;
        this.touchStartX = e.touches[0].clientX;
        this.touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );
    this.rootEl.addEventListener(
      'touchend',
      (e) => {
        if (!this.isOpen || this.step === 'finish' || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - this.touchStartX;
        const dy = e.changedTouches[0].clientY - this.touchStartY;
        if (Math.abs(dy) >= 50 && Math.abs(dy) > 1.2 * Math.abs(dx)) {
          this.tryStepGesture(dy < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );

    // Keys: ArrowDown/PageDown/Space -> next option; ArrowUp/PageUp -> prev option; Left/Right -> colour in Colours
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.setOpen(false);
        this.onClose?.();
        return;
      }
      if (this.step === 'finish') return;

      if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        this.tryStepGesture(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        this.tryStepGesture(-1);
      } else if (this.step === 'colours' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        this.tryStepGesture(e.key === 'ArrowRight' ? 1 : -1);
      }
    });
  }
}
