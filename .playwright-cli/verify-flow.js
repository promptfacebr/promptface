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

  await page.setViewportSize({ width: 1440, height: 900 });

  await page.addInitScript(() => {
    window.localStorage.setItem('promptface_theme', 'dark');
    window.localStorage.setItem('promptface_welcome_tour_seen', '1');
    window.localStorage.setItem('promptface_create_tour_seen', '1');
  });

  await page.route('**/src/lib/supabase.ts*', async (route) => {
    const body = `
export const SUPABASE_CONFIG_ERROR = null;
export function isSupabaseConfigured() { return true; }

const mockUser = {
  id: 'auth-123',
  email: 'teste@promptface.com.br',
  user_metadata: { full_name: 'Pablo Teste' },
};

const userRow = {
  id: 'user-123',
  auth_user_id: 'auth-123',
  email: 'teste@promptface.com.br',
  name: 'Pablo Teste',
  role: 'admin',
  plan_id: 'premium',
  billing_interval: 'quarterly',
  credits: 1595,
  subscription_status: 'active',
  created_at: new Date().toISOString(),
};

const savedScenariosRows = [
  {
    id: 'sc-saved-1',
    user_id: 'user-123',
    title: 'Retrato editorial preto e branco',
    description: 'Retrato minimalista em estúdio com luz lateral suave e fundo neutro escuro.',
    outfit: 'Suéter escuro texturizado e óculos de armação clássica',
    environment: 'Estúdio minimalista escuro com fundo fosco',
    pose: 'Apoiando o queixo levemente com expressão confiante',
    lighting: 'Luz de janela lateral (Rembrandt)',
    style: 'Retrato em médio formato (Hasselblad)',
    image_path: 'saved-1.png',
    has_person: true,
    person_outfit: 'Suéter escuro texturizado',
    person_pose: 'Apoiando o queixo levemente',
    person_style: 'Editorial clássico',
    created_at: new Date().toISOString(),
  },
  {
    id: 'sc-saved-2',
    user_id: 'user-123',
    title: 'Balada Neoclub',
    description: 'Luzes neon violeta em pista noturna com profundidade cinematográfica.',
    outfit: 'Jaqueta preta estruturada e camiseta minimalista',
    environment: 'Clube noturno moderno com iluminação neon violeta ao fundo',
    pose: 'De perfil olhando sobre o ombro com taça na mão',
    lighting: 'Fotografia noturna cinematográfica',
    style: 'Cinematográfico anamórfico 35mm',
    image_path: 'saved-2.png',
    has_person: true,
    person_outfit: 'Jaqueta preta estruturada',
    person_pose: 'Perfil descontraído',
    person_style: 'Urbano noturno',
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
];

const tableRows = {
  users: [userRow],
  user_scenarios: savedScenariosRows,
  face_references: [
    {
      id: 'face-1',
      user_id: 'user-123',
      filename: 'face-1.webp',
      mime_type: 'image/webp',
      consent_accepted: true,
      face_verified: true,
      created_at: new Date().toISOString(),
    },
  ],
  generations: [],
  folders: [],
  notices: [],
  settings: [
    { key: 'waitlist_leadpage', value: { enabled: false } },
    { key: 'signup_waitlist_only', value: { enabled: false } },
  ],
  visual_profiles: [
    {
      user_id: 'user-123',
      gender: 'masculino',
      preferred_model: 'gemini-nano-banana-2',
      updated_at: new Date().toISOString(),
    },
  ],
};

function makeQuery(table) {
  let singleMode = null;
  const builder = {
    select() { return builder; },
    insert(payload) {
      const row = Array.isArray(payload) ? payload[0] : payload;
      builder._inserted = { id: 'new-' + Date.now(), created_at: new Date().toISOString(), ...row };
      return builder;
    },
    update() { return builder; },
    delete() { return builder; },
    upsert() { return builder; },
    eq() { return builder; },
    in() { return builder; },
    order() { return builder; },
    limit() { return builder; },
    maybeSingle() { singleMode = 'maybe'; return builder; },
    single() { singleMode = 'single'; return builder; },
    then(resolve, reject) {
      try {
        const rows = tableRows[table] ?? [];
        if (builder._inserted) {
          resolve({ data: builder._inserted, error: null });
          return;
        }
        if (singleMode === 'maybe' || singleMode === 'single') {
          resolve({ data: rows[0] ?? null, error: null });
        } else {
          resolve({ data: rows, error: null });
        }
      } catch (e) {
        if (reject) reject(e);
      }
    },
  };
  return builder;
}

const mockClient = {
  auth: {
    async getSession() {
      return { data: { session: { user: mockUser, access_token: 'tok' } }, error: null };
    },
    async getUser() {
      return { data: { user: mockUser }, error: null };
    },
    onAuthStateChange() {
      return { data: { subscription: { unsubscribe() {} } } };
    },
    async signOut() {
      return { error: null };
    },
  },
  from(table) {
    return makeQuery(table);
  },
  async rpc() {
    return { data: [], error: null };
  },
  storage: {
    from() {
      return {
        async createSignedUrl() {
          return {
            data: {
              signedUrl: 'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/hero-executivo.webp',
            },
            error: null,
          };
        },
        async upload() { return { data: { path: 'mock.webp' }, error: null }; },
        async remove() { return { data: [], error: null }; },
      };
    },
  },
  functions: {
    async invoke() { return { data: null, error: null }; },
  },
};

export function getSupabase() { return mockClient; }
export const supabase = mockClient;
`;
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body,
    });
  });

  // 1. Check /criar?modo=copiar empty upload state
  await page.goto('http://localhost:3000/criar?modo=copiar', { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Copiar foto', { timeout: 15000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: '.playwright-cli/r1-copy-empty.png', fullPage: true });

  const copyEmptyText = await page.locator('body').innerText();
  const hasOneCrInStepper = copyEmptyText.includes('2. Analisar (1 cr)');
  const hasAnalisarStep = copyEmptyText.includes('2. Analisar');

  // 2. Upload synthetic PNG directly via Buffer (no require needed)
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAH0lEQVQYV2NkYGD4z8DAwMgABYxgGgYGBkYGBgYGAAAOAAF7R7oYAAAAAElFTkSuQmCC';
  const fileInput = page.locator('input[type="file"]').first();
  await fileInput.setInputFiles({
    name: 'referencia-teste.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pngBase64, 'base64'),
  });
  await page.waitForSelector('text=Configure como deseja copiar esta foto', { timeout: 10000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: '.playwright-cli/r1-copy-pre.png', fullPage: true });

  const descreverCount = await page.locator('button:has-text("Descrever")').count();
  await page.click('button:has-text("Só cenário e luz")');
  await page.waitForTimeout(150);

  // 3. Switch to "Meus cenários" tab in CopyScenePanel
  await page.click('button[role="tab"]:has-text("Meus cenários")');
  await page.waitForSelector('text=Retrato editorial preto e branco', { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: '.playwright-cli/r1-copy-saved.png', fullPage: true });

  // 4. Navigate to /criar -> interactive scenario stage + open CreateDock "Ajustes"
  await page.goto('http://localhost:3000/criar', { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Escolha um cenário rápido', { timeout: 15000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: '.playwright-cli/r2-create-stage.png', fullPage: false });

  await page.click('button:has-text("Ajustes")');
  await page.waitForSelector('text=Personalizar cenário e cena', { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: '.playwright-cli/r2-create-ajustes.png', fullPage: false });

  // Check mobile 390px overflow & no button overlap on CreateDock
  await page.click('button[aria-label="Fechar painel de ajustes"]');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  await page.screenshot({ path: '.playwright-cli/r2-create-mobile.png', fullPage: false });

  // 5. Navigate back to desktop and check /cenarios separated "Meus cenários salvos" tab
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://localhost:3000/cenarios', { waitUntil: 'networkidle' });
  await page.waitForSelector('button[role="tab"]:has-text("Meus cenários salvos")', { timeout: 15000 });
  await page.click('button[role="tab"]:has-text("Meus cenários salvos")');
  await page.waitForSelector('text=Retrato editorial preto e branco', { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: '.playwright-cli/r2-scenarios-saved.png', fullPage: false });

  console.log('AUDIT_RESULT:' + JSON.stringify({
    hasAnalisarStep,
    hasOneCrInStepper,
    descreverCount,
    mobileOverflow,
    consoleErrors,
    pageErrors,
  }));
}
