import type { ConfiguracoesGrupo, Listas, PeladaMeta } from "./pelada";
import { fimDoDia, limiteDe, valorDoJogador } from "./pelada";
import type { SorteioSnapshot } from "./sorteio";
import { abreviarPosicao } from "./sorteio";

export type TipoAviso = "vespera" | "prazo" | "times" | "proxima";
export type EstadoAviso = "agendado" | "disponivel" | "copiado" | "expirado" | "obsoleto";
export type TomAviso = "direto" | "animado" | "formal";
export type TamanhoAviso = "enxuto" | "completo";

export interface ConfigAvisos {
  horaVespera: number;
  antecedencia: number;
  horaProxima: number;
  tom: TomAviso;
  tamanho: TamanhoAviso;
  emojis: number;
  link: boolean;
  espera: boolean;
  estrelas: boolean;
  valores: boolean;
  assinatura: string;
  urlApp: string;
  variante: number;
}

export const CONFIG_PADRAO: ConfigAvisos = {
  horaVespera: 18,
  antecedencia: 60,
  horaProxima: 9,
  tom: "animado",
  tamanho: "completo",
  emojis: 2,
  link: true,
  espera: true,
  estrelas: true,
  valores: false,
  assinatura: "",
  urlApp: "",
  variante: 0,
};

export interface AvisoItem {
  id: string;
  peladaId: string;
  tipo: TipoAviso;
  titulo: string;
  resumo: string;
  abre: number;
  fecha: number;
  estado: EstadoAviso;
  copiadoEm: string | null;
  pelada: PeladaMeta;
  listas: Listas;
  sorteio: SorteioSnapshot | null;
  proxima: PeladaMeta | null;
  valores: ConfiguracoesGrupo | null;
}

export const ROTULO_TIPO: Record<TipoAviso, string> = {
  vespera: "Véspera · 18h",
  prazo: "Prazo chegando",
  times: "Lista fechada · times",
  proxima: "Próxima semana",
};

export const DESCRICAO_TIPO: Record<TipoAviso, string> = {
  vespera: "Avisa que a partida é amanhã",
  prazo: "Avisa que o limite está próximo",
  times: "Divulga somente quem está escalado",
  proxima: "Abre a lista da próxima partida da série",
};

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function dois(valor: number): string {
  return String(valor).padStart(2, "0");
}

function hora(data: Date): string {
  return `${dois(data.getHours())}:${dois(data.getMinutes())}`;
}

function dataCurta(iso: string, completa: boolean): string {
  const data = new Date(iso);
  const dia = DIAS[data.getDay()];
  const curto = DIAS_CURTOS[data.getDay()];
  return `${completa ? dia : curto}, ${dois(data.getDate())}/${dois(data.getMonth() + 1)}`;
}

export function janelaVespera(
  dataHora: string,
  horaVespera: number,
  antecedencia: number,
): { abre: number; fecha: number } {
  const partida = new Date(dataHora);
  const vespera = new Date(partida);
  vespera.setDate(vespera.getDate() - 1);
  vespera.setHours(horaVespera, 0, 0, 0);
  const fecha = new Date(partida);
  fecha.setMinutes(fecha.getMinutes() - 60 - antecedencia);
  return { abre: vespera.getTime(), fecha: fecha.getTime() };
}

export function janelaPrazo(
  dataHora: string,
  antecedencia: number,
): {
  abre: number;
  fecha: number;
} {
  const limite = limiteDe(dataHora).getTime();
  return { abre: limite - antecedencia * 60_000, fecha: limite };
}

export function janelaTimes(
  pelada: PeladaMeta,
  sorteio: SorteioSnapshot | null,
): {
  abre: number;
  fecha: number;
} {
  const marco = pelada.times_sorteados_em ?? sorteio?.geradoEm ?? null;
  const abre = marco ? new Date(marco).getTime() : limiteDe(pelada.data_hora).getTime();
  return { abre, fecha: fimDoDia(pelada.data_hora).getTime() };
}

export function janelaProxima(
  pelada: PeladaMeta,
  proxima: PeladaMeta | null,
  horaProxima: number,
  horaVespera: number,
  antecedencia: number,
): { abre: number; fecha: number } {
  const seguinte = new Date(pelada.data_hora);
  seguinte.setDate(seguinte.getDate() + 1);
  seguinte.setHours(horaProxima, 0, 0, 0);
  const fecha = proxima
    ? janelaVespera(proxima.data_hora, horaVespera, antecedencia).abre
    : seguinte.getTime() + 6 * 86_400_000;
  return { abre: seguinte.getTime(), fecha };
}

export function estadoDe(
  abre: number,
  fecha: number,
  agora: number,
  copiadoEm: string | null,
  obsoleto: boolean,
): EstadoAviso {
  if (copiadoEm) return "copiado";
  if (obsoleto) return "obsoleto";
  if (agora < abre) return "agendado";
  if (agora > fecha) return "expirado";
  return "disponivel";
}

export function contarLinha(listas: Listas): number {
  return listas.linha.filter((slot) => slot.tipo === "jogador").length;
}

export function contarGoleiros(listas: Listas): number {
  return listas.goleiros.filter((slot) => slot.tipo === "jogador").length;
}

function escolha(cfg: ConfigAvisos, opcoes: string[]): string {
  if (opcoes.length === 0) return "";
  return opcoes[Math.abs(cfg.variante) % opcoes.length];
}

function abertura(cfg: ConfigAvisos, emoji: string): string {
  return `Mensagem do Pelada Bem Bolada${cfg.emojis >= 1 ? ` ${emoji}` : ""}`;
}

function tituloVespera(cfg: ConfigAvisos): string {
  if (cfg.tom === "formal")
    return escolha(cfg, [
      "*PARTIDA CONFIRMADA PARA AMANHÃ*",
      "*CONVOCAÇÃO — PARTIDA DE AMANHÃ*",
      "*AMANHÃ: PARTIDA AGENDADA*",
    ]);
  if (cfg.tom === "direto")
    return escolha(cfg, ["*AMANHÃ TEM PELADA*", "*PELADA AMANHÃ*", "*AMANHÃ: PELADA*"]);
  return escolha(cfg, [
    "*AMANHÃ TEM PELADA! BORA!*",
    "*É AMANHÃ! PREPARA A CHUTEIRA*",
    "*AMANHÃ A BOLA ROLA!*",
  ]);
}

function tituloPrazo(cfg: ConfigAvisos, minutos: number): string {
  const tempo = minutos >= 60 ? `${Math.round(minutos / 60)} hora` : `${minutos} minutos`;
  if (cfg.tom === "formal")
    return escolha(cfg, [
      `*PRAZO DE CONFIRMAÇÃO ENCERRA EM ${tempo.toUpperCase()}*`,
      `*ÚLTIMA CHAMADA — ${tempo.toUpperCase()} RESTANTES*`,
    ]);
  if (cfg.tom === "direto")
    return escolha(cfg, [
      `*FALTA ${tempo.toUpperCase()} PARA FECHAR*`,
      `*${tempo.toUpperCase()} E FECHA*`,
    ]);
  return escolha(cfg, [
    `*FALTA ${tempo.toUpperCase()} PARA FECHAR A LISTA!*`,
    `*CORRE QUE FALTA ${tempo.toUpperCase()}!*`,
    `*${tempo.toUpperCase()} PARA DAR O NOME!*`,
  ]);
}

function tituloTimes(cfg: ConfigAvisos): string {
  if (cfg.tom === "formal")
    return escolha(cfg, ["*LISTA ENCERRADA E TIMES DEFINIDOS*", "*ESCALAÇÃO OFICIAL DEFINIDA*"]);
  if (cfg.tom === "direto")
    return escolha(cfg, ["*LISTA FECHADA · TIMES SORTEADOS*", "*TIMES DEFINIDOS*"]);
  return escolha(cfg, [
    "*LISTA FECHADA E TIMES SORTEADOS!*",
    "*SAIU A ESCALAÇÃO!*",
    "*TIMES NA MÃO. BORA JOGAR!*",
  ]);
}

function tituloProxima(cfg: ConfigAvisos): string {
  if (cfg.tom === "formal")
    return escolha(cfg, ["*LISTA DA PRÓXIMA PARTIDA DISPONÍVEL*", "*ABERTA A PRÓXIMA CONVOCAÇÃO*"]);
  if (cfg.tom === "direto")
    return escolha(cfg, ["*LISTA DA PRÓXIMA SEMANA ABERTA*", "*PRÓXIMA SEMANA LIBERADA*"]);
  return escolha(cfg, [
    "*A LISTA DA PRÓXIMA SEMANA JÁ ESTÁ ABERTA!*",
    "*COMEÇOU DE NOVO! LISTA ABERTA*",
    "*PRÓXIMA RODADA LIBERADA. CONFIRMA AÍ*",
  ]);
}

function linhaVagas(pelada: PeladaMeta, cfg: ConfigAvisos): string {
  const marca = cfg.emojis >= 3 ? "🧤 " : "";
  return `${marca}${pelada.vagas_goleiros} goleiros + ${pelada.vagas_linha} de linha`;
}

function rodape(mensagem: string[], cfg: ConfigAvisos): string {
  if (cfg.link && cfg.urlApp) {
    mensagem.push("");
    mensagem.push(cfg.urlApp);
  }
  if (cfg.assinatura.trim()) {
    mensagem.push("");
    mensagem.push(`_${cfg.assinatura.trim()}_`);
  }
  return mensagem.join("\n");
}

function mensagemVespera(item: AvisoItem, cfg: ConfigAvisos): string {
  const p = item.pelada;
  const completa = cfg.tamanho === "completo";
  const limite = hora(limiteDe(p.data_hora));
  const corpo: string[] = [abertura(cfg, "⚽"), "", tituloVespera(cfg), ""];

  corpo.push(
    `${cfg.emojis >= 2 ? "🗓️ " : ""}${dataCurta(p.data_hora, completa)} às ${hora(new Date(p.data_hora))}`,
  );
  corpo.push(`${cfg.emojis >= 2 ? "📍 " : ""}${p.local}`);
  corpo.push("");
  corpo.push(`Vagas: ${linhaVagas(p, cfg)}`);
  corpo.push(`${cfg.emojis >= 2 ? "⏰ " : ""}Confirmações até *${limite}*`);

  if (completa) {
    const total = contarGoleiros(item.listas) + contarLinha(item.listas);
    corpo.push(`Confirmados até agora: ${total}`);
  }

  if (cfg.valores && p.valor_por_jogador > 0) {
    const valor = valorDoJogador("mensalista", item.valores, p.valor_por_jogador);
    corpo.push(`${cfg.emojis >= 3 ? "💰 " : ""}Mensalista: R$ ${valor.toFixed(2)}`);
  }

  if (completa) {
    corpo.push("");
    corpo.push("_Mensalista: sua vaga é garantida, mas confirme._");
    corpo.push("_Avulso: entre na fila — mensalista que falta libera vaga._");
    corpo.push("_Só joga quem entrar na lista oficial. Não há banco nem revezamento._");
  }

  return rodape(corpo, cfg);
}

function mensagemPrazo(item: AvisoItem, cfg: ConfigAvisos): string {
  const p = item.pelada;
  const completa = cfg.tamanho === "completo";
  const limite = hora(limiteDe(p.data_hora));
  const goleiros = contarGoleiros(item.listas);
  const linha = contarLinha(item.listas);
  const espera = item.listas.esperaLinha.length + item.listas.esperaGoleiros.length;

  const corpo: string[] = [
    abertura(cfg, "⏰"),
    "",
    tituloPrazo(cfg, cfg.antecedencia),
    "",
    `Prazo encerra às *${limite}*.`,
    "",
    `${cfg.emojis >= 3 ? "🧤 " : ""}Goleiros: ${goleiros}/${p.vagas_goleiros}`,
    `${cfg.emojis >= 3 ? "👟 " : ""}Linha: ${linha}/${p.vagas_linha}`,
  ];

  if (cfg.espera) {
    corpo.push(`${cfg.emojis >= 2 ? "⏳ " : ""}Na fila: ${espera}`);
    if (completa && item.listas.esperaLinha.length > 0) {
      const nomes = item.listas.esperaLinha
        .slice(0, 6)
        .map((jogador, posicao) => `${posicao + 1}. ${jogador.nome}`);
      corpo.push("");
      corpo.push("_Fila de linha (ainda não escalados):_");
      corpo.push(...nomes);
    }
  }

  const faltam = Math.max(0, p.vagas_linha - linha);
  if (completa) {
    corpo.push("");
    if (faltam > 0) {
      corpo.push(
        `${cfg.emojis >= 2 ? "🔓 " : ""}Faltam ${faltam} na linha. Mensalista que não vai: confirme *ausência* e libere a vaga.`,
      );
    } else {
      corpo.push("Linha completa. Mensalista que não vai: confirme *ausência*.");
    }
    corpo.push("_Quem não entrar na lista quando fechar não joga — sem banco nem revezamento._");
  }

  return rodape(corpo, cfg);
}

function mensagemTimes(item: AvisoItem, cfg: ConfigAvisos): string {
  const p = item.pelada;
  const sorteio = item.sorteio;
  const completa = cfg.tamanho === "completo";
  const corpo: string[] = [abertura(cfg, "🎲"), "", tituloTimes(cfg), ""];

  corpo.push(
    `${cfg.emojis >= 2 ? "⚽ " : ""}${dataCurta(p.data_hora, completa)} às ${hora(new Date(p.data_hora))}`,
  );
  corpo.push(`${cfg.emojis >= 3 ? "📍 " : ""}${p.local}`);

  if (!sorteio) {
    corpo.push("");
    corpo.push("Times ainda não sorteados.");
    return rodape(corpo, cfg);
  }

  corpo.push("");
  corpo.push("━━━━━━━━━━━━");

  const marcas = ["🔵", "🔴", "🟢", "🟡", "🟣", "🟠", "⚪", "🟤"];

  sorteio.times.forEach((time, indice) => {
    corpo.push("");
    const marca = cfg.emojis >= 2 ? `${marcas[indice % marcas.length]} ` : "";
    const media =
      cfg.estrelas && time.jogadores.length > 0 ? ` — ${time.mediaEstrelas.toFixed(1)} ★` : "";
    corpo.push(`${marca}*${time.rotulo.toUpperCase()}*${media}`);
    for (const jogador of time.jogadores) {
      const posicao = completa ? ` (${abreviarPosicao(jogador.posicao)})` : "";
      corpo.push(`• ${jogador.nome}${posicao}`);
    }
  });

  if (sorteio.goleiros.length > 0) {
    corpo.push("");
    corpo.push(`${cfg.emojis >= 2 ? "🧤 " : ""}*GOLEIROS* (fixos)`);
    for (const goleiro of sorteio.goleiros) {
      corpo.push(`• ${goleiro.nome}`);
    }
  }

  const escalados =
    sorteio.goleiros.length + sorteio.times.reduce((soma, time) => soma + time.jogadores.length, 0);
  const vagas = p.vagas_goleiros + p.vagas_linha;

  corpo.push("");
  corpo.push(`Escalados: *${escalados}/${vagas}*`);

  if (cfg.estrelas && completa) {
    corpo.push(`Equilíbrio: Δ ${sorteio.equilibrio.toFixed(1)} ★ entre os times`);
  }

  corpo.push("");
  corpo.push(
    `${cfg.emojis >= 2 ? "⚠️ " : ""}*Só joga quem está na lista acima.* Não há banco nem revezamento.`,
  );

  if (cfg.valores && p.valor_por_jogador > 0) {
    corpo.push("");
    corpo.push(`${cfg.emojis >= 3 ? "💰 " : ""}Acertar com o admin antes do jogo.`);
  }

  return rodape(corpo, cfg);
}

function mensagemProxima(item: AvisoItem, cfg: ConfigAvisos): string {
  const alvo = item.proxima;
  const completa = cfg.tamanho === "completo";
  if (!alvo) return abertura(cfg, "📅");

  const corpo: string[] = [abertura(cfg, "📅"), "", tituloProxima(cfg), ""];

  corpo.push(
    `${cfg.emojis >= 2 ? "🗓️ " : ""}${dataCurta(alvo.data_hora, completa)} às ${hora(new Date(alvo.data_hora))}`,
  );
  corpo.push(`${cfg.emojis >= 2 ? "📍 " : ""}${alvo.local}`);
  corpo.push("");
  corpo.push(`Vagas: ${linhaVagas(alvo, cfg)}`);
  corpo.push(`${cfg.emojis >= 2 ? "⏰ " : ""}Confirmações até *${hora(limiteDe(alvo.data_hora))}*`);

  if (completa) {
    corpo.push("");
    corpo.push(
      cfg.tom === "formal"
        ? "_Registre sua presença ou ausência no aplicativo._"
        : "_Quem confirma primeiro, entra primeiro. Bora!_",
    );
    corpo.push("_Só joga quem entrar na lista oficial. Não há banco nem revezamento._");
  }

  return rodape(corpo, cfg);
}

export function montarMensagem(item: AvisoItem, cfg: ConfigAvisos): string {
  if (item.tipo === "vespera") return mensagemVespera(item, cfg);
  if (item.tipo === "prazo") return mensagemPrazo(item, cfg);
  if (item.tipo === "times") return mensagemTimes(item, cfg);
  return mensagemProxima(item, cfg);
}

export type PedacoTipo = "texto" | "negrito" | "italico" | "riscado" | "mono" | "link";

export interface Pedaco {
  chave: string;
  tipo: PedacoTipo;
  valor: string;
}

export interface LinhaPrevia {
  chave: string;
  pedacos: Pedaco[];
}

const PADRAO = /(\*[^*\n]+\*)|(_[^_\n]+_)|(~[^~\n]+~)|(```[\s\S]+?```)|(https?:\/\/[^\s]+)/g;

function chaveDe(base: string, vistos: Map<string, number>): string {
  const quantidade = (vistos.get(base) ?? 0) + 1;
  vistos.set(base, quantidade);
  return `${base}#${quantidade}`;
}

function pedacosDaLinha(linha: string, vistosLinha: Map<string, number>): Pedaco[] {
  const pedacos: Pedaco[] = [];
  const vistos = new Map<string, number>();
  let cursor = 0;
  PADRAO.lastIndex = 0;

  for (let achado = PADRAO.exec(linha); achado !== null; achado = PADRAO.exec(linha)) {
    if (achado.index > cursor) {
      const valor = linha.slice(cursor, achado.index);
      pedacos.push({ chave: chaveDe(`t:${valor}`, vistos), tipo: "texto", valor });
    }
    const bruto = achado[0];
    let tipo: PedacoTipo = "texto";
    let valor = bruto;

    if (bruto.startsWith("```")) {
      tipo = "mono";
      valor = bruto.slice(3, -3);
    } else if (bruto.startsWith("*")) {
      tipo = "negrito";
      valor = bruto.slice(1, -1);
    } else if (bruto.startsWith("_")) {
      tipo = "italico";
      valor = bruto.slice(1, -1);
    } else if (bruto.startsWith("~")) {
      tipo = "riscado";
      valor = bruto.slice(1, -1);
    } else if (bruto.startsWith("http")) {
      tipo = "link";
    }

    pedacos.push({ chave: chaveDe(`${tipo}:${valor}`, vistos), tipo, valor });
    cursor = achado.index + bruto.length;
  }

  if (cursor < linha.length) {
    const valor = linha.slice(cursor);
    pedacos.push({ chave: chaveDe(`t:${valor}`, vistos), tipo: "texto", valor });
  }

  if (pedacos.length === 0) {
    pedacos.push({ chave: chaveDe("vazio", vistosLinha), tipo: "texto", valor: "" });
  }

  return pedacos;
}

export function parsePrevia(texto: string): LinhaPrevia[] {
  const vistos = new Map<string, number>();
  return texto.split("\n").map((linha) => ({
    chave: chaveDe(`l:${linha}`, vistos),
    pedacos: pedacosDaLinha(linha, vistos),
  }));
}

export function linkWhatsApp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

export function tempoRelativo(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const dias = Math.floor(total / 86400);
  const horas = Math.floor((total % 86400) / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const segundos = total % 60;
  if (dias > 0) return `${dias}d ${horas}h`;
  if (horas > 0) return `${horas}h ${dois(minutos)}min`;
  if (minutos > 0) return `${minutos}min ${dois(segundos)}s`;
  return `${segundos}s`;
}
