export type PwaStatus = "inativo" | "ok" | "verificando" | "baixando" | "aplicando" | "offline";

export interface PwaEstado {
  status: PwaStatus;
  online: boolean;
  ultimaVerificacao: number | null;
  suportado: boolean;
  podeInstalar: boolean;
  instalado: boolean;
}

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function instaladoAgora(): boolean {
  if (typeof window === "undefined") return false;
  const navegador = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    navegador.standalone === true
  );
}

let estado: PwaEstado = {
  status: "inativo",
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  ultimaVerificacao: null,
  suportado: typeof navigator !== "undefined" && "serviceWorker" in navigator,
  podeInstalar: false,
  instalado: instaladoAgora(),
};

const ouvintes = new Set<() => void>();
let iniciado = false;
let jaRecarregou = false;
let tinhaController = false;
let registro: ServiceWorkerRegistration | null = null;
let eventoInstalar: EventoInstalar | null = null;

function emitir(patch: Partial<PwaEstado>) {
  estado = { ...estado, ...patch };
  for (const ouvir of ouvintes) ouvir();
}

export function inscreverPwa(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

export function obterEstadoPwa(): PwaEstado {
  return estado;
}

function recarregarUmaVez() {
  if (jaRecarregou || !tinhaController) return;
  jaRecarregou = true;
  emitir({ status: "aplicando" });
  window.setTimeout(() => window.location.reload(), 350);
}

export async function verificarAtualizacao(): Promise<void> {
  if (!estado.suportado) return;
  emitir({ status: "verificando" });
  try {
    const reg = registro ?? (await navigator.serviceWorker.getRegistration());
    registro = reg ?? null;
    if (!reg) {
      emitir({ status: "ok", ultimaVerificacao: Date.now() });
      return;
    }
    await reg.update();
    if (reg.waiting) {
      reg.waiting.postMessage({ type: "SKIP_WAITING" });
      emitir({ status: "baixando" });
    } else {
      emitir({ status: navigator.onLine ? "ok" : "offline", ultimaVerificacao: Date.now() });
    }
  } catch {
    emitir({ status: navigator.onLine ? "ok" : "offline", ultimaVerificacao: Date.now() });
  }
}

export async function limparCachesEAplicar(): Promise<void> {
  if (!estado.suportado) {
    window.location.reload();
    return;
  }
  emitir({ status: "aplicando" });
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg?.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
    if ("caches" in window) {
      const chaves = await caches.keys();
      await Promise.all(chaves.map((chave) => caches.delete(chave)));
    }
    await reg?.update();
  } finally {
    jaRecarregou = true;
    window.setTimeout(() => window.location.reload(), 250);
  }
}

export async function instalarApp(): Promise<"accepted" | "dismissed" | "indisponivel"> {
  if (!eventoInstalar) return "indisponivel";
  const evento = eventoInstalar;
  eventoInstalar = null;
  emitir({ podeInstalar: false });
  try {
    await evento.prompt();
    const escolha = await evento.userChoice;
    if (escolha.outcome === "accepted") emitir({ instalado: true });
    return escolha.outcome;
  } catch {
    return "indisponivel";
  }
}

export async function diagnosticoInstalacao(): Promise<{
  manifest: boolean;
  icones: boolean;
  serviceWorker: boolean;
  seguro: boolean;
}> {
  const seguro = typeof window !== "undefined" && window.isSecureContext;
  let manifest = false;
  let icones = false;
  let serviceWorker = false;

  try {
    const resposta = await fetch("/manifest.webmanifest", { cache: "no-store" });
    if (resposta.ok) {
      const dados = (await resposta.json()) as {
        icons?: { src: string; sizes?: string; purpose?: string }[];
      };
      manifest = true;
      const lista = dados.icons ?? [];
      const tem192 = lista.some((icone) => (icone.sizes ?? "").includes("192"));
      const tem512 = lista.some((icone) => (icone.sizes ?? "").includes("512"));
      if (tem192 && tem512) {
        const checados = await Promise.all(
          lista.slice(0, 3).map(async (icone) => {
            try {
              const alvo = icone.src.startsWith("/") ? icone.src : `/${icone.src}`;
              const respostaIcone = await fetch(alvo, { cache: "no-store" });
              return respostaIcone.ok;
            } catch {
              return false;
            }
          }),
        );
        icones = checados.every(Boolean);
      }
    }
  } catch {
    manifest = false;
  }

  try {
    serviceWorker = Boolean(await navigator.serviceWorker.getRegistration());
  } catch {
    serviceWorker = false;
  }

  return { manifest, icones, serviceWorker, seguro };
}

export function iniciarPwa(): void {
  if (iniciado || typeof window === "undefined") return;
  iniciado = true;

  window.addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault();
    eventoInstalar = evento as EventoInstalar;
    emitir({ podeInstalar: true });
  });

  window.addEventListener("appinstalled", () => {
    eventoInstalar = null;
    emitir({ podeInstalar: false, instalado: true });
  });

  const midia = window.matchMedia("(display-mode: standalone)");
  midia.addEventListener("change", () => emitir({ instalado: instaladoAgora() }));

  if (!estado.suportado) return;

  tinhaController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", recarregarUmaVez);

  window.addEventListener("online", () => {
    emitir({ online: true, status: "ok" });
    void verificarAtualizacao();
  });
  window.addEventListener("offline", () => emitir({ online: false, status: "offline" }));

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void verificarAtualizacao();
  });

  navigator.serviceWorker
    .getRegistration()
    .then((reg) => {
      registro = reg ?? null;
      emitir({ status: navigator.onLine ? "ok" : "offline" });
      if (reg?.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
    })
    .catch(() => emitir({ status: "ok" }));

  window.setInterval(() => {
    if (document.visibilityState === "visible") void verificarAtualizacao();
  }, 60_000);

  window.setTimeout(() => void verificarAtualizacao(), 2_500);
}
