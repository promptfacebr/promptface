// describe-user-scene — "Copiar foto" / "Criar prompt por foto": descreve
// a foto que o usuário mandou para copiar o cenário. Regra de plano
// validada NO SERVIDOR (migração 32): free_trial e essencial bloqueados;
// PRO até 10 descrições/mês (contando user_scenarios salvos no mês);
// PREMIUM e admin ilimitados. Custa 1 crédito por descrição, debitado só
// quando a descrição sai (via RPC spend_user_credits, atômica).
// A IA descreve APENAS a cena (5 campos). Se houver uma pessoa na foto,
// ela também diz se há pessoa e descreve roupa/pose/estilo DELA em
// campos separados — nunca o rosto, a identidade ou qualquer traço da
// pessoa. O app pergunta ao usuário se ele quer copiar o estilo/roupa
// da pessoa; sem o "sim" dele, esses campos não entram no prompt.
// A imagem chega em base64 no corpo (não por URL), então não há SSRF:
// nada é buscado de URL externa.
// Segredos necessários (os mesmos do describe-scene):
//   DESCRIBE_API_KEY, DESCRIBE_API_BASE_URL, DESCRIBE_API_MODEL
//   (Groq grátis: qwen/qwen3.8-27b — a função lê o modelo do segredo
//   a cada chamada, trocar o modelo não precisa de reimplante.)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const DESCRIBE_COST_CREDITS = 1;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const SYSTEM_PROMPT = `Você descreve fotos para copiar o cenário numa fotografia com IA. Descreva APENAS a cena: roupa, ambiente, pose, iluminação e estilo fotográfico. NUNCA descreva o rosto, a identidade, a idade, o nome ou qualquer traço da pessoa da foto — o rosto de quem vai gerar a foto sempre vem da foto de referência do cliente. Se houver uma pessoa na foto, diga que há pessoa (hasPerson true) e descreva APENAS a roupa, a pose e o estilo dela nos campos personOutfit, personPose e personStyle — sem tocar no rosto dela. Se não houver pessoa, hasPerson é false e os campos da pessoa ficam vazios. Responda SOMENTE com JSON, em português, neste formato exato: {"title": "título curto do cenário", "description": "1 frase descrevendo a cena", "outfit": "roupa da cena (vazio se não houver roupa marcante)", "environment": "ambiente", "pose": "pose", "lighting": "iluminação", "style": "estilo fotográfico", "hasPerson": true ou false, "personOutfit": "roupa da pessoa (só quando há pessoa)", "personPose": "pose da pessoa (só quando há pessoa)", "personStyle": "estilo da pessoa (só quando há pessoa)"}.`;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asBool(value: unknown): boolean {
  return value === true;
}

// Mesmo com response_format json_object, a resposta pode vir com cercas
// de markdown ou texto ao redor. Extrai o primeiro objeto {...}.
function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // tenta sem as cercas de markdown
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      // cai para a extração por chaves
    }
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('no-json');
  return JSON.parse(trimmed.slice(start, end + 1));
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const apiKey = Deno.env.get('DESCRIBE_API_KEY');
    if (!apiKey) return jsonResponse({ error: 'DESCRIBE_API_KEY não configurada.' }, 500);
    const baseUrl = (Deno.env.get('DESCRIBE_API_BASE_URL') || 'https://api.openai.com/v1').replace(/\/$/, '');
    const model = Deno.env.get('DESCRIBE_API_MODEL') || 'gpt-6-luna';

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return jsonResponse({ error: 'Não autenticado.' }, 401);
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return jsonResponse({ error: 'Não autenticado.' }, 401);
    }

    const body = await req.json().catch(() => ({} as Record<string, unknown>));
    let imageBase64 = asText(body.imageBase64);
    const mimeType = asText(body.mimeType);
    if (!imageBase64 || !ALLOWED_MIME_TYPES.includes(mimeType)) {
      return jsonResponse({ error: 'Envie uma imagem válida (JPEG, PNG ou WebP).' }, 400);
    }
    // Aceita data URL ("data:image/jpeg;base64,...") ou base64 puro.
    const dataUrlMatch = imageBase64.match(/^data:([a-z]+\/[a-z0-9.+-]+);base64,(.+)$/i);
    if (dataUrlMatch) {
      if (!ALLOWED_MIME_TYPES.includes(dataUrlMatch[1].toLowerCase())) {
        return jsonResponse({ error: 'Envie uma imagem válida (JPEG, PNG ou WebP).' }, 400);
      }
      imageBase64 = dataUrlMatch[2];
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(imageBase64)) {
      return jsonResponse({ error: 'Imagem inválida.' }, 400);
    }
    const approxBytes = Math.floor((imageBase64.length * 3) / 4);
    if (approxBytes > MAX_IMAGE_BYTES) {
      return jsonResponse({ error: 'Imagem muito grande (máximo 6 MB).' }, 400);
    }

    // Plano + pré-cheque de saldo: sem plano liberado ou sem 1 crédito,
    // nem chama a IA. A regra é a mesma do front
    // (canExtractPromptFromGalleryPhoto), mas quem manda é o servidor.
    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('id, credits, role, plan_id, subscription_status, plan_expires_at')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (profileError || !profile) {
      return jsonResponse({ error: 'Não foi possível conferir seus créditos.' }, 500);
    }
    const planActive =
      profile.subscription_status === 'active' ||
      (profile.plan_expires_at !== null &&
        new Date(profile.plan_expires_at).getTime() > Date.now());
    const isAdmin = profile.role === 'admin';
    const effectivePlan =
      isAdmin || planActive ? profile.plan_id : 'free_trial';
    if (!isAdmin && effectivePlan !== 'pro' && effectivePlan !== 'premium') {
      return jsonResponse(
        {
          error:
            'Criar prompt a partir de foto é um recurso dos planos PRO e PREMIUM.',
          needsUpgrade: true,
        },
        403,
      );
    }
    if (!isAdmin && effectivePlan === 'pro') {
      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(0, 0, 0, 0);
      const { count, error: quotaError } = await supabase
        .from('user_scenarios')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .gte('created_at', monthStart.toISOString());
      if (quotaError) {
        return jsonResponse({ error: 'Não foi possível conferir sua cota mensal.' }, 500);
      }
      if ((count ?? 0) >= 10) {
        return jsonResponse(
          {
            error:
              'Você atingiu o limite de 10 criações por foto deste mês no plano PRO. No PREMIUM é ilimitado.',
            quotaExceeded: true,
          },
          403,
        );
      }
    }
    if (typeof profile.credits !== 'number' || profile.credits < DESCRIBE_COST_CREDITS) {
      return jsonResponse(
        { error: 'Créditos insuficientes para descrever a foto (1 crédito).', needsCredits: true },
        402,
      );
    }

    const isReasoningModel = model.startsWith('gpt-6');
    const chatRes = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: SYSTEM_PROMPT },
              { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
            ],
          },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: 1024,
        ...(isReasoningModel ? { reasoning_effort: 'low' } : {}),
      }),
    });
    if (!chatRes.ok) {
      const detail = await chatRes.text().catch(() => '');
      console.error('Describe-user-scene provider error', chatRes.status, detail.slice(0, 500));
      if (chatRes.status === 429) {
        return jsonResponse({ error: 'Limite do provedor atingido. Espere um pouco e tente de novo.' }, 502);
      }
      return jsonResponse({ error: 'O provedor não conseguiu descrever a foto. Tente de novo.' }, 502);
    }
    const chatJson = await chatRes.json();
    const text = asText(chatJson?.choices?.[0]?.message?.content);
    if (!text) {
      return jsonResponse({ error: 'O provedor não devolveu descrição. Tente de novo.' }, 502);
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = extractJson(text) as Record<string, unknown>;
    } catch {
      console.error('Describe-user-scene output sem JSON', text.slice(0, 500));
      return jsonResponse({ error: 'A resposta da IA veio num formato inesperado. Tente de novo.' }, 502);
    }
    const hasPerson = asBool(parsed.hasPerson);
    const result = {
      title: asText(parsed.title),
      description: asText(parsed.description),
      outfit: asText(parsed.outfit),
      environment: asText(parsed.environment),
      pose: asText(parsed.pose),
      lighting: asText(parsed.lighting),
      style: asText(parsed.style),
      hasPerson,
      personOutfit: hasPerson ? asText(parsed.personOutfit) : '',
      personPose: hasPerson ? asText(parsed.personPose) : '',
      personStyle: hasPerson ? asText(parsed.personStyle) : '',
    };
    if (!result.title || !result.description) {
      return jsonResponse({ error: 'A IA não devolveu título e descrição. Tente de novo.' }, 502);
    }

    // Cobra 1 crédito só depois que a descrição saiu. Se a cobrança
    // falhar (ex.: saldo mudou no meio do caminho), a descrição vai
    // mesmo assim — o custo da IA é zero (Groq grátis) e o usuário não
    // pode perder a descrição por uma corrida de saldo.
    let creditsCharged = false;
    let credits: number | null = null;
    const { data: newBalance, error: spendError } = await supabase.rpc('spend_user_credits', {
      p_amount: DESCRIBE_COST_CREDITS,
      p_operation: 'describe_scene',
      p_reference: 'copiar-foto',
    });
    if (!spendError && typeof newBalance === 'number') {
      creditsCharged = true;
      credits = newBalance;
    } else {
      console.error('describe-user-scene spend falhou', spendError);
    }
    return jsonResponse({ ...result, creditsCharged, credits });
  } catch (err) {
    console.error('describe-user-scene error', err);
    return jsonResponse({ error: 'Não foi possível descrever a foto. Tente de novo.' }, 500);
  }
});
