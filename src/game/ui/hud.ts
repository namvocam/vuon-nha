import { levelForXp, xpForLevel } from '../../rules';
import type { Session } from '../session';
import { formatGold } from '../text';
import { openHelp, openNamePrompt } from './dialogs';
import { button, el } from './dom';

/** Góc trên trái: tên, cấp, kinh nghiệm, vàng. Góc trên phải: nút trợ giúp. */
export function mountHud(root: HTMLElement, session: Session): void {
  const panel = el('div', 'hud');
  const name = button('hud-name', '', () => openNamePrompt(session));
  name.title = 'Đổi tên';
  const level = el('span', 'hud-level');
  const bar = el('div', 'hud-xp');
  const fill = el('div', 'hud-xp-fill');
  const xpText = el('span', 'hud-xp-text');
  bar.append(fill, xpText);
  const gold = el('div', 'hud-gold');
  const top = el('div', 'hud-row');
  top.append(name, level);
  panel.append(top, bar, gold);

  const help = button('hud-help', '?', () => openHelp());
  help.title = 'Cách chơi';
  root.append(panel, help);

  const render = () => {
    const s = session.state;
    const lv = levelForXp(s.xp);
    const base = xpForLevel(lv);
    const need = xpForLevel(lv + 1) - base;
    const have = s.xp - base;
    name.textContent = s.playerName;
    level.textContent = `Cấp ${lv}`;
    fill.style.width = `${Math.min(100, (have / need) * 100)}%`;
    xpText.textContent = `${have} / ${need}`;
    gold.textContent = `Vàng: ${formatGold(s.gold)}`;
  };
  session.on((e) => {
    if (e.type === 'changed') render();
  });
  render();
}
