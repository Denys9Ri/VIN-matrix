import React, { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import LandingRoute, { DemoTour } from './pages/LandingFinalStyled';
import api from './api/axios';
import GoogleAnalytics from './components/analytics/GoogleAnalytics';
import SupportModeBanner from './components/support/SupportModeBanner';
import { WorkspacePending } from './components/layout/WorkspaceMotion';
import { getOnboardingRouteAction } from './components/onboarding/onboardingFlow';
import { sharePendingRead } from './utils/sharePendingRead';

const MainLayout = lazy(() => import('./components/layout/MainLayout'));
const DashboardOnboarding = lazy(() => import('./pages/DashboardOnboarding'));
const UniversalSearch = lazy(() => import('./pages/UniversalSearch'));
const Inventory = lazy(() => import('./pages/InventoryStage6'));
const Settings = lazy(() => import('./pages/Settings'));
const PushNotifications = lazy(() => import('./pages/PushNotifications'));
const Billing = lazy(() => import('./pages/Billing'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const DocumentSettings = lazy(() => import('./pages/DocumentSettings'));
const ServicesSettings = lazy(() => import('./pages/ServicesSettings'));
const DictionarySettings = lazy(() => import('./pages/DictionarySettings'));
const DeliverySettings = lazy(() => import('./pages/DeliverySettingsPro'));
const Login = lazy(() => import('./pages/Login'));
const RegisterOnboarding = lazy(() => import('./pages/RegisterOnboarding'));
const Visits = lazy(() => import('./pages/Visits'));
const StoreOrders = lazy(() => import('./pages/StoreOrders'));
const ClientsCRM = lazy(() => import('./pages/ClientsCRMStage5'));
const AnalyticsWorkspace = lazy(() => import('./pages/AnalyticsWorkspace'));
const Finance = lazy(() => import('./pages/Finance'));
const ActivityJournal = lazy(() => import('./pages/ActivityJournal'));
const Agent = lazy(() => import('./pages/Agent'));
const DataExchange = lazy(() => import('./pages/DataExchange'));
const PartnerClients = lazy(() => import('./pages/PartnerClients'));
const Partners = lazy(() => import('./pages/Partners'));
const Complexes = lazy(() => import('./pages/Complexes'));
const SupplierOrders = lazy(() => import('./pages/SupplierOrders'));
const AttentionAction = lazy(() => import('./pages/AttentionAction'));
const LandingLeads = lazy(() => import('./pages/LandingLeads'));
const SolutionSeoPage = lazy(() => import('./pages/SolutionSeoPage'));
const VisitCrmBridge = lazy(() => import('./components/visits/VisitCrmBridge'));
const VisitDeepLinkBridge = lazy(() => import('./components/visits/VisitDeepLinkBridge'));
const ActivityDock = lazy(() => import('./components/activity/ActivityDock'));
const DocumentDock = lazy(() => import('./components/documents/DocumentDock'));

const allowedWhenBlocked = ['/settings', '/billing', '/onboarding'];
const allowedDuringOnboarding = ['/onboarding', '/settings/delivery'];

const PageLoader = () => <WorkspacePending standalone />;
const readWorkspaceSettings = sharePendingRead(() => api.get('/api/settings/'));
const RouteSettings = createContext(null);

const ProtectedRoute = ({ children }) => {
  const token = localStorage.getItem('access_token');
  const supportMode = localStorage.getItem('support_mode') === 'true';
  const location = useLocation();
  const [checking, setChecking] = useState(true);
  const [accessAllowed, setAccessAllowed] = useState(true);
  const [role, setRole] = useState(null);
  const [billingStatus, setBillingStatus] = useState(null);
  const [onboardingCheck, setOnboardingCheck] = useState(null);
  const [routeSettings, setRouteSettings] = useState(null);
  const navigationKey = location.key;

  useEffect(() => {
    let active = true;
    const checkAccess = async () => {
      if (!token) { setChecking(false); return; }
      try {
        const [settingsRes, onboardingRes] = await Promise.allSettled([
          readWorkspaceSettings(token),
          api.get('/api/onboarding/'),
        ]);
        if (!active) return;
        if (settingsRes.status === 'fulfilled') {
          const data = settingsRes.value.data || {};
          setRouteSettings({ token, navigationKey, data });
          const billing = data.billing || {};
          setRole(data.actual_role || data.account_role || data.role || null);
          setBillingStatus(billing.billing_status || billing.status || data.billing_status || null);
          setAccessAllowed(data.access_allowed !== false);
        } else {
          setAccessAllowed(true);
        }
        setOnboardingCheck({ token, navigationKey, required: onboardingRes.status === 'fulfilled' && onboardingRes.value.data?.onboarding_required === true });
      } catch {
        if (!active) return;
        setAccessAllowed(true);
        setOnboardingCheck({ token, navigationKey, required: false });
      } finally {
        if (active) setChecking(false);
      }
    };
    checkAccess();
    return () => { active = false; };
  }, [token, navigationKey]);

  if (location.pathname === '/') return token ? <Navigate to="/app" replace /> : <LandingRoute />;
  if (!token) return <Navigate to="/login" replace />;
  if (checking) return <PageLoader />;

  const isAllowedRoute = allowedWhenBlocked.some((path) => location.pathname === path || location.pathname.startsWith(path + '/'));
  const isBlockedClient = accessAllowed === false && role === 'client';
  if (!supportMode && isBlockedClient && !isAllowedRoute) return <Navigate to="/billing" replace state={{ billingStatus }} />;

  const isOnboardingRoute = allowedDuringOnboarding.some((path) => location.pathname === path || location.pathname.startsWith(path + '/'));
  const onboardingAction = getOnboardingRouteAction({
    check: onboardingCheck, token, navigationKey, supportMode, isOnboardingRoute,
  });
  if (onboardingAction === 'wait') return <PageLoader />;
  if (onboardingAction === 'redirect') return <Navigate to="/onboarding" replace />;
  return <RouteSettings.Provider value={routeSettings}><SupportModeBanner />{children}</RouteSettings.Provider>;
};

function LegacyLandingRedirect() {
  const location = useLocation();
  return <Navigate to={{ pathname: '/', search: location.search, hash: location.hash }} replace />;
}

function useWorkspaceSettingsForRoute() {
  const token = localStorage.getItem('access_token');
  const navigationKey = useLocation().key;
  const gate = useContext(RouteSettings);
  const gateData = gate?.token === token && gate.navigationKey === navigationKey ? gate.data : null;
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => {
    if (gateData) {
      setSnapshot((current) => current?.token === token && current.settings === gateData ? current : { token, settings: gateData });
      return;
    }
    if (snapshot?.token === token) return;
    let cancelled = false;
    const settle = (settings) => { if (!cancelled) setSnapshot({ token, settings }); };
    readWorkspaceSettings(token)
      .then((res) => settle(res.data || {}))
      .catch(() => settle({}));
    return () => { cancelled = true; };
  }, [token, gateData, snapshot?.token]);
  return gateData || (snapshot?.token === token ? snapshot.settings : null);
}

function VisitsWithCrm() {
  const location = useLocation();
  const settings = useWorkspaceSettingsForRoute();
  if (!settings) return <WorkspacePending />;

  if (settings.company?.business_type === 'store') {
    const params = new URLSearchParams(location.search);
    if (params.get('visit_id') && params.get('open') !== 'board') return <AttentionAction />;
    return <><StoreOrders /><ActivityDock /><DocumentDock /></>;
  }

  return <><Visits settings={settings} /><VisitDeepLinkBridge /><VisitCrmBridge /><ActivityDock /><DocumentDock /></>;
}

function CRMByBusinessType() {
  const settings = useWorkspaceSettingsForRoute();
  if (!settings) return <WorkspacePending />;
  return <><ClientsCRM mode={settings.company?.business_type || 'sto'} /><ActivityDock /></>;
}

function App() {
  return (
    <BrowserRouter>
      <GoogleAnalytics />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/landing" element={<LegacyLandingRedirect />} />
          <Route path="/demo" element={<DemoTour />} />
          <Route path="/crm-dlya-sto" element={<SolutionSeoPage slug="crm-dlya-sto" />} />
          <Route path="/programma-dlya-avtoservisu" element={<SolutionSeoPage slug="programma-dlya-avtoservisu" />} />
          <Route path="/programma-dlya-shynomontazhu" element={<SolutionSeoPage slug="programma-dlya-shynomontazhu" />} />
          <Route path="/oblik-avtozapchastyn" element={<SolutionSeoPage slug="oblik-avtozapchastyn" />} />
          <Route path="/sklad-ta-zakupky-avtozapchastyn" element={<SolutionSeoPage slug="sklad-ta-zakupky-avtozapchastyn" />} />
          <Route path="/naryad-zamovlennya-sto" element={<SolutionSeoPage slug="naryad-zamovlennya-sto" />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<RegisterOnboarding />} />
          <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
          <Route path="/app" element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
            <Route index element={<DashboardOnboarding />} />
          </Route>
          <Route path="/" element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
            <Route index element={<DashboardOnboarding />} />
            <Route path="search" element={<UniversalSearch />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="billing" element={<Billing />} />
            <Route path="settings" element={<Settings />} />
            <Route path="settings/notifications" element={<PushNotifications />} />
            <Route path="settings/ai-agent" element={<Agent />} />
            <Route path="settings/services" element={<ServicesSettings />} />
            <Route path="settings/documents" element={<DocumentSettings />} />
            <Route path="settings/dictionaries" element={<DictionarySettings />} />
            <Route path="settings/delivery" element={<DeliverySettings />} />
            <Route path="visits" element={<VisitsWithCrm />} />
            <Route path="attention" element={<AttentionAction />} />
            <Route path="clients" element={<CRMByBusinessType />} />
            <Route path="analytics" element={<AnalyticsWorkspace />} />
            <Route path="finance" element={<Finance />} />
            <Route path="activity" element={<ActivityJournal />} />
            <Route path="agent" element={<Navigate to="/settings/ai-agent" replace />} />
            <Route path="journal" element={<ActivityJournal />} />
            <Route path="data" element={<DataExchange />} />
            <Route path="partner-clients" element={<PartnerClients />} />
            <Route path="partners" element={<Partners />} />
            <Route path="complexes" element={<Complexes />} />
            <Route path="sales-leads" element={<LandingLeads />} />
            <Route path="crm" element={<CRMByBusinessType />} />
            <Route path="crm/clients" element={<CRMByBusinessType />} />
            <Route path="crm/:tab" element={<CRMByBusinessType />} />
            <Route path="crm/supplier-orders" element={<SupplierOrders />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
