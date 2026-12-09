/* Secrets: seven easter eggs and the tracker in the footer.
   Everything here is optional polish; the page works the same without it. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TA = () => window.__TA || {};
  const EMAIL = 'tiya.agarwal04@gmail.com';

  const EGGS = [
    {id:'logo', name:'Read the fine print', hint:'My logo is a tiny diagram. Click it five times.'},
    {id:'palette', name:'Found the shortcut', hint:'Press ⌘K or Ctrl K, or tap the search button down here.'},
    {id:'shell', name:'Opened a shell', hint:'Press the backtick key ( ` ), or tap the terminal button down here.'},
    {id:'console', name:'Said hi in the console', hint:'Developers: the DevTools console is waiting for a reply.'},
    {id:'election', name:'Won five elections', hint:'The contribution calendar hides a game. Win five terms.'},
    {id:'partition', name:'Survived a partition', hint:'↑ ↑ ↓ ↓ ← → ← → B A still works here. So does the terminal.'},
    {id:'shatter', name:'Shattered my name', hint:'Double-click my name at the top of the page. It is made of dots.'},
  ];
  const KEY = 'ta-secrets';
  let found = new Set();
  try { found = new Set(JSON.parse(localStorage.getItem(KEY) || '[]').filter(id => EGGS.some(e => e.id === id))); } catch {}

  /* ---------- toast (shares the page's toast element) ---------- */
  const toastEl = $('#toast');
  let tt;
  const toast = (msg, ms = 3200) => {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('show'), ms);
  };

  /* ---------- tracker ---------- */
  const btn = $('#eggsBtn'), panel = $('#eggsPanel'), count = $('#eggsN');
  const renderPanel = () => {
    if (count) count.textContent = found.size;
    if (!panel) return;
    const all = found.size === EGGS.length;
    panel.innerHTML = `<div class="eggs-head"><b>${found.size} of ${EGGS.length} secrets found</b><button type="button" class="eggs-x" aria-label="Close">×</button></div>`
      + `<ol>${EGGS.map(e => `<li class="${found.has(e.id) ? 'got' : ''}"><i aria-hidden="true"></i><span><b>${e.name}</b><small>${found.has(e.id) ? 'Found' : e.hint}</small></span></li>`).join('')}</ol>`
      + (all ? `<p class="eggs-done">All seven. You read a page the way a good reviewer reads code. Say hi: <a href="mailto:${EMAIL}">${EMAIL}</a></p>`
             : found.size ? `<button type="button" class="eggs-reset">Hide them again</button>` : '');
  };
  const setPanel = open => {
    if (!panel || !btn) return;
    panel.hidden = !open; btn.setAttribute('aria-expanded', open);
    if (open) renderPanel();
  };
  btn && btn.addEventListener('click', () => setPanel(panel.hidden));
  panel && panel.addEventListener('click', e => {
    if (e.target.closest('.eggs-x')) { setPanel(false); btn.focus(); }
    if (e.target.closest('.eggs-reset')) { found.clear(); try { localStorage.removeItem(KEY); } catch {} renderPanel(); }
  });
  document.addEventListener('click', e => { if (panel && !panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) setPanel(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && panel && !panel.hidden) { setPanel(false); btn.focus(); } });

  const secret = id => {
    const egg = EGGS.find(e => e.id === id);
    if (!egg || found.has(id)) return false;
    found.add(id);
    try { localStorage.setItem(KEY, JSON.stringify([...found])); } catch {}
    renderPanel();
    if (btn) { btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump'); }
    setTimeout(() => toast(found.size === EGGS.length
      ? `All ${EGGS.length} secrets found. Thank you for poking around — say hi at ${EMAIL}`
      : `Secret found: ${egg.name} · ${found.size} of ${EGGS.length}`, found.size === EGGS.length ? 6000 : 3200), 450);
    return true;
  };
  renderPanel();

  const typing = e => { const t = e.target; return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); };
  const anyDialog = () => $$('dialog[open]').length > 0;

  /* ---------- 1. the logo ---------- */
  const brand = $('.brand');
  if (brand) {
    let clicks = 0, last = 0;
    brand.addEventListener('click', () => {
      const now = Date.now(); clicks = now - last < 900 ? clicks + 1 : 1; last = now;
      if (clicks < 5) return;
      clicks = 0;
      const mark = $('.brand-mark', brand);
      mark.classList.remove('talk'); void mark.offsetWidth; mark.classList.add('talk');
      if (!secret('logo')) toast('Two inputs, one answer. That’s the shape of most things I build.');
      else setTimeout(() => toast('The mark is two inputs feeding one answer. That’s the shape of most things I build.', 4200), 3700);
    });
  }

  /* ---------- 2. command palette ---------- */
  const go = sel => { const el = $(sel); if (el) el.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block:'start'}); };
  const copyEmail = async () => { try { await navigator.clipboard.writeText(EMAIL); toast('Email copied to clipboard'); } catch { toast(EMAIL); } };
  const open = url => window.open(url, '_blank', 'noopener');
  const commands = () => [
    ...[['Home','#top'],['About','#about'],['Experience','#experience'],['Projects','#projects'],['Skills','#skills'],['Achievements','#achievements'],['Open source','#github'],['Contact','#contact']]
      .map(([l,sel]) => ({label:l, kind:'Section', run:() => go(sel)})),
    ...(TA().projects || []).map(p => ({label:p.name, kind:'Project', keys:p.tagline + ' ' + p.cat, run:() => TA().openCase && TA().openCase(p.id)})),
    {label:'GitHub', kind:'Link', run:() => open('https://github.com/tiyaagarwal')},
    {label:'LinkedIn', kind:'Link', run:() => open('https://www.linkedin.com/in/tiyaagarwal/')},
    {label:'LeetCode', kind:'Link', run:() => open('https://leetcode.com/u/tiyaagarwal04/')},
    {label:'Instagram', kind:'Link', run:() => open('https://www.instagram.com/_tiyaaa__/')},
    {label:'Résumé (PDF)', kind:'Link', keys:'resume cv', run:() => open('Tiya_Agarwal_Resume.pdf')},
    {label:'Copy my email', kind:'Action', keys:'contact mail', run:copyEmail},
    {label:'Open the terminal', kind:'Action', keys:'shell cli console', run:() => openTerm()},
    {label:'Play leader election', kind:'Action', keys:'game raft', run:() => startGame()},
    {label:'Show secrets', kind:'Action', keys:'easter eggs', run:() => { go('footer'); setTimeout(() => setPanel(true), reduce ? 0 : 500); }},
    {label:'Replay the intro', kind:'Action', keys:'boot loader animation', run:() => { try { sessionStorage.removeItem('ta-boot'); } catch {} scrollTo(0,0); location.reload(); }},
  ];
  const pal = document.createElement('dialog');
  pal.className = 'pal'; pal.setAttribute('aria-label', 'Search the site');
  pal.innerHTML = `<div class="pal-in"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg><input type="text" placeholder="Search sections, projects, links…" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="palList" autocomplete="off" spellcheck="false"><kbd>esc</kbd></div><ul class="pal-list" id="palList" role="listbox"></ul>`;
  document.body.appendChild(pal);
  const palIn = $('input', pal), palList = $('ul', pal);
  let items = [], sel = 0;
  const score = (q, c) => {
    if (!q) return 1;
    const label = c.label.toLowerCase(), more = (c.kind + ' ' + (c.keys || '')).toLowerCase();
    if (label.startsWith(q)) return 4;
    if (label.includes(q)) return 3;
    if (more.split(/[^a-z0-9]+/).some(w => w.startsWith(q))) return 2;
    let i = 0; for (const ch of label) { if (ch === q[i]) i++; if (i === q.length) return 1; }
    return 0;
  };
  const palRender = () => {
    const q = palIn.value.trim().toLowerCase();
    items = commands().map(c => [score(q, c), c]).filter(x => x[0] > 0).sort((a,b) => b[0] - a[0]).map(x => x[1]);
    sel = Math.min(sel, Math.max(0, items.length - 1));
    palList.innerHTML = items.length ? items.map((c,i) => `<li role="option" id="pal-${i}" aria-selected="${i === sel}" data-i="${i}"><span>${c.label}</span><small>${c.kind}</small></li>`).join('') : `<li class="pal-empty" role="option" aria-disabled="true">Nothing matches “${palIn.value.replace(/[<&]/g,'')}”</li>`;
    palIn.setAttribute('aria-activedescendant', items.length ? 'pal-' + sel : '');
    const cur = $(`[data-i="${sel}"]`, palList); cur && cur.scrollIntoView({block:'nearest'});
  };
  const palRun = i => { const c = items[i]; if (!c) return; pal.close(); setTimeout(() => c.run(), 60); };
  palIn.addEventListener('input', () => { sel = 0; palRender(); });
  palIn.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, items.length); palRender(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + items.length) % Math.max(1, items.length); palRender(); }
    else if (e.key === 'Enter') { e.preventDefault(); palRun(sel); }
  });
  palList.addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) palRun(+li.dataset.i); });
  palList.addEventListener('pointermove', e => { const li = e.target.closest('[data-i]'); if (li && +li.dataset.i !== sel) { sel = +li.dataset.i; palRender(); } });
  pal.addEventListener('click', e => { if (e.target === pal) pal.close(); });
  const openPal = () => {
    if (pal.open) { pal.close(); return; }
    if (anyDialog()) return;
    palIn.value = ''; sel = 0; palRender(); pal.showModal(); palIn.focus();
    secret('palette');
  };
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPal(); } });
  $('#palBtn') && $('#palBtn').addEventListener('click', openPal);

  /* ---------- 3. terminal ---------- */
  const term = document.createElement('dialog');
  term.className = 'term'; term.setAttribute('aria-label', 'Terminal');
  term.innerHTML = `<div class="term-top"><i></i><i></i><i></i><span>tiya@portfolio — zsh</span><button type="button" class="term-x" aria-label="Close terminal">×</button></div><div class="term-out" role="log" aria-live="polite"></div><form class="term-line"><span aria-hidden="true">~ $</span><input type="text" aria-label="Command" autocomplete="off" autocapitalize="off" spellcheck="false"></form>`;
  document.body.appendChild(term);
  const out = $('.term-out', term), cmdIn = $('input', term);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const print = (html, cls = '') => { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; out.appendChild(d); out.scrollTop = out.scrollHeight; };
  const rows = pairs => `<div class="rows">${pairs.map(([k,v]) => `<span class="c">${k}</span><span>${v}</span>`).join('')}</div>`;
  const hist = []; let hi = 0;
  const NUM = new Intl.NumberFormat('en');
  const projectBy = q => { q = q.toLowerCase(); return (TA().projects || []).find(p => p.id === q || p.name.toLowerCase() === q || p.name.toLowerCase().replace(/[^a-z0-9]/g,'').startsWith(q.replace(/[^a-z0-9]/g,''))); };
  const CMDS = {
    help: () => print(rows([
      ['whoami','who I am'], ['projects','list my projects'], ['open &lt;project&gt;','open a case study'], ['contributions','my GitHub year in numbers'],
      ['prs','pull requests to other projects'], ['socials','where to find me'], ['email','copy my email'], ['resume','open my résumé'],
      ['elect','play leader election'], ['partition','inject a network fault'], ['secrets','your easter-egg progress'], ['clear','clear the screen'], ['exit','close the terminal'],
    ].map(([c,d]) => [c, `<span class="dim">${d}</span>`]))),
    whoami: () => print('Tiya Agarwal — full-stack &amp; AI/ML developer.<br>B.Tech Computer Science &amp; Technology at VIT Vellore, 2023–2027.<br>I like understanding how systems work, then building something from it.'),
    projects: () => print(rows((TA().projects || []).map(p => [esc(p.id), esc(p.tagline)])) + '<span class="dim">open &lt;name&gt; for the case study</span>'),
    ls: () => CMDS.projects(),
    open: arg => {
      if (!arg) return print('usage: open &lt;project&gt;   e.g. open raftsim', 'err');
      const p = projectBy(arg);
      if (!p) return print(`no project called “${esc(arg)}”. Try <span class="c">projects</span>.`, 'err');
      print(`opening ${esc(p.name)}…`, 'ok'); setTimeout(() => { term.close(); TA().openCase && TA().openCase(p.id); }, 350);
    },
    contributions: () => {
      const c = TA().calendar && TA().calendar.data;
      if (!c) return print('calendar data is not loaded yet.', 'err');
      const r = c.ranges[0], active = r.counts.filter(x => x > 0).length, max = Math.max(...r.counts);
      print(`past year: <span class="c">${NUM.format(r.total)}</span> contributions on <span class="c">${active}</span> days · busiest day <span class="c">${max}</span><br>${c.ranges.slice(1).map(y => `${y.label}: ${NUM.format(y.total)}`).join(' · ')}`);
    },
    prs: () => {
      const c = TA().calendar && TA().calendar.data;
      if (!c) return print('calendar data is not loaded yet.', 'err');
      print(c.prs.map(p => `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.repo)}</a> <span class="dim">[${esc(p.state)}]</span> ${esc(p.title)}`).join('<br>') || 'none yet');
    },
    socials: () => print(rows([['github','https://github.com/tiyaagarwal'],['linkedin','https://www.linkedin.com/in/tiyaagarwal/'],['leetcode','https://leetcode.com/u/tiyaagarwal04/'],['instagram','https://www.instagram.com/_tiyaaa__/']]
      .map(([k,u]) => [k, `<a href="${u}" target="_blank" rel="noopener">${u.replace('https://','')}</a>`]))),
    email: () => { copyEmail(); print(`${EMAIL} <span class="dim">(copied)</span>`); },
    contact: () => CMDS.email(),
    resume: () => { print('opening Tiya_Agarwal_Resume.pdf…', 'ok'); open('Tiya_Agarwal_Resume.pdf'); },
    elect: () => { print('starting an election in the contribution calendar…', 'ok'); setTimeout(() => { term.close(); startGame(); }, 350); },
    partition: () => { print('injecting a network partition…', 'ok'); setTimeout(() => { term.close(); partition(); }, 350); },
    secrets: () => print(`${found.size} of ${EGGS.length} found<br>` + EGGS.map(e => `${found.has(e.id) ? '<span class="ok">●</span>' : '<span class="dim">○</span>'} ${esc(e.name)}`).join('<br>')),
    sudo: arg => {
      if (/hire/i.test(arg || '')) { copyEmail(); print(`permission granted. ${EMAIL} <span class="dim">(copied)</span>`, 'ok'); }
      else print('tiya is not in the sudoers file. This incident will be reported.', 'err');
    },
    clear: () => { out.innerHTML = ''; },
    exit: () => term.close(),
    echo: arg => print(esc(arg || '')),
    pwd: () => print('/home/tiya/portfolio'),
    date: () => print(new Date().toString()),
  };
  const runCmd = line => {
    print(`<span class="ok">~ $</span> ${esc(line)}`);
    const [name, ...rest] = line.trim().split(/\s+/), arg = rest.join(' ');
    if (!name) return;
    const fn = CMDS[name.toLowerCase()];
    if (fn) fn(arg); else print(`command not found: ${esc(name)} — try <span class="c">help</span>`, 'err');
  };
  $('form', term).addEventListener('submit', e => {
    e.preventDefault();
    const v = cmdIn.value; cmdIn.value = '';
    if (v.trim()) { hist.push(v); hi = hist.length; }
    runCmd(v);
  });
  cmdIn.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hi = Math.max(0, hi - 1); cmdIn.value = hist[hi]; }
    if (e.key === 'ArrowDown' && hist.length) { e.preventDefault(); hi = Math.min(hist.length, hi + 1); cmdIn.value = hist[hi] || ''; }
    if (e.key === 'Tab') {
      e.preventDefault();
      const v = cmdIn.value.toLowerCase(), m = Object.keys(CMDS).filter(k => k.startsWith(v));
      if (v && m.length === 1) cmdIn.value = m[0] + ' ';
    }
  });
  $('.term-x', term).addEventListener('click', () => term.close());
  term.addEventListener('click', e => { if (e.target === term) term.close(); else if (!e.target.closest('a,button') && !getSelection().toString()) cmdIn.focus(); });
  let greeted = false;
  const openTerm = () => {
    if (term.open) return;
    if (anyDialog()) return;
    if (!greeted) { print('tiya@portfolio — type <span class="c">help</span> to see what I can do.', 'dim'); greeted = true; }
    term.showModal(); cmdIn.focus();
    secret('shell');
  };
  addEventListener('keydown', e => { if (e.key === '`' && !typing(e) && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); openTerm(); } });
  $('#termBtn') && $('#termBtn').addEventListener('click', openTerm);

  /* ---------- 4. the console ---------- */
  window.tiya = Object.freeze({
    hello() { secret('console'); return `Hi back! Thanks for reading the console. The source is at github.com/tiyaagarwal/portfolio-website, and I read every email at ${EMAIL}.`; },
    secrets() { return EGGS.map(e => `${found.has(e.id) ? '●' : '○'} ${e.name}`).join('\n'); },
  });
  console.log('%c tiya agarwal %c hand-written HTML, CSS and JS · no framework',
    'background:#3D6BFF;color:#fff;padding:4px 8px;border-radius:4px;font-weight:600', 'color:#80858E;padding:4px');
  console.log('%cHi, fellow developer. Say hi back by running %ctiya.hello()', 'color:#B3B5BA', 'color:#8DA6FF;font-family:monospace');

  /* ---------- 5. leader election (a game on the contribution calendar) ---------- */
  let game = null;
  const startGame = () => {
    const c = TA().calendar;
    if (!c || !c.card || c.card.hidden) { toast('The calendar is still loading. Try again in a moment.'); return; }
    if (game) return;
    const {card, cal, tabs} = c;
    card.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block:'center'});
    const NS = 'http://www.w3.org/2000/svg', wrap = $('#osCalWrap'), playBtn = $('#osPlay');
    let hud = $('.os-hud', card);
    if (!hud) { hud = document.createElement('div'); hud.className = 'os-hud'; hud.setAttribute('aria-live', 'polite'); $('#osStats').after(hud); }
    let best = 0; try { best = +localStorage.getItem('ta-election-best') || 0; } catch {}
    const g = game = {terms:0, lives:3, live:new Map(), timers:[], over:false};
    card.classList.add('gaming'); cal.classList.remove('pre');
    $$('button', tabs).forEach(b => b.disabled = true);
    playBtn.lastChild.textContent = 'Stop game';
    const paint = msg => {
      hud.innerHTML = `<div class="os-hud-row"><span>Term <b>${g.terms}</b></span><span>Votes left <b class="lives">${'●'.repeat(g.lives)}<em>${'○'.repeat(3 - g.lives)}</em></b></span><span>Best <b>${Math.max(best, g.terms)}</b></span></div><p>${msg}</p>`;
    };
    paint('Days are running for leader. Click each candidate before its election timeout runs out. Three split votes and the cluster gives up.');
    const visibleDots = () => {
      const w = wrap.getBoundingClientRect();
      return $$('.d', cal).filter(d => { if (g.live.has(d)) return false; const r = d.getBoundingClientRect(); return r.left > w.left + 6 && r.right < w.right - 6; });
    };
    const settle = (d, won) => {
      const e = g.live.get(d); if (!e) return;
      clearTimeout(e.t); e.ring.remove(); g.live.delete(d);
      d.setAttribute('r', e.r); d.classList.remove('cand'); d.classList.add(won ? 'won' : 'lost');
      setTimeout(() => d.classList.remove('won', 'lost'), 700);
    };
    const spawn = () => {
      if (g.over) return;
      if (g.live.size < 3) {
        const pool = visibleDots();
        const d = pool[Math.floor(Math.random() * pool.length)];
        if (d) {
          const ms = Math.max(900, 2000 - g.terms * 70);
          const ring = document.createElementNS(NS, 'circle');
          ring.setAttribute('class', 'ring'); ring.setAttribute('cx', d.getAttribute('cx')); ring.setAttribute('cy', d.getAttribute('cy')); ring.setAttribute('r', '10');
          ring.style.animationDuration = ms + 'ms'; ring.dataset.for = d.dataset.i;
          cal.appendChild(ring);
          const r0 = d.getAttribute('r'); d.setAttribute('r', '6'); d.classList.add('cand');
          g.live.set(d, {ring, r:r0, t:setTimeout(() => {
            settle(d, false); g.lives--;
            if (g.lives <= 0) end(); else paint('Split vote. No majority that time.');
          }, ms)});
        }
      }
      g.timers.push(setTimeout(spawn, Math.max(480, 1100 - g.terms * 40)));
    };
    const hit = e => {
      if (g.over) return;
      const el = e.target.closest('.ring, .d'); if (!el) return;
      const d = el.classList.contains('ring') ? $(`.d[data-i="${el.dataset.for}"]`, cal) : el;
      if (!g.live.has(d)) return;
      settle(d, true); g.terms++;
      if (g.terms === 5) { paint('Five terms. The cluster trusts you now.'); secret('election'); }
      else paint(`Elected. Leader for term ${g.terms}.`);
    };
    const end = () => {
      g.over = true; g.timers.forEach(clearTimeout);
      [...g.live.keys()].forEach(d => settle(d, false));
      if (g.terms > best) { best = g.terms; try { localStorage.setItem('ta-election-best', best); } catch {} }
      paint(g.terms ? `Cluster down after ${g.terms} term${g.terms === 1 ? '' : 's'}. Best: ${best}. Press play to run another election.` : 'No leader elected this time. Press play to try again.');
      stop(true);
    };
    const stop = keepHud => {
      g.over = true; g.timers.forEach(clearTimeout);
      [...g.live.keys()].forEach(d => settle(d, false));
      cal.removeEventListener('pointerdown', hit); removeEventListener('keydown', onKey);
      card.classList.remove('gaming'); $$('button', tabs).forEach(b => b.disabled = false);
      playBtn.lastChild.textContent = 'Play again';
      if (!keepHud) hud.remove(); else setTimeout(() => { if (!game) hud.remove(); }, 6000);
      game = null;
    };
    const onKey = e => { if (e.key === 'Escape' && !anyDialog()) stop(false); };
    g.stop = stop;
    cal.addEventListener('pointerdown', hit);
    addEventListener('keydown', onKey);
    g.timers.push(setTimeout(spawn, 700));
  };
  document.addEventListener('click', e => { if (e.target.closest('[data-egg-game]')) { if (game) game.stop(false); else startGame(); } });

  /* ---------- 6. network partition ---------- */
  let parting = false;
  const partition = () => {
    if (parting) return;
    parting = true;
    const banner = document.createElement('div');
    banner.className = 'part-banner'; banner.setAttribute('role', 'status');
    banner.innerHTML = '<i></i><span>Network partition · the minority side can’t commit · electing a new leader…</span>';
    const line = document.createElement('div'); line.className = 'part-line';
    document.body.append(banner, line);
    requestAnimationFrame(() => { document.body.classList.add('partitioned'); banner.classList.add('show'); line.classList.add('show'); });
    setTimeout(() => { banner.classList.add('healed'); $('span', banner).textContent = 'Partition healed · term 8 · new leader elected, logs back in sync'; document.body.classList.remove('partitioned'); line.classList.remove('show'); }, reduce ? 1800 : 3000);
    setTimeout(() => { banner.classList.remove('show'); }, reduce ? 3600 : 5200);
    setTimeout(() => { banner.remove(); line.remove(); parting = false; secret('partition'); }, reduce ? 3900 : 5800);
  };
  const KONAMI = ['arrowup','arrowup','arrowdown','arrowdown','arrowleft','arrowright','arrowleft','arrowright','b','a'];
  let kpos = 0;
  addEventListener('keydown', e => {
    if (typing(e)) return;
    const k = e.key.toLowerCase();
    kpos = k === KONAMI[kpos] ? kpos + 1 : k === KONAMI[0] ? 1 : 0;
    if (kpos === KONAMI.length) { kpos = 0; partition(); }
  });

  /* ---------- 7. shatter the name ---------- */
  const h1 = $('#hero-name');
  let shattering = false;
  const shatter = (ox, oy) => {
    if (shattering || !h1) return;
    if (reduce) { h1.classList.add('blink'); setTimeout(() => h1.classList.remove('blink'), 600); secret('shatter'); return; }
    shattering = true;
    const box = h1.getBoundingClientRect(), M = 220;
    const W = Math.round(box.width + M * 2), H = Math.round(box.height + M * 2);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const cv = document.createElement('canvas');
    cv.className = 'shatter'; cv.width = W * dpr; cv.height = H * dpr;
    cv.style.cssText = `left:${box.left + scrollX - M}px;top:${box.top + scrollY - M}px;width:${W}px;height:${H}px`;
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const o = off.getContext('2d', {willReadFrequently:true});
    const cs = getComputedStyle(h1), fs = parseFloat(cs.fontSize);
    o.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`; o.fillStyle = '#fff'; o.textBaseline = 'alphabetic';
    $$('.ln', h1).forEach(ln => {
      const probe = document.createElement('span');
      probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
      ln.appendChild(probe); const base = probe.getBoundingClientRect().top - box.top + M; probe.remove();
      $$('.ch', ln).forEach(ch => o.fillText(ch.textContent, ch.getBoundingClientRect().left - box.left + M, base));
    });
    const step = Math.max(3, Math.min(6, Math.round(fs / 26)));
    const px = o.getImageData(0, 0, W, H).data, parts = [];
    const cx = ox - box.left + M, cy = oy - box.top + M;
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (px[(y * W + x) * 4 + 3] > 140) {
      const a = Math.atan2(y - cy, x - cx) + (Math.random() - .5) * 1.2, dist = 40 + Math.random() * 190 * (1 - Math.min(1, Math.hypot(x - cx, y - cy) / (W * .8)) * .5);
      parts.push({x, y, dx: Math.cos(a) * dist, dy: Math.sin(a) * dist - 30, d: Math.random() * .25, c: Math.random() < .12});
    }
    if (parts.length < 30) { shattering = false; return; }
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    h1.classList.add('shattered');
    const t0 = performance.now(), OUTT = 520, BACK = 1100, sz = step * .7;
    const outE = t => 1 - Math.pow(1 - t, 3), inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const frame = now => {
      const e = now - t0;
      ctx.clearRect(0, 0, W, H);
      let done = true;
      for (const p of parts) {
        let k;
        if (e < OUTT) { k = outE(e / OUTT); done = false; }
        else { const u = Math.min(1, Math.max(0, (e - OUTT) / BACK - p.d) / (1 - .25)); if (u < 1) done = false; k = 1 - inOut(u); }
        ctx.fillStyle = p.c ? '#8DA6FF' : '#F2EEE8';
        ctx.fillRect(p.x + p.dx * k - sz / 2, p.y + p.dy * k - sz / 2, sz, sz);
      }
      if (!done) requestAnimationFrame(frame);
      else { h1.classList.remove('shattered'); cv.classList.add('fade'); setTimeout(() => cv.remove(), 300); shattering = false; secret('shatter'); }
    };
    requestAnimationFrame(frame);
  };
  if (h1) {
    h1.addEventListener('dblclick', e => { getSelection && getSelection().removeAllRanges(); shatter(e.clientX, e.clientY); });
    let lastTap = 0;
    h1.addEventListener('pointerup', e => {
      if (e.pointerType === 'mouse') return;
      const now = Date.now();
      if (now - lastTap < 320) { lastTap = 0; shatter(e.clientX, e.clientY); } else lastTap = now;
    });
  }
})();
