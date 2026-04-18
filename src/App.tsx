import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";

import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import AuthPage from "./pages/Auth";
import Onboarding from "./pages/Onboarding";

import AdminDashboard from "./pages/admin/AdminDashboard";
import SocietyRegistry from "./pages/admin/SocietyRegistry";
import AdminBudgets from "./pages/admin/AdminBudgets";
import SecurityLogs from "./pages/admin/SecurityLogs";

import ExecutiveDashboard from "./pages/society/ExecutiveDashboard";
import BudgetsList from "./pages/society/BudgetsList";
import BudgetWorkspace from "./pages/society/BudgetWorkspace";
import ManageRoles from "./pages/society/ManageRoles";
import JoinRequests from "./pages/society/JoinRequests";
import TransactionLedger from "./pages/society/TransactionLedger";
import FiscalReports from "./pages/society/FiscalReports";

import MemberDashboard from "./pages/MemberDashboard";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner richColors closeButton />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />

            <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
              <Route path="/" element={<Index />} />

              {/* Admin */}
              <Route path="/admin/dashboard" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><AdminDashboard /></ProtectedRoute>} />
              <Route path="/admin/societies" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><SocietyRegistry /></ProtectedRoute>} />
              <Route path="/admin/budgets" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><AdminBudgets /></ProtectedRoute>} />
              <Route path="/admin/security" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><SecurityLogs /></ProtectedRoute>} />

              {/* Society */}
              <Route path="/society/executive" element={<ProtectedRoute allow={["PRESIDENT","VP"]}><ExecutiveDashboard /></ProtectedRoute>} />
              <Route path="/society/budgets" element={<ProtectedRoute allow={["PRESIDENT","VP","ACCOUNTANT"]}><BudgetsList /></ProtectedRoute>} />
              <Route path="/society/budgets/:id" element={<ProtectedRoute allow={["PRESIDENT","VP","ACCOUNTANT"]}><BudgetWorkspace /></ProtectedRoute>} />
              <Route path="/society/roles" element={<ProtectedRoute allow={["PRESIDENT","VP"]}><ManageRoles /></ProtectedRoute>} />
              <Route path="/society/requests" element={<ProtectedRoute allow={["PRESIDENT","VP"]}><JoinRequests /></ProtectedRoute>} />

              {/* Finance */}
              <Route path="/society/finance" element={<ProtectedRoute allow={["ACCOUNTANT"]}><BudgetsList /></ProtectedRoute>} />
              <Route path="/society/transactions" element={<ProtectedRoute allow={["ACCOUNTANT"]}><TransactionLedger /></ProtectedRoute>} />
              <Route path="/society/reports" element={<ProtectedRoute allow={["ACCOUNTANT"]}><FiscalReports /></ProtectedRoute>} />

              {/* Member */}
              <Route path="/member" element={<MemberDashboard />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
