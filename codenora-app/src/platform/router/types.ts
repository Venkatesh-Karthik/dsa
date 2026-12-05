/**
 * SMART ZERO Platform — Zero-Dependency Client Router Types
 */

export type RouteParams = Record<string, string>;

export interface RouterState {
  pathname: string;
  search: string;
  hash: string;
  params: RouteParams;
  query: URLSearchParams;
}

export interface RouterNavigateOptions {
  replace?: boolean;
}

export interface RouterContextValue extends RouterState {
  navigate: (to: string, options?: RouterNavigateOptions) => void;
  back: () => void;
  forward: () => void;
}

export interface RouteMatch {
  matched: boolean;
  params: RouteParams;
}

export interface RouteProps {
  path?: string;
  exact?: boolean;
  element?: React.ReactNode;
  children?: React.ReactNode | ((params: RouteParams) => React.ReactNode);
  component?: React.ComponentType<any>;
}

export interface RoleGuardProps {
  allowedRoles: ("teacher" | "student" | "personal" | "admin" | "guest")[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
  redirectTo?: string;
}
