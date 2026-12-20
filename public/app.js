(() => {
  const $app = document.getElementById('app');
  const $nav = document.getElementById('nav');
  const $toast = document.getElementById('toast');

  let token = localStorage.getItem('rm_token');
  let me = JSON.parse(localStorage.getItem('rm_user') || 'null');
  let chatTimer = null;

  // ---------- helpers ----------
  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function toast(msg) {
    $toast.textContent = msg;
    $toast.classList.remove('hidden');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => $toast.classList.add('hidden'), 2500);
  }

  async function api(path, method = 'GET', body) {
    const res = await fetch('/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (res.status === 401 && token) { logout(); throw new Error('Please login again'); }
    if (!res.ok) throw new Error((data && data.error) || 'Something went wrong');
    return data;
  }

  function setSession(t, u) {
    token = t; me = u;
    localStorage.setItem('rm_token', t);
    localStorage.setItem('rm_user', JSON.stringify(u));
  }

  function logout() {
    token = null; me = null;
    localStorage.removeItem('rm_token');
    localStorage.removeItem('rm_user');
    stopChatTimer();
    render('auth');
  }
  document.getElementById('logout').onclick = logout;

  function stopChatTimer() { if (chatTimer) { clearInterval(chatTimer); chatTimer = null; } }

  const LABELS = {
    budget: 'Budget', sleep: 'Sleep schedule', cleanliness: 'Cleanliness', smoking: 'Smoking',
    drinking: 'Drinking', pets: 'Pets', guests: 'Guests', noise: 'Noise level', interests: 'Interests',
  };
  const PRETTY = {
    early_bird: 'Early bird', night_owl: 'Night owl', flexible: 'Flexible',
    no: 'No', outside: 'Outside only', yes: 'Yes', social: 'Social', often: 'Often',
    have: 'Has pets', ok: 'Pets OK', rarely: 'Rarely', sometimes: 'Sometimes',
  };
  const pretty = (v) => PRETTY[v] || v;

  // ---------- router ----------
  function render(view, arg) {
    stopChatTimer();
    if (!token) { view = 'auth'; }
    $nav.classList.toggle('hidden', !token);
    $nav.querySelectorAll('button[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    ({ auth: viewAuth, matches: viewMatches, requests: viewRequests, chat: viewChat, profile: viewProfile }[view])(arg);
  }
  $nav.querySelectorAll('button[data-view]').forEach((b) => (b.onclick = () => render(b.dataset.view)));

  // ---------- AUTH ----------
  function viewAuth() {
    let mode = 'login';
    const draw = () => {
      $app.innerHTML = `
        <div class="hero"><h1>Find your perfect roommate</h1><p>Match by lifestyle, budget and habits.</p></div>
        <div class="card auth-box">
          <h2>${mode === 'login' ? 'Login' : 'Create account'}</h2>
          <form id="authForm">
            ${mode === 'register' ? '<label>Full name</label><input name="name" required maxlength="80" />' : ''}
            <label>Email</label><input name="email" type="email" required />
            <label>Password</label><input name="password" type="password" minlength="6" required />
            <div class="error" id="authErr"></div>
            <button class="btn" style="width:100%;margin-top:8px">${mode === 'login' ? 'Login' : 'Sign up'}</button>
          </form>
          <p class="muted" style="text-align:center">
            ${mode === 'login' ? "New here?" : "Already have an account?"}
            <button class="link" id="switch">${mode === 'login' ? 'Create account' : 'Login'}</button>
          </p>
        </div>`;
      document.getElementById('switch').onclick = () => { mode = mode === 'login' ? 'register' : 'login'; draw(); };
      document.getElementById('authForm').onsubmit = async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        const btn = e.target.querySelector('button.btn');
        btn.disabled = true;
        try {
          const data = await api(mode === 'login' ? '/auth/login' : '/auth/register', 'POST', f);
          setSession(data.token, data.user);
          render(mode === 'register' ? 'profile' : 'matches');
          if (mode === 'register') toast('Welcome! Please complete your profile.');
        } catch (err) {
          document.getElementById('authErr').textContent = err.message;
          btn.disabled = false;
        }
      };
    };
    draw();
  }

  // ---------- PROFILE ----------
  async function viewProfile() {
    $app.innerHTML = '<div class="card">Loading…</div>';
    let p;
    try { p = await api('/profile'); } catch (e) { return; }
    const sel = (name, opts, val) =>
      `<select name="${name}"><option value="">Select…</option>${opts
        .map(([v, l]) => `<option value="${v}" ${val === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const scale = (name, val) =>
      `<select name="${name}"><option value="">Select…</option>${[1, 2, 3, 4, 5]
        .map((n) => `<option value="${n}" ${Number(val) === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    const date = p.move_in_date ? String(p.move_in_date).slice(0, 10) : '';

    $app.innerHTML = `
      <h2>My Profile</h2>
      <form id="pf" class="card">
        <div class="grid2">
          <div><label>Name</label><input name="name" value="${esc(p.name)}" required /></div>
          <div><label>City *</label><input name="city" value="${esc(p.city)}" required placeholder="e.g. Lucknow" /></div>
        </div>
        <div class="grid3">
          <div><label>Age</label><input name="age" type="number" min="16" max="99" value="${esc(p.age)}" /></div>
          <div><label>Gender</label>${sel('gender', [['male', 'Male'], ['female', 'Female'], ['other', 'Other']], p.gender)}</div>
          <div><label>Occupation</label><input name="occupation" value="${esc(p.occupation)}" placeholder="Student / Engineer…" /></div>
        </div>
        <div class="grid3">
          <div><label>Budget min (₹/month)</label><input name="budget_min" type="number" min="0" value="${esc(p.budget_min)}" /></div>
          <div><label>Budget max (₹/month)</label><input name="budget_max" type="number" min="0" value="${esc(p.budget_max)}" /></div>
          <div><label>Move-in date</label><input name="move_in_date" type="date" value="${date}" /></div>
        </div>
        <div class="grid2">
          <div><label>I already have a room/flat</label>
            ${sel('has_room', [['true', 'Yes, I have a place'], ['false', 'No, I am looking']], String(!!p.has_room))}</div>
          <div><label>Sleep schedule</label>${sel('sleep_schedule', [['early_bird', 'Early bird'], ['night_owl', 'Night owl'], ['flexible', 'Flexible']], p.sleep_schedule)}</div>
        </div>
        <div class="grid3">
          <div><label>Cleanliness (1 relaxed – 5 very tidy)</label>${scale('cleanliness', p.cleanliness)}</div>
          <div><label>Noise level (1 quiet – 5 lively)</label>${scale('noise', p.noise)}</div>
          <div><label>Guests</label>${sel('guests', [['rarely', 'Rarely'], ['sometimes', 'Sometimes'], ['often', 'Often']], p.guests)}</div>
        </div>
        <div class="grid3">
          <div><label>Smoking</label>${sel('smoking', [['no', 'No'], ['outside', 'Outside only'], ['yes', 'Yes']], p.smoking)}</div>
          <div><label>Drinking</label>${sel('drinking', [['no', 'No'], ['social', 'Socially'], ['often', 'Often']], p.drinking)}</div>
          <div><label>Pets</label>${sel('pets', [['no', 'No pets please'], ['ok', 'Fine with pets'], ['have', 'I have pets']], p.pets)}</div>
        </div>
        <label>Interests (comma separated)</label>
        <input name="interests" value="${esc((p.interests || []).join(', '))}" placeholder="cricket, music, cooking, gaming" />
        <label>About me</label>
        <textarea name="bio" maxlength="500" placeholder="Tell potential roommates about yourself">${esc(p.bio)}</textarea>
        <div class="error" id="pfErr"></div>
        <button class="btn" style="margin-top:8px">Save profile</button>
      </form>`;

    document.getElementById('pf').onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const body = { ...f };
      ['age', 'budget_min', 'budget_max', 'cleanliness', 'noise'].forEach((k) => {
        body[k] = f[k] === '' ? null : Number(f[k]);
      });
      body.has_room = f.has_room === 'true';
      body.interests = f.interests.split(',').map((s) => s.trim()).filter(Boolean);
      if (body.budget_min != null && body.budget_max != null && body.budget_min > body.budget_max) {
        document.getElementById('pfErr').textContent = 'Budget min cannot be more than max';
        return;
      }
      try {
        await api('/profile', 'PUT', body);
        me.name = body.name;
        localStorage.setItem('rm_user', JSON.stringify(me));
        toast('Profile saved ✓');
        render('matches');
      } catch (err) {
        document.getElementById('pfErr').textContent = err.message;
      }
    };
  }

  // ---------- MATCHES ----------
  async function viewMatches() {
    $app.innerHTML = `
      <h2>Your Matches</h2>
      <div class="card filters">
        <div><label>City</label><input id="fCity" placeholder="Same as my city" /></div>
        <div><label>Max budget (₹)</label><input id="fBudget" type="number" min="0" /></div>
        <div><label>Room</label>
          <select id="fRoom"><option value="">Any</option><option value="true">Has a place</option><option value="false">Looking</option></select></div>
        <button class="btn" id="fGo">Apply</button>
      </div>
      <div id="list"><div class="card">Loading…</div></div>`;
    const load = async () => {
      const q = new URLSearchParams();
      const city = document.getElementById('fCity').value.trim();
      const b = document.getElementById('fBudget').value;
      const r = document.getElementById('fRoom').value;
      if (city) q.set('city', city);
      if (b) q.set('max_budget', b);
      if (r) q.set('has_room', r);
      const $list = document.getElementById('list');
      try {
        const rows = await api('/matches?' + q.toString());
        if (!rows.length) { $list.innerHTML = '<div class="card empty">No matches yet in this city. Invite friends to join!</div>'; return; }
        $list.innerHTML = rows.map(matchCard).join('');
        $list.querySelectorAll('[data-connect]').forEach((btn) => {
          btn.onclick = async () => {
            btn.disabled = true;
            try {
              const r = await api('/connections', 'POST', { to_user: Number(btn.dataset.connect) });
              toast(r.status === 'accepted' ? 'It is a match! You can chat now 🎉' : 'Request sent ✓');
              load();
            } catch (e) { toast(e.message); btn.disabled = false; }
          };
        });
      } catch (e) {
        $list.innerHTML = `<div class="card empty">${esc(e.message)}<br><br><button class="btn" id="goProfile">Complete profile</button></div>`;
        const gp = document.getElementById('goProfile');
        if (gp) gp.onclick = () => render('profile');
      }
    };
    document.getElementById('fGo').onclick = load;
    load();
  }

  function matchCard(m) {
    const cls = m.score >= 75 ? 'high' : m.score >= 50 ? 'mid' : 'low';
    const tags = [
      m.age ? m.age + ' yrs' : null, m.gender, m.occupation,
      m.has_room ? 'Has a place' : 'Looking for a place',
      m.sleep_schedule && pretty(m.sleep_schedule),
      m.smoking && 'Smoking: ' + pretty(m.smoking),
    ].filter(Boolean).map((t) => `<span class="tag plain">${esc(t)}</span>`).join('');
    const interests = (m.interests || []).map((i) => `<span class="tag">${esc(i)}</span>`).join('');
    const bars = Object.entries(m.breakdown)
      .map(([k, v]) => `<div><div class="bar-label"><span>${LABELS[k]}</span><span>${v}%</span></div><div class="bar"><i style="width:${v}%"></i></div></div>`)
      .join('');
    let action = `<button class="btn small" data-connect="${m.id}">Connect</button>`;
    if (m.connection_status === 'pending') action = '<span class="badge pending">Request pending</span>';
    if (m.connection_status === 'accepted') action = '<span class="badge accepted">Connected</span>';
    const budget = m.budget_max ? `₹${m.budget_min || 0} – ₹${m.budget_max}` : 'Not set';
    return `
      <div class="card match">
        <div class="score ${cls}">${m.score}%</div>
        <div class="match-body">
          <div class="row"><h3>${esc(m.name)}</h3><span class="muted">${esc(m.city)}</span><span class="spacer"></span>${action}</div>
          <div class="muted">Budget: ${budget}${m.move_in_date ? ' · Move-in: ' + String(m.move_in_date).slice(0, 10) : ''}</div>
          <div class="tags">${tags}</div>
          ${m.bio ? `<div>${esc(m.bio)}</div>` : ''}
          <div class="tags">${interests}</div>
          <div class="bars">${bars}</div>
        </div>
      </div>`;
  }

  // ---------- REQUESTS ----------
  async function viewRequests() {
    $app.innerHTML = '<h2>Requests</h2><div id="rq"><div class="card">Loading…</div></div>';
    const $rq = document.getElementById('rq');
    try {
      const rows = await api('/connections');
      const incoming = rows.filter((r) => r.status === 'pending' && !r.sent_by_me);
      const sent = rows.filter((r) => r.status === 'pending' && r.sent_by_me);
      const done = rows.filter((r) => r.status === 'accepted');
      const item = (r, actions = '') => `
        <div class="card row">
          <div><strong>${esc(r.other_name)}</strong><div class="muted">${esc(r.city || '')} ${r.occupation ? '· ' + esc(r.occupation) : ''}</div></div>
          <span class="spacer"></span>${actions}
        </div>`;
      $rq.innerHTML = `
        <h3>Received</h3>
        ${incoming.length ? incoming.map((r) => item(r,
          `<button class="btn small" data-act="accepted" data-id="${r.id}">Accept</button>
           <button class="btn small danger" data-act="declined" data-id="${r.id}">Decline</button>`)).join('') : '<div class="card empty">No new requests</div>'}
        <h3>Sent</h3>
        ${sent.length ? sent.map((r) => item(r, '<span class="badge pending">Pending</span>')).join('') : '<div class="card empty">No sent requests</div>'}
        <h3>Connected</h3>
        ${done.length ? done.map((r) => item(r, `<button class="btn small secondary" data-chat="${r.other_id}">Chat</button>`)).join('') : '<div class="card empty">No connections yet</div>'}`;
      $rq.querySelectorAll('[data-act]').forEach((b) => {
        b.onclick = async () => {
          try { await api('/connections/' + b.dataset.id, 'PUT', { status: b.dataset.act }); toast('Done ✓'); viewRequests(); }
          catch (e) { toast(e.message); }
        };
      });
      $rq.querySelectorAll('[data-chat]').forEach((b) => (b.onclick = () => render('chat', Number(b.dataset.chat))));
    } catch (e) { $rq.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
  }

  // ---------- CHAT ----------
  async function viewChat(openId) {
    $app.innerHTML = '<h2>Chat</h2><div class="card">Loading…</div>';
    let list;
    try { list = (await api('/connections')).filter((r) => r.status === 'accepted'); } catch (e) { return; }
    if (!list.length) {
      $app.innerHTML = '<h2>Chat</h2><div class="card empty">Chat unlocks after a connection request is accepted.</div>';
      return;
    }
    let active = openId || list[0].other_id;
    $app.innerHTML = `
      <h2>Chat</h2>
      <div class="chat-wrap">
        <div class="chat-list" id="cl"></div>
        <div class="card chat-box">
          <div class="msgs" id="msgs"></div>
          <form class="send-row" id="sf">
            <input id="mt" placeholder="Type a message…" maxlength="1000" autocomplete="off" />
            <button class="btn">Send</button>
          </form>
        </div>
      </div>`;
    const drawList = () => {
      document.getElementById('cl').innerHTML = list
        .map((r) => `<button data-u="${r.other_id}" class="${r.other_id === active ? 'active' : ''}">${esc(r.other_name)}</button>`).join('');
      document.querySelectorAll('#cl button').forEach((b) => (b.onclick = () => { active = Number(b.dataset.u); drawList(); loadMsgs(true); }));
    };
    const loadMsgs = async (scroll) => {
      try {
        const msgs = await api('/messages/' + active);
        const box = document.getElementById('msgs');
        if (!box) return;
        const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        box.innerHTML = msgs.length
          ? msgs.map((m) => `<div class="bubble ${m.from_user === me.id ? 'me' : ''}">${esc(m.body)}<small>${new Date(m.created_at).toLocaleString()}</small></div>`).join('')
          : '<div class="empty">Say hi 👋</div>';
        if (scroll || atBottom) box.scrollTop = box.scrollHeight;
      } catch (e) { /* ignore poll errors */ }
    };
    document.getElementById('sf').onsubmit = async (e) => {
      e.preventDefault();
      const input = document.getElementById('mt');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      try { await api('/messages/' + active, 'POST', { body: text }); loadMsgs(true); }
      catch (err) { toast(err.message); input.value = text; }
    };
    drawList();
    loadMsgs(true);
    chatTimer = setInterval(() => loadMsgs(false), 4000);
  }

  // ---------- boot ----------
  render(token ? 'matches' : 'auth');
  const heading = document.getElementById("heading")
const button = document.getElementById("btn")

button.addEventListener("click", function(){
heading.innerText="Welcome to Nestify"
});
})();
