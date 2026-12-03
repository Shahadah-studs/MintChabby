interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Vec2 {
  x: number;
  y: number;
}

interface Face3D {
  vertices: Vec3[];
  color: string;
  depth: number;
  stroke?: string;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  color: string;
}

const COLORS = {
  navyDark: '#0b192c',
  navyPrimary: '#162d4c',
  navyLight: '#254875',
  mintPrimary: '#3ef3af',
  mintShade: '#26b881',
  mintHighlight: '#8effd3',
  visorBg: '#071322',
  wallLeft: '#e9e2d0',
  wallRight: '#dfd5be',
  floorBase: '#c89d6c',
  floorTileAlt: '#bc8f5d',
  rugMain: '#1e3e62',
  rugBorder: '#3ef3af',
  sofaNavy: '#1a365d',
  sofaCushion: '#2b548a',
  woodTable: '#6e472b',
  plantPot: '#d97757',
  plantLeaf: '#2ec486',
};

class MintChabbyWorld {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private statusEl: HTMLElement | null;

  private width = 0;
  private height = 0;
  private readonly yaw = Math.PI / 4;
  private readonly pitch = 0.56;
  private scale = 1.0;
  private readonly roomHalf = 220;

  private pos: Vec3 = { x: 0, y: 0, z: 0 };
  private targetPos: Vec3 = { x: 0, y: 0, z: 0 };
  private bodyAngle = 0;
  private headYaw = 0;
  private headPitch = 0;

  private time = 0;
  private walkCycle = 0;
  private jumpVelocity = 0;
  private jumpHeight = 0;
  private happyTimer = 0;
  private blinkTimer = 0;
  private isBlinking = false;

  private mouseScreen: Vec2 = { x: 0, y: 0 };
  private clickMarker: { pos: Vec3; alpha: number } | null = null;
  private particles: Particle[] = [];
  private lastTimestamp = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D context');
    }
    this.ctx = context;
    this.statusEl = document.getElementById('statusText');

    this.resize();
    this.bindEvents();
    requestAnimationFrame(this.loop);
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.scale = Math.min(this.width, this.height) / 680;
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resize());

    window.addEventListener('mousemove', (e: MouseEvent) => {
      this.mouseScreen = { x: e.clientX, y: e.clientY };
    });

    this.canvas.addEventListener('click', (e: MouseEvent) => {
      this.handleClick(e.clientX, e.clientY);
    });
  }

  private project(p: Vec3): { screen: Vec2; depth: number } {
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);

    const rx = p.x * cosY - p.z * sinY;
    const rz = p.x * sinY + p.z * cosY;

    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);

    const ry = p.y * cosP - rz * sinP;
    const depth = p.y * sinP + rz * cosP;

    const perspective = 950 / (950 + depth);
    const screenX = this.width * 0.5 + rx * this.scale * perspective;
    const screenY = this.height * 0.58 - ry * this.scale * perspective;

    return { screen: { x: screenX, y: screenY }, depth };
  }

  private screenToFloor(sx: number, sy: number): Vec3 {
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const sinP = Math.sin(this.pitch);

    const rx = (sx - this.width * 0.5) / this.scale;
    const ry = -(sy - this.height * 0.58) / this.scale;
    const rz = -ry / sinP;

    return {
      x: rx * cosY + rz * sinY,
      y: 0,
      z: -rx * sinY + rz * cosY,
    };
  }

  private handleClick(sx: number, sy: number): void {
    const robotCenter = this.project({
      x: this.pos.x,
      y: this.pos.y + 42 + this.jumpHeight,
      z: this.pos.z,
    });

    const distToRobot = Math.hypot(
      sx - robotCenter.screen.x,
      sy - robotCenter.screen.y
    );

    if (distToRobot < 55 * this.scale) {
      this.triggerHappyJump();
      return;
    }

    const floorHit = this.screenToFloor(sx, sy);
    const clampedX = Math.max(-165, Math.min(165, floorHit.x));
    const clampedZ = Math.max(-110, Math.min(165, floorHit.z));

    this.targetPos = { x: clampedX, y: 0, z: clampedZ };
    this.clickMarker = { pos: { ...this.targetPos }, alpha: 1.0 };
    this.setStatus('Walking across the living room...');
  }

  private triggerHappyJump(): void {
    if (this.jumpHeight <= 1) {
      this.jumpVelocity = 6.8;
    }
    this.happyTimer = 2.2;
    this.setStatus('MintChabby is super happy! (^‿^)');

    for (let i = 0; i < 14; i++) {
      const angle = (Math.PI * 2 * i) / 14;
      const speed = 1.5 + Math.random() * 2.2;
      this.particles.push({
        x: this.pos.x,
        y: this.pos.y + 65 + this.jumpHeight,
        z: this.pos.z,
        vx: Math.cos(angle) * speed,
        vy: 2.5 + Math.random() * 2.5,
        vz: Math.sin(angle) * speed,
        life: 1.0,
        color: i % 2 === 0 ? COLORS.mintPrimary : '#ffd166',
      });
    }
  }

  private setStatus(text: string): void {
    if (this.statusEl && this.statusEl.textContent !== `Status: ${text}`) {
      this.statusEl.textContent = `Status: ${text}`;
    }
  }

  private transformPoint(
    local: Vec3,
    origin: Vec3,
    yawAngle: number,
    pitchAngle = 0
  ): Vec3 {
    const cosP = Math.cos(pitchAngle);
    const sinP = Math.sin(pitchAngle);
    const py = local.y * cosP - local.z * sinP;
    const pz = local.y * sinP + local.z * cosP;

    const cosY = Math.cos(yawAngle);
    const sinY = Math.sin(yawAngle);
    const rx = local.x * cosY + pz * sinY;
    const rz = -local.x * sinY + pz * cosY;

    return { x: origin.x + rx, y: origin.y + py, z: origin.z + rz };
  }

  private createBoxFaces(
    center: Vec3,
    size: Vec3,
    yawAngle: number,
    palette: { top: string; front: string; side: string; bottom?: string },
    pitchAngle = 0
  ): Face3D[] {
    const hx = size.x * 0.5;
    const hy = size.y * 0.5;
    const hz = size.z * 0.5;

    const cornersLocal: Vec3[] = [
      { x: -hx, y: -hy, z: -hz },
      { x: hx, y: -hy, z: -hz },
      { x: hx, y: hy, z: -hz },
      { x: -hx, y: hy, z: -hz },
      { x: -hx, y: -hy, z: hz },
      { x: hx, y: -hy, z: hz },
      { x: hx, y: hy, z: hz },
      { x: -hx, y: hy, z: hz },
    ];

    const worldCorners = cornersLocal.map((c) =>
      this.transformPoint(c, center, yawAngle, pitchAngle)
    );

    const rawFaces: { indices: number[]; color: string }[] = [
      { indices: [3, 2, 6, 7], color: palette.top },
      { indices: [4, 5, 6, 7], color: palette.front },
      { indices: [1, 0, 3, 2], color: palette.front },
      { indices: [5, 1, 2, 6], color: palette.side },
      { indices: [0, 4, 7, 3], color: palette.side },
      { indices: [0, 1, 5, 4], color: palette.bottom || palette.side },
    ];

    return rawFaces.map((f) => {
      const verts = f.indices.map((idx) => worldCorners[idx]);
      const avgDepth =
        verts.reduce((acc, v) => acc + this.project(v).depth, 0) / verts.length;
      return {
        vertices: verts,
        color: f.color,
        depth: avgDepth,
        stroke: 'rgba(11, 25, 44, 0.25)',
      };
    });
  }

  private drawPolygon(face: Face3D): void {
    const projected = face.vertices.map((v) => this.project(v).screen);
    this.ctx.beginPath();
    this.ctx.moveTo(projected[0].x, projected[0].y);
    for (let i = 1; i < projected.length; i++) {
      this.ctx.lineTo(projected[i].x, projected[i].y);
    }
    this.ctx.closePath();
    this.ctx.fillStyle = face.color;
    this.ctx.fill();

    if (face.stroke) {
      this.ctx.strokeStyle = face.stroke;
      this.ctx.lineWidth = 1;
      this.ctx.stroke();
    }
  }

  private update(dt: number): void {
    this.time += dt;

    this.blinkTimer += dt;
    if (!this.isBlinking && this.blinkTimer > 3.4) {
      this.isBlinking = true;
      this.blinkTimer = 0;
    } else if (this.isBlinking && this.blinkTimer > 0.14) {
      this.isBlinking = false;
      this.blinkTimer = 0;
    }

    if (this.happyTimer > 0) {
      this.happyTimer = Math.max(0, this.happyTimer - dt);
      if (this.happyTimer === 0) {
        this.setStatus('Chilling in the Living Room');
      }
    }

    if (this.jumpHeight > 0 || this.jumpVelocity !== 0) {
      this.jumpHeight += this.jumpVelocity;
      this.jumpVelocity -= 0.42;
      if (this.jumpHeight <= 0) {
        this.jumpHeight = 0;
        this.jumpVelocity = 0;
      }
    }

    const dx = this.targetPos.x - this.pos.x;
    const dz = this.targetPos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 2.5) {
      const moveStep = Math.min(dist, 115 * dt);
      this.pos.x += (dx / dist) * moveStep;
      this.pos.z += (dz / dist) * moveStep;

      const desiredAngle = Math.atan2(dx, dz);
      this.bodyAngle = this.lerpAngle(this.bodyAngle, desiredAngle, 0.16);
      this.walkCycle += dt * 11;
    } else {
      this.walkCycle = 0;
      if (this.happyTimer === 0 && dist > 0) {
        this.targetPos = { ...this.pos };
        this.setStatus('Chilling in the Living Room');
      }
    }

    const headScreen = this.project({
      x: this.pos.x,
      y: this.pos.y + 62 + this.jumpHeight,
      z: this.pos.z,
    }).screen;

    const lookDx = this.mouseScreen.x - headScreen.x;
    const lookDy = this.mouseScreen.y - headScreen.y;

    const targetHeadYaw = Math.max(-0.65, Math.min(0.65, lookDx * 0.0022));
    const targetHeadPitch = Math.max(-0.35, Math.min(0.35, lookDy * 0.0018));

    this.headYaw += (targetHeadYaw - this.headYaw) * 0.14;
    this.headPitch += (targetHeadPitch - this.headPitch) * 0.14;

    if (this.clickMarker) {
      this.clickMarker.alpha -= dt * 1.4;
      if (this.clickMarker.alpha <= 0) {
        this.clickMarker = null;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.z += p.vz;
      p.vy -= 0.15;
      p.life -= dt * 1.3;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;
    return a + diff * t;
  }

  private renderLivingRoom(): void {
    const r = this.roomHalf;
    const wallH = 190;

    const tileCount = 8;
    const tileSize = (r * 2) / tileCount;
    for (let ix = 0; ix < tileCount; ix++) {
      for (let iz = 0; iz < tileCount; iz++) {
        const x0 = -r + ix * tileSize;
        const z0 = -r + iz * tileSize;
        const isAlt = (ix + iz) % 2 === 0;
        this.drawPolygon({
          vertices: [
            { x: x0, y: 0, z: z0 },
            { x: x0 + tileSize, y: 0, z: z0 },
            { x: x0 + tileSize, y: 0, z: z0 + tileSize },
            { x: x0, y: 0, z: z0 + tileSize },
          ],
          color: isAlt ? COLORS.floorBase : COLORS.floorTileAlt,
          depth: 0,
        });
      }
    }

    this.drawPolygon({
      vertices: [
        { x: -r, y: 0, z: -r },
        { x: -r, y: 0, z: r },
        { x: -r, y: wallH, z: r },
        { x: -r, y: wallH, z: -r },
      ],
      color: COLORS.wallLeft,
      depth: 0,
      stroke: '#cbbba0',
    });

    this.drawPolygon({
      vertices: [
        { x: -r, y: 0, z: -r },
        { x: r, y: 0, z: -r },
        { x: r, y: wallH, z: -r },
        { x: -r, y: wallH, z: -r },
      ],
      color: COLORS.wallRight,
      depth: 0,
      stroke: '#cbbba0',
    });

    this.drawPolygon({
      vertices: [
        { x: 10, y: 65, z: -r + 1 },
        { x: 120, y: 65, z: -r + 1 },
        { x: 120, y: 145, z: -r + 1 },
        { x: 10, y: 145, z: -r + 1 },
      ],
      color: '#a8e6ff',
      depth: 0,
      stroke: '#ffffff',
    });

    this.drawPolygon({
      vertices: [
        { x: -r + 1, y: 75, z: -50 },
        { x: -r + 1, y: 75, z: 30 },
        { x: -r + 1, y: 135, z: 30 },
        { x: -r + 1, y: 135, z: -50 },
      ],
      color: COLORS.navyPrimary,
      depth: 0,
      stroke: COLORS.mintPrimary,
    });

    this.drawPolygon({
      vertices: [
        { x: -115, y: 0.5, z: -85 },
        { x: 125, y: 0.5, z: -85 },
        { x: 125, y: 0.5, z: 115 },
        { x: -115, y: 0.5, z: 115 },
      ],
      color: COLORS.rugMain,
      depth: 0,
      stroke: COLORS.rugBorder,
    });

    const furnitureFaces: Face3D[] = [
      ...this.createBoxFaces(
        { x: -175, y: 18, z: 10 },
        { x: 56, y: 36, z: 145 },
        0,
        { top: COLORS.sofaCushion, front: COLORS.sofaNavy, side: '#132844' }
      ),
      ...this.createBoxFaces(
        { x: -195, y: 45, z: 10 },
        { x: 18, y: 52, z: 145 },
        0,
        { top: COLORS.sofaCushion, front: COLORS.sofaNavy, side: '#132844' }
      ),
      ...this.createBoxFaces(
        { x: -85, y: 18, z: 15 },
        { x: 42, y: 8, z: 75 },
        0,
        { top: '#8c5a36', front: COLORS.woodTable, side: '#54351e' }
      ),
      ...this.createBoxFaces(
        { x: -180, y: 16, z: -175 },
        { x: 30, y: 32, z: 30 },
        0,
        { top: '#b85d40', front: COLORS.plantPot, side: '#a34e33' }
      ),
      ...this.createBoxFaces(
        { x: -180, y: 48, z: -175 },
        { x: 42, y: 42, z: 42 },
        0.3,
        { top: COLORS.mintPrimary, front: COLORS.plantLeaf, side: '#219e6a' }
      ),
      ...this.createBoxFaces(
        { x: 65, y: 18, z: -185 },
        { x: 110, y: 36, z: 36 },
        0,
        { top: '#2b4c7e', front: COLORS.navyPrimary, side: COLORS.navyDark }
      ),
    ];

    furnitureFaces.sort((a, b) => b.depth - a.depth);
    for (const face of furnitureFaces) {
      this.drawPolygon(face);
    }
  }

  private renderMintChabby(): void {
    const hoverBob =
      this.walkCycle > 0
        ? Math.abs(Math.sin(this.walkCycle)) * 4
        : Math.sin(this.time * 3) * 2;
    const baseY = this.pos.y + this.jumpHeight + hoverBob;

    const shadowScale = Math.max(0.45, 1 - this.jumpHeight / 120);
    const shadowCenter = this.project({ x: this.pos.x, y: 1, z: this.pos.z });
    this.ctx.beginPath();
    this.ctx.ellipse(
      shadowCenter.screen.x,
      shadowCenter.screen.y,
      26 * this.scale * shadowScale,
      14 * this.scale * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    this.ctx.fillStyle = 'rgba(11, 25, 44, 0.35)';
    this.ctx.fill();

    const leftLegZ = Math.sin(this.walkCycle) * 7;
    const rightLegZ = -Math.sin(this.walkCycle) * 7;
    const rightArmPitch =
      this.happyTimer > 0
        ? -2.5 + Math.sin(this.time * 18) * 0.45
        : -leftLegZ * 0.08;
    const leftArmPitch = rightLegZ * 0.08;

    const robotFaces: Face3D[] = [
      ...this.createBoxFaces(
        this.transformPoint(
          { x: -10, y: 7, z: leftLegZ },
          { x: this.pos.x, y: this.jumpHeight, z: this.pos.z },
          this.bodyAngle
        ),
        { x: 11, y: 14, z: 16 },
        this.bodyAngle,
        { top: COLORS.navyLight, front: COLORS.navyPrimary, side: COLORS.navyDark }
      ),
      ...this.createBoxFaces(
        this.transformPoint(
          { x: 10, y: 7, z: rightLegZ },
          { x: this.pos.x, y: this.jumpHeight, z: this.pos.z },
          this.bodyAngle
        ),
        { x: 11, y: 14, z: 16 },
        this.bodyAngle,
        { top: COLORS.navyLight, front: COLORS.navyPrimary, side: COLORS.navyDark }
      ),
      ...this.createBoxFaces(
        { x: this.pos.x, y: baseY + 30, z: this.pos.z },
        { x: 32, y: 30, z: 24 },
        this.bodyAngle,
        { top: COLORS.mintHighlight, front: COLORS.mintPrimary, side: COLORS.mintShade }
      ),
      ...this.createBoxFaces(
        this.transformPoint(
          { x: 0, y: 31, z: 12.5 },
          { x: this.pos.x, y: baseY, z: this.pos.z },
          this.bodyAngle
        ),
        { x: 18, y: 14, z: 3 },
        this.bodyAngle,
        { top: COLORS.navyLight, front: COLORS.navyDark, side: COLORS.navyPrimary }
      ),
      ...this.createBoxFaces(
        this.transformPoint(
          { x: -21, y: 30, z: 0 },
          { x: this.pos.x, y: baseY, z: this.pos.z },
          this.bodyAngle
        ),
        { x: 8, y: 22, z: 8 },
        this.bodyAngle,
        { top: COLORS.navyLight, front: COLORS.navyPrimary, side: COLORS.navyDark },
        leftArmPitch
      ),
      ...this.createBoxFaces(
        this.transformPoint(
          { x: 21, y: 34, z: 0 },
          { x: this.pos.x, y: baseY, z: this.pos.z },
          this.bodyAngle
        ),
        { x: 8, y: 22, z: 8 },
        this.bodyAngle,
        { top: COLORS.mintHighlight, front: COLORS.mintPrimary, side: COLORS.mintShade },
        rightArmPitch
      ),
    ];

    const totalHeadYaw = this.bodyAngle + this.headYaw;
    const headCenter = { x: this.pos.x, y: baseY + 60, z: this.pos.z };

    robotFaces.push(
      ...this.createBoxFaces(
        headCenter,
        { x: 40, y: 30, z: 32 },
        totalHeadYaw,
        { top: COLORS.navyPrimary, front: COLORS.mintPrimary, side: COLORS.mintShade },
        this.headPitch
      ),
      ...this.createBoxFaces(
        this.transformPoint({ x: -22, y: 0, z: 0 }, headCenter, totalHeadYaw, this.headPitch),
        { x: 5, y: 14, z: 14 },
        totalHeadYaw,
        { top: COLORS.navyLight, front: COLORS.navyDark, side: COLORS.navyPrimary },
        this.headPitch
      ),
      ...this.createBoxFaces(
        this.transformPoint({ x: 22, y: 0, z: 0 }, headCenter, totalHeadYaw, this.headPitch),
        { x: 5, y: 14, z: 14 },
        totalHeadYaw,
        { top: COLORS.navyLight, front: COLORS.navyDark, side: COLORS.navyPrimary },
        this.headPitch
      ),
      ...this.createBoxFaces(
        this.transformPoint({ x: 0, y: 20, z: 0 }, headCenter, totalHeadYaw, this.headPitch),
        { x: 4, y: 10, z: 4 },
        totalHeadYaw,
        { top: COLORS.navyLight, front: COLORS.navyDark, side: COLORS.navyPrimary },
        this.headPitch
      ),
      ...this.createBoxFaces(
        this.transformPoint({ x: 0, y: 27, z: 0 }, headCenter, totalHeadYaw, this.headPitch),
        { x: 9, y: 9, z: 9 },
        totalHeadYaw,
        { top: '#ffffff', front: COLORS.mintPrimary, side: COLORS.mintHighlight },
        this.headPitch
      )
    );

    robotFaces.sort((a, b) => b.depth - a.depth);
    for (const face of robotFaces) {
      this.drawPolygon(face);
    }

    this.renderRobotFaceScreen(headCenter, totalHeadYaw);
  }

  private renderRobotFaceScreen(headCenter: Vec3, totalHeadYaw: number): void {
    const visorCorners = [
      { x: -15, y: -9, z: 16.4 },
      { x: 15, y: -9, z: 16.4 },
      { x: 15, y: 9, z: 16.4 },
      { x: -15, y: 9, z: 16.4 },
    ].map((pt) =>
      this.project(
        this.transformPoint(pt, headCenter, totalHeadYaw, this.headPitch)
      ).screen
    );

    this.ctx.beginPath();
    this.ctx.moveTo(visorCorners[0].x, visorCorners[0].y);
    for (let i = 1; i < visorCorners.length; i++) {
      this.ctx.lineTo(visorCorners[i].x, visorCorners[i].y);
    }
    this.ctx.closePath();
    this.ctx.fillStyle = COLORS.visorBg;
    this.ctx.fill();
    this.ctx.strokeStyle = COLORS.navyLight;
    this.ctx.lineWidth = 1.5;
    this.ctx.stroke();

    const leftEyePos = this.project(
      this.transformPoint({ x: -7, y: 1, z: 16.8 }, headCenter, totalHeadYaw, this.headPitch)
    ).screen;
    const rightEyePos = this.project(
      this.transformPoint({ x: 7, y: 1, z: 16.8 }, headCenter, totalHeadYaw, this.headPitch)
    ).screen;

    this.ctx.fillStyle = COLORS.mintPrimary;
    this.ctx.strokeStyle = COLORS.mintPrimary;
    this.ctx.lineWidth = 2.2 * this.scale;

    if (this.happyTimer > 0) {
      [leftEyePos, rightEyePos].forEach((eye) => {
        this.ctx.beginPath();
        this.ctx.arc(eye.x, eye.y + 2, 3.5 * this.scale, Math.PI, 0);
        this.ctx.stroke();
      });
    } else if (this.isBlinking) {
      [leftEyePos, rightEyePos].forEach((eye) => {
        this.ctx.beginPath();
        this.ctx.moveTo(eye.x - 3.5 * this.scale, eye.y);
        this.ctx.lineTo(eye.x + 3.5 * this.scale, eye.y);
        this.ctx.stroke();
      });
    } else {
      [leftEyePos, rightEyePos].forEach((eye) => {
        this.ctx.beginPath();
        this.ctx.arc(eye.x, eye.y, 3.2 * this.scale, 0, Math.PI * 2);
        this.ctx.fill();
      });
    }
  }

  private renderEffects(): void {
    if (this.clickMarker) {
      const p = this.project(this.clickMarker.pos).screen;
      const radius = (1.1 - this.clickMarker.alpha) * 32 * this.scale;
      this.ctx.beginPath();
      this.ctx.ellipse(p.x, p.y, radius, radius * 0.55, 0, 0, Math.PI * 2);
      this.ctx.strokeStyle = `rgba(62, 243, 175, ${this.clickMarker.alpha})`;
      this.ctx.lineWidth = 2.5;
      this.ctx.stroke();
    }

    for (const pt of this.particles) {
      const s = this.project({ x: pt.x, y: pt.y, z: pt.z }).screen;
      this.ctx.globalAlpha = Math.max(0, pt.life);
      this.ctx.fillStyle = pt.color;
      this.ctx.beginPath();
      this.ctx.arc(s.x, s.y, 3.5 * this.scale, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.globalAlpha = 1;
  }

  private loop = (timestamp: number): void => {
    const dt = Math.min(0.05, (timestamp - this.lastTimestamp) / 1000 || 0.016);
    this.lastTimestamp = timestamp;

    this.ctx.clearRect(0, 0, this.width, this.height);

    this.update(dt);
    this.renderLivingRoom();
    this.renderEffects();
    this.renderMintChabby();

    requestAnimationFrame(this.loop);
  };
}

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('worldCanvas') as HTMLCanvasElement | null;
  if (canvas) {
    new MintChabbyWorld(canvas);
  }
});
