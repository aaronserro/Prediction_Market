import { Routes, Route, Navigate } from 'react-router-dom';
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
import BlogPage from './pages/BlogPage.jsx';
import BlogPost from './pages/BlogPost.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import StormTest from './pages/StormTest.jsx';
import { ThemeProvider } from './lib/theme.jsx';
import { WalletProvider } from './lib/wallet.jsx';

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
export default function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
    <WalletProvider>
      <div style={{ minHeight: '100vh', width: '100%' }}>
        <Navbar />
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
          {/* Public: signed-out visitors browse fixture markets (see FIXTURES.md). */}
          <Route path="/markets" element={<Markets />} />
          <Route path="/blog" element={<BlogPage />} />
          <Route path="/blog/:slug" element={<BlogPost />} />
          <Route path="/portfolio" element={<ProtectedRoute><PortfolioPage /></ProtectedRoute>} />
          <Route path="/leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />
          <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="/admin/fund-requests" element={<AdminRoute><AdminFundRequests /></AdminRoute>} />
          <Route path="/admin/create-user" element={<AdminRoute><AdminCreateUser /></AdminRoute>} />
          <Route path="/admin/markets-events" element={<AdminRoute><MarketsEvents /></AdminRoute>} />
          <Route path="/admin/markets/:marketId" element={<AdminRoute><AdminMarketEdit /></AdminRoute>} />
          <Route path="/markets/:marketId" element={<MarketDetail />} />
          <Route path="/storm-test/:marketId?" element={<StormTest />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </div>
    </WalletProvider>
    </AuthProvider>
    </ThemeProvider>
  );
}
