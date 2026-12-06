import * as THREE from 'three';
import { GAME, WORLD } from '../config/constants.ts';
import type { IBuiltAsset } from '../config/interfaces.ts';
import type { Explosions } from '../fx/Explosions.ts';
import { dotCount, formatScore } from '../game/formatScore.ts';
import type { TopTenScores } from '../game/TopTenScores.ts';
import { cellSize, type VoxelFont } from '../text/VoxelFont.ts';
import { DebrisRenderer } from '../fx/DebrisRenderer.ts';
import { VoxelAssembler, type IAssemblyConfig } from '../fx/VoxelAssembler.ts';
import { VOXEL_SIZE } from '../config/constants.ts';

const CX = WORLD.width / 2;
const CZ = WORLD.height / 2;

const TITLE_ASSEMBLY: IAssemblyConfig = {
  assembleSeconds: GAME.titleAssemble,
  travelSeconds: 2.1,
  dropHeight: GAME.titleDropHeight,
  scatter: 250,
  curve: 0.25,
  spinTurns: 1.5,
  flashSeconds: 0.25,
  flashIntensity: 1.5,
};

/** Places an object at world (x, z) with the sim's clockwise rotation. */
function place(o: THREE.Object3D, x: number, z: number, rot = 0): void {
  o.position.set(x, 0, z);
  o.rotation.y = -rot;
}

function clearGroup(g: THREE.Group): void {
  g.clear();
}

/** SCORE top left, LIVES top right. */
export class Hud {
  public readonly group = new THREE.Group();
  private readonly left = new THREE.Group();
  private readonly right = new THREE.Group();
  private score = -1;
  private lives = -1;
  private readonly unit = 2.0;
  private readonly font: VoxelFont;

  constructor(font: VoxelFont) {
    this.font = font;
    this.group.position.y = GAME.textHeight;
    this.group.add(this.left, this.right);
  }

  public update(score: number, lives: number): void {
    const margin = 30;
    const z = margin + this.unit * 3;
    if (score !== this.score) {
      this.score = score;
      clearGroup(this.left);
      this.left.add(this.font.makeText(`SCORE: ${formatScore(score, GAME.scoreDigits)}`, this.unit, this.font.green, 'left'));
      place(this.left, margin, z);
    }
    if (lives !== this.lives) {
      this.lives = lives;
      clearGroup(this.right);
      this.right.add(this.font.makeText(`LIVES: ${lives}`, this.unit, this.font.green, 'right'));
      place(this.right, WORLD.width - margin, z);
    }
  }
}

interface IFlyingLetter {
  ch: string;
  mesh: THREE.Mesh;
  tx: number;
  tz: number;
  sx: number;
  sz: number;
  spin: number;
  exploded: boolean;
}

/** GAME OVER: letters fly in from off screen spinning, settle upright, hold, then explode. */
export class GameOverScreen {
  public readonly group = new THREE.Group();
  private letters: IFlyingLetter[] = [];
  private readonly scale = 2;
  private readonly font: VoxelFont;
  private readonly explosions: Pick<Explosions<never>, 'burstUnscaled'>;

  constructor(font: VoxelFont, explosions: Pick<Explosions<never>, 'burstUnscaled'>) {
    this.font = font;
    this.explosions = explosions;
    this.group.position.y = GAME.textHeight;
  }

  public start(): void {
    this.clear();
    const unit = cellSize(this.scale);
    const text = 'GAME OVER';
    const total = this.font.measure(text, unit);
    let x = CX - total / 2;
    for (const ch of text) {
      const w = this.font.cellsWide(ch) * unit;
      const mesh = this.font.makeChar(ch, unit, this.font.green);
      if (mesh) {
        const angle = Math.random() * Math.PI * 2;
        const dir = Math.random() < 0.5 ? -1 : 1;
        this.letters.push({
          ch,
          mesh,
          tx: x + w / 2,
          tz: CZ,
          sx: CX + Math.cos(angle) * 700,
          sz: CZ + Math.sin(angle) * 700,
          spin: dir * Math.PI * 2 * (1 + Math.floor(Math.random() * 2)),
          exploded: false,
        });
        this.group.add(mesh);
      }
      x += w + unit;
    }
    this.update(0);
  }

  /** `t` is the seconds since GAME OVER began. */
  public update(t: number): void {
    const u = Math.min(t / GAME.gameOverFly, 1);
    const ease = 1 - (1 - u) ** 3;
    const explode = t >= GAME.gameOverFly + GAME.gameOverHold;
    for (const l of this.letters) {
      if (l.exploded) continue;
      const x = l.sx + (l.tx - l.sx) * ease;
      const z = l.sz + (l.tz - l.sz) * ease;
      place(l.mesh, x, z, l.spin * (1 - ease));
      if (explode) {
        l.exploded = true;
        this.group.remove(l.mesh);
        this.explosions.burstUnscaled(this.font.makeCloud(l.ch, this.scale, GAME.colorGreen), 'asteroid', x, z, 0);
      }
    }
  }

  public clear(): void {
    clearGroup(this.group);
    this.letters = [];
  }
}

/** Shared page furniture. */
abstract class Page {
  public readonly group = new THREE.Group();

  protected readonly font: VoxelFont;

  constructor(font: VoxelFont) {
    this.font = font;
    this.group.position.y = GAME.textHeight;
  }

  protected text(s: string, unit: number, x: number, z: number, align: 'left' | 'center' | 'right', magenta = false, red = false): void {
    const t = this.font.makeText(s, unit, red ? this.font.red : magenta ? this.font.magenta : this.font.green, align);
    place(t, x, z);
    this.group.add(t);
  }

  /** Leader dots between two x positions, centred vertically on z. */
  protected dots(fromX: number, toX: number, z: number, unit: number, magenta = false): void {
    const pitch = this.font.measure('.', unit) + unit;
    const n = dotCount(toX - fromX, pitch);
    this.text('.'.repeat(n), unit, fromX, z, 'left', magenta);
  }

  public clear(): void {
    clearGroup(this.group);
  }
}

/** COVOIDS: built from loose cubes dropping in from above, then replaced by the real text. */
export class TitlePage extends Page {
  private assembler: VoxelAssembler | null = null;
  private view: DebrisRenderer | null = null;

  public show(): void {
    this.clear();
    const scale = 4;
    const unit = cellSize(scale);
    const word = 'COVOIDS';
    const total = this.font.measure(word, unit);
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    let x = CX - total / 2;
    for (const ch of word) {
      const w = this.font.cellsWide(ch) * unit;
      const cloud = this.font.makeCloud(ch, 1, GAME.colorTitle);   // scale 1 = one particle per cell, positions in cell units
      for (let i = 0; i < cloud.count; i++) {
        xs.push(x + w / 2 + cloud.x[i] * unit);                    // was * VOXEL_SIZE
        ys.push(0);
        zs.push(CZ + cloud.z[i] * unit);                           // was * VOXEL_SIZE
      }
      x += w + unit;
    }
    const n = xs.length;
    const g = new THREE.Color(GAME.colorTitle);
    const target = {
      count: n,
      x: Float32Array.from(xs),
      y: Float32Array.from(ys),
      z: Float32Array.from(zs),
      r: new Float32Array(n).fill(g.r),
      g: new Float32Array(n).fill(g.g),
      b: new Float32Array(n).fill(g.b),
    };
    this.assembler = new VoxelAssembler(target, unit, TITLE_ASSEMBLY);   // cube size was VOXEL_SIZE
    this.view = new DebrisRenderer(n);
    this.view.castShadows(true);
    this.view.sync(this.assembler);
    this.group.add(this.view.mesh);
  }

  public update(dt: number): void {
    if (!this.assembler || !this.view) return;
    this.assembler.update(dt);
    this.view.sync(this.assembler);
    if (!this.assembler.done) return;
    this.finish();
  }

  private finish(): void {
    this.view?.dispose();
    this.view = null;
    this.assembler = null;
    this.text('COVOIDS', cellSize(4), CX, CZ, 'center', false, true);
    this.text('PRESS SPACE TO PLAY', 3, CX, 710, 'center');
  }

  public override clear(): void {
    this.view?.dispose();
    this.view = null;
    this.assembler = null;
    super.clear();
  }
}

export class HighScoresPage extends Page {
  public show(scores: TopTenScores): void {
    this.clear();
    const unit = 3;
    const left = CX - 280;
    const right = CX + 280;
    this.text('HIGH SCORES', 5, CX, 80, 'center');
    scores.scores.forEach((e, i) => {
      const z = 160 + i * 48;
      const hot = i === scores.highlight;
      const value = formatScore(e.score, GAME.scoreDigits);
      this.text(`${i + 1}.`, unit, left + 48, z, 'right', hot);
      const nameX = left + 48 + 30;
      this.text(e.name, unit, nameX, z, 'left', hot);
      this.text(value, unit, right, z, 'right', hot);
      const gap = unit * 6;
      const from = nameX + this.font.measure(e.name, unit) + gap;
      const to = right - this.font.measure(value, unit) - gap;
      this.dots(from, to, z, unit, hot);
    });
    this.text('PRESS SPACE TO PLAY', 3, CX, 710, 'center');
  }
}

export class ScoreTablePage extends Page {
  private readonly spinners: Array<{ mesh: THREE.Mesh; rate: number }> = [];
  private readonly materials: THREE.Material[] = [];

  public update(dt: number): void {
    for (const s of this.spinners) s.mesh.rotation.y += s.rate * dt;
  }

  /** Fades the model graphics (the text fades through the font). */
  public setOpacity(alpha: number): void {
    for (const m of this.materials) m.opacity = alpha;
  }

  public override clear(): void {
    this.materials.forEach((m) => m.dispose());
    this.materials.length = 0;
    super.clear();
  }

  /** Rows: the model drawn, then its score. */
  public show(rows: Array<{ asset: IBuiltAsset; points: number }>): void {
    this.clear();
    const unit = 3;
    const left = CX - 240;
    const right = CX + 240;
    const graphic = 64;
    this.text('SCORE TABLE', 5, CX, 80, 'center');
    this.spinners.length = 0;
    // Asteroids share one scale (set by the big one) so their relative sizes are true.
    const asteroidScale = graphic / 2 / rows[0].asset.radius;
    rows.forEach((r, i) => {
      const z = 190 + i * 80;
      const material = r.asset.material.clone();
      material.transparent = true;
      this.materials.push(material);
      const mesh = new THREE.Mesh(r.asset.geometry, material);
      const isAsteroid = i < 3;
      const s = asteroidScale; // was: asteisAsteroid ? asteroidScale : graphic / Math.max(r.asset.dims.x, r.asset.dims.z);
      mesh.scale.setScalar(s);
      if (isAsteroid) this.spinners.push({ mesh, rate: (i % 2 ? -1 : 1) * (0.6 + i * 0.3) });
      place(mesh, left + graphic / 2, z);
      this.group.add(mesh);
      const value = String(r.points);
      this.text(value, unit, right, z, 'right');
      const gap = unit * 6;
      this.dots(left + graphic + gap, right - this.font.measure(value, unit) - gap, z, unit);
    });
    this.text('PRESS SPACE TO PLAY', 3, CX, 710, 'center');
  }
}

/** Click letters with the mouse to build a name of exactly GAME.nameLength characters. */
export class EntryPage extends Page {
  private readonly canvas: HTMLCanvasElement;
  private readonly camera: THREE.Camera;
  private readonly letters: Array<{ ch: string; x: number; z: number; mesh: THREE.Mesh }> = [];
  private nameGroup: THREE.Group | null = null;
  private name = '';
  private hover = -1;
  private doneTime = -1;
  private active = false;
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -GAME.textHeight);
  private readonly ray = new THREE.Raycaster();
  private readonly point = new THREE.Vector3();
  private readonly ndc = new THREE.Vector2();
  private readonly cell = { w: 70, h: 80 };
  /** Called with the finished name once the pause after the last letter has passed. */
  public onDone: (name: string) => void = () => { };

  constructor(font: VoxelFont, canvas: HTMLCanvasElement, camera: THREE.Camera) {
    super(font);
    this.canvas = canvas;
    this.camera = camera;
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerdown', (e) => this.click(e));
  }

  public show(score: number): void {
    this.clear();
    this.letters.length = 0;
    this.name = '';
    this.hover = -1;
    this.doneTime = -1;
    this.active = true;
    this.text('NEW HIGH SCORE', 5, CX, 80, 'center', true);
    this.text(formatScore(score, GAME.scoreDigits), 3, CX, 150, 'center');
    this.text('CLICK 3 LETTERS', 3, CX, 210, 'center');
    this.drawName();
    const rows = ['ABCDEFGHI', 'JKLMNOPQR', 'STUVWXYZ'];
    rows.forEach((row, r) => {
      const z = 400 + r * this.cell.h;
      [...row].forEach((ch, i) => {
        const x = CX + (i - (row.length - 1) / 2) * this.cell.w;
        const mesh = this.font.makeChar(ch, 4, this.font.green)!;
        place(mesh, x, z);
        this.group.add(mesh);
        this.letters.push({ ch, x, z, mesh });
      });
    });
  }

  private drawName(): void {
    if (this.nameGroup) this.group.remove(this.nameGroup);
    const shown = this.name + '.'.repeat(GAME.nameLength - this.name.length);
    this.nameGroup = this.font.makeText(shown, 8, this.font.magenta, 'center');
    place(this.nameGroup, CX, 300);
    this.group.add(this.nameGroup);
  }

  private pick(e: PointerEvent): number {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    if (!this.ray.ray.intersectPlane(this.plane, this.point)) return -1;
    return this.letters.findIndex(
      (l) => Math.abs(this.point.x - l.x) <= this.cell.w / 2 && Math.abs(this.point.z - l.z) <= this.cell.h / 2,
    );
  }

  private move(e: PointerEvent): void {
    if (!this.active) return;
    const i = this.pick(e);
    if (i === this.hover) return;
    if (this.hover >= 0) this.letters[this.hover].mesh.material = this.font.green;
    this.hover = i;
    if (i >= 0 && this.name.length < GAME.nameLength) this.letters[i].mesh.material = this.font.magenta;
  }

  private click(e: PointerEvent): void {
    if (!this.active || this.name.length >= GAME.nameLength) return;
    const i = this.pick(e);
    if (i < 0) return;
    this.name += this.letters[i].ch;
    this.drawName();
    if (this.name.length === GAME.nameLength) {
      this.doneTime = 0;
      if (this.hover >= 0) this.letters[this.hover].mesh.material = this.font.green;
    }
  }

  public update(dt: number): void {
    if (!this.active || this.doneTime < 0) return;
    this.doneTime += dt;
    if (this.doneTime >= GAME.entryPause) {
      this.active = false;
      this.onDone(this.name);
    }
  }

  public hide(): void {
    this.active = false;
    this.clear();
  }
}
