// Model-agnostic LLM layer: Groq (OpenAI-compatible API) with a fallback chain of models.
import { MODEL_CHAIN, ROLE_LENS, INDUSTRIES, COMPANY_PROFILES, INDUSTRY_READERS } from './config.js';
import { aliasesOf } from './sources.js';

// Gemini joins the chain only if GEMINI_API_KEY is set. LEAD_MODEL=gemini puts it first.
const geminiId = () => `gemini:${process.env.GEMINI_MODEL || 'gemini-flash-latest'}`;
export function modelChain() {
  let chain = [...MODEL_CHAIN];
  if (process.env.GEMINI_API_KEY) chain.splice(1, 0, geminiId());
  let lead = process.env.LEAD_MODEL;
  if (lead === 'gemini' && process.env.GEMINI_API_KEY) lead = geminiId();
  return lead && chain.includes(lead) ? [lead, ...chain.filter(m => m !== lead)] : chain;
}
const providerOf = model => model.startsWith('gemini:')
  ? { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: process.env.GEMINI_API_KEY, name: model.slice(7) }
  : { url: 'https://api.groq.com/openai/v1/chat/completions', key: process.env.GROQ_API_KEY, name: model };

function parseJson(s) {
  try { return JSON.parse(s); } catch { /* try to find an object inside */ }
  const m = s && s.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* fall through */ } }
  return null;
}

export async function callLLM({ system, user, maxTokens = 3000, timeoutMs = 25000, chain, deadline }) {
  if (!process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY) throw new Error('No LLM key is set (GROQ_API_KEY or GEMINI_API_KEY)');
  const attempts = [];
  for (const model of chain || modelChain()) {
    const left = deadline ? deadline - Date.now() : timeoutMs;
    if (left < 2500) { attempts.push({ model, ok: false, ms: 0, error: 'skipped: time budget used up' }); continue; }
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), Math.min(timeoutMs, left));
    const started = Date.now();
    try {
      const p = providerOf(model);
      if (!p.key) throw new Error('no API key for this provider');
      const body = {
        model: p.name,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.2,
        max_completion_tokens: maxTokens,
        response_format: { type: 'json_object' }
      };
      if (model.startsWith('openai/gpt-oss') || model.startsWith('gemini:')) body.reasoning_effort = 'low';
      const r = await fetch(p.url, {
        method: 'POST', signal: ctrl.signal,
        headers: { Authorization: `Bearer ${p.key}`, 'Content-Type': 'application/json' },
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

// ---------- Prompts (also shown on the How it works page) ----------

export const PROMPTS = {
  queries: `You write Google News search queries for an executive news brief.
Return JSON: {"queries":[{"bucket":"industry|regulation|competitors|geopolitics","query":"..."}]}
Rules: exactly 2 queries; each under 10 words; use OR and "quotes" like Google News syntax; target emerging angles that the preset queries miss (new regulators, new technologies, supply chain, big customers); no dates; no site: filters.`,

  core: `You are the news desk for "First Read", a brief for senior executives. You summarise EVENTS, each built from headlines and snippets by several outlets.
Return JSON: {"items":[{"id":"","news_type":"","headline":"","what_happened":"","what_to_watch":"","disagreement":"","previously":""}]}
Rules:
- Use ONLY facts present in the sources given. Never invent numbers, names or dates. If a number is not in the sources, leave it out.
- When outlets give different figures, use the figure most outlets agree on. Never treat an example amount in a headline ("Paid Rs 200 and got no SMS?") as the rule itself.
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
- what_to_watch: one sentence naming the next concrete signal: a date, a meeting, a decision-maker or a deadline from the sources. If the sources give nothing concrete, return "". Never write generic lines like "watch for further updates".
- previously: only when "earlier_coverage" shows the same story days ago. Write "Previously: <what was known>. Now: <what changed>." in max 30 words. Otherwise "".
- news_type is one of: regulation, deal, earnings, product, legal, leadership, geopolitics, market, other.`,

  role: `You write the "why it matters" line for each item in a senior executive news brief. You do not know which company the reader works at, so never address the reader.
Return JSON: {"items":[{"id":"","why_it_matters":""}]}
Rules:
- Start with "For <name>:" where <name> is one of the item's target_companies, or the item's target_group when no company is given (e.g. "For banks and fintechs:").
- Then ONE sentence, max 20 words: the concrete consequence for that company or group, seen through the reader's role lens.
- Name the real mechanism: which cost, revenue line, product, customer segment, compliance task or hiring plan moves, and in which direction.
- Use ONLY the item text and the company_profiles given. Never claim an exposure a profile does not list (an IT services firm has no chip supply chain or fab; a bank's competitor's local incident is not the bank's problem).
- If there is no clear, direct link for this role, return "" for that item. An empty line is better than a weak one.
- Never write "you" or "your". Never use: "may need to review", "could impact", "highlights the need", "it is important", "strategic investments", "stay ahead", "closely monitor".
- Never restate the headline. Never invent facts or numbers; never use placeholders like ₹X or N%.`
};

export async function suggestQueries({ industry, market, companies = [], role }) {
  const user = `Industry: ${industry}\nMarket: ${market}\nCompanies: ${companies.join(', ') || 'none (industry view)'}\nReader: ${role}\nDate: ${new Date().toDateString()}`;
  const { data, model, attempts } = await callLLM({ system: PROMPTS.queries, user, maxTokens: 600, timeoutMs: 8000, chain: modelChain().slice(-2).reverse() });
  const queries = (data.queries || []).filter(q => q && typeof q.query === 'string' && q.query.length < 120).slice(0, 2);
  return { queries, model, attempts };
}

// Rotates the chain so parallel batches start on different models (each model has its own per-minute limit).
export const rotatedChain = n => { const c = modelChain(); const k = n % Math.min(2, c.length); return [...c.slice(k), ...c.slice(0, k)]; };

export async function summariseCore(events, history, chain, deadline) {
  const payload = events.map(e => ({
    id: e.id,
    topic: e.bucket,
    trust: e.trust.label,
    sources: e.articles.slice(0, 5).map(a => ({ outlet: a.source, headline: a.title, snippet: a.snippet ? a.snippet.slice(0, 200) : undefined, published: new Date(a.published).toISOString().slice(0, 16) })),
    earlier_coverage: (history[e.id] || []).slice(0, 3).map(h => ({ outlet: h.source, headline: h.title, published: new Date(h.published).toISOString().slice(0, 10) }))
  }));
  return callLLM({ system: PROMPTS.core, user: JSON.stringify({ events: payload }), maxTokens: 500 + 450 * events.length, timeoutMs: 22000, chain, deadline });
}

// Each item sees only the reader's companies in its own industry, plus profiles of every company it names,
// so the model can only claim exposures those companies really have. No overview is written.
export async function personalise(items, { role, companies = [], industries = [], markets = [] }, multi = false, deadline) {
  const user = JSON.stringify({
    reader: { role, lens: ROLE_LENS[role], industries, markets },
    items: items.map(i => {
      const inds = (i.areas || []).map(a => a.split(' · ')[0]);
      const own = companies.filter(c => inds.some(ind => INDUSTRIES[ind]?.companies[c]));
      const text = `${i.headline} ${i.what_happened}`;
      const named = Object.keys(COMPANY_PROFILES).filter(c => aliasesOf(c).some(a => new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)));
      const profiles = Object.fromEntries([...new Set([...own, ...named])].map(c => [c, COMPANY_PROFILES[c]]));
      return { id: i.id, topic: i.bucket, area: i.areas?.[0], target_companies: own.length ? own : null, target_group: own.length ? null : INDUSTRY_READERS[inds[0]] || 'companies in this industry', company_profiles: profiles, headline: i.headline, what_happened: i.what_happened };
    })
  });
  return callLLM({ system: PROMPTS.role, user, maxTokens: 600 + 150 * items.length, timeoutMs: 20000, chain: modelChain(), deadline });
}

// Number check: every number in the summary must appear in the source text.
export function numberCheck(summary, sourceText) {
  const norm = s => s.replace(/,/g, '');
  const src = norm(sourceText.toLowerCase());
  const nums = (norm(summary).match(/\d+(\.\d+)?/g) || []).filter(n => n.length > 0);
  const unverified = [...new Set(nums.filter(n => !new RegExp(`(^|[^0-9.])${n.replace('.', '\\.')}($|[^0-9])`).test(src)))];
  return { checked: nums.length, unverified };
}
