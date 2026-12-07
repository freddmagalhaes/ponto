import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import PontoScreen from './PontoScreen';
import { listenForLockLifecycle } from './lockLifecycle';

const preferenceKey = 'ponto.local-lock.v1';
const themeKey = 'ponto.theme.v1';
const supported = Platform.OS !== 'ios' || Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
const apkUrl = 'https://github.com/freddmagalhaes/ponto/releases/latest/download/PontoApp.apk';
const showApkDownload = Platform.OS === 'android' && process.env.EXPO_PUBLIC_APK_DOWNLOAD === '1';

type Theme = 'light' | 'dark';
const colors = {
  light: { background: '#f8fafc', card: '#ffffff', text: '#0f172a', muted: '#475569', border: '#cbd5e1', primary: '#166534', buttonText: '#ffffff', badge: '#dcfce7' },
  dark: { background: '#09090b', card: '#09090b', text: '#fafafa', muted: '#a1a1aa', border: '#27272a', primary: '#22c55e', buttonText: '#052e16', badge: '#052e16' },
};

export default function AppLock() {
  const systemTheme = useColorScheme();
  const [pontoTheme, setPontoTheme] = useState<Theme>();
  const theme = pontoTheme ?? (systemTheme === 'dark' ? 'dark' : 'light');
  const palette = colors[theme];
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [locked, setLocked] = useState(true);
  const [canLoadPonto, setCanLoadPonto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pending = useRef(false);
  const nativePrompt = useRef(false);
  const lockEpoch = useRef(0);
  const prompted = useRef(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [signedIn, setSignedIn] = useState(false);
  const account = useRef<string | null>(null);
  const biometricOwner = useRef<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [freshLogin, setFreshLogin] = useState(false);
  const [webViewKey, setWebViewKey] = useState(0);

  useEffect(() => {
    let mounted = true;
    void SecureStore.getItemAsync(themeKey).then(value => {
      if (mounted && (value === 'light' || value === 'dark')) setPontoTheme(current => current ?? value);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  function onSignOut() {
    account.current = null;
    setSignedIn(false);
    setSettings(false);
    setFreshLogin(false);
    setLocked(false);
    setCanLoadPonto(true);
    if (enabled) {
      biometricOwner.current = null;
      setEnabled(false);
      void SecureStore.setItemAsync(preferenceKey, 'disabled').catch(() => {
        setMessage('Não foi possível salvar a preferência de biometria neste aparelho.');
      });
    }
  }

  function onSession(active: boolean, userId: string | null) {
    if (freshLogin) {
      if (!active) onSignOut();
      return;
    }
    account.current = userId;
    setSignedIn(active);
    if (!active) setSettings(false);
    if (!enabled || !active || !userId) return;

    if (biometricOwner.current && biometricOwner.current !== userId) {
      // An account change must always start with fresh biometric enrollment.
      biometricOwner.current = null;
      setEnabled(false);
      setLocked(false);
      void SecureStore.setItemAsync(preferenceKey, 'disabled').catch(() => {});
    } else if (!biometricOwner.current) {
      // Adopt a device preference saved by an older build for the current account.
      biometricOwner.current = userId;
      void SecureStore.setItemAsync(preferenceKey, 'user:' + userId).catch(() => {});
    }
  }

  useEffect(() => {
    let mounted = true;
    void SecureStore.getItemAsync(preferenceKey).then(value => {
      if (!mounted) return;
      biometricOwner.current = value?.startsWith('user:') ? value.slice(5) : null;
      const protectedApp = value === 'enabled' || Boolean(biometricOwner.current);
      setEnabled(protectedApp);
      setLocked(protectedApp);
      setCanLoadPonto(!protectedApp);
    }).catch(() => {
      if (mounted) setMessage('Não foi possível ler a proteção do app. Tente novamente.');
    });
    return () => { mounted = false; };
  }, [loadAttempt]);

  useEffect(() => {
    return listenForLockLifecycle(
      AppState,
      Platform.OS === 'android',
      () => nativePrompt.current,
      () => {
        lockEpoch.current += 1;
        prompted.current = false;
        setForeground(false);
        setLocked(true);
        setSettings(false);
      },
      () => setForeground(true),
    );
  }, []);

  const closeSettings = useCallback(() => setSettings(false), []);

  const authenticate = useCallback(async (purpose: 'enable' | 'unlock' | 'disable') => {
    if (pending.current) return;
    pending.current = true;
    if (purpose === 'unlock') prompted.current = true;
    const epoch = lockEpoch.current;
    setBusy(true);
    setMessage('');
    try {
      if (!supported) {
        setMessage('Para usar Face ID neste iPhone, abra a versão instalável do Ponto.');
        return;
      }
      if (purpose === 'enable') {
        if (!account.current) {
          setMessage('Reabra o Ponto após entrar na conta para atualizar a configuração.');
          return;
        }
        const level = await LocalAuthentication.getEnrolledLevelAsync();
        if (level < LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG) {
          setMessage('Cadastre uma digital ou outra biometria compatível nas configurações do aparelho.');
          return;
        }
      }
      nativePrompt.current = true;
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: purpose === 'enable' ? 'Ativar biometria no Ponto' : 'Confirme sua identidade no Ponto',
        cancelLabel: 'Cancelar',
        disableDeviceFallback: purpose !== 'disable',
        biometricsSecurityLevel: 'strong',
      });
      nativePrompt.current = false;
      if (!result.success) {
        if (result.error === 'not_enrolled' || result.error === 'not_available') {
          setMessage('O aparelho não tem uma biometria compatível disponível. Confira as configurações do celular.');
        } else if (result.error === 'lockout') {
          setMessage('O aparelho bloqueou a biometria. Aguarde ou entre com e-mail e senha.');
        } else if (result.error === 'app_cancel' || result.error === 'system_cancel') {
          setMessage('O aparelho interrompeu a solicitação de biometria. Tente novamente.');
        } else if (result.error !== 'user_cancel') {
          setMessage('A biometria não foi confirmada. Você pode tentar novamente.');
        }
        return;
      }

      if (purpose !== 'unlock') {
        const owner = purpose === 'enable' ? account.current : null;
        if (purpose === 'enable' && !owner) return;
        await SecureStore.setItemAsync(preferenceKey, owner ? 'user:' + owner : 'disabled');
        biometricOwner.current = owner;
        setEnabled(purpose === 'enable');
      }
      setCanLoadPonto(true);
      if (lockEpoch.current === epoch && AppState.currentState !== 'background') {
        setLocked(false);
      } else {
        prompted.current = false;
        setLocked(true);
      }
    } catch {
      setMessage('Não foi possível concluir a autenticação. Tente novamente.');
    } finally {
      nativePrompt.current = false;
      pending.current = false;
      setBusy(false);
    }
  }, []);

  const showLock = enabled === null || (enabled && locked);
  const showSettings = settings && !showLock;
  const blocked = showLock || showSettings;

  useEffect(() => {
    if (enabled && locked && !freshLogin && !busy && !prompted.current && foreground) {
      prompted.current = true;
      void authenticate('unlock');
    }
  }, [authenticate, busy, enabled, foreground, freshLogin, locked]);

  function retryLogin() {
    setMessage('');
    setWebViewKey(key => key + 1);
    setFreshLogin(true);
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      {(canLoadPonto || freshLogin) && (
        <SafeAreaView
          style={styles.container}
          importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={blocked}
          pointerEvents={blocked ? 'none' : 'auto'}
        >
          <PontoScreen
            key={webViewKey}
            freshLogin={freshLogin}
            blocked={blocked}
            onBlockedBack={showSettings ? closeSettings : undefined}
            theme={theme}
            onTheme={value => {
              if (value !== pontoTheme) {
                setPontoTheme(value);
                void SecureStore.setItemAsync(themeKey, value).catch(() => {});
              }
            }}
            onSession={onSession}
            onSignOut={onSignOut}
            onOpenSettings={() => {
              if (signedIn && !showLock) {
                setMessage('');
                setSettings(true);
              }
            }}
          />
        </SafeAreaView>
      )}
      {showLock && (
        <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: palette.background }]} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.lockContent} keyboardShouldPersistTaps="handled">
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>PontoApp</Text>
              {enabled === null && !message && <ActivityIndicator color={palette.primary} />}
              {enabled === true && !freshLogin && (
                <>
                  <Text style={[styles.copy, { color: palette.muted }]}>Confirme sua identidade para desbloquear o app.</Text>
                  <LockButton palette={palette} label={busy ? 'Verificando…' : 'Desbloquear com biometria'} disabled={busy} onPress={() => void authenticate('unlock')} />
                  <LockButton palette={palette} secondary label="Entrar com e-mail e senha" disabled={busy} onPress={retryLogin} />
                </>
              )}
              {enabled === true && freshLogin && (
                <>
                  <ActivityIndicator color={palette.primary} />
                  <Text style={[styles.copy, { color: palette.muted }]}>Preparando um novo login. Confira a conexão com a internet.</Text>
                  <LockButton palette={palette} secondary label="Tentar novamente" onPress={retryLogin} />
                  <LockButton palette={palette} secondary label="Voltar" onPress={() => {
                    setFreshLogin(false);
                    setWebViewKey(key => key + 1);
                  }} />
                </>
              )}
              {message ? <Text accessibilityRole="alert" style={[styles.copy, { color: palette.text }]}>{message}</Text> : null}
              {enabled === null && message ? (
                <LockButton palette={palette} label="Tentar novamente" onPress={() => {
                  setMessage('');
                  setLoadAttempt(attempt => attempt + 1);
                }} />
              ) : null}
            </View>
          </ScrollView>
        </SafeAreaView>
      )}
      {showSettings && (
        <SafeAreaView style={[StyleSheet.absoluteFill, { backgroundColor: palette.background }]} accessibilityViewIsModal>
          <View style={[styles.header, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Voltar ao Ponto" onPress={closeSettings} style={styles.back}>
              <Text style={[styles.backArrow, { color: palette.text }]}>‹</Text>
            </Pressable>
            <Text accessibilityRole="header" style={[styles.headerTitle, { color: palette.text }]}>Configurações</Text>
          </View>
          <ScrollView contentContainerStyle={styles.settingsContent}>
            <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>Segurança</Text>
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <View style={styles.cardHeader}>
                <Text style={[styles.label, { color: palette.text }]}>Biometria</Text>
                <Text style={[styles.badge, { color: enabled ? palette.primary : palette.muted, backgroundColor: enabled ? palette.badge : palette.background }]}>
                  {enabled ? 'Ativada' : 'Desativada'}
                </Text>
              </View>
              <Text style={[styles.copy, { color: palette.muted }]}>Use a digital ou o reconhecimento facial do aparelho para desbloquear a sessão do Ponto.</Text>
              {message ? <Text accessibilityRole="alert" style={[styles.copy, { color: palette.text }]}>{message}</Text> : null}
              <LockButton
                palette={palette}
                secondary={Boolean(enabled)}
                label={busy ? 'Verificando…' : enabled ? 'Desativar biometria' : 'Ativar biometria'}
                disabled={busy}
                onPress={() => void authenticate(enabled ? 'disable' : 'enable')}
              />
            </View>
            {showApkDownload && (
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text accessibilityRole="header" style={[styles.label, { color: palette.text }]}>Aplicativo Android</Text>
                <LockButton
                  palette={palette}
                  secondary
                  label="Baixar APK"
                  onPress={() => void Linking.openURL(apkUrl).catch(() => {
                    Alert.alert('PontoApp', 'Não foi possível abrir o download. Tente novamente.');
                  })}
                />
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      )}
    </View>
  );
}

function LockButton({ label, palette, secondary = false, disabled = false, onPress }: {
  label: string;
  palette: typeof colors.light;
  secondary?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[
      styles.button,
      { borderColor: secondary ? palette.border : palette.primary, backgroundColor: secondary ? palette.card : palette.primary, opacity: disabled ? 0.65 : 1 },
    ]}>
      <Text style={[styles.buttonText, { color: secondary ? palette.text : palette.buttonText }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  lockContent: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderBottomWidth: 1, gap: 4 },
  headerTitle: { fontSize: 17, fontWeight: '700' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 32, lineHeight: 36 },
  settingsContent: { padding: 16, gap: 16 },
  title: { fontSize: 25, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: 12, gap: 14, padding: 18, width: '100%', maxWidth: 480, alignSelf: 'center' },
  cardHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { fontSize: 17, fontWeight: '600' },
  badge: { fontSize: 13, fontWeight: '600', paddingVertical: 4, paddingHorizontal: 9, borderRadius: 12 },
  copy: { fontSize: 15, lineHeight: 22 },
  button: { minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1 },
  buttonText: { fontWeight: '600', fontSize: 15, textAlign: 'center' },
});
