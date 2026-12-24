import { useCallback, useEffect, useMemo, useState } from "react";
import { AppContext } from "./appContext";
import {
  AUTH_EXPIRED_EVENT,
  ApiError,
  clearSelectedBranchId,
  getSelectedBranchId,
  setSelectedBranchId,
} from "../api/axios";
import { attendanceApi, authApi, tasksApi } from "../api/services";
import { clearToken, getToken, setToken } from "../api/token";
import { DEFAULT_SHIFT, toRecord } from "../utils/attendance";

export default function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [today, setToday] = useState(null); // data from GET /attendance/today
  const [taskSummary, setTaskSummary] = useState(null);
  const [booting, setBooting] = useState(() => Boolean(getToken()));
  const [branchIdState, setBranchIdState] = useState(() => getSelectedBranchId());
  // bumps after every punch/branch switch so pages refetch their data
  const [version, setVersion] = useState(0);

  const resetSession = useCallback(() => {
    clearToken();
    clearSelectedBranchId();
    setBranchIdState("");
    setUser(null);
    setToday(null);
    setTaskSummary(null);
  }, []);

  const refreshToday = useCallback(async () => {
    const data = await attendanceApi.today();
    setToday(data);
    return data;
  }, []);

  const refreshTasks = useCallback(async () => {
    try {
      const data = await tasksApi.my();
      setTaskSummary(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  // Restore the session from a saved token.
  useEffect(() => {
    if (!getToken()) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const { user: me } = await authApi.me();
        if (cancelled) return;
        if (me.role !== "employee") {
          resetSession();
          return;
        }
        const meBranches = me.branches?.length ? me.branches : me.branch ? [me.branch] : [];
        const savedBranch = getSelectedBranchId();
        const validBranch =
          meBranches.find((b) => b.id === savedBranch)?.id || meBranches[0]?.id || "";
        setSelectedBranchId(validBranch);
        setBranchIdState(validBranch);
        setUser(me);
        const [t, myTasks] = await Promise.all([
          attendanceApi.today(),
          tasksApi.my().catch(() => null),
        ]);
        if (!cancelled) {
          setToday(t);
          if (myTasks) setTaskSummary(myTasks);
        }
      } catch {
        if (!cancelled) resetSession();
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resetSession]);

  // Token rejected by the server (expired, password changed, deactivated).
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setToday(null);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  // Keep user permissions & task alerts synced live on focus / interval.
  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    const syncMe = () => {
      authApi
        .me()
        .then(({ user: me }) => {
          if (cancelled || !me || me.role !== "employee") return;
          setUser((prev) => {
            if (!prev) return me;
            if (
              prev.canAccessInventory === me.canAccessInventory &&
              prev.canManageInventory === me.canManageInventory &&
              prev.canSellInventory === me.canSellInventory &&
              prev.maxSaleDiscountPercent === me.maxSaleDiscountPercent &&
              prev.canManageAppointments === me.canManageAppointments &&
              prev.maxAppointmentDiscountPercent === me.maxAppointmentDiscountPercent &&
              prev.canManagePatients === me.canManagePatients &&
              prev.name === me.name &&
              prev.branch?.id === me.branch?.id &&
              JSON.stringify(prev.branches || []) === JSON.stringify(me.branches || [])
            ) {
              return prev;
            }
            return me;
          });
        })
        .catch(() => {});
      tasksApi
        .my()
        .then((d) => {
          if (!cancelled && d) setTaskSummary(d);
        })
        .catch(() => {});
    };
    window.addEventListener("focus", syncMe);
    const id = window.setInterval(syncMe, 30000);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", syncMe);
      window.clearInterval(id);
    };
  }, [user]);

  const login = useCallback(
    async (loginId, password, remember) => {
      const data = await authApi.login({ loginId: loginId.trim(), password, remember });
      if (data.user.role !== "employee") {
        // This app is the employee portal; the admin panel is separate.
        setToken(data.token, false);
        await authApi.logout().catch(() => {});
        clearToken();
        throw new ApiError({
          status: 403,
          code: "ADMIN_NOT_ALLOWED",
          message: "This portal is for employees. Please use the admin panel to sign in as admin.",
        });
      }
      setToken(data.token, remember);
      const meBranches = data.user?.branches?.length
        ? data.user.branches
        : data.user?.branch
          ? [data.user.branch]
          : [];
      const initialBranch = meBranches[0]?.id || "";
      setSelectedBranchId(initialBranch);
      setBranchIdState(initialBranch);
      const [t, myTasks] = await Promise.all([
        attendanceApi.today(),
        tasksApi.my().catch(() => null),
      ]);
      setUser(data.user);
      setToday(t);
      if (myTasks) setTaskSummary(myTasks);
      return data.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => {});
    resetSession();
  }, [resetSession]);

  const punchIn = useCallback(
    async (selfieDataUrl, location) => {
      const { record } = await attendanceApi.punchIn(selfieDataUrl, location);
      await Promise.all([refreshToday().catch(() => {}), refreshTasks().catch(() => {})]);
      setVersion((v) => v + 1);
      return toRecord(record);
    },
    [refreshToday, refreshTasks],
  );

  const punchOut = useCallback(
    async (selfieDataUrl, location) => {
      const { record } = await attendanceApi.punchOut(selfieDataUrl, location);
      await refreshToday().catch(() => {});
      setVersion((v) => v + 1);
      return toRecord(record);
    },
    [refreshToday],
  );

  const branches = useMemo(() => {
    if (user?.branches?.length) return user.branches;
    if (user?.branch) return [user.branch];
    return [];
  }, [user]);

  const activeBranchId = useMemo(() => {
    if (!branches.length) return "";
    return branches.some((b) => b.id === branchIdState) ? branchIdState : branches[0].id;
  }, [branches, branchIdState]);

  useEffect(() => {
    if (activeBranchId && getSelectedBranchId() !== activeBranchId) {
      setSelectedBranchId(activeBranchId);
    }
  }, [activeBranchId]);

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === activeBranchId) || branches[0] || user?.branch || null,
    [branches, activeBranchId, user],
  );

  const selectBranch = useCallback(
    (nextBranchId) => {
      if (!branches.some((b) => b.id === nextBranchId)) return;
      setSelectedBranchId(nextBranchId);
      setBranchIdState(nextBranchId);
      setVersion((v) => v + 1);
    },
    [branches],
  );

  const todayRecord = useMemo(() => toRecord(today?.record), [today]);
  const shift = today?.shift || DEFAULT_SHIFT;

  const value = useMemo(
    () => ({
      user,
      branches,
      activeBranchId,
      activeBranch,
      selectBranch,
      booting,
      today,
      todayRecord,
      taskSummary,
      shift,
      version,
      login,
      logout,
      punchIn,
      punchOut,
      refreshToday,
      refreshTasks,
    }),
    [
      user,
      branches,
      activeBranchId,
      activeBranch,
      selectBranch,
      booting,
      today,
      todayRecord,
      taskSummary,
      shift,
      version,
      login,
      logout,
      punchIn,
      punchOut,
      refreshToday,
      refreshTasks,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
