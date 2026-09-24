import { AppLayout } from '../layouts/app/AppLayout'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute'
import { ProfilePage } from '../features/auth/pages/ProfilePage'
import { createBrowserRouter, Navigate } from 'react-router'
import { AuthFlowRoutes } from '../features/auth/components/AuthFlowRoutes'
import { LoginPage } from '../features/auth/pages/LoginPage'
import { ForgotPasswordPage } from '../features/auth/pages/ForgotPasswordPage'
import { VerifyCodePage } from '../features/auth/pages/VerifyCodePage'
import { ResetPasswordPage } from '../features/auth/pages/ResetPasswordPage'
import { FirstAccessPage } from '../features/auth/pages/FirstAccessPage'
import { PasswordChangedPage, ActivationCompletePage } from '../features/auth/pages/AuthResultPages'
import { AuthLoadingPage } from '../features/auth/pages/AuthLoadingPage'

export const router = createBrowserRouter([
  { element: <AuthFlowRoutes />, children: [
    { path: '/', element: <Navigate to="/login" replace /> },
    { path: '/login', element: <LoginPage /> },
    { path: '/forgot-password', element: <ForgotPasswordPage /> },
    { path: '/verify-code', element: <VerifyCodePage /> },
    { path: '/reset-password', element: <ResetPasswordPage /> },
    { path: '/password-changed', element: <PasswordChangedPage /> },
    { path: '/first-access', element: <FirstAccessPage /> },
    { path: '/activation-complete', element: <ActivationCompletePage /> },
    { path: '/auth/loading', element: <AuthLoadingPage /> },
    { element: <ProtectedRoute profileType="SHIPPER" />, children: [{ element: <AppLayout />, children: [{ path: '/app', element: <DashboardPage /> }] }] },
    { element: <ProtectedRoute profileType="CARRIER" />, children: [{ element: <AppLayout />, children: [{ path: '/carrier', element: <DashboardPage /> }] }] },
    { element: <ProtectedRoute profileType="ADMIN" />, children: [{ path: '/admin', element: <ProfilePage /> }] },
  ] },
])
