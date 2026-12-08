import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AJUDA_CATEGORIA,
  appInstalado,
  type Categoria,
  detectarPlataforma,
  formatarData,
  type InfoConvite,
  linkNavegadorExterno,
  type NavegadorInterno,
  navegadorInterno,
  nomeNavegadorInterno,
  origemApp,
  POSICOES,
  ROTULO_CATEGORIA,
} from "../lib/convites";
import { supabase } from "../lib/supabase";

interface ConvitePageProps {
  token: string;
}

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Etapa = "carregando" | "invalido" | "formulario" | "enviado";

const CSS = `
.cnv-scroll{scrollbar-width:thin;scrollbar-color:#f59e0b rgba(255,255,255,.06)}
.cnv-scroll::-webkit-scrollbar{width:9px}
.cnv-scroll::-webkit-scrollbar-track{background:rgba(255,255,255,.06);border-radius:99px}
.cnv-scroll::-webkit-scrollbar-thumb{background:linear-gradient(#fbbf24,#b45309);border-radius:99px;border:2px solid transparent;background-clip:padding-box}
.cnv-scroll::-webkit-scrollbar-thumb:hover{background:linear-gradient(#fcd34d,#d97706);background-clip:padding-box}
.cnv-input{width:100%;border-radius:12px;padding:11px 12px;font-size:14px;color:#f1f5f9;background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.12);outline:none;transition:border-color .15s,box-shadow .15s}
.cnv-input::placeholder{color:#64748b}
.cnv-input:focus{border-color:rgba(251,191,36,.6);box-shadow:0 0 0 3px rgba(251,191,36,.14)}
`;

const MOTIVO: Record<string, { titulo: string; detalhe: string }> = {
  inexistente: {
    titulo: "Convite não encontrado",
    detalhe: "O link pode ter sido digitado errado. Peça um novo ao administrador.",
  },
  revogado: {
    titulo: "Convite desativado",
    detalhe: "O administrador pausou este link. Peça um novo.",
  },
  expirado: {
    titulo: "Convite expirado",
    detalhe: "O prazo deste link terminou. Peça um novo ao administrador.",
  },
  esgotado: {
    titulo: "Convite esgotado",
    detalhe: "Este link já atingiu o número máximo de usos.",
  },
};

function erroCadastro(mensagem: string): string {
  const msg = mensagem.toLowerCase();
  if (/already registered|user already|been registered/.test(msg))
    return "Este e-mail já tem conta. Entre no app com ele ou peça ajuda ao administrador.";
  if (/password.*(short|weak|least|character)|weak password/.test(msg))
    return "A senha é fraca. Use pelo menos 6 caracteres, misturando letras e números.";
  if (/rate limit|too many|for security|over email send rate|try again/.test(msg))
    return "Muitos cadastros em pouco tempo. Aguarde alguns minutos e tente de novo.";
  if (/signup.*not allowed|signups not allowed|disabled|not enabled/.test(msg))
    return "O cadastro está bloqueado no momento. Avise o administrador.";
  if (/invalid email|email.*(invalid|not valid)|unable to validate email/.test(msg))
    return "E-mail inválido. Confira se digitou corretamente, sem espaços.";
  if (/email not confirmed/.test(msg))
    return "Confirme seu e-mail antes de entrar. Veja sua caixa de entrada e o spam.";
  return `Não foi possível criar a conta: ${mensagem}`;
}

function Passo({ numero, texto }: { numero: string; texto: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <span
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-amber-950"
        style={{ background: "#fbbf24" }}
      >
        {numero}
      </span>
      <span className="text-[12px] leading-relaxed text-slate-200">{texto}</span>
    </li>
  );
}

export const ConvitePage = ({ token }: ConvitePageProps) => {
  const [info, setInfo] = useState<InfoConvite | null>(null);
  const [etapa, setEtapa] = useState<Etapa>("carregando");
  const [apelido, setApelido] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [posicao, setPosicao] = useState<string>("Curinga");
  const [categoria, setCategoria] = useState<Categoria>("comum");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [prompt, setPrompt] = useState<EventoInstalar | null>(null);
  const [instalado, setInstalado] = useState(() => appInstalado());

  const plataforma = useMemo(() => detectarPlataforma(), []);
  const interno: NavegadorInterno = useMemo(() => navegadorInterno(), []);
  const urlAtual = useMemo(() => `${origemApp()}/convite/${token}`, [token]);

  useEffect(() => {
    let vivo = true;
    const buscar = async () => {
      const { data, error } = await supabase.rpc("info_convite", { p_token: token });
      if (!vivo) return;
      if (error || !data) {
        setInfo({ valido: false, motivo: "inexistente" });
        setEtapa("invalido");
        return;
      }
      const resultado = data as InfoConvite;
      setInfo(resultado);
      if (resultado.valido) {
        setCategoria(resultado.categoria_padrao ?? "comum");
        setEtapa("formulario");
      } else {
        setEtapa("invalido");
      }
    };
    void buscar();
    return () => {
      vivo = false;
    };
  }, [token]);

  useEffect(() => {
    const aoPrompt = (evento: Event) => {
      evento.preventDefault();
      setPrompt(evento as EventoInstalar);
    };
    const aoInstalar = () => {
      setInstalado(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", aoPrompt);
    window.addEventListener("appinstalled", aoInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", aoPrompt);
      window.removeEventListener("appinstalled", aoInstalar);
    };
  }, []);

  const copiarLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(urlAtual);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2200);
    } catch {
      setErro("Não consegui copiar. Segure o endereço na barra do navegador e copie.");
    }
  }, [urlAtual]);

  async function instalar() {
    if (!prompt) return;
    await prompt.prompt();
    const escolha = await prompt.userChoice;
    if (escolha.outcome === "accepted") setInstalado(true);
    setPrompt(null);
  }

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErro("");

    const apelidoLimpo = apelido.trim();
    const emailLimpo = email.trim().toLowerCase();

    if (apelidoLimpo.length < 2) {
      setErro("Escolha um apelido com pelo menos 2 letras.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(emailLimpo)) {
      setErro("Digite um e-mail válido, sem espaços.");
      return;
    }
    if (senha.length < 6) {
      setErro("A senha precisa de pelo menos 6 caracteres.");
      return;
    }

    setEnviando(true);
    const { data, error } = await supabase.auth.signUp({
      email: emailLimpo,
      password: senha,
      options: { data: { nickname: apelidoLimpo, position: posicao } },
    });

    if (error) {
      setEnviando(false);
      setErro(erroCadastro(error.message));
      return;
    }

    const usuario = data.user;
    if (!usuario) {
      setEnviando(false);
      setErro("Não foi possível criar a conta. Tente outro e-mail.");
      return;
    }
    if (Array.isArray(usuario.identities) && usuario.identities.length === 0) {
      setEnviando(false);
      setErro("Este e-mail já tem conta. Entre no app com ele ou fale com o administrador.");
      return;
    }

    const { error: erroPedido } = await supabase.rpc("solicitar_entrada", {
      p_token: token,
      p_usuario_id: usuario.id,
      p_apelido: apelidoLimpo,
      p_posicao: posicao,
      p_categoria: categoria,
    });

    await supabase.auth.signOut();
    setEnviando(false);

    if (erroPedido) {
      setErro(
        `Conta criada, mas o pedido falhou (${erroPedido.message}). Avise o administrador e tente de novo.`,
      );
      return;
    }
    setEtapa("enviado");
  }

  const motivo = info?.motivo ? MOTIVO[info.motivo] : MOTIVO.inexistente;

  return (
    <main
      className="cnv-scroll min-h-screen overflow-y-auto"
      style={{
        background: "radial-gradient(120% 80% at 50% -10%, #1c2b1f 0%, #0b1210 46%, #070d14 100%)",
      }}
    >
      <style>{CSS}</style>
      <div
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(255,255,255,0.026) 0 34px, rgba(255,255,255,0) 34px 68px)",
        }}
        className="mx-auto max-w-md px-5 pb-16 pt-8"
      >
        <header className="mb-5 flex flex-col items-center text-center">
          <motion.img
            initial={{ opacity: 0, scale: 0.85, rotate: -6 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ type: "spring", damping: 18, stiffness: 220 }}
            src="/brasao.png"
            alt="Brasão da pelada"
            className="h-20 w-20 drop-shadow-2xl"
          />
          <p className="mt-3 text-[10px] font-black uppercase tracking-[0.32em] text-amber-400">
            Convocação oficial
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-white">Pelada Bem Bolada</h1>
          <p className="text-xs font-semibold text-emerald-300">Confirma, divide e joga!</p>
        </header>

        <AnimatePresence mode="wait">
          {etapa === "carregando" && (
            <motion.div
              key="carregando"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-3"
            >
              {["a", "b", "c"].map((chave) => (
                <div
                  key={`sk-${chave}`}
                  className="h-20 animate-pulse rounded-2xl"
                  style={{ background: "rgba(255,255,255,0.05)" }}
                />
              ))}
            </motion.div>
          )}

          {etapa === "invalido" && (
            <motion.section
              key="invalido"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl p-5 text-center"
              style={{
                background: "rgba(251,113,133,0.09)",
                border: "1px solid rgba(251,113,133,0.32)",
              }}
            >
              <span className="text-3xl" aria-hidden="true">
                🚫
              </span>
              <h2 className="mt-2 text-lg font-black text-rose-200">{motivo.titulo}</h2>
              <p className="mt-1 text-sm leading-relaxed text-rose-100/80">{motivo.detalhe}</p>
              <a
                href={origemApp()}
                className="mt-4 inline-block rounded-xl px-4 py-2.5 text-sm font-black text-slate-100"
                style={{
                  background: "rgba(255,255,255,0.07)",
                  border: "1px solid rgba(255,255,255,0.16)",
                }}
              >
                Ir para o app
              </a>
            </motion.section>
          )}

          {etapa === "enviado" && (
            <motion.section
              key="enviado"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              <div
                className="rounded-2xl p-5 text-center"
                style={{
                  background: "rgba(52,211,153,0.10)",
                  border: "1px solid rgba(52,211,153,0.34)",
                }}
              >
                <motion.span
                  initial={{ scale: 0.4 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", damping: 12, stiffness: 260 }}
                  className="block text-4xl"
                  aria-hidden="true"
                >
                  ✅
                </motion.span>
                <h2 className="mt-2 text-lg font-black text-emerald-200">Pedido enviado!</h2>
                <p className="mt-1 text-sm leading-relaxed text-emerald-100/85">
                  O administrador vai aprovar seu cadastro. Depois disso, entre no app com{" "}
                  <strong>{email.trim().toLowerCase()}</strong> e a senha que você criou.
                </p>
                <p className="mt-2 text-[11px] text-emerald-200/70">
                  Se chegou um e-mail de confirmação, abra e clique no link antes de entrar. Confira
                  também a caixa de spam.
                </p>
              </div>

              <div
                className="rounded-2xl p-4"
                style={{
                  background: "rgba(255,255,255,0.045)",
                  border: "1px solid rgba(251,191,36,0.26)",
                }}
              >
                <h3 className="mb-2 text-[10px] font-black uppercase tracking-widest text-amber-300">
                  Instale na tela inicial
                </h3>
                {instalado ? (
                  <p className="text-sm font-bold text-emerald-300">App já instalado ✓</p>
                ) : prompt ? (
                  <button
                    type="button"
                    onClick={() => void instalar()}
                    className="w-full rounded-xl py-3 text-sm font-black text-amber-950"
                    style={{ background: "linear-gradient(135deg,#fbbf24,#f59e0b)" }}
                  >
                    📲 Instalar agora
                  </button>
                ) : plataforma === "ios" ? (
                  <ol className="space-y-2">
                    <Passo
                      numero="1"
                      texto="Toque no botão Compartilhar do Safari (quadrado com seta para cima)."
                    />
                    <Passo numero="2" texto='Role e escolha "Adicionar à Tela de Início".' />
                    <Passo
                      numero="3"
                      texto='Toque em "Adicionar". O brasão aparece na tela inicial.'
                    />
                  </ol>
                ) : (
                  <ol className="space-y-2">
                    <Passo numero="1" texto="Abra o menu ⋮ do Chrome, no canto superior direito." />
                    <Passo
                      numero="2"
                      texto='Escolha "Instalar app" ou "Adicionar à tela inicial".'
                    />
                    <Passo numero="3" texto="Confirme. O brasão aparece junto dos seus apps." />
                  </ol>
                )}
              </div>

              <a
                href={origemApp()}
                className="block rounded-xl py-3 text-center text-sm font-black text-slate-100"
                style={{
                  background: "rgba(255,255,255,0.07)",
                  border: "1px solid rgba(255,255,255,0.16)",
                }}
              >
                Abrir o app no navegador
              </a>
            </motion.section>
          )}

          {etapa === "formulario" && info && (
            <motion.div
              key="formulario"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {interno && (
                <div
                  className="rounded-2xl p-4"
                  style={{
                    background: "rgba(251,191,36,0.12)",
                    border: "2px solid rgba(251,191,36,0.45)",
                    boxShadow: "0 0 0 4px rgba(251,191,36,0.10)",
                  }}
                >
                  <h2 className="flex items-start gap-2 text-sm font-black leading-snug text-amber-200">
                    <span aria-hidden="true">⚠️</span>
                    <span>
                      Você abriu dentro do {nomeNavegadorInterno(interno)}. Aqui o app não instala.
                    </span>
                  </h2>
                  <p className="mt-1.5 pl-6 text-[12px] leading-relaxed text-amber-100/85">
                    {plataforma === "ios"
                      ? "Toque em ⋯ e escolha abrir no Safari. Ou copie o link e cole no Safari."
                      : "Abra no Chrome para conseguir instalar. O botão abaixo faz isso."}
                  </p>
                  <div className="mt-3 flex gap-2">
                    {plataforma === "android" && (
                      <a
                        href={linkNavegadorExterno(urlAtual)}
                        className="flex-1 rounded-xl py-2.5 text-center text-xs font-black text-amber-950"
                        style={{ background: "#fbbf24" }}
                      >
                        ↗ Abrir no Chrome
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void copiarLink()}
                      className="flex-1 rounded-xl py-2.5 text-xs font-black text-amber-100"
                      style={{
                        background: "rgba(0,0,0,0.28)",
                        border: "1px solid rgba(251,191,36,0.4)",
                      }}
                    >
                      {copiado ? "Link copiado ✓" : "📋 Copiar link"}
                    </button>
                  </div>
                </div>
              )}

              <section
                className="relative overflow-hidden rounded-2xl"
                style={{
                  background: "linear-gradient(150deg,#12241c,#0e1c26)",
                  border: "1px solid rgba(52,211,153,0.24)",
                }}
              >
                <div
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ background: "linear-gradient(90deg,#fbbf24,#34d399,#38bdf8)" }}
                />
                <div className="p-4 pt-5">
                  <p className="text-[10px] font-black uppercase tracking-[0.28em] text-emerald-400">
                    {info.rotulo || "Convite"}
                  </p>
                  <h2 className="mt-1 text-xl font-extrabold text-white">{info.grupo}</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {info.membros ?? 0} membros confirmados no grupo
                  </p>

                  {info.proxima && (
                    <div
                      className="mt-3 rounded-xl p-3"
                      style={{
                        background: "rgba(0,0,0,0.3)",
                        border: "1px solid rgba(255,255,255,0.08)",
                      }}
                    >
                      <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                        Próxima partida
                      </p>
                      <p className="mt-1 text-sm font-bold capitalize text-slate-100">
                        {info.proxima.titulo}
                      </p>
                      <p className="text-[12px] capitalize text-slate-300">
                        🗓️ {formatarData(info.proxima.data_hora)}
                      </p>
                      <p className="text-[12px] text-slate-300">📍 {info.proxima.local}</p>
                      <p className="mt-1 text-[11px] font-semibold text-emerald-300">
                        {info.proxima.vagas_goleiros} goleiros + {info.proxima.vagas_linha} de linha
                      </p>
                    </div>
                  )}

                  <ul className="mt-3 space-y-1.5">
                    {[
                      "Confirma presença e ausência em dois toques",
                      "Lista de quem joga atualizada em tempo real",
                      "Times sorteados e equilibrados por nível",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2 text-[12px] text-slate-200">
                        <span className="mt-0.5 text-emerald-400" aria-hidden="true">
                          ▸
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              <form
                onSubmit={enviar}
                className="space-y-3 rounded-2xl p-4"
                style={{
                  background: "rgba(255,255,255,0.045)",
                  border: "1px solid rgba(255,255,255,0.10)",
                }}
              >
                <h3 className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                  Seu cadastro
                </h3>

                <div>
                  <label
                    htmlFor="cnv-apelido"
                    className="mb-1 block text-[11px] font-bold text-slate-300"
                  >
                    Como a galera te chama
                  </label>
                  <input
                    id="cnv-apelido"
                    className="cnv-input"
                    value={apelido}
                    maxLength={40}
                    required
                    placeholder="Ex: Zé da Zaga"
                    onChange={(evento) => setApelido(evento.target.value)}
                  />
                </div>

                <div>
                  <label
                    htmlFor="cnv-email"
                    className="mb-1 block text-[11px] font-bold text-slate-300"
                  >
                    E-mail
                  </label>
                  <input
                    id="cnv-email"
                    type="email"
                    className="cnv-input"
                    value={email}
                    required
                    autoComplete="email"
                    placeholder="seu@email.com"
                    onChange={(evento) => setEmail(evento.target.value)}
                  />
                </div>

                <div>
                  <label
                    htmlFor="cnv-senha"
                    className="mb-1 block text-[11px] font-bold text-slate-300"
                  >
                    Senha (mínimo 6)
                  </label>
                  <input
                    id="cnv-senha"
                    type="password"
                    className="cnv-input"
                    value={senha}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="••••••"
                    onChange={(evento) => setSenha(evento.target.value)}
                  />
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] font-bold text-slate-300">
                    Sua posição
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {POSICOES.map((opcao) => {
                      const marcada = posicao === opcao;
                      return (
                        <button
                          key={opcao}
                          type="button"
                          onClick={() => setPosicao(opcao)}
                          className="rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors"
                          style={{
                            background: marcada ? "rgba(56,189,248,0.18)" : "rgba(0,0,0,0.3)",
                            color: marcada ? "#7dd3fc" : "#cbd5e1",
                            border: `1px solid ${marcada ? "rgba(56,189,248,0.5)" : "rgba(255,255,255,0.1)"}`,
                          }}
                        >
                          {opcao}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] font-bold text-slate-300">
                    Como você quer entrar
                  </span>
                  <div className="space-y-1.5">
                    {(["mensalista", "premium", "comum"] as Categoria[]).map((opcao) => {
                      const marcada = categoria === opcao;
                      return (
                        <button
                          key={opcao}
                          type="button"
                          onClick={() => setCategoria(opcao)}
                          className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors"
                          style={{
                            background: marcada ? "rgba(251,191,36,0.12)" : "rgba(0,0,0,0.28)",
                            border: `1px solid ${marcada ? "rgba(251,191,36,0.45)" : "rgba(255,255,255,0.09)"}`,
                          }}
                        >
                          <span
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full"
                            style={{
                              background: marcada ? "#fbbf24" : "transparent",
                              border: `2px solid ${marcada ? "#fbbf24" : "rgba(255,255,255,0.28)"}`,
                            }}
                          />
                          <span className="min-w-0">
                            <span className="block text-[13px] font-bold text-slate-100">
                              {ROTULO_CATEGORIA[opcao]}
                            </span>
                            <span className="block text-[11px] text-slate-400">
                              {AJUDA_CATEGORIA[opcao]}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-500">
                    O administrador confirma a categoria ao aprovar.
                  </p>
                </div>

                {erro && (
                  <p
                    className="rounded-xl px-3 py-2 text-center text-[12px] font-bold text-rose-200"
                    style={{
                      background: "rgba(251,113,133,0.12)",
                      border: "1px solid rgba(251,113,133,0.35)",
                    }}
                  >
                    {erro}
                  </p>
                )}

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.98 }}
                  disabled={enviando}
                  className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black text-amber-950 disabled:opacity-60"
                  style={{
                    background: "linear-gradient(135deg,#fbbf24,#f59e0b)",
                    boxShadow: "0 10px 28px -14px rgba(251,191,36,0.9)",
                  }}
                >
                  {enviando ? (
                    <>
                      <motion.span
                        animate={{ rotate: 360 }}
                        transition={{
                          repeat: Number.POSITIVE_INFINITY,
                          duration: 1,
                          ease: "linear",
                        }}
                        className="h-4 w-4 rounded-full border-2 border-amber-950 border-t-transparent"
                      />
                      Enviando…
                    </>
                  ) : (
                    "⚽ Entrar na pelada"
                  )}
                </motion.button>

                <p className="text-center text-[10px] leading-relaxed text-slate-500">
                  Seu pedido fica pendente até o administrador aprovar. Só joga quem está na lista
                  oficial da partida — sem banco nem revezamento.
                </p>
              </form>

              {!instalado && (
                <div
                  className="rounded-2xl p-4"
                  style={{
                    background: "rgba(255,255,255,0.035)",
                    border: "1px solid rgba(52,211,153,0.22)",
                  }}
                >
                  <h3 className="mb-2 text-[10px] font-black uppercase tracking-widest text-emerald-300">
                    Já quer instalar?
                  </h3>
                  {prompt ? (
                    <button
                      type="button"
                      onClick={() => void instalar()}
                      className="w-full rounded-xl py-2.5 text-sm font-black text-emerald-950"
                      style={{ background: "linear-gradient(135deg,#34d399,#10b981)" }}
                    >
                      📲 Instalar o app
                    </button>
                  ) : (
                    <p className="text-[12px] leading-relaxed text-slate-300">
                      {plataforma === "ios"
                        ? "No Safari: Compartilhar → Adicionar à Tela de Início."
                        : plataforma === "android"
                          ? "No Chrome: menu ⋮ → Instalar app."
                          : "No Chrome ou Edge: ícone de instalar na barra de endereço."}
                    </p>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <footer className="mt-8 text-center text-[10px] text-slate-600">
          Pelada Bem Bolada · confirma, divide e joga
        </footer>
      </div>
    </main>
  );
};
