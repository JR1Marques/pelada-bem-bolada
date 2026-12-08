import { AnimatePresence, motion } from "framer-motion";
import { useSyncExternalStore } from "react";
import { inscreverPwa, limparCachesEAplicar, obterEstadoPwa } from "../lib/pwa";
import { BUILD_LABEL } from "../version";

export const UpdateBanner = () => {
  const estado = useSyncExternalStore(inscreverPwa, obterEstadoPwa, obterEstadoPwa);

  const visivel =
    estado.status === "baixando" || estado.status === "aplicando" || estado.status === "offline";

  const texto =
    estado.status === "offline"
      ? "Sem conexão — mostrando os últimos dados carregados."
      : estado.status === "aplicando"
        ? `Aplicando ${BUILD_LABEL}…`
        : "Nova versão encontrada. Baixando…";

  return (
    <AnimatePresence>
      {visivel && (
        <motion.div
          initial={{ opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -24 }}
          className="fixed inset-x-0 top-0 z-[70] flex justify-center px-3 pt-3"
        >
          <div
            className={`flex w-full max-w-md items-center gap-3 rounded-xl border px-3 py-2 shadow-xl backdrop-blur ${
              estado.status === "offline"
                ? "border-amber-400/50 bg-amber-950/90 text-amber-100"
                : "border-sky-400/50 bg-slate-900/95 text-sky-100"
            }`}
          >
            {estado.status === "offline" ? (
              <span className="text-base leading-none">📡</span>
            ) : (
              <motion.span
                animate={{ rotate: 360 }}
                transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1, ease: "linear" }}
                className="h-4 w-4 shrink-0 rounded-full border-2 border-sky-300 border-t-transparent"
              />
            )}
            <p className="flex-1 text-xs font-semibold leading-tight">{texto}</p>
            {estado.status !== "offline" && (
              <button
                type="button"
                onClick={() => void limparCachesEAplicar()}
                className="shrink-0 rounded-lg bg-sky-400 px-2 py-1 text-[11px] font-bold text-slate-900 transition-colors hover:bg-sky-300"
              >
                Atualizar
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
