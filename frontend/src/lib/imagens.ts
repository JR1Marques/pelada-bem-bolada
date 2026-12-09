import { supabase } from "./supabase";

export const BUCKET_AVATARES = "avatares";
export const DIMENSAO_MAXIMA = 320;
export const LIMITE_ARQUIVO = 10 * 1024 * 1024;

export interface FotoInfo {
  caminho: string;
  versao: number;
}

function carregarImagem(url: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rejeitar) => {
    const imagem = new Image();
    imagem.onload = () => resolver(imagem);
    imagem.onerror = () => rejeitar(new Error("Não foi possível ler a imagem."));
    imagem.src = url;
  });
}

function paraBlob(canvas: HTMLCanvasElement, tipo: string, qualidade: number): Promise<Blob> {
  return new Promise((resolver, rejeitar) => {
    canvas.toBlob(
      (blob) => (blob ? resolver(blob) : rejeitar(new Error("Falha ao comprimir a imagem."))),
      tipo,
      qualidade,
    );
  });
}

export async function comprimirParaWebp(arquivo: File): Promise<Blob> {
  if (arquivo.size > LIMITE_ARQUIVO) {
    throw new Error("Imagem muito grande. Escolha uma de até 10 MB.");
  }

  const url = URL.createObjectURL(arquivo);
  try {
    const imagem = await carregarImagem(url);
    const lado = Math.min(imagem.width, imagem.height);
    if (lado <= 0) throw new Error("Imagem inválida.");

    const origemX = (imagem.width - lado) / 2;
    const origemY = (imagem.height - lado) / 2;
    const destino = Math.min(DIMENSAO_MAXIMA, lado);

    const canvas = document.createElement("canvas");
    canvas.width = destino;
    canvas.height = destino;
    const contexto = canvas.getContext("2d");
    if (!contexto) throw new Error("Canvas indisponível neste navegador.");

    contexto.drawImage(imagem, origemX, origemY, lado, lado, 0, 0, destino, destino);

    try {
      const webp = await paraBlob(canvas, "image/webp", 0.78);
      if (webp.size > 0) return webp;
    } catch {
      // navegadores sem WebP caem para JPEG
    }
    return paraBlob(canvas, "image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function caminhoAvatar(usuarioId: string): string {
  return `${usuarioId}.webp`;
}

export function urlAvatar(
  foto: string | null | undefined,
  versao: number | null | undefined,
): string | null {
  if (!foto) return null;
  const { data } = supabase.storage.from(BUCKET_AVATARES).getPublicUrl(foto);
  if (!data.publicUrl) return null;
  return versao && versao > 0 ? `${data.publicUrl}?v=${versao}` : data.publicUrl;
}

export async function carregarFotos(usuarioIds: string[]): Promise<Map<string, FotoInfo>> {
  const mapa = new Map<string, FotoInfo>();
  if (usuarioIds.length === 0) return mapa;

  const { data } = await supabase
    .from("perfis")
    .select("usuario_id, foto, foto_versao")
    .in("usuario_id", usuarioIds);

  for (const row of (data ?? []) as {
    usuario_id: string;
    foto: string | null;
    foto_versao: number | null;
  }[]) {
    if (row.foto) {
      mapa.set(row.usuario_id, { caminho: row.foto, versao: row.foto_versao ?? 0 });
    }
  }
  return mapa;
}

export async function enviarFoto(usuarioId: string, arquivo: File): Promise<number> {
  const blob = await comprimirParaWebp(arquivo);
  const caminho = caminhoAvatar(usuarioId);

  const { error: erroUpload } = await supabase.storage
    .from(BUCKET_AVATARES)
    .upload(caminho, blob, { contentType: blob.type || "image/webp", upsert: true });

  if (erroUpload) throw new Error("Não foi possível enviar a foto.");

  const { data: perfil } = await supabase
    .from("perfis")
    .select("foto_versao")
    .eq("usuario_id", usuarioId)
    .maybeSingle();

  const versao = ((perfil as { foto_versao: number | null } | null)?.foto_versao ?? 0) + 1;

  const { error: erroPerfil } = await supabase
    .from("perfis")
    .upsert(
      { usuario_id: usuarioId, foto: caminho, foto_versao: versao },
      { onConflict: "usuario_id" },
    );

  if (erroPerfil) throw new Error("Foto enviada, mas não foi possível salvar no perfil.");
  return versao;
}

export async function removerFoto(usuarioId: string): Promise<void> {
  await supabase.storage.from(BUCKET_AVATARES).remove([caminhoAvatar(usuarioId)]);
  await supabase.from("perfis").update({ foto: null, foto_versao: 0 }).eq("usuario_id", usuarioId);
}
