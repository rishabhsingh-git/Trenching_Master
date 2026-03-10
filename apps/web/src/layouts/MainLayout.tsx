import { useMemo, useState } from "react";
import { Link, Outlet, useRouterState, useNavigate } from "@tanstack/react-router";
import { SkipLink } from "@/components/ui/SkipLink";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";
import { ROUTES } from "@/constants/routes";
import { RoleName } from "@/types/roles";
import {
  IconChevronLeft,
  IconChevronRight,
  IconDashboard,
  IconDatabase,
  IconMap,
  IconProject,
  IconRoad,
  IconShield,
  IconUpload,
  IconUsers,
  IconClipboard
} from "@/components/ui/Icons";

export function MainLayout() {
  const { isAuthenticated, user, logout } = useAuth();
  const { location } = useRouterState();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const role = user?.role;
  const navItems = useMemo(
    () => [
      { label: "Dashboard", to: ROUTES.dashboard, icon: IconDashboard },
      {
        label: "Users",
        to: ROUTES.users,
        icon: IconUsers,
        roles: [RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager, RoleName.DistrictManager]
      },
      {
        label: "Projects",
        to: ROUTES.projects,
        icon: IconProject,
        roles: [RoleName.SuperUser, RoleName.ProjectHead]
      },
      {
        label: "Roles",
        to: ROUTES.roles,
        icon: IconShield,
        roles: [RoleName.SuperUser]
      },
      { label: "Master Data", to: ROUTES.masterData, icon: IconDatabase },
      { label: "Panchayat POP", to: ROUTES.panchayatPop, icon: IconMap },
      { label: "Right of Way", to: ROUTES.rightOfWay, icon: IconRoad },
      {
        label: "My Surveys",
        to: ROUTES.supervisorDashboard,
        icon: IconClipboard,
        roles: [RoleName.Supervisor]
      },
      {
        label: "Survey Approvals",
        to: ROUTES.surveyApproval,
        icon: IconShield,
        roles: [RoleName.DistrictManager, RoleName.ProjectManager, RoleName.ProjectHead]
      },
      {
        label: "Bulk Upload",
        to: ROUTES.bulkUpload,
        icon: IconUpload,
        roles: [RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager]
      },
      {
        label: "Audit Logs",
        to: ROUTES.auditLogs,
        icon: IconShield,
        roles: [RoleName.SuperUser, RoleName.ProjectHead, RoleName.ProjectManager]
      }
    ],
    []
  );

  return (
    <div className="min-h-screen bg-neutral-50 text-black dark:bg-black dark:text-white">
      <SkipLink />
      <header className="border-b border-black/10 bg-white/80 backdrop-blur dark:border-white/10 dark:bg-black/60 md:pl-64">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to={ROUTES.home} className="flex items-center gap-3 text-lg font-semibold">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-black text-white dark:bg-white dark:text-black">
              TM
            </span>
            <span>Trenching Master</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <ThemeToggle />
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate({ to: ROUTES.login });
                }}
                className="rounded-full border border-black px-3 py-1 text-sm hover:bg-black hover:text-white dark:border-white dark:hover:bg-white dark:hover:text-black"
              >
                Sign out {user?.username ? `(${user.username})` : ""}
              </button>
            ) : (
              <Link
                to={ROUTES.login}
                className="rounded-full border border-black px-3 py-1 text-sm transition hover:bg-black hover:text-white dark:border-white dark:hover:bg-white dark:hover:text-black"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>
      {isAuthenticated ? (
        <aside
          className={`fixed left-0 top-0 z-40 hidden h-screen flex-col gap-2 border-r border-black/10 bg-white/90 p-4 text-sm shadow-[0_18px_40px_-28px_rgba(0,0,0,0.45)] backdrop-blur dark:border-white/10 dark:bg-black/85 md:flex ${
            collapsed ? "w-20" : "w-64"
          }`}
        >
          <div className="flex items-center justify-between gap-2 px-2 pb-4 pt-2">
            {!collapsed ? (
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-neutral-400">Workspace</p>
                <p className="text-sm font-semibold">{user?.role?.replace(/_/g, " ")}</p>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className="rounded-full border border-black/10 p-2 text-neutral-600 hover:bg-black hover:text-white dark:border-white/10 dark:text-neutral-300 dark:hover:bg-white dark:hover:text-black"
              aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            >
              {collapsed ? <IconChevronRight /> : <IconChevronLeft />}
            </button>
          </div>
          <div className="flex flex-col gap-2">
            {navItems
              .filter((item) => {
                if (!item.roles) return true;
                if (!role) return false;
                // Normalize role comparison - handle both lowercase and uppercase formats
                const normalizedRole = role.toUpperCase();
                return item.roles.some(r => r.toUpperCase() === normalizedRole);
              })
              .map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`flex items-center gap-3 rounded-2xl px-3 py-2 transition ${
                      isActive
                        ? "bg-black text-white dark:bg-white dark:text-black"
                        : "text-neutral-700 hover:bg-black hover:text-white dark:text-neutral-300 dark:hover:bg-white dark:hover:text-black"
                    }`}
                  >
                    <Icon className="shrink-0" />
                    {!collapsed ? <span>{item.label}</span> : null}
                  </Link>
                );
              })}
          </div>
        </aside>
      ) : null}
      <div className={`mx-auto flex w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 ${isAuthenticated ? "md:pl-64" : ""}`}>
        <main id="main-content" className="w-full">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

