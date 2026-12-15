import type { ReactNode } from "react";
import { InsideSceneContent, type Lighting } from "./Lighting";
import { OpticalLight } from "./OpticalLight";
import "./scene-stage.css";

type Props = {
  route: "home" | "projects" | "about" | "resume" | "contact";
  lighting: Lighting;
  children: ReactNode;
};

export function SceneStage({ route, lighting, children }: Props) {
  return (
    <div className="scene-stage" data-focus={route}>
      <div className="scene-plane" aria-hidden="true">
        <OpticalLight
          light={lighting.light}
          sky={lighting.conditions.sky}
          wind={lighting.conditions.wind}
          season={lighting.settings.season}
        />
      </div>
      <div className="scene-content">
        <InsideSceneContent value>{children}</InsideSceneContent>
      </div>
    </div>
  );
}
