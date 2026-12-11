import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { detectarPlataforma } from "../lib/convites";
import { diagnosticoInstalacao, inscreverPwa, instalarApp, obterEstadoPwa } from "../lib/pwa";

interface Diagnostico {
  manifest: boolean;
  icones: boolean;
  serviceWorker: boolean;
  seguro: boolean;
}

function Sinal({ ok, rotulo }: { ok: boolean; rotulo: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
      style={{
        background: ok ? "rgba(52,211,153,0.14)" : "rgba(251,191,36,0.14)",
        color: ok ? "#34d399" : "#fbbf24",
        border: `1px solid ${ok ? "rgba(52,211,153,0.35)" : "rgba(251,191,36,0.35)"}`,
      }}
    >
      {ok ? "✓" : "!"} {rotulo}
    </span>
  );
}

export const InstallApp = () => {
  const estado = useSyncExternalStore(inscreverPwa, obterEstadoPwa, obterEstadoPwa);
  const [aberto, setAberto] = useState(false);
  const [diagnostico, setDiagnostico] = useState<Diagnostico | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [trabalhando, setTrabalhando] = useState(false);
  const plataforma = detectarPlataforma();

  const checar = useCallback(async () => {
    setTrabalhando(true);
    const resultado = await diagnosticoInstalacao();
    setDiagnostico(resultado);
    setTrabalhando(false);
  }, []);

  useEffect(() => {
    if (estado.instalado) return;
    void checar();
  }, [estado.instalado, checar]);

  async function instalar() {
    setMensagem("");
    const resultado = await instalarApp();
    if (resultado === "accepted") {
      setMensagem("App instalado ✓ Procure o ícone na tela inicial.");
      return;
    }
    if (resultado === "dismissed") {
      setMensagem("Instalação cancelada. Você pode tentar de novo quando quiser.");
      return;
    }
    setAberto(true);
    setMensagem("O Chrome ainda não liberou o botão automático. Use o passo a passo abaixo.");
  }

  if (estado.instalado) return null;

  return (
    <section
      className="mb-5 overflow-hidden rounded-2xl"
      style={{
        background: "linear-gradient(140deg,#0b1f3a 0%,#0f3d2e 100%)",
        border: "1px solid rgba(251,191,36,0.32)",
        boxShadow: "0 18px 40px -26px rgba(0,0,0,0.7)",
      }}
    >
      <div className="flex flex-wrap items-center gap-3 p-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg"
          style={{ background: "rgba(251,191,36,0.16)", border: "1px solid rgba(251,191,36,0.4)" }}
          aria-hidden="true"
        >
          📲
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-black uppercase tracking-widest text-amber-300">
            Instalar na tela inicial
          </h2>
          <p className="text-[11px] leading-snug text-slate-300">
            Abre em tela cheia, com ícone próprio, sem barra do navegador.
          </p>
        </div>
        {estado.podeInstalar ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void instalar()}
            className="shrink-0 rounded-xl px-4 py-2.5 text-sm font-black text-amber-950"
            style={{ background: "linear-gradient(135deg,#fbbf24,#f59e0b)" }}
          >
            Instalar app
          </motion.button>
        ) : (
          <button
            type="button"
            onClick={() => void instalar()}
            className="shrink-0 rounded-xl px-3 py-2 text-xs font-black text-amber-200"
            style={{
              background: "rgba(251,191,36,0.14)",
              border: "1px solid rgba(251,191,36,0.4)",
            }}
          >
            Tentar instalar
          </button>
        )}
        <button
          type="button"
          onClick={() => setAberto((valor) => !valor)}
          className="shrink-0 rounded-xl px-3 py-2 text-xs font-bold text-slate-200"
          style={{
            background: "rgba(255,255,255,0.07)",
            border: "1px solid rgba(255,255,255,0.14)",
          }}
        >
          {aberto ? "Ocultar" : "Como instalar"}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {aberto && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="space-y-3 border-t border-white/10 p-3">
              {mensagem && (
                <p className="rounded-lg bg-white/5 px-2.5 py-2 text-[11px] font-semibold text-amber-100">
                  {mensagem}
                </p>
              )}

              <ol className="space-y-1.5">
                {(plataforma === "ios"
                  ? [
                      "Abra este endereço no Safari (não no navegador do WhatsApp).",
                      "Toque em Compartilhar (quadrado com seta para cima).",
                      'Escolha "Adicionar à Tela de Início" e confirme em Adicionar.',
                    ]
                  : [
                      "Abra este endereço no Chrome, fora do WhatsApp.",
                      "Toque no menu ⋮ no canto superior direito.",
                      'Escolha "Instalar aplicativo" (ou "Adicionar à tela inicial").',
                      "Confirme. O ícone aparece na tela inicial e na gaveta de apps.",
                    ]
                ).map((passo, indice) => (
                  <li key={`passo-${indice + 1}`} className="flex items-start gap-2">
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-amber-950"
                      style={{ background: "#fbbf24" }}
                    >
                      {indice + 1}
                    </span>
                    <span className="text-[12px] leading-relaxed text-slate-200">{passo}</span>
                  </li>
                ))}
              </ol>

              <div className="flex flex-wrap items-center gap-1.5">
                {diagnostico ? (
                  <>
                    <Sinal ok={diagnostico.seguro} rotulo="HTTPS" />
                    <Sinal ok={diagnostico.manifest} rotulo="Manifest" />
                    <Sinal ok={diagnostico.icones} rotulo="Ícones 192/512" />
                    <Sinal ok={diagnostico.serviceWorker} rotulo="Service worker" />
                  </>
                ) : (
                  <span className="text-[11px] text-slate-400">verificando requisitos…</span>
                )}
                <button
                  type="button"
                  disabled={trabalhando}
                  onClick={() => void checar()}
                  className="rounded-lg bg-white/7 px-2 py-1 text-[10px] font-bold text-slate-200 disabled:opacity-50"
                  style={{ border: "1px solid rgba(255,255,255,0.14)" }}
                >
                  {trabalhando ? "checando…" : "⟳ Verificar"}
                </button>
              </div>

              <p className="text-[10px] leading-relaxed text-slate-400">
                Se o Chrome só oferecer “Adicionar à tela inicial” como atalho simples, feche todas
                as abas do site, limpe o cache do Chrome e abra de novo. O botão de instalar aparece
                quando os quatro sinais acima estão verdes.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
