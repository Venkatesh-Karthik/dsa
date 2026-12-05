/**
 * SMART ZERO Platform — Shared Platform Auth Context & Identity Provider
 * Feature F-20: Unified App Shell & Routing (Dual-Session Isolation)
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import type {
  UserProfile,
  AuthResponse,
  RegisterPayload,
  GuestJoinResult,
} from "../api/authApi";
import { authApi } from "../api/authApi";
import { resolveDomOwnership } from "../utils/domOwnership";

export interface PlatformAuthContextValue {
  user: UserProfile | null;
  token: string | null;
  role: "teacher" | "student" | "personal" | "admin" | "guest";
  activeRole: "teacher" | "student" | "personal" | "admin" | "guest";
  isAuthenticated: boolean;
  isGuest: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (payload: RegisterPayload) => Promise<AuthResponse>;
  guestJoin: (name: string, sessionCode: string) => Promise<GuestJoinResult>;
  logout: () => Promise<void>;
  switchPersona: (
    persona: "teacher_demo" | "student_demo" | "custom",
    customProfile?: UserProfile,
    customToken?: string,
  ) => void;
  setActiveRole: (role: "teacher" | "student" | "personal" | "admin" | "guest") => void;
}

export const PlatformAuthContext = createContext<PlatformAuthContextValue | null>(null);

export interface PlatformAuthProviderProps {
  children: React.ReactNode;
  ownerDocument?: Document;
  ownerWindow?: Window;
  initialUser?: UserProfile | null;
  initialToken?: string | null;
  initialRole?: "teacher" | "student" | "personal" | "admin" | "guest";
  apiBaseUrl?: string;
}

export const TEACHER_STORAGE_KEY = "smart_zero_teacher_auth";
export const PERSONAL_STORAGE_KEY = "smart_zero_personal_auth";
export const STUDENT_STORAGE_KEY = "smart_zero_student_session";

export const PlatformAuthProvider: React.FC<PlatformAuthProviderProps> = ({
  children,
  ownerDocument,
  ownerWindow,
  initialUser,
  initialToken,
  initialRole,
  apiBaseUrl = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { win } = resolveDomOwnership(containerRef.current, ownerDocument, ownerWindow);

  const [loading, setLoading] = useState<boolean>(false);
  const [activeRole, setActiveRoleState] = useState<"teacher" | "student" | "personal" | "admin" | "guest">(
    () => {
      if (initialRole) return initialRole;
      if (initialUser?.role) return initialUser.role;
      return "guest";
    },
  );

  const [user, setUser] = useState<UserProfile | null>(() => {
    if (initialUser !== undefined) return initialUser;
    try {
      // 1. Try reading teacher auth from localStorage
      const rawTeacher = win?.localStorage?.getItem(TEACHER_STORAGE_KEY);
      if (rawTeacher) {
        const parsed = JSON.parse(rawTeacher);
        if (parsed.user) return parsed.user;
      }
      // 2. Try reading personal auth from localStorage
      const rawPersonal = win?.localStorage?.getItem(PERSONAL_STORAGE_KEY);
      if (rawPersonal) {
        const parsed = JSON.parse(rawPersonal);
        if (parsed.user) return parsed.user;
      }
      // 3. Try reading student session from sessionStorage
      const rawStudent = win?.sessionStorage?.getItem(STUDENT_STORAGE_KEY);
      if (rawStudent) {
        const parsed = JSON.parse(rawStudent);
        if (parsed.profile) return parsed.profile;
      }
    } catch {
      // ignore storage parsing error
    }
    // If no active session, start unauthenticated
    return null;
  });

  const [token, setToken] = useState<string | null>(() => {
    if (initialToken !== undefined) return initialToken;
    try {
      const rawTeacher = win?.localStorage?.getItem(TEACHER_STORAGE_KEY);
      if (rawTeacher) {
        const parsed = JSON.parse(rawTeacher);
        if (parsed.token) return parsed.token;
      }
      const rawPersonal = win?.localStorage?.getItem(PERSONAL_STORAGE_KEY);
      if (rawPersonal) {
        const parsed = JSON.parse(rawPersonal);
        if (parsed.token) return parsed.token;
      }
      const rawStudent = win?.sessionStorage?.getItem(STUDENT_STORAGE_KEY);
      if (rawStudent) {
        const parsed = JSON.parse(rawStudent);
        if (parsed.token) return parsed.token;
      }
    } catch {
      // ignore
    }
    return null;
  });

  // Keep activeRole in sync with user role
  useEffect(() => {
    if (user?.role) {
      setActiveRoleState(user.role);
    }
  }, [user?.role]);

  const setActiveRole = useCallback(
    (role: "teacher" | "student" | "personal" | "admin" | "guest") => {
      setActiveRoleState(role);
      try {
        if (role === "teacher") {
          const rawTeacher = win?.localStorage?.getItem(TEACHER_STORAGE_KEY);
          if (rawTeacher) {
            const parsed = JSON.parse(rawTeacher);
            if (parsed.user) {
              setUser(parsed.user);
              setToken(parsed.token || null);
              return;
            }
          }
        } else if (role === "personal") {
          const rawPersonal = win?.localStorage?.getItem(PERSONAL_STORAGE_KEY);
          if (rawPersonal) {
            const parsed = JSON.parse(rawPersonal);
            if (parsed.user) {
              setUser(parsed.user);
              setToken(parsed.token || null);
              return;
            }
          }
        } else if (role === "student" || role === "guest") {
          const rawStudent = win?.sessionStorage?.getItem(STUDENT_STORAGE_KEY);
          if (rawStudent) {
            const parsed = JSON.parse(rawStudent);
            if (parsed.profile) {
              setUser(parsed.profile);
              setToken(parsed.token || null);
              return;
            }
          }
        }
      } catch {
        // ignore
      }
    },
    [win],
  );

  const login = useCallback(
    async (email: string, password: string): Promise<AuthResponse> => {
      setLoading(true);
      try {
        const result = await authApi.login({ email, password }, apiBaseUrl);
        setUser(result.user);
        setToken(result.token);
        setActiveRoleState(result.user.role);

        try {
          if (result.user.role === "teacher" || result.user.role === "admin") {
            win?.localStorage?.setItem(TEACHER_STORAGE_KEY, JSON.stringify(result));
          } else if (result.user.role === "personal") {
            win?.localStorage?.setItem(PERSONAL_STORAGE_KEY, JSON.stringify(result));
          } else {
            win?.sessionStorage?.setItem(
              STUDENT_STORAGE_KEY,
              JSON.stringify({
                profile: result.user,
                token: result.token,
              }),
            );
          }
        } catch {
          // ignore storage error
        }
        return result;
      } finally {
        setLoading(false);
      }
    },
    [apiBaseUrl, win],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthResponse> => {
      setLoading(true);
      try {
        const result = await authApi.register(payload, apiBaseUrl);
        setUser(result.user);
        setToken(result.token);
        setActiveRoleState(result.user.role);

        try {
          if (result.user.role === "teacher" || result.user.role === "admin") {
            win?.localStorage?.setItem(TEACHER_STORAGE_KEY, JSON.stringify(result));
          } else if (result.user.role === "personal") {
            win?.localStorage?.setItem(PERSONAL_STORAGE_KEY, JSON.stringify(result));
          } else {
            win?.sessionStorage?.setItem(
              STUDENT_STORAGE_KEY,
              JSON.stringify({
                profile: result.user,
                token: result.token,
              }),
            );
          }
        } catch {
          // ignore
        }
        return result;
      } finally {
        setLoading(false);
      }
    },
    [apiBaseUrl, win],
  );

  const guestJoin = useCallback(
    async (name: string, sessionCode: string): Promise<GuestJoinResult> => {
      setLoading(true);
      try {
        const result = await authApi.guestJoin({ name, sessionCode }, apiBaseUrl);
        setUser(result.user);
        setToken(result.token);
        setActiveRoleState("student");

        try {
          win?.sessionStorage?.setItem(
            STUDENT_STORAGE_KEY,
            JSON.stringify({
              profile: result.user,
              sessionState: result.session,
              participant: result.participant,
              token: result.token,
            }),
          );
        } catch {
          // ignore
        }
        return result;
      } finally {
        setLoading(false);
      }
    },
    [apiBaseUrl, win],
  );

  const logout = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      if (token) {
        try {
          await authApi.logout(token, apiBaseUrl);
        } catch {
          // ignore
        }
      }
      setUser(null);
      setToken(null);
      setActiveRoleState("guest");

      try {
        win?.localStorage?.removeItem(TEACHER_STORAGE_KEY);
        win?.localStorage?.removeItem(PERSONAL_STORAGE_KEY);
        win?.sessionStorage?.removeItem(STUDENT_STORAGE_KEY);
      } catch {
        // ignore
      }
    } finally {
      setLoading(false);
    }
  }, [token, apiBaseUrl, win]);

  const switchPersona = useCallback(
    (
      _persona: "teacher_demo" | "student_demo" | "custom",
      customProfile?: UserProfile,
      customToken?: string,
    ) => {
      if (customProfile) {
        setUser(customProfile);
        setToken(customToken || null);
        setActiveRoleState(customProfile.role);
      }
    },
    [],
  );

  const value: PlatformAuthContextValue = useMemo(
    () => ({
      user,
      token,
      role: user?.role || "guest",
      activeRole,
      isAuthenticated: Boolean(user && token),
      isGuest: Boolean(user?.isGuest),
      loading,
      login,
      register,
      guestJoin,
      logout,
      switchPersona,
      setActiveRole,
    }),
    [
      user,
      token,
      activeRole,
      loading,
      login,
      register,
      guestJoin,
      logout,
      switchPersona,
      setActiveRole,
    ],
  );

  return (
    <PlatformAuthContext.Provider value={value}>
      <div ref={containerRef} style={{ display: "contents" }}>
        {children}
      </div>
    </PlatformAuthContext.Provider>
  );
};

export const usePlatformAuth = (): PlatformAuthContextValue => {
  const ctx = useContext(PlatformAuthContext);
  if (!ctx) {
    return {
      user: null,
      token: null,
      role: "guest",
      activeRole: "guest",
      isAuthenticated: false,
      isGuest: false,
      loading: false,
      login: async (email, password) => authApi.login({ email, password }),
      register: async (payload) => authApi.register(payload),
      guestJoin: async (name, sessionCode) =>
        authApi.guestJoin({ name, sessionCode }),
      logout: async () => {},
      switchPersona: () => {},
      setActiveRole: () => {},
    };
  }
  return ctx;
};
