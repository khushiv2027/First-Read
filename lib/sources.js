// Live fetching: official RSS (India regulators) + Google News RSS (regional editions).
import { XMLParser } from 'fast-xml-parser';
import { INDUSTRIES, MARKETS, OFFICIAL_FEEDS } from './config.js';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', textNodeName: '#text' });

export const ALIASES = {
  TCS: ['TCS', 'Tata Consultancy'],
  Infosys: ['Infosys'],
  HCLTech: ['HCLTech', 'HCL Tech', 'HCL Technologies'],
  Accenture: ['Accenture'], Cognizant: ['Cognizant'], Wipro: ['Wipro'],
  'HDFC Bank': ['HDFC Bank'], 'ICICI Bank': ['ICICI Bank', 'ICICI'],
  Paytm: ['Paytm', 'One97'], 'Axis Bank': ['Axis Bank'], SBI: ['SBI', 'State Bank of India'], PhonePe: ['PhonePe'],
  'Tata Electronics': ['Tata Electronics'], 'CG Power': ['CG Power', 'CG Semi'], 'Kaynes Technology': ['Kaynes'],
  Micron: ['Micron'], Foxconn: ['Foxconn', 'Hon Hai'], TSMC: ['TSMC', 'Taiwan Semiconductor']
};

export const aliasesOf = name => ALIASES[name] || [name];

const text = v => (v == null ? '' : typeof v === 'object' ? (v['#text'] ?? '') : String(v));
const strip = html => text(html).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

// Google News rate-limits bursts: at most 6 requests in flight per server instance, and one retry on HTTP 429.
let inFlight = 0; const waiting = [];
const slot = () => (inFlight < 6 ? (inFlight++, Promise.resolve()) : new Promise(r => waiting.push(r)));
const release = () => { const next = waiting.shift(); if (next) next(); else inFlight--; };
async function fetchText(url, timeoutMs = 9000) {
  await slot();
  try {
    try { return await fetchOnce(url, timeoutMs); }
    catch (e) { if (!/HTTP 429/.test(e.message)) throw e; await new Promise(r => setTimeout(r, 1200 + Math.random() * 800)); return await fetchOnce(url, timeoutMs); }
  } finally { release(); }
}

async function fetchOnce(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FirstReadBot/1.0; +https://github.com/khushiv2027/First-Read)', Accept: 'application/rss+xml, application/xml, text/xml, */*' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally { clearTimeout(t); }
}

function parseItems(xml) {
  const doc = parser.parse(xml);
  let items = doc?.rss?.channel?.item || doc?.feed?.entry || [];
  if (!Array.isArray(items)) items = [items];
  return items;
}

export function googleNewsUrl(query, market, window = '2d') {
  const m = MARKETS[market];
  const q = encodeURIComponent(`${query} when:${window}`);
  return `https://news.google.com/rss/search?q=${q}&hl=${m.hl}&gl=${m.gl}&ceid=${m.ceid}`;
}

export async function fetchGoogleNews(query, market, bucket, window = '2d') {
  const xml = await fetchText(googleNewsUrl(query, market, window));
  return parseItems(xml).map(it => {
    const rawTitle = text(it.title);
    const source = text(it.source) || rawTitle.split(' - ').pop();
    const title = rawTitle.endsWith(` - ${source}`) ? rawTitle.slice(0, -(source.length + 3)) : rawTitle;
    return {
      title: title.trim(),
      link: text(it.link),
      source: source.trim(),
      sourceUrl: it.source?.['@_url'] || '',
      published: Date.parse(text(it.pubDate)) || Date.now(),
      snippet: '',
      bucket,
      origin: 'Google News',
      query
    };
  }).filter(a => a.title && !Number.isNaN(a.published));
}

export async function fetchOfficial(feed) {
  const xml = await fetchText(feed.url, 8000);
  return parseItems(xml).map(it => ({
    title: strip(it.title),
    link: text(it.link?.['@_href'] || it.link),
    source: feed.name,
    sourceUrl: feed.url,
    published: new Date(text(it.pubDate || it.updated || it['dc:date'])).getTime() || Date.now(),
    snippet: strip(it.description || it.summary).slice(0, 400),
    bucket: 'regulation',
    origin: 'Official RSS',
    query: feed.url
  })).filter(a => a.title);
}

// Builds the list of searches for one area (industry x market). extraQueries come from the LLM (optional).
export function planQueries({ industry, market, companies = [], extraQueries = [] }) {
  const ind = INDUSTRIES[industry];
  const plan = [];
  const orJoin = names => names.flatMap(n => aliasesOf(n).slice(0, 2)).map(a => `"${a}"`).join(' OR ');
  const chunk = (arr, n) => arr.reduce((acc, x, i) => { if (i % n === 0) acc.push([]); acc[acc.length - 1].push(x); return acc; }, []);

  if (companies.length) {
    for (const c of companies) plan.push({ bucket: 'company', query: orJoin([c]) });
    const comps = [...new Set(companies.flatMap(c => ind.companies[c]))].filter(c => !companies.includes(c));
    for (const group of chunk(comps, 3).slice(0, 2)) plan.push({ bucket: 'competitors', query: orJoin(group) });
  } else {
    const leaders = Object.keys(ind.companies);
    plan.push({ bucket: 'competitors', query: orJoin(leaders) });
    const others = [...new Set(Object.values(ind.companies).flat())].filter(c => !leaders.includes(c));
    plan.push({ bucket: 'competitors', query: orJoin(others) });
  }
  plan.push({ bucket: 'regulation', query: ind.queries.regulation[market] });
  plan.push({ bucket: 'geopolitics', query: ind.queries.geopolitics[market] });
  plan.push({ bucket: 'industry', query: ind.queries.industry[market] });
  for (const q of extraQueries.slice(0, 3)) plan.push({ bucket: q.bucket || 'industry', query: q.query, byLLM: true });
  return plan;
}

// memo (a Map) de-duplicates identical requests within one brief, e.g. the RBI feed needed by two areas.
const once = (memo, key, fn) => {
  if (!memo) return fn();
  if (!memo.has(key)) memo.set(key, fn());
  return memo.get(key).then(items => items.map(a => ({ ...a })));
};

export async function fetchAll(opts) {
  const plan = planQueries(opts);
  const feeds = (OFFICIAL_FEEDS[opts.market] || []).filter(f => f.industries.includes(opts.industry));
  const sourcesLog = [];
  const memo = opts.memo;

  const jobs = [
    ...plan.map(p => once(memo, `gn:${opts.market}:${p.query}`, () => fetchGoogleNews(p.query, opts.market, p.bucket))
      .then(items => { items.forEach(a => { a.bucket = p.bucket; }); sourcesLog.push({ type: 'Google News', bucket: p.bucket, query: p.query, byLLM: !!p.byLLM, count: items.length, ok: true }); return items; })
      .catch(e => { sourcesLog.push({ type: 'Google News', bucket: p.bucket, query: p.query, byLLM: !!p.byLLM, count: 0, ok: false, error: e.message }); return []; })),
    ...feeds.map(f => once(memo, `rss:${f.url}`, () => fetchOfficial(f))
      .then(items => { sourcesLog.push({ type: 'Official RSS', bucket: 'regulation', query: f.name, count: items.length, ok: true }); return items; })
      .catch(e => { sourcesLog.push({ type: 'Official RSS', bucket: 'regulation', query: f.name, count: 0, ok: false, error: e.message }); return []; }))
  ];
  const results = await Promise.all(jobs);
  return { articles: results.flat(), sourcesLog, plan };
}

// For "Previously -> Now": earlier coverage (last 7 days) of the same story.
export async function fetchHistory(keyTerms, market) {
  if (!keyTerms.length) return [];
  try {
    const items = await fetchGoogleNews(keyTerms.slice(0, 4).join(' '), market, 'history', '7d');
    return items;
  } catch { return []; }
}
