import type { FarmState } from '../rules';
import { parseSave } from './validate';

export type LoadResult =
  | { kind: 'none' }
  | { kind: 'ok'; state: FarmState }
  | { kind: 'corrupt' };

export interface FarmRepository {
  /** `now` chỉ dùng để đặt tên bản sao lưu khi dữ liệu hỏng. */
  load(now: number): LoadResult;
  /** Trả false nếu không ghi được. Không bao giờ ném lỗi. */
  save(state: FarmState): boolean;
}

export const SAVE_KEY = 'vuon-nha.save.v1';
const CORRUPT_PREFIX = 'vuon-nha.save.corrupt.';

/** Lưu vườn trong localStorage của trình duyệt. */
export class LocalStorageRepository implements FarmRepository {
  constructor(private readonly storage: Storage) {}

  load(now: number): LoadResult {
    let raw: string | null;
    try {
      raw = this.storage.getItem(SAVE_KEY);
    } catch {
      return { kind: 'none' };
    }
    if (raw === null) return { kind: 'none' };
    const state = parseSave(raw);
    if (state) return { kind: 'ok', state };
    // Giữ lại bản hỏng để người chơi còn cơ hội cứu, rồi dọn khóa chính.
    try {
      this.storage.setItem(CORRUPT_PREFIX + now, raw);
    } catch {
      // Không sao lưu được thì thôi; vẫn phải báo hỏng.
    }
    try {
      this.storage.removeItem(SAVE_KEY);
    } catch {
      // Lần lưu kế tiếp sẽ ghi đè.
    }
    return { kind: 'corrupt' };
  }

  save(state: FarmState): boolean {
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }
}

/** Lưu trong bộ nhớ; dùng cho kiểm thử và khi trình duyệt không có localStorage. */
export class MemoryRepository implements FarmRepository {
  private raw: string | null = null;

  load(_now: number): LoadResult {
    if (this.raw === null) return { kind: 'none' };
    const state = parseSave(this.raw);
    return state ? { kind: 'ok', state } : { kind: 'corrupt' };
  }

  save(state: FarmState): boolean {
    this.raw = JSON.stringify(state);
    return true;
  }
}

/** Dùng khi trình duyệt chặn hẳn bộ nhớ: không đọc được gì và `save` luôn báo thất bại, để người chơi được cảnh báo. */
class NoStorageRepository implements FarmRepository {
  load(_now: number): LoadResult {
    return { kind: 'none' };
  }

  save(_state: FarmState): boolean {
    return false;
  }
}

/**
 * Mở kho lưu của trình duyệt. `getStorage` thường là `() => window.localStorage`;
 * một số trình duyệt ném lỗi ngay khi đọc thuộc tính đó (chặn dữ liệu trang, iframe bị cô lập).
 */
export function openRepository(getStorage: () => Storage): FarmRepository {
  try {
    return new LocalStorageRepository(getStorage());
  } catch {
    return new NoStorageRepository();
  }
}
