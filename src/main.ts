import Phaser from 'phaser';
import { cropDef, plotView } from './rules';
import { TOOLS, commandFor } from './game/interaction';
import { FarmScene, GAME_HEIGHT, GAME_WIDTH } from './game/scenes/FarmScene';
import { Session } from './game/session';
import { GAME_TITLE, REJECT_TEXT, formatGold } from './game/text';
import { isDialogOpen, mountDialogs, openBarn, openNamePrompt, openStall, toast } from './game/ui/dialogs';
import { mountHud } from './game/ui/hud';
import { mountPlotInfo } from './game/ui/plotInfo';
import { mountToolbar } from './game/ui/toolbar';
import './game/ui/ui.css';
import { LocalStorageRepository, MemoryRepository } from './storage/repository';
import type { FarmRepository } from './storage/repository';

/** Thời gian nhân vật "bận" sau mỗi hành động, để mỗi lần bấm chỉ thành một lệnh. */
const ACTION_MS = 350;

function openRepository(): FarmRepository {
  try {
    return new LocalStorageRepository(window.localStorage);
  } catch {
    // Trình duyệt chặn hẳn localStorage: vẫn chơi được, chỉ là không lưu.
    return new MemoryRepository();
  }
}

document.title = GAME_TITLE;

const session = new Session(openRepository(), Date.now, () => Math.floor(Math.random() * 2 ** 32));
const scene = new FarmScene(session);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  parent: 'game',
  backgroundColor: '#7cc260',
  pixelArt: false,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene,
});

// ---------- giao diện HTML ----------

const ui = document.getElementById('ui')!;
mountDialogs(ui);
mountHud(ui, session);
const toolbar = mountToolbar(ui, session);
mountPlotInfo(ui, session, scene, isDialogOpen);

/** Đặt lớp HTML trùng khít lên canvas, cùng tỉ lệ co giãn. */
function fitUi(): void {
  const rect = game.canvas.getBoundingClientRect();
  ui.style.left = `${rect.left}px`;
  ui.style.top = `${rect.top}px`;
  ui.style.transform = `scale(${rect.width / GAME_WIDTH})`;
}
game.events.once(Phaser.Core.Events.READY, () => {
  fitUi();
  game.scale.on(Phaser.Scale.Events.RESIZE, fitUi);
  window.addEventListener('resize', fitUi);
});

// ---------- nối thao tác với luật chơi ----------

/** Dùng công cụ đang chọn lên một ô đất mà nhân vật đã đứng cạnh. */
function useToolOn(plot: number): void {
  if (scene.isBusy() || isDialogOpen()) return;
  const view = plotView(session.state.plots[plot]!, session.now());
  const tool = toolbar.tool();
  const cmd = commandFor(tool, plot, view, toolbar.selectedCrop(), session.nextSeed());
  if (!cmd) {
    if (tool === 'seed' && view.status === 'tilled') scene.showFloatingText(REJECT_TEXT.no_seed, '#ffd0c4');
    return;
  }
  scene.setBusy(ACTION_MS);
  session.dispatch(cmd);
}

scene.isInputBlocked = isDialogOpen;
scene.onPlotClicked = (plot) => scene.walkToPlot(plot);
scene.onArrivedAtPlot = useToolOn;
scene.onBuildingReached = (building) => (building === 'barn' ? openBarn(session) : openStall(session));

window.addEventListener('keydown', (e) => {
  if (isDialogOpen() || e.target instanceof HTMLInputElement) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (e.repeat) return;
    const plot = scene.facingPlot();
    if (plot !== null) useToolOn(plot);
    return;
  }
  const index = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(e.code);
  if (index >= 0) toolbar.select(TOOLS[index]!);
});

session.on((e) => {
  switch (e.type) {
    case 'rejected':
      if (!isDialogOpen()) scene.showFloatingText(REJECT_TEXT[e.reason], '#ffd0c4');
      break;
    case 'saveFailed':
      toast('Trình duyệt không cho lưu. Vườn sẽ mất khi đóng trang.');
      break;
    case 'game': {
      const ev = e.event;
      if (ev.type === 'harvested') {
        const lost = ev.missed > 0 ? ` (mất ${ev.missed} sự cố)` : '';
        scene.showFloatingText(`+${ev.qty} ${cropDef(ev.cropId)!.name}${lost}`, '#d8ffb8');
      } else if (ev.type === 'gold') {
        if (!isDialogOpen()) scene.showFloatingText(`${ev.delta > 0 ? '+' : '-'}${formatGold(Math.abs(ev.delta))} vàng`, '#ffe9a8');
      } else if (ev.type === 'levelUp') {
        const names = ev.unlockedCrops.map((id) => cropDef(id)!.name);
        toast(`Lên cấp ${ev.level}!${names.length > 0 ? ` Mở cây mới: ${names.join(', ')}.` : ''}`);
      }
      break;
    }
    case 'changed':
      break;
  }
});

if (session.recoveredFromCorrupt) toast('Dữ liệu lưu bị hỏng, đã bắt đầu vườn mới.');
if (session.startedFresh) openNamePrompt(session, true);

if (import.meta.env.DEV) {
  // Chỉ có ở bản phát triển: cho phép xem trạng thái game từ console và từ kiểm thử trình duyệt.
  (window as unknown as { __vuonNha: unknown }).__vuonNha = { session, scene, toolbar };
}
