import assert from 'node:assert/strict';
import test from 'node:test';
import { padWay } from '../src/ui/input.js';

test('each side of the touch pad is a way', () => {
  assert.equal(padWay(-0.35, 0), 'left');
  assert.equal(padWay(0.35, 0), 'right');
  assert.equal(padWay(0, -0.35), 'up');
  assert.equal(padWay(0, 0.35), 'down');
  assert.equal(padWay(0.02, 0.02), undefined);
});

test('a thumb that walks may drift, and then go on to the ladder', () => {
  assert.equal(padWay(0.3, 0.32, 'right'), 'right');
  assert.equal(padWay(0.25, -0.38, 'right'), 'up');
  // Near the border it keeps its way instead of flickering.
  assert.equal(padWay(0.32, -0.32, 'up'), 'up');
  assert.equal(padWay(0.01, 0.01, 'left'), 'left');
});
