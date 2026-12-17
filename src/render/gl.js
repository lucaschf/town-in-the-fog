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

/** Creatures: the same moonlight rim as the heroine, and cloth that sways towards the bottom. */
const CREATURE_FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D image;
uniform vec2 pixel;
uniform vec3 rimColor;
uniform vec3 tint;
uniform float opacity, sway, time;
vec4 sampleInside(vec2 p) {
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
  gl_FragColor = vec4(mix(c.rgb * tint, rimColor * c.a, rim * .5), c.a) * opacity;
}`;

/** Heroine: moonlight rim on the upper right edges and a glow around the cyan soles. */
const HEROINE_FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D image;
uniform vec2 pixel;
uniform vec3 rimColor;
vec4 sampleInside(vec2 p) {
  vec2 inside = step(vec2(0.), p) * step(p, vec2(1.));
  return texture2D(image, p) * inside.x * inside.y;
}
void main() {
  vec4 c = sampleInside(at);
  float covered = 0.;
  for (int i = 1; i <= 3; i++) covered += sampleInside(at + pixel * float(i) * vec2(1., -.75)).a;
  float rim = clamp(c.a - covered / 3., 0., 1.);
  vec3 color = mix(c.rgb, rimColor * c.a, rim * .85);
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
    this.heroineProgram = this.program(HEROINE_FRAGMENT, ['rect', 'uv', 'resolution', 'pixel', 'rimColor']);

    this.creatureProgram = this.program(CREATURE_FRAGMENT, [
      'rect',
      'uv',
      'resolution',
      'pixel',
      'rimColor',
      'tint',
      'opacity',
      'sway',
      'time',
    ]);

    /** Low resolution darkness map. Lights are erased from it before it covers the scene. */
    this.darkness = { texture: gl.createTexture(), buffer: gl.createFramebuffer(), width: 0, height: 0 };
  }

  program(fragment, uniforms) {
    const { gl } = this;
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const handle = gl.createProgram();
    gl.attachShader(handle, compile(gl.VERTEX_SHADER, VERTEX));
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

  sampling(minFilter, wrapX) {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapX);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  resize(width, height) {
    const { gl, darkness } = this;
    this.canvas.width = this.width = width;
    this.canvas.height = this.height = height;
    darkness.width = Math.ceil(width / 4);
    darkness.height = Math.ceil(height / 4);
    gl.bindTexture(gl.TEXTURE_2D, darkness.texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      darkness.width,
      darkness.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    this.sampling(gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, darkness.buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, darkness.texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  beginScene() {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    this.useQuads();
    this.blendNormal();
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

  heroine(texture, rect, uv, pixel, rimColor) {
    const { gl } = this;
    const { handle, at } = this.heroineProgram;
    gl.useProgram(handle);
    gl.uniform2f(at.resolution, this.width, this.height);
    gl.bindTexture(gl.TEXTURE_2D, texture.handle);
    gl.uniform4f(at.rect, ...rect);
    gl.uniform4f(at.uv, ...uv);
    gl.uniform2f(at.pixel, ...pixel);
    gl.uniform3f(at.rimColor, ...rimColor);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.useQuads();
  }

  creature(texture, rect, uv, { pixel, rimColor, time, tint = WHITE, opacity = 1, sway = 0 }) {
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
    gl.uniform1f(at.time, time % 1000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.useQuads();
  }

  /** Fills the darkness map, lets `drawLights` erase from it, and covers the scene with the result. */
  withDarkness(amount, drawLights) {
    const { gl, darkness } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, darkness.buffer);
    gl.viewport(0, 0, darkness.width, darkness.height);
    gl.clearColor(0.004 * amount, 0.043 * amount, 0.055 * amount, amount);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    drawLights();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    this.blendNormal();
    this.image({ handle: darkness.texture }, 0, 0, this.width, this.height, { uv: [0, 1, 1, 0] });
  }

  get gpuName() {
    const info = this.gl.getExtension('WEBGL_debug_renderer_info');
    return info ? this.gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown GPU';
  }
}
