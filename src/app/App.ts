import { ASSET_KEYS, type AssetKey } from '../assets/manifests.ts';
import { AudioEventTrigger } from '../audio/AudioEventTrigger.ts';
import { AudioManager } from '../audio/AudioManager.ts';
import { GameEvents } from '../config/events.ts';
import { AssetManager } from '../assets/AssetManager.ts';
import { Preloader } from '../assets/Preloader.ts';
import { ASTEROID, ASTEROID_POINTS, CAMERA, GAME, HITBOX, LAYER, RESPAWN, SNAKE, WORLD } from '../config/constants.ts';
import type { IFootprint } from '../config/interfaces.ts';
import { Engine } from '../core/Engine.ts';
import { EventBus } from '../core/EventBus.ts';
import { Input } from '../core/Input.ts';
import { applyFitRect, fitContain, getGameFrame, getHole } from '../core/viewport.ts';
import { CollisionOverlay } from '../debug/CollisionOverlay.ts';
import { createDebugPanel } from '../debug/DebugPanel.ts';
import { GameCamera } from '../scene/Camera.ts';
import { GameRenderer } from '../scene/Renderer.ts';
import { GameScene } from '../scene/Scene.ts';
import { SIZE_COUNT, SIZE_SMALL } from '../systems/AsteroidSystem.ts';
import { AsteroidController } from '../systems/AsteroidController.ts';
import { CollisionSystem, type IAsteroidDestroyed, type IShipHit } from '../systems/CollisionSystem.ts';
import { Explosions } from '../fx/Explosions.ts';
import { applyGlow } from '../fx/ShotGlow.ts';
import { buildFujiTerrain } from '../scene/FujiTerrain.ts';
import { SnakeController } from '../systems/SnakeController.ts';
import type { IArrowHit } from '../systems/ArrowSystem.ts';
import type { ISnakeHit } from '../systems/SnakeSystem.ts';
import { ShipController } from '../systems/ShipController.ts';
import { UfoController } from '../systems/UfoController.ts';
import { UfoCollision, type IUfoHit } from '../systems/UfoCollision.ts';
import { buildTerrain } from '../scene/Terrain.ts';
import { GameFlow } from '../game/GameFlow.ts';
import { Director } from '../game/Director.ts';
import { TopTenScores } from '../game/TopTenScores.ts';
import { EntryPage, GameOverScreen, HighScoresPage, Hud, ScoreTablePage, TitlePage } from '../screens/Screens.ts';
import { VoxelFont } from '../text/VoxelFont.ts';

/** Wires loading, scene, camera and the game loop together. */
export class App {
  private readonly input = new Input();
  private readonly bus = new EventBus();
  private readonly audio = new AudioManager();
  private readonly audioEvents = new AudioEventTrigger(this.bus, this.audio);
  private readonly engine = new Engine();
  private readonly assets = new AssetManager();
  private readonly preloader = new Preloader();
  private readonly hole = getHole();
  private readonly renderer: GameRenderer;
  private readonly camera: GameCamera;
  private scene: GameScene | null = null;

  private readonly debug: boolean;

  constructor(debug: boolean) {
    this.debug = debug;
    this.renderer = new GameRenderer(getGameFrame());
    this.camera = new GameCamera(this.renderer.domElement);
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') e.preventDefault();
    });
    this.resize();
    this.input.start();
  }

  public async start(): Promise<void> {
    let derived;
    try {
      const audioLoad = this.audio.preload(this.preloader.track);
      derived = await this.assets.preloadManifest(this.preloader.track);
      await audioLoad;
    } catch (err) {
      console.error(err);
      const label = document.querySelector('#preload-curtain div');
      if (label) label.textContent = `load failed: ${err instanceof Error ? err.message : err}`;
      return;
    }
    const font = new VoxelFont();
    try {
      await this.preloader.track(font.load());
    } catch (err) {
      console.error(err);
      return;
    }
    console.log(`built ${ASSET_KEYS.length} assets`);
    console.table(this.assets.summary());
    console.table(derived);

    const scene = new GameScene(derived.hiddenMargin);
    const tileTerrain = buildTerrain(this.assets.getBuilt('terrain0'), Math.max(derived.hiddenMargin, CAMERA.terrainMargin));
    const fuji = buildFujiTerrain();
    tileTerrain.visible = false;
    scene.scene.add(tileTerrain, fuji.mesh);
    const showFuji = (on: boolean): void => {
      fuji.mesh.visible = on;
      tileTerrain.visible = !on;
    };
    const ship = new ShipController(this.assets, this.input, scene.scene);
    applyGlow(this.assets.getBuilt('rocket').instancedMesh!);
    const explosions = new Explosions(
      fuji.ground,
      {
        ship: this.assets.getBuilt('ship').cloud!,
        asteroid: this.assets.getBuilt('asteroidSmall1').cloud!,
        snakeHead: this.assets.getBuilt('snakeHead').cloud!,
        snakeBody: this.assets.getBuilt('snakeArrow').cloud!,
        snakeTail: this.assets.getBuilt('snakeTail').cloud!,
        ufo: this.assets.getBuilt('ufo').cloud!,
      },
      { ship: LAYER.ship, asteroid: LAYER.asteroid, snakeHead: LAYER.snake, snakeBody: LAYER.snake, snakeTail: LAYER.snake, ufo: LAYER.ufo },
    );
    scene.scene.add(explosions.debris.mesh);
    this.renderer.setupPost(scene.scene, this.camera.camera);
    const asteroids = new AsteroidController(this.assets, scene.scene);
    const asteroidRadii = (['asteroidBig1', 'asteroidMedium1', 'asteroidSmall1'] as const).map((k) => this.assets.getBuilt(k).radius);
    const ufos = new UfoController(this.assets, scene.scene, asteroidRadii);
    applyGlow(this.assets.getBuilt('ufoMissile').instancedMesh!);
    const snakes = new SnakeController(
      this.assets,
      scene.scene,
      derived.snakeSpacing,
      asteroidRadii,
    );
    const spawnSnake = (): void => {
      snakes.system.spawnAway(ship.ship.x, ship.ship.y, derived.respawnSafeDistance);
    };
    // Candidate respawn points inside the area, nearest to the centre first. Null from findSpawn means wait and retry.
    const spawnPoints: { x: number; y: number }[] = [];
    for (let dx = -RESPAWN.area; dx <= RESPAWN.area; dx += RESPAWN.searchStep) {
      for (let dy = -RESPAWN.area; dy <= RESPAWN.area; dy += RESPAWN.searchStep) {
        spawnPoints.push({ x: WORLD.width / 2 + dx, y: WORLD.height / 2 + dy });
      }
    }
    spawnPoints.sort(
      (a, b) =>
        Math.hypot(a.x - WORLD.width / 2, a.y - WORLD.height / 2) - Math.hypot(b.x - WORLD.width / 2, b.y - WORLD.height / 2),
    );
    ship.findSpawn = () =>
      spawnPoints.find(
        (p) =>
          !asteroids.system.anyWithin(p.x, p.y, derived.respawnSafeDistance) &&
          !snakes.system.anyWithin(p.x, p.y, derived.respawnSafeDistance) &&
          !snakes.arrows.anyWithin(p.x, p.y, derived.respawnSafeDistance),
      ) ?? null;
    const newField = (): void => {
      asteroids.system.clear();
      snakes.clear();
      ufos.clear();
      spawnSnake();
      asteroids.system.spawnField(ASTEROID.startCount, ship.ship.x, ship.ship.y, derived.respawnSafeDistance);
    };
    newField();
    // The game proper starts empty: the director brings everything in from off stage, on a rising difficulty.
    const director = new Director({
      asteroidMass: () => asteroids.system.mass,
      snakeCount: () => snakes.system.snakes.length,
      spawnAsteroid: () => asteroids.system.spawnEntering(ship.ship.x, ship.ship.y, asteroidRadii[0]),
      spawnSnake: (n) => {
        snakes.system.spawnEntering(ship.ship.x, ship.ship.y, n);
        this.bus.emit(GameEvents.snakeSpawned);
      },
      setUfo: (gap, life) => {
        ufos.system.setInterval(gap[0], gap[1]);
        ufos.system.missileLife = life;
      },
    });
    const startGameField = (): void => {
      asteroids.system.clear();
      snakes.clear();
      ufos.clear();
      ship.rockets.clear();
      director.reset();
    };
    this.scene = scene;

    const shapeOf = (key: AssetKey): { footprint: IFootprint; radius: number } => {
      const b = this.assets.getBuilt(key);
      return { footprint: b.footprint!, radius: b.radius };
    };
    const shipShape = shapeOf('ship');
    const asteroidShapes = [shapeOf('asteroidBig1'), shapeOf('asteroidMedium1'), shapeOf('asteroidSmall1')];
    const rocketReach = this.assets.getBuilt('rocket').dims.x / 2;
    const collision = new CollisionSystem(
      { ship: shipShape, rocketReach, asteroids: asteroidShapes, snakeHead: shapeOf('snakeHead'), snakeBody: shapeOf('snakeArrow'), snakeTail: shapeOf('snakeTail') },
      this.bus,
      WORLD.width,
      WORLD.height,
    );
    const flow = new GameFlow();
    const ufoCollision = new UfoCollision(
      {
        ufo: shapeOf('ufo'),
        ship: shipShape,
        asteroids: asteroidShapes,
        arrow: shapeOf('snakeArrow'),
        missileReach: this.assets.getBuilt('ufoMissile').dims.x / 2,
        rocketReach,
      },
      this.bus,
      WORLD.width,
      WORLD.height,
    );
    const topTen = new TopTenScores();
    ship.onFire = () => this.bus.emit(GameEvents.shipFires);
    ship.onThrust = (on) => this.bus.emit(on ? GameEvents.thrustStart : GameEvents.thrustStop);
    ufos.system.onGone = () => this.bus.emit(GameEvents.ufoGone);
    ufos.system.onSpawn = () => this.bus.emit(GameEvents.ufoSpawned);
    ufos.system.onFire = () => this.bus.emit(GameEvents.ufoFires);
    this.audioEvents.attach();
    this.audio.loadBackground();
    flow.qualifies = (s) => topTen.qualifies(s);

    const hud = new Hud(font);
    const gameOver = new GameOverScreen(font, explosions);
    const entry = new EntryPage(font, this.renderer.domElement, this.camera.camera);
    const highScores = new HighScoresPage(font);
    const scoreTable = new ScoreTablePage(font);
    const title = new TitlePage(font);
    const screens = [gameOver.group, entry.group, highScores.group, scoreTable.group, title.group];
    scene.scene.add(hud.group, ...screens);
    screens.forEach((g) => (g.visible = false));

    const enterPhase = (): void => {
      screens.forEach((g) => (g.visible = false));
      font.setOpacity(1);
      switch (flow.phase) {
        case 'gameOver':
          this.bus.emit(GameEvents.gameOver);
          gameOver.start();
          gameOver.group.visible = true;
          break;
        case 'entry':
          this.bus.emit(GameEvents.highScoreEntry);
          gameOver.clear();
          entry.show(flow.score);
          entry.group.visible = true;
          break;
        case 'highScores':
          gameOver.clear();
          entry.hide();
          highScores.show(topTen);
          highScores.group.visible = true;
          font.setOpacity(0);
          break;
        case 'scoreTable':
          scoreTable.show([
            { asset: this.assets.getBuilt('asteroidBig1'), points: ASTEROID_POINTS[0] },
            { asset: this.assets.getBuilt('asteroidMedium1'), points: ASTEROID_POINTS[1] },
            { asset: this.assets.getBuilt('asteroidSmall1'), points: ASTEROID_POINTS[2] },
            { asset: this.assets.getBuilt('snakeHead'), points: SNAKE.points.head },
            { asset: this.assets.getBuilt('snakeTail'), points: SNAKE.points.tail },
            { asset: this.assets.getBuilt('snakeArrow'), points: SNAKE.points.arrow },
          ]);
          scoreTable.group.visible = true;
          font.setOpacity(0);
          scoreTable.setOpacity(0);
          break;
        case 'title':
          title.show();
          title.group.visible = true;
          break;
        case 'playing':
          this.bus.emit(GameEvents.gameStart);
          gameOver.clear();
          topTen.clearHighlight();
          ship.resetShip();
          startGameField();
          break;
        default:
          break;
      }
    };
    entry.onDone = (name) => {
      topTen.insert(name, flow.score);
      flow.nameEntered();
      enterPhase();
    };

    this.bus.on<IAsteroidDestroyed>('asteroidDestroyed', (e) => {
      flow.score += e.points;
      if (e.size === SIZE_SMALL) explosions.burst('asteroid', 'asteroid', e.x, e.y, e.rot);
      if (this.debug) console.log(`asteroid size ${e.size} destroyed, score ${flow.score}`);
    });
    this.bus.on<IShipHit>('shipHit', () => {
      flow.shipKilled();
      const s = ship.ship;
      explosions.burst('ship', 'ship', s.x, s.y, s.rot, s.vx, s.vy);
    });
    this.bus.on<ISnakeHit>('snakeHit', (e) => {
      flow.score += e.points;
      explosions.burst(e.model === 'head' ? 'snakeHead' : e.model === 'body' ? 'snakeBody' : 'snakeTail', 'asteroid', e.x, e.y, e.rot);
      if (e.part === 'head') snakes.arrows.spawn(snakes.system.released);
      if (this.debug) console.log(`snake ${e.part} hit, score ${flow.score}`);
    });
    this.bus.on<IArrowHit>('arrowHit', (e) => {
      flow.score += e.points;
      explosions.burst('snakeBody', 'asteroid', e.x, e.y, e.rot);
    });

    this.bus.on<IUfoHit>('ufoHit', (e) => {
      flow.score += e.points;
      explosions.burst('ufo', 'ship', e.x, e.y, 0);
    });

    const overlay = new CollisionOverlay();
    scene.scene.add(overlay.object);
    if (this.debug) createDebugPanel(this.camera, scene, this.hole, overlay, showFuji, fuji.setPalette, ufos.system);

    let lastFrame = performance.now();
    // The app opens on the title page: no player, the field drifting behind.
    ship.ship.alive = false;
    flow.showTitle();
    enterPhase();
    this.engine.setUpdate((dt) => {
      ship.respawnEnabled = flow.lives > 0;
      if (flow.canStart && (this.input.wasPressed(' ') || this.input.wasPressed('Enter'))) {
        flow.startNewGame();
        enterPhase();
      } else if (flow.update(dt)) {
        enterPhase();
      }
      if (flow.phase === 'gameOver') gameOver.update(flow.timer);
      if (flow.phase === 'highScores' || flow.phase === 'scoreTable') {
        const a = Math.max(0, Math.min(1, flow.timer / GAME.fadeSeconds, (GAME.pageSeconds - flow.timer) / GAME.fadeOutSeconds));
        font.setOpacity(a);
        if (flow.phase === 'scoreTable') scoreTable.setOpacity(a);
      }
      if (flow.phase === 'entry') entry.update(dt);
      if (flow.phase === 'scoreTable') scoreTable.update(dt);
      if (flow.phase === 'title') title.update(dt);
      ship.update(dt);
      asteroids.update(dt);
      const s = ship.ship;
      snakes.update(dt, asteroids.system, s.alive ? { x: s.x, y: s.y, radius: shipShape.radius * HITBOX.ship } : null);
      collision.step(s, ship.rockets, asteroids.system, snakes.system, snakes.arrows);
      const inGame = flow.phase === 'playing' || flow.phase === 'gameOver';
      if (flow.phase === 'playing') director.update(dt);
      if (!inGame) ufos.clear();
      ufos.update(dt, flow.phase === 'playing', asteroids.system, snakes.arrows, s.alive ? { x: s.x, y: s.y, radius: shipShape.radius * HITBOX.ship } : null);
      ufoCollision.step(ufos.system, s, ship.rockets, asteroids.system, snakes.arrows);
    });
    this.engine.setRender((alpha) => {
      if (this.debug) {
        if (this.input.wasPressed('k')) asteroids.system.splitRandom();
        if (this.input.wasPressed('n')) startGameField();
        if (this.input.wasPressed('p')) flow.score += 25000;
        if (this.input.wasPressed('j')) spawnSnake();
        if (this.input.wasPressed('u')) ufos.system.spawn();
        if (this.input.wasPressed('y')) director.skipStep();
        if (this.input.wasPressed('o') && ship.ship.alive) {
          ship.ship.alive = false;
          this.bus.emit('shipHit');
        }
        if (this.input.wasPressed('l') && snakes.system.snakes.length > 0) {
          snakes.system.hit(0, 0);
          snakes.arrows.spawn(snakes.system.released);
        }
      }
      ship.render(alpha);
      hud.update(flow.score, flow.lives);
      asteroids.render(alpha);
      snakes.render(alpha);
      ufos.render(alpha);
      const now = performance.now();
      explosions.update(Math.min((now - lastFrame) / 1000, 0.1));
      lastFrame = now;
      if (overlay.visible) {
        overlay.begin();
        if (ship.ship.alive) overlay.addShape(shipShape, HITBOX.ship, ship.ship, alpha);
        for (let s = 0; s < SIZE_COUNT; s++) overlay.addPool(asteroidShapes[s], HITBOX.asteroid, asteroids.system.pools[s], alpha);
        const rp = ship.rockets.pool;
        for (let i = 0; i < rp.count; i++) overlay.addTip(rp.items[i], rocketReach, alpha);
        overlay.end();
      }
      this.camera.update();
      if (this.input.wasPressed('Tab')) {
        this.camera.toggleView();
        this.syncOverlay();
      }
      this.renderer.render(scene.scene, this.camera.camera);
      this.input.endFrame();
    });
    this.engine.start();
    setInterval(() => console.log(`sim steps/s: ${this.engine.stepsPerSecond.toFixed(1)}`), 1000);
    await this.preloader.finish();
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const fit = fitContain(w, h);
    this.renderer.resize(w, h);
    applyFitRect(this.hole, fit);
    this.camera.setLayout(w, h, fit.height);
    this.syncOverlay();
  }

  /** The angled view fills the window with terrain, so the letterbox overlay only applies to the top-down view. */
  private syncOverlay(): void {
    this.hole.style.boxShadow = this.camera.view === 'angled' ? 'none' : '';
  }
}
