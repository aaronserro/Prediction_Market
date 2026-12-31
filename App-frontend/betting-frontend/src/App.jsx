import { useLayoutEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigationType } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import Login from './auth/Login.jsx';
import Signup from './auth/Signup.jsx';
import ForgotPassword from './auth/ForgotPassword.jsx';
import ResetPassword from './auth/ResetPassword.jsx';
import VerifyEmail from './auth/VerifyEmail.jsx';
import Dashboard from './dashboard/Dashboard.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { AdminRoute, GuestRoute } from './components/ProtectedRoute.jsx';
import Navbar from './components/Navbar.jsx';
import StarryBackground from './components/StarryBackground.jsx';
import MobileSplash from './components/MobileSplash.jsx';
import Settings from './dashboard/Settings.jsx';
import Wallet from './dashboard/Wallet.jsx';
import AdminDashboard from './dashboard/admin/AdminDashboard.jsx';
import AdminFundRequests from './dashboard/admin/AdminFundRequsts.jsx';
import AdminCreateUser from './dashboard/admin/AdminCreateUser.jsx';
import MarketsEvents from './dashboard/admin/MarketsEvents.jsx';
import AdminMarketEdit from './dashboard/admin/AdminMarketEdit.jsx';
import Markets from './pages/Markets.jsx';
import PortfolioPage from './pages/PortfolioPage.jsx';
import RootRedirect from './components/RootRedirect.jsx';
import LandingPage from './components/LandingPage.jsx';
import { useAuth } from './auth/AuthContext.jsx';
import MarketDetail from './pages/MarketDetail.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Terms from './pages/Terms.jsx';
import Privacy from './pages/Privacy.jsx';
import Support from './pages/Support.jsx';
import StormTest from './pages/StormTest.jsx';
import { ThemeProvider } from './lib/theme.jsx';
import { WalletProvider } from './lib/wallet.jsx';
import { useSideNav, useSidebarOpen } from './lib/useSideNav.js';

function HomeRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (user) {
    return <RootRedirect />;
  }

  return <LandingPage />;
}
/** A new page opens at its top; Back and Forward keep the position the browser restores. */
function ScrollToTop() {
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (navigation !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navigation]);
  return null;
}
/** Holds the pages, moved over to make room for the sidebar when it shows. */
function Content({ children }) {
  const sideNav = useSideNav();
  const open = useSidebarOpen();
  return (
    <div className={sideNav ? `lg:pl-16 transition-[padding] duration-200 motion-reduce:transition-none ${open ? 'xl:pl-60' : ''}` : undefined}>
      {children}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
    <WalletProvider>
      <div style={{ minHeight: '100vh', width: '100%' }}>
        <ScrollToTop />
        <StarryBackground />
        <MobileSplash />
        <Navbar />
        <Content>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
          <Route path="/signup" element={<GuestRoute><Signup /></GuestRoute>} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          {/* Emailed links: must also work while signed in. */}
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          <Route path="/wallet" element={<ProtectedRoute><Wallet /></ProtectedRoute>} />
          {/* Public: signed-out visitors can browse markets. */}
          <Route path="/markets" element={<Markets />} />
          <Route path="/portfolio" element={<ProtectedRoute><PortfolioPage /></ProtectedRoute>} />
          <Route path="/leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />
          <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="/admin/fund-requests" element={<AdminRoute><AdminFundRequests /></AdminRoute>} />
          <Route path="/admin/create-user" element={<AdminRoute><AdminCreateUser /></AdminRoute>} />
          <Route path="/admin/markets-events" element={<AdminRoute><MarketsEvents /></AdminRoute>} />
          <Route path="/admin/markets/:marketId" element={<AdminRoute><AdminMarketEdit /></AdminRoute>} />
          <Route path="/markets/:marketId" element={<MarketDetail />} />
          {/* Public: linked from the footer and the landing page. */}
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/support" element={<Support />} />
          <Route path="/storm-test" element={<StormTest />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        </Content>
      </div>
    </WalletProvider>
    </AuthProvider>
    </ThemeProvider>
  );
}
