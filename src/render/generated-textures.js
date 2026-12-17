/** Textures painted at startup: light shapes, fog and the small pick-ups. */

function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  return canvas;
}

const white = (alpha) => `rgba(255,255,255,${alpha})`;

function radial(radius, stops) {
  return paint(radius * 2, radius * 2, (c) => {
    const gradient = c.createRadialGradient(radius, radius, 0, radius, radius, radius);
    for (const [offset, alpha] of stops) gradient.addColorStop(offset, white(alpha));
    c.fillStyle = gradient;
    c.fillRect(0, 0, radius * 2, radius * 2);
  });
}

/** Height of the light source inside the beam texture, as a fraction. */
export const BEAM_ORIGIN = 230 / 512;

function beam() {
  return paint(1024, 512, (c) => {
    const y = 512 * BEAM_ORIGIN;
    for (const [spread, alpha] of [
      [0.34, 0.28],
      [0.23, 0.34],
      [0.12, 0.4],
    ]) {
      const gradient = c.createRadialGradient(0, y, 0, 0, y, 1010);
      gradient.addColorStop(0, white(alpha));
      gradient.addColorStop(0.6, white(alpha * 0.7));
      gradient.addColorStop(1, white(0));
      // A few slightly wider copies soften the edge.
      for (let i = 0; i < 6; i++) {
        const width = spread * (1 + i * 0.05);
        c.globalAlpha = 1 / 6;
        c.fillStyle = gradient;
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(1020, y - 1020 * width * 0.62);
        c.lineTo(1020, y + 1020 * width * 0.74);
        c.fill();
      }
    }
  });
}

function fog() {
  return paint(512, 160, (c) => {
    for (let i = 0; i < 14; i++) {
      const x = 90 + i * 25;
      const y = 80 + Math.sin(i * 2.1) * 22;
      const radius = 48 + ((i * 37) % 30);
      const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, '#b5dca62a');
      gradient.addColorStop(1, '#b5dca600');
      c.fillStyle = gradient;
      c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  });
}

function vignette() {
  return paint(512, 512, (c) => {
    const gradient = c.createRadialGradient(256, 276, 150, 256, 276, 370);
    gradient.addColorStop(0, white(0));
    gradient.addColorStop(1, white(1));
    c.fillStyle = gradient;
    c.fillRect(0, 0, 512, 512);
  });
}

function verticalFade() {
  return paint(4, 256, (c) => {
    const gradient = c.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, white(0));
    gradient.addColorStop(1, white(1));
    c.fillStyle = gradient;
    c.fillRect(0, 0, 4, 256);
  });
}

const INK = '#0b1a18';

/** 160 x 160 canvas with the origin in the middle. */
const icon = (angle, draw) =>
  paint(160, 160, (c) => {
    c.translate(80, 80);
    c.rotate(angle);
    c.lineWidth = 6;
    c.strokeStyle = INK;
    draw(c);
  });

const fuse = () =>
  icon(0.4, (c) => {
    c.fillStyle = '#e7f7c0';
    c.fillRect(-16, -34, 32, 68);
    c.strokeRect(-16, -34, 32, 68);
    c.fillStyle = '#b08a3c';
    for (const y of [-48, 30]) {
      c.fillRect(-20, y, 40, 20);
      c.strokeRect(-20, y, 40, 20);
    }
  });

const key = () =>
  icon(-0.5, (c) => {
    for (const [width, color] of [
      [20, INK],
      [11, '#d9b857'],
    ]) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.beginPath();
      c.arc(0, -34, 20, 0, 7);
      c.moveTo(0, -14);
      c.lineTo(0, 50);
      c.moveTo(0, 46);
      c.lineTo(20, 46);
      c.moveTo(0, 28);
      c.lineTo(16, 28);
      c.stroke();
    }
  });

const note = () =>
  icon(0.12, (c) => {
    c.fillStyle = '#e6e3c4';
    c.fillRect(-26, -34, 52, 68);
    c.strokeRect(-26, -34, 52, 68);
    c.fillStyle = '#4a5a52';
    for (let i = 0; i < 4; i++) c.fillRect(-16, -20 + i * 13, i === 3 ? 20 : 32, 4);
  });

const phone = () =>
  icon(-0.38, (c) => {
    c.lineWidth = 7;
    c.strokeStyle = '#05090a';
    c.fillStyle = '#20292b';
    c.beginPath();
    c.roundRect(-52, -13, 104, 26, 8);
    c.fill();
    c.stroke();
    c.fillStyle = '#d9fff8';
    c.fillRect(44, -6, 9, 12);
  });

const lever = (angle) =>
  paint(200, 120, (c) => {
    c.translate(100, 108);
    c.rotate(angle);
    c.fillStyle = '#b9a66a';
    c.fillRect(-6, -78, 12, 82);
    c.fillStyle = '#d8462f';
    c.beginPath();
    c.arc(0, -80, 16, 0, 7);
    c.fill();
  });

/** @param {import('./gl.js').Gl} gl */
export function createGeneratedTextures(gl) {
  const canvases = {
    pixel: paint(4, 4, (c) => {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, 4, 4);
    }),
    light: radial(128, [
      [0, 1],
      [0.5, 0.45],
      [1, 0],
    ]),
    halo: radial(128, [
      [0, 1],
      [0.25, 0.62],
      [0.6, 0.2],
      [1, 0],
    ]),
    disc: radial(64, [
      [0, 1],
      [0.85, 1],
      [1, 0],
    ]),
    beam: beam(),
    fog: fog(),
    vignette: vignette(),
    verticalFade: verticalFade(),
    fuse: fuse(),
    key: key(),
    note: note(),
    phone: phone(),
    leverOff: lever(-0.7),
    leverOn: lever(0.7),
  };
  return Object.fromEntries(Object.entries(canvases).map(([name, canvas]) => [name, gl.texture(canvas)]));
}
