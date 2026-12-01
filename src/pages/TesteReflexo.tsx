// Página TEMPORÁRIA de diagnóstico do reflexo da moeda + fundo
// desfocado. NÃO está em nenhum menu e NÃO é pública no sentido de
// divulgação: só existe para o navegador de teste observar os 5 casos
// com o CSS ao vivo do site. REMOVER após o diagnóstico.
import type { CSSProperties } from 'react';
import { CREDIT_COIN_P_URL } from '../shared/catalog';

const coinWrap = (size: number): CSSProperties => ({
  position: 'relative',
  width: size,
  height: size,
  overflow: 'hidden',
  borderRadius: '9999px',
  margin: '0 auto',
});

const coinImg = (size: number): CSSProperties => ({
  width: size,
  height: size,
  borderRadius: '9999px',
  objectFit: 'cover',
  display: 'block',
});

const cell: CSSProperties = { textAlign: 'center' };
const cellTitle: CSSProperties = { fontSize: 15, margin: '0 0 12px' };
const cellSub: CSSProperties = { fontSize: 12, color: '#a1a1aa', marginTop: 10 };

const MASK_URL = CREDIT_COIN_P_URL;
const maskStyle: CSSProperties = {
  WebkitMaskImage: `url(${MASK_URL})`,
  maskImage: `url(${MASK_URL})`,
  WebkitMaskSize: '100% 100%',
  maskSize: '100% 100%',
  WebkitMaskPosition: 'center',
  maskPosition: 'center',
  WebkitMaskRepeat: 'no-repeat',
  maskRepeat: 'no-repeat',
  maskMode: 'alpha',
};

export function TesteReflexoPage() {
  return (
    <div
      style={{
        background: '#0b0b10',
        color: '#fff',
        minHeight: '100vh',
        padding: 24,
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>
        Teste isolado — reflexo da moeda + fundo desfocado
      </h1>
      <p style={{ color: '#a1a1aa', fontSize: 14, margin: '0 0 24px' }}>
        Observe cada moeda por 10 segundos. O brilho branco deve atravessar
        a moeda a cada 4,5 segundos.
      </p>

      <div style={{ display: 'flex', gap: 48, flexWrap: 'wrap', marginBottom: 40 }}>
        <div style={cell}>
          <h2 style={cellTitle}>A — máscara no invólucro fixo (atual, 240px)</h2>
          <div className="pf-coin-mask" style={coinWrap(240)}>
            <img src={CREDIT_COIN_P_URL} alt="" style={coinImg(240)} />
            <span aria-hidden="true" className="pf-coin-shine" />
          </div>
          <div style={cellSub}>Se o brilho aparece aqui, o CSS funciona.</div>
        </div>

        <div style={cell}>
          <h2 style={cellTitle}>B — sem máscara (controle, 240px)</h2>
          <div style={coinWrap(240)}>
            <img src={CREDIT_COIN_P_URL} alt="" style={coinImg(240)} />
            <span aria-hidden="true" className="pf-coin-shine" />
          </div>
          <div style={cellSub}>Se aparece aqui mas não em A, a máscara esconde o brilho.</div>
        </div>

        <div style={cell}>
          <h2 style={cellTitle}>C — máscara no brilho (antigo, 240px)</h2>
          <div style={coinWrap(240)}>
            <img src={CREDIT_COIN_P_URL} alt="" style={coinImg(240)} />
            <span aria-hidden="true" className="pf-coin-shine" style={maskStyle} />
          </div>
          <div style={cellSub}>Controle da tentativa anterior.</div>
        </div>

        <div style={cell}>
          <h2 style={cellTitle}>D — tamanho real 24px (atual)</h2>
          <div className="pf-coin-mask" style={coinWrap(24)}>
            <img src={CREDIT_COIN_P_URL} alt="" style={coinImg(24)} />
            <span aria-hidden="true" className="pf-coin-shine" />
          </div>
          <div style={cellSub}>Do jeito que aparece na sidebar.</div>
        </div>
      </div>

      <h1 style={{ fontSize: 20, margin: '0 0 8px' }}>Fundo desfocado (E)</h1>
      <p style={{ color: '#a1a1aa', fontSize: 14, margin: '0 0 24px' }}>
        Atrás da foto nítida, as sobras devem mostrar a mesma imagem
        desfocada — não faixas escuras lisas.
      </p>
      <div
        style={{
          position: 'relative',
          width: 520,
          height: 600,
          background: '#020617',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          margin: '0 auto',
        }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center blur-2xl scale-110 opacity-60"
          style={{ backgroundImage: `url(${CREDIT_COIN_P_URL})` }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: 'rgba(2,6,23,0.3)' }}
        />
        <img
          src={CREDIT_COIN_P_URL}
          alt="foto de teste"
          style={{
            position: 'relative',
            width: '100%',
            maxHeight: 600,
            objectFit: 'contain',
            display: 'block',
          }}
        />
      </div>
    </div>
  );
}
