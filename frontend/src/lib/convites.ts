export type Categoria = "mensalista" | "premium" | "comum";
export type Plataforma = "android" | "ios" | "desktop";
export type NavegadorInterno = "whatsapp" | "instagram" | "facebook" | "telegram" | null;

export interface ProximaInfo {
  titulo: string;
  local: string;
  data_hora: string;
  vagas_goleiros: number;
  vagas_linha: number;
}

export interface InfoConvite {
  valido: boolean;
  motivo?: "inexistente" | "revogado" | "expirado" | "esgotado";
  grupo?: string;
  rotulo?: string;
  membros?: number;
  categoria_padrao?: Categoria;
  expira_em?: string | null;
  proxima?: ProximaInfo | null;
}

export interface ConviteRegistro {
  id: string;
  grupo_id: string;
  token: string;
  rotulo: string;
  categoria_padrao: Categoria;
  max_usos: number | null;
  usos: number;
  expira_em: string | null;
  ativo: boolean;
  criado_em: string;
}

export interface Pedido {
  usuario_id: string;
  apelido: string;
  posicao: string;
  categoria: Categoria;
  solicitado_em: string | null;
}

export const POSICOES = ["Goleiro", "Defesa", "Meio-Campo", "Ataque", "Curinga"] as const;

export const ROTULO_CATEGORIA: Record<Categoria, string> = {
  mensalista: "Mensalista",
  premium: "Avulso Premium",
  comum: "Avulso Comum",
};

export const AJUDA_CATEGORIA: Record<Categoria, string> = {
  mensalista: "Paga todo mês e tem vaga garantida",
  premium: "Avulso com prioridade na fila",
  comum: "Avulso comum, entra quando sobra vaga",
};

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function gerarToken(tamanho = 10): string {
  const bytes = new Uint8Array(tamanho);
  crypto.getRandomValues(bytes);
  let saida = "";
  for (const byte of bytes) saida += ALFABETO[byte % ALFABETO.length];
  return saida;
}

export function origemApp(): string {
  return typeof window === "undefined" ? "" : window.location.origin;
}

export function linkConvite(token: string): string {
  return `${origemApp()}/convite/${token}`;
}

export function detectarPlataforma(): Plataforma {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  if (/Macintosh/.test(ua) && "ontouchend" in document) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

export function navegadorInterno(): NavegadorInterno {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  if (/WhatsApp/i.test(ua)) return "whatsapp";
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "facebook";
  if (/Telegram/i.test(ua)) return "telegram";
  return null;
}

export function nomeNavegadorInterno(marca: NavegadorInterno): string {
  if (marca === "whatsapp") return "WhatsApp";
  if (marca === "instagram") return "Instagram";
  if (marca === "facebook") return "Facebook";
  if (marca === "telegram") return "Telegram";
  return "app";
}

export function linkNavegadorExterno(url: string): string {
  if (detectarPlataforma() !== "android") return url;
  try {
    const alvo = new URL(url);
    return `intent://${alvo.host}${alvo.pathname}${alvo.search}#Intent;scheme=https;package=com.android.chrome;end`;
  } catch {
    return url;
  }
}

export function appInstalado(): boolean {
  if (typeof window === "undefined") return false;
  const navegador = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || navegador.standalone === true;
}

export function formatarData(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function mensagemConvite(info: InfoConvite, token: string): string {
  const linhas: string[] = [
    "Mensagem do Pelada Bem Bolada 📣",
    "",
    "*VOCÊ FOI CONVOCADO PARA A PELADA!*",
    "",
    `Grupo: *${info.grupo ?? "Pelada Bem Bolada"}*`,
  ];

  if (typeof info.membros === "number" && info.membros > 0) {
    linhas.push(`👥 ${info.membros} membros no grupo`);
  }

  if (info.proxima) {
    linhas.push("");
    linhas.push(`🗓️ Próxima: ${formatarData(info.proxima.data_hora)}`);
    linhas.push(`📍 ${info.proxima.local}`);
    linhas.push(
      `Vagas: ${info.proxima.vagas_goleiros} goleiros + ${info.proxima.vagas_linha} de linha`,
    );
  }

  linhas.push("");
  linhas.push("No app você confirma presença, vê a lista em tempo real e os times sorteados.");
  linhas.push("");
  linhas.push("👉 *Cadastro em 2 minutos:*");
  linhas.push(linkConvite(token));
  linhas.push("");
  linhas.push(
    "⚠️ Abra no Chrome ou Safari, não no navegador do WhatsApp — só assim o app instala na tela inicial.",
  );
  linhas.push("");
  linhas.push("_Seu pedido entra como pendente e o administrador aprova._");

  return linhas.join("\n");
}

export function linkWhatsApp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
