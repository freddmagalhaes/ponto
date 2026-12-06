import assert from 'node:assert/strict';
import test from 'node:test';
import { listenForLockLifecycle } from '../mobile/src/features/ponto/lockLifecycle.ts';

function simulateLifecycle({ android = true, initialState = 'active' } = {}) {
  const listeners = new Map();
  const transitions = [];
  let nativePrompt = false;
  const stop = listenForLockLifecycle({
    currentState: initialState,
    addEventListener(event, callback) {
      listeners.set(event, callback);
      return { remove: () => listeners.delete(event) };
    },
  }, android, () => nativePrompt, () => transitions.push('locked'), () => transitions.push('foreground'));

  return {
    transitions,
    emit: (event, state) => listeners.get(event)?.(state),
    setPromptOpen: open => { nativePrompt = open; },
    stop,
  };
}

test('locks on Android window blur even without an AppState background event', () => {
  const lifecycle = simulateLifecycle();
  lifecycle.emit('blur');
  lifecycle.emit('focus');
  assert.deepEqual(lifecycle.transitions, ['foreground', 'locked', 'foreground']);
});

test('handles duplicate window and activity events once per trip away', () => {
  const lifecycle = simulateLifecycle();
  lifecycle.emit('blur');
  lifecycle.emit('change', 'background');
  lifecycle.emit('change', 'active');
  lifecycle.emit('focus');
  lifecycle.stop();
  lifecycle.emit('blur');
  assert.deepEqual(lifecycle.transitions, ['foreground', 'locked', 'foreground']);
});

test('does not re-lock when the native biometric prompt owns window focus', () => {
  const lifecycle = simulateLifecycle();
  lifecycle.setPromptOpen(true);
  lifecycle.emit('blur');
  lifecycle.emit('change', 'background');
  lifecycle.setPromptOpen(false);
  lifecycle.emit('change', 'active');
  lifecycle.emit('focus');
  assert.deepEqual(lifecycle.transitions, ['foreground']);
  lifecycle.emit('blur');
  lifecycle.emit('focus');
  assert.deepEqual(lifecycle.transitions, ['foreground', 'locked', 'foreground']);
});

test('reacts to foreground notifications after a background start on iOS', () => {
  const lifecycle = simulateLifecycle({ android: false, initialState: null });
  lifecycle.emit('change', 'active');
  lifecycle.emit('change', 'inactive');
  lifecycle.emit('change', 'active');
  lifecycle.emit('change', 'background');
  lifecycle.emit('change', 'active');
  assert.deepEqual(lifecycle.transitions, ['foreground', 'locked', 'foreground']);
});
