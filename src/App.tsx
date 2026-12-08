import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useCallback } from 'react';
import { supabase } from './services/supabase';
import { useAuthStore } from './store/useAuth';
import { useThemeStore } from './store/useTheme';
import { usesNativeAuthStorage } from './services/pontoAuthStorage';

// Layouts
import AuthLayout from './layouts/AuthLayout';
import DashboardLayout from './layouts/DashboardLayout';
import ProtectedRoute from './components/ProtectedRoute';

// Pages
import Login from './pages/Login';
import Settings from './pages/Settings';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import MyRecords from './pages/MyRecords';
import Ponto from './pages/Ponto';
import Import from './pages/Import';
import Shifts from './pages/Shifts';
import Holidays from './pages/Holidays';
import Compliance from './pages/Compliance';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';

// A fresh sign-in requested by the native lock must finish before rendering protected routes.
type NativeWindow = Window & { ReactNativeWebView?: { postMessage: (message: string) => void } };
const freshLogin = (usesNativeAuthStorage() || Boolean((window as NativeWindow).ReactNativeWebView))
  && new URLSearchParams(window.location.search).get('ponto_login') === '1';
const prepareSession = freshLogin ? supabase.auth.signOut({ scope: 'local' }) : Promise.resolve({ error: null });

export default function App() {
  const { user, isLoading, setUser, setLoading, setEmployeeData } = useAuthStore();
  const { theme } = useThemeStore();

  const fetchEmployee = useCallback(async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .eq('id', userId)
        .single();
        
      if (!error && data) {
        if (data.is_active === false) {
          await supabase.auth.signOut();
          setUser(null, null);
          setEmployeeData(null);
          return;
        }
        setEmployeeData(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [setEmployeeData, setLoading, setUser]);

  useEffect(() => {
    // Check active sessions and sets the user
    const ready = prepareSession.then(({ error }) => {
      if (error) throw error;
      if (freshLogin && new URLSearchParams(window.location.search).has('ponto_login')) {
        window.history.replaceState(null, '', '/login');
      }
      return supabase.auth.getSession();
    });
    ready.then(({ data: { session } }) => {
      setUser(session?.user ?? null, session);
      if (session?.user) {
        fetchEmployee(session.user.id);
      } else {
        setLoading(false);
      }
    }).catch((e) => {
      console.warn("Supabase fetch failed (mock URL?)", e);
      setLoading(false);
    });

    // Listen for changes on auth state (logged in, signed out, etc.)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null, session);
        if (session?.user) {
          fetchEmployee(session.user.id);
        } else {
          setLoading(false);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, [setUser, setLoading, fetchEmployee]);

  useEffect(() => {
    if (isLoading || (freshLogin && new URLSearchParams(window.location.search).has('ponto_login'))) return;
    const bridge = (window as NativeWindow).ReactNativeWebView;
    bridge?.postMessage(JSON.stringify({ type: 'PONTO_SESSION', signedIn: Boolean(user), userId: user?.id ?? null }));
  }, [isLoading, user]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const bridge = (window as NativeWindow).ReactNativeWebView;
    bridge?.postMessage(JSON.stringify({ type: 'PONTO_THEME', theme }));
  }, [theme]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Public / Non-authenticated routes */}
        {!user ? (
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Route>
        ) : (
          /* Authenticated routes */
          <Route element={<DashboardLayout />}>
            {/* User & Admin shared */}
            <Route path="/" element={<Dashboard />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/historico" element={<MyRecords />} />
            <Route path="/registrar" element={<Ponto />} />
            <Route path="/configuracoes" element={<Settings />} />
            
            {/* Admin only */}
            <Route element={<ProtectedRoute requiredRole="admin" />}>
              <Route path="/funcionarios" element={<Employees />} />
              <Route path="/importar" element={<Import />} />
              <Route path="/regras" element={<Shifts />} />
              <Route path="/feriados" element={<Holidays />} />
              <Route path="/conformidade" element={<Compliance />} />
            </Route>
            
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        )}
      </Routes>
    </BrowserRouter>
  );
}
