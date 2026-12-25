import { clearChildren, el } from '../security/SafeDOM';
import {
  CHARACTER_PRESETS,
  CharacterLoadout,
  CharacterPresetId,
  DRESS_OPTIONS,
  DressId,
  FACE_OPTIONS,
  FaceId,
  PANTS_OPTIONS,
  PantsId,
  SHOES_OPTIONS,
  ShoesId,
  getPresetById
} from '../entities/CustomizationData';

export type VaultTab = 'characters' | 'face' | 'dress' | 'pants' | 'shoes';
export type VaultFocus = 'overview' | VaultTab;

interface VaultEntry {
  id: string;
  categoryLabel: string;
  name: string;
  titleLines: [string, string];
  desc: string;
  swatch: string;
  accent: string;
  isEquipped: boolean;
  previewLoadout: CharacterLoadout;
  onEquip: () => void;
}

const TAB_ORDER: Array<{ id: VaultTab; path: string; label: string }> = [
  { id: 'characters', path: '/heroes', label: 'HEROES' },
  { id: 'face', path: '/face', label: 'HEADWEAR' },
  { id: 'dress', path: '/dress', label: 'OUTERWEAR' },
  { id: 'pants', path: '/pants', label: 'BOTTOMS' },
  { id: 'shoes', path: '/shoes', label: 'FOOTWEAR' }
];

function splitDisplayTitle(name: string): [string, string] {
  const words = name.trim().toUpperCase().split(/\s+/);
  if (words.length <= 1) return [words[0] || 'VAULT', ''];
  if (words.length === 2) return [words[0], words[1]];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
}

function padTwo(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Draws a dark luxury rim-lit studio mannequin card preview on a lightweight 2D canvas
 * (zero extra WebGL contexts -> 100% safe on 3 GB Android phones & Safari).
 */
function renderCardPreviewCanvas(
  canvas: HTMLCanvasElement,
  tab: VaultTab,
  loadout: CharacterLoadout,
  accentHex: string,
  compact = false
): void {
  const w = compact ? 136 : 260;
  const h = compact ? 96 : 330;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const faceOpt = FACE_OPTIONS.find((f) => f.id === loadout.faceId) || FACE_OPTIONS[0];
  const dressOpt = DRESS_OPTIONS.find((d) => d.id === loadout.dressId) || DRESS_OPTIONS[0];
  const pantsOpt = PANTS_OPTIONS.find((p) => p.id === loadout.pantsId) || PANTS_OPTIONS[0];
  const shoesOpt = SHOES_OPTIONS.find((s) => s.id === loadout.shoesId) || SHOES_OPTIONS[0];

  // Moody dark obsidian studio backdrop with warm bokeh glow
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#160d09');
  bg.addColorStop(0.55, '#0b0706');
  bg.addColorStop(1, '#060404');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Warm rim backlight behind mannequin silhouette
  const glowY = tab === 'face' ? h * 0.42 : tab === 'shoes' ? h * 0.68 : h * 0.48;
  const rad = ctx.createRadialGradient(w * 0.52, glowY, w * 0.04, w * 0.52, glowY, w * 0.62);
  rad.addColorStop(0, 'rgba(255, 148, 72, 0.28)');
  rad.addColorStop(0.55, 'rgba(255, 108, 36, 0.09)');
  rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Subtle concentric floor glow arc inside card
  if (!compact) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 146, 74, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.84, w * 0.44, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  // Frame camera zoom per category (face portrait, dress upper, pants/shoes lower, full hero)
  if (compact) {
    ctx.translate(w * 0.5, h * 0.24);
    ctx.scale(0.86, 0.86);
  } else if (tab === 'face') {
    ctx.translate(w * 0.5, h * 0.32);
    ctx.scale(1.62, 1.62);
  } else if (tab === 'dress') {
    ctx.translate(w * 0.5, h * 0.16);
    ctx.scale(1.16, 1.16);
  } else if (tab === 'pants') {
    ctx.translate(w * 0.5, h * -0.18);
    ctx.scale(1.22, 1.22);
  } else if (tab === 'shoes') {
    ctx.translate(w * 0.5, h * -0.58);
    ctx.scale(1.42, 1.42);
  } else {
    ctx.translate(w * 0.5, h * 0.12);
    ctx.scale(1.0, 1.0);
  }

  const skinColor = '#262426';
  const skinHighlight = '#4a4340';

  // Seraph white dove wings behind torso when wearing seraph_crimson
  if (loadout.dressId === 'seraph_crimson') {
    ctx.save();
    ctx.fillStyle = 'rgba(248, 244, 236, 0.9)';
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 10;
    // Left wing
    ctx.beginPath();
    ctx.moveTo(-18, 56);
    ctx.quadraticCurveTo(-78, 22, -88, 78);
    ctx.quadraticCurveTo(-60, 102, -20, 92);
    ctx.closePath();
    ctx.fill();
    // Right wing
    ctx.beginPath();
    ctx.moveTo(18, 56);
    ctx.quadraticCurveTo(78, 22, 88, 78);
    ctx.quadraticCurveTo(60, 102, 20, 92);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Sculpted mannequin legs & pants
  const pantsColor = pantsOpt.swatch;
  const pantsAccent = pantsOpt.accent;
  ctx.fillStyle = pantsColor;
  // Left leg
  ctx.beginPath();
  ctx.roundRect(-24, 128, 21, 96, 8);
  ctx.fill();
  // Right leg
  ctx.beginPath();
  ctx.roundRect(3, 128, 21, 96, 8);
  ctx.fill();

  // Cargo pockets or neon leg stripes
  if (pantsAccent) {
    ctx.fillStyle = pantsAccent;
    ctx.fillRect(-23, 146, 3, 60);
    ctx.fillRect(20, 146, 3, 60);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(-25, 162, 6, 18);
    ctx.fillRect(19, 162, 6, 18);
  }

  // Shoes / Boots
  ctx.fillStyle = shoesOpt.swatch;
  ctx.beginPath();
  ctx.roundRect(-25, 218, 23, 22, 6);
  ctx.roundRect(2, 218, 23, 22, 6);
  ctx.fill();
  // Glowing or accented sole
  ctx.fillStyle = shoesOpt.accent || '#fbbf24';
  ctx.fillRect(-25, 235, 23, 5);
  ctx.fillRect(2, 235, 23, 5);

  // Arms + Sleeves
  const dressColor = dressOpt.swatch;
  const dressAccent = dressOpt.accent || accentHex;
  ctx.fillStyle = dressColor;
  ctx.beginPath();
  ctx.roundRect(-44, 52, 16, 68, 8);
  ctx.roundRect(28, 52, 16, 68, 8);
  ctx.fill();

  // Hands
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(-36, 124, 6.5, 0, Math.PI * 2);
  ctx.arc(36, 124, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // Torso / Jacket
  ctx.fillStyle = dressColor;
  ctx.beginPath();
  ctx.roundRect(-29, 48, 58, 84, 14);
  ctx.fill();

  // Inner tee / jacket lapel / trim detail
  ctx.fillStyle = dressAccent;
  ctx.globalAlpha = 0.88;
  ctx.fillRect(-6, 52, 12, 74);
  // Collar / shoulder piping
  ctx.strokeStyle = dressAccent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-26, 54);
  ctx.lineTo(0, 68);
  ctx.lineTo(26, 54);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Neck + Sculpted dark studio mannequin head
  ctx.fillStyle = skinColor;
  ctx.fillRect(-7, 36, 14, 15);
  const headGrad = ctx.createRadialGradient(-5, 14, 3, 0, 20, 22);
  headGrad.addColorStop(0, skinHighlight);
  headGrad.addColorStop(1, '#141213');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(0, 20, 15, 19, 0, 0, Math.PI * 2);
  ctx.fill();

  // Headgear / Face accessories
  if (loadout.faceId === 'seraph_halo') {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -3, 18, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (loadout.faceId === 'cyber_visor' || loadout.faceId === 'kingpin_shades') {
    ctx.fillStyle = faceOpt.swatch;
    ctx.fillRect(-13, 15, 26, 6.5);
  } else if (loadout.faceId === 'shadow_mask') {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-12, 22, 24, 12, 4);
    ctx.fill();
  } else if (loadout.faceId === 'specops_helmet') {
    ctx.fillStyle = '#26342a';
    ctx.beginPath();
    ctx.arc(0, 16, 17, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(-8, 12, 6, 4);
    ctx.fillRect(2, 12, 6, 4);
  } else if (loadout.faceId === 'hero_portrait') {
    ctx.fillStyle = faceOpt.accent || '#f59e0b';
    ctx.fillRect(-14, 9, 28, 4);
  }

  ctx.restore();

  // Subtle bottom fade vignette inside card so bottom title & pill read cleanly
  const fade = ctx.createLinearGradient(0, h * 0.56, 0, h);
  fade.addColorStop(0, 'rgba(8, 5, 4, 0)');
  fade.addColorStop(0.7, 'rgba(8, 5, 4, 0.78)');
  fade.addColorStop(1, 'rgba(8, 5, 4, 0.96)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Luxury Futuristic Fitting-Room Character & Wardrobe Vault UI:
 * - Two cinematic modes over the live 3D concentric-ring studio:
 *   1) OVERVIEW: Giant hollow+solid display title, EXPLORE & ENTER CITY pills,
 *      combo counter, bottom-right next-item teaser pill, bottom dash indicators.
 *   2) CAROUSEL: Left bold uppercase item title, monospace lore/perk copy &
 *      warm peach TRY IT ON / frosted WEARING pill; center live 3D drag-to-spin
 *      avatar; right 3D stacked portrait glass card deck with ← 01 / 07 → nav!
 * - Uses 100% Garden City Underworld Bengaluru subjects & 100% SafeDOM (zero innerHTML).
 */
export class WardrobeUI {
  public isOpen = false;
  private modalEl: HTMLElement;
  private mode: 'overview' | 'carousel' = 'overview';
  private activeTab: VaultTab = 'characters';
  private focusedIndex = 0;
  private loadout: CharacterLoadout;
  private spinActive = false;

  // Drag-to-spin & card-swipe state
  private dragPointerId: number | null = null;
  private dragLastX = 0;
  private swipeStartX = 0;

  public onLoadoutChange?: (loadout: CharacterLoadout) => void;
  public onRotateToggle?: () => boolean;
  public onSpinDrag?: (deltaRad: number) => void;
  public onEquipFlash?: () => void;
  public onClose?: () => void;

  constructor(initialLoadout: CharacterLoadout) {
    this.loadout = { ...initialLoadout };
    this.modalEl = document.getElementById('wardrobe-modal')!;

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (this.mode === 'carousel') {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.stepItem(1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.stepItem(-1);
        } else if (e.key === 'Enter') {
          const entries = this.getEntriesForTab(this.activeTab);
          const item = entries[this.focusedIndex];
          if (item && !item.isEquipped) {
            e.preventDefault();
            item.onEquip();
          }
        }
      }
    });
  }

  public getLoadout(): CharacterLoadout {
    return { ...this.loadout };
  }

  public getCameraFocus(): VaultFocus {
    return this.mode === 'overview' ? 'overview' : this.activeTab;
  }

  public setOpen(open: boolean): void {
    this.isOpen = open;
    this.modalEl.classList.toggle('hidden', !open);
    if (open) {
      this.mode = 'overview';
      this.activeTab = 'characters';
      this.syncFocusToEquipped();
      this.render();
    }
  }

  private getTotalComboCount(): number {
    return FACE_OPTIONS.length * DRESS_OPTIONS.length * PANTS_OPTIONS.length * SHOES_OPTIONS.length;
  }

  private enterCarousel(tab: VaultTab = this.activeTab, specificIndex?: number): void {
    this.mode = 'carousel';
    this.activeTab = tab;
    if (typeof specificIndex === 'number') {
      const len = this.getEntriesForTab(tab).length;
      this.focusedIndex = ((specificIndex % len) + len) % len;
    } else {
      this.syncFocusToEquipped();
    }
    this.render();
  }

  private syncFocusToEquipped(): void {
    const entries = this.getEntriesForTab(this.activeTab);
    const idx = entries.findIndex((entry) => entry.isEquipped);
    this.focusedIndex = idx >= 0 ? idx : 0;
  }

  private stepItem(delta: number): void {
    const entries = this.getEntriesForTab(this.activeTab);
    if (!entries.length) return;
    this.focusedIndex = (this.focusedIndex + delta + entries.length) % entries.length;
    this.render();
  }

  private applyNewLoadout(next: CharacterLoadout): void {
    this.loadout = { ...next };
    this.onLoadoutChange?.({ ...this.loadout });
    this.onEquipFlash?.();
    this.render();
  }

  private randomizeLoadout(): void {
    const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    const next: CharacterLoadout = {
      presetId: pick(CHARACTER_PRESETS).id,
      faceId: pick(FACE_OPTIONS).id,
      dressId: pick(DRESS_OPTIONS).id,
      pantsId: pick(PANTS_OPTIONS).id,
      shoesId: pick(SHOES_OPTIONS).id
    };
    this.applyNewLoadout(next);
    this.syncFocusToEquipped();
    this.render();
  }

  private getEntriesForTab(tab: VaultTab): VaultEntry[] {
    if (tab === 'characters') {
      return CHARACTER_PRESETS.map((p) => ({
        id: p.id,
        categoryLabel: 'HEROES',
        name: `${p.name} ${p.codename}`,
        titleLines: [p.name.toUpperCase(), p.codename.toUpperCase()],
        desc: `${p.role}. Skill — ${p.perkTitle}: ${p.perkDesc}.`,
        swatch: p.accent,
        accent: p.accent,
        isEquipped: this.loadout.presetId === p.id,
        previewLoadout: { presetId: p.id, ...p.loadout },
        onEquip: () => {
          this.applyNewLoadout({ presetId: p.id as CharacterPresetId, ...p.loadout });
        }
      }));
    }

    if (tab === 'face') {
      return FACE_OPTIONS.map((item) => ({
        id: item.id,
        categoryLabel: 'HEADWEAR',
        name: item.name,
        titleLines: splitDisplayTitle(item.name),
        desc: item.desc,
        swatch: item.swatch,
        accent: item.accent || item.swatch,
        isEquipped: this.loadout.faceId === item.id,
        previewLoadout: { ...this.loadout, faceId: item.id as FaceId },
        onEquip: () => this.applyNewLoadout({ ...this.loadout, faceId: item.id as FaceId })
      }));
    }

    if (tab === 'dress') {
      return DRESS_OPTIONS.map((item) => ({
        id: item.id,
        categoryLabel: 'OUTERWEAR',
        name: item.name,
        titleLines: splitDisplayTitle(item.name),
        desc: item.desc,
        swatch: item.swatch,
        accent: item.accent || item.swatch,
        isEquipped: this.loadout.dressId === item.id,
        previewLoadout: { ...this.loadout, dressId: item.id as DressId },
        onEquip: () => this.applyNewLoadout({ ...this.loadout, dressId: item.id as DressId })
      }));
    }

    if (tab === 'pants') {
      return PANTS_OPTIONS.map((item) => ({
        id: item.id,
        categoryLabel: 'BOTTOMS',
        name: item.name,
        titleLines: splitDisplayTitle(item.name),
        desc: item.desc,
        swatch: item.swatch,
        accent: item.accent || item.swatch,
        isEquipped: this.loadout.pantsId === item.id,
        previewLoadout: { ...this.loadout, pantsId: item.id as PantsId },
        onEquip: () => this.applyNewLoadout({ ...this.loadout, pantsId: item.id as PantsId })
      }));
    }

    return SHOES_OPTIONS.map((item) => ({
      id: item.id,
      categoryLabel: 'FOOTWEAR',
      name: item.name,
      titleLines: splitDisplayTitle(item.name),
      desc: item.desc,
      swatch: item.swatch,
      accent: item.accent || item.swatch,
      isEquipped: this.loadout.shoesId === item.id,
      previewLoadout: { ...this.loadout, shoesId: item.id as ShoesId },
      onEquip: () => this.applyNewLoadout({ ...this.loadout, shoesId: item.id as ShoesId })
    }));
  }

  private createDragViewportLayer(): HTMLDivElement {
    const dragLayer = el('div', {
      className: 'fr-drag-layer',
      attrs: { 'aria-label': 'Drag horizontally to rotate 3D character' }
    });

    dragLayer.addEventListener('pointerdown', (e) => {
      this.dragPointerId = e.pointerId;
      this.dragLastX = e.clientX;
      dragLayer.setPointerCapture(e.pointerId);
    });
    dragLayer.addEventListener('pointermove', (e) => {
      if (this.dragPointerId !== e.pointerId) return;
      const dx = e.clientX - this.dragLastX;
      this.dragLastX = e.clientX;
      this.onSpinDrag?.(dx * 0.011);
    });
    const endDrag = (e: PointerEvent) => {
      if (this.dragPointerId !== e.pointerId) return;
      this.dragPointerId = null;
      try {
        dragLayer.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer already released
      }
    };
    dragLayer.addEventListener('pointerup', endDrag);
    dragLayer.addEventListener('pointercancel', endDrag);
    return dragLayer;
  }

  private render(): void {
    clearChildren(this.modalEl);

    const preset = getPresetById(this.loadout.presetId);
    const dragLayer = this.createDragViewportLayer();

    // Top-left circular warm peach emblem button (matches top-left circular brand pill in fitting room)
    const brandBtn = el(
      'button',
      {
        id: 'btn-fr-home',
        className: 'fr-brand-circle',
        attrs: {
          type: 'button',
          title: this.mode === 'carousel' ? 'Back to Vault Overview' : 'Close Vault & Enter City'
        },
        onClick: () => {
          if (this.mode === 'carousel') {
            this.mode = 'overview';
            this.render();
          } else {
            this.setOpen(false);
            this.onClose?.();
          }
        }
      },
      el('img', {
        className: 'fr-brand-emblem-img',
        attrs: { src: './icons/n-emblem-splash.png', alt: 'Vault Home' }
      })
    );

    // Top-right path nav (/vault in overview, or /heroes /face /dress /pants /shoes in carousel)
    const topRight = el('div', { className: 'fr-top-right' });
    if (this.mode === 'overview') {
      topRight.appendChild(
        el('button', {
          id: 'btn-fr-path-explore',
          className: 'fr-path-link active',
          text: '/vault',
          attrs: { type: 'button' },
          onClick: () => this.enterCarousel('characters')
        })
      );
    } else {
      const navRow = el('div', { className: 'fr-route-nav' });
      for (const tab of TAB_ORDER) {
        navRow.appendChild(
          el('button', {
            className: `fr-path-link${this.activeTab === tab.id ? ' active' : ''}`,
            text: tab.path,
            attrs: { type: 'button', 'data-tab': tab.id },
            onClick: () => this.enterCarousel(tab.id)
          })
        );
      }
      navRow.appendChild(
        el('button', {
          id: 'btn-fr-done-top',
          className: 'fr-top-exit-pill',
          text: 'ENTER CITY →',
          attrs: { type: 'button' },
          onClick: () => {
            this.setOpen(false);
            this.onClose?.();
          }
        })
      );
      topRight.appendChild(navRow);
    }

    const topBar = el('div', { className: 'fr-topbar' }, brandBtn, topRight);

    if (this.mode === 'overview') {
      this.renderOverview(dragLayer, topBar, preset);
    } else {
      this.renderCarousel(dragLayer, topBar);
    }
  }

  private renderOverview(
    dragLayer: HTMLDivElement,
    topBar: HTMLDivElement,
    preset: ReturnType<typeof getPresetById>
  ): void {
    const combos = this.getTotalComboCount().toLocaleString('en-US');

    // Right-top combo counter block (exact visual counterpart to right-top stat block)
    const statBlock = el(
      'div',
      { className: 'fr-overview-stat' },
      el('div', { className: 'fr-stat-num', text: combos }),
      el('div', { className: 'fr-stat-sub', text: 'Combos ready' })
    );

    // Center-left giant hollow + solid display title + two sleek pill CTAs
    const leftHero = el(
      'div',
      { className: 'fr-overview-left' },
      el(
        'h1',
        { className: 'fr-hero-heading' },
        el('span', { className: 'fr-heading-outline', text: 'GARDEN CITY' }),
        el('span', { className: 'fr-heading-solid', text: 'CHARACTER' }),
        el('span', { className: 'fr-heading-solid', text: 'VAULT' })
      ),
      el('div', {
        className: 'fr-overview-active-tag',
        text: `${preset.name} "${preset.codename}" • ${preset.perkTitle}`
      }),
      el(
        'div',
        { className: 'fr-overview-actions' },
        el('button', {
          id: 'btn-fr-explore',
          className: 'fr-pill-primary',
          text: 'EXPLORE',
          attrs: { type: 'button' },
          onClick: () => this.enterCarousel('characters')
        }),
        el('button', {
          id: 'btn-vault-done',
          className: 'fr-pill-secondary',
          text: 'ENTER CITY',
          attrs: { type: 'button' },
          onClick: () => {
            this.setOpen(false);
            this.onClose?.();
          }
        })
      )
    );

    // Bottom-right sleek mini preview teaser pill (matching bottom-right preview pill in frame 00:00)
    const nextHeroIdx = (CHARACTER_PRESETS.findIndex((p) => p.id === this.loadout.presetId) + 1) % CHARACTER_PRESETS.length;
    const teaserPreset = CHARACTER_PRESETS[nextHeroIdx];
    const teaserCanvas = el('canvas', { className: 'fr-teaser-canvas' });
    renderCardPreviewCanvas(
      teaserCanvas,
      'dress',
      { presetId: teaserPreset.id, ...teaserPreset.loadout },
      teaserPreset.accent,
      true
    );

    const teaserCard = el(
      'button',
      {
        id: 'btn-fr-teaser',
        className: 'fr-teaser-card',
        attrs: { type: 'button' },
        onClick: () => this.enterCarousel('characters', nextHeroIdx)
      },
      teaserCanvas,
      el(
        'div',
        { className: 'fr-teaser-meta' },
        el('span', { className: 'fr-teaser-name', text: `${teaserPreset.name} ${teaserPreset.codename}` }),
        el('span', { className: 'fr-teaser-arrow', text: '→' })
      ),
      el('div', { className: 'fr-teaser-bar' })
    );

    // Bottom-center horizontal progress dashes (1 per Vault section)
    const dashes = el('div', { className: 'fr-bottom-dashes' });
    TAB_ORDER.forEach((tab, idx) => {
      dashes.appendChild(
        el('button', {
          className: `fr-dash${idx === 0 ? ' active' : ''}`,
          attrs: { type: 'button', title: `Explore ${tab.label}`, 'aria-label': `Explore ${tab.label}` },
          onClick: () => this.enterCarousel(tab.id)
        })
      );
    });

    this.modalEl.append(dragLayer, topBar, statBlock, leftHero, teaserCard, dashes);
  }

  private renderCarousel(dragLayer: HTMLDivElement, topBar: HTMLDivElement): void {
    const entries = this.getEntriesForTab(this.activeTab);
    if (!entries.length) return;
    const activeIdx = ((this.focusedIndex % entries.length) + entries.length) % entries.length;
    this.focusedIndex = activeIdx;
    const active = entries[activeIdx];

    // Left column: Giant uppercase title, crisp monospace description, big warm peach TRY IT ON / frosted WEARING pill
    const leftDetail = el(
      'div',
      { className: 'fr-carousel-left' },
      el(
        'h2',
        { id: 'vault-perk-title', className: 'fr-item-heading' },
        el('span', { text: active.titleLines[0] }),
        active.titleLines[1] ? el('span', { text: active.titleLines[1] }) : null
      ),
      el('p', { id: 'vault-perk-desc', className: 'fr-item-desc', text: active.desc }),
      el('button', {
        id: 'btn-fr-primary-action',
        className: active.isEquipped ? 'fr-pill-wearing' : 'fr-pill-primary',
        text: active.isEquipped ? 'WEARING' : 'TRY IT ON',
        attrs: { type: 'button' },
        onClick: () => {
          if (!active.isEquipped) {
            active.onEquip();
          }
        }
      }),
      el(
        'div',
        { className: 'fr-left-tools' },
        el('button', {
          id: 'btn-vault-rotate',
          className: `fr-tool-link${this.spinActive ? ' active' : ''}`,
          text: this.spinActive ? '↺ STOP SPIN' : '↺ SPIN 360°',
          attrs: { type: 'button' },
          onClick: () => {
            if (this.onRotateToggle) {
              this.spinActive = this.onRotateToggle();
            } else {
              this.spinActive = !this.spinActive;
            }
            this.render();
          }
        }),
        el('button', {
          id: 'btn-vault-random',
          className: 'fr-tool-link',
          text: '🎲 RANDOM',
          attrs: { type: 'button' },
          onClick: () => this.randomizeLoadout()
        }),
        el('button', {
          id: 'btn-vault-done',
          className: 'fr-tool-link fr-tool-accent',
          text: 'ENTER CITY →',
          attrs: { type: 'button' },
          onClick: () => {
            this.setOpen(false);
            this.onClose?.();
          }
        })
      )
    );

    // Right column: Stacked 3D perspective card deck (up to 3 visible cards: active + 2 peeking behind right!)
    const deckStage = el('div', { className: 'fr-deck-stage' });
    const visibleDepth = Math.min(3, entries.length);

    // Append back-to-front so active card sits cleanly on top
    for (let offset = visibleDepth - 1; offset >= 0; offset--) {
      const idx = (activeIdx + offset) % entries.length;
      const entry = entries[idx];
      const canvas = el('canvas', { className: 'fr-card-canvas' });
      renderCardPreviewCanvas(canvas, this.activeTab, entry.previewLoadout, entry.accent, false);

      const cardBtn = el('button', {
        className: entry.isEquipped ? 'fr-card-pill wearing' : 'fr-card-pill primary',
        text: entry.isEquipped ? 'WEARING' : 'TRY IT ON',
        attrs: { type: 'button' },
        onClick: (e: MouseEvent) => {
          e.stopPropagation();
          if (offset !== 0) {
            this.focusedIndex = idx;
            this.render();
            return;
          }
          if (!entry.isEquipped) {
            entry.onEquip();
          }
        }
      });

      const card = el(
        'div',
        {
          className: `fr-deck-card depth-${offset}${entry.isEquipped ? ' is-wearing' : ''}`,
          attrs: { 'data-card-index': String(idx) },
          onClick: () => {
            if (offset !== 0) {
              this.focusedIndex = idx;
              this.render();
            }
          }
        },
        canvas,
        el(
          'div',
          { className: 'fr-card-footer' },
          el('div', {
            className: 'fr-card-kicker',
            text: `${padTwo(idx + 1)}  /  ${entry.categoryLabel}`
          }),
          el('div', { className: 'fr-card-title', text: entry.name }),
          cardBtn
        )
      );

      deckStage.appendChild(card);
    }

    // Touch swipe left / right on the card deck (essential for Android & tablets)
    deckStage.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) {
          this.swipeStartX = e.touches[0].clientX;
        }
      },
      { passive: true }
    );
    deckStage.addEventListener(
      'touchend',
      (e) => {
        if (e.changedTouches.length === 1) {
          const dx = e.changedTouches[0].clientX - this.swipeStartX;
          if (Math.abs(dx) > 38) {
            this.stepItem(dx < 0 ? 1 : -1);
          }
        }
      },
      { passive: true }
    );

    const deckNav = el(
      'div',
      { className: 'fr-deck-nav' },
      el('button', {
        id: 'btn-fr-prev',
        className: 'fr-nav-circle',
        text: '←',
        attrs: { type: 'button', 'aria-label': 'Previous item' },
        onClick: () => this.stepItem(-1)
      }),
      el('span', {
        id: 'fr-deck-counter',
        className: 'fr-deck-counter',
        text: `${padTwo(activeIdx + 1)}  /  ${padTwo(entries.length)}`
      }),
      el('button', {
        id: 'btn-fr-next',
        className: 'fr-nav-circle',
        text: '→',
        attrs: { type: 'button', 'aria-label': 'Next item' },
        onClick: () => this.stepItem(1)
      })
    );

    const rightDeckCol = el('div', { className: 'fr-carousel-right' }, deckStage, deckNav);

    // Bottom-center horizontal progress indicator dashes
    const dashes = el('div', { className: 'fr-bottom-dashes' });
    entries.forEach((entry, idx) => {
      dashes.appendChild(
        el('button', {
          className: `fr-dash${idx === activeIdx ? ' active' : ''}${entry.isEquipped ? ' equipped' : ''}`,
          attrs: { type: 'button', title: entry.name, 'aria-label': entry.name },
          onClick: () => {
            this.focusedIndex = idx;
            this.render();
          }
        })
      );
    });

    this.modalEl.append(dragLayer, topBar, leftDetail, rightDeckCol, dashes);
  }
}
