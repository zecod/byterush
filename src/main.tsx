import React from "react";
import ReactDOM from "react-dom/client";
// one variable file for every weight and width; the font's own style sheet lists the scripts it has,
// and the web view loads only those on screen (names in others fall back to the system's font)
import "@fontsource-variable/archivo/wdth.css";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import { ConfirmWindow } from "./components/ConfirmWindow";
import { ErrorBoundary } from "./components/ErrorBoundary";

// the same page serves the main window and the "New download" window
const asking = getCurrentWindow().label === "confirm";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary area="app">{asking ? <ConfirmWindow /> : <App />}</ErrorBoundary>
  </React.StrictMode>,
);
