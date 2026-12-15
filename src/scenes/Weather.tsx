import { useEffect, useState } from "react";

const endpoint =
  "https://api.open-meteo.com/v1/forecast?latitude=37.872&longitude=-122.273&current=temperature_2m,weather_code,cloud_cover,is_day,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FLos_Angeles";
export const skies = [
  "clear",
  "partly cloudy",
  "overcast",
  "fog",
  "rain",
  "snow",
] as const;
export type Sky = (typeof skies)[number];
export type Conditions = {
  degrees: number;
  sky: Sky;
  night: boolean;
  wind: number;
  time: string;
};

export function parseWeather(c: Record<string, unknown>): Conditions {
  const {
    temperature_2m: t,
    weather_code: code,
    cloud_cover: cloud,
    is_day: day,
    wind_speed_10m: wind,
    time,
  } = c;
  if (
    typeof t !== "number" ||
    typeof code !== "number" ||
    typeof cloud !== "number" ||
    typeof wind !== "number" ||
    (day !== 1 && day !== 0) ||
    typeof time !== "string"
  )
    throw Error("Missing weather");
  const sky = [71, 73, 75, 77, 85, 86].includes(code)
    ? "snow"
    : code >= 51
      ? "rain"
      : code === 45 || code === 48
        ? "fog"
        : cloud > 75
          ? "overcast"
          : cloud > 30
            ? "partly cloudy"
            : "clear";
  return {
    degrees: Math.round(t),
    sky,
    night: !day,
    wind: Math.round(wind),
    time: time.slice(11, 16),
  };
}

export function useBerkeleyWeather(enabled = true) {
  const [weather, setWeather] = useState<Conditions | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const abort = new AbortController();
    async function refresh() {
      try {
        const result = await fetch(endpoint, {
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8500)]),
          referrerPolicy: "no-referrer",
        });
        if (!result.ok) throw Error("Weather unavailable");
        const value = parseWeather((await result.json()).current);
        if (active) {
          setWeather(value);
          setFailed(false);
        }
      } catch {
        if (active) {
          setWeather(null);
          setFailed(true);
        }
      }
    }
    const start = setTimeout(refresh, 0);
    const interval = setInterval(refresh, 900000);
    return () => {
      active = false;
      clearTimeout(start);
      clearInterval(interval);
      abort.abort();
    };
  }, [enabled]);
  return { weather, failed };
}
