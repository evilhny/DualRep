
/* =========================
   SHARED TYPES
========================= */

export type AppUser = "Icefox" | "Damian" | "Odin";

export const APP_USERS: AppUser[] = ["Icefox", "Damian", "Odin"];

/* =========================
   SHARED HELPERS
========================= */

async function getError(response: Response): Promise<string> {
  try {
    const data = await response.json();
    return data.error || "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

/* =========================
   AUTHENTICATION
========================= */

export interface AuthResponse {
  user: AppUser;
}

export interface AuthStatusResponse {
  setupRequired: boolean;
}

// Check whether the username needs first-time password setup.
export async function checkUsername(
  username: AppUser
): Promise<AuthStatusResponse> {
  const response = await fetch("/api/auth/status", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username: username.toLowerCase() }),
  });

  if (!response.ok) {
    throw new Error(await getError(response));
  }

  return response.json();
}

// Check whether an existing session is valid.
export async function getCurrentUser(): Promise<AppUser | null> {
  const response = await fetch("/api/auth/me", {
    credentials: "same-origin",
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error("Could not verify login session.");
  }

  const data: AuthResponse = await response.json();
  return data.user;
}

// Log in using username and password.
export async function login(
  username: AppUser,
  password: string
): Promise<AuthResponse> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username: username.toLowerCase(), password }),
  });

  if (!response.ok) {
    let error: { error?: string; setupRequired?: boolean } = {};

    try {
      error = await response.json();
    } catch {
      throw new Error("Login failed.");
    }

    if (error.setupRequired) {
      throw new Error("PASSWORD_NOT_SET");
    }

    throw new Error(error.error || "Login failed.");
  }

  return response.json();
}

// Create a password for a username that has no password yet.
export async function setupPassword(
  username: AppUser,
  password: string
): Promise<AuthResponse> {
  const response = await fetch("/api/auth/setup", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username: username.toLowerCase(), password }),
  });

  if (!response.ok) {
    throw new Error(await getError(response));
  }

  return response.json();
}

// Explicitly log out.
export async function logout(): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error("Could not log out.");
  }
}

/* =========================
   DASHBOARD
========================= */

export interface WeeklyUserData {
  total: number;
  types: Record<string, number>;
}

export interface DailyRepData {
  date: string;
  Icefox: number;
  Damian: number;
  Odin: number;
  restDays?: Record<AppUser, boolean>;
}

// All-time personal records for the authenticated user.
export interface PersonalBests {
  daily: {
    reps: number;
    date: string | null;
  };
  weekly: {
    reps: number;
    startDate: string | null;
    endDate: string | null;
  };
}

export interface DashboardData {
  today: Record<AppUser, number>;
  week: Record<AppUser, WeeklyUserData>;
  streaks: Record<AppUser, number>;
  last7Days: DailyRepData[];
  personalBests: PersonalBests;
}

export async function getDashboard(): Promise<DashboardData> {
  const response = await fetch("/api/dashboard", {
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error("Could not load dashboard data.");
  }

  return response.json();
}

/* =========================
   REST DAYS
========================= */

// Mark today as a rest day for the logged-in user.
export async function markTodayRestDay(): Promise<void> {
  const response = await fetch("/api/rest-days/today", {
    method: "POST",
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error(await getError(response));
  }
}

// Undo today's rest day for the logged-in user.
export async function undoTodayRestDay(): Promise<void> {
  const response = await fetch("/api/rest-days/today", {
    method: "DELETE",
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error(await getError(response));
  }
}

/* =========================
   PUSH-UP LOGGING
========================= */

export type PushupType =
  | "Regular"
  | "Diamond"
  | "Wide"
  | "Clap"
  | "Finger";

export interface PushupSet {
  type: PushupType;
  reps: number;
}

export async function logPushupSets(sets: PushupSet[]) {
  const response = await fetch("/api/sets", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sets }),
  });

  if (!response.ok) {
    throw new Error(await getError(response));
  }

  return response.json();
}

/* =========================
   MONTH VIEW
========================= */

// Individual push-up set returned by the monthly API.
export interface MonthSet {
  id: number;
  type: PushupType;
  reps: number;
}

// Individual sets grouped by user for each calendar date.
export type MonthDailySets = Record<AppUser, MonthSet[]>;

export interface MonthData {
  year: number;
  month: number;

  // Daily rep totals grouped by user and date.
  data: Record<AppUser, Record<string, number>>;

  // Manual rest days grouped by user.
  restDays: Record<AppUser, string[]>;

  // Individual sets grouped by date and user.
  sets: Record<string, MonthDailySets>;
}

export async function getMonth(
  year: number,
  month: number
): Promise<MonthData> {
  const response = await fetch(
    `/api/month?year=${year}&month=${month}`,
    {
      credentials: "same-origin",
    }
  );

  if (!response.ok) {
    throw new Error("Could not load month data.");
  }

  return response.json();
}

/* =========================
   DISCORD NOTIFICATION SETTINGS
========================= */

export interface NotificationSettings {
  reminderEnabled: boolean;
  reminderTime: string;
  reminderDays: number[];
  partnerSetEnabled: boolean;
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  const response = await fetch("/api/notifications/settings", {
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error(await getError(response));
  }

  return response.json();
}

export async function saveNotificationSettings(
  settings: NotificationSettings
): Promise<NotificationSettings> {
  const response = await fetch("/api/notifications/settings", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });

  if (!response.ok) {
    throw new Error(await getError(response));
  }

  return response.json();
}

export async function sendTestDiscordDm(): Promise<{
  sent: boolean;
  cooldownSeconds: number;
}> {
  const response = await fetch("/api/notifications/test", {
    method: "POST",
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error(await getError(response));
  }

  return response.json();
}
