import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type AvisoItem,
  CONFIG_PADRAO,
  type ConfigAvisos,
  DESCRICAO_TIPO,
  type EstadoAviso,
  estadoDe,
  janelaPrazo,
  janelaProxima,
  janelaTimes,
  janelaVespera,
  ROTULO_TIPO,
  type TipoAviso,
} from "../lib/avisos";
import {
  type Categoria,
  type ConfiguracoesGrupo,
  type JogadorRegistro,
  type MembroGrupo,
  montarListas,
  type PeladaMeta,
  passouDoLimite,
  type StatusConfirmacao,
} from "../lib/pelada";
import { restaurarSnapshot, type SorteioSnapshot } from "../lib/sorteio";
import { supabase } from "../lib/supabase";

interface PeladaRow extends PeladaMeta {
  times_sorteados: unknown;
}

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

interface StatusRow {
  pelada_id: string;
  tipo: string;
  copiado_em: string;
}

const COLUNAS =
  "id, titulo, local, data_hora, vagas_goleiros, vagas_linha, quantidade_times, valor_por_jogador, grupo_id, grupo_recurrencia_id, recorrencia, lista_oficial, lista_congelada_em, lista_travada, times_sorteados, times_sorteados_em";

const CHAVE_CONFIG = "pbb-avisos-config-v1";

function categoriaDe(valor: string | null): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

function statusDe(row: JogadorRow): StatusConfirmacao {
  if (row.status_confirmacao === "presenca" || row.status_confirmacao === "ausencia")
    return row.status_confirmacao;
  return row.confirmou ? "presenca" : "pendente";
}

function lerConfig(): ConfigAvisos {
  const origem = typeof window !== "undefined" ? window.location.origin : "";
  if (typeof window === "undefined") return { ...CONFIG_PADRAO, urlApp: origem };
  try {
    const bruto = window.localStorage.getItem(CHAVE_CONFIG);
    if (!bruto) return { ...CONFIG_PADRAO, urlApp: origem };
    const salvo = JSON.parse(bruto) as Partial<ConfigAvisos>;
    return {
      ...CONFIG_PADRAO,
      ...salvo,
      urlApp: typeof salvo.urlApp === "string" && salvo.urlApp ? salvo.urlApp : origem,
    };
  } catch {
    return { ...CONFIG_PADRAO, urlApp: origem };
  }
}

const ORDEM_ESTADO: Record<EstadoAviso, number> = {
  disponivel: 0,
  agendado: 1,
  copiado: 2,
  expirado: 3,
  obsoleto: 4,
};

export function useAvisos(ativo: boolean) {
  const [config, setConfig] = useState<ConfigAvisos>(lerConfig);
  const [itens, setItens] = useState<AvisoItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [agora, setAgora] = useState(() => Date.now());
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"todos" | EstadoAviso>("todos");
  const [tempoReal, setTempoReal] = useState(false);
  const [salvando, setSalvando] = useState<string | null>(null);
  const primeiroRef = useRef(true);

  const carregar = useCallback(async () => {
    const inicio = new Date(Date.now() - 8 * 86_400_000).toISOString();
    const fim = new Date(Date.now() + 21 * 86_400_000).toISOString();

    const { data: peladaRows, error: erroPeladas } = await supabase
      .from("peladas")
      .select(COLUNAS)
      .gte("data_hora", inicio)
      .lte("data_hora", fim)
      .order("data_hora", { ascending: true });

    if (erroPeladas) {
      setErro("Não foi possível carregar as partidas.");
      setCarregando(false);
      return;
    }

    const peladas = (peladaRows ?? []) as unknown as PeladaRow[];
    if (peladas.length === 0) {
      setItens([]);
      setErro("");
      setCarregando(false);
      return;
    }

    const ids = peladas.map((pelada) => pelada.id);
    const grupoId = peladas.find((pelada) => pelada.grupo_id)?.grupo_id ?? null;

    const [jogadoresResp, membrosResp, grupoResp, statusResp] = await Promise.all([
      supabase
        .from("jogadores_peladas")
        .select(
          "id, pelada_id, usuario_id, nome, posicao, confirmou, pagou, status_confirmacao, confirmou_em",
        )
        .in("pelada_id", ids),
      grupoId
        ? supabase
            .from("membros_grupo")
            .select("usuario_id, categoria, papel")
            .eq("grupo_id", grupoId)
            .eq("status", "aprovado")
        : Promise.resolve({ data: [] as MembroRow[] }),
      grupoId
        ? supabase.from("grupos").select("configuracoes").eq("id", grupoId).single()
        : Promise.resolve({ data: null }),
      supabase.from("avisos_status").select("pelada_id, tipo, copiado_em").in("pelada_id", ids),
    ]);

    const membros: MembroGrupo[] = ((membrosResp.data ?? []) as MembroRow[]).map((row) => ({
      usuario_id: row.usuario_id,
      categoria: categoriaDe(row.categoria),
      papel: row.papel ?? "membro",
    }));

    const posicoes: Record<string, string> = {};
    if (membros.length > 0) {
      const { data: perfis } = await supabase
        .from("perfis")
        .select("usuario_id, posicao")
        .in(
          "usuario_id",
          membros.map((membro) => membro.usuario_id),
        );
      for (const perfil of (perfis ?? []) as PerfilRow[]) {
        if (perfil.posicao) posicoes[perfil.usuario_id] = perfil.posicao;
      }
    }

    const valores =
      (grupoResp.data as { configuracoes: ConfiguracoesGrupo | null } | null)?.configuracoes ??
      null;

    const copiados = new Map<string, string>();
    for (const row of (statusResp.data ?? []) as StatusRow[]) {
      copiados.set(`${row.pelada_id}:${row.tipo}`, row.copiado_em);
    }

    const jogadoresPorPelada = new Map<string, JogadorRegistro[]>();
    for (const row of (jogadoresResp.data ?? []) as JogadorRow[]) {
      const membro = membros.find((item) => item.usuario_id === row.usuario_id);
      const registro: JogadorRegistro = {
        id: row.id,
        pelada_id: row.pelada_id,
        usuario_id: row.usuario_id,
        nome: row.nome,
        posicao: row.posicao || posicoes[row.usuario_id] || "Curinga",
        categoria: membro?.categoria ?? "comum",
        status_confirmacao: statusDe(row),
        confirmou_em: row.confirmou_em,
        pagou: Boolean(row.pagou),
      };
      const lista = jogadoresPorPelada.get(row.pelada_id) ?? [];
      lista.push(registro);
      jogadoresPorPelada.set(row.pelada_id, lista);
    }

    const agoraMs = Date.now();
    const novos: AvisoItem[] = [];

    for (const pelada of peladas) {
      const congelada = passouDoLimite(pelada.data_hora, agoraMs);
      const jogadores = jogadoresPorPelada.get(pelada.id) ?? [];
      const listas = montarListas(
        jogadores,
        membros,
        posicoes,
        pelada.vagas_goleiros,
        pelada.vagas_linha,
        congelada,
      );
      const sorteio: SorteioSnapshot | null = restaurarSnapshot(pelada.times_sorteados);

      const proxima = pelada.grupo_recurrencia_id
        ? (peladas.find(
            (candidata) =>
              candidata.grupo_recurrencia_id === pelada.grupo_recurrencia_id &&
              new Date(candidata.data_hora).getTime() > new Date(pelada.data_hora).getTime(),
          ) ?? null)
        : null;

      const janelas: { tipo: TipoAviso; abre: number; fecha: number; obsoleto: boolean }[] = [];

      const vespera = janelaVespera(pelada.data_hora, config.horaVespera, config.antecedencia);
      janelas.push({ tipo: "vespera", ...vespera, obsoleto: Boolean(sorteio) });

      const prazo = janelaPrazo(pelada.data_hora, config.antecedencia);
      janelas.push({ tipo: "prazo", ...prazo, obsoleto: Boolean(sorteio) });

      if (sorteio) {
        const times = janelaTimes(pelada, sorteio);
        janelas.push({ tipo: "times", ...times, obsoleto: false });
      }

      if (proxima) {
        const seguinte = janelaProxima(
          pelada,
          proxima,
          config.horaProxima,
          config.horaVespera,
          config.antecedencia,
        );
        janelas.push({ tipo: "proxima", ...seguinte, obsoleto: false });
      }

      for (const janela of janelas) {
        const id = `${pelada.id}:${janela.tipo}`;
        const copiadoEm = copiados.get(id) ?? null;
        novos.push({
          id,
          peladaId: pelada.id,
          tipo: janela.tipo,
          titulo: ROTULO_TIPO[janela.tipo],
          resumo: DESCRICAO_TIPO[janela.tipo],
          abre: janela.abre,
          fecha: janela.fecha,
          copiadoEm,
          estado: estadoDe(janela.abre, janela.fecha, agoraMs, copiadoEm, janela.obsoleto),
          pelada,
          listas,
          sorteio,
          proxima,
          valores,
        });
      }
    }

    setItens(novos);
    setErro("");
    setCarregando(false);
  }, [config.horaVespera, config.antecedencia, config.horaProxima]);

  useEffect(() => {
    if (!ativo) return;
    void carregar();
  }, [ativo, carregar]);

  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    let debounce: number | undefined;

    const disparar = () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => {
        if (vivo) void carregar();
      }, 250);
    };

    const canal = supabase
      .channel("avisos-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "peladas" }, disparar)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "jogadores_peladas" },
        disparar,
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "avisos_status" }, disparar)
      .subscribe((status) => {
        if (vivo) setTempoReal(status === "SUBSCRIBED");
      });

    const polling = window.setInterval(() => {
      if (document.visibilityState === "visible") void carregar();
    }, 45_000);

    const aoVoltar = () => {
      if (document.visibilityState === "visible") void carregar();
    };
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      vivo = false;
      window.clearTimeout(debounce);
      window.clearInterval(polling);
      document.removeEventListener("visibilitychange", aoVoltar);
      setTempoReal(false);
      void supabase.removeChannel(canal);
    };
  }, [ativo, carregar]);

  useEffect(() => {
    const timer = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(CHAVE_CONFIG, JSON.stringify(config));
    } catch {
      setErro("Não foi possível salvar os ajustes neste navegador.");
    }
  }, [config]);

  const atualizados = useMemo<AvisoItem[]>(
    () =>
      itens.map((item) => ({
        ...item,
        estado: estadoDe(
          item.abre,
          item.fecha,
          agora,
          item.copiadoEm,
          item.tipo !== "times" && item.tipo !== "proxima" && Boolean(item.sorteio),
        ),
      })),
    [itens, agora],
  );

  const ordenados = useMemo<AvisoItem[]>(() => {
    const lista = [...atualizados];
    lista.sort((a, b) => {
      const peso = ORDEM_ESTADO[a.estado] - ORDEM_ESTADO[b.estado];
      if (peso !== 0) return peso;
      if (a.estado === "disponivel") return a.fecha - b.fecha;
      if (a.estado === "agendado") return a.abre - b.abre;
      return b.fecha - a.fecha;
    });
    return lista;
  }, [atualizados]);

  const visiveis = useMemo<AvisoItem[]>(
    () => (filtro === "todos" ? ordenados : ordenados.filter((item) => item.estado === filtro)),
    [ordenados, filtro],
  );

  useEffect(() => {
    if (visiveis.length === 0) {
      if (selecionadoId !== null) setSelecionadoId(null);
      return;
    }
    const existe = visiveis.some((item) => item.id === selecionadoId);
    if (existe) return;
    if (primeiroRef.current || selecionadoId === null) {
      primeiroRef.current = false;
      setSelecionadoId(visiveis[0].id);
      return;
    }
    setSelecionadoId(visiveis[0].id);
  }, [visiveis, selecionadoId]);

  const selecionado = useMemo<AvisoItem | null>(
    () => visiveis.find((item) => item.id === selecionadoId) ?? null,
    [visiveis, selecionadoId],
  );

  const contagem = useMemo(() => {
    const mapa: Record<EstadoAviso, number> = {
      disponivel: 0,
      agendado: 0,
      copiado: 0,
      expirado: 0,
      obsoleto: 0,
    };
    for (const item of atualizados) mapa[item.estado] += 1;
    return mapa;
  }, [atualizados]);

  const ajustar = useCallback(<K extends keyof ConfigAvisos>(chave: K, valor: ConfigAvisos[K]) => {
    setConfig((atual) => ({ ...atual, [chave]: valor }));
  }, []);

  const restaurar = useCallback(() => {
    const origem = typeof window !== "undefined" ? window.location.origin : "";
    setConfig({ ...CONFIG_PADRAO, urlApp: origem });
  }, []);

  const variar = useCallback(() => {
    setConfig((atual) => ({ ...atual, variante: atual.variante + 1 }));
  }, []);

  async function marcarCopiado(item: AvisoItem): Promise<boolean> {
    setSalvando(item.id);
    const carimbo = new Date().toISOString();
    const anterior = itens;
    setItens((prev) =>
      prev.map((atual) => (atual.id === item.id ? { ...atual, copiadoEm: carimbo } : atual)),
    );

    const { data: authData } = await supabase.auth.getUser();
    const usuario = authData.user?.id ?? null;

    const { error } = await supabase
      .from("avisos_status")
      .upsert(
        { pelada_id: item.peladaId, tipo: item.tipo, copiado_em: carimbo, copiado_por: usuario },
        { onConflict: "pelada_id,tipo" },
      );

    setSalvando(null);
    if (error) {
      setItens(anterior);
      setErro("Copiado, mas não foi possível registrar o envio.");
      return false;
    }
    await carregar();
    return true;
  }

  async function desmarcar(item: AvisoItem): Promise<boolean> {
    setSalvando(item.id);
    const anterior = itens;
    setItens((prev) =>
      prev.map((atual) => (atual.id === item.id ? { ...atual, copiadoEm: null } : atual)),
    );

    const { error } = await supabase
      .from("avisos_status")
      .delete()
      .eq("pelada_id", item.peladaId)
      .eq("tipo", item.tipo);

    setSalvando(null);
    if (error) {
      setItens(anterior);
      setErro("Não foi possível desfazer o registro.");
      return false;
    }
    await carregar();
    return true;
  }

  return {
    config,
    ajustar,
    restaurar,
    variar,
    itens: visiveis,
    todos: ordenados,
    contagem,
    selecionado,
    selecionar: setSelecionadoId,
    filtro,
    setFiltro,
    carregando,
    erro,
    agora,
    tempoReal,
    salvando,
    marcarCopiado,
    desmarcar,
    recarregar: carregar,
  };
}
