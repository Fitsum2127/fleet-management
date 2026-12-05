import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Layout from './components/layout/Layout.jsx';
import PublicLayout from './components/public/PublicLayout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import NotFound from './pages/NotFound.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { privateRoutes, publicRoutes, dashboards } from './config/registry.js';

function DashboardRouter() {
  const { user } = useAuth();
  const Component = dashboards[user.role] || Dashboard;
  return <Component />;
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={user ? '/dashboard' : '/login'} replace />;
}

export default function App() {
  const homeRoute = publicRoutes.find((r) => r.index);
  const otherPublic = publicRoutes.filter((r) => !r.index);
  const hasPublicSite = publicRoutes.length > 0;

  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {hasPublicSite ? (
        <Route element={<PublicLayout />}>
          {homeRoute && <Route index element={homeRoute.element} />}
          {otherPublic.map((r) => (
            <Route key={r.path} path={r.path} element={r.element} />
          ))}
        </Route>
      ) : (
        <Route path="/" element={<Home />} />
      )}

      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<DashboardRouter />} />
        {privateRoutes.map((r) => (
          <Route
            key={r.path}
            path={r.path}
            element={r.roles ? <ProtectedRoute roles={r.roles}>{r.element}</ProtectedRoute> : r.element}
          />
        ))}
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}