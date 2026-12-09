import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { loginPath } from "../theme/brandingCache";

const ROUTE_PERMISSION_MAP: Record<string, string> = {
  "/": "dashboard",
  "/upload": "upload",
  "/resume-templates": "upload",
  "/database": "database",
  "/candidates": "evaluation",
  "/evaluation": "evaluation",
  "/jd-match": "jd-match",
  "/job-openings/new": "jobs:create",
  "/interviews": "interviews",
  "/analytics": "analytics",
  "/settings": "settings",
  "/users": "settings",
  "/master-data": "settings",
  "/career-page": "career-page",
  "/audit-log": "audit-log",
};

export const ProtectedRoute: React.FC = () => {
  const location = useLocation();
  const accessToken = localStorage.getItem("access_token");
  const refreshToken = localStorage.getItem("refresh_token");
  const userStr = localStorage.getItem("user");

  if (!accessToken || !refreshToken || !userStr) {
    return <Navigate to={loginPath()} replace />;
  }

  try {
    const user = JSON.parse(userStr);
    const role = String(user.role || "").toLowerCase();
    // Admins, super admins and users without an explicit permission list can open every protected route
    if (role === "admin" || role === "superadmin" || user.is_superadmin || !user.permissions || user.permissions.length === 0) {
      return <Outlet />;
    }

    // The old Interview Dashboard and Client Feedback permissions now open the Interviews page,
    // where interviews are tracked and client feedback is given
    const grantsInterviews = ["interview-dashboard", "client-feedback"].some((p) => user.permissions.includes(p));
    if (grantsInterviews && !user.permissions.includes("interviews")) {
      user.permissions = [...user.permissions, "interviews"];
    }

    const currentPath = location.pathname;
    // Find matching base route
    const matchingRouteKey = Object.keys(ROUTE_PERMISSION_MAP).find(
      (path) => currentPath === path || (path !== "/" && currentPath.startsWith(path))
    );

    if (matchingRouteKey) {
      const requiredPerm = ROUTE_PERMISSION_MAP[matchingRouteKey];
      if (requiredPerm && !user.permissions.includes(requiredPerm)) {
        // Redirect unauthorized user to the first path they actually have permission for
        const allowedPath = Object.keys(ROUTE_PERMISSION_MAP).find(
          (p) => user.permissions.includes(ROUTE_PERMISSION_MAP[p])
        ) || "/";
        
        if (allowedPath !== currentPath) {
          return <Navigate to={allowedPath} replace />;
        }
      }
    }
  } catch (e) {
    console.error("Error evaluating route permissions:", e);
  }

  return <Outlet />;
};
