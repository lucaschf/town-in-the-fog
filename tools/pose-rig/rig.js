/**
 * Paper-doll rig used to draw POSE GUIDES, not game sprites.
 *
 * Image generators swap the near and far legs when a pose is only described in words. Posing this rig and
 * sending the picture along with the prompt fixes that. The guide also gives every frame an exact root
 * position and scale, which tools/cut_sprites.py uses later.
 *
 * Units are the game's units. y grows down. Positive limb angles move the hand or knee forward.
 */

const ATLAS = { width: 799, height: 649 };
const RAD = Math.PI / 180;
const { acos, atan2, cos, hypot, sin } = Math;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rotate = (x, y, angle) => [x * cos(angle) + y * sin(angle), -x * sin(angle) + y * cos(angle)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];

/** Part rectangles inside atlas.png: [x0, y0, x1, y1]. */
const PARTS = {
  calmHead: [20, 25, 168, 206],
  scaredHead: [638, 246, 778, 426],
  torso: [188, 22, 326, 214],
  hips: [355, 60, 497, 180],
  shortsLeg: [0, 449, 160, 649],
  upperArm: [540, 32, 614, 204],
  forearm: [674, 34, 746, 214],
  phoneForearm: [524, 236, 612, 424],
  thigh: [46, 238, 134, 428],
  shin: [218, 244, 290, 428],
  boot: [358, 262, 492, 418],
};

/** Angle each part has inside the atlas, so a pose angle of 0 hangs straight down. */
const REST = {
  thigh: atan2(88 - 92, 400 - 272),
  shin: atan2(250 - 264, 402 - 270),
  upperArm: atan2(573 - 582, 178 - 64),
  forearm: atan2(700 - 708, 190 - 62),
  phoneForearm: atan2(585 - 556, 300 - 398),
};

const ANKLE = 97;
const THIGH = 128.1;
const SHIN = 132.7;
const UPPER_ARM = 107;

/** Where the ankle goes when the boot is placed at `x`, lifted and pitched (negative = toes down). */
function ankle([x, lift, pitch]) {
  const angle = pitch * RAD;
  // Pitching turns around the heel or around the toe, whichever touches the floor.
  const pivot = angle > 0 ? [-25, 95] : [60, 95];
  const turned = rotate(...pivot, angle);
  return [x + pivot[0] - turned[0], -ANKLE - lift + pivot[1] - turned[1]];
}

function solveLeg(hip, foot) {
  const target = ankle(foot);
  const dx = target[0] - hip[0];
  const dy = target[1] - hip[1];
  const distance = clamp(hypot(dx, dy), 60, (THIGH + SHIN) * 0.9985);
  const aim = atan2(dx, dy);
  const cosine = (a, b, c) => acos(clamp((a * a + b * b - c * c) / (2 * a * b), -1, 1));
  const thigh = aim + cosine(THIGH, distance, SHIN);
  const shin = aim - cosine(SHIN, distance, THIGH);
  const knee = add(hip, rotate(0, THIGH, thigh));
  return { hip, knee, ankle: add(knee, rotate(0, SHIN, shin)), thigh, shin, pitch: foot[2] * RAD };
}

function solve(pose) {
  const { hip, lean, head, twist, shoulderRaise } = pose;
  const waist = [0, -ANKLE - hip - 36];
  const joints = { waist, lean: lean * RAD, twist, drag: pose.face === 'scared' ? -16 : 0 };
  const side = twist * 7;
  joints.near = solveLeg([waist[0] - 8 + side, waist[1] + 36], pose.nearFoot);
  joints.far = solveLeg([waist[0] + 8 - side, waist[1] + 36], pose.farFoot);

  const arm = ([x, y], [shoulderAngle, elbowAngle]) => {
    const upper = (shoulderAngle + lean * 0.35) * RAD;
    const shoulder = [x, y - shoulderRaise];
    return {
      shoulder,
      upper,
      fore: upper + elbowAngle * RAD,
      elbow: add(shoulder, rotate(0, UPPER_ARM, upper)),
    };
  };
  joints.nearArm = arm(torsoPoint(joints, 218, 108), pose.nearArm);
  joints.farArm = arm(torsoPoint(joints, 284, 112), pose.farArm);
  joints.neck = torsoPoint(joints, 258, 66);
  joints.head = (head + lean * 0.55) * RAD;
  return joints;
}

/** The torso bends: the waist follows the hips and the chest follows the lean. */
function torsoPoint({ waist, lean, twist, drag }, x, y) {
  const height = clamp((196 - y) / 135, 0, 1.1);
  let dx = x - 256;
  dx += twist * 9 * height * (-dx / 42);
  dx += drag * smoothstep(150, 206, y) * smoothstep(262, 200, x);
  return add(waist, rotate(dx, y - 196, lean * (0.3 + 0.7 * height)));
}

/** Returns triangles for every part, back to front: {vertices: [x, y, u, v...], indices, parts}. */
function buildMesh(pose) {
  const joints = solve(pose);
  const vertices = [];
  const indices = [];
  const parts = [];

  const part = (name, columns, rows, place, brightness = 1) => {
    const [x0, y0, x1, y1] = PARTS[name];
    const first = vertices.length / 4;
    const offset = indices.length;
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column <= columns; column++) {
        const x = lerp(x0, x1, column / columns);
        const y = lerp(y0, y1, row / rows);
        vertices.push(...place(x, y), x / ATLAS.width, y / ATLAS.height);
      }
    }
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const a = first + row * (columns + 1) + column;
        const b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    parts.push({ offset, count: indices.length - offset, brightness });
  };
  const at = (origin, x, y, angle, scale = 1) => add(origin, rotate(x * scale, y * scale, angle));

  const leg = (l, brightness) => {
    part(
      'shin',
      4,
      16,
      (x, y) => at(l.knee, x - 264, y - 270, lerp(l.thigh, l.shin, smoothstep(-30, 30, y - 270)) - REST.shin),
      brightness,
    );
    part(
      'thigh',
      4,
      16,
      (x, y) => at(l.knee, x - 88, y - 400, lerp(l.thigh, l.shin, smoothstep(-30, 30, y - 400)) - REST.thigh),
      brightness,
    );
    part(
      'boot',
      4,
      5,
      (x, y) => at(l.ankle, x - 402, y - 306, lerp(l.pitch, l.shin, smoothstep(310, 268, y) * 0.6), 0.92),
      brightness,
    );
  };
  const shorts = (l, brightness) =>
    part(
      'shortsLeg',
      3,
      8,
      (x, y) =>
        at(l.hip, x - 80, y - 509, l.thigh * (y < 509 ? 0.35 : lerp(0.35, 1, smoothstep(509, 545, y)))),
      brightness,
    );
  const arm = (a, brightness, holdsPhone, wrist = 0) => {
    if (holdsPhone) {
      part(
        'phoneForearm',
        3,
        8,
        (x, y) => at(a.elbow, x - 556, y - 398, a.fore - REST.phoneForearm, 0.93),
        brightness,
      );
    } else {
      part(
        'forearm',
        4,
        14,
        (x, y) => {
          let dx = x - 708;
          let dy = y - 62;
          if (wrist && y > 150) {
            const [turnedX, turnedY] = rotate(dx, dy - 100, -wrist * smoothstep(150, 176, y));
            dx = turnedX;
            dy = 100 + turnedY;
          }
          const angle = lerp(a.upper, a.fore, smoothstep(-26, 26, y - 62)) - REST.forearm;
          return at(a.elbow, dx, dy, angle, 0.93);
        },
        brightness,
      );
    }
    part(
      'upperArm',
      4,
      14,
      (x, y) => {
        const bend = holdsPhone ? 0 : smoothstep(-26, 26, y - 178);
        return at(a.elbow, x - 573, y - 178, lerp(a.upper, a.fore, bend) - REST.upperArm, 0.93);
      },
      brightness,
    );
  };

  arm(joints.farArm, 0.6, pose.phone === 'far');
  leg(joints.far, 0.64);
  shorts(joints.far, 0.62);
  leg(joints.near, 1);
  shorts(joints.near, 1);
  part('hips', 5, 4, (x, y) =>
    at(
      [joints.waist[0] + joints.twist * 2, joints.waist[1] - 4],
      (x - 428) * (1 - 0.2 * smoothstep(95, 130, y)),
      y - 84,
      joints.lean * 0.35,
      0.92,
    ),
  );
  part('torso', 6, 12, (x, y) => torsoPoint(joints, x, y));

  const scared = pose.face === 'scared';
  const neck = scared ? [722, 402] : [105, 178];
  const blownBack = scared ? -14 : -2;
  part(scared ? 'scaredHead' : 'calmHead', 9, 10, (x, y) => {
    const dx = x - neck[0];
    const dy = y - neck[1];
    const back = smoothstep(10, -78, dx);
    const hem = smoothstep(-70, 5, dy);
    const crown = smoothstep(-60, -150, dy);
    const [px, py] = at(joints.neck, dx, dy, joints.head, 0.95);
    return [px + blownBack * (back * (0.35 + 0.75 * hem) + crown * 0.35), py];
  });
  arm(joints.nearArm, 1, pose.phone === 'near', pose.relaxWrist);
  return { vertices, indices, parts };
}

const VERTEX = `
attribute vec4 vertex;
uniform vec2 resolution, origin;
uniform float scale;
varying vec2 at;
void main() {
  at = vertex.zw;
  vec2 p = origin + vertex.xy * scale;
  gl_Position = vec4(p.x / resolution.x * 2. - 1., 1. - p.y / resolution.y * 2., 0, 1);
}`;
// The soles keep their colour on the far leg too.
const FRAGMENT = `
precision mediump float;
varying vec2 at;
uniform sampler2D atlas;
uniform float brightness;
void main() {
  vec4 c = texture2D(atlas, at);
  float cyan = step(.55, c.g) * step(.55, c.b) * step(c.r, .55);
  gl_FragColor = vec4(c.rgb * mix(brightness, 1., cyan * .6), c.a);
}`;

/** Draws a pose on a transparent canvas and returns it with the position of the root. */
export function createRigRenderer(atlas, size = 3000) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true });
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  const uniform = (name) => gl.getUniformLocation(program, name);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'vertex'));
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'vertex'), 4, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.viewport(0, 0, size, size);

  return (pose, pixelsPerUnit) => {
    const { vertices, indices, parts } = buildMesh(pose);
    const root = [size / 2, size * 0.8];
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.DYNAMIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.DYNAMIC_DRAW);
    gl.uniform2f(uniform('resolution'), size, size);
    gl.uniform2f(uniform('origin'), ...root);
    gl.uniform1f(uniform('scale'), pixelsPerUnit);
    for (const { offset, count, brightness } of parts) {
      gl.uniform1f(uniform('brightness'), brightness);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, offset * 2);
    }
    return { canvas, root };
  };
}
