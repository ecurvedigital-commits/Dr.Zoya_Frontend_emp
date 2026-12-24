import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppProvider from "./context/AppProvider";
import { useApp } from "./context/appContext";
import AppLayout from "./layouts/AppLayout";
import SplashScreen from "./pages/SplashScreen";
import LoginScreen from "./pages/LoginScreen";
import PunchScreen from "./pages/PunchScreen";
import Dashboard from "./pages/Dashboard";
import Hrms from "./pages/Hrms";
import Tasks from "./pages/Tasks";
import Expenses from "./pages/Expenses";
import Leaves from "./pages/Leaves";
import Payslips from "./pages/Payslips";
import Inventory from "./pages/Inventory";
import SellProducts from "./pages/SellProducts";
import Appointments from "./pages/Appointments";
import Consultations from "./pages/Consultations";
import Patients from "./pages/Patients";
import PatientDetail from "./pages/PatientDetail";
import { FullScreenLoader } from "./components/Loader";

/** Logged-in users only. */
function RequireAuth({ children }) {
  const { user, booting } = useApp();
  if (booting) return <FullScreenLoader />;
  return user ? children : <Navigate to="/login" replace />;
}

/** Dashboard area opens only while actively punched in (punched out staff must punch in again). */
function RequirePunchIn({ children }) {
  const { todayRecord } = useApp();
  const onDuty = Boolean(todayRecord?.in && !todayRecord?.out);
  return onDuty ? children : <Navigate to="/attendance" replace />;
}

/** Only employees assigned by the Admin can access Inventory stock & consumption. */
function RequireInventoryPermission({ children }) {
  const { user } = useApp();
  return user?.canAccessInventory || user?.canManageInventory ? children : <Navigate to="/dashboard" replace />;
}

/** Only employees assigned by the Admin can access Product Sales. */
function RequireSellPermission({ children }) {
  const { user } = useApp();
  return user?.canSellInventory ? children : <Navigate to="/dashboard" replace />;
}

/** Only employees assigned by the Admin can access Front-Desk Appointments. */
function RequireAppointmentPermission({ children }) {
  const { user } = useApp();
  return user?.canManageAppointments ? children : <Navigate to="/dashboard" replace />;
}

/** Only employees assigned by the Admin can access Patients & Phase Billing. */
function RequirePatientPermission({ children }) {
  const { user } = useApp();
  return user?.canManagePatients ? children : <Navigate to="/dashboard" replace />;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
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
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/leaves" element={<Leaves />} />
            <Route path="/payslips" element={<Payslips />} />
            <Route
              path="/inventory"
              element={
                <RequireInventoryPermission>
                  <Inventory />
                </RequireInventoryPermission>
              }
            />
            <Route
              path="/appointments"
              element={
                <RequireAppointmentPermission>
                  <Appointments />
                </RequireAppointmentPermission>
              }
            />
            <Route
              path="/consultations"
              element={
                <RequireAppointmentPermission>
                  <Consultations />
                </RequireAppointmentPermission>
              }
            />
            <Route
              path="/patients"
              element={
                <RequirePatientPermission>
                  <Patients />
                </RequirePatientPermission>
              }
            />
            <Route
              path="/patients/:id"
              element={
                <RequirePatientPermission>
                  <PatientDetail />
                </RequirePatientPermission>
              }
            />
            <Route
              path="/sell"
              element={
                <RequireSellPermission>
                  <SellProducts />
                </RequireSellPermission>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
