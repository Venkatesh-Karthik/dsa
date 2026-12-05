/**
 * SMART ZERO Platform — Route and RoleGuard Components
 */

import React, { createContext, useContext, useEffect } from "react";
import type { RouteProps, RoleGuardProps, RouteParams } from "./types";
import { useRouter } from "./useRouter";
import { matchPath } from "./matcher";
import { usePlatformAuth } from "../context/PlatformAuthContext";

export const RouteParamsContext = createContext<RouteParams>({});

export const useParams = (): RouteParams => {
  return useContext(RouteParamsContext);
};

export const Route: React.FC<RouteProps> = ({
  path,
  exact,
  element,
  children,
  component: Component,
}) => {
  const { pathname } = useRouter();

  if (!path) {
    return <>{element || children}</>;
  }

  const match = matchPath(path, pathname, { exact });
  if (!match.matched) {
    return null;
  }

  let content: React.ReactNode = null;
  if (element) {
    content = element;
  } else if (Component) {
    content = <Component params={match.params} />;
  } else if (typeof children === "function") {
    content = children(match.params);
  } else if (children) {
    content = children;
  }

  return (
    <RouteParamsContext.Provider value={match.params}>
      {content}
    </RouteParamsContext.Provider>
  );
};

export const RoleGuard: React.FC<RoleGuardProps> = ({
  allowedRoles,
  children,
  fallback,
  redirectTo,
}) => {
  const { user, isAuthenticated, loading } = usePlatformAuth();
  const { navigate, pathname } = useRouter();

  useEffect(() => {
    if (!loading && (!isAuthenticated || !user)) {
      const target =
        redirectTo || `/login?returnUrl=${encodeURIComponent(pathname)}`;
      navigate(target, { replace: true });
    }
  }, [loading, isAuthenticated, user, navigate, pathname, redirectTo]);

  if (loading) {
    return <div data-testid="auth-loading-spinner">Loading authentication...</div>;
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  if (!allowedRoles.includes(user.role)) {
    return fallback ? (
      <>{fallback}</>
    ) : (
      <div data-testid="auth-forbidden-banner">
        <h3>Access Restricted</h3>
        <p>This section requires {allowedRoles.join(" or ")} privileges.</p>
        <button type="button" onClick={() => navigate("/")}>
          Return to Home
        </button>
      </div>
    );
  }

  return <>{children}</>;
};
