// Orchestrates one brief: areas -> fetch + funnel per area (cached per slice) -> merge across areas ->
// pick (slots per area) -> history -> summarise (shared, cached per event) -> personalise -> deliver.
import crypto from 'node:crypto';
import { INDUSTRIES, MARKETS, ROLES, ROLE_LENS, ROLE_TERMS, LIMITS, PICK, SELECT_LIMITS, COUNTRIES } from './config.js';
import { fetchAll, fetchHistory, aliasesOf } from './sources.js';
import { runFunnel, tokens, hasTerm } from './funnel.js';
import { suggestQueries, summariseCore, personalise, numberCheck, rotatedChain } from './llm.js';
import * as store from './store.js';

const bad = msg => Object.assign(new Error(msg), { status: 400 });
const list = v => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(',') : []).map(x => String(x).trim()).filter(Boolean);

export function validate(body = {}) {
  const role = ROLES.includes(body.role) ? body.role : null;
  const industries = [...new Set(list(body.industries ?? body.industry))].filter(i => INDUSTRIES[i]);
  let markets = [...new Set(list(body.markets ?? body.market))].filter(m => MARKETS[m]);
  if (markets.includes('Global')) markets = ['Global']; // Global already covers every country
  if (!role || !industries.length || !markets.length) throw bad('Please choose a role, at least one industry and at least one market.');
  if (industries.length > SELECT_LIMITS.industries) throw bad(`Choose up to ${SELECT_LIMITS.industries} industries.`);
  if (markets.length > SELECT_LIMITS.markets) throw bad(`Choose up to ${SELECT_LIMITS.markets} markets.`);
  const companies = [...new Set(list(body.companies ?? body.company))].filter(c => industries.some(i => INDUSTRIES[i].companies[c]));
  if (companies.length > SELECT_LIMITS.companies) throw bad(`Choose up to ${SELECT_LIMITS.companies} companies.`);
  const email = typeof body.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ? body.email.trim() : '';
  if (body.email && !email) throw bad('That email address does not look right.');
  return { role, industries, markets, companies, email };
}

const words = s => new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 3));
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const normTitle = t => t.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 90);

function backupSummary(e) {
  const others = e.articles.slice(1, 3).map(a => `${a.source}: "${a.title}"`).join('; ');
  return {
    news_type: e.bucket === 'regulation' ? 'regulation' : 'other', headline: e.title,
    what_happened: `${e.trust.label === 'single-source' ? `According to ${e.source}, ` : ''}${e.title}.${others ? ` Also covered by ${others}.` : ''}`,
    what_to_watch: '', disagreement: '', previously: ''
  };
}

// No template filler: if the model gives no concrete line, the item simply has no "why it matters".
function backupWhy() { return ''; }

// Role-based ranking: multiply the importance score by 0.8-1.2 by how many of the role's topic words the event hits.
export function roleFit(e, role) {
  const txt = e.articles.map(a => `${a.title} ${a.snippet || ''}`).join(' ');
  const hits = (ROLE_TERMS[role] || []).filter(t => hasTerm(txt, t)).length;
  return +Math.min(1, hits / 3).toFixed(2);
}
const ALL_COMPANIES = [...new Set(Object.values(INDUSTRIES).flatMap(i => [...Object.keys(i.companies), ...Object.values(i.companies).flat()]))];
const companiesIn = title => ALL_COMPANIES.filter(c => aliasesOf(c).some(n => hasTerm(title, n)));

export function areasOf({ industries, markets, companies }) {
  return industries.flatMap(industry => markets.map(market => ({
    industry, market, label: `${industry} · ${market}`,
    companies: companies.filter(c => INDUSTRIES[industry].companies[c]).sort()
  })));
}

// One area = one industry x market slice. Fetch + funnel results are cached per slice, so any brief
// that includes "AI · India" (alone or with other areas) reuses the same work for 2 hours.
async function runSlice(area, ctx) {
  const key = `slice:${store.today()}:${area.industry}:${area.market}:${area.companies.join('+') || 'all'}`;
  const hit = ctx.nocache ? null : await store.get(key);
  if (hit) return { ...hit, cached: true };

  let extra = [], queryModel = 'templates only';
  if (ctx.llmQueries) {
    const qKey = `q:${store.today()}:${area.industry}:${area.market}:${area.companies.join('+') || 'all'}`;
    extra = await store.get(qKey);
    queryModel = 'cache';
    if (!extra) {
      try { const r = await suggestQueries({ ...area, role: ctx.role }); extra = r.queries; queryModel = r.model; await store.set(qKey, extra, 12 * 3600); }
      catch { extra = []; queryModel = 'skipped (LLM unavailable)'; }
    }
  }
  const { articles, sourcesLog, plan } = await fetchAll({ ...area, extraQueries: extra, memo: ctx.memo });
  const f = runFunnel(articles, area);
  const res = { ...area, counts: f.counts, drops: f.drops, scored: f.scored.slice(0, 25), sourcesLog, plan, queryModel, ok: articles.length > 0 };
  if (res.ok) await store.set(key, res, LIMITS.cacheSeconds);
  return res;
}

// Merge events across areas. If the same event shows up in two areas, it becomes one item tagged with
// both areas (a fact about where it appeared) and gets a small score boost. No interpretation is added.
function mergeAreas(slices) {
  const merged = [];
  slices.forEach((s, ai) => {
    for (const e of s.scored) {
      const tok = tokens(e.title);
      const dup = merged.find(m => !m.areas.includes(s.label) && (() => {
        let inter = 0; for (const t of tok) if (m.tok.has(t)) inter++;
        return inter >= 3 && inter / Math.max(1, Math.min(tok.size, m.tok.size)) >= PICK.clusterOverlap;
      })());
      if (dup) {
        dup.areas.push(s.label);
        dup.matchedCompanies = [...new Set([...dup.matchedCompanies, ...(e.matchedCompanies || [])])];
        const links = new Set(dup.articles.map(a => a.link));
        for (const a of e.articles) if (!links.has(a.link) && dup.articles.length < 8) dup.articles.push(a);
        continue;
      }
      merged.push({ ...e, id: `a${ai}${e.id}`, areaIdx: ai, market: s.market, areas: [s.label], matchedCompanies: e.matchedCompanies || [], tok });
    }
  });
  const bySlice = Object.fromEntries(slices.map(s => [s.label, s]));
  for (const m of merged) {
    if (m.areas.length > 1) {
      // Main area = the one whose market the story actually names (e.g. "Arizona" -> US), else where it was found first.
      const txt = m.articles.map(a => `${a.title} ${a.snippet || ''}`).join(' ');
      const fit = label => MARKETS[bySlice[label].market].terms.filter(t => hasTerm(txt, t)).length;
      m.areas.sort((a, b) => fit(b) - fit(a));
      const main = bySlice[m.areas[0]];
      m.areaIdx = slices.indexOf(main); m.market = main.market;
      // Boost only when the story spans industries. The same story in two national news editions is not extra evidence.
      const inds = new Set(m.areas.map(l => bySlice[l].industry)).size;
      if (inds > 1) { m.crossBoost = +(PICK.crossAreaBoost * (inds - 1)).toFixed(3); m.score = +Math.min(1, m.score + m.crossBoost).toFixed(3); }
    }
    delete m.tok;
  }
  return merged.sort((a, b) => b.score - a.score);
}

// Final pick: N slots by number of areas; each area gets its best event first (if any clears the floor),
// then the rest go purely by score, max 2 per topic per area.
function pick(merged, slices, role) {
  const N = PICK.itemsByAreas[slices.length] || PICK.maxItems;
  for (const e of merged) { e.roleFit = roleFit(e, role); e.roleScore = +Math.min(1, e.score * (0.8 + 0.4 * e.roleFit)).toFixed(3); }
  merged.sort((a, b) => b.roleScore - a.roleScore);
  const eligible = merged.filter(e => e.score >= PICK.minScore);
  const picked = [], perKey = {}, perCo = {};
  const keyOf = e => `${e.areaIdx}:${e.bucket}`;
  // Near-duplicate guard: two headlines sharing 3+ key words and 40% of the shorter one are the same story.
  const tok = new Map(merged.map(e => [e, tokens(e.title)]));
  const sameStory = e => picked.some(p => { let n = 0; for (const t of tok.get(e)) if (tok.get(p).has(t)) n++; return n >= 3 && n / Math.max(1, Math.min(tok.get(e).size, tok.get(p).size)) >= 0.4; });
  const take0 = e => { picked.push(e); perKey[keyOf(e)] = (perKey[keyOf(e)] || 0) + 1; for (const c of companiesIn(e.title)) perCo[c] = (perCo[c] || 0) + 1; e.result = 'picked'; };
  const take = e => {
    if (sameStory(e)) { e.result = 'same story as a picked item'; return; }
    const full = companiesIn(e.title).find(c => (perCo[c] || 0) >= PICK.capPerCompany);
    if (full) { e.result = `company cap (${full} already has ${PICK.capPerCompany})`; return; }
    take0(e);
  };
  if (slices.length > 1) for (const s of slices) {
    const best = eligible.find(e => e.areas.includes(s.label) && !picked.includes(e));
    if (best && picked.length < N) { take(best); if (best.result === 'picked') best.areaSlot = s.label; }
  }
  for (const e of eligible) {
    if (picked.length >= N) break;
    if (picked.includes(e) || e.result) continue;
    if ((perKey[keyOf(e)] || 0) >= PICK.capPerTopic) continue;
    take(e);
  }
  for (const e of eligible) { if (picked.length >= N) break; if (!picked.includes(e) && !e.result) take(e); } // relax topic cap if still short
  for (const e of merged) if (!e.result) e.result = e.score < PICK.minScore ? 'below floor' : 'topic cap / length';
  return { N, picked: picked.sort((a, b) => b.roleScore - a.roleScore) };
}

const sumAll = (slices, k) => slices.reduce((n, s) => n + (s.counts[k] || 0), 0);
const sumDrops = (slices, stage) => slices.reduce((o, s) => { for (const [k, v] of Object.entries(s.drops[stage] || {})) o[k] = (o[k] || 0) + v; return o; }, {});

export async function buildBrief(input, emit = () => {}) {
  const t0 = Date.now();
  const { role, industries, markets, companies } = input;
  const areas = areasOf(input);
  const multi = areas.length > 1;
  const comboKey = `${industries.slice().sort().join('+')}:${markets.slice().sort().join('+')}:${companies.slice().sort().join('+') || 'all'}`;
  const coreKey = `core4:${store.today()}:${comboKey}:${role}`; // per role: the ranking depends on the role
  const steps = [];
  const step = (name, detail) => { steps.push({ name, detail, at: Date.now() - t0 }); emit({ type: 'step', name, detail }); };

  let core = input.nocache ? null : await store.get(coreKey);
  if (core) {
    step('Using today\'s cached analysis', 'Same selection and role were analysed in the last 2 hours.');
    emit({ type: 'funnel', counts: core.counts });
  } else {
    // 1-3. Plan, fetch and filter each area (in parallel, cached per slice).
    step('Fetching live sources', areas.map(a => a.label).join(', ') + (markets.includes('India') ? ' · RBI / SEBI / PIB official RSS + Google News' : ' · Google News regional editions incl. regulator names'));
    const ctx = { nocache: input.nocache, memo: new Map(), llmQueries: !multi, role };
    const slices = await Promise.all(areas.map(a => runSlice(a, ctx)));
    const fetched = sumAll(slices, 'fetched');
    if (!fetched) {
      const last = await store.get(`lastgood3:${comboKey}`);
      if (last) { step('Sources unreachable: using last good brief', 'Backup brief from the most recent successful run'); core = { ...last, backupReason: 'Live sources were unreachable; showing the most recent successful brief.' }; }
      else throw Object.assign(new Error('Could not reach any news source right now. Please try again in a minute.'), { status: 503 });
    }

    if (!core) {
      const counts = { fetched, afterHard: sumAll(slices, 'afterHard'), afterNoise: sumAll(slices, 'afterNoise'), eventsInAreas: sumAll(slices, 'events') };
      step('Filtering', `${fetched} articles → hard rules → noise removal → events → score → pick`);
      const merged = mergeAreas(slices);
      counts.events = merged.length;
      const { N, picked } = pick(merged, slices, role);
      counts.picked = picked.length;
      emit({ type: 'funnel', counts });
      const quiet = picked.length === 0;
      const toSummarise = quiet ? merged.slice(0, 1) : picked;

      // 4. Earlier coverage for "Previously -> Now".
      step('Checking earlier coverage', 'Looking back 7 days for ongoing stories');
      const history = {};
      await Promise.all(toSummarise.map(async e => {
        const tw = words(e.title);
        const cutoff = Date.now() - 24 * 3600e3;
        const items = (await fetchHistory(e.keyTerms, e.market)).filter(h => h.published < cutoff && [...words(h.title)].filter(w => tw.has(w)).length >= 2);
        history[e.id] = items.slice(0, 4);
      }));

      // 5. Summarise: one shared summary per event, cached across briefs; uncached events are sent in
      // batches of up to 4, each batch starting on a different model so no single per-minute limit is hit.
      step('Summarising', 'One shared summary per event, templates by news type, trust wording, number check');
      const sumKey = e => `sum3:${store.today()}:${hash(normTitle(e.title))}`;
      const cached = await Promise.all(toSummarise.map(e => (input.nocache ? null : store.get(sumKey(e)))));
      const byId = {}, modelOf = {}, llmAttempts = [];
      toSummarise.forEach((e, i) => { if (cached[i]) { byId[e.id] = cached[i]; modelOf[e.id] = `cache (${cached[i]._model || 'earlier brief'})`; } });
      const need = toSummarise.filter(e => !byId[e.id]);
      const batches = [];
      for (let i = 0; i < need.length; i += 4) batches.push(need.slice(i, i + 4));
      await Promise.all(batches.map(async (batch, bi) => {
        try {
          const r = await summariseCore(batch, history, rotatedChain(bi), t0 + 40000);
          llmAttempts.push(...r.attempts);
          for (const s of r.data.items || []) {
            const e = batch.find(x => x.id === s.id);
            if (e && s.what_happened) { byId[e.id] = s; modelOf[e.id] = r.model; await store.set(sumKey(e), { ...s, _model: r.model }, LIMITS.cacheSeconds); }
          }
        } catch (err) { llmAttempts.push(...(err.attempts || [{ error: err.message }])); }
      }));

      const items = toSummarise.map(e => {
        const s = byId[e.id] || backupSummary(e);
        const srcText = e.articles.map(a => `${a.title} ${a.snippet}`).join(' ') + ' ' + (history[e.id] || []).map(h => h.title).join(' ');
        const check = numberCheck(`${s.headline} ${s.what_happened}`, srcText);
        let what = s.what_happened;
        if (check.unverified.length) {
          const kept = what.split(/(?<=[.!?])\s+/).filter(sent => !check.unverified.some(n => sent.replace(/,/g, '').includes(n)));
          what = kept.join(' ') || e.title;
        }
        return {
          id: e.id, bucket: e.bucket, news_type: s.news_type || 'other', headline: s.headline || e.title, what_happened: what,
          what_to_watch: /^\s*no\b|not (mentioned|specified|stated|provided|given)|none (given|specified)|further updates/i.test(s.what_to_watch || '') ? '' : (s.what_to_watch || ''), disagreement: s.disagreement || '',
          previously: (history[e.id] || []).length ? (s.previously || '') : '',
          numberCheck: { checked: check.checked, removed: check.unverified },
          areas: e.areas, companies: e.matchedCompanies, offMarket: !!e.offMarket, crossBoost: e.crossBoost || 0, areaSlot: e.areaSlot || null,
          score: e.score, roleScore: e.roleScore, roleFit: e.roleFit, parts: e.parts, trust: e.trust, published: e.published,
          material: e.score >= PICK.materialScore, model: modelOf[e.id] || 'backup (extractive)',
          country: countryOf(e),
          sources: e.articles.map(a => ({ source: a.source, link: a.link, title: a.title, tier: a.tier, domain: domainOf(a.sourceUrl) })),
          earlier: (history[e.id] || []).map(h => ({ source: h.source, title: h.title, link: h.link, published: h.published }))
        };
      });

      const usedModels = [...new Set(Object.values(modelOf))];
      core = {
        counts, N, drops: { hard: sumDrops(slices, 'hard'), noise: sumDrops(slices, 'noise') },
        perArea: slices.map(s => ({ area: s.label, companies: s.companies, counts: s.counts, cached: !!s.cached, queryModel: s.queryModel, picked: picked.filter(p => p.areas.includes(s.label)).length })),
        topScored: merged.slice(0, 20).map(({ articles, ...rest }) => ({ ...rest, outlets: articles.length })),
        items: quiet ? [] : items,
        closestMiss: quiet ? (items[0] ? { ...items[0], missReason: `scored ${items[0].score} vs floor ${PICK.minScore}` } : null) : null,
        quiet,
        sourcesLog: slices.flatMap(s => s.sourcesLog.map(l => ({ ...l, area: s.label }))),
        queryModel: slices.map(s => s.queryModel).join(' · '),
        summaryModel: usedModels.length ? usedModels.join(' + ') : 'backup (extractive)',
        llmAttempts, generatedAt: Date.now()
      };
      await store.set(coreKey, core, LIMITS.cacheSeconds);
      if (!quiet) await store.set(`lastgood3:${comboKey}`, core, 3 * 86400);
    }
  }

  // 6. "Why it matters" for the role, only for items that clear the materiality bar. No AI overview (removed: it was
  // the most open-ended AI text and the most likely to connect unrelated stories).
  step('Personalising for ' + role, `Lens: ${ROLE_LENS[role]}`);
  const targets = core.quiet ? (core.closestMiss?.headline ? [core.closestMiss] : []) : core.items.filter(it => it.material);
  const roleKey = `role4:${coreKey}:${core.generatedAt}`;
  const cachedRole = await store.get(roleKey);
  let why = cachedRole?.why; const overview = '';
  let roleModel = cachedRole ? 'cache' : 'backup (template)';
  if (!cachedRole && targets.length) {
    try {
      const r = await personalise(targets, input, multi, t0 + 55000);
      why = Object.fromEntries((r.data.items || []).map(x => [x.id, x.why_it_matters]));
      roleModel = r.model;
      await store.set(roleKey, { why }, LIMITS.cacheSeconds);
    } catch { why = {}; }
  }
  why = why || {};
  const withWhy = it => ({ ...it, why_it_matters: it.material || core.quiet ? (cleanWhy(why[it.id], it) || backupWhy()) : '' });

  const items = core.items.map(withWhy);
  // "At a glance" (several areas): one line per area, taken straight from that area's top item. No AI writing.
  const used = new Set();
  const glance = multi ? areas.map(a => {
    const inArea = items.filter(it => it.areas.includes(a.label));
    const fresh = inArea.filter(it => !used.has(it.id));
    const top = fresh.find(it => it.areas[0] === a.label && !it.offMarket) || fresh.find(it => !it.offMarket) || fresh.find(it => it.areas[0] === a.label) || fresh[0] || inArea[0];
    if (top) used.add(top.id);
    return { area: a.label, headline: top ? top.headline : null, itemId: top ? top.id : null, count: items.filter(it => it.areas.includes(a.label)).length };
  }) : [];
  const material = items.filter(it => it.material);
  const misses = items.filter(it => !it.material);
  const wordCount = items.reduce((n, it) => n + `${it.headline} ${it.what_happened} ${it.why_it_matters} ${it.what_to_watch} ${it.previously}`.split(/\s+/).length, 0);
  const brief = {
    id: crypto.randomBytes(6).toString('hex'),
    input: { role, industries, markets, companies, industry: industries.join(' + '), market: markets.join(' + '), company: companies.join(', ') },
    areas: areas.map(a => a.label), multi, glance, slots: core.N,
    dateLabel: new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }),
    counts: core.counts, drops: core.drops, threshold: PICK.minScore, perArea: core.perArea, topScored: core.topScored,
    overview, items, quiet: core.quiet, closestMiss: core.closestMiss ? withWhy(core.closestMiss) : null,
    roleTerms: ROLE_TERMS[role],
    materiality: { bar: PICK.materialScore, cleared: material.length, total: items.length, closestMiss: misses[0] ? { id: misses[0].id, headline: misses[0].headline, score: misses[0].score, reason: missReason(misses[0]) } : null },
    readMinutes: Math.max(1, Math.round(wordCount / 200)),
    sourcesLog: core.sourcesLog,
    models: { queries: core.queryModel, summary: core.summaryModel, role: roleModel, attempts: core.llmAttempts },
    backupReason: core.backupReason || null,
    steps, cached: steps[0]?.name.startsWith('Using'), generatedAt: core.generatedAt, ms: Date.now() - t0
  };
  await store.set(`brief:${brief.id}`, brief, 7 * 86400);
  return brief;
}

const domainOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// The country a story is mostly about (shown as a tag on Global items).
function countryOf(e) {
  const txt = ' ' + e.articles.map(a => `${a.title} ${a.snippet || ''}`).join(' ').toLowerCase() + ' ';
  let best = null, n = 0;
  for (const [c, terms] of Object.entries(COUNTRIES)) { const k = terms.filter(t => hasTerm(txt, t)).length; if (k > n) { best = c; n = k; } }
  return best;
}

// "Why it matters" guard: drop any clause with a placeholder (₹X, Y lakh) or a number not found in the item or its sources.
const PLACEHOLDER = /(₹|\$|Rs\.?|INR|USD)\s?[XYZN]\b|\b[XYZN]\s?(lakhs?|crores?|billion|million|bn|mn|%|bps)\b/i;
const BANNED = /\b(you|your|yours)\b|may need (to )?review|could impact|highlights the need|it is important|strategic investments|stay ahead|closely monitor|keep an eye/i;
export function cleanWhy(text, it) {
  if (!text || typeof text !== 'string') return '';
  if (BANNED.test(text)) return ''; // guardrail: generic or second-person lines are dropped, not shown
  const src = `${it.headline} ${it.what_happened} ${it.what_to_watch} ${it.previously} ${it.sources.map(s => s.title).join(' ')}`;
  const parts = text.split(/,\s+|;\s+|\s+while\s+|\s+and\s+(?=(?:freeing|saving|adding|cutting))/);
  const ok = p => !PLACEHOLDER.test(p) && !numberCheck(p, src).unverified.length;
  const bad = parts.findIndex(p => !ok(p));
  const keep = bad === -1 ? parts : parts.slice(0, bad); // cut at the first bad clause so the sentence still reads cleanly
  if (!keep.length) return '';
  const out = keep.join(', ').replace(/[\s,;]+$/, '');
  return /[.!?]$/.test(out) ? out : out + '.';
}

// Plain-language reason an item fell short of the materiality bar, from its weakest score parts.
function missReason(it) {
  const why = [];
  if (it.trust?.corroboration < 2 && !it.trust?.primaryDocument) why.push('only one outlet');
  if (!it.trust?.primaryDocument && it.bucket === 'regulation') why.push('no primary document');
  if ((it.parts?.impact ?? 1) < 0.34) why.push('low business impact');
  if ((it.parts?.urgency ?? 1) === 0) why.push('no deadline or urgency');
  if ((it.parts?.closeness ?? 1) < 0.6) why.push('not close to the tracked companies');
  return `Scored ${it.score} vs bar ${PICK.materialScore}${why.length ? ': ' + why.slice(0, 2).join(', ') : ''}`;
}
