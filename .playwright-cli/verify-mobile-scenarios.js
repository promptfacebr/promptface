async (page) => {
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!text.includes('WebSocket')) consoleErrors.push(text);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.addInitScript(() => {
    window.localStorage.setItem('promptface_theme', 'dark');
    window.localStorage.setItem('promptface_welcome_tour_seen', '1');
    window.localStorage.setItem('promptface_create_tour_seen', '1');
  });

  await page.route('**/src/lib/supabase.ts*', async (route) => {
    const body = `
export const SUPABASE_CONFIG_ERROR = null;
export function isSupabaseConfigured() { return true; }
const mockUser = { id: 'auth-123', email: 'teste@promptface.com.br', user_metadata: { full_name: 'Pablo Teste' } };
const userRow = {
  id: 'user-123', auth_user_id: 'auth-123', email: 'teste@promptface.com.br',
  name: 'Pablo Teste', role: 'admin', plan_id: 'premium', billing_interval: 'quarterly',
  credits: 1595, subscription_status: 'active', created_at: new Date().toISOString(),
};
const savedScenariosRows = [
  {
    id: 'sc-saved-1', user_id: 'user-123', title: 'Retrato editorial preto e branco',
    description: 'Retrato minimalista em estúdio com luz lateral suave e fundo neutro escuro.',
    outfit: 'Suéter escuro texturizado', environment: 'Estúdio minimalista escuro',
    pose: 'Apoiando o queixo', lighting: 'Luz de janela lateral (Rembrandt)', style: 'Retrato em médio formato (Hasselblad)',
    image_path: 'saved-1.png', has_person: true, person_outfit: 'Suéter escuro', person_pose: 'Queixo', person_style: 'Editorial',
    created_at: new Date().toISOString(),
  },
  {
    id: 'sc-saved-2', user_id: 'user-123', title: 'Balada Neoclub',
    description: 'Luzes neon violeta em pista noturna com profundidade cinematográfica.',
    outfit: 'Jaqueta preta estruturada', environment: 'Clube noturno moderno neon violeta',
    pose: 'De perfil', lighting: 'Fotografia noturna cinematográfica', style: 'Cinematográfico anamórfico 35mm',
    image_path: 'saved-2.png', has_person: true, person_outfit: 'Jaqueta preta', person_pose: 'Perfil', person_style: 'Urbano',
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
];
const tableRows = {
  users: [userRow],
  user_scenarios: savedScenariosRows,
  face_references: [{ id: 'face-1', user_id: 'user-123', filename: 'face-1.webp', mime_type: 'image/webp', consent_accepted: true, face_verified: true, created_at: new Date().toISOString() }],
  generations: [], folders: [], notices: [],
  settings: [{ key: 'waitlist_leadpage', value: { enabled: false } }, { key: 'signup_waitlist_only', value: { enabled: false } }],
  visual_profiles: [{ user_id: 'user-123', gender: 'masculino', preferred_model: 'gemini-nano-banana-2', updated_at: new Date().toISOString() }],
};
function makeQuery(table) {
  let singleMode = null;
  const builder = {
    select() { return builder; }, insert() { return builder; }, update() { return builder; }, delete() { return builder; }, upsert() { return builder; },
    eq() { return builder; }, in() { return builder; }, order() { return builder; }, limit() { return builder; },
    maybeSingle() { singleMode = 'maybe'; return builder; }, single() { singleMode = 'single'; return builder; },
    then(resolve) {
      const rows = tableRows[table] ?? [];
      resolve({ data: singleMode ? (rows[0] ?? null) : rows, error: null });
    },
  };
  return builder;
}
const mockClient = {
  auth: {
    async getSession() { return { data: { session: { user: mockUser, access_token: 'tok' } }, error: null }; },
    async getUser() { return { data: { user: mockUser }, error: null }; },
    onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
    async signOut() { return { error: null }; },
  },
  from(table) { return makeQuery(table); },
  async rpc() { return { data: [], error: null }; },
  storage: { from() { return { async createSignedUrl() { return { data: { signedUrl: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-executivo.webp' }, error: null }; } }; } },
  functions: { async invoke() { return { data: null, error: null }; } },
};
export function getSupabase() { return mockClient; }
export const supabase = mockClient;
`;
    await route.fulfill({ status: 200, contentType: 'application/javascript', body });
  });

  // 1. Mobile 390px CreateDock check
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://localhost:3000/criar', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=Escolha um cenário rápido', { timeout: 15000 });
  await page.waitForTimeout(600);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  await page.screenshot({ path: '.playwright-cli/r2-create-mobile.png', animations: 'disabled' });

  // 2. Desktop /cenarios separated "Meus cenários salvos" tab
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://localhost:3000/cenarios', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('button[role="tab"]:has-text("Meus cenários salvos")', { timeout: 15000 });
  await page.click('button[role="tab"]:has-text("Meus cenários salvos")');
  await page.waitForSelector('text=Retrato editorial preto e branco', { timeout: 10000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '.playwright-cli/r2-scenarios-saved.png', animations: 'disabled' });

  console.log('MOBILE_SCENARIOS_RESULT:' + JSON.stringify({ mobileOverflow, consoleErrors, pageErrors }));
}
