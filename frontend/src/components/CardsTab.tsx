import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ATRIBUTOS,
  type Atributo,
  completarVetor,
  contarPreenchidos,
  formatarNota,
  LISTA_ATRIBUTOS,
  mediaVetor,
  type PerfilAvaliado,
  type VetorParcial,
} from "../lib/atributos";
import { carregarFotos, type FotoInfo, urlAvatar } from "../lib/imagens";
import { carregarNomes } from "../lib/nomes";
import { type Categoria, classeCategoria, rotuloCategoria } from "../lib/pelada";
import { supabase } from "../lib/supabase";
import { AvaliarMembroModal } from "./AvaliarMembroModal";
import { EditorFoto } from "./FotoPerfil";
import { RadarAtributos } from "./RadarAtributos";

interface MembroRow {
  usuario_id: string;
  categoria: string | null;
  papel: string | null;
}

interface NotaRow {
  avaliado_id: string;
  atributo: string;
  nota: number | null;
}

interface MediaRow {
  usuario_id: string;
  atributo: string;
  media: number | null;
  votos: number | null;
}

interface MembroCard {
  usuario_id: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
  papel: string;
  foto: FotoInfo | null;
}

type Ordem = "nome" | "media" | "pendentes";

function categoriaDe(valor: string | null): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

function ehAtributo(valor: string): valor is Atributo {
  return (ATRIBUTOS as readonly string[]).includes(valor);
}

export const CardsTab = () => {
  const [membros, setMembros] = useState<MembroCard[]>([]);
  const [minhas, setMinhas] = useState<Record<string, VetorParcial>>({});
  const [agregados, setAgregados] = useState<Record<string, PerfilAvaliado>>({});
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
  const [ordem, setOrdem] = useState<Ordem>("nome");
  const [alvoId, setAlvoId] = useState<string | null>(null);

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
            .from("avaliacoes_atributos")
            .select("avaliado_id, atributo, nota")
            .eq("grupo_id", grupo.id)
            .eq("avaliador_id", user.id)
        : Promise.resolve({ data: [] as NotaRow[] }),
      souAdmin
        ? supabase.rpc("medias_atributos", { p_grupo: grupo.id })
        : Promise.resolve({ data: [] as MediaRow[] }),
    ]);

    const mapaMinhas: Record<string, VetorParcial> = {};
    for (const row of (minhasResp.data ?? []) as NotaRow[]) {
      if (!ehAtributo(row.atributo) || typeof row.nota !== "number") continue;
      const atual = mapaMinhas[row.avaliado_id] ?? {};
      atual[row.atributo] = row.nota;
      mapaMinhas[row.avaliado_id] = atual;
    }
    setMinhas(mapaMinhas);

    const acumulado: Record<string, { parcial: VetorParcial; votos: number }> = {};
    for (const row of (mediasResp.data ?? []) as MediaRow[]) {
      if (!ehAtributo(row.atributo)) continue;
      const atual = acumulado[row.usuario_id] ?? { parcial: {}, votos: 0 };
      atual.parcial[row.atributo] = typeof row.media === "number" ? row.media : 5;
      atual.votos = Math.max(atual.votos, row.votos ?? 0);
      acumulado[row.usuario_id] = atual;
    }
    const mapaAgregados: Record<string, PerfilAvaliado> = {};
    for (const [usuario, dados] of Object.entries(acumulado)) {
      const vetor = completarVetor(dados.parcial);
      mapaAgregados[usuario] = { vetor, votos: dados.votos, media: mediaVetor(vetor) };
    }
    setAgregados(mapaAgregados);

    setMembros(
      lista.map((item) => {
        const resolvido = nomes.get(item.usuario_id);
        return {
          usuario_id: item.usuario_id,
          nome: resolvido?.nome || "Jogador",
          posicao: resolvido?.posicao || "Curinga",
          categoria: categoriaDe(item.categoria),
          papel: item.papel ?? "membro",
          foto: fotos.get(item.usuario_id) ?? null,
        };
      }),
    );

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
  const alvo = membros.find((item) => item.usuario_id === alvoId) ?? null;

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = membros.filter((item) => item.nome.toLowerCase().includes(termo));
    const ordenada = [...lista];
    if (ordem === "media" && ehAdmin) {
      ordenada.sort(
        (a, b) =>
          (agregados[b.usuario_id]?.media ?? 0) - (agregados[a.usuario_id]?.media ?? 0) ||
          a.nome.localeCompare(b.nome, "pt-BR"),
      );
    } else if (ordem === "pendentes") {
      ordenada.sort(
        (a, b) =>
          contarPreenchidos(minhas[a.usuario_id] ?? {}) -
            contarPreenchidos(minhas[b.usuario_id] ?? {}) || a.nome.localeCompare(b.nome, "pt-BR"),
      );
    } else {
      ordenada.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    }
    return ordenada;
  }, [membros, busca, ordem, ehAdmin, agregados, minhas]);

  const totalAvaliados = membros.filter(
    (item) =>
      item.usuario_id !== currentUserId && contarPreenchidos(minhas[item.usuario_id] ?? {}) === 6,
  ).length;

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

  async function mudarCategoria(item: MembroCard, categoria: Categoria) {
    if (!grupoId) return;
    setSalvando(item.usuario_id);
    const anterior = membros;
    setMembros((prev) =>
      prev.map((atual) => (atual.usuario_id === item.usuario_id ? { ...atual, categoria } : atual)),
    );

    const { error } = await supabase
      .from("membros_grupo")
      .update({ categoria })
      .eq("grupo_id", grupoId)
      .eq("usuario_id", item.usuario_id);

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

      <div
        className="rounded-2xl p-3"
        style={{
          background: "linear-gradient(140deg,#0b1f3a,#0f3d2e)",
          border: "1px solid rgba(251,191,36,0.24)",
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg" aria-hidden="true">
            🎚️
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black text-amber-200">Avalie 6 atributos de cada parceiro</p>
            <p className="text-[11px] leading-snug text-slate-300">
              Toque em <strong>Avaliar</strong> no card. Barras de 0 a 10, com descrição de cada
              atributo. As notas ficam em sigilo e equilibram os times atributo por atributo.
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-xl font-black leading-none text-emerald-300">
              {totalAvaliados}
            </p>
            <p className="text-[9px] uppercase tracking-widest text-slate-400">completos</p>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {LISTA_ATRIBUTOS.map((def) => (
            <span
              key={`legenda-${def.chave}`}
              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{ background: def.brilho, color: def.cor, border: `1px solid ${def.cor}44` }}
            >
              {def.icone} {def.sigla} · {def.nome}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={busca}
          onChange={(evento) => setBusca(evento.target.value)}
          placeholder="Buscar jogador…"
          className="min-w-[180px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-600"
        />
        <select
          value={ordem}
          onChange={(evento) => setOrdem(evento.target.value as Ordem)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="nome">Ordem alfabética</option>
          <option value="pendentes">Menos avaliados primeiro</option>
          {ehAdmin && <option value="media">Maior média (admin)</option>}
        </select>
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
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {["a", "b", "c", "d"].map((chave) => (
            <div key={`sk-${chave}`} className="h-96 animate-pulse rounded-2xl bg-slate-100" />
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
            const parcial = minhas[membro.usuario_id] ?? {};
            const feitos = contarPreenchidos(parcial);
            const agregado = agregados[membro.usuario_id] ?? null;

            return (
              <motion.article
                key={membro.usuario_id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative flex flex-col overflow-hidden rounded-2xl bg-white"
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

                <div className="flex flex-1 flex-col px-3 pb-3 pt-2 text-center">
                  <h3 className="truncate text-base font-black capitalize text-slate-800">
                    {membro.nome}
                  </h3>
                  <p className="text-xs font-semibold text-slate-500">{membro.posicao}</p>

                  {ehAdmin && agregado ? (
                    <div className="mt-2 flex flex-col items-center">
                      <RadarAtributos
                        vetor={agregado.vetor}
                        tamanho={128}
                        rotulos={false}
                        titulo={`Perfil de ${membro.nome}`}
                      />
                      <p className="font-mono text-lg font-black leading-none text-blue-900">
                        {formatarNota(agregado.media)}
                      </p>
                      <p className="text-[9px] font-black uppercase tracking-widest text-blue-700">
                        média · só admin · {agregado.votos} voto{agregado.votos === 1 ? "" : "s"}
                      </p>
                      <div className="mt-1 flex w-full gap-0.5">
                        {LISTA_ATRIBUTOS.map((def) => (
                          <span
                            key={`barra-${membro.usuario_id}-${def.chave}`}
                            title={`${def.nome}: ${formatarNota(agregado.vetor[def.chave])}`}
                            className="h-1.5 flex-1 rounded-full"
                            style={{
                              background: `linear-gradient(90deg, ${def.cor} ${(agregado.vetor[def.chave] / 10) * 100}%, rgba(148,163,184,0.25) ${(agregado.vetor[def.chave] / 10) * 100}%)`,
                            }}
                          />
                        ))}
                      </div>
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
                      className={`mt-2 inline-block self-center rounded-full px-2.5 py-1 text-[10px] font-black ${classeCategoria(membro.categoria)}`}
                    >
                      {rotuloCategoria(membro.categoria)}
                    </span>
                  )}

                  <div className="flex-1" />

                  {!souEu ? (
                    <div className="mt-3 border-t border-slate-100 pt-2">
                      <div className="mb-1.5 flex gap-0.5">
                        {LISTA_ATRIBUTOS.map((def) => (
                          <span
                            key={`prog-${membro.usuario_id}-${def.chave}`}
                            className="h-1.5 flex-1 rounded-full"
                            style={{
                              background:
                                typeof parcial[def.chave] === "number"
                                  ? def.cor
                                  : "rgba(148,163,184,0.28)",
                            }}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setAlvoId(membro.usuario_id)}
                        className="w-full rounded-xl py-2 text-xs font-black text-amber-950 transition-transform active:scale-95"
                        style={{
                          background:
                            feitos === 6
                              ? "linear-gradient(135deg,#34d399,#10b981)"
                              : "linear-gradient(135deg,#fbbf24,#f59e0b)",
                        }}
                      >
                        {feitos === 6 ? "✓ Avaliado · revisar" : `Avaliar · ${feitos}/6`}
                      </button>
                    </div>
                  ) : (
                    <p className="mt-3 border-t border-slate-100 pt-2 text-[10px] leading-relaxed text-slate-400">
                      Ninguém vê sua média. Edite foto e apelido nos botões acima.
                    </p>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      <AnimatePresence>
        {alvo && grupoId && currentUserId && (
          <AvaliarMembroModal
            key={alvo.usuario_id}
            usuarioId={alvo.usuario_id}
            nome={alvo.nome}
            posicao={alvo.posicao}
            categoria={alvo.categoria}
            foto={alvo.foto}
            grupoId={grupoId}
            avaliadorId={currentUserId}
            inicial={minhas[alvo.usuario_id] ?? {}}
            agregado={ehAdmin ? (agregados[alvo.usuario_id] ?? null) : null}
            aoAtualizar={(usuarioId, vetor) =>
              setMinhas((atual) => ({ ...atual, [usuarioId]: vetor }))
            }
            onClose={() => {
              setAlvoId(null);
              void carregar();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
