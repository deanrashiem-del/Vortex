/**
 * Vortex.gg Dashboard Backend
 * Discord OAuth2 + Secure API bridge to Vortex Bot
 */

require('dotenv').config();
const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const fetch = require('node-fetch');
const crypto = require('crypto');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;
const REDIRECT_URI = process.env.REDIRECT_URI || `http://localhost:${PORT}/auth/callback`;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const BOT_API_URL = process.env.BOT_API_URL || 'http://localhost:3001';
const BOT_API_SECRET = process.env.BOT_API_SECRET || 'vortex-default-secret-change-me';
const OWNER_ID = process.env.OWNER_ID || '';

// Simple file-based session store for dashboard users (no external DB)
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function loadUsers() {
  const p = path.join(DATA_DIR, 'users.json');
  if (!fs.existsSync(p)) return {};
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return {}; }
}
function saveUsers(data) {
  fs.writeFileSync(path.join(DATA_DIR, 'users.json'), JSON.stringify(data, null, 2));
}

app.use(cors({ origin: true, credentials: true }));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 7 * 24 * 60 * 60 * 1000, httpOnly: true }
}));

app.use(express.static(path.join(__dirname, 'public')));

// ============================================================
// BOT API HELPER
// ============================================================
async function botApi(endpoint, options = {}) {
  try {
    const res = await fetch(`${BOT_API_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'x-vortex-secret': BOT_API_SECRET,
        ...(options.headers || {})
      }
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Bot API ${res.status}: ${text}`);
    }
    return await res.json();
  } catch (e) {
    console.error('Bot API error:', e.message);
    throw e;
  }
}

// ============================================================
// DISCORD OAUTH
// ============================================================
app.get('/auth/login', (req, res) => {
  const state = crypto.randomBytes(16).toString('hex');
  req.session.oauthState = state;
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'identify guilds',
    state
  });
  res.redirect(`https://discord.com/api/oauth2/authorize?${params}`);
});

app.get('/auth/callback', async (req, res) => {
  const { code, state } = req.query;
  if (!code || state !== req.session.oauthState) {
    return res.redirect('/?error=auth_failed');
  }
  delete req.session.oauthState;

  try {
    // Exchange code
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI
      })
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      console.error('Token error:', tokenData);
      return res.redirect('/?error=token_failed');
    }

    // Fetch user
    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const user = await userRes.json();

    // Fetch guilds
    const guildsRes = await fetch('https://discord.com/api/users/@me/guilds', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const guilds = await guildsRes.json();

    // Store in session (never store tokens in frontend)
    req.session.user = {
      id: user.id,
      username: user.username,
      discriminator: user.discriminator,
      avatar: user.avatar,
      global_name: user.global_name
    };
    req.session.guilds = Array.isArray(guilds) ? guilds : [];
    req.session.accessToken = tokenData.access_token; // server-side only
    req.session.isOwner = user.id === OWNER_ID;

    // Persist light user record
    const users = loadUsers();
    users[user.id] = {
      id: user.id,
      username: user.username,
      avatar: user.avatar,
      lastLogin: Date.now()
    };
    saveUsers(users);

    res.redirect('/dashboard');
  } catch (e) {
    console.error('OAuth error:', e);
    res.redirect('/?error=oauth_error');
  }
});

app.get('/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// ============================================================
// AUTH MIDDLEWARE
// ============================================================
function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Not authenticated' });
  next();
}

function requireGuildAccess(req, res, next) {
  const guildId = req.params.guildId || req.body.guildId;
  if (!guildId) return res.status(400).json({ error: 'Missing guildId' });
  const userGuilds = req.session.guilds || [];
  const g = userGuilds.find(x => x.id === guildId);
  // Check Manage Guild permission (0x20) or Administrator (0x8)
  const perms = BigInt(g?.permissions || 0);
  const canManage = (perms & 0x20n) === 0x20n || (perms & 0x8n) === 0x8n || req.session.isOwner;
  if (!g || !canManage) {
    return res.status(403).json({ error: 'No permission for this server' });
  }
  req.guildMeta = g;
  next();
}

// ============================================================
// API ROUTES
// ============================================================
app.get('/api/me', (req, res) => {
  if (!req.session.user) return res.json({ authenticated: false });
  res.json({
    authenticated: true,
    user: req.session.user,
    isOwner: req.session.isOwner || false
  });
});

app.get('/api/guilds', requireAuth, async (req, res) => {
  try {
    // Get guilds the bot is in
    let botGuilds = [];
    try {
      botGuilds = await botApi('/api/guilds');
    } catch {
      botGuilds = [];
    }
    const botIds = new Set(botGuilds.map(g => g.id));

    const manageable = (req.session.guilds || [])
      .filter(g => {
        const perms = BigInt(g.permissions || 0);
        return (perms & 0x20n) === 0x20n || (perms & 0x8n) === 0x8n || req.session.isOwner;
      })
      .map(g => {
        const botG = botGuilds.find(b => b.id === g.id);
        return {
          id: g.id,
          name: g.name,
          icon: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png` : null,
          memberCount: botG?.memberCount || null,
          hasVortex: botIds.has(g.id),
          owner: g.owner || false
        };
      });

    res.json(manageable);
  } catch (e) {
    res.status(500).json({ error: 'Failed to load guilds' });
  }
});

app.get('/api/guild/:guildId', requireAuth, requireGuildAccess, async (req, res) => {
  try {
    const data = await botApi(`/api/guild/${req.params.guildId}`);
    res.json(data);
  } catch (e) {
    res.status(502).json({ error: 'Bot offline or guild not found. Is Vortex running?' });
  }
});

app.get('/api/guild/:guildId/settings', requireAuth, requireGuildAccess, async (req, res) => {
  try {
    const settings = await botApi(`/api/guild/${req.params.guildId}/settings`);
    res.json(settings);
  } catch (e) {
    res.status(502).json({ error: 'Failed to fetch settings' });
  }
});

app.post('/api/guild/:guildId/settings', requireAuth, requireGuildAccess, async (req, res) => {
  try {
    const result = await botApi(`/api/guild/${req.params.guildId}/settings`, {
      method: 'POST',
      body: JSON.stringify(req.body)
    });
    res.json(result);
  } catch (e) {
    res.status(502).json({ error: 'Failed to update settings' });
  }
});

app.get('/api/guild/:guildId/stats', requireAuth, requireGuildAccess, async (req, res) => {
  try {
    const data = await botApi(`/api/guild/${req.params.guildId}`);
    res.json(data.stats || {});
  } catch (e) {
    res.status(502).json({ error: 'Failed to fetch stats' });
  }
});

app.get('/api/bot/health', async (req, res) => {
  try {
    const health = await botApi('/api/health');
    res.json(health);
  } catch {
    res.json({ status: 'offline' });
  }
});

app.get('/api/bot/invite', (req, res) => {
  const url = `https://discord.com/api/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`;
  res.json({ url });
});

// Owner routes
app.get('/api/owner/stats', requireAuth, async (req, res) => {
  if (!req.session.isOwner) return res.status(403).json({ error: 'Owner only' });
  try {
    const stats = await botApi('/api/owner/stats', {
      headers: { 'x-owner-id': OWNER_ID }
    });
    res.json(stats);
  } catch (e) {
    res.status(502).json({ error: 'Bot offline' });
  }
});

// ============================================================
// SPA FALLBACK
// ============================================================
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🌐 Vortex.gg Dashboard running on http://localhost:${PORT}`);
  console.log(`🔐 OAuth redirect: ${REDIRECT_URI}`);
  console.log(`🔌 Bot API: ${BOT_API_URL}\n`);
});
