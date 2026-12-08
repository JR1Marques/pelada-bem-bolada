import { supabase } from "./supabase";

export interface NomePerfil {
  usuario_id: string;
  nome: string;
  posicao: string;
}

interface NomeRow {
  usuario_id: string;
  nome: string | null;
  posicao: string | null;
}

interface PerfilRow {
  usuario_id: string;
  apelido: string | null;
  posicao: string | null;
}

interface NomeHistoricoRow {
  usuario_id: string;
  nome: string | null;
}

function limpar(valor: string | null | undefined): string {
  return typeof valor === "string" ? valor.trim() : "";
}

export async function carregarNomes(grupoId: string): Promise<Map<string, NomePerfil>> {
  const mapa = new Map<string, NomePerfil>();

  const { data, error } = await supabase.rpc("nomes_membros", { p_grupo: grupoId });

  if (!error && Array.isArray(data)) {
    for (const row of data as NomeRow[]) {
      const nome = limpar(row.nome);
      if (!nome) continue;
      mapa.set(row.usuario_id, {
        usuario_id: row.usuario_id,
        nome,
        posicao: limpar(row.posicao) || "Curinga",
      });
    }
    if (mapa.size > 0) return mapa;
  }

  const { data: membros } = await supabase
    .from("membros_grupo")
    .select("usuario_id")
    .eq("grupo_id", grupoId)
    .eq("status", "aprovado");

  const ids = ((membros ?? []) as { usuario_id: string }[]).map((row) => row.usuario_id);
  if (ids.length === 0) return mapa;

  const [perfisResp, historicoResp] = await Promise.all([
    supabase.from("perfis").select("usuario_id, apelido, posicao").in("usuario_id", ids),
    supabase.from("jogadores_peladas").select("usuario_id, nome").in("usuario_id", ids),
  ]);

  const historico = new Map<string, string>();
  for (const row of (historicoResp.data ?? []) as NomeHistoricoRow[]) {
    const nome = limpar(row.nome);
    if (nome && nome !== "Jogador" && !historico.has(row.usuario_id)) {
      historico.set(row.usuario_id, nome);
    }
  }

  for (const perfil of (perfisResp.data ?? []) as PerfilRow[]) {
    const apelido = limpar(perfil.apelido);
    const anterior = historico.get(perfil.usuario_id) ?? "";
    mapa.set(perfil.usuario_id, {
      usuario_id: perfil.usuario_id,
      nome: apelido || anterior || "Jogador",
      posicao: limpar(perfil.posicao) || "Curinga",
    });
  }

  for (const id of ids) {
    if (mapa.has(id)) continue;
    mapa.set(id, {
      usuario_id: id,
      nome: historico.get(id) ?? "Jogador",
      posicao: "Curinga",
    });
  }

  return mapa;
}
