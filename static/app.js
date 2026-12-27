let authToken = localStorage.getItem('wq_token') || '';
let allClubs = [];
let allCompetitions = [];

function toggleMobileMenu() {
  document.getElementById('main-nav').classList.toggle('open');
}

function showTab(tabName) {
  document.querySelectorAll('.section').forEach(sec => sec.classList.remove('active'));
  document.querySelectorAll('nav button').forEach(btn => btn.classList.remove('active'));
  const target = document.getElementById('tab-' + tabName);
  if (target) target.classList.add('active');
  const navBtn = document.getElementById('nav-' + tabName);
  if (navBtn) navBtn.classList.add('active');
  document.getElementById('main-nav').classList.remove('open');

  if (tabName === 'players') loadPublicPlayers();
  if (tabName === 'clubs') loadClubs();
  if (tabName === 'live') loadLiveMatches();
  if (tabName === 'competitions') loadCompetitions();
  if (tabName === 'fixtures') loadStandingsAndMatches();
  if (tabName === 'news') loadNews();
  if (tabName === 'archives') loadArchives();
  if (tabName === 'admin' && authToken) loadAdminDashboard();
}

function showAdminPanel(panelName) {
  document.querySelectorAll('.admin-panel').forEach(p => p.style.display = 'none');
  const target = document.getElementById('panel-' + panelName);
  if (target) target.style.display = 'block';
  if (panelName === 'manage-matches') { loadAdminMatches(); loadAdminCompetitions(); }
  if (panelName === 'security-backups') loadAuditLogs();
}

async function loadInitialData() {
  try {
    const res = await fetch('/api/public/summary');
    if (res.ok) {
      const data = await res.json();
      document.getElementById('home-players').textContent = data.total_players ?? 0;
      document.getElementById('home-clubs').textContent = data.total_clubs ?? 0;
      document.getElementById('home-comps').textContent = data.total_competitions ?? 4;
      document.getElementById('home-live').textContent = data.live_matches ?? 0;
    }
  } catch (e) {}
  await loadClubs();
  await loadCompetitions();
  await loadNews();
}

async function loadClubs() {
  try {
    const res = await fetch('/api/public/clubs');
    if (!res.ok) return;
    allClubs = await res.json();

    const pubSelect = document.getElementById('pub-club');
    const admSelect = document.getElementById('p-club');
    const mHome = document.getElementById('m-home');
    const mAway = document.getElementById('m-away');
    pubSelect.innerHTML = '<option value="">All Clubs</option>';
    if (admSelect) admSelect.innerHTML = '';
    if (mHome) mHome.innerHTML = '';
    if (mAway) mAway.innerHTML = '';

    allClubs.forEach(c => {
      pubSelect.innerHTML += `<option value="${c.id}">${c.name}</option>`;
      if (admSelect) admSelect.innerHTML += `<option value="${c.id}">${c.name} (${c.code} - ${c.scope})</option>`;
      if (mHome) mHome.innerHTML += `<option value="${c.id}">${c.name}</option>`;
      if (mAway) mAway.innerHTML += `<option value="${c.id}">${c.name}</option>`;
    });

    renderClubs();
  } catch (e) {}
}

function renderClubs() {
  const grid = document.getElementById('clubs-cards-grid');
  const scopeFilter = (document.getElementById('club-scope-filter')?.value || '').toLowerCase();
  const q = (document.getElementById('club-search-input')?.value || '').trim().toLowerCase();

  const filtered = allClubs.filter(c => {
    const matchesScope = !scopeFilter || (c.scope || '').toLowerCase() === scopeFilter;
    const matchesQ = !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
    return matchesScope && matchesQ;
  });

  if (!filtered.length) {
    grid.innerHTML = '<p class="muted">No matching clubs found.</p>';
    return;
  }

  grid.innerHTML = filtered.map(c => {
    const total = (c.u17_count ?? 0) + (c.senior_count ?? 0);
    return `
      <div class="club-card">
        <div class="club-head">
          ${c.logo_url ? `<img src="${c.logo_url}" class="club-logo" alt="${c.name}" />` : ''}
          <div>
            <strong style="font-size:1.05rem;color:var(--navy);">${c.name}</strong>
            <div style="font-size:0.76rem;color:var(--muted);">Code: <strong>${c.code}</strong> &bull; Category: <strong>${c.scope}</strong> &bull; Founded: <strong>${c.founded_year || 'Unverified'}</strong></div>
          </div>
        </div>
        <p class="muted" style="margin-bottom:0.45rem;">${c.history ? c.history : 'Official historical profile pending verified documentation.'}</p>
        ${c.achievements ? `<p style="font-size:0.82rem;margin-bottom:0.45rem;"><strong>Achievements:</strong> ${c.achievements}</p>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.5rem;padding-top:0.5rem;border-top:1px solid var(--border);font-size:0.8rem;">
          <span>Squad: <strong>${total}</strong> (Senior: ${c.senior_count ?? 0}, U17: ${c.u17_count ?? 0})</span>
          <button class="btn btn-sm btn-outline" onclick="filterClubPlayers(${c.id})">View Squad</button>
        </div>
      </div>
    `;
  }).join('');
}

function filterClubPlayers(clubId) {
  showTab('players');
  document.getElementById('pub-club').value = String(clubId);
  loadPublicPlayers();
}

async function loadPublicPlayers() {
  const search = document.getElementById('pub-search').value.trim();
  const clubId = document.getElementById('pub-club').value;
  const cat = document.getElementById('pub-cat').value;
  const params = new URLSearchParams();
  if (search) params.append('q', search);
  if (clubId) params.append('club_id', clubId);
  if (cat) params.append('category', cat);

  try {
    const res = await fetch('/api/public/players?' + params.toString());
    const tbody = document.getElementById('pub-players-body');
    if (!res.ok) return;
    const players = await res.json();
    if (!players.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="muted">No matching players found.</td></tr>';
      return;
    }
    tbody.innerHTML = players.map(p => `
      <tr>
        <td><strong>${p.reg_number}</strong></td>
        <td>${p.full_name}</td>
        <td>${p.club_name || '-'}</td>
        <td>${p.position}</td>
        <td>${p.category}</td>
        <td>${p.age} yrs</td>
        <td>${p.indigene_lga || 'Aliero'}</td>
        <td><span class="badge ${p.status === 'ACTIVE' ? 'badge-valid' : 'badge-suspended'}">${p.status}</span></td>
      </tr>
    `).join('');
  } catch (e) {}
}

async function loadCompetitions() {
  try {
    const res = await fetch('/api/public/competitions');
    if (!res.ok) return;
    allCompetitions = await res.json();

    const fSelect = document.getElementById('fixtures-comp-select');
    const mSelect = document.getElementById('m-comp');
    if (fSelect) fSelect.innerHTML = '';
    if (mSelect) mSelect.innerHTML = '';

    allCompetitions.forEach(c => {
      if (fSelect) fSelect.innerHTML += `<option value="${c.id}">${c.name} (${c.season})</option>`;
      if (mSelect) mSelect.innerHTML += `<option value="${c.id}">${c.name} (${c.season})</option>`;
    });

    const grid = document.getElementById('competitions-grid');
    if (grid) grid.innerHTML = allCompetitions.map(c => `
      <div class="stat-box gold">
        <div class="lbl">${c.format_type} &bull; ${c.status}</div>
        <div class="num" style="font-size:1.1rem;margin:0.2rem 0;">${c.name} (${c.season})</div>
        <p class="muted">${c.description || ''}</p>
        ${c.champion ? `<p style="font-size:0.82rem;margin-top:0.35rem;"><strong>Champion:</strong> ${c.champion}</p>` : ''}
      </div>
    `).join('');
    if (authToken) loadAdminCompetitions();
  } catch (e) {}
}

async function loadLiveMatches() {
  try {
    const res = await fetch('/api/public/matches?status=LIVE');
    const box = document.getElementById('live-matches-container');
    if (!res.ok) return;
    const matches = await res.json();
    if (!matches.length) {
      box.innerHTML = '<div class="alert alert-ok">No matches are currently live. Check Fixtures &amp; Results for upcoming kick-off times.</div>';
      return;
    }
    box.innerHTML = matches.map(m => `
      <div class="match-card" style="border-left:4px solid var(--danger);">
        <div style="font-size:0.76rem;font-weight:700;color:var(--danger);">${m.competition_name} &bull; ${m.stage} &bull; LIVE</div>
        <div style="font-size:1.15rem;font-weight:800;margin:0.35rem 0;">${m.home_club} ${m.home_score} - ${m.away_score} ${m.away_club}</div>
        ${m.goalscorers ? `<div class="muted">Goalscorers: ${m.goalscorers}</div>` : ''}
      </div>
    `).join('');
  } catch (e) {}
}

async function loadStandingsAndMatches() {
  const compId = document.getElementById('fixtures-comp-select').value;
  if (!compId) return;

  try {
    const mRes = await fetch('/api/public/matches?competition_id=' + compId);
    const matches = mRes.ok ? await mRes.json() : [];
    let groupSelect = document.getElementById('fixtures-group-select');
    if (!groupSelect) {
      groupSelect = document.createElement('select');
      groupSelect.id = 'fixtures-group-select';
      groupSelect.style.margin = '0.5rem 0';
      document.getElementById('fixtures-comp-select').insertAdjacentElement('afterend', groupSelect);
      groupSelect.addEventListener('change', loadStandingsAndMatches);
    }
    const groups = [...new Set(matches.map(m => (m.group_name || '').trim()).filter(Boolean))].sort();
    const previousGroup = groupSelect.value;
    groupSelect.innerHTML = '<option value="">All groups / League table</option>' + groups.map(g => `<option value="${g.replace(/"/g,'&quot;')}">${g}</option>`).join('');
    if (groups.includes(previousGroup)) groupSelect.value = previousGroup;
    groupSelect.style.display = groups.length ? 'block' : 'none';
    const groupQuery = groupSelect.value ? '?group_name=' + encodeURIComponent(groupSelect.value) : '';
    const sRes = await fetch('/api/public/standings/' + compId + groupQuery);
    const sBody = document.getElementById('standings-body');
    if (sRes.ok) {
      const rows = await sRes.json();
      if (!rows.length) {
        sBody.innerHTML = '<tr><td colspan="10" class="muted">No completed league/group matches yet for this competition.</td></tr>';
      } else {
        sBody.innerHTML = rows.map((r, i) => `
          <tr>
            <td><strong>${i + 1}</strong></td>
            <td><strong>${r.club_name}</strong></td>
            <td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td>
            <td>${r.gf}</td><td>${r.ga}</td><td>${r.gd}</td>
            <td><strong>${r.pts}</strong></td>
          </tr>
        `).join('');
      }
    }

    const mList = document.getElementById('matches-full-list');
    if (mRes.ok) {
      if (!matches.length) {
        mList.innerHTML = '<p class="muted">No fixtures scheduled yet for this competition.</p>';
      } else {
        mList.innerHTML = matches.map(m => `
          <div class="match-card">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.4rem;">
              <span style="font-size:0.78rem;font-weight:700;color:var(--navy);">${m.stage}${m.group_name ? ' • ' + m.group_name : ''} &bull; ${m.match_date} (${m.kickoff_time}) &bull; ${m.venue}</span>
              <span class="badge ${m.status === 'LIVE' ? 'badge-live' : (m.status === 'COMPLETED' ? 'badge-valid' : 'badge-warn')}">${m.status}</span>
            </div>
            <div style="font-size:1.05rem;font-weight:800;margin:0.35rem 0;">
              ${m.home_club} ${m.status === 'SCHEDULED' ? 'vs' : m.home_score + ' - ' + m.away_score} ${m.away_club}
            </div>
            ${m.goalscorers ? `<div class="muted">Goalscorers: ${m.goalscorers}</div>` : ''}
            ${m.match_report ? `<div class="muted" style="margin-top:0.2rem;">Report: ${m.match_report}</div>` : ''}
          </div>
        `).join('');
      }
    }
  } catch (e) {}
}

async function loadNews() {
  try {
    const res = await fetch('/api/public/news');
    if (!res.ok) return;
    const posts = await res.json();
    const list = document.getElementById('news-list');
    const preview = document.getElementById('home-news-preview');
    if (!posts.length) {
      list.innerHTML = '<p class="muted">No news articles published yet.</p>';
      return;
    }
    if (preview) {
      preview.innerHTML = `<strong>${posts[0].title}</strong><p style="margin-top:0.25rem;">${posts[0].summary}</p>`;
    }
    list.innerHTML = posts.map(n => `
      <div class="stat-box" style="margin-bottom:0.8rem;">
        <div class="lbl">${n.category} &bull; ${n.published_at}</div>
        <div class="num" style="font-size:1.05rem;margin:0.2rem 0;">${n.title}</div>
        <p class="muted">${n.summary}</p>
      </div>
    `).join('');
  } catch (e) {}
}

async function loadArchives() {
  try {
    const res = await fetch('/api/public/archives');
    const list = document.getElementById('archives-list');
    if (!res.ok) return;
    const items = await res.json();
    if (!items.length) {
      list.innerHTML = '<p class="muted">No historical archive entries recorded yet.</p>';
      return;
    }
    list.innerHTML = items.map(a => `
      <div class="stat-box gold" style="margin-bottom:0.8rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="lbl">${a.year_or_era} &bull; ${a.category}</span>
          <span class="badge ${a.verification_status === 'Verified' ? 'badge-valid' : 'badge-warn'}">${a.verification_status}</span>
        </div>
        <div class="num" style="font-size:1.05rem;margin:0.2rem 0;">${a.title}</div>
        <p class="muted">${a.details}</p>
      </div>
    `).join('');
  } catch (e) {}
}

async function verifyPlayer(codeOverride) {
  const regNo = (codeOverride || document.getElementById('verify-input').value).trim().toUpperCase();
  const out = document.getElementById('verify-output');
  if (!regNo) {
    out.innerHTML = '<div class="alert alert-err" style="margin-top:0.75rem;">Please enter an AFA Registration Number.</div>';
    return;
  }
  out.innerHTML = '<p class="muted" style="margin-top:0.75rem;">Verifying with AFA registry...</p>';
  try {
    const res = await fetch('/api/public/verify/' + encodeURIComponent(regNo));
    if (!res.ok) {
      out.innerHTML = '<div class="alert alert-err" style="margin-top:0.75rem;">No official AFA record found for <strong>' + regNo + '</strong>.</div>';
      return;
    }
    const p = await res.json();
    const isValid = p.status === 'ACTIVE';
    out.innerHTML = `
      <div class="verify-box">
        <div class="verify-head">
          <img src="/static/afa_logo.png" onerror="this.style.display='none'" alt="AFA" />
          <div>
            <strong>ALIERO FOOTBALL ASSOCIATION (AFA)</strong>
            <div style="font-size:0.74rem;color:var(--gold);">OFFICIAL PLAYER ID VERIFICATION</div>
          </div>
        </div>
        <div class="verify-body">
          ${p.photo_url ? `<img src="${p.photo_url}" class="verify-photo" alt="Player Photo" />` : ''}
          <h3>${p.full_name}</h3>
          <p><strong>Reg. No.:</strong> ${p.reg_number}</p>
          <p><strong>Club:</strong> ${p.club_name}</p>
          <p><strong>Category:</strong> ${p.category} &bull; <strong>Position:</strong> ${p.position}</p>
          <p><strong>Valid Until:</strong> ${p.expiry_date}</p>
          <div style="margin-top:0.65rem;">
            <span class="badge ${isValid ? 'badge-valid' : 'badge-suspended'}">${isValid ? 'VERIFIED & ACTIVE' : p.status}</span>
          </div>
          <p class="muted" style="font-size:0.72rem;margin-top:0.75rem;">Issuing Authority: Aliero Football Association (AFA) &bull; Hosted on WorldclassQwallo</p>
        </div>
      </div>
    `;
  } catch (e) {
    out.innerHTML = '<div class="alert alert-err" style="margin-top:0.75rem;">Network error while verifying ID. Please retry.</div>';
  }
}

async function adminLogin() {
  const username = document.getElementById('login-user').value.trim();
  const password = document.getElementById('login-pass').value.trim();
  const msg = document.getElementById('login-msg');
  const btn = document.getElementById('login-btn');
  msg.innerHTML = '';
  btn.textContent = 'Connecting...';
  btn.disabled = true;

  const form = new URLSearchParams();
  form.append('username', username);
  form.append('password', password);

  try {
    const res = await fetch('/api/auth/login', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) {
      msg.innerHTML = `<div class="alert alert-err">${data.detail || 'Invalid username or password'}</div>`;
      return;
    }
    authToken = data.access_token;
    localStorage.setItem('wq_token', authToken);
    document.getElementById('admin-welcome').textContent = `Signed in as ${data.full_name} (${data.role})`;
    loadAdminDashboard();
  } catch (e) {
    msg.innerHTML = '<div class="alert alert-err">Slow network or server waking up. Wait 15 seconds and tap Sign In again.</div>';
  } finally {
    btn.textContent = 'Sign In to Dashboard';
    btn.disabled = false;
  }
}

function adminLogout() {
  authToken = '';
  localStorage.removeItem('wq_token');
  document.getElementById('admin-dashboard').style.display = 'none';
  document.getElementById('admin-login-box').style.display = 'block';
}

async function loadAdminDashboard() {
  document.getElementById('admin-login-box').style.display = 'none';
  document.getElementById('admin-dashboard').style.display = 'block';
  document.getElementById('panel-manage-players').style.display = 'block';
  try {
    const res = await fetch('/api/admin/players', {
      headers: { 'Authorization': 'Bearer ' + authToken }
    });
    if (res.status === 401) { adminLogout(); return; }
    const players = await res.json();
    const tbody = document.getElementById('admin-players-body');
    if (!players.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="muted">No players registered yet.</td></tr>';
      return;
    }
    tbody.innerHTML = players.map(p => `
      <tr>
        <td><strong>${p.reg_number}</strong></td>
        <td>${p.full_name}</td>
        <td>${p.club_name || '-'}</td>
        <td>${p.category}</td>
        <td>${p.age} yrs</td>
        <td>${p.indigene_lga || 'Aliero'}</td>
        <td>${p.expiry_date}</td>
        <td><a class="btn btn-sm btn-gold" href="/api/admin/players/${p.id}/card?token=${authToken}" target="_blank">Download PDF</a></td>
      </tr>
    `).join('');
  } catch (e) {}
}

async function registerClub() {
  const msg = document.getElementById('club-msg');
  const fd = new FormData();
  fd.append('name', document.getElementById('c-name').value.trim());
  fd.append('code', document.getElementById('c-code').value.trim().toUpperCase());
  fd.append('category_scope', document.getElementById('c-scope').value);
  fd.append('founded_year', document.getElementById('c-founded').value.trim() || 'Unverified');
  fd.append('history', document.getElementById('c-history').value.trim());
  fd.append('achievements', document.getElementById('c-trophies').value.trim());
  const logoFile = document.getElementById('c-logo').files[0];
  if (logoFile) fd.append('logo', logoFile);

  try {
    const res = await fetch('/api/admin/clubs', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + authToken },
      body: fd
    });
    const data = await res.json();
    if (!res.ok) {
      msg.innerHTML = `<div class="alert alert-err">${data.detail || 'Club registration failed'}</div>`;
      return;
    }
    msg.innerHTML = `<div class="alert alert-ok">Added club <strong>${data.name}</strong> (${data.code})!</div>`;
    document.getElementById('c-name').value = '';
    document.getElementById('c-code').value = '';
    document.getElementById('c-history').value = '';
    document.getElementById('c-trophies').value = '';
    await loadInitialData();
  } catch (e) {
    msg.innerHTML = '<div class="alert alert-err">Network error while saving club.</div>';
  }
}

async function registerPlayer() {
  const msg = document.getElementById('reg-msg');
  const fd = new FormData();
  fd.append('full_name', document.getElementById('p-name').value.trim());
  fd.append('dob', document.getElementById('p-dob').value);
  fd.append('category', document.getElementById('p-cat').value);
  fd.append('club_id', document.getElementById('p-club').value);
  fd.append('position', document.getElementById('p-pos').value);
  fd.append('indigene_lga', document.getElementById('p-lga').value.trim() || 'Aliero');
  const customReg = document.getElementById('p-custom-reg').value.trim();
  if (customReg) fd.append('custom_reg_number', customReg);
  const photoFile = document.getElementById('p-photo').files[0];
  if (photoFile) fd.append('photo', photoFile);

      try {
    const res = await fetch('/api/admin/players', {
      method: 'POST',
          headers: { 'Authorization': 'Bearer ' + (authToken || localStorage.getItem('wq_token') || '') },

      body: fd
    });
    const rawText = await res.text();
    let data = {};
    try { data = JSON.parse(rawText); } catch (_) {}
    if (!res.ok) {
      msg.textContent = data.detail || rawText.slice(0, 180) || ('HTTP ' + res.status);
      msg.className = 'alert alert-err';
      return;
    }
    msg.textContent = 'Player registered: ' + (data.reg_number || 'Saved');
    msg.className = 'alert alert-ok';
  } catch (err) {
    msg.textContent = 'Error: ' + (err && err.message ? err.message : String(err));
    msg.className = 'alert alert-err';
  }
}


async function createMatch() {
  const msg = document.getElementById('match-msg');
  const fd = new FormData();
  fd.append('competition_id', document.getElementById('m-comp').value);
  fd.append('stage', document.getElementById('m-stage').value);
  fd.append('group_name', document.getElementById('m-group') ? document.getElementById('m-group').value.trim() : '');
  fd.append('home_club_id', document.getElementById('m-home').value);
  fd.append('away_club_id', document.getElementById('m-away').value);
  fd.append('match_date', document.getElementById('m-date').value);
  fd.append('kickoff_time', document.getElementById('m-time').value);
  fd.append('status', document.getElementById('m-status').value);
  fd.append('home_score', document.getElementById('m-hscore').value);
  fd.append('away_score', document.getElementById('m-ascore').value);
  fd.append('goalscorers', document.getElementById('m-scorers').value);
  fd.append('match_report', document.getElementById('m-report').value);

  try {
    const res = await fetch('/api/admin/matches', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + authToken },
      body: fd
    });
    const data = await res.json();
    if (!res.ok) {
      msg.innerHTML = `<div class="alert alert-err">${data.detail || 'Failed to save match'}</div>`;
      return;
    }
    msg.innerHTML = `<div class="alert alert-ok">Match #${data.id} saved (${data.status})!</div>`;
    loadAdminMatches();
    loadInitialData();
  } catch (e) {
    msg.innerHTML = '<div class="alert alert-err">Network error saving match.</div>';
  }
}

async function loadAdminMatches() {
  try {
    const res = await fetch('/api/public/matches');
    const box = document.getElementById('admin-matches-list');
    if (!res.ok) return;
    const matches = await res.json();
    if (!matches.length) {
      box.innerHTML = '<p class="muted">No fixtures recorded yet.</p>';
      return;
    }
    box.innerHTML = matches.map(m => `
      <div class="match-card">
        <strong>${m.competition_name} (${m.stage}${m.group_name ? " — " + m.group_name : ""}) &mdash; ${m.match_date}</strong>
        <div style="margin:0.35rem 0;">${m.home_club} vs ${m.away_club}</div>
        <div class="form-grid">
          <div>
            <label>Status</label>
            <select id="upd-st-${m.id}">
              <option value="SCHEDULED" ${m.status === 'SCHEDULED' ? 'selected' : ''}>SCHEDULED</option>
              <option value="LIVE" ${m.status === 'LIVE' ? 'selected' : ''}>LIVE</option>
              <option value="COMPLETED" ${m.status === 'COMPLETED' ? 'selected' : ''}>COMPLETED</option>
              <option value="POSTPONED" ${m.status === 'POSTPONED' ? 'selected' : ''}>POSTPONED</option>
              <option value="CANCELLED" ${m.status === 'CANCELLED' ? 'selected' : ''}>CANCELLED</option>
            </select>
          </div>
          <div><label>Home</label><input type="number" id="upd-hs-${m.id}" value="${m.home_score}" /></div>
          <div><label>Away</label><input type="number" id="upd-as-${m.id}" value="${m.away_score}" /></div>
          <div><label>Goalscorers</label><input type="text" id="upd-gs-${m.id}" value="${m.goalscorers || ''}" /></div>
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.5rem;"><button class="btn btn-sm btn-gold" onclick="updateMatchScore(${m.id})">Update Score</button><button class="btn btn-sm btn-danger" onclick="deleteWorldclassMatch(${m.id})">Delete Match</button></div>
      </div>
    `).join('');
  } catch (e) {}
}

async function updateMatchScore(matchId) {
  const fd = new FormData();
  fd.append('status', document.getElementById('upd-st-' + matchId).value);
  fd.append('home_score', document.getElementById('upd-hs-' + matchId).value);
  fd.append('away_score', document.getElementById('upd-as-' + matchId).value);
  fd.append('goalscorers', document.getElementById('upd-gs-' + matchId).value);

  const res = await fetch('/api/admin/matches/' + matchId, {
    method: 'PUT',
    headers: { 'Authorization': 'Bearer ' + authToken },
    body: fd
  });
  if (res.ok) {
    alert('Match score updated!');
    loadAdminMatches();
    loadInitialData();
  }
}


// Competition and fixture administration uses the same records as public pages.
function ensureWQMatchAdminControls() {
  const panel = document.getElementById('panel-manage-matches');
  if (!panel || document.getElementById('wq-competition-admin')) return;

  const stageControl = document.getElementById('m-stage');
  if (stageControl && !document.getElementById('m-group')) {
    const wrap = document.createElement('div');
    wrap.innerHTML = '<label for="m-group">Group (optional)</label><input id="m-group" type="text" maxlength="40" placeholder="e.g. Group A; leave blank for league/knockout">';
    stageControl.parentElement.parentElement.insertAdjacentElement('afterend', wrap);
  }

  const manager = document.createElement('section');
  manager.id = 'wq-competition-admin';
  manager.className = 'card';
  manager.style.marginBottom = '1rem';
  manager.innerHTML = `
    <h3>Competition Management</h3>
    <p class="muted">Manage competitions used by public fixtures, results and standings.</p>
    <div id="wq-comp-msg" aria-live="polite"></div>
    <div class="form-grid">
      <div><label>Competition name</label><input id="wq-comp-name" maxlength="120" placeholder="e.g. Aliero Champions League" required></div>
      <div><label>Season</label><input id="wq-comp-season" maxlength="40" value="2026"></div>
      <div><label>Format</label><select id="wq-comp-format"><option>League</option><option>Group</option><option>Knockout</option><option>Group + Knockout</option></select></div>
      <div><label>Category</label><select id="wq-comp-category"><option>Senior</option><option>U17</option><option>U15</option><option>Women</option><option>Mixed</option></select></div>
      <div><label>Status</label><select id="wq-comp-status"><option value="UPCOMING">Upcoming</option><option value="ONGOING">Ongoing</option><option value="COMPLETED">Completed</option></select></div>
      <div><label>Champion (optional)</label><input id="wq-comp-champion" maxlength="120" placeholder="Champion club"></div>
      <div style="grid-column:1/-1"><label>Description (optional)</label><textarea id="wq-comp-description" rows="2" placeholder="Short competition details"></textarea></div>
    </div>
    <input type="hidden" id="wq-comp-edit-id" value="">
    <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.75rem"><button class="btn btn-gold" type="button" onclick="saveWorldclassCompetition()">Save Competition</button><button class="btn btn-sm" type="button" onclick="resetWorldclassCompetitionForm()">Clear Form</button></div>
    <div id="wq-comp-list" style="margin-top:1rem"></div>`;
  const matchSelect = document.getElementById('m-comp');
  const insertionPoint = matchSelect ? (matchSelect.closest('form') || matchSelect.parentElement.parentElement) : null;
  if (insertionPoint && insertionPoint.parentElement) insertionPoint.parentElement.insertBefore(manager, insertionPoint);
  else panel.insertBefore(manager, panel.firstChild);
}

function resetWorldclassCompetitionForm() {
  ['wq-comp-edit-id','wq-comp-name','wq-comp-champion','wq-comp-description'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  const defaults = {'wq-comp-season':'2026','wq-comp-format':'League','wq-comp-category':'Senior','wq-comp-status':'UPCOMING'};
  Object.entries(defaults).forEach(([id,value]) => { const el=document.getElementById(id); if(el) el.value=value; });
  const msg=document.getElementById('wq-comp-msg'); if(msg) msg.textContent='';
}

async function loadAdminCompetitions() {
  ensureWQMatchAdminControls();
  const list=document.getElementById('wq-comp-list');
  if(!list || !authToken) return;
  try {
    const res=await fetch('/api/public/competitions');
    if(!res.ok) { list.textContent='Could not load competitions.'; return; }
    const comps=await res.json();
    list.innerHTML=comps.length ? comps.map(c=>`
      <div class="match-card" style="display:flex;justify-content:space-between;align-items:center;gap:.6rem;flex-wrap:wrap">
        <div><strong>${c.name}</strong><div class="muted">${c.season} • ${c.format_type} • ${c.status}</div></div>
        <div style="display:flex;gap:.4rem;flex-wrap:wrap">
          <button class="btn btn-sm" onclick="editWorldclassCompetition(${c.id})">Edit</button>
          <button class="btn btn-sm btn-danger" onclick="deleteWorldclassCompetition(${c.id})">Delete</button>
        </div>
      </div>`).join('') : '<p class="muted">No competitions have been created yet.</p>';
  } catch(e) { list.textContent='Network error loading competitions.'; }
}

async function saveWorldclassCompetition() {
  const msg=document.getElementById('wq-comp-msg');
  const name=document.getElementById('wq-comp-name').value.trim();
  if(!name) { msg.textContent='Enter a competition name.'; return; }
  const fd=new FormData();
  fd.append('name', name);
  fd.append('season', document.getElementById('wq-comp-season').value.trim());
  fd.append('format_type', document.getElementById('wq-comp-format').value);
  fd.append('category', document.getElementById('wq-comp-category').value);
  fd.append('status', document.getElementById('wq-comp-status').value);
  fd.append('champion', document.getElementById('wq-comp-champion').value.trim());
  fd.append('description', document.getElementById('wq-comp-description').value.trim());
  const editId=document.getElementById('wq-comp-edit-id').value;
  try {
    const res=await fetch(editId?'/api/admin/competitions/'+editId:'/api/admin/competitions',{
      method:editId?'PUT':'POST',
      headers:{'Authorization':'Bearer '+(authToken||localStorage.getItem('wq_token')||'')},
      body:fd
    });
    const data=await res.json();
    if(!res.ok) { msg.textContent=data.detail||'Could not save competition.'; return; }
    msg.textContent='Competition saved successfully.';
    resetWorldclassCompetitionForm();
    await loadCompetitions();
    await loadAdminCompetitions();
  } catch(e) { msg.textContent='Network error saving competition.'; }
}

async function editWorldclassCompetition(id) {
  if (!allCompetitions.length) await loadCompetitions();
  const c=allCompetitions.find(x=>String(x.id)===String(id));
  if(!c) return;
  document.getElementById('wq-comp-edit-id').value=c.id;
  document.getElementById('wq-comp-name').value=c.name||'';
  document.getElementById('wq-comp-season').value=c.season||'';
  document.getElementById('wq-comp-format').value=c.format_type||'League';
  document.getElementById('wq-comp-category').value=c.category||'Senior';
  document.getElementById('wq-comp-status').value=c.status||'UPCOMING';
  document.getElementById('wq-comp-champion').value=c.champion||'';
  document.getElementById('wq-comp-description').value=c.description||'';
  document.getElementById('wq-comp-name').focus();
}

async function deleteWorldclassCompetition(id) {
  if(!confirm('Delete this competition? It can only be deleted when it has no fixtures.')) return;
  const res=await fetch('/api/admin/competitions/'+id,{method:'DELETE',headers:{'Authorization':'Bearer '+(authToken||localStorage.getItem('wq_token')||'')}});
  const data=await res.json();
  const msg=document.getElementById('wq-comp-msg');
  if(!res.ok) { msg.textContent=data.detail||'Could not delete competition.'; return; }
  msg.textContent='Competition deleted.';
  await loadCompetitions(); await loadAdminCompetitions();
}

async function deleteWorldclassMatch(id) {
  if(!confirm('Delete this fixture/result permanently?')) return;
  const res=await fetch('/api/admin/matches/'+id,{method:'DELETE',headers:{'Authorization':'Bearer '+(authToken||localStorage.getItem('wq_token')||'')}});
  const data=await res.json();
  if(!res.ok) { alert(data.detail||'Could not delete match.'); return; }
  await loadAdminMatches(); await loadInitialData();
}


async function publishNews() {
  const msg = document.getElementById('news-msg');
  const fd = new FormData();
  fd.append('title', document.getElementById('n-title').value.trim());
  fd.append('category', document.getElementById('n-cat').value);
  fd.append('summary', document.getElementById('n-summary').value.trim());

  const res = await fetch('/api/admin/news', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + authToken },
    body: fd
  });
  const data = await res.json();
  if (!res.ok) {
    msg.innerHTML = `<div class="alert alert-err">${data.detail || 'Error publishing news'}</div>`;
    return;
  }
  msg.innerHTML = `<div class="alert alert-ok">Published: ${data.title}</div>`;
  document.getElementById('n-title').value = '';
  document.getElementById('n-summary').value = '';
  loadNews();
}

async function addArchive() {
  const msg = document.getElementById('arch-msg');
  const fd = new FormData();
  fd.append('title', document.getElementById('a-title').value.trim());
  fd.append('year_or_era', document.getElementById('a-year').value.trim());
  fd.append('verification_status', document.getElementById('a-verified').value);
  fd.append('details', document.getElementById('a-details').value.trim());

  const res = await fetch('/api/admin/archives', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + authToken },
    body: fd
  });
  const data = await res.json();
  if (!res.ok) {
    msg.innerHTML = `<div class="alert alert-err">${data.detail || 'Error saving archive'}</div>`;
    return;
  }
  msg.innerHTML = `<div class="alert alert-ok">Saved Archive: ${data.title}</div>`;
  document.getElementById('a-title').value = '';
  document.getElementById('a-details').value = '';
  loadArchives();
}

function downloadJsonBackup() {
  window.open('/api/admin/backup/json?token=' + encodeURIComponent(authToken), '_blank');
}

async function changeMyPassword() {
  const msg = document.getElementById('pw-msg');
  const fd = new FormData();
  fd.append('current_password', document.getElementById('pw-old').value);
  fd.append('new_password', document.getElementById('pw-new').value);

  const res = await fetch('/api/admin/change-password', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + authToken },
    body: fd
  });
  const data = await res.json();
  if (!res.ok) {
    msg.innerHTML = `<div class="alert alert-err">${data.detail || 'Password update failed'}</div>`;
    return;
  }
  msg.innerHTML = `<div class="alert alert-ok">${data.message}</div>`;
  document.getElementById('pw-old').value = '';
  document.getElementById('pw-new').value = '';
  loadAuditLogs();
}

async function createStaffUser() {
  const msg = document.getElementById('staff-msg');
  const fd = new FormData();
  fd.append('username', document.getElementById('u-user').value.trim());
  fd.append('full_name', document.getElementById('u-name').value.trim());
  fd.append('password', document.getElementById('u-pass').value);
  fd.append('role', document.getElementById('u-role').value);

  const res = await fetch('/api/admin/users', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + authToken },
    body: fd
  });
  const data = await res.json();
  if (!res.ok) {
    msg.innerHTML = `<div class="alert alert-err">${data.detail || 'Could not create administrator'}</div>`;
    return;
  }
  msg.innerHTML = `<div class="alert alert-ok">Created ${data.username} (${data.role})!</div>`;
  document.getElementById('u-user').value = '';
  document.getElementById('u-name').value = '';
  document.getElementById('u-pass').value = '';
  loadAuditLogs();
}

async function loadAuditLogs() {
  try {
    const res = await fetch('/api/admin/audit-logs', {
      headers: { 'Authorization': 'Bearer ' + authToken }
    });
    const tbody = document.getElementById('audit-logs-body');
    if (!res.ok) return;
    const logs = await res.json();
    if (!logs.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="muted">No activity logs yet.</td></tr>';
      return;
    }
    tbody.innerHTML = logs.map(l => `
      <tr>
        <td>${l.timestamp}</td>
        <td><strong>${l.actor}</strong></td>
        <td>${l.action}</td>
        <td>${l.target}</td>
        <td>${l.details}</td>
      </tr>
    `).join('');
  } catch (e) {}
}

window.addEventListener('DOMContentLoaded', () => {
  loadInitialData();
  loadPublicPlayers();
  const params = new URLSearchParams(window.location.search);
  const verifyCode = params.get('verify');
  if (verifyCode) {
    document.getElementById('verify-input').value = verifyCode;
    showTab('verify');
    verifyPlayer(verifyCode);
  }
});
document.addEventListener("DOMContentLoaded", function () {
  var bar = document.createElement("div");
  bar.className = "wq-bottom-nav";

  var leftTabs = [
    { id: "news", label: "News", ico: "ico-news" },
    { id: "players", label: "Players", ico: "ico-players" }
  ];
  var rightTabs = [
    { id: "clubs", label: "Clubs", ico: "ico-clubs" },
    { id: "fixtures", label: "Fixtures/Table", ico: "ico-fixtures" }
  ];

  function makeBtn(t) {
    var b = document.createElement("button");
    b.className = "wq-bnav-btn";
    b.setAttribute("data-bnav", t.id);
    var sp = document.createElement("span");
    sp.className = "wq-bnav-ico " + t.ico;
    var tx = document.createElement("span");
    tx.textContent = t.label;
    b.appendChild(sp);
    b.appendChild(tx);
    b.onclick = function () {
      if (typeof showTab === "function") showTab(t.id);
      document.querySelectorAll(".wq-bnav-btn").forEach(function (x) {
        x.classList.toggle("active", x.getAttribute("data-bnav") === t.id);
      });
    };
    return b;
  }

  leftTabs.forEach(function (t) { bar.appendChild(makeBtn(t)); });

  var centerBtn = document.createElement("button");
  centerBtn.className = "wq-bnav-center";
  centerBtn.setAttribute("aria-label", "Home");
  var logoImg = document.createElement("img");
  logoImg.src = "/static/wq_logo.png";
  logoImg.alt = "WorldclassQwallo";
  centerBtn.appendChild(logoImg);
  centerBtn.onclick = function () {
    if (typeof showTab === "function") showTab("home");
    document.querySelectorAll(".wq-bnav-btn").forEach(function (x) { x.classList.remove("active"); });
  };
  bar.appendChild(centerBtn);

  rightTabs.forEach(function (t) { bar.appendChild(makeBtn(t)); });
  document.body.appendChild(bar);
});
document.addEventListener("DOMContentLoaded", function () {
  var subnav = document.querySelector(".admin-subnav");
  var dash = document.getElementById("admin-dashboard");
  if (!subnav || !dash) return;

  var setBtn = document.createElement("button");
  setBtn.className = "btn btn-sm btn-gold";
  setBtn.textContent = "Settings (Edit Clubs & Players)";
  setBtn.onclick = function () {
    document.querySelectorAll(".admin-panel").forEach(function (p) { p.style.display = "none"; });
    panel.style.display = "block";
    loadSettingsData();
  };
  subnav.appendChild(setBtn);

  var panel = document.createElement("div");
  panel.id = "panel-settings-edit";
  panel.className = "card admin-panel";
  panel.style.display = "none";

  var heading = document.createElement("h3");
  heading.textContent = "Settings — Edit Clubs & Players";
  panel.appendChild(heading);

  var statusBox = document.createElement("div");
  panel.appendChild(statusBox);

  var editArea = document.createElement("div");
  editArea.style.marginBottom = "1rem";
  panel.appendChild(editArea);

  var clubsList = document.createElement("div");
  clubsList.style.marginBottom = "1.25rem";
  panel.appendChild(clubsList);

  var playersList = document.createElement("div");
  panel.appendChild(playersList);

  dash.appendChild(panel);

  function showStatus(text, ok) {
    statusBox.textContent = text;
    statusBox.className = ok ? "alert alert-ok" : "alert alert-err";
  }

  function makeField(labelTxt, inputEl) {
    var wrap = document.createElement("div");
    wrap.style.marginBottom = "0.6rem";
    var lbl = document.createElement("label");
    lbl.textContent = labelTxt;
    wrap.appendChild(lbl);
    wrap.appendChild(inputEl);
    return wrap;
  }

  async function loadSettingsData() {
    var tok = localStorage.getItem("afa_token") || "";
    var headers = { "Authorization": "Bearer " + tok };
    var [cRes, pRes] = await Promise.all([
      fetch("/api/public/clubs"),
      fetch("/api/admin/players", { headers: headers })
    ]);
    var clubs = cRes.ok ? await cRes.json() : [];
    var players = pRes.ok ? await pRes.json() : [];

    clubsList.replaceChildren();
    var ch = document.createElement("h4");
    ch.textContent = "Registered Clubs (Tap Edit to Upload Logo or Update Info)";
    clubsList.appendChild(ch);

    clubs.forEach(function (c) {
      var row = document.createElement("div");
      row.className = "match-card";
      var label = document.createElement("strong");
      label.textContent = c.code + " — " + c.name + " (" + c.scope + ") ";
      row.appendChild(label);

      var btn = document.createElement("button");
      btn.className = "btn btn-sm btn-gold";
      btn.textContent = "Edit Club / Upload Logo";
      btn.onclick = function () {
        editArea.replaceChildren();
        var box = document.createElement("div");
        box.className = "card";
        box.style.border = "2px solid var(--gold)";

        var t = document.createElement("h4");
        t.textContent = "Editing Club: " + c.name;
        box.appendChild(t);

        var nameIn = document.createElement("input"); nameIn.value = c.name;
        var codeIn = document.createElement("input"); codeIn.value = c.code;
        var scopeIn = document.createElement("input"); scopeIn.value = c.scope;
        var yearIn = document.createElement("input"); yearIn.value = c.founded_year || "Unverified";
        var histIn = document.createElement("textarea"); histIn.rows = 2; histIn.value = c.history || "";
        var achIn = document.createElement("textarea"); achIn.rows = 2; achIn.value = c.achievements || "";
        var fileIn = document.createElement("input"); fileIn.type = "file"; fileIn.accept = "image/*";

        box.appendChild(makeField("Club Name", nameIn));
        box.appendChild(makeField("Club Code (2-5 Letters)", codeIn));
        box.appendChild(makeField("Category Scope (Senior / U17 / Both)", scopeIn));
        box.appendChild(makeField("Year Founded", yearIn));
        box.appendChild(makeField("Club History", histIn));
        box.appendChild(makeField("Achievements", achIn));
        box.appendChild(makeField("Upload / Replace Official Club Logo", fileIn));

        var saveBtn = document.createElement("button");
        saveBtn.className = "btn btn-green";
        saveBtn.textContent = "Save Club Changes";
        saveBtn.onclick = async function () {
          var fd = new FormData();
          fd.append("name", nameIn.value);
          fd.append("code", codeIn.value);
          fd.append("category_scope", scopeIn.value);
          fd.append("founded_year", yearIn.value);
          fd.append("history", histIn.value);
          fd.append("achievements", achIn.value);
          if (fileIn.files && fileIn.files[0]) fd.append("logo", fileIn.files[0]);

          var res = await fetch("/api/admin/clubs/" + c.id, { method: "PUT", headers: headers, body: fd });
          if (res.ok) {
            showStatus("Club updated successfully!", true);
            editArea.replaceChildren();
            loadSettingsData();
          } else {
            var err = await res.json().catch(function () { return {}; });
            showStatus(err.detail || "Failed to update club.", false);
          }
        };
        box.appendChild(saveBtn);
        editArea.appendChild(box);
        box.scrollIntoView({ behavior: "smooth" });
      };
      row.appendChild(btn);
      clubsList.appendChild(row);
    });

    playersList.replaceChildren();
    var ph = document.createElement("h4");
    ph.textContent = "Registered Players (Tap Edit to Update Info or Passport)";
    playersList.appendChild(ph);

    players.forEach(function (p) {
      var row = document.createElement("div");
      row.className = "match-card";
      var label = document.createElement("strong");
      label.textContent = p.reg_number + " — " + p.full_name + " (" + p.club_name + " | " + p.status + ") ";
      row.appendChild(label);

      var btn = document.createElement("button");
      btn.className = "btn btn-sm";
      btn.textContent = "Edit Player / Passport";
      btn.onclick = function () {
        editArea.replaceChildren();
        var box = document.createElement("div");
        box.className = "card";
        box.style.border = "2px solid var(--gold)";

        var t = document.createElement("h4");
        t.textContent = "Editing Player: " + p.full_name + " (" + p.reg_number + ")";
        box.appendChild(t);

        var nameIn = document.createElement("input"); nameIn.value = p.full_name;
        var clubSel = document.createElement("select");
        clubs.forEach(function (cl) {
          var opt = document.createElement("option");
          opt.value = cl.id;
          opt.textContent = cl.name;
          if (cl.id === p.club_id) opt.selected = true;
          clubSel.appendChild(opt);
        });
        var posIn = document.createElement("input"); posIn.value = p.position;
        var catIn = document.createElement("input"); catIn.value = p.category;
        var lgaIn = document.createElement("input"); lgaIn.value = p.indigene_lga || "Aliero";
        var statIn = document.createElement("input"); statIn.value = p.status || "ACTIVE";
        var photoIn = document.createElement("input"); photoIn.type = "file"; photoIn.accept = "image/*";

        box.appendChild(makeField("Full Name", nameIn));
        box.appendChild(makeField("Club", clubSel));
        box.appendChild(makeField("Position (Goalkeeper / Defender / Midfielder / Forward)", posIn));
        box.appendChild(makeField("Category (Senior / U17)", catIn));
        box.appendChild(makeField("Indigene LGA", lgaIn));
        box.appendChild(makeField("Status (ACTIVE / SUSPENDED)", statIn));
        box.appendChild(makeField("Upload / Replace Passport Photo", photoIn));

        var saveBtn = document.createElement("button");
        saveBtn.className = "btn btn-green";
        saveBtn.textContent = "Save Player Changes";
        saveBtn.onclick = async function () {
          var fd = new FormData();
          fd.append("full_name", nameIn.value);
          fd.append("club_id", clubSel.value);
          fd.append("position", posIn.value);
          fd.append("category", catIn.value);
          fd.append("indigene_lga", lgaIn.value);
          fd.append("status", statIn.value);
          if (photoIn.files && photoIn.files[0]) fd.append("photo", photoIn.files[0]);

          var res = await fetch("/api/admin/players/" + p.id, { method: "PUT", headers: headers, body: fd });
          if (res.ok) {
            showStatus("Player updated successfully!", true);
            editArea.replaceChildren();
            loadSettingsData();
          } else {
            var err = await res.json().catch(function () { return {}; });
            showStatus(err.detail || "Failed to update player.", false);
          }
        };
        box.appendChild(saveBtn);
        editArea.appendChild(box);
        box.scrollIntoView({ behavior: "smooth" });
      };
      row.appendChild(btn);
      playersList.appendChild(row);
    });
  }
});
document.addEventListener("DOMContentLoaded", function () {
  var subnav = document.querySelector(".admin-subnav");
  var dash = document.getElementById("admin-dashboard");
  if (!subnav || !dash) return;

  var setBtn = document.createElement("button");
  setBtn.className = "btn btn-sm btn-gold";
  setBtn.textContent = "Settings (Edit Clubs & Players)";
  setBtn.onclick = function () {
    document.querySelectorAll(".admin-panel").forEach(function (p) { p.style.display = "none"; });
    panel.style.display = "block";
    loadSettingsData();
  };
  subnav.appendChild(setBtn);

  var panel = document.createElement("div");
  panel.id = "panel-settings-edit";
  panel.className = "card admin-panel";
  panel.style.display = "none";

  var heading = document.createElement("h3");
  heading.textContent = "Settings — Edit Clubs & Players";
  panel.appendChild(heading);

  var statusBox = document.createElement("div");
  panel.appendChild(statusBox);

  var editArea = document.createElement("div");
  editArea.style.marginBottom = "1rem";
  panel.appendChild(editArea);

  var clubsList = document.createElement("div");
  clubsList.style.marginBottom = "1.25rem";
  panel.appendChild(clubsList);

  var playersList = document.createElement("div");
  panel.appendChild(playersList);

  dash.appendChild(panel);

    function getAuthHeaders() {
    var tok = (typeof authToken !== 'undefined' && authToken) || localStorage.getItem('wq_token') || '';
    return tok ? { 'Authorization': 'Bearer ' + tok } : {};
  }

  function showStatus(text, ok) {
    statusBox.textContent = text;
    statusBox.className = ok ? "alert alert-ok" : "alert alert-err";
  }

  function makeField(labelTxt, inputEl) {
    var wrap = document.createElement("div");
    wrap.style.marginBottom = "0.6rem";
    var lbl = document.createElement("label");
    lbl.textContent = labelTxt;
    wrap.appendChild(lbl);
    wrap.appendChild(inputEl);
    return wrap;
  }

  async function loadSettingsData() {
    var headers = getAuthHeaders();
    var [cRes, pRes] = await Promise.all([
      fetch("/api/public/clubs"),
      fetch("/api/admin/players", { headers: headers })
    ]);
    var clubs = cRes.ok ? await cRes.json() : [];
    var players = pRes.ok ? await pRes.json() : [];

    clubsList.replaceChildren();
    var ch = document.createElement("h4");
    ch.textContent = "Registered Clubs (Tap Edit to Upload Logo or Update Info)";
    clubsList.appendChild(ch);

    clubs.forEach(function (c) {
      var row = document.createElement("div");
      row.className = "match-card";
      var label = document.createElement("strong");
      label.textContent = c.code + " — " + c.name + " (" + c.scope + ") ";
      row.appendChild(label);

      var btn = document.createElement("button");
      btn.className = "btn btn-sm btn-gold";
      btn.textContent = "Edit Club / Upload Logo";
      btn.onclick = function () {
        editArea.replaceChildren();
        var box = document.createElement("div");
        box.className = "card";
        box.style.border = "2px solid var(--gold)";

        var t = document.createElement("h4");
        t.textContent = "Editing Club: " + c.name;
        box.appendChild(t);

        var nameIn = document.createElement("input"); nameIn.value = c.name;
        var codeIn = document.createElement("input"); codeIn.value = c.code;
        var scopeIn = document.createElement("input"); scopeIn.value = c.scope;
        var yearIn = document.createElement("input"); yearIn.value = c.founded_year || "Unverified";
        var histIn = document.createElement("textarea"); histIn.rows = 2; histIn.value = c.history || "";
        var achIn = document.createElement("textarea"); achIn.rows = 2; achIn.value = c.achievements || "";
        var fileIn = document.createElement("input"); fileIn.type = "file"; fileIn.accept = "image/*";

        box.appendChild(makeField("Club Name", nameIn));
        box.appendChild(makeField("Club Code (2-5 Letters)", codeIn));
        box.appendChild(makeField("Category Scope (Senior / U17 / Both)", scopeIn));
        box.appendChild(makeField("Year Founded", yearIn));
        box.appendChild(makeField("Club History", histIn));
        box.appendChild(makeField("Achievements", achIn));
        box.appendChild(makeField("Upload / Replace Official Club Logo", fileIn));

        var saveBtn = document.createElement("button");
        saveBtn.className = "btn btn-green";
        saveBtn.textContent = "Save Club Changes";
        saveBtn.onclick = async function () {
          var fd = new FormData();
          fd.append("name", nameIn.value);
          fd.append("code", codeIn.value);
          fd.append("category_scope", scopeIn.value);
          fd.append("founded_year", yearIn.value);
          fd.append("history", histIn.value);
          fd.append("achievements", achIn.value);
          if (fileIn.files && fileIn.files[0]) fd.append("logo", fileIn.files[0]);

          var res = await fetch("/api/admin/clubs/" + c.id, { method: "PUT", headers: getAuthHeaders(), body: fd });
          if (res.ok) {
            showStatus("Club updated successfully!", true);
            editArea.replaceChildren();
            loadSettingsData();
          } else {
            var err = await res.json().catch(function () { return {}; });
            showStatus(err.detail || "Failed to update club.", false);
          }
        };
        box.appendChild(saveBtn);
        editArea.appendChild(box);
        box.scrollIntoView({ behavior: "smooth" });
      };
      row.appendChild(btn);
      clubsList.appendChild(row);
    });

    playersList.replaceChildren();
    var ph = document.createElement("h4");
    ph.textContent = "Registered Players (Tap Edit to Update Info or Passport)";
    playersList.appendChild(ph);

    players.forEach(function (p) {
      var row = document.createElement("div");
      row.className = "match-card";
      var label = document.createElement("strong");
      label.textContent = p.reg_number + " — " + p.full_name + " (" + p.club_name + " | " + p.status + ") ";
      row.appendChild(label);

      var btn = document.createElement("button");
      btn.className = "btn btn-sm";
      btn.textContent = "Edit Player / Passport";
      btn.onclick = function () {
        editArea.replaceChildren();
        var box = document.createElement("div");
        box.className = "card";
        box.style.border = "2px solid var(--gold)";

        var t = document.createElement("h4");
        t.textContent = "Editing Player: " + p.full_name + " (" + p.reg_number + ")";
        box.appendChild(t);

        var nameIn = document.createElement("input"); nameIn.value = p.full_name;
        var clubSel = document.createElement("select");
        clubs.forEach(function (cl) {
          var opt = document.createElement("option");
          opt.value = cl.id;
          opt.textContent = cl.name;
          if (cl.id === p.club_id) opt.selected = true;
          clubSel.appendChild(opt);
        });
        var posIn = document.createElement("input"); posIn.value = p.position;
        var catIn = document.createElement("input"); catIn.value = p.category;
        var lgaIn = document.createElement("input"); lgaIn.value = p.indigene_lga || "Aliero";
        var statIn = document.createElement("input"); statIn.value = p.status || "ACTIVE";
        var photoIn = document.createElement("input"); photoIn.type = "file"; photoIn.accept = "image/*";

        box.appendChild(makeField("Full Name", nameIn));
        box.appendChild(makeField("Club", clubSel));
        box.appendChild(makeField("Position (Goalkeeper / Defender / Midfielder / Forward)", posIn));
        box.appendChild(makeField("Category (Senior / U17)", catIn));
        box.appendChild(makeField("Indigene LGA", lgaIn));
        box.appendChild(makeField("Status (ACTIVE / SUSPENDED)", statIn));
        box.appendChild(makeField("Upload / Replace Passport Photo", photoIn));

        var saveBtn = document.createElement("button");
        saveBtn.className = "btn btn-green";
        saveBtn.textContent = "Save Player Changes";
        saveBtn.onclick = async function () {
          var fd = new FormData();
          fd.append("full_name", nameIn.value);
          fd.append("club_id", clubSel.value);
          fd.append("position", posIn.value);
          fd.append("category", catIn.value);
          fd.append("indigene_lga", lgaIn.value);
          fd.append("status", statIn.value);
          if (photoIn.files && photoIn.files[0]) fd.append("photo", photoIn.files[0]);

          var res = await fetch("/api/admin/players/" + p.id, { method: "PUT", headers: getAuthHeaders(), body: fd });
          if (res.ok) {
            showStatus("Player updated successfully!", true);
            editArea.replaceChildren();
            loadSettingsData();
          } else {
            var err = await res.json().catch(function () { return {}; });
            showStatus(err.detail || "Failed to update player.", false);
          }
        };
        box.appendChild(saveBtn);
        editArea.appendChild(box);
        box.scrollIntoView({ behavior: "smooth" });
      };
      row.appendChild(btn);
      playersList.appendChild(row);
    });
  }
});
document.addEventListener('click', function (e) {
  var btn = e.target.closest('#menu-btn, #menuBtn, .menu-btn, .hamburger, [data-menu-toggle], [aria-label*="menu" i]');
  if (!btn) return;
  var nav = document.querySelector('#nav-menu, #mobile-menu, #drawer, .nav-menu, .mobile-menu, .drawer, header nav');
  if (!nav) return;
  nav.classList.toggle('open');
  nav.classList.toggle('active');
  if (nav.style.display === 'block' || nav.style.display === 'flex') {
    nav.style.display = 'none';
  } else if (getComputedStyle(nav).display === 'none') {
    nav.style.display = 'block';
  }
});
document.addEventListener("DOMContentLoaded", function () {
  if (document.getElementById("wq-extra-features-ready")) return;
  var marker = document.createElement("span");
  marker.id = "wq-extra-features-ready";
  marker.style.display = "none";
  document.body.appendChild(marker);

  var tok = function () {
    return (typeof authToken !== "undefined" && authToken) || localStorage.getItem("wq_token") || "";
  };

  var bnav = document.querySelector(".wq-bottom-nav");
  if (bnav && !document.getElementById("wq-livescores-btn")) {
    var newsBtn = Array.from(bnav.querySelectorAll(".wq-bnav-btn")).find(function (b) {
      return /news/i.test(b.textContent || "");
    });
    if (newsBtn) {
      var liveBtn = document.createElement("button");
      liveBtn.id = "wq-livescores-btn";
      liveBtn.type = "button";
      liveBtn.className = "wq-bnav-btn";
      var ico = document.createElement("span");
      ico.className = "wq-bnav-ico ico-fixtures";
      var lbl = document.createElement("span");
      lbl.textContent = "Livescores/Fixtures";
      lbl.style.fontSize = "0.58rem";
      lbl.style.lineHeight = "1.05";
      lbl.style.textAlign = "center";
      liveBtn.appendChild(ico);
      liveBtn.appendChild(lbl);
      liveBtn.onclick = function () {
        var fixTarget = Array.from(bnav.querySelectorAll(".wq-bnav-btn")).find(function (b) {
          return b !== liveBtn && /fixtures|table/i.test(b.textContent || "");
        });
        if (fixTarget) fixTarget.click();
      };
      newsBtn.insertAdjacentElement("afterend", liveBtn);
    }
  }

    if (!document.getElementById("wq-menu-register")) {
    var allMenuEls = Array.from(document.querySelectorAll("header button, header a, nav button, nav a"));
    var adminItem = allMenuEls.find(function (el) {
      return (el.textContent || "").trim().toLowerCase() === "admin";
    });
    if (adminItem && adminItem.parentNode) {
      var regBtn = document.createElement(adminItem.tagName.toLowerCase());
      regBtn.id = "wq-menu-register";
      if (regBtn.tagName === "BUTTON") regBtn.type = "button";
      regBtn.className = adminItem.className;
      regBtn.textContent = "Register";
    
              regBtn.onclick = function (e) {
        e.preventDefault();
        document.querySelectorAll(".tab-content, section.active").forEach(function (sec) {
          if (sec.id !== "wq-register-page") sec.classList.remove("active");
        });
        document.querySelectorAll("#nav-menu, #mobile-menu, #drawer, .nav-menu, .mobile-menu, .drawer, header nav").forEach(function (nav) {
          nav.classList.remove("open", "active");
        });
        var regPage = document.getElementById("wq-register-page");
        if (regPage) {
          regPage.style.display = "block";
          regPage.scrollIntoView({ behavior: "smooth" });
        }
      };

      adminItem.parentNode.insertBefore(regBtn, adminItem);
    }

  }
  async function openPrintIdModal() {
    var old = document.getElementById("wq-id-modal");
    if (old) old.remove();
    var modal = document.createElement("div");
    modal.id = "wq-id-modal";
    modal.style.cssText = "position:fixed;inset:0;background:rgba(7,21,43,.78);z-index:2000;display:flex;align-items:center;justify-content:center;padding:14px;";
    var box = document.createElement("div");
    box.className = "card";
    box.style.cssText = "width:100%;max-width:440px;max-height:82vh;overflow:auto;background:#fff;padding:16px;";
    var hdr = document.createElement("div");
    hdr.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;";
    var h = document.createElement("h3");
    h.style.margin = "0";
    h.textContent = "Print Player ID Cards (QR)";
    var closeBtn = document.createElement("button");
    closeBtn.className = "btn btn-sm";
    closeBtn.textContent = "Close";
    closeBtn.onclick = function () { modal.remove(); };
    hdr.appendChild(h);
    hdr.appendChild(closeBtn);
    box.appendChild(hdr);

    var list = document.createElement("div");
    list.textContent = "Loading registered players...";
    box.appendChild(list);
    modal.appendChild(box);
    document.body.appendChild(modal);

    var res = await fetch("/api/admin/players", { headers: tok() ? { "Authorization": "Bearer " + tok() } : {} });
    var players = res.ok ? await res.json() : [];
    list.replaceChildren();
    if (!players.length) {
      list.textContent = "Sign in as Admin first to view and print registered player ID cards.";
      return;
    }
    players.forEach(function (p) {
      var row = document.createElement("div");
      row.className = "match-card";
      row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;";
      var info = document.createElement("div");
      info.textContent = p.reg_number + " — " + p.full_name + " (" + (p.club_name || "") + ")";
      var a = document.createElement("a");
      a.href = "/print-id-card/" + encodeURIComponent(p.reg_number);
      a.target = "_blank";
      a.className = "btn btn-sm btn-gold";
      a.textContent = "Print ID + QR";
      row.appendChild(info);
      row.appendChild(a);
      list.appendChild(row);
    });
  }

  var statsCard = document.createElement("div");
  statsCard.id = "wq-auto-stats-card";
  statsCard.className = "card";
  statsCard.style.margin = "14px auto";
  statsCard.style.maxWidth = "960px";
  var mainWrap = document.querySelector("main") || document.querySelector(".container") || document.body;
  var footerEl = document.querySelector(".wq-footer");
  if (footerEl && footerEl.parentNode) {
    footerEl.parentNode.insertBefore(statsCard, footerEl);
  } else {
    mainWrap.appendChild(statsCard);
  }

  async function refreshLeaderboards() {
    var r = await fetch("/api/public/stats/leaders");
    if (!r.ok) return;
    var data = await r.json();
    statsCard.replaceChildren();
    var title = document.createElement("h3");
    title.textContent = "Player Stats";
    statsCard.appendChild(title);

    [
      ["Top Scorers", data.top_scorers || [], "goals", "Goals"],
      ["Top Assists", data.top_assists || [], "assists", "Assists"]
    ].forEach(function (cfg) {
      var sub = document.createElement("h4");
      sub.style.marginTop = "10px";
      sub.textContent = cfg[0];
      statsCard.appendChild(sub);
      if (!cfg[1].length) {
        var empty = document.createElement("p");
        empty.style.fontSize = "0.85rem";
        empty.textContent = "No recorded " + cfg[2] + " yet.";
        statsCard.appendChild(empty);
        return;
      }
      cfg[1].forEach(function (item, idx) {
        var row = document.createElement("div");
        row.className = "match-card";
        row.style.cssText = "display:flex;justify-content:space-between;padding:6px 10px;margin-bottom:4px;";
        var left = document.createElement("span");
        left.textContent = (idx + 1) + ". " + item.full_name + " (" + item.club_name + ")";
        var right = document.createElement("strong");
        right.textContent = item[cfg[2]] + " " + cfg[3];
        row.appendChild(left);
        row.appendChild(right);
        statsCard.appendChild(row);
      });
    });
  }

  refreshLeaderboards();
  setInterval(refreshLeaderboards, 30000);

  var adminDash = document.getElementById("admin-dashboard");
  if (adminDash && !document.getElementById("wq-stat-logger")) {
    var logger = document.createElement("div");
    logger.id = "wq-stat-logger";
    logger.className = "card";
    logger.style.marginTop = "12px";
    var lh = document.createElement("h4");
    lh.textContent = "Record Match Goals & Assists (Updates Leaderboards)";
    logger.appendChild(lh);
    var pSel = document.createElement("select");
    var gIn = document.createElement("input"); gIn.type = "number"; gIn.min = "0"; gIn.value = "1"; gIn.placeholder = "Goals";
    var aIn = document.createElement("input"); aIn.type = "number"; aIn.min = "0"; aIn.value = "0"; aIn.placeholder = "Assists";
    var mIn = document.createElement("input"); mIn.placeholder = "Match label (e.g. Week 1)";
    var sBtn = document.createElement("button"); sBtn.type = "button"; sBtn.className = "btn btn-sm btn-gold"; sBtn.textContent = "Save Goal / Assist";
    var sMsg = document.createElement("div");
    sBtn.onclick = async function () {
      var fd = new FormData();
      fd.append("player_id", pSel.value);
      fd.append("goals", gIn.value);
      fd.append("assists", aIn.value);
      fd.append("match_label", mIn.value);
      var res = await fetch("/api/admin/stats", {
        method: "POST",
        headers: tok() ? { "Authorization": "Bearer " + tok() } : {},
        body: fd
      });
      sMsg.textContent = res.ok ? "Stats saved and leaderboards updated!" : "Sign in as Admin and enter at least 1 goal or assist.";
      if (res.ok) refreshLeaderboards();
    };
    [pSel, gIn, aIn, mIn, sBtn, sMsg].forEach(function (el) {
      el.style.margin = "4px 0";
      logger.appendChild(el);
    });
    adminDash.appendChild(logger);
    fetch("/api/admin/players", { headers: tok() ? { "Authorization": "Bearer " + tok() } : {} })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (players) {
        players.forEach(function (p) {
          var o = document.createElement("option");
          o.value = p.id;
          o.textContent = p.reg_number + " — " + p.full_name;
          pSel.appendChild(o);
        });
      });
  }
});
document.addEventListener("DOMContentLoaded", function () {
  var ns = "http://" + "www.w3.org/2000/svg";
  var defs = [
    [".wq-fb", "#1877F2", "M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.45 2.89h-2.33v6.99A10 10 0 0 0 22 12z"],
    [".wq-ig", "#E4405F", "M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2zm-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6zm9.65 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
    [".wq-yt", "#FF0000", "M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"],
    [".wq-x",  "#0F172A", "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"],
    [".wq-tt", "#0F172A", "M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.28 0 .54.04.79.1V9.01a6.34 6.34 0 1 0 5.55 6.33V8.69a8.18 8.18 0 0 0 4.78 1.52V6.75a4.85 4.85 0 0 1-1.01-.06z"],
    [".wq-th", "#0F172A", "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm3.95 10.95c-.38 2.23-1.93 3.55-4.15 3.55-2.55 0-4.3-1.78-4.3-4.5s1.75-4.5 4.35-4.5c2.12 0 3.62 1.15 4.02 2.97l-1.56.37c-.24-1.15-1.12-1.84-2.46-1.84-1.64 0-2.72 1.14-2.72 3s1.08 3 2.68 3c1.38 0 2.32-.78 2.54-2.08H12v-1.42h4.05c-.02.48-.04.96-.1 1.45z"]
  ];
  var st = document.createElement("style");
  st.textContent = ".wq-soc::before{display:none !important;content:none !important;}";
  document.head.appendChild(st);
  defs.forEach(function (d) {
    document.querySelectorAll(d[0]).forEach(function (el) {
      el.replaceChildren();
      var svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("width", "22");
      svg.setAttribute("height", "22");
      svg.setAttribute("fill", d[1]);
      var path = document.createElementNS(ns, "path");
      path.setAttribute("d", d[2]);
      svg.appendChild(path);
      el.appendChild(svg);
    });
  });
});
document.addEventListener("DOMContentLoaded", function () {
  if (document.getElementById("wq-quick-settings-btn")) return;

  function getTok() {
    return (typeof authToken !== "undefined" && authToken) || localStorage.getItem("wq_token") || "";
  }
  function authHdr() {
    var t = getTok();
    return t ? { "Authorization": "Bearer " + t } : {};
  }

  var launchBtn = document.createElement("button");
  launchBtn.id = "wq-quick-settings-btn";
  launchBtn.type = "button";
  launchBtn.textContent = "Settings: Edit Player / Club";
  launchBtn.style.cssText = "position:fixed;right:12px;bottom:78px;z-index:1500;background:#E5A93C;color:#07152B;border:2px solid #07152B;border-radius:999px;padding:9px 14px;font-weight:800;font-size:12px;box-shadow:0 4px 14px rgba(0,0,0,.3);cursor:pointer;";
  document.body.appendChild(launchBtn);

  var modal = document.createElement("div");
  modal.id = "wq-quick-settings-modal";
  modal.style.cssText = "display:none;position:fixed;inset:0;z-index:2200;background:rgba(7,21,43,.8);padding:14px;overflow:auto;";
  var card = document.createElement("div");
  card.className = "card";
  card.style.cssText = "max-width:480px;margin:20px auto;background:#fff;padding:16px;border-radius:14px;";
  modal.appendChild(card);
  document.body.appendChild(modal);

  launchBtn.onclick = function () {
    modal.style.display = "block";
    renderHome("clubs");
  };

  function addField(parent, labelText, el) {
    var wrap = document.createElement("div");
    wrap.style.marginBottom = "8px";
    var lbl = document.createElement("label");
    lbl.textContent = labelText;
    lbl.style.cssText = "display:block;font-size:12px;font-weight:700;margin-bottom:3px;";
    el.style.cssText = "width:100%;padding:8px;box-sizing:border-box;";
    wrap.appendChild(lbl);
    wrap.appendChild(el);
    parent.appendChild(wrap);
  }

  async function renderHome(tab) {
    card.replaceChildren();
    var top = document.createElement("div");
    top.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;";
    var title = document.createElement("h3");
    title.style.margin = "0";
    title.textContent = "Edit Player / Club";
    var close = document.createElement("button");
    close.type = "button";
    close.className = "btn btn-sm";
    close.textContent = "Close";
    close.onclick = function () { modal.style.display = "none"; };
    top.appendChild(title);
    top.appendChild(close);
    card.appendChild(top);

    var tabs = document.createElement("div");
    tabs.style.cssText = "display:flex;gap:8px;margin-bottom:10px;";
    var bClub = document.createElement("button");
    bClub.type = "button";
    bClub.className = tab === "clubs" ? "btn btn-sm btn-gold" : "btn btn-sm";
    bClub.textContent = "Clubs";
    bClub.onclick = function () { renderHome("clubs"); };
    var bPlayer = document.createElement("button");
    bPlayer.type = "button";
    bPlayer.className = tab === "players" ? "btn btn-sm btn-gold" : "btn btn-sm";
    bPlayer.textContent = "Players";
    bPlayer.onclick = function () { renderHome("players"); };
    tabs.appendChild(bClub);
    tabs.appendChild(bPlayer);
    card.appendChild(tabs);

    var msg = document.createElement("div");
    card.appendChild(msg);

    var formBox = document.createElement("div");
    card.appendChild(formBox);

    var listBox = document.createElement("div");
    listBox.textContent = "Loading...";
    card.appendChild(listBox);

    var [cRes, pRes] = await Promise.all([
      fetch("/api/public/clubs"),
      fetch("/api/admin/players", { headers: authHdr() })
    ]);
    var clubs = cRes.ok ? await cRes.json() : [];
    var players = pRes.ok ? await pRes.json() : [];
    listBox.replaceChildren();

    if (tab === "clubs") {
      if (!clubs.length) {
        listBox.textContent = "No clubs found yet.";
        return;
      }
      clubs.forEach(function (c) {
        var row = document.createElement("div");
        row.className = "match-card";
        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px;margin-bottom:6px;";
        var txt = document.createElement("span");
        txt.textContent = (c.code || "") + " - " + c.name;
        var eb = document.createElement("button");
        eb.type = "button";
        eb.className = "btn btn-sm btn-gold";
        eb.textContent = "Edit";
        eb.onclick = function () {
          formBox.replaceChildren();
          var box = document.createElement("div");
          box.className = "card";
          box.style.cssText = "border:2px solid #E5A93C;padding:10px;margin-bottom:10px;";
          var n = document.createElement("input"); n.value = c.name || "";
          var cd = document.createElement("input"); cd.value = c.code || "";
          var sc = document.createElement("input"); sc.value = c.scope || "Both";
          var yr = document.createElement("input"); yr.value = c.founded_year || "Unverified";
          var hi = document.createElement("textarea"); hi.rows = 2; hi.value = c.history || "";
          var ac = document.createElement("textarea"); ac.rows = 2; ac.value = c.achievements || "";
          var lg = document.createElement("input"); lg.type = "file"; lg.accept = "image/*";
          addField(box, "Club Name", n);
          addField(box, "Club Code", cd);
          addField(box, "Category Scope (Senior / U17 / Both)", sc);
          addField(box, "Founded Year", yr);
          addField(box, "History", hi);
          addField(box, "Achievements", ac);
          addField(box, "New Logo (optional)", lg);
          var sv = document.createElement("button");
          sv.type = "button";
          sv.className = "btn btn-sm btn-gold";
          sv.textContent = "Save Club";
          sv.onclick = async function () {
            var fd = new FormData();
            fd.append("name", n.value);
            fd.append("code", cd.value);
            fd.append("category_scope", sc.value);
            fd.append("founded_year", yr.value);
            fd.append("history", hi.value);
            fd.append("achievements", ac.value);
            if (lg.files && lg.files[0]) fd.append("logo", lg.files[0]);
            var r = await fetch("/api/admin/clubs/" + c.id, { method: "PUT", headers: authHdr(), body: fd });
            var d = await r.json().catch(function () { return {}; });
            msg.className = r.ok ? "alert alert-ok" : "alert alert-err";
            msg.textContent = r.ok ? "Club updated!" : (d.detail || "Sign in as Admin first.");
            if (r.ok) renderHome("clubs");
          };
          box.appendChild(sv);
          formBox.appendChild(box);
        };
        row.appendChild(txt);
        row.appendChild(eb);
        listBox.appendChild(row);
      });
    } else {
      if (!pRes.ok) {
        listBox.textContent = "Sign in as Admin first to edit players.";
        return;
      }
      if (!players.length) {
        listBox.textContent = "No players found yet.";
        return;
      }
      players.forEach(function (p) {
        var row = document.createElement("div");
        row.className = "match-card";
        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px;margin-bottom:6px;";
        var txt = document.createElement("span");
        txt.textContent = p.reg_number + " - " + p.full_name;
        var eb = document.createElement("button");
        eb.type = "button";
        eb.className = "btn btn-sm btn-gold";
        eb.textContent = "Edit";
        eb.onclick = function () {
          formBox.replaceChildren();
          var box = document.createElement("div");
          box.className = "card";
          box.style.cssText = "border:2px solid #E5A93C;padding:10px;margin-bottom:10px;";
          var fn = document.createElement("input"); fn.value = p.full_name || "";
          var cl = document.createElement("select");
          clubs.forEach(function (item) {
            var opt = document.createElement("option");
            opt.value = item.id;
            opt.textContent = item.name;
            if (item.id === p.club_id) opt.selected = true;
            cl.appendChild(opt);
          });
          var po = document.createElement("input"); po.value = p.position || "Midfielder";
          var ca = document.createElement("input"); ca.value = p.category || "Senior";
          var lg = document.createElement("input"); lg.value = p.indigene_lga || "Aliero";
          var st = document.createElement("input"); st.value = p.status || "ACTIVE";
          var ph = document.createElement("input"); ph.type = "file"; ph.accept = "image/*";
          addField(box, "Full Name", fn);
          addField(box, "Club", cl);
          addField(box, "Position", po);
          addField(box, "Category (Senior / U17)", ca);
          addField(box, "Indigene LGA", lg);
          addField(box, "Status (ACTIVE / SUSPENDED)", st);
          addField(box, "New Passport Photo (optional)", ph);
          var sv = document.createElement("button");
          sv.type = "button";
          sv.className = "btn btn-sm btn-gold";
          sv.textContent = "Save Player";
          sv.onclick = async function () {
            var fd = new FormData();
            fd.append("full_name", fn.value);
            fd.append("club_id", cl.value);
            fd.append("position", po.value);
            fd.append("category", ca.value);
            fd.append("indigene_lga", lg.value);
            fd.append("status", st.value);
            if (ph.files && ph.files[0]) fd.append("photo", ph.files[0]);
            var r = await fetch("/api/admin/players/" + p.id, { method: "PUT", headers: authHdr(), body: fd });
            var d = await r.json().catch(function () { return {}; });
            msg.className = r.ok ? "alert alert-ok" : "alert alert-err";
            msg.textContent = r.ok ? "Player updated!" : (d.detail || "Sign in as Admin first.");
            if (r.ok) renderHome("players");
          };
          box.appendChild(sv);
          formBox.appendChild(box);
        };
        row.appendChild(txt);
        row.appendChild(eb);
        listBox.appendChild(row);
      });
    }
  }
});
document.addEventListener("DOMContentLoaded", function () {
  var params = new URLSearchParams(window.location.search);
  var tok = function () {
    return (typeof authToken !== "undefined" && authToken) || localStorage.getItem("wq_token") || "";
  };

  function addRow(parent, labelText, el) {
    var w = document.createElement("div");
    w.style.marginBottom = "8px";
    var l = document.createElement("label");
    l.textContent = labelText;
    l.style.cssText = "display:block;font-size:12px;font-weight:700;margin-bottom:3px;";
    el.style.cssText = "width:100%;padding:8px;box-sizing:border-box;";
    w.appendChild(l);
    w.appendChild(el);
    parent.appendChild(w);
  }

  if (params.get("apply") === "1" && !document.getElementById("wq-apply-modal")) {
    var wrap = document.createElement("div");
    wrap.id = "wq-apply-modal";
    wrap.style.cssText = "position:fixed;inset:0;z-index:2400;background:rgba(7,21,43,.86);padding:14px;overflow:auto;";
    var card = document.createElement("div");
    card.className = "card";
    card.style.cssText = "max-width:460px;margin:14px auto;background:#fff;padding:16px;border-radius:14px;";
    wrap.appendChild(card);
    document.body.appendChild(wrap);

    var h = document.createElement("h3");
    h.textContent = "Official Club & Player Registration";
    card.appendChild(h);

    var typeSel = document.createElement("select");
    [["player", "Player Registration"], ["club", "Club Registration"]].forEach(function (pair) {
      var o = document.createElement("option");
      o.value = pair[0];
      o.textContent = pair[1];
      typeSel.appendChild(o);
    });
    if (params.get("type") === "club") typeSel.value = "club";
    addRow(card, "Registration Type", typeSel);

    var fields = document.createElement("div");
    card.appendChild(fields);
    var status = document.createElement("div");
    status.style.marginTop = "8px";
    card.appendChild(status);

    function drawForm() {
      fields.replaceChildren();
      var isClub = typeSel.value === "club";
      var nameIn = document.createElement("input");
      var codeIn = document.createElement("input");
      var scopeIn = document.createElement("input"); scopeIn.value = "Both";
      var yearIn = document.createElement("input"); yearIn.value = "2020";
      var clubCodeIn = document.createElement("input");
      var posIn = document.createElement("input"); posIn.value = "Midfielder";
      var catIn = document.createElement("input"); catIn.value = "Senior";
      var dobIn = document.createElement("input"); dobIn.type = "date";
      var lgaIn = document.createElement("input"); lgaIn.value = "Aliero";
      var contractIn = document.createElement("input");
      contractIn.placeholder = "e.g. Until 2029";
      var phoneIn = document.createElement("input");
      var refIn = document.createElement("input");
      var assetIn = document.createElement("input"); assetIn.type = "file"; assetIn.accept = "image/*";
      var receiptIn = document.createElement("input"); receiptIn.type = "file"; receiptIn.accept = "image/*";

      addRow(fields, isClub ? "Club Name" : "Player Full Name", nameIn);
      if (isClub) {
        addRow(fields, "Short Club Code (2-5 Letters, e.g. 11S)", codeIn);
        addRow(fields, "Category Scope (Senior / U17 / Both)", scopeIn);
        addRow(fields, "Year Founded", yearIn);
      } else {
        addRow(fields, "Club Code (e.g. 11S)", clubCodeIn);
        addRow(fields, "Position (Goalkeeper / Defender / Midfielder / Forward)", posIn);
        addRow(fields, "Category (Senior / U17)", catIn);
        addRow(fields, "Date of Birth", dobIn);
        addRow(fields, "Indigene LGA", lgaIn);
        addRow(fields, "Contract Expiration (e.g. Until 2029)", contractIn);
      }
      addRow(fields, "WhatsApp / Phone Number", phoneIn);
      addRow(fields, "Transfer Sender Name / Reference", refIn);
      addRow(fields, isClub ? "Club Logo Image" : "Player Passport Photo", assetIn);
      addRow(fields, "Evidence of Payment (Receipt Screenshot)", receiptIn);

      var sub = document.createElement("button");
      sub.type = "button";
      sub.className = "btn btn-gold";
      sub.style.width = "100%";
      sub.textContent = "Submit Details & Payment Proof";
      sub.onclick = async function () {
        var fd = new FormData();
        fd.append("app_type", typeSel.value);
        fd.append("name", nameIn.value);
        fd.append("code", codeIn.value);
        fd.append("category_scope", scopeIn.value);
        fd.append("founded_year", yearIn.value);
        fd.append("club_code", clubCodeIn.value);
        fd.append("position", posIn.value);
        fd.append("category", catIn.value);
        fd.append("date_of_birth", dobIn.value);
        fd.append("indigene_lga", lgaIn.value);
        fd.append("contract_expiration", contractIn.value);
        fd.append("phone", phoneIn.value);
        fd.append("payment_ref", refIn.value);
        if (assetIn.files && assetIn.files[0]) fd.append("asset", assetIn.files[0]);
        if (receiptIn.files && receiptIn.files[0]) fd.append("receipt", receiptIn.files[0]);
        var res = await fetch("/api/public/apply", { method: "POST", body: fd });
        var d = await res.json().catch(function () { return {}; });
        status.className = res.ok ? "alert alert-ok" : "alert alert-err";
        status.textContent = res.ok
          ? "Submitted! Reference: " + d.reference + ". Admin will verify payment and approve."
          : (d.detail || "Could not submit application.");
      };
      fields.appendChild(sub);
    }

    typeSel.onchange = drawForm;
    drawForm();
  }

  var dash = document.getElementById("admin-dashboard");
  if (dash && !document.getElementById("wq-pending-apps-card")) {
    var box = document.createElement("div");
    box.id = "wq-pending-apps-card";
    box.className = "card";
    box.style.marginTop = "12px";
    var title = document.createElement("h4");
    title.textContent = "Pending Paid Registrations";
    box.appendChild(title);
    var refreshBtn = document.createElement("button");
    refreshBtn.type = "button";
    refreshBtn.className = "btn btn-sm btn-gold";
    refreshBtn.textContent = "Load Pending Receipts";
    box.appendChild(refreshBtn);
    var list = document.createElement("div");
    list.style.marginTop = "8px";
    box.appendChild(list);
    dash.appendChild(box);

    refreshBtn.onclick = async function () {
      var res = await fetch("/api/admin/applications", {
        headers: tok() ? { "Authorization": "Bearer " + tok() } : {}
      });
      var items = res.ok ? await res.json() : [];
      list.replaceChildren();
      if (!items.length) {
        list.textContent = res.ok ? "No pending paid submissions." : "Sign in as Admin first.";
        return;
      }
      items.forEach(function (it) {
        var row = document.createElement("div");
        row.className = "match-card";
        row.style.cssText = "padding:8px;margin-bottom:8px;";
        var info = document.createElement("div");
        info.textContent = "[" + it.app_type.toUpperCase() + "] " + (it.data.name || "") +
          (it.data.club_code ? " (" + it.data.club_code + ")" : "") +
          " | Ref: " + (it.data.payment_ref || "-") +
          " | Tel: " + (it.data.phone || "-");
        row.appendChild(info);

        var actions = document.createElement("div");
        actions.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;";
        if (it.receipt_url) {
          var rl = document.createElement("a");
          rl.href = it.receipt_url.indexOf("http") === 0 || it.receipt_url.charAt(0) === "/" ? it.receipt_url : "/" + it.receipt_url;
          rl.target = "_blank";
          rl.className = "btn btn-sm";
          rl.textContent = "View Receipt";
          actions.appendChild(rl);
        }
        var okBtn = document.createElement("button");
        okBtn.type = "button";
        okBtn.className = "btn btn-sm btn-gold";
        okBtn.textContent = "Approve & Publish";
        okBtn.onclick = async function () {
          var r = await fetch("/api/admin/applications/" + it.id + "/approve", {
            method: "POST",
            headers: tok() ? { "Authorization": "Bearer " + tok() } : {}
          });
          var d = await r.json().catch(function () { return {}; });
          info.textContent = r.ok ? "Approved! Created ID: " + d.created_ref : (d.detail || "Approval failed.");
          if (r.ok) actions.replaceChildren();
        };
        var noBtn = document.createElement("button");
        noBtn.type = "button";
        noBtn.className = "btn btn-sm";
        noBtn.textContent = "Reject";
        noBtn.onclick = async function () {
          await fetch("/api/admin/applications/" + it.id + "/reject", {
            method: "POST",
            headers: tok() ? { "Authorization": "Bearer " + tok() } : {}
          });
          row.remove();
        };
        actions.appendChild(okBtn);
        actions.appendChild(noBtn);
        row.appendChild(actions);
        list.appendChild(row);
      });
    };
  }
});
document.addEventListener("DOMContentLoaded", function () {
  function syncAdminSettingsVisibility() {
    var btn = document.getElementById("wq-quick-settings-btn");
    var modal = document.getElementById("wq-quick-settings-modal");
    var tok = (typeof authToken !== "undefined" && authToken) || localStorage.getItem("wq_token") || "";
    var isSignedIn = Boolean(String(tok).trim());
    if (btn) btn.style.display = isSignedIn ? "inline-block" : "none";
    if (!isSignedIn && modal) modal.style.display = "none";
  }

  syncAdminSettingsVisibility();
  setInterval(syncAdminSettingsVisibility, 800);
  window.addEventListener("storage", syncAdminSettingsVisibility);
  document.addEventListener("click", function () {
    setTimeout(syncAdminSettingsVisibility, 300);
  });
});
document.addEventListener("DOMContentLoaded", function () {
  var statsCard = document.getElementById("wq-auto-stats-card");
  if (statsCard) {
    statsCard.style.display = "none";
  }

  var bnav = document.querySelector(".wq-bottom-nav");
  if (!bnav) return;

  var fixBtn = Array.from(bnav.querySelectorAll(".wq-bnav-btn")).find(function (b) {
    return b.id !== "wq-livescores-btn" && /fixtures|table|standings/i.test(b.textContent || "");
  });
  if (!fixBtn) return;

  var fixTextNode = Array.from(fixBtn.childNodes).find(function (n) {
    return n.nodeType === 3 && (n.textContent || "").trim().length > 0;
  });
  var fixSpan = fixBtn.querySelector("span:not(.wq-bnav-ico)");
  if (fixSpan) {
    fixSpan.textContent = "Standings and tables";
  } else if (fixTextNode) {
    fixTextNode.textContent = "Standings and tables";
  }

  fixBtn.addEventListener("click", function () {
    if (statsCard) statsCard.style.display = "none";
  });

  if (!document.getElementById("wq-players-stats-nav-btn")) {
    var statsBtn = document.createElement("button");
    statsBtn.id = "wq-players-stats-nav-btn";
    statsBtn.type = "button";
    statsBtn.className = "wq-bnav-btn";

    var ns = "http://" + "www.w3.org/2000/svg";
    var ico = document.createElementNS(ns, "svg");
    ico.setAttribute("viewBox", "0 0 24 24");
    ico.setAttribute("width", "20");
    ico.setAttribute("height", "20");
    ico.setAttribute("fill", "currentColor");
    ico.style.display = "block";
    var path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z");
    ico.appendChild(path);

    var lbl = document.createElement("span");
    lbl.textContent = "Players stats";

    statsBtn.appendChild(ico);
    statsBtn.appendChild(lbl);
    statsBtn.onclick = function () {
      bnav.querySelectorAll(".wq-bnav-btn").forEach(function (b) {
        b.classList.remove("active");
      });
      statsBtn.classList.add("active");
      document.querySelectorAll(".tab-content, section.active").forEach(function (sec) {
        sec.classList.remove("active");
      });
      if (statsCard) {
        statsCard.style.display = "block";
        statsCard.scrollIntoView({ behavior: "smooth" });
      }
    };

    fixBtn.insertAdjacentElement("afterend", statsBtn);
  }
});
document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll("header p, header span, header small, header div, h2, h3, h4, p").forEach(function (el) {
    if (el.children.length > 0) return;
    if (/kebbi state football/i.test(el.textContent || "")) {
      el.style.display = "none";
    }
  });
});


document.addEventListener('DOMContentLoaded', function () { ensureWQMatchAdminControls(); });
