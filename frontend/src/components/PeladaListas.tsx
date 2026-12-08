import { motion } from "framer-motion";
import {
  classeCategoria,
  type JogadorRegistro,
  type Listas,
  type Slot,
  siglaCategoria,
} from "../lib/pelada";

interface PeladaListasProps {
  listas: Listas;
  vagasGoleiros: number;
  vagasLinha: number;
  meuUsuarioId: string | null;
}

function chaveSlot(slot: Slot, prefixo: string): string {
  if (slot.tipo === "jogador") return `${prefixo}-${slot.jogador.id}`;
  return `${prefixo}-${slot.tipo}-${slot.ordem}`;
}

const TituloSecao = ({
  icone,
  texto,
  contador,
  tom,
}: {
  icone: string;
  texto: string;
  contador: string;
  tom: string;
}) => (
  <div className="flex items-center gap-2">
    <span
      className={`flex h-6 w-6 items-center justify-center rounded-md text-xs ${tom}`}
      aria-hidden="true"
    >
      {icone}
    </span>
    <h4 className="flex-1 text-sm font-bold text-slate-800">{texto}</h4>
    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
      {contador}
    </span>
  </div>
);

const LinhaSlot = ({ slot, prefixo }: { slot: Slot; prefixo: string }) => {
  const numero = (
    <span className="w-6 shrink-0 text-right font-mono text-xs font-bold text-slate-400">
      {slot.ordem}.
    </span>
  );

  if (slot.tipo === "vazia") {
    return (
      <motion.div
        key={chaveSlot(slot, prefixo)}
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: Math.min(slot.ordem * 0.02, 0.3) }}
        className="flex items-center gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-2 py-1.5"
      >
        {numero}
        <span className="text-xs italic text-slate-400">vaga livre</span>
      </motion.div>
    );
  }

  if (slot.tipo === "reservada") {
    return (
      <motion.div
        key={chaveSlot(slot, prefixo)}
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: Math.min(slot.ordem * 0.02, 0.3) }}
        className="flex items-center gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-2 py-1.5"
      >
        {numero}
        <span className="flex-1 text-xs font-semibold text-amber-700">reservada · mensalista</span>
        <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-black text-amber-950">
          M
        </span>
      </motion.div>
    );
  }

  const jogador = slot.jogador;
  return (
    <motion.div
      key={chaveSlot(slot, prefixo)}
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: Math.min(slot.ordem * 0.02, 0.3) }}
      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 shadow-sm"
    >
      {numero}
      <span className="flex-1 truncate text-sm font-semibold capitalize text-slate-800">
        {jogador.nome}
      </span>
      {jogador.pagou && (
        <span className="text-[10px] font-bold text-emerald-600" title="Pago">
          R$
        </span>
      )}
      <span
        className={`rounded-full px-1.5 text-[10px] font-black ${classeCategoria(jogador.categoria)}`}
      >
        {siglaCategoria(jogador.categoria)}
      </span>
    </motion.div>
  );
};

const ListaEspera = ({
  titulo,
  jogadores,
  prefixo,
}: {
  titulo: string;
  jogadores: JogadorRegistro[];
  prefixo: string;
}) => (
  <div className="space-y-1.5">
    <TituloSecao
      icone="⏳"
      texto={titulo}
      contador={String(jogadores.length)}
      tom="bg-slate-200 text-slate-700"
    />
    {jogadores.length === 0 ? (
      <p className="pl-8 text-xs italic text-slate-400">ninguém na espera</p>
    ) : (
      jogadores.map((jogador, posicao) => (
        <motion.div
          key={`${prefixo}-${jogador.id}`}
          layout
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5"
        >
          <span className="w-6 shrink-0 text-right font-mono text-xs font-bold text-slate-400">
            {posicao + 1}.
          </span>
          <span className="flex-1 truncate text-sm font-medium capitalize text-slate-700">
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
);

export const PeladaListas = ({
  listas,
  vagasGoleiros,
  vagasLinha,
  meuUsuarioId,
}: PeladaListasProps) => {
  const goleirosOcupados = listas.goleiros.filter((slot) => slot.tipo === "jogador").length;
  const linhaOcupados = listas.linha.filter((slot) => slot.tipo === "jogador").length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-500">
          Lista de confirmação
        </h3>
        {meuUsuarioId && <span className="font-mono text-[10px] text-slate-400">ao vivo</span>}
      </div>

      <div className="space-y-1.5">
        <TituloSecao
          icone="🧤"
          texto="Goleiros"
          contador={`${goleirosOcupados}/${vagasGoleiros}`}
          tom="bg-sky-100 text-sky-700"
        />
        {listas.goleiros.map((slot) => (
          <LinhaSlot key={chaveSlot(slot, "gol")} slot={slot} prefixo="gol" />
        ))}
      </div>

      <ListaEspera titulo="Espera Goleiros" jogadores={listas.esperaGoleiros} prefixo="gol-esp" />

      <div className="space-y-1.5">
        <TituloSecao
          icone="👟"
          texto="Jogadores de Linha"
          contador={`${linhaOcupados}/${vagasLinha}`}
          tom="bg-emerald-100 text-emerald-700"
        />
        {listas.linha.map((slot) => (
          <LinhaSlot key={chaveSlot(slot, "lin")} slot={slot} prefixo="lin" />
        ))}
      </div>

      <ListaEspera titulo="Espera para Linha" jogadores={listas.esperaLinha} prefixo="lin-esp" />

      <div className="space-y-1.5">
        <TituloSecao
          icone="🚫"
          texto="Mensalistas Ausentes"
          contador={String(listas.ausentes.length)}
          tom="bg-rose-100 text-rose-700"
        />
        {listas.ausentes.length === 0 ? (
          <p className="pl-8 text-xs italic text-slate-400">nenhuma ausência registrada</p>
        ) : (
          listas.ausentes.map((jogador) => (
            <motion.div
              key={`aus-${jogador.id}`}
              layout
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5"
            >
              <span className="flex-1 truncate text-sm font-medium capitalize text-rose-500 line-through">
                {jogador.nome}
              </span>
              <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-black text-white">
                M
              </span>
            </motion.div>
          ))
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
        <p>
          <strong className="text-amber-600">M</strong> Mensalista ·{" "}
          <strong className="text-sky-600">P</strong> Premium ·{" "}
          <strong className="text-slate-600">C</strong> Comum
        </p>
        <p className="mt-1">
          Mensalista entra direto. Avulso assume vaga quando um mensalista registra ausência ou
          quando o prazo encerra.
        </p>
      </div>
    </div>
  );
};
