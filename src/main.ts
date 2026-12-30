import Phaser from 'phaser';
import { cropDef, plotView } from './rules';
import { commandFor, visitActionFor } from './game/interaction';
import { noticeSummary } from './game/friendsText';
import { startOnline } from './game/online';
import type { Online } from './game/online';
import { FarmScene, GAME_HEIGHT, GAME_WIDTH } from './game/scenes/FarmScene';
import { GAME_TITLE, NET_TEXT, REJECT_TEXT, VISIT_TEXT, formatGold } from './game/text';
import { mountOfflineOverlay, showAuthScreen } from './game/ui/auth';
import { openBoard } from './game/ui/board';
import { isDialogOpen, mountDialogs, openBarn, openStall, toast } from './game/ui/dialogs';
import { button, el } from './game/ui/dom';
import { mountFriendsButton, openFriends } from './game/ui/friends';
import { mountHud } from './game/ui/hud';
import { mountPlotInfo } from './game/ui/plotInfo';
import { mountToolbar } from './game/ui/toolbar';
import { mountVisitBar } from './game/ui/visitBar';
import { VisitSession } from './game/visit';
import './game/ui/ui.css';
import { Api, ApiError } from './net/api';
import { ServerClock } from './net/clock';
import type { FriendInfo, MeResponse, VisitResponse } from './shared/api';

/** Thời gian nhân vật "bận" sau mỗi hành động, để mỗi lần bấm chỉ thành một lệnh. */
const ACTION_MS = 350;
/** Chờ máy chủ trả lời một thao tác trong vườn bạn tối đa bấy lâu. */
const VISIT_TIMEOUT_MS = 10_000;
/** Khi đang thăm, nạp lại vườn bạn sau mỗi khoảng này. */
const VISIT_REFRESH_MS = 60_000;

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
    if (!isDialogOpen()) openFriends(online, (friend) => void goVisit(friend));
  });
  const toolbar = mountToolbar(ui, session);
  const visitBar = mountVisitBar(ui, () => goHome());

  // ---------- thăm vườn bạn ----------

  /** Vườn bạn đang thăm; null khi đang ở vườn mình. */
  let visit: VisitSession | null = null;
  let entering = false;

  mountPlotInfo(
    ui,
    () => visit
      ? { plots: visit.plots, now: visit.now(), ctx: { mode: 'visit' } }
      : { plots: session.plots, now: session.now(), ctx: { mode: 'home', xp: session.state.xp } },
    scene,
    isDialogOpen,
  );

  const visitTitle = (v: VisitSession) => VISIT_TEXT.titleOf(v.playerName, v.owner.username, v.level);

  /** Dấu báo trên bảng tin chỉ nói về vườn mình. */
  function refreshBoardBadge(): void {
    const n = online.notices();
    scene.setBoardBadge(!visit && n.messages + n.helps + n.steals > 0);
  }
  online.onNotices(refreshBoardBadge);
  refreshBoardBadge();

  function goHome(notice?: string): void {
    if (!visit) return;
    visit = null;
    refreshBoardBadge();
    scene.setSource(session, 'home');
    toolbar.setMode('home');
    visitBar.hide();
    hud.setVisible(true);
    online.setHomeActive(true);
    void online.pollNow();
    if (notice) toast(notice);
  }

  /** Lỗi khi đang thăm: bị hủy kết bạn thì về nhà; còn lại chỉ báo, vẫn ở lại vườn bạn. */
  function visitFailed(err: unknown): void {
    if (err instanceof ApiError && err.status === 403) goHome(VISIT_TEXT.kicked);
    else if (err instanceof ApiError && err.status === 401) void online.pollNow();
    else scene.showFloatingText(VISIT_TEXT.lost, '#ffd0c4');
  }

  async function goVisit(friend: FriendInfo): Promise<void> {
    if (visit || entering) return;
    entering = true;
    try {
      // Mọi lệnh của vườn mình phải lên tới máy chủ trước khi rời đi.
      for (let waited = 0; !online.idle() && waited < 5000; waited += 100) {
        await new Promise((resolve) => window.setTimeout(resolve, 100));
      }
      if (!online.idle()) return;
      const first = await online.api.get<VisitResponse>(`/api/farms/${encodeURIComponent(friend.id)}`);
      const v = new VisitSession(online.api, online.clock, first, (farm, rev) => session.adopt(farm, rev));
      v.on(() => {
        if (visit === v) visitBar.setTitle(visitTitle(v));
      });
      visit = v;
      refreshBoardBadge();
      online.setHomeActive(false);
      scene.setSource(v, 'visit');
      toolbar.setMode('visit');
      hud.setVisible(false);
      visitBar.show(visitTitle(v));
    } catch (err) {
      toast(err instanceof ApiError && err.status === 403 ? VISIT_TEXT.kicked : VISIT_TEXT.cannotEnter);
    } finally {
      entering = false;
    }
  }

  window.setInterval(() => {
    const v = visit;
    if (!v || document.visibilityState !== 'visible') return;
    v.refresh().catch((err: unknown) => {
      if (visit === v && err instanceof ApiError) visitFailed(err);
    });
  }, VISIT_REFRESH_MS);

  /** Dùng công cụ lên một ô trong vườn bạn: gửi lên máy chủ và chờ trả lời. */
  async function useVisitToolOn(v: VisitSession, plot: number): Promise<void> {
    const tool = toolbar.tool();
    const view = plotView(v.plots[plot]!, v.now());
    const action = visitActionFor(tool, plot, view);
    if (!action) {
      if (tool === 'hand' && view.status === 'growing') scene.showFloatingText(VISIT_TEXT.notRipe, '#ffd0c4');
      return;
    }
    scene.setBusy(ACTION_MS);
    scene.setWaiting(true);
    try {
      const res = await Promise.race([
        v.act(action),
        new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('timeout')), VISIT_TIMEOUT_MS)),
      ]);
      if (visit !== v) return;
      if (!res.ok) {
        const text =
          res.reason === 'already_stole' ? VISIT_TEXT.alreadyStole
          : res.reason === 'nothing_to_steal' ? VISIT_TEXT.nothingLeft
          : res.reason === 'wrong_state' && action.type === 'steal' ? VISIT_TEXT.notRipe
          : null;
        if (text) scene.showFloatingText(text, '#ffd0c4');
      } else if ('qty' in res) {
        scene.showFloatingText(`+${res.qty} ${cropDef(res.cropId)!.name}`, '#d8ffb8');
      } else {
        scene.showFloatingText(res.xpGranted ? VISIT_TEXT.helped : VISIT_TEXT.helpedNoXp, '#d8ffb8');
        for (const ev of res.events) {
          if (ev.type === 'levelUp') toast(`Lên cấp ${ev.level}!`);
        }
      }
    } catch (err) {
      if (visit === v) visitFailed(err);
    } finally {
      if (visit === v) scene.setWaiting(false);
    }
  }

  // ---------- nối thao tác với luật chơi ----------

  /** Dùng công cụ đang chọn lên một ô đất mà nhân vật đã đứng cạnh. */
  function useToolOn(plot: number): void {
    if (scene.isBusy() || isDialogOpen()) return;
    if (visit) {
      void useVisitToolOn(visit, plot);
      return;
    }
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
  scene.onBuildingReached = (building) => {
    if (building === 'board') {
      openBoard(online, visit
        ? { ownerId: visit.owner.id, ownerName: visit.playerName, isMine: false }
        : { ownerId: online.me.id, ownerName: session.state.playerName, isMine: true });
    } else if (!visit) {
      if (building === 'barn') openBarn(session);
      else openStall(session);
    }
  };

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
    const tool = toolbar.tools()[index];
    if (tool) toolbar.select(tool);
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
    (window as unknown as { __vuonNha: unknown }).__vuonNha = {
      online, session, scene, toolbar, visit: () => visit, goHome,
    };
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
