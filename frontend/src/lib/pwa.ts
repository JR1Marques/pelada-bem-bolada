export type PwaStatus = "inativo" | "ok" | "verificando" | "baixando" | "aplicando" | "offline";

export interface PwaEstado {
  status: PwaStatus;
  online: boolean;
  ultimaVerificacao: number | null;
  suportado: boolean;
}

let estado: PwaEstado = {
  status: "inativo",
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  ultimaVerificacao: null,
  suportado: typeof navigator !== "undefined" && "serviceWorker" in navigator,
};

const ouvintes = new Set<() => void>();
let iniciado = false;
let jaRecarregou = false;
let tinhaController = false;
let registro: ServiceWorkerRegistration | null = null;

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

export function iniciarPwa(): void {
  if (iniciado || !estado.suportado || typeof window === "undefined") return;
  iniciado = true;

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
