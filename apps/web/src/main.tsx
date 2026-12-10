import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { PulsiWelcome } from './components/mascot/PulsiWelcome';
import "./index.css";
import "./lib/material.ts";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <PulsiWelcome />
  </StrictMode>,
);
