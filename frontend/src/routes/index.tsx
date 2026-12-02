/* eslint-disable react-refresh/only-export-components -- This module exports the router configuration, not page components. */
import { lazy } from 'react'
const CompanyPage = lazy(() => import('../features/company/CompanyPage').then(module => ({ default: module.CompanyPage })))
const AdminCompanies = lazy(() => import('../features/administration/AdminCompanies').then(module => ({ default: module.AdminCompanies })))
const AdminUsers = lazy(() => import('../features/administration/AdminUsers').then(module => ({ default: module.AdminUsers })))
const AdminPanels = lazy(() => import('../features/administration/AdminPanels').then(module => ({ default: module.AdminPanels })))
const MyProfile = lazy(() => import('../features/administration/AccountPages').then(module => ({ default: module.MyProfile })))
const HelpPage = lazy(() => import('../features/administration/AccountPages').then(module => ({ default: module.HelpPage })))
const NotificationsPage = lazy(() => import('../features/administration/AccountPages').then(module => ({ default: module.NotificationsPage })))
import { IntelligencePage, PredictivePage, ProspectingPage } from '../features/intelligence/LazyIntelligencePages'
import { ChatPage } from '../features/intelligence/LazyChatPage'
const IssueList = lazy(() => import('../features/issues/IssueList').then(module => ({ default: module.IssueList })))
const IssueDetail = lazy(() => import('../features/issues/IssueDetail').then(module => ({ default: module.IssueDetail })))
const AuditList = lazy(() => import('../features/audits/AuditList').then(module => ({ default: module.AuditList })))
const AuditDetail = lazy(() => import('../features/audits/AuditDetail').then(module => ({ default: module.AuditDetail })))
const InvoiceList = lazy(() => import('../features/invoices/InvoiceList').then(module => ({ default: module.InvoiceList })))
const InvoiceDetail = lazy(() => import('../features/invoices/InvoiceDetail').then(module => ({ default: module.InvoiceDetail })))
const InvoiceForm = lazy(() => import('../features/invoices/InvoiceForm').then(module => ({ default: module.InvoiceForm })))
const CteList = lazy(() => import('../features/ctes/CteList').then(module => ({ default: module.CteList })))
const CteDetail = lazy(() => import('../features/ctes/CteDetail').then(module => ({ default: module.CteDetail })))
const ContractList = lazy(() => import('../features/contracts/ContractList').then(module => ({ default: module.ContractList })))
const ContractDetail = lazy(() => import('../features/contracts/ContractDetail').then(module => ({ default: module.ContractDetail })))
const MasterDataPage = lazy(() => import('../features/master-data/MasterDataPage').then(module => ({ default: module.MasterDataPage })))
const OperationalRegistryPage = lazy(() => import('../features/master-data/OperationalRegistryPage').then(module => ({ default: module.OperationalRegistryPage })))
const CarrierDirectory = lazy(() => import('../features/carriers/CarrierDirectory').then(module => ({ default: module.CarrierDirectory })))
import type { MasterDataResource } from '../features/master-data/types'
const ListPage = lazy(() => import('../features/quotation/ListPage').then(module => ({ default: module.ListPage })))
const DemandWizard = lazy(() => import('../features/quotation/DemandWizard').then(module => ({ default: module.DemandWizard })))
const DetailPage = lazy(() => import('../features/quotation/DetailPage').then(module => ({ default: module.DetailPage })))
const ReceivedPage = lazy(() => import('../features/quotation/ReceivedPage').then(module => ({ default: module.ReceivedPage })))
const ProposalForm = lazy(() => import('../features/quotation/ProposalForm').then(module => ({ default: module.ProposalForm })))
const AppLayout = lazy(() => import('../layouts/app/AppLayout').then(module => ({ default: module.AppLayout })))
const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage').then(module => ({ default: module.DashboardPage })))
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute'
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
    { element: <ProtectedRoute profileType="SHIPPER" />, children: [{ element: <AppLayout />, children: [{ path: '/app/profile', element: <MyProfile /> }, { path: '/app/help', element: <HelpPage /> }, { path: '/app/notifications', element: <NotificationsPage /> }, { path: '/app', element: <DashboardPage /> }, { path: '/app/master-data/carriers', element: <CarrierDirectory /> }, { path: '/app/master-data/partners', element: <OperationalRegistryPage kind="partners" /> }, { path: '/app/master-data/warehouses', element: <OperationalRegistryPage kind="warehouses" /> }, { path: '/app/intelligence/prospecting', element: <ProspectingPage /> }, { path: '/app/chat', element: <ChatPage /> }, { path: '/app/intelligence/predictions', element: <PredictivePage /> }, { path: '/app/intelligence/antt', element: <IntelligencePage floor /> }, ...(['locations', 'products', 'packagings', 'units', 'vehicle-types', 'routes'] as MasterDataResource[]).map(resource => ({ path: `/app/master-data/${resource}`, element: <MasterDataPage resource={resource} /> })), { path: '/app/issues', element: <IssueList /> }, { path: '/app/issues/:id', element: <IssueDetail /> }, { path: '/app/audits', element: <AuditList /> }, { path: '/app/audits/:id', element: <AuditDetail /> }, { path: '/app/invoices', element: <InvoiceList /> }, { path: '/app/invoices/:id', element: <InvoiceDetail /> }, { path: '/app/ctes', element: <CteList /> }, { path: '/app/ctes/:id', element: <CteDetail /> }, { path: '/app/contracts', element: <ContractList /> }, { path: '/app/contracts/:id', element: <ContractDetail /> }, { path: '/app/demands', element: <ListPage kind="demands" /> }, { path: '/app/demands/new', element: <DemandWizard /> }, { path: '/app/demands/:id/edit', element: <DemandWizard /> }, { path: '/app/demands/:id', element: <DetailPage /> }, { path: '/app/demands/:id/proposals', element: <ReceivedPage /> }] }] },
    { element: <ProtectedRoute profileType="CARRIER" />, children: [{ element: <AppLayout />, children: [{ path: '/carrier/company', element: <CompanyPage /> }, { path: '/carrier/chat', element: <ChatPage /> }, { path: '/carrier/issues', element: <IssueList carrier /> }, { path: '/carrier/issues/:id', element: <IssueDetail carrier /> }, { path: '/carrier/invoices', element: <InvoiceList carrier /> }, { path: '/carrier/invoices/new', element: <InvoiceForm /> }, { path: '/carrier/invoices/:id/edit', element: <InvoiceForm /> }, { path: '/carrier/invoices/:id', element: <InvoiceDetail carrier /> }, { path: '/carrier/profile', element: <MyProfile /> }, { path: '/carrier/help', element: <HelpPage /> }, { path: '/carrier/notifications', element: <NotificationsPage /> }, { path: '/carrier', element: <DashboardPage /> }, { path: '/carrier/documents', element: <CteList carrier /> }, { path: '/carrier/documents/:id', element: <CteDetail carrier /> }, { path: '/carrier/contracts', element: <ContractList carrier /> }, { path: '/carrier/contracts/:id', element: <ContractDetail carrier /> }, { path: '/carrier/opportunities', element: <ListPage kind="opportunities" /> }, { path: '/carrier/opportunities/:id', element: <DetailPage carrier /> }, { path: '/carrier/opportunities/:id/proposal', element: <ProposalForm /> }, { path: '/carrier/proposals', element: <ListPage kind="proposals" /> }] }] },
    { element: <ProtectedRoute profileType="ADMIN" />, children: [{ element: <AppLayout />, children: [
      { path: '/admin/users', element: <AdminUsers /> }, { path: '/admin/companies', element: <AdminCompanies /> }, ...(['integrations', 'logs', 'permissions'] as const).map(kind => ({ path: `/admin/${kind}`, element: <AdminPanels kind={kind} /> })), { path: '/admin/profile', element: <MyProfile /> }, { path: '/admin/help', element: <HelpPage /> }, { path: '/admin/notifications', element: <NotificationsPage /> }, { path: '/admin', element: <MasterDataPage resource="units" /> },
      { path: '/admin/vehicle-implements', element: <MasterDataPage resource="vehicle-implements" /> },
      { path: '/admin/vehicle-types', element: <MasterDataPage resource="vehicle-types" /> },
    ] }] },
  ] },
])
