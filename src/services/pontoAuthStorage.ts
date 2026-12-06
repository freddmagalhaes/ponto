type AuthStorageOperation = 'get' | 'set' | 'remove';
type NativeWindow = Window & { ReactNativeWebView?: { postMessage: (message: string) => void } };
type StorageReply = { id: string; ok: boolean; value?: string | null };

export const pontoAuthStorageKey = 'ponto.auth.session.v1';
export const usesNativeAuthStorage = () => /\bPontoAppSettings\/2\b/.test(navigator.userAgent);

function requestStorage(operation: AuthStorageOperation, key: string, value?: string): Promise<string | null> {
  const id = crypto.randomUUID();

  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('O armazenamento seguro do Ponto não respondeu.'));
    }, 8000);
    const waitForBridge = window.setInterval(send, 50);

    function cleanup() {
      window.clearTimeout(timeout);
      window.clearInterval(waitForBridge);
      window.removeEventListener('ponto:auth-storage', receive);
    }

    function receive(event: Event) {
      const reply = (event as CustomEvent<StorageReply>).detail;
      if (reply?.id !== id) return;
      cleanup();
      if (reply.ok) resolve(reply.value ?? null);
      else reject(new Error('Não foi possível acessar o armazenamento seguro do Ponto.'));
    }

    function send() {
      const bridge = (window as NativeWindow).ReactNativeWebView;
      if (!bridge) return;
      window.clearInterval(waitForBridge);
      try {
        bridge.postMessage(JSON.stringify({ type: 'PONTO_AUTH_STORAGE', id, operation, key, value }));
      } catch (error) {
        cleanup();
        reject(error);
      }
    }

    window.addEventListener('ponto:auth-storage', receive);
    send();
  });
}

export function createPontoAuthStorage(previousKey: string) {
  // Supabase stores the user in the session itself. The separate key is only
  // consulted for legacy migration and cleared by sign-out.
  const separateUserKey = pontoAuthStorageKey + '-user';
  const oldKey = (key: string) => previousKey + key.slice(pontoAuthStorageKey.length);
  const removeLegacy = (key: string) => {
    try { localStorage.removeItem(oldKey(key)); } catch { /* Web storage may be unavailable. */ }
  };

  return {
    async getItem(key: string): Promise<string | null> {
      if (key !== separateUserKey) {
        const saved = await requestStorage('get', key);
        if (saved !== null) return saved;
      }

      let legacy: string | null;
      try { legacy = localStorage.getItem(oldKey(key)); } catch { return null; }
      if (legacy !== null && key !== separateUserKey) {
        await requestStorage('set', key, legacy);
        removeLegacy(key);
      }
      return legacy;
    },
    async setItem(key: string, value: string): Promise<void> {
      await requestStorage('set', key, value);
      removeLegacy(key);
    },
    async removeItem(key: string): Promise<void> {
      if (key !== separateUserKey) await requestStorage('remove', key);
      removeLegacy(key);
    },
  };
}
