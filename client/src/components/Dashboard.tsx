import type { AppUser } from "../api";
import { useCallback, useEffect, useState } from "react";
import { LogOut, Settings, Moon } from "lucide-react";
import { Chart } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  LineController,
  BarController,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  LineController,
  BarController,
  Tooltip,
  Legend,
  Filler
);
import {
  getDashboard,
  getNotificationSettings,
  getMonth,
  logPushupSets,
  markTodayRestDay,
  undoTodayRestDay,
  type DashboardData,
  type MonthData,
  type PushupSet,
} from "../api";
import LogPushups from "./LogPushups";
import MonthView from "./MonthView";
import SettingsModal from "./Settings";

interface DashboardProps {
  user: AppUser;
  onLogout: () => void;
  initialData: DashboardData | null;
}

type DashboardUser = "Icefox" | "Damian" | "Odin";

const DASHBOARD_USERS: DashboardUser[] = ["Icefox", "Damian", "Odin"];

const USER_COLORS: Record<DashboardUser, string> = {
  Icefox: "#A4193D",
  Damian: "#FFDFB9",
  Odin: "#b8892e",
};

function getLocalDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function formatSelectedDate(dateString: string): string {
  const date = new Date(`${dateString}T00:00:00`);

  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function Dashboard({
  user,
  onLogout,
  initialData,
}: DashboardProps) {
  const [data, setData] = useState<DashboardData | null>(initialData);
  const [error, setError] = useState("");
  const [isLogging, setIsLogging] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isRestDayUpdating, setIsRestDayUpdating] = useState(false);
  const [monthRefreshKey, setMonthRefreshKey] = useState(0);
  const [dailyTarget, setDailyTarget] = useState(0);

  const [selectedDate, setSelectedDate] = useState(
    getLocalDateKey(new Date())
  );

  const [monthData, setMonthData] = useState<MonthData | null>(null);
  const [monthError, setMonthError] = useState("");

  const [visibleSevenDayUsers, setVisibleSevenDayUsers] = useState<
    Record<DashboardUser, boolean>
  >({
    Icefox: true,
    Damian: true,
    Odin: true,
  });


  const chartPreferencesKey = `dualrep-chart-preferences-${user}`;

  const [chartRange, setChartRange] = useState<"week" | "month">(() => {
    try {
      const saved = localStorage.getItem(chartPreferencesKey);
      const parsed = saved ? JSON.parse(saved) as { range?: string } : null;
      return parsed?.range === "month" ? "month" : "week";
    } catch {
      return "week";
    }
  });

  const [chartType, setChartType] = useState<"line" | "bar">(() => {
    try {
      const saved = localStorage.getItem(chartPreferencesKey);
      const parsed = saved ? JSON.parse(saved) as { type?: string } : null;
      return parsed?.type === "bar" ? "bar" : "line";
    } catch {
      return "line";
    }
  });

  // Persist chart display preferences per signed-in user across page refreshes.
  useEffect(() => {
    try {
      localStorage.setItem(
        chartPreferencesKey,
        JSON.stringify({ range: chartRange, type: chartType })
      );
    } catch {
      // Preferences still work for this session if storage is unavailable.
    }
  }, [chartPreferencesKey, chartRange, chartType]);

  const [chartMonthData, setChartMonthData] = useState<
    { key: string; month: MonthData }[]
  >([]);

  const loadDashboard = useCallback(async () => {
    try {
      setError("");
      const dashboardData = await getDashboard();
      setData(dashboardData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading the dashboard."
      );
    }
  }, []);

  useEffect(() => {
    if (!data) {
      loadDashboard();
    }
  }, [loadDashboard, data]);

  // Refresh the signed-in user's daily target from saved settings.
  const refreshDailyTarget = useCallback(async () => {
    try {
      const settings = await getNotificationSettings();
      setDailyTarget(Number(settings.dailyTarget) || 0);
    } catch {
      setDailyTarget(0);
    }
  }, []);

  useEffect(() => {
    void refreshDailyTarget();
  }, [refreshDailyTarget]);

  // Load the month containing the currently selected calendar date.
  useEffect(() => {
    let cancelled = false;

    async function loadSelectedMonth() {
      const [year, month] = selectedDate.split("-").map(Number);

      setMonthError("");

      try {
        const result = await getMonth(year, month);

        if (!cancelled) {
          setMonthData(result);
        }
      } catch {
        if (!cancelled) {
          setMonthError("Could not load the daily breakdown.");
        }
      }
    }

    loadSelectedMonth();

    return () => {
      cancelled = true;
    };
  }, [selectedDate, monthRefreshKey]);

  // Load the month data needed for the rolling 30-day chart.
  useEffect(() => {
    let cancelled = false;

    async function loadChartMonths() {
      const today = new Date();
      const start = new Date(today);
      start.setDate(start.getDate() - 29);

      const monthKeys = new Set([
        `${start.getFullYear()}-${start.getMonth() + 1}`,
        `${today.getFullYear()}-${today.getMonth() + 1}`,
      ]);

      try {
        const results = await Promise.all(
          [...monthKeys].map(async (key) => {
            const [year, month] = key.split("-").map(Number);
            return { key, month: await getMonth(year, month) };
          })
        );

        if (!cancelled) {
          setChartMonthData(results);
        }
      } catch {
        if (!cancelled) {
          setChartMonthData([]);
        }
      }
    }

    loadChartMonths();

    return () => {
      cancelled = true;
    };
  }, [monthRefreshKey]);

  async function handleSaveSet(sets: PushupSet[]) {
    try {
      await logPushupSets(sets);
      await loadDashboard();
      setMonthRefreshKey((current) => current + 1);
      setIsLogging(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save push-ups."
      );
      throw err;
    }
  }

  async function handleToggleRestDay() {
    if (isRestDayUpdating) return;

    setIsRestDayUpdating(true);
    setError("");

    try {
      if (isRestDay) {
        await undoTodayRestDay();
      } else {
        await markTodayRestDay();
      }

      await loadDashboard();
      setMonthRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update your rest day."
      );
    } finally {
      setIsRestDayUpdating(false);
    }
  }

  if (error && !data) {
    return (
      <main className="app dashboard-page">
        <div className="dashboard">
          <p className="error-message">{error}</p>

          <button className="log-button" onClick={loadDashboard}>
            Retry
          </button>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="app dashboard-page">
        <div className="loading-spinner">
          <svg
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="Loading"
            role="img"
          >
            <path
              fill="#FFDFB9"
              d="M12,4a8,8,0,0,1,7.89,6.7A1.53,1.53,0,0,0,21.38,12h0a1.5,1.5,0,0,0,1.48-1.75,11,11,0,0,0-21.72,0A1.5,1.5,0,0,0,2.62,12h0a1.53,1.53,0,0,0,1.49-1.3A8,8,0,0,1,12,4Z"
            >
              <animateTransform
                attributeName="transform"
                type="rotate"
                dur="0.75s"
                values="0 12 12;360 12 12"
                repeatCount="indefinite"
              />
            </path>
          </svg>
        </div>
      </main>
    );
  }

  
  const last7Days = data.last7Days ?? [];

  // The final entry represents today in the backend's IST date range.
  const todayEntry = last7Days[last7Days.length - 1];

  const isRestDay = Boolean(
    (todayEntry?.restDays as Record<string, boolean> | undefined)?.[user]
  );

  const hasLoggedToday = (data.today[user] ?? 0) > 0;

  const chartDays =
    chartRange === "week"
      // Exclude the current date so the weekly graph shows completed days only.
      ? last7Days.slice(0, -1)
      : (() => {
          const today = new Date();
          const dates: string[] = [];

          for (let offset = 29; offset >= 0; offset -= 1) {
            const date = new Date(today);
            date.setDate(today.getDate() - offset);
            dates.push(getLocalDateKey(date));
          }

          return dates.map((date) => {
            const monthKey = date.slice(0, 7);

            const monthForDate = chartMonthData.find(
              (entry) =>
                entry.key ===
                `${Number(monthKey.slice(0, 4))}-${Number(
                  monthKey.slice(5, 7)
                )}`
            )?.month;

            const monthValues = monthForDate?.data as
              | Record<string, Record<string, number>>
              | undefined;

            const monthRestDays = monthForDate?.restDays as
              | Record<string, string[]>
              | undefined;

            return {
              date,
              Icefox: monthValues?.Icefox?.[date] ?? 0,
              Damian: monthValues?.Damian?.[date] ?? 0,
              Odin: monthValues?.Odin?.[date] ?? 0,
              restDays: {
                Icefox: monthRestDays?.Icefox?.includes(date) ?? false,
                Damian: monthRestDays?.Damian?.includes(date) ?? false,
                Odin: monthRestDays?.Odin?.includes(date) ?? false,
              },
            };
          });
        })();

  const maxDailyReps = Math.max(
    1,
    ...chartDays.flatMap((day) => {
      const values = day as typeof day & Record<DashboardUser, number>;
      return DASHBOARD_USERS.map((name) => values[name] ?? 0);
    })
  );

  const personalBests = data.personalBests;
  const dailyBest = personalBests?.daily;
  const weeklyBest = personalBests?.weekly;
  const todayReps = data.today[user] ?? 0;
  const thisWeekReps = data.week[user]?.total ?? 0;
  const dailyTargetProgress =
    dailyTarget > 0 ? Math.min(100, (todayReps / dailyTarget) * 100) : 0;
  const hasReachedDailyTarget = dailyTarget > 0 && todayReps >= dailyTarget;
  const dailyPbProgress =
    dailyBest?.reps && hasReachedDailyTarget
      ? Math.min(100, (todayReps / dailyBest.reps) * 100)
      : 0;

  const dailyProgress = dailyBest?.reps
    ? Math.min(100, (todayReps / dailyBest.reps) * 100)
    : 0;

  const weeklyProgress = weeklyBest?.reps
    ? Math.min(100, (thisWeekReps / weeklyBest.reps) * 100)
    : 0;

  function formatRecordDate(
    dateString: string | null | undefined
  ): string {
    if (!dateString) return "No record yet";

    return new Date(`${dateString}T00:00:00`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  const chartTotals: Record<DashboardUser, number> = {
    Icefox: visibleSevenDayUsers.Icefox
      ? chartDays.reduce((total, day) => total + day.Icefox, 0)
      : 0,
    Damian: visibleSevenDayUsers.Damian
      ? chartDays.reduce((total, day) => total + day.Damian, 0)
      : 0,
    Odin: visibleSevenDayUsers.Odin
      ? chartDays.reduce((total, day) => {
          const values = day as typeof day & Record<DashboardUser, number>;
          return total + (values.Odin ?? 0);
        }, 0)
      : 0,
  };

  function toggleSevenDayUser(userName: DashboardUser) {
    setVisibleSevenDayUsers((current) => ({
      ...current,
      [userName]: !current[userName],
    }));
  }

  type TimestampedPushupSet = PushupSet & {
  id: number | string;
  created_at: string;
};

  const selectedDaySets = monthData?.sets?.[selectedDate] as
    | Record<DashboardUser, TimestampedPushupSet[]>
    | undefined;

  const selectedMonthValues = monthData?.data as
    | Record<string, Record<string, number>>
    | undefined;

  const selectedMonthRestDays = monthData?.restDays as
    | Record<string, string[]>
    | undefined;

  const selectedDayTotals: Record<DashboardUser, number> = {
    Icefox: selectedMonthValues?.Icefox?.[selectedDate] ?? 0,
    Damian: selectedMonthValues?.Damian?.[selectedDate] ?? 0,
    Odin: selectedMonthValues?.Odin?.[selectedDate] ?? 0,
  };

  const selectedDayRest: Record<DashboardUser, boolean> = {
    Icefox:
      selectedMonthRestDays?.Icefox?.includes(selectedDate) ?? false,
    Damian:
      selectedMonthRestDays?.Damian?.includes(selectedDate) ?? false,
    Odin:
      selectedMonthRestDays?.Odin?.includes(selectedDate) ?? false,
  };

  function renderDailyBreakdown(userName: DashboardUser) {
    const sets = selectedDaySets?.[userName] ?? [];
    const total = selectedDayTotals[userName];
    const isUserRestDay = selectedDayRest[userName];

    const groupedSets = sets.reduce<
      { createdAt: string; sets: TimestampedPushupSet[] }[]
    >((groups, set) => {
      const existingGroup = groups.find(
        (group) => group.createdAt === set.created_at
      );

      if (existingGroup) {
        existingGroup.sets.push(set);
      } else {
        groups.push({
          createdAt: set.created_at,
          sets: [set],
        });
      }

      return groups;
    }, []);

    return (
      <section
        className={`daily-user-breakdown ${userName.toLowerCase()}-daily-breakdown`}
        key={userName}
      >
        <div className="daily-user-header">
          <div className="daily-user-identity">
            <span
              className={`legend-dot ${userName.toLowerCase()}-dot`}
              style={{ backgroundColor: USER_COLORS[userName] }}
            />
            <h3>{userName}</h3>
          </div>

          <strong className="daily-user-total">
            {total} <span>reps</span>
          </strong>
        </div>

        {isUserRestDay ? (
          <p className="daily-rest-message">
            <Moon size={14} />
            Rest day
          </p>
        ) : sets.length > 0 ? (
          <div
            className="daily-set-inline-list"
            aria-label={`${groupedSets.length} push-up sets`}
          >
            {groupedSets.map((group) => (
              <div
                className="daily-set-group-ellipse"
                key={group.createdAt}
              >
                {group.sets.map((set, index) => (
                  <span
                    className="daily-set-inline-item"
                    key={set.id}
                  >
                    <span className="daily-set-type">{set.type}</span>{" "}
                    <strong>{set.reps}</strong>
                    {index < group.sets.length - 1 && (
                      <span className="daily-set-group-separator" aria-hidden="true">
                        ·
                      </span>
                    )}
                  </span>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <p className="daily-empty-message">
            No push-ups logged.
          </p>
        )}
      </section>
    );
  }

  return (
    <main className="app dashboard-page">
      <div className="dashboard">
        {/* Header */}
        <header className="dashboard-header">
          <div className="dashboard-brand" aria-label="DualRep">
            <img
              src="/favicon.svg"
              alt=""
              aria-hidden="true"
              className="dashboard-brand-logo"
            />
            <span className="dashboard-brand-text">DUALREP</span>
          </div>

          <div className="dashboard-account">
            <span>
              Signed in as <strong>{user}</strong>
            </span>

            <button
              type="button"
              className="settings-open-button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Settings"
              title="Settings"
            >
              <Settings size={20} strokeWidth={1.8} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="logout-button"
              onClick={onLogout}
              aria-label="Logout"
              title="Logout"
            >
              <LogOut size={20} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="dashboard-heading">
          <h1>Dashboard</h1>
        </div>

        {/* Streak and logging action */}
        <section
          className="dashboard-card streak-card"
          style={{
            minHeight: "220px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <p className="card-label">CURRENT STREAK</p>

          <div
            className="streak-content"
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              gap: "28px",
            }}
          >
            <div
              className="streak-actions"
              style={{
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <button
                type="button"
                className="log-button streak-log-button"
                onClick={() => setIsLogging(true)}
                disabled={isRestDay || isRestDayUpdating}
                style={{
                  opacity: isRestDay || isRestDayUpdating ? 0.4 : 1,
                  cursor:
                    isRestDay || isRestDayUpdating
                      ? "not-allowed"
                      : "pointer",
                  filter:
                    isRestDay || isRestDayUpdating
                      ? "grayscale(0.7)"
                      : "none",
                  transition: "all 180ms ease",
                }}
                title={
                  isRestDay
                    ? "Undo your rest day before logging push-ups"
                    : "Log push-ups"
                }
              >
                + Log push-ups
              </button>

              <button
                type="button"
                className="log-button streak-log-button"
                onClick={handleToggleRestDay}
                disabled={isRestDayUpdating || hasLoggedToday}
                aria-label={
                  isRestDay
                    ? "Undo today's rest day"
                    : "Mark today as a rest day"
                }
                aria-pressed={isRestDay}
                title={
                  hasLoggedToday
                    ? "You've already logged push-ups today"
                    : isRestDay
                      ? "Undo rest day"
                      : "Mark today as a rest day"
                }
                style={{
                  opacity: hasLoggedToday || isRestDayUpdating ? 0.4 : 1,
                  cursor:
                    isRestDayUpdating || hasLoggedToday
                      ? "not-allowed"
                      : "pointer",
                  background: isRestDay
                    ? "rgba(164, 25, 61, 0.8)"
                    : "#a4193d",
                  transition: "all 180ms ease",
                }}
              >
                <Moon
                  size={16}
                  strokeWidth={1.9}
                  fill={isRestDay ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                {isRestDay ? "Undo rest day" : "Mark rest day"}
              </button>
            </div>
          </div>

          {/* Daily target progress; hidden on a rest day */}
          {!isRestDay && (
            <div
              className="daily-goal-progress"
              style={{
                width: "100%",
                maxWidth: "360px",
                boxSizing: "border-box",
                margin: "18px auto 12px",
                padding: "14px 16px",
                display: "flex",
                flexDirection: "column",
                gap: "14px",
                border: "1px solid rgba(255, 223, 185, 0.12)",
                borderRadius: "14px",
                background: "rgba(255, 255, 255, 0.025)",
              }}
            >
              {dailyTarget <= 0 ? (
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(true)}
                  style={{
                    alignSelf: "center",
                    border: "1px solid rgba(255, 223, 185, 0.18)",
                    borderRadius: "999px",
                    padding: "9px 14px",
                    background: "rgba(255, 223, 185, 0.06)",
                    color: "rgba(255, 223, 185, 0.75)",
                    cursor: "pointer",
                    font: "inherit",
                    fontSize: "0.82rem",
                  }}
                >
                  Set daily target in Settings
                </button>
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                  <svg
                    width="62"
                    height="62"
                    viewBox="0 0 58 58"
                    role="progressbar"
                    aria-label={`Daily target progress: ${todayReps} of ${dailyTarget} reps`}
                    aria-valuenow={Math.min(todayReps, dailyTarget)}
                    aria-valuemin={0}
                    aria-valuemax={dailyTarget}
                    style={{ flexShrink: 0, display: "block" }}
                  >
                    <circle cx="29" cy="29" r="24" fill="none" stroke="rgba(255, 223, 185, 0.12)" strokeWidth="5" />
                    <circle
                      cx="29" cy="29" r="24" fill="none"
                      stroke={USER_COLORS[user as DashboardUser] ?? "#A4193D"}
                      strokeWidth="5" strokeLinecap="round"
                      strokeDasharray={`${(dailyTargetProgress / 100) * 150.8} 150.8`}
                      transform="rotate(-90 29 29)"
                      style={{ transition: "stroke-dasharray 250ms ease" }}
                    />
                    <text x="29" y="32" textAnchor="middle" fill="#FFDFB9" fontSize="12" fontWeight="700">
                      {Math.round(dailyTargetProgress)}%
                    </text>
                  </svg>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <p className="card-label" style={{ margin: "0 0 4px" }}>DAILY TARGET</p>
                    <strong style={{ display: "block", fontSize: "1.15rem", lineHeight: 1.3 }}>
                      {todayReps} <span style={{ color: "rgba(255,223,185,.55)", fontWeight: 400 }}>/ {dailyTarget}</span>
                    </strong>
                    <p className="section-description" style={{ margin: "3px 0 0" }}>push-ups today</p>
                  </div>
                </div>
              )}

              {dailyTarget > 0 && hasReachedDailyTarget && dailyBest?.reps ? (
                <div style={{ borderTop: "1px solid rgba(255,223,185,.1)", paddingTop: "12px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", alignItems: "baseline" }}>
                    <span className="card-label" style={{ margin: 0 }}>DAILY PB PROGRESS</span>
                    <strong style={{ color: "#FFDFB9", fontSize: "0.9rem" }}>{todayReps} / {dailyBest.reps}</strong>
                  </div>
                  <div role="progressbar" aria-label="Today's progress toward daily personal best" aria-valuenow={Math.round(dailyPbProgress)} aria-valuemin={0} aria-valuemax={100}
                    style={{ height: "6px", marginTop: "9px", borderRadius: "99px", overflow: "hidden", background: "rgba(255,223,185,.12)" }}>
                    <div style={{ height: "100%", width: `${dailyPbProgress}%`, borderRadius: "99px", background: "#FFDFB9", transition: "width 250ms ease" }} />
                  </div>
                </div>
              ) : null}
            </div>
          )}

          <div
            className="other-streaks"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              width: "100%",
              maxWidth: "360px",
              margin: "8px auto 0",
            }}
          >
            {DASHBOARD_USERS.map((userName) => {
              return (
                <div
                  key={userName}
                  className="other-streak-row"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    padding: "10px 14px",
                    borderRadius: "10px",
                    background: "rgba(255, 255, 255, 0.035)",
                    border: "1px solid rgba(255, 223, 185, 0.1)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
                    <span
                      className={`legend-dot ${userName.toLowerCase()}-dot`}
                      style={{ backgroundColor: USER_COLORS[userName], flexShrink: 0 }}
                    />
                    <strong style={{ fontSize: "0.9rem" }}>
                      {userName}
                    </strong>
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "5px" }}>
                    <strong style={{ fontSize: "1.35rem", color: "#FFDFB9" }}>
                      {data.streaks[userName] ?? 0}
                    </strong>
                    <span className="section-description">days</span>
                  </div>
                </div>
              );
            })}
          </div>

          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
        </section>

        {/* Last 7 days comparison */}
        <section className="dashboard-card seven-day-card">
          <div className="seven-day-header">
            <div>
              <h2 className="section-title">
                {chartRange === "week" ? "Last 7 days" : "Last 30 days"}
              </h2>

              <p className="section-description">
                Daily push-up reps · all users
              </p>

              <div
                role="group"
                aria-label="Graph date range"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  marginTop: "12px",
                  padding: "4px",
                  borderRadius: "12px",
                  background: "rgba(255, 223, 185, 0.06)",
                  border: "1px solid rgba(255, 223, 185, 0.12)",
                }}
              >
                {(["week", "month"] as const).map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => {
                      setChartRange(range);
                    }}
                    aria-pressed={chartRange === range}
                    style={{
                      minWidth: "76px",
                      padding: "7px 16px",
                      border: "1px solid transparent",
                      borderRadius: "9px",
                      background:
                        chartRange === range
                          ? "#a4193d"
                          : "transparent",
                      color:
                        chartRange === range
                          ? "#ffffff"
                          : "rgba(255, 223, 185, 0.65)",
                      cursor: "pointer",
                      font: "inherit",
                      fontSize: "12px",
                      fontWeight: chartRange === range ? 700 : 500,
                      transition: "background 160ms ease, color 160ms ease",
                    }}
                  >
                    {range === "week" ? "Week" : "Month"}
                  </button>
                ))}
              </div>

              <div
                role="group"
                aria-label="Chart type"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  marginTop: "10px",
                  marginLeft: "10px",
                  padding: "4px",
                  borderRadius: "12px",
                  background: "rgba(255, 223, 185, 0.06)",
                  border: "1px solid rgba(255, 223, 185, 0.12)",
                }}
              >
                {(["line", "bar"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setChartType(type)}
                    aria-pressed={chartType === type}
                    style={{
                      minWidth: "76px",
                      padding: "7px 16px",
                      border: "1px solid transparent",
                      borderRadius: "9px",
                      background: chartType === type ? "#a4193d" : "transparent",
                      color: chartType === type ? "#ffffff" : "rgba(255, 223, 185, 0.65)",
                      cursor: "pointer",
                      font: "inherit",
                      fontSize: "12px",
                      fontWeight: chartType === type ? 700 : 500,
                      transition: "background 160ms ease, color 160ms ease",
                    }}
                  >
                    {type === "line" ? "Lines" : "Bars"}
                  </button>
                ))}
              </div>
            </div>

            <div className="seven-day-legend">
              {DASHBOARD_USERS.map((userName) => {
                const color = USER_COLORS[userName];
                const isVisible = visibleSevenDayUsers[userName];
                const isDamian = userName === "Damian";

                return (
                  <button
                    key={userName}
                    type="button"
                    className="legend-item"
                    onClick={() => toggleSevenDayUser(userName)}
                    aria-pressed={isVisible}
                    style={{
                      padding: "7px 11px",
                      border: `1px solid ${
                        isVisible ? color : "rgba(255, 223, 185, 0.2)"
                      }`,
                      borderRadius: "999px",
                      background: isVisible
                        ? color
                        : "rgba(255, 223, 185, 0.06)",
                      color: isVisible
                        ? isDamian
                          ? "#100d1d"
                          : "#ffffff"
                        : "rgba(255, 223, 185, 0.45)",
                      cursor: "pointer",
                      opacity: isVisible ? 1 : 0.65,
                      transition: "all 180ms ease",
                    }}
                  >
                    {userName}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="seven-day-chart"
            role="img"
            aria-label={`Daily push-up reps over the last ${
              chartRange === "week" ? "seven" : "thirty"
            } days. ${DASHBOARD_USERS.map(
              (name) =>
                `${name} ${visibleSevenDayUsers[name] ? "visible" : "hidden"}`
            ).join(", ")}.`}
            style={{
              width: "100%",
              height: "180px",
              position: "relative",
              overflow: "hidden",
              background: "none",
            }}
          >
            <Chart
              type={chartType}
              data={{
                labels: chartDays.map((day) => {
                  const parsedDate = new Date(`${day.date}T00:00:00`);
                  return chartRange === "week"
                    ? parsedDate.toLocaleDateString("en-US", { weekday: "short" })
                    : parsedDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                }),
                datasets: DASHBOARD_USERS.map((userName) => ({
                  label: userName,
                  data: chartDays.map((day) => {
                    const values = day as typeof day & Record<DashboardUser, number>;
                    const restDays = day.restDays as Record<string, boolean> | undefined;
                    return restDays?.[userName] ? null : values[userName] ?? 0;
                  }),
                  borderColor: USER_COLORS[userName],
                  backgroundColor: USER_COLORS[userName],
                  pointBackgroundColor: USER_COLORS[userName],
                  pointBorderColor: "#160f18",
                  pointBorderWidth: 2,
                  pointRadius: chartRange === "week" ? 4 : 2.5,
                  pointHoverRadius: 6,
                  borderWidth: chartType === "bar" ? 1 : 3,
                  tension: 0.3,
                  spanGaps: true,
                  borderRadius: chartType === "bar" ? 5 : 0,
                  barPercentage: 0.72,
                  categoryPercentage: 0.78,
                  hidden: !visibleSevenDayUsers[userName],
                })),
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                aspectRatio: 2.6,
                interaction: { mode: "index", intersect: false },
                plugins: {
                  legend: { display: false },
                  tooltip: {
                    backgroundColor: "#21171c",
                    borderColor: "rgba(255, 223, 185, 0.25)",
                    borderWidth: 1,
                    titleColor: "#ffdfb9",
                    bodyColor: "#ffdfb9",
                    padding: 12,
                    callbacks: {
                      label: (context) => {
                        const dateEntry = chartDays[context.dataIndex];
                        const restDays = dateEntry?.restDays as Record<string, boolean> | undefined;
                        return `${context.dataset.label}: ${restDays?.[context.dataset.label as DashboardUser] ? "Rest day" : `${context.parsed.y ?? 0} reps`}`;
                      },
                    },
                  },
                },
                scales: {
                  x: {
                    grid: { display: false },
                    ticks: {
                      color: "rgba(255, 223, 185, 0.6)",
                      maxTicksLimit: chartRange === "week" ? 7 : 6,
                      font: { size: 11 },
                    },
                    border: { color: "rgba(255, 223, 185, 0.12)" },
                  },
                  y: {
                    beginAtZero: true,
                    suggestedMax: maxDailyReps,
                    ticks: {
                      color: "rgba(255, 223, 185, 0.48)",
                      precision: 0,
                      maxTicksLimit: 4,
                      font: { size: 11 },
                    },
                    grid: {
                      color: "rgba(255, 223, 185, 0.12)",
                      drawTicks: false,
                    },
                    border: { display: false },
                  },
                },
              }}
            />
          </div>

          <div className="seven-day-footer">
            <span className="chart-caption">Reps per day</span>

            <div className="seven-day-totals">
              {DASHBOARD_USERS.map(
                (userName) =>
                  visibleSevenDayUsers[userName] && (
                    <span className="seven-day-total" key={userName}>
                      <i
                        className="legend-dot"
                        style={{
                          backgroundColor: USER_COLORS[userName],
                        }}
                      />
                      {userName}{" "}
                      <strong>{chartTotals[userName]}</strong>
                    </span>
                  )
              )}
            </div>
          </div>
        </section>

        {/* Calendar and daily breakdown */}
        <div className="dashboard-detail-grid">
          <MonthView
            refreshKey={monthRefreshKey}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />

          <div className="dashboard-right-column">
            <section className="dashboard-card daily-breakdown-card">
              <div className="daily-breakdown-heading">
                <div>
                  <p className="card-label">DAILY BREAKDOWN</p>
                  <h2 className="section-title">
                    {formatSelectedDate(selectedDate)}
                  </h2>
                </div>
              </div>

              {monthError ? (
                <p className="calendar-message" role="alert">
                  {monthError}
                </p>
              ) : !monthData ? (
                <p className="daily-empty-message">
                  Loading daily activity...
                </p>
              ) : (
                <div className="daily-breakdown-users">
                  {DASHBOARD_USERS.map((userName) =>
                    renderDailyBreakdown(userName)
                  )}
                </div>
              )}
            </section>

            {/* Personal bests for the signed-in user */}
            <section className="dashboard-card personal-bests-card">
              <div className="personal-bests-heading">
                <div>
                  <p className="card-label">YOUR PERSONAL BESTS</p>
                  <h2 className="section-title">{user}</h2>
                </div>

              </div>

              <div
                className="personal-bests-grid"
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
                  gap: "16px",
                }}
              >
                {/* Daily personal best */}
                <div
                  className="personal-best-item"
                  style={{
                    padding: "18px",
                    borderRadius: "14px",
                    background: "rgba(255, 255, 255, 0.035)",
                    border: "1px solid rgba(255, 223, 185, 0.1)",
                  }}
                >
                  <p className="card-label">BEST DAILY REPS</p>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: "7px",
                    }}
                  >
                    <strong
                      style={{
                        fontSize: "2rem",
                        color: USER_COLORS[user as DashboardUser] ?? "#A4193D",
                      }}
                    >
                      {dailyBest?.reps ?? 0}
                    </strong>

                    <span className="section-description">reps</span>
                  </div>

                  <p
                    className="section-description"
                    style={{ marginTop: "4px" }}
                  >
                    {formatRecordDate(dailyBest?.date)}
                  </p>

                  <div
                    role="progressbar"
                    aria-label="Today's progress toward your daily personal best"
                    aria-valuenow={Math.round(dailyProgress)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    style={{
                      height: "8px",
                      marginTop: "18px",
                      borderRadius: "99px",
                      overflow: "hidden",
                      background: "rgba(255, 223, 185, 0.12)",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${dailyProgress}%`,
                        borderRadius: "99px",
                        background:
                          USER_COLORS[user as DashboardUser] ?? "#A4193D",
                        transition: "width 250ms ease",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "8px",
                      marginTop: "8px",
                      fontSize: "0.82rem",
                      color: "rgba(255, 223, 185, 0.7)",
                    }}
                  >
                    <span>Today: {todayReps} reps</span>
                    <strong>{Math.round(dailyProgress)}%</strong>
                  </div>
                </div>

                {/* Weekly personal best */}
                <div
                  className="personal-best-item"
                  style={{
                    padding: "18px",
                    borderRadius: "14px",
                    background: "rgba(255, 255, 255, 0.035)",
                    border: "1px solid rgba(255, 223, 185, 0.1)",
                  }}
                >
                  <p className="card-label">BEST WEEKLY REPS</p>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: "7px",
                    }}
                  >
                    <strong
                      style={{
                        fontSize: "2rem",
                        color: USER_COLORS[user as DashboardUser] ?? "#FFDFB9",
                      }}
                    >
                      {weeklyBest?.reps ?? 0}
                    </strong>

                    <span className="section-description">reps</span>
                  </div>

                  <p
                    className="section-description"
                    style={{ marginTop: "4px" }}
                  >
                    {weeklyBest?.startDate && weeklyBest?.endDate
                      ? `${formatRecordDate(
                          weeklyBest.startDate
                        )} – ${formatRecordDate(weeklyBest.endDate)}`
                      : "No record yet"}
                  </p>

                  <div
                    role="progressbar"
                    aria-label="This week's progress toward your weekly personal best"
                    aria-valuenow={Math.round(weeklyProgress)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    style={{
                      height: "8px",
                      marginTop: "18px",
                      borderRadius: "99px",
                      overflow: "hidden",
                      background: "rgba(255, 223, 185, 0.12)",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${weeklyProgress}%`,
                        borderRadius: "99px",
                        background:
                          USER_COLORS[user as DashboardUser] ?? "#FFDFB9",
                        transition: "width 250ms ease",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "8px",
                      marginTop: "8px",
                      fontSize: "0.82rem",
                      color: "rgba(255, 223, 185, 0.7)",
                    }}
                  >
                    <span>This week: {thisWeekReps} reps</span>
                    <strong>{Math.round(weeklyProgress)}%</strong>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Logging modal */}
      {isLogging && (
        <LogPushups
          onSave={handleSaveSet}
          onClose={() => setIsLogging(false)}
        />
      )}

      {/* Notification settings modal */}
      {isSettingsOpen && (
        <SettingsModal
          onClose={() => {
            setIsSettingsOpen(false);
            void refreshDailyTarget();
          }}
        />
      )}
    </main>
  );
}

export default Dashboard;