// Multi-provider LLM client: Groq, Google Gemini, OpenAI, Anthropic, OpenRouter, or custom OpenAI-compatible.
const cfg = require('./config');

const PROVIDERS = {
  groq: { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.3-70b-versatile', kind: 'openai' },
  gemini: { label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', defaultModel: 'gemini-2.5-flash', kind: 'openai' },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini', kind: 'openai' },
  anthropic: { label: 'Anthropic', baseUrl: 'https://api.anthropic.com/v1', defaultModel: 'claude-3-5-haiku-latest', kind: 'anthropic' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openai/gpt-4o-mini', kind: 'openai' },
  custom: { label: 'Custom (OpenAI-compatible)', baseUrl: '', defaultModel: '', kind: 'openai' },
};

function resolveConfig(agentLlm) {
  if (agentLlm && agentLlm.apiKey) {
    const p = PROVIDERS[agentLlm.provider] || PROVIDERS.custom;
    const baseUrl = (agentLlm.baseUrl || p.baseUrl || '').replace(/\/$/, '');
    const model = agentLlm.model || p.defaultModel;
    if (baseUrl && model) return { provider: agentLlm.provider || 'custom', kind: p.kind, baseUrl, model, key: agentLlm.apiKey };
  }
  if (cfg.llm.key) {
    return { provider: 'server', kind: 'openai', baseUrl: cfg.llm.baseUrl.replace(/\/$/, ''), model: cfg.llm.model, key: cfg.llm.key };
  }
  return null;
}

const enabled = (agentLlm = null) => !!resolveConfig(agentLlm);

function parseJsonText(txt) {
  const clean = String(txt || '').replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  return JSON.parse(clean);
}

async function generateJSON(system, user, agentLlm = null) {
  const resolved = resolveConfig(agentLlm);
  if (!resolved) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 45000);
  try {
    let txt = '';
    if (resolved.kind === 'anthropic') {
      const r = await fetch(`${resolved.baseUrl}/messages`, {
        method: 'POST',
        signal: ctl.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': resolved.key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: resolved.model,
          max_tokens: 1500,
          temperature: 0.2,
          system: `${system}\nRespond with valid JSON only.`,
          messages: [{ role: 'user', content: user }],
        }),
      });
      if (!r.ok) throw new Error(`LLM HTTP ${r.status}`);
      const j = await r.json();
      txt = j.content?.find((c) => c.type === 'text')?.text || '';
    } else {
      const r = await fetch(`${resolved.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + resolved.key },
        body: JSON.stringify({
          model: resolved.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        }),
      });
      if (!r.ok) throw new Error(`LLM HTTP ${r.status}`);
      const j = await r.json();
      txt = j.choices?.[0]?.message?.content || '';
    }
    return { data: parseJsonText(txt), model: resolved.model, provider: resolved.provider };
  } catch (e) {
    console.warn('[llm] failed, falling back to rule-based report:', e.message);
    return null;
  } finally {
    clearTimeout(t);
  }
}

module.exports = { generateJSON, enabled, resolveConfig, PROVIDERS };
