import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAvisos } from "../hooks/useAvisos";
import {
  type AvisoItem,
  type EstadoAviso,
  linkWhatsApp,
  montarMensagem,
  parsePrevia,
  type TamanhoAviso,
  type TomAviso,
  tempoRelativo,
} from "../lib/avisos";

interface AvisosTabProps {
  ativo: boolean;
}

interface EstiloEstado {
  rotulo: string;
  cor: string;
  brilho: string;
  fundo: string;
}

const ESTILOS: Record<EstadoAviso, EstiloEstado> = {
  disponivel: {
    rotulo: "Pronto",
    cor: "#34d399",
    brilho: "rgba(52,211,153,0.30)",
    fundo: "rgba(52,211,153,0.12)",
  },
  agendado: {
    rotulo: "Agendado",
    cor: "#a78bfa",
    brilho: "rgba(167,139,250,0.28)",
    fundo: "rgba(167,139,250,0.12)",
  },
  copiado: {
    rotulo: "Enviado",
    cor: "#38bdf8",
    brilho: "rgba(56,189,248,0.28)",
    fundo: "rgba(56,189,248,0.12)",
  },
  expirado: {
    rotulo: "Perdido",
    cor: "#fb7185",
    brilho: "rgba(251,113,133,0.28)",
    fundo: "rgba(251,113,133,0.12)",
  },
  obsoleto: {
    rotulo: "Sem efeito",
    cor: "#94a3b8",
    brilho: "rgba(148,163,184,0.24)",
    fundo: "rgba(148,163,184,0.10)",
  },
};

const ICONE_TIPO: Record<string, string> = {
  vespera: "🌙",
  prazo: "⏰",
  times: "🎲",
  proxima: "🔄",
};

const CSS = `
.pbb-scroll{scrollbar-width:thin;scrollbar-color:#1f6f52 rgba(255,255,255,.05)}
.pbb-scroll::-webkit-scrollbar{width:9px;height:9px}
.pbb-scroll::-webkit-scrollbar-track{background:rgba(255,255,255,.05);border-radius:99px}
.pbb-scroll::-webkit-scrollbar-thumb{background:linear-gradient(#34d399,#0f766e);border-radius:99px;border:2px solid transparent;background-clip:padding-box}
.pbb-scroll::-webkit-scrollbar-thumb:hover{background:linear-gradient(#6ee7b7,#14b8a6);background-clip:padding-box}
.pbb-range{-webkit-appearance:none;appearance:none;height:4px;border-radius:99px;background:rgba(255,255,255,.14);outline:none}
.pbb-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:16px;height:16px;border-radius:50%;background:#fbbf24;border:2px solid #0b1220;box-shadow:0 0 10px rgba(251,191,36,.55);cursor:pointer}
.pbb-range::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#fbbf24;border:2px solid #0b1220;cursor:pointer}
.pbb-fade{mask-image:linear-gradient(to bottom,transparent,#000 10px,#000 calc(100% - 10px),transparent)}
`;

function Rotulo({ children }: { children: React.ReactNode }) {
  return (
    <span className="mb-1.5 block text-[10px] font-black uppercase tracking-widest text-emerald-300/70">
      {children}
    </span>
  );
}

function Interruptor({
  ativo,
  aoTrocar,
  rotulo,
  detalhe,
}: {
  ativo: boolean;
  aoTrocar: (valor: boolean) => void;
  rotulo: string;
  detalhe: string;
}) {
  return (
    <button
      type="button"
      onClick={() => aoTrocar(!ativo)}
      aria-pressed={ativo}
      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors"
      style={{
        background: ativo ? "rgba(52,211,153,0.10)" : "rgba(255,255,255,0.035)",
        border: `1px solid ${ativo ? "rgba(52,211,153,0.32)" : "rgba(255,255,255,0.08)"}`,
      }}
    >
      <span
        className="relative h-4 w-7 shrink-0 rounded-full transition-colors"
        style={{ background: ativo ? "#34d399" : "rgba(255,255,255,0.18)" }}
      >
        <motion.span
          layout
          transition={{ type: "spring", damping: 24, stiffness: 380 }}
          className="absolute top-0.5 h-3 w-3 rounded-full bg-white"
          style={{ left: ativo ? 14 : 2 }}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-bold text-slate-100">{rotulo}</span>
        <span className="block truncate text-[10px] text-slate-400">{detalhe}</span>
      </span>
    </button>
  );
}

function Passo({
  rotulo,
  valor,
  sufixo,
  minimo,
  maximo,
  passo,
  aoTrocar,
}: {
  rotulo: string;
  valor: number;
  sufixo: string;
  minimo: number;
  maximo: number;
  passo: number;
  aoTrocar: (valor: number) => void;
}) {
  const limitar = (proximo: number) => Math.min(maximo, Math.max(minimo, proximo));
  return (
    <div
      className="rounded-xl px-2.5 py-2"
      style={{ background: "rgba(255,255,255,0.035)", border: "1px solid rgba(255,255,255,0.08)" }}
    >
      <Rotulo>{rotulo}</Rotulo>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={`Diminuir ${rotulo}`}
          onClick={() => aoTrocar(limitar(valor - passo))}
          className="h-6 w-6 shrink-0 rounded-lg text-sm font-black text-emerald-200 transition-colors hover:bg-white/10"
          style={{ background: "rgba(255,255,255,0.06)" }}
        >
          −
        </button>
        <span className="flex-1 text-center font-mono text-sm font-black text-amber-300">
          {String(valor).padStart(2, "0")}
          <span className="ml-0.5 text-[10px] text-slate-400">{sufixo}</span>
        </span>
        <button
          type="button"
          aria-label={`Aumentar ${rotulo}`}
          onClick={() => aoTrocar(limitar(valor + passo))}
          className="h-6 w-6 shrink-0 rounded-lg text-sm font-black text-emerald-200 transition-colors hover:bg-white/10"
          style={{ background: "rgba(255,255,255,0.06)" }}
        >
          +
        </button>
      </div>
    </div>
  );
}

function Seletor<T extends string>({
  rotulo,
  valor,
  opcoes,
  aoTrocar,
}: {
  rotulo: string;
  valor: T;
  opcoes: { valor: T; rotulo: string }[];
  aoTrocar: (valor: T) => void;
}) {
  return (
    <div
      className="rounded-xl px-2.5 py-2"
      style={{ background: "rgba(255,255,255,0.035)", border: "1px solid rgba(255,255,255,0.08)" }}
    >
      <Rotulo>{rotulo}</Rotulo>
      <div className="flex gap-1">
        {opcoes.map((opcao) => {
          const marcado = opcao.valor === valor;
          return (
            <button
              key={opcao.valor}
              type="button"
              onClick={() => aoTrocar(opcao.valor)}
              className="flex-1 rounded-lg px-1 py-1 text-[11px] font-bold transition-colors"
              style={{
                background: marcado ? "rgba(251,191,36,0.16)" : "rgba(255,255,255,0.05)",
                color: marcado ? "#fbbf24" : "#cbd5e1",
                border: `1px solid ${marcado ? "rgba(251,191,36,0.38)" : "transparent"}`,
              }}
            >
              {opcao.rotulo}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Previa({ texto }: { texto: string }) {
  const linhas = useMemo(() => parsePrevia(texto), [texto]);
  const agora = useMemo(
    () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    [],
  );

  return (
    <div
      className="pbb-scroll relative max-h-[420px] overflow-y-auto rounded-2xl p-3.5"
      style={{
        background: "#0b141a",
        backgroundImage:
          "radial-gradient(rgba(255,255,255,0.028) 1px, transparent 1px), radial-gradient(rgba(52,211,153,0.030) 1px, transparent 1px)",
        backgroundSize: "22px 22px, 34px 34px",
        backgroundPosition: "0 0, 11px 17px",
        border: "1px solid rgba(255,255,255,0.07)",
      }}
    >
      <div className="mb-2.5 flex justify-center">
        <span
          className="rounded-md px-2 py-0.5 text-[10px] font-semibold text-slate-300"
          style={{ background: "rgba(255,255,255,0.07)" }}
        >
          prévia · como aparece no grupo
        </span>
      </div>

      <div className="flex justify-end">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", damping: 26, stiffness: 300 }}
          className="relative max-w-[94%] rounded-xl rounded-tr-sm px-2.5 py-2 shadow-lg"
          style={{ background: "#005c4b", boxShadow: "0 1px 2px rgba(0,0,0,0.35)" }}
        >
          <span
            className="absolute -right-1.5 top-0 h-3 w-3"
            style={{
              background: "#005c4b",
              clipPath: "polygon(0 0, 100% 0, 0 100%)",
            }}
          />
          <div className="whitespace-pre-wrap break-words text-[13px] leading-[1.45] text-[#e9edef]">
            {linhas.map((linha) => (
              <div key={linha.chave} className="min-h-[1.45em]">
                {linha.pedacos.map((pedaco) => {
                  if (pedaco.tipo === "negrito")
                    return (
                      <strong key={pedaco.chave} className="font-bold">
                        {pedaco.valor}
                      </strong>
                    );
                  if (pedaco.tipo === "italico")
                    return (
                      <em key={pedaco.chave} className="italic">
                        {pedaco.valor}
                      </em>
                    );
                  if (pedaco.tipo === "riscado")
                    return (
                      <span key={pedaco.chave} className="line-through">
                        {pedaco.valor}
                      </span>
                    );
                  if (pedaco.tipo === "mono")
                    return (
                      <code key={pedaco.chave} className="font-mono text-[12px]">
                        {pedaco.valor}
                      </code>
                    );
                  if (pedaco.tipo === "link")
                    return (
                      <span key={pedaco.chave} className="text-[#53bdeb] underline">
                        {pedaco.valor}
                      </span>
                    );
                  return <span key={pedaco.chave}>{pedaco.valor}</span>;
                })}
              </div>
            ))}
          </div>
          <div className="mt-1 flex items-center justify-end gap-1">
            <span className="text-[10px] text-[#8696a0]">{agora}</span>
            <span className="text-[10px] text-[#53bdeb]">✓✓</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function Cartao({
  item,
  ativo,
  agora,
  aoSelecionar,
}: {
  item: AvisoItem;
  ativo: boolean;
  agora: number;
  aoSelecionar: () => void;
}) {
  const estilo = ESTILOS[item.estado];
  const partida = new Date(item.pelada.data_hora);
  const quando =
    item.estado === "agendado"
      ? `abre em ${tempoRelativo(item.abre - agora)}`
      : item.estado === "disponivel"
        ? `fecha em ${tempoRelativo(item.fecha - agora)}`
        : item.estado === "copiado" && item.copiadoEm
          ? `enviado ${new Date(item.copiadoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
          : item.estado === "obsoleto"
            ? "times já saíram"
            : "janela encerrada";

  return (
    <motion.button
      type="button"
      layout
      onClick={aoSelecionar}
      whileTap={{ scale: 0.985 }}
      className="relative w-full overflow-hidden rounded-xl p-2.5 text-left transition-colors"
      style={{
        background: ativo ? "rgba(52,211,153,0.10)" : "rgba(255,255,255,0.035)",
        border: `1px solid ${ativo ? "rgba(52,211,153,0.42)" : "rgba(255,255,255,0.07)"}`,
        boxShadow: ativo ? "inset 3px 0 0 0 #34d399" : "none",
      }}
    >
      <div className="flex items-start gap-2">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm"
          style={{ background: estilo.fundo, border: `1px solid ${estilo.brilho}` }}
          aria-hidden="true"
        >
          {ICONE_TIPO[item.tipo]}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h4 className="min-w-0 flex-1 truncate text-xs font-black text-slate-100">
              {item.titulo}
            </h4>
            <span
              className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase"
              style={{ background: estilo.fundo, color: estilo.cor }}
            >
              {estilo.rotulo}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] capitalize text-slate-300">
            {item.pelada.titulo}
          </p>
          <p className="truncate text-[10px] text-slate-500">
            {partida.toLocaleString("pt-BR", {
              weekday: "short",
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
          <p
            className="mt-1 flex items-center gap-1 text-[10px] font-semibold"
            style={{ color: estilo.cor }}
          >
            {item.estado === "disponivel" && (
              <motion.span
                animate={{ opacity: [1, 0.25, 1] }}
                transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.6 }}
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: estilo.cor }}
              />
            )}
            {quando}
          </p>
        </div>
      </div>
    </motion.button>
  );
}

export const AvisosTab = ({ ativo }: AvisosTabProps) => {
  const live = useAvisos(ativo);
  const [modo, setModo] = useState<"previa" | "bruto">("previa");
  const [aviso, setAviso] = useState<{ texto: string; tipo: "ok" | "erro" } | null>(null);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);

  const item = live.selecionado;
  const mensagem = useMemo(
    () => (item ? montarMensagem(item, live.config) : ""),
    [item, live.config],
  );

  useEffect(() => {
    if (!aviso) return;
    const timer = window.setTimeout(() => setAviso(null), 3200);
    return () => window.clearTimeout(timer);
  }, [aviso]);

  const copiar = useCallback(
    async (texto: string, registrar: AvisoItem | null) => {
      if (!texto) return;
      let ok = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(texto);
          ok = true;
        }
      } catch {
        ok = false;
      }
      if (!ok && areaRef.current) {
        areaRef.current.value = texto;
        areaRef.current.select();
        try {
          ok = document.execCommand("copy");
        } catch {
          ok = false;
        }
      }
      if (!ok) {
        setAviso({
          texto: "Não consegui copiar. Use a aba Texto bruto e copie na mão.",
          tipo: "erro",
        });
        setModo("bruto");
        return;
      }
      if (registrar) {
        const registrou = await live.marcarCopiado(registrar);
        setAviso({
          texto: registrou ? "Copiado e marcado como enviado ✓" : "Copiado ✓ (registro falhou)",
          tipo: "ok",
        });
      } else {
        setAviso({ texto: "Todos os prontos copiados ✓", tipo: "ok" });
      }
    },
    [live],
  );

  const baixar = useCallback(() => {
    const prontos = live.todos.filter((atual) => atual.estado === "disponivel");
    const alvo = prontos.length > 0 ? prontos : item ? [item] : [];
    if (alvo.length === 0) return;
    const conteudo = alvo
      .map((atual) => montarMensagem(atual, live.config))
      .join("\n\n────────────────────\n\n");
    const blob = new Blob([conteudo], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `avisos-pelada-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setAviso({ texto: `Arquivo com ${alvo.length} aviso(s) baixado ✓`, tipo: "ok" });
  }, [live, item]);

  const prontos = live.contagem.disponivel;
  const caracteres = mensagem.length;

  return (
    <section className="relative">
      <style>{CSS}</style>
      <textarea
        ref={areaRef}
        aria-hidden="true"
        tabIndex={-1}
        readOnly
        className="pointer-events-none fixed -left-[9999px] top-0 h-1 w-1 opacity-0"
      />

      <div
        className="overflow-hidden rounded-3xl"
        style={{
          background: "linear-gradient(158deg,#07100c 0%,#0c1a16 44%,#0a1420 100%)",
          border: "1px solid rgba(52,211,153,0.18)",
          boxShadow: "0 24px 60px -30px rgba(0,0,0,0.85)",
        }}
      >
        <div
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, rgba(255,255,255,0.028) 0 30px, rgba(255,255,255,0) 30px 60px)",
          }}
        >
          <header
            className="flex flex-wrap items-center gap-3 px-4 py-4"
            style={{ borderBottom: "1px solid rgba(52,211,153,0.16)" }}
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-lg"
              style={{
                background: "rgba(251,191,36,0.14)",
                border: "1px solid rgba(251,191,36,0.34)",
                boxShadow: "0 0 22px rgba(251,191,36,0.18)",
              }}
              aria-hidden="true"
            >
              📣
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-black uppercase tracking-widest text-emerald-300">
                Central de avisos
              </h2>
              <p className="text-[11px] text-slate-400">
                copie e cole no grupo da pelada · {caracteres} caracteres na mensagem
              </p>
            </div>
            <span
              className="rounded-lg px-2.5 py-1 text-xs font-black"
              style={{
                background: prontos > 0 ? "rgba(52,211,153,0.16)" : "rgba(255,255,255,0.06)",
                color: prontos > 0 ? "#34d399" : "#94a3b8",
                border: `1px solid ${prontos > 0 ? "rgba(52,211,153,0.4)" : "rgba(255,255,255,0.1)"}`,
              }}
            >
              {prontos} pronto{prontos === 1 ? "" : "s"}
            </span>
            <span className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-300">
              <span
                className={`h-1.5 w-1.5 rounded-full ${live.tempoReal ? "animate-pulse bg-emerald-400" : "bg-amber-400"}`}
              />
              {live.tempoReal ? "tempo real" : "sincronizando"}
            </span>
          </header>

          <div className="flex flex-wrap gap-1.5 px-4 py-3">
            {(
              [
                { chave: "todos", rotulo: `Todos ${live.todos.length}` },
                { chave: "disponivel", rotulo: `Prontos ${live.contagem.disponivel}` },
                { chave: "agendado", rotulo: `Agendados ${live.contagem.agendado}` },
                { chave: "copiado", rotulo: `Enviados ${live.contagem.copiado}` },
                { chave: "expirado", rotulo: `Perdidos ${live.contagem.expirado}` },
                { chave: "obsoleto", rotulo: `Sem efeito ${live.contagem.obsoleto}` },
              ] as { chave: "todos" | EstadoAviso; rotulo: string }[]
            ).map((opcao) => {
              const marcado = live.filtro === opcao.chave;
              return (
                <button
                  key={opcao.chave}
                  type="button"
                  onClick={() => live.setFiltro(opcao.chave)}
                  className="rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors"
                  style={{
                    background: marcado ? "rgba(52,211,153,0.16)" : "rgba(255,255,255,0.05)",
                    color: marcado ? "#6ee7b7" : "#cbd5e1",
                    border: `1px solid ${marcado ? "rgba(52,211,153,0.4)" : "rgba(255,255,255,0.08)"}`,
                  }}
                >
                  {opcao.rotulo}
                </button>
              );
            })}
          </div>

          <AnimatePresence>
            {(aviso || live.erro) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="px-4"
              >
                <p
                  className="mb-3 rounded-xl px-3 py-2 text-center text-xs font-bold"
                  style={{
                    background:
                      live.erro || aviso?.tipo === "erro"
                        ? "rgba(251,113,133,0.14)"
                        : "rgba(52,211,153,0.14)",
                    color: live.erro || aviso?.tipo === "erro" ? "#fda4af" : "#6ee7b7",
                    border: `1px solid ${live.erro || aviso?.tipo === "erro" ? "rgba(251,113,133,0.35)" : "rgba(52,211,153,0.35)"}`,
                  }}
                >
                  {live.erro || aviso?.texto}
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="grid gap-4 px-4 pb-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
            <div className="min-w-0">
              <h3 className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
                Fila de avisos
              </h3>
              {live.carregando ? (
                <div className="space-y-2">
                  {["a", "b", "c", "d"].map((chave) => (
                    <div
                      key={`sk-${chave}`}
                      className="h-[86px] animate-pulse rounded-xl bg-white/5"
                    />
                  ))}
                </div>
              ) : live.itens.length === 0 ? (
                <div
                  className="rounded-xl px-3 py-8 text-center"
                  style={{
                    background: "rgba(255,255,255,0.03)",
                    border: "1px dashed rgba(255,255,255,0.12)",
                  }}
                >
                  <p className="text-sm font-bold text-slate-300">Nada nesta fila</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Troque o filtro ou crie uma partida para gerar avisos.
                  </p>
                </div>
              ) : (
                <div className="pbb-scroll pbb-fade max-h-[440px] space-y-2 overflow-y-auto pr-1">
                  {live.itens.map((atual) => (
                    <Cartao
                      key={atual.id}
                      item={atual}
                      ativo={atual.id === item?.id}
                      agora={live.agora}
                      aoSelecionar={() => live.selecionar(atual.id)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-3">
              {item ? (
                <>
                  <div
                    className="rounded-xl px-3 py-2.5"
                    style={{
                      background: "rgba(255,255,255,0.035)",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base" aria-hidden="true">
                        {ICONE_TIPO[item.tipo]}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-black text-slate-100">
                          {item.titulo}
                        </h3>
                        <p className="truncate text-[11px] text-slate-400">{item.resumo}</p>
                      </div>
                      <div className="flex gap-1">
                        {(
                          [
                            { chave: "previa", rotulo: "Prévia" },
                            { chave: "bruto", rotulo: "Texto bruto" },
                          ] as { chave: "previa" | "bruto"; rotulo: string }[]
                        ).map((opcao) => (
                          <button
                            key={opcao.chave}
                            type="button"
                            onClick={() => setModo(opcao.chave)}
                            className="rounded-lg px-2 py-1 text-[11px] font-bold transition-colors"
                            style={{
                              background:
                                modo === opcao.chave
                                  ? "rgba(56,189,248,0.16)"
                                  : "rgba(255,255,255,0.05)",
                              color: modo === opcao.chave ? "#7dd3fc" : "#cbd5e1",
                              border: `1px solid ${modo === opcao.chave ? "rgba(56,189,248,0.38)" : "transparent"}`,
                            }}
                          >
                            {opcao.rotulo}
                          </button>
                        ))}
                      </div>
                    </div>
                    {item.estado === "agendado" && (
                      <p className="mt-2 text-[10px] font-semibold text-violet-300">
                        Ainda não abriu — você pode copiar agora se quiser adiantar.
                      </p>
                    )}
                    {item.estado === "obsoleto" && (
                      <p className="mt-2 text-[10px] font-semibold text-slate-400">
                        Os times já saíram: este aviso perdeu o sentido.
                      </p>
                    )}
                    {item.estado === "expirado" && (
                      <p className="mt-2 text-[10px] font-semibold text-rose-300">
                        A janela fechou sem envio registrado.
                      </p>
                    )}
                  </div>

                  {modo === "previa" ? (
                    <Previa texto={mensagem} />
                  ) : (
                    <pre
                      className="pbb-scroll max-h-[420px] overflow-auto whitespace-pre-wrap break-words rounded-2xl px-3 py-3 font-mono text-[12px] leading-relaxed text-emerald-100"
                      style={{
                        background: "rgba(0,0,0,0.42)",
                        border: "1px solid rgba(52,211,153,0.18)",
                      }}
                    >
                      {mensagem}
                    </pre>
                  )}

                  <div className="grid gap-2 sm:grid-cols-3">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      disabled={live.salvando === item.id}
                      onClick={() => void copiar(mensagem, item)}
                      className="flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-black text-emerald-950 transition-colors disabled:opacity-60"
                      style={{
                        background: "linear-gradient(135deg,#34d399,#10b981)",
                        boxShadow: "0 8px 24px -12px rgba(52,211,153,0.8)",
                      }}
                    >
                      {live.salvando === item.id ? "registrando…" : "📋 Copiar e marcar"}
                    </motion.button>

                    <a
                      href={linkWhatsApp(mensagem)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-black text-slate-100 transition-colors"
                      style={{
                        background: "rgba(255,255,255,0.06)",
                        border: "1px solid rgba(255,255,255,0.14)",
                      }}
                    >
                      ↗ Abrir WhatsApp
                    </a>

                    {item.copiadoEm ? (
                      <button
                        type="button"
                        disabled={live.salvando === item.id}
                        onClick={() => void live.desmarcar(item)}
                        className="rounded-xl py-3 text-sm font-bold text-sky-200 transition-colors disabled:opacity-60"
                        style={{
                          background: "rgba(56,189,248,0.10)",
                          border: "1px solid rgba(56,189,248,0.3)",
                        }}
                      >
                        ↺ Desfazer envio
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={baixar}
                        className="rounded-xl py-3 text-sm font-bold text-amber-200 transition-colors"
                        style={{
                          background: "rgba(251,191,36,0.10)",
                          border: "1px solid rgba(251,191,36,0.3)",
                        }}
                      >
                        ⤓ Baixar .txt
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div
                  className="rounded-2xl px-4 py-14 text-center"
                  style={{
                    background: "rgba(255,255,255,0.03)",
                    border: "1px dashed rgba(255,255,255,0.12)",
                  }}
                >
                  <p className="text-sm font-bold text-slate-300">Nenhum aviso selecionado</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Escolha um item da fila para ver a mensagem pronta.
                  </p>
                </div>
              )}

              <div
                className="rounded-2xl p-3"
                style={{
                  background: "rgba(255,255,255,0.035)",
                  border: "1px solid rgba(251,191,36,0.20)",
                }}
              >
                <div className="mb-2.5 flex items-center gap-2">
                  <span className="text-sm" aria-hidden="true">
                    🎛️
                  </span>
                  <h3 className="flex-1 text-[10px] font-black uppercase tracking-widest text-amber-300">
                    Ajustes da mensagem · aplicados ao vivo
                  </h3>
                  <button
                    type="button"
                    onClick={live.variar}
                    className="rounded-lg px-2 py-1 text-[10px] font-black text-violet-200"
                    style={{
                      background: "rgba(167,139,250,0.12)",
                      border: "1px solid rgba(167,139,250,0.32)",
                    }}
                  >
                    🎲 Variar texto
                  </button>
                  <button
                    type="button"
                    onClick={live.restaurar}
                    className="rounded-lg px-2 py-1 text-[10px] font-black text-slate-300"
                    style={{
                      background: "rgba(255,255,255,0.06)",
                      border: "1px solid rgba(255,255,255,0.12)",
                    }}
                  >
                    ↺ Padrão
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <Seletor<TomAviso>
                    rotulo="Tom"
                    valor={live.config.tom}
                    aoTrocar={(valor) => live.ajustar("tom", valor)}
                    opcoes={[
                      { valor: "direto", rotulo: "Direto" },
                      { valor: "animado", rotulo: "Animado" },
                      { valor: "formal", rotulo: "Formal" },
                    ]}
                  />
                  <Seletor<TamanhoAviso>
                    rotulo="Tamanho"
                    valor={live.config.tamanho}
                    aoTrocar={(valor) => live.ajustar("tamanho", valor)}
                    opcoes={[
                      { valor: "enxuto", rotulo: "Enxuto" },
                      { valor: "completo", rotulo: "Completo" },
                    ]}
                  />

                  <div
                    className="rounded-xl px-2.5 py-2"
                    style={{
                      background: "rgba(255,255,255,0.035)",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <Rotulo>Emojis · nível {live.config.emojis}</Rotulo>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      step={1}
                      value={live.config.emojis}
                      onChange={(evento) =>
                        live.ajustar("emojis", Number.parseInt(evento.target.value, 10))
                      }
                      className="pbb-range w-full"
                      aria-label="Densidade de emojis"
                    />
                    <div className="mt-1 flex justify-between text-[9px] text-slate-500">
                      <span>nenhum</span>
                      <span>mínimo</span>
                      <span>normal</span>
                      <span>cheio</span>
                    </div>
                  </div>

                  <Passo
                    rotulo="Hora do aviso da véspera"
                    valor={live.config.horaVespera}
                    sufixo="h"
                    minimo={0}
                    maximo={23}
                    passo={1}
                    aoTrocar={(valor) => live.ajustar("horaVespera", valor)}
                  />
                  <Passo
                    rotulo="Antecedência do prazo"
                    valor={live.config.antecedencia}
                    sufixo="min"
                    minimo={15}
                    maximo={180}
                    passo={15}
                    aoTrocar={(valor) => live.ajustar("antecedencia", valor)}
                  />
                  <Passo
                    rotulo="Hora do aviso da próxima"
                    valor={live.config.horaProxima}
                    sufixo="h"
                    minimo={0}
                    maximo={23}
                    passo={1}
                    aoTrocar={(valor) => live.ajustar("horaProxima", valor)}
                  />

                  <Interruptor
                    rotulo="Link do app"
                    detalhe="endereço para confirmar"
                    ativo={live.config.link}
                    aoTrocar={(valor) => live.ajustar("link", valor)}
                  />
                  <Interruptor
                    rotulo="Fila de espera"
                    detalhe="nomes de quem está esperando"
                    ativo={live.config.espera}
                    aoTrocar={(valor) => live.ajustar("espera", valor)}
                  />
                  <Interruptor
                    rotulo="Média dos times"
                    detalhe="estrelas por time, nunca por jogador"
                    ativo={live.config.estrelas}
                    aoTrocar={(valor) => live.ajustar("estrelas", valor)}
                  />
                  <Interruptor
                    rotulo="Lembrete de valor"
                    detalhe="cita o acerto com o admin"
                    ativo={live.config.valores}
                    aoTrocar={(valor) => live.ajustar("valores", valor)}
                  />

                  <div
                    className="rounded-xl px-2.5 py-2"
                    style={{
                      background: "rgba(255,255,255,0.035)",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <Rotulo>Assinatura (opcional)</Rotulo>
                    <input
                      type="text"
                      value={live.config.assinatura}
                      maxLength={80}
                      placeholder="ex: Administração da pelada"
                      onChange={(evento) => live.ajustar("assinatura", evento.target.value)}
                      className="w-full rounded-lg bg-black/30 px-2 py-1 text-xs text-slate-100 outline-none placeholder:text-slate-600"
                      style={{ border: "1px solid rgba(255,255,255,0.1)" }}
                    />
                  </div>

                  <div
                    className="rounded-xl px-2.5 py-2"
                    style={{
                      background: "rgba(255,255,255,0.035)",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <Rotulo>Endereço do app</Rotulo>
                    <input
                      type="text"
                      value={live.config.urlApp}
                      placeholder="https://…"
                      onChange={(evento) => live.ajustar("urlApp", evento.target.value)}
                      className="w-full rounded-lg bg-black/30 px-2 py-1 font-mono text-[11px] text-sky-200 outline-none placeholder:text-slate-600"
                      style={{ border: "1px solid rgba(255,255,255,0.1)" }}
                    />
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void copiar(
                        live.todos
                          .filter((atual) => atual.estado === "disponivel")
                          .map((atual) => montarMensagem(atual, live.config))
                          .join("\n\n────────────────────\n\n"),
                        null,
                      )
                    }
                    disabled={prontos === 0}
                    className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-emerald-200 transition-colors disabled:opacity-40"
                    style={{
                      background: "rgba(52,211,153,0.10)",
                      border: "1px solid rgba(52,211,153,0.3)",
                    }}
                  >
                    📋 Copiar todos os prontos ({prontos})
                  </button>
                  <button
                    type="button"
                    onClick={baixar}
                    className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-amber-200 transition-colors"
                    style={{
                      background: "rgba(251,191,36,0.10)",
                      border: "1px solid rgba(251,191,36,0.3)",
                    }}
                  >
                    ⤓ Exportar .txt
                  </button>
                  <button
                    type="button"
                    onClick={() => void live.recarregar()}
                    className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-300 transition-colors"
                    style={{
                      background: "rgba(255,255,255,0.06)",
                      border: "1px solid rgba(255,255,255,0.12)",
                    }}
                  >
                    ⟳ Atualizar fila
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
