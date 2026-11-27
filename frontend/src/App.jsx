import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout.jsx';
import LoadingState from './components/common/LoadingState.jsx';
import AddAssetPage from './pages/AddAssetPage.jsx';
import AllAssetsPage from './pages/AllAssetsPage.jsx';
import AssetDetailsPage from './pages/AssetDetailsPage.jsx';
import EditAssetPage from './pages/EditAssetPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';
import { ThemeProvider } from './contexts/ThemeContext.jsx';

function RequireAuthentication() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'checking') {
    return <LoadingState label="Checking operator session" />;
  }
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<RequireAuthentication />}>
              <Route element={<AppLayout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/assets" element={<AllAssetsPage />} />
                <Route path="/assets/new" element={<AddAssetPage />} />
                <Route path="/assets/:id/edit" element={<EditAssetPage />} />
                <Route path="/assets/:id" element={<AssetDetailsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
