import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { usePeladaLive } from "../hooks/usePeladaLive";
import {
  contagem,
  formatarData,
  formatarHora,
  type JogadorRegistro,
  limiteDe,
  resumoFinanceiro,
} from "../lib/pelada";
import { AdminConfirmar } from "./AdminConfirmar";
import { ListaOficial } from "./ListaOficial";
import { PeladaListas } from "./PeladaListas";
import { TimesSorteados } from "./TimesSorteados";

interface PeladaDetailsModalProps {
  peladaId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

interface Aviso {
  texto: string;
  tipo: "sucesso" | "erro" | "aviso";
}

const estiloAviso: Record<Aviso["tipo"], string> = {
  sucesso: "border-emerald-300 bg-emerald-50 text-emerald-800",
  erro: "border-rose-300 bg-rose-50 text-rose-800",
  aviso: "border-amber-300 bg-amber-50 text-amber-800",
};

export const PeladaDetailsModal = ({
  peladaId,
  isOpen,
  onClose,
  onChanged,
}: PeladaDetailsModalProps) => {
  const live = usePeladaLive(peladaId, isOpen);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState<"pelada" | "serie" | null>(null);
  const [registroAberto, setRegistroAberto] = useState(true);

  useEffect(() => {
    if (!aviso) return;
    const timer = window.setTimeout(() => setAviso(null), 4200);
    return () => window.clearTimeout(timer);
  }, [aviso]);

  useEffect(() => {
    if (!isOpen) {
      setAviso(null);
      setConfirmandoExclusao(null);
      setRegistroAberto(true);
    }
  }, [isOpen]);

  const pelada = live.pelada;
  const financeiro = resumoFinanceiro(
    live.jogadores,
    live.configuracoes,
    pelada?.valor_por_jogador ?? 0,
  );

  async function executar(
    acao: () => Promise<{ ok: boolean; mensagem: string; tipo: Aviso["tipo"] }>,
  ) {
    const resultado = await acao();
    setAviso({ texto: resultado.mensagem, tipo: resultado.tipo });
    if (resultado.ok) onChanged?.();
  }

  async function excluir() {
    const resultado =
      confirmandoExclusao === "serie" ? await live.excluirSerie() : await live.excluirPelada();
    setAviso({ texto: resultado.mensagem, tipo: resultado.tipo });
    setConfirmandoExclusao(null);
    if (resultado.ok) {
      onChanged?.();
      window.setTimeout(onClose, 900);
    }
  }

  const restante = pelada ? limiteDe(pelada.data_hora).getTime() - live.agora : 0;
  const meuStatus = live.meuRegistro?.status_confirmacao ?? null;
  const edicaoLiberada = !live.congelada && !live.travada && Boolean(live.eu);
  const ehAdmin = Boolean(live.eu?.ehAdmin);

  return (
    <AnimatePresence>
      {isOpen && peladaId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <style>{`
            .pelada-scroll{scrollbar-width:thin;scrollbar-color:#0ea5e9 #e2e8f0}
            .pelada-scroll::-webkit-scrollbar{width:8px}
            .pelada-scroll::-webkit-scrollbar-track{background:#e2e8f0;border-radius:999px}
            .pelada-scroll::-webkit-scrollbar-thumb{background:linear-gradient(#0ea5e9,#1e3a8a);border-radius:999px}
            .pelada-scroll::-webkit-scrollbar-thumb:hover{background:#0284c7}
          `}</style>

          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.98 }}
            transition={{ type: "spring", damping: 26, stiffness: 300 }}
            onClick={(evento) => evento.stopPropagation()}
            className="pelada-scroll max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
          >
            <header className="sticky top-0 z-10 border-b border-slate-200 bg-gradient-to-r from-blue-900 via-blue-800 to-sky-700 px-5 py-4 text-white">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-extrabold capitalize">
                    {pelada?.titulo ?? "Pelada"}
                  </h2>
                  <p className="truncate text-xs text-sky-100">
                    {pelada ? `${formatarData(pelada.data_hora)} · ${pelada.local}` : "carregando…"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar"
                  className="rounded-full bg-white/15 px-2 text-xl leading-none transition-colors hover:bg-white/30"
                >
                  ×
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2 py-1 text-[11px] font-bold ${
                    live.decidida
                      ? "bg-amber-400 text-amber-950"
                      : "bg-emerald-400 text-emerald-950"
                  }`}
                >
                  {live.congelada
                    ? "🔒 prazo encerrado"
                    : live.travada
                      ? "🔒 lista completa"
                      : `⏰ até ${pelada ? formatarHora(limiteDe(pelada.data_hora).toISOString()) : "--:--"} · ${contagem(restante)}`}
                </span>

                {live.sorteio && (
                  <span className="rounded-full bg-white/15 px-2 py-1 text-[11px] font-bold">
                    🎲 times definidos
                  </span>
                )}

                <span className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-[11px] font-semibold">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${live.tempoReal ? "animate-pulse bg-emerald-300" : "bg-amber-300"}`}
                  />
                  {live.tempoReal ? "tempo real" : "sincronizando"}
                </span>

                <button
                  type="button"
                  onClick={() => void live.recarregar()}
                  className="rounded-full bg-white/15 px-2 py-1 text-[11px] font-semibold transition-colors hover:bg-white/30"
                >
                  ⟳ atualizar
                </button>
              </div>
            </header>

            <div className="space-y-5 p-5">
              <AnimatePresence>
                {aviso && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: "auto" }}
                    exit={{ opacity: 0, y: -8, height: 0 }}
                    className={`rounded-xl border px-3 py-2 text-center text-sm font-semibold ${estiloAviso[aviso.tipo]}`}
                  >
                    {aviso.texto}
                  </motion.div>
                )}
              </AnimatePresence>

              {live.erro && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-center text-sm font-semibold text-rose-700">
                  {live.erro}
                </div>
              )}

              {live.carregando && !pelada ? (
                <div className="space-y-3">
                  {[0, 1, 2, 3].map((item) => (
                    <div
                      key={`sk-${item}`}
                      className="h-14 animate-pulse rounded-xl bg-slate-100"
                    />
                  ))}
                </div>
              ) : (
                <>
                  {(pelada?.valor_por_jogador ?? 0) > 0 && (
                    <section className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                      <h3 className="mb-2 text-[11px] font-black uppercase tracking-widest text-slate-500">
                        Resumo financeiro
                      </h3>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-white p-2 shadow-sm">
                          <p className="text-[10px] text-slate-500">Esperado</p>
                          <p className="text-sm font-bold text-blue-800">
                            R$ {financeiro.esperado.toFixed(2)}
                          </p>
                        </div>
                        <div className="rounded-lg bg-white p-2 shadow-sm">
                          <p className="text-[10px] text-slate-500">Arrecadado</p>
                          <p className="text-sm font-bold text-emerald-600">
                            R$ {financeiro.arrecadado.toFixed(2)}
                          </p>
                        </div>
                        <div className="rounded-lg bg-white p-2 shadow-sm">
                          <p className="text-[10px] text-slate-500">Falta</p>
                          <p className="text-sm font-bold text-rose-600">
                            R$ {financeiro.falta.toFixed(2)}
                          </p>
                        </div>
                      </div>
                    </section>
                  )}

                  {live.decidida && live.listasOficiais && pelada ? (
                    <ListaOficial
                      listas={live.listasOficiais}
                      vagasGoleiros={live.snapshot?.vagas_goleiros ?? pelada.vagas_goleiros}
                      vagasLinha={live.snapshot?.vagas_linha ?? pelada.vagas_linha}
                      congeladaEm={pelada.lista_congelada_em}
                      persisted={Boolean(live.snapshot)}
                      motivo={live.congelada ? "prazo" : "completa"}
                    />
                  ) : (
                    pelada && (
                      <PeladaListas
                        listas={live.listas}
                        vagasGoleiros={pelada.vagas_goleiros}
                        vagasLinha={pelada.vagas_linha}
                        meuUsuarioId={live.eu?.id ?? null}
                      />
                    )
                  )}

                  {live.sorteio && <TimesSorteados sorteio={live.sorteio} />}

                  {ehAdmin && pelada && (
                    <section className="overflow-hidden rounded-2xl border-2 border-blue-200 bg-blue-50">
                      <button
                        type="button"
                        onClick={() => setRegistroAberto((valor) => !valor)}
                        className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
                      >
                        <span aria-hidden="true">👥</span>
                        <span className="flex-1 text-sm font-black text-blue-900">
                          Admin · confirmar presença dos membros
                        </span>
                        <motion.span
                          animate={{ rotate: registroAberto ? 180 : 0 }}
                          className="text-blue-500"
                          aria-hidden="true"
                        >
                          ▾
                        </motion.span>
                      </button>
                      {registroAberto && (
                        <div className="border-t border-blue-200 bg-white">
                          <AdminConfirmar
                            peladaId={pelada.id}
                            grupoId={pelada.grupo_id}
                            bloqueado={live.decidida}
                            onChanged={() => void live.recarregar()}
                          />
                        </div>
                      )}
                    </section>
                  )}

                  <section className="space-y-2">
                    {edicaoLiberada && meuStatus !== "presenca" && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        disabled={live.salvando}
                        onClick={() => void executar(live.confirmarPresenca)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-blue-950 shadow-md transition-colors hover:bg-amber-300 disabled:opacity-60"
                      >
                        {live.salvando ? "salvando…" : "Confirmar presença"}
                      </motion.button>
                    )}

                    {edicaoLiberada && meuStatus === "presenca" && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        disabled={live.salvando}
                        onClick={() => void executar(live.cancelarPresenca)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 py-3 text-sm font-extrabold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
                      >
                        {live.salvando ? "salvando…" : "Cancelar presença"}
                      </motion.button>
                    )}

                    {edicaoLiberada && live.eu?.ehMensalista && meuStatus !== "ausencia" && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        disabled={live.salvando}
                        onClick={() => void executar(live.confirmarAusencia)}
                        className="w-full rounded-xl bg-slate-100 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-60"
                      >
                        Confirmar ausência (mensalista)
                      </motion.button>
                    )}

                    {meuStatus === "ausencia" && edicaoLiberada && (
                      <p className="text-center text-xs italic text-slate-500">
                        Você registrou ausência nesta partida.
                      </p>
                    )}

                    {live.travada && !live.congelada && (
                      <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                        Lista de linha completa ({live.linhaConfirmada}/{pelada?.vagas_linha ?? 0}).
                        Edição bloqueada e times sorteados. Só joga quem está escalado.
                      </p>
                    )}

                    {live.congelada && (
                      <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">
                        O prazo de confirmação encerrou. Só joga quem está na lista oficial — sem
                        banco nem revezamento.
                      </p>
                    )}

                    {ehAdmin && !live.congelada && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        disabled={live.salvandoSorteio}
                        onClick={() => void executar(live.sortearNovamente)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-800 py-3 text-sm font-extrabold text-white shadow-md transition-colors hover:bg-blue-700 disabled:opacity-60"
                      >
                        {live.salvandoSorteio ? (
                          <motion.span
                            animate={{ rotate: 360 }}
                            transition={{
                              repeat: Number.POSITIVE_INFINITY,
                              duration: 1,
                              ease: "linear",
                            }}
                            className="h-4 w-4 rounded-full border-2 border-white border-t-transparent"
                          />
                        ) : live.sorteio ? (
                          "🎲 Sortear novamente"
                        ) : (
                          `🎲 Sortear ${pelada?.quantidade_times ?? 2} times agora`
                        )}
                      </motion.button>
                    )}

                    {ehAdmin && live.travada && !live.congelada && (
                      <button
                        type="button"
                        disabled={live.salvandoSorteio}
                        onClick={() => void executar(live.reabrirLista)}
                        className="w-full rounded-xl border border-slate-300 bg-white py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
                      >
                        🔓 Reabrir lista e apagar sorteio
                      </button>
                    )}
                  </section>

                  {ehAdmin && (
                    <section className="space-y-2 border-t border-slate-200 pt-4">
                      {confirmandoExclusao ? (
                        <div className="rounded-xl border border-rose-300 bg-rose-50 p-3">
                          <p className="mb-2 text-xs font-bold text-rose-800">
                            {confirmandoExclusao === "serie"
                              ? "Excluir TODAS as partidas desta série? Não é possível desfazer."
                              : "Excluir esta partida? Não é possível desfazer."}
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void excluir()}
                              className="flex-1 rounded-lg bg-rose-600 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-700"
                            >
                              Sim, excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmandoExclusao(null)}
                              className="flex-1 rounded-lg bg-white py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-100"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmandoExclusao("pelada")}
                            className="w-full rounded-xl border border-rose-200 bg-rose-50 py-2 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100"
                          >
                            🗑️ Excluir esta pelada
                          </button>
                          {pelada?.grupo_recurrencia_id && (
                            <button
                              type="button"
                              onClick={() => setConfirmandoExclusao("serie")}
                              className="w-full rounded-xl bg-rose-600 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-700"
                            >
                              🗑️ Excluir série completa
                            </button>
                          )}
                        </>
                      )}
                    </section>
                  )}

                  {ehAdmin && financeiro.presentes.length > 0 && (
                    <section className="space-y-1.5 border-t border-slate-200 pt-4">
                      <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                        Pagamentos
                      </h3>
                      {financeiro.presentes.map((jogador: JogadorRegistro) => (
                        <button
                          key={`pg-${jogador.id}`}
                          type="button"
                          onClick={() => void executar(() => live.alternarPagamento(jogador))}
                          className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                            jogador.pagou
                              ? "border-emerald-300 bg-emerald-50"
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <span className="flex-1 truncate text-sm capitalize text-slate-700">
                            {jogador.nome}
                          </span>
                          <span
                            className={`text-[11px] font-bold ${jogador.pagou ? "text-emerald-600" : "text-slate-400"}`}
                          >
                            {jogador.pagou ? "pago ✓" : "marcar pago"}
                          </span>
                        </button>
                      ))}
                    </section>
                  )}

                  {live.sincronizadoEm && (
                    <p className="text-center font-mono text-[10px] text-slate-400">
                      sincronizado {new Date(live.sincronizadoEm).toLocaleTimeString("pt-BR")}
                    </p>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
