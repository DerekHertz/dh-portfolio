import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/hubot-sans/standard.css";
import "@fontsource-variable/mona-sans/standard.css";
import "@fontsource-variable/martian-mono/standard.css";
import "@fontsource/michroma/latin-400.css";
import "./system/tokens.css";
import { App } from "./App";
import { currentRoute } from "./routes";
import { berkeleyClock } from "./scenes/Lighting";
import { promoteRoute } from "./scenes/sceneAssets";
import { preloadRoute } from "./scenes/routeModules";

const page = currentRoute();
const initial = preloadRoute(page);
promoteRoute(page, berkeleyClock(new Date()).night);
void initial.then(() => {
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
