import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeConsoleInput, normalizeGamepadInput } from './inputMapping';

test('gamepad axes use a deadzone and map left stick to movement', () => {
  assert.deepEqual(normalizeGamepadInput({ axes: [0.1, -0.8], buttons: [] }), {
    forward: 0.8, strafe: 0, jump: false, fire: false, reload: false, sprint: false,
  });
  assert.equal(normalizeGamepadInput({ axes: [0.17, 0], buttons: [] }).strafe, 0);
});

test('standard gamepad buttons map jump fire reload and sprint', () => {
  const input = normalizeGamepadInput({ axes: [0, 0], buttons: [{ pressed: true }, {}, {}, { pressed: true }, {}, {}, {}, { value: 0.8 }, {}, {}, { pressed: true }] });
  assert.equal(input.jump, true);
  assert.equal(input.fire, true);
  assert.equal(input.reload, true);
  assert.equal(input.sprint, true);
});

test('keyboard and gamepad inputs merge and clamp opposing movement', () => {
  const input = mergeConsoleInput(new Set(['w', 'd', ' ']), { axes: [-0.8, 0.8], buttons: [{ pressed: true }] });
  assert.ok(Math.abs(input.forward - 0.2) < 1e-9);
  assert.ok(Math.abs(input.strafe - 0.2) < 1e-9);
  assert.equal(input.jump, true);
});
