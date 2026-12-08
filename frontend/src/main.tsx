import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { ConvitePage } from "./components/ConvitePage";
import { UpdateBanner } from "./components/UpdateBanner";
import { VersionBadge } from "./components/VersionBadge";
import { iniciarPwa } from "./lib/pwa";
import "./index.css";

iniciarPwa();

const container = document.getElementById("root");
const caminho = typeof window === "undefined" ? "" : window.location.pathname;
const convite = caminho.match(/^\/convite\/([A-Za-z0-9_-]{4,32})\/?$/);

if (container) {
  createRoot(container).render(
    <StrictMode>
      {convite ? (
        <ConvitePage token={convite[1]} />
      ) : (
        <>
          <App />
          <UpdateBanner />
          <VersionBadge />
        </>
      )}
    </StrictMode>,
  );
}
