export const ATRIBUTOS = ["ritmo", "finalizacao", "passe", "conducao", "defesa", "fisico"] as const;

export type Atributo = (typeof ATRIBUTOS)[number];

export interface DefAtributo {
  chave: Atributo;
  nome: string;
  sigla: string;
  descricao: string;
  cor: string;
  brilho: string;
  icone: string;
}

export const CATALOGO: Record<Atributo, DefAtributo> = {
  ritmo: {
    chave: "ritmo",
    nome: "Ritmo",
    sigla: "RIT",
    descricao: "Pique e aceleração.",
    cor: "#fbbf24",
    brilho: "rgba(251,191,36,0.22)",
    icone: "⚡",
  },
  finalizacao: {
    chave: "finalizacao",
    nome: "Finalização",
    sigla: "FIN",
    descricao: "Posicionamento para receber, finalização, força do chute, precisão.",
    cor: "#fb7185",
    brilho: "rgba(251,113,133,0.22)",
    icone: "🎯",
  },
  passe: {
    chave: "passe",
    nome: "Passe",
    sigla: "PAS",
    descricao: "Visão, precisão do passe, assistências.",
    cor: "#38bdf8",
    brilho: "rgba(56,189,248,0.22)",
    icone: "🧭",
  },
  conducao: {
    chave: "conducao",
    nome: "Condução",
    sigla: "CON",
    descricao: "Agilidade, equilíbrio, reação, controle de bola e frieza.",
    cor: "#a78bfa",
    brilho: "rgba(167,139,250,0.22)",
    icone: "🪄",
  },
  defesa: {
    chave: "defesa",
    nome: "Defesa",
    sigla: "DEF",
    descricao: "Interceptação, corte, dividida, posicionamento defensivo, bote certeiro.",
    cor: "#34d399",
    brilho: "rgba(52,211,153,0.22)",
    icone: "🛡️",
  },
  fisico: {
    chave: "fisico",
    nome: "Físico",
    sigla: "FIS",
    descricao: "Explosão, ritmo, fôlego até o fim da partida.",
    cor: "#fb923c",
    brilho: "rgba(251,146,60,0.22)",
    icone: "🫁",
  },
};

export const LISTA_ATRIBUTOS: DefAtributo[] = ATRIBUTOS.map((chave) => CATALOGO[chave]);

export type VetorAtributos = Record<Atributo, number>;
export type VetorParcial = Partial<VetorAtributos>;

export const NEUTRO = 5;
export const NOTA_MAXIMA = 10;
export const PASSO = 0.5;

export function vetorNeutro(): VetorAtributos {
  return {
    ritmo: NEUTRO,
    finalizacao: NEUTRO,
    passe: NEUTRO,
    conducao: NEUTRO,
    defesa: NEUTRO,
    fisico: NEUTRO,
  };
}

export function vetorZeros(): VetorAtributos {
  return { ritmo: 0, finalizacao: 0, passe: 0, conducao: 0, defesa: 0, fisico: 0 };
}

export function completarVetor(parcial: VetorParcial | null | undefined): VetorAtributos {
  const base = vetorNeutro();
  if (!parcial) return base;
  for (const chave of ATRIBUTOS) {
    const valor = parcial[chave];
    if (typeof valor === "number" && Number.isFinite(valor)) {
      base[chave] = Math.min(NOTA_MAXIMA, Math.max(0, valor));
    }
  }
  return base;
}

export function mediaVetor(vetor: VetorAtributos): number {
  let soma = 0;
  for (const chave of ATRIBUTOS) soma += vetor[chave];
  return soma / ATRIBUTOS.length;
}

export function formatarNota(valor: number): string {
  return valor.toFixed(1).replace(".", ",");
}

export function lerNota(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (!limpo) return null;
  if (!/^\d{1,2}(\.\d{0,2})?$/.test(limpo)) return null;
  const valor = Number.parseFloat(limpo);
  if (Number.isNaN(valor) || valor < 0 || valor > NOTA_MAXIMA) return null;
  return Math.round(valor * 10) / 10;
}

export function contarPreenchidos(parcial: VetorParcial): number {
  let total = 0;
  for (const chave of ATRIBUTOS) {
    if (typeof parcial[chave] === "number") total += 1;
  }
  return total;
}

export interface PerfilAvaliado {
  vetor: VetorAtributos;
  votos: number;
  media: number;
}

export interface Preset {
  nome: string;
  icone: string;
  descricao: string;
  vetor: VetorAtributos;
}

export const PRESETS: Preset[] = [
  {
    nome: "Veloz",
    icone: "⚡",
    descricao: "Corre muito, chega primeiro",
    vetor: { ritmo: 9, finalizacao: 6, passe: 5.5, conducao: 7, defesa: 4.5, fisico: 7.5 },
  },
  {
    nome: "Finalizador",
    icone: "🎯",
    descricao: "Vive na área e conclui",
    vetor: { ritmo: 6.5, finalizacao: 9, passe: 5.5, conducao: 7, defesa: 3.5, fisico: 6.5 },
  },
  {
    nome: "Armador",
    icone: "🧭",
    descricao: "Enxerga o passe e organiza",
    vetor: { ritmo: 5.5, finalizacao: 5.5, passe: 9, conducao: 8, defesa: 5, fisico: 6 },
  },
  {
    nome: "Xerife",
    icone: "🛡️",
    descricao: "Marca, corta e cobre",
    vetor: { ritmo: 6, finalizacao: 4, passe: 6, conducao: 5.5, defesa: 9, fisico: 8 },
  },
  {
    nome: "Motor",
    icone: "🫁",
    descricao: "Não para de correr",
    vetor: { ritmo: 7.5, finalizacao: 5, passe: 6, conducao: 6, defesa: 7, fisico: 9.5 },
  },
  {
    nome: "Equilibrado",
    icone: "⚖️",
    descricao: "Faz um pouco de tudo",
    vetor: { ritmo: 6.5, finalizacao: 6.5, passe: 6.5, conducao: 6.5, defesa: 6.5, fisico: 6.5 },
  },
];
