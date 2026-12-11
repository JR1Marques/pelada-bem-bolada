import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { completarVetor } from "../lib/atributos";
import {
  type Categoria,
  type ConfiguracoesGrupo,
  type JogadorRegistro,
  type ListaOficialSnapshot,
  type Listas,
  limiteDe,
  type MembroGrupo,
  montarListas,
  type PeladaMeta,
  passouDoLimite,
  type StatusConfirmacao,
  snapshotParaRegistros,
} from "../lib/pelada";
import {
  assinaturaDeTimes,
  construirHistorico,
  type MapaHistorico,
  type MapaPerfis,
  restaurarSnapshot,
  type SorteioSnapshot,
  sortearTimes,
} from "../lib/sorteio";
import { supabase } from "../lib/supabase";

interface JogadorRow {
  id: string;
  pelada_id: string;
  usuario_id: string;
  nome: string;
  posicao: string | null;
  confirmou: boolean | null;
  pagou: boolean | null;
  status_confirmacao: string | null;
  confirmou_em: string | null;
}

interface MembroRow {
  usuario_id: string;
  categoria: string | null;
  papel: string | null;
}

interface PerfilRow {
  usuario_id: string;
  posicao: string | null;
}

interface GrupoRow {
  id: string;
  configuracoes: ConfiguracoesGrupo | null;
}

interface PerfilSorteioRow {
  usuario_id: string;
  ritmo: number | null;
  finalizacao: number | null;
  passe: number | null;
  conducao: number | null;
  defesa: number | null;
  fisico: number | null;
  votos: number | null;
}

interface HistoricoRow {
  times_sorteados: unknown;
}

export interface UsuarioAtual {
  id: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
  ehAdmin: boolean;
  ehMensalista: boolean;
}

export interface ResultadoAcao {
  ok: boolean;
  mensagem: string;
  tipo: "sucesso" | "erro" | "aviso";
}

const COLUNAS_PELADA =
  "id, titulo, local, data_hora, vagas_goleiros, vagas_linha, quantidade_times, valor_por_jogador, grupo_id, grupo_recurrencia_id, recorrencia, lista_oficial, lista_congelada_em, lista_travada, times_sorteados, times_sorteados_em";

const LISTAS_VAZIAS: Listas = {
  goleiros: [],
  esperaGoleiros: [],
  linha: [],
  esperaLinha: [],
  ausentes: [],
  titulares: [],
};

function categoriaDe(valor: string | null): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

function statusDe(row: JogadorRow): StatusConfirmacao {
  if (row.status_confirmacao === "presenca" || row.status_confirmacao === "ausencia")
    return row.status_confirmacao;
  return row.confirmou ? "presenca" : "pendente";
}

export function usePeladaLive(peladaId: string | null, aberto: boolean) {
  const [pelada, setPelada] = useState<PeladaMeta | null>(null);
  const [jogadores, setJogadores] = useState<JogadorRegistro[]>([]);
  const [membros, setMembros] = useState<MembroGrupo[]>([]);
  const [posicoes, setPosicoes] = useState<Record<string, string>>({});
  const [configuracoes, setConfiguracoes] = useState<ConfiguracoesGrupo | null>(null);
  const [perfis, setPerfis] = useState<MapaPerfis>({});
  const [historico, setHistorico] = useState<MapaHistorico>({});
  const [eu, setEu] = useState<UsuarioAtual | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [salvandoSorteio, setSalvandoSorteio] = useState(false);
  const [erro, setErro] = useState("");
  const [agora, setAgora] = useState(() => Date.now());
  const [tempoReal, setTempoReal] = useState(false);
  const [sincronizadoEm, setSincronizadoEm] = useState<number | null>(null);

  const congelandoRef = useRef(false);
  const congelouFalhouRef = useRef(false);
  const sorteandoRef = useRef(false);
  const sorteioFalhouRef = useRef(false);

  const recarregar = useCallback(async () => {
    if (!peladaId) return;

    const { data: peladaRow, error: erroPelada } = await supabase
      .from("peladas")
      .select(COLUNAS_PELADA)
      .eq("id", peladaId)
      .single();

    if (erroPelada || !peladaRow) {
      setErro("Não foi possível carregar esta pelada.");
      setCarregando(false);
      return;
    }

    const meta = peladaRow as unknown as PeladaMeta;
    setPelada(meta);

    const { data: authData } = await supabase.auth.getUser();
    const user = authData.user;

    let grupoId = meta.grupo_id;
    if (!grupoId) {
      const { data: primeiroGrupo } = await supabase.from("grupos").select("id").limit(1).single();
      grupoId = (primeiroGrupo as { id: string } | null)?.id ?? null;
    }

    const [jogadoresResp, membrosResp, grupoResp, historicoResp] = await Promise.all([
      supabase
        .from("jogadores_peladas")
        .select(
          "id, pelada_id, usuario_id, nome, posicao, confirmou, pagou, status_confirmacao, confirmou_em",
        )
        .eq("pelada_id", peladaId)
        .order("confirmou_em", { ascending: true }),
      grupoId
        ? supabase
            .from("membros_grupo")
            .select("usuario_id, categoria, papel")
            .eq("grupo_id", grupoId)
            .eq("status", "aprovado")
        : Promise.resolve({ data: [] as MembroRow[] }),
      grupoId
        ? supabase.from("grupos").select("id, configuracoes").eq("id", grupoId).single()
        : Promise.resolve({ data: null }),
      grupoId
        ? supabase
            .from("peladas")
            .select("times_sorteados")
            .eq("grupo_id", grupoId)
            .not("times_sorteados", "is", null)
            .order("data_hora", { ascending: false })
            .limit(10)
        : Promise.resolve({ data: [] as HistoricoRow[] }),
    ]);

    const membroRows = (membrosResp.data ?? []) as MembroRow[];
    const listaMembros: MembroGrupo[] = membroRows.map((row) => ({
      usuario_id: row.usuario_id,
      categoria: categoriaDe(row.categoria),
      papel: row.papel ?? "membro",
    }));
    setMembros(listaMembros);

    const grupo = grupoResp.data as GrupoRow | null;
    setConfiguracoes(grupo?.configuracoes ?? null);

    const meuMembro = user ? listaMembros.find((item) => item.usuario_id === user.id) : undefined;
    const souAdmin = meuMembro?.papel === "admin" || meuMembro?.papel === "co-admin";
    const decididaAgora = Boolean(meta.lista_travada) || passouDoLimite(meta.data_hora, Date.now());

    const mapaPerfis: MapaPerfis = {};
    if (souAdmin || decididaAgora) {
      const { data: perfisData } = await supabase.rpc("perfis_sorteio", { p_pelada_id: peladaId });
      for (const row of (perfisData ?? []) as PerfilSorteioRow[]) {
        mapaPerfis[row.usuario_id] = completarVetor({
          ritmo: row.ritmo ?? undefined,
          finalizacao: row.finalizacao ?? undefined,
          passe: row.passe ?? undefined,
          conducao: row.conducao ?? undefined,
          defesa: row.defesa ?? undefined,
          fisico: row.fisico ?? undefined,
        });
      }
    }
    setPerfis(mapaPerfis);

    const ids = listaMembros.map((membro) => membro.usuario_id);
    const mapaPosicoes: Record<string, string> = {};
    if (ids.length > 0) {
      const { data: perfisPosicao } = await supabase
        .from("perfis")
        .select("usuario_id, posicao")
        .in("usuario_id", ids);
      for (const perfil of (perfisPosicao ?? []) as PerfilRow[]) {
        if (perfil.posicao) mapaPosicoes[perfil.usuario_id] = perfil.posicao;
      }
    }
    setPosicoes(mapaPosicoes);

    const snapshots: SorteioSnapshot[] = [];
    for (const row of (historicoResp.data ?? []) as HistoricoRow[]) {
      const snapshot = restaurarSnapshot(row.times_sorteados);
      if (snapshot) snapshots.push(snapshot);
    }
    setHistorico(construirHistorico(snapshots));

    const rows = (jogadoresResp.data ?? []) as JogadorRow[];
    setJogadores(
      rows.map((row) => {
        const doMembro = listaMembros.find((membro) => membro.usuario_id === row.usuario_id);
        return {
          id: row.id,
          pelada_id: row.pelada_id,
          usuario_id: row.usuario_id,
          nome: row.nome,
          posicao: row.posicao || mapaPosicoes[row.usuario_id] || "Curinga",
          categoria: doMembro?.categoria ?? "comum",
          status_confirmacao: statusDe(row),
          confirmou_em: row.confirmou_em,
          pagou: Boolean(row.pagou),
        };
      }),
    );

    if (user) {
      const metadata = user.user_metadata as { nickname?: string; position?: string } | null;
      setEu({
        id: user.id,
        nome: metadata?.nickname || user.email?.split("@")[0] || "Jogador",
        posicao: mapaPosicoes[user.id] || metadata?.position || "Curinga",
        categoria: meuMembro?.categoria ?? "comum",
        ehAdmin: souAdmin,
        ehMensalista: meuMembro?.categoria === "mensalista",
      });
    } else {
      setEu(null);
    }

    setErro("");
    setSincronizadoEm(Date.now());
    setCarregando(false);
  }, [peladaId]);

  useEffect(() => {
    if (!aberto || !peladaId) return;
    setCarregando(true);
    congelouFalhouRef.current = false;
    sorteioFalhouRef.current = false;
    void recarregar();
  }, [aberto, peladaId, recarregar]);

  useEffect(() => {
    const timer = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!aberto || !peladaId) return;
    let ativo = true;
    let debounce: number | undefined;

    const disparar = () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => {
        if (ativo) void recarregar();
      }, 180);
    };

    const canal = supabase
      .channel(`pelada-live-${peladaId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "jogadores_peladas",
          filter: `pelada_id=eq.${peladaId}`,
        },
        disparar,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "peladas", filter: `id=eq.${peladaId}` },
        disparar,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "avaliacoes_atributos" },
        disparar,
      )
      .subscribe((status) => {
        if (!ativo) return;
        setTempoReal(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void recarregar();
      });

    const polling = window.setInterval(() => {
      if (document.visibilityState === "visible") void recarregar();
    }, 12_000);

    const aoVoltar = () => {
      if (document.visibilityState === "visible") void recarregar();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoVoltar);

    return () => {
      ativo = false;
      window.clearTimeout(debounce);
      window.clearInterval(polling);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
      setTempoReal(false);
      void supabase.removeChannel(canal);
    };
  }, [aberto, peladaId, recarregar]);

  const congelada = pelada ? passouDoLimite(pelada.data_hora, agora) : false;
  const travada = Boolean(pelada?.lista_travada);
  const decidida = congelada || travada;

  useEffect(() => {
    if (!aberto || !pelada || !congelada) return;
    if (pelada.lista_oficial || congelandoRef.current || congelouFalhouRef.current) return;

    congelandoRef.current = true;
    const alvo = pelada.id;

    const congelar = async () => {
      try {
        const { error } = await supabase.rpc("processar_lista_oficial", { p_pelada_id: alvo });
        if (error) congelouFalhouRef.current = true;
        await recarregar();
      } catch {
        congelouFalhouRef.current = true;
      } finally {
        congelandoRef.current = false;
      }
    };

    void congelar();
  }, [aberto, pelada, congelada, recarregar]);

  const snapshotOficial = useMemo<ListaOficialSnapshot | null>(
    () => pelada?.lista_oficial ?? null,
    [pelada],
  );

  const listas = useMemo<Listas>(() => {
    if (!pelada) return LISTAS_VAZIAS;
    return montarListas(
      jogadores,
      membros,
      posicoes,
      pelada.vagas_goleiros,
      pelada.vagas_linha,
      congelada,
    );
  }, [pelada, jogadores, membros, posicoes, congelada]);

  const listasOficiais = useMemo<Listas | null>(() => {
    if (!pelada || !decidida) return null;
    return montarListas(
      snapshotOficial ? snapshotParaRegistros(snapshotOficial) : jogadores,
      membros,
      posicoes,
      snapshotOficial?.vagas_goleiros ?? pelada.vagas_goleiros,
      snapshotOficial?.vagas_linha ?? pelada.vagas_linha,
      true,
    );
  }, [pelada, decidida, snapshotOficial, jogadores, membros, posicoes]);

  const sorteio = useMemo<SorteioSnapshot | null>(
    () => (pelada ? restaurarSnapshot(pelada.times_sorteados) : null),
    [pelada],
  );

  const titularesAtuais = useMemo<JogadorRegistro[]>(
    () => listasOficiais?.titulares ?? listas.titulares,
    [listasOficiais, listas],
  );

  const linhaConfirmada = useMemo(
    () => titularesAtuais.filter((jogador) => jogador.posicao !== "Goleiro").length,
    [titularesAtuais],
  );

  const linhaCheia = pelada ? linhaConfirmada >= pelada.vagas_linha : false;

  useEffect(() => {
    if (!aberto || !pelada || carregando) return;
    if (sorteio || sorteandoRef.current || sorteioFalhouRef.current) return;
    if (!congelada && !linhaCheia) return;

    const linha = titularesAtuais.filter((jogador) => jogador.posicao !== "Goleiro");
    if (linha.length < 2) return;

    sorteandoRef.current = true;
    const alvo = pelada.id;
    const travarAgora = linhaCheia && !congelada;

    const registrar = async () => {
      try {
        const novo = sortearTimes(titularesAtuais, pelada.quantidade_times, perfis, historico);
        const { error } = await supabase.rpc("registrar_sorteio", {
          p_pelada_id: alvo,
          p_times: novo,
          p_travar: travarAgora,
        });
        if (error) sorteioFalhouRef.current = true;
        await recarregar();
      } catch {
        sorteioFalhouRef.current = true;
      } finally {
        sorteandoRef.current = false;
      }
    };

    void registrar();
  }, [
    aberto,
    pelada,
    carregando,
    sorteio,
    congelada,
    linhaCheia,
    titularesAtuais,
    perfis,
    historico,
    recarregar,
  ]);

  function formatarLimite(dataHora: string): string {
    return limiteDe(dataHora).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  function bloqueado(): ResultadoAcao | null {
    if (!pelada) return { ok: false, mensagem: "Pelada não carregada.", tipo: "erro" };
    if (passouDoLimite(pelada.data_hora, Date.now())) {
      void recarregar();
      return {
        ok: false,
        tipo: "aviso",
        mensagem: `Horário limite (${formatarLimite(pelada.data_hora)}) excedido. A lista oficial já está fechada.`,
      };
    }
    if (pelada.lista_travada) {
      void recarregar();
      return {
        ok: false,
        tipo: "aviso",
        mensagem: "Lista de linha completa: edição bloqueada e times já sorteados.",
      };
    }
    return null;
  }

  async function confirmarPresenca(): Promise<ResultadoAcao> {
    const trava = bloqueado();
    if (trava) return trava;
    if (!pelada || !eu) return { ok: false, mensagem: "Faça login para confirmar.", tipo: "erro" };

    const anterior = jogadores;
    const existente = jogadores.find((jogador) => jogador.usuario_id === eu.id);
    const carimbo = new Date().toISOString();

    const otimista: JogadorRegistro = {
      id: existente?.id ?? `tmp-${eu.id}`,
      pelada_id: pelada.id,
      usuario_id: eu.id,
      nome: eu.nome,
      posicao: eu.posicao,
      categoria: eu.categoria,
      status_confirmacao: "presenca",
      confirmou_em: existente?.confirmou_em ?? carimbo,
      pagou: existente?.pagou ?? false,
    };

    setSalvando(true);
    setJogadores((prev) =>
      existente
        ? prev.map((jogador) => (jogador.usuario_id === eu.id ? otimista : jogador))
        : [...prev, otimista],
    );

    const resposta = existente
      ? await supabase
          .from("jogadores_peladas")
          .update({
            status_confirmacao: "presenca",
            confirmou: true,
            posicao: eu.posicao,
            nome: eu.nome,
            confirmou_em: otimista.confirmou_em,
          })
          .eq("id", existente.id)
      : await supabase.from("jogadores_peladas").insert({
          pelada_id: pelada.id,
          usuario_id: eu.id,
          nome: eu.nome,
          posicao: eu.posicao,
          confirmou: true,
          pagou: false,
          status_confirmacao: "presenca",
          confirmou_em: carimbo,
        });

    if (resposta.error) {
      setJogadores(anterior);
      setSalvando(false);
      return { ok: false, mensagem: "Não foi possível confirmar. Tente novamente.", tipo: "erro" };
    }

    await recarregar();
    setSalvando(false);
    return { ok: true, mensagem: "Presença confirmada! Lista atualizada. ⚽", tipo: "sucesso" };
  }

  async function confirmarAusencia(): Promise<ResultadoAcao> {
    const trava = bloqueado();
    if (trava) return trava;
    if (!pelada || !eu) return { ok: false, mensagem: "Faça login para responder.", tipo: "erro" };
    if (!eu.ehMensalista)
      return { ok: false, mensagem: "Apenas mensalistas podem registrar ausência.", tipo: "erro" };

    const anterior = jogadores;
    const existente = jogadores.find((jogador) => jogador.usuario_id === eu.id);
    const carimbo = new Date().toISOString();

    const otimista: JogadorRegistro = {
      id: existente?.id ?? `tmp-${eu.id}`,
      pelada_id: pelada.id,
      usuario_id: eu.id,
      nome: eu.nome,
      posicao: eu.posicao,
      categoria: eu.categoria,
      status_confirmacao: "ausencia",
      confirmou_em: carimbo,
      pagou: existente?.pagou ?? false,
    };

    setSalvando(true);
    setJogadores((prev) =>
      existente
        ? prev.map((jogador) => (jogador.usuario_id === eu.id ? otimista : jogador))
        : [...prev, otimista],
    );

    const resposta = existente
      ? await supabase
          .from("jogadores_peladas")
          .update({ status_confirmacao: "ausencia", confirmou: false, confirmou_em: carimbo })
          .eq("id", existente.id)
      : await supabase.from("jogadores_peladas").insert({
          pelada_id: pelada.id,
          usuario_id: eu.id,
          nome: eu.nome,
          posicao: eu.posicao,
          confirmou: false,
          pagou: false,
          status_confirmacao: "ausencia",
          confirmou_em: carimbo,
        });

    if (resposta.error) {
      setJogadores(anterior);
      setSalvando(false);
      return { ok: false, mensagem: "Não foi possível registrar ausência.", tipo: "erro" };
    }

    await recarregar();
    setSalvando(false);
    return {
      ok: true,
      mensagem: "Ausência registrada. O primeiro avulso da fila assumiu a vaga.",
      tipo: "sucesso",
    };
  }

  async function cancelarPresenca(): Promise<ResultadoAcao> {
    const trava = bloqueado();
    if (trava) return trava;
    if (!pelada || !eu) return { ok: false, mensagem: "Faça login para responder.", tipo: "erro" };

    const existente = jogadores.find((jogador) => jogador.usuario_id === eu.id);
    if (!existente) return { ok: false, mensagem: "Você não está nesta lista.", tipo: "erro" };

    const anterior = jogadores;
    setSalvando(true);
    setJogadores((prev) => prev.filter((jogador) => jogador.usuario_id !== eu.id));

    const { error } = await supabase.from("jogadores_peladas").delete().eq("id", existente.id);

    if (error) {
      setJogadores(anterior);
      setSalvando(false);
      return { ok: false, mensagem: "Não foi possível cancelar.", tipo: "erro" };
    }

    await recarregar();
    setSalvando(false);
    return { ok: true, mensagem: "Presença cancelada. Lista atualizada.", tipo: "sucesso" };
  }

  async function alternarPagamento(jogador: JogadorRegistro): Promise<ResultadoAcao> {
    const anterior = jogadores;
    setJogadores((prev) =>
      prev.map((item) => (item.id === jogador.id ? { ...item, pagou: !item.pagou } : item)),
    );

    const { error } = await supabase
      .from("jogadores_peladas")
      .update({ pagou: !jogador.pagou })
      .eq("id", jogador.id);

    if (error) {
      setJogadores(anterior);
      return { ok: false, mensagem: "Não foi possível alterar o pagamento.", tipo: "erro" };
    }

    await recarregar();
    return {
      ok: true,
      mensagem: jogador.pagou ? "Pagamento desmarcado." : "Pagamento confirmado. 💰",
      tipo: "sucesso",
    };
  }

  async function sortearNovamente(): Promise<ResultadoAcao> {
    if (!pelada) return { ok: false, mensagem: "Pelada não carregada.", tipo: "erro" };
    if (!eu?.ehAdmin)
      return { ok: false, mensagem: "Apenas administradores podem sortear.", tipo: "erro" };
    if (congelada)
      return {
        ok: false,
        mensagem: "Prazo encerrado: a lista oficial já está fechada.",
        tipo: "aviso",
      };

    const linha = titularesAtuais.filter((jogador) => jogador.posicao !== "Goleiro");
    if (linha.length < 2)
      return {
        ok: false,
        mensagem: "São necessários ao menos 2 jogadores de linha confirmados.",
        tipo: "erro",
      };

    setSalvandoSorteio(true);
    try {
      const evitar = sorteio ? [sorteio.assinatura, assinaturaDeTimes(sorteio.times)] : [];
      const novo = sortearTimes(titularesAtuais, pelada.quantidade_times, perfis, historico, {
        evitarAssinaturas: evitar,
      });

      if (sorteio && novo.assinatura === sorteio.assinatura) {
        return {
          ok: false,
          tipo: "aviso",
          mensagem: "Com essa quantidade de jogadores não existe outra combinação equilibrada.",
        };
      }

      const { error } = await supabase.rpc("registrar_sorteio", {
        p_pelada_id: pelada.id,
        p_times: novo,
        p_travar: true,
      });

      if (error)
        return { ok: false, mensagem: "Não foi possível registrar o sorteio.", tipo: "erro" };

      await recarregar();
      return {
        ok: true,
        mensagem: "Novos times sorteados, equilibrados atributo por atributo. 🎲",
        tipo: "sucesso",
      };
    } finally {
      setSalvandoSorteio(false);
    }
  }

  async function reabrirLista(): Promise<ResultadoAcao> {
    if (!pelada) return { ok: false, mensagem: "Pelada não carregada.", tipo: "erro" };
    if (!eu?.ehAdmin)
      return { ok: false, mensagem: "Apenas administradores podem reabrir.", tipo: "erro" };

    setSalvandoSorteio(true);
    try {
      const { error } = await supabase.rpc("reabrir_lista", { p_pelada_id: pelada.id });
      if (error) {
        return {
          ok: false,
          mensagem: "Não foi possível reabrir. O prazo pode ter encerrado.",
          tipo: "erro",
        };
      }
      sorteioFalhouRef.current = false;
      await recarregar();
      return { ok: true, mensagem: "Lista reaberta e sorteio apagado.", tipo: "sucesso" };
    } finally {
      setSalvandoSorteio(false);
    }
  }

  async function excluirPelada(): Promise<ResultadoAcao> {
    if (!pelada) return { ok: false, mensagem: "Pelada não carregada.", tipo: "erro" };
    const { error } = await supabase.from("peladas").delete().eq("id", pelada.id);
    if (error)
      return { ok: false, mensagem: "Sem permissão para excluir esta pelada.", tipo: "erro" };
    return { ok: true, mensagem: "Pelada excluída.", tipo: "sucesso" };
  }

  async function excluirSerie(): Promise<ResultadoAcao> {
    if (!pelada?.grupo_recurrencia_id)
      return { ok: false, mensagem: "Esta pelada não faz parte de uma série.", tipo: "erro" };

    const { error } = await supabase
      .from("peladas")
      .delete()
      .eq("grupo_recurrencia_id", pelada.grupo_recurrencia_id);

    if (error) return { ok: false, mensagem: "Sem permissão para excluir a série.", tipo: "erro" };
    return { ok: true, mensagem: "Série completa excluída.", tipo: "sucesso" };
  }

  const meuRegistro = eu ? jogadores.find((jogador) => jogador.usuario_id === eu.id) : undefined;

  return {
    pelada,
    jogadores,
    listas,
    listasOficiais,
    snapshot: snapshotOficial,
    sorteio,
    travada,
    decidida,
    linhaCheia,
    linhaConfirmada,
    configuracoes,
    eu,
    meuRegistro,
    carregando,
    salvando,
    salvandoSorteio,
    erro,
    agora,
    congelada,
    tempoReal,
    sincronizadoEm,
    recarregar,
    confirmarPresenca,
    confirmarAusencia,
    cancelarPresenca,
    alternarPagamento,
    sortearNovamente,
    reabrirLista,
    excluirPelada,
    excluirSerie,
  };
}
