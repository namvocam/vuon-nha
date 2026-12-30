import Phaser from 'phaser';
import { FarmScene, GAME_HEIGHT, GAME_WIDTH } from './game/scenes/FarmScene';
import { Session } from './game/session';
import { GAME_TITLE } from './game/text';
import './game/ui/ui.css';
import { LocalStorageRepository, MemoryRepository } from './storage/repository';
import type { FarmRepository } from './storage/repository';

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

new Phaser.Game({
  type: Phaser.AUTO,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  parent: 'game',
  backgroundColor: '#7cc260',
  pixelArt: false,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene,
});

if (import.meta.env.DEV) {
  // Chỉ có ở bản phát triển: cho phép xem trạng thái game từ console và từ kiểm thử trình duyệt.
  (window as unknown as { __vuonNha: unknown }).__vuonNha = { session, scene };
}
