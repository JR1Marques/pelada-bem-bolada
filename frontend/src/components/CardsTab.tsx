import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { carregarFotos, type FotoInfo } from "../lib/imagens";
import { carregarNomes } from "../lib/nomes";
import { type Categoria, classeCategoria, rotuloCategoria } from "../lib/pelada";
import { supabase } from "../lib/supabase";
import { Avatar, EditorFoto } from "./FotoPerfil";

interface MembroRow {
  usuario_id: string;
  categoria: string | null;
  papel: string | null;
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
  foto: FotoInfo | null;
}

function categoriaDe(valor: string | null): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

function avalicaoDe(avaliacao: AvaliacaoRow, usuarioId: string): boolean {
  return avaliacao.avaliado_id === usuarioId;
}

export const CardsTab = () => {
  const [membros, setMembros] = useState<MembroCard[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [grupoId, setGrupoId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [ehAdmin, setEhAdmin] = useState(false);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState("");
  const [fotoAberta, setFotoAberta] = useState(false);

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
    const [nomes, fotos, avaliacoesResp] = await Promise.all([
      carregarNomes(grupo.id),
      carregarFotos(ids),
      supabase
        .from("avaliacoes")
        .select("avaliador_id, avaliado_id, estrelas")
        .eq("grupo_id", grupo.id),
    ]);

    const avaliacoes = (avaliacoesResp.data ?? []) as AvaliacaoRow[];

    const cards: MembroCard[] = lista.map((item) => {
      const resolvido = nomes.get(item.usuario_id);
      const notas = avaliacoes.filter((avaliacao) => avalicaoDe(avaliacao, item.usuario_id));
      const soma = notas.reduce((total, avaliacao) => total + (avaliacao.estrelas ?? 0), 0);
      const minha = user
        ? notas.find((avaliacao) => avaliacao.avaliador_id === user.id)?.estrelas
        : undefined;

      return {
        usuario_id: item.usuario_id,
        nome: resolvido?.nome || "Jogador",
        posicao: resolvido?.posicao || "Curinga",
        categoria: categoriaDe(item.categoria),
        papel: item.papel ?? "membro",
        media: notas.length > 0 ? soma / notas.length : 0,
        votos: notas.length,
        minhaNota: minha ?? 0,
        foto: fotos.get(item.usuario_id) ?? null,
      };
    });

    cards.sort((a, b) => b.media - a.media || a.nome.localeCompare(b.nome, "pt-BR"));

    setMembros(cards);
    setErro(null);
    setCarregando(false);
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!aviso) return;
    const timer = window.setTimeout(() => setAviso(null), 3000);
    return () => window.clearTimeout(timer);
  }, [aviso]);

  const meuCard = membros.find((item) => item.usuario_id === currentUserId) ?? null;

  function abrirEdicao() {
    setRascunho(meuCard?.nome ?? "");
    setEditando(true);
    setErro(null);
  }

  async function salvarApelido() {
    const novo = rascunho.trim();
    if (novo.length < 2) {
      setErro("O apelido precisa de pelo menos 2 caracteres.");
      return;
    }
    if (!currentUserId) return;

    setSalvando(currentUserId);

    const { error: erroPerfil } = await supabase
      .from("perfis")
      .update({ apelido: novo })
      .eq("usuario_id", currentUserId);

    if (erroPerfil) {
      setSalvando(null);
      setErro("Não foi possível salvar o apelido.");
      return;
    }

    await supabase.auth.updateUser({
      data: { nickname: novo, position: meuCard?.posicao ?? "Curinga" },
    });

    setMembros((prev) =>
      prev.map((item) => (item.usuario_id === currentUserId ? { ...item, nome: novo } : item)),
    );

    await carregar();
    setSalvando(null);
    setEditando(false);
    setAviso("Apelido atualizado ✓");
  }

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
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-black uppercase tracking-widest text-slate-500">
          Cards da galera
        </h2>
        {meuCard && (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setFotoAberta((valor) => !valor)}
              className="rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-800 transition-colors hover:bg-blue-200"
            >
              📷 Minha foto
            </button>
            {!editando && (
              <button
                type="button"
                onClick={abrirEdicao}
                className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 transition-colors hover:bg-amber-200"
              >
                ✏️ Meu apelido
              </button>
            )}
          </div>
        )}
      </div>

      <AnimatePresence>
        {fotoAberta && meuCard && currentUserId && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border-2 border-blue-300 bg-blue-50 p-3">
              <h3 className="mb-2 text-[11px] font-black uppercase tracking-widest text-blue-700">
                Minha foto de perfil
              </h3>
              <EditorFoto
                usuarioId={currentUserId}
                foto={meuCard.foto}
                nome={meuCard.nome}
                onAtualizado={() => void carregar()}
              />
            </div>
          </motion.div>
        )}

        {editando && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-3">
              <label
                htmlFor="meu-apelido"
                className="mb-1 block text-[11px] font-black uppercase tracking-widest text-amber-700"
              >
                Como a galera te chama
              </label>
              <input
                id="meu-apelido"
                value={rascunho}
                maxLength={40}
                placeholder="Ex: Zé da Zaga"
                onChange={(evento) => setRascunho(evento.target.value)}
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-amber-400"
              />
              <p className="mt-1 text-[10px] text-amber-700">
                Este nome aparece nos cards, na lista de confirmação e nos times sorteados.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  disabled={salvando === currentUserId}
                  onClick={() => void salvarApelido()}
                  className="flex-1 rounded-lg bg-amber-500 py-2 text-xs font-black text-white transition-colors hover:bg-amber-600 disabled:opacity-60"
                >
                  {salvando === currentUserId ? "salvando…" : "Salvar apelido"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditando(false)}
                  className="flex-1 rounded-lg bg-white py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-100"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {aviso && (
        <p className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-700">
          {aviso}
        </p>
      )}

      {erro && (
        <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700">
          {erro}
        </p>
      )}

      {carregando ? (
        <div className="space-y-3">
          {["a", "b", "c"].map((chave) => (
            <div key={`sk-${chave}`} className="h-24 animate-pulse rounded-2xl bg-slate-100" />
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
                <Avatar
                  foto={membro.foto}
                  nome={membro.nome}
                  tamanho={44}
                  iniciaisClasse={classeCategoria(membro.categoria)}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="min-w-0 truncate text-base font-bold capitalize text-slate-800">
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
                    className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${classeCategoria(membro.categoria)}`}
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
