"use client";

import { useCallback, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

export function useAviso() {
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(
    null,
  );
  const avisar = useCallback((ok: boolean, texto: string) => {
    const nuevo = { ok, texto };
    setAviso(nuevo);
    setTimeout(() => setAviso((a) => (a === nuevo ? null : a)), 4000);
  }, []);
  const vista = aviso && (
    <div
      role="status"
      className={`fixed bottom-6 right-6 z-99999 px-5 py-3.5 rounded-xl shadow-2xl flex items-center gap-3 text-white ${aviso.ok ? "bg-emerald-600" : "bg-red-600"}`}
    >
      {aviso.ok ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
      <span className="font-bold text-sm">{aviso.texto}</span>
    </div>
  );
  return { avisar, vista };
}
