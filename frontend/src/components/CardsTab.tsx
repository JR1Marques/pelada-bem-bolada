import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { type Categoria, classeCategoria, rotuloCategoria } from "../lib/pelada";
import { supabase } from "../lib/supabase";

interface MembroRow {
  usuario_id: string;
  categoria: string | null;
  papel: string | null;
}

interface PerfilRow {
  usuario_id: string;
  posicao: string | null;
}

interface NomeRow {
  usuario_id: string;
  nome: string | null;
}

interface AvaliacaoRow {
  avaliador_id: string;
  avaliado_id: string;
  estrelas: number | null;
}

interface MembroCard {
  usuario_id: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
  papel: string;
  media: number;
  votos: number;
  minhaNota: number;
}

function categoriaDe(valor: string | null): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

export const CardsTab = () => {
  const [membros, setMembros] = useState<MembroCard[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [grupoId, setGrupoId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [ehAdmin, setEhAdmin] = useState(false);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const { data: authData } = await supabase.auth.getUser();
    const user = authData.user;
    setCurrentUserId(user?.id ?? null);

    const { data: grupoRow } = await supabase.from("grupos").select("id").limit(1).single();
    const grupo = grupoRow as { id: string } | null;

    if (!grupo) {
      setErro("Nenhum grupo encontrado.");
      setMembros([]);
      setCarregando(false);
      return;
    }

    setGrupoId(grupo.id);

    const { data: membroRows } = await supabase
      .from("membros_grupo")
      .select("usuario_id, categoria, papel")
      .eq("grupo_id", grupo.id)
      .eq("status", "aprovado");

    const lista = (membroRows ?? []) as MembroRow[];

    if (lista.length === 0) {
      setMembros([]);
      setCarregando(false);
      return;
    }

    if (user) {
      const meu = lista.find((item) => item.usuario_id === user.id);
      setEhAdmin(meu?.papel === "admin" || meu?.papel === "co-admin");
    }

    const ids = lista.map((item) => item.usuario_id);

    const [perfisResp, nomesResp, avaliacoesResp] = await Promise.all([
      supabase.from("perfis").select("usuario_id, posicao").in("usuario_id", ids),
      supabase.from("jogadores_peladas").select("usuario_id, nome").in("usuario_id", ids),
      supabase
        .from("avaliacoes")
        .select("avaliador_id, avaliado_id, estrelas")
        .eq("grupo_id", grupo.id),
    ]);

    const posicoes: Record<string, string> = {};
    for (const perfil of (perfisResp.data ?? []) as PerfilRow[]) {
      if (perfil.posicao) posicoes[perfil.usuario_id] = perfil.posicao;
    }

    const nomes: Record<string, string> = {};
    for (const registro of (nomesResp.data ?? []) as NomeRow[]) {
      if (registro.nome && !nomes[registro.usuario_id]) nomes[registro.usuario_id] = registro.nome;
    }

    const avaliacoes = (avaliacoesResp.data ?? []) as AvaliacaoRow[];

    const cards: MembroCard[] = lista.map((item) => {
      const notas = avaliacoes.filter((avaliacao) => avaliadoValido(avaliacao, item.usuario_id));
      const soma = notas.reduce((total, avaliacao) => total + (avaliacao.estrelas ?? 0), 0);
      const minha = user
        ? notas.find((avaliacao) => avaliacao.avaliador_id === user.id)?.estrelas
        : undefined;

      return {
        usuario_id: item.usuario_id,
        nome: nomes[item.usuario_id] || "Jogador",
        posicao: posicoes[item.usuario_id] || "Curinga",
        categoria: categoriaDe(item.categoria),
        papel: item.papel ?? "membro",
        media: notas.length > 0 ? soma / notas.length : 0,
        votos: notas.length,
        minhaNota: minha ?? 0,
      };
    });

    cards.sort((a, b) => b.media - a.media || a.nome.localeCompare(b.nome));

    setMembros(cards);
    setErro("");
    setCarregando(false);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function avaliar(alvo: MembroCard, estrelas: number) {
    if (!grupoId || !currentUserId) return;
    setSalvando(alvo.usuario_id);

    const { error } = await supabase.from("avaliacoes").upsert(
      {
        avaliador_id: currentUserId,
        avaliado_id: alvo.usuario_id,
        grupo_id: grupoId,
        estrelas,
      },
      { onConflict: "avaliador_id,avaliado_id,grupo_id" },
    );

    if (error) {
      setErro("Não foi possível salvar sua avaliação.");
      setSalvando(null);
      return;
    }

    await carregar();
    setSalvando(null);
  }

  async function mudarCategoria(alvo: MembroCard, categoria: Categoria) {
    if (!grupoId) return;
    setSalvando(alvo.usuario_id);

    const anterior = membros;
    setMembros((prev) =>
      prev.map((item) => (item.usuario_id === alvo.usuario_id ? { ...item, categoria } : item)),
    );

    const { error } = await supabase
      .from("membros_grupo")
      .update({ categoria })
      .eq("grupo_id", grupoId)
      .eq("usuario_id", alvo.usuario_id);

    if (error) {
      setMembros(anterior);
      setErro("Não foi possível alterar a categoria.");
      setSalvando(null);
      return;
    }

    await carregar();
    setSalvando(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-black uppercase tracking-widest text-slate-500">
          Cards da galera
        </h2>
        <button
          type="button"
          onClick={() => void carregar()}
          className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-600 transition-colors hover:bg-slate-200"
        >
          ⟳ atualizar
        </button>
      </div>

      {erro && (
        <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700">
          {erro}
        </p>
      )}

      {carregando ? (
        <div className="space-y-3">
          {[0, 1, 2].map((item) => (
            <div key={`sk-${item}`} className="h-24 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : membros.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">
          Nenhum membro aprovado no grupo ainda.
        </p>
      ) : (
        membros.map((membro) => {
          const souEu = membro.usuario_id === currentUserId;
          const ocupado = salvando === membro.usuario_id;

          return (
            <motion.div
              key={membro.usuario_id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="truncate text-base font-bold capitalize text-slate-800">
                      {membro.nome}
                    </h3>
                    {souEu && (
                      <span className="rounded-full bg-slate-200 px-1.5 text-[10px] font-bold text-slate-600">
                        você
                      </span>
                    )}
                    {(membro.papel === "admin" || membro.papel === "co-admin") && (
                      <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-black text-amber-950">
                        ADMIN
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">{membro.posicao}</p>
                  <p className="mt-1 flex items-center gap-1 text-sm">
                    <span className="text-amber-500">★</span>
                    <strong className="text-slate-800">{membro.media.toFixed(1)}</strong>
                    <span className="text-[11px] text-slate-400">({membro.votos})</span>
                  </p>
                </div>

                {ehAdmin && !souEu ? (
                  <select
                    value={membro.categoria}
                    disabled={ocupado}
                    onChange={(evento) =>
                      void mudarCategoria(membro, evento.target.value as Categoria)
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-blue-700 disabled:opacity-60"
                  >
                    <option value="mensalista">Mensalista</option>
                    <option value="premium">Avulso Premium</option>
                    <option value="comum">Avulso Comum</option>
                  </select>
                ) : (
                  <span
                    className={`rounded-full px-2 py-1 text-[10px] font-black ${classeCategoria(membro.categoria)}`}
                  >
                    {rotuloCategoria(membro.categoria)}
                  </span>
                )}
              </div>

              {!souEu && (
                <div className="mt-3 flex items-center gap-1 border-t border-slate-100 pt-3">
                  <span className="mr-1 text-[10px] font-bold uppercase text-slate-400">
                    sua nota
                  </span>
                  {[1, 2, 3, 4, 5].map((estrela) => (
                    <motion.button
                      key={`nota-${membro.usuario_id}-${estrela}`}
                      type="button"
                      whileHover={{ scale: 1.15 }}
                      whileTap={{ scale: 0.9 }}
                      disabled={ocupado}
                      onClick={() => void avaliar(membro, estrela)}
                      aria-label={`Dar ${estrela} estrelas para ${membro.nome}`}
                      className={`text-xl leading-none transition-colors disabled:opacity-50 ${
                        estrela <= membro.minhaNota ? "text-amber-400" : "text-slate-300"
                      }`}
                    >
                      ★
                    </motion.button>
                  ))}
                  {membro.minhaNota > 0 && (
                    <span className="ml-auto text-[10px] font-bold text-emerald-600">salvo ✓</span>
                  )}
                </div>
              )}
            </motion.div>
          );
        })
      )}
    </div>
  );
};

function avaliadoValido(avaliacao: AvaliacaoRow, usuarioId: string): boolean {
  return avaliacao.avaliado_id === usuarioId;
}
