// Model-agnostic LLM layer: Groq (OpenAI-compatible API) with a fallback chain of models.
import { MODEL_CHAIN, ROLE_LENS } from './config.js';

export function modelChain() {
  const lead = process.env.LEAD_MODEL;
  return lead ? [lead, ...MODEL_CHAIN.filter(m => m !== lead)] : MODEL_CHAIN;
}

function parseJson(s) {
  try { return JSON.parse(s); } catch { /* try to find an object inside */ }
  const m = s && s.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* fall through */ } }
  return null;
}

export async function callLLM({ system, user, maxTokens = 3000, timeoutMs = 25000, chain }) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('GROQ_API_KEY is not set');
  const attempts = [];
  for (const model of chain || modelChain()) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const started = Date.now();
    try {
      const body = {
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.2,
        max_completion_tokens: maxTokens,
        response_format: { type: 'json_object' }
      };
      if (model.startsWith('openai/gpt-oss')) body.reasoning_effort = 'low';
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST', signal: ctrl.signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 160)}`);
      const j = await r.json();
      const data = parseJson(j.choices?.[0]?.message?.content || '');
      if (!data) throw new Error('response was not valid JSON');
      attempts.push({ model, ok: true, ms: Date.now() - started });
      return { data, model, attempts };
    } catch (e) {
      attempts.push({ model, ok: false, ms: Date.now() - started, error: e.name === 'AbortError' ? 'timeout' : e.message });
    } finally { clearTimeout(t); }
  }
  const err = new Error('All models in the chain failed');
  err.attempts = attempts;
  throw err;
}

// ---------- Prompts (also shown on the Under the hood page) ----------

export const PROMPTS = {
  queries: `You write Google News search queries for an executive news brief.
Return JSON: {"queries":[{"bucket":"industry|regulation|competitors|geopolitics","query":"..."}]}
Rules: exactly 2 queries; each under 10 words; use OR and "quotes" like Google News syntax; target emerging angles that the preset queries miss (new regulators, new technologies, supply chain, big customers); no dates; no site: filters.`,

  core: `You are the news desk for "First Read", a brief for senior executives. You summarise EVENTS, each built from headlines and snippets by several outlets.
Return JSON: {"items":[{"id":"","news_type":"","headline":"","what_happened":"","what_to_watch":"","disagreement":"","previously":""}]}
Rules:
- Use ONLY facts present in the sources given. Never invent numbers, names or dates. If a number is not in the sources, leave it out.
- headline: max 12 words, plain and factual, no clickbait.
- what_happened: 1-2 short sentences. Follow the template for the news_type:
  regulation -> who issued what, what it requires, from when.
  deal -> who, with whom, what kind of deal, size if stated.
  earnings -> the headline number and the direction versus expectations or last year.
  product -> what launched, for whom, what is new about it.
  legal -> who, what action, by which authority or court.
  leadership -> who joins or leaves, which role.
  geopolitics -> which governments, what measure, which goods or sectors are hit.
  market / other -> the single fact that changed.
- Trust wording: if trust is "single-source", say "reportedly" or "according to <outlet>". If trust is "confirmed", state it plainly.
- disagreement: if outlets report different numbers or framings, say so in one sentence naming the outlets; otherwise "".
- what_to_watch: one sentence on the next concrete signal (a date, a decision, a reaction). No generic advice.
- previously: only when "earlier_coverage" shows the same story days ago. Write "Previously: <what was known>. Now: <what changed>." in max 30 words. Otherwise "".
- news_type is one of: regulation, deal, earnings, product, legal, leadership, geopolitics, market, other.`,

  role: `You personalise an executive news brief. For each item write ONE sentence on why it matters to this reader, through their role's lens.
Return JSON: {"items":[{"id":"","why_it_matters":""}]}
Rules: max 30 words each; concrete (name the lever: budget, pricing, a product line, compliance work, hiring, a client segment); if a company is given, relate it to that company and its competitors; never repeat the summary; never invent facts or numbers; no hedging filler like "it is important to note".`
};

export async function suggestQueries({ industry, market, company, role }) {
  const user = `Industry: ${industry}\nMarket: ${market}\nCompany: ${company || 'none (industry view)'}\nReader: ${role}\nDate: ${new Date().toDateString()}`;
  const { data, model, attempts } = await callLLM({ system: PROMPTS.queries, user, maxTokens: 600, timeoutMs: 8000, chain: modelChain().slice(-2).reverse() });
  const queries = (data.queries || []).filter(q => q && typeof q.query === 'string' && q.query.length < 120).slice(0, 2);
  return { queries, model, attempts };
}

export async function summariseCore(events, history) {
  const payload = events.map(e => ({
    id: e.id,
    topic: e.bucket,
    trust: e.trust.label,
    sources: e.articles.map(a => ({ outlet: a.source, headline: a.title, snippet: a.snippet || undefined, published: new Date(a.published).toISOString().slice(0, 16) })),
    earlier_coverage: (history[e.id] || []).map(h => ({ outlet: h.source, headline: h.title, published: new Date(h.published).toISOString().slice(0, 10) }))
  }));
  return callLLM({ system: PROMPTS.core, user: JSON.stringify({ events: payload }), maxTokens: 5000, timeoutMs: 30000 });
}

export async function personalise(items, { role, company, industry, market }) {
  const user = JSON.stringify({
    reader: { role, lens: ROLE_LENS[role], company: company || null, industry, market },
    items: items.map(i => ({ id: i.id, topic: i.bucket, headline: i.headline, what_happened: i.what_happened }))
  });
  return callLLM({ system: PROMPTS.role, user, maxTokens: 2000, timeoutMs: 20000 });
}

// Number check: every number in the summary must appear in the source text.
export function numberCheck(summary, sourceText) {
  const norm = s => s.replace(/,/g, '');
  const src = norm(sourceText.toLowerCase());
  const nums = (norm(summary).match(/\d+(\.\d+)?/g) || []).filter(n => n.length > 0);
  const unverified = [...new Set(nums.filter(n => !new RegExp(`(^|[^0-9.])${n.replace('.', '\\.')}($|[^0-9])`).test(src)))];
  return { checked: nums.length, unverified };
}
