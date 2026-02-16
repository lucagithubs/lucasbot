const mineflayer = require('mineflayer');
const readline = require('readline');
const https = require('https');
const http = require('http');
const vec3 = require('vec3');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// --- MODULE LOADER ---
let viewer;
try { 
  viewer = require('prismarine-viewer').mineflayer; 
} catch (e) {
  console.log('[VIEWER] prismarine-viewer not installed - localhost:3000 disabled');
}

// --- CONFIGURATION ---
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const OLD_WEBHOOK = process.env.OLD_WEBHOOK;
const STATUS_WEBHOOK = process.env.STATUS_WEBHOOK;

const SERVER_HOST = 'play.6b6t.org';
const ADMIN_USER = 'Lucky_Mucky';
const username = 'lucasbot124';
const AUTHOR = 'Lucky_Mucky';
const VERSION = '3.3';

// File paths
const QUOTES_FILE = path.join(__dirname, 'user_quotes.json');
const STATS_FILE = path.join(__dirname, 'bot_stats.json');

let lastCommandTime = 0;
const GLOBAL_COOLDOWN = 3000;
let hasLoggedIn = false;
let isWalking = false;
let currentWaypointIndex = 0;

// MODE SYSTEM
let MODE = 'AUTO';

// TPS & Queue
let tpsArray = [];
let lastTickTime = Date.now();
let chatQueue = [];

// Stats tracking
let botStats = {
  startTime: Date.now(),
  commandsRun: 0,
  messagesReceived: 0,
  reconnects: 0
};

// User quotes
let userQuotes = {};

// TP System
let tpEnabled = {};
let pendingTPA = null;

// Discord live status
let statusMessageId = null;
let isCreatingStatusMessage = false;
let statusUpdateTimeout = null;

let bot;
let rl;

// --- CONSOLE LOGGING ---
function logToConsole(message) {
  readline.clearLine(process.stdout, 0);
  readline.cursorTo(process.stdout, 0);
  console.log(message);
  if (rl) {
    rl.prompt(true);
  }
}

// --- ANARCHY-THEMED CONTENT ---
const ANARCHY_JOKES = [
  "Why did the newfag bring a bed to spawn? He thought it was safe!",
  "What's the difference between a base and a crater? About 30 minutes.",
  "How do you know someone plays on 6b6t? Don't worry, their base is already griefed.",
  "Why don't griefers ever get lost? They always follow the lava casts.",
  "What's a newfag's favorite block? Dirt, because it's the only thing they can afford to lose.",
  "Why did the player hide their coords? Because sharing is griefing yourself.",
  "What do you call a player who trusts someone on an anarchy server? Homeless.",
  "Why don't 6b6t players use doors? Because everyone has access anyway.",
  "What's the most expensive block on 6b6t? The one you just placed.",
  "How many newfags does it take to build a base? Doesn't matter, it'll be gone by morning."
];

const MINECRAFT_FACTS = [
  "The Ender Dragon was originally going to be red and called the 'Red Dragon'.",
  "Creepers were created by accident when Notch messed up the pig model.",
  "The Enderman language is actually English played backwards and pitched down.",
  "6b6t was founded as an anarchy server with no rules - chaos is the law.",
  "Obsidian takes 250 seconds to mine with your fist - longer than most bases last.",
  "The Nether has exactly 8x distance compression - 1 block = 8 overworld blocks.",
  "Bedrock isn't actually unbreakable - it just has a hardness of -1.",
  "On 6b6t, trust is more valuable than diamonds and twice as rare.",
  "Water buckets are the most OP item in Minecraft - saved more lives than totems.",
  "The farther you go from spawn, the safer you are. But nowhere is truly safe.",
  "Shulker boxes were the single biggest change to anarchy servers ever.",
  "TNT duplication isn't a bug, it's a feature of anarchy culture.",
  "The longest player queue on 6b6t reached over 500 players during peak hours.",
  "Minecraft's world generation creates over 18 quintillion possible seeds."
];

const ANARCHY_QUOTES = [
  "In anarchy, the only rule is: there are no rules. - FitMC",
  "Never log out where you log in. - Anarchy Survival 101",
  "Your coordinates are your most valuable possession. Guard them with your life.",
  "Trust no one. Not even yourself at 3 AM with a lava bucket.",
  "The oldest anarchy server in Minecraft... wait, wrong server.",
  "If you can see it, it can be griefed. If you can't see it, it's probably already griefed.",
  "Spawn is a wasteland, and we are its architects.",
  "Every block you place is a monument to your eventual defeat.",
  "In the end, we all return to spawn.",
  "Stashes are temporary, memories of your stash getting found are forever.",
  "The highway is safe. The highway is death. The highway is inevitable.",
  "Never trust a portal. Never trust a player. Never trust a 'friendly' message.",
  "Your base coordinates: a secret. Your trust issues: justified.",
  "He who hesitates at spawn is already dead.",
  "Anarchy: where friendship is griefing with extra steps."
];

const MINECRAFT_TRIVIA = [
  "Q: What is the blast resistance of obsidian? A: 1,200 (bedrock is 3,600,000)",
  "Q: How many blocks can a piston push? A: 12 blocks maximum",
  "Q: What was Minecraft's original name? A: Cave Game",
  "Q: How many End Portal frames do you need? A: 12 frames in a ring",
  "Q: What is the rarest ore in Minecraft? A: Ancient Debris (Netherite)",
  "Q: How many inventory slots does a player have? A: 36 + 4 armor + 1 offhand = 41 total",
  "Q: What year was Minecraft officially released? A: 2011 (November 18)",
  "Q: How far can TNT be activated by redstone? A: 15 blocks",
  "Q: What mob has the most health? A: Ender Dragon (200 HP)",
  "Q: How many eyes of ender do you need minimum? A: 0 (if you're lucky with frames)",
  "Q: What is the world height limit in 1.20? A: 320 blocks (Y: -64 to 256)",
  "Q: How many biomes are in Minecraft? A: Over 60 different biomes",
  "Q: What block has the highest blast resistance? A: Bedrock, End Portal Frame, Barrier",
  "Q: How long does it take for crops to grow? A: 10-30 minutes depending on crop"
];

// --- DATA PERSISTENCE ---
function loadQuotes() {
  try {
    if (fs.existsSync(QUOTES_FILE)) {
      userQuotes = JSON.parse(fs.readFileSync(QUOTES_FILE, 'utf8'));
      logToConsole(`[DATA] Loaded ${Object.keys(userQuotes).length} user quotes`);
    }
  } catch (err) {
    logToConsole(`[ERROR] Failed to load quotes: ${err.message}`);
    userQuotes = {};
  }
}

function saveQuotes() {
  try {
    fs.writeFileSync(QUOTES_FILE, JSON.stringify(userQuotes, null, 2));
  } catch (err) {
    logToConsole(`[ERROR] Failed to save quotes: ${err.message}`);
  }
}

function loadStats() {
  try {
    if (fs.existsSync(STATS_FILE)) {
      const saved = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
      botStats.commandsRun = saved.commandsRun || 0;
      botStats.messagesReceived = saved.messagesReceived || 0;
      botStats.reconnects = saved.reconnects || 0;
    }
  } catch (err) {
    logToConsole(`[ERROR] Failed to load stats: ${err.message}`);
  }
}

function saveStats() {
  try {
    fs.writeFileSync(STATS_FILE, JSON.stringify(botStats, null, 2));
  } catch (err) {
    logToConsole(`[ERROR] Failed to save stats: ${err.message}`);
  }
}

// --- CHAT QUEUE SYSTEM (FASTER - 1.5s instead of 2.5s) ---
setInterval(() => {
  if (chatQueue.length > 0 && bot && bot.entity) {
    const msg = chatQueue.shift();
    bot.chat(msg);
  }
}, 1500);

function addToQueue(msg) {
  chatQueue.push(msg);
}

// --- UTILITIES ---
function calcTPS() {
  if (tpsArray.length === 0) return "20.00";
  const sum = tpsArray.reduce((a, b) => a + b, 0);
  return Math.min(20, (sum / tpsArray.length)).toFixed(2);
}

function getUptime() {
  const ms = Date.now() - botStats.startTime;
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  return `${hours}h ${minutes}m`;
}

// --- DISCORD SYSTEM ---
function discordRequest(url, method, data, callback) {
  const urlObj = new URL(url);
  const body = JSON.stringify(data);
  
  const options = {
    hostname: urlObj.hostname, 
    path: urlObj.pathname + (urlObj.search || ""),
    method: method, 
    headers: { 
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body)
    }
  };
  
  const req = https.request(options, (res) => {
    let responseBody = '';
    res.setEncoding('utf8');
    res.on('data', (chunk) => responseBody += chunk);
    res.on('end', () => {
      if (callback) {
        try {
          if (responseBody) {
            const json = JSON.parse(responseBody);
            callback(null, json);
          } else {
            callback(new Error('Empty response'), null);
          }
        } catch (e) {
          callback(e, null);
        }
      }
    });
  });
  
  req.on('error', (err) => {
    if (callback) callback(err, null);
  });
  
  req.write(body);
  req.end();
}

// Command usage logging
function logCommandUsage(username, command, response) {
  const embed = {
    embeds: [{
      title: "📝 Command Executed",
      color: 0x5865F2,
      fields: [
        { name: "👤 User", value: username, inline: true },
        { name: "⚡ Command", value: `\`${command}\``, inline: true },
        { name: "💬 Response", value: response.length > 100 ? response.substring(0, 97) + "..." : response, inline: false }
      ],
      timestamp: new Date().toISOString(),
      footer: { text: "LucasBot Command Logger" }
    }]
  };
  discordRequest(OLD_WEBHOOK, 'POST', embed);
}

// Live status updates (debounced - FASTER)
function logBotStatus(event, details = {}) {
  if (statusUpdateTimeout) clearTimeout(statusUpdateTimeout);
  statusUpdateTimeout = setTimeout(() => performStatusUpdate(event, details), 50);
}

function performStatusUpdate(event, details = {}) {
  if (isCreatingStatusMessage && !statusMessageId) return;
  
  let color, emoji;
  switch(event) {
    case 'online': color = 0x57F287; emoji = "🟢"; break;
    case 'offline': color = 0xED4245; emoji = "🔴"; break;
    case 'error': color = 0xFEE75C; emoji = "⚠️"; break;
    case 'waypoint': color = 0x5865F2; emoji = "📍"; break;
    case 'damage': color = 0xEB459E; emoji = "💔"; break;
    default: color = 0x99AAB5; emoji = "ℹ️";
  }
  
  const fields = [];
  
  if (bot && bot.health !== undefined) {
    fields.push({ name: "❤️ Health", value: `${generateHealthBar(bot.health)} ${bot.health.toFixed(1)}/20`, inline: true });
  }
  
  if (bot && bot.food !== undefined) {
    fields.push({ name: "🍖 Food", value: `${generateHungerBar(bot.food)} ${bot.food}/20`, inline: true });
  }
  
  if (bot && bot.entity && bot.entity.position) {
    const pos = bot.entity.position;
    fields.push({ name: "📍 Position", value: `X: ${pos.x.toFixed(1)}\nY: ${pos.y.toFixed(1)}\nZ: ${pos.z.toFixed(1)}`, inline: true });
    fields.push({ name: "🌍 Dimension", value: getDimension(pos.y), inline: true });
  }
  
  fields.push({ name: "⚡ Server TPS", value: calcTPS(), inline: true });
  fields.push({ name: "🌐 Server", value: SERVER_HOST, inline: true });
  
  if (currentWaypointIndex > 0 || isWalking) {
    fields.push({ name: "🚶 Waypoint Progress", value: `${generateProgressBar(currentWaypointIndex, 9)} ${currentWaypointIndex}/9`, inline: false });
  }
  
  if (details.message) {
    fields.push({ name: `${emoji} Status`, value: details.message, inline: false });
  }
  
  const embed = {
    embeds: [{
      title: `${emoji} LucasBot Live Status`,
      color: color,
      fields: fields,
      timestamp: new Date().toISOString(),
      footer: { text: `LucasBot v${VERSION} | Uptime: ${getUptime()}` }
    }]
  };
  
  if (statusMessageId) {
    const patchUrl = `${STATUS_WEBHOOK}/messages/${statusMessageId}?wait=true`;
    discordRequest(patchUrl, 'PATCH', embed, (err) => {
      if (err) {
        statusMessageId = null;
      }
    });
  } else {
    isCreatingStatusMessage = true;
    const postUrl = `${STATUS_WEBHOOK}?wait=true`;
    discordRequest(postUrl, 'POST', embed, (err, response) => {
      isCreatingStatusMessage = false;
      if (!err && response && response.id) {
        statusMessageId = response.id;
        logToConsole(`[DISCORD] ✅ Live status established! ID: ${statusMessageId}`);
      }
    });
  }
}

function generateHealthBar(health) {
  const hearts = Math.ceil(health / 2);
  const fullHearts = Math.floor(hearts);
  const halfHeart = (health % 2) !== 0;
  const emptyHearts = 10 - fullHearts - (halfHeart ? 1 : 0);
  
  let bar = "";
  for (let i = 0; i < fullHearts; i++) bar += "❤️";
  if (halfHeart) bar += "💔";
  for (let i = 0; i < emptyHearts; i++) bar += "🖤";
  return bar;
}

function generateHungerBar(food) {
  const drumsticks = Math.ceil(food / 2);
  const filled = Math.floor(drumsticks);
  const half = (food % 2) !== 0;
  const empty = 10 - filled - (half ? 1 : 0);
  
  let bar = "";
  for (let i = 0; i < filled; i++) bar += "🍖";
  if (half) bar += "🥩";
  for (let i = 0; i < empty; i++) bar += "🦴";
  return bar;
}

function generateProgressBar(current, total) {
  const percentage = current / total;
  const filled = Math.floor(percentage * 10);
  const empty = 10 - filled;
  
  let bar = "";
  for (let i = 0; i < filled; i++) bar += "🟩";
  for (let i = 0; i < empty; i++) bar += "⬜";
  return bar;
}

function getDimension(y) {
  if (y < 0 && y >= -64) return "🌍 Overworld (Underground)";
  if (y >= 0) return "🌍 Overworld";
  if (y < -64) return "🔥 Nether";
  return "🌌 Unknown";
}

// Auto-update status every 30 seconds
setInterval(() => {
  if (bot && bot.entity && statusMessageId) {
    logBotStatus('online', { message: '✅ Bot running normally' });
  }
}, 30000);

// --- GROQ AI (IMPROVED PERSONALITY) ---
const playerMemory = {}; // stores recent messages for each player
const MEMORY_LIMIT = 10 // how many messages to remember per player

function callGroqAPIWithMessages(messages, callback) {
  const data = JSON.stringify({
    model: "llama-3.3-70b-versatile",
    messages: messages,
    temperature: 0.8,
    max_tokens: 150
  });

  const options = {
    hostname: 'api.groq.com',
    path: '/openai/v1/chat/completions',
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${GROQ_API_KEY}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(data)
    }
  };

  const req = https.request(options, (res) => {
    let body = '';
    res.on('data', (chunk) => body += chunk);
    res.on('end', () => {
      try {
        const json = JSON.parse(body);
        if (json.choices && json.choices[0]) {
          callback(null, json.choices[0].message.content.trim());
        } else {
          callback(new Error('Invalid response from Groq'));
        }
      } catch (err) {
        callback(err);
      }
    });
  });

  req.on('error', callback);
  req.write(data);
  req.end();
}

function handleAI(u, question) {
  if (!question) return;

  // Initialize memory for player
  if (!playerMemory[u]) playerMemory[u] = [];

  // Add player question to memory
  playerMemory[u].push({ role: 'user', content: question });
  if (playerMemory[u].length > MEMORY_LIMIT) playerMemory[u].shift();

  // Build messages array
  const messages = [
    {
      role: "system",
      content: "You are LucasBot, a chat-only Minecraft bot on the anarchy server 6b6t; 6b6t has no rules but you are not toxic or hostile (no telling players to die, no harassment, no hate); you talk like a real anarchy player—casual, blunt, slightly sarcastic but not stupid or edgy; you are helpful and accurate, giving correct answers to simple questions; you never generate scripts, code, exploits, images, or files, only plain text chat; keep replies under 150 characters unless needed for clarity; help with survival, travel, commands, anarchy tips, and general questions; greet players friendly and deflect edgy bait calmly."
    },
    ...playerMemory[u] // include last messages for context
  ];

  logCommandUsage(u, `$lucasbot ai ${question}`, 'Processing AI request...');

  callGroqAPIWithMessages(messages, (err, response) => {
    if (err) {
      addToQueue(`/w ${u} AI error, try again!`);
      logToConsole(`[AI ERROR] ${err.message}`);
    } else {
      addToQueue(`/w ${u} ${response}`);
      logCommandUsage(u, `$lucasbot ai ${question}`, response);

      // Save bot's response to memory
      if (!playerMemory[u]) playerMemory[u] = [];
      playerMemory[u].push({ role: 'assistant', content: response });
      if (playerMemory[u].length > MEMORY_LIMIT) playerMemory[u].shift();
    }
  });
}

// --- API FETCHERS ---
function fetchJokeAPI(callback) {
  const req = https.request('https://official-joke-api.appspot.com/random_joke', (res) => {
    let body = '';
    res.on('data', (chunk) => body += chunk);
    res.on('end', () => {
      try {
        const json = JSON.parse(body);
        callback(null, `${json.setup} - ${json.punchline}`);
      } catch (err) {
        callback(err);
      }
    });
  });
  req.on('error', callback);
  req.end();
}

// --- BOT CORE ---
function createBot() {
  bot = mineflayer.createBot({ 
    host: SERVER_HOST, 
    port: 25565, 
    username: username, 
    version: '1.20.1', 
    auth: 'offline',
    checkTimeoutInterval: 60000,
    hideErrors: false
  });
  
  bot.on('message', (message) => {
    const msgString = message.toString();
    logToConsole(`[CHAT] ${message.toAnsi()}`);
    botStats.messagesReceived++;
    
    // TPA Detection
    if (msgString.includes('has requested to teleport to you') || 
        msgString.includes('has sent you a teleport request')) {
      const match = msgString.match(/(\w+)\s+has\s+(requested to teleport|sent you a teleport request)/i);
      if (match) {
        const requester = match[1];
        if (tpEnabled[requester]) {
          pendingTPA = requester;
          logToConsole(`[TP] TPA request from ${requester} detected - accepting...`);
          setTimeout(() => {
            bot.chat(`/tpy ${requester}`);
            logToConsole(`[TP] Accepted TPA from ${requester}`);
            logCommandUsage(requester, 'TPA Request', `Accepted and teleporting to ${requester}`);
            
            setTimeout(() => {
              bot.chat('/kill');
              logToConsole(`[TP] Executing /kill to respawn at different spawn`);
              delete tpEnabled[requester];
              pendingTPA = null;
            }, 2000);
          }, 1000);
        }
      }
    }
  });

  bot.on('physicTick', () => {
    const now = Date.now();
    const delta = now - lastTickTime;
    if (delta > 0) {
      tpsArray.push(1000 / delta);
      if (tpsArray.length > 20) tpsArray.shift();
    }
    lastTickTime = now;
  });

  bot.on('spawn', () => {
    if (!hasLoggedIn) {
      logToConsole(`[SYSTEM] Bot spawned. Authenticating...`);
      
      // Initialize viewer if available
      if (viewer) {
        try {
          viewer(bot, { port: process.env.PORT || 3000, firstPerson: true });
          logToConsole(`[VIEWER] Localhost viewer started at http://localhost:3000`);
        } catch (e) {
          logToConsole(`[VIEWER] Failed to start: ${e.message}`);
        }
      }
      
      setTimeout(() => {
	bot.chat(`/login ${process.env.MC_PASSWORD}`);
        hasLoggedIn = true;
        logToConsole(`[SYSTEM] Logged in successfully`);
        logToConsole(`[MODE] Current mode: ${MODE}`);
        logBotStatus('online', { message: 'Bot logged in successfully' });
        setTimeout(startWalking, 3000);
      }, 1000);
    } else {
      logToConsole(`[SYSTEM] Bot respawned`);
      logBotStatus('online', { message: 'Bot respawned' });
    }
  });

  bot.on('health', () => {
    if (bot.health <= 6) {
      logBotStatus('damage', { message: `⚠️ Low health detected!` });
    }
  });

 bot.on('kicked', (reason) => {
  logToConsole(`[KICKED] ${reason}`);
  botStats.reconnects++;
  saveStats();
  logBotStatus('offline', { message: `Kicked: ${reason}` });
  hasLoggedIn = false;  // Reset login flag
  setTimeout(createBot, 5000);
});

bot.on('end', (reason) => {
  logToConsole(`[DISCONNECTED] ${reason}`);
  botStats.reconnects++;
  saveStats();
  logBotStatus('offline', { message: `Disconnected: ${reason}` });
  hasLoggedIn = false;  // Reset login flag
  setTimeout(createBot, 5000);
});
  bot.on('error', (err) => {
    logToConsole(`[ERROR] ${err.message}`);
    logBotStatus('error', { message: `Error: ${err.message}` });
  });

  bot.on('chat', (username, message) => {
    handleCommands(username, message);
  });

  bot.on('whisper', (username, message) => {
    handleCommands(username, message);
  });
  
  // Anti-AFK
  setInterval(() => { 
    if (bot && bot.entity) {
      bot.setControlState('jump', true); 
      setTimeout(() => {
        if (bot && bot.entity) {
          bot.setControlState('jump', false);
        }
      }, 500);
    }
  }, 60000);
}

// --- MOVEMENT SYSTEM ---
const waypoints = [
  { x: -999.5, y: 100, z: -996.5 },   // 1
  { x: -999.5, y: 100, z: -995.5 },   // 2
  { x: -999.5, y: 100, z: -992.5 },   // 3
  { x: -999.5, y: 100, z: -991.5 },   // 4
  { x: -999.5, y: 100, z: -990.5 },   // 5
  { x: -999.5, y: 100.5, z: -989.5 }, // 6
  { x: -999.5, y: 101, z: -988.5 },   // 7
  { x: -999.5, y: 101, z: -986.5 },   // 8 (LOBBY - MOVED 1 BLOCK FORWARD)
  { x: 0.5, y: 20, z: -16.5 }         // 9 (GAME PORTAL)
];

let currentMoveTask = null;

function startWalking() {
  if (isWalking) return;
  isWalking = true;
  currentWaypointIndex = 0;
  logToConsole(`[MOVEMENT] Starting navigation in ${MODE} mode...`);
  walkToNext();
}

function stopWalking() {
  isWalking = false;
  if (currentMoveTask) {
    clearInterval(currentMoveTask);
    currentMoveTask = null;
  }
  if (bot && bot.entity) {
    bot.clearControlStates();
  }
  logToConsole('[MOVEMENT] Stopped');
}

function walkToNext() {
  if (!isWalking) return;
  
  if (currentWaypointIndex >= waypoints.length) {
    logToConsole('[MOVEMENT] Reached final destination!');
    logBotStatus('waypoint', { message: '🎯 Reached final destination (waypoint 9/9)' });
    addToQueue('whats up niggas! guess who just arrived >>>$LUCASBOT<<<');
    stopWalking();
    return;
  }
  
  const target = waypoints[currentWaypointIndex];
  logToConsole(`[WAYPOINT] Moving to waypoint ${currentWaypointIndex + 1}/${waypoints.length}`);
  logBotStatus('waypoint', { message: `🚶 Moving to waypoint ${currentWaypointIndex + 1}/9...` });
  
  currentMoveTask = setInterval(() => {
    if (!bot || !bot.entity || !isWalking) {
      stopWalking();
      return;
    }
    
    const p = bot.entity.position;
    const dist = Math.sqrt(Math.pow(target.x - p.x, 2) + Math.pow(target.z - p.z, 2));
    
    // Calculate proper yaw angle
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const yaw = Math.atan2(-dx, -dz); // Correct yaw calculation
    
    bot.look(yaw, 0, true); // Set yaw to face target, pitch 0 (level)
    bot.setControlState('forward', true);
    
    if (dist < 1.2) {
      clearInterval(currentMoveTask);
      currentMoveTask = null;
      bot.clearControlStates();
      logToConsole(`[CHECKPOINT] ✓ Reached waypoint ${currentWaypointIndex + 1}`);
      currentWaypointIndex++;
      logBotStatus('waypoint', { message: `✅ Waypoint ${currentWaypointIndex}/9 reached` });
      
      // In MANUAL mode, stop at waypoint 8
      if (MODE === 'MANUAL' && currentWaypointIndex === 8) {
        logToConsole('[LOBBY] Reached lobby (waypoint 8/9). Type "go final" to continue to game portal.');
        logBotStatus('waypoint', { message: `📍 Reached lobby (waypoint 8/9) - Waiting for manual command` });
        stopWalking();
        return;
      }
      
      setTimeout(walkToNext, 500);
    }
  }, 100);
}

function goToFinal() {
  if (MODE === 'MANUAL' && currentWaypointIndex === 8) {
    logToConsole('[MANUAL] Proceeding to final waypoint (game portal)...');
    isWalking = true;
    logBotStatus('waypoint', { message: '🚀 Proceeding to final waypoint (9/9)...' });
    walkToNext();
  } else if (currentWaypointIndex !== 8) {
    logToConsole('[ERROR] Not at lobby yet! Current waypoint: ' + (currentWaypointIndex + 1));
  } else if (currentWaypointIndex >= 9) {
    logToConsole('[ERROR] Already at final waypoint!');
  } else {
    logToConsole('[ERROR] Not in MANUAL mode');
  }
}

// --- COMMANDS ---
async function handleCommands(u, m) {
  if (u === bot.username) return;
  if (!m.toLowerCase().startsWith('$lucasbot')) return;
  
  if (u !== ADMIN_USER && (Date.now() - lastCommandTime < GLOBAL_COOLDOWN)) {
    return;
  }
  lastCommandTime = Date.now();
  botStats.commandsRun++;

  const msg = m.toLowerCase();
  const fullMsg = m;
  
  // === COMMAND LIST PAGE 1 ===
  if (msg === '$lucasbot' || msg === '$lucasbot page 1') {
    addToQueue(`/w ${u} Page 1: tps, ping, coords, tp, page 2`);
    return;
  }
  
  // === COMMAND LIST PAGE 2 ===
  if (msg === '$lucasbot page 2') {
    addToQueue(`/w ${u} Page 2: ai, joke, fact, trivia, page 3`);
    return;
  }
  
  // === COMMAND LIST PAGE 3 ===
  if (msg === '$lucasbot page 3') {
    addToQueue(`/w ${u} Page 3: quote, setquote, say, info, page 1`);
    return;
  }
  
  // === BASIC COMMANDS ===
  if (msg.includes('tps')) {
    const tps = calcTPS();
    const status = parseFloat(tps) >= 19.5 ? "running smooth" : parseFloat(tps) >= 15 ? "kinda laggy" : "struggling hard";
    const response = `> TPS: ${tps}/20.00 (${status})`;
    addToQueue(response);
    logCommandUsage(u, '$lucasbot tps', response);
  } 
  else if (msg.includes('ping')) {
    const player = bot.players[u];
    const ping = player ? player.ping : 'N/A';
    const response = `> ${u}'s ping: ${ping}ms`;
    addToQueue(response);
    logCommandUsage(u, '$lucasbot ping', response);
  } 
  else if (msg.includes('coords')) {
    const pos = bot.entity.position;
    const response = `Location: X:${pos.x.toFixed(0)} Z:${pos.z.toFixed(0)}`;
    addToQueue(`/w ${u} ${response}`);
    logCommandUsage(u, '$lucasbot coords', response);
  }
  
  // === TP COMMAND ===
  else if (msg.includes('tp')) {
    tpEnabled[u] = true;
    const response = `You can TP now! Send me a TPA request and I'll accept it, then respawn at a different spawn point.`;
    addToQueue(`/w ${u} ${response}`);
    logCommandUsage(u, '$lucasbot tp', `TP enabled for ${u}`);
    logToConsole(`[TP] TP enabled for ${u}`);
    
    // Auto-disable after 2 minutes
    setTimeout(() => {
      if (tpEnabled[u]) {
        delete tpEnabled[u];
        logToConsole(`[TP] TP auto-disabled for ${u} (timeout)`);
      }
    }, 120000);
  }
  
  // === INFO COMMAND ===
  else if (msg.includes('info')) {
    const response = `LucasBot v${VERSION} by ${AUTHOR} | Mode: ${MODE} | Uptime: ${getUptime()}`;
    addToQueue(`/w ${u} ${response}`);
    logCommandUsage(u, '$lucasbot info', response);
  }
  
  // === AI COMMAND ===
  else if (msg.startsWith('$lucasbot ai ')) {
    const question = fullMsg.substring(13).trim();
    if (question) {
      handleAI(u, question);
    } else {
      addToQueue(`/w ${u} Usage: $lucasbot ai <question>`);
    }
  }
  
  // === JOKE COMMAND ===
  else if (msg.includes('joke')) {
    // 80% chance to use local anarchy-themed joke
    if (Math.random() > 0.2) {
      const joke = ANARCHY_JOKES[Math.floor(Math.random() * ANARCHY_JOKES.length)];
      addToQueue(`> ${joke}`);
      logCommandUsage(u, '$lucasbot joke', joke);
    } 
    // 20% chance to fetch from online API
    else {
      fetchJokeAPI((err, joke) => {
        if (err) {
          // fallback to local joke if API fails
          const fallback = ANARCHY_JOKES[Math.floor(Math.random() * ANARCHY_JOKES.length)];
          addToQueue(`> ${fallback}`);
          logCommandUsage(u, '$lucasbot joke', fallback);
        } else {
          addToQueue(`> ${joke}`);
          logCommandUsage(u, '$lucasbot joke', joke);
        }
      });
    }
  }
  
  // === FACT COMMAND ===
  else if (msg.includes('fact') || msg.includes('funfact')) {
    const fact = MINECRAFT_FACTS[Math.floor(Math.random() * MINECRAFT_FACTS.length)];
    addToQueue(`> ${fact}`);
    logCommandUsage(u, '$lucasbot fact', fact);
  }
  
  // === TRIVIA COMMAND ===
  else if (msg.includes('trivia')) {
    const trivia = MINECRAFT_TRIVIA[Math.floor(Math.random() * MINECRAFT_TRIVIA.length)];
    addToQueue(`> ${trivia}`);
    logCommandUsage(u, '$lucasbot trivia', trivia);
  }
  
  // === QUOTE SYSTEM ===
  else if (msg.startsWith('$lucasbot setquote ')) {
    const quote = fullMsg.substring(19).trim();
    if (quote && quote.length > 0 && quote.length <= 200) {
      userQuotes[u] = quote;
      saveQuotes();
      addToQueue(`/w ${u} Quote saved for ${u}`);
      logToConsole(`[QUOTE] ${u} set quote: ${quote}`);
      logCommandUsage(u, '$lucasbot setquote', `Quote saved: "${quote}"`);
    } else if (quote.length > 200) {
      addToQueue(`/w ${u} Quote too long. Max 200 chars.`);
      logCommandUsage(u, '$lucasbot setquote', 'Failed: Quote too long');
    } else {
      addToQueue(`/w ${u} Usage: $lucasbot setquote <your quote>`);
      logCommandUsage(u, '$lucasbot setquote', 'Failed: No quote provided');
    }
  }
  else if (msg.startsWith('$lucasbot quote ')) {
    const targetUser = fullMsg.substring(16).trim();
    if (userQuotes[targetUser]) {
      const response = `${targetUser}: "${userQuotes[targetUser]}"`;
      addToQueue(`/w ${u} ${response}`);
      logCommandUsage(u, `$lucasbot quote ${targetUser}`, response);
    } else {
      const anarchyQuote = ANARCHY_QUOTES[Math.floor(Math.random() * ANARCHY_QUOTES.length)];
      addToQueue(`/w ${u} ${anarchyQuote}`);
      logCommandUsage(u, `$lucasbot quote ${targetUser}`, `No quote set, sent random: ${anarchyQuote}`);
    }
  }
  else if (msg === '$lucasbot quote') {
    if (userQuotes[u]) {
      const response = `Your quote: "${userQuotes[u]}"`;
      addToQueue(`/w ${u} ${response}`);
      logCommandUsage(u, '$lucasbot quote', response);
    } else {
      const anarchyQuote = ANARCHY_QUOTES[Math.floor(Math.random() * ANARCHY_QUOTES.length)];
      addToQueue(`/w ${u} ${anarchyQuote}`);
      logCommandUsage(u, '$lucasbot quote', `No quote set, sent random: ${anarchyQuote}`);
    }
  }
  
  // === SAY COMMAND ===
  else if (msg.startsWith('$lucasbot say ')) {
    const sayMsg = fullMsg.substring(14).trim();
    if (sayMsg) {
      addToQueue(sayMsg);
      logCommandUsage(u, '$lucasbot say', `Sent to chat: "${sayMsg}"`);
    }
  }
  
  // === ADMIN COMMANDS ===
  else if (msg.includes('stop')) {
    if (u === ADMIN_USER) {
      stopWalking();
      addToQueue(`/w ${u} Movement stopped`);
      logCommandUsage(u, '$lucasbot stop', 'Movement stopped');
    }
  }
  else if (msg.includes('walk') || msg.includes('go')) {
    if (u === ADMIN_USER) {
      startWalking();
      addToQueue(`/w ${u} Starting navigation...`);
      logCommandUsage(u, '$lucasbot walk', 'Navigation started');
    }
  }
}

// --- READLINE SETUP ---
function setupReadline() {
  rl = readline.createInterface({ 
    input: process.stdin, 
    output: process.stdout,
    prompt: '> '
  });

  rl.on('line', (input) => {
    const trimmed = input.trim().toLowerCase();
    if (!trimmed) {
      rl.prompt();
      return;
    }

    // MODE SWITCHING
    if (trimmed === 'mode auto' || trimmed === 'auto') {
      MODE = 'AUTO';
      logToConsole('[MODE] Switched to AUTO mode (completes all 9 waypoints)');
      rl.prompt();
      return;
    }
    
    if (trimmed === 'mode manual' || trimmed === 'manual') {
      MODE = 'MANUAL';
      logToConsole('[MODE] Switched to MANUAL mode (stops at waypoint 8/lobby)');
      rl.prompt();
      return;
    }
    
    // GO FINAL
    if (trimmed === 'go final') {
      goToFinal();
      rl.prompt();
      return;
    }
    
    // STOP MOVEMENT
    if (trimmed === 'stop') {
      stopWalking();
      rl.prompt();
      return;
    }
    
    // START MOVEMENT
    if (trimmed === 'walk' || trimmed === 'go' || trimmed === 'start') {
      startWalking();
      rl.prompt();
      return;
    }
    
    // STATUS
    if (trimmed === 'status') {
      logToConsole(`[STATUS] Mode: ${MODE} | Walking: ${isWalking} | Waypoint: ${currentWaypointIndex + 1}/9 | TPS: ${calcTPS()}`);
      rl.prompt();
      return;
    }

    // CHAT/COMMANDS
    if (bot && bot.entity) {
      if (input.startsWith('/')) {
        bot.chat(input);
        logToConsole(`[SENT] ${input}`);
      } else {
        addToQueue(input);
        logToConsole(`[QUEUED] ${input}`);
      }
    } else {
      logToConsole('[ERROR] Bot not connected');
    }
    
    rl.prompt();
  });

  rl.on('close', () => {
    logToConsole('[SYSTEM] Shutting down...');
    saveStats();
    saveQuotes();
    if (bot) bot.quit();
    process.exit(0);
  });

  rl.prompt();
}

// Auto-save stats every 5 minutes
setInterval(() => {
  saveStats();
}, 300000);

// --- STARTUP MODE SELECTION ---
function startupModeSelection() {
  console.log('╔════════════════════════════════════╗');
  console.log('║   LUCASBOT v' + VERSION + ' - ANARCHY          ║');
  console.log('║    Created by ' + AUTHOR + '          ║');
  console.log('╚════════════════════════════════════╝');
  console.log('');
  console.log('⚡ SELECT MODE:');
  console.log('   [1] AUTO   - Completes all 9 waypoints automatically');
  console.log('   [2] MANUAL - Stops at waypoint 8, needs "go final" command');
  console.log('');
  console.log('Type 1 or 2 (or just press Enter for AUTO)');
  console.log('Auto-selecting AUTO mode in 30 seconds...');
  console.log('');

  const selectionRL = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: 'Select mode: '
  });

  let modeSelected = false;
  
  const autoSelectTimer = setTimeout(() => {
    if (!modeSelected) {
      modeSelected = true;
      MODE = 'AUTO';
      console.log('\n[MODE] Auto-selected: AUTO mode');
      selectionRL.close();
      startBot();
    }
  }, 30000);

  selectionRL.prompt();
  
  selectionRL.on('line', (input) => {
    if (modeSelected) return;
    
    const trimmed = input.trim();
    
    if (trimmed === '1' || trimmed === '' || trimmed.toLowerCase() === 'auto') {
      modeSelected = true;
      MODE = 'AUTO';
      console.log('[MODE] Selected: AUTO mode');
      clearTimeout(autoSelectTimer);
      selectionRL.close();
      startBot();
    } else if (trimmed === '2' || trimmed.toLowerCase() === 'manual') {
      modeSelected = true;
      MODE = 'MANUAL';
      console.log('[MODE] Selected: MANUAL mode');
      clearTimeout(autoSelectTimer);
      selectionRL.close();
      startBot();
    } else {
      console.log('Invalid input. Type 1 for AUTO or 2 for MANUAL');
      selectionRL.prompt();
    }
  });
}

function startBot() {
  console.log('');
  console.log('📋 CONSOLE COMMANDS:');
  console.log('   auto / manual  - Switch modes');
  console.log('   go final       - Go to waypoint 9 (manual only)');
  console.log('   stop / walk    - Control movement');
  console.log('   status         - Show current status');
  console.log('');
  console.log('🎮 CHAT COMMANDS: $lucasbot (3 pages)');
  console.log('=====================================');
  console.log(`[MODE] Running in ${MODE} mode`);
  console.log('');

  loadQuotes();
  loadStats();
  createBot();
  setupReadline();
}

// Start with mode selection
startupModeSelection();