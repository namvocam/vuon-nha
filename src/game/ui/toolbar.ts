import { CROPS, cropDef } from '../../rules';
import type { CropId } from '../../rules';
import { TOOLS, VISIT_TOOLS } from '../interaction';
import type { Tool } from '../interaction';
import type { Session } from '../session';
import { TOOL_NAME, VISIT_TEXT } from '../text';
import { button, el } from './dom';

export interface ToolbarApi {
  tool(): Tool;
  /** Loại hạt sẽ gieo; null nếu túi hạt rỗng. */
  selectedCrop(): CropId | null;
  select(tool: Tool): void;
  /** Các công cụ đang hiện, theo thứ tự phím số. */
  tools(): readonly Tool[];
  /** Vườn mình: đủ 6 công cụ. Vườn bạn: chỉ còn Tưới, Bắt sâu, Nhổ cỏ, Hái trộm. */
  setMode(mode: 'home' | 'visit'): void;
}

/** Thanh công cụ ở mép dưới: 6 công cụ (phím 1–6) và danh sách hạt trong túi. */
export function mountToolbar(root: HTMLElement, session: Session): ToolbarApi {
  let current: Tool = 'hoe';
  let wanted: CropId | null = null;
  let pickerOpen = false;
  let mode: 'home' | 'visit' = 'home';
  const tools = (): readonly Tool[] => (mode === 'home' ? TOOLS : VISIT_TOOLS);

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

  function build(): void {
    buttons.clear();
    bar.replaceChildren();
    tools().forEach((tool, i) => {
      const b = button('tool', '', () => select(tool));
      b.dataset.tool = tool;
      const key = el('span', 'tool-key', String(i + 1));
      const label = el('span', 'tool-label', mode === 'visit' && tool === 'hand' ? VISIT_TEXT.stealTool : TOOL_NAME[tool]);
      const sub = el('span', 'tool-sub');
      b.append(key, label, sub);
      buttons.set(tool, b);
      bar.append(b);
    });
  }
  build();
  root.append(picker, bar);

  function render(): void {
    for (const [tool, b] of buttons) b.classList.toggle('active', tool === current);
    const crop = selectedCrop();
    const seedButton = buttons.get('seed');
    if (seedButton) {
      seedButton.querySelector('.tool-sub')!.textContent = crop ? `${cropDef(crop)!.name} ×${count(crop)}` : 'Túi rỗng';
    }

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

  return {
    tool: () => current,
    selectedCrop,
    select,
    tools,
    setMode(next) {
      if (next === mode) return;
      mode = next;
      pickerOpen = false;
      current = tools()[0]!;
      build();
      render();
    },
  };
}
