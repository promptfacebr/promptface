const articleClass =
  'mx-auto max-w-3xl px-4 sm:px-6 py-12 space-y-6 text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed';
const h1Class = 'font-display text-3xl font-bold text-slate-950 dark:text-white';
const h2Class =
  'font-display text-lg font-semibold text-slate-950 dark:text-white pt-2';
const linkClass = 'text-violet-700 dark:text-[#8B5CF6] underline';

function SupportContact() {
  return (
    <p>
      Dúvidas e solicitações:{' '}
      <a href="mailto:contato@promptface.com.br" className={linkClass}>
        contato@promptface.com.br
      </a>
      .
    </p>
  );
}

export function TermsPage() {
  return (
    <article className={articleClass}>
      <h1 className={h1Class}>Termos de Uso — PromptFace</h1>
      <p>
        Última atualização: 11 de dezembro de 2026. Ao criar uma conta em
        promptface.com.br, você concorda com estes termos. O PromptFace é uma
        biblioteca de prompts prontos para criação de fotografias realistas
        com inteligência artificial, usando a sua foto de referência, além de
        recursos de organização, edição de prompts e comunidade. É preciso ter
        18 anos ou mais para criar conta e assinar um plano.
      </p>

      <h2 className={h2Class}>1. Sua conta</h2>
      <p>
        Você é responsável pelas informações cadastradas, por manter um e-mail
        válido e acessível (ele é usado para confirmar a conta, recuperar a
        senha e avisar sobre a assinatura) e por guardar sua senha em sigilo.
        Use apenas fotografias do seu próprio rosto ou de pessoas que
        concederam autorização expressa para esse uso. Atividades realizadas
        com a sua conta são de sua responsabilidade.
      </p>

      <h2 className={h2Class}>2. Uso proibido</h2>
      <p>
        É proibido usar a plataforma para gerar conteúdo sexual ou nudez com
        pessoas reais sem consentimento, qualquer conteúdo envolvendo menores,
        violência, fraude, falsificação de identidade ou documentos, deepfakes
        prejudiciais, material político enganoso e qualquer uso que viole a
        lei ou direitos de terceiros. Violações podem resultar em bloqueio e
        encerramento da conta, sem prejuízo das medidas legais cabíveis.
      </p>

      <h2 className={h2Class}>3. Planos, assinatura e pagamento</h2>
      <p>
        O plano Gratuito dá acesso a uma seleção de prompts. Os planos pagos
        (Essencial, PRO e PREMIUM) liberam a biblioteca completa e os recursos
        descritos na página de planos, nos ciclos mensal, trimestral ou anual.
        O pagamento é processado pela Cakto, nossa parceira de pagamentos, por
        Pix ou cartão de crédito, e a assinatura renova automaticamente ao fim
        de cada ciclo até ser cancelada. Os preços vigentes são os exibidos na
        página de planos no momento da contratação; alterações de preço valem
        apenas para novas contratações e renovações futuras, com aviso prévio.
      </p>
      <p>
        Você pode cancelar a renovação a qualquer momento pelos canais de
        suporte ou pela Cakto. O cancelamento interrompe as próximas cobranças
        e o acesso pago continua até o fim do período já pago. Conforme o art.
        49 do Código de Defesa do Consumidor, você pode desistir da compra em
        até 7 dias corridos contados da contratação, com reembolso integral do
        valor pago, solicitando pelo suporte.
      </p>

      <h2 className={h2Class}>4. Créditos</h2>
      <p>
        Créditos são pacotes avulsos usados em recursos de geração e edição
        dentro da plataforma, quando disponíveis. Eles não fazem parte dos
        planos de assinatura, não são convertíveis em dinheiro e seguem as
        regras exibidas no momento da compra. Em caso de falha técnica em uma
        geração, os créditos reservados são estornados automaticamente.
      </p>

      <h2 className={h2Class}>5. Prompts e conteúdo gerado</h2>
      <p>
        Os prompts da biblioteca são licenciados para o seu uso pessoal na
        criação das suas imagens. Não é permitido revender, redistribuir ou
        publicar a biblioteca de prompts, no todo ou em parte, como produto ou
        serviço concorrente. As imagens que você cria a partir dos prompts são
        suas, respeitadas as regras da ferramenta de IA utilizada e a
        legislação aplicável. Resultados de IA podem variar e não garantimos
        um resultado específico em ferramentas de terceiros.
      </p>

      <h2 className={h2Class}>6. Comunidade</h2>
      <p>
        Ao publicar uma foto na Galeria da Comunidade, você declara ter os
        direitos sobre ela e autoriza sua exibição pública na plataforma,
        associada ao seu primeiro nome e ao selo do seu plano. Você pode
        excluir suas publicações e comentários a qualquer momento. Conteúdo
        que viole estes termos pode ser removido sem aviso prévio.
      </p>

      <h2 className={h2Class}>7. Disponibilidade e alterações</h2>
      <p>
        Trabalhamos para manter a plataforma disponível e segura, mas podem
        ocorrer interrupções para manutenção ou por fatores fora do nosso
        controle. Recursos marcados como &quot;em breve&quot; ainda não fazem
        parte dos planos. Estes termos podem ser atualizados; mudanças
        relevantes serão comunicadas na plataforma ou por e-mail.
      </p>

      <h2 className={h2Class}>8. Suporte</h2>
      <SupportContact />
    </article>
  );
}

export function PrivacyPage() {
  return (
    <article className={articleClass}>
      <h1 className={h1Class}>Política de Privacidade</h1>
      <p>
        Última atualização: 11 de dezembro de 2026. O PromptFace trata seus
        dados cadastrais e suas fotos de referência facial com sigilo. Suas
        referências faciais são privadas por padrão e visíveis apenas para
        você na sua área logada — exceto o que você mesmo publicar na Galeria
        da Comunidade.
      </p>

      <h2 className={h2Class}>1. Dados que tratamos</h2>
      <p>
        Dados de cadastro (nome e e-mail), dados da assinatura e do pagamento
        processados pela Cakto (não armazenamos os dados do seu cartão),
        fotos de referência e imagens que você envia ou gera, prompts
        favoritados, comentários e publicações na comunidade, e registros
        técnicos de acesso e segurança.
      </p>

      <h2 className={h2Class}>2. Nunca treinamos modelos com seu rosto</h2>
      <p>
        As fotos enviadas para o seu Perfil Visual são utilizadas
        exclusivamente no momento da geração ou edição solicitada por você.
        Elas não são comercializadas, tornadas públicas ou usadas para
        treinamento de modelos de inteligência artificial.
      </p>

      <h2 className={h2Class}>3. Com quem compartilhamos</h2>
      <p>
        Usamos fornecedores apenas para operar a plataforma: Supabase (banco
        de dados, autenticação e armazenamento), Cakto (pagamentos e
        assinaturas), Resend (envio de e-mails) e provedores de inteligência
        artificial acionados quando você usa recursos de geração, edição ou
        descrição de fotos. Cada fornecedor trata os dados somente para a
        finalidade contratada. Não vendemos seus dados pessoais.
      </p>

      <h2 className={h2Class}>4. Cookies e armazenamento local</h2>
      <p>
        Usamos armazenamento local do navegador para manter sua sessão,
        preferências e o funcionamento da biblioteca. Não usamos cookies de
        publicidade de terceiros na área logada.
      </p>

      <h2 className={h2Class}>5. Exclusão</h2>
      <p>
        Ao excluir uma foto de referência ou uma imagem gerada, removemos o
        arquivo armazenado e o respectivo registro. Você pode solicitar a
        exclusão da conta e dos seus dados pessoais pelo suporte; registros
        que a lei obriga a guardar (como os de pagamento) são mantidos pelo
        prazo legal.
      </p>

      <h2 className={h2Class}>6. Contato</h2>
      <SupportContact />
    </article>
  );
}

export function LgpdPage() {
  return (
    <article className={articleClass}>
      <h1 className={h1Class}>LGPD — Proteção de Dados Pessoais</h1>
      <p>
        Em conformidade com a Lei Geral de Proteção de Dados (Lei nº
        13.709/2018), detalhamos abaixo como tratamos dados biométricos e
        pessoais no PromptFace:
      </p>
      <h2 className={h2Class}>1. Finalidade e Base Legal</h2>
      <p>
        As imagens faciais enviadas e os atributos do Perfil Visual são
        tratados mediante o seu consentimento explícito e específico (art. 7º,
        I e art. 11, I da LGPD), coletado antes de qualquer upload,
        exclusivamente para gerar e editar fotografias solicitadas por você.
        Dados de cadastro e assinatura são tratados para executar o contrato
        (art. 7º, V) e cumprir obrigações legais e fiscais.
      </p>
      <h2 className={h2Class}>2. Direitos do Titular</h2>
      <p>
        Você pode a qualquer momento confirmar a existência do tratamento,
        acessar, corrigir, exportar ou excluir permanentemente suas fotos e
        dados de perfil diretamente pela plataforma ou pelo canal abaixo, bem
        como revogar o consentimento para o tratamento das suas imagens
        faciais.
      </p>
      <h2 className={h2Class}>3. Encarregado pelo Tratamento de Dados (DPO)</h2>
      <p>
        Para solicitações relacionadas à LGPD, escreva para{' '}
        <a href="mailto:dpo@promptface.com.br" className={linkClass}>
          dpo@promptface.com.br
        </a>{' '}
        ou para nosso suporte geral em{' '}
        <a href="mailto:contato@promptface.com.br" className={linkClass}>
          contato@promptface.com.br
        </a>
        .
      </p>
    </article>
  );
}
