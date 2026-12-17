import { clamp, smoothstep } from '../game/math.js';
import { BEAM_ORIGIN } from './generated-textures.js';
import { rgb } from './gl.js';
import { BLACK, DEPTH, REDUCED_MOTION, FROST, LANTERN } from './look.js';

const { exp, sin } = Math;

const WHITEOUT = rgb('#8fb0b8');
/** Where the windows are in each room, and how wide: fractions of its width. */
const WINDOWS = {
  'room-hall': [0.302, 0.703],
  'room-dining': [0.16],
  'room-library': [0.5],
  'room-lab': [0.302, 0.695],
};
/** Where the candles are on a rack: [x, height]. */
const FLAMES = [
  [-105, 478],
  [-55, 496],
  [0, 480],
  [50, 500],
  [100, 480],
  [-105, 318],
  [-50, 336],
  [5, 318],
  [60, 330],
  [105, 316],
  [-100, 160],
  [-45, 182],
  [10, 160],
  [60, 176],
  [105, 160],
];

/** Fog, darkness and the lights that open it. */
export class Lighting {
  /** @param {import('./renderer.js').Renderer} view */
  constructor(view) {
    this.view = view;
    /** How dark it is, from 0 to 1. Follows the level slowly. */
    this.ambient = 0.5;
  }

  drawFog() {
    const { camera, gl, scale, shapes, streetY, time, width } = this.view;
    const { mist: density = 1, mistTint: tint } = this.view.level.scenery;
    for (let i = 0; i < 9; i++) {
      const bankWidth = (2200 + i * 190) * scale;
      const bankHeight = (420 + ((i * 71) % 220)) * scale;
      const speed = (20 + i * 9) * scale;
      const parallax = 1 + ((i * 37) % 5) * 0.06;
      const loop = width + bankWidth * 2;
      const drift = i * 1139 * scale + time * speed - camera.x * parallax;
      const x = (((drift % loop) + loop) % loop) - bankWidth;
      const y = streetY - bankHeight * 0.62 + ((i * 53) % 60) * scale;
      gl.image(shapes.fog, x, y, bankWidth, bankHeight, {
        tint,
        opacity: density * (0.5 + 0.3 * sin(time * 0.3 + i)),
      });
    }
  }

  drawBeam(tip, facing, length, opacity, tint) {
    const height = length * 0.5;
    const x = facing > 0 ? tip.x : tip.x - length;
    const uv = facing > 0 ? undefined : [1, 0, 0, 1];
    this.view.gl.image(this.view.shapes.beam, x, tip.y - height * BEAM_ORIGIN, length, height, {
      opacity,
      tint,
      uv,
    });
  }

  drawLighting(dt, game) {
    const { gl, scale, shapes, time } = this.view;
    const { heroine } = game;
    const dark = game.level.isDark(heroine.x, heroine.y);
    const target = dark ? 0.94 : game.nightDepth;
    this.ambient += (target - this.ambient) * (this.cutLight ? 1 : 1 - exp(-dt * 2));
    this.cutLight = false;
    // 0 in the open street, 1 in a dark zone. Without the phone she only sees what is next to her.
    const blindness = clamp((this.ambient - 0.66) / 0.28, 0, 1);

    const tip =
      game.lightOn && game.vanish < 0.5 && !game.handsBusy && !heroine.action && heroine.mode !== 'crouch'
        ? this.view.figures.phoneTip(heroine)
        : null;
    const facing = heroine.drawFacing;
    const power = this.view.surroundings.phonePower(game);
    const candles = this.view.surroundings.burningCandles(game);
    const fires = this.view.surroundings
      .burningFires(game)
      .filter(({ x }) => this.view.isVisible(x - 1300, 2600));
    const litLamps = this.view.level.lamps.filter(
      (lamp) => lamp.power > 0.01 && this.view.isVisible(lamp.x - 1300, 3200),
    );

    const flash = this.lightning(game);
    const isIndoors = Boolean(this.view.level.scenery.isIndoors);

    gl.withDarkness(this.ambient * (1 - 0.55 * flash), () => {
      this.view.ambience.openWindows();
      gl.spot(
        shapes.light,
        this.view.screenX(heroine.x),
        this.view.screenY(heroine.y - 330),
        (900 - 420 * blindness) * scale,
        undefined,
        0.8 - 0.2 * blindness,
      );
      for (const lamp of litLamps) {
        const nearby = game.snuffers.some((s) => Math.abs(s.x - lamp.x) < 1600);
        // A flame that is short of air jumps.
        const depth = REDUCED_MOTION ? 0.08 : lamp.power < 1 ? 0.45 : nearby ? 0.3 : 0.08;
        const flicker = 1 - depth + depth * sin(time * 7 + lamp.x) * sin(time * 2.9);
        const x = this.view.screenX(lamp.x + LANTERN.x);
        gl.spot(
          shapes.light,
          x,
          this.view.screenY(-700),
          1450 * scale,
          undefined,
          0.95 * flicker * lamp.power,
        );
      }
      if (game.level.basins) this.view.flood.openLights(game);
      this.view.exit.openLight(game);
      for (const snuffer of game.snuffers) {
        const bell = this.view.figures.litBell(snuffer);
        if (bell) gl.spot(shapes.light, bell.x, bell.y, 620 * scale, undefined, 0.9 * snuffer.glow);
      }
      for (const { x, base, power: burn } of candles) {
        gl.spot(
          shapes.light,
          this.view.screenX(x),
          this.view.screenY(-330 - base),
          1150 * scale,
          undefined,
          0.95 * burn,
        );
      }
      for (const { x, power: burn } of fires)
        gl.spot(shapes.light, this.view.screenX(x), this.view.screenY(-330), 1350 * scale, undefined, burn);
      if (tip) {
        this.drawBeam(tip, facing, 2500 * scale, power);
        gl.spot(shapes.light, tip.x, tip.y, 330 * scale, undefined, 0.6 * power);
      }
    });

    gl.blendAdd();
    this.view.exit.drawGlow(game);
    for (const { x, base, power: burn } of candles) {
      gl.spot(
        shapes.halo,
        this.view.screenX(x),
        this.view.screenY(-330 - base),
        520 * scale,
        rgb('#a8742a'),
        0.5 * burn,
      );
      for (const [dx, height] of FLAMES) {
        const size = (16 + 3 * sin(time * 9 + dx)) * scale;
        gl.spot(
          shapes.halo,
          this.view.screenX(x + dx),
          this.view.screenY((base ? -base : DEPTH.prop) - height),
          size * 2,
          rgb('#ffcf70'),
          burn,
        );
      }
    }
    for (const fire of fires) this.view.scenery.drawFire(fire);
    for (const lamp of litLamps) {
      const x = this.view.screenX(lamp.x + LANTERN.x);
      gl.spot(shapes.halo, x, this.view.screenY(LANTERN.y), 720 * scale, rgb('#8f9a3a'), 0.5 * lamp.power);
      // A pool of light on the wet stones.
      gl.image(shapes.halo, x - 620 * scale, this.view.screenY(-30), 1240 * scale, 150 * scale, {
        tint: rgb('#a8b450'),
        opacity: 0.42 * lamp.power,
      });
      if (lamp.lit) this.view.ambience.drawMoths(x, this.view.screenY(LANTERN.y), lamp.x);
    }
    if (tip) {
      gl.spot(shapes.halo, tip.x, tip.y, 85 * scale, rgb('#c8fff6'), 0.7 * power);
      this.view.ambience.drawDust(tip, facing, power);
      this.drawBeam(tip, facing, 2100 * scale, 0.16 * power, rgb('#a8ffe8'));
    }
    if (game.level.cable) this.view.scenery.drawCableLights(game);
    this.view.ledges.draw(game);
    gl.blendAddBehind();
    if (this.view.level.decks) this.view.snow.drawSnowGlow();
    if (isIndoors) {
      this.drawWindowLight(flash);
      this.view.ambience.drawPortraitEyes(game);
    }
    this.view.ambience.drawWindowGlow();
    this.view.scenery.drawMarks(game);
    this.view.figures.drawWatcherEyes(game);
    gl.blendAdd();
    this.view.figures.drawSounds(game);
    if (game.level.basins) this.view.flood.drawGlow(game);
    this.view.ambience.drawFireflies();
    const lights = litLamps.map((lamp) => [
      this.view.screenX(lamp.x + LANTERN.x),
      this.view.screenY(LANTERN.y),
      950 * scale,
    ]);
    if (tip) lights.push([tip.x + facing * 260 * scale, tip.y, 420 * scale * power]);
    this.view.ambience.drawDrizzle(lights);
    this.view.scenery.drawLevers(blindness);
    this.view.figures.drawSnufferEyes(game);
    gl.blendNormal();

    if (game.prints) this.view.snow.drawPrints(game.prints);
    if (game.gust > 0) this.view.rect(0, 0, this.view.width, this.view.height, WHITEOUT, 0.26 * game.gust);
    gl.image(shapes.vignette, 0, 0, this.view.width, this.view.height, { tint: BLACK, opacity: 0.95 });
    if (game.cold > 0.35)
      gl.image(shapes.vignette, 0, 0, this.view.width, this.view.height, {
        tint: FROST,
        opacity: 0.6 * smoothstep(0.35, 1, game.cold),
      });
    if (game.threatDistance < 1100 && !game.isEnding) {
      const pulse = 0.28 * (1 - game.threatDistance / 1100) * (0.7 + 0.3 * sin(time * 9));
      this.view.rect(0, 0, this.view.width, this.view.height, [0.12, 0.016, 0.04], pulse);
    }
  }

  /** 0 most of the time, 1 at the peak of a lightning. */
  lightning(game) {
    if (REDUCED_MOTION || game.stormTime === undefined) return 0;
    const t = game.stormTime;
    return smoothstep(0, 0.08, t) * (1 - smoothstep(0.1, 0.75, t));
  }

  /** The sky outside, through the windows. */
  drawWindowLight(flash) {
    const { gl, scale, shapes } = this.view;
    for (const { art, x, width } of this.view.level.buildings) {
      for (const at of WINDOWS[art] ?? []) {
        const center = x + width * at;
        if (!this.view.isVisible(center - 900, 1800)) continue;
        const cx = this.view.screenX(center);
        gl.spot(shapes.halo, cx, this.view.screenY(-1250), 950 * scale, rgb('#4f9d96'), 0.22 + 0.5 * flash);
        gl.image(shapes.halo, cx - 520 * scale, this.view.screenY(-40), 1040 * scale, 120 * scale, {
          tint: rgb('#5fb0a6'),
          opacity: 0.22 + 0.5 * flash,
        });
      }
    }
  }
}
