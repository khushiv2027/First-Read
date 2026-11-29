const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TOPIC = { company: 'Your company', competitors: 'Competitors', regulation: 'Regulation', geopolitics: 'Geopolitics', industry: 'Industry' };
const MARKET_HINT = { India: 'Official RBI / SEBI / PIB feeds + news coverage', US: 'News coverage incl. SEC, Fed, Commerce', EU: 'News coverage incl. EU AI Act, Chips Act, ECB' };
let cfg;

const opt = (v, label = v) => `<option value="${esc(v)}">${esc(label)}</option>`;
function fillCompanies() {
  const comps = cfg.industries[$('#industry').value].companies;
  $('#company').innerHTML = opt('', 'None: whole-industry view') + Object.keys(comps).map(c => opt(c)).join('');
  $('#compHint').textContent = 'Pick one to track it and its competitors.';
}
function companyHint() {
  const c = $('#company').value;
  $('#compHint').textContent = c ? `Tracking ${c} vs ${cfg.industries[$('#industry').value].companies[c].join(', ')}` : 'Pick one to track it and its competitors.';
}

async function init() {
  cfg = await fetch('/api/config').then(r => r.json());
  $('#role').innerHTML = cfg.roles.map(r => opt(r)).join('');
  $('#industry').innerHTML = Object.keys(cfg.industries).map(i => opt(i)).join('');
  $('#market').innerHTML = cfg.markets.map(m => opt(m)).join('');
  const saved = JSON.parse(localStorage.getItem('fr-form') || '{}');
  for (const k of ['role', 'industry', 'market']) if (saved[k]) $('#' + k).value = saved[k];
  fillCompanies();
  if (saved.company) $('#company').value = saved.company;
  if (saved.email) $('#email').value = saved.email;
  $('#marketHint').textContent = MARKET_HINT[$('#market').value];
  companyHint();
  $('#industry').onchange = () => { fillCompanies(); companyHint(); };
  $('#company').onchange = companyHint;
  $('#market').onchange = () => { $('#marketHint').textContent = MARKET_HINT[$('#market').value]; };
  const last = sessionStorage.getItem('fr-last');
  if (last) render(JSON.parse(last));
}

function addStep(name, detail) {
  const ul = $('#steps');
  ul.querySelectorAll('li.live').forEach(li => li.classList.remove('live'));
  ul.insertAdjacentHTML('beforeend', `<li class="live">${esc(name)}${detail ? `<small>${esc(detail)}</small>` : ''}</li>`);
}
function finishSteps() { $('#steps').querySelectorAll('li.live').forEach(li => li.classList.remove('live')); }

$('#form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const body = { role: $('#role').value, industry: $('#industry').value, market: $('#market').value, company: $('#company').value, email: $('#email').value.trim(), strict: $('#strict').checked };
  localStorage.setItem('fr-form', JSON.stringify(body));
  $('#go').disabled = true; $('#go').textContent = 'Building your brief…';
  $('#progress').hidden = false; $('#steps').innerHTML = ''; $('#out').innerHTML = '';
  addStep('Starting', `${body.role} · ${body.industry} · ${body.market}${body.company ? ' · ' + body.company : ''}${body.strict ? ' · strict mode' : ''}`);
  try {
    const r = await fetch('/api/brief', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok && !(r.headers.get('content-type') || '').includes('ndjson')) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.error || `Server error ${r.status}`);
    }
    const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = ''; let done = false;
    while (!done) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.type === 'step') addStep(msg.name, msg.detail);
        else if (msg.type === 'funnel') addStep('Funnel', `${msg.counts.fetched} fetched → ${msg.counts.afterHard} pass hard rules → ${msg.counts.afterNoise} after noise removal → ${msg.counts.events} events → ${msg.counts.picked} picked`);
        else if (msg.type === 'error') throw new Error(msg.message);
        else if (msg.type === 'done') { finishSteps(); addStep('Done', `Built in ${(msg.brief.ms / 1000).toFixed(1)}s`); finishSteps(); sessionStorage.setItem('fr-last', JSON.stringify(msg.brief)); render(msg.brief); done = true; }
      }
    }
    if (!done) throw new Error('The connection closed before the brief finished. Please try again.');
  } catch (e) {
    finishSteps();
    $('#out').innerHTML = `<div class="notice bad">${esc(e.message)}</div>`;
  } finally {
    $('#go').disabled = false; $('#go').textContent = 'Generate brief';
  }
});

function itemHtml(it, n, briefId) {
  const srcs = it.sources.slice(0, 4).map(s => `<a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.source)}</a>`).join(' · ');
  return `<article class="item">
    <div class="kicker">${n}. ${esc(TOPIC[it.bucket] || it.bucket)} · ${esc(it.news_type)}</div>
    <h3>${esc(it.headline)}</h3>
    <p>${esc(it.what_happened)}</p>
    ${it.previously ? `<div class="prev">${esc(it.previously)}</div>` : ''}
    <p class="why"><b>Why it matters to you:</b> ${esc(it.why_it_matters)}</p>
    ${it.disagreement ? `<p class="diff"><b>Outlets differ:</b> ${esc(it.disagreement)}</p>` : ''}
    ${it.what_to_watch ? `<p><b>Watch:</b> ${esc(it.what_to_watch)}</p>` : ''}
    <div class="srcs">Sources: ${srcs}</div>
    ${briefId ? fbHtml(briefId, it.id) : ''}
  </article>`;
}
const fbHtml = (b, i) => `<div class="fb" data-b="${b}" data-i="${i}"><button data-v="up">👍 Useful</button><button data-v="down">👎 Not for me</button><span></span></div>`;

function render(b) {
  const c = b.counts;
  const head = `<div class="funnel">
      <div class="f"><div class="n">${c.fetched}</div><div class="l">articles fetched</div></div>
      <div class="f"><div class="n">${c.afterHard}</div><div class="l">pass hard rules</div></div>
      <div class="f"><div class="n">${c.afterNoise}</div><div class="l">after noise removal</div></div>
      <div class="f"><div class="n">${c.events}</div><div class="l">distinct events</div></div>
      <div class="f"><div class="n">${b.items.length}</div><div class="l">in your brief</div></div>
    </div>
    <div class="briefhead"><h2>${esc(b.input.role)} brief · ${esc(b.input.industry)} · ${esc(b.input.market)}${b.input.company ? ' · ' + esc(b.input.company) : ''}</h2>
    <div class="meta">${esc(b.dateLabel)} · ~${b.readMinutes} min read${b.strict ? ' · strict mode' : ''}${b.cached ? ' · from cached analysis' : ''} · <a href="/hood.html?id=${b.id}">See how this brief was made →</a></div></div>`;
  let notices = '';
  if (b.backupReason) notices += `<div class="notice">${esc(b.backupReason)}</div>`;
  if (b.models?.summary?.startsWith('backup')) notices += `<div class="notice">The AI models were busy, so this is a backup brief built directly from the headlines.</div>`;
  if (b.email) notices += b.email.sent ? `<div class="notice ok">Emailed to ${esc(b.email.to)} · subject: "${esc(b.email.subject)}"</div>` : `<div class="notice bad">Could not email ${esc(b.email.to)}: ${esc(b.email.error)}</div>`;

  let body;
  if (b.quiet) {
    const m = b.closestMiss;
    body = `<div class="item quiet"><div class="kicker">Quiet day</div><h3>Nothing material today.</h3>
      <p>No event cleared the ${b.strict ? 'strict ' : ''}materiality bar (score ≥ ${b.threshold}) for a ${esc(b.input.role)} in ${esc(b.input.industry)}, ${esc(b.input.market)}.${b.strict ? ' Turn off strict mode to see more.' : ''}</p>
      ${m ? `<div class="miss"><b>Closest miss</b> <span class="meta">(${esc(m.missReason || '')})</span>
        <p><b>${esc(m.headline || m.title)}</b></p>${m.what_happened ? `<p>${esc(m.what_happened)}</p>` : ''}${m.why_it_matters ? `<p><b>Why it might matter:</b> ${esc(m.why_it_matters)}</p>` : ''}
        ${m.sources ? `<div class="srcs">Sources: ${m.sources.slice(0, 3).map(s => `<a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.source)}</a>`).join(' · ')}</div>` : m.link ? `<div class="srcs"><a href="${esc(m.link)}" target="_blank" rel="noopener">Source</a></div>` : ''}</div>` : ''}
    </div>`;
  } else {
    body = b.items.map((it, i) => itemHtml(it, i + 1, b.id)).join('');
  }
  $('#out').innerHTML = head + notices + body + `<div class="item"><b>Was this brief useful overall?</b>${fbHtml(b.id, 'brief')}</div>`;
  $('#hoodLink').href = `/hood.html?id=${b.id}`;
}

document.addEventListener('click', async e => {
  const btn = e.target.closest('.fb button');
  if (!btn) return;
  const box = btn.parentElement;
  box.querySelectorAll('button').forEach(x => x.classList.remove('on'));
  btn.classList.add('on');
  const r = await fetch(`/api/feedback?b=${box.dataset.b}&i=${box.dataset.i}&v=${btn.dataset.v}&ui=1`).catch(() => null);
  box.querySelector('span').textContent = r && r.ok ? 'Thanks, recorded.' : 'Could not record, please retry.';
});

init().catch(() => { $('#out').innerHTML = '<div class="notice bad">Could not load settings from the server.</div>'; });
