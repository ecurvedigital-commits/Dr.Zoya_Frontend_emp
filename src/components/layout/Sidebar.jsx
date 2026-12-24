import { NavLink } from "react-router-dom";
import Brand, { Avatar } from "../Brand";
import Icon from "../Icon";
import { useApp } from "../../context/appContext";
import useNow from "../../hooks/useNow";
import { formatClock, formatTime, workedMs } from "../../utils/attendance";

const NAV = [
  {
    section: "Main",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
      { to: "/hrms", label: "HRMS", icon: "calendarCheck", badge: "Attendance" },
    ],
  },
  {
    section: "Clinic",
    items: [{ label: "Treatments", icon: "sparkles" }],
  },
  {
    section: "Self service",
    items: [
      { to: "/expenses", label: "My Expenses", icon: "wallet", badge: "Claims" },
      { to: "/leaves", label: "Leave Requests", icon: "plane", badge: "Apply" },
      { to: "/payslips", label: "Payslips", icon: "fileText", badge: "Slips" },
      { label: "Settings", icon: "settings" },
    ],
  },
];

function NavItem({ item, collapsed, index, onNavigate }) {
  const base =
    "group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition-all duration-300";

  if (!item.to) {
    return (
      <div
        className={`${base} cursor-not-allowed text-indigo-100/30 ${collapsed ? "justify-center" : ""}`}
        title={collapsed ? `${item.label} (coming soon)` : undefined}
        aria-disabled="true"
      >
        <Icon name={item.icon} className="h-5 w-5 shrink-0" />
        {!collapsed && (
          <>
            <span className="flex-1 truncate">{item.label}</span>
            <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-200/40">
              Soon
            </span>
          </>
        )}
      </div>
    );
  }

  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      style={{ animationDelay: `${0.05 + index * 0.05}s` }}
      className={({ isActive }) =>
        `animate-slide-left ${base} ${collapsed ? "justify-center" : ""} ${
          isActive
            ? "bg-gradient-to-r from-indigo-500/90 to-violet-500/80 text-white shadow-lg shadow-indigo-900/50"
            : "text-indigo-100/70 hover:bg-white/5 hover:text-white"
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute -left-4 top-1/2 h-7 w-1.5 -translate-y-1/2 rounded-r-full bg-fuchsia-400 shadow-[0_0_12px_rgba(232,121,249,0.8)]" />
          )}
          <Icon name={item.icon} className="h-5 w-5 shrink-0 transition group-hover:scale-110" />
          {!collapsed && (
            <>
              <span className="flex-1 truncate">{item.label}</span>
              {item.badge && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                    isActive ? "bg-white/20 text-white" : "bg-fuchsia-500/15 text-fuchsia-300"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </>
          )}
        </>
      )}
    </NavLink>
  );
}

export default function Sidebar({ collapsed, mobileOpen, onClose, onToggleCollapse }) {
  const { user, todayRecord, taskSummary, logout } = useApp();
  const now = useNow();
  const onDuty = todayRecord?.in && !todayRecord?.out;
  const actionCount = taskSummary?.counts?.actionNeeded || 0;
  let navIndex = 0;

  const navGroups = NAV.map((group) => {
    if (group.section === "Main") {
      return {
        ...group,
        items: [
          ...group.items,
          {
            to: "/tasks",
            label: "My Tasks",
            icon: "fileText",
            badge: actionCount > 0 ? `${actionCount} due` : "Tasks",
          },
        ],
      };
    }
    if (group.section !== "Clinic") return group;
    const items = [];
    if (user?.canManagePatients) {
      items.push({ to: "/patients", label: "Patients", icon: "users", badge: "Billing" });
    }
    if (user?.canManageAppointments) {
      items.push({ to: "/appointments", label: "Appointments", icon: "calendar", badge: "Schedule" });
      items.push({ to: "/consultations", label: "Consultations", icon: "clipboard", badge: "OPD" });
    }
    if (user?.canAccessInventory || user?.canManageInventory) {
      items.push({
        to: "/inventory",
        label: "Inventory",
        icon: "clipboard",
        badge: user?.canManageInventory ? "Manager" : "Stock",
      });
    }
    items.push(...group.items);
    if (user?.canSellInventory) {
      items.push({ to: "/sell", label: "Sell Products", icon: "cart", badge: "POS" });
    }
    return { ...group, items };
  });

  return (
    <>
      {/* mobile backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-sm transition-opacity lg:hidden ${
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden bg-[#0b0a1f] text-white transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "w-[88px]" : "w-[272px]"}`}
      >
        {/* glow */}
        <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-indigo-600/30 blur-[90px]" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-64 w-64 rounded-full bg-fuchsia-600/20 blur-[90px]" />

        <div className={`relative flex items-center px-5 pb-4 pt-6 ${collapsed ? "justify-center" : "justify-between"}`}>
          <Brand dark compact={collapsed} size={40} />
          {!collapsed && (
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl text-indigo-200/60 hover:bg-white/10 lg:hidden"
              aria-label="Close menu"
            >
              <Icon name="x" className="h-5 w-5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="absolute right-3 top-[4.6rem] hidden h-7 w-7 cursor-pointer place-items-center rounded-lg border border-white/10 bg-white/5 text-indigo-200/70 transition hover:bg-white/15 hover:text-white lg:grid"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand" : "Collapse"}
        >
          <Icon name="chevronsLeft" className={`h-3.5 w-3.5 transition-transform duration-500 ${collapsed ? "rotate-180" : ""}`} />
        </button>

        <nav className="scrollbar-thin relative mt-6 flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-4">
          {navGroups.map((group) => (
            <div key={group.section}>
              {!collapsed ? (
                <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.22em] text-indigo-200/35">
                  {group.section}
                </p>
              ) : (
                <div className="mx-auto mb-3 h-px w-8 bg-white/10" />
              )}
              <div className="space-y-1">
                {group.items.map((item) => (
                  <NavItem key={item.label} item={item} collapsed={collapsed} index={navIndex++} onNavigate={onClose} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* today status */}
        {!collapsed && todayRecord && (
          <div className="relative mx-4 mt-4 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/10 to-white/[0.02] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-200/60">Today</span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  onDuty ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10 text-indigo-100/70"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${onDuty ? "animate-pulse bg-emerald-400" : "bg-indigo-200/60"}`} />
                {onDuty ? "On duty" : "Shift done"}
              </span>
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums">
              {formatClock(workedMs(todayRecord, now.getTime()))}
            </p>
            <p className="text-[11px] text-indigo-100/50">
              In {formatTime(todayRecord.in)}
              {todayRecord.out && ` · Out ${formatTime(todayRecord.out)}`}
            </p>
          </div>
        )}

        {/* user */}
        <div className={`relative m-4 flex items-center gap-3 rounded-2xl bg-white/5 p-2.5 ${collapsed ? "flex-col" : ""}`}>
          <Avatar user={user} photo={todayRecord?.selfie} size={38} ring={false} />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{user.name}</p>
              <p className="truncate text-[11px] text-indigo-100/50">{user.employeeId}</p>
            </div>
          )}
          <button
            type="button"
            onClick={logout}
            className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl text-indigo-200/60 transition hover:bg-rose-500/20 hover:text-rose-300"
            title="Logout"
            aria-label="Logout"
          >
            <Icon name="logout" className="h-[18px] w-[18px]" />
          </button>
        </div>
      </aside>
    </>
  );
}
