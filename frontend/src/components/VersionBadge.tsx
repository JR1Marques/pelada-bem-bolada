import { useSyncExternalStore } from "react";
import {
  inscreverPwa,
  limparCachesEAplicar,
  obterEstadoPwa,
  verificarAtualizacao,
} from "../lib/pwa";
import { BUILD_LABEL } from "../version";

export const VersionBadge = () => {
  const estado = useSyncExternalStore(inscreverPwa, obterEstadoPwa, obterEstadoPwa);
  const ocupado = estado.status === "verificando" || estado.status === "baixando";

  return (
    <div className="fixed bottom-3 left-3 z-40 flex items-center gap-1 rounded-full border border-slate-700/60 bg-slate-900/85 px-2 py-1 shadow-lg backdrop-blur">
      <span
        className={`h-1.5 w-1.5 rounded-full ${estado.online ? "bg-emerald-400" : "bg-amber-400"}`}
      />
      <span className="font-mono text-[10px] leading-none text-slate-300">{BUILD_LABEL}</span>
      <button
        type="button"
        onClick={() => void verificarAtualizacao()}
        disabled={ocupado}
        title="Verificar atualização"
        className="ml-0.5 rounded-full px-1 text-[10px] leading-none text-sky-300 transition-colors hover:text-sky-100 disabled:opacity-50"
      >
        {ocupado ? "…" : "⟳"}
      </button>
      <button
        type="button"
        onClick={() => void limparCachesEAplicar()}
        title="Forçar versão mais recente"
        className="rounded-full px-1 text-[10px] leading-none text-amber-300 transition-colors hover:text-amber-100"
      >
        ⤓
      </button>
    </div>
  );
};
