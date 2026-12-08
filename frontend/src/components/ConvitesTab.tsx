import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useConvites } from "../hooks/useConvites";
import {
  type Categoria,
  type InfoConvite,
  linkConvite,
  linkWhatsApp,
  mensagemConvite,
  type Pedido,
  ROTULO_CATEGORIA,
} from "../lib/convites";
import { supabase } from "../lib/supabase";

interface ConvitesTabProps {
  ativo: boolean;
}

const CSS = `
.cnv-adm-scroll{scrollbar-width:thin;scrollbar-color:#0ea5e9 rgba(255,255,255,.06)}
.cnv-adm-scroll::-webkit-scrollbar{width:9px}
.cnv-adm-scroll::-webkit-scrollbar-track{background:rgba(255,255,255,.06);border-radius:99px}
.cnv-adm-scroll::-webkit-scrollbar-thumb{background:linear-gradient(#38bdf8,#1e3a8a);border-radius:99px;border:2px solid transparent;background-clip:padding-box}
.cnv-adm-input{width:100%;border-radius:10px;padding:8px 10px;font-size:13px;color:#f1f5f9;background:rgba(0,0,0,.32);border:1px solid rgba(255,255,255,.12);outline:none}
.cnv-adm-input:focus{border-color:rgba(56,189,248,.55)}
`;

function corCategoria(categoria: Categoria): string {
  if (categoria === "mensalista") return "#fbbf24";
  if (categoria === "premium") return "#38bdf8";
  return "#94a3b8";
}

export const ConvitesTab = ({ ativo }: ConvitesTabProps) => {
  const live = useConvites(ativo);
  const [rotulo, setRotulo] = useState("Convite do grupo");
  const [dias, setDias] = useState(30);
  const [maxUsos, setMaxUsos] = useState(0);
  const [categoria, setCategoria] = useState<Categoria>("comum");
  const [aviso, setAviso] = useState<{ texto: string; ok: boolean } | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [escolha, setEscolha] = useState<Record<string, Categoria>>({});
  const [confirmando, setConfirmando] = useState<string | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const timer = window.setTimeout(() => setAviso(null), 3200);
    return () => window.clearTimeout(timer);
  }, [aviso]);

  const copiar = useCallback(async (texto: string, chave: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(chave);
      window.setTimeout(() => setCopiado(null), 2000);
    } catch {
      setAviso({ texto: "Não consegui copiar. Selecione o link e copie na mão.", ok: false });
    }
  }, []);

  const mensagemPara = useCallback(async (token: string): Promise<string> => {
    const { data } = await supabase.rpc("info_convite", { p_token: token });
    const info = (data ?? { valido: true, grupo: "Pelada Bem Bolada" }) as InfoConvite;
    return mensagemConvite(info, token);
  }, []);

  const ativos = useMemo(() => live.convites.filter((item) => item.ativo), [live.convites]);

  async function criar(evento: React.FormEvent) {
    evento.preventDefault();
    const resultado = await live.criarConvite(rotulo, dias, maxUsos, categoria);
    setAviso({ texto: resultado.mensagem, ok: resultado.ok });
  }

  function categoriaDe(pedido: Pedido): Categoria {
    return escolha[pedido.usuario_id] ?? pedido.categoria;
  }

  return (
    <section className="relative">
      <style>{CSS}</style>
      <div
        className="overflow-hidden rounded-3xl"
        style={{
          background: "linear-gradient(158deg,#07100c 0%,#0c1a16 44%,#0a1420 100%)",
          border: "1px solid rgba(56,189,248,0.20)",
          boxShadow: "0 24px 60px -30px rgba(0,0,0,0.85)",
        }}
      >
        <div
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, rgba(255,255,255,0.026) 0 30px, rgba(255,255,255,0) 30px 60px)",
          }}
        >
          <header
            className="flex flex-wrap items-center gap-3 px-4 py-4"
            style={{ borderBottom: "1px solid rgba(56,189,248,0.18)" }}
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-xl text-lg"
              style={{
                background: "rgba(56,189,248,0.14)",
                border: "1px solid rgba(56,189,248,0.34)",
              }}
              aria-hidden="true"
            >
              🔗
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-black uppercase tracking-widest text-sky-300">
                Convites
              </h2>
              <p className="text-[11px] text-slate-400">
                {live.aprovados} membros · {ativos.length} links ativos · {live.pedidos.length}{" "}
                pedidos
              </p>
            </div>
            <span className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-300">
              <span
                className={`h-1.5 w-1.5 rounded-full ${live.tempoReal ? "animate-pulse bg-emerald-400" : "bg-amber-400"}`}
              />
              {live.tempoReal ? "tempo real" : "sincronizando"}
            </span>
            <button
              type="button"
              onClick={() => void live.recarregar()}
              className="rounded-lg bg-white/5 px-2 py-1 text-[10px] font-bold text-slate-300"
            >
              ⟳
            </button>
          </header>

          <AnimatePresence>
            {(aviso || live.erro) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="px-4 pt-3"
              >
                <p
                  className="rounded-xl px-3 py-2 text-center text-xs font-bold"
                  style={{
                    background:
                      live.erro || !aviso?.ok ? "rgba(251,113,133,0.14)" : "rgba(52,211,153,0.14)",
                    color: live.erro || !aviso?.ok ? "#fda4af" : "#6ee7b7",
                    border: `1px solid ${live.erro || !aviso?.ok ? "rgba(251,113,133,0.35)" : "rgba(52,211,153,0.35)"}`,
                  }}
                >
                  {live.erro || aviso?.texto}
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="grid gap-4 p-4 lg:grid-cols-2">
            <div className="space-y-3">
              <form
                onSubmit={criar}
                className="space-y-2.5 rounded-2xl p-3"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(251,191,36,0.22)",
                }}
              >
                <h3 className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                  Novo link de convite
                </h3>

                <input
                  className="cnv-adm-input"
                  value={rotulo}
                  maxLength={40}
                  placeholder="Nome do convite"
                  onChange={(evento) => setRotulo(evento.target.value)}
                />

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold text-slate-400">
                      Validade (dias, 0 = sem prazo)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      className="cnv-adm-input"
                      value={dias}
                      onChange={(evento) =>
                        setDias(Number.parseInt(evento.target.value || "0", 10))
                      }
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold text-slate-400">
                      Máx. usos (0 = livre)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      className="cnv-adm-input"
                      value={maxUsos}
                      onChange={(evento) =>
                        setMaxUsos(Number.parseInt(evento.target.value || "0", 10))
                      }
                    />
                  </label>
                </div>

                <div className="flex gap-1">
                  {(["comum", "premium", "mensalista"] as Categoria[]).map((opcao) => {
                    const marcada = categoria === opcao;
                    return (
                      <button
                        key={opcao}
                        type="button"
                        onClick={() => setCategoria(opcao)}
                        className="flex-1 rounded-lg px-1 py-1.5 text-[11px] font-bold transition-colors"
                        style={{
                          background: marcada ? "rgba(251,191,36,0.16)" : "rgba(0,0,0,0.3)",
                          color: marcada ? "#fbbf24" : "#cbd5e1",
                          border: `1px solid ${marcada ? "rgba(251,191,36,0.4)" : "rgba(255,255,255,0.09)"}`,
                        }}
                      >
                        {ROTULO_CATEGORIA[opcao]}
                      </button>
                    );
                  })}
                </div>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.98 }}
                  disabled={live.salvando === "novo"}
                  className="w-full rounded-xl py-2.5 text-sm font-black text-amber-950 disabled:opacity-60"
                  style={{ background: "linear-gradient(135deg,#fbbf24,#f59e0b)" }}
                >
                  {live.salvando === "novo" ? "criando…" : "🔗 Gerar link"}
                </motion.button>
              </form>

              <div className="cnv-adm-scroll max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {live.carregando ? (
                  ["a", "b"].map((chave) => (
                    <div key={`sk-${chave}`} className="h-24 animate-pulse rounded-xl bg-white/5" />
                  ))
                ) : live.convites.length === 0 ? (
                  <p
                    className="rounded-xl px-3 py-8 text-center text-xs text-slate-400"
                    style={{ border: "1px dashed rgba(255,255,255,0.14)" }}
                  >
                    Nenhum link criado ainda.
                  </p>
                ) : (
                  live.convites.map((convite) => {
                    const link = linkConvite(convite.token);
                    const expirado =
                      Boolean(convite.expira_em) &&
                      new Date(convite.expira_em ?? "").getTime() < Date.now();
                    const esgotado = convite.max_usos !== null && convite.usos >= convite.max_usos;
                    const usavel = convite.ativo && !expirado && !esgotado;

                    return (
                      <motion.article
                        key={convite.id}
                        layout
                        className="rounded-xl p-3"
                        style={{
                          background: "rgba(255,255,255,0.04)",
                          border: `1px solid ${usavel ? "rgba(52,211,153,0.26)" : "rgba(148,163,184,0.2)"}`,
                          boxShadow: usavel ? "inset 3px 0 0 0 #34d399" : "none",
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <h4 className="min-w-0 flex-1 truncate text-sm font-black text-slate-100">
                            {convite.rotulo}
                          </h4>
                          <span
                            className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase"
                            style={{
                              background: usavel
                                ? "rgba(52,211,153,0.16)"
                                : "rgba(148,163,184,0.14)",
                              color: usavel ? "#34d399" : "#94a3b8",
                            }}
                          >
                            {!convite.ativo
                              ? "pausado"
                              : expirado
                                ? "expirado"
                                : esgotado
                                  ? "esgotado"
                                  : "ativo"}
                          </span>
                        </div>

                        <p className="mt-1 truncate font-mono text-[11px] text-sky-300">{link}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {convite.usos} usos
                          {convite.max_usos !== null ? ` de ${convite.max_usos}` : ""} ·{" "}
                          {ROTULO_CATEGORIA[convite.categoria_padrao]}
                          {convite.expira_em
                            ? ` · até ${new Date(convite.expira_em).toLocaleDateString("pt-BR")}`
                            : " · sem prazo"}
                        </p>

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void copiar(link, convite.id)}
                            className="rounded-lg px-2 py-1 text-[10px] font-black text-emerald-200"
                            style={{
                              background: "rgba(52,211,153,0.12)",
                              border: "1px solid rgba(52,211,153,0.32)",
                            }}
                          >
                            {copiado === convite.id ? "copiado ✓" : "📋 Link"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void mensagemPara(convite.token).then((texto) =>
                                copiar(texto, `msg-${convite.id}`),
                              );
                            }}
                            className="rounded-lg px-2 py-1 text-[10px] font-black text-amber-200"
                            style={{
                              background: "rgba(251,191,36,0.12)",
                              border: "1px solid rgba(251,191,36,0.32)",
                            }}
                          >
                            {copiado === `msg-${convite.id}` ? "copiado ✓" : "📣 Mensagem"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void mensagemPara(convite.token).then((texto) => {
                                window.open(linkWhatsApp(texto), "_blank", "noreferrer");
                              });
                            }}
                            className="rounded-lg px-2 py-1 text-[10px] font-black text-slate-100"
                            style={{
                              background: "rgba(255,255,255,0.07)",
                              border: "1px solid rgba(255,255,255,0.14)",
                            }}
                          >
                            ↗ WhatsApp
                          </button>
                          <button
                            type="button"
                            disabled={live.salvando === convite.id}
                            onClick={() => {
                              void live
                                .alternarAtivo(convite)
                                .then((resultado) =>
                                  setAviso({ texto: resultado.mensagem, ok: resultado.ok }),
                                );
                            }}
                            className="rounded-lg px-2 py-1 text-[10px] font-black text-sky-200 disabled:opacity-50"
                            style={{
                              background: "rgba(56,189,248,0.12)",
                              border: "1px solid rgba(56,189,248,0.32)",
                            }}
                          >
                            {convite.ativo ? "⏸ Pausar" : "▶ Reativar"}
                          </button>
                          <button
                            type="button"
                            disabled={live.salvando === convite.id}
                            onClick={() => {
                              void live
                                .excluirConvite(convite)
                                .then((resultado) =>
                                  setAviso({ texto: resultado.mensagem, ok: resultado.ok }),
                                );
                            }}
                            className="rounded-lg px-2 py-1 text-[10px] font-black text-rose-200 disabled:opacity-50"
                            style={{
                              background: "rgba(251,113,133,0.12)",
                              border: "1px solid rgba(251,113,133,0.32)",
                            }}
                          >
                            🗑️
                          </button>
                        </div>
                      </motion.article>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                Pedidos para aprovar · {live.pedidos.length}
              </h3>
              <div className="cnv-adm-scroll max-h-[520px] space-y-2 overflow-y-auto pr-1">
                {live.pedidos.length === 0 ? (
                  <p
                    className="rounded-xl px-3 py-10 text-center text-xs text-slate-400"
                    style={{ border: "1px dashed rgba(255,255,255,0.14)" }}
                  >
                    Nenhum pedido pendente. Gere um link e mande no grupo.
                  </p>
                ) : (
                  live.pedidos.map((pedido) => {
                    const selecionada = categoriaDe(pedido);
                    return (
                      <motion.article
                        key={pedido.usuario_id}
                        layout
                        className="rounded-xl p-3"
                        style={{
                          background: "rgba(255,255,255,0.04)",
                          border: "1px solid rgba(251,191,36,0.24)",
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black text-slate-900"
                            style={{ background: corCategoria(selecionada) }}
                          >
                            {pedido.apelido.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0 flex-1">
                            <h4 className="truncate text-sm font-black capitalize text-slate-100">
                              {pedido.apelido}
                            </h4>
                            <p className="text-[10px] text-slate-400">
                              {pedido.posicao} · pediu {ROTULO_CATEGORIA[pedido.categoria]}
                              {pedido.solicitado_em
                                ? ` · ${new Date(pedido.solicitado_em).toLocaleDateString("pt-BR")}`
                                : ""}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2 flex gap-1">
                          {(["comum", "premium", "mensalista"] as Categoria[]).map((opcao) => {
                            const marcada = selecionada === opcao;
                            return (
                              <button
                                key={`${pedido.usuario_id}-${opcao}`}
                                type="button"
                                onClick={() =>
                                  setEscolha((atual) => ({
                                    ...atual,
                                    [pedido.usuario_id]: opcao,
                                  }))
                                }
                                className="flex-1 rounded-lg px-1 py-1 text-[10px] font-bold transition-colors"
                                style={{
                                  background: marcada ? "rgba(251,191,36,0.16)" : "rgba(0,0,0,0.3)",
                                  color: marcada ? "#fbbf24" : "#cbd5e1",
                                  border: `1px solid ${marcada ? "rgba(251,191,36,0.4)" : "rgba(255,255,255,0.09)"}`,
                                }}
                              >
                                {ROTULO_CATEGORIA[opcao]}
                              </button>
                            );
                          })}
                        </div>

                        {confirmando === pedido.usuario_id ? (
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmando(null);
                                void live
                                  .recusar(pedido)
                                  .then((resultado) =>
                                    setAviso({ texto: resultado.mensagem, ok: resultado.ok }),
                                  );
                              }}
                              className="flex-1 rounded-lg bg-rose-600 py-2 text-[11px] font-black text-white"
                            >
                              Sim, recusar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmando(null)}
                              className="flex-1 rounded-lg bg-white/8 py-2 text-[11px] font-bold text-slate-300"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              disabled={live.salvando === pedido.usuario_id}
                              onClick={() => {
                                void live
                                  .aprovar(pedido, selecionada)
                                  .then((resultado) =>
                                    setAviso({ texto: resultado.mensagem, ok: resultado.ok }),
                                  );
                              }}
                              className="flex-1 rounded-lg py-2 text-[11px] font-black text-emerald-950 disabled:opacity-60"
                              style={{ background: "linear-gradient(135deg,#34d399,#10b981)" }}
                            >
                              ✓ Aprovar
                            </button>
                            <button
                              type="button"
                              disabled={live.salvando === pedido.usuario_id}
                              onClick={() => setConfirmando(pedido.usuario_id)}
                              className="rounded-lg px-3 py-2 text-[11px] font-black text-rose-200 disabled:opacity-60"
                              style={{
                                background: "rgba(251,113,133,0.12)",
                                border: "1px solid rgba(251,113,133,0.32)",
                              }}
                            >
                              Recusar
                            </button>
                          </div>
                        )}
                      </motion.article>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
