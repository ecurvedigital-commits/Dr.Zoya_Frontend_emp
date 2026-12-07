import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppProvider from "./context/AppProvider";
import { useApp } from "./context/appContext";
import AppLayout from "./layouts/AppLayout";
import SplashScreen from "./pages/SplashScreen";
import LoginScreen from "./pages/LoginScreen";
import PunchScreen from "./pages/PunchScreen";
import Dashboard from "./pages/Dashboard";
import Hrms from "./pages/Hrms";
import Inventory from "./pages/Inventory";
import { FullScreenLoader } from "./components/Loader";

/** Logged-in users only. */
function RequireAuth({ children }) {
  const { user, booting } = useApp();
  if (booting) return <FullScreenLoader />;
  return user ? children : <Navigate to="/login" replace />;
}

/** Dashboard area opens only after today's punch-in (with selfie). */
function RequirePunchIn({ children }) {
  const { todayRecord } = useApp();
  return todayRecord?.in ? children : <Navigate to="/attendance" replace />;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<SplashScreen />} />
          <Route path="/login" element={<LoginScreen />} />
          <Route
            path="/attendance"
            element={
              <RequireAuth>
                <PunchScreen />
              </RequireAuth>
            }
          />
          <Route
            element={
              <RequireAuth>
                <RequirePunchIn>
                  <AppLayout />
                </RequirePunchIn>
              </RequireAuth>
            }
          >
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/hrms" element={<Hrms />} />
            <Route path="/inventory" element={<Inventory />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
