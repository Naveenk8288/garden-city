const CLIP_DESKTOP =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/65fdef53-5686-4659-8761-52d61bf1a4f7.mp4';
const CLIP_MOBILE =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/9a30e5e9-9f03-4755-9bc1-7bcf1510aab3.mp4';
const CLIP_POSTER =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/33150b94-09f7-47da-a7c9-3ae76c2dd7eb.jpg';

const DEFAULT_DURATION = 5.04;
const REC_HOLD_START = 0.55;
const REC_GLIDE_DURATION = 5.04;
const REC_TOTAL_DURATION = 6.5;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

declare global {
  interface Window {
    __recTime?: (video: HTMLVideoElement | null, t: number) => number;
  }
}

/**
 * Scroll-driven isometric night-city Start Hero controller for #title-screen.
 * - Drives the high-keyframe night-city glide clip smoothly with scroll progress p (0..1)
 * - Tilts the hero headline back into the night city (perspective: 900u, rotateX 0..62deg)
 * - Drains the scroll-cue underline and smoothly reveals/switches the 4-step Bengaluru guide
 * - Runs the full-screen #0f1626 dotted-ellipse loader with the spinning metallic "N" emblem
 * - Supports prefers-reduced-motion and ?rec=1 deterministic 6.5s recorder mode
 * - Automatically pauses its rAF loop the instant #title-screen is hidden for gameplay!
 */
export class StartHeroController {
  private scroller: HTMLElement | null;
  private track: HTMLElement | null;
  private video: HTMLVideoElement | null;
  private loader: HTMLElement | null;
  private heroCopy: HTMLElement | null;
  private scrollCue: HTMLElement | null;
  private scrollCueLine: HTMLElement | null;
  private processList: HTMLElement | null;
  private processRows: HTMLElement[] = [];

  private activeClipUrl = '';
  private currentTimeSmooth = 0;
  private targetProgress = 0;
  private manualRowIndex: number | null = null;
  private lastScrollTop = 0;
  private loaderDismissed = false;
  private reducedMotion = false;
  private recMode = false;
  private rafId = 0;

  constructor() {
    this.scroller = document.getElementById('title-screen');
    this.track = document.getElementById('nc-scroll-track');
    this.video = document.getElementById('nc-city-video') as HTMLVideoElement | null;
    this.loader = document.getElementById('nc-loader');
    this.heroCopy = document.getElementById('nc-hero-copy');
    this.scrollCue = document.getElementById('nc-scroll-cue');
    this.scrollCueLine = document.getElementById('nc-scroll-cue-line');
    this.processList = document.getElementById('nc-process-list');
    this.processRows = Array.from(document.querySelectorAll('.nc-proc-row')) as HTMLElement[];

    if (!this.scroller || !this.track || !this.video) return;

    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const params = new URLSearchParams(window.location.search);
    this.recMode = params.get('rec') === '1';

    this.setupVideoSource();
    this.setupLoader();
    this.bindInteractions();
    this.applyProgress(0);

    if (this.recMode) {
      this.setupRecorderMode();
    } else {
      this.startLoop();
    }
  }

  private setupVideoSource(): void {
    if (!this.video) return;
    this.video.poster = CLIP_POSTER;
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.preload = 'auto';

    const pickSrc = () => {
      const want = window.innerWidth <= 900 ? CLIP_MOBILE : CLIP_DESKTOP;
      if (this.video && this.activeClipUrl !== want) {
        const prevTime = this.video.currentTime || 0;
        this.activeClipUrl = want;
        this.video.src = want;
        this.video.load();
        if (prevTime > 0) {
          this.video.addEventListener(
            'loadedmetadata',
            () => {
              if (this.video) this.video.currentTime = Math.min(prevTime, this.getSafeMaxTime());
            },
            { once: true }
          );
        }
      }
    };

    pickSrc();
    window.addEventListener('resize', pickSrc);

    this.video.addEventListener('seeked', () => {
      if (!this.video || this.recMode) return;
      const diff = Math.abs(this.video.currentTime - this.currentTimeSmooth);
      if (diff > 1 / 60 && this.video.readyState >= 2) {
        try {
          this.video.currentTime = this.currentTimeSmooth;
        } catch {
          // Ignore transient media seek errors before metadata settles
        }
      }
    });
  }

  private getSafeMaxTime(): number {
    const dur =
      this.video && Number.isFinite(this.video.duration) && this.video.duration > 0.2
        ? this.video.duration
        : DEFAULT_DURATION;
    return Math.max(0, dur - 1 / 48);
  }

  private setupLoader(): void {
    if (!this.loader) return;
    if (this.recMode) {
      this.loader.remove();
      this.loaderDismissed = true;
      return;
    }

    const dismiss = () => {
      if (this.loaderDismissed || !this.loader) return;
      this.loaderDismissed = true;
      this.loader.classList.add('is-fade-out');
      window.setTimeout(() => {
        this.loader?.classList.add('hidden');
      }, this.reducedMotion ? 0 : 620);
    };

    const onFirstFrame = () => {
      window.setTimeout(dismiss, 350);
    };

    if (this.video) {
      if (this.video.readyState >= 2) {
        onFirstFrame();
      } else {
        this.video.addEventListener('loadeddata', onFirstFrame, { once: true });
        this.video.addEventListener('canplay', onFirstFrame, { once: true });
      }
    }

    // Hard cap: dismiss loader after 3.5s at most even on slow connections
    window.setTimeout(dismiss, 3500);
  }

  private bindInteractions(): void {
    if (!this.scroller) return;

    this.scroller.addEventListener(
      'scroll',
      () => {
        if (!this.scroller) return;
        const delta = Math.abs(this.scroller.scrollTop - this.lastScrollTop);
        this.lastScrollTop = this.scroller.scrollTop;
        if (delta > 8) {
          this.manualRowIndex = null;
        }
        this.targetProgress = this.computeProgressFromScroll();
        this.applyProgress(this.targetProgress);
      },
      { passive: true }
    );

    // Nav quick-scroll anchors (OUR ZONES -> Step 01, OUR STORY -> Step 02)
    document.getElementById('btn-nc-zones')?.addEventListener('click', () => {
      this.scrollToProgress(0.36);
    });
    document.getElementById('btn-nc-story')?.addEventListener('click', () => {
      this.scrollToProgress(0.76);
    });
    this.scrollCue?.addEventListener('click', () => {
      this.scrollToProgress(0.36);
    });

    // Clicking any of the 4 process rows expands it cleanly
    this.processRows.forEach((row, idx) => {
      row.addEventListener('click', () => {
        this.manualRowIndex = idx;
        this.applyProgress(this.targetProgress);
      });
    });
  }

  public scrollToProgress(p: number): void {
    if (!this.scroller || !this.track) return;
    const maxScroll = Math.max(1, this.track.offsetHeight - this.scroller.clientHeight);
    const targetTop = Math.round(clamp01(p) * maxScroll);
    this.scroller.scrollTo({
      top: targetTop,
      behavior: this.reducedMotion ? 'auto' : 'smooth'
    });
  }

  private computeProgressFromScroll(): number {
    if (!this.scroller || !this.track) return 0;
    const maxScroll = Math.max(1, this.track.offsetHeight - this.scroller.clientHeight);
    return clamp01((this.scroller.scrollTop - this.track.offsetTop) / maxScroll);
  }

  private applyProgress(p: number): void {
    const progress = clamp01(p);

    // 1. Headline block: h = easeInOutQuad(p / .38), translateY(-34h vh) rotateX(62h deg) scale(1 - .12h)
    if (this.heroCopy) {
      const h = easeInOutQuad(clamp01(progress / 0.38));
      const opacity = 1 - clamp01((progress - 0.1) / 0.14);
      this.heroCopy.style.transform = `translate3d(0, ${(-34 * h).toFixed(3)}vh, 0) rotateX(${(62 * h).toFixed(3)}deg) scale(${(1 - 0.12 * h).toFixed(4)})`;
      this.heroCopy.style.opacity = opacity.toFixed(4);
      this.heroCopy.style.pointerEvents = opacity < 0.05 ? 'none' : 'auto';
    }

    // 2. Scroll cue: underline drains over first 10%, cue fades out between p .04 and .12
    if (this.scrollCue && this.scrollCueLine) {
      const lineRemain = 1 - clamp01(progress / 0.1);
      const cueOpacity = 1 - clamp01((progress - 0.04) / 0.08);
      this.scrollCueLine.style.transform = `scaleX(${lineRemain.toFixed(4)})`;
      this.scrollCue.style.opacity = cueOpacity.toFixed(4);
      this.scrollCue.style.pointerEvents = cueOpacity < 0.05 ? 'none' : 'auto';
    }

    // 3. Process list: rises 40px and fades in between p .08 and .24; Step 01 < .62, Step 02 >= .62
    if (this.processList) {
      const vis = clamp01((progress - 0.08) / 0.16);
      this.processList.style.opacity = vis.toFixed(4);
      this.processList.style.transform = `translate3d(0, ${(40 * (1 - vis)).toFixed(2)}px, 0)`;
      this.processList.style.pointerEvents = vis < 0.05 ? 'none' : 'auto';
    }

    const activeIndex = this.manualRowIndex !== null ? this.manualRowIndex : progress < 0.62 ? 0 : 1;
    this.processRows.forEach((row, idx) => {
      row.classList.toggle('is-active', idx === activeIndex);
    });
  }

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      if (!this.scroller || !this.video) return;
      if (this.scroller.classList.contains('hidden')) return;

      const maxTime = this.getSafeMaxTime();
      const targetTime = this.targetProgress * maxTime;

      if (this.reducedMotion) {
        this.currentTimeSmooth = targetTime;
      } else {
        this.currentTimeSmooth += (targetTime - this.currentTimeSmooth) * 0.2;
      }

      if (
        !this.video.seeking &&
        this.video.readyState >= 2 &&
        Math.abs(this.video.currentTime - this.currentTimeSmooth) > 1 / 60
      ) {
        try {
          this.video.currentTime = this.currentTimeSmooth;
        } catch {
          // Ignore transient seek exceptions
        }
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private setupRecorderMode(): void {
    const computeRecProgress = (tSec: number): number => {
      if (tSec <= REC_HOLD_START) return 0;
      if (tSec >= REC_HOLD_START + REC_GLIDE_DURATION) return 1;
      return clamp01((tSec - REC_HOLD_START) / REC_GLIDE_DURATION);
    };

    const recSeek = (videoEl: HTMLVideoElement | null, tSec: number): number => {
      const p = computeRecProgress(tSec);
      this.targetProgress = p;
      if (this.scroller && this.track) {
        const maxScroll = Math.max(1, this.track.offsetHeight - this.scroller.clientHeight);
        this.scroller.scrollTop = p * maxScroll;
      }
      this.applyProgress(p);
      const vid = videoEl || this.video;
      const dur =
        vid && Number.isFinite(vid.duration) && vid.duration > 0.2 ? vid.duration : DEFAULT_DURATION;
      const clipTime = p * Math.max(0, dur - 1 / 48);
      this.currentTimeSmooth = clipTime;
      if (vid && vid.readyState >= 2 && !vid.seeking) {
        try {
          vid.currentTime = clipTime;
        } catch {
          // Ignore
        }
      }
      return clipTime;
    };

    window.__recTime = recSeek;

    // 6.5s Web Animation playback driver for ?rec=1
    if (this.track && typeof this.track.animate === 'function') {
      const driver = document.createElement('div');
      const anim = driver.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: REC_TOTAL_DURATION * 1000,
        fill: 'forwards'
      });
      const stepRec = () => {
        const currentMs = typeof anim.currentTime === 'number' ? anim.currentTime : 0;
        recSeek(this.video, currentMs / 1000);
        if (currentMs < REC_TOTAL_DURATION * 1000) {
          this.rafId = requestAnimationFrame(stepRec);
        }
      };
      this.rafId = requestAnimationFrame(stepRec);
    }
  }

  public dispose(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
