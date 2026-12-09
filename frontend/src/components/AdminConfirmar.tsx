import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { carregarNomes } from "../lib/nomes";
import { type Categoria, classeCategoria, rotuloCategoria } from "../lib/pelada";
import { supabase } from "../lib/supabase";

interface AdminConfirmarProps {
  peladaId: string;
  grupoId: string | null;
  bloqueado: boolean;
  onChanged: () => void;
}

type Acao = "presenca" | "ausencia" | "remover";
type Situacao = "presenca" | "ausencia" | "pendente";

interface ItemMembro {
  usuario_id: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
  papel: string;
  status: Situacao;
}

interface StatusRow {
  usuario_id: string;
  status_confirmacao: string | null;
}

const CSS = `
.adm-conf-scroll{scrollbar-width:thin;scrollbar-color:#1e3a8a rgba(0,0,0,.06)}
.adm-conf-scroll::-webkit-scrollbar{width:9px}
.adm-conf-scroll::-webkit-scrollbar-track{background:rgba(0,0,0,.05);border-radius:99px}
.adm-conf-scroll::-webkit-scrollbar-thumb{background:linear-gradient(#38bdf8,#1e3a8a);border-radius:99px;border:2px solid transparent;background-clip:padding-box}
.adm-conf-scroll::-webkit-scrollbar-thumb:hover{background:linear-gradient(#7dd3fc,#2563eb);background-clip:padding-box}
`;

function situacaoDe(valor: string | null): Situacao {
  if (valor === "presenca" || valor === "ausencia") return valor;
  return "pendente";
}

function categoriaDe(valor: string | null): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

const ESTILO_SITUACAO: Record<Situacao, { rotulo: string; fundo: string; cor: string }> = {
  presenca: { rotulo: "Presente", fundo: "rgba(16,185,129,0.12)", cor: "#059669" },
  ausencia: { rotulo: "Ausente", fundo: "rgba(244,63,94,0.12)", cor: "#e11d48" },
  pendente: { rotulo: "Sem resposta", fundo: "rgba(100,116,139,0.12)", cor: "#64748b" },
};

export const AdminConfirmar = ({
  peladaId,
  grupoId,
  bloqueado,
  onChanged,
}: AdminConfirmarProps) => {
  const [itens, setItens] = useState<ItemMembro[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("");

  const carregar = useCallback(async () => {
    let grupo = grupoId;
    if (!grupo) {
      const { data } = await supabase.from("grupos").select("id").limit(1).single();
      grupo = (data as { id: string } | null)?.id ?? null;
    }
    if (!grupo) {
      setErro("Grupo não encontrado.");
      setCarregando(false);
      return;
    }

    const [membrosResp, nomes, statusResp] = await Promise.all([
      supabase
        .from("membros_grupo")
        .select("usuario_id, categoria, papel")
        .eq("grupo_id", grupo)
        .eq("status", "aprovado"),
      carregarNomes(grupo),
      supabase
        .from("jogadores_peladas")
        .select("usuario_id, status_confirmacao")
        .eq("pelada_id", peladaId),
    ]);

    const situacaoPorUsuario = new Map<string, Situacao>();
    for (const row of (statusResp.data ?? []) as StatusRow[]) {
      situacaoPorUsuario.set(row.usuario_id, situacaoDe(row.status_confirmacao));
    }

    const membros = (membrosResp.data ?? []) as {
      usuario_id: string;
      categoria: string | null;
      papel: string | null;
    }[];

    const lista: ItemMembro[] = membros.map((membro) => {
      const resolvido = nomes.get(membro.usuario_id);
      return {
        usuario_id: membro.usuario_id,
        nome: resolvido?.nome || "Jogador",
        posicao: resolvido?.posicao || "Curinga",
        categoria: categoriaDe(membro.categoria),
        papel: membro.papel ?? "membro",
        status: situacaoPorUsuario.get(membro.usuario_id) ?? "pendente",
      };
    });

    lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    setItens(lista);
    setErro(null);
    setCarregando(false);
  }, [grupoId, peladaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!aviso) return;
    const timer = window.setTimeout(() => setAviso(null), 3000);
    return () => window.clearTimeout(timer);
  }, [aviso]);

  const filtrados = useMemo(() => {
    const termo = filtro.trim().toLowerCase();
    if (!termo) return itens;
    return itens.filter((item) => item.nome.toLowerCase().includes(termo));
  }, [itens, filtro]);

  const contagem = useMemo(() => {
    let presentes = 0;
    let ausentes = 0;
    let pendentes = 0;
    for (const item of itens) {
      if (item.status === "presenca") presentes += 1;
      else if (item.status === "ausencia") ausentes += 1;
      else pendentes += 1;
    }
    return { presentes, ausentes, pendentes };
  }, [itens]);

  async function registrar(item: ItemMembro, acao: Acao) {
    if (bloqueado || salvando) return;
    setSalvando(item.usuario_id);
    setErro(null);

    const anterior = itens;
    const nova: Situacao =
      acao === "presenca" ? "presenca" : acao === "ausencia" ? "ausencia" : "pendente";
    setItens((prev) =>
      prev.map((atual) =>
        atual.usuario_id === item.usuario_id ? { ...atual, status: nova } : atual,
      ),
    );

    const { error } = await supabase.rpc("admin_registrar_presenca", {
      p_pelada_id: peladaId,
      p_usuario_id: item.usuario_id,
      p_status: acao,
    });

    setSalvando(null);

    if (error) {
      setItens(anterior);
      setErro(error.message);
      return;
    }

    setAviso(
      `${item.nome}: ${
        acao === "presenca" ? "presente ✓" : acao === "ausencia" ? "ausente ✓" : "removido ✓"
      }`,
    );
    await carregar();
    onChanged();
  }

  return (
    <div className="p-3">
      <style>{CSS}</style>

      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
          {contagem.presentes} presentes
        </span>
        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
          {contagem.ausentes} ausentes
        </span>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
          {contagem.pendentes} sem resposta
        </span>
      </div>

      {bloqueado && (
        <p className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
          Lista travada ou prazo encerrado. Para alterar, reabra a lista no painel de admin.
        </p>
      )}

      <AnimatePresence>
        {aviso && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-2 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-center text-[11px] font-semibold text-emerald-700"
          >
            {aviso}
          </motion.p>
        )}
        {erro && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-2 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-center text-[11px] font-semibold text-rose-700"
          >
            {erro}
          </motion.p>
        )}
      </AnimatePresence>

      <input
        type="search"
        value={filtro}
        onChange={(evento) => setFiltro(evento.target.value)}
        placeholder="Buscar membro…"
        className="mb-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-600"
      />

      {carregando ? (
        <div className="space-y-2">
          {["a", "b", "c", "d"].map((chave) => (
            <div key={`sk-${chave}`} className="h-14 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : filtrados.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500">
          Nenhum membro encontrado.
        </p>
      ) : (
        <div className="adm-conf-scroll max-h-[360px] space-y-1.5 overflow-y-auto pr-1">
          {filtrados.map((item) => {
            const estilo = ESTILO_SITUACAO[item.status];
            const ocupado = salvando === item.usuario_id;

            return (
              <motion.div
                key={item.usuario_id}
                layout
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5"
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${classeCategoria(item.categoria)}`}
                >
                  {item.nome.slice(0, 2).toUpperCase()}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold capitalize text-slate-800">
                    {item.nome}
                  </p>
                  <p className="truncate text-[10px] text-slate-500">
                    {item.posicao} · {rotuloCategoria(item.categoria)}
                  </p>
                </div>

                <span
                  className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase"
                  style={{ background: estilo.fundo, color: estilo.cor }}
                >
                  {estilo.rotulo}
                </span>

                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    title="Marcar presente"
                    disabled={bloqueado || ocupado || item.status === "presenca"}
                    onClick={() => void registrar(item, "presenca")}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs transition-colors ${
                      item.status === "presenca"
                        ? "bg-emerald-600 text-white"
                        : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                    } disabled:opacity-50`}
                  >
                    ✓
                  </button>
                  <button
                    type="button"
                    title="Marcar ausente"
                    disabled={bloqueado || ocupado || item.status === "ausencia"}
                    onClick={() => void registrar(item, "ausencia")}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs transition-colors ${
                      item.status === "ausencia"
                        ? "bg-rose-600 text-white"
                        : "bg-rose-50 text-rose-600 hover:bg-rose-100"
                    } disabled:opacity-50`}
                  >
                    ✕
                  </button>
                  <button
                    type="button"
                    title="Remover registro"
                    disabled={bloqueado || ocupado || item.status === "pendente"}
                    onClick={() => void registrar(item, "remover")}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500 transition-colors hover:bg-slate-200 disabled:opacity-50"
                  >
                    ⌫
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
