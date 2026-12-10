// prompt-chatbot — Chatbot de personalização de prompts da Biblioteca.
// Edita o prompt de um cenário seguindo a instrução do usuário, com o
// Gemini, e grava a nova versão no histórico (prompt_chatbot_versions).
//
// Cota mensal aplicada no servidor (via RPCs da migração 29):
//   Essencial 5 edições/mês, PRO e PREMIUM ilimitado, Gratuito 0.
// A checagem acontece ANTES de chamar a IA (não gasta Gemini à toa) e a
// gravação é atômica na RPC record_chatbot_version (se a cota estourou na
// corrida, a gravação falha e o erro volta como 429).
//
// Segredos necessários (Edge Function Secrets do Supabase):
//   GEMINI_API_KEY   — chave do Gemini (a mesma já usada pelo describe-scene
//                       em 28/11; se ela foi removida quando o describe passou
//                       para o Groq, recriar com o mesmo nome).
//   GEMINI_API_MODEL — opcional, padrão gemini-2.0-flash.
//
// Corpo esperado: { scenarioId, basePrompt, instruction, label? }
// Resposta: { prompt, version, used, quota, remaining, usedServer: true }
//   - version null = a edição saiu, mas a gravação no histórico falhou
//     (o front-end salva localmente nesse caso).
//   - quota/remaining null = ilimitado.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const SYSTEM_INSTRUCTION = `Você é o editor de prompts do PromptFace. Receba um prompt de fotografia pronto e uma instrução de ajuste do usuário e devolva o prompt editado.

Regras obrigatórias:
- Mantenha a estrutura do prompt (Cenário, Descrição da cena, Roupa e estilo, Ambiente e fundo, Pose e expressão, Iluminação, Estilo fotográfico e lente, Fidelidade facial e realismo) e altere SÓ o que a instrução pede.
- Preserve integralmente o bloco de fidelidade facial e realismo: o prompt nunca pode descrever um rosto, uma identidade, uma idade ou um traço de uma pessoa específica — o rosto sempre vem da foto de referência de quem vai gerar a foto.
- Escreva o prompt final em português, no mesmo tom do original.
- Responda SOMENTE com o prompt editado, sem markdown, sem aspas ao redor, sem explicações e sem texto antes ou depois.`;

const MAX_INSTRUCTION_CHARS = 500;
const MAX_PROMPT_CHARS = 6000;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

// A resposta do Gemini pode vir com cercas de markdown ou texto ao redor.
// Extrai o prompt limpo.
function cleanModelText(text: string): string {
  let cleaned = text.trim();
  const fenced = cleaned.match(/```(?:[a-z]+)?\s*([\s\S]*?)```/i);
  if (fenced) cleaned = fenced[1].trim();
  return cleaned.replace(/^["']|["']$/g, '').trim();
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      return jsonResponse(
        { error: 'GEMINI_API_KEY não configurada no Supabase.' },
        500,
      );
    }
    const model = Deno.env.get('GEMINI_API_MODEL') || 'gemini-2.0-flash';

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
    const scenarioId = asText(body.scenarioId);
    const basePrompt = asText(body.basePrompt);
    const instruction = asText(body.instruction);
    const label = asText(body.label);
    if (!scenarioId) return jsonResponse({ error: 'Cenário inválido.' }, 400);
    if (!basePrompt || basePrompt.length > MAX_PROMPT_CHARS) {
      return jsonResponse({ error: 'Prompt base inválido.' }, 400);
    }
    if (!instruction || instruction.length > MAX_INSTRUCTION_CHARS) {
      return jsonResponse({ error: 'Escreva uma instrução de até 500 caracteres.' }, 400);
    }

    // 1. Cota antes de chamar a IA.
    const { data: quotaData, error: quotaError } = await supabase.rpc(
      'check_prompt_chatbot_quota',
    );
    if (quotaError) {
      return jsonResponse({ error: 'Não foi possível conferir sua cota mensal.' }, 500);
    }
    const quota = quotaData as {
      allowed?: boolean;
      used?: number;
      quota?: number | null;
      plan?: string | null;
    } | null;
    if (quota && quota.allowed === false) {
      return jsonResponse(
        {
          error:
            'Você atingiu o limite de edições mensais do chatbot. Faça upgrade para PRO para editar sem limites.',
          used: quota.used ?? 0,
          quota: quota.quota ?? 0,
        },
        429,
      );
    }

    // 2. Gemini: edita o prompt.
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [
            {
              parts: [
                {
                  text: `Prompt original:\n${basePrompt}\n\nInstrução do usuário:\n${instruction}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
        }),
      },
    );
    if (!geminiRes.ok) {
      return jsonResponse({ error: 'A IA não respondeu. Tente novamente.' }, 502);
    }
    const geminiJson = (await geminiRes.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;
    const rawText = geminiJson?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();
    const editedPrompt = rawText ? cleanModelText(rawText) : '';
    if (!editedPrompt) {
      return jsonResponse({ error: 'A IA não devolveu um prompt válido.' }, 502);
    }

    // 3. Grava a versão no histórico (a RPC reaplica a cota no servidor).
    const { data: recordData, error: recordError } = await supabase.rpc(
      'record_chatbot_version',
      {
        p_scenario_id: scenarioId,
        p_label: label || null,
        p_instruction: instruction,
        p_prompt: editedPrompt,
      },
    );
    if (recordError) {
      // A edição saiu, mas o histórico não gravou (ex.: cota estourou na
      // corrida entre a checagem e a gravação). Devolve o prompt mesmo
      // assim e deixa o front-end salvar localmente.
      const msg = String(recordError.message ?? '');
      if (/limite mensal/i.test(msg)) {
        return jsonResponse(
          { error: 'Você atingiu o limite de edições mensais do chatbot.', prompt: editedPrompt },
          429,
        );
      }
      return jsonResponse({
        prompt: editedPrompt,
        version: null,
        used: (quota?.used ?? 0) + 1,
        quota: quota?.quota ?? null,
        remaining: null,
        usedServer: false,
        warning: 'Não foi possível gravar o histórico da versão no servidor.',
      });
    }
    const record = recordData as {
      version?: number;
      used?: number;
      quota?: number | null;
      remaining?: number | null;
    } | null;
    return jsonResponse({
      prompt: editedPrompt,
      version: record?.version ?? null,
      used: record?.used ?? (quota?.used ?? 0) + 1,
      quota: record?.quota ?? quota?.quota ?? null,
      remaining: record?.remaining ?? null,
      usedServer: true,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Erro interno.' },
      500,
    );
  }
});
