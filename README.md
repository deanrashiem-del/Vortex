# Vortex.gg — Dashboard

Professional web dashboard for the **Vortex** Discord bot.

**Tagline:** One Bot. Everything You Need.

## Features

- Discord OAuth2 login
- Server selection (only servers you can manage)
- Live settings sync with the Vortex bot via secure API
- Overview statistics
- Configuration pages for AutoMod, Tickets, Welcome, Leveling, Economy, Security, and more
- Fully responsive (mobile, tablet, desktop)
- Dark Discord-style UI with purple/violet branding

## Setup

1. Create a Discord Application at https://discord.com/developers/applications
2. Under **OAuth2 → Redirects**, add:
   ```
   http://localhost:3000/auth/callback
   ```
   (and your production URL when deploying)
3. Copy the **Client ID** and **Client Secret**
4. Create `.env`:

```
PORT=3000
CLIENT_ID=YOUR_CLIENT_ID
CLIENT_SECRET=YOUR_CLIENT_SECRET
REDIRECT_URI=http://localhost:3000/auth/callback
SESSION_SECRET=generate_a_long_random_string
BOT_API_URL=http://localhost:3001
BOT_API_SECRET=must_match_the_bot_API_SECRET
OWNER_ID=YOUR_DISCORD_USER_ID
```

5. Install & run:

```bash
npm install
node server.js
```

6. Make sure the Vortex **bot** is also running (`node index.js` in the Vortex folder) so the API is available.

7. Open http://localhost:3000

## Architecture

```
Browser → Vortex.gg (Express + OAuth)
              ↓
         Secure API (shared secret)
              ↓
         Vortex Bot (discord.js + local JSON)
              ↓
           Discord
```

- Bot tokens and client secrets never reach the browser.
- Permission checks ensure users can only manage servers where they have Manage Guild / Administrator.
- Settings changes on the dashboard are pushed to the bot and written to the flat JSON files.

## Mobile

The dashboard collapses the sidebar into a hamburger menu on small screens and uses touch-friendly controls.

## License

MIT
