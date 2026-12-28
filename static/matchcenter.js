(function(){
 const state={competitions:[],activeId:null};
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 async function getData(id){const url=id?`/api/public/matchcenter?competition_id=${encodeURIComponent(id)}`:"/api/public/matchcenter";const r=await fetch(url);if(!r.ok)throw new Error("Match centre is temporarily unavailable.");return r.json();}
 function setup(){const live=$("live-matches-container"),fixtures=$("matches-full-list"),standings=$("standings-body")?.closest(".table-wrap");if(live&&!$("wq-mc-live-filter")){const f=document.createElement("div");f.id="wq-mc-live-filter";f.className="wq-mc-tabs";live.before(f);}if(fixtures&&!$("wq-mc-fixture-filter")){const f=document.createElement("div");f.id="wq-mc-fixture-filter";f.className="wq-mc-tabs";fixtures.before(f);}if(standings)standings.hidden=true;const oldSelect=$("fixtures-comp-select")?.closest(".form-grid");if(oldSelect)oldSelect.hidden=true;if(fixtures&&!$("wq-mc-tables")){const t=document.createElement("div");t.id="wq-mc-tables";if(standings)standings.before(t);else fixtures.before(t);}}
 function compButtons(target){const box=$(target);if(!box)return;box.replaceChildren();state.competitions.forEach(c=>{const b=document.createElement("button");b.type="button";b.className="wq-mc-tab"+(String(c.id)===String(state.activeId)?" active":"");b.textContent=c.name;b.onclick=()=>{state.activeId=c.id;renderAll();};box.append(b);});}
 function matchCard(m){
  const live=m.status==="LIVE"||m.status==="HT",done=m.status==="FT"||m.status==="FINISHED";
  const score=done||live?`${m.home_score??0} – ${m.away_score??0}`:"vs";
  const goals=(m.home_scorers?.length||m.away_scorers?.length)
    ?`<div class="wq-mc-goals"><span class="wq-mc-goals-home">${(m.home_scorers||[]).map(esc).join('<br>')}</span><span class="wq-mc-goals-away">${(m.away_scorers||[]).map(esc).join('<br>')}</span></div>`:"";
  const assists=(m.home_assists?.length||m.away_assists?.length)
    ?`<div class="wq-mc-goals wq-mc-assists"><span class="wq-mc-goals-home">Assists: ${(m.home_assists||[]).map(esc).join(', ')||'—'}</span><span class="wq-mc-goals-away">Assists: ${(m.away_assists||[]).map(esc).join(', ')||'—'}</span></div>`:"";
  return `<article class="wq-mc-match"><div class="wq-mc-meta"><span>${esc(m.group_name)} · ${esc(m.match_date)} · ${esc(m.kickoff_time)}</span><strong class="${live?'wq-live-label':''}">${esc(m.status)}</strong></div><div class="wq-mc-row"><div class="wq-mc-home">${esc(m.home.name)}</div><img class="wq-mc-crest" src="${esc(m.home.logo||'/static/wq_logo.png')}" alt="" onerror="this.src='/static/wq_logo.png'"><div class="wq-mc-score ${live?'live':''}">${score}</div><img class="wq-mc-crest" src="${esc(m.away.logo||'/static/wq_logo.png')}" alt="" onerror="this.src='/static/wq_logo.png'"><div class="wq-mc-away">${esc(m.away.name)}</div></div>${goals}${assists}</article>`;
 }
 function tableCard(t){const rows=t.rows||[];return `<section class="wq-mc-tbl-wrap"><h3 class="wq-mc-tbl-title">${esc(t.name)}</h3><div class="wq-mc-tbl-hdr"><span>#</span><span>Club</span><span>P</span><span>W</span><span>D</span><span>L</span><span>GD</span><span>Pts</span></div>${rows.map((r,i)=>`<div class="wq-mc-tbl-row"><span class="wq-mc-num">${i+1}</span><span class="wq-mc-team"><img class="wq-mc-crest" src="${esc(r.logo||'/static/wq_logo.png')}" alt="" onerror="this.src='/static/wq_logo.png'">${esc(r.name)}</span><span class="wq-mc-num">${r.p}</span><span class="wq-mc-num">${r.w}</span><span class="wq-mc-num">${r.d}</span><span class="wq-mc-num">${r.l}</span><span class="wq-mc-num">${r.gf-r.ga}</span><strong class="wq-mc-num">${r.pts}</strong></div>`).join('')}</section>`;}
 async function renderAll(){setup();const live=$("live-matches-container"),fixtures=$("matches-full-list"),tables=$("wq-mc-tables");try{const d=await getData(state.activeId);state.competitions=d.competitions||[];if(!state.activeId&&d.active)state.activeId=d.active.id;compButtons("wq-mc-live-filter");compButtons("wq-mc-fixture-filter");const matches=d.matches||[];const liveMatches=matches.filter(m=>m.status==="LIVE"||m.status==="HT");if(live)live.innerHTML=liveMatches.length?liveMatches.map(matchCard).join(''):'<p class="muted">No matches are currently live.</p>';if(fixtures)fixtures.innerHTML=matches.length?matches.map(matchCard).join(''):'<p class="muted">No fixtures recorded for this competition yet.</p>';if(tables)tables.innerHTML=(d.tables||[]).length?d.tables.map(tableCard).join(''):'<p class="muted">Standings will appear when the competition has group or league fixtures.</p>'; }catch(e){if(live)live.textContent=e.message;if(fixtures)fixtures.textContent=e.message;if(tables)tables.textContent="Standings unavailable.";}}
 window.loadLiveMatches=renderAll;window.loadStandingsAndMatches=renderAll;window.loadCompetitions=async function(){try{const d=await getData();state.competitions=d.competitions||[];state.activeId=d.active?.id||state.competitions[0]?.id||null;const box=$("competitions-grid");if(box)box.innerHTML=state.competitions.map(c=>`<article class="club-card"><h3>${esc(c.name)}</h3><p class="muted">${esc(c.town)} · ${c.format==='league'?'League':c.format==='knockout'?'Knockout':c.format==='group_knockout'?'Group stage + knockout':'Group stage'}</p><button class="btn btn-sm btn-outline" type="button" data-comp="${c.id}">View competition</button></article>`).join('');box?.querySelectorAll('[data-comp]').forEach(b=>b.addEventListener('click',()=>{state.activeId=b.dataset.comp;window.showTab('fixtures');renderAll();}));}catch(e){const box=$("competitions-grid");if(box)box.textContent=e.message;}};
 document.addEventListener("DOMContentLoaded",()=>{setup();renderAll();});
})();
(function () {
  function safeClubImg(img, logoUrl, code) {
    const fallback = window.wqClubPlaceholder ? window.wqClubPlaceholder(code) : '';
    img.src = window.wqClubLogoSrc ? window.wqClubLogoSrc(logoUrl, code) : (logoUrl || fallback);
    img.onerror = function () {
      this.onerror = null;
      if (fallback) this.src = fallback;
    };
  }

  function renderHalfPitch(side, isAway) {
    const pitch = document.createElement('div');
    pitch.className = 'wq-lu-pitch';
    const order = isAway ? ['FWD', 'MID', 'DEF', 'GK'] : ['GK', 'DEF', 'MID', 'FWD'];
    order.forEach(function (lineKey) {
      const group = (side.starters || []).filter(function (p) { return p.line === lineKey; });
      if (!group.length) return;
      const row = document.createElement('div');
      row.className = 'wq-lu-row';
      group.forEach(function (p) {
        const node = document.createElement('div');
        node.className = 'wq-lu-node';
        const shirt = document.createElement('div');
        shirt.className = 'wq-lu-shirt' + (isAway ? ' away' : '');
        shirt.textContent = p.jersey_number || '•';
        const nm = document.createElement('div');
        nm.className = 'wq-lu-name';
        nm.textContent = p.full_name;
        node.append(shirt, nm);
        row.appendChild(node);
      });
      pitch.appendChild(row);
    });
    return pitch;
  }

  window.wqOpenMatchLineups = async function (matchId, container) {
    const tok = (typeof authToken !== 'undefined' && authToken) || localStorage.getItem('wq_token') || '';
    const res = await fetch('/api/public/matches/' + matchId + '/lineups' + (tok ? '?include_draft=true' : ''));
    if (!res.ok) return;
    const data = await res.json();
    container.replaceChildren();

    const panel = document.createElement('div');
    panel.className = 'wq-lu-panel';

    [
      { side: data.home, away: false, tag: 'HOME' },
      { side: data.away, away: true, tag: 'AWAY' }
    ].forEach(function (cfg) {
      const s = cfg.side;
      const hdr = document.createElement('div');
      hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin:8px 0 4px;font-size:13px;font-weight:800;';
      const left = document.createElement('span');
      left.style.cssText = 'display:flex;align-items:center;gap:6px;';
      const crest = document.createElement('img');
      crest.className = 'wq-mc-crest';
      safeClubImg(crest, s.logo, s.club_code);
      left.append(crest, document.createTextNode(s.club_name + ' (' + cfg.tag + ')'));
      const fmt = document.createElement('span');
      fmt.textContent = s.formation;
      hdr.append(left, fmt);
      panel.appendChild(hdr);

      if (!s.starters.length) {
        const empty = document.createElement('div');
        empty.className = 'wq-lu-subs';
        empty.textContent = 'Line-up not published yet.';
        panel.appendChild(empty);
      } else {
        panel.appendChild(renderHalfPitch(s, cfg.away));
        const bench = document.createElement('div');
        bench.className = 'wq-lu-subs';
        bench.innerHTML = '<strong>Substitutes:</strong> ' + (
          s.substitutes.length
            ? s.substitutes.map(function (b) { return '#' + (b.jersey_number || '-') + ' ' + b.full_name; }).join(', ')
            : 'None listed'
        );
        panel.appendChild(bench);
      }

      if (s.substitutions && s.substitutions.length) {
        const subBox = document.createElement('div');
        subBox.className = 'wq-lu-subs';
        subBox.innerHTML = '<strong>Live Substitutions:</strong> ' + s.substitutions.map(function (ev) {
          return (ev.minute ? ev.minute + "' " : '') + ev.in_name + ' for ' + ev.out_name;
        }).join(' · ');
        panel.appendChild(subBox);
      }

      if (tok && s.squad && s.squad.length) {
        const adm = document.createElement('details');
        adm.className = 'wq-lu-subs';
        const sum = document.createElement('summary');
        sum.textContent = 'Admin: Edit Line-Up / Live Sub (' + s.club_name + ')';
        adm.appendChild(sum);

        const fSel = document.createElement('select');
        data.formations.forEach(function (f) {
          const o = document.createElement('option');
          o.value = f;
          o.textContent = f;
          if (f === s.formation) o.selected = true;
          fSel.appendChild(o);
        });
        adm.appendChild(fSel);

        const rows = s.squad.map(function (pl, idx) {
          const existing = s.starters.concat(s.substitutes).find(function (x) { return x.player_id === pl.id; });
          const r = document.createElement('div');
          r.style.cssText = 'display:grid;grid-template-columns:1fr 48px 66px 76px;gap:4px;margin-top:4px;align-items:center;';
          const nm = document.createElement('span');
          nm.textContent = pl.full_name;
          const num = document.createElement('input');
          num.placeholder = '#';
          num.value = existing ? existing.jersey_number : String(idx + 1);
          const line = document.createElement('select');
          ['GK', 'DEF', 'MID', 'FWD'].forEach(function (lk) {
            const o = document.createElement('option');
            o.value = lk;
            o.textContent = lk;
            if ((existing && existing.line === lk) || (!existing && pl.position.toUpperCase().slice(0, 3) === lk)) o.selected = true;
            line.appendChild(o);
          });
          const role = document.createElement('select');
          [['NONE', 'Off'], ['STARTER', 'XI'], ['SUB', 'Sub']].forEach(function (pair) {
            const o = document.createElement('option');
            o.value = pair[0];
            o.textContent = pair[1];
            if (existing && existing.role === pair[0]) o.selected = true;
            role.appendChild(o);
          });
          r.append(nm, num, line, role);
          adm.appendChild(r);
          return { player_id: pl.id, num: num, line: line, role: role, slot: idx };
        });

        const pubBtn = document.createElement('button');
        pubBtn.type = 'button';
        pubBtn.className = 'btn btn-sm btn-gold';
        pubBtn.style.marginTop = '6px';
        pubBtn.textContent = 'Publish Line-Up';
        pubBtn.onclick = async function () {
          const entries = rows
            .filter(function (x) { return x.role.value !== 'NONE'; })
            .map(function (x) {
              return {
                player_id: x.player_id,
                jersey_number: x.num.value.trim(),
                line: x.line.value,
                role: x.role.value,
                slot: x.slot
              };
            });
          await fetch('/api/admin/matches/' + matchId + '/lineups', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok },
            body: JSON.stringify({
              club_id: s.club_id,
              formation: fSel.value,
              entries: entries,
              is_published: true,
              substitutions: s.substitutions || []
            })
          });
          window.wqOpenMatchLineups(matchId, container);
        };
        adm.appendChild(pubBtn);

        if (s.starters.length && s.substitutes.length) {
          const subRow = document.createElement('div');
          subRow.style.cssText = 'display:grid;grid-template-columns:52px 1fr 1fr auto;gap:4px;margin-top:8px;';
          const minIn = document.createElement('input');
          minIn.placeholder = "Min'";
          const outSel = document.createElement('select');
          s.starters.forEach(function (st) {
            const o = document.createElement('option');
            o.value = st.player_id;
            o.textContent = 'OUT: ' + st.full_name;
            outSel.appendChild(o);
          });
          const inSel = document.createElement('select');
          s.substitutes.forEach(function (sb) {
            const o = document.createElement('option');
            o.value = sb.player_id;
            o.textContent = 'IN: ' + sb.full_name;
            inSel.appendChild(o);
          });
          const subBtn = document.createElement('button');
          subBtn.type = 'button';
          subBtn.className = 'btn btn-sm';
          subBtn.textContent = 'Make Sub';
          subBtn.onclick = async function () {
            await fetch('/api/admin/matches/' + matchId + '/substitutions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok },
              body: JSON.stringify({
                club_id: s.club_id,
                player_out_id: Number(outSel.value),
                player_in_id: Number(inSel.value),
                minute: minIn.value.trim()
              })
            });
            window.wqOpenMatchLineups(matchId, container);
          };
          subRow.append(minIn, outSel, inSel, subBtn);
          adm.appendChild(subRow);
        }
        panel.appendChild(adm);
      }
    });

    container.appendChild(panel);
  };

  const observer = new MutationObserver(function () {
    document.querySelectorAll('#wq-mc-wrap img.wq-mc-crest').forEach(function (img) {
      if (img.getAttribute('src') && img.getAttribute('src').indexOf('wq_logo.png') !== -1) {
        safeClubImg(img, '', 'CLB');
      }
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
