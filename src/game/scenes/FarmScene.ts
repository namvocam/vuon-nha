import Phaser from 'phaser';
import { PLOT_COUNT, levelForXp, plotUnlockCost, plotUnlockLevel, plotView } from '../../rules';
import type { IncidentKind, PlotView } from '../../rules';
import { PLAYER_H, playerFrame, preloadAssets, registerMissingAsPlaceholders } from '../assets';
import type { AssetKey, Facing } from '../assets';
import {
  BARN_DOOR, BOARD, BOARD_FRONT, COLS, MAP, ROWS, SPAWN, STALL_FRONT, TILE,
  buildingAt, isWalkable, plotAt, plotCell,
} from '../layout';
import type { Building, Cell } from '../layout';
import { findPath, nearestWalkable } from '../pathfinding';
import type { FarmSource } from '../farmSource';
import type { Session } from '../session';
import { formatGold } from '../text';

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

const WALK_SPEED = 140; // px/giây
const DOG_SPEED = 125;
const DOG_KEEP_DISTANCE = TILE * 1.5;
/** Nửa bề rộng và chiều cao vùng chân dùng để xét va chạm. */
const FOOT_HALF_W = 7;
const FOOT_H = 5;
const NAME_FONT = '13px system-ui, "Segoe UI", sans-serif';

type Arrival =
  | { kind: 'plot'; plot: number }
  | { kind: 'building'; building: Building }
  | null;

const cellCenter = (c: Cell) => ({ x: c.col * TILE + TILE / 2, y: c.row * TILE + TILE / 2 });
const cellOf = (x: number, y: number): Cell => ({ col: Math.floor(x / TILE), row: Math.floor(y / TILE) });

const FACING_STEP: Record<Facing, Cell> = {
  down: { col: 0, row: 1 },
  up: { col: 0, row: -1 },
  left: { col: -1, row: 0 },
  right: { col: 1, row: 0 },
};

interface PlotSprites {
  soil: Phaser.GameObjects.Image;
  crop: Phaser.GameObjects.Image;
  incidents: Phaser.GameObjects.Image[];
  /** Khóa tóm tắt những gì đang vẽ, để chỉ vẽ lại khi có thay đổi. */
  shown: string;
}

export class FarmScene extends Phaser.Scene {
  /** Giao diện gắn vào để quyết định làm gì khi bấm ô đất. Mặc định: đi tới ô. */
  onPlotClicked?: (plot: number) => void;
  onBuildingReached?: (building: Building) => void;
  onArrivedAtPlot?: (plot: number) => void;
  /** Giao diện trả true khi đang mở hộp thoại: cảnh bỏ qua mọi thao tác. */
  isInputBlocked: () => boolean = () => false;

  private player!: Phaser.GameObjects.Sprite;
  private dog!: Phaser.GameObjects.Sprite;
  private nameTag!: Phaser.GameObjects.Text;
  private boardBadge!: Phaser.GameObjects.Image;
  private boardBadgeVisible = false;
  private priceTag!: Phaser.GameObjects.Text;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private plots: PlotSprites[] = [];
  private facing: Facing = 'down';
  private path: Cell[] = [];
  /** Vòng tròn nhỏ đánh dấu chỗ nhân vật đang đi tới sau khi bấm chuột. */
  private moveMarker!: Phaser.GameObjects.Graphics;
  private arrival: Arrival = null;
  private busyUntil = 0;
  private walkClock = 0;
  private hovered: number | null = null;
  /** Cú bấm chuột tới trong lúc nhân vật đang bận; được xử lý ngay khi rảnh. */
  private pendingClick: { x: number; y: number } | null = null;
  /** Giao diện HTML chạy trước khi cảnh dựng xong; trước lúc đó mọi API của cảnh không làm gì. */
  private ready = false;
  /** Vườn đang vẽ: vườn mình, hoặc vườn bạn khi đang thăm. */
  private source: FarmSource;
  private mode: 'home' | 'visit' = 'home';
  /** Đang chờ máy chủ trả lời một thao tác trong vườn bạn. */
  private waiting = false;

  constructor(private readonly session: Session) {
    super('farm');
    this.source = session;
  }

  preload(): void {
    preloadAssets(this);
  }

  create(): void {
    registerMissingAsPlaceholders(this);
    this.drawMap();
    this.createPlots();

    const spawn = cellCenter(SPAWN);
    this.dog = this.add.sprite(spawn.x - TILE, spawn.y + 6, 'dog' satisfies AssetKey, '0').setOrigin(0.5, 1);
    this.player = this.add
      .sprite(spawn.x, spawn.y, 'player' satisfies AssetKey, playerFrame('down', 0))
      .setOrigin(0.5, 1);

    this.nameTag = this.add
      .text(0, 0, '', {
        font: NAME_FONT,
        color: '#5a3b14',
        backgroundColor: '#f6d98a',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(10_000);
    this.priceTag = this.add
      .text(0, 0, '', {
        font: NAME_FONT,
        color: '#ffffff',
        backgroundColor: '#8a5a33',
        padding: { x: 5, y: 2 },
        align: 'center',
      })
      .setOrigin(0.5, 1)
      .setDepth(9_000);

    this.moveMarker = this.add.graphics().setDepth(1).setVisible(false);
    this.moveMarker.lineStyle(2, 0xffffff, 0.9).strokeCircle(0, 0, 7);
    this.moveMarker.fillStyle(0xffffff, 0.9).fillCircle(0, 0, 2);

    const keyboard = this.input.keyboard!;
    this.cursors = keyboard.createCursorKeys();
    this.wasd = keyboard.addKeys('W,A,S,D', false) as FarmScene['wasd'];
    // Không giữ riêng phím nào: ô nhập tên trong hộp thoại HTML vẫn phải gõ được dấu cách, mũi tên.
    keyboard.clearCaptures();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.handlePointer(p.worldX, p.worldY));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      this.hovered = plotAt(cellOf(p.worldX, p.worldY));
    });
    this.input.on('gameout', () => {
      this.hovered = null;
    });

    const off = this.session.on((e) => {
      if (e.type === 'changed') this.refreshNameTag();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    this.refreshNameTag();
    this.refreshPlots();
    this.ready = true;
  }

  // ---------- API cho giao diện ----------

  /** Đổi vườn đang vẽ. Nhân vật về đứng trước chòi, bỏ mọi việc đang dở. */
  setSource(source: FarmSource, mode: 'home' | 'visit'): void {
    this.source = source;
    this.mode = mode;
    this.waiting = false;
    if (!this.ready) return;
    this.path = [];
    this.arrival = null;
    this.pendingClick = null;
    this.busyUntil = 0;
    this.facing = 'down';
    const spawn = cellCenter(SPAWN);
    this.player.setPosition(spawn.x, spawn.y);
    this.dog.setPosition(spawn.x - TILE, spawn.y + 6);
    for (const sprites of this.plots) sprites.shown = '';
    this.refreshPlots();
  }

  /** Dấu báo trên bảng tin: có lời nhắn hoặc nhật ký mới. */
  setBoardBadge(visible: boolean): void {
    this.boardBadgeVisible = visible;
    if (this.ready) this.boardBadge.setVisible(visible);
  }

  /** Khóa thao tác trong lúc chờ máy chủ; nhớ gỡ khi có câu trả lời. */
  setWaiting(waiting: boolean): void {
    this.waiting = waiting;
  }

  walkToPlot(plot: number): void {
    this.walkTo(plotCell(plot), { kind: 'plot', plot });
  }

  walkToBuilding(building: Building): void {
    const stand = building === 'barn' ? BARN_DOOR : building === 'stall' ? STALL_FRONT : BOARD_FRONT;
    this.walkTo(stand, { kind: 'building', building });
  }

  /** Ô đất nhân vật đang đứng trên, nếu không thì ô ngay trước mặt. */
  facingPlot(): number | null {
    if (!this.ready) return null;
    const here = this.playerCell();
    const standing = plotAt(here);
    if (standing !== null) return standing;
    const step = FACING_STEP[this.facing];
    return plotAt({ col: here.col + step.col, row: here.row + step.row });
  }

  /** Ô đất đang được rê chuột vào. */
  hoveredPlot(): number | null {
    return this.hovered;
  }

  /** Vị trí trên màn hình (toạ độ khung game 960×540) của một ô đất, để đặt khung thông tin. */
  plotScreenPosition(plot: number): { x: number; y: number } {
    const c = plotCell(plot);
    return { x: c.col * TILE + TILE / 2, y: c.row * TILE };
  }

  showFloatingText(text: string, color = '#ffffff'): void {
    if (!this.ready) return;
    const label = this.add
      .text(this.player.x, this.player.y - PLAYER_H - 22, text, {
        font: 'bold 14px system-ui, "Segoe UI", sans-serif',
        color,
        stroke: '#3a2a1c',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(10_001);
    this.tweens.add({
      targets: label,
      y: label.y - 28,
      alpha: 0,
      duration: 1300,
      ease: 'Cubic.easeIn',
      onComplete: () => label.destroy(),
    });
  }

  /** Khóa di chuyển và hành động trong `ms` mili giây (thời gian của một hoạt ảnh). */
  setBusy(ms: number): void {
    if (!this.ready) return;
    this.busyUntil = this.time.now + ms;
    this.path = [];
    this.arrival = null;
    // Nhún nhẹ để thấy nhân vật đang làm việc.
    this.tweens.add({ targets: this.player, scaleY: 0.88, duration: ms / 2, yoyo: true });
  }

  isBusy(): boolean {
    return this.ready && (this.waiting || this.time.now < this.busyUntil);
  }

  // ---------- vòng lặp ----------

  override update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs, 50) / 1000; // tab bị treo rồi quay lại thì không nhảy vọt
    const blocked = this.isBusy() || this.isInputBlocked();
    let moving = false;

    if (!blocked && this.pendingClick) {
      const click = this.pendingClick;
      this.pendingClick = null;
      this.handlePointer(click.x, click.y);
    }

    if (!blocked) {
      const dx = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
      const dy = (this.isDown('down') ? 1 : 0) - (this.isDown('up') ? 1 : 0);
      if (dx !== 0 || dy !== 0) {
        this.path = [];
        this.arrival = null;
        moving = this.stepByKeys(dx, dy, dt);
      } else if (this.path.length > 0) {
        moving = this.stepAlongPath(dt);
      }
    }

    // Dấu đích chỉ hiện trong lúc đang đi theo đường đã bấm; nhấp nháy nhẹ cho dễ thấy.
    this.moveMarker.setVisible(this.path.length > 0);
    if (this.moveMarker.visible) this.moveMarker.setScale(1 + 0.15 * Math.sin(_time / 120));

    this.walkClock = moving ? this.walkClock + dt : 0;
    const step = moving ? ((Math.floor(this.walkClock * 8) % 2) + 1) as 1 | 2 : 0;
    this.player.setFrame(playerFrame(this.facing, step));
    this.player.setDepth(this.player.y);
    this.nameTag.setPosition(this.player.x, this.player.y - PLAYER_H - 2);

    this.updateDog(dt);
    this.refreshPlots();
  }

  // ---------- bản đồ ----------

  private drawMap(): void {
    this.add.image(0, 0, 'tile_sky' satisfies AssetKey).setOrigin(0, 0).setDepth(-2);
    for (let row = 3; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const kind = MAP[row]![col]!;
        const ground: AssetKey =
          kind === 'path' ? 'tile_path' : kind === 'fence' ? 'tile_fence' : 'tile_grass';
        this.add.image(col * TILE, row * TILE, ground).setOrigin(0, 0).setDepth(-1);
        if (kind === 'tree') {
          const bottom = (row + 1) * TILE;
          this.add
            .image(col * TILE + TILE / 2, bottom, 'tile_tree' satisfies AssetKey)
            .setOrigin(0.5, 1)
            .setDepth(bottom - 4);
        }
      }
    }
    // Chòi: cột 2–5, hàng 4–6. Quầy: cột 22–24, hàng 10–11. Neo ở giữa đáy.
    this.add.image(4 * TILE, 7 * TILE, 'barn' satisfies AssetKey).setOrigin(0.5, 1).setDepth(7 * TILE - 4);
    this.add.image(23.5 * TILE, 12 * TILE, 'stall' satisfies AssetKey).setOrigin(0.5, 1).setDepth(12 * TILE - 4);
    // Bảng tin: một ô, cạnh chòi.
    const boardX = BOARD.col * TILE + TILE / 2;
    const boardBottom = (BOARD.row + 1) * TILE;
    this.add.image(boardX, boardBottom, 'board' satisfies AssetKey).setOrigin(0.5, 1).setDepth(boardBottom - 4);
    this.boardBadge = this.add
      .image(boardX + 13, boardBottom - 42, 'board_badge' satisfies AssetKey)
      .setDepth(9_500)
      .setVisible(this.boardBadgeVisible);
  }

  private createPlots(): void {
    for (let i = 0; i < PLOT_COUNT; i++) {
      const c = plotCell(i);
      const x = c.col * TILE;
      const y = c.row * TILE;
      const soil = this.add.image(x, y, 'soil_locked' satisfies AssetKey).setOrigin(0, 0).setDepth(0);
      const crop = this.add
        .image(x + TILE / 2, y + TILE - 2, 'soil_locked' satisfies AssetKey)
        .setOrigin(0.5, 1)
        .setDepth(y + TILE / 2 - 1)
        .setVisible(false);
      const incidents = [0, 1, 2].map((n) =>
        this.add
          .image(x + 8 + n * 9, y - 2, 'incident_dry' satisfies AssetKey)
          .setDepth(9_500)
          .setVisible(false),
      );
      this.plots.push({ soil, crop, incidents, shown: '' });
    }
  }

  private refreshPlots(): void {
    const plots = this.source.plots;
    const now = this.source.now();
    // Biển giá mở ô chỉ có nghĩa ở vườn mình.
    const nextLocked = this.mode === 'home' ? plots.findIndex((p) => p.kind === 'locked') : -1;

    for (let i = 0; i < PLOT_COUNT; i++) {
      const view = plotView(plots[i]!, now);
      const sprites = this.plots[i]!;
      const shown = `${view.status}|${view.cropId ?? ''}|${view.stage ?? ''}|${view.activeIncidents.join(',')}`;
      if (shown === sprites.shown) continue;
      sprites.shown = shown;
      this.drawPlot(sprites, view);
    }

    if (nextLocked < 0) {
      this.priceTag.setVisible(false);
      return;
    }
    const needLevel = plotUnlockLevel(nextLocked);
    const label =
      levelForXp(this.session.state.xp) < needLevel
        ? `Cần cấp ${needLevel}`
        : `Mở: ${formatGold(plotUnlockCost(nextLocked))} vàng`;
    const pos = this.plotScreenPosition(nextLocked);
    this.priceTag.setText(label).setPosition(pos.x, pos.y + 4).setVisible(true);
  }

  private drawPlot(sprites: PlotSprites, view: PlotView): void {
    const soilKey: AssetKey =
      view.status === 'locked' ? 'soil_locked' : view.status === 'wild' ? 'soil_wild' : 'soil_tilled';
    sprites.soil.setTexture(soilKey);

    if (view.cropId !== undefined && view.stage !== undefined) {
      const key: AssetKey = `crop_${view.cropId}_${view.stage}`;
      sprites.crop.setTexture(key).setVisible(true);
    } else {
      sprites.crop.setVisible(false);
    }

    sprites.incidents.forEach((icon, n) => {
      const kind: IncidentKind | undefined = view.activeIncidents[n];
      if (kind === undefined) {
        icon.setVisible(false);
      } else {
        icon.setTexture(`incident_${kind}` satisfies AssetKey).setVisible(true);
      }
    });
  }

  private refreshNameTag(): void {
    this.nameTag.setText(this.session.state.playerName);
  }

  // ---------- di chuyển ----------

  private playerCell(): Cell {
    return cellOf(this.player.x, this.player.y - 1);
  }

  private isDown(dir: Facing): boolean {
    switch (dir) {
      case 'left': return this.cursors.left.isDown || this.wasd.A.isDown;
      case 'right': return this.cursors.right.isDown || this.wasd.D.isDown;
      case 'up': return this.cursors.up.isDown || this.wasd.W.isDown;
      case 'down': return this.cursors.down.isDown || this.wasd.S.isDown;
    }
  }

  /** Vùng chân đặt tại (x, y) có nằm trọn trên các ô đi được không. */
  private canStand(x: number, y: number): boolean {
    return (
      isWalkable(cellOf(x - FOOT_HALF_W, y - FOOT_H)) &&
      isWalkable(cellOf(x + FOOT_HALF_W, y - FOOT_H)) &&
      isWalkable(cellOf(x - FOOT_HALF_W, y - 1)) &&
      isWalkable(cellOf(x + FOOT_HALF_W, y - 1))
    );
  }

  private stepByKeys(dx: number, dy: number, dt: number): boolean {
    const len = Math.hypot(dx, dy);
    const vx = (dx / len) * WALK_SPEED * dt;
    const vy = (dy / len) * WALK_SPEED * dt;
    this.facing = dx !== 0 ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    let moved = false;
    // Xét từng trục để trượt dọc theo vật cản thay vì khựng lại.
    if (vx !== 0 && this.canStand(this.player.x + vx, this.player.y)) {
      this.player.x += vx;
      moved = true;
    }
    if (vy !== 0 && this.canStand(this.player.x, this.player.y + vy)) {
      this.player.y += vy;
      moved = true;
    }
    return moved;
  }

  private stepAlongPath(dt: number): boolean {
    let budget = WALK_SPEED * dt;
    while (budget > 0 && this.path.length > 0) {
      const target = cellCenter(this.path[0]!);
      const dx = target.x - this.player.x;
      const dy = target.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dx) > Math.abs(dy)) this.facing = dx < 0 ? 'left' : 'right';
      else if (dy !== 0) this.facing = dy < 0 ? 'up' : 'down';
      if (dist <= budget) {
        this.player.setPosition(target.x, target.y);
        this.path.shift();
        budget -= dist;
      } else {
        this.player.x += (dx / dist) * budget;
        this.player.y += (dy / dist) * budget;
        budget = 0;
      }
    }
    if (this.path.length === 0) this.arrive();
    return true;
  }

  private walkTo(target: Cell, arrival: Arrival): void {
    if (!this.ready || this.isBusy() || this.isInputBlocked()) return;
    const goal = isWalkable(target) ? target : nearestWalkable(target, isWalkable);
    if (!goal) return;
    const from = this.playerCell();
    const path = findPath(from, goal, isWalkable);
    if (path === null) return; // không tới được: đứng yên
    // Bắt đầu bằng việc về giữa ô đang đứng để không cắt chéo qua góc vật cản.
    this.path = [from, ...path];
    this.arrival = arrival;
    const mark = cellCenter(goal);
    this.moveMarker.setPosition(mark.x, mark.y);
  }

  private arrive(): void {
    const arrival = this.arrival;
    this.arrival = null;
    if (!arrival) return;
    if (arrival.kind === 'plot') {
      this.onArrivedAtPlot?.(arrival.plot);
    } else {
      this.facing = 'up';
      this.onBuildingReached?.(arrival.building);
    }
  }

  private handlePointer(x: number, y: number): void {
    if (this.isInputBlocked()) return;
    if (this.isBusy()) {
      // Người chơi bấm ô kế tiếp ngay khi vừa làm xong ô này: nhớ lại, đừng bỏ qua.
      this.pendingClick = { x, y };
      return;
    }
    const cell = cellOf(x, y);
    const plot = plotAt(cell);
    if (plot !== null) {
      if (this.onPlotClicked) this.onPlotClicked(plot);
      else this.walkToPlot(plot);
      return;
    }
    const building = buildingAt(cell) ?? this.buildingImageAt(x, y);
    if (building) {
      // Chòi và quầy hạt giống là của chủ vườn: khách chỉ xem được bảng tin.
      if (this.mode === 'home' || building === 'board') this.walkToBuilding(building);
      return;
    }
    this.walkTo(cell, null);
  }

  /** Mái chòi và mái quầy vẽ cao hơn phần ô chúng chiếm; bấm vào mái cũng tính là bấm vào nhà. */
  private buildingImageAt(x: number, y: number): Building | null {
    if (x >= BOARD.col * TILE && x < (BOARD.col + 1) * TILE && y >= (BOARD.row + 1) * TILE - 44 && y < (BOARD.row + 1) * TILE) return 'board';
    if (x >= 2 * TILE && x < 6 * TILE && y >= 7 * TILE - 128 && y < 7 * TILE) return 'barn';
    if (x >= 22 * TILE && x < 25 * TILE && y >= 12 * TILE - 88 && y < 12 * TILE) return 'stall';
    return null;
  }

  // ---------- chó ----------

  private updateDog(dt: number): void {
    const dx = this.player.x - this.dog.x;
    const dy = this.player.y + 4 - this.dog.y;
    const dist = Math.hypot(dx, dy);
    const moving = dist > DOG_KEEP_DISTANCE;
    if (moving) {
      const stepLen = Math.min(DOG_SPEED * dt, dist - DOG_KEEP_DISTANCE);
      this.dog.x += (dx / dist) * stepLen;
      this.dog.y += (dy / dist) * stepLen;
    }
    if (Math.abs(dx) > 2) this.dog.setFlipX(dx < 0); // hình gốc nhìn sang phải
    this.dog.setFrame(moving ? String(Math.floor(this.time.now / 140) % 2) : '0');
    this.dog.setDepth(this.dog.y);
  }
}
