import Phaser from 'phaser';
import { cropDef, plotView } from './rules';
import { TOOLS, commandFor } from './game/interaction';
import { noticeSummary } from './game/friendsText';
import { startOnline } from './game/online';
import type { Online } from './game/online';
import { FarmScene, GAME_HEIGHT, GAME_WIDTH } from './game/scenes/FarmScene';
import { GAME_TITLE, NET_TEXT, REJECT_TEXT, formatGold } from './game/text';
import { mountOfflineOverlay, showAuthScreen } from './game/ui/auth';
import { isDialogOpen, mountDialogs, openBarn, openStall, toast } from './game/ui/dialogs';
import { button, el } from './game/ui/dom';
import { mountFriendsButton, openFriends } from './game/ui/friends';
import { mountHud } from './game/ui/hud';
import { mountPlotInfo } from './game/ui/plotInfo';
import { mountToolbar } from './game/ui/toolbar';
import './game/ui/ui.css';
import { Api, ApiError } from './net/api';
import { ServerClock } from './net/clock';
import type { MeResponse } from './shared/api';

/** Thời gian nhân vật "bận" sau mỗi hành động, để mỗi lần bấm chỉ thành một lệnh. */
const ACTION_MS = 350;

document.title = GAME_TITLE;

const ui = document.getElementById('ui')!;

/** Đặt lớp HTML vào giữa cửa sổ, co giãn giữ tỉ lệ: trùng với cách Phaser đặt canvas (FIT + CENTER_BOTH). */
function fitUi(): void {
  const scale = Math.min(window.innerWidth / GAME_WIDTH, window.innerHeight / GAME_HEIGHT);
  ui.style.left = `${(window.innerWidth - GAME_WIDTH * scale) / 2}px`;
  ui.style.top = `${(window.innerHeight - GAME_HEIGHT * scale) / 2}px`;
  ui.style.transform = `scale(${scale})`;
}
fitUi();
window.addEventListener('resize', fitUi);

const clock = new ServerClock(Date.now);
const api = new Api(window.fetch.bind(window), (now) => clock.sync(now));

/** Lấy tài khoản đang đăng nhập; chưa đăng nhập thì hiện màn hình đăng nhập; mất mạng thì cho thử lại. */
async function signIn(): Promise<MeResponse> {
  for (;;) {
    const note = el('div', 'auth-screen');
    note.append(el('div', 'connect-note', NET_TEXT.connecting));
    ui.append(note);
    try {
      return await api.get<MeResponse>('/api/me');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return await showAuthScreen(ui, api);
      await new Promise<void>((resolve) => {
        const box = el('div', 'dialog offline-panel');
        box.append(el('h2', 'dialog-title', NET_TEXT.offline), button('btn primary', NET_TEXT.retry, resolve));
        note.replaceChildren(box);
      });
    } finally {
      note.remove();
    }
  }
}

function startGame(online: Online): void {
  const { session } = online;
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
  game.events.once(Phaser.Core.Events.READY, () => {
    fitUi();
    game.scale.on(Phaser.Scale.Events.RESIZE, fitUi);
  });

  // ---------- giao diện HTML ----------

  const hud = mountHud(ui, session, () => void online.logout());
  mountFriendsButton(hud.actions, online, () => {
    if (!isDialogOpen()) openFriends(online, () => toast('Sắp có'));
  });
  const toolbar = mountToolbar(ui, session);
  mountPlotInfo(ui, session, scene, isDialogOpen);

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
      case 'resynced':
        toast(NET_TEXT.resynced);
        break;
      case 'game': {
        const ev = e.event;
        if (ev.type === 'harvested') {
          const notes = [
            ev.missed > 0 ? `mất ${ev.missed} sự cố` : '',
            ev.stolen > 0 ? `bị hái trộm ${ev.stolen}` : '',
          ].filter(Boolean);
          const tail = notes.length > 0 ? ` (${notes.join(', ')})` : '';
          scene.showFloatingText(`+${ev.qty} ${cropDef(ev.cropId)!.name}${tail}`, '#d8ffb8');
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

  // Lần hỏi đầu tiên sau khi vào game: kể lại những gì đã xảy ra lúc vắng.
  void online.pollNow().then(() => {
    const summary = noticeSummary(online.notices());
    if (summary) toast(summary);
  });

  if (import.meta.env.DEV) {
    // Chỉ có ở bản phát triển: cho phép xem trạng thái game từ console và từ kiểm thử trình duyệt.
    (window as unknown as { __vuonNha: unknown }).__vuonNha = { online, session, scene, toolbar };
  }
}

async function boot(): Promise<void> {
  const me = await signIn();
  mountDialogs(ui);
  const offline = mountOfflineOverlay(ui);
  startGame(startOnline(me, api, clock, {
    showOffline: (onRetry) => offline.show(onRetry),
    hideOffline: () => offline.hide(),
    toast,
    reload: () => window.location.reload(),
  }));
}

void boot();
