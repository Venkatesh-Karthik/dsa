/**
 * SMART ZERO Platform — Master App Shell Types
 */

export type AppExperienceMode = "home" | "teacher" | "student" | "whiteboard";

export interface AppUserProfile {
  id: string;
  name: string;
  email?: string;
  role: "teacher" | "student" | "personal" | "admin";
  token?: string;
  isGuest?: boolean;
}

export interface AppShellProps {
  initialMode?: AppExperienceMode;
  initialRoomCode?: string;
  currentUser?: AppUserProfile | null;
  apiBaseUrl?: string;
  wsBaseUrl?: string;
  className?: string;
  ownerDocument?: Document;
  ownerWindow?: Window;
}
