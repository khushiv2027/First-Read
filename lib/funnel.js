// The filter funnel: hard rules -> noise removal -> group into events -> importance score -> final pick.
import { INDUSTRIES, MARKETS, SOURCE_TIERS, BLOCKED_SOURCES, NOISE_RULES, IMPACT_WORDS, URGENCY_WORDS, OPINION_WORDS, WEIGHTS, PICK } from './config.js';
import { aliasesOf } from './sources.js';

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "US-based doctor" is about a person, not the US market: excluded so it doesn't tag a story as US.
// "Wipro GE Healthcare" / "Wipro Consumer" are different companies from Wipro the IT services firm.
const CASE_SENSITIVE = { wipro: /\bwipro\b(?!\s+(ge|consumer|enterprises|infrastructure|hydraulics))/i, us: /\bU\.?S\.?\b(?!-based|-born|-returned)|\bUSA\b/, eu: /\bEU\b|\bE\.U\./, fed: /\bFed\b/ };
const reCache = new Map();
function termRe(term) {
  const t = term.trim().toLowerCase();
  if (CASE_SENSITIVE[t]) return CASE_SENSITIVE[t];
  if (!reCache.has(t)) reCache.set(t, new RegExp(`(^|[^a-z0-9])${esc(t)}($|[^a-z0-9])`, 'i'));
  return reCache.get(t);
}
export const hasTerm = (txt, term) => termRe(term).test(txt);
const countTerms = (txt, terms) => terms.filter(t => hasTerm(txt, t)).length;

export function tierOf(source) {
  const s = (source || '').toLowerCase().trim();
  for (const tier of [0, 1, 2]) {
    if (SOURCE_TIERS[tier].some(name => s === name || hasTerm(s, name))) return tier;
  }
  return 3;
}

const STOP = new Set('the a an and or of to in on for with at by from as is are was were be been it its this that after over into amid says said say new will can could may might more than up down out about vs via report reports news today amid against under ahead what why how who their his her has have had not no but also just'.split(' '));
export const tokens = s => new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)));

const BUCKET_ORDER = ['company', 'competitors', 'regulation', 'geopolitics', 'industry'];
const BUCKET_BASE = { company: 1.0, competitors: 0.8, regulation: 0.7, geopolitics: 0.55, industry: 0.5 };

export function runFunnel(articles, { industry, market, companies = [] }) {
  const ind = INDUSTRIES[industry];
  const mk = MARKETS[market];
  const now = Date.now();
  const companyNames = companies.length ? [...companies, ...companies.flatMap(c => ind.companies[c])] : [...new Set([...Object.keys(ind.companies), ...Object.values(ind.companies).flat()])];
  const companyAliases = companyNames.flatMap(aliasesOf);
  const counts = { fetched: articles.length };
  const drops = { hard: {}, noise: {} };
  const bump = (stage, why) => { drops[stage][why] = (drops[stage][why] || 0) + 1; };

  // 1. Hard rules: duplicates, freshness, source tier, geography/relevance.
  const seen = new Set();
  const hard = [];
  for (const a of articles) {
    const key = a.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 90);
    if (seen.has(key)) { bump('hard', 'duplicate'); continue; }
    seen.add(key);
    a.tier = a.origin === 'Official RSS' ? 0 : tierOf(a.source);
    const ageH = (now - a.published) / 3600e3;
    const maxAge = a.tier === 0 ? PICK.officialFreshnessHours : PICK.freshnessHours;
    if (ageH > maxAge) { bump('hard', `older than ${maxAge}h`); continue; }
    if (a.tier === 3 && BLOCKED_SOURCES.some(n => hasTerm(a.source.toLowerCase(), n))) { bump('hard', 'blocked low-quality source'); continue; }
    const txt = `${a.title} ${a.snippet}`;
    if (a.bucket === 'company' && !companies.flatMap(aliasesOf).some(n => hasTerm(txt, n))) { bump('hard', 'company not named'); continue; }
    if (a.bucket === 'competitors' && !companyAliases.some(n => hasTerm(txt, n))) { bump('hard', 'competitor not named'); continue; }
    if (['regulation', 'geopolitics', 'industry'].includes(a.bucket) && countTerms(txt, ind.keywords) === 0) { bump('hard', 'off-industry'); continue; }
    if (!mk.global && a.bucket === 'regulation' && a.tier !== 0 && countTerms(txt, mk.terms) === 0) { bump('hard', `outside ${market}`); continue; }
    // Industry and geopolitics news must not be only about another market (e.g. an RBI story in an EU brief).
    const ownHits = countTerms(txt, mk.terms);
    const otherHits = Object.entries(MARKETS).filter(([k]) => k !== market).reduce((n, [, m]) => n + countTerms(txt, m.terms), 0);
    if (!mk.global && ['industry', 'geopolitics'].includes(a.bucket) && a.tier !== 0 && ownHits === 0 && otherHits > 0) { bump('hard', `about another market, not ${market}`); continue; }
    a.offMarket = !mk.global && ownHits === 0 && otherHits > 0;
    hard.push(a);
  }
  counts.afterHard = hard.length;

  // 2. Noise removal.
  const clean = [];
  for (const a of hard) {
    const ownCo = companies.flatMap(aliasesOf).some(n => hasTerm(a.title, n));
    const rule = NOISE_RULES.find(([label, re]) => re.test(a.title) && !(label === 'crime / local incident' && ownCo));
    if (rule) { bump('noise', rule[0]); continue; }
    clean.push(a);
  }
  counts.afterNoise = clean.length;

  // 3. Group into events (headline overlap across outlets).
  clean.sort((x, y) => x.tier - y.tier || y.published - x.published);
  const events = [];
  for (const a of clean) {
    a._tok = tokens(a.title);
    let best = null, bestScore = 0;
    for (const e of events) {
      let inter = 0;
      for (const t of a._tok) if (e.tok.has(t)) inter++;
      const overlap = inter / Math.max(1, Math.min(a._tok.size, e.tok.size));
      if (inter >= 3 && overlap >= PICK.clusterOverlap && overlap > bestScore) { best = e; bestScore = overlap; }
    }
    if (best) { best.articles.push(a); for (const t of a._tok) best.tok.add(t); }
    else events.push({ articles: [a], tok: new Set(a._tok) });
  }
  counts.events = events.length;

  // 4. Importance score + back-end trust signals.
  const scored = events.map((e, i) => {
    const arts = e.articles;
    const rep = arts[0];
    const bucket = BUCKET_ORDER.find(b => arts.some(a => a.bucket === b)) || 'industry';
    const allText = arts.map(a => `${a.title} ${a.snippet}`).join(' ');
    const sources = [...new Set(arts.map(a => a.source))];
    const official = arts.some(a => a.tier === 0);
    const newest = Math.max(...arts.map(a => a.published));
    const ageH = (now - newest) / 3600e3;
    const matchedCompanies = companies.filter(c => aliasesOf(c).some(n => hasTerm(allText, n)));
    const mentionsCompany = matchedCompanies.length > 0;

    const parts = {
      closeness: Math.min(1, BUCKET_BASE[bucket] + (mentionsCompany && bucket !== 'company' ? 0.15 : 0) + (countTerms(allText, ind.keywords) >= 2 ? 0.1 : 0)),
      impact: Math.min(1, countTerms(allText, IMPACT_WORDS) / 3),
      coverage: Math.min(1, 0.1 + (sources.length - 1) / 4 + (official ? 0.3 : 0)),
      newness: Math.max(0, 1 - ageH / PICK.freshnessHours),
      urgency: Math.min(1, countTerms(allText, URGENCY_WORDS) / 2)
    };
    const opinion = OPINION_WORDS.some(w => rep.title.toLowerCase().includes(w));
    const bestTier = Math.min(...arts.map(a => a.tier));
    const trust = {
      sourceTier: bestTier,
      corroboration: sources.length,
      primaryDocument: official,
      factVsOpinion: opinion ? 'opinion/speculative' : 'factual',
      label: official || (sources.length >= 2 && bestTier <= 1) ? 'confirmed' : sources.length >= 2 ? 'corroborated' : 'single-source'
    };
    let score = Object.entries(WEIGHTS).reduce((s, [k, w]) => s + w * parts[k], 0);
    if (trust.label === 'single-source' && bestTier === 2) score *= 0.9;
    if (bestTier === 3) score *= sources.length >= 2 ? 0.85 : 0.75; // unrated outlets count for less
    if (opinion) score *= 0.85;
    const offMarket = arts.every(a => a.offMarket);
    if (offMarket && bucket === 'competitors') score *= 0.8; // competitor news about another market counts for less
    return {
      id: `e${i}`, bucket, score: +score.toFixed(3), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, +v.toFixed(2)])),
      trust, matchedCompanies, offMarket, title: rep.title, link: rep.link, source: rep.source, published: newest,
      articles: arts.slice(0, 8).map(a => ({ title: a.title, source: a.source, link: a.link, published: a.published, snippet: a.snippet, tier: a.tier, sourceUrl: a.sourceUrl })),
      keyTerms: [...rep.title.matchAll(/\b[A-Z][A-Za-z0-9&.-]{1,}\b/g)].map(m => m[0]).filter(w => !STOP.has(w.toLowerCase())).slice(0, 4)
    };
  }).sort((a, b) => b.score - a.score);

  // 5. The final pick happens across all areas in pipeline.js (slots per area, cross-area links).
  return { counts, drops, scored };
}
