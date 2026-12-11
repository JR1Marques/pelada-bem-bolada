import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "..", "public");
const entrada = path.join(publicDir, "brasao.png");

// Fundo do ícone maskable (azul do app). Ajuste se quiser outra cor.
const FUNDO = "#1e3a8a";
// 15% de respiro de cada lado → o brasão ocupa ~70%, dentro da zona segura de 80%
const PADDING = 0.15;

async function gerarMascavel(tamanho, saida) {
  const interno = Math.round(tamanho * (1 - PADDING * 2));
  const deslocamento = Math.round((tamanho - interno) / 2);

  const logo = await sharp(entrada)
    .resize(interno, interno, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  await sharp({
    create: { width: tamanho, height: tamanho, channels: 4, background: FUNDO },
  })
    .composite([{ input: logo, top: deslocamento, left: deslocamento }])
    .png()
    .toFile(saida);

  console.log(`✓ gerado ${saida}`);
}

await gerarMascavel(512, path.join(publicDir, "brasao-maskable.png"));
await gerarMascavel(180, path.join(publicDir, "brasao-apple.png"));
console.log("Concluído.");
