export type Categoria = "mensalista" | "premium" | "comum";
export type StatusConfirmacao = "presenca" | "ausencia" | "pendente";

export interface JogadorRegistro {
  id: string;
  pelada_id: string;
  usuario_id: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
  status_confirmacao: StatusConfirmacao;
  confirmou_em: string | null;
  pagou: boolean;
}

export interface MembroGrupo {
  usuario_id: string;
  categoria: Categoria;
  papel: string;
}

export interface ConfiguracoesGrupo {
  valor_mensalista: number;
  valor_premium: number;
  valor_comum: number;
}

export interface SnapshotJogador {
  id: string;
  usuario_id: string;
  nome: string;
  posicao: string;
  categoria: Categoria;
  status_confirmacao: StatusConfirmacao;
  confirmou_em: string | null;
}

export interface ListaOficialSnapshot {
  processado_em: string;
  vagas_goleiros: number;
  vagas_linha: number;
  jogadores: SnapshotJogador[];
}

export interface PeladaMeta {
  id: string;
  titulo: string;
  local: string;
  data_hora: string;
  vagas_goleiros: number;
  vagas_linha: number;
  quantidade_times: number;
  valor_por_jogador: number;
  grupo_id: string | null;
  grupo_recurrencia_id: string | null;
  recorrencia: string;
  lista_oficial: ListaOficialSnapshot | null;
  lista_congelada_em: string | null;
}

export type Slot =
  | { tipo: "jogador"; ordem: number; jogador: JogadorRegistro }
  | { tipo: "reservada"; ordem: number }
  | { tipo: "vazia"; ordem: number };

export interface Listas {
  goleiros: Slot[];
  esperaGoleiros: JogadorRegistro[];
  linha: Slot[];
  esperaLinha: JogadorRegistro[];
  ausentes: JogadorRegistro[];
  titulares: JogadorRegistro[];
}

export interface Time {
  rotulo: string;
  goleiros: JogadorRegistro[];
  linha: JogadorRegistro[];
}

export const MINUTOS_LIMITE = 60;

export function limiteDe(dataHora: string): Date {
  const limite = new Date(dataHora);
  limite.setMinutes(limite.getMinutes() - MINUTOS_LIMITE);
  return limite;
}

export function passouDoLimite(dataHora: string, agora: number): boolean {
  return agora >= limiteDe(dataHora).getTime();
}

export function siglaCategoria(categoria: Categoria): string {
  if (categoria === "mensalista") return "M";
  if (categoria === "premium") return "P";
  return "C";
}

export function rotuloCategoria(categoria: Categoria): string {
  if (categoria === "mensalista") return "Mensalista";
  if (categoria === "premium") return "Avulso Premium";
  return "Avulso Comum";
}

export function classeCategoria(categoria: Categoria): string {
  if (categoria === "mensalista") return "bg-amber-400 text-amber-950";
  if (categoria === "premium") return "bg-sky-500 text-white";
  return "bg-slate-500 text-white";
}

function peso(categoria: Categoria): number {
  if (categoria === "mensalista") return 3;
  if (categoria === "premium") return 2;
  return 1;
}

function tempo(jogador: JogadorRegistro): number {
  if (!jogador.confirmou_em) return Number.MAX_SAFE_INTEGER;
  const valor = new Date(jogador.confirmou_em).getTime();
  return Number.isNaN(valor) ? Number.MAX_SAFE_INTEGER : valor;
}

export function ordenarPorPrioridade(jogadores: JogadorRegistro[]): JogadorRegistro[] {
  return [...jogadores].sort((a, b) => {
    const diferenca = peso(b.categoria) - peso(a.categoria);
    if (diferenca !== 0) return diferenca;
    return tempo(a) - tempo(b);
  });
}

function montarSlots(
  ordenados: JogadorRegistro[],
  vagas: number,
  reservadas: number,
): { slots: Slot[]; espera: JogadorRegistro[]; titulares: JogadorRegistro[] } {
  const total = Math.max(0, vagas);
  const slots: Slot[] = [];
  const titulares: JogadorRegistro[] = [];
  let cursor = 0;

  for (const jogador of ordenados) {
    if (cursor >= total) break;
    cursor += 1;
    slots.push({ tipo: "jogador", ordem: cursor, jogador });
    titulares.push(jogador);
  }

  const reservas = Math.max(0, Math.min(reservadas, total - cursor));
  for (let indice = 0; indice < reservas; indice += 1) {
    cursor += 1;
    slots.push({ tipo: "reservada", ordem: cursor });
  }

  while (cursor < total) {
    cursor += 1;
    slots.push({ tipo: "vazia", ordem: cursor });
  }

  const usados = titulares.length;
  return { slots, espera: ordenados.slice(usados), titulares };
}

export function montarListas(
  jogadores: JogadorRegistro[],
  membros: MembroGrupo[],
  posicoes: Record<string, string>,
  vagasGoleiros: number,
  vagasLinha: number,
  congelada: boolean,
): Listas {
  const ausentes = jogadores.filter(
    (jogador) => jogador.categoria === "mensalista" && jogador.status_confirmacao === "ausencia",
  );

  const presentes = jogadores.filter((jogador) => jogador.status_confirmacao === "presenca");
  const goleiros = ordenarPorPrioridade(presentes.filter((j) => j.posicao === "Goleiro"));
  const linha = ordenarPorPrioridade(presentes.filter((j) => j.posicao !== "Goleiro"));

  let reservadaGoleiro = 0;
  let reservadaLinha = 0;

  if (!congelada) {
    const decididos = new Set(jogadores.map((jogador) => jogador.usuario_id));
    const pendentes = membros.filter(
      (membro) => membro.categoria === "mensalista" && !decididos.has(membro.usuario_id),
    );
    for (const pendente of pendentes) {
      if (posicoes[pendente.usuario_id] === "Goleiro") reservadaGoleiro += 1;
      else reservadaLinha += 1;
    }
  }

  const resultadoGoleiros = montarSlots(goleiros, vagasGoleiros, reservadaGoleiro);
  const resultadoLinha = montarSlots(linha, vagasLinha, reservadaLinha);

  return {
    goleiros: resultadoGoleiros.slots,
    esperaGoleiros: resultadoGoleiros.espera,
    linha: resultadoLinha.slots,
    esperaLinha: resultadoLinha.espera,
    ausentes,
    titulares: [...resultadoGoleiros.titulares, ...resultadoLinha.titulares],
  };
}

export function snapshotParaRegistros(snapshot: ListaOficialSnapshot): JogadorRegistro[] {
  return snapshot.jogadores.map((jogador) => ({
    id: jogador.id,
    pelada_id: "",
    usuario_id: jogador.usuario_id,
    nome: jogador.nome,
    posicao: jogador.posicao || "Curinga",
    categoria: jogador.categoria,
    status_confirmacao: jogador.status_confirmacao,
    confirmou_em: jogador.confirmou_em,
    pagou: false,
  }));
}

function embaralhar<T>(itens: T[]): T[] {
  const copia = [...itens];
  for (let indice = copia.length - 1; indice > 0; indice -= 1) {
    const sorteado = Math.floor(Math.random() * (indice + 1));
    const atual = copia[indice];
    copia[indice] = copia[sorteado];
    copia[sorteado] = atual;
  }
  return copia;
}

export function sortearTimes(presentes: JogadorRegistro[], quantidadeTimes: number): Time[] {
  const total = Math.max(2, quantidadeTimes);
  const times: Time[] = [];

  for (let indice = 0; indice < total; indice += 1) {
    times.push({ rotulo: `Time ${String.fromCharCode(65 + indice)}`, goleiros: [], linha: [] });
  }

  const goleiros = embaralhar(presentes.filter((jogador) => jogador.posicao === "Goleiro"));
  const linha = embaralhar(presentes.filter((jogador) => jogador.posicao !== "Goleiro"));

  goleiros.forEach((goleiro, indice) => {
    times[indice % total].goleiros.push(goleiro);
  });

  linha.forEach((jogador, indice) => {
    times[indice % total].linha.push(jogador);
  });

  return times;
}

export function valorDoJogador(
  categoria: Categoria,
  configuracoes: ConfiguracoesGrupo | null,
  valorPadrao: number,
): number {
  if (!configuracoes) return valorPadrao;
  if (categoria === "mensalista" && configuracoes.valor_mensalista > 0)
    return configuracoes.valor_mensalista;
  if (categoria === "premium" && configuracoes.valor_premium > 0)
    return configuracoes.valor_premium;
  if (categoria === "comum" && configuracoes.valor_comum > 0) return configuracoes.valor_comum;
  return valorPadrao;
}

export function resumoFinanceiro(
  jogadores: JogadorRegistro[],
  configuracoes: ConfiguracoesGrupo | null,
  valorPadrao: number,
) {
  const presentes = jogadores.filter((jogador) => jogador.status_confirmacao === "presenca");
  let esperado = 0;
  let arrecadado = 0;

  for (const jogador of presentes) {
    const valor = valorDoJogador(jogador.categoria, configuracoes, valorPadrao);
    esperado += valor;
    if (jogador.pagou) arrecadado += valor;
  }

  return { esperado, arrecadado, falta: Math.max(0, esperado - arrecadado), presentes };
}

export function formatarHora(valor: string): string {
  return new Date(valor).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function formatarData(valor: string): string {
  return new Date(valor).toLocaleString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function contagem(ms: number): string {
  if (ms <= 0) return "encerrado";
  const totalMinutos = Math.floor(ms / 60_000);
  const dias = Math.floor(totalMinutos / 1440);
  const horas = Math.floor((totalMinutos % 1440) / 60);
  const minutos = totalMinutos % 60;
  if (dias > 0) return `${dias}d ${horas}h`;
  if (horas > 0) return `${horas}h ${String(minutos).padStart(2, "0")}min`;
  const segundos = Math.floor((ms % 60_000) / 1000);
  return `${minutos}min ${String(segundos).padStart(2, "0")}s`;
}
