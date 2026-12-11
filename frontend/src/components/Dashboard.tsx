import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { dentroDoDiaDaPartida, inicioDoDia, passouDoLimite } from "../lib/pelada";
import { restaurarSnapshot } from "../lib/sorteio";
import { supabase } from "../lib/supabase";
import { AdminMembros } from "./AdminMembros";
import { AdminTab } from "./AdminTab";
import { AvisosTab } from "./AvisosTab";
import { CardsTab } from "./CardsTab";
import { ConvitesTab } from "./ConvitesTab";
import { CreatePeladaModal } from "./CreatePeladaModal";
import { GameCard } from "./GameCard";
import { InstallApp } from "./InstallApp";
import { PaymentTab } from "./PaymentTab";
import { PeladaDetailsModal } from "./PeladaDetailsModal";
import { ProfileModal } from "./ProfileModal";
import { TimesSorteados } from "./TimesSorteados";

interface JogadorResumo {
  usuario_id: string;
  confirmou: boolean | null;
  status_confirmacao: string | null;
}

interface PeladaResumo {
  id: string;
  titulo: string;
  local: string;
  data_hora: string;
  vagas_goleiros: number | null;
  vagas_linha: number | null;
  grupo_recurrencia_id: string | null;
  recorrencia: string | null;
  lista_travada: boolean | null;
  times_sorteados: unknown;
  times_sorteados_em: string | null;
  jogadores_peladas: JogadorResumo[] | null;
}

type Aba = "peladas" | "cards" | "membros" | "convites" | "avisos" | "admin" | "pagamento";

const COLUNAS =
  "id, titulo, local, data_hora, vagas_goleiros, vagas_linha, grupo_recurrencia_id, recorrencia, lista_travada, times_sorteados, times_sorteados_em, jogadores_peladas(usuario_id, confirmou, status_confirmacao)";

function rotuloRecorrencia(valor: string | null): string | undefined {
  if (valor === "semanal") return "Semanal";
  if (valor === "quinzenal") return "Quinzenal";
  if (valor === "mensal") return "Mensal";
  return undefined;
}

export const Dashboard = () => {
  const [peladas, setPeladas] = useState<PeladaResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [aba, setAba] = useState<Aba>("peladas");
  const [ehAdmin, setEhAdmin] = useState(false);
  const [apelido, setApelido] = useState("Jogador");
  const [criarAberto, setCriarAberto] = useState(false);
  const [perfilAberto, setPerfilAberto] = useState(false);
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  const carregar = useCallback(async () => {
    const { data: authData } = await supabase.auth.getUser();
    const user = authData.user;

    if (user) {
      const metadata = user.user_metadata as { nickname?: string } | null;
      setApelido(metadata?.nickname || user.email?.split("@")[0] || "Jogador");
    }

    const { data: grupo } = await supabase.from("grupos").select("id").limit(1).single();
    if (grupo && user) {
      const { data: membro } = await supabase
        .from("membros_grupo")
        .select("papel")
        .eq("grupo_id", (grupo as { id: string }).id)
        .eq("usuario_id", user.id)
        .single();
      const papel = (membro as { papel: string } | null)?.papel;
      setEhAdmin(papel === "admin" || papel === "co-admin");
    }

    const corte = inicioDoDia(new Date().toISOString()).toISOString();

    const { data } = await supabase
      .from("peladas")
      .select(COLUNAS)
      .gte("data_hora", corte)
      .order("data_hora", { ascending: true });

    const vistas = new Set<string>();
    const filtradas: PeladaResumo[] = [];
    for (const item of (data ?? []) as unknown as PeladaResumo[]) {
      if (item.grupo_recurrencia_id) {
        if (vistas.has(item.grupo_recurrencia_id)) continue;
        vistas.add(item.grupo_recurrencia_id);
      }
      filtradas.push(item);
    }

    setPeladas(filtradas);
    setCarregando(false);
  }, []);

  useEffect(() => {
    void carregar();

    let debounce: number | undefined;
    const disparar = () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => void carregar(), 250);
    };

    const canal = supabase
      .channel("dashboard-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "jogadores_peladas" },
        disparar,
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "peladas" }, disparar)
      .subscribe();

    const polling = window.setInterval(() => {
      if (document.visibilityState === "visible") void carregar();
    }, 20_000);

    const relogio = window.setInterval(() => setAgora(Date.now()), 30_000);

    const aoVoltar = () => {
      if (document.visibilityState === "visible") void carregar();
    };
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      window.clearTimeout(debounce);
      window.clearInterval(polling);
      window.clearInterval(relogio);
      document.removeEventListener("visibilitychange", aoVoltar);
      void supabase.removeChannel(canal);
    };
  }, [carregar]);

  const abas: { chave: Aba; rotulo: string; visivel: boolean }[] = [
    { chave: "peladas", rotulo: "Peladas", visivel: true },
    { chave: "cards", rotulo: "Cards", visivel: true },
    { chave: "membros", rotulo: "Membros", visivel: ehAdmin },
    { chave: "convites", rotulo: "Convites", visivel: ehAdmin },
    { chave: "avisos", rotulo: "Avisos", visivel: ehAdmin },
    { chave: "admin", rotulo: "Admin", visivel: ehAdmin },
    { chave: "pagamento", rotulo: "Pagar", visivel: !ehAdmin },
  ];

  const largo = aba === "avisos" || aba === "convites" || aba === "membros" || aba === "cards";

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={`mx-auto min-h-screen px-5 pb-24 pt-6 ${largo ? "max-w-6xl" : "max-w-md"}`}
    >
      <InstallApp />

      <header className="mb-6 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <img src="/brasao.png" alt="Brasão" className="h-12 w-12 shrink-0 drop-shadow-md" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold text-blue-900">Pelada Bem Bolada</h1>
            <p className="text-xs font-semibold text-amber-500">Confirma, divide e joga!</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <button
            type="button"
            onClick={() => setPerfilAberto(true)}
            className="max-w-[110px] truncate text-sm font-bold text-blue-800 transition-colors hover:text-blue-600"
          >
            👤 {apelido}
          </button>
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="text-xs text-slate-500 transition-colors hover:text-rose-600"
          >
            Sair
          </button>
        </div>
      </header>

      <nav className="mb-6 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {abas
          .filter((item) => item.visivel)
          .map((item) => (
            <button
              key={item.chave}
              type="button"
              onClick={() => setAba(item.chave)}
              className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold transition-all ${
                aba === item.chave ? "bg-white text-blue-900 shadow-sm" : "text-slate-500"
              }`}
            >
              {item.rotulo}
            </button>
          ))}
      </nav>

      {aba === "peladas" && (
        <section className="space-y-5">
          {carregando ? (
            <>
              <GameCard
                titulo=""
                dataHora={new Date().toISOString()}
                local=""
                confirmados={0}
                vagasTotal={0}
                carregando
              />
              <GameCard
                titulo=""
                dataHora={new Date().toISOString()}
                local=""
                confirmados={0}
                vagasTotal={0}
                carregando
              />
            </>
          ) : peladas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-slate-500">
              <p className="font-semibold">Nenhuma pelada marcada.</p>
              <p className="mt-1 text-sm">Toque no + para organizar a primeira.</p>
            </div>
          ) : (
            peladas.map((pelada) => {
              const confirmados =
                pelada.jogadores_peladas?.filter(
                  (jogador) =>
                    jogador.status_confirmacao === "presenca" ||
                    (!jogador.status_confirmacao && jogador.confirmou),
                ).length ?? 0;

              const sorteio = restaurarSnapshot(pelada.times_sorteados);
              const mostrarTimes =
                Boolean(sorteio) && dentroDoDiaDaPartida(pelada.data_hora, agora);

              return (
                <div key={pelada.id} className="space-y-2.5">
                  <GameCard
                    titulo={pelada.titulo}
                    dataHora={pelada.data_hora}
                    local={pelada.local}
                    confirmados={confirmados}
                    vagasTotal={(pelada.vagas_goleiros ?? 2) + (pelada.vagas_linha ?? 15)}
                    recorrencia={rotuloRecorrencia(pelada.recorrencia)}
                    travada={Boolean(pelada.lista_travada)}
                    sorteado={Boolean(sorteio)}
                    onClick={() => setSelecionada(pelada.id)}
                  />

                  {mostrarTimes && sorteio && (
                    <TimesSorteados
                      sorteio={sorteio}
                      titulo={`Times de ${pelada.titulo}`}
                      compacto
                    />
                  )}
                </div>
              );
            })
          )}

          {peladas.some((pelada) => passouDoLimite(pelada.data_hora, agora)) && (
            <p className="text-center text-[11px] text-slate-400">
              Os times sorteados ficam nesta tela até o fim do dia da partida.
            </p>
          )}
        </section>
      )}

      {aba === "cards" && <CardsTab />}
      {aba === "membros" && <AdminMembros ativo={aba === "membros"} />}
      {aba === "convites" && <ConvitesTab ativo={aba === "convites"} />}
      {aba === "avisos" && <AvisosTab ativo={aba === "avisos"} />}
      {aba === "admin" && <AdminTab />}
      {aba === "pagamento" && <PaymentTab />}

      <motion.button
        type="button"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => setCriarAberto(true)}
        aria-label="Nova pelada"
        className="fixed bottom-6 right-6 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-amber-400 text-2xl font-bold text-blue-950 shadow-lg"
      >
        +
      </motion.button>

      <CreatePeladaModal
        isOpen={criarAberto}
        onClose={() => setCriarAberto(false)}
        onSuccess={() => void carregar()}
      />

      <PeladaDetailsModal
        peladaId={selecionada}
        isOpen={Boolean(selecionada)}
        onClose={() => setSelecionada(null)}
        onChanged={() => void carregar()}
      />

      <ProfileModal isOpen={perfilAberto} onClose={() => setPerfilAberto(false)} />
    </motion.main>
  );
};

export default Dashboard;
