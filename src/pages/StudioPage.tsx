import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Brush,
  Clock,
  Layers,
  MessageCircle,
  SlidersHorizontal,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function StudioPage() {
  const { user, config } = useAuth();

  return (
    <div
      data-testid="studio-coming-soon"
      className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
    >
      <div className="rounded-3xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#13121A] p-6 sm:p-10 shadow-sm dark:shadow-none space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-violet-700 dark:border-[#8B5CF6]/35 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
            <SlidersHorizontal className="h-6 w-6" aria-hidden="true" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/35 bg-violet-500/10 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:border-[#8B5CF6]/40 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Em breve
          </span>
        </div>

        <div className="space-y-2.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            PromptFace Studio está chegando
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-[#A1A1AA] leading-relaxed max-w-2xl">
            O Studio permitirá editar roupas, iluminação, fundo, enquadramento e áreas selecionadas com pincel mantendo o seu rosto intacto. Enquanto finalizamos a infraestrutura de imagem, nenhum crédito é descontado por aqui.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              icon: Brush,
              title: 'Pincel localizado',
              desc: 'Marque exatamente a área da foto para alterar só roupa, cabelo ou fundo.',
            },
            {
              icon: Layers,
              title: 'Variações e 2K',
              desc: 'Gere ângulos alternativos e amplie para Stories ou retrato sem cortes.',
            },
            {
              icon: Wand2,
              title: 'Chatbot de prompts ativo',
              desc: 'Já dá para personalizar qualquer prompt da biblioteca por texto agora.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-slate-50/75 p-4 dark:border-white/10 dark:bg-[#0D0D14] space-y-1.5"
              >
                <Icon className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <h2 className="text-xs font-bold text-slate-950 dark:text-white">{item.title}</h2>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>

        {user && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200">
            Seus <strong className="font-mono-num">{user.credits.toLocaleString('pt-BR')}</strong> créditos estão seguros e serão aceitos aqui quando a edição no site abrir.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            to="/cenarios"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 transition-all"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Ir para a biblioteca de prompts</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          <Link
            to="/criar?modo=copiar"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-xs font-semibold text-slate-800 hover:border-violet-600 hover:text-violet-950 dark:border-white/15 dark:bg-[#191824] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:text-white transition-colors"
          >
            <span>Extrair prompt de uma foto</span>
          </Link>

          {config.whatsappGroupUrl && (
            <a
              href={config.whatsappGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-600/35 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20 transition-colors"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Entrar no grupo VIP</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
