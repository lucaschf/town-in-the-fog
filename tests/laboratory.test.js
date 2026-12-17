import assert from 'node:assert/strict';
import { test } from 'node:test';
import strings from '../src/strings/pt-BR.js';
import {
  BREAKER_X,
  CHASE,
  CORRIDOR,
  DESK_X,
  PUMPS,
  RACK,
  SILL,
  TANK_FULL,
  TANK_LEFT,
  TANK_VALVE_X,
  level,
  WARD,
} from '../src/game/laboratory/map.js';
import {
  CABLE_LIVE,
  CABLE_PERIOD,
  CABLE_WARNING,
  Laboratory,
  Stage,
} from '../src/game/laboratory/laboratory.js';
import { playLaboratory } from './play-laboratory.js';

const DT = 1 / 120;

function advance(game, seconds, input = {}) {
  for (let t = 0; t < seconds; t += DT) game.step(DT, { dir: 0, ...input });
}

function at(stage, x, y = 0, flags = {}) {
  const game = new Laboratory();
  game.start({ checkpoint: { stage, x, y }, flags });
  return game;
}

/** She stands in the water of the corridor at `x`, with him at `offset` from her. */
function corridor(x, offset, dir = 1) {
  const game = at(Stage.CORRIDOR, x);
  const [attendant] = game.attendants;
  Object.assign(attendant, { x: x + offset, dir });
  return { game, attendant, heroine: game.heroine };
}

const WATER = CORRIDOR + 3200;

test('level 5 can be finished from start to end', () => {
  const { game, time } = playLaboratory();
  assert.equal(game.faints, 0);
  assert.equal(game.ending, 'dawn');
  assert.ok(time > 240);
});

test('she can take the coat instead, and go back to the choice', () => {
  const { game } = playLaboratory({ ending: 'coat' });
  assert.equal(game.ending, 'coat');
  assert.ok(game.keepsCheckpoint);
  const again = new Laboratory();
  again.start(structuredClone(game.save()));
  assert.equal(again.ending, null);
  assert.equal(again.checkpoint.stage, Stage.CONTROL);
});

test('every objective, prompt, note and message of level 5 has a text', () => {
  for (const ending of ['dawn', 'coat']) {
    const { log } = playLaboratory({ ending });
    for (const { name, data } of log) {
      if (name === 'message') assert.ok(strings.messages[data], data);
      if (name === 'hint') assert.ok(strings.hints[data], data);
    }
  }
  for (let stage = 0; stage <= Stage.CHASE; stage++) {
    const game = at(stage, 0);
    assert.ok(strings.objectives[game.objective], game.objective);
    for (const flags of [{}, { hasBadge: true }]) {
      game.flags = flags;
      game.addInteractions((x, y, radius, label) => assert.ok(strings.prompts[label], label));
    }
  }
  for (const note of ['shift', 'cards', 'memo', 'log']) assert.ok(strings.notes[note], note);
  assert.ok(strings.endings.laboratory);
  assert.ok(strings.endings.laboratoryCoat);
});

test('he hunts her when she runs in the water', () => {
  const { game, attendant } = corridor(WATER, -600, -1);
  advance(game, 1.7, { dir: 1, run: true });
  assert.equal(attendant.state, 'hunt');
});

test('he does not feel slow steps from far away', () => {
  const { game, attendant } = corridor(WATER, 1500, 1);
  advance(game, 2, { dir: -1 });
  assert.equal(attendant.state, 'patrol');
});

test('he does not feel her while she stands still, but he can walk into her', () => {
  const { game, attendant, heroine } = corridor(WATER, -700, 1);
  advance(game, 1);
  assert.equal(attendant.state, 'patrol');
  assert.ok(!heroine.isFainted);
  advance(game, 1.2);
  assert.ok(heroine.isFainted);
});

test('out of the water he cannot reach her', () => {
  const desk = level.solids.find(
    (s) => s.x0 > CORRIDOR + 1800 && s.x1 < CORRIDOR + 6000 && s.top > 125 && s.top < 400,
  );
  const x = (desk.x0 + desk.x1) / 2;
  const game = at(Stage.CORRIDOR, x, -desk.top);
  const [attendant] = game.attendants;
  Object.assign(attendant, { x: x - 600, from: x - 2000, to: x + 2000, dir: 1 });
  advance(game, 5);
  assert.ok(attendant.x > x + 300);
  assert.equal(game.faints, 0);
  assert.ok(!game.heroine.isFainted);
});

test('a flask in the water calls him', () => {
  const flask = level.flasks[0];
  const game = at(Stage.CORRIDOR, flask.x, -flask.height);
  const [attendant] = game.attendants;
  attendant.x = flask.x + 4000;
  game.throwFlask(0);
  advance(game, 2);
  assert.ok(attendant.isAggressive);
  assert.ok(Math.abs(attendant.targetX - (flask.x + 2500)) < 200);
});

test('a loose cable sparks before it goes live, and the current stops both of them', () => {
  const cable = level.cables[0];
  const middle = (cable.from + cable.to) / 2;
  const game = at(Stage.WARD, middle);
  const [attendant] = game.attendants;
  attendant.x = middle + 150;
  game.canCross = () => false;
  game.clock = CABLE_PERIOD - cable.phase - CABLE_LIVE - CABLE_WARNING + 0.1;
  // Both hold still through the warning.
  Object.assign(attendant, { from: -Infinity, to: Infinity, dir: 1, state: 'stunned', stateTime: 5.5 });
  assert.ok(game.cablePhase(cable) >= 0);
  advance(game, CABLE_WARNING - 0.2);
  assert.ok(!game.heroine.isFainted);
  advance(game, 0.3);
  assert.ok(game.heroine.isFainted);
});

test('the cabinet paralyses him, and she is dry on the sill', () => {
  const box = level.switches[0];
  const game = at(Stage.PUMPS, box.x, -SILL);
  const [attendant] = game.attendants;
  Object.assign(attendant, { x: box.from + 200, state: 'search', stateTime: 0 });
  game.pullSwitch(0);
  advance(game, 1);
  assert.ok(attendant.isStunned);
  assert.ok(!game.heroine.isFainted);
});

test('one wheel empties the corridor, and the pumps need all three', () => {
  const corridorGame = at(Stage.CORRIDOR, CORRIDOR + 7600, 0, { valve0: true });
  assert.equal(corridorGame.wantedDepth(level.valves[0].basin), 0);
  const pumps = level.valves[1].basin;
  assert.ok(at(Stage.PUMPS, PUMPS, 0, { valve1: true, valve2: true }).wantedDepth(pumps) > 0);
  assert.equal(at(Stage.PUMPS, PUMPS, 0, { valve1: true, valve2: true, valve3: true }).wantedDepth(pumps), 0);
});

test('the water of the tank carries the rafts up to the racks', () => {
  const game = at(Stage.TANK, TANK_VALVE_X, -RACK, { valve4: true });
  for (const basin of level.basins) if (basin.isTank) basin.depth = basin.start;
  advance(game, 8);
  assert.equal(level.depthAt(TANK_LEFT + 500), TANK_FULL);
});

test('in the control room there is nothing to fear, and the flood only comes after the power is cut', () => {
  const game = at(Stage.CONTROL, DESK_X);
  advance(game, 5);
  assert.equal(game.attendants.length, 0);
  assert.equal(game.floodX, null);
  assert.ok(!game.heroine.isFainted);
  game.heroine.reset(BREAKER_X, 0);
  game.cutPower();
  advance(game, 3);
  assert.ok(!game.heroine.isFainted);
});

test('the flood catches her if she stops', () => {
  const game = at(Stage.CHASE, CHASE + 400, 0, { powerCut: true, door4: true });
  advance(game, 6);
  assert.equal(game.faints, 1);
});

test('there is always a place out of the water nearby', () => {
  const dry = [
    ...level.hidingSpots.map(({ x }) => x),
    ...level.solids.filter((s) => s.top > 100 && s.top < 400).map((s) => (s.x0 + s.x1) / 2),
  ];
  for (const { from, to, isTank } of level.basins) {
    if (isTank) continue;
    for (let x = from; x < to; x += 100)
      assert.ok(
        dry.some((spot) => Math.abs(spot - x) < 1600),
        `nothing near ${x}`,
      );
  }
});

test('a cable never holds him for good', () => {
  const game = new Laboratory();
  game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage: Stage.WARD, x: WARD + 100, y: 0 } });
  const [attendant] = game.attendants;
  const cable = level.cables[1];
  attendant.x = (cable.from + cable.to) / 2;
  attendant.shock(game);
  for (let t = 0; t < 25; t += DT) game.step(DT, { dir: 0 });
  assert.ok(!attendant.isStunned);
  assert.ok(Math.abs(attendant.x - cable.x) > 300);
});

test('a flask can be thrown from inside the locker of the corridor', () => {
  const game = new Laboratory();
  const x = CORRIDOR + 3900;
  game.start({ time: 0, faints: 0, flags: {}, checkpoint: { stage: Stage.CORRIDOR, x, y: 0 } });
  for (let t = 0; t < 1.5; t += DT) game.step(DT, { dir: 0, down: true });
  assert.ok(game.heroine.hidingSpot);
  assert.equal(game.prompt?.label, 'throwFlask');
  game.step(DT, { dir: 0, down: true, use: true });
  assert.equal(game.thrown.length, 1);
});
