// Delivery: mobile-friendly HTML email over Gmail SMTP (app password), sender name "First Read".
import nodemailer from 'nodemailer';
import { TOPIC_LABELS } from './config.js';

const escapeHtml = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function emailConfigured() { return !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD); }

export function renderEmail(brief, baseUrl) {
  const fb = (itemId, v) => `${baseUrl}/api/feedback?b=${brief.id}&i=${itemId}&v=${v}`;
  const btn = (href, label) => `<a href="${href}" style="display:inline-block;padding:6px 12px;margin-right:6px;border:1px solid #d6d3cc;border-radius:16px;color:#3a3a3a;text-decoration:none;font-size:13px">${label}</a>`;
  const item = (it, n) => `
    <tr><td style="padding:18px 0;border-bottom:1px solid #ece9e2">
      <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#9a5b13;font-weight:600">${n}. ${brief.multi ? escapeHtml(['company', 'competitors'].includes(it.bucket) ? it.areas[0].split(' · ')[0] : it.areas[0]) + ' · ' : ''}${escapeHtml(TOPIC_LABELS[it.bucket] || it.bucket)}${it.companies?.length ? ' · ' + escapeHtml(it.companies.join(', ')) : ''}</div>
      <div style="font-size:18px;line-height:1.3;font-weight:700;color:#141414;margin:6px 0 8px">${escapeHtml(it.headline)}</div>
      <div style="font-size:15px;line-height:1.55;color:#2b2b2b">${escapeHtml(it.what_happened)}</div>
      ${it.previously ? `<div style="font-size:14px;line-height:1.5;color:#555;background:#f6f4ef;border-left:3px solid #c9b48a;padding:8px 10px;margin-top:10px">${escapeHtml(it.previously)}</div>` : ''}
      ${it.why_it_matters ? `<div style="font-size:15px;line-height:1.55;color:#2b2b2b;margin-top:10px"><b>Why it matters:</b> ${escapeHtml(it.why_it_matters)}</div>` : ''}
      ${it.disagreement ? `<div style="font-size:14px;color:#7a4b00;margin-top:8px"><b>Outlets differ:</b> ${escapeHtml(it.disagreement)}</div>` : ''}
      ${it.what_to_watch ? `<div style="font-size:14px;line-height:1.5;color:#444;margin-top:8px"><b>Watch:</b> ${escapeHtml(it.what_to_watch)}</div>` : ''}
      ${it.areas?.length > 1 ? `<div style="font-size:13px;color:#777;margin-top:8px">Also relevant to: ${escapeHtml(it.areas.slice(1).join(', '))}</div>` : ''}
      <div style="font-size:13px;color:#777;margin-top:10px">Sources: ${it.sources.slice(0, 3).map(s => `<a href="${escapeHtml(s.link)}" style="color:#1d4f91">${escapeHtml(s.source)}</a>`).join(' · ')}</div>
      <div style="margin-top:12px">${btn(fb(it.id, 'up'), '👍 Useful')}${btn(fb(it.id, 'down'), '👎 Not for me')}</div>
    </td></tr>`;

  const body = brief.quiet
    ? `<tr><td style="padding:18px 0"><div style="font-size:18px;font-weight:700">Nothing material today.</div>
       <div style="font-size:15px;color:#444;margin-top:8px">No event cleared the bar for ${escapeHtml(brief.input.role)}s in ${escapeHtml(brief.input.industry)} (${escapeHtml(brief.input.market)}).</div>
       ${brief.closestMiss ? `<div style="font-size:15px;color:#2b2b2b;margin-top:12px;background:#f6f4ef;padding:10px"><b>Closest miss:</b> ${escapeHtml(brief.closestMiss.headline || brief.closestMiss.title)} <span style="color:#777">(${escapeHtml(brief.closestMiss.missReason || '')})</span></div>` : ''}</td></tr>`
    : brief.items.filter(it => it.material !== false).map((it, i) => item(it, i + 1)).join('') +
      (brief.items.some(it => it.material === false) ? `<tr><td style="padding:14px 0;font-size:13px;color:#777">Below the bar (not strong enough to change a decision this week): ${brief.items.filter(it => it.material === false).map(it => escapeHtml(it.headline)).join(' · ')}</td></tr>` : '');

  const html = `<!doctype html><html><body style="margin:0;background:#f3f1ec;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1ec"><tr><td align="center" style="padding:16px">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;padding:0 22px">
    <tr><td style="padding:22px 0 10px;border-bottom:2px solid #141414">
      <div style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#141414">First Read</div>
      <div style="font-size:13px;color:#666;margin-top:4px">${escapeHtml(brief.dateLabel)} · ${escapeHtml(brief.input.role)} brief · ${escapeHtml(brief.input.industry)} · ${escapeHtml(brief.input.market)}${brief.input.company ? ' · ' + escapeHtml(brief.input.company) : ''}</div>
      <div style="font-size:13px;color:#666;margin-top:6px">${brief.counts.fetched} articles scanned → ${brief.counts.events} events → ${brief.items.filter(it => it.material !== false).length} cleared the bar · ~${brief.readMinutes} min read</div>
    </td></tr>
    ${brief.multi && brief.glance?.length ? `<tr><td style="padding:18px 0 6px"><div style="font-size:12px;color:#888;margin-bottom:8px">At a glance</div>${brief.glance.map(g => `<div style="font-size:15px;line-height:1.45;margin:0 0 9px">${g.headline
        ? `<a href="${baseUrl}/?id=${brief.id}&area=${encodeURIComponent(g.area)}" style="color:#141414;text-decoration:none"><b style="color:#9a5b13">${escapeHtml(g.area)}:</b> ${escapeHtml(g.headline)}</a>`
        : `<span style="color:#999"><b>${escapeHtml(g.area)}:</b> nothing material today</span>`}</div>`).join('')}</td></tr>` : ''}
    ${brief.overview ? `<tr><td style="padding:18px 0 6px"><div style="font-size:12px;color:#888;margin-bottom:6px">The big picture</div><div style="font-family:Georgia,serif;font-size:18px;line-height:1.5;color:#141414">${escapeHtml(brief.overview)}</div></td></tr>` : ''}
    ${body}
    <tr><td style="padding:16px 0 24px;font-size:12px;color:#888;line-height:1.5">
      Was this brief useful? ${btn(fb('brief', 'up'), 'Yes')}${btn(fb('brief', 'down'), 'No')}<br><br>
      Summaries are generated by an AI model from the linked publishers' headlines and snippets; always check the original before acting.
      <a href="${baseUrl}/hood.html?id=${brief.id}" style="color:#1d4f91">See how this brief was made</a>.
    </td></tr>
  </table></td></tr></table></body></html>`;

  const top = brief.quiet ? 'Nothing material today' : brief.items[0].headline;
  const subject = `First Read · ${brief.input.role}: ${top}`;
  return { subject, html };
}

export async function sendBrief(to, brief, baseUrl) {
  if (!emailConfigured()) throw new Error('Email is not configured (GMAIL_USER / GMAIL_APP_PASSWORD)');
  const transport = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  const { subject, html } = renderEmail(brief, baseUrl);
  await transport.sendMail({ from: { name: 'First Read', address: process.env.GMAIL_USER }, to, subject, html });
  return { subject };
}
