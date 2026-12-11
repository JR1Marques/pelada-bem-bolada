import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { carregarFotos, type FotoInfo, urlAvatar } from "../lib/imagens";
import { carregarNomes } from "../lib/nomes";
import { type Categoria, classeCategoria, rotuloCategoria } from "../lib/pelada";
import { formatarNota, NOTA_MAXIMA } from "../lib/sorteio";
import { supabase } from "../lib/supabase";
import { EditorFoto } from "./FotoPerfil";

interface MembroRow {
  usuario_id: string;
  categoria: string | null;
  papel: string | null;
}

interface NotaRow {
  avaliado_id: string;
  nota: number | null;
}

interface MediaRow {
  usuario_id: string;
  media: number | null;
  votos: number | null;
}

interface MembroCard {
  usuario_id: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
  papel: string;
  media: number;
  votos: number;
  minhaNota: number | null;
  foto: FotoInfo | null;
}

function categoriaDe(valor: string | null): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

function lerNota(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (!limpo) return null;
  if (!/^\d{1,2}(\.\d{0,2})?$/.test(limpo)) return null;
  const valor = Number.parseFloat(limpo);
  if (Number.isNaN(valor) || valor < 0 || valor > NOTA_MAXIMA) return null;
  return Math.round(valor * 10) / 10;
}

function CampoNota({
  valor,
  ocupado,
  aoSalvar,
  aoLimpar,
}: {
  valor: number | null;
  ocupado: boolean;
  aoSalvar: (nota: number) => void;
  aoLimpar: () => void;
}) {
  const [texto, setTexto] = useState(valor === null ? "" : formatarNota(valor));
  const [invalido, setInvalido] = useState(false);

  useEffect(() => {
    setTexto(valor === null ? "" : formatarNota(valor));
    setInvalido(false);
  }, [valor]);

  function confirmar() {
    if (!texto.trim()) {
      if (valor !== null) aoLimpar();
      return;
    }
    const nota = lerNota(texto);
    if (nota === null) {
      setInvalido(true);
      return;
    }
    setInvalido(false);
    setTexto(formatarNota(nota));
    if (nota !== valor) aoSalvar(nota);
  }

  return (
    <div className="mt-3 border-t border-slate-100 pt-2">
      <label
        htmlFor={`nota-${valor ?? "novo"}-${texto.length}`}
        className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-400"
      >
        Sua nota · 0 a 10
      </label>
      <div className="flex items-center gap-1.5">
        <input
          id={`nota-${valor ?? "novo"}-${texto.length}`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={texto}
          disabled={ocupado}
          placeholder="8,3"
          onChange={(evento) => {
            setTexto(evento.target.value.replace(/[^\d,.]/g, "").slice(0, 5));
            setInvalido(false);
          }}
          onBlur={confirmar}
          onKeyDown={(evento) => {
            if (evento.key === "Enter") {
              evento.preventDefault();
              confirmar();
            }
          }}
          className={`w-full rounded-lg border px-2 py-1.5 text-center text-base font-black outline-none transition-colors disabled:opacity-60 ${
            invalido
              ? "border-rose-400 bg-rose-50 text-rose-700"
              : "border-slate-300 bg-white text-slate-800 focus:border-blue-600 focus:ring-2 focus:ring-blue-200"
          }`}
        />
        {valor !== null && (
          <button
            type="button"
            title="Apagar minha nota"
            disabled={ocupado}
            onClick={aoLimpar}
            className="shrink-0 rounded-lg bg-slate-100 px-2 py-1.5 text-xs font-bold text-slate-500 transition-colors hover:bg-slate-200 disabled:opacity-50"
          >
            ×
          </button>
        )}
      </div>
      <p
        className={`mt-1 text-[10px] font-semibold ${
          invalido ? "text-rose-600" : valor !== null ? "text-emerald-600" : "text-slate-400"
        }`}
      >
        {invalido
          ? "Use um valor de 0 a 10, ex.: 8,3"
          : valor !== null
            ? "nota salva ✓"
            : "digite e toque fora para salvar"}
      </p>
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
  const [busca, setBusca] = useState("");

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

    const meu = user ? lista.find((item) => item.usuario_id === user.id) : undefined;
    const souAdmin = meu?.papel === "admin" || meu?.papel === "co-admin";
    setEhAdmin(souAdmin);

    const ids = lista.map((item) => item.usuario_id);
    const [nomes, fotos, minhasResp, mediasResp] = await Promise.all([
      carregarNomes(grupo.id),
      carregarFotos(ids),
      user
        ? supabase
            .from("avaliacoes")
            .select("avaliado_id, nota")
            .eq("grupo_id", grupo.id)
            .eq("avaliador_id", user.id)
        : Promise.resolve({ data: [] as NotaRow[] }),
      souAdmin
        ? supabase.rpc("medias_membros", { p_grupo: grupo.id })
        : Promise.resolve({ data: [] as MediaRow[] }),
    ]);

    const minhas = new Map<string, number>();
    for (const row of (minhasResp.data ?? []) as NotaRow[]) {
      if (typeof row.nota === "number") minhas.set(row.avaliado_id, row.nota);
    }

    const medias = new Map<string, { media: number; votos: number }>();
    for (const row of (mediasResp.data ?? []) as MediaRow[]) {
      medias.set(row.usuario_id, {
        media: typeof row.media === "number" ? row.media : 0,
        votos: row.votos ?? 0,
      });
    }

    const cards: MembroCard[] = lista.map((item) => {
      const resolvido = nomes.get(item.usuario_id);
      const agregado = medias.get(item.usuario_id);
      return {
        usuario_id: item.usuario_id,
        nome: resolvido?.nome || "Jogador",
        posicao: resolvido?.posicao || "Curinga",
        categoria: categoriaDe(item.categoria),
        papel: item.papel ?? "membro",
        media: agregado?.media ?? 0,
        votos: agregado?.votos ?? 0,
        minhaNota: minhas.get(item.usuario_id) ?? null,
        foto: fotos.get(item.usuario_id) ?? null,
      };
    });

    cards.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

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

  const visiveis = membros.filter((item) =>
    item.nome.toLowerCase().includes(busca.trim().toLowerCase()),
  );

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
    const { error } = await supabase
      .from("perfis")
      .update({ apelido: novo })
      .eq("usuario_id", currentUserId);

    if (error) {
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

  async function salvarNota(alvo: MembroCard, nota: number) {
    if (!grupoId || !currentUserId) return;
    setSalvando(alvo.usuario_id);
    setErro(null);

    const anterior = membros;
    setMembros((prev) =>
      prev.map((item) =>
        item.usuario_id === alvo.usuario_id ? { ...item, minhaNota: nota } : item,
      ),
    );

    const { error } = await supabase.from("avaliacoes").upsert(
      {
        avaliador_id: currentUserId,
        avaliado_id: alvo.usuario_id,
        grupo_id: grupoId,
        nota,
      },
      { onConflict: "avaliador_id,avaliado_id,grupo_id" },
    );

    if (error) {
      setMembros(anterior);
      setErro("Não foi possível salvar sua nota.");
      setSalvando(null);
      return;
    }

    await carregar();
    setSalvando(null);
    setAviso(`Nota ${formatarNota(nota)} salva para ${alvo.nome} ✓`);
  }

  async function limparNota(alvo: MembroCard) {
    if (!grupoId || !currentUserId) return;
    setSalvando(alvo.usuario_id);

    const anterior = membros;
    setMembros((prev) =>
      prev.map((item) =>
        item.usuario_id === alvo.usuario_id ? { ...item, minhaNota: null } : item,
      ),
    );

    const { error } = await supabase
      .from("avaliacoes")
      .delete()
      .eq("grupo_id", grupoId)
      .eq("avaliador_id", currentUserId)
      .eq("avaliado_id", alvo.usuario_id);

    if (error) {
      setMembros(anterior);
      setErro("Não foi possível apagar sua nota.");
      setSalvando(null);
      return;
    }

    await carregar();
    setSalvando(null);
    setAviso("Nota apagada.");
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
      <div className="flex flex-wrap items-center justify-between gap-2">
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

      <input
        type="search"
        value={busca}
        onChange={(evento) => setBusca(evento.target.value)}
        placeholder="Buscar jogador…"
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-600"
      />

      <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
        Dê uma nota de <strong>0 a 10</strong> para cada jogador (uma casa decimal, ex.: 8,3). As
        notas ficam em sigilo: só o sistema usa para equilibrar os times
        {ehAdmin ? " e você, como admin, vê as médias." : "."}
      </p>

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
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {["a", "b", "c", "d"].map((chave) => (
            <div key={`sk-${chave}`} className="h-80 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : visiveis.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">
          Nenhum jogador encontrado.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {visiveis.map((membro) => {
            const souEu = membro.usuario_id === currentUserId;
            const ocupado = salvando === membro.usuario_id;
            const fotoUrl = membro.foto ? urlAvatar(membro.foto.caminho, membro.foto.versao) : null;

            return (
              <motion.article
                key={membro.usuario_id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative overflow-hidden rounded-2xl bg-white"
                style={{
                  border: "1px solid rgba(30,58,138,0.14)",
                  boxShadow: "0 12px 26px -14px rgba(15,23,42,0.3)",
                }}
              >
                <div
                  className="h-1.5 w-full"
                  style={{ background: "linear-gradient(90deg,#1e3a8a,#0ea5e9,#22c55e)" }}
                />

                <div className="relative mx-auto mt-3 w-[86%]">
                  {fotoUrl ? (
                    <img
                      src={fotoUrl}
                      alt={`Foto de ${membro.nome}`}
                      loading="lazy"
                      className="aspect-square w-full rounded-xl object-cover"
                      style={{
                        border: "3px solid #fbbf24",
                        boxShadow: "0 8px 18px -10px rgba(251,191,36,0.8)",
                      }}
                    />
                  ) : (
                    <div
                      className={`flex aspect-square w-full items-center justify-center rounded-xl text-4xl font-black ${classeCategoria(membro.categoria)}`}
                      style={{ border: "3px solid rgba(0,0,0,0.08)" }}
                    >
                      {membro.nome.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  {(membro.papel === "admin" || membro.papel === "co-admin") && (
                    <span className="absolute -top-2 right-0 rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black text-amber-950 shadow">
                      ADMIN
                    </span>
                  )}
                  {souEu && (
                    <span className="absolute -top-2 left-0 rounded-full bg-slate-800 px-2 py-0.5 text-[9px] font-black text-white shadow">
                      VOCÊ
                    </span>
                  )}
                </div>

                <div className="px-3 pb-3 pt-2 text-center">
                  <h3 className="truncate text-base font-black capitalize text-slate-800">
                    {membro.nome}
                  </h3>
                  <p className="text-xs font-semibold text-slate-500">{membro.posicao}</p>

                  {ehAdmin ? (
                    <div
                      className="mt-2 rounded-lg px-2 py-1"
                      style={{ background: "rgba(30,58,138,0.07)" }}
                    >
                      <p className="text-[9px] font-black uppercase tracking-widest text-blue-700">
                        média · só admin
                      </p>
                      <p className="text-lg font-black leading-none text-blue-900">
                        {membro.votos > 0 ? formatarNota(membro.media) : "—"}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {membro.votos} voto{membro.votos === 1 ? "" : "s"}
                      </p>
                    </div>
                  ) : null}

                  {ehAdmin && !souEu ? (
                    <select
                      value={membro.categoria}
                      disabled={ocupado}
                      onChange={(evento) =>
                        void mudarCategoria(membro, evento.target.value as Categoria)
                      }
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-blue-700 disabled:opacity-60"
                    >
                      <option value="mensalista">Mensalista</option>
                      <option value="premium">Avulso Premium</option>
                      <option value="comum">Avulso Comum</option>
                    </select>
                  ) : (
                    <span
                      className={`mt-2 inline-block rounded-full px-2.5 py-1 text-[10px] font-black ${classeCategoria(membro.categoria)}`}
                    >
                      {rotuloCategoria(membro.categoria)}
                    </span>
                  )}

                  {!souEu && (
                    <CampoNota
                      valor={membro.minhaNota}
                      ocupado={ocupado}
                      aoSalvar={(nota) => void salvarNota(membro, nota)}
                      aoLimpar={() => void limparNota(membro)}
                    />
                  )}

                  {souEu && (
                    <p className="mt-3 border-t border-slate-100 pt-2 text-[10px] leading-relaxed text-slate-400">
                      Sua média não aparece para a galera. Edite foto e apelido nos botões acima.
                    </p>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
};
