import { CROPS, MAX_NAME_LEN, levelForXp } from '../../rules';
import type { Session } from '../session';
import { GAME_TITLE, REJECT_TEXT, formatDuration, formatGold } from '../text';
import { button, el } from './dom';

let root: HTMLElement | null = null;
let closeCurrent: (() => void) | null = null;

/** Phải gọi một lần trước khi mở hộp thoại hay hiện thông báo. */
export function mountDialogs(uiRoot: HTMLElement): void {
  root = uiRoot;
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && closeCurrent) {
      e.preventDefault();
      closeCurrent();
    }
  });
}

export function isDialogOpen(): boolean {
  return closeCurrent !== null;
}

/** Dòng thông báo ngắn ở giữa phía trên, tự biến mất. */
export function toast(text: string): void {
  if (!root) return;
  let box = root.querySelector<HTMLElement>('.toasts');
  if (!box) {
    box = el('div', 'toasts');
    root.append(box);
  }
  const item = el('div', 'toast', text);
  box.append(item);
  window.setTimeout(() => item.remove(), 5000);
}

export interface DialogOptions {
  title: string;
  /** Vẽ lại nội dung; được gọi lúc mở và mỗi khi vườn thay đổi. */
  render: (body: HTMLElement, close: () => void) => void;
  /** Vẽ lại mỗi khi nguồn này báo thay đổi. */
  session?: { on(listener: (e: { type: string }) => void): () => void };
  /** false: không đóng được bằng Esc hay nút ×. */
  dismissable?: boolean;
}

export function openDialog(opts: DialogOptions): void {
  if (!root) return;
  closeCurrent?.();
  const dismissable = opts.dismissable ?? true;

  const backdrop = el('div', 'dialog-backdrop');
  const panel = el('div', 'dialog');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', opts.title);
  const header = el('div', 'dialog-header');
  header.append(el('h2', 'dialog-title', opts.title));
  const body = el('div', 'dialog-body');
  panel.append(header, body);
  backdrop.append(panel);

  let off: (() => void) | undefined;
  const close = () => {
    off?.();
    backdrop.remove();
    closeCurrent = null;
  };
  if (dismissable) {
    header.append(button('dialog-close', '×', close));
    backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === backdrop) close();
    });
  }
  const render = () => {
    body.replaceChildren();
    opts.render(body, close);
  };
  off = opts.session?.on((e) => {
    if (e.type === 'changed') render();
  });
  // Hộp thoại bắt buộc: Esc không làm gì, nhưng nội dung vẫn tự đóng được qua `close`.
  closeCurrent = dismissable ? close : () => undefined;
  root.append(backdrop);
  render();
}

/** Quầy hạt giống. */
export function openStall(session: Session): void {
  openDialog({
    title: 'Quầy hạt giống',
    session,
    render: (body) => {
      const s = session.state;
      const level = levelForXp(s.xp);
      body.append(el('p', 'dialog-note', `Bạn có ${formatGold(s.gold)} vàng.`));
      const list = el('div', 'rows');
      for (const c of CROPS) {
        const locked = level < c.level;
        const row = el('div', locked ? 'row locked' : 'row');
        const info = el('div', 'row-info');
        info.append(
          el('div', 'row-name', c.name),
          el('div', 'row-sub', locked
            ? `Cần cấp ${c.level}`
            : `Lớn trong ${formatDuration(c.growMs)} · thu ${c.baseYield} quả · đang có ${s.seeds[c.id] ?? 0} hạt`),
        );
        const price = el('div', 'row-price', `${formatGold(c.seedPrice)} vàng`);
        const actions = el('div', 'row-actions');
        for (const qty of [1, 10]) {
          const b = button('btn', `Mua ${qty}`, () => session.dispatch({ type: 'buySeeds', cropId: c.id, qty }));
          b.disabled = locked || s.gold < c.seedPrice * qty;
          actions.append(b);
        }
        row.append(info, price, actions);
        list.append(row);
      }
      body.append(list);
    },
  });
}

/** Kho nông sản trong chòi. */
export function openBarn(session: Session): void {
  openDialog({
    title: 'Kho',
    session,
    render: (body) => {
      const s = session.state;
      const stocked = CROPS.filter((c) => (s.produce[c.id] ?? 0) > 0);
      if (stocked.length === 0) {
        body.append(el('p', 'dialog-note', 'Kho đang trống.'));
        return;
      }
      const list = el('div', 'rows');
      let total = 0;
      for (const c of stocked) {
        const have = s.produce[c.id] ?? 0;
        total += have * c.sellPrice;
        const row = el('div', 'row');
        const info = el('div', 'row-info');
        info.append(el('div', 'row-name', `${c.name} ×${have}`), el('div', 'row-sub', `Giá bán ${formatGold(c.sellPrice)} vàng/quả`));
        const actions = el('div', 'row-actions');
        actions.append(
          button('btn', 'Bán 1', () => session.dispatch({ type: 'sellProduce', cropId: c.id, qty: 1 })),
          button('btn', 'Bán hết', () =>
            session.dispatch({ type: 'sellProduce', cropId: c.id, qty: Math.min(have, 9999) })),
        );
        row.append(info, actions);
        list.append(row);
      }
      const footer = el('div', 'dialog-footer');
      footer.append(button('btn primary', `Bán tất cả (+${formatGold(total)} vàng)`, () => session.dispatch({ type: 'sellAll' })));
      body.append(list, footer);
    },
  });
}

/** Đặt hoặc đổi tên. Lần chơi đầu không cho bỏ qua. */
export function openNamePrompt(session: Session, firstTime = false): void {
  openDialog({
    title: firstTime ? `Chào mừng đến ${GAME_TITLE}!` : 'Đổi tên',
    dismissable: !firstTime,
    render: (body, close) => {
      const form = el('form', 'name-form');
      const label = el('label', 'dialog-note', 'Tên của bạn (tối đa 16 ký tự):');
      const input = el('input', 'name-input');
      input.type = 'text';
      input.maxLength = MAX_NAME_LEN;
      input.value = session.state.playerName;
      input.autocomplete = 'off';
      label.append(input);
      const error = el('div', 'form-error');
      const submit = el('button', 'btn primary', firstTime ? 'Vào vườn' : 'Lưu');
      submit.type = 'submit';
      form.append(label, error, submit);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (session.dispatch({ type: 'rename', name: input.value })) {
          close();
        } else {
          error.textContent = REJECT_TEXT.bad_name;
        }
      });
      body.append(form);
      window.setTimeout(() => {
        input.focus();
        input.select();
      }, 0);
    },
  });
}

export function openHelp(): void {
  openDialog({
    title: 'Cách chơi',
    render: (body) => {
      const lines = [
        'Đi lại: phím mũi tên hoặc W A S D, hoặc bấm chuột vào chỗ muốn tới.',
        'Chọn công cụ: bấm vào thanh công cụ hoặc phím 1–6.',
        'Dùng công cụ: bấm vào ô đất (nhân vật sẽ đi tới), hoặc đứng cạnh ô rồi nhấn phím cách.',
        'Mua hạt: đi tới quầy hạt giống. Bán nông sản: đi tới chòi.',
        'Vòng trồng trọt: Cuốc đất hoang → gieo Hạt giống → Tưới, Bắt sâu, Nhổ cỏ khi có biểu tượng → Hái khi chín.',
        'Sự cố phải xử lý trước khi cây chín. Mỗi sự cố bỏ lỡ làm mất 15% sản lượng.',
      ];
      const list = el('ul', 'help-list');
      for (const line of lines) list.append(el('li', undefined, line));
      body.append(list);
    },
  });
}
