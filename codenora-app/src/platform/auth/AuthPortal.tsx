/**
 * SMART ZERO Platform — Unified Authentication & Guest Access Portal
 * Feature F-20: Unified App Shell & Routing
 */

import React, { useState, useRef } from "react";
import type { UserProfile } from "../api/authApi";
import { usePlatformAuth } from "../context/PlatformAuthContext";
import { useRouter } from "../router/useRouter";
import { resolveDomOwnership } from "../utils/domOwnership";
import { IconAlert } from "../../components/icons/PlatformIcons";
import { glassSurfaceStyle, SZ_GLASS } from "../constants/liquidGlass";

export interface AuthPortalProps {
  initialTab?: "login" | "register" | "guest";
  initialRoomCode?: string;
  portalRole?: "teacher" | "student" | "personal";
  onSuccess?: (user: UserProfile, token: string) => void;
  className?: string;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const AuthPortal: React.FC<AuthPortalProps> = ({
  initialTab = "login",
  initialRoomCode = "",
  portalRole,
  onSuccess,
  className = "",
  ownerDocument,
  ownerWindow,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { doc } = resolveDomOwnership(containerRef.current, ownerDocument, ownerWindow);

  const { login, register, guestJoin } = usePlatformAuth();
  const { navigate } = useRouter();

  const [activeTab, setActiveTab] = useState<"login" | "register" | "guest">(initialTab);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Login form state
  const [loginEmail, setLoginEmail] = useState<string>("");
  const [loginPassword, setLoginPassword] = useState<string>("");

  // Register form state
  const [regName, setRegName] = useState<string>("");
  const [regEmail, setRegEmail] = useState<string>("");
  const [regPassword, setRegPassword] = useState<string>("");
  const [regRole, setRegRole] = useState<"teacher" | "student" | "personal">(portalRole || "personal");

  // Guest join form state
  const [guestName, setGuestName] = useState<string>("");
  const [guestCode, setGuestCode] = useState<string>(initialRoomCode);

  const formatRoomCode = (raw: string): string => {
    const cleaned = raw.toUpperCase().replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, "");
    if (cleaned.length <= 3) return cleaned;
    return `${cleaned.slice(0, 3)}-${cleaned.slice(3, 6)}`;
  };

  const handleGuestCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setGuestCode(formatRoomCode(e.target.value));
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      const res = await login(loginEmail, loginPassword);
      onSuccess?.(res.user, res.token);
      if (res.user.role === "teacher" || res.user.role === "admin") {
        navigate("/teacher");
      } else if (res.user.role === "student") {
        navigate("/student");
      } else {
        navigate("/");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Login failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      const res = await register({
        name: regName,
        email: regEmail,
        password: regPassword,
        role: regRole,
      });
      onSuccess?.(res.user, res.token);
      if (res.user.role === "teacher" || res.user.role === "admin") {
        navigate("/teacher");
      } else if (res.user.role === "student") {
        navigate("/student");
      } else {
        navigate("/");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      const res = await guestJoin(guestName, guestCode);
      onSuccess?.(res.user, res.token);
      navigate("/student");
    } catch (err: any) {
      setErrorMessage(err?.message || "Could not join classroom. Please check room code.");
    } finally {
      setLoading(false);
    }
  };

  const portalTitle =
    portalRole === "teacher"
      ? "Teacher Portal"
      : portalRole === "student"
        ? "Student Portal"
        : portalRole === "personal"
          ? "Personal Account"
          : "SMART ZERO";

  const portalSubtitle =
    portalRole === "teacher"
      ? "Sign in or register to manage lessons, classes, and live sessions"
      : portalRole === "student"
        ? "Sign in, register, or join a live classroom with a code"
        : portalRole === "personal"
          ? "Sign in or register to sync your personal notebook library"
          : "Sign in as a Teacher, Student, or Personal User";

  return (
    <div
      ref={containerRef}
      className={`auth-portal-wrapper ${className}`}
      data-testid="auth-portal"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100%",
        padding: "32px 16px",
        background: SZ_GLASS.stageBg,
        fontFamily: SZ_GLASS.fontSans,
      }}
    >
      <div
        className="sz-glass-modal"
        style={{
          ...glassSurfaceStyle("modal"),
          width: "100%",
          maxWidth: "440px",
          borderRadius: SZ_GLASS.radiusLg,
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "28px 28px 20px",
            textAlign: "center",
            borderBottom: "1px solid var(--sz-glass-border-ambient)",
          }}
        >
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "14px",
              background:
                "linear-gradient(145deg, rgba(59, 130, 246, 0.96), rgba(29, 78, 216, 1))",
              boxShadow:
                "0 10px 22px -6px rgba(37, 99, 235, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.45)",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "22px",
              fontWeight: 800,
              margin: "0 auto 12px",
            }}
          >
            0
          </div>
          <h2
            style={{
              margin: "0 0 4px",
              fontSize: "20px",
              fontWeight: 800,
              color: SZ_GLASS.textPrimary,
              letterSpacing: "-0.02em",
            }}
          >
            {portalTitle}
          </h2>
          <p style={{ margin: 0, fontSize: "13px", color: SZ_GLASS.textMuted }}>
            {portalSubtitle}
          </p>
        </div>

        {/* Tab Navigation */}
        <div
          style={{
            display: "flex",
            background: "var(--sz-glass-bg-control)",
            padding: "6px",
            borderBottom: "1px solid var(--sz-glass-border-ambient)",
            gap: "4px",
          }}
        >
          <button
            type="button"
            data-testid="auth-tab-login"
            onClick={() => {
              setActiveTab("login");
              setErrorMessage(null);
            }}
            className={activeTab === "login" ? "sz-glass-interactive is-active" : "sz-glass-control"}
            style={{
              flex: 1,
              padding: "8px 12px",
              fontSize: "13px",
              fontWeight: 600,
              borderRadius: "10px",
              cursor: "pointer",
              color: activeTab === "login" ? SZ_GLASS.accent : SZ_GLASS.textMuted,
              ...(activeTab === "login" ? {} : { background: "transparent", border: "1px solid transparent", boxShadow: "none" }),
            }}
          >
            Sign In
          </button>

          <button
            type="button"
            data-testid="auth-tab-register"
            onClick={() => {
              setActiveTab("register");
              setErrorMessage(null);
            }}
            className={activeTab === "register" ? "sz-glass-interactive is-active" : "sz-glass-control"}
            style={{
              flex: 1,
              padding: "8px 12px",
              fontSize: "13px",
              fontWeight: 600,
              borderRadius: "10px",
              cursor: "pointer",
              color: activeTab === "register" ? SZ_GLASS.accent : SZ_GLASS.textMuted,
              ...(activeTab === "register" ? {} : { background: "transparent", border: "1px solid transparent", boxShadow: "none" }),
            }}
          >
            Register
          </button>

          {portalRole !== "teacher" && portalRole !== "personal" && (
            <button
              type="button"
              data-testid="auth-tab-guest"
              onClick={() => {
                setActiveTab("guest");
                setErrorMessage(null);
              }}
              className={activeTab === "guest" ? "sz-glass-interactive is-active" : "sz-glass-control"}
              style={{
                flex: 1,
                padding: "8px 12px",
                fontSize: "13px",
                fontWeight: 600,
                borderRadius: "10px",
                cursor: "pointer",
                color: activeTab === "guest" ? SZ_GLASS.accent : SZ_GLASS.textMuted,
                ...(activeTab === "guest" ? {} : { background: "transparent", border: "1px solid transparent", boxShadow: "none" }),
              }}
            >
              Join with Code
            </button>
          )}
        </div>

        {/* Content Body */}
        <div style={{ padding: "24px 28px" }}>
          {/* Error Banner */}
          {errorMessage && (
            <div
              data-testid="auth-error-banner"
              style={{
                padding: "10px 14px",
                backgroundColor: "#fef2f2",
                border: "1px solid #fecaca",
                borderRadius: "10px",
                color: "#b91c1c",
                fontSize: "13px",
                fontWeight: 500,
                marginBottom: "16px",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <IconAlert size={14} color="#b91c1c" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Loading Indicator */}
          {loading && (
            <div
              data-testid="auth-loading-indicator"
              style={{
                textAlign: "center",
                padding: "8px",
                fontSize: "13px",
                color: "#2563eb",
                fontWeight: 600,
                marginBottom: "12px",
              }}
            >
              Processing...
            </div>
          )}

          {/* Tab 1: Login */}
          {activeTab === "login" && (
            <form data-testid="auth-login-form" onSubmit={handleLoginSubmit}>
              <div style={{ marginBottom: "16px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#334155",
                    marginBottom: "6px",
                  }}
                >
                  Email Address
                </label>
                <input
                  data-testid="auth-login-email-input"
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="name@institution.edu"
                  required
                  className="sz-glass-input"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    fontSize: "14px",
                    borderRadius: "10px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginBottom: "20px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#334155",
                    marginBottom: "6px",
                  }}
                >
                  Password
                </label>
                <input
                  data-testid="auth-login-password-input"
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="sz-glass-input"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    fontSize: "14px",
                    borderRadius: "10px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <button
                type="submit"
                data-testid="auth-login-submit-btn"
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "12px",
                  fontSize: "14px",
                  fontWeight: 600,
                  color: "#ffffff",
                  backgroundColor: "#2563eb",
                  border: "none",
                  borderRadius: "10px",
                  cursor: loading ? "not-allowed" : "pointer",
                  boxShadow: "0 2px 4px rgba(37, 99, 235, 0.2)",
                }}
              >
                Sign In
              </button>
            </form>
          )}

          {/* Tab 2: Register */}
          {activeTab === "register" && (
            <form data-testid="auth-register-form" onSubmit={handleRegisterSubmit}>
              <div style={{ marginBottom: "14px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#334155",
                    marginBottom: "6px",
                  }}
                >
                  Full Name
                </label>
                <input
                  data-testid="auth-register-name-input"
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Your full name"
                  required
                  className="sz-glass-input"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    fontSize: "14px",
                    borderRadius: "10px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#334155",
                    marginBottom: "6px",
                  }}
                >
                  Email Address
                </label>
                <input
                  data-testid="auth-register-email-input"
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="ada@lovelace.org"
                  required
                  className="sz-glass-input"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    fontSize: "14px",
                    borderRadius: "10px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#334155",
                    marginBottom: "6px",
                  }}
                >
                  Password (min 8 chars)
                </label>
                <input
                  data-testid="auth-register-password-input"
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={8}
                  className="sz-glass-input"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    fontSize: "14px",
                    borderRadius: "10px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginBottom: "20px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#334155",
                    marginBottom: "6px",
                  }}
                >
                  Role
                </label>
                <select
                  data-testid="auth-register-role-select"
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value as "teacher" | "student" | "personal")}
                  className="sz-glass-input"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    fontSize: "14px",
                  }}
                >
                  <option value="personal">Personal User</option>
                  <option value="teacher">Teacher / Instructor</option>
                  <option value="student">Student</option>
                </select>
              </div>

              <button
                type="submit"
                data-testid="auth-register-submit-btn"
                disabled={loading}
                className="sz-glass-button sz-glass-button--primary"
                style={{
                  width: "100%",
                  padding: "12px",
                  fontSize: "14px",
                  borderRadius: "12px",
                }}
              >
                Create Account
              </button>
            </form>
          )}

          {/* Tab 3: Guest Student Instant Join */}
          {activeTab === "guest" && (
            <form data-testid="auth-guest-form" onSubmit={handleGuestSubmit}>
              <div style={{ marginBottom: "14px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#334155",
                    marginBottom: "6px",
                  }}
                >
                  Your Name
                </label>
                <input
                  data-testid="auth-guest-name-input"
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="e.g. Grace Hopper"
                  required
                  className="sz-glass-input"
                  style={{
                    padding: "10px 12px",
                    fontSize: "14px",
                  }}
                />
              </div>

              <div style={{ marginBottom: "20px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: SZ_GLASS.textSecondary,
                    marginBottom: "6px",
                  }}
                >
                  6-Character Room Code
                </label>
                <input
                  data-testid="auth-guest-code-input"
                  type="text"
                  value={guestCode}
                  onChange={handleGuestCodeChange}
                  placeholder="XXX-XXX"
                  maxLength={7}
                  required
                  className="sz-glass-input"
                  style={{
                    padding: "12px",
                    fontSize: "18px",
                    fontWeight: 700,
                    textAlign: "center",
                    letterSpacing: "0.12em",
                    fontFamily: SZ_GLASS.fontMono,
                    borderRadius: "12px",
                  }}
                />
              </div>

              <button
                type="submit"
                data-testid="auth-guest-submit-btn"
                disabled={loading || !guestName.trim() || guestCode.length < 6}
                className="sz-glass-button sz-glass-button--primary"
                style={{
                  width: "100%",
                  padding: "12px",
                  fontSize: "14px",
                  borderRadius: "12px",
                }}
              >
                Join Classroom
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
