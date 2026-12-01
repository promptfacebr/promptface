import { MessageCircle } from 'lucide-react';

/**
 * Convite para o grupo fechado de WhatsApp da fila ("PromptFace | Acesso VIP").
 * Aparece no painel pessoal e no card da fila: quem entra no grupo é avisado
 * por lá quando a vaga abrir, em vez de só por e-mail. Sem link configurado
 * (admin ainda não salvou), não renderiza nada.
 */
export function WaitlistGroupSection({ groupUrl }: { groupUrl: string | null }) {
  if (!groupUrl) return null;
  return (
    <div className="rounded-xl border border-emerald-600/40 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-500/10 p-4 space-y-2">
      <div className="flex items-center gap-2">
        <MessageCircle className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
          Quer ser avisado no WhatsApp?
        </h3>
      </div>
      <p className="text-xs leading-relaxed text-slate-700 dark:text-[#A1A1AA]">
        Entre no grupo fechado <strong className="text-slate-950 dark:text-white">PromptFace | Acesso VIP</strong>:
        quando sua vaga abrir, você fica sabendo por lá — e ainda vê as prévias dos cenários novos antes de
        todo mundo. Sem o grupo, o aviso chega por e-mail.
      </p>
      <a
        href={groupUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1eb856] whitespace-nowrap transition-colors"
      >
        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Entrar no grupo VIP</span>
      </a>
    </div>
  );
}
