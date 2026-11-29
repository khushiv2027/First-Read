// Orchestrates one brief: plan -> fetch -> funnel -> history -> summarise -> personalise -> deliver.
import crypto from 'node:crypto';
import { INDUSTRIES, MARKETS, ROLES, ROLE_LENS, LIMITS } from './config.js';
import { fetchAll, fetchHistory } from './sources.js';
import { runFunnel } from './funnel.js';
import { suggestQueries, summariseCore, personalise, numberCheck } from './llm.js';
import * as store from './store.js';

export function validate(body = {}) {
  const role = ROLES.includes(body.role) ? body.role : null;
  const industry = INDUSTRIES[body.industry] ? body.industry : null;
  const market = MARKETS[body.market] ? body.market : null;
  if (!role || !industry || !market) throw Object.assign(new Error('Please choose a role, industry and market.'), { status: 400 });
  const company = body.company && INDUSTRIES[industry].companies[body.company] ? body.company : '';
  const email = typeof body.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ? body.email.trim() : '';
  if (body.email && !email) throw Object.assign(new Error('That email address does not look right.'), { status: 400 });
  return { role, industry, market, company, email, strict: !!body.strict };
}

const words = s => new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 3));

function backupSummary(e) {
  const others = e.articles.slice(1, 3).map(a => `${a.source}: "${a.title}"`).join('; ');
  return {
    id: e.id, news_type: e.bucket === 'regulation' ? 'regulation' : 'other', headline: e.title,
    what_happened: `${e.trust.label === 'single-source' ? `According to ${e.source}, ` : ''}${e.title}.${others ? ` Also covered by ${others}.` : ''}`,
    what_to_watch: 'Open the source links for the full story.', disagreement: '', previously: ''
  };
}

function backupWhy(item, role) {
  return `Worth a look for a ${role}: check what this means for ${ROLE_LENS[role].split(',').slice(0, 2).join(' and ')}.`;
}

export async function buildBrief(input, emit = () => {}) {
  const t0 = Date.now();
  const { role, industry, market, company, strict } = input;
  const coreKey = `core:${store.today()}:${industry}:${market}:${company || 'all'}:${strict ? 's' : 'n'}`;
  const steps = [];
  const step = (name, detail) => { steps.push({ name, detail, at: Date.now() - t0 }); emit({ type: 'step', name, detail }); };

  let core = input.nocache ? null : await store.get(coreKey);
  if (core) {
    step('Using today\'s cached analysis', 'Same industry, market and company were analysed in the last 2 hours; only the role-specific lines are rewritten.');
  } else {
    // 1. Plan searches (LLM adds 2 queries; preset queries always run).
    step('Planning searches', 'Preset queries + 2 extra angles suggested by the LLM');
    const qKey = `q:${store.today()}:${industry}:${market}:${company || 'all'}`;
    let extra = await store.get(qKey);
    let queryModel = 'cache';
    if (!extra) {
      try { const r = await suggestQueries(input); extra = r.queries; queryModel = r.model; await store.set(qKey, extra, 12 * 3600); }
      catch { extra = []; queryModel = 'skipped (LLM unavailable)'; }
    }

    // 2. Fetch live sources.
    step('Fetching live sources', market === 'India' ? 'RBI / SEBI / PIB official RSS + Google News (India edition)' : `Google News (${market} edition) incl. regulator names`);
    const { articles, sourcesLog, plan } = await fetchAll({ industry, market, company, extraQueries: extra });
    if (!articles.length) {
      const last = await store.get(`lastgood:${industry}:${market}:${company || 'all'}`);
      if (last) { step('Sources unreachable: using last good brief', 'Backup brief from the most recent successful run'); core = { ...last, backupReason: 'Live sources were unreachable; showing the most recent successful brief.' }; }
      else throw Object.assign(new Error('Could not reach any news source right now. Please try again in a minute.'), { status: 503 });
    }

    if (!core) {
      // 3. Filter funnel.
      step('Filtering', `${articles.length} articles → hard rules → noise removal → events → score → pick`);
      const f = runFunnel(articles, { industry, market, company, strict });
      emit({ type: 'funnel', counts: f.counts });

      // 4. Earlier coverage for "Previously -> Now".
      const toSummarise = f.picked.length ? f.picked : (f.closestMiss ? [f.closestMiss] : []);
      step('Checking earlier coverage', 'Looking back 7 days for ongoing stories');
      const history = {};
      await Promise.all(toSummarise.map(async e => {
        const tw = words(e.title);
        const cutoff = Date.now() - 24 * 3600e3;
        const items = (await fetchHistory(e.keyTerms, market)).filter(h => h.published < cutoff && [...words(h.title)].filter(w => tw.has(w)).length >= 2);
        history[e.id] = items.slice(0, 4);
      }));

      // 5. Summarise (shared core summary per event).
      step('Summarising', 'One shared summary per event, templates by news type, trust wording, number check');
      let summaries = [], summaryModel = 'backup (extractive)', llmAttempts = [];
      if (toSummarise.length) {
        try {
          const r = await summariseCore(toSummarise, history);
          summaries = r.data.items || [];
          summaryModel = r.model; llmAttempts = r.attempts;
        } catch (e) { llmAttempts = e.attempts || [{ error: e.message }]; }
      }
      const byId = Object.fromEntries(summaries.map(s => [s.id, s]));
      const items = toSummarise.map(e => {
        const s = byId[e.id] && byId[e.id].what_happened ? byId[e.id] : backupSummary(e);
        const srcText = e.articles.map(a => `${a.title} ${a.snippet}`).join(' ') + ' ' + (history[e.id] || []).map(h => h.title).join(' ');
        const check = numberCheck(`${s.headline} ${s.what_happened}`, srcText);
        let what = s.what_happened;
        if (check.unverified.length) {
          const kept = what.split(/(?<=[.!?])\s+/).filter(sent => !check.unverified.some(n => sent.replace(/,/g, '').includes(n)));
          what = kept.join(' ') || e.title;
        }
        return {
          id: e.id, bucket: e.bucket, news_type: s.news_type || 'other', headline: s.headline || e.title, what_happened: what,
          what_to_watch: s.what_to_watch || '', disagreement: s.disagreement || '',
          previously: (history[e.id] || []).length ? (s.previously || '') : '',
          numberCheck: { checked: check.checked, removed: check.unverified },
          score: e.score, parts: e.parts, trust: e.trust, published: e.published,
          sources: e.articles.map(a => ({ source: a.source, link: a.link, title: a.title, tier: a.tier })),
          earlier: (history[e.id] || []).map(h => ({ source: h.source, title: h.title, link: h.link, published: h.published }))
        };
      });

      const quiet = f.picked.length === 0;
      core = {
        counts: f.counts, drops: f.drops, threshold: f.threshold, topScored: f.topScored,
        items: quiet ? [] : items,
        closestMiss: quiet ? (items[0] ? { ...items[0], missReason: f.closestMiss?.missReason } : null) : (f.closestMiss ? { title: f.closestMiss.title, score: f.closestMiss.score, missReason: f.closestMiss.missReason, link: f.closestMiss.link } : null),
        quiet, sourcesLog, plan, queryModel, summaryModel, llmAttempts, generatedAt: Date.now()
      };
      await store.set(coreKey, core, LIMITS.cacheSeconds);
      if (!quiet) await store.set(`lastgood:${industry}:${market}:${company || 'all'}`, core, 3 * 86400);
    }
  }

  // 6. Personalise "why it matters" for the role (cached per role).
  step('Personalising for ' + role, `Lens: ${ROLE_LENS[role]}`);
  const targets = core.quiet ? (core.closestMiss?.headline ? [core.closestMiss] : []) : core.items;
  const roleKey = `role2:${coreKey}:${role}:${core.generatedAt}`;
  let cachedRole = await store.get(roleKey);
  let why = cachedRole?.why, overview = cachedRole?.overview || '';
  let roleModel = cachedRole ? 'cache' : 'backup (template)';
  if (!cachedRole && targets.length) {
    try {
      const r = await personalise(targets, input);
      why = Object.fromEntries((r.data.items || []).map(x => [x.id, x.why_it_matters]));
      overview = typeof r.data.overview === 'string' ? r.data.overview : '';
      roleModel = r.model;
      await store.set(roleKey, { why, overview }, LIMITS.cacheSeconds);
    } catch { why = {}; }
  }
  why = why || {};
  if (!overview) overview = core.quiet
    ? 'Nothing today clears the bar for your attention. The closest call is below if you want a look.'
    : `${core.items.length} developments made the cut today. Start with: ${core.items[0].headline}.`;
  const withWhy = it => ({ ...it, why_it_matters: why[it.id] || backupWhy(it, role) });

  const items = core.items.map(withWhy);
  const wordCount = items.reduce((n, it) => n + `${it.headline} ${it.what_happened} ${it.why_it_matters} ${it.what_to_watch} ${it.previously}`.split(/\s+/).length, 0);
  const brief = {
    id: crypto.randomBytes(6).toString('hex'),
    input: { role, industry, market, company, strict },
    dateLabel: new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }),
    counts: core.counts, drops: core.drops, threshold: core.threshold, topScored: core.topScored,
    overview, items, quiet: core.quiet, closestMiss: core.closestMiss ? (core.closestMiss.headline ? withWhy(core.closestMiss) : core.closestMiss) : null,
    readMinutes: Math.max(1, Math.round(wordCount / 200)),
    strict, sourcesLog: core.sourcesLog, plan: core.plan,
    models: { queries: core.queryModel, summary: core.summaryModel, role: roleModel, attempts: core.llmAttempts },
    backupReason: core.backupReason || null,
    steps, cached: steps[0]?.name.startsWith('Using'), generatedAt: core.generatedAt, ms: Date.now() - t0
  };
  await store.set(`brief:${brief.id}`, brief, 7 * 86400);
  return brief;
}
