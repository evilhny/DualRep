
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Moon } from "lucide-react";
import { getMonth, type MonthData } from "../api";

interface MonthViewProps {
  refreshKey: number;
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

type MonthDirection = "next" | "previous";
type DashboardUser = "Icefox" | "Damian" | "Odin";

const USERS: DashboardUser[] = ["Icefox", "Damian", "Odin"];

const USER_COLORS: Record<DashboardUser, string> = {
  Icefox: "#A4193D",
  Damian: "#FFDFB9",
  Odin: "#4B5563",
};

function MonthView({
  refreshKey,
  selectedDate,
  onSelectDate,
}: MonthViewProps) {
  const today = new Date();

  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [data, setData] = useState<MonthData | null>(null);
  const [error, setError] = useState("");
  const [direction, setDirection] = useState<MonthDirection>("next");
  const [animationKey, setAnimationKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadMonth() {
      setData(null);
      setError("");

      try {
        const result = await getMonth(year, month);

        if (!cancelled) {
          setData(result);
        }
      } catch {
        if (!cancelled) {
          setError("Could not load calendar data.");
        }
      }
    }

    loadMonth();

    return () => {
      cancelled = true;
    };
  }, [year, month, refreshKey]);

  const monthName = new Date(year, month - 1).toLocaleString("en", {
    month: "long",
  });

  const daysInMonth = new Date(year, month, 0).getDate();

  // Calendar starts on Monday.
  const firstDayOffset =
    (new Date(year, month - 1, 1).getDay() + 6) % 7;

  const calendarCells: (number | null)[] = [
    ...Array.from({ length: firstDayOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  function changeMonth(monthDirection: number) {
    setDirection(monthDirection > 0 ? "next" : "previous");
    setAnimationKey((current) => current + 1);

    const date = new Date(year, month - 1 + monthDirection, 1);

    setYear(date.getFullYear());
    setMonth(date.getMonth() + 1);
  }

  function getDateKey(day: number) {
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  const monthValues = data?.data as
    | Record<string, Record<string, number>>
    | undefined;

  const monthRestDays = data?.restDays as
    | Record<string, string[]>
    | undefined;

  return (
    <section className="month-view">
      <div className="month-navigation">
        <button
          type="button"
          onClick={() => changeMonth(-1)}
          aria-label="Previous month"
        >
          ‹
        </button>

        <h2>
          {monthName} {year}
        </h2>

        <button
          type="button"
          onClick={() => changeMonth(1)}
          aria-label="Next month"
        >
          ›
        </button>
      </div>

      <div className="calendar-legend">
        {USERS.map((userName) => (
          <div key={userName}>
            <span
              className={`legend-dot ${userName.toLowerCase()}-dot`}
              style={{ backgroundColor: USER_COLORS[userName] }}
            />
            {userName}
            <Moon
              size={12}
              className={`legend-rest-icon ${userName.toLowerCase()}-rest`}
              style={{ color: USER_COLORS[userName] }}
            />
          </div>
        ))}
      </div>

      <div className="calendar-weekdays">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>

      {error && (
        <p className="calendar-message" role="alert">
          {error}
        </p>
      )}

      <div
        className={`calendar-grid slide-${direction}`}
        key={animationKey}
        aria-busy={!data && !error}
      >
        {calendarCells.map((day, index) => {
          const animationStyle = {
            "--cell-delay": `${Math.min(index, 41) * 18}ms`,
          } as CSSProperties;

          if (day === null) {
            return (
              <div
                className="calendar-day calendar-empty"
                key={`empty-${index}`}
                style={animationStyle}
                aria-hidden="true"
              />
            );
          }

          const dateKey = getDateKey(day);

          const totals: Record<DashboardUser, number> = {
            Icefox: monthValues?.Icefox?.[dateKey] ?? 0,
            Damian: monthValues?.Damian?.[dateKey] ?? 0,
            Odin: monthValues?.Odin?.[dateKey] ?? 0,
          };

          const restDays: Record<DashboardUser, boolean> = {
            Icefox: monthRestDays?.Icefox?.includes(dateKey) ?? false,
            Damian: monthRestDays?.Damian?.includes(dateKey) ?? false,
            Odin: monthRestDays?.Odin?.includes(dateKey) ?? false,
          };

          const hasActivity = USERS.some(
            (userName) => totals[userName] > 0 || restDays[userName]
          );

          const hasRestDay = USERS.some(
            (userName) => restDays[userName]
          );

          const isToday =
            today.getFullYear() === year &&
            today.getMonth() + 1 === month &&
            today.getDate() === day;

          const isSelected = selectedDate === dateKey;

          const tooltip = USERS.map((userName) =>
            `${userName}: ${
              restDays[userName]
                ? "Rest day"
                : `${totals[userName]} reps`
            }`
          ).join(" | ");

          return (
            <button
              type="button"
              className={[
                "calendar-day",
                hasActivity ? "active" : "",
                hasRestDay ? "rest-day" : "",
                isToday ? "today" : "",
                isSelected ? "selected" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              key={day}
              style={animationStyle}
              title={tooltip}
              onClick={() => onSelectDate(dateKey)}
              aria-label={`${dateKey}. ${tooltip}`}
              aria-pressed={isSelected}
            >
              <span className="day-number">{day}</span>

              <div className="activity-indicators">
                {USERS.map((userName) => {
                  if (restDays[userName]) {
                    return (
                      <Moon
                        key={userName}
                        size={12}
                        className={`activity-rest ${userName.toLowerCase()}-rest`}
                        style={{ color: USER_COLORS[userName] }}
                        aria-label={`${userName} rest day`}
                      />
                    );
                  }

                  if (totals[userName] > 0) {
                    return (
                      <span
                        key={userName}
                        className={`activity-dot ${userName.toLowerCase()}-dot`}
                        style={{
                          backgroundColor: USER_COLORS[userName],
                        }}
                        aria-label={`${userName}: ${totals[userName]} reps`}
                      />
                    );
                  }

                  return null;
                })}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default MonthView;
