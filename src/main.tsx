import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/hubot-sans/standard.css";
import "@fontsource-variable/mona-sans/standard.css";
import "@fontsource-variable/martian-mono/standard.css";
import "@fontsource/michroma/latin-400.css";
import "@fontsource/kalam/latin-400.css";
import "@fontsource/racing-sans-one/latin-400.css";
import "@fontsource/press-start-2p/latin-400.css";
import "./system/tokens.css";
import { App } from "./App";
import { currentRoute } from "./routes";
import { berkeleyClock } from "./scenes/Lighting";
import { promoteRoute } from "./scenes/sceneAssets";

promoteRoute(currentRoute(), berkeleyClock(new Date()).night);
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
