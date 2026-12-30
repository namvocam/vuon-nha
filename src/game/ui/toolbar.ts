import { CROPS, cropDef } from '../../rules';
import type { CropId } from '../../rules';
import { TOOLS } from '../interaction';
import type { Tool } from '../interaction';
import type { Session } from '../session';
import { TOOL_NAME } from '../text';
import { button, el } from './dom';

export interface ToolbarApi {
  tool(): Tool;
  /** Loại hạt sẽ gieo; null nếu túi hạt rỗng. */
  selectedCrop(): CropId | null;
  select(tool: Tool): void;
}

/** Thanh công cụ ở mép dưới: 6 công cụ (phím 1–6) và danh sách hạt trong túi. */
export function mountToolbar(root: HTMLElement, session: Session): ToolbarApi {
  let current: Tool = 'hoe';
  let wanted: CropId | null = null;
  let pickerOpen = false;

  const bar = el('div', 'toolbar');
  const picker = el('div', 'seed-picker');
  const buttons = new Map<Tool, HTMLButtonElement>();

  const count = (id: CropId) => session.state.seeds[id] ?? 0;
  /** Hạt đang chọn nếu còn; hết thì chuyển sang loại đầu tiên còn trong túi. */
  const selectedCrop = (): CropId | null => {
    if (wanted && count(wanted) > 0) return wanted;
    return CROPS.find((c) => count(c.id) > 0)?.id ?? null;
  };

  const select = (tool: Tool) => {
    pickerOpen = tool === 'seed' && current === 'seed' ? !pickerOpen : tool === 'seed';
    current = tool;
    render();
  };

  TOOLS.forEach((tool, i) => {
    const b = button('tool', '', () => select(tool));
    b.dataset.tool = tool;
    const key = el('span', 'tool-key', String(i + 1));
    const label = el('span', 'tool-label', TOOL_NAME[tool]);
    const sub = el('span', 'tool-sub');
    b.append(key, label, sub);
    buttons.set(tool, b);
    bar.append(b);
  });
  root.append(picker, bar);

  function render(): void {
    for (const [tool, b] of buttons) b.classList.toggle('active', tool === current);
    const crop = selectedCrop();
    const sub = buttons.get('seed')!.querySelector('.tool-sub')!;
    sub.textContent = crop ? `${cropDef(crop)!.name} ×${count(crop)}` : 'Túi rỗng';

    picker.replaceChildren();
    picker.hidden = !(pickerOpen && current === 'seed');
    if (picker.hidden) return;
    const owned = CROPS.filter((c) => count(c.id) > 0);
    if (owned.length === 0) {
      picker.append(el('div', 'seed-empty', 'Túi hạt rỗng. Hãy tới quầy hạt giống để mua.'));
      return;
    }
    for (const c of owned) {
      const b = button('seed-option', `${c.name} ×${count(c.id)}`, () => {
        wanted = c.id;
        pickerOpen = false;
        render();
      });
      b.classList.toggle('active', c.id === crop);
      picker.append(b);
    }
  }

  session.on((e) => {
    if (e.type === 'changed') render();
  });
  render();

  return { tool: () => current, selectedCrop, select };
}
