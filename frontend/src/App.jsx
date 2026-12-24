import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import SearchCatalogPage from './pages/student/SearchCatalogPage';
import BookDetailPage from './pages/student/BookDetailPage';
import MyAccountPage from './pages/student/MyAccountPage';
import LibrarianDashboard from './pages/librarian/LibrarianDashboard';
import CirculationDeskPage from './pages/librarian/CirculationDeskPage';
import CatalogManagePage from './pages/librarian/CatalogManagePage';
import MemberManagePage from './pages/librarian/MemberManagePage';
import ReportsPage from './pages/librarian/ReportsPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminConfigPage from './pages/admin/AdminConfigPage';
import AdminBackupsPage from './pages/admin/AdminBackupsPage';
import AdminLogsPage from './pages/admin/AdminLogsPage';

function homeRouteForRole(role) {
  if (role === 'admin') return '/admin/users';
  if (role === 'librarian') return '/librarian/dashboard';
  return '/catalog';
}

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="alert alert-info" style={{ margin: 24 }}>Loading session...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={homeRouteForRole(user.role)} replace />;
  }
  return <Layout>{children}</Layout>;
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="alert alert-info" style={{ margin: 24 }}>Loading JIT LMS...</div>;
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to={homeRouteForRole(user.role)} replace /> : <LoginPage />}
      />
      <Route
        path="/register"
        element={user ? <Navigate to={homeRouteForRole(user.role)} replace /> : <RegisterPage />}
      />

      {/* Student / Academic Staff Portal */}
      <Route
        path="/catalog"
        element={
          <ProtectedRoute allowedRoles={['student', 'staff', 'librarian', 'admin']}>
            <SearchCatalogPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/catalog/:id"
        element={
          <ProtectedRoute allowedRoles={['student', 'staff', 'librarian', 'admin']}>
            <BookDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-account"
        element={
          <ProtectedRoute allowedRoles={['student', 'staff']}>
            <MyAccountPage />
          </ProtectedRoute>
        }
      />

      {/* Librarian Portal */}
      <Route
        path="/librarian/dashboard"
        element={
          <ProtectedRoute allowedRoles={['librarian', 'admin']}>
            <LibrarianDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/librarian/circulation"
        element={
          <ProtectedRoute allowedRoles={['librarian', 'admin']}>
            <CirculationDeskPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/librarian/catalog"
        element={
          <ProtectedRoute allowedRoles={['librarian', 'admin']}>
            <CatalogManagePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/librarian/members"
        element={
          <ProtectedRoute allowedRoles={['librarian', 'admin']}>
            <MemberManagePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/librarian/reports"
        element={
          <ProtectedRoute allowedRoles={['librarian', 'admin']}>
            <ReportsPage />
          </ProtectedRoute>
        }
      />

      {/* System Administrator Portal */}
      <Route
        path="/admin/users"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminUsersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/config"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminConfigPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/backups"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminBackupsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/logs"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminLogsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="*"
        element={<Navigate to={user ? homeRouteForRole(user.role) : '/login'} replace />}
      />
    </Routes>
  );
}
