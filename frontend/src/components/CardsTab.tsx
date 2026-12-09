import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "../lib/supabase";
import { carregarNomes } from "../lib/nomes";
import { type FotoInfo, carregarFotos, urlAvatar } from "../lib/imagens";
import { type Categoria, classeCategoria, rotuloCategoria } from "../lib/pelada";
import { EditorFoto } from "./FotoPerfil";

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

function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function EstrelasMedia({ media }: { media: number }) {
  return (
    <div className="flex items-center justify-center gap-0.5">
      {[1, 2, 3, 4, 5].map((estrela) => (
        <span
          key={`media-${estrela}`}
          className={`text-sm leading-none ${
            estrela <= Math.round(media) ? "text-amber-400" : "text-slate-300"
          }`}
        >
          ★
        </span>
      ))}
      <span className="ml-1 text-xs font-black text-slate-700">{media.toFixed(1)}</span>
    </div>
  );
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
      const notas = avaliacoes.filter((avaliacao) => avaliacao.avaliado_id === item.usuario_id);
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
          Álbum da galera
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
        <div className="grid grid-cols-2 gap-3">
          {["a", "b", "c", "d"].map((chave) => (
            <div key={`sk-${chave}`} className="h-56 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : membros.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">
          Nenhum membro aprovado no grupo ainda.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {membros.map((membro) => {
            const souEu = membro.usuario_id === currentUserId;
            const ocupado = salvando === membro.usuario_id;
            const urlFoto = urlAvatar(membro.foto?.caminho, membro.foto?.versao);

            return (
              <motion.div
                key={membro.usuario_id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                {/* Foto estilo figurinha */}
                <div className="relative aspect-square w-full overflow-hidden bg-gradient-to-br from-blue-100 via-sky-100 to-emerald-100">
                  {urlFoto ? (
                    <img
                      src={urlFoto}
                      alt={`Foto de ${membro.nome}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center text-5xl font-black ${classeCategoria(membro.categoria)}`}
                    >
                      {iniciaisDe(membro.nome)}
                    </div>
                  )}

                  <div className="absolute left-1.5 top-1.5 flex flex-col gap-1">
                    {(membro.papel === "admin" || membro.papel === "co-admin") && (
                      <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-amber-950">
                        ADMIN
                      </span>
                    )}
                    {souEu && (
                      <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                        VOCÊ
                      </span>
                    )}
                  </div>

                  <span
                    className={`absolute bottom-1.5 right-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-black ${classeCategoria(membro.categoria)}`}
                  >
                    {rotuloCategoria(membro.categoria)}
                  </span>
                </div>

                {/* Informações abaixo da foto */}
                <div className="space-y-1 p-2.5 text-center">
                  <h3 className="truncate text-sm font-black capitalize text-slate-800">
                    {membro.nome}
                  </h3>
                  <p className="text-[11px] font-semibold text-slate-500">{membro.posicao}</p>
                  <EstrelasMedia media={membro.media} />
                  <p className="text-[9px] text-slate-400">{membro.votos} avaliações</p>
                </div>

                {/* Área de nota */}
                <div className="border-t border-slate-100 px-2.5 py-2">
                  {souEu ? (
                    <p className="text-center text-[10px] italic text-slate-400">
                      Este é o seu card
                    </p>
                  ) : (
                    <>
                      <p className="mb-1 text-center text-[9px] font-bold uppercase tracking-wide text-slate-400">
                        sua nota
                      </p>
                      <div className="flex justify-center gap-1">
                        {[1, 2, 3, 4, 5].map((estrela) => (
                          <motion.button
                            key={`nota-${membro.usuario_id}-${estrela}`}
                            type="button"
                            whileHover={{ scale: 1.2 }}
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
                      </div>
                    </>
                  )}

                  {ehAdmin && !souEu && (
                    <select
                      value={membro.categoria}
                      disabled={ocupado}
                      onChange={(evento) =>
                        void mudarCategoria(membro, evento.target.value as Categoria)
                      }
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-1 py-1 text-[10px] font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-blue-700 disabled:opacity-60"
                    >
                      <option value="mensalista">Mensalista</option>
                      <option value="premium">Avulso Premium</option>
                      <option value="comum">Avulso Comum</option>
                    </select>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};