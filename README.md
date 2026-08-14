# Vortex — The Ultimate Discord Bot

**One Bot. Everything You Need.**

Vortex is a powerful, all-in-one Discord management bot with a professional web dashboard at [Vortex.gg](https://vortex.gg).

## Features

- **Moderation** — Ban, kick, timeout, warn, purge, lock, roles, cases, and more
- **Tickets** — Panels, buttons, dropdowns, claim, transcripts, statistics
- **AutoMod** — Anti-spam, anti-invite, anti-link, raid protection, and more
- **Logging** — Comprehensive event logging to dedicated channels
- **Welcome** — Custom messages, embeds, auto-roles, member counters
- **Reaction Roles** — Buttons, dropdowns, reactions
- **Giveaways** — Full giveaway system with requirements and rerolls
- **Leveling** — XP, ranks, leaderboards, level roles
- **Economy** — Coins, daily, work, shop
- **Suggestions** — Voting, approve/deny workflow
- **Applications** — Custom staff applications
- **Custom Commands** — Create your own commands
- **Security** — Anti-raid, mass-action protection
- **And much more**

## Requirements

- Node.js 18 or higher
- A Discord Bot Token and Client ID

## Installation

1. Create a Discord Application at [Discord Developer Portal](https://discord.com/developers/applications)
2. Create a Bot under the application
3. Copy the **Bot Token**
4. Copy the **Application (Client) ID**
5. Enable **Privileged Gateway Intents**:
   - Server Members Intent
   - Message Content Intent
6. Clone or download this repository
7. Create a `.env` file in the root:

```
TOKEN=YOUR_BOT_TOKEN
CLIENT_ID=YOUR_CLIENT_ID
OWNER_ID=YOUR_DISCORD_USER_ID
API_PORT=3001
API_SECRET=change_this_to_a_long_random_secret_key
DASHBOARD_URL=http://localhost:3000
```

8. Install dependencies:

```bash
npm install
```

9. Start the bot:

```bash
node index.js
```

10. Invite Vortex to your server using the invite link generated in the console (or use the dashboard).

11. Run `/setup` in your server to begin configuration.

## File Structure (Flat — Mobile Friendly)

```
Vortex/
├── index.js              # Main bot + API
├── package.json
├── package-lock.json
├── .env                  # Your secrets (never share)
├── README.md
├── data.json             # Global bot data
├── guilds.json           # Guild list & basic info
├── settings.json         # Per-guild settings
├── warnings.json         # Warning cases
├── tickets.json          # Ticket data
├── giveaways.json        # Active giveaways
├── levels.json           # XP & levels
├── economy.json          # Economy balances
├── applications.json     # Application forms & submissions
├── suggestions.json      # Suggestions
├── customcommands.json   # Custom commands
├── reactionroles.json    # Reaction role panels
└── transcripts.json      # Ticket transcripts
```

**No nested folders.** Easy to edit from a mobile phone.

## Dashboard

The companion dashboard is located in the `Vortex.gg` folder.

See the dashboard README for setup instructions (Discord OAuth, etc.).

The bot exposes a secure local API that the dashboard connects to.

## Commands Overview

Use `/help` in Discord for an interactive help menu.

### Moderation
`/ban` `/unban` `/kick` `/timeout` `/untimeout` `/warn` `/unwarn` `/warnings` `/purge` `/slowmode` `/lock` `/unlock` `/hide` `/unhide` `/nickname` `/role` `/addrole` `/removerole` `/massrole` `/softban` `/deafen` `/move` `/voicekick`

### Tickets
`/ticket setup` `/ticket panel` `/ticket close` `/ticket reopen` `/ticket delete` `/ticket claim` `/ticket unclaim` `/ticket add` `/ticket remove` `/ticket rename` `/ticket lock` `/ticket unlock` `/ticket transcript` `/ticket settings`

### Giveaways
`/giveaway start` `/giveaway end` `/giveaway reroll` `/giveaway pause` `/giveaway resume` `/giveaway list`

### Leveling & Economy
`/level` `/rank` `/leaderboard` `/level settings` `/balance` `/daily` `/weekly` `/work` `/shop` `/buy`

### Utility
`/avatar` `/banner` `/userinfo` `/serverinfo` `/roleinfo` `/channelinfo` `/ping` `/botinfo` `/uptime` `/invite` `/help` `/serverstats` `/afk` `/remind` `/poll create`

### Configuration
`/setup` `/settings` `/settings permissions`

## Multi-Server

Vortex fully supports multiple Discord servers. Each server has independent settings stored in the JSON files.

## Security Notes

- Never share your `.env` file or bot token
- The API uses a secret key for authentication between dashboard and bot
- Only users with Manage Guild (or Administrator) can manage a server via the dashboard
- Bot owner (OWNER_ID) has access to owner-only controls

## License

MIT — Free to use and modify.

---

**Vortex.gg** — One Bot. Everything You Need.
