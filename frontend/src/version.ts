export const APP_VERSION = "16";

const rawBuildId: unknown = import.meta.env.VITE_BUILD_ID;

export const BUILD_ID: string =
  typeof rawBuildId === "string" && rawBuildId.length > 0 ? rawBuildId : "dev";

export const BUILD_LABEL = `v${APP_VERSION} · ${BUILD_ID}`;
