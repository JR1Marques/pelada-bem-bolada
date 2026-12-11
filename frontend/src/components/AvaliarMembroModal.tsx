import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import {
  ATRIBUTOS,
  type Atributo,
  completarVetor,
  contarPreenchidos,
  formatarNota,
  LISTA_ATRIBUTOS,
  mediaVetor,
  type PerfilAvaliado,
  PRESETS,
  type VetorParcial,
} from "../lib/atributos";
import { type FotoInfo, urlAvatar } from "../lib/imagens";
import { type Categoria, classeCategoria, rotuloCategoria } from "../lib/pelada";
import { supabase } from "../lib/supabase";
import { AtributoSlider } from "./AtributoSlider";
import { RadarAtributos } from "./RadarAtributos";

interface AvaliarMembroModalProps {
  usuarioId: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
  foto: FotoInfo | null;
  grupoId: string;
  avaliadorId: string;
  inicial: VetorParcial;
  agregado: PerfilAvaliado | null;
  aoAtualizar: (usuarioId: string, vetor: VetorParcial) => void;
  onClose: () => void;
}

const CSS = `
.av-scroll{scrollbar-width:thin;scrollbar-color:#f59e0b rgba(255,255,255,.06)}
.av-scroll::-webkit-scrollbar{width:9px}
.av-scroll::-webkit-scrollbar-track{background:rgba(255,255,255,.06);border-radius:99px}
.av-scroll::-webkit-scrollbar-thumb{background:linear-gradient(#fbbf24,#b45309);border-radius:99px;border:2px solid transparent;background-clip:padding-box}
.av-scroll::-webkit-scrollbar-thumb:hover{background:linear-gradient(#fcd34d,#d97706);background-clip:padding-box}
`;

export const AvaliarMembroModal = ({
  usuarioId,
  nome,
  posicao,
  categoria,
  foto,
  grupoId,
  avaliadorId,
  inicial,
  agregado,
  aoAtualizar,
  onClose,
}: AvaliarMembroModalProps) => {
  const [vetor, setVetor] = useState<VetorParcial>({ ...inicial });
  const [salvando, setSalvando] = useState<Atributo | null>(null);
  const [erro, setErro] = useState("");
  const [mostrarDescricao, setMostrarDescricao] = useState(true);
  const [limpando, setLimpando] = useState(false);

  const fotoUrl = foto ? urlAvatar(foto.caminho, foto.versao) : null;
  const preenchidos = contarPreenchidos(vetor);
  const minhaMedia = useMemo(() => mediaVetor(completarVetor(vetor)), [vetor]);

  function definir(chave: Atributo, valor: number) {
    setVetor((atual) => {
      const proximo = { ...atual, [chave]: valor };
      aoAtualizar(usuarioId, proximo);
      return proximo;
    });
  }

  async function persistir(chave: Atributo, valor: number) {
    setSalvando(chave);
    setErro("");
    const { error } = await supabase.from("avaliacoes_atributos").upsert(
      {
        grupo_id: grupoId,
        avaliador_id: avaliadorId,
        avaliado_id: usuarioId,
        atributo: chave,
        nota: valor,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: "avaliador_id,avaliado_id,grupo_id,atributo" },
    );
    setSalvando(null);
    if (error) setErro("Não foi possível salvar. Confira sua conexão e tente de novo.");
  }

  async function aplicarPreset(indice: number) {
    const preset = PRESETS[indice];
    const proximo: VetorParcial = { ...preset.vetor };
    setVetor(proximo);
    aoAtualizar(usuarioId, proximo);
    setErro("");

    const linhas = ATRIBUTOS.map((chave) => ({
      grupo_id: grupoId,
      avaliador_id: avaliadorId,
      avaliado_id: usuarioId,
      atributo: chave,
      nota: preset.vetor[chave],
      atualizado_em: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from("avaliacoes_atributos")
      .upsert(linhas, { onConflict: "avaliador_id,avaliado_id,grupo_id,atributo" });
    if (error) setErro("Não foi possível aplicar o perfil.");
  }

  async function limpar() {
    setLimpando(true);
    setErro("");
    const vazio: VetorParcial = {};
    setVetor(vazio);
    aoAtualizar(usuarioId, vazio);

    const { error } = await supabase
      .from("avaliacoes_atributos")
      .delete()
      .eq("grupo_id", grupoId)
      .eq("avaliador_id", avaliadorId)
      .eq("avaliado_id", usuarioId);

    setLimpando(false);
    if (error) setErro("Não foi possível limpar as notas.");
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <style>{CSS}</style>
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 40, scale: 0.98 }}
        transition={{ type: "spring", damping: 26, stiffness: 300 }}
        onClick={(evento) => evento.stopPropagation()}
        className="av-scroll max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl"
        style={{
          background: "linear-gradient(158deg,#07100c 0%,#0c1a16 45%,#0a1420 100%)",
          border: "1px solid rgba(251,191,36,0.24)",
          boxShadow: "0 30px 70px -30px rgba(0,0,0,0.9)",
        }}
      >
        <header
          className="sticky top-0 z-10 flex items-center gap-3 px-4 py-3"
          style={{
            background: "linear-gradient(120deg,#0b1f3a,#0f3d2e)",
            borderBottom: "1px solid rgba(251,191,36,0.22)",
          }}
        >
          {fotoUrl ? (
            <img
              src={fotoUrl}
              alt={`Foto de ${nome}`}
              className="h-12 w-12 shrink-0 rounded-xl object-cover"
              style={{ border: "2px solid #fbbf24" }}
            />
          ) : (
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-black ${classeCategoria(categoria)}`}
            >
              {nome.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-black capitalize text-white">{nome}</h2>
            <p className="truncate text-[11px] text-slate-300">
              {posicao} · {rotuloCategoria(categoria)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-lg font-black leading-none text-amber-300">
              {preenchidos}/6
            </p>
            <p className="text-[9px] uppercase tracking-widest text-slate-400">atributos</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="shrink-0 rounded-full bg-white/10 px-2 text-xl leading-none text-slate-200 transition-colors hover:bg-white/20"
          >
            ×
          </button>
        </header>

        <div className="space-y-3 p-4">
          <div
            className="flex flex-wrap items-center gap-2 rounded-xl px-3 py-2"
            style={{
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <p className="min-w-0 flex-1 text-[11px] leading-snug text-slate-300">
              Arraste a barra ou digite de <strong className="text-amber-300">0 a 10</strong> (uma
              casa decimal). Cada atributo é salvo sozinho.
            </p>
            <button
              type="button"
              onClick={() => setMostrarDescricao((valor) => !valor)}
              aria-pressed={mostrarDescricao}
              className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-black transition-colors"
              style={{
                background: mostrarDescricao ? "rgba(52,211,153,0.14)" : "rgba(255,255,255,0.06)",
                color: mostrarDescricao ? "#6ee7b7" : "#cbd5e1",
                border: `1px solid ${mostrarDescricao ? "rgba(52,211,153,0.35)" : "rgba(255,255,255,0.12)"}`,
              }}
            >
              {mostrarDescricao ? "Descrições ✓" : "Descrições"}
            </button>
          </div>

          <div>
            <p className="mb-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">
              Atalhos de perfil · ponto de partida, ajuste depois
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset, indice) => (
                <button
                  key={preset.nome}
                  type="button"
                  title={preset.descricao}
                  onClick={() => void aplicarPreset(indice)}
                  className="rounded-full px-2.5 py-1 text-[11px] font-bold text-slate-200 transition-colors hover:bg-white/10"
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.12)",
                  }}
                >
                  {preset.icone} {preset.nome}
                </button>
              ))}
            </div>
          </div>

          {erro && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-500/12 px-3 py-2 text-center text-[11px] font-bold text-rose-200">
              {erro}
            </p>
          )}

          <div className="space-y-2">
            {LISTA_ATRIBUTOS.map((def) => (
              <AtributoSlider
                key={def.chave}
                def={def}
                valor={typeof vetor[def.chave] === "number" ? (vetor[def.chave] as number) : null}
                ocupado={salvando === def.chave || limpando}
                mostrarDescricao={mostrarDescricao}
                aoMudar={(valor) => definir(def.chave, valor)}
                aoConfirmar={(valor) => void persistir(def.chave, valor)}
              />
            ))}
          </div>

          <div
            className="flex flex-wrap items-center gap-3 rounded-xl p-3"
            style={{
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <RadarAtributos vetor={completarVetor(vetor)} tamanho={132} titulo="Sua avaliação" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                Sua leitura
              </p>
              <p className="font-mono text-2xl font-black leading-none text-amber-300">
                {formatarNota(minhaMedia)}
              </p>
              <p className="text-[10px] text-slate-400">média dos 6 atributos que você deu</p>
              {agregado && (
                <div
                  className="mt-1 rounded-lg px-2 py-1"
                  style={{
                    background: "rgba(56,189,248,0.12)",
                    border: "1px solid rgba(56,189,248,0.3)",
                  }}
                >
                  <p className="text-[9px] font-black uppercase tracking-widest text-sky-300">
                    média do grupo · só admin
                  </p>
                  <p className="font-mono text-sm font-black text-sky-200">
                    {formatarNota(agregado.media)} · {agregado.votos} voto
                    {agregado.votos === 1 ? "" : "s"}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={limpando || preenchidos === 0}
              onClick={() => void limpar()}
              className="rounded-xl px-3 py-3 text-xs font-black text-rose-200 transition-colors disabled:opacity-40"
              style={{
                background: "rgba(251,113,133,0.12)",
                border: "1px solid rgba(251,113,133,0.32)",
              }}
            >
              {limpando ? "limpando…" : "Limpar notas"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl py-3 text-sm font-black text-amber-950"
              style={{
                background: "linear-gradient(135deg,#fbbf24,#f59e0b)",
                boxShadow: "0 10px 26px -14px rgba(251,191,36,0.9)",
              }}
            >
              Concluir
            </button>
          </div>

          <p className="text-center text-[10px] leading-relaxed text-slate-500">
            Suas notas são sigilosas. Elas alimentam o equilíbrio dos times por atributo — ninguém
            vê a média individual de outro jogador.
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
};
