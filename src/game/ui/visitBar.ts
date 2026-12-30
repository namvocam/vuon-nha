import { VISIT_TEXT } from '../text';
import { button, el } from './dom';

export interface VisitBarApi {
  show(title: string): void;
  setTitle(title: string): void;
  hide(): void;
}

/** Dải trên cùng khi đang thăm vườn bạn: vườn của ai, và nút về nhà. */
export function mountVisitBar(root: HTMLElement, onHome: () => void): VisitBarApi {
  const bar = el('div', 'visit-bar');
  bar.hidden = true;
  const title = el('div', 'visit-title');
  bar.append(title, button('btn primary', VISIT_TEXT.home, onHome));
  root.append(bar);
  return {
    show(text) {
      title.textContent = text;
      bar.hidden = false;
    },
    setTitle(text) {
      title.textContent = text;
    },
    hide() {
      bar.hidden = true;
    },
  };
}
