import { CompanyPage } from '../features/company/CompanyPage'
import { AdminCompanies } from '../features/administration/AdminCompanies'
import { AdminUsers } from '../features/administration/AdminUsers'
import { AdminPanels } from '../features/administration/AdminPanels'
import { MyProfile, HelpPage, NotificationsPage } from '../features/administration/AccountPages'
import { ProspectingPage } from '../features/intelligence/ProspectingPage'
import { ChatPage } from '../features/intelligence/LazyChatPage'
import { IntelligencePage } from '../features/intelligence/IntelligencePage'
import { IssueList } from '../features/issues/IssueList'
import { IssueDetail } from '../features/issues/IssueDetail'
import { AuditList } from '../features/audits/AuditList'
import { AuditDetail } from '../features/audits/AuditDetail'
import { InvoiceList } from '../features/invoices/InvoiceList'
import { InvoiceDetail } from '../features/invoices/InvoiceDetail'
import { InvoiceForm } from '../features/invoices/InvoiceForm'
import { CteList } from '../features/ctes/CteList'
import { CteDetail } from '../features/ctes/CteDetail'
import { ContractList } from '../features/contracts/ContractList'
import { ContractDetail } from '../features/contracts/ContractDetail'
import { MasterDataPage } from '../features/master-data/MasterDataPage'
import { OperationalRegistryPage } from '../features/master-data/OperationalRegistryPage'
import { CarrierDirectory } from '../features/carriers/CarrierDirectory'
import type { MasterDataResource } from '../features/master-data/types'
import { ListPage } from '../features/quotation/ListPage'
import { DemandWizard } from '../features/quotation/DemandWizard'
import { DetailPage } from '../features/quotation/DetailPage'
import { ReceivedPage } from '../features/quotation/ReceivedPage'
import { ProposalForm } from '../features/quotation/ProposalForm'
import { AppLayout } from '../layouts/app/AppLayout'
import { DashboardPage } from '../features/dashboard/DashboardPage'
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
    { element: <ProtectedRoute profileType="SHIPPER" />, children: [{ element: <AppLayout />, children: [{ path: '/app/profile', element: <MyProfile /> }, { path: '/app/help', element: <HelpPage /> }, { path: '/app/notifications', element: <NotificationsPage /> }, { path: '/app', element: <DashboardPage /> }, { path: '/app/master-data/carriers', element: <CarrierDirectory /> }, { path: '/app/master-data/partners', element: <OperationalRegistryPage kind="partners" /> }, { path: '/app/master-data/warehouses', element: <OperationalRegistryPage kind="warehouses" /> }, { path: '/app/intelligence/prospecting', element: <ProspectingPage /> }, { path: '/app/chat', element: <ChatPage /> }, { path: '/app/intelligence/predictions', element: <IntelligencePage /> }, { path: '/app/intelligence/antt', element: <IntelligencePage floor /> }, ...(['locations', 'products', 'packagings', 'units', 'vehicle-types', 'routes'] as MasterDataResource[]).map(resource => ({ path: `/app/master-data/${resource}`, element: <MasterDataPage resource={resource} /> })), { path: '/app/issues', element: <IssueList /> }, { path: '/app/issues/:id', element: <IssueDetail /> }, { path: '/app/audits', element: <AuditList /> }, { path: '/app/audits/:id', element: <AuditDetail /> }, { path: '/app/invoices', element: <InvoiceList /> }, { path: '/app/invoices/:id', element: <InvoiceDetail /> }, { path: '/app/ctes', element: <CteList /> }, { path: '/app/ctes/:id', element: <CteDetail /> }, { path: '/app/contracts', element: <ContractList /> }, { path: '/app/contracts/:id', element: <ContractDetail /> }, { path: '/app/demands', element: <ListPage kind="demands" /> }, { path: '/app/demands/new', element: <DemandWizard /> }, { path: '/app/demands/:id/edit', element: <DemandWizard /> }, { path: '/app/demands/:id', element: <DetailPage /> }, { path: '/app/demands/:id/proposals', element: <ReceivedPage /> }] }] },
    { element: <ProtectedRoute profileType="CARRIER" />, children: [{ element: <AppLayout />, children: [{ path: '/carrier/company', element: <CompanyPage /> }, { path: '/carrier/chat', element: <ChatPage /> }, { path: '/carrier/issues', element: <IssueList carrier /> }, { path: '/carrier/issues/:id', element: <IssueDetail carrier /> }, { path: '/carrier/invoices', element: <InvoiceList carrier /> }, { path: '/carrier/invoices/new', element: <InvoiceForm /> }, { path: '/carrier/invoices/:id/edit', element: <InvoiceForm /> }, { path: '/carrier/invoices/:id', element: <InvoiceDetail carrier /> }, { path: '/carrier/profile', element: <MyProfile /> }, { path: '/carrier/help', element: <HelpPage /> }, { path: '/carrier/notifications', element: <NotificationsPage /> }, { path: '/carrier', element: <DashboardPage /> }, { path: '/carrier/documents', element: <CteList carrier /> }, { path: '/carrier/documents/:id', element: <CteDetail carrier /> }, { path: '/carrier/contracts', element: <ContractList carrier /> }, { path: '/carrier/contracts/:id', element: <ContractDetail carrier /> }, { path: '/carrier/opportunities', element: <ListPage kind="opportunities" /> }, { path: '/carrier/opportunities/:id', element: <DetailPage carrier /> }, { path: '/carrier/opportunities/:id/proposal', element: <ProposalForm /> }, { path: '/carrier/proposals', element: <ListPage kind="proposals" /> }] }] },
    { element: <ProtectedRoute profileType="ADMIN" />, children: [{ element: <AppLayout />, children: [
      { path: '/admin/users', element: <AdminUsers /> }, { path: '/admin/companies', element: <AdminCompanies /> }, ...(['integrations', 'logs', 'permissions'] as const).map(kind => ({ path: `/admin/${kind}`, element: <AdminPanels kind={kind} /> })), { path: '/admin/profile', element: <MyProfile /> }, { path: '/admin/help', element: <HelpPage /> }, { path: '/admin/notifications', element: <NotificationsPage /> }, { path: '/admin', element: <MasterDataPage resource="units" /> },
      { path: '/admin/vehicle-implements', element: <MasterDataPage resource="vehicle-implements" /> },
      { path: '/admin/vehicle-types', element: <MasterDataPage resource="vehicle-types" /> },
    ] }] },
  ] },
])
