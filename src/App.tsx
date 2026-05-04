import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppShell } from "@/components/AppShell";
import { InternShell } from "@/components/InternShell";
import { SplashScreen } from "@/components/SplashScreen";
import { useEffect, useState, lazy, Suspense } from "react";

// Code-split route pages so the initial JS bundle stays small.
const Index = lazy(() => import("./pages/Index"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AuthPage = lazy(() => import("./pages/Auth"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Scan = lazy(() => import("./pages/Scan"));

const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const SocietyRegistry = lazy(() => import("./pages/admin/SocietyRegistry"));
const AdminBudgets = lazy(() => import("./pages/admin/AdminBudgets"));
const SecurityLogs = lazy(() => import("./pages/admin/SecurityLogs"));
const GlobalReport = lazy(() => import("./pages/admin/GlobalReport"));
const AdminAuditLogs = lazy(() => import("./pages/admin/AdminAuditLogs"));
const Leaderboard = lazy(() => import("./pages/Leaderboard"));
const NotificationPreferences = lazy(() => import("./pages/NotificationPreferences"));
const Benchmarks = lazy(() => import("./pages/Benchmarks"));
const UniversityDashboard = lazy(() => import("./pages/admin/UniversityDashboard"));
const SocietyFiles = lazy(() => import("./pages/society/SocietyFiles"));
const Threads = lazy(() => import("./pages/society/Threads"));
const ApiKeys = lazy(() => import("./pages/society/ApiKeys"));

const ExecutiveDashboard = lazy(() => import("./pages/society/ExecutiveDashboard"));
const SocietyReport = lazy(() => import("./pages/society/SocietyReport"));
const BudgetsList = lazy(() => import("./pages/society/BudgetsList"));
const BudgetWorkspace = lazy(() => import("./pages/society/BudgetWorkspace"));
const ManageRoles = lazy(() => import("./pages/society/ManageRoles"));
const JoinRequests = lazy(() => import("./pages/society/JoinRequests"));
const TransactionLedger = lazy(() => import("./pages/society/TransactionLedger"));
const FiscalReports = lazy(() => import("./pages/society/FiscalReports"));
const EventsList = lazy(() => import("./pages/society/EventsList"));
const EventDetail = lazy(() => import("./pages/society/EventDetail"));
const TaskBoard = lazy(() => import("./pages/society/TaskBoard"));
const MediaCalendar = lazy(() => import("./pages/society/MediaCalendar"));

const InternTasks = lazy(() => import("./pages/intern/InternTasks"));
const MemberDashboard = lazy(() => import("./pages/MemberDashboard"));

const queryClient = new QueryClient();

// Choose shell based on whether user is purely an Intern.
const ShellSwitch = () => {
  const { roles, loading } = useAuth();
  if (loading) return null;
  const onlyIntern = roles.length > 0 && roles.every((r) => r === "INTERN");
  return onlyIntern ? <InternShell /> : <AppShell />;
};

// Drives the splash screen: shows on first paint and while auth is initializing.
const SplashGate = () => {
  const { loading } = useAuth();
  const [minElapsed, setMinElapsed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMinElapsed(true), 600);
    return () => clearTimeout(t);
  }, []);
  return <SplashScreen show={loading || !minElapsed} />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner richColors closeButton />
      <BrowserRouter>
        <AuthProvider>
          <SplashGate />
          <Suspense fallback={null}>
            <Routes>
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
            <Route path="/scan" element={<ProtectedRoute><Scan /></ProtectedRoute>} />

            <Route element={<ProtectedRoute><ShellSwitch /></ProtectedRoute>}>
              <Route path="/" element={<Index />} />

              {/* Admin */}
              <Route path="/admin/dashboard" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><AdminDashboard /></ProtectedRoute>} />
              <Route path="/admin/societies" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><SocietyRegistry /></ProtectedRoute>} />
              <Route path="/admin/budgets" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><AdminBudgets /></ProtectedRoute>} />
              <Route path="/admin/report" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><GlobalReport /></ProtectedRoute>} />
              <Route path="/admin/security" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><SecurityLogs /></ProtectedRoute>} />
              <Route path="/admin/audit" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><AdminAuditLogs /></ProtectedRoute>} />

              {/* Shared */}
              <Route path="/leaderboard" element={<Leaderboard />} />
              <Route path="/benchmarks" element={<Benchmarks />} />
              <Route path="/settings/notifications" element={<NotificationPreferences />} />
              <Route path="/admin/university" element={<ProtectedRoute allow={["SUPER_ADMIN"]}><UniversityDashboard /></ProtectedRoute>} />
              <Route path="/society/files" element={<ProtectedRoute allow={["PRESIDENT","VP","SECRETARY","EVENT_MANAGER","MEDIA_HEAD","ACCOUNTANT","MEMBER"]}><SocietyFiles /></ProtectedRoute>} />
              <Route path="/society/threads" element={<ProtectedRoute allow={["PRESIDENT","VP","SECRETARY","EVENT_MANAGER","MEDIA_HEAD","ACCOUNTANT","MEMBER"]}><Threads /></ProtectedRoute>} />
              <Route path="/society/api-keys" element={<ProtectedRoute allow={["PRESIDENT","VP"]}><ApiKeys /></ProtectedRoute>} />

              {/* Society */}
              <Route path="/society/executive" element={<ProtectedRoute allow={["PRESIDENT","VP"]}><ExecutiveDashboard /></ProtectedRoute>} />
              <Route path="/society/report" element={<ProtectedRoute allow={["PRESIDENT","VP"]}><SocietyReport /></ProtectedRoute>} />
              <Route path="/society/budgets" element={<ProtectedRoute allow={["PRESIDENT","VP","ACCOUNTANT"]}><BudgetsList /></ProtectedRoute>} />
              <Route path="/society/budgets/:id" element={<ProtectedRoute allow={["PRESIDENT","VP","ACCOUNTANT"]}><BudgetWorkspace /></ProtectedRoute>} />
              <Route path="/society/events" element={<ProtectedRoute allow={["PRESIDENT","VP","EVENT_MANAGER","SECRETARY","MEDIA_HEAD","ACCOUNTANT","MEMBER"]}><EventsList /></ProtectedRoute>} />
              <Route path="/society/events/:id" element={<ProtectedRoute allow={["PRESIDENT","VP","EVENT_MANAGER","SECRETARY","MEDIA_HEAD","ACCOUNTANT","MEMBER"]}><EventDetail /></ProtectedRoute>} />
              <Route path="/society/tasks" element={<ProtectedRoute allow={["PRESIDENT","VP","SECRETARY","EVENT_MANAGER"]}><TaskBoard /></ProtectedRoute>} />
              <Route path="/society/media" element={<ProtectedRoute allow={["PRESIDENT","VP","MEDIA_HEAD"]}><MediaCalendar /></ProtectedRoute>} />
              <Route path="/society/roles" element={<ProtectedRoute allow={["PRESIDENT","VP"]}><ManageRoles /></ProtectedRoute>} />
              <Route path="/society/requests" element={<ProtectedRoute allow={["PRESIDENT","VP"]}><JoinRequests /></ProtectedRoute>} />

              {/* Finance */}
              <Route path="/society/finance" element={<ProtectedRoute allow={["ACCOUNTANT"]}><BudgetsList /></ProtectedRoute>} />
              <Route path="/society/transactions" element={<ProtectedRoute allow={["ACCOUNTANT"]}><TransactionLedger /></ProtectedRoute>} />
              <Route path="/society/reports" element={<ProtectedRoute allow={["ACCOUNTANT"]}><FiscalReports /></ProtectedRoute>} />

              {/* Intern */}
              <Route path="/intern/tasks" element={<ProtectedRoute allow={["INTERN"]}><InternTasks /></ProtectedRoute>} />
              <Route path="/intern" element={<Navigate to="/intern/tasks" replace />} />

              {/* Member */}
              <Route path="/member" element={<MemberDashboard />} />
            </Route>

            <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
