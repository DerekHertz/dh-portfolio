import { useState } from "react";
import { PawPrint } from "@phosphor-icons/react";
import { Collection } from "./Collection";
import { Orbit } from "./Desk";
import {
  deskLight,
  LightControls,
  Precipitation,
  type DeskSettings,
} from "./Lighting";
import "./desk-sample.css";

export function DeskSample() {
  const [settings, setSettings] = useState<DeskSettings>({
    season: "Summer",
    time: "Day",
    sky: "clear",
  });
  return (
    <>
      <div
        className="tabletop desk-sample"
        data-light={deskLight(settings)}
        data-sky={settings.sky}
        data-season={settings.season}
      >
        <Precipitation sky={settings.sky} wind={6} />
        <div className="intro">
          <p className="label">DH–2001 / Pocket</p>
          <div className="orbit-title">
            <Orbit />
            <span>Derek</span> <span>Hertzell</span>
          </div>
          <h1 className="label">
            <PawPrint weight="fill" /> Design system
          </h1>
        </div>
        <Collection>
          <a href="#home" className="device" aria-label="Home · Pocket pet">
            <img src="/art/pocket.webp" width="1350" height="1165" alt="" />
          </a>
        </Collection>
      </div>
      <LightControls settings={settings} onChange={setSettings} />
    </>
  );
}
