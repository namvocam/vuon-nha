import Phaser from 'phaser';
import { CROPS } from '../rules';
import type { CropId, IncidentKind } from '../rules';
import { COLS, TILE } from './layout';
import type { TileKind } from './layout';

/**
 * Mọi hình trong game được gọi qua một tên trong bảng này. Muốn thay hình thì nạp
 * một texture cùng tên trước khi `registerMissingAsPlaceholders` chạy; code game không đổi.
 *
 * Kích thước quy ước (điểm neo ở giữa đáy, trừ ô nền neo ở góc trên trái):
 * - tile_*, soil_*: 32×32. Riêng tile_sky là cả dải trời 960×96.
 * - crop_*: 32×40. incident_*: 16×16.
 * - player: 32×48, có các khung `<hướng>_<0|1|2>` (0 đứng, 1–2 bước).
 * - dog: 32×24, khung `0` và `1`. barn: 128×128. stall: 96×88. tile_tree: 64×88.
 * - board: 32×44 (bảng tin). board_badge: 14×14 (dấu báo có tin mới).
 */
export type AssetKey =
  | `tile_${TileKind}`
  | 'soil_wild' | 'soil_tilled' | 'soil_locked'
  | `crop_${CropId}_${0 | 1 | 2 | 3}`
  | `incident_${IncidentKind}`
  | 'player' | 'dog' | 'barn' | 'stall' | 'board' | 'board_badge';

export type Facing = 'down' | 'up' | 'left' | 'right';
export const PLAYER_W = 32;
export const PLAYER_H = 48;
export const playerFrame = (facing: Facing, step: 0 | 1 | 2): string => `${facing}_${step}`;

type Ctx = CanvasRenderingContext2D;
type Draw = (g: Ctx, w: number, h: number) => void;

/** Số giả ngẫu nhiên cố định theo vị trí, để hoa văn nền không nhảy giữa các lần vẽ. */
function noise(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function ellipse(g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke?: string): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = 1.5;
    g.stroke();
  }
}

function rect(g: Ctx, x: number, y: number, w: number, h: number, fill: string): void {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
}

function leaf(g: Ctx, x: number, y: number, len: number, angle: number, fill: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  ellipse(g, 0, -len / 2, len / 4, len / 2, fill, '#2f6b2a');
  g.restore();
}

// ---------- nền ----------

const drawGrass: Draw = (g, w, h) => {
  rect(g, 0, 0, w, h, '#7cc260');
  for (let i = 0; i < 14; i++) {
    const x = noise(i) * w;
    const y = noise(i + 50) * h;
    rect(g, x, y, 2, 3, i % 3 === 0 ? '#93d374' : '#69b052');
  }
};

const drawPath: Draw = (g, w, h) => {
  rect(g, 0, 0, w, h, '#d9bc86');
  for (let i = 0; i < 10; i++) {
    ellipse(g, noise(i + 7) * w, noise(i + 90) * h, 2, 1.2, i % 2 ? '#c9a970' : '#e6cc9c');
  }
};

function soilBase(g: Ctx, w: number, h: number, base: string, edge: string): void {
  drawGrass(g, w, h);
  g.fillStyle = edge;
  g.beginPath();
  g.roundRect(1, 1, w - 2, h - 2, 5);
  g.fill();
  g.fillStyle = base;
  g.beginPath();
  g.roundRect(3, 3, w - 6, h - 6, 4);
  g.fill();
}

const drawSoilWild: Draw = (g, w, h) => {
  soilBase(g, w, h, '#a98558', '#8a6a42');
  // Đất hoang: lổn nhổn sỏi và vài cọng cỏ dại.
  for (let i = 0; i < 6; i++) ellipse(g, 6 + noise(i + 3) * 20, 6 + noise(i + 30) * 20, 2, 1.5, '#8f6f48');
  for (let i = 0; i < 3; i++) rect(g, 7 + noise(i + 60) * 18, 8 + noise(i + 70) * 16, 2, 4, '#6aa84f');
};

const drawSoilTilled: Draw = (g, w, h) => {
  soilBase(g, w, h, '#7a5230', '#5e3d22');
  g.strokeStyle = '#5e3d22';
  g.lineWidth = 2;
  for (let y = 9; y < h - 4; y += 6) {
    g.beginPath();
    g.moveTo(6, y);
    g.lineTo(w - 6, y);
    g.stroke();
  }
};

const drawSoilLocked: Draw = (g, w, h) => {
  drawGrass(g, w, h);
  g.strokeStyle = '#b08a55';
  g.lineWidth = 2;
  g.setLineDash([4, 3]);
  g.strokeRect(3, 3, w - 6, h - 6);
  g.setLineDash([]);
};

const drawFence: Draw = (g, w, h) => {
  drawGrass(g, w, h);
  rect(g, 0, 10, w, 4, '#b98a52');
  rect(g, 0, 20, w, 4, '#b98a52');
  rect(g, 12, 4, 8, 26, '#a2743f');
  rect(g, 12, 4, 8, 3, '#c79a62');
  rect(g, 0, 14, w, 1, '#8d6535');
  rect(g, 0, 24, w, 1, '#8d6535');
};

const drawSky: Draw = (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#8fd0f5');
  grad.addColorStop(1, '#d6f0fb');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // Mây
  for (const [cx, cy, s] of [[120, 26, 1], [430, 18, 1.3], [760, 32, 0.9]] as const) {
    for (const [dx, dy, r] of [[0, 0, 14], [16, -6, 17], [34, 0, 13], [17, 5, 15]] as const) {
      ellipse(g, cx + dx * s, cy + dy * s, r * s, r * 0.7 * s, '#ffffff');
    }
  }
  // Đồi xa và ruộng
  g.fillStyle = '#a9d98a';
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w; x += 40) g.lineTo(x, h - 22 - 10 * Math.sin(x / 90) - 6 * Math.sin(x / 37));
  g.lineTo(w, h);
  g.fill();
  rect(g, 0, h - 14, w, 14, '#8ccb6b');
  for (let x = 20; x < w; x += 110) ellipse(g, x, h - 15, 16, 12, '#5fa648');
};

const drawTree: Draw = (g, w, h) => {
  ellipse(g, w / 2, h - 5, 18, 5, 'rgba(0,0,0,0.18)');
  rect(g, w / 2 - 5, h - 34, 10, 30, '#8a5a33');
  rect(g, w / 2 - 5, h - 34, 3, 30, '#a06b3f');
  ellipse(g, w / 2, 32, 28, 26, '#3f9440', '#2f7a33');
  ellipse(g, w / 2 - 10, 24, 14, 12, '#58ad52');
  ellipse(g, w / 2 + 12, 38, 12, 10, '#4a9f49');
};

const drawBarn: Draw = (g, w, h) => {
  ellipse(g, w / 2, h - 4, w / 2 - 6, 7, 'rgba(0,0,0,0.18)');
  // Thân chòi bằng gỗ
  rect(g, 10, 56, w - 20, h - 62, '#c98f55');
  g.strokeStyle = '#a8713c';
  g.lineWidth = 1;
  for (let x = 22; x < w - 10; x += 12) {
    g.beginPath();
    g.moveTo(x, 56);
    g.lineTo(x, h - 6);
    g.stroke();
  }
  // Cửa
  rect(g, w / 2 - 16, h - 46, 32, 40, '#6e4526');
  rect(g, w / 2 - 13, h - 43, 26, 37, '#84552f');
  ellipse(g, w / 2 + 8, h - 24, 2, 2, '#f2d27a');
  // Mái rơm
  g.fillStyle = '#e3c463';
  g.beginPath();
  g.moveTo(0, 62);
  g.lineTo(w / 2, 8);
  g.lineTo(w, 62);
  g.closePath();
  g.fill();
  g.strokeStyle = '#c4a044';
  g.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.moveTo(w / 2 - i * 10, 8 + i * 9);
    g.lineTo(w / 2 + i * 10, 8 + i * 9);
    g.stroke();
  }
  rect(g, 0, 60, w, 5, '#b98f3a');
};

/** Bảng tin: tấm gỗ trên hai cọc, ghim vài mảnh giấy. */
const drawBoard: Draw = (g, w, h) => {
  ellipse(g, w / 2, h - 2, 13, 3, 'rgba(0, 0, 0, 0.18)');
  rect(g, 5, 10, 4, h - 12, '#7a5230');
  rect(g, w - 9, 10, 4, h - 12, '#7a5230');
  rect(g, 1, 4, w - 2, 24, '#8a5a33');
  rect(g, 3, 6, w - 6, 20, '#c9975c');
  rect(g, 3, 15, w - 6, 1, '#b5834a');
  rect(g, 0, 2, w, 3, '#6b4423');
  rect(g, 6, 9, 9, 10, '#fff8e2');
  rect(g, 18, 8, 8, 8, '#ffe9a8');
  rect(g, 17, 18, 9, 6, '#dff2ff');
  rect(g, 7, 12, 6, 1, '#b9a98a');
  rect(g, 7, 15, 5, 1, '#b9a98a');
  ellipse(g, 10.5, 9.5, 1.3, 1.3, '#e8674f');
  ellipse(g, 22, 8.5, 1.3, 1.3, '#4f9a34');
};

/** Dấu báo có tin mới: chấm đỏ có dấu chấm than. */
const drawBoardBadge: Draw = (g, w, h) => {
  ellipse(g, w / 2, h / 2, w / 2 - 1, h / 2 - 1, '#e8674f', '#ffffff');
  rect(g, w / 2 - 1, 3, 2, 5, '#ffffff');
  rect(g, w / 2 - 1, 9, 2, 2, '#ffffff');
};

const drawStall: Draw = (g, w, h) => {
  ellipse(g, w / 2, h - 4, w / 2 - 6, 6, 'rgba(0,0,0,0.18)');
  rect(g, 8, 30, 5, h - 34, '#8a5a33');
  rect(g, w - 13, 30, 5, h - 34, '#8a5a33');
  // Quầy
  rect(g, 6, h - 36, w - 12, 30, '#c98f55');
  rect(g, 6, h - 36, w - 12, 5, '#e0ab70');
  // Túi hạt bày trên quầy
  for (const [x, c] of [[22, '#e8d9a8'], [44, '#d7e8a8'], [66, '#e8c3a8']] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(x - 8, h - 50, 16, 16, 4);
    g.fill();
    ellipse(g, x, h - 42, 3, 3, '#6aa84f');
  }
  // Mái bạt sọc
  for (let i = 0; i < 6; i++) rect(g, i * 16, 12, 16, 22, i % 2 ? '#ffffff' : '#e8674f');
  g.fillStyle = '#c94f3a';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.arc(i * 16 + 8, 34, 8, 0, Math.PI);
    g.fillStyle = i % 2 ? '#f1f1f1' : '#d5553f';
    g.fill();
  }
  rect(g, 0, 10, w, 4, '#b04633');
};

// ---------- cây trồng ----------

interface CropLook {
  leaf: string;
  fruit: string;
  shape: 'leafy' | 'root' | 'tall' | 'ground' | 'bush' | 'vine';
}

const CROP_LOOK: Record<CropId, CropLook> = {
  cai_trang: { leaf: '#b9e39a', fruit: '#f2f7e4', shape: 'leafy' },
  ca_rot: { leaf: '#58b24c', fruit: '#f08a2c', shape: 'root' },
  ngo: { leaf: '#6dbb4f', fruit: '#f6d743', shape: 'tall' },
  khoai_tay: { leaf: '#5aa845', fruit: '#b98b55', shape: 'ground' },
  ca_chua: { leaf: '#4fa646', fruit: '#e5412f', shape: 'bush' },
  dau_tay: { leaf: '#59b04c', fruit: '#e02c4a', shape: 'bush' },
  bi_ngo: { leaf: '#4f9f44', fruit: '#ef8b22', shape: 'vine' },
  dua_hau: { leaf: '#4f9f44', fruit: '#2f8f3c', shape: 'vine' },
};

function drawCrop(cropId: CropId, stage: 0 | 1 | 2 | 3): Draw {
  const look = CROP_LOOK[cropId];
  return (g, w, h) => {
    const cx = w / 2;
    const ground = h - 8;
    if (stage === 0) {
      ellipse(g, cx, ground, 7, 4, '#5e3d22');
      ellipse(g, cx - 1, ground - 2, 2.5, 2, '#e8d9a8');
      return;
    }
    if (stage === 1) {
      rect(g, cx - 1, ground - 9, 2, 9, '#4f9f44');
      leaf(g, cx, ground - 8, 9, -0.9, look.leaf);
      leaf(g, cx, ground - 8, 9, 0.9, look.leaf);
      return;
    }
    const ripe = stage === 3;
    switch (look.shape) {
      case 'leafy': {
        const r = ripe ? 12 : 9;
        for (let i = -2; i <= 2; i++) leaf(g, cx, ground, r * 1.6, i * 0.5, look.leaf);
        if (ripe) ellipse(g, cx, ground - 7, 7, 8, look.fruit, '#9bc77e');
        break;
      }
      case 'root': {
        for (let i = -2; i <= 2; i++) leaf(g, cx, ground - 2, ripe ? 20 : 15, i * 0.4, look.leaf);
        if (ripe) {
          g.fillStyle = look.fruit;
          g.beginPath();
          g.moveTo(cx - 6, ground - 4);
          g.lineTo(cx + 6, ground - 4);
          g.lineTo(cx, ground + 7);
          g.closePath();
          g.fill();
        }
        break;
      }
      case 'tall': {
        const top = ripe ? 4 : 12;
        rect(g, cx - 1.5, top, 3, ground - top, '#4f9f44');
        for (let y = ground - 6; y > top + 4; y -= 8) {
          leaf(g, cx, y, 13, -1.1, look.leaf);
          leaf(g, cx, y - 3, 13, 1.1, look.leaf);
        }
        if (ripe) {
          ellipse(g, cx + 5, ground - 17, 3.5, 7, look.fruit, '#c9a52a');
          ellipse(g, cx - 5, ground - 10, 3.5, 7, look.fruit, '#c9a52a');
        }
        break;
      }
      case 'ground': {
        for (let i = -2; i <= 2; i++) leaf(g, cx + i * 2, ground - 1, ripe ? 17 : 13, i * 0.45, look.leaf);
        if (ripe) {
          ellipse(g, cx - 6, ground + 2, 5, 3.5, look.fruit, '#8f6a3d');
          ellipse(g, cx + 5, ground + 3, 4.5, 3.2, look.fruit, '#8f6a3d');
        }
        break;
      }
      case 'bush': {
        const r = ripe ? 12 : 9;
        ellipse(g, cx, ground - r + 1, r, r, look.leaf, '#2f6b2a');
        ellipse(g, cx - 4, ground - r - 2, r / 2, r / 2.2, '#6cc25c');
        if (ripe) {
          for (const [dx, dy] of [[-6, -6], [5, -9], [1, -1], [7, 0], [-4, 3]] as const) {
            ellipse(g, cx + dx, ground - r + 1 + dy, 3, 3, look.fruit, '#8f1d1d');
          }
        }
        break;
      }
      case 'vine': {
        for (let i = -2; i <= 2; i++) leaf(g, cx + i * 4, ground, ripe ? 14 : 12, i * 0.6, look.leaf);
        if (ripe) {
          ellipse(g, cx, ground - 5, 11, 9, look.fruit, '#1f5f2a');
          if (cropId === 'dua_hau') {
            g.strokeStyle = '#1f6f2e';
            g.lineWidth = 2;
            for (const dx of [-5, 0, 5]) {
              g.beginPath();
              g.moveTo(cx + dx, ground - 13);
              g.quadraticCurveTo(cx + dx * 1.5, ground - 5, cx + dx, ground + 3);
              g.stroke();
            }
          } else {
            g.strokeStyle = '#c96d12';
            g.lineWidth = 1.5;
            for (const dx of [-5, 0, 5]) {
              g.beginPath();
              g.moveTo(cx + dx, ground - 13);
              g.lineTo(cx + dx, ground + 3);
              g.stroke();
            }
            rect(g, cx - 1.5, ground - 17, 3, 4, '#4f7f2f');
          }
        }
        break;
      }
    }
  };
}

// ---------- sự cố ----------

const INCIDENT_DRAW: Record<IncidentKind, Draw> = {
  dry: (g, w, h) => {
    ellipse(g, w / 2, h / 2, 7.5, 7.5, '#ffffff', '#3a7fd0');
    g.fillStyle = '#3a9be8';
    g.beginPath();
    g.moveTo(w / 2, 3);
    g.quadraticCurveTo(w / 2 + 6, 10, w / 2, 13);
    g.quadraticCurveTo(w / 2 - 6, 10, w / 2, 3);
    g.fill();
  },
  pest: (g, w, h) => {
    ellipse(g, w / 2, h / 2, 7.5, 7.5, '#ffffff', '#b3402e');
    ellipse(g, w / 2, h / 2 + 1, 4, 4.5, '#d8452f');
    ellipse(g, w / 2, h / 2 - 3.5, 2.5, 2, '#2b2b2b');
    rect(g, w / 2 - 0.5, h / 2 - 2, 1, 7, '#2b2b2b');
    ellipse(g, w / 2 - 2, h / 2 + 1, 0.9, 0.9, '#2b2b2b');
    ellipse(g, w / 2 + 2, h / 2 + 2, 0.9, 0.9, '#2b2b2b');
  },
  weed: (g, w, h) => {
    ellipse(g, w / 2, h / 2, 7.5, 7.5, '#ffffff', '#3f8a35');
    for (const a of [-0.7, -0.25, 0.25, 0.7]) leaf(g, w / 2, h - 3, 10, a, '#59b04c');
  },
};

// ---------- nhân vật và chó ----------

function drawPlayer(facing: Facing, step: 0 | 1 | 2): Draw {
  return (g, w, h) => {
    const cx = w / 2;
    ellipse(g, cx, h - 3, 10, 3.5, 'rgba(0,0,0,0.22)');
    // Chân: hai bước so le
    const lift = step === 1 ? [-2, 0] : step === 2 ? [0, -2] : [0, 0];
    rect(g, cx - 6, h - 14 + lift[0]!, 5, 10, '#3f4f7a');
    rect(g, cx + 1, h - 14 + lift[1]!, 5, 10, '#3f4f7a');
    rect(g, cx - 7, h - 5 + lift[0]!, 6, 3, '#5a3b22');
    rect(g, cx + 1, h - 5 + lift[1]!, 6, 3, '#5a3b22');
    // Áo
    g.fillStyle = '#e9694a';
    g.beginPath();
    g.roundRect(cx - 8, h - 28, 16, 16, 4);
    g.fill();
    rect(g, cx - 8, h - 17, 16, 3, '#c9523a');
    // Tay
    if (facing === 'left' || facing === 'right') {
      const dir = facing === 'left' ? -1 : 1;
      const swing = step === 1 ? 3 : step === 2 ? -3 : 0;
      rect(g, cx - 2 + dir * swing, h - 26, 4, 11, '#f2c9a0');
    } else {
      rect(g, cx - 11, h - 27, 4, 11, '#f2c9a0');
      rect(g, cx + 7, h - 27, 4, 11, '#f2c9a0');
    }
    // Đầu
    ellipse(g, cx, h - 34, 8, 8, '#f2c9a0', '#c99a6b');
    // Nón lá
    g.fillStyle = '#ecd58a';
    g.beginPath();
    g.moveTo(cx - 14, h - 37);
    g.lineTo(cx, h - 48);
    g.lineTo(cx + 14, h - 37);
    g.closePath();
    g.fill();
    g.strokeStyle = '#bfa24f';
    g.lineWidth = 1;
    g.stroke();
    // Mặt
    if (facing === 'down') {
      ellipse(g, cx - 3, h - 33, 1.2, 1.5, '#2b2b2b');
      ellipse(g, cx + 3, h - 33, 1.2, 1.5, '#2b2b2b');
      rect(g, cx - 2, h - 30, 4, 1, '#b3543f');
    } else if (facing === 'left' || facing === 'right') {
      const dir = facing === 'left' ? -1 : 1;
      ellipse(g, cx + dir * 4, h - 33, 1.2, 1.5, '#2b2b2b');
    } else {
      // Nhìn từ sau: tóc phủ kín đầu, vẽ lại vành nón lên trên.
      ellipse(g, cx, h - 33, 7.5, 7, '#3a2a1c');
      g.fillStyle = '#ecd58a';
      g.beginPath();
      g.moveTo(cx - 14, h - 37);
      g.lineTo(cx, h - 48);
      g.lineTo(cx + 14, h - 37);
      g.closePath();
      g.fill();
      g.stroke();
    }
  };
}

function drawDog(step: 0 | 1): Draw {
  return (g, w, h) => {
    ellipse(g, w / 2, h - 2, 11, 3, 'rgba(0,0,0,0.2)');
    const lift = step ? 2 : 0;
    rect(g, 7, h - 9 + lift, 3, 7 - lift, '#c98a4b');
    rect(g, 12, h - 9, 3, 7, '#c98a4b');
    rect(g, 19, h - 9, 3, 7, '#c98a4b');
    rect(g, 23, h - 9 + lift, 3, 7 - lift, '#c98a4b');
    g.fillStyle = '#e0a260';
    g.beginPath();
    g.roundRect(6, h - 17, 20, 10, 5);
    g.fill();
    ellipse(g, 26, h - 18, 6, 5.5, '#e0a260', '#b87a3d'); // đầu (nhìn sang phải)
    ellipse(g, 23, h - 23, 2.2, 3.5, '#b87a3d'); // tai
    ellipse(g, 28, h - 19, 1, 1.2, '#2b2b2b');
    ellipse(g, 31, h - 16.5, 1.3, 1.1, '#2b2b2b');
    // Đuôi
    g.strokeStyle = '#e0a260';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(7, h - 14);
    g.quadraticCurveTo(1, h - 18, 3 + (step ? 2 : 0), h - 22);
    g.stroke();
  };
}

// ---------- đăng ký ----------

/**
 * File hình thay cho hình vẽ bằng code: tên hình → đường dẫn trong `public/`.
 * Để trống nghĩa là mọi hình đều vẽ bằng code. Chỉ dùng cho hình một khung;
 * `player` và `dog` có nhiều khung nên cần nạp riêng nếu muốn thay.
 * Mỗi file thêm vào đây phải được ghi nguồn và giấy phép trong CREDITS.md.
 */
export const ASSET_FILES: Partial<Record<Exclude<AssetKey, 'player' | 'dog'>, string>> = {};

/** Gọi trong `preload()` của cảnh: nạp các file khai báo trong `ASSET_FILES`. */
export function preloadAssets(scene: Phaser.Scene): void {
  for (const [key, url] of Object.entries(ASSET_FILES)) scene.load.image(key, url);
}

/** Vẽ một texture bằng canvas nếu chưa có texture nào mang tên đó. Trả về texture mới tạo, nếu có. */
function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): Phaser.Textures.CanvasTexture | null {
  if (scene.textures.exists(key)) return null;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return null;
  draw(tex.getContext(), w, h);
  tex.refresh();
  return tex;
}

const FACINGS: readonly Facing[] = ['down', 'up', 'left', 'right'];

/**
 * Tạo hình vẽ bằng code cho mọi `AssetKey` chưa có texture.
 * Gọi sau khi đã nạp các file hình (nếu có): hình nào nạp rồi thì giữ nguyên.
 */
export function registerMissingAsPlaceholders(scene: Phaser.Scene): void {
  make(scene, 'tile_grass', TILE, TILE, drawGrass);
  make(scene, 'tile_path', TILE, TILE, drawPath);
  make(scene, 'tile_soil', TILE, TILE, drawSoilWild);
  make(scene, 'tile_fence', TILE, TILE, drawFence);
  make(scene, 'tile_barn', TILE, TILE, drawGrass);
  make(scene, 'tile_stall', TILE, TILE, drawGrass);
  make(scene, 'tile_board', TILE, TILE, drawGrass);
  make(scene, 'tile_sky', COLS * TILE, 3 * TILE, drawSky);
  make(scene, 'tile_tree', 64, 88, drawTree);
  make(scene, 'soil_wild', TILE, TILE, drawSoilWild);
  make(scene, 'soil_tilled', TILE, TILE, drawSoilTilled);
  make(scene, 'soil_locked', TILE, TILE, drawSoilLocked);
  make(scene, 'barn', 128, 128, drawBarn);
  make(scene, 'stall', 96, 88, drawStall);
  make(scene, 'board', TILE, 44, drawBoard);
  make(scene, 'board_badge', 14, 14, drawBoardBadge);

  for (const crop of CROPS) {
    for (const stage of [0, 1, 2, 3] as const) {
      make(scene, `crop_${crop.id}_${stage}`, TILE, 40, drawCrop(crop.id, stage));
    }
  }
  for (const kind of Object.keys(INCIDENT_DRAW) as IncidentKind[]) {
    make(scene, `incident_${kind}`, 16, 16, INCIDENT_DRAW[kind]);
  }

  // Nhân vật: một texture, mỗi hướng × mỗi bước là một khung.
  const player = make(scene, 'player', PLAYER_W * 3, PLAYER_H * FACINGS.length, (g) => {
    FACINGS.forEach((facing, row) => {
      for (const step of [0, 1, 2] as const) {
        g.save();
        g.translate(step * PLAYER_W, row * PLAYER_H);
        drawPlayer(facing, step)(g, PLAYER_W, PLAYER_H);
        g.restore();
      }
    });
  });
  if (player) {
    FACINGS.forEach((facing, row) => {
      for (const step of [0, 1, 2] as const) {
        player.add(playerFrame(facing, step), 0, step * PLAYER_W, row * PLAYER_H, PLAYER_W, PLAYER_H);
      }
    });
  }

  const dog = make(scene, 'dog', 64, 24, (g) => {
    drawDog(0)(g, 32, 24);
    g.translate(32, 0);
    drawDog(1)(g, 32, 24);
  });
  if (dog) {
    dog.add('0', 0, 0, 0, 32, 24);
    dog.add('1', 0, 32, 0, 32, 24);
  }
}
