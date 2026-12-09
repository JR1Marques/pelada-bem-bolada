import { AnimatePresence, motion } from "framer-motion";
import { useRef, useState } from "react";
import { enviarFoto, type FotoInfo, removerFoto, urlAvatar } from "../lib/imagens";

function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

interface AvatarProps {
  foto: FotoInfo | null;
  nome: string;
  tamanho?: number;
  iniciaisClasse?: string;
}

export const Avatar = ({
  foto,
  nome,
  tamanho = 40,
  iniciaisClasse = "bg-slate-400 text-white",
}: AvatarProps) => {
  const [quebrou, setQuebrou] = useState(false);
  const url = foto && !quebrou ? urlAvatar(foto.caminho, foto.versao) : null;

  if (url) {
    return (
      <img
        src={url}
        alt={`Foto de ${nome}`}
        width={tamanho}
        height={tamanho}
        loading="lazy"
        onError={() => setQuebrou(true)}
        className="shrink-0 rounded-full object-cover"
        style={{ width: tamanho, height: tamanho, border: "2px solid rgba(255,255,255,0.75)" }}
      />
    );
  }

  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-black ${iniciaisClasse}`}
      style={{ width: tamanho, height: tamanho, fontSize: Math.max(10, tamanho * 0.34) }}
      aria-hidden="true"
    >
      {iniciaisDe(nome)}
    </span>
  );
};

interface EditorFotoProps {
  usuarioId: string;
  foto: FotoInfo | null;
  nome: string;
  onAtualizado: () => void;
}

export const EditorFoto = ({ usuarioId, foto, nome, onAtualizado }: EditorFotoProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function aoEscolher(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) {
      setErro("Escolha um arquivo de imagem.");
      return;
    }

    setErro("");
    setEnviando(true);
    try {
      await enviarFoto(usuarioId, arquivo);
      onAtualizado();
    } catch (excecao) {
      setErro(excecao instanceof Error ? excecao.message : "Não foi possível enviar a foto.");
    } finally {
      setEnviando(false);
    }
  }

  async function aoRemover() {
    setErro("");
    setEnviando(true);
    try {
      await removerFoto(usuarioId);
      onAtualizado();
    } catch {
      setErro("Não foi possível remover a foto.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <div className="relative shrink-0">
        <Avatar foto={foto} nome={nome} tamanho={64} iniciaisClasse="bg-blue-800 text-white" />
        <AnimatePresence>
          {enviando && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50"
            >
              <motion.span
                animate={{ rotate: 360 }}
                transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1, ease: "linear" }}
                className="h-5 w-5 rounded-full border-2 border-white border-t-transparent"
              />
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(evento) => void aoEscolher(evento)}
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={enviando}
            onClick={() => inputRef.current?.click()}
            className="rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-black text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            📷 {foto ? "Trocar foto" : "Adicionar foto"}
          </button>
          {foto && (
            <button
              type="button"
              disabled={enviando}
              onClick={() => void aoRemover()}
              className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-60"
            >
              Remover
            </button>
          )}
        </div>
        <p className="text-[10px] leading-relaxed text-slate-500">
          A imagem é cortada em quadrado e reduzida para caber no plano gratuito.
        </p>
        {erro && <p className="text-[11px] font-bold text-rose-600">{erro}</p>}
      </div>
    </div>
  );
};
