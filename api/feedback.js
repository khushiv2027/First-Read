// GET /api/feedback?b=<briefId>&i=<itemId|brief>&v=up|down[&ui=1]
// One-click feedback from the email (returns a thank-you page) or the web app (returns JSON). Logged in Redis.
import * as store from '../lib/store.js';

export default async function handler(req, res) {
  const b = String(req.query.b || '').replace(/[^a-f0-9]/g, '').slice(0, 24);
  const i = String(req.query.i || '').replace(/[^a-z0-9]/gi, '').slice(0, 12);
  const v = req.query.v === 'up' ? 'up' : req.query.v === 'down' ? 'down' : null;
  if (!b || !i || !v) return res.status(400).json({ error: 'Missing feedback parameters' });

  const brief = await store.get(`brief:${b}`);
  const item = brief?.items?.find(x => x.id === i);
  const entry = { at: Date.now(), brief: b, item: i, vote: v, via: req.query.ui ? 'web' : 'email',
    role: brief?.input?.role, industry: brief?.input?.industry, market: brief?.input?.market, topic: item?.bucket || (i === 'brief' ? 'whole brief' : null), headline: item?.headline || null };
  await store.pushLog('feedback', entry);
  await store.incr(`fb:${v}`);

  if (req.query.ui) return res.status(200).json({ ok: true });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Thanks · First Read</title>
  <body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f3f1ec;display:flex;align-items:center;justify-content:center;min-height:90vh;margin:0">
  <div style="background:#fff;padding:32px 28px;border-radius:12px;max-width:420px;text-align:center">
  <div style="font-family:Georgia,serif;font-size:24px;font-weight:700">First Read</div>
  <p style="font-size:16px;color:#333">Thanks, your feedback (${v === 'up' ? '👍 useful' : '👎 not for me'}) was recorded.</p>
  <p style="font-size:14px;color:#666">It is logged by topic and role, so we can see which kinds of items readers find useful.</p>
  <a href="/" style="color:#1d4f91">Make another brief</a></div></body>`);
}
