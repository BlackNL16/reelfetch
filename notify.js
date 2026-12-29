// Sends short messages to Discord, Telegram, or ntfy. Events that happen close
// together are combined, so a refused season is one message and not twenty-four.

const MAX_LINES = 10;
const MAX_LENGTH = 1800;
const EVENTS = {
  downloads: "Downloads failed",
  imports: "Not imported",
  playlist: "Playlist",
  storage: "Disk space",
  added: "New in the playlist"
};
// Events that are off until someone turns them on.
const OPTIONAL_EVENTS = new Set(["added"]);
const CHANNELS = {
  discord: { label: "Discord", secrets: ["webhook"], fields: [], required: ["webhook"] },
  telegram: { label: "Telegram", secrets: ["token"], fields: ["chatId"], required: ["token", "chatId"] },
  ntfy: { label: "ntfy", secrets: ["token"], fields: ["url"], required: ["url"] }
};

// Merges new values into the stored ones. An empty secret keeps the old one,
// because stored secrets are never sent to the browser.
function mergeNotifications(next, previous = {}) {
  const merged = { events: {} };
  for (const [name, { secrets, fields }] of Object.entries(CHANNELS)) {
    const from = next?.[name] || {};
    const old = previous[name] || {};
    merged[name] = { enabled: typeof from.enabled === "boolean" ? from.enabled : old.enabled === true };
    for (const field of fields) merged[name][field] = typeof from[field] === "string" ? from[field].trim() : old[field] || "";
    for (const secret of secrets) merged[name][secret] = (typeof from[secret] === "string" && from[secret].trim()) || old[secret] || "";
  }
  for (const event of Object.keys(EVENTS)) {
    const value = next?.events?.[event];
    merged.events[event] = typeof value === "boolean" ? value : previous.events?.[event] ?? !OPTIONAL_EVENTS.has(event);
  }
  // The daily message follows the clock of whoever set it, not that of the container.
  const { hour, timeZone } = { ...previous.daily, ...next?.daily };
  merged.daily = {
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 18,
    timeZone: validTimeZone(timeZone) ? timeZone : "UTC"
  };
  return merged;
}

function validTimeZone(timeZone) {
  try {
    return typeof timeZone === "string" && Boolean(new Intl.DateTimeFormat("en", { timeZone }));
  } catch {
    return false;
  }
}

// The date, once the chosen hour has passed there. Otherwise null.
function dailyMessageDate({ hour, timeZone }, now = Date.now()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23"
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return Number(parts.hour) >= hour ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

function publicNotifications(settings) {
  const result = { events: { ...settings.events }, daily: { ...settings.daily } };
  for (const [name, { secrets, fields }] of Object.entries(CHANNELS)) {
    result[name] = { enabled: settings[name].enabled };
    for (const field of fields) result[name][field] = settings[name][field];
    for (const secret of secrets) result[name][`${secret}Configured`] = Boolean(settings[name][secret]);
  }
  return result;
}

function checkChannel(name, config) {
  const { label, required } = CHANNELS[name];
  if (required.some((field) => !config[field])) throw new Error(`Fill in all ${label} fields`);
  const address = { discord: config.webhook, ntfy: config.url }[name];
  if (address && !/^https?:\/\/[^/]+\/./.test(address)) throw new Error(`Enter the full ${label} address, including the part after the host name`);
}

function buildRequest(name, config, text) {
  const json = (url, body) => ({ url, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (name === "discord") return json(config.webhook, { content: text, allowed_mentions: { parse: [] } });
  if (name === "telegram") return json(`https://api.telegram.org/bot${config.token}/sendMessage`, { chat_id: config.chatId, text });
  return {
    url: config.url,
    headers: { title: "ReelFetch", ...(config.token ? { authorization: `Bearer ${config.token}` } : {}) },
    body: text
  };
}

// Errors never include the address, which holds the secret for some channels.
async function sendMessage(name, config, text) {
  const { label } = CHANNELS[name];
  checkChannel(name, config);
  let response;
  try {
    const { url, headers, body } = buildRequest(name, config, text);
    response = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(10000) });
    await response.body?.cancel();
  } catch {
    throw new Error(`Could not reach ${label}`);
  }
  if (!response.ok) throw new Error(`${label} answered with ${response.status}. Check the address and token`);
}

function formatMessage(pending) {
  const sections = [...pending].map(([event, lines]) => {
    const shown = lines.slice(0, MAX_LINES).map((line) => lines.length > 1 ? `- ${line}` : line);
    if (lines.length > MAX_LINES) shown.push(`and ${lines.length - MAX_LINES} more`);
    return `${EVENTS[event]}${lines.length > 1 ? ` (${lines.length})` : ""}\n${shown.join("\n")}`;
  });
  const text = `ReelFetch\n\n${sections.join("\n\n")}`;
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH - 1)}…` : text;
}

function createNotifier({ getSettings, delay }) {
  const pending = new Map();
  let timer = null;

  async function flush() {
    timer = null;
    if (!pending.size) return;
    const text = formatMessage(pending);
    pending.clear();
    const settings = getSettings();
    for (const name of Object.keys(CHANNELS).filter((channel) => settings[channel].enabled)) {
      await sendMessage(name, settings[name], text)
        .catch((error) => console.error("Could not send a notification:", error.message));
    }
  }

  function wants(event) {
    const settings = getSettings();
    return settings.events[event] && Object.keys(CHANNELS).some((name) => settings[name].enabled);
  }

  return {
    wants,
    add(event, line) {
      if (!wants(event)) return;
      pending.set(event, [...(pending.get(event) || []), line]);
      timer ??= setTimeout(flush, delay);
      timer.unref();
    },
    stop() {
      clearTimeout(timer);
      pending.clear();
    }
  };
}

module.exports = { CHANNELS, buildRequest, checkChannel, createNotifier, dailyMessageDate, formatMessage, mergeNotifications, publicNotifications, sendMessage };
