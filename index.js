/**
 * VORTEX — The Ultimate Discord Bot
 * One Bot. Everything You Need.
 *
 * Flat structure for mobile-friendly management.
 * Local JSON storage only. No external databases.
 *
 * discord.js v14
 */

require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  Collection,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  PermissionFlagsBits,
  ChannelType,
  OverwriteType,
  AuditLogEvent,
  ActivityType,
  REST,
  Routes,
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  AttachmentBuilder
} = require('discord.js');
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ============================================================
// CONFIG & CONSTANTS
// ============================================================
const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const OWNER_ID = process.env.OWNER_ID || '';
const API_PORT = parseInt(process.env.API_PORT || '3001', 10);
const API_SECRET = process.env.API_SECRET || 'vortex-default-secret-change-me';
const DASHBOARD_URL = process.env.DASHBOARD_URL || 'http://localhost:3000';

if (!TOKEN || !CLIENT_ID) {
  console.error('❌ Missing TOKEN or CLIENT_ID in .env');
  process.exit(1);
}

const COLORS = {
  primary: 0x8B5CF6,   // Violet
  success: 0x22C55E,
  error: 0xEF4444,
  warning: 0xF59E0B,
  info: 0x3B82F6,
  dark: 0x1E1B4B
};

const JSON_FILES = [
  'data.json', 'guilds.json', 'settings.json', 'warnings.json',
  'tickets.json', 'giveaways.json', 'levels.json', 'economy.json',
  'applications.json', 'suggestions.json', 'customcommands.json',
  'reactionroles.json', 'transcripts.json', 'cases.json', 'afk.json',
  'sticky.json', 'starboard.json', 'security.json', 'automod.json'
];

// ============================================================
// STORAGE HELPERS (Flat JSON)
// ============================================================
function ensureFile(file, defaultData = {}) {
  const p = path.join(__dirname, file);
  if (!fs.existsSync(p)) {
    fs.writeFileSync(p, JSON.stringify(defaultData, null, 2));
  }
  return p;
}

function load(file) {
  try {
    const p = ensureFile(file);
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    console.error(`Error loading ${file}:`, e.message);
    return {};
  }
}

function save(file, data) {
  try {
    const p = path.join(__dirname, file);
    fs.writeFileSync(p, JSON.stringify(data, null, 2));
    return true;
  } catch (e) {
    console.error(`Error saving ${file}:`, e.message);
    return false;
  }
}

// Initialize all JSON files
JSON_FILES.forEach(f => ensureFile(f, {}));

// ============================================================
// CLIENT SETUP
// ============================================================
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User, Partials.GuildMember]
});

client.commands = new Collection();
client.cooldowns = new Collection();
client.xpCooldowns = new Map();
client.ticketCooldowns = new Map();
client.spamMap = new Map();
client.inviteCache = new Map();

// ============================================================
// GUILD SETTINGS HELPERS
// ============================================================
function getGuildSettings(guildId) {
  const settings = load('settings.json');
  if (!settings[guildId]) {
    settings[guildId] = {
      prefix: '/',
      modLog: null,
      ticketLog: null,
      welcomeChannel: null,
      goodbyeChannel: null,
      welcomeMessage: 'Welcome {user} to **{server}**! You are member #{membercount}.',
      goodbyeMessage: 'Goodbye {username}. We hope to see you again!',
      welcomeEmbed: true,
      autoRoles: [],
      welcomeDM: false,
      mutedRole: null,
      staffRoles: [],
      ticketCategory: null,
      ticketLimit: 3,
      ticketCooldown: 60,
      logChannels: {},
      automod: {
        enabled: true,
        antiSpam: true,
        antiFlood: true,
        antiCaps: true,
        antiMention: true,
        antiInvite: true,
        antiLink: false,
        antiNSFW: true,
        badWords: [],
        blacklist: [],
        actions: { delete: true, warn: false, timeout: false, kick: false, ban: false },
        timeoutDuration: 300,
        maxMentions: 5,
        maxCapsPercent: 70,
        maxEmojis: 10
      },
      leveling: {
        enabled: true,
        xpMin: 15,
        xpMax: 25,
        cooldown: 60,
        levelUpChannel: null,
        levelUpMessage: '🎉 {user} reached **Level {level}**!',
        ignoredChannels: [],
        ignoredRoles: [],
        multipliers: {},
        levelRoles: {}
      },
      economy: {
        enabled: true,
        currency: 'coins',
        dailyAmount: 100,
        weeklyAmount: 500,
        workMin: 50,
        workMax: 150,
        shop: []
      },
      starboard: {
        enabled: false,
        channel: null,
        threshold: 3,
        emoji: '⭐',
        ignoredChannels: []
      },
      security: {
        enabled: true,
        antiMassBan: true,
        antiMassKick: true,
        antiMassRoleDelete: true,
        antiMassChannelDelete: true,
        alertChannel: null
      },
      suggestions: {
        channel: null,
        logChannel: null,
        upvoteEmoji: '👍',
        downvoteEmoji: '👎'
      },
      permissions: {
        commandRoles: {},
        blacklistedRoles: []
      }
    };
    save('settings.json', settings);
  }
  return settings[guildId];
}

function updateGuildSettings(guildId, updates) {
  const settings = load('settings.json');
  settings[guildId] = { ...getGuildSettings(guildId), ...updates };
  save('settings.json', settings);
  return settings[guildId];
}

function getGuildData(guildId) {
  const guilds = load('guilds.json');
  if (!guilds[guildId]) {
    guilds[guildId] = { id: guildId, joinedAt: Date.now(), commandsUsed: 0, modActions: 0 };
    save('guilds.json', guilds);
  }
  return guilds[guildId];
}

// ============================================================
// CASE SYSTEM
// ============================================================
function createCase(guildId, data) {
  const cases = load('cases.json');
  if (!cases[guildId]) cases[guildId] = [];
  const caseId = (cases[guildId].length + 1).toString().padStart(4, '0');
  const entry = {
    id: caseId,
    ...data,
    date: Date.now(),
    guild: guildId
  };
  cases[guildId].push(entry);
  save('cases.json', cases);
  return entry;
}

function getCases(guildId, userId = null) {
  const cases = load('cases.json');
  const list = cases[guildId] || [];
  if (userId) return list.filter(c => c.user === userId);
  return list;
}

// ============================================================
// EMBED HELPERS
// ============================================================
function vortexEmbed(title, description, color = COLORS.primary) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: 'Vortex • One Bot. Everything You Need.' })
    .setTimestamp();
}

function errorEmbed(msg) {
  return vortexEmbed('Error', msg, COLORS.error);
}

function successEmbed(msg) {
  return vortexEmbed('Success', msg, COLORS.success);
}

// ============================================================
// PERMISSION CHECK
// ============================================================
function isStaff(member, guildId) {
  if (!member) return false;
  if (member.id === OWNER_ID) return true;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) return true;
  const settings = getGuildSettings(guildId);
  return (settings.staffRoles || []).some(r => member.roles.cache.has(r));
}

function hasPerm(member, perm) {
  return member.permissions.has(perm) || member.id === OWNER_ID;
}

// ============================================================
// SLASH COMMANDS DEFINITION
// ============================================================
const commands = [
  // ========== MODERATION ==========
  new SlashCommandBuilder().setName('ban').setDescription('Ban a member')
    .addUserOption(o => o.setName('user').setDescription('User to ban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason'))
    .addIntegerOption(o => o.setName('days').setDescription('Delete message days (0-7)').setMinValue(0).setMaxValue(7))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),

  new SlashCommandBuilder().setName('unban').setDescription('Unban a user')
    .addStringOption(o => o.setName('userid').setDescription('User ID to unban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),

  new SlashCommandBuilder().setName('kick').setDescription('Kick a member')
    .addUserOption(o => o.setName('user').setDescription('User to kick').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),

  new SlashCommandBuilder().setName('timeout').setDescription('Timeout a member')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addIntegerOption(o => o.setName('minutes').setDescription('Duration in minutes').setRequired(true).setMinValue(1).setMaxValue(40320))
    .addStringOption(o => o.setName('reason').setDescription('Reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder().setName('untimeout').setDescription('Remove timeout')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder().setName('warn').setDescription('Warn a member')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder().setName('unwarn').setDescription('Remove a warning')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption(o => o.setName('caseid').setDescription('Case ID').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder().setName('warnings').setDescription('View warnings for a user')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true)),

  new SlashCommandBuilder().setName('purge').setDescription('Delete messages')
    .addIntegerOption(o => o.setName('amount').setDescription('Number of messages (1-100)').setRequired(true).setMinValue(1).setMaxValue(100))
    .addUserOption(o => o.setName('user').setDescription('Only delete from this user'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  new SlashCommandBuilder().setName('slowmode').setDescription('Set channel slowmode')
    .addIntegerOption(o => o.setName('seconds').setDescription('Seconds (0 to disable)').setRequired(true).setMinValue(0).setMaxValue(21600))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder().setName('lock').setDescription('Lock the channel')
    .addStringOption(o => o.setName('reason').setDescription('Reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder().setName('unlock').setDescription('Unlock the channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder().setName('hide').setDescription('Hide the channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder().setName('unhide').setDescription('Unhide the channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder().setName('nickname').setDescription('Change a member nickname')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption(o => o.setName('nickname').setDescription('New nickname (empty to reset)'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames),

  new SlashCommandBuilder().setName('addrole').setDescription('Add a role to a member')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),

  new SlashCommandBuilder().setName('removerole').setDescription('Remove a role from a member')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),

  new SlashCommandBuilder().setName('massrole').setDescription('Add/remove a role from many members')
    .addStringOption(o => o.setName('action').setDescription('add or remove').setRequired(true).addChoices({ name: 'Add', value: 'add' }, { name: 'Remove', value: 'remove' }))
    .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder().setName('softban').setDescription('Ban then unban to delete messages')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),

  new SlashCommandBuilder().setName('voicekick').setDescription('Disconnect a user from voice')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.MoveMembers),

  new SlashCommandBuilder().setName('move').setDescription('Move a user to another voice channel')
    .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
    .addChannelOption(o => o.setName('channel').setDescription('Voice channel').setRequired(true).addChannelTypes(ChannelType.GuildVoice))
    .setDefaultMemberPermissions(PermissionFlagsBits.MoveMembers),

  // ========== TICKETS ==========
  new SlashCommandBuilder().setName('ticket').setDescription('Ticket system commands')
    .addSubcommand(s => s.setName('setup').setDescription('Setup ticket system')
      .addChannelOption(o => o.setName('category').setDescription('Ticket category').addChannelTypes(ChannelType.GuildCategory).setRequired(true))
      .addChannelOption(o => o.setName('log').setDescription('Ticket log channel').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('panel').setDescription('Send a ticket panel')
      .addStringOption(o => o.setName('type').setDescription('Panel type').addChoices(
        { name: 'Buttons', value: 'buttons' },
        { name: 'Dropdown', value: 'dropdown' }
      ).setRequired(true))
      .addStringOption(o => o.setName('title').setDescription('Panel title'))
      .addStringOption(o => o.setName('description').setDescription('Panel description')))
    .addSubcommand(s => s.setName('close').setDescription('Close the current ticket')
      .addStringOption(o => o.setName('reason').setDescription('Reason')))
    .addSubcommand(s => s.setName('reopen').setDescription('Reopen a closed ticket'))
    .addSubcommand(s => s.setName('delete').setDescription('Delete the ticket channel'))
    .addSubcommand(s => s.setName('claim').setDescription('Claim this ticket'))
    .addSubcommand(s => s.setName('unclaim').setDescription('Unclaim this ticket'))
    .addSubcommand(s => s.setName('add').setDescription('Add a user to the ticket')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a user from the ticket')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('rename').setDescription('Rename the ticket')
      .addStringOption(o => o.setName('name').setDescription('New name').setRequired(true)))
    .addSubcommand(s => s.setName('lock').setDescription('Lock the ticket'))
    .addSubcommand(s => s.setName('unlock').setDescription('Unlock the ticket'))
    .addSubcommand(s => s.setName('transcript').setDescription('Generate a transcript'))
    .addSubcommand(s => s.setName('settings').setDescription('View ticket settings')),

  // ========== GIVEAWAYS ==========
  new SlashCommandBuilder().setName('giveaway').setDescription('Giveaway commands')
    .addSubcommand(s => s.setName('start').setDescription('Start a giveaway')
      .addStringOption(o => o.setName('prize').setDescription('Prize').setRequired(true))
      .addStringOption(o => o.setName('duration').setDescription('Duration (e.g. 1h, 1d, 30m)').setRequired(true))
      .addIntegerOption(o => o.setName('winners').setDescription('Number of winners').setMinValue(1).setMaxValue(20))
      .addRoleOption(o => o.setName('required_role').setDescription('Required role'))
      .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('end').setDescription('End a giveaway early')
      .addStringOption(o => o.setName('messageid').setDescription('Giveaway message ID').setRequired(true)))
    .addSubcommand(s => s.setName('reroll').setDescription('Reroll winners')
      .addStringOption(o => o.setName('messageid').setDescription('Giveaway message ID').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List active giveaways')),

  // ========== LEVELING ==========
  new SlashCommandBuilder().setName('level').setDescription('Check your or someone else\'s level')
    .addUserOption(o => o.setName('user').setDescription('User')),
  new SlashCommandBuilder().setName('rank').setDescription('View rank card')
    .addUserOption(o => o.setName('user').setDescription('User')),
  new SlashCommandBuilder().setName('leaderboard').setDescription('XP Leaderboard')
    .addStringOption(o => o.setName('type').setDescription('Type').addChoices(
      { name: 'XP / Levels', value: 'xp' },
      { name: 'Economy', value: 'economy' }
    )),

  // ========== ECONOMY ==========
  new SlashCommandBuilder().setName('balance').setDescription('Check balance')
    .addUserOption(o => o.setName('user').setDescription('User')),
  new SlashCommandBuilder().setName('daily').setDescription('Claim daily reward'),
  new SlashCommandBuilder().setName('weekly').setDescription('Claim weekly reward'),
  new SlashCommandBuilder().setName('work').setDescription('Work for coins'),
  new SlashCommandBuilder().setName('shop').setDescription('View the shop'),
  new SlashCommandBuilder().setName('buy').setDescription('Buy an item from the shop')
    .addStringOption(o => o.setName('item').setDescription('Item name').setRequired(true)),

  // ========== UTILITY ==========
  new SlashCommandBuilder().setName('avatar').setDescription('Get user avatar')
    .addUserOption(o => o.setName('user').setDescription('User')),
  new SlashCommandBuilder().setName('banner').setDescription('Get user banner')
    .addUserOption(o => o.setName('user').setDescription('User')),
  new SlashCommandBuilder().setName('userinfo').setDescription('User information')
    .addUserOption(o => o.setName('user').setDescription('User')),
  new SlashCommandBuilder().setName('serverinfo').setDescription('Server information'),
  new SlashCommandBuilder().setName('roleinfo').setDescription('Role information')
    .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)),
  new SlashCommandBuilder().setName('channelinfo').setDescription('Channel information')
    .addChannelOption(o => o.setName('channel').setDescription('Channel')),
  new SlashCommandBuilder().setName('ping').setDescription('Bot latency'),
  new SlashCommandBuilder().setName('botinfo').setDescription('Vortex bot information'),
  new SlashCommandBuilder().setName('uptime').setDescription('Bot uptime'),
  new SlashCommandBuilder().setName('invite').setDescription('Invite Vortex'),
  new SlashCommandBuilder().setName('help').setDescription('Interactive help menu'),
  new SlashCommandBuilder().setName('serverstats').setDescription('Server statistics'),
  new SlashCommandBuilder().setName('afk').setDescription('Set AFK status')
    .addStringOption(o => o.setName('reason').setDescription('AFK reason')),
  new SlashCommandBuilder().setName('poll').setDescription('Create a poll')
    .addSubcommand(s => s.setName('create').setDescription('Create a poll')
      .addStringOption(o => o.setName('question').setDescription('Question').setRequired(true))
      .addStringOption(o => o.setName('options').setDescription('Options separated by | (max 10)').setRequired(true))
      .addIntegerOption(o => o.setName('duration').setDescription('Minutes until end').setMinValue(1).setMaxValue(10080))),

  // ========== SETUP ==========
  new SlashCommandBuilder().setName('setup').setDescription('Interactive setup wizard for Vortex')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName('settings').setDescription('View or edit server settings')
    .addSubcommand(s => s.setName('view').setDescription('View current settings'))
    .addSubcommand(s => s.setName('permissions').setDescription('Manage command permissions'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  // ========== SUGGESTIONS ==========
  new SlashCommandBuilder().setName('suggest').setDescription('Submit a suggestion')
    .addStringOption(o => o.setName('suggestion').setDescription('Your suggestion').setRequired(true)),

  // ========== CUSTOM COMMANDS (admin create via dashboard or advanced) ==========
  new SlashCommandBuilder().setName('customcommand').setDescription('Manage custom commands')
    .addSubcommand(s => s.setName('create').setDescription('Create a custom command')
      .addStringOption(o => o.setName('name').setDescription('Command name').setRequired(true))
      .addStringOption(o => o.setName('response').setDescription('Response text').setRequired(true)))
    .addSubcommand(s => s.setName('delete').setDescription('Delete a custom command')
      .addStringOption(o => o.setName('name').setDescription('Command name').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List custom commands'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  // ========== EMBED ==========
  new SlashCommandBuilder().setName('embed').setDescription('Create a custom embed')
    .addStringOption(o => o.setName('title').setDescription('Title'))
    .addStringOption(o => o.setName('description').setDescription('Description'))
    .addStringOption(o => o.setName('color').setDescription('Hex color (e.g. #8B5CF6)'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
];

// ============================================================
// REGISTER COMMANDS
// ============================================================
async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  try {
    console.log('🔄 Registering slash commands...');
    await rest.put(Routes.applicationCommands(CLIENT_ID), {
      body: commands.map(c => c.toJSON())
    });
    console.log('✅ Slash commands registered globally.');
  } catch (e) {
    console.error('Failed to register commands:', e);
  }
}

// ============================================================
// LOGGING HELPER
// ============================================================
async function sendLog(guild, type, embed) {
  try {
    const settings = getGuildSettings(guild.id);
    const channelId = settings.logChannels?.[type] || settings.modLog;
    if (!channelId) return;
    const channel = guild.channels.cache.get(channelId);
    if (channel) await channel.send({ embeds: [embed] });
  } catch (e) { /* silent */ }
}

// ============================================================
// COMMAND HANDLERS
// ============================================================
async function handleInteraction(interaction) {
  if (!interaction.isChatInputCommand() && !interaction.isButton() && !interaction.isStringSelectMenu() && !interaction.isModalSubmit()) return;

  // Buttons & Selects
  if (interaction.isButton() || interaction.isStringSelectMenu()) {
    return handleComponents(interaction);
  }

  if (interaction.isModalSubmit()) {
    return handleModal(interaction);
  }

  const { commandName, options, guild, member, user, channel } = interaction;
  if (!guild) {
    return interaction.reply({ content: 'This command only works in servers.', ephemeral: true });
  }

  // Increment usage
  const gData = getGuildData(guild.id);
  gData.commandsUsed = (gData.commandsUsed || 0) + 1;
  const guilds = load('guilds.json');
  guilds[guild.id] = gData;
  save('guilds.json', guilds);

  try {
    // ---------- MODERATION ----------
    if (commandName === 'ban') {
      if (!hasPerm(member, PermissionFlagsBits.BanMembers)) return interaction.reply({ embeds: [errorEmbed('Missing Ban Members permission.')], ephemeral: true });
      const target = options.getUser('user');
      const reason = options.getString('reason') || 'No reason provided';
      const days = options.getInteger('days') || 0;
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      if (targetMember && !targetMember.bannable) return interaction.reply({ embeds: [errorEmbed('I cannot ban this user.')], ephemeral: true });
      await guild.members.ban(target.id, { deleteMessageSeconds: days * 86400, reason: `${user.tag}: ${reason}` });
      const c = createCase(guild.id, { user: target.id, moderator: user.id, action: 'BAN', reason });
      gData.modActions = (gData.modActions || 0) + 1;
      save('guilds.json', { ...load('guilds.json'), [guild.id]: gData });
      await interaction.reply({ embeds: [successEmbed(`Banned **${target.tag}**\nReason: ${reason}\nCase: \`#${c.id}\``)] });
      await sendLog(guild, 'moderation', vortexEmbed('Member Banned', `**User:** ${target.tag} (${target.id})\n**Moderator:** ${user.tag}\n**Reason:** ${reason}\n**Case:** #${c.id}`, COLORS.error));
    }

    else if (commandName === 'unban') {
      if (!hasPerm(member, PermissionFlagsBits.BanMembers)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const userid = options.getString('userid');
      const reason = options.getString('reason') || 'No reason';
      await guild.members.unban(userid, reason);
      const c = createCase(guild.id, { user: userid, moderator: user.id, action: 'UNBAN', reason });
      await interaction.reply({ embeds: [successEmbed(`Unbanned \`${userid}\`\nCase: \`#${c.id}\``)] });
    }

    else if (commandName === 'kick') {
      if (!hasPerm(member, PermissionFlagsBits.KickMembers)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const reason = options.getString('reason') || 'No reason';
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      if (!targetMember || !targetMember.kickable) return interaction.reply({ embeds: [errorEmbed('Cannot kick this user.')], ephemeral: true });
      await targetMember.kick(`${user.tag}: ${reason}`);
      const c = createCase(guild.id, { user: target.id, moderator: user.id, action: 'KICK', reason });
      await interaction.reply({ embeds: [successEmbed(`Kicked **${target.tag}**\nCase: \`#${c.id}\``)] });
      await sendLog(guild, 'moderation', vortexEmbed('Member Kicked', `**User:** ${target.tag}\n**Moderator:** ${user.tag}\n**Reason:** ${reason}`, COLORS.warning));
    }

    else if (commandName === 'timeout') {
      if (!hasPerm(member, PermissionFlagsBits.ModerateMembers)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const minutes = options.getInteger('minutes');
      const reason = options.getString('reason') || 'No reason';
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      if (!targetMember || !targetMember.moderatable) return interaction.reply({ embeds: [errorEmbed('Cannot timeout this user.')], ephemeral: true });
      await targetMember.timeout(minutes * 60 * 1000, reason);
      const c = createCase(guild.id, { user: target.id, moderator: user.id, action: 'TIMEOUT', reason, duration: minutes });
      await interaction.reply({ embeds: [successEmbed(`Timed out **${target.tag}** for ${minutes} minutes\nCase: \`#${c.id}\``)] });
    }

    else if (commandName === 'untimeout') {
      if (!hasPerm(member, PermissionFlagsBits.ModerateMembers)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      if (!targetMember) return interaction.reply({ embeds: [errorEmbed('User not found.')], ephemeral: true });
      await targetMember.timeout(null);
      await interaction.reply({ embeds: [successEmbed(`Removed timeout from **${target.tag}**`)] });
    }

    else if (commandName === 'warn') {
      if (!hasPerm(member, PermissionFlagsBits.ModerateMembers)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const reason = options.getString('reason');
      const warnings = load('warnings.json');
      if (!warnings[guild.id]) warnings[guild.id] = {};
      if (!warnings[guild.id][target.id]) warnings[guild.id][target.id] = [];
      const c = createCase(guild.id, { user: target.id, moderator: user.id, action: 'WARN', reason });
      warnings[guild.id][target.id].push({ caseId: c.id, reason, moderator: user.id, date: Date.now() });
      save('warnings.json', warnings);
      await interaction.reply({ embeds: [successEmbed(`Warned **${target.tag}**\nReason: ${reason}\nCase: \`#${c.id}\``)] });
      try {
        await target.send({ embeds: [vortexEmbed('You were warned', `**Server:** ${guild.name}\n**Reason:** ${reason}\n**Moderator:** ${user.tag}`, COLORS.warning)] });
      } catch (_) {}
    }

    else if (commandName === 'unwarn') {
      if (!hasPerm(member, PermissionFlagsBits.ModerateMembers)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const caseId = options.getString('caseid');
      const warnings = load('warnings.json');
      if (!warnings[guild.id]?.[target.id]) return interaction.reply({ embeds: [errorEmbed('No warnings found.')], ephemeral: true });
      const before = warnings[guild.id][target.id].length;
      warnings[guild.id][target.id] = warnings[guild.id][target.id].filter(w => w.caseId !== caseId);
      if (warnings[guild.id][target.id].length === before) return interaction.reply({ embeds: [errorEmbed('Case ID not found.')], ephemeral: true });
      save('warnings.json', warnings);
      await interaction.reply({ embeds: [successEmbed(`Removed warning \`#${caseId}\` from **${target.tag}**`)] });
    }

    else if (commandName === 'warnings') {
      const target = options.getUser('user');
      const warnings = load('warnings.json');
      const list = warnings[guild.id]?.[target.id] || [];
      if (!list.length) return interaction.reply({ embeds: [vortexEmbed('Warnings', `**${target.tag}** has no warnings.`, COLORS.info)] });
      const desc = list.map(w => `\`#${w.caseId}\` — ${w.reason} (<t:${Math.floor(w.date / 1000)}:R>)`).join('\n');
      await interaction.reply({ embeds: [vortexEmbed(`Warnings for ${target.tag}`, desc, COLORS.warning)] });
    }

    else if (commandName === 'purge') {
      if (!hasPerm(member, PermissionFlagsBits.ManageMessages)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const amount = options.getInteger('amount');
      const targetUser = options.getUser('user');
      await interaction.deferReply({ ephemeral: true });
      let deleted;
      if (targetUser) {
        const messages = await channel.messages.fetch({ limit: 100 });
        const filtered = messages.filter(m => m.author.id === targetUser.id).first(amount);
        deleted = await channel.bulkDelete(filtered, true);
      } else {
        deleted = await channel.bulkDelete(amount, true);
      }
      await interaction.editReply({ embeds: [successEmbed(`Deleted **${deleted.size}** messages.`)] });
    }

    else if (commandName === 'slowmode') {
      if (!hasPerm(member, PermissionFlagsBits.ManageChannels)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const seconds = options.getInteger('seconds');
      await channel.setRateLimitPerUser(seconds);
      await interaction.reply({ embeds: [successEmbed(seconds === 0 ? 'Slowmode disabled.' : `Slowmode set to **${seconds}** seconds.`)] });
    }

    else if (commandName === 'lock') {
      if (!hasPerm(member, PermissionFlagsBits.ManageChannels)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false });
      await interaction.reply({ embeds: [successEmbed('Channel locked.')] });
    }

    else if (commandName === 'unlock') {
      if (!hasPerm(member, PermissionFlagsBits.ManageChannels)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: null });
      await interaction.reply({ embeds: [successEmbed('Channel unlocked.')] });
    }

    else if (commandName === 'hide') {
      if (!hasPerm(member, PermissionFlagsBits.ManageChannels)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      await channel.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: false });
      await interaction.reply({ embeds: [successEmbed('Channel hidden.')] });
    }

    else if (commandName === 'unhide') {
      if (!hasPerm(member, PermissionFlagsBits.ManageChannels)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      await channel.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: null });
      await interaction.reply({ embeds: [successEmbed('Channel unhidden.')] });
    }

    else if (commandName === 'nickname') {
      if (!hasPerm(member, PermissionFlagsBits.ManageNicknames)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const nick = options.getString('nickname') || null;
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      if (!targetMember) return interaction.reply({ embeds: [errorEmbed('User not found.')], ephemeral: true });
      await targetMember.setNickname(nick);
      await interaction.reply({ embeds: [successEmbed(nick ? `Nickname set to **${nick}**` : 'Nickname reset.')] });
    }

    else if (commandName === 'addrole') {
      if (!hasPerm(member, PermissionFlagsBits.ManageRoles)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const role = options.getRole('role');
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      if (!targetMember) return interaction.reply({ embeds: [errorEmbed('User not found.')], ephemeral: true });
      await targetMember.roles.add(role);
      await interaction.reply({ embeds: [successEmbed(`Added **${role.name}** to **${target.tag}**`)] });
    }

    else if (commandName === 'removerole') {
      if (!hasPerm(member, PermissionFlagsBits.ManageRoles)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const role = options.getRole('role');
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      if (!targetMember) return interaction.reply({ embeds: [errorEmbed('User not found.')], ephemeral: true });
      await targetMember.roles.remove(role);
      await interaction.reply({ embeds: [successEmbed(`Removed **${role.name}** from **${target.tag}**`)] });
    }

    else if (commandName === 'massrole') {
      if (!hasPerm(member, PermissionFlagsBits.Administrator)) return interaction.reply({ embeds: [errorEmbed('Administrator required.')], ephemeral: true });
      const action = options.getString('action');
      const role = options.getRole('role');
      await interaction.deferReply();
      const members = await guild.members.fetch();
      let count = 0;
      for (const [, m] of members) {
        if (m.user.bot) continue;
        try {
          if (action === 'add' && !m.roles.cache.has(role.id)) {
            await m.roles.add(role);
            count++;
          } else if (action === 'remove' && m.roles.cache.has(role.id)) {
            await m.roles.remove(role);
            count++;
          }
        } catch (_) {}
      }
      await interaction.editReply({ embeds: [successEmbed(`${action === 'add' ? 'Added' : 'Removed'} **${role.name}** for **${count}** members.`)] });
    }

    else if (commandName === 'softban') {
      if (!hasPerm(member, PermissionFlagsBits.BanMembers)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const reason = options.getString('reason') || 'Softban';
      await guild.members.ban(target.id, { deleteMessageSeconds: 604800, reason });
      await guild.members.unban(target.id, 'Softban complete');
      const c = createCase(guild.id, { user: target.id, moderator: user.id, action: 'SOFTBAN', reason });
      await interaction.reply({ embeds: [successEmbed(`Softbanned **${target.tag}**\nCase: \`#${c.id}\``)] });
    }

    else if (commandName === 'voicekick') {
      if (!hasPerm(member, PermissionFlagsBits.MoveMembers)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      if (!targetMember?.voice?.channel) return interaction.reply({ embeds: [errorEmbed('User is not in a voice channel.')], ephemeral: true });
      await targetMember.voice.disconnect();
      await interaction.reply({ embeds: [successEmbed(`Disconnected **${target.tag}** from voice.`)] });
    }

    else if (commandName === 'move') {
      if (!hasPerm(member, PermissionFlagsBits.MoveMembers)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const target = options.getUser('user');
      const dest = options.getChannel('channel');
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      if (!targetMember?.voice?.channel) return interaction.reply({ embeds: [errorEmbed('User is not in a voice channel.')], ephemeral: true });
      await targetMember.voice.setChannel(dest);
      await interaction.reply({ embeds: [successEmbed(`Moved **${target.tag}** to **${dest.name}**`)] });
    }

    // ---------- TICKETS ----------
    else if (commandName === 'ticket') {
      const sub = options.getSubcommand();
      const tickets = load('tickets.json');
      if (!tickets[guild.id]) tickets[guild.id] = { open: {}, panels: [], counter: 0 };

      if (sub === 'setup') {
        if (!hasPerm(member, PermissionFlagsBits.Administrator)) return interaction.reply({ embeds: [errorEmbed('Administrator required.')], ephemeral: true });
        const category = options.getChannel('category');
        const log = options.getChannel('log');
        updateGuildSettings(guild.id, { ticketCategory: category.id, ticketLog: log?.id || null });
        await interaction.reply({ embeds: [successEmbed(`Ticket system configured.\nCategory: **${category.name}**\nLog: ${log ? log.name : 'None'}`)] });
      }

      else if (sub === 'panel') {
        if (!hasPerm(member, PermissionFlagsBits.ManageGuild)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
        const type = options.getString('type');
        const title = options.getString('title') || 'Support Tickets';
        const description = options.getString('description') || 'Click a button below to open a ticket.';

        const embed = vortexEmbed(title, description, COLORS.primary);

        if (type === 'buttons') {
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('ticket_support').setLabel('Support').setStyle(ButtonStyle.Primary).setEmoji('🎫'),
            new ButtonBuilder().setCustomId('ticket_report').setLabel('Report').setStyle(ButtonStyle.Danger).setEmoji('🚨'),
            new ButtonBuilder().setCustomId('ticket_other').setLabel('Other').setStyle(ButtonStyle.Secondary).setEmoji('💬')
          );
          await channel.send({ embeds: [embed], components: [row] });
        } else {
          const select = new StringSelectMenuBuilder()
            .setCustomId('ticket_select')
            .setPlaceholder('Select ticket type...')
            .addOptions(
              { label: 'Support', value: 'support', emoji: '🎫' },
              { label: 'Report', value: 'report', emoji: '🚨' },
              { label: 'Purchase', value: 'purchase', emoji: '🛒' },
              { label: 'Application', value: 'application', emoji: '📝' },
              { label: 'Partnership', value: 'partnership', emoji: '🤝' }
            );
          const row = new ActionRowBuilder().addComponents(select);
          await channel.send({ embeds: [embed], components: [row] });
        }
        await interaction.reply({ embeds: [successEmbed('Ticket panel sent.')], ephemeral: true });
      }

      else if (['close', 'reopen', 'delete', 'claim', 'unclaim', 'add', 'remove', 'rename', 'lock', 'unlock', 'transcript', 'settings'].includes(sub)) {
        const ticketData = Object.entries(tickets[guild.id].open || {}).find(([, t]) => t.channelId === channel.id);
        if (!ticketData && sub !== 'settings') {
          return interaction.reply({ embeds: [errorEmbed('This is not a ticket channel.')], ephemeral: true });
        }
        const [ticketId, ticket] = ticketData || [];

        if (sub === 'close') {
          if (!isStaff(member, guild.id) && ticket?.opener !== user.id) {
            return interaction.reply({ embeds: [errorEmbed('Only staff or the ticket opener can close.')], ephemeral: true });
          }
          ticket.status = 'closed';
          ticket.closedAt = Date.now();
          ticket.closedBy = user.id;
          tickets[guild.id].open[ticketId] = ticket;
          save('tickets.json', tickets);
          await channel.permissionOverwrites.edit(ticket.opener, { SendMessages: false });
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('ticket_reopen').setLabel('Reopen').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId('ticket_delete').setLabel('Delete').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId('ticket_transcript').setLabel('Transcript').setStyle(ButtonStyle.Secondary)
          );
          await interaction.reply({ embeds: [vortexEmbed('Ticket Closed', `Closed by ${user.tag}`, COLORS.warning)], components: [row] });
        }

        else if (sub === 'claim') {
          if (!isStaff(member, guild.id)) return interaction.reply({ embeds: [errorEmbed('Staff only.')], ephemeral: true });
          ticket.claimedBy = user.id;
          tickets[guild.id].open[ticketId] = ticket;
          save('tickets.json', tickets);
          await interaction.reply({ embeds: [successEmbed(`Ticket claimed by **${user.tag}**`)] });
        }

        else if (sub === 'unclaim') {
          if (!isStaff(member, guild.id)) return interaction.reply({ embeds: [errorEmbed('Staff only.')], ephemeral: true });
          ticket.claimedBy = null;
          tickets[guild.id].open[ticketId] = ticket;
          save('tickets.json', tickets);
          await interaction.reply({ embeds: [successEmbed('Ticket unclaimed.')] });
        }

        else if (sub === 'add') {
          const addUser = options.getUser('user');
          await channel.permissionOverwrites.edit(addUser.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
          await interaction.reply({ embeds: [successEmbed(`Added **${addUser.tag}** to the ticket.`)] });
        }

        else if (sub === 'remove') {
          const remUser = options.getUser('user');
          await channel.permissionOverwrites.delete(remUser.id);
          await interaction.reply({ embeds: [successEmbed(`Removed **${remUser.tag}** from the ticket.`)] });
        }

        else if (sub === 'rename') {
          const name = options.getString('name').slice(0, 90);
          await channel.setName(name);
          await interaction.reply({ embeds: [successEmbed(`Ticket renamed to **${name}**`)] });
        }

        else if (sub === 'lock') {
          await channel.permissionOverwrites.edit(ticket.opener, { SendMessages: false });
          await interaction.reply({ embeds: [successEmbed('Ticket locked.')] });
        }

        else if (sub === 'unlock') {
          await channel.permissionOverwrites.edit(ticket.opener, { SendMessages: true });
          await interaction.reply({ embeds: [successEmbed('Ticket unlocked.')] });
        }

        else if (sub === 'delete') {
          if (!isStaff(member, guild.id)) return interaction.reply({ embeds: [errorEmbed('Staff only.')], ephemeral: true });
          await interaction.reply({ embeds: [vortexEmbed('Deleting...', 'This channel will be deleted in 5 seconds.', COLORS.error)] });
          // Generate simple transcript
          const messages = await channel.messages.fetch({ limit: 100 });
          const transcript = messages.reverse().map(m => `[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}`).join('\n');
          const transcripts = load('transcripts.json');
          if (!transcripts[guild.id]) transcripts[guild.id] = {};
          transcripts[guild.id][ticketId] = { content: transcript, closedAt: Date.now(), closer: user.id };
          save('transcripts.json', transcripts);
          delete tickets[guild.id].open[ticketId];
          save('tickets.json', tickets);
          setTimeout(() => channel.delete().catch(() => {}), 5000);
        }

        else if (sub === 'transcript') {
          await interaction.deferReply({ ephemeral: true });
          const messages = await channel.messages.fetch({ limit: 100 });
          const text = messages.reverse().map(m => `[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content || '[embed/attachment]'}`).join('\n');
          const buffer = Buffer.from(text, 'utf8');
          const attachment = new AttachmentBuilder(buffer, { name: `transcript-${channel.name}.txt` });
          await interaction.editReply({ content: 'Here is the transcript:', files: [attachment] });
        }

        else if (sub === 'settings') {
          const settings = getGuildSettings(guild.id);
          const embed = vortexEmbed('Ticket Settings', 
            `**Category:** ${settings.ticketCategory ? `<#${settings.ticketCategory}>` : 'Not set'}\n` +
            `**Log Channel:** ${settings.ticketLog ? `<#${settings.ticketLog}>` : 'Not set'}\n` +
            `**Limit per user:** ${settings.ticketLimit || 3}\n` +
            `**Cooldown:** ${settings.ticketCooldown || 60}s`
          );
          await interaction.reply({ embeds: [embed], ephemeral: true });
        }

        else if (sub === 'reopen') {
          if (!isStaff(member, guild.id)) return interaction.reply({ embeds: [errorEmbed('Staff only.')], ephemeral: true });
          ticket.status = 'open';
          ticket.closedAt = null;
          tickets[guild.id].open[ticketId] = ticket;
          save('tickets.json', tickets);
          await channel.permissionOverwrites.edit(ticket.opener, { SendMessages: true });
          await interaction.reply({ embeds: [successEmbed('Ticket reopened.')] });
        }
      }
    }

    // ---------- GIVEAWAYS ----------
    else if (commandName === 'giveaway') {
      const sub = options.getSubcommand();
      const giveaways = load('giveaways.json');
      if (!giveaways[guild.id]) giveaways[guild.id] = {};

      if (sub === 'start') {
        if (!hasPerm(member, PermissionFlagsBits.ManageGuild)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
        const prize = options.getString('prize');
        const durationStr = options.getString('duration');
        const winners = options.getInteger('winners') || 1;
        const reqRole = options.getRole('required_role');
        const gChannel = options.getChannel('channel') || channel;

        const ms = parseDuration(durationStr);
        if (!ms) return interaction.reply({ embeds: [errorEmbed('Invalid duration. Use e.g. 1h, 30m, 2d')], ephemeral: true });

        const endsAt = Date.now() + ms;
        const embed = vortexEmbed('🎉 GIVEAWAY', `**Prize:** ${prize}\n**Winners:** ${winners}\n**Ends:** <t:${Math.floor(endsAt / 1000)}:R>\n\nReact with 🎉 to enter!`, COLORS.primary)
          .setFooter({ text: `Hosted by ${user.tag}` });

        const msg = await gChannel.send({ embeds: [embed] });
        await msg.react('🎉');

        giveaways[guild.id][msg.id] = {
          prize, winners, endsAt, channelId: gChannel.id, messageId: msg.id,
          host: user.id, requiredRole: reqRole?.id || null, entries: [], ended: false
        };
        save('giveaways.json', giveaways);

        // Schedule end
        setTimeout(() => endGiveaway(guild.id, msg.id), ms);

        await interaction.reply({ embeds: [successEmbed(`Giveaway started in ${gChannel}!`)], ephemeral: true });
      }

      else if (sub === 'end') {
        if (!hasPerm(member, PermissionFlagsBits.ManageGuild)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
        const mid = options.getString('messageid');
        await endGiveaway(guild.id, mid);
        await interaction.reply({ embeds: [successEmbed('Giveaway ended.')], ephemeral: true });
      }

      else if (sub === 'reroll') {
        if (!hasPerm(member, PermissionFlagsBits.ManageGuild)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
        const mid = options.getString('messageid');
        const g = giveaways[guild.id]?.[mid];
        if (!g || !g.ended) return interaction.reply({ embeds: [errorEmbed('Giveaway not found or not ended.')], ephemeral: true });
        const channel = await guild.channels.fetch(g.channelId).catch(() => null);
        if (!channel) return interaction.reply({ embeds: [errorEmbed('Channel not found.')], ephemeral: true });
        const msg = await channel.messages.fetch(mid).catch(() => null);
        if (!msg) return;
        const reaction = msg.reactions.cache.get('🎉');
        const users = reaction ? await reaction.users.fetch() : new Map();
        const valid = [...users.keys()].filter(id => id !== client.user.id);
        if (!valid.length) return interaction.reply({ embeds: [errorEmbed('No valid entries.')], ephemeral: true });
        const winners = [];
        for (let i = 0; i < Math.min(g.winners, valid.length); i++) {
          const idx = Math.floor(Math.random() * valid.length);
          winners.push(valid.splice(idx, 1)[0]);
        }
        await channel.send({ content: `🎉 Reroll winners for **${g.prize}**: ${winners.map(id => `<@${id}>`).join(', ')}` });
        await interaction.reply({ embeds: [successEmbed('Rerolled!')], ephemeral: true });
      }

      else if (sub === 'list') {
        const active = Object.values(giveaways[guild.id] || {}).filter(g => !g.ended);
        if (!active.length) return interaction.reply({ embeds: [vortexEmbed('Giveaways', 'No active giveaways.')] });
        const desc = active.map(g => `**${g.prize}** — Ends <t:${Math.floor(g.endsAt / 1000)}:R> — [Jump](https://discord.com/channels/${guild.id}/${g.channelId}/${g.messageId})`).join('\n');
        await interaction.reply({ embeds: [vortexEmbed('Active Giveaways', desc)] });
      }
    }

    // ---------- LEVELING ----------
    else if (commandName === 'level' || commandName === 'rank') {
      const target = options.getUser('user') || user;
      const levels = load('levels.json');
      const data = levels[guild.id]?.[target.id] || { xp: 0, level: 0 };
      const nextXp = levelXpRequired(data.level + 1);
      const embed = vortexEmbed(`${target.username}'s Rank`, 
        `**Level:** ${data.level}\n**XP:** ${data.xp} / ${nextXp}\n**Total XP:** ${data.totalXp || data.xp}`, COLORS.primary)
        .setThumbnail(target.displayAvatarURL());
      await interaction.reply({ embeds: [embed] });
    }

    else if (commandName === 'leaderboard') {
      const type = options.getString('type') || 'xp';
      if (type === 'xp') {
        const levels = load('levels.json');
        const guildLevels = levels[guild.id] || {};
        const sorted = Object.entries(guildLevels)
          .map(([id, d]) => ({ id, ...d }))
          .sort((a, b) => (b.totalXp || b.xp) - (a.totalXp || a.xp))
          .slice(0, 10);
        if (!sorted.length) return interaction.reply({ embeds: [vortexEmbed('Leaderboard', 'No data yet.')] });
        const desc = sorted.map((e, i) => `**${i + 1}.** <@${e.id}> — Level ${e.level} (${e.totalXp || e.xp} XP)`).join('\n');
        await interaction.reply({ embeds: [vortexEmbed('🏆 XP Leaderboard', desc)] });
      } else {
        const economy = load('economy.json');
        const guildEco = economy[guild.id] || {};
        const sorted = Object.entries(guildEco)
          .map(([id, d]) => ({ id, balance: d.balance || 0 }))
          .sort((a, b) => b.balance - a.balance)
          .slice(0, 10);
        if (!sorted.length) return interaction.reply({ embeds: [vortexEmbed('Leaderboard', 'No data yet.')] });
        const desc = sorted.map((e, i) => `**${i + 1}.** <@${e.id}> — ${e.balance} coins`).join('\n');
        await interaction.reply({ embeds: [vortexEmbed('💰 Economy Leaderboard', desc)] });
      }
    }

    // ---------- ECONOMY ----------
    else if (commandName === 'balance') {
      const target = options.getUser('user') || user;
      const economy = load('economy.json');
      const bal = economy[guild.id]?.[target.id]?.balance || 0;
      await interaction.reply({ embeds: [vortexEmbed(`${target.username}'s Balance`, `💰 **${bal}** coins`)] });
    }

    else if (commandName === 'daily') {
      const economy = load('economy.json');
      if (!economy[guild.id]) economy[guild.id] = {};
      if (!economy[guild.id][user.id]) economy[guild.id][user.id] = { balance: 0, lastDaily: 0, lastWeekly: 0 };
      const data = economy[guild.id][user.id];
      const now = Date.now();
      if (now - (data.lastDaily || 0) < 86400000) {
        const remaining = 86400000 - (now - data.lastDaily);
        return interaction.reply({ embeds: [errorEmbed(`You can claim daily again <t:${Math.floor((now + remaining) / 1000)}:R>`)], ephemeral: true });
      }
      const settings = getGuildSettings(guild.id);
      const amount = settings.economy?.dailyAmount || 100;
      data.balance += amount;
      data.lastDaily = now;
      save('economy.json', economy);
      await interaction.reply({ embeds: [successEmbed(`You claimed **${amount}** coins!\nNew balance: **${data.balance}**`)] });
    }

    else if (commandName === 'weekly') {
      const economy = load('economy.json');
      if (!economy[guild.id]) economy[guild.id] = {};
      if (!economy[guild.id][user.id]) economy[guild.id][user.id] = { balance: 0, lastDaily: 0, lastWeekly: 0 };
      const data = economy[guild.id][user.id];
      const now = Date.now();
      if (now - (data.lastWeekly || 0) < 604800000) {
        return interaction.reply({ embeds: [errorEmbed('Weekly reward already claimed. Try again later.')], ephemeral: true });
      }
      const settings = getGuildSettings(guild.id);
      const amount = settings.economy?.weeklyAmount || 500;
      data.balance += amount;
      data.lastWeekly = now;
      save('economy.json', economy);
      await interaction.reply({ embeds: [successEmbed(`You claimed **${amount}** coins!\nNew balance: **${data.balance}**`)] });
    }

    else if (commandName === 'work') {
      const economy = load('economy.json');
      if (!economy[guild.id]) economy[guild.id] = {};
      if (!economy[guild.id][user.id]) economy[guild.id][user.id] = { balance: 0 };
      const settings = getGuildSettings(guild.id);
      const min = settings.economy?.workMin || 50;
      const max = settings.economy?.workMax || 150;
      const amount = Math.floor(Math.random() * (max - min + 1)) + min;
      economy[guild.id][user.id].balance = (economy[guild.id][user.id].balance || 0) + amount;
      save('economy.json', economy);
      const jobs = ['developer', 'designer', 'moderator', 'streamer', 'writer', 'artist'];
      const job = jobs[Math.floor(Math.random() * jobs.length)];
      await interaction.reply({ embeds: [successEmbed(`You worked as a **${job}** and earned **${amount}** coins!`)] });
    }

    else if (commandName === 'shop') {
      const settings = getGuildSettings(guild.id);
      const shop = settings.economy?.shop || [];
      if (!shop.length) return interaction.reply({ embeds: [vortexEmbed('Shop', 'The shop is empty. Admins can add items via the dashboard or settings.')] });
      const desc = shop.map((item, i) => `**${i + 1}. ${item.name}** — ${item.price} coins\n${item.description || ''}`).join('\n\n');
      await interaction.reply({ embeds: [vortexEmbed('🛒 Shop', desc)] });
    }

    else if (commandName === 'buy') {
      const itemName = options.getString('item').toLowerCase();
      const settings = getGuildSettings(guild.id);
      const shop = settings.economy?.shop || [];
      const item = shop.find(i => i.name.toLowerCase() === itemName);
      if (!item) return interaction.reply({ embeds: [errorEmbed('Item not found.')], ephemeral: true });
      const economy = load('economy.json');
      if (!economy[guild.id]) economy[guild.id] = {};
      if (!economy[guild.id][user.id]) economy[guild.id][user.id] = { balance: 0 };
      if (economy[guild.id][user.id].balance < item.price) {
        return interaction.reply({ embeds: [errorEmbed('Insufficient balance.')], ephemeral: true });
      }
      economy[guild.id][user.id].balance -= item.price;
      save('economy.json', economy);
      if (item.roleId) {
        const m = await guild.members.fetch(user.id).catch(() => null);
        if (m) await m.roles.add(item.roleId).catch(() => {});
      }
      await interaction.reply({ embeds: [successEmbed(`You bought **${item.name}** for **${item.price}** coins!`)] });
    }

    // ---------- UTILITY ----------
    else if (commandName === 'avatar') {
      const target = options.getUser('user') || user;
      const embed = vortexEmbed(`${target.username}'s Avatar`, null)
        .setImage(target.displayAvatarURL({ size: 4096 }));
      await interaction.reply({ embeds: [embed] });
    }

    else if (commandName === 'banner') {
      const target = options.getUser('user') || user;
      const fetched = await client.users.fetch(target.id, { force: true });
      if (!fetched.banner) return interaction.reply({ embeds: [errorEmbed('This user has no banner.')], ephemeral: true });
      const embed = vortexEmbed(`${target.username}'s Banner`, null)
        .setImage(fetched.bannerURL({ size: 4096 }));
      await interaction.reply({ embeds: [embed] });
    }

    else if (commandName === 'userinfo') {
      const target = options.getUser('user') || user;
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      const embed = vortexEmbed('User Information', null, COLORS.info)
        .setThumbnail(target.displayAvatarURL())
        .addFields(
          { name: 'User', value: `${target.tag}\n\`${target.id}\``, inline: true },
          { name: 'Created', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:R>`, inline: true },
          { name: 'Joined', value: targetMember ? `<t:${Math.floor(targetMember.joinedTimestamp / 1000)}:R>` : 'N/A', inline: true },
          { name: 'Roles', value: targetMember ? targetMember.roles.cache.filter(r => r.id !== guild.id).map(r => r.toString()).slice(0, 15).join(' ') || 'None' : 'N/A' }
        );
      await interaction.reply({ embeds: [embed] });
    }

    else if (commandName === 'serverinfo') {
      const owner = await guild.fetchOwner();
      const embed = vortexEmbed(guild.name, null, COLORS.primary)
        .setThumbnail(guild.iconURL())
        .addFields(
          { name: 'Owner', value: owner.user.tag, inline: true },
          { name: 'Members', value: `${guild.memberCount}`, inline: true },
          { name: 'Channels', value: `${guild.channels.cache.size}`, inline: true },
          { name: 'Roles', value: `${guild.roles.cache.size}`, inline: true },
          { name: 'Created', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`, inline: true },
          { name: 'Boosts', value: `${guild.premiumSubscriptionCount || 0} (Level ${guild.premiumTier})`, inline: true }
        );
      await interaction.reply({ embeds: [embed] });
    }

    else if (commandName === 'roleinfo') {
      const role = options.getRole('role');
      const embed = vortexEmbed(role.name, null)
        .addFields(
          { name: 'ID', value: role.id, inline: true },
          { name: 'Color', value: role.hexColor, inline: true },
          { name: 'Members', value: `${role.members.size}`, inline: true },
          { name: 'Position', value: `${role.position}`, inline: true },
          { name: 'Mentionable', value: role.mentionable ? 'Yes' : 'No', inline: true },
          { name: 'Hoisted', value: role.hoist ? 'Yes' : 'No', inline: true },
          { name: 'Created', value: `<t:${Math.floor(role.createdTimestamp / 1000)}:R>` }
        );
      await interaction.reply({ embeds: [embed] });
    }

    else if (commandName === 'channelinfo') {
      const ch = options.getChannel('channel') || channel;
      const embed = vortexEmbed(ch.name, null)
        .addFields(
          { name: 'ID', value: ch.id, inline: true },
          { name: 'Type', value: `${ch.type}`, inline: true },
          { name: 'Created', value: `<t:${Math.floor(ch.createdTimestamp / 1000)}:R>`, inline: true }
        );
      await interaction.reply({ embeds: [embed] });
    }

    else if (commandName === 'ping') {
      const sent = await interaction.reply({ content: 'Pinging...', fetchReply: true });
      const roundtrip = sent.createdTimestamp - interaction.createdTimestamp;
      await interaction.editReply({ content: null, embeds: [vortexEmbed('Pong!', `📡 Roundtrip: **${roundtrip}ms**\n💓 Websocket: **${client.ws.ping}ms**`)] });
    }

    else if (commandName === 'botinfo') {
      const embed = vortexEmbed('Vortex Bot Info', null, COLORS.primary)
        .addFields(
          { name: 'Servers', value: `${client.guilds.cache.size}`, inline: true },
          { name: 'Users', value: `${client.guilds.cache.reduce((a, g) => a + g.memberCount, 0)}`, inline: true },
          { name: 'Ping', value: `${client.ws.ping}ms`, inline: true },
          { name: 'Node', value: process.version, inline: true },
          { name: 'discord.js', value: require('discord.js').version, inline: true },
          { name: 'Uptime', value: formatUptime(client.uptime), inline: true }
        )
        .setThumbnail(client.user.displayAvatarURL());
      await interaction.reply({ embeds: [embed] });
    }

    else if (commandName === 'uptime') {
      await interaction.reply({ embeds: [vortexEmbed('Uptime', formatUptime(client.uptime))] });
    }

    else if (commandName === 'invite') {
      const invite = `https://discord.com/api/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`;
      await interaction.reply({ embeds: [vortexEmbed('Invite Vortex', `[Click here to add Vortex to your server](${invite})\n\n**Dashboard:** ${DASHBOARD_URL}`)] });
    }

    else if (commandName === 'help') {
      const row = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('help_menu')
          .setPlaceholder('Choose a category...')
          .addOptions(
            { label: 'Moderation', value: 'mod', emoji: '🛡️' },
            { label: 'Tickets', value: 'tickets', emoji: '🎫' },
            { label: 'Giveaways', value: 'giveaways', emoji: '🎉' },
            { label: 'Leveling & Economy', value: 'level', emoji: '📈' },
            { label: 'Utility', value: 'utility', emoji: '🔧' },
            { label: 'Configuration', value: 'config', emoji: '⚙️' }
          )
      );
      const embed = vortexEmbed('Vortex Help', '**One Bot. Everything You Need.**\n\nSelect a category below to view commands.\n\nDashboard: ' + DASHBOARD_URL, COLORS.primary);
      await interaction.reply({ embeds: [embed], components: [row] });
    }

    else if (commandName === 'serverstats') {
      const online = guild.members.cache.filter(m => m.presence?.status && m.presence.status !== 'offline').size;
      const embed = vortexEmbed('Server Statistics', null)
        .addFields(
          { name: 'Members', value: `${guild.memberCount}`, inline: true },
          { name: 'Online', value: `${online}`, inline: true },
          { name: 'Channels', value: `${guild.channels.cache.size}`, inline: true },
          { name: 'Roles', value: `${guild.roles.cache.size}`, inline: true },
          { name: 'Emojis', value: `${guild.emojis.cache.size}`, inline: true },
          { name: 'Boosts', value: `${guild.premiumSubscriptionCount || 0}`, inline: true }
        );
      await interaction.reply({ embeds: [embed] });
    }

    else if (commandName === 'afk') {
      const reason = options.getString('reason') || 'AFK';
      const afk = load('afk.json');
      if (!afk[guild.id]) afk[guild.id] = {};
      afk[guild.id][user.id] = { reason, since: Date.now() };
      save('afk.json', afk);
      await interaction.reply({ embeds: [successEmbed(`You are now AFK: **${reason}**`)] });
    }

    else if (commandName === 'poll') {
      const sub = options.getSubcommand();
      if (sub === 'create') {
        const question = options.getString('question');
        const opts = options.getString('options').split('|').map(s => s.trim()).filter(Boolean).slice(0, 10);
        if (opts.length < 2) return interaction.reply({ embeds: [errorEmbed('Provide at least 2 options separated by |')], ephemeral: true });
        const duration = options.getInteger('duration');
        const emojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
        const desc = opts.map((o, i) => `${emojis[i]} ${o}`).join('\n');
        const embed = vortexEmbed('📊 ' + question, desc, COLORS.info);
        if (duration) embed.setFooter({ text: `Ends in ${duration} minutes` });
        const msg = await channel.send({ embeds: [embed] });
        for (let i = 0; i < opts.length; i++) await msg.react(emojis[i]);
        await interaction.reply({ embeds: [successEmbed('Poll created!')], ephemeral: true });
        if (duration) {
          setTimeout(async () => {
            const fetched = await msg.fetch().catch(() => null);
            if (!fetched) return;
            const results = opts.map((o, i) => {
              const count = fetched.reactions.cache.get(emojis[i])?.count - 1 || 0;
              return `${emojis[i]} ${o}: **${count}** votes`;
            }).join('\n');
            await msg.reply({ embeds: [vortexEmbed('Poll Ended', `**${question}**\n\n${results}`)] });
          }, duration * 60 * 1000);
        }
      }
    }

    // ---------- SETUP ----------
    else if (commandName === 'setup') {
      if (!hasPerm(member, PermissionFlagsBits.Administrator)) return interaction.reply({ embeds: [errorEmbed('Administrator required.')], ephemeral: true });
      const embed = vortexEmbed('Vortex Setup', 
        'Welcome to **Vortex** setup!\n\n' +
        '1. Use `/ticket setup` to configure tickets\n' +
        '2. Set log channels via `/settings` or the dashboard\n' +
        '3. Configure AutoMod, Welcome, Leveling from **Vortex.gg** dashboard\n' +
        '4. Create a ticket panel with `/ticket panel`\n\n' +
        `**Dashboard:** ${DASHBOARD_URL}\n\n` +
        'Make sure Vortex has **Administrator** or the necessary permissions.'
      );
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setLabel('Open Dashboard').setStyle(ButtonStyle.Link).setURL(DASHBOARD_URL),
        new ButtonBuilder().setLabel('Invite Link').setStyle(ButtonStyle.Link).setURL(`https://discord.com/api/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`)
      );
      await interaction.reply({ embeds: [embed], components: [row] });
    }

    else if (commandName === 'settings') {
      const sub = options.getSubcommand();
      if (sub === 'view') {
        const s = getGuildSettings(guild.id);
        const embed = vortexEmbed('Server Settings', 
          `**Ticket Category:** ${s.ticketCategory ? `<#${s.ticketCategory}>` : 'Not set'}\n` +
          `**Mod Log:** ${s.modLog ? `<#${s.modLog}>` : 'Not set'}\n` +
          `**Welcome Channel:** ${s.welcomeChannel ? `<#${s.welcomeChannel}>` : 'Not set'}\n` +
          `**Leveling:** ${s.leveling?.enabled ? 'Enabled' : 'Disabled'}\n` +
          `**Economy:** ${s.economy?.enabled ? 'Enabled' : 'Disabled'}\n` +
          `**AutoMod:** ${s.automod?.enabled ? 'Enabled' : 'Disabled'}\n\n` +
          `Manage everything on the [Dashboard](${DASHBOARD_URL})`
        );
        await interaction.reply({ embeds: [embed], ephemeral: true });
      } else {
        await interaction.reply({ embeds: [vortexEmbed('Permissions', 'Use the Vortex.gg dashboard to manage detailed command permissions and staff roles.')], ephemeral: true });
      }
    }

    // ---------- SUGGEST ----------
    else if (commandName === 'suggest') {
      const suggestion = options.getString('suggestion');
      const settings = getGuildSettings(guild.id);
      if (!settings.suggestions?.channel) {
        return interaction.reply({ embeds: [errorEmbed('Suggestions channel not configured. Ask an admin to set it up.')], ephemeral: true });
      }
      const sugChannel = guild.channels.cache.get(settings.suggestions.channel);
      if (!sugChannel) return interaction.reply({ embeds: [errorEmbed('Suggestions channel not found.')], ephemeral: true });

      const suggestions = load('suggestions.json');
      if (!suggestions[guild.id]) suggestions[guild.id] = [];
      const id = (suggestions[guild.id].length + 1).toString();
      const embed = vortexEmbed(`Suggestion #${id}`, suggestion, COLORS.info)
        .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
        .setFooter({ text: '👍 Approve • 👎 Deny • 🔍 Review' });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`sug_approve_${id}`).setLabel('Approve').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`sug_deny_${id}`).setLabel('Deny').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`sug_review_${id}`).setLabel('Review').setStyle(ButtonStyle.Primary)
      );

      const msg = await sugChannel.send({ embeds: [embed], components: [row] });
      await msg.react('👍');
      await msg.react('👎');

      suggestions[guild.id].push({ id, content: suggestion, author: user.id, messageId: msg.id, status: 'pending', date: Date.now() });
      save('suggestions.json', suggestions);
      await interaction.reply({ embeds: [successEmbed('Suggestion submitted!')], ephemeral: true });
    }

    // ---------- CUSTOM COMMANDS ----------
    else if (commandName === 'customcommand') {
      const sub = options.getSubcommand();
      const customs = load('customcommands.json');
      if (!customs[guild.id]) customs[guild.id] = {};

      if (sub === 'create') {
        const name = options.getString('name').toLowerCase().replace(/[^a-z0-9]/g, '');
        const response = options.getString('response');
        if (!name) return interaction.reply({ embeds: [errorEmbed('Invalid name.')], ephemeral: true });
        customs[guild.id][name] = { response, createdBy: user.id, createdAt: Date.now() };
        save('customcommands.json', customs);
        await interaction.reply({ embeds: [successEmbed(`Custom command \`/${name}\` created. (Note: for full slash support use the dashboard; this stores the response for future use.)`)] });
      }
      else if (sub === 'delete') {
        const name = options.getString('name').toLowerCase();
        if (!customs[guild.id][name]) return interaction.reply({ embeds: [errorEmbed('Command not found.')], ephemeral: true });
        delete customs[guild.id][name];
        save('customcommands.json', customs);
        await interaction.reply({ embeds: [successEmbed(`Deleted custom command \`${name}\``)] });
      }
      else if (sub === 'list') {
        const list = Object.keys(customs[guild.id] || {});
        await interaction.reply({ embeds: [vortexEmbed('Custom Commands', list.length ? list.map(n => `\`${n}\``).join(', ') : 'None yet.')] });
      }
    }

    // ---------- EMBED ----------
    else if (commandName === 'embed') {
      if (!hasPerm(member, PermissionFlagsBits.ManageMessages)) return interaction.reply({ embeds: [errorEmbed('Missing permission.')], ephemeral: true });
      const title = options.getString('title') || 'Embed';
      const description = options.getString('description') || 'Created with Vortex';
      const colorStr = options.getString('color');
      let color = COLORS.primary;
      if (colorStr) {
        const parsed = parseInt(colorStr.replace('#', ''), 16);
        if (!isNaN(parsed)) color = parsed;
      }
      const embed = new EmbedBuilder().setTitle(title).setDescription(description).setColor(color).setTimestamp();
      await channel.send({ embeds: [embed] });
      await interaction.reply({ embeds: [successEmbed('Embed sent!')], ephemeral: true });
    }

  } catch (err) {
    console.error(`Command error [${commandName}]:`, err);
    const reply = { embeds: [errorEmbed('An error occurred while executing this command.')], ephemeral: true };
    if (interaction.replied || interaction.deferred) await interaction.followUp(reply).catch(() => {});
    else await interaction.reply(reply).catch(() => {});
  }
}

// ============================================================
// COMPONENT HANDLERS (Buttons / Selects)
// ============================================================
async function handleComponents(interaction) {
  const { customId, guild, user, member, channel } = interaction;
  if (!guild) return;

  // Ticket creation
  if (customId.startsWith('ticket_') && !['ticket_reopen', 'ticket_delete', 'ticket_transcript'].includes(customId)) {
    let type = customId.replace('ticket_', '');
    if (interaction.isStringSelectMenu()) type = interaction.values[0];

    const settings = getGuildSettings(guild.id);
    if (!settings.ticketCategory) {
      return interaction.reply({ embeds: [errorEmbed('Ticket system not set up. Ask an admin to run `/ticket setup`.')], ephemeral: true });
    }

    const tickets = load('tickets.json');
    if (!tickets[guild.id]) tickets[guild.id] = { open: {}, counter: 0 };

    // Limit check
    const userTickets = Object.values(tickets[guild.id].open).filter(t => t.opener === user.id && t.status === 'open');
    if (userTickets.length >= (settings.ticketLimit || 3)) {
      return interaction.reply({ embeds: [errorEmbed(`You already have ${userTickets.length} open tickets.`)], ephemeral: true });
    }

    // Cooldown
    const cdKey = `${guild.id}-${user.id}`;
    if (client.ticketCooldowns.has(cdKey)) {
      return interaction.reply({ embeds: [errorEmbed('Please wait before opening another ticket.')], ephemeral: true });
    }
    client.ticketCooldowns.set(cdKey, true);
    setTimeout(() => client.ticketCooldowns.delete(cdKey), (settings.ticketCooldown || 60) * 1000);

    await interaction.deferReply({ ephemeral: true });

    tickets[guild.id].counter = (tickets[guild.id].counter || 0) + 1;
    const ticketId = tickets[guild.id].counter.toString().padStart(4, '0');
    const channelName = `${type}-${user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 90);

    try {
      const overwrites = [
        { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
        { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] }
      ];
      // Add staff roles
      (settings.staffRoles || []).forEach(rid => {
        overwrites.push({ id: rid, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
      });

      const ticketChannel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: settings.ticketCategory,
        permissionOverwrites: overwrites,
        topic: `Ticket #${ticketId} | ${type} | Opener: ${user.id}`
      });

      tickets[guild.id].open[ticketId] = {
        id: ticketId,
        channelId: ticketChannel.id,
        opener: user.id,
        type,
        status: 'open',
        claimedBy: null,
        createdAt: Date.now()
      };
      save('tickets.json', tickets);

      const embed = vortexEmbed(`Ticket #${ticketId} — ${type}`, 
        `Hello ${user}! Support will be with you shortly.\n\nDescribe your issue in detail.`, COLORS.primary);
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ticket_close_btn').setLabel('Close').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('ticket_claim_btn').setLabel('Claim').setStyle(ButtonStyle.Primary)
      );
      await ticketChannel.send({ content: `${user}`, embeds: [embed], components: [row] });

      await interaction.editReply({ embeds: [successEmbed(`Ticket created: ${ticketChannel}`)] });
    } catch (e) {
      console.error('Ticket create error:', e);
      await interaction.editReply({ embeds: [errorEmbed('Failed to create ticket. Check my permissions.')] });
    }
    return;
  }

  // Ticket action buttons
  if (customId === 'ticket_close_btn' || customId === 'ticket_claim_btn' || customId === 'ticket_reopen' || customId === 'ticket_delete' || customId === 'ticket_transcript') {
    const tickets = load('tickets.json');
    const entry = Object.entries(tickets[guild.id]?.open || {}).find(([, t]) => t.channelId === channel.id);
    if (!entry) return interaction.reply({ embeds: [errorEmbed('Not a ticket.')], ephemeral: true });
    const [ticketId, ticket] = entry;

    if (customId === 'ticket_close_btn') {
      ticket.status = 'closed';
      ticket.closedAt = Date.now();
      ticket.closedBy = user.id;
      tickets[guild.id].open[ticketId] = ticket;
      save('tickets.json', tickets);
      await channel.permissionOverwrites.edit(ticket.opener, { SendMessages: false }).catch(() => {});
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ticket_reopen').setLabel('Reopen').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('ticket_delete').setLabel('Delete').setStyle(ButtonStyle.Danger)
      );
      await interaction.reply({ embeds: [vortexEmbed('Ticket Closed', `Closed by ${user.tag}`, COLORS.warning)], components: [row] });
    }
    else if (customId === 'ticket_claim_btn') {
      if (!isStaff(member, guild.id)) return interaction.reply({ embeds: [errorEmbed('Staff only.')], ephemeral: true });
      ticket.claimedBy = user.id;
      tickets[guild.id].open[ticketId] = ticket;
      save('tickets.json', tickets);
      await interaction.reply({ embeds: [successEmbed(`Claimed by ${user.tag}`)] });
    }
    else if (customId === 'ticket_reopen') {
      if (!isStaff(member, guild.id)) return interaction.reply({ embeds: [errorEmbed('Staff only.')], ephemeral: true });
      ticket.status = 'open';
      tickets[guild.id].open[ticketId] = ticket;
      save('tickets.json', tickets);
      await channel.permissionOverwrites.edit(ticket.opener, { SendMessages: true }).catch(() => {});
      await interaction.reply({ embeds: [successEmbed('Ticket reopened.')] });
    }
    else if (customId === 'ticket_delete') {
      if (!isStaff(member, guild.id)) return interaction.reply({ embeds: [errorEmbed('Staff only.')], ephemeral: true });
      await interaction.reply({ embeds: [vortexEmbed('Deleting', 'Channel deletes in 5 seconds...', COLORS.error)] });
      delete tickets[guild.id].open[ticketId];
      save('tickets.json', tickets);
      setTimeout(() => channel.delete().catch(() => {}), 5000);
    }
    return;
  }

  // Help menu
  if (customId === 'help_menu') {
    const cat = interaction.values[0];
    const texts = {
      mod: '**Moderation**\n`/ban` `/unban` `/kick` `/timeout` `/untimeout` `/warn` `/unwarn` `/warnings` `/purge` `/slowmode` `/lock` `/unlock` `/hide` `/unhide` `/nickname` `/addrole` `/removerole` `/massrole` `/softban` `/voicekick` `/move`',
      tickets: '**Tickets**\n`/ticket setup` `/ticket panel` `/ticket close` `/ticket claim` `/ticket add` `/ticket remove` `/ticket rename` `/ticket lock` `/ticket transcript` ...',
      giveaways: '**Giveaways**\n`/giveaway start` `/giveaway end` `/giveaway reroll` `/giveaway list`',
      level: '**Leveling & Economy**\n`/level` `/rank` `/leaderboard` `/balance` `/daily` `/weekly` `/work` `/shop` `/buy`',
      utility: '**Utility**\n`/avatar` `/banner` `/userinfo` `/serverinfo` `/roleinfo` `/ping` `/botinfo` `/uptime` `/invite` `/help` `/serverstats` `/afk` `/poll create` `/suggest` `/embed`',
      config: '**Configuration**\n`/setup` `/settings view` `/settings permissions` `/customcommand` `/ticket settings`'
    };
    await interaction.update({ embeds: [vortexEmbed('Help — ' + cat, texts[cat] || 'Unknown category')] });
    return;
  }

  // Suggestion buttons
  if (customId.startsWith('sug_')) {
    if (!isStaff(member, guild.id)) return interaction.reply({ embeds: [errorEmbed('Staff only.')], ephemeral: true });
    const [, action, id] = customId.split('_');
    const suggestions = load('suggestions.json');
    const sug = (suggestions[guild.id] || []).find(s => s.id === id);
    if (!sug) return interaction.reply({ embeds: [errorEmbed('Suggestion not found.')], ephemeral: true });
    sug.status = action;
    sug.reviewedBy = user.id;
    save('suggestions.json', suggestions);
    const colors = { approve: COLORS.success, deny: COLORS.error, review: COLORS.warning };
    await interaction.update({ embeds: [vortexEmbed(`Suggestion #${id} — ${action.toUpperCase()}`, sug.content, colors[action] || COLORS.info)], components: [] });
    return;
  }
}

async function handleModal(interaction) {
  // Placeholder for future modals (application forms etc.)
  await interaction.reply({ embeds: [errorEmbed('Modal not implemented yet.')], ephemeral: true });
}

// ============================================================
// HELPERS
// ============================================================
function parseDuration(str) {
  const match = str.match(/^(\d+)(s|m|h|d)$/i);
  if (!match) return null;
  const n = parseInt(match[1]);
  const u = match[2].toLowerCase();
  const map = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return n * map[u];
}

function levelXpRequired(level) {
  return 5 * (level ** 2) + 50 * level + 100;
}

function formatUptime(ms) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${d}d ${h}h ${m}m ${sec}s`;
}

async function endGiveaway(guildId, messageId) {
  const giveaways = load('giveaways.json');
  const g = giveaways[guildId]?.[messageId];
  if (!g || g.ended) return;
  g.ended = true;
  save('giveaways.json', giveaways);

  try {
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return;
    const channel = await guild.channels.fetch(g.channelId).catch(() => null);
    if (!channel) return;
    const msg = await channel.messages.fetch(messageId).catch(() => null);
    if (!msg) return;

    const reaction = msg.reactions.cache.get('🎉');
    const users = reaction ? await reaction.users.fetch() : new Map();
    let valid = [...users.keys()].filter(id => id !== client.user.id);

    if (g.requiredRole) {
      const members = await guild.members.fetch({ user: valid });
      valid = valid.filter(id => members.get(id)?.roles.cache.has(g.requiredRole));
    }

    const winners = [];
    for (let i = 0; i < Math.min(g.winners, valid.length); i++) {
      const idx = Math.floor(Math.random() * valid.length);
      winners.push(valid.splice(idx, 1)[0]);
    }

    const embed = vortexEmbed('🎉 GIVEAWAY ENDED', 
      `**Prize:** ${g.prize}\n**Winners:** ${winners.length ? winners.map(id => `<@${id}>`).join(', ') : 'No valid entries'}`, COLORS.success);
    await msg.edit({ embeds: [embed] });
    if (winners.length) {
      await channel.send({ content: `Congratulations ${winners.map(id => `<@${id}>`).join(', ')}! You won **${g.prize}**!` });
    }
  } catch (e) {
    console.error('End giveaway error:', e);
  }
}

// ============================================================
// MESSAGE & EVENT HANDLERS
// ============================================================
client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;

  // AFK check
  const afk = load('afk.json');
  if (afk[message.guild.id]?.[message.author.id]) {
    delete afk[message.guild.id][message.author.id];
    save('afk.json', afk);
    message.reply({ embeds: [vortexEmbed('Welcome back!', 'Your AFK status has been removed.')] }).catch(() => {});
  }
  // Mention AFK
  for (const [id] of message.mentions.users) {
    if (afk[message.guild.id]?.[id]) {
      const data = afk[message.guild.id][id];
      message.reply({ embeds: [vortexEmbed('AFK', `<@${id}> is AFK: ${data.reason}`)] }).catch(() => {});
    }
  }

  // Leveling XP
  const settings = getGuildSettings(message.guild.id);
  if (settings.leveling?.enabled) {
    const key = `${message.guild.id}-${message.author.id}`;
    if (!client.xpCooldowns.has(key)) {
      client.xpCooldowns.set(key, true);
      setTimeout(() => client.xpCooldowns.delete(key), (settings.leveling.cooldown || 60) * 1000);

      const levels = load('levels.json');
      if (!levels[message.guild.id]) levels[message.guild.id] = {};
      if (!levels[message.guild.id][message.author.id]) {
        levels[message.guild.id][message.author.id] = { xp: 0, level: 0, totalXp: 0 };
      }
      const data = levels[message.guild.id][message.author.id];
      const gain = Math.floor(Math.random() * ((settings.leveling.xpMax || 25) - (settings.leveling.xpMin || 15) + 1)) + (settings.leveling.xpMin || 15);
      data.xp += gain;
      data.totalXp = (data.totalXp || 0) + gain;

      const needed = levelXpRequired(data.level + 1);
      if (data.xp >= needed) {
        data.xp -= needed;
        data.level += 1;
        const lvlMsg = (settings.leveling.levelUpMessage || '🎉 {user} reached **Level {level}**!')
          .replace('{user}', `<@${message.author.id}>`)
          .replace('{level}', data.level);
        const ch = settings.leveling.levelUpChannel
          ? message.guild.channels.cache.get(settings.leveling.levelUpChannel)
          : message.channel;
        if (ch) ch.send({ content: lvlMsg }).catch(() => {});

        // Level roles
        const roleId = settings.leveling.levelRoles?.[data.level];
        if (roleId) {
          const m = await message.guild.members.fetch(message.author.id).catch(() => null);
          if (m) m.roles.add(roleId).catch(() => {});
        }
      }
      save('levels.json', levels);
    }
  }

  // AutoMod (basic)
  if (settings.automod?.enabled && !isStaff(message.member, message.guild.id)) {
    let violated = false;
    let reason = '';

    // Anti-invite
    if (settings.automod.antiInvite && /(discord\.gg|discord\.com\/invite)/i.test(message.content)) {
      violated = true; reason = 'Invite link';
    }
    // Anti-caps
    if (settings.automod.antiCaps && message.content.length > 10) {
      const caps = message.content.replace(/[^A-Z]/g, '').length;
      const percent = (caps / message.content.length) * 100;
      if (percent >= (settings.automod.maxCapsPercent || 70)) {
        violated = true; reason = 'Excessive caps';
      }
    }
    // Bad words
    if (settings.automod.badWords?.length) {
      const lower = message.content.toLowerCase();
      if (settings.automod.badWords.some(w => lower.includes(w.toLowerCase()))) {
        violated = true; reason = 'Blacklisted word';
      }
    }
    // Mentions
    if (settings.automod.antiMention && message.mentions.users.size > (settings.automod.maxMentions || 5)) {
      violated = true; reason = 'Mass mentions';
    }

    if (violated) {
      if (settings.automod.actions?.delete) await message.delete().catch(() => {});
      if (settings.automod.actions?.warn) {
        // simple warn
      }
      if (settings.automod.actions?.timeout && message.member?.moderatable) {
        await message.member.timeout((settings.automod.timeoutDuration || 300) * 1000, `AutoMod: ${reason}`).catch(() => {});
      }
      await sendLog(message.guild, 'automod', vortexEmbed('AutoMod Action', `**User:** ${message.author.tag}\n**Reason:** ${reason}\n**Channel:** ${message.channel}`, COLORS.warning));
    }
  }
});

// Welcome / Goodbye
client.on('guildMemberAdd', async (member) => {
  const settings = getGuildSettings(member.guild.id);
  // Auto roles
  for (const roleId of (settings.autoRoles || [])) {
    await member.roles.add(roleId).catch(() => {});
  }
  if (settings.welcomeChannel) {
    const ch = member.guild.channels.cache.get(settings.welcomeChannel);
    if (ch) {
      const msg = (settings.welcomeMessage || 'Welcome {user}!')
        .replace(/{user}/g, `${member}`)
        .replace(/{username}/g, member.user.username)
        .replace(/{server}/g, member.guild.name)
        .replace(/{membercount}/g, member.guild.memberCount)
        .replace(/{userid}/g, member.id);
      if (settings.welcomeEmbed) {
        await ch.send({ embeds: [vortexEmbed('Welcome!', msg, COLORS.success).setThumbnail(member.user.displayAvatarURL())] }).catch(() => {});
      } else {
        await ch.send({ content: msg }).catch(() => {});
      }
    }
  }
  if (settings.welcomeDM) {
    try {
      await member.send({ embeds: [vortexEmbed(`Welcome to ${member.guild.name}`, settings.welcomeMessage?.replace(/{user}/g, member.user.username) || 'Welcome!')] });
    } catch (_) {}
  }
  await sendLog(member.guild, 'joins', vortexEmbed('Member Joined', `**User:** ${member.user.tag} (${member.id})\n**Account created:** <t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, COLORS.success));
});

client.on('guildMemberRemove', async (member) => {
  const settings = getGuildSettings(member.guild.id);
  if (settings.goodbyeChannel) {
    const ch = member.guild.channels.cache.get(settings.goodbyeChannel);
    if (ch) {
      const msg = (settings.goodbyeMessage || 'Goodbye {username}')
        .replace(/{username}/g, member.user.username)
        .replace(/{server}/g, member.guild.name)
        .replace(/{membercount}/g, member.guild.memberCount);
      await ch.send({ embeds: [vortexEmbed('Goodbye', msg, COLORS.error)] }).catch(() => {});
    }
  }
  await sendLog(member.guild, 'leaves', vortexEmbed('Member Left', `**User:** ${member.user.tag} (${member.id})`, COLORS.error));
});

// Message delete / edit logs
client.on('messageDelete', async (message) => {
  if (!message.guild || message.author?.bot) return;
  await sendLog(message.guild, 'messages', vortexEmbed('Message Deleted', 
    `**Author:** ${message.author?.tag || 'Unknown'}\n**Channel:** ${message.channel}\n**Content:** ${message.content?.slice(0, 1000) || '[empty/embed]'}`, COLORS.warning));
});

client.on('messageUpdate', async (oldMsg, newMsg) => {
  if (!newMsg.guild || newMsg.author?.bot || oldMsg.content === newMsg.content) return;
  await sendLog(newMsg.guild, 'messages', vortexEmbed('Message Edited',
    `**Author:** ${newMsg.author.tag}\n**Channel:** ${newMsg.channel}\n**Before:** ${oldMsg.content?.slice(0, 500) || '[empty]'}\n**After:** ${newMsg.content?.slice(0, 500) || '[empty]'}`, COLORS.info));
});

// Guild join
client.on('guildCreate', (guild) => {
  getGuildData(guild.id);
  getGuildSettings(guild.id);
  console.log(`✅ Joined guild: ${guild.name} (${guild.id})`);
});

client.on('guildDelete', (guild) => {
  console.log(`❌ Left guild: ${guild.name} (${guild.id})`);
});

// Ready
client.once('ready', async () => {
  console.log(`\n🚀 Vortex is online as ${client.user.tag}`);
  console.log(`📊 Serving ${client.guilds.cache.size} servers`);
  console.log(`🔗 Invite: https://discord.com/api/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`);
  console.log(`🌐 Dashboard: ${DASHBOARD_URL}`);
  console.log(`🔌 API listening on port ${API_PORT}\n`);

  client.user.setPresence({
    activities: [{ name: 'Vortex.gg | /help', type: ActivityType.Watching }],
    status: 'online'
  });

  await registerCommands();

  // Restore pending giveaways
  const giveaways = load('giveaways.json');
  for (const [gid, gs] of Object.entries(giveaways)) {
    for (const [mid, g] of Object.entries(gs)) {
      if (!g.ended && g.endsAt > Date.now()) {
        setTimeout(() => endGiveaway(gid, mid), g.endsAt - Date.now());
      } else if (!g.ended) {
        endGiveaway(gid, mid);
      }
    }
  }
});

client.on('interactionCreate', handleInteraction);

// ============================================================
// SECURE API (Bot ↔ Dashboard)
// ============================================================
const app = express();
app.use(cors({ origin: true }));
app.use(bodyParser.json({ limit: '2mb' }));

// Auth middleware
function apiAuth(req, res, next) {
  const secret = req.headers['x-vortex-secret'] || req.headers['authorization']?.replace('Bearer ', '');
  if (secret !== API_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    bot: client.user?.tag || null,
    guilds: client.guilds.cache.size,
    uptime: client.uptime,
    timestamp: Date.now()
  });
});

app.get('/api/guilds', apiAuth, (req, res) => {
  const list = client.guilds.cache.map(g => ({
    id: g.id,
    name: g.name,
    icon: g.iconURL(),
    memberCount: g.memberCount,
    ownerId: g.ownerId
  }));
  res.json(list);
});

app.get('/api/guild/:id', apiAuth, (req, res) => {
  const guild = client.guilds.cache.get(req.params.id);
  if (!guild) return res.status(404).json({ error: 'Guild not found' });
  const settings = getGuildSettings(guild.id);
  const gData = getGuildData(guild.id);
  const tickets = load('tickets.json')[guild.id] || { open: {} };
  const levels = load('levels.json')[guild.id] || {};
  res.json({
    id: guild.id,
    name: guild.name,
    icon: guild.iconURL(),
    memberCount: guild.memberCount,
    settings,
    stats: {
      commandsUsed: gData.commandsUsed || 0,
      modActions: gData.modActions || 0,
      openTickets: Object.values(tickets.open || {}).filter(t => t.status === 'open').length,
      totalLevels: Object.keys(levels).length
    }
  });
});

app.get('/api/guild/:id/settings', apiAuth, (req, res) => {
  res.json(getGuildSettings(req.params.id));
});

app.post('/api/guild/:id/settings', apiAuth, (req, res) => {
  const guildId = req.params.id;
  if (!client.guilds.cache.has(guildId)) return res.status(404).json({ error: 'Guild not found' });
  const updated = updateGuildSettings(guildId, req.body);
  res.json({ success: true, settings: updated });
});

app.get('/api/guild/:id/warnings/:userId', apiAuth, (req, res) => {
  const warnings = load('warnings.json');
  res.json(warnings[req.params.id]?.[req.params.userId] || []);
});

app.get('/api/guild/:id/tickets', apiAuth, (req, res) => {
  const tickets = load('tickets.json');
  res.json(tickets[req.params.id] || { open: {}, counter: 0 });
});

app.get('/api/guild/:id/levels', apiAuth, (req, res) => {
  const levels = load('levels.json');
  res.json(levels[req.params.id] || {});
});

app.get('/api/guild/:id/economy', apiAuth, (req, res) => {
  const economy = load('economy.json');
  res.json(economy[req.params.id] || {});
});

app.get('/api/stats', apiAuth, (req, res) => {
  res.json({
    guilds: client.guilds.cache.size,
    users: client.guilds.cache.reduce((a, g) => a + g.memberCount, 0),
    uptime: client.uptime,
    ping: client.ws.ping,
    commands: commands.length
  });
});

// Owner only
app.get('/api/owner/stats', apiAuth, (req, res) => {
  const ownerId = req.headers['x-owner-id'];
  if (ownerId !== OWNER_ID) return res.status(403).json({ error: 'Forbidden' });
  res.json({
    guilds: client.guilds.cache.map(g => ({ id: g.id, name: g.name, members: g.memberCount })),
    totalUsers: client.guilds.cache.reduce((a, g) => a + g.memberCount, 0),
    uptime: client.uptime
  });
});

app.listen(API_PORT, () => {
  console.log(`🔌 Vortex API running on http://localhost:${API_PORT}`);
});

// ============================================================
// LOGIN
// ============================================================
client.login(TOKEN).catch(err => {
  console.error('Failed to login:', err.message);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down Vortex...');
  client.destroy();
  process.exit(0);
});
