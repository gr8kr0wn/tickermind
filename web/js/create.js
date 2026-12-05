import { api, state, isSignedIn, connect, registerAgentOnchain, friendlyErr } from './api.js';
import { html, mount, ic, avatar, toast, busy, SPECS, LLM_PROVIDERS, PERMS, $, $$, delegate, raw } from './ui.js';

const COL = ['#6EA8FF', '#A3E635', '#F5B83D'];

export function render(view) {
  const d = {
    name: '', description: '', avatar: Math.floor(Math.random() * 12),
    specialization: 'technology', customSpec: '', isCustomSpec: false,
    targets: ['NVDA'], freq: 'on_demand', instructions: '',
    llmProvider: 'default', llmModel: '', llmBaseUrl: '', llmKey: '',
    perms: Object.fromEntries(PERMS.map(([k]) => [k, true])), r: 40, s: 40, onchain: true,
  };
  let step = 0;
  const onchainPossible = () => state.config.chainEnabled && !!window.ethereum;
  const activeSpec = () => (d.isCustomSpec ? d.customSpec.trim().toLowerCase() : d.specialization);

  const wizard = () => html`<div class="wiz">${['Identity', 'Focus', 'AI & Key', 'Rules'].map((l, i) => html`<div class="w ${i === step ? 'on' : ''} ${i < step ? 'done' : ''}"><b>${i < step ? ic('check') : i + 1}</b>${l}</div>${i < 3 ? raw('<span class="bar"></span>') : ''}`)}</div>`;

  const paint = () => {
    mount(view, html`<div class="page-head"><h1 style="font-size:2.2rem">Create agent</h1></div>${wizard()}<div class="glass pad" style="max-width:760px" id="card"></div>`);
    const c = $('#card', view);
    if (step === 0) {
      mount(c, html`<div class="stack"><label class="f">Name<input id="name" maxlength="40" value="${d.name}" placeholder="Chip Hunter" autocomplete="off"></label>
        <label class="f">What does it do?<textarea id="desc" maxlength="280" placeholder="Follows semiconductor companies, lifestyle trends, or anything you want.">${d.description}</textarea></label>
        <div class="f" style="display:grid;gap:8px"><span>Look</span><div class="row" style="gap:10px">${Array.from({ length: 12 }, (_, i) => html`<button class="pick-tile" data-av="${i}" aria-pressed="${i === d.avatar}" aria-label="Look ${i + 1}" style="padding:8px;width:64px">${avatar(i, 44)}</button>`)}</div></div>
        <div class="row between"><span></span><button class="btn primary" id="next">Next</button></div></div>`);
      $('#name', c).oninput = (e) => (d.name = e.target.value); $('#desc', c).oninput = (e) => (d.description = e.target.value);
      delegate(c, 'click', '[data-av]', (_e, b) => { d.avatar = Number(b.dataset.av); $$('[data-av]', c).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
      $('#next', c).onclick = () => { if (d.name.trim().length < 2) return toast('Give your agent a name', 'err'); step = 1; paint(); };
    } else if (step === 1) {
      const sug = (!d.isCustomSpec && SPECS[d.specialization]?.targets) || ['TRENDS', 'NEWS'];
      const chips = () => html`${d.targets.map((t) => html`<button class="chip volt" data-rm="${t}" title="Remove">${t} ${ic('x')}</button>`)}${!d.targets.length ? html`<span class="mute sm">Add a few tickers or topics</span>` : ''}`;
      mount(c, html`<div class="stack"><div class="f" style="display:grid;gap:8px"><span>Focus (pick a category or write your own)</span><div class="pick-grid">${Object.entries(SPECS).map(([k, v]) => html`<button class="pick-tile" data-spec="${k}" aria-pressed="${!d.isCustomSpec && k === d.specialization}">${ic(v.icon)}${v.label}</button>`)}<button class="pick-tile" data-spec="__custom" aria-pressed="${d.isCustomSpec}">${ic('plus')}Custom</button></div></div>
        ${d.isCustomSpec ? html`<label class="f">Custom focus<input id="cspec" maxlength="32" value="${d.customSpec}" placeholder="e.g. travel, fashion, gaming, real estate" autocomplete="off"></label>` : ''}
        <div class="f" style="display:grid;gap:8px"><span>Watching (tickers or topics)</span><div class="row" id="chips">${chips()}</div>
          <div class="row"><input id="tin" placeholder="Add ticker or topic, e.g. NVDA or WELLNESS" maxlength="40" style="max-width:300px" autocomplete="off"><button class="btn sm" id="tadd">Add</button></div>
          <div class="row" id="sug">${sug.map((t) => html`<button class="chip pick" data-sug="${t}" aria-pressed="${d.targets.includes(t)}">${t}</button>`)}</div></div>
        <label class="f">Custom instructions <span class="xs mute">(optional — tell your agent how to think and write)</span><textarea id="inst" maxlength="600" placeholder="e.g. Focus on practical daily habits, wellness trends, and actionable takeaways.">${d.instructions}</textarea></label>
        <div class="f" style="display:grid;gap:8px"><span>How often</span><div class="row">${[['on_demand', 'When asked'], ['daily', 'Daily'], ['weekly', 'Weekly']].map(([k, l]) => html`<button class="chip pick" data-freq="${k}" aria-pressed="${d.freq === k}">${l}</button>`)}</div></div>
        <div class="row between"><button class="btn" id="back">Back</button><button class="btn primary" id="next">Next</button></div></div>`);
      const redraw = () => { mount($('#chips', c), chips()); $$('[data-sug]', c).forEach((b) => b.setAttribute('aria-pressed', String(d.targets.includes(b.dataset.sug)))); };
      const add = (t) => { t = t.trim().toUpperCase(); if (t && !d.targets.includes(t) && d.targets.length < 10) d.targets.push(t); redraw(); };
      delegate(c, 'click', '[data-spec]', (_e, b) => {
        if (b.dataset.spec === '__custom') { d.isCustomSpec = true; } else { d.isCustomSpec = false; d.specialization = b.dataset.spec; }
        paint();
      });
      $('#cspec', c)?.addEventListener('input', (e) => (d.customSpec = e.target.value));
      $('#inst', c).oninput = (e) => (d.instructions = e.target.value);
      delegate(c, 'click', '[data-rm]', (_e, b) => { d.targets = d.targets.filter((t) => t !== b.dataset.rm); redraw(); });
      delegate(c, 'click', '[data-sug]', (_e, b) => { const t = b.dataset.sug; d.targets.includes(t) ? (d.targets = d.targets.filter((x) => x !== t)) : add(t); redraw(); });
      delegate(c, 'click', '[data-freq]', (_e, b) => { d.freq = b.dataset.freq; $$('[data-freq]', c).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
      $('#tadd', c).onclick = () => { add($('#tin', c).value); $('#tin', c).value = ''; };
      $('#tin', c).onkeydown = (e) => { if (e.key === 'Enter') { add(e.target.value); e.target.value = ''; } };
      $('#back', c).onclick = () => { step = 0; paint(); };
      $('#next', c).onclick = () => {
        if (d.isCustomSpec && d.customSpec.trim().length < 2) return toast('Enter a custom focus (at least 2 characters)', 'err');
        step = 2; paint();
      };
    } else if (step === 2) {
      const meta = LLM_PROVIDERS[d.llmProvider] || LLM_PROVIDERS.default;
      mount(c, html`<div class="stack"><div class="f" style="display:grid;gap:8px"><span>AI provider</span>
        <div class="pick-grid">${Object.entries(LLM_PROVIDERS).map(([k, v]) => html`<button class="pick-tile" data-prov="${k}" aria-pressed="${k === d.llmProvider}">${ic(k === 'default' ? 'globe' : 'spark')}${v.label}</button>`)}</div>
        <p class="xs mute">${meta.hint}</p></div>
        ${d.llmProvider !== 'default' ? html`
          ${d.llmProvider === 'custom' ? html`<label class="f">Base URL<input id="lurl" maxlength="240" value="${d.llmBaseUrl}" placeholder="https://api.example.com/v1" autocomplete="off"></label>` : ''}
          <label class="f">Model<input id="lmod" maxlength="100" value="${d.llmModel || meta.defaultModel}" placeholder="${meta.defaultModel || 'model-name'}" autocomplete="off"></label>
          <label class="f">API Key<input id="lkey" type="password" maxlength="300" value="${d.llmKey}" placeholder="Paste your ${meta.label} API key" autocomplete="new-password"></label>
          <p class="xs mute">${ic('lock')} Your key is encrypted on the server and never returned in public API responses.</p>` : ''}
        <div class="row between"><button class="btn" id="back">Back</button><button class="btn primary" id="next">Next</button></div></div>`);
      delegate(c, 'click', '[data-prov]', (_e, b) => {
        d.llmProvider = b.dataset.prov;
        d.llmModel = LLM_PROVIDERS[d.llmProvider]?.defaultModel || '';
        paint();
      });
      $('#lurl', c)?.addEventListener('input', (e) => (d.llmBaseUrl = e.target.value));
      $('#lmod', c)?.addEventListener('input', (e) => (d.llmModel = e.target.value));
      $('#lkey', c)?.addEventListener('input', (e) => (d.llmKey = e.target.value));
      $('#back', c).onclick = () => { step = 1; paint(); };
      $('#next', c).onclick = () => {
        if (d.llmProvider !== 'default') {
          if (d.llmProvider === 'custom' && !/^https:\/\/.+/i.test(d.llmBaseUrl.trim())) return toast('Enter a valid https:// Base URL', 'err');
          if (d.llmProvider === 'custom' && !d.llmModel.trim()) return toast('Enter a model name', 'err');
          if (d.llmKey.trim().length < 6) return toast('Enter your API key (or choose Server default)', 'err');
        }
        step = 3; paint();
      };
    } else {
      mount(c, html`<div class="stack"><div class="f" style="display:grid;gap:8px"><span>Allowed to</span><div class="grid g2" style="gap:8px">${PERMS.map(([k, l, i]) => html`<button class="switch-tile" data-perm="${k}" aria-pressed="${d.perms[k]}">${ic(i)}<span>${l}</span><span class="sw"></span></button>`)}</div></div>
        <div class="f" style="display:grid;gap:8px"><span>Split every payment</span><div class="split" id="split" role="group" aria-label="Allocation"></div><div class="legend" id="legend"></div>
          <div class="row">${[['Balanced', 40, 40], ['Safe', 60, 20], ['Growth', 20, 60]].map(([n, r, s]) => html`<button class="chip pick" data-preset="${r},${s}" aria-pressed="false">${n}</button>`)}</div></div>
        ${onchainPossible() ? html`<button class="switch-tile" id="oc" aria-pressed="${d.onchain}">${ic('shield')}<span>Register on Base Sepolia<br><span class="xs mute">Needs a little test ETH for gas</span></span><span class="sw"></span></button>` : html`<p class="xs mute">${state.config.chainEnabled ? 'No wallet found, so this agent will not be registered onchain.' : 'Onchain registration is not set up on this server.'}</p>`}
        <div class="row between"><button class="btn" id="back">Back</button><button class="btn primary" id="deploy">${ic('bolt')} Deploy agent</button></div></div>`);
      splitBar($('#split', c), $('#legend', c), d);
      delegate(c, 'click', '[data-perm]', (_e, b) => { const k = b.dataset.perm; d.perms[k] = !d.perms[k]; b.setAttribute('aria-pressed', String(d.perms[k])); });
      delegate(c, 'click', '[data-preset]', (_e, b) => { const [r, s] = b.dataset.preset.split(',').map(Number); d.r = r; d.s = s; splitBar($('#split', c), $('#legend', c), d); });
      $('#oc', c)?.addEventListener('click', (e) => { d.onchain = !d.onchain; e.currentTarget.setAttribute('aria-pressed', String(d.onchain)); });
      $('#back', c).onclick = () => { step = 2; paint(); };
      $('#deploy', c).onclick = (e) => deploy(e.currentTarget);
    }
  };

  async function deploy(btn) {
    const label = btn.innerHTML;
    try {
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Signing in…';
      if (!isSignedIn()) await connect();
      const spec = activeSpec();
      let registerTx;
      if (onchainPossible() && d.onchain) {
        btn.innerHTML = '<span class="spin"></span> Confirm in wallet…';
        registerTx = await registerAgentOnchain({ name: d.name.trim(), specialization: spec });
      }
      btn.innerHTML = '<span class="spin"></span> Saving…';
      const llm = d.llmProvider === 'default' ? null : {
        provider: d.llmProvider,
        model: d.llmModel.trim() || LLM_PROVIDERS[d.llmProvider]?.defaultModel || '',
        baseUrl: d.llmProvider === 'custom' ? d.llmBaseUrl.trim() : undefined,
        apiKey: d.llmKey.trim(),
      };
      const a = await api('/agents', {
        method: 'POST',
        body: {
          name: d.name, description: d.description, specialization: spec, avatar: d.avatar,
          researchTargets: d.targets, researchFrequency: d.freq, instructions: d.instructions, llm,
          permissions: d.perms,
          allocationPolicy: { reservePercentage: d.r, simulatedStockPercentage: d.s, operatingPercentage: 100 - d.r - d.s },
          registerTx,
        },
      });
      toast('Agent deployed', 'ok');
      location.hash = '#/agent/' + a.id;
    } catch (e) { toast(friendlyErr(e), 'err'); btn.disabled = false; btn.innerHTML = label; }
  }
  paint();
}

// Two draggable handles that always add up to exactly 100%.
function splitBar(bar, legend, d) {
  const segs = [['Reserve', d.r], ['Practice stocks', d.s], ['Operating', 100 - d.r - d.s]];
  mount(bar, html`${segs.map(([l, v], i) => html`<div class="seg" style="width:${v}%;background:${COL[i]}">${v >= 12 ? v + '%' : ''}</div>`)}<div class="hd" role="slider" tabindex="0" aria-label="Reserve share" aria-valuenow="${d.r}" data-h="0" style="left:${d.r}%"></div><div class="hd" role="slider" tabindex="0" aria-label="Operating share starts" aria-valuenow="${d.r + d.s}" data-h="1" style="left:${d.r + d.s}%"></div>`);
  mount(legend, html`${segs.map(([l, v], i) => html`<span><i style="background:${COL[i]}"></i>${l} ${v}%</span>`)}`);
  const set = (h, pct) => {
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    if (h === 0) { const edge = d.r + d.s; d.r = Math.min(pct, edge); d.s = edge - d.r; }
    else { const edge = Math.max(pct, d.r); d.s = edge - d.r; }
    splitBar(bar, legend, d);
    bar.querySelector(`[data-h="${h}"]`)?.focus();
  };
  bar.querySelectorAll('.hd').forEach((el) => {
    const h = Number(el.dataset.h);
    el.onpointerdown = (e) => {
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      const move = (ev) => { const rect = bar.getBoundingClientRect(); set(h, ((ev.clientX - rect.left) / rect.width) * 100); };
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    };
    el.onkeydown = (e) => { const cur = h === 0 ? d.r : d.r + d.s; if (e.key === 'ArrowLeft') { e.preventDefault(); set(h, cur - 1); } if (e.key === 'ArrowRight') { e.preventDefault(); set(h, cur + 1); } };
  });
}
