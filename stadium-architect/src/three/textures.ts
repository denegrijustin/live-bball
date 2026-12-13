import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import type { FacadeMaterial } from '../engine/types';
import { FACADE_COLORS } from './colors';

const cache = new Map<string, CanvasTexture>();

function make(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  cache.set(key, t);
  return t;
}

/** Football field: 360 x 160 ft with 12 px per 5 ft; end zones in the accent colour with the team name. */
export function fieldTexture(teamName: string, accent: string): CanvasTexture {
  return make(`field:${teamName}:${accent}`, 1440, 640, (g) => {
    const W = 1440;
    const H = 640;
    const px = W / 360;
    for (let i = 0; i < 24; i++) {
      g.fillStyle = i % 2 ? '#3d8b3d' : '#44963f';
      g.fillRect((i * W) / 24, 0, W / 24 + 1, H);
    }
    g.fillStyle = accent;
    g.fillRect(0, 0, 30 * px, H);
    g.fillRect(W - 30 * px, 0, 30 * px, H);
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 3;
    g.strokeRect(2, 2, W - 4, H - 4);
    for (let yd = 0; yd <= 100; yd += 5) {
      const x = (30 + yd * 3) * px;
      g.lineWidth = yd % 10 === 0 ? 3 : 2;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.stroke();
      if (yd % 10 === 0 && yd > 0 && yd < 100) {
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.font = 'bold 44px sans-serif';
        g.textAlign = 'center';
        const n = String(yd <= 50 ? yd : 100 - yd);
        g.fillText(n, x, H * 0.2);
        g.save();
        g.translate(x, H * 0.8);
        g.rotate(Math.PI);
        g.fillText(n, 0, 0);
        g.restore();
      }
    }
    // Hash marks.
    g.lineWidth = 2;
    for (let yd = 1; yd < 100; yd++) {
      const x = (30 + yd * 3) * px;
      for (const y of [H * 0.44, H * 0.56]) {
        g.beginPath();
        g.moveTo(x, y - 6);
        g.lineTo(x, y + 6);
        g.stroke();
      }
    }
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = 'bold 64px sans-serif';
    g.textAlign = 'center';
    const name = teamName.toUpperCase();
    for (const [x, rot] of [[15 * px, -Math.PI / 2], [W - 15 * px, Math.PI / 2]] as const) {
      g.save();
      g.translate(x, H / 2);
      g.rotate(rot);
      g.fillText(name, 0, 22);
      g.restore();
    }
    // Midfield logo.
    g.beginPath();
    g.fillStyle = accent;
    g.arc(W / 2, H / 2, 46, 0, Math.PI * 2);
    g.fill();
  }, false);
}

export function facadeTexture(material: FacadeMaterial, accent: string): CanvasTexture {
  return make(`facade:${material}:${accent}`, 256, 128, (g) => {
    const base = FACADE_COLORS[material];
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 128);
    switch (material) {
      case 'brick': {
        g.fillStyle = 'rgba(0,0,0,0.15)';
        for (let y = 0; y < 128; y += 8) {
          g.fillRect(0, y, 256, 1);
          for (let x = (y / 8) % 2 ? 0 : 16; x < 256; x += 32) g.fillRect(x, y, 1, 8);
        }
        // Arched openings.
        g.fillStyle = '#3a2620';
        for (let x = 24; x < 256; x += 64) {
          g.fillRect(x, 50, 32, 78);
          g.beginPath();
          g.arc(x + 16, 50, 16, Math.PI, 0);
          g.fill();
        }
        break;
      }
      case 'glass': {
        const grd = g.createLinearGradient(0, 0, 0, 128);
        grd.addColorStop(0, '#b9d9ee');
        grd.addColorStop(1, '#4f7f9f');
        g.fillStyle = grd;
        g.fillRect(0, 0, 256, 128);
        g.fillStyle = 'rgba(255,255,255,0.65)';
        for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 2, 128);
        for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 256, 2);
        break;
      }
      case 'steel': {
        g.strokeStyle = '#6f7a84';
        g.lineWidth = 4;
        for (let x = 0; x < 256; x += 64) {
          g.beginPath();
          g.moveTo(x, 128);
          g.lineTo(x + 32, 0);
          g.lineTo(x + 64, 128);
          g.stroke();
        }
        g.fillStyle = '#5d6770';
        g.fillRect(0, 0, 256, 6);
        g.fillRect(0, 122, 256, 6);
        break;
      }
      case 'timber': {
        for (let x = 0; x < 256; x += 8) {
          g.fillStyle = x % 16 ? '#a66f3d' : '#bb8752';
          g.fillRect(x, 0, 6, 128);
        }
        break;
      }
      case 'stone': {
        g.fillStyle = 'rgba(0,0,0,0.12)';
        for (let y = 0; y < 128; y += 16) {
          g.fillRect(0, y, 256, 2);
          for (let x = (y / 16) % 2 ? 0 : 24; x < 256; x += 48) g.fillRect(x, y, 2, 16);
        }
        break;
      }
    }
    g.fillStyle = accent;
    g.fillRect(0, 0, 256, 3);
  });
}

export function parkingTexture(): CanvasTexture {
  return make('parking', 128, 128, (g) => {
    g.fillStyle = '#4d535c';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let x = 0; x < 128; x += 16) {
      g.fillRect(x, 0, 2, 44);
      g.fillRect(x, 84, 2, 44);
    }
  });
}

export function paverTexture(): CanvasTexture {
  return make('pavers', 64, 64, (g) => {
    g.fillStyle = '#cbbda3';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 64; i += 16) {
      g.fillRect(i, 0, 1, 64);
      g.fillRect(0, i, 64, 1);
    }
  });
}

export function windowTexture(): CanvasTexture {
  return make('windows', 64, 64, (g) => {
    g.fillStyle = '#d9d2c5';
    g.fillRect(0, 0, 64, 64);
    for (let y = 4; y < 64; y += 16) {
      for (let x = 4; x < 64; x += 16) {
        g.fillStyle = (x * 7 + y * 3) % 5 === 0 ? '#ffe7a3' : '#4b6378';
        g.fillRect(x, y, 9, 9);
      }
    }
  });
}

export function boardTexture(teamName: string, accent: string): CanvasTexture {
  return make(`board:${teamName}:${accent}`, 512, 160, (g) => {
    g.fillStyle = '#0b0f17';
    g.fillRect(0, 0, 512, 160);
    g.fillStyle = accent;
    g.fillRect(0, 0, 512, 10);
    g.fillRect(0, 150, 512, 10);
    g.fillStyle = '#fff';
    g.font = 'bold 40px sans-serif';
    g.textAlign = 'center';
    g.fillText(teamName.toUpperCase(), 256, 64);
    g.font = 'bold 54px monospace';
    g.fillStyle = '#ffd43b';
    g.fillText('HOME 21  ·  AWAY 17', 256, 128);
  }, false);
}
