import * as SecureStore from 'expo-secure-store';

const keys = new Set(['ponto.auth.session.v1', 'ponto.auth.session.v1-code-verifier']);
let pending: Promise<unknown> = Promise.resolve();

export async function handleAuthStorage(message: Record<string, unknown>) {
  const { id, key, operation, value } = message;
  if (typeof id !== 'string' || !/^[a-f\d-]{36}$/i.test(id)) return;
  if (typeof key !== 'string' || !keys.has(key)) return;

  const request = pending.then(async () => {
    if (operation === 'get') return SecureStore.getItemAsync(key);
    if (operation === 'remove') {
      await SecureStore.deleteItemAsync(key);
      return null;
    }
    if (operation === 'set' && typeof value === 'string' && value.length <= 32_768) {
      await SecureStore.setItemAsync(key, value);
      return null;
    }
    throw new Error('Invalid auth storage request');
  });
  pending = request.catch(() => null);

  try {
    return { id, ok: true, value: await request };
  } catch {
    return { id, ok: false };
  }
}
