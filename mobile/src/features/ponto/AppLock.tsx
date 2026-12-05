import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const preferenceKey = 'ponto.local-lock.v1';
const supported = Platform.OS !== 'ios' || Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

export default function AppLock({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [locked, setLocked] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pending = useRef(false);

  useEffect(() => {
    let mounted = true;
    void SecureStore.getItemAsync(preferenceKey).then(value => {
      if (mounted) setEnabled(value === 'enabled');
    }).catch(() => {
      if (mounted) setMessage('Não foi possível ler a proteção do app. Tente novamente.');
    });
    return () => { mounted = false; };
  }, [loadAttempt]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') setLocked(true);
    });
    return () => subscription.remove();
  }, []);

  async function authenticate(purpose: 'enable' | 'unlock' | 'disable') {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      if (!supported) {
        setMessage('Para usar Face ID neste iPhone, abra a versão instalável do Ponto.');
        return;
      }
      if (purpose === 'enable' && !(await LocalAuthentication.isEnrolledAsync())) {
        setMessage('Cadastre a digital ou o rosto nas configurações do celular para ativar.');
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: purpose === 'enable' ? 'Ativar biometria no Ponto' : 'Confirme sua identidade no Ponto',
        cancelLabel: 'Cancelar',
        fallbackLabel: purpose === 'enable' ? '' : 'Usar código do aparelho',
        disableDeviceFallback: purpose === 'enable',
        biometricsSecurityLevel: 'strong',
      });
      if (!result.success) {
        setMessage('Autenticação não concluída. Você pode tentar novamente.');
        return;
      }
      if (purpose !== 'unlock') {
        await SecureStore.setItemAsync(preferenceKey, purpose === 'enable' ? 'enabled' : 'disabled');
        setEnabled(purpose === 'enable');
      }
      if (AppState.currentState !== 'background') setLocked(false);
    } catch {
      setMessage('Não foi possível concluir a autenticação. Tente novamente.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  if (enabled === null || (enabled && locked)) {
    return (
      <SafeAreaView style={styles.center}>
        <Text accessibilityRole="header" style={styles.title}>PontoApp</Text>
        {enabled === null && !message ? <ActivityIndicator color="#166534" /> : null}
        {enabled === true && (
          <>
            <Text style={styles.copy}>Desbloqueie o app para acessar seu ponto.</Text>
            <LockButton label="Desbloquear com biometria" busy={busy} onPress={() => void authenticate('unlock')} />
          </>
        )}
        {message ? <Text accessibilityRole="alert" style={styles.copy}>{message}</Text> : null}
        {enabled === null && message ? (
          <LockButton label="Tentar novamente" busy={false} onPress={() => {
            setMessage('');
            setLoadAttempt(attempt => attempt + 1);
          }} />
        ) : null}
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      {children}
      <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.settings}>
        {message ? <Text accessibilityRole="alert" style={styles.copy}>{message}</Text> : null}
        <LockButton
          label={enabled ? 'Desativar biometria' : 'Ativar biometria'}
          busy={busy}
          onPress={() => void authenticate(enabled ? 'disable' : 'enable')}
        />
      </SafeAreaView>
    </View>
  );
}

function LockButton({ label, busy, onPress }: { label: string; busy: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={styles.button}>
      <Text style={styles.buttonText}>{busy ? 'Verificando…' : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, backgroundColor: '#f0fdf4' },
  settings: { paddingHorizontal: 12, paddingVertical: 4, alignItems: 'center', backgroundColor: '#f0fdf4' },
  title: { color: '#14532d', fontSize: 30, fontWeight: '700' },
  copy: { color: '#1f2937', textAlign: 'center', fontSize: 15 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 18 },
  buttonText: { color: '#166534', fontWeight: '700', fontSize: 15 },
});
