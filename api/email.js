// POST /api/email {id, email} -> emails an already-generated brief (only briefs this server made can be sent).
import { sendBrief, emailConfigured } from '../lib/email.js';
import * as store from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const id = String(body.id || '').replace(/[^a-f0-9]/g, '');
  const email = String(body.email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!emailConfigured()) return res.status(503).json({ error: 'Email sending is not set up on the server yet.' });
  const ip = String(req.headers['x-forwarded-for'] || 'local').split(',')[0].trim();
  if ((await store.incr(`mail:${store.today()}:${ip}`, 86400)) > 10) return res.status(429).json({ error: 'Email limit reached for today.' });
  const brief = id && await store.get(`brief:${id}`);
  if (!brief) return res.status(404).json({ error: 'This brief has expired. Generate a new one, then email it.' });
  try {
    const base = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
    const { subject } = await sendBrief(email, brief, base);
    return res.status(200).json({ ok: true, subject });
  } catch (e) {
    return res.status(502).json({ error: `Could not send: ${e.message}` });
  }
}
