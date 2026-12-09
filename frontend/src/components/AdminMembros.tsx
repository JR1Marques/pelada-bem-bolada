import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { carregarNomes } from "../lib/nomes";
import { type Categoria, classeCategoria, rotuloCategoria } from "../lib/pelada";
import { supabase } from "../lib/supabase";

interface AdminMembrosProps {
  ativo: boolean;
}

type Status = "pendente" | "aprovado" | "recusado";
type Filtro = "todos" | Status;

interface MembroRow {
  usuario_id: string;
  categoria: string | null;
  papel: string | null;
  status: string | null;
  solicitado_em: string | null;
}

interface Item {
  usuario_id: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
  papel: string;
  status: Status;
  solicitado_em: string | null;
}

const CSS = `
.adm-mb-scroll{scrollbar-width:thin;scrollbar-color:#0ea5e9 rgba(255,255,255,.06)}
.adm-mb-scroll::-webkit-scrollbar{width:9px}
.adm-mb-scroll::-webkit-scrollbar-track{background:rgba(255,255,255,.06);border-radius:99px}
.adm-mb-scroll::-webkit-scrollbar-thumb{background:linear-gradient(#38bdf8,#1e3a8a);border-radius:99px;border:2px solid transparent;background-clip:padding-box}
.adm-mb-scroll::-webkit-scrollbar-thumb:hover{background:linear-gradient(#7dd3fc,#2563eb);background-clip:padding-box}
`;

const ESTILO_STATUS: Record<Status, { rotulo: string; fundo: string; cor: string }> = {
  aprovado: { rotulo: "Aprovado", fundo: "rgba(52,211,153,0.16)", cor: "#34d399" },
  pendente: { rotulo: "Pendente", fundo: "rgba(251,191,36,0.16)", cor: "#fbbf24" },
  recusado: { rotulo: "Recusado", fundo: "rgba(251,113,133,0.16)", cor: "#fb7185" },
};

function statusDe(valor: string | null): Status {
  if (valor === "aprovado" || valor === "pendente" || valor === "recusado") return valor;
  return "pendente";
}

function categoriaDe(valor: string | null): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

export const AdminMembros = ({ ativo }: AdminMembrosProps) => {
  const [grupoId, setGrupoId] = useState<string | null>(null);
  const [itens, setItens] = useState<Item[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [tempoReal, setTempoReal] = useState(false);

  const carregar = useCallback(async () => {
    const { data: grupoRow } = await supabase.from("grupos").select("id").limit(1).single();
    const grupo = grupoRow as { id: string } | null;
    if (!grupo) {
      setErro("Nenhum grupo encontrado.");
      setCarregando(false);
      return;
    }
    setGrupoId(grupo.id);

    const [membrosResp, nomes] = await Promise.all([
      supabase
        .from("membros_grupo")
        .select("usuario_id, categoria, papel, status, solicitado_em")
        .eq("grupo_id", grupo.id)
        .order("solicitado_em", { ascending: true, nullsFirst: false }),
      carregarNomes(grupo.id),
    ]);

    const lista: Item[] = ((membrosResp.data ?? []) as MembroRow[]).map((row) => {
      const resolvido = nomes.get(row.usuario_id);
      return {
        usuario_id: row.usuario_id,
        nome: resolvido?.nome || "Jogador",
        posicao: resolvido?.posicao || "Curinga",
        categoria: categoriaDe(row.categoria),
        papel: row.papel ?? "membro",
        status: statusDe(row.status),
        solicitado_em: row.solicitado_em,
      };
    });

    setItens(lista);
    setErro(null);
    setCarregando(false);
  }, []);

  useEffect(() => {
    if (!ativo) return;
    void carregar();
  }, [ativo, carregar]);

  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    let debounce: number | undefined;

    const disparar = () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => {
        if (vivo) void carregar();
      }, 250);
    };

    const canal = supabase
      .channel("membros-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "membros_grupo" }, disparar)
      .subscribe((status) => {
        if (vivo) setTempoReal(status === "SUBSCRIBED");
      });

    const polling = window.setInterval(() => {
      if (document.visibilityState === "visible") void carregar();
    }, 30_000);

    const aoVoltar = () => {
      if (document.visibilityState === "visible") void carregar();
    };
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      vivo = false;
      window.clearTimeout(debounce);
      window.clearInterval(polling);
      document.removeEventListener("visibilitychange", aoVoltar);
      setTempoReal(false);
      void supabase.removeChannel(canal);
    };
  }, [ativo, carregar]);

  useEffect(() => {
    if (!aviso) return;
    const timer = window.setTimeout(() => setAviso(null), 3000);
    return () => window.clearTimeout(timer);
  }, [aviso]);

  const contagem = useMemo(() => {
    const mapa: Record<Status, number> = { aprovado: 0, pendente: 0, recusado: 0 };
    for (const item of itens) mapa[item.status] += 1;
    return mapa;
  }, [itens]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return itens.filter((item) => {
      const passaFiltro = filtro === "todos" || item.status === filtro;
      const passaBusca = !termo || item.nome.toLowerCase().includes(termo);
      return passaFiltro && passaBusca;
    });
  }, [itens, filtro, busca]);

  async function mudarStatus(item: Item, status: Status) {
    if (!grupoId || salvando) return;
    setSalvando(item.usuario_id);
    setErro(null);

    const { error } = await supabase
      .from("membros_grupo")
      .update({ status })
      .eq("grupo_id", grupoId)
      .eq("usuario_id", item.usuario_id);

    setSalvando(null);
    if (error) {
      setErro("Não foi possível alterar o status.");
      return;
    }
    setItens((prev) =>
      prev.map((atual) => (atual.usuario_id === item.usuario_id ? { ...atual, status } : atual)),
    );
    setAviso(
      `${item.nome}: ${status === "aprovado" ? "aprovado ✓" : status === "recusado" ? "recusado" : "pendente"}`,
    );
    await carregar();
  }

  async function mudarCategoria(item: Item, categoria: Categoria) {
    if (!grupoId || salvando) return;
    setSalvando(item.usuario_id);
    setErro(null);

    const { error } = await supabase
      .from("membros_grupo")
      .update({ categoria })
      .eq("grupo_id", grupoId)
      .eq("usuario_id", item.usuario_id);

    setSalvando(null);
    if (error) {
      setErro("Não foi possível alterar a categoria.");
      return;
    }
    setItens((prev) =>
      prev.map((atual) => (atual.usuario_id === item.usuario_id ? { ...atual, categoria } : atual)),
    );
    await carregar();
  }

  async function remover(item: Item) {
    if (!grupoId || salvando) return;
    setSalvando(item.usuario_id);
    setErro(null);

    const { error } = await supabase
      .from("membros_grupo")
      .delete()
      .eq("grupo_id", grupoId)
      .eq("usuario_id", item.usuario_id);

    setSalvando(null);
    if (error) {
      setErro("Não foi possível remover o membro.");
      return;
    }
    setItens((prev) => prev.filter((atual) => atual.usuario_id !== item.usuario_id));
    setAviso(`${item.nome} removido do grupo.`);
    await carregar();
  }

  const filtros: { chave: Filtro; rotulo: string }[] = [
    { chave: "todos", rotulo: `Todos ${itens.length}` },
    { chave: "pendente", rotulo: `Pendentes ${contagem.pendente}` },
    { chave: "aprovado", rotulo: `Aprovados ${contagem.aprovado}` },
    { chave: "recusado", rotulo: `Recusados ${contagem.recusado}` },
  ];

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
            🧑‍🤝‍🧑
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-black uppercase tracking-widest text-sky-300">
              Membros do grupo
            </h2>
            <p className="text-[11px] text-slate-400">
              {contagem.aprovado} aprovados · {contagem.pendente} pendentes · {contagem.recusado}{" "}
              recusados
            </p>
          </div>
          <span className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-300">
            <span
              className={`h-1.5 w-1.5 rounded-full ${tempoReal ? "animate-pulse bg-emerald-400" : "bg-amber-400"}`}
            />
            {tempoReal ? "tempo real" : "sincronizando"}
          </span>
          <button
            type="button"
            onClick={() => void carregar()}
            className="rounded-lg bg-white/5 px-2 py-1 text-[10px] font-bold text-slate-300"
          >
            ⟳
          </button>
        </header>

        <div className="space-y-3 p-4">
          <AnimatePresence>
            {(aviso || erro) && (
              <motion.p
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="rounded-xl px-3 py-2 text-center text-xs font-bold"
                style={{
                  background: erro ? "rgba(251,113,133,0.14)" : "rgba(52,211,153,0.14)",
                  color: erro ? "#fda4af" : "#6ee7b7",
                  border: `1px solid ${erro ? "rgba(251,113,133,0.35)" : "rgba(52,211,153,0.35)"}`,
                }}
              >
                {erro || aviso}
              </motion.p>
            )}
          </AnimatePresence>

          <div className="flex flex-wrap gap-1.5">
            {filtros.map((opcao) => {
              const marcado = filtro === opcao.chave;
              return (
                <button
                  key={opcao.chave}
                  type="button"
                  onClick={() => setFiltro(opcao.chave)}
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

          <input
            type="search"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar por nome…"
            className="w-full rounded-xl px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500"
            style={{
              background: "rgba(0,0,0,0.32)",
              border: "1px solid rgba(255,255,255,0.12)",
            }}
          />

          {carregando ? (
            <div className="space-y-2">
              {["a", "b", "c"].map((chave) => (
                <div key={`sk-${chave}`} className="h-20 animate-pulse rounded-xl bg-white/5" />
              ))}
            </div>
          ) : visiveis.length === 0 ? (
            <p
              className="rounded-xl px-3 py-10 text-center text-xs text-slate-400"
              style={{ border: "1px dashed rgba(255,255,255,0.14)" }}
            >
              Nenhum membro neste filtro.
            </p>
          ) : (
            <div className="adm-mb-scroll max-h-[560px] space-y-2 overflow-y-auto pr-1">
              {visiveis.map((item) => {
                const estilo = ESTILO_STATUS[item.status];
                const ocupado = salvando === item.usuario_id;
                const ehGestor = item.papel === "admin" || item.papel === "co-admin";

                return (
                  <motion.article
                    key={item.usuario_id}
                    layout
                    className="rounded-xl p-3"
                    style={{
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.09)",
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${classeCategoria(item.categoria)}`}
                      >
                        {item.nome.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="min-w-0 truncate text-sm font-black capitalize text-slate-100">
                            {item.nome}
                          </h4>
                          {ehGestor && (
                            <span className="rounded bg-amber-400 px-1 text-[9px] font-black text-amber-950">
                              ADMIN
                            </span>
                          )}
                          <span
                            className="rounded px-1.5 py-0.5 text-[9px] font-black uppercase"
                            style={{ background: estilo.fundo, color: estilo.cor }}
                          >
                            {estilo.rotulo}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-slate-400">
                          {item.posicao} · {rotuloCategoria(item.categoria)}
                          {item.solicitado_em
                            ? ` · pediu ${new Date(item.solicitado_em).toLocaleDateString("pt-BR")}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    {item.status === "aprovado" && (
                      <div className="mt-2 flex gap-1">
                        {(["comum", "premium", "mensalista"] as Categoria[]).map((opcao) => {
                          const marcada = item.categoria === opcao;
                          return (
                            <button
                              key={`${item.usuario_id}-cat-${opcao}`}
                              type="button"
                              disabled={ocupado}
                              onClick={() => void mudarCategoria(item, opcao)}
                              className="flex-1 rounded-lg px-1 py-1 text-[10px] font-bold transition-colors disabled:opacity-50"
                              style={{
                                background: marcada ? "rgba(251,191,36,0.16)" : "rgba(0,0,0,0.3)",
                                color: marcada ? "#fbbf24" : "#cbd5e1",
                                border: `1px solid ${marcada ? "rgba(251,191,36,0.4)" : "rgba(255,255,255,0.09)"}`,
                              }}
                            >
                              {rotuloCategoria(opcao)}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {item.status !== "aprovado" && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => void mudarStatus(item, "aprovado")}
                          className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-emerald-950 disabled:opacity-50"
                          style={{ background: "linear-gradient(135deg,#34d399,#10b981)" }}
                        >
                          ✓ Aprovar
                        </button>
                      )}
                      {item.status !== "recusado" && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => void mudarStatus(item, "recusado")}
                          className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-rose-200 disabled:opacity-50"
                          style={{
                            background: "rgba(251,113,133,0.12)",
                            border: "1px solid rgba(251,113,133,0.32)",
                          }}
                        >
                          ✕ Recusar
                        </button>
                      )}
                      {item.status !== "pendente" && (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => void mudarStatus(item, "pendente")}
                          className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-amber-200 disabled:opacity-50"
                          style={{
                            background: "rgba(251,191,36,0.12)",
                            border: "1px solid rgba(251,191,36,0.32)",
                          }}
                        >
                          ↺ Pendente
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={ocupado || ehGestor}
                        onClick={() => void remover(item)}
                        title={
                          ehGestor ? "Não é possível remover um administrador" : "Remover do grupo"
                        }
                        className="ml-auto rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-300 disabled:opacity-40"
                        style={{
                          background: "rgba(255,255,255,0.06)",
                          border: "1px solid rgba(255,255,255,0.12)",
                        }}
                      >
                        🗑️ Remover
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
