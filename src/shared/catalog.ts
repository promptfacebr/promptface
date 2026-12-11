export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
}

export type PromptDifficulty = 'iniciante' | 'intermediário' | 'avançado';
export type PromptStatus = 'publicado' | 'rascunho';

export interface ScenarioItem {
  id: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  image: string;
  defaultOutfit: string;
  defaultEnvironment: string;
  defaultPose: string;
  defaultLighting: string;
  defaultStyle: string;
  // Versão em inglês dos campos (para o prompt em inglês). Quando ausente,
  // o prompt em inglês usa o campo em português como fallback.
  titleEn?: string;
  descriptionEn?: string;
  defaultOutfitEn?: string;
  defaultEnvironmentEn?: string;
  defaultPoseEn?: string;
  defaultLightingEn?: string;
  defaultStyleEn?: string;
  popular?: boolean;
  active: boolean;
  isFree?: boolean;
  isPromptOfTheDay?: boolean;
  isProExclusive?: boolean;
  difficulty?: PromptDifficulty;
  tags?: string[];
  copyCount?: number;
  favoriteCount?: number;
  createdAt?: string;
  status?: PromptStatus;
  order?: number;
}

export type PaidPlanId = 'essencial' | 'pro' | 'premium';
export type PlanId = 'free_trial' | PaidPlanId;
export type BillingInterval = 'monthly' | 'quarterly' | 'yearly';

export interface PlanDefinition {
  id: PaidPlanId;
  name: string;
  audience: string;
  badge?: string;
  priceBrl: number;
  priceFormatted: string;
  quarterlyPriceBrl: number;
  quarterlyMonthlyPriceBrl?: number;
  yearlyPriceBrl: number;
  yearlyMonthlyPriceBrl?: number;
  quarterlyBonusCredits: number;
  yearlyBonusCredits: number;
  creditsMonthly: number;
  maxPhotosMonthly: number;
  description: string;
  features: string[];
  highlighted?: boolean;
}

export interface FreePlanDefinition {
  id: 'free_trial';
  name: string;
  audience: string;
  priceBrl: number;
  priceFormatted: string;
  description: string;
  features: string[];
}

export interface CreditPackDefinition {
  id: 'pack-10' | 'pack-30' | 'pack-100';
  credits: number;
  priceBrl: number;
  priceFormatted: string;
  description: string;
  badge?: string;
}

export interface BeforeAfterPair {
  id: string;
  title: string;
  scenarioLabel: string;
  beforeImage: string;
  afterImage: string;
}

/**
 * Logo "P" em line icon (neon violeta→rosa, fundo transparente), enviada
 * pela JR em 29/11/2026 e hospedada no bucket público site-images — o push
 * do GitHub não aceita PNG binário, por isso a logo vive no Supabase, como
 * as fotos do hero. Usada no selo "Acesso antecipado" da Leadpage.
 */
export const LOGO_P_LINE_URL =
  'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/logo-p-line.png';

/**
 * Moeda de crédito com o "P" neon (enviada pela JR em 01/12/2026, reduzida
 * para 256 px em WebP, ~20 KB), hospedada no bucket público site-images.
 * Usada no lugar do ícone genérico de moedas no card de créditos da sidebar.
 * v3: novo desenho enviado pela JR em 01/12/2026 (P em fita 3D dentro do
 * anel duplo) — o ?v=3 força o navegador a buscar o arquivo novo, porque
 * o endereço é o mesmo do anterior.
 */
export const CREDIT_COIN_P_URL =
  '/src/assets/images/promptface_credit_coin_1796243121662.jpg';

export const HERO_SHOWCASE_IMAGES = [
  {
    id: 'hero-deserto',
    label: 'Deserto · Dubai',
    caption: 'Falcão no deserto de Dubai',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-deserto-falcao.webp',
  },
  {
    id: 'hero-favela',
    label: 'Favela · Carros de Luxo',
    caption: 'Noite de luxo na favela com superesportivos',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-favela-carros.webp',
  },
  {
    id: 'hero-executivo',
    label: 'Executivo · CEO',
    caption: 'CEO em lounge de luxo',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-executivo.webp',
  },
  {
    id: 'hero-neve',
    label: 'Neve · Esqui nos Alpes',
    caption: 'Esqui nas montanhas nevadas',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-neve-esqui.webp',
  },
];

/**
 * Pool completo da vitrine (13 fotos): as 4 iniciais + 9 enviadas pela JR em
 * 29/11/2026. A grade mostra 4 por vez e vai trocando (useRotatingHeroImages)
 * sem nunca repetir uma foto entre as 4 visíveis.
 */
export const HERO_SHOWCASE_POOL = [
  ...HERO_SHOWCASE_IMAGES,
  {
    id: 'hero-ferrari-noite',
    label: 'Rua · Ferrari Vermelha',
    caption: 'Com a Ferrari vermelha na rua à noite',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-ferrari-noite.webp',
  },
  {
    id: 'hero-closet-sneakers',
    label: 'Closet · Sneakers',
    caption: 'Selfie no closet com coleção de tênis',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-closet-sneakers.webp',
  },
  {
    id: 'hero-favela-porsche',
    label: 'Favela · Porsche Dourado',
    caption: 'Porsche dourado na rua da favela à noite',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-favela-porsche.webp',
  },
  {
    id: 'hero-sala-leao',
    label: 'Sala · Quadro de Leão',
    caption: 'No sofá da sala com quadro de leão',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-sala-leao.webp',
  },
  {
    id: 'hero-cama-sol',
    label: 'Cama · Luz do Sol',
    caption: 'Acordando com a luz do sol no rosto',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-cama-sol.webp',
  },
  {
    id: 'hero-posto-noite',
    label: 'Posto · Carro Preto',
    caption: 'Encostado no carro preto no posto à noite',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-posto-noite.webp',
  },
  {
    id: 'hero-jetski-lago',
    label: 'Lago · Jet Ski',
    caption: 'De jet ski no lago com chapéu de palha',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-jetski-lago.webp',
  },
  {
    id: 'hero-cafe-flores',
    label: 'Café · Flores',
    caption: 'Café da noite entre flores',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-cafe-flores.webp',
  },
  {
    id: 'hero-terraco-cidade',
    label: 'Terraço · Cidade',
    caption: 'No terraço com vista para a cidade e o mar',
    image: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-terraco-cidade.webp',
  },
];

export const BEFORE_AFTER_PAIRS: BeforeAfterPair[] = [
  {
    id: 'pair-milan',
    title: 'Noite no Terraço',
    scenarioLabel: 'Selfie em casa → Terraço à noite',
    beforeImage:
      'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/ba-antes-selfie.webp',
    afterImage:
      'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/ba-depois-terraco-noite.webp',
  },
  {
    id: 'pair-astronaut',
    title: 'Noite na Cidade',
    scenarioLabel: 'Selfie em casa → Cidade à noite',
    beforeImage:
      'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/ba-antes-selfie.webp',
    afterImage:
      'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/ba-depois-cidade-noite.webp',
  },
  {
    id: 'pair-1920s',
    title: 'Pôr do Sol nas Montanhas',
    scenarioLabel: 'Selfie em casa → Montanhas ao pôr do sol',
    beforeImage:
      'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/ba-antes-selfie.webp',
    afterImage:
      'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/ba-depois-por-do-sol.webp',
  },
];

const IMG_DUBAI = '/src/assets/images/hero_dubai_lambo_1795644049769.jpg';
const IMG_PARIS = '/src/assets/images/hero_paris_editorial_1795644049860.jpg';
const IMG_OFFICE = '/src/assets/images/hero_luxury_office_1795644050857.jpg';
const IMG_BEACH = '/src/assets/images/hero_tropical_beach_1795644051938.jpg';
const IMG_MILAN = '/src/assets/images/ba_result_milan_1795644051857.jpg';
const IMG_ASTRONAUT = '/src/assets/images/ba_astronaut_fixed_1795644946084.jpg';
const IMG_1920 = '/src/assets/images/ba_result_1920s_1795644054285.jpg';
const IMG_MOTO = '/src/assets/images/cat_cars_moto_1795644054947.jpg';
const IMG_FITNESS = '/src/assets/images/cat_fitness_sport_1795644055539.jpg';
const IMG_LIBRARY = '/src/assets/images/cat_vintage_library_1795644126990.jpg';

export const CATEGORIES: CategoryItem[] = [
  {
    id: 'luxo',
    name: 'Luxo e riqueza',
    slug: 'luxo-e-riqueza',
    description: 'Coberturas, iates, jatos executivos e alta relojoaria com iluminação editorial.',
    image: IMG_DUBAI,
  },
  {
    id: 'viagens',
    name: 'Viagens pelo mundo',
    slug: 'viagens-pelo-mundo',
    description: 'Paris, Santorini, Tóquio, Alpes Suíços e destinos icônicos ao ar livre.',
    image: IMG_PARIS,
  },
  {
    id: 'profissoes',
    name: 'Profissões e carreira',
    slug: 'profissoes-e-carreira',
    description: 'Retratos executivos, palestrantes, médicos, arquitetos e estúdios criativos.',
    image: IMG_OFFICE,
  },
  {
    id: 'carros',
    name: 'Carros e motos',
    slug: 'carros-e-motos',
    description: 'Superesportivos, motos de alta cilindrada e pistas no pôr do sol.',
    image: IMG_MOTO,
  },
  {
    id: 'academia',
    name: 'Academia e esportes',
    slug: 'academia-e-esportes',
    description: 'Boxe, corrida ao amanhecer, tênis e treinos de alta performance.',
    image: IMG_FITNESS,
  },
  {
    id: 'moda',
    name: 'Moda e editorial',
    slug: 'moda-e-editorial',
    description: 'Semanas de moda em Milão, capas editoriais e alfaiataria contemporânea.',
    image: IMG_MILAN,
  },
  {
    id: 'fotografia',
    name: 'Fotografia profissional',
    slug: 'fotografia-profissional',
    description: 'Headshots de estúdio, luz natural de janela e retratos em médio formato.',
    image: IMG_LIBRARY,
  },
  {
    id: 'cinematografico',
    name: 'Cinematográfico',
    slug: 'cinematografico',
    description: 'Lentes anamórficas, chuva noturna urbana e estética de longa-metragem.',
    image: IMG_1920,
  },
  {
    id: 'praia',
    name: 'Praia e natureza',
    slug: 'praia-e-natureza',
    description: 'Praias paradisíacas, trilhas na serra, veleiros e golden hour tropical.',
    image: IMG_BEACH,
  },
  {
    id: 'festas',
    name: 'Festas e eventos',
    slug: 'festas-e-eventos',
    description: 'Tapete vermelho, black-tie, terraços noturnos e celebrações exclusivas.',
    image: IMG_MILAN,
  },
  {
    id: 'lifestyle',
    name: 'Estilo de vida',
    slug: 'estilo-de-vida',
    description: 'Cafeterias europeias, leitura em lofts modernos e rotina urbana autêntica.',
    image: IMG_PARIS,
  },
  {
    id: 'historicas',
    name: 'Épocas históricas',
    slug: 'epocas-historicas',
    description: 'Anos 1920 em Nova York, bibliotecas clássicas e retratos de época.',
    image: IMG_1920,
  },
  {
    id: 'fantasia',
    name: 'Fantasia e ficção',
    slug: 'fantasia-e-ficcao',
    description: 'Astronauta na Lua, estações orbitais e mundos futuristas realistas.',
    image: IMG_ASTRONAUT,
  },
  {
    id: 'redes',
    name: 'Redes sociais',
    slug: 'redes-sociais',
    description: 'Avatares magnéticos, retratos para LinkedIn, Instagram e YouTube.',
    image: IMG_OFFICE,
  },
];

interface ScenarioSeed {
  title: string;
  description: string;
  image: string;
  outfit: string;
  environment: string;
  pose: string;
  lighting: string;
  style: string;
  popular?: boolean;
}

const SCENARIO_SEEDS: Record<string, ScenarioSeed[]> = {
  luxo: [
    {
      title: 'Pôr do sol em Dubai com Lamborghini preta',
      description: 'Retrato ao lado de uma Lamborghini preta fosca com o horizonte de Dubai iluminado ao entardecer.',
      image: IMG_DUBAI,
      outfit: 'Terno grafite sob medida e camisa branca aberta no colarinho',
      environment: 'Terraço panorâmico em Dubai com Burj Khalifa ao fundo',
      pose: 'Apoiado de forma descontraída na lateral do carro olhando para a câmera',
      lighting: 'Golden hour quente com contraluz dourado',
      style: 'Editorial Leica 50mm f/1.4 com textura natural',
      popular: true,
    },
    {
      title: 'Jato executivo na pista ao entardecer',
      description: 'Embarque em jato particular com acabamento executivo e céu alaranjado na pista.',
      image: IMG_OFFICE,
      outfit: 'Blazer azul-marinho italiano e relógio minimalista',
      environment: 'Pista privada diante de jato executivo no crepúsculo',
      pose: 'Subindo a escada do jato com expressão serena',
      lighting: 'Luz natural de fim de tarde e reflexos metálicos',
      style: 'Fotografia documental de luxo',
    },
    {
      title: 'Iate no Mediterrâneo em Mônaco',
      description: 'Deck de madeira teca navegando em frente à costa de Mônaco sob sol suave.',
      image: IMG_BEACH,
      outfit: 'Camisa de linho off-white e calça de alfaiataria leve',
      environment: 'Convés superior de superiate com marina de Mônaco ao fundo',
      pose: 'Apoiado no guarda-corpo com sorriso natural',
      lighting: 'Sol mediterrâneo suave de fim de tarde',
      style: 'Editorial náutico em médio formato',
    },
    {
      title: 'Cobertura em Nova York à noite',
      description: 'Janelas piso-teto revelando Manhattan iluminada em ambiente arquitetônico minimalista.',
      image: IMG_OFFICE,
      outfit: 'Suéter de cashmere preto e calça social',
      environment: 'Living de cobertura em Manhattan com vista noturna',
      pose: 'De pé próximo à janela de vidro observando a câmera',
      lighting: 'Luz ambiente quente interna e bokeh urbano externo',
      style: 'Retrato cinematográfico 35mm',
    },
    {
      title: 'Hotel palácio em Lake Como',
      description: 'Varanda de pedra histórica com vista para o lago italiano e montanhas ao amanhecer.',
      image: IMG_MILAN,
      outfit: 'Alfaiataria em seda ou linho em tom neutro',
      environment: 'Terraço clássico italiano à beira do Lago de Como',
      pose: 'Encostado na balaustrada de pedra com postura elegante',
      lighting: 'Luz dourada da manhã refletida na água',
      style: 'Fotografia editorial de revista',
    },
    {
      title: 'Relojoaria suíça em Genebra',
      description: 'Retrato sofisticado em boutique privada de alta relojoaria com detalhes em nogueira.',
      image: IMG_LIBRARY,
      outfit: 'Terno escuro texturizado e camisa social impecável',
      environment: 'Salão reservado em Genebra com iluminação arquitetônica',
      pose: 'Sentado em poltrona de couro com mãos apoiadas na mesa',
      lighting: 'Luz direcional suave tipo janela lateral',
      style: 'Retrato comercial de alta resolução',
    },
  ],
  viagens: [
    {
      title: 'Editorial de moda em Paris',
      description: 'Caminhada por bulevar parisiense clássico com a Torre Eiffel iluminada ao fundo.',
      image: IMG_PARIS,
      outfit: 'Sobretudo camelo sobre gola alta preta',
      environment: 'Rua Haussmann em Paris durante a hora azul',
      pose: 'Caminhando com naturalidade e olhar leve para o lado',
      lighting: 'Crepúsculo azul parisiense com postes quentes',
      style: 'Leica 35mm street editorial',
      popular: true,
    },
    {
      title: 'Terraço branco em Santorini',
      description: 'Cúpulas azuis e Mar Egeu cintilante ao pôr do sol em Oia.',
      image: IMG_BEACH,
      outfit: 'Roupas leves em linho branco e bege',
      environment: 'Terraço tradicional caiado em Santorini',
      pose: 'Apoiado no muro com o mar ao fundo',
      lighting: 'Golden hour mediterrâneo',
      style: 'Fotografia natural de viagem',
    },
    {
      title: 'Cruzamento de Tóquio sob chuva leve',
      description: 'Reflexos coloridos no asfalto molhado em Shibuya com estética de filme.',
      image: IMG_1920,
      outfit: 'Trench coat escuro estruturado',
      environment: 'Rua urbana de Tóquio à noite após a chuva',
      pose: 'Parado em meio ao movimento sutil da rua',
      lighting: 'Luz noturna urbana com reflexos no asfalto',
      style: 'Anamórfico cinematográfico',
    },
    {
      title: 'Chalé nos Alpes Suíços',
      description: 'Varanda de madeira diante de picos nevados e pinheiros ao amanhecer.',
      image: IMG_PARIS,
      outfit: 'Jaqueta de lã pesada e cachecol discreto',
      environment: 'Deck panorâmico em Zermatt com montanhas nevadas',
      pose: 'Segurando caneca de café com vista alpina',
      lighting: 'Luz fria cristalina da manhã na neve',
      style: 'Documental em alta definição',
    },
    {
      title: 'Ponte do Brooklyn ao amanhecer',
      description: 'Calçadão de madeira clássico com skyline de Lower Manhattan sob névoa dourada.',
      image: IMG_OFFICE,
      outfit: 'Jaqueta casual moderna e camiseta neutra',
      environment: 'Passarela da Brooklyn Bridge ao nascer do sol',
      pose: 'Caminhando de frente com sorriso espontâneo',
      lighting: 'Luz suave rosada do amanhecer',
      style: 'Fotografia urbana 50mm',
    },
    {
      title: 'Ruas históricas de Milão',
      description: 'Arquitetura neoclássica milanesa com profundidade de campo cinematográfica.',
      image: IMG_MILAN,
      outfit: 'Blazer estruturado em tom esmeralda ou grafite',
      environment: 'Centro histórico de Milão no fim da tarde',
      pose: 'Retrato meio corpo com expressão confiante',
      lighting: 'Luz quente lateral entre edifícios',
      style: 'Editorial europeu em médio formato',
    },
  ],
  profissoes: [
    {
      title: 'CEO em escritório de luxo',
      description: 'Mesa em travertino com vista panorâmica do centro financeiro ao entardecer.',
      image: IMG_OFFICE,
      outfit: 'Blazer azul-marinho e camisa branca sem gravata',
      environment: 'Escritório executivo envidraçado no último andar',
      pose: 'Sentado atrás da mesa com mãos entrelaçadas e olhar confiante',
      lighting: 'Luz interna equilibrada com crepúsculo urbano',
      style: 'Retrato corporativo editorial',
      popular: true,
    },
    {
      title: 'Palestrante em palco internacional',
      description: 'Momento de apresentação em auditório moderno com plateia em desfoque suave.',
      image: IMG_OFFICE,
      outfit: 'Traje smart casual escuro com microfone discreto',
      environment: 'Palco de conferência tecnológica minimalista',
      pose: 'Gestual natural durante fala envolvente',
      lighting: 'Holofote cênico suave com fundo escuro',
      style: 'Fotojornalismo de evento',
    },
    {
      title: 'Médico especialista em clínica moderna',
      description: 'Ambiente hospitalar limpo e acolhedor transmitindo confiança e autoridade.',
      image: IMG_LIBRARY,
      outfit: 'Jaleco branco impecável sobre roupa social',
      environment: 'Consultório contemporâneo com luz natural de janela',
      pose: 'Em pé com postura serena e sorriso acolhedor',
      lighting: 'Iluminação limpa e natural',
      style: 'Retrato profissional realista',
    },
    {
      title: 'Arquiteto em estúdio de projetos',
      description: 'Mesa ampla com maquetes, plantas técnicas e luz natural de galpão.',
      image: IMG_LIBRARY,
      outfit: 'Camisa preta minimalista ou suéter leve',
      environment: 'Atelier de arquitetura com concreto aparente e madeira',
      pose: 'Analisando projeto sobre a mesa com olhar para a câmera',
      lighting: 'Luz difusa de claraboia',
      style: 'Documental editorial',
    },
    {
      title: 'Advogado em biblioteca jurídica',
      description: 'Estantes clássicas de madeira nobre com atmosfera sóbria e imponente.',
      image: IMG_LIBRARY,
      outfit: 'Terno sob medida e camisa clara',
      environment: 'Biblioteca clássica com luminárias de latão',
      pose: 'Sentado com livro ou pasta executiva',
      lighting: 'Luz natural lateral combinada com abajur quente',
      style: 'Retrato institucional premium',
    },
    {
      title: 'Chef em cozinha gastronômica',
      description: 'Bancada em aço inox escovado durante finalização de prato autoral.',
      image: IMG_1920,
      outfit: 'Dólmã preta minimalista de chef',
      environment: 'Cozinha contemporânea de restaurante premiado',
      pose: 'Concentrado na bancada olhando brevemente para a lente',
      lighting: 'Iluminação quente de cozinha com vapor sutil',
      style: 'Editorial gastronômico',
    },
  ],
  carros: [
    {
      title: 'Ducati preta na estrada alpina',
      description: 'Curvas de montanha ao crepúsculo ao lado de uma superesportiva italiana.',
      image: IMG_MOTO,
      outfit: 'Jaqueta de couro preta e luvas de pilotagem',
      environment: 'Estrada sinuosa nos Alpes europeus',
      pose: 'Em pé ao lado da moto segurando o capacete',
      lighting: 'Céu dramático de fim de tarde',
      style: 'Fotografia automotiva de revista',
      popular: true,
    },
    {
      title: 'Porsche clássico em garagem minimalista',
      description: 'Concreto arquitetônico iluminado por faixa de luz suave destacando linhas clássicas.',
      image: IMG_DUBAI,
      outfit: 'Jaqueta bomber escura e camiseta básica',
      environment: 'Garagem de colecionador em concreto escuro',
      pose: 'Encostado na porta do carro com postura relaxada',
      lighting: 'Luz de estúdio automotivo com reflexos limpos',
      style: 'Editorial automotivo',
    },
    {
      title: 'Ferrari vermelha na Riviera Francesa',
      description: 'Estrada costeira à beira do Mediterrâneo com palmeiras e mar azul profundo.',
      image: IMG_DUBAI,
      outfit: 'Polo de tricô bege e óculos discretos na mão',
      environment: 'Mirante costeiro entre Nice e Mônaco',
      pose: 'Ao volante com vidro aberto ou ao lado do capô',
      lighting: 'Sol dourado da tarde',
      style: 'Fotografia lifestyle de luxo',
    },
    {
      title: 'Pilotagem em autódromo profissional',
      description: 'Box de competição com macacão técnico e clima de corrida.',
      image: IMG_MOTO,
      outfit: 'Macacão de automobilismo minimalista preto e grafite',
      environment: 'Pit lane de autódromo moderno',
      pose: 'Segurando o capacete sob o braço com olhar determinado',
      lighting: 'Luz natural nublada de pista',
      style: 'Fotojornalismo esportivo',
    },
    {
      title: 'SUV blindado na serra com neblina',
      description: 'Ambiente de altitude cercado por araucárias e névoa matinal.',
      image: IMG_MOTO,
      outfit: 'Parka técnica escura e bota de couro',
      environment: 'Estrada de serra com neblina suave',
      pose: 'Ao lado da porta aberta observando a paisagem',
      lighting: 'Luz fria difusa de neblina',
      style: 'Editorial outdoor',
    },
    {
      title: 'Conversível vintage na Califórnia',
      description: 'Rodovia costeira do Pacífico no fim da tarde com clima retrô autêntico.',
      image: IMG_BEACH,
      outfit: 'Camisa aberta sobre regata branca clássica',
      environment: 'Pacific Coast Highway com falésias e oceano',
      pose: 'Sentado no banco do motorista com braço na porta',
      lighting: 'Pôr do sol alaranjado de verão',
      style: 'Filme Kodak Portra 400',
    },
  ],
  academia: [
    {
      title: 'Boxe em estúdio de concreto',
      description: 'Enfaixando as mãos sob foco de luz dramático em academia de alta performance.',
      image: IMG_FITNESS,
      outfit: 'Regata técnica preta e bandagens cinza nas mãos',
      environment: 'Academia de boxe industrial com saco de couro ao fundo',
      pose: 'Sentado no banco de madeira ajustando a bandagem',
      lighting: 'Luz zenital quente com partículas no ar',
      style: 'Editorial esportivo de alto contraste',
    },
    {
      title: 'Corrida ao amanhecer na orla',
      description: 'Pista de corrida à beira-mar com primeiros raios de sol e brisa leve.',
      image: IMG_BEACH,
      outfit: 'Conjunto esportivo respirável escuro',
      environment: 'Calçadão costeiro ao nascer do sol',
      pose: 'Pausa após treino com respiração leve e foco',
      lighting: 'Luz dourada baixa do amanhecer',
      style: 'Fotografia esportiva natural',
    },
    {
      title: 'Quadra de tênis em clube privado',
      description: 'Saibro clássico cercado por ciprestes em luz de fim de tarde.',
      image: IMG_FITNESS,
      outfit: 'Polo esportiva branca clássica',
      environment: 'Quadra de saibro europeia',
      pose: 'Segurando raquete após partida',
      lighting: 'Golden hour suave com sombras longas',
      style: 'Editorial esportivo clássico',
    },
    {
      title: 'Treino de força em academia boutique',
      description: 'Equipamentos pretos foscos e iluminação arquitetônica controlada.',
      image: IMG_FITNESS,
      outfit: 'Camiseta dry-fit ajustada grafite',
      environment: 'Academia privada de design contemporâneo',
      pose: 'Retrato após série com expressão focada',
      lighting: 'Luz lateral recortando definição natural',
      style: 'Fotografia realista sem exageros',
    },
    {
      title: 'Ciclismo de estrada na serra',
      description: 'Topo de montanha ao nascer do dia com bicicleta de carbono.',
      image: IMG_MOTO,
      outfit: 'Bretelle e camisa de ciclismo minimalista',
      environment: 'Mirante de montanha acima das nuvens',
      pose: 'Em pé segurando o guidão e capacete',
      lighting: 'Luz limpa da manhã em altitude',
      style: 'Documental de resistência',
    },
    {
      title: 'Artes marciais em dojo tradicional',
      description: 'Tatame e painéis de madeira com luz filtrada natural.',
      image: IMG_FITNESS,
      outfit: 'Kimono tradicional branco ou preto impecável',
      environment: 'Dojo japonês minimalista',
      pose: 'Postura serena e respeitosa olhando para a lente',
      lighting: 'Luz natural suave vinda de portas shoji',
      style: 'Retrato documental sereno',
    },
  ],
  moda: [
    {
      title: 'Editorial em varanda de Milão',
      description: 'Alfaiataria em seda e arquitetura histórica sob luz dourada italiana.',
      image: IMG_MILAN,
      outfit: 'Blazer de seda esmeralda estruturado e joias discretas',
      environment: 'Sacada de palácio histórico no centro de Milão',
      pose: 'Corpo levemente girado olhando por cima do ombro',
      lighting: 'Pôr do sol suave refletido em pedra clara',
      style: 'Médio formato editorial de moda',
      popular: true,
    },
    {
      title: 'Capa de revista minimalista em estúdio',
      description: 'Fundo cinza texturizado e iluminação esculpida valorizando traços faciais.',
      image: IMG_MILAN,
      outfit: 'Conjunto monocromático de alfaiataria preta',
      environment: 'Estúdio fotográfico minimalista com ciclorama neutro',
      pose: 'Close editorial com queixo levemente erguido',
      lighting: 'Softbox octogonal lateral e recorte sutil',
      style: 'Retrato high-fashion atemporal',
    },
    {
      title: 'Streetwear em bairro criativo de Londres',
      description: 'Fachadas de tijolo aparente e estilo urbano contemporâneo.',
      image: IMG_PARIS,
      outfit: 'Jaqueta oversized estruturada e calça cargo reta',
      environment: 'Rua de Shoreditch em Londres',
      pose: 'Caminhando com mãos nos bolsos',
      lighting: 'Luz nublada suave de Londres com contraste natural',
      style: 'Street style 50mm',
    },
    {
      title: 'Alfaiataria de verão na Riviera',
      description: 'Cores claras e texturas naturais em cenário costeiro sofisticado.',
      image: IMG_BEACH,
      outfit: 'Terno de linho bege leve sobre camisa aberta',
      environment: 'Jardim mediterrâneo próximo ao mar',
      pose: 'Sentado em escadaria de pedra clara',
      lighting: 'Luz quente filtrada por oliveiras',
      style: 'Editorial resort wear',
    },
    {
      title: 'Look monocromático em galeria de arte',
      description: 'Paredes brancas e esculturas minimalistas em museu contemporâneo.',
      image: IMG_OFFICE,
      outfit: 'Casaco estruturado cinza chumbo',
      environment: 'Galeria de arte contemporânea ampla',
      pose: 'Em pé em linha arquitetônica limpa',
      lighting: 'Claraboia difusa de museu',
      style: 'Editorial arquitetônico',
    },
    {
      title: 'Backstage de desfile em Paris',
      description: 'Luzes de camarim e atmosfera dinâmica de semana de moda.',
      image: IMG_MILAN,
      outfit: 'Peça de passarela moderna em tecido nobre',
      environment: 'Bastidores de desfile parisiense',
      pose: 'Olhar direto e intenso antes de entrar na passarela',
      lighting: 'Luz mista de tungstênio e flash suave',
      style: 'Fotojornalismo de moda',
    },
  ],
  fotografia: [
    {
      title: 'Retrato de estúdio com luz de janela',
      description: 'Pele real com textura preservada, fundo escuro neutro e profundidade suave.',
      image: IMG_LIBRARY,
      outfit: 'Gola alta preta ou camisa de algodão egípcio',
      environment: 'Estúdio clássico com fundo grafite texturizado',
      pose: 'Retrato clássico de ombros para cima',
      lighting: 'Luz lateral suave tipo Rembrandt',
      style: 'Hasselblad 80mm f/2.8',
    },
    {
      title: 'Preto e branco dramático Leica',
      description: 'Monocromático rico em tons médios, contraste elegante e granulação sutil.',
      image: IMG_PARIS,
      outfit: 'Casaco escuro minimalista',
      environment: 'Ambiente urbano arquitetônico limpo',
      pose: 'Expressão contemplativa em três quartos',
      lighting: 'Luz natural direcional com sombras profundas',
      style: 'Leica M Monochrom',
    },
    {
      title: 'Headshot corporativo contemporâneo',
      description: 'Ideal para perfis executivos, imprensa e palestras com nitidez impecável.',
      image: IMG_OFFICE,
      outfit: 'Blazer estruturado e camisa limpa',
      environment: 'Interior moderno suavemente desfocado',
      pose: 'Sorriso discreto e olhar direto à câmera',
      lighting: 'Luz frontal suave e preenchimento equilibrado',
      style: '85mm f/1.8 retrato nítido',
    },
    {
      title: 'Luz dourada em campo aberto',
      description: 'Retrato orgânico em meio à vegetação dourada ao fim da tarde.',
      image: IMG_BEACH,
      outfit: 'Suéter leve em tom terroso ou branco',
      environment: 'Campo aberto com montanhas distantes',
      pose: 'Olhar sereno com vento leve nos cabelos',
      lighting: 'Contraluz dourada natural do pôr do sol',
      style: 'Filme analógico suave',
    },
    {
      title: 'Editorial em biblioteca clássica',
      description: 'Atmosfera intelectual entre livros raros e iluminação quente de latão.',
      image: IMG_LIBRARY,
      outfit: 'Blazer verde-escuro ou marrom sobre camisa creme',
      environment: 'Biblioteca histórica com arcos de pedra',
      pose: 'Sentado à mesa segurando livro antigo',
      lighting: 'Janelas góticas altas e luminária quente',
      style: 'Retrato editorial de revista cultural',
    },
    {
      title: 'Retrato em loft industrial',
      description: 'Janelas amplas de ferro preto com luz natural difusa e textura de tijolos.',
      image: IMG_1920,
      outfit: 'Camisa de linho escura com mangas dobradas',
      environment: 'Loft contemporâneo com pé-direito alto',
      pose: 'Sentado em banqueta de madeira',
      lighting: 'Luz difusa abundante de janelas amplas',
      style: '50mm natural documentary',
    },
  ],
  cinematografico: [
    {
      title: 'Chuva noturna com reflexos neon',
      description: 'Cena de filme contemporâneo com bokeh anamórfico e atmosfera noturna.',
      image: IMG_1920,
      outfit: 'Sobretudo escuro com gola levantada',
      environment: 'Rua molhada de metrópole à noite',
      pose: 'Parado sob marquise observando a rua',
      lighting: 'Luz de vitrines quentes e reflexos violetas sutis',
      style: 'Lente anamórfica 40mm cinema',
    },
    {
      title: 'Estação de trem antiga na Europa',
      description: 'Raios de luz atravessando o teto de vidro sobre névoa matinal.',
      image: IMG_PARIS,
      outfit: 'Casaco de lã vintage e mala de couro',
      environment: 'Plataforma ferroviária clássica europeia',
      pose: 'Caminhando ao longo do vagão histórico',
      lighting: 'Feixes de sol matinal em contra-luz',
      style: '35mm cinema still',
    },
    {
      title: 'Sala de música com iluminação dramática',
      description: 'Piano de cauda e luz cênica suave em palco intimista.',
      image: IMG_1920,
      outfit: 'Camisa social preta com mangas dobradas',
      environment: 'Teatro escuro com luz pontual no palco',
      pose: 'Ao lado do piano com olhar introspectivo',
      lighting: 'Spot teatral quente sobre fundo escuro',
      style: 'Cinematografia intimista',
    },
    {
      title: 'Estrada deserta ao crepúsculo',
      description: 'Horizonte infinito com faróis suaves e céu violeta pós-pôr do sol.',
      image: IMG_MOTO,
      outfit: 'Jaqueta de camurça marrom e jeans escuro',
      environment: 'Rodovia no deserto ao entardecer',
      pose: 'Em pé na beira da estrada olhando no horizonte',
      lighting: 'Crepúsculo roxo e âmbar',
      style: 'Cinema road movie 2.39:1',
    },
    {
      title: 'Rooftop chuvoso com vista da cidade',
      description: 'Heliponto ou terraço alto com luzes urbanas em desfoque dramático.',
      image: IMG_DUBAI,
      outfit: 'Jaqueta técnica preta impermeável',
      environment: 'Topo de arranha-céu em metrópole noturna',
      pose: 'Olhar determinado voltado para a câmera',
      lighting: 'Luz fria urbana e recorte traseiro',
      style: 'Thriller cinematográfico realista',
    },
    {
      title: 'Café parisiense em cena de cinema',
      description: 'Mesa de mármore junto à vitrine com chuva suave do lado de fora.',
      image: IMG_PARIS,
      outfit: 'Suéter escuro e blazer leve',
      environment: 'Bistrô tradicional em Paris à noite',
      pose: 'Apoiado na mesa com expressão serena',
      lighting: 'Luz quente de abajur contra janela azulada',
      style: 'Película cinematográfica 35mm',
    },
  ],
  praia: [
    {
      title: 'Praia paradisíaca ao entardecer',
      description: 'Água cristalina, falésias verdes e camisa de linho leve ao vento.',
      image: IMG_BEACH,
      outfit: 'Camisa branca de linho desabotoada e calça leve',
      environment: 'Baía preservada estilo Fernando de Noronha',
      pose: 'Caminhando na beira da água com sorriso natural',
      lighting: 'Golden hour tropical quente',
      style: 'Fotografia documental natural',
      popular: true,
    },
    {
      title: 'Pôr do sol em veleiro no mar aberto',
      description: 'Velas brancas ao fundo com oceano dourado e brisa marítima.',
      image: IMG_BEACH,
      outfit: 'Camiseta leve off-white e bermuda de linho',
      environment: 'Proa de veleiro navegando em mar calmo',
      pose: 'Sentado junto ao cordame olhando para a câmera',
      lighting: 'Luz dourada baixa refletida no mar',
      style: 'Editorial náutico autêntico',
    },
    {
      title: 'Cachoeira na Mata Atlântica',
      description: 'Pedras molhadas, vegetação exuberante e luz filtrada pelas copas.',
      image: IMG_BEACH,
      outfit: 'Roupa leve de trilha ou linho natural',
      environment: 'Poço cristalino cercado por mata nativa',
      pose: 'Em pé sobre pedra natural com fundo de queda d’água',
      lighting: 'Raios suaves de sol atravessando a floresta',
      style: 'Fotografia de natureza em alta definição',
    },
    {
      title: 'Piquenique nas falésias de Portugal',
      description: 'Gramado alto sobre o Atlântico com vista infinita para o oceano.',
      image: IMG_BEACH,
      outfit: 'Cardigã leve bege sobre camiseta branca',
      environment: 'Falésias douradas no Algarve ao fim da tarde',
      pose: 'Sentado com postura relaxada',
      lighting: 'Luz suave atlântica de fim de tarde',
      style: 'Retrato lifestyle europeu',
    },
    {
      title: 'Acampamento de luxo na montanha',
      description: 'Cabana de vidro e madeira diante de vale verde ao amanhecer.',
      image: IMG_MOTO,
      outfit: 'Camisa flanela neutra sobre camiseta básica',
      environment: 'Deck elevado na serra brasileira com neblina no vale',
      pose: 'Apoiado no deck com luz da manhã no rosto',
      lighting: 'Amanhecer suave de montanha',
      style: 'Editorial outdoor aconchegante',
    },
    {
      title: 'Dunas brancas dos Lençóis',
      description: 'Lagoas turquesas entre dunas esculpidas pelo vento no fim da tarde.',
      image: IMG_BEACH,
      outfit: 'Roupas fluidas em tons claros de areia e branco',
      environment: 'Dunas e lagoa cristalina ao pôr do sol',
      pose: 'No topo da duna com silhueta suave do vento',
      lighting: 'Luz dourada rasante desenhando texturas na areia',
      style: 'Fotografia de expedição editorial',
    },
  ],
  festas: [
    {
      title: 'Gala black-tie em salão histórico',
      description: 'Lustres de cristal, mármore e traje de gala sob luz ambiente refinada.',
      image: IMG_MILAN,
      outfit: 'Smoking preto sob medida ou vestido de gala minimalista',
      environment: 'Salão nobre de hotel cinco estrelas',
      pose: 'Em pé com postura elegante e sorriso contido',
      lighting: 'Luz quente de candelabros e preenchimento suave',
      style: 'Fotografia social de alto padrão',
    },
    {
      title: 'Rooftop lounge em São Paulo',
      description: 'Noite vibrante em terraço sofisticado com luzes da cidade ao fundo.',
      image: IMG_OFFICE,
      outfit: 'Look noturno elegante em tons escuros',
      environment: 'Terraço aberto sobre a Avenida Paulista à noite',
      pose: 'Brinde discreto ou retrato descontraído',
      lighting: 'Luz noturna quente com bokeh urbano',
      style: 'Lifestyle noturno realista',
    },
    {
      title: 'Tapete vermelho em festival de cinema',
      description: 'Flashes sutis ao fundo e presença marcante diante das câmeras.',
      image: IMG_MILAN,
      outfit: 'Traje de estreia cinematográfica moderno',
      environment: 'Entrada de teatro internacional à noite',
      pose: 'Olhar direto para a câmera com confiança natural',
      lighting: 'Luz de evento equilibrada com textura real de pele',
      style: 'Cobertura editorial de festival',
    },
    {
      title: 'Jantar à luz de velas em terraço',
      description: 'Mesa posta ao ar livre sob pergolado iluminado por pequenas lâmpadas quentes.',
      image: IMG_1920,
      outfit: 'Camisa social escura ou vestido acetinado',
      environment: 'Terraço gastronômico acolhedor à noite',
      pose: 'Sentado à mesa com expressão sorridente',
      lighting: 'Brilho quente de velas preservando detalhes faciais',
      style: 'Retrato intimista 50mm f/1.4',
    },
    {
      title: 'Festa de réveillon à beira-mar',
      description: 'Branco impecável, brisa noturna e celebração elegante na areia.',
      image: IMG_BEACH,
      outfit: 'Conjunto branco em linho ou seda leve',
      environment: 'Beach club iluminado à noite',
      pose: 'Sorriso espontâneo com mar ao fundo',
      lighting: 'Luz quente festiva sem estourar brancos',
      style: 'Editorial celebração',
    },
    {
      title: 'Cocktails em bar speakeasy',
      description: 'Balcão em madeira escura e iluminação âmbar intimista.',
      image: IMG_1920,
      outfit: 'Blazer de veludo ou lã fina',
      environment: 'Bar clássico reservado',
      pose: 'Apoiado no balcão com postura relaxada',
      lighting: 'Luz âmbar quente de abajures',
      style: 'Filme 35mm noturno',
    },
  ],
  lifestyle: [
    {
      title: 'Manhã em cafeteria artesanal',
      description: 'Mesa de madeira clara, espresso fresco e luz solar entrando pela janela.',
      image: IMG_PARIS,
      outfit: 'Camiseta de algodão pima e jaqueta leve',
      environment: 'Cafeteria europeia acolhedora pela manhã',
      pose: 'Sentado próximo à janela com expressão natural',
      lighting: 'Luz matinal suave atravessando o vidro',
      style: 'Fotografia cotidiana autêntica',
    },
    {
      title: 'Leitura em apartamento minimalista',
      description: 'Sofá de linho, livros de arte e plantas naturais em sala iluminada.',
      image: IMG_LIBRARY,
      outfit: 'Moletom minimalista bege ou malha leve',
      environment: 'Sala escandinava com luz natural abundante',
      pose: 'Relaxado com livro nas mãos olhando para a câmera',
      lighting: 'Luz difusa de tarde em apartamento',
      style: 'Editorial arquitetura e vida',
    },
    {
      title: 'Passeio por livraria independente',
      description: 'Corredores altos cheios de livros e atmosfera cultural acolhedora.',
      image: IMG_LIBRARY,
      outfit: 'Cardigã escuro e camisa casual',
      environment: 'Livraria charmosa com estantes de madeira',
      pose: 'Folheando edição de arte com sorriso leve',
      lighting: 'Luz interna quente e suave',
      style: 'Retrato documental natural',
    },
    {
      title: 'Fim de tarde em mercado de flores',
      description: 'Cores naturais e movimento leve em rua arborizada de bairro.',
      image: IMG_PARIS,
      outfit: 'Trench leve ou camisa jeans clara',
      environment: 'Calçada arborizada europeia',
      pose: 'Caminhando tranquilamente ao sol da tarde',
      lighting: 'Luz dourada filtrada pelas árvores',
      style: 'Leica 35mm natural',
    },
    {
      title: 'Home office criativo de alto padrão',
      description: 'Setup limpo com madeira, luz indireta e janela para área verde.',
      image: IMG_OFFICE,
      outfit: 'Camisa casual confortável em tom neutro',
      environment: 'Estúdio pessoal organizado e moderno',
      pose: 'Apoiado na mesa com sorriso confiante',
      lighting: 'Luz natural suave lateral',
      style: 'Lifestyle produtivo realista',
    },
    {
      title: 'Fim de semana em vinícola na serra',
      description: 'Parreirais dourados ao fundo com taça de tinto em mesa rústica.',
      image: IMG_BEACH,
      outfit: 'Suéter leve claro e calça chino',
      environment: 'Terraço de vinícola no Vale dos Vinhedos',
      pose: 'Contemplando o vale com sorriso sereno',
      lighting: 'Golden hour suave de outono',
      style: 'Editorial enogastronômico',
    },
  ],
  historicas: [
    {
      title: 'Anos 1920 em Nova York',
      description: 'Clube de jazz clássico em Manhattan com alfaiataria risca de giz e luz âmbar.',
      image: IMG_1920,
      outfit: 'Terno três peças risca de giz e gravata de seda',
      environment: 'Salão de madeira nobre estilo anos 1920',
      pose: 'Sentado em poltrona de couro com postura clássica',
      lighting: 'Luz quente de luminárias de época',
      style: 'Película 35mm vintage autêntica',
      popular: true,
    },
    {
      title: 'Paris Belle Époque 1900',
      description: 'Bistrô histórico parisiense com espelhos antigos e charme do início do século.',
      image: IMG_PARIS,
      outfit: 'Sobretudo de lã clássico e colete ajustado',
      environment: 'Café clássico parisiense de 1900',
      pose: 'Retrato em meio corpo com expressão serena',
      lighting: 'Luz suave de janela ampla e lampiões',
      style: 'Fotografia histórica colorizada realista',
    },
    {
      title: 'Londres vitoriana em biblioteca nobre',
      description: 'Salão de estudos do século XIX com volumes antigos e lareira discreta.',
      image: IMG_LIBRARY,
      outfit: 'Casaco estruturado escuro de época',
      environment: 'Biblioteca vitoriana com estantes até o teto',
      pose: 'Junto à escrivaninha antiga',
      lighting: 'Luz dramática de janela em arco',
      style: 'Retrato clássico de época',
    },
    {
      title: 'Anos 1950 na Riviera Italiana',
      description: 'La Dolce Vita em praça de pedra clara à beira-mar.',
      image: IMG_MILAN,
      outfit: 'Vestido midi estruturado ou camisa de colarinho aberto',
      environment: 'Costa Amalfitana estética anos 50',
      pose: 'Olhar clássico sobre o ombro',
      lighting: 'Sol brilhante de verão com filme quente',
      style: 'Kodachrome anos 1950 realista',
    },
    {
      title: 'Anos 1970 em estúdio analógico',
      description: 'Estética musical e cultural dos anos 70 com tons terrosos e vinis.',
      image: IMG_1920,
      outfit: 'Jaqueta de camurça caramelo e camisa aberta',
      environment: 'Estúdio de gravação clássico com madeira e vinis',
      pose: 'Sentado com postura descontraída',
      lighting: 'Luz quente analógica com grão fino',
      style: 'Filme 35mm anos 70',
    },
    {
      title: 'Renascimento em ateliê florentino',
      description: 'Luz natural entrando em oficina de arte com pedra e telas antigas.',
      image: IMG_LIBRARY,
      outfit: 'Túnica ou traje nobre renascentista em tecido pesado',
      environment: 'Ateliê histórico em Florença',
      pose: 'Retrato em três quartos digno de pintura realista',
      lighting: 'Chiaroscuro suave natural de janela',
      style: 'Fotografia realista histórica',
    },
  ],
  fantasia: [
    {
      title: 'Astronauta na Lua e em órbita',
      description: 'Cúpula espacial com a Terra azul brilhando ao fundo e traje detalhado.',
      image: IMG_ASTRONAUT,
      outfit: 'Traje espacial branco detalhado com visor aberto',
      environment: 'Cúpula de nave espacial observando a Terra',
      pose: 'Olhando pela janela espacial com luz azul no rosto',
      lighting: 'Reflexo azul da Terra combinado com painel interno',
      style: 'Fotografia espacial hiper-realista',
      popular: true,
    },
    {
      title: 'Metrópole futurista 2099',
      description: 'Arquitetura suspensa limpa e passarela envidraçada sobre cidade avançada.',
      image: IMG_DUBAI,
      outfit: 'Jaqueta tecnológica minimalista em grafite fosco',
      environment: 'Passarela elevada de cidade futurista ao entardecer',
      pose: 'Em pé observando o horizonte tecnológico',
      lighting: 'Luz fria limpa com toques violetas sutis',
      style: 'Cinema sci-fi fotorrealista',
    },
    {
      title: 'Explorador em Marte ao pôr do sol',
      description: 'Deserto avermelhado marciano visto de base geodésica pressurizada.',
      image: IMG_ASTRONAUT,
      outfit: 'Traje de exploração planetária moderno',
      environment: 'Base científica em Marte com céu rosado',
      pose: 'Retrato realista dentro da escotilha transparente',
      lighting: 'Luz âmbar suave de entardecer marciano',
      style: 'Documental espacial realista',
    },
    {
      title: 'Guardião em fortaleza nórdica',
      description: 'Montanhas enevoadas e vestimenta detalhada em couro e lã natural.',
      image: IMG_MOTO,
      outfit: 'Capa de lã pesada e armadura leve realista',
      environment: 'Penhasco nórdico com fiorde ao fundo',
      pose: 'Postura firme sob vento leve',
      lighting: 'Luz nublada dramática do norte',
      style: 'Épico cinematográfico realista',
    },
    {
      title: 'Laboratório quântico subterrâneo',
      description: 'Corredor circular de vidro e metal escovado com iluminação precisa.',
      image: IMG_ASTRONAUT,
      outfit: 'Traje técnico de pesquisa minimalista',
      environment: 'Instalação científica avançada',
      pose: 'Analisando projeção translúcida discreta',
      lighting: 'Luz fria cirúrgica com reflexos metálicos',
      style: 'Fotografia realista high-tech',
    },
    {
      title: 'Viajante em biblioteca infinita',
      description: 'Salão monumental de arcos luminosos e estantes vertiginosas.',
      image: IMG_LIBRARY,
      outfit: 'Sobretudo elegante atemporal',
      environment: 'Biblioteca monumental com luz dourada',
      pose: 'No centro da escadaria principal',
      lighting: 'Raios volumétricos de luz natural',
      style: 'Cinematografia épica realista',
    },
  ],
  redes: [
    {
      title: 'Retrato magnético para LinkedIn',
      description: 'Autoridade acolhedora, fundo corporativo suave e nitidez natural nos olhos.',
      image: IMG_OFFICE,
      outfit: 'Blazer estruturado ou camisa social moderna',
      environment: 'Escritório contemporâneo luminoso desfocado',
      pose: 'Meio corpo com sorriso confiante e natural',
      lighting: 'Luz natural suave equilibrada',
      style: 'Retrato profissional 85mm',
    },
    {
      title: 'Foto de perfil criativa para Instagram',
      description: 'Cores equilibradas, golden hour e estética espontânea de alta qualidade.',
      image: IMG_PARIS,
      outfit: 'Look casual elegante em tons neutros',
      environment: 'Café ou rua charmosa com bokeh suave',
      pose: 'Olhar espontâneo com leve inclinação',
      lighting: 'Luz dourada lateral suave',
      style: 'Editorial lifestyle 50mm',
    },
    {
      title: 'Capa de canal e podcast no YouTube',
      description: 'Estúdio de gravação com microfone condensador e iluminação envolvente.',
      image: IMG_1920,
      outfit: 'Camiseta premium preta ou blazer casual',
      environment: 'Estúdio de podcast escuro com luz quente e roxa sutil',
      pose: 'Diante do microfone com expressão engajada',
      lighting: 'Luz principal suave e recorte violeta discreto',
      style: 'Retrato digital nítido',
    },
    {
      title: 'Avatar para fundador de startup',
      description: 'Visual moderno de tecnologia sem formalidade excessiva.',
      image: IMG_OFFICE,
      outfit: 'Camiseta minimalista sob blazer leve',
      environment: 'Espaço de inovação com vidro e concreto',
      pose: 'Braços cruzados de forma leve e sorriso seguro',
      lighting: 'Luz limpa de estúdio natural',
      style: 'Editorial tech startup',
    },
    {
      title: 'Foto para bio de palestrante e autor',
      description: 'Presença editorial sóbria ideal para livros, artigos e sites pessoais.',
      image: IMG_LIBRARY,
      outfit: 'Malha fina escura ou blazer texturizado',
      environment: 'Fundo arquitetônico neutro ou biblioteca',
      pose: 'Retrato sereno em três quartos',
      lighting: 'Luz suave de janela lateral',
      style: 'Retrato editorial atemporal',
    },
    {
      title: 'Retrato lifestyle em viagem para stories',
      description: 'Enquadramento vertical 9:16 perfeito para capas e publicações verticais.',
      image: IMG_BEACH,
      outfit: 'Camisa leve aberta sobre camiseta branca',
      environment: 'Mirante costeiro ao pôr do sol',
      pose: 'Corpo inteiro descontraído com paisagem ampla',
      lighting: 'Golden hour quente natural',
      style: 'Fotografia vertical nítida',
    },
  ],
};

const FREE_SCENARIO_IDS = new Set([
  'luxo-1',
  'viagens-1',
  'profissoes-1',
  'moda-1',
  'redes-1',
]);

const PROMPT_OF_THE_DAY_ID = 'fotografia-1';

const PRO_EXCLUSIVE_SCENARIO_IDS = new Set([
  'luxo-2',
  'luxo-4',
  'carros-1',
  'cinematografico-1',
  'cinematografico-5',
  'moda-2',
  'fantasia-1',
  'historicas-1',
]);

export const INITIAL_SCENARIOS: ScenarioItem[] = CATEGORIES.flatMap(
  (category, catIdx) => {
    const seeds = SCENARIO_SEEDS[category.id] ?? [];
    return seeds.map((seed, idx) => {
      const id = `${category.id}-${idx + 1}`;
      const order = catIdx * 6 + idx + 1;
      const isFree = FREE_SCENARIO_IDS.has(id);
      const isPromptOfTheDay = id === PROMPT_OF_THE_DAY_ID;
      const isProExclusive = PRO_EXCLUSIVE_SCENARIO_IDS.has(id);
      const difficulty =
        idx % 3 === 0 ? 'iniciante' : idx % 3 === 1 ? 'intermediário' : 'avançado';
      const dayOffset = (order * 2) % 60;
      const createdAt = new Date(Date.UTC(2026, 10, 1 + dayOffset)).toISOString();
      const baseCopies = isFree || isPromptOfTheDay ? 180 + order * 3 : 42 + ((order * 13) % 120);
      const baseFavs = Math.round(baseCopies * 0.42);
      const tags = [
        category.name.split(' ')[0].toLowerCase(),
        isProExclusive ? 'exclusivo-pro' : 'retrato',
        seed.lighting.toLowerCase().includes('noite') || seed.lighting.toLowerCase().includes('noturn')
          ? 'noturno'
          : 'luz-natural',
      ];

      return {
        id,
        categoryId: category.id,
        categoryName: category.name,
        title: seed.title,
        description: seed.description,
        image: seed.image,
        defaultOutfit: seed.outfit,
        defaultEnvironment: seed.environment,
        defaultPose: seed.pose,
        defaultLighting: seed.lighting,
        defaultStyle: seed.style,
        popular: Boolean(seed.popular),
        active: true,
        isFree,
        isPromptOfTheDay,
        isProExclusive,
        difficulty,
        tags,
        copyCount: baseCopies,
        favoriteCount: baseFavs,
        createdAt,
        status: 'publicado',
        order,
      };
    });
  }
);

export const FREE_PLAN_DEFINITION: FreePlanDefinition = {
  id: 'free_trial',
  name: 'Gratuito',
  audience: 'Para começar na biblioteca',
  priceBrl: 0,
  priceFormatted: 'R$ 0',
  description:
    'Experimente a biblioteca de prompts sem cartão e copie os cenários liberados gratuitamente.',
  features: [
    '10 prompts liberados toda semana (trocam segunda-feira)',
    'Prompt do dia liberado (1 por dia)',
    'Copiar os prompts liberados com 1 clique',
    'Favoritar os seus prompts preferidos',
  ],
};

export const INITIAL_PLANS: PlanDefinition[] = [
  {
    id: 'essencial',
    name: 'Essencial',
    audience: 'Para quem quer todos os prompts',
    priceBrl: 19.9,
    priceFormatted: 'R$ 19,90',
    quarterlyPriceBrl: 53.7,
    quarterlyMonthlyPriceBrl: 17.9,
    yearlyPriceBrl: 191.0,
    yearlyMonthlyPriceBrl: 15.9,
    quarterlyBonusCredits: 0,
    yearlyBonusCredits: 0,
    creditsMonthly: 0,
    maxPhotosMonthly: 0,
    description:
      'Desbloqueie toda a biblioteca de prompts prontos, organize pastas e edite com o chatbot.',
    features: [
      'Acesso a todos os prompts prontos da biblioteca',
      'Copiar prompts ilimitado em qualquer IA',
      'Favoritos ilimitados com pastas e coleções',
      'Compartilhar com seu código de convite',
      '5 edições por mês com o chatbot de prompts',
    ],
  },
  {
    id: 'pro',
    name: 'PRO',
    audience: 'Para criadores e redes sociais',
    badge: 'Mais popular',
    priceBrl: 39.9,
    priceFormatted: 'R$ 39,90',
    quarterlyPriceBrl: 107.7,
    quarterlyMonthlyPriceBrl: 35.9,
    yearlyPriceBrl: 383.0,
    yearlyMonthlyPriceBrl: 31.9,
    quarterlyBonusCredits: 0,
    yearlyBonusCredits: 0,
    creditsMonthly: 0,
    maxPhotosMonthly: 0,
    description:
      'Chatbot ilimitado com histórico de versões, variações automáticas e criação de prompts por foto.',
    features: [
      'Tudo do plano Essencial incluído',
      'Chatbot de prompts com histórico ilimitado (v1, v2, v3)',
      '3 variações automáticas em 1 clique (ousado, elegante, casual)',
      'Criar prompt a partir de foto (10 por mês)',
      'Coleção exclusiva de prompts PRO',
      'Exportar seus prompts em PDF',
    ],
    highlighted: true,
  },
  {
    id: 'premium',
    name: 'PREMIUM',
    audience: 'Para uso intenso e sob medida',
    priceBrl: 79.9,
    priceFormatted: 'R$ 79,90',
    quarterlyPriceBrl: 215.7,
    quarterlyMonthlyPriceBrl: 71.9,
    yearlyPriceBrl: 767.0,
    yearlyMonthlyPriceBrl: 63.9,
    quarterlyBonusCredits: 0,
    yearlyBonusCredits: 0,
    creditsMonthly: 0,
    maxPhotosMonthly: 0,
    description:
      'Extração de prompts por foto ilimitada, 1 prompt sob medida por mês, votação e 10% nos pacotes de créditos.',
    features: [
      'Tudo do plano PRO incluído',
      'Criar prompt a partir de foto ilimitado',
      '1 prompt personalizado por mês feito sob medida',
      'Votar nos próximos cenários da biblioteca',
      '10% de desconto nos pacotes avulsos de créditos',
      'Acesso antecipado a novidades, suporte prioritário e selo PREMIUM',
    ],
  },
];

export const CREDIT_PACKS: CreditPackDefinition[] = [
  {
    id: 'pack-10',
    credits: 10,
    priceBrl: 4.9,
    priceFormatted: 'R$ 4,90',
    description: 'Para testar a geração de fotos no site assim que abrir.',
  },
  {
    id: 'pack-30',
    credits: 30,
    priceBrl: 12.9,
    priceFormatted: 'R$ 12,90',
    description: 'Pacote intermediário para criar várias fotos com seu rosto.',
    badge: 'Melhor equilíbrio',
  },
  {
    id: 'pack-100',
    credits: 100,
    priceBrl: 39.9,
    priceFormatted: 'R$ 39,90',
    description: 'Maior economia por crédito para geração no site e Studio.',
    badge: 'Maior economia',
  },
];

export const FAQ_ITEMS = [
  {
    q: 'Como funciona a biblioteca de prompts do PromptFace?',
    a: 'Você escolhe um cenário pronto, vê o prompt completo estruturado com roupa, pose, ambiente, luz e câmera, copia com um clique ou personaliza pelo nosso chatbot editor — e usa em qualquer ferramenta de imagem com IA usando sua foto de referência.',
  },
  {
    q: 'Onde posso usar os prompts do PromptFace?',
    a: 'Os prompts funcionam em qualquer gerador de imagens com inteligência artificial que aceite foto de referência e instrução em texto, como Gemini, ChatGPT, Midjourney e Flux. Você também poderá gerar direto aqui no site assim que a geração abrir.',
  },
  {
    q: 'O que vem no plano Gratuito?',
    a: 'No plano Gratuito você já acessa 10 prompts completos da biblioteca toda semana (trocam segunda-feira) e o Prompt do dia (liberado 1 vez por dia para todos), podendo copiar e favoritar sem cadastrar cartão.',
  },
  {
    q: 'Como funciona o chatbot de edição e o Criar prompt por foto?',
    a: 'Dentro de cada prompt há um chatbot que adapta roupa, horário, clima ou estilo mantendo o prompt original salvo no histórico (v1, v2, v3). No modo Criar prompt, você envia uma foto de referência e a IA descreve apenas a cena — sem copiar o rosto — com 10 análises/mês no PRO e uso ilimitado no PREMIUM.',
  },
  {
    q: 'Os planos incluem créditos para gerar fotos no site?',
    a: 'Não. A geração de fotos dentro do site está em breve e os planos assinados dão acesso à biblioteca de prompts, chatbot e criação por foto. Quando a geração abrir, você poderá usar pacotes avulsos de créditos (com 10% de desconto no plano PREMIUM).',
  },
  {
    q: 'Como funcionam os ciclos Trimestral (-10%) e Anual (-20%)?',
    a: 'No ciclo Trimestral você economiza 10% no valor mensal pagando a cada 3 meses; no Anual o desconto é de 20% na cobrança anual. Você pode cancelar ou mudar de plano em Meu Espaço quando quiser.',
  },
];

export const CUSTOMIZATION_OPTIONS = {
  aspectRatios: [
    { id: '3:4', label: 'Retrato (3:4)' },
    { id: '1:1', label: 'Quadrado (1:1)' },
    { id: '16:9', label: 'Paisagem (16:9)' },
    { id: '9:16', label: 'Vertical Stories (9:16)' },
  ],
  lighting: [
    'Luz natural de golden hour',
    'Iluminação de estúdio suave',
    'Crepúsculo urbano / hora azul',
    'Luz de janela lateral (Rembrandt)',
    'Fotografia noturna cinematográfica',
  ],
  styles: [
    'Fotografia editorial Leica 50mm',
    'Retrato em médio formato (Hasselblad)',
    'Cinematográfico anamórfico 35mm',
    'Documental espontâneo natural',
    'Corporativo nítido 85mm',
  ],
};
