import { createRouter, redirect, RootRoute, Route } from "@tanstack/react-router";
import { lazyRouteComponent } from "@tanstack/react-router";
import { MainLayout } from "@/layouts/MainLayout";
import { isAuthenticated } from "@/store/authStore";

const rootRoute = new RootRoute({
  component: MainLayout,
});

const redirectIfAuthenticated = () => {
  if (isAuthenticated()) {
    throw redirect({ to: "/dashboard" });
  }
};

const redirectIfNotAuthenticated = () => {
  if (!isAuthenticated()) {
    throw redirect({ to: "/login" });
  }
};

const homeRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    // If authenticated, redirect to dashboard, else redirect to login
    if (isAuthenticated()) {
      throw redirect({ to: "/dashboard" });
    } else {
      throw redirect({ to: "/login" });
    }
  },
  component: lazyRouteComponent(() => import("@/pages/LoginPage")),
});

const loginRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/login",
  beforeLoad: redirectIfAuthenticated,
  component: lazyRouteComponent(() => import("@/pages/LoginPage")),
});

const requireAuth = redirectIfNotAuthenticated;

const dashboardRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/dashboard",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/DashboardPage")),
});

const usersRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/users",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/UsersPage")),
});

const masterDataRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/master-data",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/MasterDataPage")),
});

const panchayatPopRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/panchayat-pop",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/PanchayatPopPage")),
});

const supervisorDashboardRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/supervisor-dashboard",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/SupervisorDashboardPage")),
});

const surveyApprovalRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/survey-approval",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/SurveyApprovalPage")),
});

const rightOfWayRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/right-of-way",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/RightOfWayPage")),
});

const rightOfWaySurveyApprovalRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/right-of-way-approval",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/RightOfWaySurveyApprovalPage")),
});

const bulkUploadRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/bulk-upload",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/BulkUploadPage")),
});

const auditLogsRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/audit-logs",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/AuditLogsPage")),
});

const projectsRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/projects",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/ProjectsPage")),
});

const rolesRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "/roles",
  beforeLoad: requireAuth,
  component: lazyRouteComponent(() => import("@/pages/RolesPage")),
});

const notFoundRoute = new Route({
  getParentRoute: () => rootRoute,
  path: "$",
  component: lazyRouteComponent(() => import("@/pages/NotFoundPage")),
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  loginRoute,
  dashboardRoute,
  usersRoute,
  projectsRoute,
  rolesRoute,
  masterDataRoute,
  panchayatPopRoute,
  supervisorDashboardRoute,
  surveyApprovalRoute,
  rightOfWayRoute,
  rightOfWaySurveyApprovalRoute,
  bulkUploadRoute,
  auditLogsRoute,
  notFoundRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

