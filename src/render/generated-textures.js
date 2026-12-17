/** Textures painted at startup: light shapes and fog. */

function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  return canvas;
}

const EDGE_LIGHT = [
  [0, 0.5],
  [0.1, 1],
  [0.3, 0.45],
  [1, 0],
];

const white = (alpha) => `rgba(255,255,255,${alpha})`;

function radial(radius, stops) {
  return paint(radius * 2, radius * 2, (c) => {
    const gradient = c.createRadialGradient(radius, radius, 0, radius, radius, radius);
    for (const [offset, alpha] of stops) gradient.addColorStop(offset, white(alpha));
    c.fillStyle = gradient;
    c.fillRect(0, 0, radius * 2, radius * 2);
  });
}

/** Light lying on an edge: sharp above, soft below, and gone at both ends. */
function edge() {
  return paint(256, 32, (c) => {
    const down = c.createLinearGradient(0, 0, 0, 32);
    for (const [offset, alpha] of EDGE_LIGHT) down.addColorStop(offset, white(alpha));
    c.fillStyle = down;
    c.fillRect(0, 0, 256, 32);
    const across = c.createLinearGradient(0, 0, 256, 0);
    for (const [offset, alpha] of [
      [0, 0],
      [0.06, 1],
      [0.94, 1],
      [1, 0],
    ])
      across.addColorStop(offset, white(alpha));
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = across;
    c.fillRect(0, 0, 256, 32);
  });
}

/** The same light along the top of a drawing, whatever its shape. */
export function edgeOf(image) {
  const width = Math.round(image.width / 2);
  const height = Math.round(image.height / 2);
  return paint(width, height, (c) => {
    c.drawImage(image, 0, 0, width, height);
    const { data } = c.getImageData(0, 0, width, height);
    c.clearRect(0, 0, width, height);
    const tops = Array.from({ length: width }, (_, x) => {
      let y = 0;
      while (y < height && data[(y * width + x) * 4 + 3] < 130) y++;
      return y;
    });
    const thickness = Math.max(5, width * 0.02);
    tops.forEach((top, x) => {
      // The sides are not a place to stand on.
      const slope = Math.abs((tops[x + 2] ?? height) - (tops[x - 2] ?? height));
      if (top > height * 0.8 || slope > 8) return;
      const light = c.createLinearGradient(0, top, 0, top + thickness);
      for (const [offset, alpha] of EDGE_LIGHT) light.addColorStop(offset, white(alpha));
      c.fillStyle = light;
      c.fillRect(x, top, 1, thickness);
    });
  });
}

/** Head and shoulders of somebody behind a window. */
function figure() {
  return paint(96, 160, (c) => {
    c.filter = 'blur(3px)';
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(48, 44, 17, 22, 0, 0, 7);
    c.fill();
    c.beginPath();
    c.moveTo(41, 58);
    c.lineTo(55, 58);
    c.quadraticCurveTo(60, 72, 80, 80);
    c.quadraticCurveTo(88, 90, 88, 158);
    c.lineTo(8, 158);
    c.quadraticCurveTo(8, 90, 16, 80);
    c.quadraticCurveTo(36, 72, 41, 58);
    c.fill();
  });
}

/** Thin circle that shows how far a sound goes. */
const ring = () =>
  radial(256, [
    [0, 0],
    [0.8, 0],
    [0.94, 0.5],
    [0.965, 1],
    [1, 0],
  ]);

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
    ring: ring(),
    figure: figure(),
    beam: beam(),
    fog: fog(),
    vignette: vignette(),
    verticalFade: verticalFade(),
    edge: edge(),
  };
  return Object.fromEntries(Object.entries(canvases).map(([name, canvas]) => [name, gl.texture(canvas)]));
}
