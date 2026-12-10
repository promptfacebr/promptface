import { InviteCard } from './InviteCard';

/**
 * Resumo do Meu Espaço — geração e créditos estão em breve, então os
 * gráficos de gerações, saldo de créditos, estatísticas de uso e o cartão
 * de upgrade não aparecem. Só o "Indique e ganhe" fica visível.
 *
 * Props mantidas por compatibilidade com quem chama o componente; os
 * valores de geração/créditos não são exibidos.
 */
export function MySpaceDashboard() {
  return (
    <section aria-label="Resumo" data-testid="myspace-dashboard" className="space-y-4">
      {/* Indique e ganhe */}
      <InviteCard />
    </section>
  );
}
