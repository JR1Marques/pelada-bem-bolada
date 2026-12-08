import { motion } from "framer-motion";
import { classeCategoria, type JogadorRegistro, type Listas, siglaCategoria } from "../lib/pelada";

interface ListaOficialProps {
  listas: Listas;
  vagasGoleiros: number;
  vagasLinha: number;
  congeladaEm: string | null;
  persisted: boolean;
}

const Bloco = ({
  titulo,
  jogadores,
  vagas,
  tom,
}: {
  titulo: string;
  jogadores: JogadorRegistro[];
  vagas: number;
  tom: string;
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center gap-2">
      <h4 className={`flex-1 text-sm font-bold ${tom}`}>{titulo}</h4>
      <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
        {jogadores.length}/{vagas}
      </span>
    </div>
    {jogadores.length === 0 ? (
      <p className="text-xs italic text-slate-400">nenhum confirmado</p>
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
          <span className="flex-1 truncate text-sm font-semibold capitalize text-slate-800">
            {jogador.nome}
          </span>
          <span className="text-[10px] font-medium text-slate-400">{jogador.posicao}</span>
          <span
            className={`rounded-full px-1.5 text-[10px] font-black ${classeCategoria(jogador.categoria)}`}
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
}: ListaOficialProps) => {
  const deFora = [...listas.esperaGoleiros, ...listas.esperaLinha];
  const total = listas.titulares.length;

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
        <div className="flex-1">
          <h3 className="text-sm font-black uppercase tracking-widest text-emerald-800">
            Lista oficial
          </h3>
          <p className="text-[11px] text-slate-600">
            {congeladaEm
              ? `fechada em ${new Date(congeladaEm).toLocaleString("pt-BR")}`
              : "prazo encerrado — fechando lista"}
          </p>
        </div>
        <span
          className={`rounded-full px-2 py-1 text-[10px] font-black ${
            persisted ? "bg-emerald-600 text-white" : "bg-amber-400 text-amber-950"
          }`}
        >
          {persisted ? "CONGELADA" : "FECHANDO"}
        </span>
      </header>

      <Bloco
        titulo="Goleiros"
        jogadores={listas.goleiros
          .filter((slot) => slot.tipo === "jogador")
          .map((slot) => (slot.tipo === "jogador" ? slot.jogador : null))
          .filter((jogador): jogador is JogadorRegistro => jogador !== null)}
        vagas={vagasGoleiros}
        tom="text-sky-800"
      />

      <Bloco
        titulo="Jogadores de Linha"
        jogadores={listas.linha
          .filter((slot) => slot.tipo === "jogador")
          .map((slot) => (slot.tipo === "jogador" ? slot.jogador : null))
          .filter((jogador): jogador is JogadorRegistro => jogador !== null)}
        vagas={vagasLinha}
        tom="text-emerald-800"
      />

      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <h4 className="flex-1 text-sm font-bold text-rose-700">De fora</h4>
          <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-600">
            {deFora.length}
          </span>
        </div>
        {deFora.length === 0 ? (
          <p className="text-xs italic text-emerald-700">todos os confirmados entraram 🎉</p>
        ) : (
          deFora.map((jogador, posicao) => (
            <motion.div
              key={`fora-${jogador.id}`}
              layout
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5"
            >
              <span className="w-6 shrink-0 text-right font-mono text-xs font-bold text-rose-300">
                {posicao + 1}.
              </span>
              <span className="flex-1 truncate text-sm font-medium capitalize text-rose-500 line-through">
                {jogador.nome}
              </span>
              <span
                className={`rounded-full px-1.5 text-[10px] font-black ${classeCategoria(jogador.categoria)}`}
              >
                {siglaCategoria(jogador.categoria)}
              </span>
            </motion.div>
          ))
        )}
      </div>

      <footer className="rounded-lg border border-emerald-200 bg-white/70 p-2.5 text-[11px] leading-relaxed text-slate-600">
        <p>
          <strong>{total}</strong> titulares · ordem: mensalista → premium → comum, por horário de
          confirmação.
        </p>
      </footer>
    </motion.section>
  );
};
