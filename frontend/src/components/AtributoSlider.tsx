import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { type DefAtributo, formatarNota, lerNota, NOTA_MAXIMA, PASSO } from "../lib/atributos";

interface AtributoSliderProps {
  def: DefAtributo;
  valor: number | null;
  ocupado: boolean;
  mostrarDescricao: boolean;
  aoMudar: (valor: number) => void;
  aoConfirmar: (valor: number) => void;
}

const CSS = `
.atr-range{-webkit-appearance:none;appearance:none;width:100%;height:26px;background:transparent;outline:none;cursor:pointer}
.atr-range::-webkit-slider-runnable-track{height:12px;border-radius:99px;background:
  linear-gradient(90deg, var(--atr-cor) 0%, var(--atr-cor) var(--atr-pct), rgba(148,163,184,0.22) var(--atr-pct), rgba(148,163,184,0.22) 100%);
  border:1px solid rgba(255,255,255,0.10)}
.atr-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;margin-top:-6px;width:22px;height:22px;border-radius:50%;
  background:#0b1220;border:3px solid var(--atr-cor);box-shadow:0 0 12px var(--atr-brilho)}
.atr-range::-moz-range-track{height:12px;border-radius:99px;background:rgba(148,163,184,0.22);border:1px solid rgba(255,255,255,0.10)}
.atr-range::-moz-range-progress{height:12px;border-radius:99px;background:var(--atr-cor)}
.atr-range::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#0b1220;border:3px solid var(--atr-cor)}
.atr-range:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 4px var(--atr-brilho)}
`;

export const AtributoSlider = ({
  def,
  valor,
  ocupado,
  mostrarDescricao,
  aoMudar,
  aoConfirmar,
}: AtributoSliderProps) => {
  const atual = valor ?? 0;
  const [texto, setTexto] = useState(valor === null ? "" : formatarNota(valor));
  const [invalido, setInvalido] = useState(false);

  useEffect(() => {
    setTexto(valor === null ? "" : formatarNota(valor));
    setInvalido(false);
  }, [valor]);

  const percentual = `${(atual / NOTA_MAXIMA) * 100}%`;

  function passo(direcao: number) {
    const proximo = Math.min(
      NOTA_MAXIMA,
      Math.max(0, Math.round((atual + direcao * PASSO) * 10) / 10),
    );
    aoMudar(proximo);
    aoConfirmar(proximo);
  }

  function confirmarTexto() {
    if (!texto.trim()) return;
    const nota = lerNota(texto);
    if (nota === null) {
      setInvalido(true);
      return;
    }
    setInvalido(false);
    setTexto(formatarNota(nota));
    aoMudar(nota);
    aoConfirmar(nota);
  }

  return (
    <div
      className="rounded-xl p-2.5"
      style={{
        background: "rgba(255,255,255,0.035)",
        border: `1px solid ${valor === null ? "rgba(255,255,255,0.08)" : def.brilho}`,
      }}
    >
      <style>{CSS}</style>

      <div className="flex items-center gap-2">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm"
          style={{ background: def.brilho, border: `1px solid ${def.cor}55` }}
          aria-hidden="true"
        >
          {def.icone}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-black leading-tight text-slate-100">{def.nome}</p>
          <span
            className="text-[9px] font-black uppercase tracking-widest"
            style={{ color: def.cor }}
          >
            {def.sigla}
          </span>
        </div>

        <button
          type="button"
          aria-label={`Diminuir ${def.nome}`}
          disabled={ocupado}
          onClick={() => passo(-1)}
          className="h-7 w-7 shrink-0 rounded-lg text-sm font-black text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-40"
          style={{ background: "rgba(255,255,255,0.06)" }}
        >
          −
        </button>

        <input
          type="text"
          inputMode="decimal"
          value={texto}
          disabled={ocupado}
          aria-label={`Nota de ${def.nome}`}
          placeholder="—"
          onChange={(evento) => {
            setTexto(evento.target.value.replace(/[^\d,.]/g, "").slice(0, 5));
            setInvalido(false);
          }}
          onBlur={confirmarTexto}
          onKeyDown={(evento) => {
            if (evento.key === "Enter") {
              evento.preventDefault();
              confirmarTexto();
            }
          }}
          className={`w-14 shrink-0 rounded-lg px-1 py-1 text-center text-base font-black outline-none transition-colors disabled:opacity-50 ${
            invalido ? "bg-rose-500/20 text-rose-200" : "bg-black/35 text-slate-100"
          }`}
          style={{ border: `1px solid ${invalido ? "rgba(251,113,133,0.6)" : `${def.cor}44`}` }}
        />

        <button
          type="button"
          aria-label={`Aumentar ${def.nome}`}
          disabled={ocupado}
          onClick={() => passo(1)}
          className="h-7 w-7 shrink-0 rounded-lg text-sm font-black text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-40"
          style={{ background: "rgba(255,255,255,0.06)" }}
        >
          +
        </button>
      </div>

      <div className="mt-1.5 flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={NOTA_MAXIMA}
          step={PASSO}
          value={atual}
          disabled={ocupado}
          aria-label={`Barra de ${def.nome}`}
          onChange={(evento) => aoMudar(Number.parseFloat(evento.target.value))}
          onPointerUp={() => aoConfirmar(atual)}
          onKeyUp={() => aoConfirmar(atual)}
          onBlur={() => aoConfirmar(atual)}
          className="atr-range"
          style={
            {
              "--atr-cor": def.cor,
              "--atr-pct": percentual,
              "--atr-brilho": def.brilho,
            } as React.CSSProperties
          }
        />
      </div>

      <div className="mt-0.5 flex items-start justify-between gap-2">
        {mostrarDescricao ? (
          <p className="text-[10px] leading-snug text-slate-400">{def.descricao}</p>
        ) : (
          <span />
        )}
        <span className="shrink-0 text-[9px] font-bold uppercase tracking-wide text-slate-500">
          {valor === null ? "sem nota" : ocupado ? "salvando…" : "salvo ✓"}
        </span>
      </div>

      {invalido && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-1 text-[10px] font-bold text-rose-300"
        >
          Use um valor de 0 a 10, ex.: 8,3
        </motion.p>
      )}
    </div>
  );
};
