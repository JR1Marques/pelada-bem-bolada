import { useCallback, useEffect, useState } from "react";
import { type Categoria, type ConviteRegistro, gerarToken, type Pedido } from "../lib/convites";
import { supabase } from "../lib/supabase";

interface ConviteRow {
  id: string;
  grupo_id: string;
  token: string;
  rotulo: string;
  categoria_padrao: string;
  max_usos: number | null;
  usos: number;
  expira_em: string | null;
  ativo: boolean;
  criado_em: string;
}

interface MembroRow {
  usuario_id: string;
  categoria: string | null;
  status: string | null;
  papel: string | null;
  solicitado_em: string | null;
}

interface PerfilRow {
  usuario_id: string;
  posicao: string | null;
  apelido: string | null;
}

export interface Resultado {
  ok: boolean;
  mensagem: string;
}

function categoriaDe(valor: string | null): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

export function useConvites(ativo: boolean) {
  const [grupoId, setGrupoId] = useState<string | null>(null);
  const [convites, setConvites] = useState<ConviteRegistro[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [aprovados, setAprovados] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [tempoReal, setTempoReal] = useState(false);

  const carregar = useCallback(async () => {
    const { data: grupoRow } = await supabase.from("grupos").select("id").limit(1).single();
    const grupo = grupoRow as { id: string } | null;
    if (!grupo) {
      setErro("Nenhum grupo encontrado.");
      setCarregando(false);
      return;
    }
    setGrupoId(grupo.id);

    const [convitesResp, membrosResp] = await Promise.all([
      supabase
        .from("convites")
        .select(
          "id, grupo_id, token, rotulo, categoria_padrao, max_usos, usos, expira_em, ativo, criado_em",
        )
        .eq("grupo_id", grupo.id)
        .order("criado_em", { ascending: false }),
      supabase
        .from("membros_grupo")
        .select("usuario_id, categoria, status, papel, solicitado_em")
        .eq("grupo_id", grupo.id),
    ]);

    setConvites(
      ((convitesResp.data ?? []) as ConviteRow[]).map((row) => ({
        id: row.id,
        grupo_id: row.grupo_id,
        token: row.token,
        rotulo: row.rotulo,
        categoria_padrao: categoriaDe(row.categoria_padrao),
        max_usos: row.max_usos,
        usos: row.usos,
        expira_em: row.expira_em,
        ativo: row.ativo,
        criado_em: row.criado_em,
      })),
    );

    const membros = (membrosResp.data ?? []) as MembroRow[];
    setAprovados(membros.filter((row) => row.status === "aprovado").length);

    const pendentes = membros.filter((row) => row.status === "pendente");
    if (pendentes.length === 0) {
      setPedidos([]);
    } else {
      const { data: perfis } = await supabase
        .from("perfis")
        .select("usuario_id, posicao, apelido")
        .in(
          "usuario_id",
          pendentes.map((row) => row.usuario_id),
        );
      const mapa = new Map<string, PerfilRow>();
      for (const perfil of (perfis ?? []) as PerfilRow[]) mapa.set(perfil.usuario_id, perfil);

      const lista: Pedido[] = pendentes.map((row) => {
        const perfil = mapa.get(row.usuario_id);
        return {
          usuario_id: row.usuario_id,
          apelido: perfil?.apelido || "Sem apelido",
          posicao: perfil?.posicao || "Curinga",
          categoria: categoriaDe(row.categoria),
          solicitado_em: row.solicitado_em,
        };
      });
      lista.sort((a, b) => {
        const tempoA = a.solicitado_em ? new Date(a.solicitado_em).getTime() : 0;
        const tempoB = b.solicitado_em ? new Date(b.solicitado_em).getTime() : 0;
        return tempoA - tempoB;
      });
      setPedidos(lista);
    }

    setErro("");
    setCarregando(false);
  }, []);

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
      .channel("convites-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "convites" }, disparar)
      .on("postgres_changes", { event: "*", schema: "public", table: "membros_grupo" }, disparar)
      .subscribe((status) => {
        if (vivo) setTempoReal(status === "SUBSCRIBED");
      });

    const polling = window.setInterval(() => {
      if (document.visibilityState === "visible") void carregar();
    }, 30_000);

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

  async function criarConvite(
    rotulo: string,
    dias: number,
    maxUsos: number,
    categoria: Categoria,
  ): Promise<Resultado> {
    if (!grupoId) return { ok: false, mensagem: "Grupo não carregado." };
    setSalvando("novo");

    const { data: authData } = await supabase.auth.getUser();
    const expira = dias > 0 ? new Date(Date.now() + dias * 86_400_000).toISOString() : null;

    const { error } = await supabase.from("convites").insert({
      grupo_id: grupoId,
      token: gerarToken(),
      rotulo: rotulo.trim() || "Convite geral",
      categoria_padrao: categoria,
      max_usos: maxUsos > 0 ? maxUsos : null,
      expira_em: expira,
      criado_por: authData.user?.id ?? null,
    });

    setSalvando(null);
    if (error) return { ok: false, mensagem: "Não foi possível criar o convite." };
    await carregar();
    return { ok: true, mensagem: "Convite criado ✓" };
  }

  async function alternarAtivo(convite: ConviteRegistro): Promise<Resultado> {
    setSalvando(convite.id);
    const { error } = await supabase
      .from("convites")
      .update({ ativo: !convite.ativo })
      .eq("id", convite.id);
    setSalvando(null);
    if (error) return { ok: false, mensagem: "Não foi possível alterar o convite." };
    await carregar();
    return { ok: true, mensagem: convite.ativo ? "Convite pausado." : "Convite reativado ✓" };
  }

  async function excluirConvite(convite: ConviteRegistro): Promise<Resultado> {
    setSalvando(convite.id);
    const { error } = await supabase.from("convites").delete().eq("id", convite.id);
    setSalvando(null);
    if (error) return { ok: false, mensagem: "Não foi possível excluir o convite." };
    await carregar();
    return { ok: true, mensagem: "Convite excluído." };
  }

  async function aprovar(pedido: Pedido, categoria: Categoria): Promise<Resultado> {
    if (!grupoId) return { ok: false, mensagem: "Grupo não carregado." };
    setSalvando(pedido.usuario_id);
    const { error } = await supabase
      .from("membros_grupo")
      .update({ status: "aprovado", categoria })
      .eq("grupo_id", grupoId)
      .eq("usuario_id", pedido.usuario_id);
    setSalvando(null);
    if (error) return { ok: false, mensagem: "Não foi possível aprovar." };
    await carregar();
    return { ok: true, mensagem: `${pedido.apelido} aprovado ✓` };
  }

  async function recusar(pedido: Pedido): Promise<Resultado> {
    if (!grupoId) return { ok: false, mensagem: "Grupo não carregado." };
    setSalvando(pedido.usuario_id);
    const { error } = await supabase
      .from("membros_grupo")
      .update({ status: "recusado" })
      .eq("grupo_id", grupoId)
      .eq("usuario_id", pedido.usuario_id);
    setSalvando(null);
    if (error) return { ok: false, mensagem: "Não foi possível recusar." };
    await carregar();
    return { ok: true, mensagem: "Pedido recusado. Ele fica na aba Membros." };
  }

  return {
    convites,
    pedidos,
    aprovados,
    carregando,
    salvando,
    erro,
    tempoReal,
    criarConvite,
    alternarAtivo,
    excluirConvite,
    aprovar,
    recusar,
    recarregar: carregar,
  };
}
