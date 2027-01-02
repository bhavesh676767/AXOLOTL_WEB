import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSkill, skillTagStyle, validateSkills } from '../src/lib/skills.js';

test('skill tags require five distinct, readable labels', () => {
  assert.equal(cleanSkill('  Game   Design  '), 'Game Design');
  assert.deepEqual(validateSkills(['Game Design', 'Pixel Art', 'Music', 'React', 'Writing']),
    ['Game Design', 'Pixel Art', 'Music', 'React', 'Writing']);
  assert.throws(() => validateSkills(['Art', 'Music']), /at least 5/);
  assert.throws(() => validateSkills(['Art', 'art', 'Music', 'Code', 'Writing']), /only once/);
  assert.throws(() => validateSkills(['Art', '<script>', 'Music', 'Code', 'Writing']), /readable/);
});

test('tag text stays legible on light and dark profile colors', () => {
  assert.equal(skillTagStyle('#efb43a').color, '#111317');
  assert.equal(skillTagStyle('#3b2380').color, '#fffdf7');
});
