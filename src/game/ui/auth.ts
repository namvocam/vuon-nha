import { ApiError } from '../../net/api';
import type { Api } from '../../net/api';
import { MAX_NAME_LEN } from '../../rules';
import type { MeResponse } from '../../shared/api';
import { AUTH_ERROR_TEXT, AUTH_TEXT, GAME_TITLE, NET_TEXT } from '../text';
import { button, el } from './dom';

function field(labelText: string, type: string, autocomplete: string, maxLength: number): { wrap: HTMLElement; input: HTMLInputElement } {
  const wrap = el('label', 'auth-field');
  const input = el('input', 'name-input');
  input.type = type;
  input.autocomplete = autocomplete as never;
  input.maxLength = maxLength;
  wrap.append(el('span', 'auth-label', labelText), input);
  return { wrap, input };
}

/** Màn hình đăng nhập/đăng ký phủ kín khung game. Hoàn tất khi máy chủ đã mở phiên. */
export function showAuthScreen(root: HTMLElement, api: Api): Promise<MeResponse> {
  return new Promise((resolve) => {
    const screen = el('div', 'auth-screen');
    const panel = el('div', 'dialog auth-panel');
    panel.append(el('h1', 'auth-title', GAME_TITLE));

    let mode: 'login' | 'register' = 'login';
    const tabs = el('div', 'tabs');
    const loginTab = button('tab', AUTH_TEXT.login, () => setMode('login'));
    const registerTab = button('tab', AUTH_TEXT.register, () => setMode('register'));
    tabs.append(loginTab, registerTab);

    const form = el('form', 'name-form');
    const username = field(AUTH_TEXT.username, 'text', 'username', 20);
    username.input.spellcheck = false;
    username.input.autocapitalize = 'none';
    const password = field(AUTH_TEXT.password, 'password', 'current-password', 72);
    const displayName = field(AUTH_TEXT.displayName, 'text', 'nickname', MAX_NAME_LEN);
    displayName.input.value = AUTH_TEXT.defaultName;
    const warning = el('p', 'auth-warning', AUTH_TEXT.noRecovery);
    const error = el('div', 'form-error');
    const submit = el('button', 'btn primary');
    submit.type = 'submit';
    form.append(username.wrap, password.wrap, displayName.wrap, warning, error, submit);
    panel.append(tabs, form);
    screen.append(panel);
    root.append(screen);

    function setMode(next: 'login' | 'register'): void {
      mode = next;
      loginTab.classList.toggle('active', mode === 'login');
      registerTab.classList.toggle('active', mode === 'register');
      displayName.wrap.hidden = mode === 'login';
      warning.hidden = mode === 'login';
      password.input.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
      submit.textContent = mode === 'login' ? AUTH_TEXT.submitLogin : AUTH_TEXT.submitRegister;
      error.textContent = '';
    }
    setMode('login');

    let busy = false;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      submit.disabled = true;
      const label = submit.textContent;
      submit.textContent = AUTH_TEXT.waiting;
      error.textContent = '';
      const body = mode === 'login'
        ? { username: username.input.value, password: password.input.value }
        : { username: username.input.value, password: password.input.value, displayName: displayName.input.value };
      api.post<MeResponse>(mode === 'login' ? '/api/login' : '/api/register', body).then(
        (me) => {
          screen.remove();
          resolve(me);
        },
        (err: unknown) => {
          busy = false;
          submit.disabled = false;
          submit.textContent = label;
          error.textContent = err instanceof ApiError
            ? AUTH_ERROR_TEXT[err.code] ?? AUTH_TEXT.unknownError
            : NET_TEXT.offline;
        },
      );
    });
    window.setTimeout(() => username.input.focus(), 0);
  });
}

/** Lớp phủ chặn mọi thao tác khi mất kết nối. */
export function mountOfflineOverlay(root: HTMLElement): { show(onRetry: () => void): void; hide(): void } {
  const overlay = el('div', 'offline-overlay');
  overlay.hidden = true;
  const panel = el('div', 'dialog offline-panel');
  const retry = el('button', 'btn primary', NET_TEXT.retry);
  retry.type = 'button';
  panel.append(el('h2', 'dialog-title', NET_TEXT.offline), el('p', 'dialog-note', NET_TEXT.offlineHint), retry);
  overlay.append(panel);
  root.append(overlay);
  let handler: (() => void) | null = null;
  retry.addEventListener('click', () => {
    retry.disabled = true;
    retry.textContent = NET_TEXT.retrying;
    handler?.();
  });
  return {
    show(onRetry) {
      handler = onRetry;
      retry.disabled = false;
      retry.textContent = NET_TEXT.retry;
      overlay.hidden = false;
    },
    hide() {
      overlay.hidden = true;
    },
  };
}
