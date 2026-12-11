import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const RAIZ = dirname(fileURLToPath(import.meta.url));
const DESTINO = join(RAIZ, "..", "public");

const TABELA_CRC = (() => {
  const tabela = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabela[n] = c;
  }
  return tabela;
})();

function crc32(buffer) {
  let c = -1;
  for (const byte of buffer) c = TABELA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function pedaco(tipo, dados) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length, 0);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo), 0);
  return Buffer.concat([tamanho, corpo, crc]);
}

function codificarPng(largura, altura, rgba) {
  const assinatura = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const passo = largura * 4 + 1;
  const bruto = Buffer.alloc(passo * altura);
  for (let y = 0; y < altura; y += 1) {
    bruto[y * passo] = 0;
    rgba.copy(bruto, y * passo + 1, y * largura * 4, (y + 1) * largura * 4);
  }
  return Buffer.concat([
    assinatura,
    pedaco("IHDR", ihdr),
    pedaco("IDAT", deflateSync(bruto, { level: 9 })),
    pedaco("IEND", Buffer.alloc(0)),
  ]);
}

const NAVY = [11, 31, 58];
const VERDE = [15, 61, 46];
const ESMERALDA = [52, 211, 153];
const AMBAR = [251, 191, 36];
const GELO = [248, 250, 252];
const BREU = [11, 18, 32];

function mistura(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function dentroQuadradoArredondado(u, v, inicio, fim, raio) {
  if (u < inicio || u > fim || v < inicio || v > fim) return false;
  const cx = Math.min(Math.max(u, inicio + raio), fim - raio);
  const cy = Math.min(Math.max(v, inicio + raio), fim - raio);
  const dx = u - cx;
  const dy = v - cy;
  return dx * dx + dy * dy <= raio * raio || cx === u || cy === v;
}

function dentroCirculo(u, v, cx, cy, raio) {
  const dx = u - cx;
  const dy = v - cy;
  return dx * dx + dy * dy <= raio * raio;
}

function dentroPoligono(u, v, cx, cy, raio, lados, rotacao) {
  for (let i = 0; i < lados; i += 1) {
    const angulo = rotacao + ((i + 0.5) * 2 * Math.PI) / lados;
    const nx = Math.cos(angulo);
    const ny = Math.sin(angulo);
    const limite = raio * Math.cos(Math.PI / lados);
    if ((u - cx) * nx + (v - cy) * ny > limite) return false;
  }
  return true;
}

function distanciaSegmento(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const comprimento = vx * vx + vy * vy;
  const t =
    comprimento === 0
      ? 0
      : Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / comprimento));
  const dx = px - (ax + vx * t);
  const dy = py - (ay + vy * t);
  return Math.sqrt(dx * dx + dy * dy);
}

function amostra(u, v, modo) {
  const escala = modo === "any" ? 1 : modo === "maskable" ? 0.66 : 0.78;
  const cu = (u - 0.5) / escala + 0.5;
  const cv = (v - 0.5) / escala + 0.5;

  const gradiente = mistura(NAVY, VERDE, Math.min(1, Math.max(0, (u + v) / 2)));
  let cor = null;
  let alfa = 0;

  if (modo === "any") {
    if (dentroQuadradoArredondado(u, v, 0.055, 0.945, 0.2)) {
      cor = gradiente;
      alfa = 255;
      const anel =
        dentroQuadradoArredondado(u, v, 0.055, 0.945, 0.2) &&
        !dentroQuadradoArredondado(u, v, 0.085, 0.915, 0.175);
      if (anel) cor = mistura(AMBAR, [255, 255, 255], 0.15);
    }
  } else {
    cor = gradiente;
    alfa = 255;
  }

  if (alfa === 0) return [0, 0, 0, 0];

  const areaListras =
    modo === "any"
      ? dentroQuadradoArredondado(u, v, 0.085, 0.915, 0.175)
      : dentroCirculo(cu, cv, 0.5, 0.5, 0.33);

  if (areaListras && Math.floor(cu * 9) % 2 === 0) {
    cor = mistura(cor, ESMERALDA, 0.09);
  }

  const bolaX = 0.5;
  const bolaY = 0.53;
  const bolaR = 0.235;

  if (dentroCirculo(cu, cv, bolaX, bolaY, 0.278) && !dentroCirculo(cu, cv, bolaX, bolaY, 0.256)) {
    cor = AMBAR;
  }

  if (dentroCirculo(cu, cv, bolaX, bolaY, bolaR)) {
    const luz = Math.min(1, Math.max(0, 0.5 + (bolaY - cv) * 1.4 + (bolaX - cu) * 0.5));
    cor = mistura([203, 213, 225], GELO, luz);

    if (dentroPoligono(cu, cv, bolaX, bolaY, 0.084, 5, -Math.PI / 2)) {
      cor = BREU;
    }

    for (let i = 0; i < 5; i += 1) {
      const angulo = -Math.PI / 2 + (i * 2 * Math.PI) / 5 + Math.PI / 5;
      const px = bolaX + Math.cos(angulo) * 0.196;
      const py = bolaY + Math.sin(angulo) * 0.196;
      if (dentroPoligono(cu, cv, px, py, 0.078, 5, angulo + Math.PI / 2)) cor = BREU;

      const vertice = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      const ax = bolaX + Math.cos(vertice) * 0.084;
      const ay = bolaY + Math.sin(vertice) * 0.084;
      const bx = bolaX + Math.cos(vertice) * bolaR;
      const by = bolaY + Math.sin(vertice) * bolaR;
      if (distanciaSegmento(cu, cv, ax, ay, bx, by) < 0.011) cor = BREU;
    }
  }

  return [cor[0], cor[1], cor[2], alfa];
}

function desenhar(tamanho, modo) {
  const S = 3;
  const rgba = Buffer.alloc(tamanho * tamanho * 4);
  for (let y = 0; y < tamanho; y += 1) {
    for (let x = 0; x < tamanho; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < S; sy += 1) {
        for (let sx = 0; sx < S; sx += 1) {
          const u = (x + (sx + 0.5) / S) / tamanho;
          const v = (y + (sy + 0.5) / S) / tamanho;
          const [pr, pg, pb, pa] = amostra(u, v, modo);
          const peso = pa / 255;
          r += pr * peso;
          g += pg * peso;
          b += pb * peso;
          a += pa;
        }
      }
      const total = S * S;
      const somaAlfa = a / total;
      const indice = (y * tamanho + x) * 4;
      if (somaAlfa <= 0.01) {
        rgba[indice] = 0;
        rgba[indice + 1] = 0;
        rgba[indice + 2] = 0;
        rgba[indice + 3] = 0;
      } else {
        rgba[indice] = Math.round(Math.min(255, r / total / (somaAlfa / 255)));
        rgba[indice + 1] = Math.round(Math.min(255, g / total / (somaAlfa / 255)));
        rgba[indice + 2] = Math.round(Math.min(255, b / total / (somaAlfa / 255)));
        rgba[indice + 3] = Math.round(somaAlfa);
      }
    }
  }
  return codificarPng(tamanho, tamanho, rgba);
}

mkdirSync(DESTINO, { recursive: true });

const ALVOS = [
  ["icone-192.png", 192, "any"],
  ["icone-512.png", 512, "any"],
  ["icone-maskable-512.png", 512, "maskable"],
  ["apple-touch-icon.png", 180, "solid"],
];

for (const [nome, tamanho, modo] of ALVOS) {
  const png = desenhar(tamanho, modo);
  writeFileSync(join(DESTINO, nome), png);
  console.log(`${nome} · ${tamanho}x${tamanho} · ${(png.length / 1024).toFixed(1)} KB`);
}

console.log("Ícones gerados em frontend/public/");
