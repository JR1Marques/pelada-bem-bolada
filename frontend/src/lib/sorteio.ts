import {
  ATRIBUTOS,
  type Atributo,
  completarVetor,
  mediaVetor,
  type VetorAtributos,
  vetorZeros,
} from "./atributos";
import type { Categoria, JogadorRegistro } from "./pelada";

export { formatarNota, NOTA_MAXIMA } from "./atributos";

const PESO_ATRIBUTO = 100 / ATRIBUTOS.length;
const PESO_ELITE = 26;
const PESO_COMPOSITE = 30;
const PESO_POSICAO = 56;
const PESO_HISTORICO = 8;
const REINICIOS = 40;
const PASSOS_REFINO = 26;
const TOLERANCIA = 55;
const LIMIAR_ELITE = 8;
const LIMIAR_BAIXO = 4;

export type MapaPerfis = Record<string, VetorAtributos>;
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
  atributos: VetorAtributos;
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
  totais: VetorAtributos;
  elite: VetorAtributos;
  baixo: VetorAtributos;
  somaComposite: number;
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

export function perfilDe(usuarioId: string, perfis: MapaPerfis): VetorAtributos {
  return completarVetor(perfis[usuarioId]);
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

function estadoVazio(): EstadoTime {
  return {
    jogadores: [],
    totais: vetorZeros(),
    elite: vetorZeros(),
    baixo: vetorZeros(),
    somaComposite: 0,
    posicoes: {},
  };
}

function recalcular(estado: EstadoTime, perfis: MapaPerfis): void {
  estado.totais = vetorZeros();
  estado.elite = vetorZeros();
  estado.baixo = vetorZeros();
  estado.somaComposite = 0;
  estado.posicoes = {};

  for (const jogador of estado.jogadores) {
    const vetor = perfilDe(jogador.usuario_id, perfis);
    estado.somaComposite += mediaVetor(vetor);
    estado.posicoes[jogador.posicao] = (estado.posicoes[jogador.posicao] ?? 0) + 1;
    for (const chave of ATRIBUTOS) {
      const valor = vetor[chave];
      estado.totais[chave] += valor;
      if (valor >= LIMIAR_ELITE) estado.elite[chave] += 1;
      if (valor <= LIMIAR_BAIXO) estado.baixo[chave] += 1;
    }
  }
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
  perfis: MapaPerfis,
  historico: MapaHistorico,
  alvos: Record<string, number>,
  ruido: number,
): number {
  const vetor = perfilDe(jogador.usuario_id, perfis);
  let somaTotais = 0;
  let somaElite = 0;
  for (const chave of ATRIBUTOS) {
    somaTotais += estado.totais[chave] + vetor[chave];
    somaElite += estado.elite[chave] + (vetor[chave] >= LIMIAR_ELITE ? 1 : 0);
  }
  const atual = estado.posicoes[jogador.posicao] ?? 0;
  const excesso = Math.max(0, atual + 1 - (alvos[jogador.posicao] ?? 0));

  return (
    PESO_ATRIBUTO * somaTotais +
    PESO_ELITE * somaElite +
    PESO_POSICAO * excesso * excesso +
    PESO_HISTORICO * repeticaoCom(estado, jogador, historico) +
    ruido
  );
}

function dispersao(valores: number[]): number {
  if (valores.length === 0) return 0;
  const media = valores.reduce((soma, valor) => soma + valor, 0) / valores.length;
  let soma = 0;
  for (const valor of valores) soma += (valor - media) ** 2;
  return soma;
}

function objetivo(
  estados: EstadoTime[],
  historico: MapaHistorico,
  alvos: Record<string, number>,
): number {
  if (estados.length === 0) return 0;

  let varianciaAtributos = 0;
  let varianciaPontas = 0;

  for (const chave of ATRIBUTOS) {
    varianciaAtributos += dispersao(estados.map((estado) => estado.totais[chave]));
    varianciaPontas += dispersao(estados.map((estado) => estado.elite[chave]));
    varianciaPontas += dispersao(estados.map((estado) => estado.baixo[chave]));
  }

  const varianciaComposite = dispersao(estados.map((estado) => estado.somaComposite));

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

  return (
    PESO_ATRIBUTO * varianciaAtributos +
    PESO_ELITE * varianciaPontas +
    PESO_COMPOSITE * varianciaComposite +
    PESO_POSICAO * posicional +
    PESO_HISTORICO * repeticao
  );
}

function refinar(
  estados: EstadoTime[],
  perfis: MapaPerfis,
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
            recalcular(timeA, perfis);
            recalcular(timeB, perfis);

            const valor = objetivo(estados, historico, alvos);
            if (valor < melhor - 1e-9) {
              melhor = valor;
              houveMelhora = true;
            } else {
              timeA.jogadores[i] = jogadorA;
              timeB.jogadores[j] = jogadorB;
              recalcular(timeA, perfis);
              recalcular(timeB, perfis);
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
  perfis: MapaPerfis,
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
      (a, b) =>
        mediaVetor(perfilDe(b.usuario_id, perfis)) - mediaVetor(perfilDe(a.usuario_id, perfis)),
    );

    const estados: EstadoTime[] = [];
    for (let indice = 0; indice < grupos; indice += 1) estados.push(estadoVazio());

    for (const jogador of fila) {
      let escolhido = -1;
      let menorCusto = Number.POSITIVE_INFINITY;
      const ruido = random() * 8;

      for (let indice = 0; indice < grupos; indice += 1) {
        if (estados[indice].jogadores.length >= limites[indice]) continue;
        const custo = custoInserir(estados[indice], jogador, perfis, historico, alvos, ruido);
        if (custo < menorCusto) {
          menorCusto = custo;
          escolhido = indice;
        }
      }

      if (escolhido < 0) continue;
      estados[escolhido].jogadores.push(jogador);
      recalcular(estados[escolhido], perfis);
    }

    const valor = refinar(estados, perfis, historico, alvos);
    const assinatura = assinaturaDeTimes(estados);
    if (!candidatos.some((candidato) => candidato.assinatura === assinatura)) {
      candidatos.push({ estados, valor, assinatura, semente: sementeTentativa });
    }
  }

  if (candidatos.length === 0) {
    const vazios: EstadoTime[] = [];
    for (let indice = 0; indice < grupos; indice += 1) vazios.push(estadoVazio());
    candidatos.push({ estados: vazios, valor: 0, assinatura: "", semente: sementeBase });
  }

  const melhorValor = candidatos.reduce(
    (menor, candidato) => Math.min(menor, candidato.valor),
    Number.POSITIVE_INFINITY,
  );
  const bons = candidatos.filter((candidato) => candidato.valor <= melhorValor + TOLERANCIA);
  const ineditos = bons.filter((candidato) => !evitar.has(candidato.assinatura));
  const pool = ineditos.length > 0 ? ineditos : bons;
  const escolhido = pool[aleatorio() % pool.length];

  const times: TimeSorteado[] = escolhido.estados.map((estado, indice) => {
    const ordenados = [...estado.jogadores].sort(ordenarParaExibicao);
    const atributos = vetorZeros();
    for (const jogador of ordenados) {
      const vetor = perfilDe(jogador.usuario_id, perfis);
      for (const chave of ATRIBUTOS) atributos[chave] += vetor[chave];
    }
    for (const chave of ATRIBUTOS) {
      atributos[chave] = ordenados.length > 0 ? atributos[chave] / ordenados.length : 0;
    }

    const posicoes: Record<string, number> = {};
    for (const jogador of ordenados) {
      posicoes[jogador.posicao] = (posicoes[jogador.posicao] ?? 0) + 1;
    }

    const media = ordenados.length > 0 ? mediaVetor(atributos) : 0;

    return {
      id: `time-${indice + 1}`,
      rotulo: `Time ${indice + 1}`,
      jogadores: ordenados.map(paraJogadorTime),
      totalNotas: media * ordenados.length,
      mediaNotas: media,
      posicoes,
      atributos,
    };
  });

  const medias = times.map((time) => time.mediaNotas);
  const equilibrio = medias.length > 0 ? Math.max(...medias) - Math.min(...medias) : 0;
  const somaGeral = linha.reduce(
    (soma, jogador) => soma + mediaVetor(perfilDe(jogador.usuario_id, perfis)),
    0,
  );

  return {
    geradoEm: new Date().toISOString(),
    semente: escolhido.semente,
    quantidadeTimes: grupos,
    mediaGeral: linha.length > 0 ? somaGeral / linha.length : 0,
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

    const legadoEstrelas = typeof item.mediaEstrelas === "number";
    const mediaPadrao = legadoEstrelas
      ? numero(item.mediaEstrelas, 0) * 2
      : numero(item.mediaNotas, 0);
    const media = numero(item.mediaNotas, mediaPadrao);

    const atributosBrutos = comoRegistro(item.atributos);
    const atributos = vetorZeros();
    for (const chave of ATRIBUTOS) {
      atributos[chave] = atributosBrutos ? numero(atributosBrutos[chave], media) : media;
    }

    times.push({
      id: texto(item.id, `time-${times.length + 1}`),
      rotulo: texto(item.rotulo, `Time ${times.length + 1}`),
      jogadores,
      totalNotas: numero(item.totalNotas, media * jogadores.length),
      mediaNotas: media,
      posicoes,
      atributos,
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

  const medias = times.map((time) => time.mediaNotas);
  const legadoGeral = typeof raiz.mediaGeral === "number" && !("assinatura" in raiz);

  return {
    geradoEm: texto(raiz.geradoEm, new Date().toISOString()),
    semente: numero(raiz.semente, 0),
    quantidadeTimes: numero(raiz.quantidadeTimes, times.length),
    mediaGeral: legadoGeral ? numero(raiz.mediaGeral, 0) * 2 : numero(raiz.mediaGeral, 0),
    equilibrio: numero(raiz.equilibrio, Math.max(...medias) - Math.min(...medias)),
    assinatura: texto(raiz.assinatura, assinaturaDeTimes(times)),
    times,
    goleiros,
  };
}

export type { Atributo };
