import * as THREE from 'three';

export const FITTING_ROOM_ORIGIN = new THREE.Vector3(0, 620, 0);

/**
 * Dark luxury 3D Fitting-Room Studio Stage:
 * Glossy obsidian turntable floor, concentric glowing warm-orange neon rings,
 * suspended overhead ceiling rings, architectural gallery columns, warm bokeh
 * backdrop lights, 3-point studio rim lighting, and an upward warm energy
 * shimmer sweep whenever a character or garment is equipped.
 *
 * Lives at FITTING_ROOM_ORIGIN (high above the city) and is toggled visible
 * ONLY while Characters & Vault is open so the Bengaluru open world stays
 * 100% untouched and zero outdoor geometry can clip into the studio.
 */
export class FittingRoomStage {
  public readonly group = new THREE.Group();
  public isActive = false;

  private scene: THREE.Scene;
  private floorRings: THREE.Mesh[] = [];
  private ringBaseOpacities: number[] = [];
  private overheadRings: THREE.Mesh[] = [];
  private bokehPoints: THREE.Mesh[] = [];
  private equipSweepRing: THREE.Mesh;
  private equipSweepMat: THREE.MeshBasicMaterial;
  private equipSweepTimer = 0;
  private pulseTime = 0;

  // Saved outdoor scene lighting/fog/environment state restored when exiting studio
  private prevFogDensity = 0.00055;
  private prevBackground: THREE.Color | THREE.Texture | null = null;
  private prevEnvironment: THREE.Texture | null = null;
  private studioBgColor = new THREE.Color(0x050302);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.name = 'FittingRoomStudioStage';
    this.group.position.copy(FITTING_ROOM_ORIGIN);
    this.group.visible = false;

    this.buildChamber();
    this.buildGlossyFloor();
    this.buildNeonRings();
    this.buildGalleryColumnsAndBokeh();
    this.buildStudioLights();

    // Sleek razor-thin warm-amber shimmer ring triggered on "TRY IT ON" / equip
    this.equipSweepMat = new THREE.MeshBasicMaterial({
      color: 0xff9b48,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.equipSweepRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.008, 10, 56), this.equipSweepMat);
    this.equipSweepRing.rotation.x = Math.PI / 2;
    this.equipSweepRing.visible = false;
    this.group.add(this.equipSweepRing);

    scene.add(this.group);
  }

  private buildChamber(): void {
    // Enclosed obsidian studio drum so no outdoor sky leaks into the fitting room
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x0a0605,
      roughness: 0.85,
      metalness: 0.15,
      side: THREE.BackSide
    });
    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 10.5, 40, 1, true), wallMat);
    chamber.position.y = 4.9;
    this.group.add(chamber);

    const capMat = new THREE.MeshBasicMaterial({ color: 0x050303 });
    const ceiling = new THREE.Mesh(new THREE.CircleGeometry(11.6, 36), capMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 9.8;
    this.group.add(ceiling);
  }

  private buildGlossyFloor(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(256, 256, 16, 256, 256, 256);
      grad.addColorStop(0.0, '#1c100a');
      grad.addColorStop(0.18, '#0c0705');
      grad.addColorStop(0.28, '#26130a');
      grad.addColorStop(0.35, '#090605');
      grad.addColorStop(0.5, '#1d0f08');
      grad.addColorStop(0.58, '#070504');
      grad.addColorStop(1.0, '#040303');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle reflective warm glow reflections around ring radii
      const drawRingReflection = (r: number, alpha: number) => {
        const g = ctx.createRadialGradient(256, 256, Math.max(1, r - 24), 256, 256, r + 24);
        g.addColorStop(0, 'rgba(255, 120, 40, 0)');
        g.addColorStop(0.5, `rgba(255, 130, 55, ${alpha})`);
        g.addColorStop(1, 'rgba(255, 120, 40, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(256, 256, r + 24, 0, Math.PI * 2);
        ctx.fill();
      };
      drawRingReflection(72, 0.28);
      drawRingReflection(126, 0.22);
      drawRingReflection(190, 0.16);
    }

    const floorTex = new THREE.CanvasTexture(canvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    const floorMat = new THREE.MeshBasicMaterial({
      map: floorTex
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(11.4, 56), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.005;
    this.group.add(floor);
  }

  private buildNeonRings(): void {
    // 4 concentric glowing warm peach-orange floor rings + soft additive bloom halos
    const floorSpecs = [
      { radius: 1.55, tube: 0.026, color: 0xff9a52, haloW: 0.16, opacity: 0.96 },
      { radius: 2.65, tube: 0.022, color: 0xff7b2e, haloW: 0.18, opacity: 0.88 },
      { radius: 4.15, tube: 0.02, color: 0xff6a1e, haloW: 0.2, opacity: 0.72 },
      { radius: 5.9, tube: 0.018, color: 0xe65b14, haloW: 0.22, opacity: 0.5 }
    ];

    for (const spec of floorSpecs) {
      const coreMat = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.opacity
      });
      const core = new THREE.Mesh(new THREE.TorusGeometry(spec.radius, spec.tube, 10, 72), coreMat);
      core.rotation.x = Math.PI / 2;
      core.position.y = 0.015;
      this.group.add(core);
      this.floorRings.push(core);
      this.ringBaseOpacities.push(spec.opacity);

      // Soft additive floor glow halo
      const haloMat = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.opacity * 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(0.1, spec.radius - spec.haloW), spec.radius + spec.haloW, 64),
        haloMat
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.006;
      this.group.add(halo);
    }

    // 2 overhead glowing warm peach halo rings suspended at ceiling height (matching studio framing)
    const ceilingSpecs = [
      { radius: 2.35, y: 3.15, tube: 0.026, color: 0xffb882, opacity: 0.92 },
      { radius: 3.05, y: 3.38, tube: 0.022, color: 0xff8c3e, opacity: 0.78 }
    ];
    for (const cs of ceilingSpecs) {
      const mat = new THREE.MeshBasicMaterial({
        color: cs.color,
        transparent: true,
        opacity: cs.opacity
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(cs.radius, cs.tube, 10, 72), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = cs.y;
      this.group.add(ring);
      this.overheadRings.push(ring);
    }

    // Subtle glowing horizontal light accent bars in mid-depth background
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xff8838,
      transparent: true,
      opacity: 0.65
    });
    const streak1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.022, 0.022), streakMat);
    streak1.position.set(0.0, 0.72, -3.5);
    this.group.add(streak1);

    const streak2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.018, 0.018), streakMat);
    streak2.position.set(-1.3, 0.95, -4.1);
    streak2.rotation.y = 0.22;
    this.group.add(streak2);
  }

  private buildGalleryColumnsAndBokeh(): void {
    // Architectural dark gallery columns in a semi-circle behind the avatar (1 instanced draw call)
    const colGeo = new THREE.BoxGeometry(0.42, 6.8, 0.42);
    const colMat = new THREE.MeshStandardMaterial({
      color: 0x1e120c,
      roughness: 0.48,
      metalness: 0.45
    });
    const colCount = 14;
    const cols = new THREE.InstancedMesh(colGeo, colMat, colCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < colCount; i++) {
      const angle = (i / colCount) * Math.PI * 2;
      const r = 7.4;
      dummy.position.set(Math.cos(angle) * r, 3.3, Math.sin(angle) * r);
      dummy.rotation.set(0, -angle, 0);
      dummy.updateMatrix();
      cols.setMatrixAt(i, dummy.matrix);
    }
    cols.instanceMatrix.needsUpdate = true;
    this.group.add(cols);

    // Warm dark wood/glass backdrop louver strips behind the hero
    const panelGeo = new THREE.BoxGeometry(1.15, 5.2, 0.08);
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0x2a160c,
      roughness: 0.35,
      metalness: 0.3,
      emissive: 0x261006,
      emissiveIntensity: 0.55
    });
    const panels = new THREE.InstancedMesh(panelGeo, panelMat, 10);
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI * 0.85 + (i / 9) * Math.PI * 1.7;
      const r = 8.4;
      dummy.position.set(Math.cos(angle) * r, 2.5, Math.sin(angle) * r);
      dummy.rotation.set(0, -angle + Math.PI / 2, 0);
      dummy.updateMatrix();
      panels.setMatrixAt(i, dummy.matrix);
    }
    panels.instanceMatrix.needsUpdate = true;
    this.group.add(panels);

    // Soft radial bokeh glow texture for out-of-focus studio warm lights
    const bokehCanvas = document.createElement('canvas');
    bokehCanvas.width = 64;
    bokehCanvas.height = 64;
    const bctx = bokehCanvas.getContext('2d');
    if (bctx) {
      const g = bctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(255, 224, 185, 0.95)');
      g.addColorStop(0.35, 'rgba(255, 148, 66, 0.65)');
      g.addColorStop(0.75, 'rgba(255, 92, 28, 0.18)');
      g.addColorStop(1.0, 'rgba(255, 92, 28, 0)');
      bctx.fillStyle = g;
      bctx.fillRect(0, 0, 64, 64);
    }
    const bokehTex = new THREE.CanvasTexture(bokehCanvas);
    bokehTex.colorSpace = THREE.SRGBColorSpace;
    const bokehGeo = new THREE.PlaneGeometry(0.85, 0.85);

    const bokehPlacements: Array<[number, number, number, number]> = [
      [-2.8, 1.85, -6.4, 0.95],
      [-1.9, 2.35, -6.9, 1.25],
      [-0.6, 1.6, -7.1, 1.05],
      [0.85, 2.1, -7.0, 1.4],
      [1.7, 1.55, -6.5, 0.9],
      [2.9, 2.25, -6.2, 1.15],
      [-3.9, 1.35, -5.6, 0.8],
      [3.8, 1.45, -5.4, 0.85],
      [0.1, 2.65, -7.3, 1.1],
      [-1.2, 1.25, -6.7, 0.72]
    ];

    for (const [bx, by, bz, sc] of bokehPlacements) {
      const mat = new THREE.MeshBasicMaterial({
        map: bokehTex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const disc = new THREE.Mesh(bokehGeo, mat);
      disc.position.set(bx, by, bz);
      disc.scale.setScalar(sc);
      this.group.add(disc);
      this.bokehPoints.push(disc);
    }
  }

  private buildStudioLights(): void {
    // 1. Clean warm studio key light from front-left (high contrast fashion lighting)
    const keyLight = new THREE.DirectionalLight(0xffe7d1, 2.2);
    keyLight.position.set(-2.6, 3.8, 4.2);
    keyLight.target.position.set(0, 1.0, 0);
    this.group.add(keyLight);
    this.group.add(keyLight.target);

    // 2. Signature warm amber-orange rim light behind-right to outline shoulders & silhouette
    const rimLight = new THREE.PointLight(0xff8433, 6.2, 11, 1.6);
    rimLight.position.set(2.1, 2.3, -2.1);
    this.group.add(rimLight);

    // 3. Soft warm-to-obsidian studio bounce hemisphere
    const fillLight = new THREE.HemisphereLight(0xffdfc4, 0x26140a, 0.88);
    this.group.add(fillLight);
  }

  public setActive(active: boolean): void {
    if (this.isActive === active) return;
    this.isActive = active;
    this.group.visible = active;

    if (active) {
      this.prevBackground = this.scene.background;
      this.prevEnvironment = this.scene.environment;
      this.scene.background = this.studioBgColor;
      this.scene.environment = null;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.prevFogDensity = this.scene.fog.density;
        this.scene.fog.density = 0;
      }
    } else {
      this.scene.background = this.prevBackground;
      this.scene.environment = this.prevEnvironment;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = this.prevFogDensity;
      }
    }
  }

  /**
   * Fires a sleek subtle warm peach-orange upward shimmer around the character when equipping an item.
   */
  public triggerEquipFlash(): void {
    this.equipSweepTimer = 0.36;
    this.equipSweepRing.visible = true;
    this.equipSweepRing.position.y = 0.08;
    this.equipSweepMat.opacity = 0.58;
  }

  public update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.isActive) return;
    this.pulseTime += dt;

    // Gentle living studio glow pulse on floor & overhead neon rings
    for (let i = 0; i < this.floorRings.length; i++) {
      const mat = this.floorRings[i].material as THREE.MeshBasicMaterial;
      const base = this.ringBaseOpacities[i];
      const wave = Math.sin(this.pulseTime * 2.1 - i * 0.7) * 0.09;
      const flashBoost = this.equipSweepTimer > 0 ? 0.16 * (this.equipSweepTimer / 0.52) : 0;
      mat.opacity = Math.min(1, Math.max(0.35, base + wave + flashBoost));
    }

    for (let i = 0; i < this.overheadRings.length; i++) {
      const mat = this.overheadRings[i].material as THREE.MeshBasicMaterial;
      mat.opacity = 0.78 + Math.sin(this.pulseTime * 1.7 + i) * 0.1;
    }

    // Billboard bokeh discs gently toward camera
    for (let i = 0; i < this.bokehPoints.length; i++) {
      const b = this.bokehPoints[i];
      b.lookAt(camera.position);
      const mat = b.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.52 + Math.sin(this.pulseTime * 1.4 + i * 1.3) * 0.2;
    }

    // Equip shimmer ring sweep from boots to head
    if (this.equipSweepTimer > 0) {
      this.equipSweepTimer = Math.max(0, this.equipSweepTimer - dt);
      const p = 1 - this.equipSweepTimer / 0.36;
      this.equipSweepRing.position.y = 0.06 + p * 1.88;
      const sc = 0.94 + Math.sin(p * Math.PI) * 0.16;
      this.equipSweepRing.scale.set(sc, sc, 1);
      this.equipSweepMat.opacity = Math.sin(p * Math.PI) * 0.56;
      if (this.equipSweepTimer <= 0) {
        this.equipSweepRing.visible = false;
      }
    }
  }
}
