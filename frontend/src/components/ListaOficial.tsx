import { motion } from "framer-motion";
import {
  classeCategoria,
  type JogadorRegistro,
  type Listas,
  type Slot,
  siglaCategoria,
} from "../lib/pelada";

interface ListaOficialProps {
  listas: Listas;
  vagasGoleiros: number;
  vagasLinha: number;
  congeladaEm: string | null;
  persisted: boolean;
  motivo: "prazo" | "completa";
}

function titularesDe(slots: Slot[]): JogadorRegistro[] {
  const resultado: JogadorRegistro[] = [];
  for (const slot of slots) {
    if (slot.tipo === "jogador") resultado.push(slot.jogador);
  }
  return resultado;
}

const Bloco = ({
  titulo,
  icone,
  jogadores,
  vagas,
  tom,
}: {
  titulo: string;
  icone: string;
  jogadores: JogadorRegistro[];
  vagas: number;
  tom: string;
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center gap-2">
      <span className="text-sm" aria-hidden="true">
        {icone}
      </span>
      <h4 className={`flex-1 text-sm font-bold ${tom}`}>{titulo}</h4>
      <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
        {jogadores.length}/{vagas}
      </span>
    </div>
    {jogadores.length === 0 ? (
      <p className="text-xs italic text-slate-400">nenhum escalado</p>
    ) : (
      jogadores.map((jogador, posicao) => (
        <motion.div
          key={`of-${jogador.id}`}
          layout
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: Math.min(posicao * 0.03, 0.4) }}
          className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 shadow-sm"
        >
          <span className="w-6 shrink-0 text-right font-mono text-xs font-bold text-slate-400">
            {posicao + 1}.
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold capitalize text-slate-800">
            {jogador.nome}
          </span>
          <span className="shrink-0 text-[10px] font-medium text-slate-400">{jogador.posicao}</span>
          <span
            className={`shrink-0 rounded-full px-1.5 text-[10px] font-black ${classeCategoria(jogador.categoria)}`}
          >
            {siglaCategoria(jogador.categoria)}
          </span>
        </motion.div>
      ))
    )}
  </div>
);

export const ListaOficial = ({
  listas,
  vagasGoleiros,
  vagasLinha,
  congeladaEm,
  persisted,
  motivo,
}: ListaOficialProps) => {
  const goleiros = titularesDe(listas.goleiros);
  const linha = titularesDe(listas.linha);
  const escalados = goleiros.length + linha.length;
  const vagas = vagasGoleiros + vagasLinha;

  const selo = congeladaEm ? "CONGELADA" : motivo === "completa" ? "COMPLETA" : "FECHANDO";
  const detalhe = congeladaEm
    ? `fechada em ${new Date(congeladaEm).toLocaleString("pt-BR")}`
    : motivo === "completa"
      ? "lista completou e travou antes do prazo"
      : "prazo encerrado — fechando lista";

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4 rounded-2xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 via-sky-50 to-amber-50 p-4"
    >
      <header className="flex items-center gap-2">
        <span className="text-lg" aria-hidden="true">
          🔒
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-black uppercase tracking-widest text-emerald-800">
            Lista oficial
          </h3>
          <p className="text-[11px] text-slate-600">{detalhe}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${
            persisted || motivo === "completa"
              ? "bg-emerald-600 text-white"
              : "bg-amber-400 text-amber-950"
          }`}
        >
          {selo}
        </span>
      </header>

      <div
        className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3"
        style={{ boxShadow: "0 0 0 4px rgba(251,191,36,0.12)" }}
      >
        <p className="flex items-start gap-2 text-sm font-black leading-snug text-amber-900">
          <span className="shrink-0" aria-hidden="true">
            ⚠️
          </span>
          <span>Só joga quem está nesta lista.</span>
        </p>
        <p className="mt-1 pl-6 text-[11px] font-semibold leading-relaxed text-amber-800">
          Não há banco nem revezamento. Quem não aparece aqui não participa desta partida — são{" "}
          {vagasGoleiros} goleiros e {vagasLinha} de linha, e mais ninguém.
        </p>
      </div>

      <Bloco
        titulo="Goleiros"
        icone="🧤"
        jogadores={goleiros}
        vagas={vagasGoleiros}
        tom="text-sky-800"
      />

      <Bloco
        titulo="Jogadores de Linha"
        icone="👟"
        jogadores={linha}
        vagas={vagasLinha}
        tom="text-emerald-800"
      />

      <footer className="rounded-lg border border-emerald-200 bg-white/70 p-2.5 text-[11px] leading-relaxed text-slate-600">
        <p>
          <strong className="text-emerald-700">
            {escalados}/{vagas}
          </strong>{" "}
          escalados · ordem: mensalista → premium → comum, por horário de confirmação.
        </p>
        <p className="mt-1">
          <strong className="text-amber-600">M</strong> mensalista ·{" "}
          <strong className="text-sky-600">P</strong> premium ·{" "}
          <strong className="text-slate-600">C</strong> comum
        </p>
      </footer>
    </motion.section>
  );
};
