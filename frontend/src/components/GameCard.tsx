import { motion } from "framer-motion";
import { contagem, formatarData, formatarHora, limiteDe, passouDoLimite } from "../lib/pelada";

interface GameCardProps {
  titulo: string;
  dataHora: string;
  local: string;
  confirmados: number;
  vagasTotal: number;
  recorrencia?: string;
  travada?: boolean;
  sorteado?: boolean;
  carregando?: boolean;
  onClick?: () => void;
}

export const GameCard = ({
  titulo,
  dataHora,
  local,
  confirmados,
  vagasTotal,
  recorrencia,
  travada,
  sorteado,
  carregando,
  onClick,
}: GameCardProps) => {
  if (carregando) {
    return (
      <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-3 h-5 w-3/4 rounded bg-slate-200" />
        <div className="mb-2 h-4 w-1/2 rounded bg-slate-200" />
        <div className="h-4 w-1/3 rounded bg-slate-200" />
      </div>
    );
  }

  const encerrada = passouDoLimite(dataHora, Date.now());
  const restante = limiteDe(dataHora).getTime() - Date.now();
  const lotada = confirmados >= vagasTotal;
  const fechada = encerrada || Boolean(travada);

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ scale: 1.015 }}
      whileTap={{ scale: 0.985 }}
      onClick={onClick}
      className="relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-colors hover:border-blue-700"
    >
      <span
        className={`absolute inset-y-0 left-0 w-1 ${
          sorteado
            ? "bg-emerald-500"
            : fechada
              ? "bg-amber-400"
              : lotada
                ? "bg-rose-500"
                : "bg-sky-500"
        }`}
      />

      <div className="absolute right-3 top-3 flex flex-col items-end gap-1">
        {recorrencia && (
          <span className="rounded-full bg-blue-800 px-2 py-0.5 text-[10px] font-bold text-white">
            🔄 {recorrencia}
          </span>
        )}
        {sorteado && (
          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
            🎲 times
          </span>
        )}
      </div>

      <h3 className="mb-1 pr-24 text-lg font-extrabold capitalize text-slate-800">{titulo}</h3>
      <p className="mb-2 text-xs text-slate-500">{local}</p>

      <div className="mb-2 flex items-center gap-2 text-sm text-slate-600">
        <span aria-hidden="true">📅</span>
        <span className="capitalize">{formatarData(dataHora)}</span>
      </div>

      <div
        className={`mb-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-bold ${
          fechada ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"
        }`}
      >
        <span aria-hidden="true">⏰</span>
        {encerrada
          ? `Prazo encerrado às ${formatarHora(limiteDe(dataHora).toISOString())}`
          : travada
            ? "Lista completa · edição travada"
            : `Confirmar até ${formatarHora(limiteDe(dataHora).toISOString())} · ${contagem(restante)}`}
      </div>

      <div className="flex items-center gap-2 text-sm text-slate-600">
        <span aria-hidden="true">👥</span>
        <span>
          <strong className={lotada ? "text-rose-600" : "text-slate-800"}>{confirmados}</strong>
          {" / "}
          {vagasTotal} confirmados
        </span>
      </div>
    </motion.button>
  );
};
