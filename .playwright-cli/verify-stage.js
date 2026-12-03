async (page) => {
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
const tableRows = {
  users: [userRow], user_scenarios: [],
  face_references: [{ id: 'face-1', user_id: 'user-123', filename: 'face-1.webp', mime_type: 'image/webp', consent_accepted: true, face_verified: true, created_at: new Date().toISOString() }],
  generations: [], folders: [], notices: [],
  settings: [{ key: 'waitlist_leadpage', value: { enabled: false } }, { key: 'signup_waitlist_only', value: { enabled: false } }],
  visual_profiles: [{ user_id: 'user-123', gender: 'masculino', preferred_model: 'gemini-nano-banana-2', updated_at: new Date().toISOString() }],
};
function makeQuery(table) {
  let singleMode = null;
  const builder = {
    select() { return builder; }, eq() { return builder; }, in() { return builder; }, order() { return builder; }, limit() { return builder; },
    maybeSingle() { singleMode = 'maybe'; return builder; }, single() { singleMode = 'single'; return builder; },
    then(resolve) { const rows = tableRows[table] ?? []; resolve({ data: singleMode ? (rows[0] ?? null) : rows, error: null }); },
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
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://localhost:3000/criar', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=Escolha um cenário rápido', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: '.playwright-cli/r3-create-stage.png', animations: 'disabled' });
}
