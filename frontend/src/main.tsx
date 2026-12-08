import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { UpdateBanner } from "./components/UpdateBanner";
import { VersionBadge } from "./components/VersionBadge";
import { iniciarPwa } from "./lib/pwa";
import "./index.css";

iniciarPwa();

const container = document.getElementById("root");

if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
      <UpdateBanner />
      <VersionBadge />
    </StrictMode>,
  );
}
