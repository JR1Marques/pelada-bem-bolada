import { motion } from "framer-motion";
import { LISTA_ATRIBUTOS } from "../lib/atributos";
import { siglaCategoria } from "../lib/pelada";
import { abreviarPosicao, formatarNota, type SorteioSnapshot } from "../lib/sorteio";

interface TimesSorteadosProps {
  sorteio: SorteioSnapshot;
  titulo?: string;
  compacto?: boolean;
}

interface Acento {
  cor: string;
  brilho: string;
  chip: string;
}

const ACENTOS: Acento[] = [
  { cor: "#fbbf24", brilho: "rgba(251,191,36,0.28)", chip: "rgba(251,191,36,0.16)" },
  { cor: "#38bdf8", brilho: "rgba(56,189,248,0.28)", chip: "rgba(56,189,248,0.16)" },
  { cor: "#34d399", brilho: "rgba(52,211,153,0.28)", chip: "rgba(52,211,153,0.16)" },
  { cor: "#fb7185", brilho: "rgba(251,113,133,0.28)", chip: "rgba(251,113,133,0.16)" },
  { cor: "#a78bfa", brilho: "rgba(167,139,250,0.28)", chip: "rgba(167,139,250,0.16)" },
  { cor: "#fb923c", brilho: "rgba(251,146,60,0.28)", chip: "rgba(251,146,60,0.16)" },
  { cor: "#22d3ee", brilho: "rgba(34,211,238,0.28)", chip: "rgba(34,211,238,0.16)" },
  { cor: "#f472b6", brilho: "rgba(244,114,182,0.28)", chip: "rgba(244,114,182,0.16)" },
];

function acentoDe(indice: number): Acento {
  return ACENTOS[indice % ACENTOS.length];
}

function corCategoria(categoria: string): string {
  if (categoria === "mensalista") return "#fbbf24";
  if (categoria === "premium") return "#38bdf8";
  return "#94a3b8";
}

export const TimesSorteados = ({
  sorteio,
  titulo = "Escalação definida",
  compacto = false,
}: TimesSorteadosProps) => {
  const maiorMedia = sorteio.times.reduce((maior, time) => Math.max(maior, time.mediaNotas), 0);
  const escala = maiorMedia > 0 ? maiorMedia : 10;
  const escalados =
    sorteio.goleiros.length + sorteio.times.reduce((soma, time) => soma + time.jogadores.length, 0);

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", damping: 26, stiffness: 260 }}
      className="overflow-hidden rounded-2xl border border-slate-700/70 shadow-xl"
      style={{ background: "linear-gradient(158deg,#0b1220 0%,#101f2b 46%,#0a1a16 100%)" }}
    >
      <div
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(255,255,255,0.035) 0 26px, rgba(255,255,255,0) 26px 52px)",
        }}
        className={compacto ? "p-3.5" : "p-4"}
      >
        <header className="mb-3 flex flex-wrap items-center gap-2">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg text-sm"
            style={{
              background: "rgba(52,211,153,0.16)",
              border: "1px solid rgba(52,211,153,0.35)",
            }}
            aria-hidden="true"
          >
            🎲
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-black uppercase tracking-widest text-emerald-300">
              {titulo}
            </h3>
            <p className="text-[11px] text-slate-400">
              {escalados} escalados · sorteado {new Date(sorteio.geradoEm).toLocaleString("pt-BR")}
            </p>
          </div>
          <span
            className="rounded-lg px-2 py-1 text-[11px] font-black text-slate-100"
            style={{
              background: "rgba(255,255,255,0.07)",
              border: "1px solid rgba(255,255,255,0.12)",
            }}
            title="Diferença de nível geral entre o time mais forte e o mais fraco"
          >
            Δ {formatarNota(sorteio.equilibrio)}
          </span>
        </header>

        <div
          className="mb-3 rounded-xl px-3 py-2"
          style={{ background: "rgba(251,191,36,0.10)", border: "1px solid rgba(251,191,36,0.34)" }}
        >
          <p className="flex items-start gap-2 text-xs font-black leading-snug text-amber-200">
            <span className="shrink-0" aria-hidden="true">
              ⚠️
            </span>
            <span>
              Só joga quem está nesta escalação. Não há banco nem revezamento — quem não aparece
              aqui não participa.
            </span>
          </p>
        </div>

        <div className="space-y-2.5">
          {sorteio.times.map((time, indice) => {
            const acento = acentoDe(indice);
            const largura = Math.max(6, Math.min(100, (time.mediaNotas / escala) * 100));
            const posicoes = Object.entries(time.posicoes).filter(
              ([, quantidade]) => quantidade > 0,
            );

            return (
              <motion.article
                key={time.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.05 + indice * 0.07 }}
                className="rounded-xl p-3"
                style={{
                  background: "rgba(255,255,255,0.045)",
                  border: `1px solid ${acento.brilho}`,
                  boxShadow: `inset 3px 0 0 0 ${acento.cor}`,
                }}
              >
                <header className="flex items-center gap-2">
                  <h4 className="flex-1 text-base font-black text-white">{time.rotulo}</h4>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {time.jogadores.length} {time.jogadores.length === 1 ? "jogador" : "jogadores"}
                  </span>
                  <span
                    className="rounded-lg px-2 py-0.5 text-sm font-black"
                    style={{
                      background: acento.chip,
                      color: acento.cor,
                      border: `1px solid ${acento.brilho}`,
                    }}
                    title="Nível geral do time (0 a 10)"
                  >
                    {time.jogadores.length > 0 ? formatarNota(time.mediaNotas) : "—"}
                  </span>
                </header>

                <div
                  className="mt-2 h-1.5 overflow-hidden rounded-full"
                  style={{ background: "rgba(255,255,255,0.08)" }}
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${largura}%` }}
                    transition={{ delay: 0.15 + indice * 0.07, duration: 0.55, ease: "easeOut" }}
                    className="h-full rounded-full"
                    style={{ background: acento.cor, boxShadow: `0 0 12px ${acento.brilho}` }}
                  />
                </div>

                <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {LISTA_ATRIBUTOS.map((def) => {
                    const valor = time.atributos[def.chave];
                    return (
                      <div
                        key={`${time.id}-atr-${def.chave}`}
                        className="rounded-lg px-1.5 py-1"
                        style={{ background: "rgba(11,18,32,0.5)" }}
                        title={`${def.nome}: ${formatarNota(valor)}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-[9px] font-black uppercase"
                            style={{ color: def.cor }}
                          >
                            {def.sigla}
                          </span>
                          <span className="font-mono text-[10px] font-bold text-slate-200">
                            {formatarNota(valor)}
                          </span>
                        </div>
                        <div
                          className="mt-0.5 h-1 overflow-hidden rounded-full"
                          style={{ background: "rgba(255,255,255,0.1)" }}
                        >
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${(valor / 10) * 100}%`, background: def.cor }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {time.jogadores.length === 0 ? (
                  <p className="mt-2 text-xs italic text-slate-500">sem jogadores</p>
                ) : (
                  <ul className="mt-2.5 space-y-1">
                    {time.jogadores.map((jogador, posicao) => (
                      <motion.li
                        key={`${time.id}-${jogador.id}`}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.2 + indice * 0.07 + posicao * 0.03 }}
                        className="flex items-center gap-2 rounded-lg px-2 py-1"
                        style={{ background: "rgba(11,18,32,0.55)" }}
                      >
                        <span
                          className="w-9 shrink-0 rounded px-1 text-center text-[10px] font-black"
                          style={{ background: acento.chip, color: acento.cor }}
                        >
                          {abreviarPosicao(jogador.posicao)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold capitalize text-slate-100">
                          {jogador.nome}
                        </span>
                        <span
                          className="shrink-0 text-[10px] font-black"
                          style={{ color: corCategoria(jogador.categoria) }}
                        >
                          {siglaCategoria(jogador.categoria)}
                        </span>
                      </motion.li>
                    ))}
                  </ul>
                )}

                {posicoes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {posicoes.map(([posicao, quantidade]) => (
                      <span
                        key={`${time.id}-pos-${posicao}`}
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-300"
                        style={{ background: "rgba(255,255,255,0.06)" }}
                      >
                        {abreviarPosicao(posicao)} {quantidade}
                      </span>
                    ))}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>

        {sorteio.goleiros.length > 0 && (
          <div
            className="mt-3 rounded-xl p-3"
            style={{
              background: "rgba(56,189,248,0.08)",
              border: "1px solid rgba(56,189,248,0.25)",
            }}
          >
            <h4 className="mb-1.5 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-sky-300">
              <span aria-hidden="true">🧤</span> Goleiros · fixos
            </h4>
            <ul className="space-y-1">
              {sorteio.goleiros.map((goleiro) => (
                <li
                  key={`gol-${goleiro.id}`}
                  className="flex items-center gap-2 rounded-lg px-2 py-1"
                  style={{ background: "rgba(11,18,32,0.5)" }}
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold capitalize text-slate-100">
                    {goleiro.nome}
                  </span>
                  <span
                    className="text-[10px] font-black"
                    style={{ color: corCategoria(goleiro.categoria) }}
                  >
                    {siglaCategoria(goleiro.categoria)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-[10px] text-sky-200/70">
              Goleiros não entram no sorteio — cada um fica fixo de um lado.
            </p>
          </div>
        )}

        <footer className="mt-3 text-[10px] leading-relaxed text-slate-400">
          <p>
            O número ao lado do time é o nível geral (0 a 10). O sorteio equilibra os seis atributos
            entre os times, distribui as posições e reduz repetição de duplas. Notas individuais não
            são divulgadas.
          </p>
          <p className="mt-0.5">
            <strong style={{ color: "#fbbf24" }}>M</strong> mensalista ·{" "}
            <strong style={{ color: "#38bdf8" }}>P</strong> premium ·{" "}
            <strong style={{ color: "#94a3b8" }}>C</strong> comum · média geral{" "}
            {formatarNota(sorteio.mediaGeral)}
          </p>
        </footer>
      </div>
    </motion.section>
  );
};
