import { useEffect, useState } from "react";

/** The time in a time zone as "h:mm" and "AM"/"PM" */
const format = (timeZone: string) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).formatToParts(new Date());
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return { time: `${get("hour")}:${get("minute")}`, period: get("dayPeriod").toUpperCase() };
};

/** Wall-clock time in a time zone, 12-hour, ticking each minute. Honest and cheap. */
export function useLocalTime(timeZone: string) {
  const [time, setTime] = useState(() => format(timeZone));
  useEffect(() => {
    // A new zone shows at once, not on the next tick
    setTime(format(timeZone));
    const id = window.setInterval(() => setTime(format(timeZone)), 15_000);
    return () => window.clearInterval(id);
  }, [timeZone]);
  return time;
}
