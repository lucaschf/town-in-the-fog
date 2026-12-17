/** Small WebGL2 layer: textured quads with tint, opacity and three blend modes. */

const VERTEX = `
attribute vec2 corner;
uniform vec4 rect, uv;
uniform vec2 resolution;
varying vec2 at;
void main() {
  at = mix(uv.xy, uv.zw, corner);
  vec2 p = rect.xy + corner * rect.zw;
  gl_Position = vec4(p.x / resolution.x * 2. - 1., 1. - p.y / resolution.y * 2., 0, 1);
}`;

const QUAD_FRAGMENT = `
precision mediump float;
varying vec2 at;
uniform sampler2D image;
uniform vec4 tint;
uniform vec4 haze;
uniform float blur;
void main() {
  vec4 c = texture2D(image, at, blur);
  c.rgb = mix(c.rgb * tint.rgb, haze.rgb * c.a, haze.a);
  gl_FragColor = c * tint.a;
}`;

/**
 * Puts a drawing in the air of the place: the colour of the night on it, darker towards the ground, light
 * that comes back from the ground, the nearest lamp or fire on one side, and the mist around its foot.
 * `lamp` is the direction of that light in texture space, and how strong it is.
 */
const AIR = `
uniform vec3 ambient, bounce, lampColor;
uniform vec4 mist;
uniform vec3 lamp;
vec3 inTheAir(vec3 color, float alpha, vec2 p, float lampEdge) {
  float low = smoothstep(.35, 1., p.y);
  color *= ambient * (1. - .42 * low * low);
  float grey = dot(color, vec3(.3, .59, .11));
  color += bounce * (grey + .05 * alpha) * low;
  float side = clamp(.5 + (p.x - .5) * lamp.x * 1.3 + (p.y - .5) * lamp.y * .6, 0., 1.);
  color += lampColor * lamp.z * (color * 1.1 * side + lampEdge * .5 * alpha);
  return mix(color, mist.rgb * alpha, mist.a * low * low);
}`;

/**
 * The shadow of a drawing. On the ground it lies towards the viewer, so the quad leans by skew, and the
 * shadow fades with the distance. On a wall it is only a soft copy.
 */
const SHADOW_VERTEX = `
attribute vec2 corner;
uniform vec4 rect, uv;
uniform vec2 resolution;
uniform float skew;
varying vec2 at;
varying float far;
void main() {
  at = mix(uv.xy, uv.zw, corner);
  far = corner.y;
  vec2 p = rect.xy + corner * rect.zw;
  p.x += skew * corner.y;
  gl_Position = vec4(p.x / resolution.x * 2. - 1., 1. - p.y / resolution.y * 2., 0, 1);
}`;

const SHADOW_FRAGMENT = `
precision mediump float;
varying vec2 at;
varying float far;
uniform sampler2D image;
uniform vec3 color;
uniform float opacity, fade, blur;
void main() {
  vec2 inside = step(vec2(0.), at) * step(at, vec2(1.));
  float a = texture2D(image, at, blur + 1.5 * far * fade).a * inside.x * inside.y;
  a *= opacity * (1. - fade * far);
  gl_FragColor = vec4(color * a, a);
}`;

/** Creatures and things: the same moonlight rim as the heroine, cloth that sways, plants that bend. */
const CREATURE_FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D image;
uniform vec2 pixel;
uniform vec3 rimColor;
uniform vec3 tint;
uniform float opacity, sway, lean, rimAmount, time;
${AIR}
vec4 sampleInside(vec2 p) {
  // Plants bend from the foot, and what hangs swings from the top.
  float bend = lean > 0. ? 1. - p.y : p.y;
  p.x += lean * bend * bend * (sin(time * 1.3) + .35 * sin(time * 3.1 + p.y * 3.));
  float down = clamp((p.y - .3) / .7, 0., 1.);
  p.x += sway * down * down * (sin(p.y * 11. - time * 2.6) + .5 * sin(p.y * 23. - time * 4.1 + p.x * 7.));
  vec2 inside = step(vec2(0.), p) * step(p, vec2(1.));
  return texture2D(image, p) * inside.x * inside.y;
}
void main() {
  vec4 c = sampleInside(at);
  float covered = 0.;
  for (int i = 1; i <= 3; i++) covered += sampleInside(at + pixel * float(i) * vec2(1., -.75)).a;
  float rim = clamp(c.a - covered / 3., 0., 1.);
  float lampEdge = 0.;
  if (lamp.z > .01) {
    for (int i = 1; i <= 3; i++) lampEdge += sampleInside(at + abs(pixel) * float(i) * 1.6 * lamp.xy).a;
    lampEdge = clamp(1. - lampEdge / 3. / max(c.a, .01), 0., 1.);
  }
  vec3 color = inTheAir(c.rgb * tint, c.a, at, lampEdge);
  gl_FragColor = vec4(mix(color, rimColor * c.a, rim * rimAmount), c.a) * opacity;
}`;

/** Heroine: moonlight rim on the upper right edges and a glow around the cyan soles. */
const HEROINE_FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D image;
uniform vec2 pixel;
uniform vec3 rimColor;
${AIR}
vec4 sampleInside(vec2 p) {
  vec2 inside = step(vec2(0.), p) * step(p, vec2(1.));
  return texture2D(image, p) * inside.x * inside.y;
}
void main() {
  vec4 c = sampleInside(at);
  float covered = 0.;
  for (int i = 1; i <= 3; i++) covered += sampleInside(at + pixel * float(i) * vec2(1., -.75)).a;
  float rim = clamp(c.a - covered / 3., 0., 1.);
  float lampEdge = 0.;
  if (lamp.z > .01) {
    for (int i = 1; i <= 3; i++) lampEdge += sampleInside(at + abs(pixel) * float(i) * 1.6 * lamp.xy).a;
    lampEdge = clamp(1. - lampEdge / 3. / max(c.a, .01), 0., 1.);
  }
  // The cyan of her soles is the one colour the place does not touch.
  float isSole = smoothstep(.35, .6, c.b) * smoothstep(.15, .4, min(c.b, c.g) - c.r);
  vec3 air = mix(inTheAir(c.rgb, c.a, at, lampEdge), c.rgb, isSole);
  vec3 color = mix(air, rimColor * c.a, rim * .7);
  float glow = 0.;
  for (int i = 0; i < 10; i++) {
    float angle = float(i) * .6283;
    for (int j = 1; j <= 3; j++) {
      vec4 s = sampleInside(at + pixel * float(j) * 4. * vec2(cos(angle), sin(angle)));
      glow += step(.6, s.b) * step(.55, s.g) * step(s.r, .5) * (1.1 - float(j) * .28);
    }
  }
  gl_FragColor = vec4(color + vec3(.1, .75, .85) * glow / 21. * .8, c.a);
}`;

/** First half of the glow: keeps only what is bright, at a quarter of the size. */
const BRIGHT_FRAGMENT = `
precision mediump float;
varying vec2 at;
uniform sampler2D image;
uniform vec2 pixel;
void main() {
  vec3 c = vec3(0.);
  for (int x = 0; x < 2; x++)
    for (int y = 0; y < 2; y++) c += texture2D(image, at + pixel * (vec2(float(x), float(y)) * 2. - 1.)).rgb;
  c *= .25;
  float light = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(.42, .95, light), 1.);
}`;

const BLUR_FRAGMENT = `
precision mediump float;
varying vec2 at;
uniform sampler2D image;
uniform vec2 pixel;
void main() {
  vec3 c = texture2D(image, at).rgb * .204;
  c += (texture2D(image, at + pixel * 1.41).rgb + texture2D(image, at - pixel * 1.41).rgb) * .304;
  c += (texture2D(image, at + pixel * 3.29).rgb + texture2D(image, at - pixel * 3.29).rgb) * .094;
  gl_FragColor = vec4(c, 1.);
}`;

/** The whole picture at once: wet reflections, glow, the colour of the place and film grain. */
const FINISH_FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D image, glow;
uniform vec2 resolution;
uniform vec4 water[4];
uniform vec2 ground;
uniform float wetness, time, grain, unit, fringe, gamma;
uniform vec3 shade, light;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec3 mirrored(vec2 p, float line, float squeeze, float ripple) {
  float depth = p.y - line;
  float wave = sin(p.y / unit * .11 + time * 1.7) + .6 * sin(p.y / unit * .31 - time * 2.3 + p.x / unit * .01);
  vec2 q = vec2(p.x + wave * ripple * unit * (.4 + depth / unit * .02), line - depth * squeeze);
  return texture2D(image, vec2(q.x, resolution.y - q.y) / resolution).rgb;
}
void main() {
  vec2 p = vec2(at.x, 1. - at.y) * resolution;
  vec2 off = (at - .5) * fringe;
  vec3 c = texture2D(image, at).rgb;
  if (fringe > 0.) c = vec3(texture2D(image, at + off).r, c.g, texture2D(image, at - off).b);
  bool isWater = false;
  for (int i = 0; i < 4; i++) {
    vec4 w = water[i];
    // In a flooded room the surface is above the floor.
    if (p.x > w.x && p.x < w.y && p.y > min(ground.x, w.z)) {
      isWater = true;
      if (p.y > w.z) {
        float fade = exp(-(p.y - w.z) / (unit * 210.));
        c = c * (1. - .25 * fade) + mirrored(p, w.z, 1.6, 7.) * .62 * fade;
      }
    }
  }
  if (!isWater && wetness > 0. && p.y > ground.x && p.y < ground.x + ground.y) {
    float t = (p.y - ground.x) / ground.y;
    // Puddles: some stretches shine more than others.
    float puddle = .45 + .55 * smoothstep(-.2, .6, sin(water[0].w * .0021 + p.x / unit * .0021) * sin(p.x / unit * .0057 + water[0].w * .0057));
    c += mirrored(p, ground.x, 3.4, 3.) * wetness * puddle * (1. - t) * (1. - t);
  }
  c += texture2D(glow, at).rgb * .85;
  float l = dot(c, vec3(.3, .59, .11));
  c *= mix(shade, light, smoothstep(0., .55, l));
  c *= 1.14;
  c = mix(c, c * c * (3. - 2. * c), .18);
  c += (hash(floor(p / max(1., unit * 2.2)) + fract(time * 12.) * 91.) - .5) * grain * (1. - .6 * l);
  gl_FragColor = vec4(pow(max(c, 0.), vec3(gamma)), 1.);
}`;

const FULL = [0, 0, 1, 1];
const WHITE = [1, 1, 1];

/** '#rrggbb' to [r, g, b] in 0..1. */
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export class Gl {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.canvas = canvas;

    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    this.quadProgram = this.program(QUAD_FRAGMENT, ['rect', 'uv', 'resolution', 'tint', 'haze', 'blur']);
    const air = ['ambient', 'bounce', 'lampColor', 'mist', 'lamp'];
    this.heroineProgram = this.program(HEROINE_FRAGMENT, [
      ...['rect', 'uv', 'resolution', 'pixel', 'rimColor'],
      ...air,
    ]);
    this.shadowProgram = this.program(
      SHADOW_FRAGMENT,
      ['rect', 'uv', 'resolution', 'skew', 'color', 'opacity', 'fade', 'blur'],
      SHADOW_VERTEX,
    );

    this.creatureProgram = this.program(CREATURE_FRAGMENT, [
      'rect',
      'uv',
      'resolution',
      'pixel',
      'rimColor',
      'tint',
      'opacity',
      'sway',
      'lean',
      'rimAmount',
      'time',
      ...air,
    ]);

    this.brightProgram = this.program(BRIGHT_FRAGMENT, ['rect', 'uv', 'resolution', 'pixel']);
    this.blurProgram = this.program(BLUR_FRAGMENT, ['rect', 'uv', 'resolution', 'pixel']);
    this.finishProgram = this.program(FINISH_FRAGMENT, [
      ...['rect', 'uv', 'resolution', 'image', 'glow', 'water', 'ground', 'wetness', 'time'],
      ...['grain', 'unit', 'fringe', 'gamma', 'shade', 'light'],
    ]);

    /** The frame before the finishing pass, and two small buffers for the glow. */
    this.scene = this.target();
    this.glow = [this.target(), this.target()];
    /** Low resolution darkness map. Lights are erased from it before it covers the scene. */
    this.darkness = this.target();
  }

  target() {
    return {
      texture: this.gl.createTexture(),
      buffer: this.gl.createFramebuffer(),
      width: 0,
      height: 0,
    };
  }

  resizeTarget(target, width, height) {
    const { gl } = this;
    target.width = Math.max(1, Math.ceil(width));
    target.height = Math.max(1, Math.ceil(height));
    gl.bindTexture(gl.TEXTURE_2D, target.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, target.width, target.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.sampling(gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  program(fragment, uniforms, vertex = VERTEX) {
    const { gl } = this;
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const handle = gl.createProgram();
    gl.attachShader(handle, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(handle, compile(gl.FRAGMENT_SHADER, fragment));
    gl.bindAttribLocation(handle, 0, 'corner');
    gl.linkProgram(handle);
    return {
      handle,
      at: Object.fromEntries(uniforms.map((name) => [name, gl.getUniformLocation(handle, name)])),
    };
  }

  /** @param {TexImageSource} image */
  texture(image, { mipmaps = true, repeatX = false } = {}) {
    const { gl } = this;
    const handle = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, handle);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
    this.sampling(mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, repeatX ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return { handle, width: image.width, height: image.height };
  }

  free({ handle }) {
    this.gl.deleteTexture(handle);
  }

  sampling(minFilter, wrapX) {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapX);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  resize(width, height) {
    this.canvas.width = this.width = width;
    this.canvas.height = this.height = height;
    this.resizeTarget(this.scene, width, height);
    this.resizeTarget(this.darkness, width / 4, height / 4);
    for (const target of this.glow) this.resizeTarget(target, width / 4, height / 4);
  }

  beginScene() {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.buffer);
    gl.viewport(0, 0, this.width, this.height);
    gl.colorMask(true, true, true, true);
    this.useQuads();
    this.blendNormal();
  }

  /** Draws a whole buffer with a program, into another buffer or the screen. */
  pass({ handle, at }, source, target, setUniforms) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.buffer : null);
    gl.viewport(0, 0, target ? target.width : this.width, target ? target.height : this.height);
    gl.useProgram(handle);
    gl.uniform2f(at.resolution, 1, 1);
    gl.uniform4f(at.rect, 0, 0, 1, 1);
    gl.uniform4f(at.uv, 0, 1, 1, 0);
    gl.bindTexture(gl.TEXTURE_2D, source.texture);
    setUniforms(at);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /**
   * Turns the scene into the final picture.
   * @param {{water:number[][], ground:number[], wetness:number, time:number, grain:number, unit:number,
   *   fringe:number, gamma:number, shade:number[], light:number[], origin:number}} look measures in pixels. `water` has
   *   [left, right, surface] of each stretch on screen, `ground` the street and the depth of its shine, and
   *   `origin` the world position of the left edge, in units
   */
  finishScene(look) {
    const { gl, glow, scene } = this;
    gl.disable(gl.BLEND);
    gl.colorMask(true, true, true, true);
    this.pass(this.brightProgram, scene, glow[0], (at) =>
      gl.uniform2f(at.pixel, 1 / scene.width, 1 / scene.height),
    );
    for (const spread of [1, 2.2]) {
      this.pass(this.blurProgram, glow[0], glow[1], (at) =>
        gl.uniform2f(at.pixel, spread / glow[0].width, 0),
      );
      this.pass(this.blurProgram, glow[1], glow[0], (at) =>
        gl.uniform2f(at.pixel, 0, spread / glow[0].height),
      );
    }
    const water = new Float32Array(16);
    for (let i = 0; i < 4; i++) water.set([...(look.water[i] ?? [0, -1, 0]), look.origin], i * 4);
    this.pass(this.finishProgram, scene, null, (at) => {
      gl.uniform2f(at.resolution, this.width, this.height);
      gl.uniform4f(at.rect, 0, 0, this.width, this.height);
      gl.uniform1i(at.image, 0);
      gl.uniform1i(at.glow, 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, glow[0].texture);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform4fv(at.water, water);
      gl.uniform2f(at.ground, ...look.ground);
      for (const name of ['wetness', 'time', 'grain', 'unit', 'fringe', 'gamma'])
        gl.uniform1f(at[name], look[name]);
      gl.uniform3f(at.shade, ...look.shade);
      gl.uniform3f(at.light, ...look.light);
    });
    gl.enable(gl.BLEND);
  }

  useQuads() {
    this.gl.useProgram(this.quadProgram.handle);
    this.gl.uniform2f(this.quadProgram.at.resolution, this.width, this.height);
  }

  blendNormal() {
    this.gl.blendFunc(this.gl.ONE, this.gl.ONE_MINUS_SRC_ALPHA);
  }

  blendAdd() {
    this.gl.blendFunc(this.gl.ONE, this.gl.ONE);
  }

  /** Like `blendAdd`, for light that comes from the wall: whatever stands in front of the wall covers it. */
  blendAddBehind() {
    this.gl.blendFunc(this.gl.ONE_MINUS_DST_ALPHA, this.gl.ONE);
  }

  /**
   * The alpha of the scene remembers what stands in front of the walls. Call `startFront` once the walls are
   * drawn, and `endFront` before the fog and the light.
   */
  startFront() {
    const { gl } = this;
    gl.colorMask(false, false, false, true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(true, true, true, true);
  }

  endFront() {
    this.gl.colorMask(true, true, true, false);
  }

  /**
   * Opens a rectangle of the darkness, except where something stands in front of the wall. Use it first
   * inside `withDarkness`, because it also closes what other lights have opened there.
   */
  openBehind(pixel, x, y, width, height, opacity) {
    const { gl, scene } = this;
    this.image(pixel, x, y, width, height, { opacity });
    const [r, g, b, a] = this.darknessColor;
    gl.blendEquation(gl.MAX);
    const uv = [
      x / this.width,
      1 - y / this.height,
      (x + width) / this.width,
      1 - (y + height) / this.height,
    ];
    // Full haze turns the picture into one colour and keeps only its alpha.
    this.image({ handle: scene.texture }, x, y, width, height, {
      uv,
      haze: [r / a, g / a, b / a],
      hazeAmount: 1,
      opacity: a,
    });
    gl.blendEquation(gl.FUNC_ADD);
  }

  /** Draws a texture into a pixel rectangle. Swap u0 and u1 to mirror it. */
  image(
    texture,
    x,
    y,
    width,
    height,
    { opacity = 1, tint = WHITE, uv = FULL, haze = WHITE, hazeAmount = 0, blur = 0 } = {},
  ) {
    const { gl } = this;
    const { at } = this.quadProgram;
    gl.bindTexture(gl.TEXTURE_2D, texture.handle);
    gl.uniform4f(at.rect, x, y, width, height);
    gl.uniform4f(at.uv, uv[0], uv[1], uv[2], uv[3]);
    gl.uniform4f(at.tint, tint[0], tint[1], tint[2], opacity);
    gl.uniform4f(at.haze, haze[0], haze[1], haze[2], hazeAmount);
    gl.uniform1f(at.blur, blur);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Draws a texture centered on a point. */
  spot(texture, x, y, radius, tint = WHITE, opacity = 1) {
    this.image(texture, x - radius, y - radius, radius * 2, radius * 2, { tint, opacity });
  }

  /** @param {{ambient:number[], bounce:number[], mist:number[], lamp:number[], lampColor:number[]}} air */
  setAir(at, { ambient, bounce, mist, lamp, lampColor }) {
    const { gl } = this;
    gl.uniform3f(at.ambient, ...ambient);
    gl.uniform3f(at.bounce, ...bounce);
    gl.uniform4f(at.mist, ...mist);
    gl.uniform3f(at.lamp, ...lamp);
    gl.uniform3f(at.lampColor, ...lampColor);
  }

  /** `skew` is how far the end of the shadow moves sideways, in pixels. */
  shadow(texture, rect, uv, { color, opacity, skew = 0, fade = 0, blur = 0 }) {
    const { gl } = this;
    const { handle, at } = this.shadowProgram;
    gl.useProgram(handle);
    gl.uniform2f(at.resolution, this.width, this.height);
    gl.bindTexture(gl.TEXTURE_2D, texture.handle);
    gl.uniform4f(at.rect, ...rect);
    gl.uniform4f(at.uv, ...uv);
    gl.uniform3f(at.color, ...color);
    gl.uniform1f(at.opacity, opacity);
    gl.uniform1f(at.skew, skew);
    gl.uniform1f(at.fade, fade);
    gl.uniform1f(at.blur, blur);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.useQuads();
  }

  /** Only draws inside a rectangle of pixels until `unclip`. */
  clip(x, y, width, height) {
    const { gl } = this;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(
      Math.round(x),
      Math.round(this.height - y - height),
      Math.max(0, Math.round(width)),
      Math.max(0, Math.round(height)),
    );
  }

  unclip() {
    this.gl.disable(this.gl.SCISSOR_TEST);
  }

  heroine(texture, rect, uv, pixel, rimColor, air) {
    const { gl } = this;
    const { handle, at } = this.heroineProgram;
    gl.useProgram(handle);
    gl.uniform2f(at.resolution, this.width, this.height);
    gl.bindTexture(gl.TEXTURE_2D, texture.handle);
    gl.uniform4f(at.rect, ...rect);
    gl.uniform4f(at.uv, ...uv);
    gl.uniform2f(at.pixel, ...pixel);
    gl.uniform3f(at.rimColor, ...rimColor);
    this.setAir(at, air);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.useQuads();
  }

  creature(
    texture,
    rect,
    uv,
    { pixel, rimColor, time, air, tint = WHITE, opacity = 1, sway = 0, lean = 0, rimAmount = 0.5 },
  ) {
    const { gl } = this;
    const { handle, at } = this.creatureProgram;
    gl.useProgram(handle);
    gl.uniform2f(at.resolution, this.width, this.height);
    gl.bindTexture(gl.TEXTURE_2D, texture.handle);
    gl.uniform4f(at.rect, ...rect);
    gl.uniform4f(at.uv, ...uv);
    gl.uniform2f(at.pixel, ...pixel);
    gl.uniform3f(at.rimColor, ...rimColor);
    gl.uniform3f(at.tint, ...tint);
    gl.uniform1f(at.opacity, opacity);
    gl.uniform1f(at.sway, sway);
    gl.uniform1f(at.lean, lean);
    gl.uniform1f(at.rimAmount, rimAmount);
    gl.uniform1f(at.time, time % 1000);
    this.setAir(at, air);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.useQuads();
  }

  /** Fills the darkness map, lets `drawLights` erase from it, and covers the scene with the result. */
  withDarkness(amount, drawLights) {
    const { gl, darkness } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, darkness.buffer);
    gl.viewport(0, 0, darkness.width, darkness.height);
    this.darknessColor = [0.004 * amount, 0.043 * amount, 0.055 * amount, amount];
    gl.colorMask(true, true, true, true);
    gl.clearColor(...this.darknessColor);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    drawLights();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.buffer);
    this.endFront();
    gl.viewport(0, 0, this.width, this.height);
    this.blendNormal();
    this.image({ handle: darkness.texture }, 0, 0, this.width, this.height, { uv: [0, 1, 1, 0] });
  }

  get gpuName() {
    const info = this.gl.getExtension('WEBGL_debug_renderer_info');
    return info ? this.gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown GPU';
  }
}
