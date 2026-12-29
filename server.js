const http = require("node:http");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const zlib = require("node:zlib");
const { promisify } = require("node:util");
const { pipeline } = require("node:stream/promises");
const { URL } = require("node:url");
const {
  createHash,
  createPublicKey,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
  verify: verifySignature
} = require("node:crypto");
const { SqliteStore } = require("./storage");
const { importFiles, plainTitle, posterName, remotePath, serviceName } = require("./servarr");
const { CHANNELS, checkChannel, createNotifier, dailyMessageDate, mergeNotifications, publicNotifications, sendMessage } = require("./notify");

loadEnv(path.join(__dirname, ".env"));

const PORT = Number(process.env.PORT || 8787);
const DOWNLOAD_DIR = path.resolve(__dirname, process.env.DOWNLOAD_DIR || "/downloads");
const DATA_DIR = path.resolve(__dirname, process.env.DATA_DIR || "data");
const PLAYLIST_CACHE_FILE = path.join(DATA_DIR, "playlist-cache.m3u.gz");
const DATABASE_FILE = path.join(DATA_DIR, "reelfetch.db");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const MONITORED_FILE = path.join(DATA_DIR, "monitored.json");
const DOWNLOAD_HISTORY_FILE = path.join(DATA_DIR, "download-history.json");
const MAX_CONCURRENT = Math.max(1, Number(process.env.MAX_CONCURRENT_DOWNLOADS || 2));
const PUBLIC_DIR = path.join(__dirname, "public");
const store = new SqliteStore(DATABASE_FILE);

let library = [];
let settings = {
  playlistUrl: process.env.M3U_URL || "",
  movieDownloadPath: process.env.MOVIES_DOWNLOAD_DIR || "/downloads/Movies",
  seriesDownloadPath: process.env.SERIES_DOWNLOAD_DIR || "/downloads/Series",
  adultContentEnabled: false,
  hiddenGroups: [],
  authMode: "none",
  basicUsername: "",
  basicPasswordHash: "",
  oidcIssuer: "",
  oidcClientId: "",
  oidcClientSecret: "",
  oidcBaseUrl: "",
  oidcForceLogin: true,
  oidcGroupsClaim: "groups",
  oidcAdminGroup: "reelfetch-admins",
  oidcUserGroup: "reelfetch-users",
  oidcUnmatchedRole: "deny",
  sonarrUrl: "",
  sonarrApiKey: "",
  radarrUrl: "",
  radarrApiKey: "",
  sonarrImport: false,
  sonarrPath: "",
  radarrImport: false,
  radarrPath: "",
  minFreeGb: 5,
  notifications: mergeNotifications({}),
  queueRetentionHours: 24,
  monitorIntervalMinutes: monitorInterval(process.env.MONITOR_INTERVAL_MINUTES, 15)
};
let users = [];
let monitored = [];
let downloadHistory = [];
// Lookups by history key, and the titles that have at least one download.
let historyByKey = new Map();
let historyBySource = new Map();
let downloadedTitles = new Set();
let libraryMeta = { refreshedAt: null, error: null, sourceConfigured: Boolean(settings.playlistUrl) };
const queue = [];
const clients = new Set();
const sessions = new Map();
const oidcFlows = new Map();
const loginFailures = new Map();
const downloadControllers = new Map();
const activeDownloads = new Set();
const AUTH_MODES = new Set(["none", "basic", "forms", "oidc"]);
const USER_ROLES = new Set(["admin", "user"]);
const OIDC_UNMATCHED_ROLES = new Set(["deny", "user"]);
const SKYHOOK_TIMEOUT = 15000;
const SERVARR_TIMEOUT = 15000;
const MAX_DOWNLOAD_HISTORY = 50000;
const RESUME_OVERLAP = 1024 * 1024;
const RETRY_PROGRESS = 5 * 1024 * 1024;
const RETRY_DELAYS = secondsList(process.env.DOWNLOAD_RETRY_SECONDS, [5, 15, 30, 60, 120]);
const [CONNECTION_COOLDOWN] = secondsList(process.env.CONNECTION_COOLDOWN_SECONDS, [5]);
let connectionsFreeAt = 0;
let queueTimer = null;
const ACTIVE_JOB_STATUSES = new Set(["queued", "downloading", "paused"]);
let refreshPromise = null;
const [NOTIFICATION_DELAY] = secondsList(process.env.NOTIFICATION_DELAY_SECONDS, [30]);
const notifier = createNotifier({ getSettings: () => settings.notifications, delay: NOTIFICATION_DELAY });
let monitorTimer = null;
let cleanupTimer = null;
let shuttingDown = false;

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const index = line.indexOf("=");
    if (index < 1) continue;
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (!(key in process.env)) process.env[key] = value;
  }
}

function secondsList(value, fallback) {
  const seconds = String(value || "").split(",").filter((item) => item.trim()).map(Number);
  return (seconds.length && seconds.every((item) => item >= 0) ? seconds : fallback).map((item) => item * 1000);
}

function parseAttributes(line) {
  const attributes = {};
  const regex = /([\w-]+)="([^"]*)"/g;
  for (const match of line.matchAll(regex)) attributes[match[1]] = match[2];
  return attributes;
}

function splitExtinf(line) {
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '"') quoted = !quoted;
    if (line[index] === "," && !quoted) {
      return { metadata: line.slice(0, index), title: line.slice(index + 1).trim() };
    }
  }
  return { metadata: line, title: "" };
}

// Prefixes such as "NL | ", "UK: ", or "EN - ". Only known codes count before a
// colon or dash, so "Dune: Part Two" and "Thor: Ragnarok" keep their first word.
const LANGUAGE_CODES = "NL|BE|EN|ENG|UK|GB|US|USA|CA|AU|DE|GER|AT|CH|FR|FRA|ES|ESP|IT|ITA|PT|PL|TR|SE|NO|DK|FI|RO|GR|RU|AR|IN|LAT|MULTI|VIP|4K|UHD|FHD|HD";
const TITLE_PREFIX = new RegExp(`^\\s*(?:(?:${LANGUAGE_CODES})\\s*(?::|\\s-\\s)|[A-Z0-9]{2,5}\\s*\\|)\\s*`);

function cleanTitle(title) {
  let cleaned = title.replace(/\s+/g, " ").trim();
  while (TITLE_PREFIX.test(cleaned)) cleaned = cleaned.replace(TITLE_PREFIX, "");
  return cleaned.trim();
}

const EPISODE_PATTERNS = [
  // S01E02, S01 E02, S01.E02, S1 - Ep 2, and a year as the season: S2025 E14
  { pattern: /(?<![a-z0-9])S(\d{1,5})[\s._-]*EP?[\s._]*(\d{1,4})(?!\d)/i, certain: true },
  { pattern: /(?<![a-z])(?:season|seizoen|staffel|saison|temporada|stagione)\s*(\d{1,4})[\s,._:-]*(?:episode|aflevering|folge|épisode|episodio|afl|ep)\.?\s*(\d{1,4})(?!\d)/i, certain: true },
  // 1x02. Two digits for the episode, so "4x4" and "16x9" are left alone.
  { pattern: /(?<![\w.])(\d{1,2})x(\d{2,3})(?!\w)/i, certain: false }
];

function episodeInfo(title) {
  for (const { pattern, certain } of EPISODE_PATTERNS) {
    const match = title.match(pattern);
    if (!match) continue;
    const season = Number(match[1]);
    let seriesTitle = cleanTitle(title.slice(0, match.index).replace(/[\s\-_.:|]+$/, ""));
    // With a year as the season, "F1 Races 2024" and "F1 Races 2025" are one series.
    if (season >= 1900) seriesTitle = seriesTitle.replace(/(?<=\S)\s+(?:19|20)\d{2}$/, "");
    return { season, episode: Number(match[2]), seriesTitle, certain };
  }
  return null;
}

// Many providers put the type in the address: /movie/, /series/, or /live/.
function typeFromAddress(url) {
  const match = String(url).match(/^[a-z]+:\/\/[^/]+(?:\/[^/?]+)*?\/(movies?|vod|series|live)\//i);
  if (!match) return null;
  const segment = match[1].toLowerCase();
  return segment === "series" || segment === "live" ? segment : "movie";
}

// typedAddresses means that this playlist uses such addresses. An address without
// a type is then a channel, even when it is called "Series HD" or "Movies 24/7".
function classifyEntry(group, title, url, { typedAddresses = false } = {}) {
  const episode = episodeInfo(title);
  const addressType = typeFromAddress(url);
  if (addressType === "movie" && episode?.certain) return "series";
  if (addressType) return addressType;
  if (episode) return "series";
  const isFile = /\.(mp4|mkv|avi|mov|m4v|wmv|mpg|mpeg|flv)(?:\?|$)/i.test(url);
  if (typedAddresses && !isFile) return "live";
  // The group decides, not the title: "The Truman Show" is a movie.
  if (/\b(\w*series?|shows?|episodes?|seasons?|seizoen(?:en)?)\b/i.test(group)) return "series";
  if (/\b(movies?|vod|\w*films?|cinema)\b/i.test(group)) return "movie";
  return isFile ? "movie" : "live";
}

function isAdultEntry(group, title) {
  const groupText = group.toLowerCase();
  const titleText = title.toLowerCase();
  const adultGroup = /\b(adult|adults|xxx|porn|porno|erotic|erotica)\b/.test(groupText) || /(?:^|\W)18\+(?:\W|$)/.test(groupText);
  const explicitTitle = /\b(xxx|porn|porno|pornhub|brazzers)\b/.test(titleText) || /(?:^|\W)18\+(?:\W|$)/.test(titleText);
  return adultGroup || explicitTitle;
}

function extractYear(title) {
  const parenthesized = title.match(/\((19\d{2}|20\d{2})\)/);
  if (parenthesized) return Number(parenthesized[1]);
  // A year at the start is part of the name: "1917", "1971: The Year That…".
  const matches = [...title.matchAll(/\b(19\d{2}|20\d{2})\b/g)].filter((match) => match.index > 0);
  return matches.length ? Number(matches.at(-1)[1]) : null;
}

// "Frasier (2023)" has a year. "F1 1994-2017" is a period, not a release year.
function seriesYear(title) {
  return /\b\d{4}\s*[-–]\s*\d{4}\b/.test(title) ? null : extractYear(title);
}

function stableId(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function parseM3U(text) {
  const rows = [];
  const lines = text.split(/\r?\n/);
  const typedAddresses = lines.some((line) => ["movie", "series"].includes(typeFromAddress(line.trim())));
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line.startsWith("#EXTINF:")) continue;
    let url = "";
    for (let next = index + 1; next < lines.length; next += 1) {
      const candidate = lines[next].trim();
      if (!candidate || candidate.startsWith("#")) continue;
      url = candidate;
      index = next;
      break;
    }
    if (!url) continue;
    const { metadata, title: listedTitle } = splitExtinf(line);
    const attributes = parseAttributes(metadata);
    const rawTitle = listedTitle || attributes["tvg-name"] || "Untitled";
    const title = cleanTitle(attributes["tvg-name"] || rawTitle);
    const group = attributes["group-title"]?.trim() || "Uncategorized";
    const type = classifyEntry(group, title, url, { typedAddresses });
    if (type === "live") continue;
    const episode = type === "series" ? episodeInfo(title) : null;
    rows.push({
      id: stableId(url),
      type,
      title,
      displayTitle: episode?.seriesTitle || title,
      group,
      isAdult: isAdultEntry(group, title),
      logo: attributes["tvg-logo"] || "",
      url,
      year: extractYear(title),
      season: episode?.season ?? null,
      episode: episode?.episode ?? null
    });
  }

  const movies = rows.filter((item) => item.type === "movie").map((item) => ({
    ...item,
    genres: [item.group],
    items: [{ id: item.id, title: item.title, url: item.url }]
  }));

  const seriesGroups = new Map();
  for (const episode of rows.filter((item) => item.type === "series")) {
    const key = `${episode.displayTitle.toLowerCase()}|${episode.group.toLowerCase()}`;
    if (!seriesGroups.has(key)) {
      seriesGroups.set(key, {
        id: `series-${stableId(key)}`,
        type: "series",
        title: episode.displayTitle,
        displayTitle: episode.displayTitle,
        group: episode.group,
        isAdult: isAdultEntry(episode.group, episode.displayTitle),
        genres: [episode.group],
        logo: episode.logo,
        year: seriesYear(episode.displayTitle),
        items: []
      });
    }
    const series = seriesGroups.get(key);
    if (!series.logo && episode.logo) series.logo = episode.logo;
    series.items.push(episode);
  }

  const series = [...seriesGroups.values()].map((item) => ({
    ...item,
    seasons: [...new Set(item.items.map((episode) => episode.season).filter((season) => season !== null))].sort((a, b) => a - b),
    episodeCount: item.items.length
  }));

  return [...movies, ...series].sort((a, b) => a.title.localeCompare(b.title));
}

// Identifies a stream without its host or credentials, e.g. "123.mkv".
function sourceFileName(mediaUrl) {
  try {
    const name = path.posix.basename(new URL(mediaUrl).pathname);
    return /\.[a-z0-9]{2,5}$/i.test(name) ? name : null;
  } catch {
    return null;
  }
}

// Movie IDs derive from the stream URL, so a new provider login or host changes
// them. Reconnect monitored movies by title and year, using the file name to
// separate duplicates. Ambiguous matches are left alone.
function relinkMonitoredMovies(items, media) {
  const movies = media.filter((item) => item.type === "movie");
  const byId = new Map(movies.map((item) => [item.id, item]));
  const linked = new Set(items.map((item) => item.mediaId).filter((id) => byId.has(id)));
  let changed = false;
  for (const item of items) {
    if (item.type !== "movie") continue;
    let match = byId.get(item.mediaId);
    if (!match) {
      const sameTitle = movies.filter((movie) => movie.title === item.sourceTitle
        && (movie.year || null) === (item.sourceYear || null));
      const sameFile = item.sourceFile
        ? sameTitle.filter((movie) => sourceFileName(movie.items[0].url) === item.sourceFile)
        : [];
      const candidates = sameFile.length ? sameFile : sameTitle;
      if (candidates.length !== 1 || linked.has(candidates[0].id)) continue;
      match = candidates[0];
      item.mediaId = match.id;
      linked.add(match.id);
      changed = true;
    }
    const sourceFile = sourceFileName(match.items[0].url);
    if ((item.sourceFile || null) !== sourceFile) {
      item.sourceFile = sourceFile;
      changed = true;
    }
  }
  return changed;
}

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);
let cachedPlaylistHash = null;

function playlistCacheHeader() {
  return `#REELFETCH-SOURCE ${createHash("sha256").update(settings.playlistUrl).digest("hex")}\n`;
}

// Keeps the last playlist on disk, so a restart does not depend on the provider.
// The time of the file is the time of the last successful refresh.
async function cachePlaylist(text) {
  try {
    const content = playlistCacheHeader() + text;
    const hash = createHash("sha256").update(content).digest("hex");
    if (hash === cachedPlaylistHash) {
      await fsp.utimes(PLAYLIST_CACHE_FILE, new Date(), new Date());
      return;
    }
    const temporary = `${PLAYLIST_CACHE_FILE}.tmp`;
    await fsp.writeFile(temporary, await gzip(content), { mode: 0o600 });
    await fsp.rename(temporary, PLAYLIST_CACHE_FILE);
    cachedPlaylistHash = hash;
  } catch (error) {
    cachedPlaylistHash = null;
    console.error("Could not save the playlist for the next start:", error.message);
  }
}

async function loadCachedLibrary() {
  if (!settings.playlistUrl || !fs.existsSync(PLAYLIST_CACHE_FILE)) return;
  try {
    const content = (await gunzip(await fsp.readFile(PLAYLIST_CACHE_FILE))).toString("utf8");
    if (!content.startsWith(playlistCacheHeader())) return;
    const { mtime } = await fsp.stat(PLAYLIST_CACHE_FILE);
    const saved = parseM3U(content);
    trackAdded(saved, mtime.getTime());
    library = saved;
    libraryMeta = { refreshedAt: mtime.toISOString(), error: null, sourceConfigured: true, itemCount: library.length };
    cachedPlaylistHash = createHash("sha256").update(content).digest("hex");
  } catch (error) {
    console.error("Could not read the saved playlist:", error.message);
  }
}

const PLAYLIST_FAILURES_BEFORE_NOTICE = 3;
let playlistFailures = 0;

function playlistWorks() {
  if (playlistFailures >= PLAYLIST_FAILURES_BEFORE_NOTICE) notifier.add("playlist", "The playlist can be loaded again");
  playlistFailures = 0;
}

function playlistFailed(error) {
  playlistFailures += 1;
  if (playlistFailures === PLAYLIST_FAILURES_BEFORE_NOTICE) {
    notifier.add("playlist", `The playlist could not be loaded ${playlistFailures} times in a row: ${error.message}`);
  }
}

async function performLibraryRefresh() {
  if (!settings.playlistUrl) throw new Error("Playlist URL is not configured");
  const response = await fetch(settings.playlistUrl, {
    headers: { "user-agent": "ReelFetch/1.0" },
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error(`Playlist request failed with ${response.status}`);
  const text = await response.text();
  // Some providers answer with an empty page when something is wrong.
  if (!text.includes("#EXTINF")) throw new Error("The playlist has no entries");
  const next = parseM3U(text);
  trackAdded(next, Date.now());
  library = next;
  await cachePlaylist(text);
  playlistWorks();
  libraryMeta = {
    refreshedAt: new Date().toISOString(),
    error: null,
    sourceConfigured: true,
    itemCount: library.length
  };
  if (relinkMonitoredMovies(monitored, library)) await saveMonitored();
  await reconcileMonitoredDownloads();
  sendDailyMessage();
  broadcast("library", libraryMeta);
  return library;
}

function refreshLibrary() {
  if (!refreshPromise) {
    refreshPromise = performLibraryRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

function monitorInterval(value, fallback = 15) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(5, Math.min(1440, parsed)) : fallback;
}

function freeSpaceSetting(value, fallback) {
  const parsed = value === null || value === "" ? NaN : Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100000, parsed)) : fallback;
}

function groupNames(value, fallback) {
  return Array.isArray(value) ? [...new Set(value.filter((name) => typeof name === "string" && name))] : fallback;
}

async function loadSettings() {
  try {
    const saved = store.loadSettings();
    if (saved) settings = {
      playlistUrl: typeof saved.playlistUrl === "string" ? saved.playlistUrl : settings.playlistUrl,
      movieDownloadPath: typeof saved.movieDownloadPath === "string" && saved.movieDownloadPath.trim()
        ? saved.movieDownloadPath.trim()
        : settings.movieDownloadPath,
      seriesDownloadPath: typeof saved.seriesDownloadPath === "string" && saved.seriesDownloadPath.trim()
        ? saved.seriesDownloadPath.trim()
        : settings.seriesDownloadPath,
      adultContentEnabled: saved.adultContentEnabled === true,
      hiddenGroups: groupNames(saved.hiddenGroups, []),
      authMode: AUTH_MODES.has(saved.authMode) ? saved.authMode : "none",
      basicUsername: typeof saved.basicUsername === "string" ? saved.basicUsername : "",
      basicPasswordHash: typeof saved.basicPasswordHash === "string" ? saved.basicPasswordHash : "",
      oidcIssuer: typeof saved.oidcIssuer === "string" ? saved.oidcIssuer : "",
      oidcClientId: typeof saved.oidcClientId === "string" ? saved.oidcClientId : "",
      oidcClientSecret: typeof saved.oidcClientSecret === "string" ? saved.oidcClientSecret : "",
      oidcBaseUrl: typeof saved.oidcBaseUrl === "string" ? saved.oidcBaseUrl : "",
      oidcForceLogin: saved.oidcForceLogin !== false,
      oidcGroupsClaim: typeof saved.oidcGroupsClaim === "string" ? saved.oidcGroupsClaim : "groups",
      oidcAdminGroup: typeof saved.oidcAdminGroup === "string" ? saved.oidcAdminGroup : "reelfetch-admins",
      oidcUserGroup: typeof saved.oidcUserGroup === "string" ? saved.oidcUserGroup : "reelfetch-users",
      oidcUnmatchedRole: OIDC_UNMATCHED_ROLES.has(saved.oidcUnmatchedRole) ? saved.oidcUnmatchedRole : "deny",
      sonarrUrl: typeof saved.sonarrUrl === "string" ? saved.sonarrUrl.replace(/\/+$/, "") : "",
      sonarrApiKey: typeof saved.sonarrApiKey === "string" ? saved.sonarrApiKey : "",
      radarrUrl: typeof saved.radarrUrl === "string" ? saved.radarrUrl.replace(/\/+$/, "") : "",
      radarrApiKey: typeof saved.radarrApiKey === "string" ? saved.radarrApiKey : "",
      sonarrImport: saved.sonarrImport === true,
      sonarrPath: typeof saved.sonarrPath === "string" ? saved.sonarrPath : "",
      radarrImport: saved.radarrImport === true,
      radarrPath: typeof saved.radarrPath === "string" ? saved.radarrPath : "",
      minFreeGb: freeSpaceSetting(saved.minFreeGb, 5),
      notifications: mergeNotifications(saved.notifications),
      queueRetentionHours: Number.isFinite(Number(saved.queueRetentionHours))
        ? Math.max(1, Math.min(720, Number(saved.queueRetentionHours)))
        : 24,
      monitorIntervalMinutes: monitorInterval(saved.monitorIntervalMinutes, settings.monitorIntervalMinutes)
    };
  } catch (error) {
    console.error("Could not load settings:", error);
  }
  libraryMeta.sourceConfigured = Boolean(settings.playlistUrl);
}

async function saveSettings(next) {
  settings = {
    playlistUrl: typeof next.playlistUrl === "string" ? next.playlistUrl.trim() : settings.playlistUrl,
    movieDownloadPath: typeof next.movieDownloadPath === "string" && next.movieDownloadPath.trim()
      ? next.movieDownloadPath.trim()
      : settings.movieDownloadPath,
    seriesDownloadPath: typeof next.seriesDownloadPath === "string" && next.seriesDownloadPath.trim()
      ? next.seriesDownloadPath.trim()
      : settings.seriesDownloadPath,
    adultContentEnabled: next.adultContentEnabled === true,
    hiddenGroups: groupNames(next.hiddenGroups, settings.hiddenGroups),
    authMode: AUTH_MODES.has(next.authMode) ? next.authMode : settings.authMode,
    basicUsername: typeof next.basicUsername === "string" ? next.basicUsername.trim() : settings.basicUsername,
    basicPasswordHash: typeof next.basicPasswordHash === "string" ? next.basicPasswordHash : settings.basicPasswordHash,
    oidcIssuer: typeof next.oidcIssuer === "string" ? next.oidcIssuer.trim().replace(/\/+$/, "") : settings.oidcIssuer,
    oidcClientId: typeof next.oidcClientId === "string" ? next.oidcClientId.trim() : settings.oidcClientId,
    oidcClientSecret: typeof next.oidcClientSecret === "string" ? next.oidcClientSecret : settings.oidcClientSecret,
    oidcBaseUrl: typeof next.oidcBaseUrl === "string" ? next.oidcBaseUrl.trim().replace(/\/+$/, "") : settings.oidcBaseUrl,
    oidcForceLogin: next.oidcForceLogin !== false,
    oidcGroupsClaim: typeof next.oidcGroupsClaim === "string" ? next.oidcGroupsClaim.trim() : settings.oidcGroupsClaim,
    oidcAdminGroup: typeof next.oidcAdminGroup === "string" ? next.oidcAdminGroup.trim() : settings.oidcAdminGroup,
    oidcUserGroup: typeof next.oidcUserGroup === "string" ? next.oidcUserGroup.trim() : settings.oidcUserGroup,
    oidcUnmatchedRole: OIDC_UNMATCHED_ROLES.has(next.oidcUnmatchedRole) ? next.oidcUnmatchedRole : settings.oidcUnmatchedRole,
    sonarrUrl: typeof next.sonarrUrl === "string" ? next.sonarrUrl.trim().replace(/\/+$/, "") : settings.sonarrUrl,
    sonarrApiKey: typeof next.sonarrApiKey === "string" ? next.sonarrApiKey : settings.sonarrApiKey,
    radarrUrl: typeof next.radarrUrl === "string" ? next.radarrUrl.trim().replace(/\/+$/, "") : settings.radarrUrl,
    radarrApiKey: typeof next.radarrApiKey === "string" ? next.radarrApiKey : settings.radarrApiKey,
    sonarrImport: typeof next.sonarrImport === "boolean" ? next.sonarrImport : settings.sonarrImport,
    sonarrPath: typeof next.sonarrPath === "string" ? next.sonarrPath.trim() : settings.sonarrPath,
    radarrImport: typeof next.radarrImport === "boolean" ? next.radarrImport : settings.radarrImport,
    radarrPath: typeof next.radarrPath === "string" ? next.radarrPath.trim() : settings.radarrPath,
    minFreeGb: freeSpaceSetting(next.minFreeGb, settings.minFreeGb),
    notifications: mergeNotifications(next.notifications, settings.notifications),
    queueRetentionHours: Number.isFinite(Number(next.queueRetentionHours))
      ? Math.max(1, Math.min(720, Number(next.queueRetentionHours)))
      : settings.queueRetentionHours,
    monitorIntervalMinutes: monitorInterval(next.monitorIntervalMinutes, settings.monitorIntervalMinutes)
  };
  store.saveSettings(settings);
  libraryMeta.sourceConfigured = Boolean(settings.playlistUrl);
}

async function loadUsers() {
  try {
    const saved = store.loadUsers();
    users = Array.isArray(saved) ? saved.filter((user) => user && user.id && USER_ROLES.has(user.role)) : [];
  } catch (error) {
    console.error("Could not load users:", error);
  }
  if (!users.length && settings.basicUsername && settings.basicPasswordHash) {
    users.push({
      id: randomUUID(),
      source: "local",
      username: settings.basicUsername,
      displayName: settings.basicUsername,
      passwordHash: settings.basicPasswordHash,
      role: "admin",
      enabled: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: null
    });
    await saveUsers();
  }
}

async function saveUsers() {
  store.saveUsers(users);
}

async function loadMonitored() {
  try {
    const saved = store.loadMonitored();
    monitored = Array.isArray(saved) ? saved.filter((item) => item && item.id && item.mediaId && item.type) : [];
  } catch (error) {
    console.error("Could not load monitored titles:", error);
  }
}

async function saveMonitored() {
  store.saveMonitored(monitored);
}

async function loadDownloadHistory() {
  try {
    const saved = store.loadDownloadHistory();
    downloadHistory = Array.isArray(saved) ? saved.filter((item) => item && item.key && item.completedAt) : [];
    indexDownloadHistory();
  } catch (error) {
    console.error("Could not load download history:", error);
  }
}

async function saveDownloadHistory() {
  store.saveDownloadHistory(downloadHistory);
}

async function loadQueueJobs() {
  const saved = store.loadQueueJobs();
  for (const job of saved.filter((item) => item && item.id && item.item && item.status)) {
    if (job.status === "downloading") {
      job.status = "queued";
      job.startedAt = null;
      job.speed = 0;
      job.recoveredAt = new Date().toISOString();
      job.recoveryNote = "Requeued after ReelFetch restarted";
      store.saveQueueJob(job);
    }
    queue.push(job);
  }
  sortQueue();
  cleanupFinishedQueue();
}

function persistQueueJob(job) {
  store.saveQueueJob(job);
}

function publicSettings() {
  const localAdmin = users.find((user) => user.source === "local" && user.role === "admin" && user.enabled !== false);
  return {
    playlistConfigured: Boolean(settings.playlistUrl),
    movieDownloadPath: settings.movieDownloadPath,
    seriesDownloadPath: settings.seriesDownloadPath,
    adultContentEnabled: settings.adultContentEnabled,
    hiddenGroups: settings.hiddenGroups,
    authMode: settings.authMode,
    basicUsername: settings.basicUsername || localAdmin?.username || "",
    basicPasswordConfigured: Boolean(settings.basicPasswordHash || localAdmin?.passwordHash),
    oidcIssuer: settings.oidcIssuer,
    oidcClientId: settings.oidcClientId,
    oidcClientSecretConfigured: Boolean(settings.oidcClientSecret),
    oidcBaseUrl: settings.oidcBaseUrl,
    oidcForceLogin: settings.oidcForceLogin,
    oidcGroupsClaim: settings.oidcGroupsClaim,
    oidcAdminGroup: settings.oidcAdminGroup,
    oidcUserGroup: settings.oidcUserGroup,
    oidcUnmatchedRole: settings.oidcUnmatchedRole,
    sonarrUrl: settings.sonarrUrl,
    sonarrApiKeyConfigured: Boolean(settings.sonarrApiKey),
    radarrUrl: settings.radarrUrl,
    radarrApiKeyConfigured: Boolean(settings.radarrApiKey),
    sonarrImport: settings.sonarrImport,
    sonarrPath: settings.sonarrPath,
    radarrImport: settings.radarrImport,
    radarrPath: settings.radarrPath,
    queueRetentionHours: settings.queueRetentionHours,
    monitorIntervalMinutes: settings.monitorIntervalMinutes,
    minFreeGb: settings.minFreeGb,
    notifications: publicNotifications(settings.notifications)
  };
}

function publicUser(user) {
  return {
    id: user.id,
    source: user.source,
    username: user.username,
    displayName: user.displayName || user.username,
    role: user.role,
    enabled: user.enabled !== false,
    groups: user.groups || [],
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null
  };
}

function localUserByUsername(username) {
  return users.find((user) => user.source === "local" && user.enabled !== false && safeEqualText(user.username, username));
}

function authenticateLocalUser(username, password) {
  const user = localUserByUsername(username);
  return user && verifyPassword(password, user.passwordHash) ? user : null;
}

function mapGroupsToRole(groups, mapping) {
  const normalized = new Set(groups.map(String));
  if (mapping.adminGroup && normalized.has(mapping.adminGroup)) return "admin";
  if (mapping.userGroup && normalized.has(mapping.userGroup)) return "user";
  return mapping.unmatchedRole === "user" ? "user" : null;
}

function roleFromOidcGroups(groups) {
  return mapGroupsToRole(groups, {
    adminGroup: settings.oidcAdminGroup,
    userGroup: settings.oidcUserGroup,
    unmatchedRole: settings.oidcUnmatchedRole
  });
}

function claimValues(claims, claimName) {
  const value = claimName.split(".").reduce((current, key) => current?.[key], claims);
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") return value.split(/[,\s]+/).filter(Boolean);
  return [];
}

async function provisionOidcUser(claims) {
  const groups = claimValues(claims, settings.oidcGroupsClaim);
  const role = roleFromOidcGroups(groups);
  if (!role) throw new Error("Your OpenID Connect groups do not grant ReelFetch access");
  const subject = `${settings.oidcIssuer}|${claims.sub}`;
  let user = users.find((candidate) => candidate.source === "oidc" && candidate.subject === subject);
  if (!user) {
    user = {
      id: randomUUID(),
      source: "oidc",
      subject,
      username: claims.preferred_username || claims.email || claims.sub,
      displayName: claims.name || claims.preferred_username || claims.email || claims.sub,
      role,
      groups,
      enabled: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString()
    };
    users.push(user);
  } else {
    if (user.enabled === false) throw new Error("This ReelFetch account is disabled");
    user.username = claims.preferred_username || claims.email || user.username;
    user.displayName = claims.name || claims.preferred_username || claims.email || user.displayName;
    user.role = role;
    user.groups = groups;
    user.lastLoginAt = new Date().toISOString();
  }
  await saveUsers();
  return user;
}

async function ensureLocalAdmin(username, passwordHash) {
  if (!username || !passwordHash) return null;
  let user = users.find((candidate) => candidate.source === "local" && candidate.username === username);
  if (!user) {
    user = {
      id: randomUUID(),
      source: "local",
      username,
      displayName: username,
      passwordHash,
      role: "admin",
      enabled: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: null
    };
    users.push(user);
  } else {
    user.passwordHash = passwordHash;
    user.role = "admin";
    user.enabled = true;
  }
  await saveUsers();
  return user;
}

function enabledAdminCount(excludingId = null) {
  return users.filter((user) => user.id !== excludingId && user.enabled !== false && user.role === "admin").length;
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored).split(":");
  if (!salt || !expectedHex) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function parseCookies(request) {
  return Object.fromEntries((request.headers.cookie || "").split(";").map((part) => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1))];
  }).filter(([key]) => key));
}

function basicUser(request) {
  const header = request.headers.authorization || "";
  if (!header.startsWith("Basic ")) return null;
  try {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    const username = separator >= 0 ? decoded.slice(0, separator) : decoded;
    const password = separator >= 0 ? decoded.slice(separator + 1) : "";
    return authenticateLocalUser(username, password);
  } catch {
    return null;
  }
}

function authenticatedSession(request) {
  const token = parseCookies(request).reelfetch_session;
  const key = token ? sessionKey(token) : null;
  const session = key ? sessions.get(key) : null;
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    dropSession(key);
    return null;
  }
  const user = users.find((candidate) => candidate.id === session.userId && candidate.enabled !== false);
  if (!user) {
    dropSession(key);
    return null;
  }
  return { ...session, user };
}

// The sign-in page and the browser tab need these before anyone is signed in.
const PUBLIC_IMAGES = new Set(["/logo.svg", "/favicon.svg", "/favicon.png", "/apple-touch-icon.png"]);

function isPublicPath(pathname) {
  return pathname === "/api/auth/status"
    || pathname === "/api/health"
    || pathname === "/auth/login"
    || pathname === "/auth/local"
    || pathname === "/auth/callback"
    || pathname === "/auth/logout"
    || PUBLIC_IMAGES.has(pathname);
}

function authenticationResult(request, pathname) {
  if (isPublicPath(pathname)) return { ok: true, user: null };
  if (settings.authMode === "none") {
    return { ok: true, user: { id: "anonymous-admin", username: "anonymous", displayName: "Anonymous", role: "admin", source: "none" } };
  }
  if (settings.authMode === "basic") {
    const user = basicUser(request);
    return { ok: Boolean(user), mode: "basic", user };
  }
  const session = authenticatedSession(request);
  return { ok: Boolean(session), mode: settings.authMode, user: session?.user || null };
}

function unauthorized(request, response, mode) {
  if (mode === "basic") {
    response.writeHead(401, {
      "content-type": "application/json; charset=utf-8",
      "www-authenticate": 'Basic realm="ReelFetch", charset="UTF-8"'
    });
    return response.end(JSON.stringify({ error: "Authentication required" }));
  }
  if (request.url.startsWith("/api/")) return json(response, 401, { error: "Authentication required", loginUrl: "/auth/login" });
  response.writeHead(302, { location: "/auth/login" });
  response.end();
}

async function oidcDiscovery() {
  if (!settings.oidcIssuer) throw new Error("OIDC issuer is not configured");
  const response = await fetch(`${settings.oidcIssuer}/.well-known/openid-configuration`, {
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(`OIDC discovery failed with ${response.status}`);
  return response.json();
}

function oidcCallbackUrl() {
  if (!settings.oidcBaseUrl) throw new Error("OIDC public URL is not configured");
  return `${settings.oidcBaseUrl}/auth/callback`;
}

function base64Url(buffer) {
  return Buffer.from(buffer).toString("base64url");
}

function loginPage(error = "", csrfToken = "", options = {}) {
  const local = options.local === true || settings.authMode === "forms";
  if (local) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in · ReelFetch</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.png" type="image/png" sizes="48x48"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><style>
    :root{color-scheme:dark;font-family:system-ui,sans-serif}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08111a;color:#edf3f8}.card{width:min(390px,calc(100% - 32px));padding:30px;border:1px solid #26394a;border-radius:6px;background:#0d1924;box-shadow:0 24px 70px #0008}.brand{display:flex;align-items:center;gap:10px;margin-bottom:26px;font-size:21px;font-weight:800}.mark{width:36px;height:36px}h1{margin:0 0 8px;font-size:23px}p{margin:0 0 22px;color:#94a3b2;font-size:13px;line-height:1.5}form{display:grid;gap:12px}label{display:grid;gap:6px;color:#b8c5d0;font-size:11px;font-weight:700}input{height:42px;padding:0 12px;border:1px solid #26394a;border-radius:4px;outline:0;background:#09131d;color:#fff;font:inherit}input:focus{border-color:#2789e8;box-shadow:0 0 0 2px #2789e824}button{height:42px;margin-top:4px;border:0;border-radius:4px;background:#2789e8;color:#fff;font-weight:750;cursor:pointer}.error{margin-bottom:16px;padding:10px;border:1px solid #9d3d49;background:#351820;color:#ffbbc3;font-size:12px}</style></head><body><main class="card"><div class="brand"><img class="mark" src="/logo.svg" alt="">ReelFetch</div><h1>${options.backup ? "Emergency local sign in" : "Sign in"}</h1><p>${options.backup ? "Use a local administrator account if the OpenID provider is unavailable." : "Enter your ReelFetch credentials to continue."}</p>${error ? `<div class="error">${escapeHtmlServer(error)}</div>` : ""}<form method="post" action="${options.backup ? "/auth/local" : "/auth/login"}"><input type="hidden" name="csrf" value="${escapeHtmlServer(csrfToken)}"><label>Username<input name="username" autocomplete="username" required autofocus></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button type="submit">Sign in</button></form></main></body></html>`;
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in · ReelFetch</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.png" type="image/png" sizes="48x48"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><style>
  :root{color-scheme:dark;font-family:system-ui,sans-serif}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08111a;color:#edf3f8}.card{width:min(390px,calc(100% - 32px));padding:30px;border:1px solid #26394a;border-radius:6px;background:#0d1924;box-shadow:0 24px 70px #0008}.brand{display:flex;align-items:center;gap:10px;margin-bottom:26px;font-size:21px;font-weight:800}.mark{width:36px;height:36px}h1{margin:0 0 8px;font-size:23px}p{margin:0 0 24px;color:#94a3b2;font-size:13px;line-height:1.5}a{display:block;padding:12px;border-radius:4px;background:#2789e8;color:#fff;text-align:center;text-decoration:none;font-size:13px;font-weight:700}.backup{margin-top:14px;background:transparent;color:#8fa4b7;font-size:11px}.error{margin-bottom:16px;padding:10px;border:1px solid #9d3d49;background:#351820;color:#ffbbc3;font-size:12px}</style></head><body><main class="card"><div class="brand"><img class="mark" src="/logo.svg" alt="">ReelFetch</div><h1>Sign in</h1><p>Continue with your OpenID Connect provider to access your media library.</p>${error ? `<div class="error">${escapeHtmlServer(error)}</div>` : ""}<a href="/auth/login?start=1">Continue with OpenID Connect</a><a class="backup" href="/auth/local">Emergency local sign in</a></main></body></html>`;
}

async function readForm(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
}

function safeEqualText(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function loginKey(request) {
  return request.socket.remoteAddress || "unknown";
}

function loginRateLimited(request) {
  const entry = loginFailures.get(loginKey(request));
  if (!entry || entry.resetAt < Date.now()) return false;
  return entry.count >= 5;
}

function recordLoginFailure(request) {
  const key = loginKey(request);
  const existing = loginFailures.get(key);
  const entry = !existing || existing.resetAt < Date.now()
    ? { count: 0, resetAt: Date.now() + 15 * 60 * 1000 }
    : existing;
  entry.count += 1;
  loginFailures.set(key, entry);
}

// Only a hash is stored, so a copy of the database cannot be used to sign in.
function sessionKey(token) {
  return createHash("sha256").update(token).digest("hex");
}

function currentSessionKey(request) {
  const token = parseCookies(request).reelfetch_session;
  return token ? sessionKey(token) : null;
}

function dropSession(key) {
  sessions.delete(key);
  store.deleteSession(key);
}

function dropSessions(matches) {
  for (const [key, session] of [...sessions]) if (matches(session, key)) dropSession(key);
}

function loadSessions() {
  store.deleteExpiredSessions(Date.now());
  for (const { key, ...session } of store.loadSessions()) sessions.set(key, session);
}

// Everyone signs in again when this changes, and only then.
function signInSettings() {
  const names = ["authMode", ...(settings.authMode === "oidc" ? [
    "oidcIssuer", "oidcClientId", "oidcClientSecret", "oidcBaseUrl",
    "oidcGroupsClaim", "oidcAdminGroup", "oidcUserGroup", "oidcUnmatchedRole"
  ] : [])];
  return JSON.stringify(names.map((name) => settings[name]));
}

function createSession(user) {
  const token = base64Url(randomBytes(32));
  const session = { userId: user.id, method: user.source, expiresAt: Date.now() + 12 * 60 * 60 * 1000 };
  sessions.set(sessionKey(token), session);
  store.saveSession(sessionKey(token), session);
  return token;
}

function sessionCookie(token, secure = false) {
  return `reelfetch_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200${secure ? "; Secure" : ""}`;
}

function newLoginCsrfCookie(response, options = {}) {
  const csrfToken = base64Url(randomBytes(24));
  response.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "set-cookie": `reelfetch_login_csrf=${encodeURIComponent(csrfToken)}; HttpOnly; SameSite=Strict; Path=/auth; Max-Age=600`
  });
  response.end(loginPage(options.error || "", csrfToken, options));
}

async function processLocalLogin(request, response, options = {}) {
  if (loginRateLimited(request)) {
    response.writeHead(429, { "content-type": "text/html; charset=utf-8", "retry-after": "900", "cache-control": "no-store" });
    return response.end(loginPage("Too many failed attempts. Try again in 15 minutes.", "", options));
  }
  const form = await readForm(request);
  const csrfCookie = parseCookies(request).reelfetch_login_csrf || "";
  const csrfForm = form.get("csrf") || "";
  if (!csrfCookie || !safeEqualText(csrfCookie, csrfForm)) {
    response.writeHead(403, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    return response.end(loginPage("The sign-in form expired. Reload the page and try again.", "", options));
  }
  const user = authenticateLocalUser(form.get("username") || "", form.get("password") || "");
  if (!user || (options.requireAdmin && user.role !== "admin")) {
    recordLoginFailure(request);
    response.writeHead(302, {
      location: `${options.backup ? "/auth/local" : "/auth/login"}?error=Invalid+username+or+password`,
      "cache-control": "no-store"
    });
    return response.end();
  }
  loginFailures.delete(loginKey(request));
  user.lastLoginAt = new Date().toISOString();
  await saveUsers();
  const sessionToken = createSession(user);
  response.writeHead(302, {
    location: "/",
    "set-cookie": [
      sessionCookie(sessionToken, requestIsSecure(request)),
      "reelfetch_login_csrf=; HttpOnly; SameSite=Strict; Path=/auth; Max-Age=0"
    ],
    "cache-control": "no-store"
  });
  response.end();
}

function requestIsSecure(request) {
  return request.socket.encrypted === true
    || String(request.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase() === "https";
}

async function verifyIdToken(idToken, discovery, expectedNonce) {
  if (!idToken) throw new Error("OIDC provider did not return an ID token");
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("OIDC ID token is malformed");
  const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  const allowedAlgorithms = new Set(["RS256", "ES256", "EdDSA"]);
  if (!allowedAlgorithms.has(header.alg)) throw new Error(`Unsupported OIDC signing algorithm: ${header.alg}`);
  if (!discovery.jwks_uri) throw new Error("OIDC provider does not publish signing keys");
  const jwksResponse = await fetch(discovery.jwks_uri, { signal: AbortSignal.timeout(10000) });
  if (!jwksResponse.ok) throw new Error("Could not load OIDC signing keys");
  const jwks = await jwksResponse.json();
  const jwk = jwks.keys?.find((key) => key.kid === header.kid && (!key.alg || key.alg === header.alg));
  if (!jwk) throw new Error("OIDC signing key was not found");
  const key = createPublicKey({ key: jwk, format: "jwk" });
  const signature = Buffer.from(parts[2], "base64url");
  const signed = Buffer.from(`${parts[0]}.${parts[1]}`);
  const algorithm = header.alg === "EdDSA" ? null : "sha256";
  const keyOptions = header.alg === "ES256" ? { key, dsaEncoding: "ieee-p1363" } : key;
  if (!verifySignature(algorithm, signed, keyOptions, signature)) throw new Error("OIDC ID token signature is invalid");
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== settings.oidcIssuer) throw new Error("OIDC issuer does not match");
  if (!audience.includes(settings.oidcClientId)) throw new Error("OIDC audience does not match");
  if (!claims.exp || claims.exp * 1000 < Date.now()) throw new Error("OIDC ID token has expired");
  if (!claims.nonce || !safeEqualText(claims.nonce, expectedNonce)) throw new Error("OIDC nonce does not match");
  return claims;
}

function escapeHtmlServer(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

async function getStorageStats() {
  await fsp.mkdir(DOWNLOAD_DIR, { recursive: true });
  const stats = await fsp.statfs(DOWNLOAD_DIR);
  const totalBytes = Number(stats.blocks) * Number(stats.bsize);
  const freeBytes = Number(stats.bavail) * Number(stats.bsize);
  return {
    path: DOWNLOAD_DIR,
    totalBytes,
    freeBytes,
    usedBytes: Math.max(0, totalBytes - freeBytes),
    usedPercent: totalBytes ? Math.round(((totalBytes - freeBytes) / totalBytes) * 1000) / 10 : 0
  };
}

// Hidden groups only tidy up browsing. Monitored titles in them keep working.
function visibleLibrary() {
  const hidden = new Set(settings.hiddenGroups);
  return library.filter((item) => (settings.adultContentEnabled || !item.isAdult) && !hidden.has(item.group));
}

function groupList() {
  const groups = new Map();
  for (const { group, type, isAdult } of library) {
    if (isAdult && !settings.adultContentEnabled) continue;
    if (!groups.has(group)) groups.set(group, { name: group, movie: 0, series: 0 });
    groups.get(group)[type] += 1;
  }
  return [...groups.values()].sort((left, right) => left.name.localeCompare(right.name));
}

const NEW_FOR = 30 * 24 * 60 * 60 * 1000;
let firstSeen = new Map();

function isNew(entry, now = Date.now()) {
  return entry.addedAt > now - NEW_FOR;
}

// Notes when each movie and episode was first seen. Titles are compared, not
// addresses, so a new login or a replaced file does not make everything new.
function markAdded(media, seen, now) {
  const keys = media.map((entry) => {
    const title = titleOfHistoryKey(downloadKey(entry, entry.items[0]));
    return entry.items.map((item) => entry.type === "series"
      ? `${title}|s${Number(item.season) || 0}e${Number(item.episode) || 0}`
      : downloadKey(entry, item));
  });
  const all = new Set(keys.flat());
  const added = [...all].filter((key) => !seen.has(key));
  // The first playlist, or one from another provider, is a new starting point.
  const at = !seen.size || added.length * 2 > all.size ? 0 : now;
  for (const key of added) seen.set(key, at);
  media.forEach((entry, index) => {
    entry.items.forEach((item, position) => { item.addedAt = seen.get(keys[index][position]); });
    entry.addedAt = entry.items.reduce((latest, item) => Math.max(latest, item.addedAt), 0);
  });
  return { added, at };
}

function trackAdded(media, now) {
  const { added, at } = markAdded(media, firstSeen, now);
  if (!added.length) return;
  try {
    store.saveFirstSeen(added, at);
  } catch (error) {
    console.error("Could not save which titles are new:", error.message);
  }
}

function newEpisodeCount(entry, now) {
  return new Set(entry.items.filter((item) => isNew(item, now)).map((item) => `${item.season}x${item.episode}`)).size;
}

// One message a day with what was added since the previous one.
function sendDailyMessage(now = Date.now()) {
  if (!notifier.wants("added") || !library.length) return;
  const today = dailyMessageDate(settings.notifications.daily, now);
  if (!today || store.getMeta("daily-message-date") === today) return;
  const day = 24 * 60 * 60 * 1000;
  const since = Math.max(now - 7 * day, Number(store.getMeta("daily-message-at")) || now - day);
  store.setMeta("daily-message-date", today);
  store.setMeta("daily-message-at", now);
  const watched = new Set(monitored.filter((item) => item.enabled).map((item) => item.mediaId));
  const added = visibleLibrary().filter((entry) => entry.addedAt > since)
    .sort((left, right) => watched.has(right.id) - watched.has(left.id) || right.addedAt - left.addedAt);
  for (const entry of added) {
    const episodes = new Set(entry.items.filter((item) => item.addedAt > since).map((item) => `${item.season}x${item.episode}`)).size;
    notifier.add("added", entry.type === "movie" ? entry.title : `${entry.title}: ${episodes} episode${episodes === 1 ? "" : "s"}`);
  }
}

const searchText = new WeakMap();

function normalizeSearch(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function searchTextFor(item) {
  if (!searchText.has(item)) searchText.set(item, normalizeSearch(item.title));
  return searchText.get(item);
}

function countTypes(items) {
  const counts = { movie: 0, series: 0 };
  for (const item of items) counts[item.type] += 1;
  return counts;
}

// Filters, sorts, and pages the library. Items arrive sorted by title. Without a
// limit, every match is returned.
function queryLibrary(items, params = new URLSearchParams()) {
  const type = ["movie", "series"].includes(params.get("type")) ? params.get("type") : null;
  const group = params.get("group") || "";
  const words = normalizeSearch(params.get("search")).split(" ").filter(Boolean);
  const inType = type ? items.filter((item) => item.type === type) : items;
  const matching = items.filter((item) => (!group || item.group === group)
    && (!words.length || words.every((word) => searchTextFor(item).includes(word))));
  const matches = type ? matching.filter((item) => item.type === type) : matching.slice();
  if (params.get("sort") === "added") matches.sort((left, right) => (right.addedAt || 0) - (left.addedAt || 0));
  if (params.get("sort") === "year") matches.sort((left, right) => (right.year || 0) - (left.year || 0));
  const offset = Math.max(0, Math.trunc(Number(params.get("offset"))) || 0);
  const limit = Math.min(200, Math.max(0, Math.trunc(Number(params.get("limit"))) || 0));
  return {
    items: limit ? matches.slice(offset, offset + limit) : matches.slice(offset),
    total: matches.length,
    matches: countTypes(matching),
    counts: countTypes(items),
    groups: [...new Set(inType.map((item) => item.group))].sort((left, right) => left.localeCompare(right))
  };
}

function libraryResponse(params) {
  const visible = visibleLibrary();
  let items = visible;
  if (params.get("new") === "1") items = items.filter((item) => isNew(item));
  if (params.get("hide") === "downloaded") items = items.filter((item) => downloadedCountFor(item) < item.items.length);
  const result = { ...queryLibrary(items, params), counts: countTypes(visible) };
  return { ...result, items: result.items.map((item) => publicMedia(item)), meta: libraryMeta };
}

function sanitizeName(value) {
  const cleaned = value
    .normalize("NFKD")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\.+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 150) || "Untitled";
}

function normalizeMetadataTitle(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(?:2160p|1080p|720p|4k|uhd|hdr|sdr|web[- .]?dl|webrip|bluray|brrip|dvdrip|x26[45]|h26[45])\b/gi, " ")
    .replace(/^\s*\d+\s*:\s*/, "")
    .replace(/\b(19\d{2}|20\d{2})\b/g, " ")
    .replace(/[^a-z0-9]+/gi, "")
    .toLowerCase();
}

function metadataSearchTitle(item) {
  return cleanTitle(plainTitle(item.title));
}

function titleSimilarity(left, right) {
  const a = historyTitle(left);
  const b = historyTitle(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return Math.min(a.length, b.length) / Math.max(a.length, b.length);
  const bigrams = (value) => {
    const result = new Map();
    for (let index = 0; index < value.length - 1; index += 1) {
      const pair = value.slice(index, index + 2);
      result.set(pair, (result.get(pair) || 0) + 1);
    }
    return result;
  };
  const leftPairs = bigrams(a);
  const rightPairs = bigrams(b);
  let overlap = 0;
  for (const [pair, count] of leftPairs) overlap += Math.min(count, rightPairs.get(pair) || 0);
  return (2 * overlap) / Math.max(1, a.length + b.length - 2);
}

function metadataConfidence(item, candidate) {
  const titleScore = titleSimilarity(plainTitle(item.title), candidate.title);
  const itemYear = Number(item.year) || null;
  const candidateYear = Number(candidate.year) || null;
  // Playlists sometimes show the poster of another movie, so it only replaces a missing year.
  const samePoster = posterName(item.logo) && posterName(item.logo) === posterName(candidate.poster);
  const yearScore = !itemYear || !candidateYear ? (samePoster ? 0.2 : 0.1) : itemYear === candidateYear ? 0.2 : Math.abs(itemYear - candidateYear) === 1 ? 0.08 : -0.2;
  return Math.max(0, Math.min(1, titleScore * 0.8 + yearScore));
}

function providerImage(images = [], preferred = "poster") {
  const image = images.find((candidate) => String(candidate.coverType || candidate.type || "").toLowerCase() === preferred)
    || images[0];
  return image?.remoteUrl || image?.url || "";
}

function normalizeProviderObject(value) {
  if (Array.isArray(value)) return value.map(normalizeProviderObject);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [
    key ? key[0].toLowerCase() + key.slice(1) : key,
    normalizeProviderObject(child)
  ]));
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "ReelFetch/1.0" },
    signal: AbortSignal.timeout(SKYHOOK_TIMEOUT)
  });
  if (!response.ok) throw new Error(`SkyHook request failed with ${response.status}`);
  return normalizeProviderObject(await response.json());
}

function mapMovieMetadata(resource) {
  return {
    provider: "radarr-skyhook",
    tmdbId: resource.tmdbId || null,
    imdbId: resource.imdbId || null,
    title: resource.title,
    originalTitle: resource.originalTitle || resource.title,
    year: resource.year || null,
    overview: resource.overview || "",
    genres: resource.genres || [],
    poster: providerImage(resource.images),
    backdrop: providerImage(resource.images, "fanart"),
    status: resource.status || "",
    expectedCount: 1
  };
}

function mapSeriesMetadata(resource) {
  const episodes = (resource.episodes || []).map((episode) => ({
    tvdbId: episode.tvdbId || episode.id || null,
    seasonNumber: Number(episode.seasonNumber),
    episodeNumber: Number(episode.episodeNumber),
    title: episode.title || `Episode ${episode.episodeNumber}`,
    airDateUtc: episode.airDateUtc || episode.airDate || null,
    overview: episode.overview || ""
  }));
  return {
    provider: "sonarr-skyhook",
    tvdbId: resource.tvdbId || null,
    tmdbId: resource.tmdbId || null,
    imdbId: resource.imdbId || null,
    title: resource.title,
    year: resource.firstAired ? Number(String(resource.firstAired).slice(0, 4)) : null,
    overview: resource.overview || "",
    genres: resource.genres || [],
    poster: providerImage(resource.images),
    backdrop: providerImage(resource.images, "fanart"),
    status: resource.status || "",
    seasons: resource.seasons || [],
    episodes,
    expectedCount: episodes.filter((episode) => episode.seasonNumber > 0).length
  };
}

function metadataIdentity(type, metadata = {}) {
  const id = type === "series" ? metadata.tvdbId : metadata.tmdbId;
  return id ? `${type}:${id}` : null;
}

function metadataCandidateSummary(type, candidate) {
  return {
    key: metadataIdentity(type, candidate.metadata),
    confidence: candidate.confidence,
    title: candidate.metadata.title,
    year: candidate.metadata.year,
    overview: candidate.metadata.overview || "",
    poster: candidate.metadata.poster || "",
    tmdbId: candidate.metadata.tmdbId || null,
    tvdbId: candidate.metadata.tvdbId || null,
    imdbId: candidate.metadata.imdbId || null
  };
}

async function lookupSkyHook(item, searchQuery = null, limit = 5) {
  const query = String(searchQuery || metadataSearchTitle(item)).trim().slice(0, 160);
  if (!query) throw new Error("Enter a title to search");
  if (item.type === "movie") {
    const url = new URL("https://api.radarr.video/v1/search");
    url.searchParams.set("q", query);
    if (!searchQuery && item.year) url.searchParams.set("year", item.year);
    const results = await fetchJson(url);
    const candidates = results.map((resource) => ({
      resource,
      metadata: mapMovieMetadata(resource),
      confidence: metadataConfidence(item, { title: resource.title, year: resource.year, poster: providerImage(resource.images) })
    })).sort((left, right) => right.confidence - left.confidence);
    return { query, candidates: candidates.slice(0, limit), best: candidates[0] || null };
  }
  const searchUrl = new URL("https://skyhook.sonarr.tv/v1/tvdb/search/en/");
  searchUrl.searchParams.set("term", query);
  const results = await fetchJson(searchUrl);
  const candidates = results.map((resource) => {
    const year = resource.firstAired ? Number(String(resource.firstAired).slice(0, 4)) : null;
    return {
      resource,
      metadata: mapSeriesMetadata(resource),
      confidence: metadataConfidence(item, { title: resource.title, year })
    };
  }).sort((left, right) => right.confidence - left.confidence);
  const best = candidates[0] || null;
  if (best?.metadata.tvdbId && best.confidence >= 0.72) {
    const full = await fetchJson(`https://skyhook.sonarr.tv/v1/tvdb/shows/en/${best.metadata.tvdbId}`);
    best.resource = full;
    best.metadata = mapSeriesMetadata(full);
  }
  return { query, candidates: candidates.slice(0, limit), best };
}

async function hydrateMetadataCandidate(type, candidate) {
  if (type !== "series" || !candidate.metadata.tvdbId || candidate.metadata.episodes?.length) return candidate.metadata;
  const full = await fetchJson(`https://skyhook.sonarr.tv/v1/tvdb/shows/en/${candidate.metadata.tvdbId}`);
  return mapSeriesMetadata(full);
}

async function searchMonitoredMetadata(item, query) {
  const media = library.find((candidate) => candidate.id === item.mediaId);
  if (!media) throw new Error("The M3U title is no longer available");
  const result = await lookupSkyHook(media, query, 10);
  return {
    query: result.query,
    items: result.candidates
      .map((candidate) => metadataCandidateSummary(media.type, candidate))
      .filter((candidate) => candidate.key)
  };
}

async function matchMonitoredMetadata(item, query, key) {
  const media = library.find((candidate) => candidate.id === item.mediaId);
  if (!media) throw new Error("The M3U title is no longer available");
  const result = await lookupSkyHook(media, query, 20);
  const selected = result.candidates.find((candidate) => metadataIdentity(media.type, candidate.metadata) === key);
  if (!selected) throw new Error("That metadata result is no longer available. Search again.");
  item.metadata = await hydrateMetadataCandidate(media.type, selected);
  item.confidence = selected.confidence;
  item.metadataState = "matched";
  item.matchMode = "manual";
  item.matchQuery = result.query;
  item.candidates = result.candidates.map((candidate) => metadataCandidateSummary(media.type, candidate));
  item.lastCheckedAt = new Date().toISOString();
  item.lastError = null;
  await saveMonitored();
  return publicMonitored(item);
}

async function unmatchMonitoredMetadata(item) {
  item.metadata = null;
  item.confidence = null;
  item.metadataState = "m3u-only";
  item.matchMode = "unmatched";
  item.matchQuery = null;
  item.lastCheckedAt = new Date().toISOString();
  item.lastError = null;
  await saveMonitored();
  return publicMonitored(item);
}

function availabilityFor(monitoredItem) {
  const media = library.find((item) => item.id === monitoredItem.mediaId);
  if (!media) return {
    availableCount: 0,
    downloadedCount: 0,
    expectedCount: monitoredItem.metadata?.expectedCount || 0,
    missingCount: monitoredItem.metadata?.expectedCount || 0
  };
  const downloadedCount = downloadedCountFor(media);
  if (media.type === "movie") return { availableCount: 1, downloadedCount, expectedCount: 1, missingCount: 0 };
  const available = new Set(media.items.map((episode) => `${episode.season}:${episode.episode}`));
  const expectedEpisodes = (monitoredItem.metadata?.episodes || []).filter((episode) => episode.seasonNumber > 0);
  const expectedCount = expectedEpisodes.length || media.episodeCount;
  const availableCount = expectedEpisodes.length
    ? expectedEpisodes.filter((episode) => available.has(`${episode.seasonNumber}:${episode.episodeNumber}`)).length
    : media.episodeCount;
  return { availableCount, downloadedCount, expectedCount, missingCount: Math.max(0, expectedCount - availableCount) };
}

function publicMonitored(item) {
  const media = library.find((candidate) => candidate.id === item.mediaId);
  const { episodes, seasons, ...metadata } = item.metadata || {};
  return {
    ...item,
    metadata: item.metadata ? metadata : null,
    servarrAvailable: item.type === "series"
      ? Boolean(settings.sonarrUrl && settings.sonarrApiKey)
      : Boolean(settings.radarrUrl && settings.radarrApiKey),
    sourceAvailable: Boolean(media),
    availability: availabilityFor(item)
  };
}

async function monitorMedia(mediaId, options = {}) {
  const media = library.find((item) => item.id === mediaId);
  if (!media) throw new Error("Media item was not found");
  let item = monitored.find((candidate) => candidate.mediaId === mediaId);
  if (!item) {
    item = {
      id: randomUUID(),
      mediaId,
      type: media.type,
      sourceTitle: media.title,
      sourceYear: media.year,
      sourceFile: media.type === "movie" ? sourceFileName(media.items[0].url) : null,
      enabled: true,
      autoDownload: options.autoDownload === true,
      metadataState: "m3u-only",
      matchMode: "auto",
      matchQuery: null,
      confidence: null,
      metadata: null,
      candidates: [],
      createdAt: new Date().toISOString(),
      lastCheckedAt: null,
      lastError: null
    };
    monitored.push(item);
  }
  item.enabled = options.enabled !== false;
  if (typeof options.autoDownload === "boolean") item.autoDownload = options.autoDownload;
  try {
    const result = await lookupSkyHook(
      media,
      item.matchMode === "manual" ? item.matchQuery : null,
      item.matchMode === "manual" ? 20 : 5
    );
    item.candidates = result.candidates.map((candidate) => metadataCandidateSummary(media.type, candidate));
    const pinnedKey = item.matchMode === "manual" ? metadataIdentity(media.type, item.metadata) : null;
    const pinnedCandidate = pinnedKey
      ? result.candidates.find((candidate) => metadataIdentity(media.type, candidate.metadata) === pinnedKey)
      : null;
    if (item.matchMode === "unmatched") {
      item.metadata = null;
      item.confidence = null;
      item.metadataState = "m3u-only";
      item.lastError = null;
    } else if (item.matchMode === "manual") {
      if (pinnedCandidate) {
        item.metadata = await hydrateMetadataCandidate(media.type, pinnedCandidate);
        item.confidence = pinnedCandidate.confidence;
        item.metadataState = "matched";
        item.lastError = null;
      } else {
        item.metadataState = item.metadata ? "cached" : "provider-unavailable";
        item.lastError = "The pinned metadata result could not be refreshed";
      }
    } else if (result.best && result.best.confidence >= 0.72) {
      item.metadata = result.best.metadata;
      item.confidence = result.best.confidence;
      item.metadataState = "matched";
      item.matchMode = "auto";
      item.lastError = null;
    } else {
      item.confidence = result.best?.confidence || null;
      item.metadataState = result.best ? "needs-review" : "m3u-only";
    }
  } catch (error) {
    item.lastError = error.message;
    item.metadataState = item.metadata ? "cached" : "provider-unavailable";
  }
  item.lastCheckedAt = new Date().toISOString();
  await saveMonitored();
  return publicMonitored(item);
}

function inferExtension(mediaUrl) {
  try {
    const extension = path.extname(new URL(mediaUrl).pathname);
    if (/^\.[a-z0-9]{2,5}$/i.test(extension)) return extension;
  } catch {}
  return ".ts";
}

function resolveDownloadPath(configuredPath) {
  return path.resolve(__dirname, configuredPath);
}

function downloadRootForType(type) {
  return resolveDownloadPath(type === "movie" ? settings.movieDownloadPath : settings.seriesDownloadPath);
}

function targetFor(job) {
  const item = job.item;
  if (job.type === "movie") {
    return path.join(downloadRootForType("movie"), `${sanitizeName(item.title)}${inferExtension(item.url)}`);
  }
  const season = String(item.season || 0).padStart(2, "0");
  const episode = String(item.episode || 0).padStart(2, "0");
  const filename = `S${season}E${episode} - ${sanitizeName(item.title)}${inferExtension(item.url)}`;
  return path.join(downloadRootForType("series"), sanitizeName(job.parentTitle), `Season ${season}`, filename);
}

function historyTitle(value) {
  // Titles without Latin letters or digits would otherwise all share an empty key.
  return normalizeMetadataTitle(value) || normalizeSearch(value).replace(/ /g, "");
}

function titleOfHistoryKey(key) {
  return key.slice(0, key.lastIndexOf("|"));
}

function indexDownloadHistory() {
  historyByKey = new Map(downloadHistory.map((entry) => [entry.key, entry]));
  historyBySource = new Map(downloadHistory.filter((entry) => entry.sourceItemId).map((entry) => [entry.sourceItemId, entry]));
  downloadedTitles = new Set(downloadHistory.map((entry) => titleOfHistoryKey(entry.key)));
}

const mediaTitleKeys = new WeakMap();

function downloadedCountFor(media) {
  if (!mediaTitleKeys.has(media)) mediaTitleKeys.set(media, titleOfHistoryKey(downloadKey(media, media.items[0])));
  if (!historyBySource.size && !downloadedTitles.size) return 0;
  // Building a key for every episode is slow, so only do that for known titles.
  const known = downloadedTitles.has(mediaTitleKeys.get(media));
  return media.items.filter((item) => historyBySource.has(item.id) || (known && historyByKey.has(downloadKey(media, item)))).length;
}

function downloadKey(media, item) {
  const title = historyTitle(media.title || item.title);
  if (media.type === "series") {
    return `series|${title}|s${Number(item.season) || 0}e${Number(item.episode) || 0}`;
  }
  return `movie|${title}|${Number(media.year) || extractYear(item.title) || 0}`;
}

function historyEntryFor(media, item) {
  // The stream still counts as downloaded when ReelFetch reads its title differently.
  return historyByKey.get(downloadKey(media, item)) || historyBySource.get(item.id) || null;
}

async function recordCompletedDownload(media, item, details = {}) {
  const key = downloadKey(media, item);
  const existing = historyByKey.get(key);
  const record = {
    key,
    mediaId: media.id,
    sourceItemId: item.id,
    type: media.type,
    title: media.title,
    year: media.year || null,
    season: item.season ?? null,
    episode: item.episode ?? null,
    completedAt: details.completedAt || new Date().toISOString(),
    destination: details.destination || null,
    totalBytes: details.totalBytes || null,
    source: details.source || "reelfetch"
  };
  if (existing) {
    Object.assign(existing, record);
    historyBySource.set(item.id, existing);
  }
  else {
    downloadHistory.push(record);
    historyByKey.set(key, record);
    historyBySource.set(item.id, record);
    downloadedTitles.add(titleOfHistoryKey(key));
  }
  if (downloadHistory.length > MAX_DOWNLOAD_HISTORY) {
    downloadHistory.sort((left, right) => new Date(left.completedAt) - new Date(right.completedAt));
    downloadHistory = downloadHistory.slice(-MAX_DOWNLOAD_HISTORY);
    indexDownloadHistory();
  }
  store.upsertDownloadHistory(record);
  store.pruneDownloadHistory(MAX_DOWNLOAD_HISTORY);
  return record;
}

function publicJob(job) {
  const { item, resume, ...rest } = job;
  return { ...rest, itemId: item.id, canImport: canImport(job), mediaTitle: item.title, season: item.season, episode: item.episode };
}

function queueSnapshot() {
  return queue.map(publicJob);
}

function queueJobExpired(job, now = Date.now(), retentionHours = settings.queueRetentionHours) {
  if (ACTIVE_JOB_STATUSES.has(job.status)) return false;
  const finishedAt = job.completedAt || job.finishedAt || job.createdAt;
  return now - new Date(finishedAt).getTime() >= retentionHours * 60 * 60 * 1000;
}

function cleanupFinishedQueue(now = Date.now()) {
  const expired = queue.filter((job) => queueJobExpired(job, now));
  removeQueueJobs(expired);
  if (expired.length) sendQueue();
  return expired.length > 0;
}

function publicMedia(item, includeItems = false) {
  const monitoredItem = monitored.find((candidate) => candidate.mediaId === item.id);
  const summary = {
    id: item.id,
    type: item.type,
    title: item.title,
    displayTitle: item.displayTitle,
    group: item.group,
    genres: item.genres,
    logo: item.logo,
    year: item.year,
    seasons: item.seasons || [],
    episodeCount: item.episodeCount || null,
    downloadedCount: downloadedCountFor(item),
    addedAt: isNew(item) ? item.addedAt : null,
    newCount: isNew(item) ? newEpisodeCount(item) : 0,
    monitored: Boolean(monitoredItem?.enabled),
    metadataState: monitoredItem?.metadataState || null
  };
  // Stream URLs can contain provider credentials, so they stay on the server.
  if (includeItems) summary.items = item.items.map(({ url, addedAt, ...rest }) => ({
    ...rest,
    isNew: isNew({ addedAt }),
    downloaded: Boolean(historyEntryFor(item, rest))
  }));
  return summary;
}

function broadcast(event, payload) {
  const message = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const response of clients) response.write(message);
}

function sendQueue() {
  broadcast("queue", queueSnapshot());
}

const DOWNLOAD_HEADERS = { "user-agent": "ReelFetch/1.0", "accept-encoding": "identity" };

function sameWhenKnown(left, right) {
  return !left || !right || left === right;
}

// Continues a partial file when the server proves it still has the same file.
// Anything else starts again from byte zero.
async function openDownload(job, partial, signal) {
  if (job.resume && job.resume.file !== partial) await removePartial(job);
  const { total = null, etag = null, lastModified = null } = job.resume || {};
  const size = job.resume ? await fsp.stat(partial).then((stats) => stats.size, () => 0) : 0;
  // Rewrite the tail, which may not have reached the disk before a crash.
  const offset = Math.max(0, size - RESUME_OVERLAP);
  const validator = etag && !etag.startsWith("W/") ? etag : lastModified;
  if (offset > 0 && (validator || total)) {
    const response = await fetch(job.item.url, {
      headers: { ...DOWNLOAD_HEADERS, range: `bytes=${offset}-`, ...(validator ? { "if-range": validator } : {}) },
      signal
    });
    if (response.status === 200) return { response, offset: 0 };
    const range = (response.headers.get("content-range") || "").match(/^bytes (\d+)-\d+\/(\d+)$/);
    if (response.status === 206 && range && Number(range[1]) === offset
      && sameWhenKnown(total, Number(range[2]))
      && sameWhenKnown(etag, response.headers.get("etag"))
      && sameWhenKnown(lastModified, response.headers.get("last-modified"))) {
      return { response, offset, total: Number(range[2]) };
    }
    await response.body?.cancel();
    if (![206, 416].includes(response.status)) throw httpError(response.status);
  }
  return { response: await fetch(job.item.url, { headers: DOWNLOAD_HEADERS, signal }), offset: 0 };
}

async function removePartial(job) {
  const file = job.resume?.file;
  delete job.resume;
  if (!file) return;
  const shared = queue.some((other) => other !== job
    && ACTIVE_JOB_STATUSES.has(other.status)
    && `${targetFor(other)}.part` === file);
  if (!shared) await fsp.rm(file, { force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
}

function jobName(job) {
  const { season, episode } = job.item;
  return job.type === "series" && Number.isInteger(season)
    ? `${job.parentTitle} S${String(season).padStart(2, "0")}E${String(episode || 0).padStart(2, "0")}`
    : job.parentTitle;
}

async function downloadJob(job) {
  job.status = "downloading";
  delete job.retryAt;
  delete job.retryNote;
  job.startedAt = new Date().toISOString();
  job.error = null;
  persistQueueJob(job);
  sendQueue();
  const target = targetFor(job);
  job.destination = path.relative(downloadRootForType(job.type), target);
  const partial = `${target}.part`;
  const controller = new AbortController();
  downloadControllers.set(job.id, controller);
  let writeFailed = false;
  let lowSpace = null;
  try {
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await checkSpace(job, remainingBytes(job));
    const { response, offset, total } = await openDownload(
      job,
      partial,
      AbortSignal.any([AbortSignal.timeout(4 * 60 * 60 * 1000), controller.signal])
    );
    if (!response.ok || !response.body) throw httpError(response.status);
    const encoded = Boolean(response.headers.get("content-encoding"));
    job.totalBytes = total || (encoded ? null : Number(response.headers.get("content-length")) || null);
    job.downloadedBytes = offset;
    await checkSpace(job, job.totalBytes ? job.totalBytes - offset : 0);
    job.resume = {
      file: partial,
      total: job.totalBytes,
      etag: response.headers.get("etag"),
      lastModified: response.headers.get("last-modified")
    };
    persistQueueJob(job);
    const output = fs.createWriteStream(partial, offset ? { flags: "r+", start: offset } : {});
    // Stop the network read as soon as the disk write fails.
    output.once("error", () => {
      if (!controller.signal.aborted) writeFailed = true;
      controller.abort();
    });
    const transferStartedAt = Date.now();
    let lastUpdate = 0;
    await pipeline(async function* readWithProgress() {
      for await (const value of response.body) {
        if (job.cancelRequested || job.pauseRequested) throw new Error("Stopped");
        job.downloadedBytes += value.byteLength;
        const now = Date.now();
        if (now - lastUpdate > 750) {
          const elapsed = Math.max(1, (now - transferStartedAt) / 1000);
          job.speed = Math.round((job.downloadedBytes - offset) / elapsed);
          broadcast("progress", {
            id: job.id,
            downloadedBytes: job.downloadedBytes,
            totalBytes: job.totalBytes,
            speed: job.speed
          });
          if (!job.lastPersistedAt || now - job.lastPersistedAt > 5000) {
            job.lastPersistedAt = now;
            persistQueueJob(job);
            checkSpace(job, remainingBytes(job)).catch((error) => {
              if (!(error instanceof LowSpaceError)) return;
              lowSpace = error;
              controller.abort();
            });
          }
          lastUpdate = now;
        }
        yield value;
      }
    }, output);
    if (job.totalBytes && job.downloadedBytes !== job.totalBytes) throw new Error("The download ended before the file was complete");
    if (job.force) await fsp.rm(target, { force: true });
    await fsp.rename(partial, target);
    delete job.resume;
    clearRetry(job);
    job.status = "completed";
    job.completedAt = new Date().toISOString();
    const media = library.find((item) => item.id === job.mediaId) || {
      id: job.mediaId,
      type: job.type,
      title: job.parentTitle,
      year: extractYear(job.parentTitle)
    };
    try {
      await recordCompletedDownload(media, job.item, {
        completedAt: job.completedAt,
        destination: job.destination,
        totalBytes: job.totalBytes
      });
    } catch (historyError) {
      job.historyError = historyError.message;
      console.error("Could not persist completed download history:", historyError);
    }
    delete job.importStatus;
    delete job.importMessage;
    job.importAutomatic = automaticImport(job.type);
    if (job.importAutomatic && canImport(job)) scheduleImport(job);
  } catch (error) {
    controller.abort();
    releaseConnection();
    if (error instanceof LowSpaceError) lowSpace = error;
    if (error.code === "ENOSPC" && settings.minFreeGb) lowSpace = new LowSpaceError(0, remainingBytes(job));
    if (job.cancelRequested) {
      job.status = "cancelled";
      job.finishedAt = new Date().toISOString();
      await removePartial(job);
    } else if (job.pauseRequested) {
      job.status = "paused";
    } else if (shuttingDown) {
      job.status = "queued";
      job.recoveryNote = "Requeued during ReelFetch shutdown";
    } else if (lowSpace) {
      job.status = "queued";
      holdForSpace(job, lowSpace);
    } else if (writeFailed || !isTemporary(error) || !scheduleRetry(job, error)) {
      job.status = "failed";
      job.error = error.message;
      job.finishedAt = new Date().toISOString();
      // A full disk should get its space back; a network failure can resume.
      if (writeFailed) await removePartial(job);
      notifier.add("downloads", `${jobName(job)}: ${job.error}`);
    }
  } finally {
    downloadControllers.delete(job.id);
    job.speed = 0;
    delete job.cancelRequested;
    delete job.pauseRequested;
    delete job.lastPersistedAt;
    persistQueueJob(job);
    sendQueue();
    if (!shuttingDown) processQueue();
  }
}

function removeQueueJobs(jobs) {
  if (!jobs.length) return;
  const removed = new Set(jobs);
  for (let index = queue.length - 1; index >= 0; index -= 1) {
    if (removed.has(queue[index])) queue.splice(index, 1);
  }
  store.deleteQueueJobs(jobs.map((job) => job.id));
  for (const job of jobs) removePartial(job);
}

const QUEUE_ACTIONS = {
  cancel: ["queued", "paused", "downloading"],
  pause: ["queued", "downloading"],
  resume: ["paused"],
  retry: ["failed", "cancelled"],
  top: ["queued", "paused"],
  import: ["completed"]
};

function selectActionJobs(action, selection) {
  const ids = Array.isArray(selection.ids) ? new Set(selection.ids) : null;
  return queue.filter((job) => QUEUE_ACTIONS[action].includes(job.status)
    && (!ids || ids.has(job.id))
    && (!selection.mediaId || job.mediaId === selection.mediaId)
    && !(selection.waitingOnly === true && job.status === "downloading"));
}

function applyQueueAction(action, selection = {}) {
  let jobs = selectActionJobs(action, selection);
  const running = jobs.filter((job) => job.status === "downloading");
  const waiting = jobs.filter((job) => job.status !== "downloading");
  if (action === "import") {
    jobs = jobs.filter(canImport);
    for (const job of jobs) job.importAutomatic = false;
    jobs.forEach(scheduleImport);
  }
  if (action === "cancel") removeQueueJobs(waiting);
  if (action === "pause") for (const job of waiting) job.status = "paused";
  if (action === "resume") for (const job of waiting) job.status = "queued";
  if (["pause", "resume", "retry", "top"].includes(action)) waiting.forEach(clearRetry);
  if (action !== "import") clearStorageHolds();
  if (action === "retry") {
    const targets = new Set(queue.filter((job) => ACTIVE_JOB_STATUSES.has(job.status)).map(targetFor));
    jobs = waiting.filter((job) => {
      const target = targetFor(job);
      if (targets.has(target)) return false;
      targets.add(target);
      return true;
    });
    for (const job of jobs) {
      if (!job.resume) job.downloadedBytes = 0;
      job.status = "queued";
      job.error = null;
      delete job.finishedAt;
    }
  }
  if (action === "top") {
    const first = queue.reduce((lowest, job) => Math.min(lowest, job.order || 0), 0) - 1;
    for (const job of waiting) job.order = first;
    sortQueue();
  }
  for (const job of running) {
    job[action === "cancel" ? "cancelRequested" : "pauseRequested"] = true;
    downloadControllers.get(job.id)?.abort();
  }
  if (action !== "cancel") store.saveQueueJobs(jobs);
  if (jobs.length) sendQueue();
  processQueue();
  return jobs.length;
}

// Array.sort is stable, so jobs with the same order keep their queue position.
function sortQueue() {
  queue.sort((left, right) => (left.order || 0) - (right.order || 0));
}

const GIGABYTE = 1024 ** 3;
const STORAGE_CHECK_INTERVAL = 60 * 1000;
const STORAGE_NOTICE_INTERVAL = 6 * 60 * 60 * 1000;
const storageHolds = new Map();
const storageNotices = new Map();
let storageTimer = null;

class LowSpaceError extends Error {
  constructor(freeBytes, neededBytes) {
    super("There is not enough free disk space");
    Object.assign(this, { freeBytes, neededBytes });
  }
}

async function freeSpace(folder) {
  const stats = await fsp.statfs(folder);
  return Number(stats.bavail) * Number(stats.bsize);
}

// Counts what this download still needs, and what running ones will still write.
async function checkSpace(job, neededBytes) {
  if (!settings.minFreeGb) return;
  const free = await freeSpace(downloadRootForType(job.type));
  const promised = queue.reduce((total, other) => other !== job && other.type === job.type && other.status === "downloading" && other.totalBytes
    ? total + Math.max(0, other.totalBytes - other.downloadedBytes)
    : total, 0);
  if (free - promised - neededBytes < settings.minFreeGb * GIGABYTE) throw new LowSpaceError(free, neededBytes);
}

function remainingBytes(job) {
  return job.totalBytes ? Math.max(0, job.totalBytes - (job.resume ? job.downloadedBytes : 0)) : 0;
}

function publicHolds() {
  return [...storageHolds].map(([type, hold]) => ({ type, ...hold, keepFreeBytes: settings.minFreeGb * GIGABYTE }));
}

function holdForSpace(job, error) {
  storageHolds.set(job.type, {
    jobId: job.id,
    title: job.parentTitle,
    folder: downloadRootForType(job.type),
    freeBytes: error.freeBytes ?? null,
    neededBytes: error.neededBytes || 0
  });
  broadcast("holds", publicHolds());
  if (Date.now() - (storageNotices.get(job.type) || 0) > STORAGE_NOTICE_INTERVAL) {
    storageNotices.set(job.type, Date.now());
    notifier.add("storage", `Downloads to ${downloadRootForType(job.type)} are waiting for free disk space. They continue by themselves`);
  }
  clearTimeout(storageTimer);
  storageTimer = setTimeout(recheckSpace, STORAGE_CHECK_INTERVAL);
}

async function recheckSpace() {
  for (const [type, hold] of [...storageHolds]) {
    const job = queue.find((item) => item.id === hold.jobId && item.status === "queued");
    try {
      if (job) await checkSpace(job, remainingBytes(job));
      storageHolds.delete(type);
    } catch (error) {
      if (error instanceof LowSpaceError) Object.assign(hold, { freeBytes: error.freeBytes, neededBytes: error.neededBytes });
    }
  }
  if (shuttingDown) return;
  broadcast("holds", publicHolds());
  if (storageHolds.size) storageTimer = setTimeout(recheckSpace, STORAGE_CHECK_INTERVAL);
  processQueue();
}

function clearStorageHolds() {
  if (!storageHolds.size) return;
  storageHolds.clear();
  broadcast("holds", []);
}

// Providers often limit connections, and keep counting one for a moment after it
// closes. Opening the next one too soon can make them drop another download.
function releaseConnection() {
  connectionsFreeAt = Date.now() + CONNECTION_COOLDOWN;
}

function processQueue() {
  clearTimeout(queueTimer);
  if (shuttingDown) return;
  const active = queue.filter((job) => job.status === "downloading").length;
  const available = MAX_CONCURRENT - active;
  const queued = queue.filter((job) => job.status === "queued" && !storageHolds.has(job.type));
  if (available <= 0 || !queued.length) return;
  const now = Date.now();
  const ready = now < connectionsFreeAt ? [] : queued.filter((job) => !(job.retryAt > now)).slice(0, available);
  if (ready.length < Math.min(available, queued.length)) {
    const next = Math.max(connectionsFreeAt, Math.min(...queued.filter((job) => !ready.includes(job)).map((job) => job.retryAt || 0)));
    queueTimer = setTimeout(processQueue, Math.max(50, next - now));
  }
  ready.forEach((job) => {
    const task = downloadJob(job);
    activeDownloads.add(task);
    task.then(
      () => activeDownloads.delete(task),
      () => activeDownloads.delete(task)
    );
  });
}

function httpError(status) {
  return Object.assign(new Error(`Download failed with ${status}`), { status });
}

// Dropped connections and busy servers are worth another try. A missing file or a
// local file problem is not.
function isTemporary(error) {
  if (error.status) return [403, 408, 425, 429].includes(error.status) || error.status >= 500;
  return !error.path;
}

// Puts an interrupted download back in the queue, to continue where it stopped.
// The count starts over whenever the download gets further than before.
function scheduleRetry(job, error) {
  const progressed = job.downloadedBytes > (job.furthestBytes || 0) + RETRY_PROGRESS;
  job.furthestBytes = Math.max(job.furthestBytes || 0, job.downloadedBytes);
  job.attempts = progressed ? 1 : (job.attempts || 0) + 1;
  if (job.attempts > RETRY_DELAYS.length) return false;
  job.status = "queued";
  job.retryAt = Date.now() + RETRY_DELAYS[job.attempts - 1];
  job.retryNote = `${error.status ? error.message : "The connection was lost"}. Trying again (${job.attempts} of ${RETRY_DELAYS.length})`;
  return true;
}

function clearRetry(job) {
  delete job.attempts;
  delete job.furthestBytes;
  delete job.retryAt;
  delete job.retryNote;
}

function selectQueueItems(media, { seasonNumbers = [], episodeIds = [] } = {}) {
  if (media.type !== "series") return media.items;
  if (episodeIds.length) {
    const selected = new Set(episodeIds);
    return media.items.filter((item) => selected.has(item.id));
  }
  if (seasonNumbers.length) {
    const selected = new Set(seasonNumbers);
    return media.items.filter((item) => selected.has(item.season));
  }
  return media.items;
}

function shouldQueueDownload({ force = false, active = false, completed = false, existing = false } = {}) {
  return !active && (force || (!completed && !existing));
}

function hasActiveQueueItem(media, item) {
  const target = targetFor({ type: media.type, parentTitle: media.title, item });
  // IDs can change with the stream URL, and playlists can list something twice,
  // so also compare destinations.
  return queue.some((job) => ACTIVE_JOB_STATUSES.has(job.status)
    && ((job.mediaId === media.id && job.item.id === item.id)
      || (job.type === media.type && (job.item.episode ?? null) === (item.episode ?? null) && targetFor(job) === target)));
}

async function hasExistingDownload(media, item) {
  if (historyEntryFor(media, item)) return { completed: true, existing: false };
  const target = targetFor({ type: media.type, parentTitle: media.title, item });
  try {
    await fsp.access(target);
  } catch {
    return { completed: false, existing: false };
  }
  try {
    await recordCompletedDownload(media, item, {
      destination: path.relative(downloadRootForType(media.type), target),
      source: "existing-file"
    });
  } catch (historyError) {
    console.error("Could not persist existing-file download history:", historyError);
  }
  return { completed: false, existing: true };
}

// Some playlists list an episode twice. Both would write to the same file.
function withoutDoubles(media, items) {
  return [...new Map(items.map((item) => [downloadKey(media, item), item]).reverse()).values()].reverse();
}

async function addToQueue(mediaId, selection = {}) {
  const media = library.find((item) => item.id === mediaId);
  if (!media) throw new Error("Media item was not found");
  if (media.isAdult && !settings.adultContentEnabled) throw new Error("Adult content is disabled in Settings");
  const selected = selectQueueItems(media, selection);
  if (!selected.length) throw new Error("Select at least one episode");
  const force = selection.force === true;
  const wanted = [];
  for (const item of withoutDoubles(media, selected)) {
    const active = hasActiveQueueItem(media, item);
    const status = force ? { completed: false, existing: false } : await hasExistingDownload(media, item);
    if (shouldQueueDownload({ force, active, ...status })) wanted.push(item);
  }
  if (!wanted.length) {
    throw new Error(force
      ? "The selected item is already queued or downloading"
      : "The selected item was already downloaded. Enable override to download it again.");
  }
  const jobs = wanted.map((item) => ({
    id: randomUUID(),
    mediaId: media.id,
    parentTitle: media.title,
    type: media.type,
    item,
    status: "queued",
    downloadedBytes: 0,
    totalBytes: null,
    speed: 0,
    force,
    createdAt: new Date().toISOString()
  }));
  queue.push(...jobs);
  jobs.forEach(persistQueueJob);
  sendQueue();
  processQueue();
  return jobs.map(publicJob);
}

async function existingOrQueued(media, item) {
  if (hasActiveQueueItem(media, item)) return true;
  const status = await hasExistingDownload(media, item);
  return status.completed || status.existing;
}

function normalizeServarrUrl(value) {
  if (!value) return "";
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Servarr URL must use HTTP or HTTPS");
  return url.toString().replace(/\/+$/, "");
}

function servarrConnection(type, overrides = {}) {
  const isSeries = type === "series";
  return {
    url: overrides.url || (isSeries ? settings.sonarrUrl : settings.radarrUrl),
    apiKey: overrides.apiKey || (isSeries ? settings.sonarrApiKey : settings.radarrApiKey),
    path: typeof overrides.path === "string" ? overrides.path.trim() : isSeries ? settings.sonarrPath : settings.radarrPath
  };
}

async function servarrRequest(type, pathname, { method = "GET", body = null, connection = servarrConnection(type), timeout = SERVARR_TIMEOUT } = {}) {
  const label = serviceName(type);
  if (!connection.url || !connection.apiKey) throw new Error(`${label} is not configured in Settings`);
  let response;
  try {
    response = await fetch(`${normalizeServarrUrl(connection.url)}${pathname}`, {
      method,
      headers: {
        accept: "application/json",
        "x-api-key": connection.apiKey,
        ...(body ? { "content-type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout)
    });
  } catch (error) {
    throw new Error(error.name === "TimeoutError" ? `${label} did not answer in time` : `Could not reach ${label}`);
  }
  if (response.status === 401) throw new Error(`${label} did not accept the API key`);
  if (!response.ok) throw new Error(`${label} request failed with ${response.status}`);
  try {
    return await response.json();
  } catch {
    throw new Error(`The address does not answer like ${label}`);
  }
}

// One list serves every title that is checked or imported within a minute.
const servarrEntries = new Map();

function servarrLibrary(type) {
  const cached = servarrEntries.get(type);
  if (cached && Date.now() - cached.at < 60 * 1000) return cached.entries;
  const entries = servarrRequest(type, type === "series" ? "/api/v3/series" : "/api/v3/movie", { timeout: 60 * 1000 });
  servarrEntries.set(type, { at: Date.now(), entries });
  entries.catch(() => servarrEntries.delete(type));
  return entries;
}

function servarrConfigured(type) {
  const { url, apiKey } = servarrConnection(type);
  return Boolean(url && apiKey);
}

// The setting covers automatic imports. Administrators can always import by hand.
function automaticImport(type) {
  return servarrConfigured(type) && (type === "series" ? settings.sonarrImport : settings.radarrImport);
}

function canImport(job) {
  return job.status === "completed"
    && Boolean(job.destination)
    && servarrConfigured(job.type)
    && !["pending", "waiting", "imported", "present"].includes(job.importStatus);
}

function setImportStatus(job, status, message = null) {
  job.importStatus = status;
  job.importMessage = message;
  if (queue.includes(job)) persistQueueJob(job);
}

const MAX_IMPORT_BATCH = 30;
let importWorker = null;

function scheduleImport(job) {
  setImportStatus(job, "pending");
  startImports();
}

// One batch runs at a time. Downloads that finish meanwhile form the next one.
function startImports() {
  if (importWorker) return;
  importWorker = runImports().then(() => {
    importWorker = null;
    if (!shuttingDown && nextImportBatch().length) startImports();
  }, (error) => {
    importWorker = null;
    console.error("Could not record an import result:", error);
  });
}

// Episodes of one season go together, because they share a folder.
function nextImportBatch() {
  const pending = queue.filter((job) => job.status === "completed" && job.importStatus === "pending");
  const [first] = pending;
  if (!first || first.type === "movie") return first ? [first] : [];
  const destinations = new Set();
  return pending.filter((job) => {
    if (job.mediaId !== first.mediaId || job.item.season !== first.item.season) return false;
    if (path.dirname(job.destination) !== path.dirname(first.destination) || destinations.has(job.destination)) return false;
    destinations.add(job.destination);
    return true;
  }).slice(0, MAX_IMPORT_BATCH);
}

async function runImports() {
  // Let the caller mark everything it wants to import first.
  await new Promise((resolve) => setImmediate(resolve));
  let jobs = nextImportBatch();
  while (jobs.length && !shuttingDown) {
    await runImportBatch(jobs);
    jobs = nextImportBatch();
  }
}

async function runImportBatch(jobs) {
  const [{ type, mediaId, parentTitle, item }] = jobs;
  const root = downloadRootForType(type);
  const open = new Set(jobs);
  let sendTimer = null;
  const report = ({ job }, status, message) => {
    if (shuttingDown) return;
    open.delete(job);
    setImportStatus(job, status, message);
    // Whoever imports by hand sees the result on the page.
    if (job.importAutomatic && ["rejected", "skipped", "failed"].includes(status)) notifier.add("imports", `${jobName(job)}: ${message}`);
    sendTimer ??= setImmediate(() => {
      sendTimer = null;
      sendQueue();
    });
  };
  try {
    if (!servarrConfigured(type)) throw new Error(`${serviceName(type)} is not configured in Settings`);
    const remoteRoot = servarrConnection(type).path;
    const files = await Promise.all(jobs.map(async (job) => {
      const file = path.resolve(root, job.destination);
      const missing = !await fsp.access(file).then(() => true, () => false);
      if (!missing) await shareWithServarr(root, file);
      return { job, missing, episode: job.item.episode, path: remotePath(path.relative(root, file), root, remoteRoot, path) };
    }));
    const pinned = monitored.find((entry) => entry.mediaId === mediaId)?.metadata;
    await importFiles({
      type,
      title: parentTitle,
      year: extractYear(parentTitle),
      providerId: type === "series" ? pinned?.tvdbId : pinned?.tmdbId,
      poster: library.find((entry) => entry.id === mediaId)?.logo,
      season: item.season,
      files,
      entries: await servarrLibrary(type),
      request: (pathname, options) => servarrRequest(type, pathname, { timeout: 5 * 60 * 1000, ...options }),
      report
    });
  } catch (error) {
    // Tried again by retryImports(), for example after Sonarr restarts.
    for (const job of [...open]) report({ job }, "waiting", error.message);
  }
  if (type === "series" && !shuttingDown) removeEmptyFolders(root, jobs[0].destination);
}

// Imports leave empty season folders behind. Synchronous calls keep a download
// from starting in a folder between the check and its removal.
function removeEmptyFolders(root, destination) {
  const [show, ...rest] = path.normalize(destination).split(path.sep);
  if (!rest.length || !show || show === "..") return;
  const folder = path.join(root, show);
  if (queue.some((job) => job.status === "downloading" && targetFor(job).startsWith(folder + path.sep))) return;
  const remove = (target) => {
    // rmdir refuses folders that still have something in them.
    try { fs.rmdirSync(target); } catch {}
  };
  try {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) if (entry.isDirectory()) remove(path.join(folder, entry.name));
  } catch {
    return;
  }
  remove(folder);
}

// Sonarr and Radarr usually run as another user, who must be able to move the file.
async function shareWithServarr(root, file) {
  await fsp.chmod(file, 0o666).catch(() => {});
  for (let folder = path.dirname(file); folder !== root && folder.startsWith(root + path.sep); folder = path.dirname(folder)) {
    await fsp.chmod(folder, 0o777).catch(() => {});
  }
}

function retryImports() {
  const jobs = queue.filter((job) => job.status === "completed" && ["pending", "waiting"].includes(job.importStatus));
  jobs.forEach(scheduleImport);
  if (jobs.length) sendQueue();
}

// Checks the address, the key, and whether both apps see the same folder. A
// temporary file proves the folder is shared, not just named the same.
async function testServarr(type, overrides) {
  const connection = servarrConnection(type, overrides);
  const status = await servarrRequest(type, "/api/v3/system/status", { connection });
  const name = serviceName(type);
  if (status.appName && status.appName !== name) throw new Error(`This address is ${status.appName}, not ${name}`);
  const root = downloadRootForType(type);
  const folder = connection.path || root;
  const marker = `reelfetch-check-${randomBytes(6).toString("hex")}.txt`;
  await fsp.mkdir(root, { recursive: true });
  await fsp.writeFile(path.join(root, marker), "ReelFetch folder check. This file can be deleted.\n");
  try {
    const slash = folder.includes("\\") ? "\\" : "/";
    const listing = await servarrRequest(type, `/api/v3/filesystem?path=${encodeURIComponent(folder.replace(/[\\/]+$/, "") + slash)}&includeFiles=true`, { connection });
    return { version: status.version || "", folder, shared: (listing.files || []).some((item) => item.name === marker) };
  } finally {
    await fsp.rm(path.join(root, marker), { force: true });
  }
}

function sonarrWantedEpisodes(episodes, now = Date.now()) {
  return episodes.filter((episode) => episode.monitored === true
    && episode.hasFile !== true
    && Number(episode.seasonNumber) > 0
    && (!episode.airDateUtc || new Date(episode.airDateUtc).getTime() <= now))
    .map((episode) => `${Number(episode.seasonNumber)}:${Number(episode.episodeNumber)}`);
}

async function servarrWantedFor(monitoredItem) {
  if (!monitoredItem.metadata) throw new Error("Pin a metadata match before enabling Servarr wanted sync");
  if (monitoredItem.type === "series") {
    const allSeries = await servarrLibrary("series");
    const series = allSeries.find((candidate) => Number(candidate.tvdbId) === Number(monitoredItem.metadata.tvdbId));
    if (!series) throw new Error("This TVDB series was not found in Sonarr");
    if (series.monitored !== true) return { provider: "sonarr", linked: true, wanted: new Set(), status: "not-monitored" };
    const episodes = await servarrRequest("series", `/api/v3/episode?seriesId=${encodeURIComponent(series.id)}&includeImages=false`);
    return { provider: "sonarr", linked: true, wanted: new Set(sonarrWantedEpisodes(episodes)), status: "linked" };
  }
  const movies = await servarrLibrary("movie");
  const movie = movies.find((candidate) => Number(candidate.tmdbId) === Number(monitoredItem.metadata.tmdbId));
  if (!movie) throw new Error("This TMDB movie was not found in Radarr");
  const wanted = movie.monitored === true && movie.hasFile !== true && movie.isAvailable !== false;
  return { provider: "radarr", linked: true, wanted: new Set(wanted ? ["movie"] : []), status: movie.monitored ? "linked" : "not-monitored" };
}

async function monitoredCandidates(monitoredItem, media) {
  if (!monitoredItem.servarrSync) return monitoredItem.autoDownload ? media.items : [];
  const servarr = await servarrWantedFor(monitoredItem);
  monitoredItem.servarrStatus = servarr.status;
  monitoredItem.servarrLastCheckedAt = new Date().toISOString();
  monitoredItem.servarrLastError = null;
  if (media.type === "movie") return servarr.wanted.has("movie") ? media.items : [];
  return media.items.filter((item) => servarr.wanted.has(`${Number(item.season)}:${Number(item.episode)}`));
}

async function reconcileMonitoredDownloads() {
  let monitoredChanged = false;
  for (const monitoredItem of monitored.filter((item) => item.enabled && (item.autoDownload || item.servarrSync))) {
    const media = library.find((item) => item.id === monitoredItem.mediaId);
    if (!media || (media.isAdult && !settings.adultContentEnabled)) continue;
    let candidates = [];
    try {
      candidates = await monitoredCandidates(monitoredItem, media);
      if (monitoredItem.servarrSync) monitoredChanged = true;
    } catch (error) {
      monitoredItem.servarrStatus = "error";
      monitoredItem.servarrLastCheckedAt = new Date().toISOString();
      monitoredItem.servarrLastError = error.message;
      monitoredChanged = true;
      continue;
    }
    const missing = [];
    for (const item of withoutDoubles(media, candidates)) {
      if (!(await existingOrQueued(media, item))) missing.push(item);
    }
    if (!missing.length) continue;
    const jobs = missing.map((item) => ({
      id: randomUUID(),
      mediaId: media.id,
      parentTitle: media.title,
      type: media.type,
      item,
      status: "queued",
      downloadedBytes: 0,
      totalBytes: null,
      speed: 0,
      createdAt: new Date().toISOString(),
      automated: true
    }));
    queue.push(...jobs);
    jobs.forEach(persistQueueJob);
  }
  if (monitoredChanged) await saveMonitored();
  if (queue.some((job) => job.status === "queued")) {
    sendQueue();
    processQueue();
  }
}

async function scheduledLibraryRefresh() {
  if (shuttingDown || !settings.playlistUrl) return;
  try {
    await refreshLibrary();
  } catch (error) {
    libraryMeta.error = error.message;
    playlistFailed(error);
    broadcast("library", libraryMeta);
    console.error("Scheduled library refresh failed:", error.message);
  }
}

function scheduleMonitoring() {
  if (monitorTimer) clearInterval(monitorTimer);
  monitorTimer = null;
  if (!settings.playlistUrl || shuttingDown) return;
  monitorTimer = setInterval(scheduledLibraryRefresh, settings.monitorIntervalMinutes * 60 * 1000);
  monitorTimer.unref();
}

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function serveStatic(requestPath, response) {
  const requested = requestPath === "/" ? "index.html" : requestPath.replace(/^\/+/, "");
  const file = path.resolve(PUBLIC_DIR, requested);
  if (!file.startsWith(PUBLIC_DIR)) return json(response, 403, { error: "Forbidden" });
  try {
    const data = await fsp.readFile(file);
    const type = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".svg": "image/svg+xml",
      ".png": "image/png"
    }[path.extname(file)] || "application/octet-stream";
    response.writeHead(200, { "content-type": type, "cache-control": "no-cache" });
    response.end(data);
  } catch {
    json(response, 404, { error: "Not found" });
  }
}

const server = http.createServer(async (request, response) => {
  const parsed = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  try {
    if (request.method === "GET" && parsed.pathname === "/api/auth/status") {
      const basic = settings.authMode === "basic" ? basicUser(request) : null;
      const session = settings.authMode === "forms" || settings.authMode === "oidc" ? authenticatedSession(request) : null;
      const currentUser = settings.authMode === "none"
        ? { id: "anonymous-admin", username: "anonymous", displayName: "Anonymous", role: "admin", source: "none" }
        : basic || session?.user || null;
      return json(response, 200, {
        mode: settings.authMode,
        authenticated: Boolean(currentUser),
        user: currentUser ? publicUser(currentUser) : null
      });
    }
    if (request.method === "GET" && parsed.pathname === "/auth/login") {
      if (settings.authMode === "none" || settings.authMode === "basic") {
        response.writeHead(302, { location: "/" });
        return response.end();
      }
      if (settings.authMode === "forms") {
        if (authenticatedSession(request)) {
          response.writeHead(302, { location: "/" });
          return response.end();
        }
        return newLoginCsrfCookie(response, { error: parsed.searchParams.get("error") || "" });
      }
      if (parsed.searchParams.get("error") || (!settings.oidcForceLogin && parsed.searchParams.get("start") !== "1")) {
        response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        return response.end(loginPage(parsed.searchParams.get("error") || ""));
      }
      const discovery = await oidcDiscovery();
      const state = base64Url(randomBytes(24));
      const nonce = base64Url(randomBytes(24));
      const verifier = base64Url(randomBytes(48));
      const challenge = base64Url(createHash("sha256").update(verifier).digest());
      oidcFlows.set(state, { verifier, nonce, expiresAt: Date.now() + 10 * 60 * 1000 });
      const authorizationUrl = new URL(discovery.authorization_endpoint);
      authorizationUrl.search = new URLSearchParams({
        response_type: "code",
        client_id: settings.oidcClientId,
        redirect_uri: oidcCallbackUrl(),
        scope: "openid profile email",
        state,
        nonce,
        code_challenge: challenge,
        code_challenge_method: "S256"
      }).toString();
      response.writeHead(302, { location: authorizationUrl.toString(), "cache-control": "no-store" });
      return response.end();
    }
    if (request.method === "POST" && parsed.pathname === "/auth/login") {
      if (settings.authMode !== "forms") return json(response, 400, { error: "Forms authentication is not enabled" });
      return processLocalLogin(request, response);
    }
    if (request.method === "GET" && parsed.pathname === "/auth/local") {
      if (settings.authMode !== "oidc") {
        response.writeHead(302, { location: settings.authMode === "forms" ? "/auth/login" : "/" });
        return response.end();
      }
      return newLoginCsrfCookie(response, {
        backup: true,
        local: true,
        requireAdmin: true,
        error: parsed.searchParams.get("error") || ""
      });
    }
    if (request.method === "POST" && parsed.pathname === "/auth/local") {
      if (settings.authMode !== "oidc") return json(response, 400, { error: "OIDC backup login is not enabled" });
      return processLocalLogin(request, response, { backup: true, local: true, requireAdmin: true });
    }
    if (request.method === "GET" && parsed.pathname === "/auth/callback") {
      if (settings.authMode !== "oidc") return json(response, 400, { error: "OpenID Connect is not enabled" });
      const state = parsed.searchParams.get("state");
      const code = parsed.searchParams.get("code");
      const flow = state ? oidcFlows.get(state) : null;
      if (!code || !flow || flow.expiresAt < Date.now()) {
        if (state) oidcFlows.delete(state);
        response.writeHead(302, { location: "/auth/login?error=The+sign-in+request+expired" });
        return response.end();
      }
      oidcFlows.delete(state);
      const discovery = await oidcDiscovery();
      const tokenResponse = await fetch(discovery.token_endpoint, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: oidcCallbackUrl(),
          client_id: settings.oidcClientId,
          client_secret: settings.oidcClientSecret,
          code_verifier: flow.verifier
        }),
        signal: AbortSignal.timeout(10000)
      });
      const tokens = await tokenResponse.json();
      if (!tokenResponse.ok || !tokens.access_token) throw new Error(tokens.error_description || "OIDC token exchange failed");
      const idClaims = await verifyIdToken(tokens.id_token, discovery, flow.nonce);
      if (!discovery.userinfo_endpoint) throw new Error("OIDC provider does not publish a user-info endpoint");
      const userResponse = await fetch(discovery.userinfo_endpoint, {
        headers: { authorization: `Bearer ${tokens.access_token}`, accept: "application/json" },
        signal: AbortSignal.timeout(10000)
      });
      const user = await userResponse.json();
      if (!userResponse.ok || !user.sub || user.sub !== idClaims.sub) throw new Error("OIDC user verification failed");
      const oidcUser = await provisionOidcUser({ ...idClaims, ...user });
      const sessionToken = createSession(oidcUser);
      response.writeHead(302, {
        location: "/",
        "set-cookie": sessionCookie(sessionToken, settings.oidcBaseUrl.startsWith("https://")),
        "cache-control": "no-store"
      });
      return response.end();
    }
    if (request.method === "GET" && parsed.pathname === "/auth/logout") {
      const token = parseCookies(request).reelfetch_session;
      if (token) dropSession(sessionKey(token));
      response.writeHead(302, {
        location: settings.authMode === "oidc" || settings.authMode === "forms" ? "/auth/login" : "/",
        "set-cookie": "reelfetch_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0",
        "cache-control": "no-store"
      });
      return response.end();
    }

    const auth = authenticationResult(request, parsed.pathname);
    if (!auth.ok) return unauthorized(request, response, auth.mode);
    const currentUser = auth.user;

    if ((parsed.pathname === "/api/settings" || parsed.pathname.startsWith("/api/users")
      || parsed.pathname.startsWith("/api/servarr") || parsed.pathname.startsWith("/api/notifications"))
      && currentUser?.role !== "admin") {
      return json(response, 403, { error: "Administrator access required" });
    }
    if (request.method !== "GET" && parsed.pathname.startsWith("/api/monitored")
      && currentUser?.role !== "admin") {
      return json(response, 403, { error: "Administrator access required" });
    }

    if (request.method === "GET" && parsed.pathname === "/api/health") {
      return json(response, 200, {
        ok: !shuttingDown,
        sourceConfigured: Boolean(settings.playlistUrl),
        monitorIntervalMinutes: settings.monitorIntervalMinutes,
        queuedJobs: queue.filter((job) => job.status === "queued").length,
        activeJobs: queue.filter((job) => job.status === "downloading").length,
        pausedJobs: queue.filter((job) => job.status === "paused").length,
        ...libraryMeta
      });
    }
    if (request.method === "GET" && parsed.pathname === "/api/storage") {
      return json(response, 200, await getStorageStats());
    }
    if (request.method === "GET" && parsed.pathname === "/api/settings") {
      return json(response, 200, publicSettings());
    }
    if (request.method === "POST" && parsed.pathname === "/api/servarr/test") {
      const body = await readJson(request);
      if (!["series", "movie"].includes(body.type)) return json(response, 400, { error: "Choose Sonarr or Radarr" });
      try {
        return json(response, 200, await testServarr(body.type, body));
      } catch (error) {
        return json(response, 502, { error: error.message });
      }
    }
    if (request.method === "POST" && parsed.pathname === "/api/notifications/test") {
      const body = await readJson(request);
      if (!Object.hasOwn(CHANNELS, String(body.channel))) return json(response, 400, { error: "Unknown channel" });
      const config = mergeNotifications({ [body.channel]: body.config }, settings.notifications)[body.channel];
      try {
        await sendMessage(body.channel, config, "ReelFetch\n\nThis is a test message. Notifications work.");
        return json(response, 200, { ok: true });
      } catch (error) {
        return json(response, 502, { error: error.message });
      }
    }
    if (request.method === "GET" && parsed.pathname === "/api/users") {
      return json(response, 200, { items: users.map(publicUser) });
    }
    if (request.method === "POST" && parsed.pathname === "/api/users") {
      const body = await readJson(request);
      const username = typeof body.username === "string" ? body.username.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const role = USER_ROLES.has(body.role) ? body.role : "user";
      if (!username || !password) return json(response, 400, { error: "Username and password are required" });
      if (users.some((user) => user.source === "local" && user.username.toLowerCase() === username.toLowerCase())) {
        return json(response, 409, { error: "A local user with that username already exists" });
      }
      const user = {
        id: randomUUID(),
        source: "local",
        username,
        displayName: typeof body.displayName === "string" && body.displayName.trim() ? body.displayName.trim() : username,
        passwordHash: hashPassword(password),
        role,
        enabled: true,
        createdAt: new Date().toISOString(),
        lastLoginAt: null
      };
      users.push(user);
      await saveUsers();
      return json(response, 201, { item: publicUser(user) });
    }
    if (request.method === "PUT" && parsed.pathname.startsWith("/api/users/")) {
      const id = decodeURIComponent(parsed.pathname.slice("/api/users/".length));
      const user = users.find((candidate) => candidate.id === id);
      if (!user) return json(response, 404, { error: "User not found" });
      const body = await readJson(request);
      const nextRole = USER_ROLES.has(body.role) ? body.role : user.role;
      const nextEnabled = typeof body.enabled === "boolean" ? body.enabled : user.enabled !== false;
      if (user.role === "admin" && user.enabled !== false && (nextRole !== "admin" || !nextEnabled) && enabledAdminCount(user.id) === 0) {
        return json(response, 400, { error: "At least one enabled administrator is required" });
      }
      user.role = nextRole;
      user.enabled = nextEnabled;
      if (typeof body.displayName === "string" && body.displayName.trim()) user.displayName = body.displayName.trim();
      if (user.source === "local" && typeof body.password === "string" && body.password) {
        user.passwordHash = hashPassword(body.password);
        dropSessions((session, key) => session.userId === user.id && key !== currentSessionKey(request));
      }
      await saveUsers();
      return json(response, 200, { item: publicUser(user) });
    }
    if (request.method === "PUT" && parsed.pathname === "/api/settings") {
      const body = await readJson(request);
      const replacementUrl = typeof body.playlistUrl === "string" ? body.playlistUrl.trim() : "";
      const movieDownloadPath = typeof body.movieDownloadPath === "string" && body.movieDownloadPath.trim()
        ? body.movieDownloadPath.trim()
        : settings.movieDownloadPath;
      const seriesDownloadPath = typeof body.seriesDownloadPath === "string" && body.seriesDownloadPath.trim()
        ? body.seriesDownloadPath.trim()
        : settings.seriesDownloadPath;
      const sourceChanged = Boolean(replacementUrl) && replacementUrl !== settings.playlistUrl;
      const authMode = AUTH_MODES.has(body.authMode) ? body.authMode : settings.authMode;
      const basicUsername = typeof body.basicUsername === "string" ? body.basicUsername.trim() : settings.basicUsername;
      const newBasicPassword = typeof body.basicPassword === "string" ? body.basicPassword : "";
      const basicPasswordHash = newBasicPassword ? hashPassword(newBasicPassword) : settings.basicPasswordHash;
      const oidcIssuer = typeof body.oidcIssuer === "string" ? body.oidcIssuer.trim() : settings.oidcIssuer;
      const oidcClientId = typeof body.oidcClientId === "string" ? body.oidcClientId.trim() : settings.oidcClientId;
      const newOidcSecret = typeof body.oidcClientSecret === "string" ? body.oidcClientSecret : "";
      const oidcClientSecret = newOidcSecret || settings.oidcClientSecret;
      const oidcBaseUrl = typeof body.oidcBaseUrl === "string" ? body.oidcBaseUrl.trim() : settings.oidcBaseUrl;
      const oidcForceLogin = body.oidcForceLogin !== false;
      const oidcGroupsClaim = typeof body.oidcGroupsClaim === "string" && body.oidcGroupsClaim.trim()
        ? body.oidcGroupsClaim.trim()
        : settings.oidcGroupsClaim;
      const oidcAdminGroup = typeof body.oidcAdminGroup === "string" ? body.oidcAdminGroup.trim() : settings.oidcAdminGroup;
      const oidcUserGroup = typeof body.oidcUserGroup === "string" ? body.oidcUserGroup.trim() : settings.oidcUserGroup;
      const oidcUnmatchedRole = OIDC_UNMATCHED_ROLES.has(body.oidcUnmatchedRole)
        ? body.oidcUnmatchedRole
        : settings.oidcUnmatchedRole;
      const sonarrUrl = typeof body.sonarrUrl === "string" ? body.sonarrUrl.trim() : settings.sonarrUrl;
      const sonarrApiKey = typeof body.sonarrApiKey === "string" && body.sonarrApiKey ? body.sonarrApiKey : settings.sonarrApiKey;
      const radarrUrl = typeof body.radarrUrl === "string" ? body.radarrUrl.trim() : settings.radarrUrl;
      const radarrApiKey = typeof body.radarrApiKey === "string" && body.radarrApiKey ? body.radarrApiKey : settings.radarrApiKey;
      const queueRetentionHours = Number.isFinite(Number(body.queueRetentionHours))
        ? Math.max(1, Math.min(720, Number(body.queueRetentionHours)))
        : settings.queueRetentionHours;
      const monitorIntervalMinutes = monitorInterval(body.monitorIntervalMinutes, settings.monitorIntervalMinutes);
      if (sonarrUrl) normalizeServarrUrl(sonarrUrl);
      if (radarrUrl) normalizeServarrUrl(radarrUrl);
      const nextNotifications = mergeNotifications(body.notifications, settings.notifications);
      for (const name of Object.keys(CHANNELS).filter((channel) => nextNotifications[channel].enabled)) {
        try {
          checkChannel(name, nextNotifications[name]);
        } catch (error) {
          return json(response, 400, { error: error.message });
        }
      }
      const signInBefore = signInSettings();
      const hasLocalAdmin = users.some((user) => user.source === "local" && user.role === "admin" && user.enabled !== false && user.passwordHash);
      const hasProspectiveLocalAdmin = Boolean(basicUsername && basicPasswordHash);
      if ((authMode === "basic" || authMode === "forms") && !hasLocalAdmin && !hasProspectiveLocalAdmin) {
        return json(response, 400, { error: `${authMode === "forms" ? "Forms" : "Basic"} authentication requires a username and password` });
      }
      if (authMode === "oidc" && (!oidcIssuer || !oidcClientId || !oidcClientSecret || !oidcBaseUrl)) {
        return json(response, 400, { error: "OpenID Connect requires issuer, client ID, client secret, and public ReelFetch URL" });
      }
      if (authMode === "oidc" && !hasLocalAdmin && !hasProspectiveLocalAdmin) {
        return json(response, 400, { error: "OpenID Connect requires an enabled local administrator for the emergency /auth/local login" });
      }
      await Promise.all([
        fsp.mkdir(resolveDownloadPath(movieDownloadPath), { recursive: true }),
        fsp.mkdir(resolveDownloadPath(seriesDownloadPath), { recursive: true })
      ]);
      await saveSettings({
        playlistUrl: replacementUrl || settings.playlistUrl,
        movieDownloadPath,
        seriesDownloadPath,
        adultContentEnabled: body.adultContentEnabled,
        hiddenGroups: body.hiddenGroups,
        authMode,
        basicUsername,
        basicPasswordHash,
        oidcIssuer,
        oidcClientId,
        oidcClientSecret,
        oidcBaseUrl,
        oidcForceLogin,
        oidcGroupsClaim,
        oidcAdminGroup,
        oidcUserGroup,
        oidcUnmatchedRole,
        sonarrUrl,
        sonarrApiKey,
        radarrUrl,
        radarrApiKey,
        sonarrImport: body.sonarrImport,
        sonarrPath: body.sonarrPath,
        radarrImport: body.radarrImport,
        radarrPath: body.radarrPath,
        minFreeGb: body.minFreeGb,
        notifications: body.notifications,
        queueRetentionHours,
        monitorIntervalMinutes
      });
      servarrEntries.clear();
      scheduleMonitoring();
      const localAdmin = basicUsername && basicPasswordHash ? await ensureLocalAdmin(basicUsername, basicPasswordHash) : null;
      const signInChanged = signInSettings() !== signInBefore;
      if (signInChanged) {
        dropSessions(() => true);
        oidcFlows.clear();
      } else if (newBasicPassword && localAdmin) {
        dropSessions((session, key) => session.userId === localAdmin.id && key !== currentSessionKey(request));
      }
      const signInAgain = signInChanged || (settings.authMode === "basic" && Boolean(newBasicPassword));
      clearStorageHolds();
      processQueue();
      if (sourceChanged) {
        library = [];
        libraryMeta.refreshedAt = null;
      }
      return json(response, 200, { ...publicSettings(), sourceChanged, signInAgain });
    }
    if (request.method === "GET" && parsed.pathname === "/api/monitored") {
      return json(response, 200, { items: monitored.map(publicMonitored) });
    }
    if (request.method === "GET" && parsed.pathname === "/api/download-history") {
      return json(response, 200, { items: downloadHistory.slice().reverse() });
    }
    if (request.method === "POST" && parsed.pathname === "/api/monitored") {
      const body = await readJson(request);
      const item = await monitorMedia(body.mediaId, { autoDownload: body.autoDownload === true });
      return json(response, 201, { item });
    }
    if (parsed.pathname.startsWith("/api/monitored/")) {
      const route = parsed.pathname.match(/^\/api\/monitored\/([^/]+)(?:\/(refresh|search|match|unmatch))?$/);
      if (!route) return json(response, 404, { error: "Monitored action not found" });
      const id = decodeURIComponent(route[1]);
      const action = route[2] || "";
      const item = monitored.find((candidate) => candidate.id === id);
      if (!item) return json(response, 404, { error: "Monitored title not found" });
      if (request.method === "POST" && action === "refresh") {
        const refreshed = await monitorMedia(item.mediaId, { autoDownload: item.autoDownload, enabled: item.enabled });
        return json(response, 200, { item: refreshed });
      }
      if (request.method === "POST" && action === "search") {
        const body = await readJson(request);
        const results = await searchMonitoredMetadata(item, body.query);
        return json(response, 200, results);
      }
      if (request.method === "POST" && action === "match") {
        const body = await readJson(request);
        const matched = await matchMonitoredMetadata(item, body.query, body.key);
        return json(response, 200, { item: matched });
      }
      if (request.method === "POST" && action === "unmatch") {
        const unmatched = await unmatchMonitoredMetadata(item);
        return json(response, 200, { item: unmatched });
      }
      if (request.method === "PUT" && !action) {
        const body = await readJson(request);
        if (typeof body.enabled === "boolean") item.enabled = body.enabled;
        if (typeof body.autoDownload === "boolean") {
          item.autoDownload = body.autoDownload;
          if (body.autoDownload) item.servarrSync = false;
        }
        if (typeof body.servarrSync === "boolean") {
          if (body.servarrSync && !item.metadata) return json(response, 400, { error: "Pin a metadata match before enabling Servarr wanted sync" });
          item.servarrSync = body.servarrSync;
          if (body.servarrSync) item.autoDownload = false;
          if (!body.servarrSync) {
            item.servarrStatus = null;
            item.servarrLastError = null;
          }
        }
        await saveMonitored();
        if ((item.autoDownload || item.servarrSync) && item.enabled) await reconcileMonitoredDownloads();
        return json(response, 200, { item: publicMonitored(item) });
      }
      if (request.method === "DELETE" && !action) {
        monitored = monitored.filter((candidate) => candidate.id !== id);
        await saveMonitored();
        return json(response, 200, { ok: true });
      }
    }
    if (request.method === "GET" && parsed.pathname === "/api/library") {
      if (!library.length && settings.playlistUrl) {
        try {
          await refreshLibrary();
        } catch (error) {
          libraryMeta.error = error.message;
        }
      }
      return json(response, 200, libraryResponse(parsed.searchParams));
    }
    if (request.method === "POST" && parsed.pathname === "/api/library/refresh") {
      await refreshLibrary();
      return json(response, 200, libraryResponse(parsed.searchParams));
    }
    if (request.method === "GET" && parsed.pathname === "/api/new-titles") {
      const since = Number(parsed.searchParams.get("since")) || 0;
      return json(response, 200, { count: visibleLibrary().filter((item) => isNew(item) && item.addedAt > since).length });
    }
    if (request.method === "GET" && parsed.pathname === "/api/groups") {
      if (currentUser?.role !== "admin") return json(response, 403, { error: "Administrator access required" });
      return json(response, 200, { items: groupList() });
    }
    if (request.method === "GET" && parsed.pathname.startsWith("/api/library/")) {
      const id = decodeURIComponent(parsed.pathname.slice("/api/library/".length));
      const media = library.find((item) => item.id === id);
      if (!media) return json(response, 404, { error: "Media item not found" });
      if (media.isAdult && !settings.adultContentEnabled) return json(response, 404, { error: "Media item not found" });
      return json(response, 200, { item: publicMedia(media, true) });
    }
    if (request.method === "GET" && parsed.pathname === "/api/queue") {
      cleanupFinishedQueue();
      return json(response, 200, { items: queueSnapshot(), holds: publicHolds() });
    }
    if (request.method === "DELETE" && parsed.pathname === "/api/queue/finished") {
      const statuses = (parsed.searchParams.get("status") || "").split(",").filter(Boolean);
      removeQueueJobs(queue.filter((job) => !ACTIVE_JOB_STATUSES.has(job.status)
        && (!statuses.length || statuses.includes(job.status))
        && !["pending", "waiting"].includes(job.importStatus)));
      sendQueue();
      return json(response, 200, { ok: true });
    }
    if (request.method === "POST" && parsed.pathname === "/api/queue") {
      const body = await readJson(request);
      const jobs = await addToQueue(body.mediaId, {
        seasonNumbers: Array.isArray(body.seasons) ? body.seasons : [],
        episodeIds: Array.isArray(body.episodeIds) ? body.episodeIds : [],
        force: body.force === true
      });
      return json(response, 201, { items: jobs });
    }
    if (request.method === "POST" && parsed.pathname === "/api/queue/actions") {
      const body = await readJson(request);
      if (!Object.hasOwn(QUEUE_ACTIONS, String(body.action))) return json(response, 400, { error: "Unknown queue action" });
      if (!Array.isArray(body.ids) && typeof body.mediaId !== "string" && body.all !== true) {
        return json(response, 400, { error: "Choose which queue items to change" });
      }
      if (body.action === "import" && currentUser?.role !== "admin") return json(response, 403, { error: "Administrator access required" });
      return json(response, 200, { changed: applyQueueAction(body.action, body) });
    }
    if (request.method === "DELETE" && parsed.pathname.startsWith("/api/queue/")) {
      const id = parsed.pathname.split("/").pop();
      const job = queue.find((item) => item.id === id);
      if (!job) return json(response, 404, { error: "Queue item not found" });
      if (ACTIVE_JOB_STATUSES.has(job.status)) applyQueueAction("cancel", { ids: [job.id] });
      else {
        removeQueueJobs([job]);
        sendQueue();
      }
      return json(response, 200, { ok: true });
    }
    if (request.method === "GET" && parsed.pathname === "/api/events") {
      response.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive"
      });
      response.write(`event: queue\ndata: ${JSON.stringify(queueSnapshot())}\n\n`);
      response.write(`event: holds\ndata: ${JSON.stringify(publicHolds())}\n\n`);
      clients.add(response);
      request.on("close", () => clients.delete(response));
      return;
    }
    if (request.method === "GET") return serveStatic(parsed.pathname, response);
    json(response, 404, { error: "Not found" });
  } catch (error) {
    console.error(error);
    if (parsed.pathname === "/auth/login" || parsed.pathname === "/auth/local" || parsed.pathname === "/auth/callback") {
      response.writeHead(302, {
        location: `${parsed.pathname === "/auth/local" ? "/auth/local" : "/auth/login"}?error=${encodeURIComponent(error.message || "Sign-in failed")}`,
        "cache-control": "no-store"
      });
      return response.end();
    }
    json(response, 500, { error: error.message || "Unexpected server error" });
  }
});

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(queueTimer);
  clearTimeout(storageTimer);
  notifier.stop();
  if (monitorTimer) clearInterval(monitorTimer);
  if (cleanupTimer) clearInterval(cleanupTimer);
  for (const client of clients) client.end();
  clients.clear();
  for (const controller of downloadControllers.values()) controller.abort();
  const closePromise = server.listening
    ? new Promise((resolve) => server.close(resolve))
    : Promise.resolve();
  await Promise.race([
    Promise.allSettled([...activeDownloads]),
    new Promise((resolve) => setTimeout(resolve, 10000))
  ]);
  for (const job of queue.filter((item) => item.status === "downloading")) {
    job.status = "queued";
    job.startedAt = null;
    job.speed = 0;
    job.recoveryNote = `Requeued after ${signal}`;
    persistQueueJob(job);
  }
  await closePromise;
  store.checkpoint();
  store.close();
  console.log(`ReelFetch stopped after ${signal}`);
}

async function startServer() {
  store.initialize({
    settings: SETTINGS_FILE,
    users: USERS_FILE,
    monitored: MONITORED_FILE,
    downloadHistory: DOWNLOAD_HISTORY_FILE
  });
  await loadSettings();
  await loadUsers();
  loadSessions();
  await loadMonitored();
  await loadDownloadHistory();
  await loadQueueJobs();
  firstSeen = store.loadFirstSeen();
  await loadCachedLibrary();
  await Promise.all([
    fsp.mkdir(downloadRootForType("movie"), { recursive: true }),
    fsp.mkdir(downloadRootForType("series"), { recursive: true })
  ]);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(PORT, "0.0.0.0", () => {
      server.off("error", reject);
      resolve();
    });
  });
  cleanupTimer = setInterval(() => {
    cleanupFinishedQueue();
    retryImports();
    sendDailyMessage();
    dropSessions((session) => session.expiresAt < Date.now());
  }, 15 * 60 * 1000);
  cleanupTimer.unref();
  scheduleMonitoring();
  processQueue();
  retryImports();
  scheduledLibraryRefresh();
  const actualPort = server.address().port;
  console.log(`ReelFetch listening on http://localhost:${actualPort}`);
}

if (require.main === module) {
  process.once("SIGINT", () => shutdown("SIGINT").then(() => process.exit(0)));
  process.once("SIGTERM", () => shutdown("SIGTERM").then(() => process.exit(0)));
  startServer().catch((error) => {
    console.error("Could not start ReelFetch:", error);
    process.exitCode = 1;
  });
}

module.exports = {
  parseM3U,
  queryLibrary,
  relinkMonitoredMovies,
  classifyEntry,
  episodeInfo,
  sanitizeName,
  isAdultEntry,
  selectQueueItems,
  hashPassword,
  verifyPassword,
  mapGroupsToRole,
  resolveDownloadPath,
  normalizeMetadataTitle,
  titleSimilarity,
  metadataConfidence,
  metadataIdentity,
  sonarrWantedEpisodes,
  queueJobExpired,
  downloadKey,
  markAdded,
  shouldQueueDownload,
  monitorInterval
};
