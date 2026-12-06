import assert from 'node:assert/strict';
import test from 'node:test';
import { createPontoAuthStorage, pontoAuthStorageKey } from '../src/services/pontoAuthStorage.ts';

test('migrates once, restores, and removes the mobile session through the native bridge', async () => {
  const previousKey = 'sb-test-auth-token';
  const localValues = new Map([[previousKey, 'test-session'], [previousKey + '-user', 'test-user']]);
  const nativeValues = new Map();
  const messages = [];
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const nativeWindow = Object.assign(new EventTarget(), {
    setTimeout, clearTimeout, setInterval, clearInterval,
    ReactNativeWebView: {
      postMessage(text) {
        const { type, id, operation, key, value } = JSON.parse(text);
        assert.equal(type, 'PONTO_AUTH_STORAGE');
        messages.push(operation);
        if (operation === 'set') nativeValues.set(key, value);
        if (operation === 'remove') nativeValues.delete(key);
        const saved = operation === 'get' ? nativeValues.get(key) ?? null : null;
        nativeWindow.dispatchEvent(new CustomEvent('ponto:auth-storage', { detail: { id: 'other-request', ok: false } }));
        nativeWindow.dispatchEvent(new CustomEvent('ponto:auth-storage', { detail: { id, ok: true, value: saved } }));
      },
    },
  });

  globalThis.window = nativeWindow;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => localValues.get(key) ?? null,
      removeItem: key => localValues.delete(key),
    },
  });

  try {
    const storage = createPontoAuthStorage(previousKey);
    assert.equal(await storage.getItem(pontoAuthStorageKey), 'test-session');
    assert.equal(localValues.has(previousKey), false);
    const reopened = createPontoAuthStorage(previousKey);
    assert.equal(await reopened.getItem(pontoAuthStorageKey), 'test-session');
    assert.equal(await reopened.getItem(pontoAuthStorageKey + '-user'), 'test-user');
    await reopened.removeItem(pontoAuthStorageKey);
    await reopened.removeItem(pontoAuthStorageKey + '-code-verifier');
    await reopened.removeItem(pontoAuthStorageKey + '-user');
    assert.equal(localValues.has(previousKey + '-user'), false);
    assert.equal(await storage.getItem(pontoAuthStorageKey), null);
    assert.deepEqual(messages, ['get', 'set', 'get', 'remove', 'remove', 'get']);
  } finally {
    delete globalThis.window;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
});
