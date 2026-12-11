import type { Categoria, JogadorRegistro } from "./pelada";

export const NOTA_PADRAO = 6;
export const NOTA_MAXIMA = 10;

const PESO_NOTAS = 100;
const PESO_POSICAO = 56;
const PESO_HISTORICO = 8;
const REINICIOS = 36;
const PASSOS_REFINO = 24;
const TOLERANCIA = 60;

export type MapaNotas = Record<string, number>;
export type MapaHistorico = Record<string, number>;

export interface JogadorTime {
  id: string;
  usuario_id: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
}

export interface TimeSorteado {
  id: string;
  rotulo: string;
  jogadores: JogadorTime[];
  totalNotas: number;
  mediaNotas: number;
  posicoes: Record<string, number>;
}

export interface SorteioSnapshot {
  geradoEm: string;
  semente: number;
  quantidadeTimes: number;
  mediaGeral: number;
  equilibrio: number;
  assinatura: string;
  times: TimeSorteado[];
  goleiros: JogadorTime[];
}

export interface OpcoesSorteio {
  semente?: number;
  evitarAssinaturas?: string[];
}

interface EstadoTime {
  jogadores: JogadorRegistro[];
  total: number;
  posicoes: Record<string, number>;
}

const ORDEM_POSICAO: Record<string, number> = {
  Goleiro: 0,
  Defesa: 1,
  "Meio-Campo": 2,
  Ataque: 3,
  Curinga: 4,
};

export function formatarNota(valor: number): string {
  return valor.toFixed(1).replace(".", ",");
}

export function abreviarPosicao(posicao: string): string {
  if (posicao === "Goleiro") return "GOL";
  if (posicao === "Defesa") return "DEF";
  if (posicao === "Meio-Campo") return "MEI";
  if (posicao === "Ataque") return "ATA";
  return "CUR";
}

export function chavePar(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function notaDe(usuarioId: string, notas: MapaNotas): number {
  const valor = notas[usuarioId];
  if (typeof valor !== "number" || Number.isNaN(valor) || valor < 0) return NOTA_PADRAO;
  return Math.min(NOTA_MAXIMA, valor);
}

export function assinaturaDeTimes(times: { jogadores: { usuario_id: string }[] }[]): string {
  return times
    .map((time) =>
      time.jogadores
        .map((jogador) => jogador.usuario_id)
        .sort()
        .join(","),
    )
    .sort()
    .join("|");
}

function aleatorio(): number {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return buffer[0];
}

function criarRandom(semente: number): () => number {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let valor = estado;
    valor = Math.imul(valor ^ (valor >>> 15), valor | 1);
    valor ^= valor + Math.imul(valor ^ (valor >>> 7), valor | 61);
    return ((valor ^ (valor >>> 14)) >>> 0) / 4294967296;
  };
}

function embaralhar<T>(itens: T[], random: () => number): T[] {
  const copia = [...itens];
  for (let indice = copia.length - 1; indice > 0; indice -= 1) {
    const alvo = Math.floor(random() * (indice + 1));
    const atual = copia[indice];
    copia[indice] = copia[alvo];
    copia[alvo] = atual;
  }
  return copia;
}

function capacidades(total: number, grupos: number): number[] {
  const base = Math.floor(total / grupos);
  const resto = total % grupos;
  const resultado: number[] = [];
  for (let indice = 0; indice < grupos; indice += 1) {
    resultado.push(base + (indice < resto ? 1 : 0));
  }
  return resultado;
}

function alvosPorPosicao(jogadores: JogadorRegistro[], grupos: number): Record<string, number> {
  const contagem: Record<string, number> = {};
  for (const jogador of jogadores) {
    contagem[jogador.posicao] = (contagem[jogador.posicao] ?? 0) + 1;
  }
  const alvos: Record<string, number> = {};
  for (const [posicao, quantidade] of Object.entries(contagem)) {
    alvos[posicao] = quantidade / grupos;
  }
  return alvos;
}

function recalcular(estado: EstadoTime, notas: MapaNotas): void {
  let total = 0;
  const posicoes: Record<string, number> = {};
  for (const jogador of estado.jogadores) {
    total += notaDe(jogador.usuario_id, notas);
    posicoes[jogador.posicao] = (posicoes[jogador.posicao] ?? 0) + 1;
  }
  estado.total = total;
  estado.posicoes = posicoes;
}

function repeticaoCom(
  estado: EstadoTime,
  jogador: JogadorRegistro,
  historico: MapaHistorico,
): number {
  let soma = 0;
  for (const outro of estado.jogadores) {
    soma += historico[chavePar(jogador.usuario_id, outro.usuario_id)] ?? 0;
  }
  return soma;
}

function custoInserir(
  estado: EstadoTime,
  jogador: JogadorRegistro,
  notas: MapaNotas,
  historico: MapaHistorico,
  alvos: Record<string, number>,
  ruido: number,
): number {
  const novoTotal = estado.total + notaDe(jogador.usuario_id, notas);
  const atual = estado.posicoes[jogador.posicao] ?? 0;
  const alvo = alvos[jogador.posicao] ?? 0;
  const excesso = Math.max(0, atual + 1 - alvo);
  return (
    PESO_NOTAS * novoTotal +
    PESO_POSICAO * excesso * excesso +
    PESO_HISTORICO * repeticaoCom(estado, jogador, historico) +
    ruido
  );
}

function objetivo(
  estados: EstadoTime[],
  historico: MapaHistorico,
  alvos: Record<string, number>,
): number {
  const grupos = estados.length;
  if (grupos === 0) return 0;

  let somaTotais = 0;
  for (const estado of estados) somaTotais += estado.total;
  const media = somaTotais / grupos;

  let variancia = 0;
  for (const estado of estados) variancia += (estado.total - media) ** 2;

  let posicional = 0;
  for (const estado of estados) {
    for (const [posicao, quantidade] of Object.entries(estado.posicoes)) {
      posicional += Math.max(0, quantidade - (alvos[posicao] ?? 0)) ** 2;
    }
  }

  let repeticao = 0;
  for (const estado of estados) {
    const jogadores = estado.jogadores;
    for (let a = 0; a < jogadores.length; a += 1) {
      for (let b = a + 1; b < jogadores.length; b += 1) {
        repeticao += historico[chavePar(jogadores[a].usuario_id, jogadores[b].usuario_id)] ?? 0;
      }
    }
  }

  return PESO_NOTAS * variancia + PESO_POSICAO * posicional + PESO_HISTORICO * repeticao;
}

function refinar(
  estados: EstadoTime[],
  notas: MapaNotas,
  historico: MapaHistorico,
  alvos: Record<string, number>,
): number {
  let melhor = objetivo(estados, historico, alvos);

  for (let passo = 0; passo < PASSOS_REFINO; passo += 1) {
    let houveMelhora = false;

    for (let a = 0; a < estados.length; a += 1) {
      for (let b = a + 1; b < estados.length; b += 1) {
        const timeA = estados[a];
        const timeB = estados[b];

        for (let i = 0; i < timeA.jogadores.length; i += 1) {
          for (let j = 0; j < timeB.jogadores.length; j += 1) {
            const jogadorA = timeA.jogadores[i];
            const jogadorB = timeB.jogadores[j];
            if (jogadorA.usuario_id === jogadorB.usuario_id) continue;

            timeA.jogadores[i] = jogadorB;
            timeB.jogadores[j] = jogadorA;
            recalcular(timeA, notas);
            recalcular(timeB, notas);

            const valor = objetivo(estados, historico, alvos);
            if (valor < melhor - 1e-9) {
              melhor = valor;
              houveMelhora = true;
            } else {
              timeA.jogadores[i] = jogadorA;
              timeB.jogadores[j] = jogadorB;
              recalcular(timeA, notas);
              recalcular(timeB, notas);
            }
          }
        }
      }
    }

    if (!houveMelhora) break;
  }

  return melhor;
}

function ordenarParaExibicao(a: JogadorRegistro, b: JogadorRegistro): number {
  const ordemA = ORDEM_POSICAO[a.posicao] ?? 9;
  const ordemB = ORDEM_POSICAO[b.posicao] ?? 9;
  if (ordemA !== ordemB) return ordemA - ordemB;
  return a.nome.localeCompare(b.nome, "pt-BR");
}

function paraJogadorTime(jogador: JogadorRegistro): JogadorTime {
  return {
    id: jogador.id,
    usuario_id: jogador.usuario_id,
    nome: jogador.nome,
    posicao: jogador.posicao,
    categoria: jogador.categoria,
  };
}

function tempoConfirmacao(jogador: JogadorRegistro): number {
  if (!jogador.confirmou_em) return Number.MAX_SAFE_INTEGER;
  const valor = new Date(jogador.confirmou_em).getTime();
  return Number.isNaN(valor) ? Number.MAX_SAFE_INTEGER : valor;
}

export function construirHistorico(snapshots: SorteioSnapshot[]): MapaHistorico {
  const mapa: MapaHistorico = {};
  for (const snapshot of snapshots) {
    for (const time of snapshot.times) {
      const ids = time.jogadores.map((jogador) => jogador.usuario_id);
      for (let a = 0; a < ids.length; a += 1) {
        for (let b = a + 1; b < ids.length; b += 1) {
          const chave = chavePar(ids[a], ids[b]);
          mapa[chave] = (mapa[chave] ?? 0) + 1;
        }
      }
    }
  }
  return mapa;
}

export function sortearTimes(
  presentes: JogadorRegistro[],
  quantidadeTimes: number,
  notas: MapaNotas,
  historico: MapaHistorico,
  opcoes: OpcoesSorteio = {},
): SorteioSnapshot {
  const grupos = Math.min(8, Math.max(2, Math.floor(quantidadeTimes) || 2));
  const evitar = new Set(opcoes.evitarAssinaturas ?? []);

  const goleiros = presentes
    .filter((jogador) => jogador.posicao === "Goleiro")
    .sort((a, b) => tempoConfirmacao(a) - tempoConfirmacao(b));
  const linha = presentes.filter((jogador) => jogador.posicao !== "Goleiro");

  const sementeBase = opcoes.semente ?? aleatorio();
  const limites = capacidades(linha.length, grupos);
  const alvos = alvosPorPosicao(linha, grupos);

  interface Candidato {
    estados: EstadoTime[];
    valor: number;
    assinatura: string;
    semente: number;
  }

  const candidatos: Candidato[] = [];

  for (let tentativa = 0; tentativa < REINICIOS; tentativa += 1) {
    const sementeTentativa = (sementeBase + tentativa * 7919) >>> 0;
    const random = criarRandom(sementeTentativa);

    const fila = embaralhar(linha, random).sort(
      (a, b) => notaDe(b.usuario_id, notas) - notaDe(a.usuario_id, notas),
    );

    const estados: EstadoTime[] = [];
    for (let indice = 0; indice < grupos; indice += 1) {
      estados.push({ jogadores: [], total: 0, posicoes: {} });
    }

    for (const jogador of fila) {
      let escolhido = -1;
      let menorCusto = Number.POSITIVE_INFINITY;
      const ruido = random() * 6;

      for (let indice = 0; indice < grupos; indice += 1) {
        if (estados[indice].jogadores.length >= limites[indice]) continue;
        const custo = custoInserir(estados[indice], jogador, notas, historico, alvos, ruido);
        if (custo < menorCusto) {
          menorCusto = custo;
          escolhido = indice;
        }
      }

      if (escolhido < 0) continue;
      estados[escolhido].jogadores.push(jogador);
      recalcular(estados[escolhido], notas);
    }

    const valor = refinar(estados, notas, historico, alvos);
    const assinatura = assinaturaDeTimes(estados);
    if (!candidatos.some((candidato) => candidato.assinatura === assinatura)) {
      candidatos.push({ estados, valor, assinatura, semente: sementeTentativa });
    }
  }

  if (candidatos.length === 0) {
    const vazios: EstadoTime[] = [];
    for (let indice = 0; indice < grupos; indice += 1) {
      vazios.push({ jogadores: [], total: 0, posicoes: {} });
    }
    candidatos.push({ estados: vazios, valor: 0, assinatura: "", semente: sementeBase });
  }

  const melhorValor = candidatos.reduce(
    (menor, c) => Math.min(menor, c.valor),
    Number.POSITIVE_INFINITY,
  );
  const bons = candidatos.filter((c) => c.valor <= melhorValor + TOLERANCIA);
  const ineditos = bons.filter((c) => !evitar.has(c.assinatura));
  const pool = ineditos.length > 0 ? ineditos : bons;
  const escolhido = pool[aleatorio() % pool.length];

  const times: TimeSorteado[] = escolhido.estados.map((estado, indice) => {
    const ordenados = [...estado.jogadores].sort(ordenarParaExibicao);
    const total = ordenados.reduce((soma, jogador) => soma + notaDe(jogador.usuario_id, notas), 0);
    const posicoes: Record<string, number> = {};
    for (const jogador of ordenados) {
      posicoes[jogador.posicao] = (posicoes[jogador.posicao] ?? 0) + 1;
    }
    return {
      id: `time-${indice + 1}`,
      rotulo: `Time ${indice + 1}`,
      jogadores: ordenados.map(paraJogadorTime),
      totalNotas: total,
      mediaNotas: ordenados.length > 0 ? total / ordenados.length : 0,
      posicoes,
    };
  });

  const totais = times.map((time) => time.totalNotas);
  const equilibrio = totais.length > 0 ? Math.max(...totais) - Math.min(...totais) : 0;
  const somaLinha = linha.reduce((soma, jogador) => soma + notaDe(jogador.usuario_id, notas), 0);

  return {
    geradoEm: new Date().toISOString(),
    semente: escolhido.semente,
    quantidadeTimes: grupos,
    mediaGeral: linha.length > 0 ? somaLinha / linha.length : 0,
    equilibrio,
    assinatura: escolhido.assinatura,
    times,
    goleiros: goleiros.map(paraJogadorTime),
  };
}

function comoRegistro(valor: unknown): Record<string, unknown> | null {
  if (valor && typeof valor === "object" && !Array.isArray(valor)) {
    return valor as Record<string, unknown>;
  }
  return null;
}

function texto(valor: unknown, padrao: string): string {
  return typeof valor === "string" && valor.length > 0 ? valor : padrao;
}

function numero(valor: unknown, padrao: number): number {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : padrao;
}

function categoria(valor: unknown): Categoria {
  if (valor === "mensalista" || valor === "premium") return valor;
  return "comum";
}

function lerJogador(valor: unknown): JogadorTime | null {
  const registro = comoRegistro(valor);
  if (!registro) return null;
  const usuarioId = texto(registro.usuario_id, "");
  if (!usuarioId) return null;
  return {
    id: texto(registro.id, usuarioId),
    usuario_id: usuarioId,
    nome: texto(registro.nome, "Jogador"),
    posicao: texto(registro.posicao, "Curinga"),
    categoria: categoria(registro.categoria),
  };
}

export function restaurarSnapshot(valor: unknown): SorteioSnapshot | null {
  const raiz = comoRegistro(valor);
  if (!raiz || !Array.isArray(raiz.times)) return null;

  const times: TimeSorteado[] = [];

  for (const itemBruto of raiz.times) {
    const item = comoRegistro(itemBruto);
    if (!item || !Array.isArray(item.jogadores)) continue;

    const jogadores: JogadorTime[] = [];
    for (const jogadorBruto of item.jogadores) {
      const jogador = lerJogador(jogadorBruto);
      if (jogador) jogadores.push(jogador);
    }

    const posicoes: Record<string, number> = {};
    const posicoesBrutas = comoRegistro(item.posicoes);
    if (posicoesBrutas) {
      for (const [posicao, quantidade] of Object.entries(posicoesBrutas)) {
        posicoes[posicao] = numero(quantidade, 0);
      }
    } else {
      for (const jogador of jogadores) {
        posicoes[jogador.posicao] = (posicoes[jogador.posicao] ?? 0) + 1;
      }
    }

    const legado = typeof item.mediaEstrelas === "number";
    const totalPadrao = legado ? numero(item.totalEstrelas, 0) * 2 : 0;
    const total = numero(item.totalNotas, totalPadrao);
    const mediaPadrao = legado
      ? numero(item.mediaEstrelas, 0) * 2
      : jogadores.length > 0
        ? total / jogadores.length
        : 0;

    times.push({
      id: texto(item.id, `time-${times.length + 1}`),
      rotulo: texto(item.rotulo, `Time ${times.length + 1}`),
      jogadores,
      totalNotas: total,
      mediaNotas: numero(item.mediaNotas, mediaPadrao),
      posicoes,
    });
  }

  if (times.length === 0) return null;

  const goleiros: JogadorTime[] = [];
  if (Array.isArray(raiz.goleiros)) {
    for (const goleiroBruto of raiz.goleiros) {
      const goleiro = lerJogador(goleiroBruto);
      if (goleiro) goleiros.push(goleiro);
    }
  }

  const totais = times.map((time) => time.totalNotas);
  const legadoGeral = typeof raiz.mediaGeral === "number" && !("assinatura" in raiz);

  return {
    geradoEm: texto(raiz.geradoEm, new Date().toISOString()),
    semente: numero(raiz.semente, 0),
    quantidadeTimes: numero(raiz.quantidadeTimes, times.length),
    mediaGeral: legadoGeral ? numero(raiz.mediaGeral, 0) * 2 : numero(raiz.mediaGeral, 0),
    equilibrio: numero(raiz.equilibrio, Math.max(...totais) - Math.min(...totais)),
    assinatura: texto(raiz.assinatura, assinaturaDeTimes(times)),
    times,
    goleiros,
  };
}
