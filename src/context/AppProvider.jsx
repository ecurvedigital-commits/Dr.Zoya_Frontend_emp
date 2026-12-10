import { useCallback, useEffect, useMemo, useState } from "react";
import { AppContext } from "./appContext";
import { AUTH_EXPIRED_EVENT, ApiError } from "../api/axios";
import { attendanceApi, authApi } from "../api/services";
import { clearToken, getToken, setToken } from "../api/token";
import { DEFAULT_SHIFT, toRecord } from "../utils/attendance";

export default function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [today, setToday] = useState(null); // data from GET /attendance/today
  const [booting, setBooting] = useState(() => Boolean(getToken()));
  // bumps after every punch so pages refetch their data
  const [version, setVersion] = useState(0);

  const resetSession = useCallback(() => {
    clearToken();
    setUser(null);
    setToday(null);
  }, []);

  const refreshToday = useCallback(async () => {
    const data = await attendanceApi.today();
    setToday(data);
    return data;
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
        setUser(me);
        const t = await attendanceApi.today();
        if (!cancelled) setToday(t);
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

  // Keep user permissions (e.g. canSellInventory) synced live when Admin assigns/unassigns.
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
              prev.name === me.name
            ) {
              return prev;
            }
            return me;
          });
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
      const t = await attendanceApi.today();
      setUser(data.user);
      setToday(t);
      return data.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => {});
    resetSession();
  }, [resetSession]);

  const punchIn = useCallback(
    async (selfieDataUrl) => {
      const { record } = await attendanceApi.punchIn(selfieDataUrl);
      await refreshToday().catch(() => {});
      setVersion((v) => v + 1);
      return toRecord(record);
    },
    [refreshToday],
  );

  const punchOut = useCallback(async () => {
    const { record } = await attendanceApi.punchOut();
    await refreshToday().catch(() => {});
    setVersion((v) => v + 1);
    return toRecord(record);
  }, [refreshToday]);

  const todayRecord = useMemo(() => toRecord(today?.record), [today]);
  const shift = today?.shift || DEFAULT_SHIFT;

  const value = useMemo(
    () => ({
      user,
      booting,
      today,
      todayRecord,
      shift,
      version,
      login,
      logout,
      punchIn,
      punchOut,
      refreshToday,
    }),
    [user, booting, today, todayRecord, shift, version, login, logout, punchIn, punchOut, refreshToday],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
