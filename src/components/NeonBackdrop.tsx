/**
 * Camada de fundo animada apenas com brilhos e sombras neon difusas em movimento
 * (auroras violeta/magenta, varredura prismática e halos suaves), sem linhas rígidas
 * e mantendo alto contraste de leitura.
 */
export function NeonBackdrop() {
  return (
    <div
      aria-hidden="true"
      data-testid="neon-backdrop"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Auroras neon difusas em movimento contínuo */}
      <div className="pf-neon-aurora pf-neon-aurora-a" />
      <div className="pf-neon-aurora pf-neon-aurora-b" />

      {/* Varredura ampla de brilho neon suave pelo fundo */}
      <div className="pf-neon-sweep" />

      {/* Halos neon orbitais com respiração suave */}
      <div className="pf-neon-orb pf-neon-orb-top" />
      <div className="pf-neon-orb pf-neon-orb-mid" />
      <div className="pf-neon-orb pf-neon-orb-bottom" />

      {/* Véu sutil de contraste para preservar a leitura dos textos */}
      <div className="absolute inset-0 bg-slate-50/35 dark:bg-[#08080C]/28" />
    </div>
  );
}
