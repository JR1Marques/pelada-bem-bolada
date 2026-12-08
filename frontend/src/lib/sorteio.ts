import type { Categoria, JogadorRegistro } from "./pelada";

export const ESTRELA_PADRAO = 3;

const PESO_ESTRELAS = 100;
const PESO_POSICAO = 14;
const PESO_HISTORICO = 2;
const REINICIOS = 12;
const PASSOS_REFINO = 30;

export type MapaEstrelas = Record<string, number>;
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
  totalEstrelas: number;
  mediaEstrelas: number;
  posicoes: Record<string, number>;
}

export interface SorteioSnapshot {
  geradoEm: string;
  semente: number;
  quantidadeTimes: number;
  mediaGeral: number;
  equilibrio: number;
  times: TimeSorteado[];
  goleiros: JogadorTime[];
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

export function estrelaDe(usuarioId: string, estrelas: MapaEstrelas): number {
  const valor = estrelas[usuarioId];
  if (typeof valor !== "number" || Number.isNaN(valor) || valor <= 0) return ESTRELA_PADRAO;
  return valor;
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

function recalcular(estado: EstadoTime, estrelas: MapaEstrelas): void {
  let total = 0;
  const posicoes: Record<string, number> = {};
  for (const jogador of estado.jogadores) {
    total += estrelaDe(jogador.usuario_id, estrelas);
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
  estrelas: MapaEstrelas,
  historico: MapaHistorico,
  alvos: Record<string, number>,
): number {
  const novoTotal = estado.total + estrelaDe(jogador.usuario_id, estrelas);
  const atual = estado.posicoes[jogador.posicao] ?? 0;
  const alvo = alvos[jogador.posicao] ?? 0;
  const excesso = Math.max(0, atual + 1 - alvo);
  return (
    PESO_ESTRELAS * novoTotal +
    PESO_POSICAO * excesso * excesso +
    PESO_HISTORICO * repeticaoCom(estado, jogador, historico)
  );
}

function objetivo(
  estados: EstadoTime[],
  estrelas: MapaEstrelas,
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
      const alvo = alvos[posicao] ?? 0;
      posicional += Math.max(0, quantidade - alvo) ** 2;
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

  void estrelas;
  return PESO_ESTRELAS * variancia + PESO_POSICAO * posicional + PESO_HISTORICO * repeticao;
}

function refinar(
  estados: EstadoTime[],
  estrelas: MapaEstrelas,
  historico: MapaHistorico,
  alvos: Record<string, number>,
): number {
  let melhor = objetivo(estados, estrelas, historico, alvos);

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
            recalcular(timeA, estrelas);
            recalcular(timeB, estrelas);

            const valor = objetivo(estados, estrelas, historico, alvos);
            if (valor < melhor - 1e-9) {
              melhor = valor;
              houveMelhora = true;
            } else {
              timeA.jogadores[i] = jogadorA;
              timeB.jogadores[j] = jogadorB;
              recalcular(timeA, estrelas);
              recalcular(timeB, estrelas);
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
  estrelas: MapaEstrelas,
  historico: MapaHistorico,
  semente?: number,
): SorteioSnapshot {
  const grupos = Math.min(8, Math.max(2, Math.floor(quantidadeTimes) || 2));

  const goleiros = presentes
    .filter((jogador) => jogador.posicao === "Goleiro")
    .sort((a, b) => tempoConfirmacao(a) - tempoConfirmacao(b));

  const linha = presentes.filter((jogador) => jogador.posicao !== "Goleiro");

  const sementeBase = semente ?? Math.floor(Math.random() * 2147483647);
  const limites = capacidades(linha.length, grupos);
  const alvos = alvosPorPosicao(linha, grupos);

  let melhorEstados: EstadoTime[] | null = null;
  let melhorValor = Number.POSITIVE_INFINITY;
  let melhorSemente = sementeBase;

  for (let tentativa = 0; tentativa < REINICIOS; tentativa += 1) {
    const sementeTentativa = (sementeBase + tentativa * 7919) >>> 0;
    const random = criarRandom(sementeTentativa);

    const fila = embaralhar(linha, random).sort(
      (a, b) => estrelaDe(b.usuario_id, estrelas) - estrelaDe(a.usuario_id, estrelas),
    );

    const estados: EstadoTime[] = [];
    for (let indice = 0; indice < grupos; indice += 1) {
      estados.push({ jogadores: [], total: 0, posicoes: {} });
    }

    for (const jogador of fila) {
      let escolhido = -1;
      let menorCusto = Number.POSITIVE_INFINITY;

      for (let indice = 0; indice < grupos; indice += 1) {
        if (estados[indice].jogadores.length >= limites[indice]) continue;
        const custo = custoInserir(estados[indice], jogador, estrelas, historico, alvos);
        if (custo < menorCusto) {
          menorCusto = custo;
          escolhido = indice;
        }
      }

      if (escolhido < 0) continue;
      estados[escolhido].jogadores.push(jogador);
      recalcular(estados[escolhido], estrelas);
    }

    const valor = refinar(estados, estrelas, historico, alvos);
    if (valor < melhorValor) {
      melhorValor = valor;
      melhorEstados = estados;
      melhorSemente = sementeTentativa;
    }
  }

  const estadosFinais = melhorEstados ?? [];

  const times: TimeSorteado[] = estadosFinais.map((estado, indice) => {
    const ordenados = [...estado.jogadores].sort(ordenarParaExibicao);
    const total = ordenados.reduce(
      (soma, jogador) => soma + estrelaDe(jogador.usuario_id, estrelas),
      0,
    );
    const posicoes: Record<string, number> = {};
    for (const jogador of ordenados) {
      posicoes[jogador.posicao] = (posicoes[jogador.posicao] ?? 0) + 1;
    }
    return {
      id: `time-${indice + 1}`,
      rotulo: `Time ${indice + 1}`,
      jogadores: ordenados.map(paraJogadorTime),
      totalEstrelas: total,
      mediaEstrelas: ordenados.length > 0 ? total / ordenados.length : 0,
      posicoes,
    };
  });

  const totais = times.map((time) => time.totalEstrelas);
  const equilibrio = totais.length > 0 ? Math.max(...totais) - Math.min(...totais) : 0;
  const somaLinha = linha.reduce(
    (soma, jogador) => soma + estrelaDe(jogador.usuario_id, estrelas),
    0,
  );

  return {
    geradoEm: new Date().toISOString(),
    semente: melhorSemente,
    quantidadeTimes: grupos,
    mediaGeral: linha.length > 0 ? somaLinha / linha.length : 0,
    equilibrio,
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

    const total = numero(item.totalEstrelas, 0);
    times.push({
      id: texto(item.id, `time-${times.length + 1}`),
      rotulo: texto(item.rotulo, `Time ${times.length + 1}`),
      jogadores,
      totalEstrelas: total,
      mediaEstrelas: numero(
        item.mediaEstrelas,
        jogadores.length > 0 ? total / jogadores.length : 0,
      ),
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

  const totais = times.map((time) => time.totalEstrelas);

  return {
    geradoEm: texto(raiz.geradoEm, new Date().toISOString()),
    semente: numero(raiz.semente, 0),
    quantidadeTimes: numero(raiz.quantidadeTimes, times.length),
    mediaGeral: numero(raiz.mediaGeral, 0),
    equilibrio: numero(raiz.equilibrio, Math.max(...totais) - Math.min(...totais)),
    times,
    goleiros,
  };
}
