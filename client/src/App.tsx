import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { SetupPage } from './pages/SetupPage';
import { useAuthStore } from './store/authStore';
import { getMe } from './api/client';

function AppRoutes() {
  const navigate = useNavigate();
  const { user, isLoading, setUser, setLoading } = useAuthStore();
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    getMe()
      .then((u) => setUser(u))
      .catch((err: unknown) => {
        const errData = (err as { response?: { data?: { error?: string } } }).response?.data;
        if (errData?.error === 'setup_required') {
          setSetupRequired(true);
          setLoading(false);
          navigate('/setup', { replace: true });
        } else {
          setLoading(false);
          navigate('/login', { replace: true });
        }
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isLoading) {
    return (
      <div className="loading-screen">
        <span>Loading…</span>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={!user ? <LoginPage /> : <Navigate to="/" replace />} />
      <Route
        path="/setup"
        element={!user && setupRequired ? <SetupPage /> : user ? <Navigate to="/" replace /> : <Navigate to="/login" replace />}
      />
      <Route path="/*" element={user ? <AppShell /> : <Navigate to="/login" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
