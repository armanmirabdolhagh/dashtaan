// Tests for median().
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('./extract-engine.js');

const api = loadEngine();

test('median: empty array returns null', () => {
  assert.equal(api.median([]), null);
});

test('median: single element returns that element', () => {
  assert.equal(api.median([5]), 5);
});

test('median: odd length returns middle element after sort', () => {
  assert.equal(api.median([3, 1, 2]), 2);
  assert.equal(api.median([1, 2, 3]), 2);
});

test('median: even length returns average of two middle elements', () => {
  assert.equal(api.median([1, 2, 3, 4]), 2.5);
});

test('median: does not mutate input array', () => {
  const input = [3, 1, 2];
  api.median(input);
  assert.deepEqual(input, [3, 1, 2]);
});
