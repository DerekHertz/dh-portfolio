import { createContext, useContext, useEffect, useState } from "react";
import {
  CloudRain,
  CloudSun,
  CloudFog,
  MoonStars,
  Snowflake,
  Sun,
} from "@phosphor-icons/react";
import { WindowPanel } from "../system/ui";
import { skies, type Sky, useBerkeleyWeather } from "./Weather";
import "./lighting.css";

export const seasons = ["Spring", "Summer", "Fall", "Winter"] as const;
const periods = ["Day", "Night"] as const;
export type DeskSettings = {
  season: (typeof seasons)[number];
  time: (typeof periods)[number];
  sky: Sky;
};

const pacificTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  month: "numeric",
  hour: "numeric",
  hourCycle: "h23",
});
export function berkeleyClock(date: Date) {
  const parts = pacificTime.formatToParts(date);
  const month = Number(parts.find((p) => p.type === "month")!.value);
  const hour = Number(parts.find((p) => p.type === "hour")!.value);
  return {
    season: seasons[Math.floor(((month + 9) % 12) / 3)],
    night: hour < 7 || hour >= 18,
  };
}

export function deskLight({ time, sky }: DeskSettings) {
  if (time === "Night") return "night";
  if (sky === "rain") return "rain";
  if (sky === "fog" || sky === "snow") return "fog";
  return sky === "overcast" ? "cloud" : "sun";
}

export function useLighting(enabled: boolean) {
  const { weather, failed } = useBerkeleyWeather(enabled);
  const [clock, setClock] = useState(() => berkeleyClock(new Date()));
  const [preview, setPreview] = useState<DeskSettings | null>(null);
  useEffect(() => {
    const timer = window.setInterval(
      () => setClock(berkeleyClock(new Date())),
      60000,
    );
    return () => window.clearInterval(timer);
  }, []);
  const settings: DeskSettings = preview ?? {
    season: clock.season,
    time: (weather?.night ?? clock.night) ? "Night" : "Day",
    sky: weather?.sky ?? "clear",
  };
  const conditions = {
    sky: settings.sky,
    night: settings.time === "Night",
    wind: preview ? 6 : (weather?.wind ?? 0),
  };
  return {
    settings,
    preview,
    setPreview,
    conditions,
    weather,
    failed,
    light: deskLight(settings),
  };
}
export type Lighting = ReturnType<typeof useLighting>;

export function LightControls({
  settings,
  onChange,
}: {
  settings: DeskSettings;
  onChange: (next: DeskSettings) => void;
}) {
  return (
    <div className="light-controls">
      <label>
        Season
        <select
          value={settings.season}
          onChange={(e) =>
            onChange({ ...settings, season: seasons[e.target.selectedIndex] })
          }
        >
          {seasons.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Light
        <select
          value={settings.time}
          onChange={(e) =>
            onChange({ ...settings, time: periods[e.target.selectedIndex] })
          }
        >
          {periods.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Weather
        <select
          value={settings.sky}
          onChange={(e) =>
            onChange({ ...settings, sky: skies[e.target.selectedIndex] })
          }
        >
          {skies.map((s) => (
            <option key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function WeatherKey({ lighting }: { lighting: Lighting }) {
  const [open, setOpen] = useState(false);
  const { settings, preview, setPreview, conditions, weather, failed } =
    lighting;
  const { sky } = conditions;
  const Icon =
    sky === "snow"
      ? Snowflake
      : sky === "rain"
        ? CloudRain
        : sky === "fog"
          ? CloudFog
          : conditions.night
            ? MoonStars
            : sky === "clear"
              ? Sun
              : CloudSun;
  const value = preview
    ? preview.sky + " · " + preview.time
    : weather
      ? weather.degrees + "°F"
      : failed
        ? "Offline"
        : "…";
  return (
    <>
      <div className="weather-group" data-preview={!!preview}>
        <button
          className="weather-key"
          aria-label={"Berkeley weather · " + value}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <Icon weight="fill" aria-hidden="true" />
          Berkeley {value}
        </button>
        {weather && !preview && (
          <a
            className="weather-credit"
            href="https://open-meteo.com/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open-Meteo
          </a>
        )}
      </div>
      {open && (
        <WindowPanel title="Berkeley weather" close={() => setOpen(false)}>
          <p>
            {weather
              ? `${weather.degrees}°F, ${weather.sky} with ${weather.wind} mph wind. Updated at ${weather.time} PT.`
              : failed
                ? "Weather unavailable. Try a lighting preview."
                : "Checking current conditions…"}
          </p>
          <LightControls settings={settings} onChange={setPreview} />
          <div className="weather-mode">
            <span role="status">
              {preview ? "Previewing the desk and LCD" : "Following Berkeley"}
            </span>
            <button aria-pressed={!preview} onClick={() => setPreview(null)}>
              Live
            </button>
          </div>
          <p>
            Weather by <a href="https://open-meteo.com/">Open-Meteo</a> ·{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            . Readings are rounded and conditions grouped for the display.
          </p>
        </WindowPanel>
      )}
    </>
  );
}

// Only the harbor inside the scene shows falling pixel art. The desk projects weather in OpticalLight.
export const InsideSceneContent = createContext(false);

export function Precipitation({ sky, wind }: { sky: Sky; wind: number }) {
  if (!useContext(InsideSceneContent) || (sky !== "rain" && sky !== "snow"))
    return null;
  return (
    <div className="precipitation" aria-hidden="true" data-kind={sky}>
      {Array.from({ length: 38 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 47) % 103) + "%",
            animationDelay: -i * 0.317 + "s",
            animationDuration:
              (sky === "rain" ? 1.3 : 6) * (0.8 + (i % 6) / 10) + "s",
            rotate: -Math.min(wind, 25) + "deg",
          }}
        />
      ))}
    </div>
  );
}
