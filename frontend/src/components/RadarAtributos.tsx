import { formatarNota, LISTA_ATRIBUTOS, type VetorAtributos } from "../lib/atributos";

interface RadarAtributosProps {
  vetor: VetorAtributos;
  tamanho?: number;
  rotulos?: boolean;
  titulo?: string;
}

const ANEIS = [2, 4, 6, 8, 10];

export const RadarAtributos = ({
  vetor,
  tamanho = 180,
  rotulos = true,
  titulo,
}: RadarAtributosProps) => {
  const centro = tamanho / 2;
  const raio = tamanho * (rotulos ? 0.32 : 0.42);
  const total = LISTA_ATRIBUTOS.length;

  const ponto = (indice: number, valor: number) => {
    const angulo = -Math.PI / 2 + (indice * 2 * Math.PI) / total;
    const distancia = (Math.max(0, Math.min(10, valor)) / 10) * raio;
    return { x: centro + Math.cos(angulo) * distancia, y: centro + Math.sin(angulo) * distancia };
  };

  const poligono = LISTA_ATRIBUTOS.map((def, indice) => {
    const p = ponto(indice, vetor[def.chave]);
    return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  }).join(" ");

  const idGradiente = `radar-${tamanho}-${rotulos ? "r" : "s"}`;

  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox={`0 0 ${tamanho} ${tamanho}`}
      role="img"
      aria-label={titulo ?? "Perfil de atributos"}
      className="shrink-0"
    >
      <defs>
        <linearGradient id={idGradiente} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#34d399" stopOpacity="0.5" />
        </linearGradient>
      </defs>

      {ANEIS.map((anel) => (
        <polygon
          key={`anel-${anel}`}
          points={LISTA_ATRIBUTOS.map((_, indice) => {
            const p = ponto(indice, anel);
            return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
          }).join(" ")}
          fill="none"
          stroke="rgba(148,163,184,0.28)"
          strokeWidth={anel === 10 ? 1.2 : 0.7}
        />
      ))}

      {LISTA_ATRIBUTOS.map((def, indice) => {
        const fim = ponto(indice, 10);
        return (
          <line
            key={`eixo-${def.chave}`}
            x1={centro}
            y1={centro}
            x2={fim.x}
            y2={fim.y}
            stroke={def.cor}
            strokeOpacity="0.35"
            strokeWidth="0.9"
          />
        );
      })}

      <polygon points={poligono} fill={`url(#${idGradiente})`} stroke="#fbbf24" strokeWidth="1.6" />

      {LISTA_ATRIBUTOS.map((def, indice) => {
        const p = ponto(indice, vetor[def.chave]);
        return <circle key={`ponto-${def.chave}`} cx={p.x} cy={p.y} r="2.6" fill={def.cor} />;
      })}

      {rotulos &&
        LISTA_ATRIBUTOS.map((def, indice) => {
          const p = ponto(indice, 12.4);
          return (
            <g key={`rotulo-${def.chave}`}>
              <text
                x={p.x}
                y={p.y - 1}
                textAnchor="middle"
                fontSize={tamanho * 0.062}
                fontWeight="800"
                fill={def.cor}
              >
                {def.sigla}
              </text>
              <text
                x={p.x}
                y={p.y + tamanho * 0.062}
                textAnchor="middle"
                fontSize={tamanho * 0.058}
                fontWeight="700"
                fill="#94a3b8"
              >
                {formatarNota(vetor[def.chave])}
              </text>
            </g>
          );
        })}
    </svg>
  );
};
