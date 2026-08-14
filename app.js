/**
 * Vortex.gg Frontend Application
 * Dark Discord-style dashboard with purple branding
 */

const app = document.getElementById('app');
let state = {
  user: null,
  guilds: [],
  currentGuild: null,
  guildData: null,
  settings: null,
  page: 'servers',
  sidebarOpen: false,
  botHealth: null
};

const NAV_ITEMS = [
  { section: 'Main', items: [
    { id: 'overview', label: 'Overview', icon: '📊' },
    { id: 'moderation', label: 'Moderation', icon: '🛡️' },
    { id: 'tickets', label: 'Tickets', icon: '🎫' },
    { id: 'automod', label: 'AutoMod', icon: '🤖' },
    { id: 'logging', label: 'Logging', icon: '📋' },
  ]},
  { section: 'Engagement', items: [
    { id: 'welcome', label: 'Welcome', icon: '👋' },
    { id: 'reactionroles', label: 'Reaction Roles', icon: '🎭' },
    { id: 'giveaways', label: 'Giveaways', icon: '🎉' },
    { id: 'leveling', label: 'Leveling', icon: '📈' },
    { id: 'economy', label: 'Economy', icon: '💰' },
  ]},
  { section: 'More', items: [
    { id: 'suggestions', label: 'Suggestions', icon: '💡' },
    { id: 'applications', label: 'Applications', icon: '📝' },
    { id: 'customcommands', label: 'Custom Commands', icon: '⚡' },
    { id: 'security', label: 'Security', icon: '🔒' },
    { id: 'settings', label: 'Server Settings', icon: '⚙️' },
  ]}
];

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  if (res.status === 401) {
    state.user = null;
    render();
    throw new Error('Unauthorized');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function avatarUrl(user) {
  if (!user?.avatar) return `https://cdn.discordapp.com/embed/avatars/${(parseInt(user?.id || '0') >> 22) % 6}.png`;
  return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`;
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ========== RENDERERS ==========
function renderLanding() {
  return `
  <div class="landing">
    <nav class="nav">
      <a class="logo" href="/"><div class="logo-icon">🌀</div> Vortex<span>.gg</span></a>
      <div class="nav-links">
        <a href="#features" class="btn btn-secondary btn-sm">Features</a>
        <a href="/auth/login" class="btn btn-primary">Login with Discord</a>
      </div>
    </nav>

    <section class="hero">
      <h1>One Bot.<br>Everything You Need.</h1>
      <p>Vortex brings moderation, tickets, automod, logging, giveaways, leveling, security, and powerful server management into one Discord bot.</p>
      <div class="hero-actions">
        <a href="/auth/login" class="btn btn-primary btn-lg">Login with Discord</a>
        <button class="btn btn-secondary btn-lg" onclick="inviteBot()">Add Vortex to Discord</button>
      </div>
    </section>

    <div class="stats-bar" id="stats-bar">
      <div class="stat-item"><div class="num" id="stat-guilds">—</div><div class="label">Servers</div></div>
      <div class="stat-item"><div class="num" id="stat-users">—</div><div class="label">Users</div></div>
      <div class="stat-item"><div class="num">50+</div><div class="label">Commands</div></div>
      <div class="stat-item"><div class="num">24/7</div><div class="label">Uptime Focus</div></div>
    </div>

    <section class="features" id="features">
      <div class="feature-card"><div class="icon">🛡️</div><h3>Moderation</h3><p>Ban, kick, timeout, warn, purge, lock, roles, cases — full moderation suite with logging.</p></div>
      <div class="feature-card"><div class="icon">🎫</div><h3>Tickets</h3><p>Button & dropdown panels, claim, transcripts, priorities, multiple categories and types.</p></div>
      <div class="feature-card"><div class="icon">🤖</div><h3>AutoMod</h3><p>Anti-spam, anti-invite, anti-caps, raid protection, custom blacklists and smart actions.</p></div>
      <div class="feature-card"><div class="icon">🎉</div><h3>Giveaways</h3><p>Requirements, bonus entries, multiple winners, rerolls and automatic ending.</p></div>
      <div class="feature-card"><div class="icon">📈</div><h3>Leveling & Economy</h3><p>XP system, level roles, leaderboards, daily rewards, shop and custom items.</p></div>
      <div class="feature-card"><div class="icon">🔒</div><h3>Security</h3><p>Anti-raid, mass-action protection, webhook abuse detection and real-time alerts.</p></div>
    </section>

    <footer class="footer">
      <p><strong>Vortex.gg</strong> — One Bot. Everything You Need.</p>
      <p style="margin-top:8px">Not affiliated with Discord Inc.</p>
    </footer>
  </div>`;
}

function renderServerSelect() {
  const cards = state.guilds.map(g => `
    <div class="server-card">
      ${g.icon ? `<img src="${escapeHtml(g.icon)}" alt="">` : `<div class="icon-placeholder">${escapeHtml((g.name||'?')[0])}</div>`}
      <div class="info">
        <h3>${escapeHtml(g.name)}</h3>
        <p>${g.memberCount != null ? g.memberCount + ' members · ' : ''}
          <span class="badge ${g.hasVortex ? 'badge-success' : 'badge-muted'}">${g.hasVortex ? 'Vortex Online' : 'Add Vortex'}</span>
        </p>
      </div>
      <button class="btn btn-primary btn-sm" onclick="selectGuild('${g.id}')">${g.hasVortex ? 'Manage' : 'Setup'}</button>
    </div>
  `).join('');

  return `
  <div class="dashboard">
    <div class="overlay ${state.sidebarOpen ? 'show' : ''}" onclick="toggleSidebar()"></div>
    ${renderSidebar(true)}
    <div class="main">
      <div class="topbar">
        <button class="hamburger" onclick="toggleSidebar()">☰</button>
        <h1>Select a Server</h1>
        <button class="btn btn-secondary btn-sm" onclick="logout()">Logout</button>
      </div>
      <div class="content">
        ${!state.guilds.length ? '<div class="alert alert-info">No manageable servers found. Make sure you have <strong>Manage Server</strong> permission.</div>' : ''}
        <div class="server-list">${cards}</div>
        <div style="margin-top:24px">
          <button class="btn btn-primary" onclick="inviteBot()">+ Add Vortex to a new server</button>
        </div>
      </div>
    </div>
  </div>`;
}

function renderSidebar(serversOnly = false) {
  const user = state.user;
  let navHtml = '';
  if (!serversOnly && state.currentGuild) {
    navHtml = NAV_ITEMS.map(sec => `
      <div class="nav-section">
        <div class="nav-section-title">${sec.section}</div>
        ${sec.items.map(item => `
          <button class="nav-item ${state.page === item.id ? 'active' : ''}" onclick="navigate('${item.id}')">
            <span>${item.icon}</span> ${item.label}
          </button>
        `).join('')}
      </div>
    `).join('');
  } else {
    navHtml = `<div class="nav-section"><button class="nav-item active" onclick="goServers()"><span>🏠</span> Servers</button></div>`;
  }

  return `
  <aside class="sidebar ${state.sidebarOpen ? 'open' : ''}">
    <div class="sidebar-header">
      <div class="logo-icon">🌀</div>
      <div>
        <div style="font-weight:800">Vortex<span style="color:var(--primary)">.gg</span></div>
        <div style="font-size:0.75rem;color:var(--text-muted)">${state.currentGuild ? escapeHtml(state.guildData?.name || '') : 'Dashboard'}</div>
      </div>
    </div>
    <nav class="sidebar-nav">${navHtml}</nav>
    <div class="sidebar-footer">
      <div class="user-chip">
        <img src="${avatarUrl(user)}" alt="">
        <div>
          <div class="name">${escapeHtml(user?.global_name || user?.username || 'User')}</div>
          <div class="sub">${state.isOwner ? 'Owner' : 'Admin'}</div>
        </div>
      </div>
      ${state.currentGuild ? `<button class="btn btn-secondary btn-sm" style="width:100%;margin-top:10px" onclick="goServers()">← All Servers</button>` : ''}
    </div>
  </aside>`;
}

function renderDashboardShell(content, title) {
  return `
  <div class="dashboard">
    <div class="overlay ${state.sidebarOpen ? 'show' : ''}" onclick="toggleSidebar()"></div>
    ${renderSidebar()}
    <div class="main">
      <div class="topbar">
        <button class="hamburger" onclick="toggleSidebar()">☰</button>
        <h1>${escapeHtml(title)}</h1>
        <div style="display:flex;gap:8px;align-items:center">
          <span class="badge ${state.botHealth?.status === 'ok' ? 'badge-success' : 'badge-muted'}">${state.botHealth?.status === 'ok' ? 'Bot Online' : 'Bot Offline'}</span>
          <button class="btn btn-secondary btn-sm" onclick="logout()">Logout</button>
        </div>
      </div>
      <div class="content">${content}</div>
    </div>
  </div>`;
}

function renderOverview() {
  const d = state.guildData || {};
  const s = d.stats || {};
  return renderDashboardShell(`
    <div class="card-grid">
      <div class="stat-card"><div class="label">Members</div><div class="value primary">${d.memberCount ?? '—'}</div></div>
      <div class="stat-card"><div class="label">Commands Used</div><div class="value">${s.commandsUsed ?? 0}</div></div>
      <div class="stat-card"><div class="label">Mod Actions</div><div class="value warning">${s.modActions ?? 0}</div></div>
      <div class="stat-card"><div class="label">Open Tickets</div><div class="value success">${s.openTickets ?? 0}</div></div>
    </div>
    <div class="panel">
      <h2>📊 Server Overview</h2>
      <p style="color:var(--text-muted);margin-bottom:12px">Managing <strong>${escapeHtml(d.name || '')}</strong></p>
      <p>Use the sidebar to configure Moderation, Tickets, AutoMod, Welcome messages, Leveling, Economy and more.</p>
      <p style="margin-top:12px">All changes sync instantly with the Vortex bot via the secure API.</p>
    </div>
  `, 'Overview');
}

function renderTogglePage(title, key, fields) {
  const settings = state.settings || {};
  const section = key ? (settings[key] || {}) : settings;
  const rows = fields.map(f => {
    if (f.type === 'toggle') {
      const val = section[f.key] ?? f.default ?? false;
      return `
        <div class="setting-row">
          <div class="meta"><h4>${f.label}</h4><p>${f.desc || ''}</p></div>
          <div class="toggle ${val ? 'on' : ''}" data-key="${key ? key + '.' + f.key : f.key}" onclick="toggleSetting(this)"></div>
        </div>`;
    }
    if (f.type === 'text' || f.type === 'number') {
      const val = section[f.key] ?? f.default ?? '';
      return `
        <div class="setting-row" style="flex-direction:column;align-items:stretch">
          <div class="meta"><h4>${f.label}</h4><p>${f.desc || ''}</p></div>
          <input type="${f.type}" value="${escapeHtml(String(val))}" data-key="${key ? key + '.' + f.key : f.key}" onchange="textSetting(this)" style="margin-top:8px;max-width:400px">
        </div>`;
    }
    return '';
  }).join('');

  return renderDashboardShell(`
    <div class="panel">
      <h2>${title}</h2>
      ${rows || '<p style="color:var(--text-muted)">No settings available yet.</p>'}
      <div style="margin-top:20px">
        <button class="btn btn-primary" onclick="saveSettings()">Save Changes</button>
        <span id="save-status" style="margin-left:12px;color:var(--text-muted);font-size:0.9rem"></span>
      </div>
    </div>
  `, title);
}

function renderPage() {
  if (!state.user) return renderLanding();
  if (!state.currentGuild) return renderServerSelect();

  switch (state.page) {
    case 'overview': return renderOverview();
    case 'moderation':
      return renderTogglePage('🛡️ Moderation', null, [
        { type: 'text', key: 'modLog', label: 'Mod Log Channel ID', desc: 'Channel where moderation actions are logged' },
        { type: 'text', key: 'mutedRole', label: 'Muted Role ID', desc: 'Optional muted role' }
      ]);
    case 'tickets':
      return renderTogglePage('🎫 Tickets', null, [
        { type: 'text', key: 'ticketCategory', label: 'Ticket Category ID', desc: 'Category where tickets are created' },
        { type: 'text', key: 'ticketLog', label: 'Ticket Log Channel ID' },
        { type: 'number', key: 'ticketLimit', label: 'Ticket Limit per User', default: 3 },
        { type: 'number', key: 'ticketCooldown', label: 'Cooldown (seconds)', default: 60 }
      ]);
    case 'automod':
      return renderTogglePage('🤖 AutoMod', 'automod', [
        { type: 'toggle', key: 'enabled', label: 'Enable AutoMod', default: true },
        { type: 'toggle', key: 'antiSpam', label: 'Anti-Spam', default: true },
        { type: 'toggle', key: 'antiInvite', label: 'Anti-Invite Links', default: true },
        { type: 'toggle', key: 'antiCaps', label: 'Anti-Caps', default: true },
        { type: 'toggle', key: 'antiMention', label: 'Anti-Mention Spam', default: true },
        { type: 'toggle', key: 'antiLink', label: 'Anti-Links', default: false },
        { type: 'number', key: 'maxMentions', label: 'Max Mentions', default: 5 },
        { type: 'number', key: 'timeoutDuration', label: 'Timeout Duration (seconds)', default: 300 }
      ]);
    case 'logging':
      return renderTogglePage('📋 Logging', null, [
        { type: 'text', key: 'modLog', label: 'Default / Mod Log Channel ID' }
      ]);
    case 'welcome':
      return renderTogglePage('👋 Welcome', null, [
        { type: 'text', key: 'welcomeChannel', label: 'Welcome Channel ID' },
        { type: 'text', key: 'goodbyeChannel', label: 'Goodbye Channel ID' },
        { type: 'text', key: 'welcomeMessage', label: 'Welcome Message', desc: 'Variables: {user} {username} {server} {membercount}' },
        { type: 'text', key: 'goodbyeMessage', label: 'Goodbye Message' },
        { type: 'toggle', key: 'welcomeEmbed', label: 'Use Embed', default: true },
        { type: 'toggle', key: 'welcomeDM', label: 'Send Welcome DM', default: false }
      ]);
    case 'leveling':
      return renderTogglePage('📈 Leveling', 'leveling', [
        { type: 'toggle', key: 'enabled', label: 'Enable Leveling', default: true },
        { type: 'number', key: 'xpMin', label: 'Min XP per message', default: 15 },
        { type: 'number', key: 'xpMax', label: 'Max XP per message', default: 25 },
        { type: 'number', key: 'cooldown', label: 'XP Cooldown (seconds)', default: 60 },
        { type: 'text', key: 'levelUpMessage', label: 'Level-up Message', desc: '{user} {level}' },
        { type: 'text', key: 'levelUpChannel', label: 'Level-up Channel ID (empty = same channel)' }
      ]);
    case 'economy':
      return renderTogglePage('💰 Economy', 'economy', [
        { type: 'toggle', key: 'enabled', label: 'Enable Economy', default: true },
        { type: 'number', key: 'dailyAmount', label: 'Daily Reward', default: 100 },
        { type: 'number', key: 'weeklyAmount', label: 'Weekly Reward', default: 500 },
        { type: 'number', key: 'workMin', label: 'Work Min', default: 50 },
        { type: 'number', key: 'workMax', label: 'Work Max', default: 150 }
      ]);
    case 'security':
      return renderTogglePage('🔒 Security', 'security', [
        { type: 'toggle', key: 'enabled', label: 'Enable Security', default: true },
        { type: 'toggle', key: 'antiMassBan', label: 'Anti Mass Ban', default: true },
        { type: 'toggle', key: 'antiMassKick', label: 'Anti Mass Kick', default: true },
        { type: 'toggle', key: 'antiMassRoleDelete', label: 'Anti Mass Role Delete', default: true },
        { type: 'toggle', key: 'antiMassChannelDelete', label: 'Anti Mass Channel Delete', default: true },
        { type: 'text', key: 'alertChannel', label: 'Alert Channel ID' }
      ]);
    case 'settings':
      return renderTogglePage('⚙️ Server Settings', null, [
        { type: 'text', key: 'modLog', label: 'Mod Log Channel ID' },
        { type: 'text', key: 'ticketCategory', label: 'Ticket Category ID' }
      ]);
    case 'reactionroles':
    case 'giveaways':
    case 'suggestions':
    case 'applications':
    case 'customcommands':
      return renderDashboardShell(`
        <div class="panel">
          <h2>${state.page}</h2>
          <p style="color:var(--text-muted)">Configure this feature primarily through Discord commands or future dashboard expansions.</p>
          <p style="margin-top:12px">The bot already supports these systems. Use <code>/help</code> in Discord for commands.</p>
        </div>
      `, state.page);
    default:
      return renderOverview();
  }
}

function render() {
  app.innerHTML = renderPage();
}

// ========== ACTIONS ==========
window.toggleSidebar = () => {
  state.sidebarOpen = !state.sidebarOpen;
  render();
};

window.navigate = (page) => {
  state.page = page;
  state.sidebarOpen = false;
  render();
};

window.goServers = () => {
  state.currentGuild = null;
  state.guildData = null;
  state.settings = null;
  state.page = 'servers';
  render();
};

window.selectGuild = async (id) => {
  try {
    state.currentGuild = id;
    state.page = 'overview';
    render();
    app.querySelector('.content')?.insertAdjacentHTML('afterbegin', '<div class="loading"><div class="spinner"></div> Loading...</div>');
    const data = await api(`/api/guild/${id}`);
    state.guildData = data;
    state.settings = data.settings || {};
    render();
  } catch (e) {
    alert('Could not load server. Is the Vortex bot online and in this server?\n\n' + e.message);
    state.currentGuild = null;
    render();
  }
};

window.logout = () => { window.location.href = '/auth/logout'; };

window.inviteBot = async () => {
  try {
    const { url } = await api('/api/bot/invite');
    window.open(url, '_blank');
  } catch {
    window.open(`https://discord.com/api/oauth2/authorize?client_id=${encodeURIComponent('YOUR_CLIENT_ID')}&permissions=8&scope=bot%20applications.commands`, '_blank');
  }
};

let pendingSettings = {};

window.toggleSetting = (el) => {
  const key = el.dataset.key;
  const on = !el.classList.contains('on');
  el.classList.toggle('on', on);
  setNested(pendingSettings, key, on);
};

window.textSetting = (el) => {
  const key = el.dataset.key;
  let val = el.value;
  if (el.type === 'number') val = Number(val);
  setNested(pendingSettings, key, val);
};

function setNested(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]]) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

window.saveSettings = async () => {
  if (!state.currentGuild || !Object.keys(pendingSettings).length) {
    document.getElementById('save-status').textContent = 'No changes';
    return;
  }
  const status = document.getElementById('save-status');
  status.textContent = 'Saving...';
  try {
    // Merge with current settings
    const body = deepMerge(JSON.parse(JSON.stringify(state.settings || {})), pendingSettings);
    await api(`/api/guild/${state.currentGuild}/settings`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
    state.settings = body;
    pendingSettings = {};
    status.textContent = 'Saved ✓';
    status.style.color = 'var(--success)';
    setTimeout(() => { status.textContent = ''; }, 2500);
  } catch (e) {
    status.textContent = 'Error: ' + e.message;
    status.style.color = 'var(--error)';
  }
};

function deepMerge(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!target[key]) target[key] = {};
      deepMerge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

// ========== INIT ==========
async function init() {
  try {
    const me = await api('/api/me');
    if (me.authenticated) {
      state.user = me.user;
      state.isOwner = me.isOwner;
      const guilds = await api('/api/guilds');
      state.guilds = guilds;
    }
  } catch (_) {}

  try {
    state.botHealth = await api('/api/bot/health');
  } catch {
    state.botHealth = { status: 'offline' };
  }

  render();

  // Update landing stats if present
  if (state.botHealth?.status === 'ok') {
    const g = document.getElementById('stat-guilds');
    const u = document.getElementById('stat-users');
    if (g) g.textContent = state.botHealth.guilds ?? '—';
  }
}

init();
