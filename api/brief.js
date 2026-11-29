// POST /api/brief  -> streams progress steps (NDJSON), then the finished brief; emails it if an address is given.
// GET  /api/brief?id=... -> a stored brief (for the Under the hood page and shared links).
import { validate, buildBrief } from '../lib/pipeline.js';
import { sendBrief, emailConfigured } from '../lib/email.js';
import { LIMITS } from '../lib/config.js';
import * as store from '../lib/store.js';

const baseUrlOf = req => `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers['x-forwarded-host'] || req.headers.host}`;

export default async function handler(req, res) {
  // GET with ?role=...&industry=...&market=... runs a test brief (no email), so the pipeline can be checked from a link.
  // Lists are comma-separated, e.g. industry=AI,Semiconductors&market=India,US&company=TCS
  if (req.method === 'GET' && req.query.role) req.body = { role: req.query.role, industries: req.query.industry, markets: req.query.market, companies: req.query.company };
  else if (req.method === 'GET') {
    const id = String(req.query.id || '').replace(/[^a-f0-9]/g, '');
    const brief = id && await store.get(`brief:${id}`);
    if (!brief) return res.status(404).json({ error: 'Brief not found or expired.' });
    return res.status(200).json(brief);
  }
  if (req.method !== 'POST' && !req.query.role) return res.status(405).json({ error: 'Use POST' });

  let input;
  try { input = validate(typeof req.body === 'string' ? JSON.parse(req.body) : req.body); }
  catch (e) { return res.status(400).json({ error: e.message }); }
  if (req.query.nocache === '1') input.nocache = true;

  // Usage limit: per visitor and global, per day.
  const ip = String(req.headers['x-forwarded-for'] || 'local').split(',')[0].trim();
  const day = store.today();
  const [mine, all] = await Promise.all([store.incr(`limit:${day}:${ip}`, 86400), store.incr(`limit:${day}:all`, 86400)]);
  if (mine > LIMITS.perIpPerDay || all > LIMITS.globalPerDay) {
    return res.status(429).json({ error: `Daily usage limit reached (${LIMITS.perIpPerDay} briefs per visitor). Please try again tomorrow.` });
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  const compact = !!req.query.compact; // short test output: overview, items, models
  const emit = obj => {
    if (compact && obj.type !== 'done' && obj.type !== 'error') return;
    if (compact && obj.type === 'done') { const b = obj.brief; obj = { ms: b.ms, counts: b.counts, perArea: b.perArea, quiet: b.quiet, models: { ...b.models, attempts: undefined }, materiality: b.materiality, overview: b.overview, glance: b.glance, items: b.items.map(i => ({ areas: i.areas, companies: i.companies, bucket: i.bucket, score: i.score, material: i.material, model: i.model, headline: i.headline, why: i.why_it_matters, what: i.what_happened, watch: i.what_to_watch, prev: i.previously, numbers: i.numberCheck.removed })), miss: b.closestMiss?.headline || b.closestMiss?.title, sources: b.sourcesLog.filter(s => !s.ok).map(s => s.query + ': ' + s.error) }; }
    try { res.write(JSON.stringify(obj) + '\n'); } catch { /* client gone */ }
  };

  try {
    const brief = await buildBrief(input, emit);
    if (input.email) {
      emit({ type: 'step', name: 'Emailing your brief', detail: input.email });
      try {
        if (!emailConfigured()) throw new Error('Email sending is not configured on the server yet.');
        const { subject } = await sendBrief(input.email, brief, baseUrlOf(req));
        brief.email = { sent: true, to: input.email, subject };
      } catch (e) {
        brief.email = { sent: false, to: input.email, error: e.message };
      }
      await store.set(`brief:${brief.id}`, brief, 7 * 86400);
    }
    emit({ type: 'done', brief });
  } catch (e) {
    console.error(e);
    emit({ type: 'error', message: e.status ? e.message : 'Something went wrong while building the brief. Please try again.' });
  }
  res.end();
}
