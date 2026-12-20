"use client";

import { usePathname, useRouter } from "next/navigation";

function shiftDate(date: string, amount: number) {
  const value = new Date(date + "T00:00:00Z");
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

function displayDate(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function displayWeekday(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-IN", {
    weekday: "long",
  });
}

export default function DateNavigator({ selectedDate, today }: { selectedDate: string; today: string }) {
  const router = useRouter();
  const pathname = usePathname();

  function navigate(date: string) {
    const params = new URLSearchParams();
    if (date !== today) params.set("date", date);
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <div className="today-date-navigator" aria-label="Choose dashboard date">
      <button
        type="button"
        className="today-date-arrow"
        aria-label="Previous day"
        onClick={() => navigate(shiftDate(selectedDate, -1))}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>

      <label className="today-date-picker">
        <span className="today-date-current">
          <span className="today-date-value">{selectedDate === today ? "Today" : displayDate(selectedDate)}</span>
          <svg className="today-date-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </span>
        <span className="today-date-weekday">{displayWeekday(selectedDate)}</span>
        <input
          type="date"
          aria-label="Select date"
          value={selectedDate}
          max={today}
          onChange={(event) => {
            if (event.target.value) navigate(event.target.value);
          }}
        />
      </label>

      <button
        type="button"
        className="today-date-arrow"
        aria-label="Next day"
        disabled={selectedDate === today}
        onClick={() => navigate(shiftDate(selectedDate, 1))}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
      </button>
    </div>
  );
}
