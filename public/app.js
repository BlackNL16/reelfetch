const icons = {
  library: '<svg viewBox="0 0 24 24"><path d="M4 5.5h16v13H4zM8 5.5v13M16 5.5v13"/></svg>',
  movie: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5l3 4m1-4 3 4m1-4 3 4M3 10h18"/></svg>',
  series: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="13" rx="2"/><path d="m9 3 3 3 3-3"/></svg>',
  added: '<svg viewBox="0 0 24 24"><path d="M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4zM19 17v4M17 19h4"/></svg>',
  queue: '<svg viewBox="0 0 24 24"><path d="M4 6h11M4 12h11M4 18h7M18 15v6m-3-3 3 3 3-3"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 8A7 7 0 0 1 18 6l2 6M18 16a7 7 0 0 1-11.9 2L4 12"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M5 20h14"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>',
  import: '<svg viewBox="0 0 24 24"><path d="M3 6h7l2 2h9v10H3zM12 10v5m-2.5-2 2.5 2.5 2.5-2.5"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/></svg>',
  top: '<svg viewBox="0 0 24 24"><path d="M5 4h14M12 20V8m-5 5 5-5 5 5"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 6h7l2 2h9v10H3z"/></svg>',
  activity: '<svg viewBox="0 0 24 24"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>',
  drive: '<svg viewBox="0 0 24 24"><path d="M5 4h14l2 11H3L5 4zM3 15v5h18v-5M7 17.5h.01"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/></svg>'
};

const PAGE_SIZE = 80;
const ROUTES = { new: "new", "new/movies": "new", "new/series": "new", library: "library", movies: "movie", series: "series", queue: "queue", monitored: "monitor" };
const ROUTE_TYPES = { "new/movies": "movie", "new/series": "series" };
const LIBRARY_VIEWS = { new: "all", library: "all", movie: "movie", series: "series" };

const state = {
  library: [],
  total: 0,
  nextOffset: 0,
  counts: { movie: 0, series: 0 },
  matches: { movie: 0, series: 0 },
  groups: [],
  meta: {},
  selectedType: "all",
  selected: null,
  detailOpen: false,
  search: "",
  genre: "all",
  sort: "title",
  hideDownloaded: false,
  onlyNew: false,
  newCount: 0,
  newSince: 0,
  groupList: null,
  queue: [],
  holds: [],
  details: new Map(),
  loading: true,
  loadingMore: false,
  loadMoreFailed: false,
  refreshing: false,
  settingsOpen: false,
  settingsTab: "general",
  activeNav: "library",
  settings: {
    playlistConfigured: false,
    movieDownloadPath: "",
    seriesDownloadPath: "",
    adultContentEnabled: false,
    hiddenGroups: [],
    authMode: "none",
    basicUsername: "",
    basicPasswordConfigured: false,
    oidcIssuer: "",
    oidcClientId: "",
    oidcClientSecretConfigured: false,
    oidcBaseUrl: "",
    oidcForceLogin: true,
    oidcGroupsClaim: "groups",
    oidcAdminGroup: "reelfetch-admins",
    oidcUserGroup: "reelfetch-users",
    oidcUnmatchedRole: "deny",
    sonarrUrl: "",
    sonarrApiKeyConfigured: false,
    radarrUrl: "",
    radarrApiKeyConfigured: false,
    sonarrImport: false,
    sonarrPath: "",
    radarrImport: false,
    radarrPath: "",
    minFreeGb: 5,
    notifications: null,
    queueRetentionHours: 24,
    monitorIntervalMinutes: 15
  },
  savingSettings: false,
  storage: null,
  auth: { mode: "none", authenticated: true },
  expandedSeason: null,
  selectedEpisodes: new Map(),
  forceDownload: false,
  users: [],
  queueExpanded: new Set(),
  showAllFinished: false,
  monitored: [],
  monitoringId: null,
  matchDialog: null
};

const app = document.querySelector("#app");
let settingsDirty = false;
let pendingSettingsTab = null;
let searchTimer = null;
let libraryRequest = 0;
const loadMoreObserver = new IntersectionObserver((entries) => {
  if (entries.some((entry) => entry.isIntersecting)) loadMore();
}, { rootMargin: "800px" });

app.addEventListener("click", (event) => {
  const link = event.target.closest("[data-view]");
  if (link) {
    const address = `#/${link.dataset.view}`;
    // Opening the page you are on shows what was added in the meantime.
    if (window.location.hash === address && state.onlyNew && !state.settingsOpen) openNew();
    else window.location.hash = address;
  }
  const card = event.target.closest("[data-media]");
  if (card) selectMedia(card.dataset.media);
});
window.addEventListener("hashchange", applyRoute);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.detailOpen && !state.settingsOpen && !state.matchDialog) closeDetail();
});

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function posterStyle(item) {
  const hue = Math.abs([...item.title].reduce((sum, char) => sum + char.charCodeAt(0), 0)) % 360;
  return `--poster-a:hsl(${hue} 30% 22%);--poster-b:hsl(${(hue + 36) % 360} 38% 42%)`;
}


// "queued", "downloading", "paused", "downloaded", or "" for one file.
function fileStatus(mediaId, file) {
  const job = state.queue.find((item) => item.mediaId === mediaId && item.itemId === file.id && isActiveJob(item));
  return job ? job.status : file.downloaded ? "downloaded" : "";
}

function activeJobsByMedia() {
  const active = new Map();
  for (const job of state.queue) {
    if (isActiveJob(job)) active.set(job.mediaId, [...(active.get(job.mediaId) || []), job]);
  }
  return active;
}

const STATUS_LABELS = { queued: "Queued", downloading: "Downloading", paused: "Paused", downloaded: "Downloaded" };

function titleBadge(item, jobs = []) {
  const files = item.type === "series" ? item.episodeCount : 1;
  const downloaded = Math.min(files, item.downloadedCount || 0);
  if (jobs.length) {
    const status = ["downloading", "queued", "paused"].find((name) => jobs.some((job) => job.status === name));
    if (item.type !== "series") return [status, STATUS_LABELS[status]];
    return [status, status === "downloading" ? `↓ ${downloaded} of ${files}` : `${STATUS_LABELS[status]} · ${downloaded}/${files}`];
  }
  if (downloaded === files) return ["downloaded", "Downloaded"];
  return downloaded ? ["partial", `${downloaded} of ${files}`] : null;
}

function renderBadge(item, jobs) {
  const badge = titleBadge(item, jobs);
  return badge ? `<span class="status-badge is-${badge[0]}" title="${STATUS_LABELS[badge[0]] || "Partly downloaded"}">${badge[1]}</span>` : "";
}

// A finished download changes the library too, without loading it again.
function recordFinishedJobs(previous) {
  const before = new Map(previous.map((job) => [job.id, job.status]));
  for (const job of state.queue) {
    if (job.status !== "completed" || !before.has(job.id) || before.get(job.id) === "completed") continue;
    const details = state.details.get(job.mediaId);
    const file = details?.items.find((item) => item.id === job.itemId);
    if (file?.downloaded || (!file && job.force)) continue;
    if (file) file.downloaded = true;
    const item = state.library.find((candidate) => candidate.id === job.mediaId);
    for (const entry of new Set([details, item, state.selected?.id === job.mediaId ? state.selected : null])) {
      if (entry) entry.downloadedCount = Math.min(entry.episodeCount || 1, (entry.downloadedCount || 0) + 1);
    }
  }
}

function updateDownloadStatus() {
  if (!(state.activeNav in LIBRARY_VIEWS)) return;
  const active = activeJobsByMedia();
  const items = new Map(state.library.map((item) => [item.id, item]));
  document.querySelectorAll("[data-badge]").forEach((slot) => {
    const item = items.get(slot.dataset.badge);
    const html = item ? renderBadge(item, active.get(item.id)) : "";
    if (slot.innerHTML !== html) slot.innerHTML = html;
  });
  const media = selectedMedia();
  if (!media) return;
  if (media.type === "movie") {
    const button = document.querySelector("#add-queue");
    if (button && button.dataset.status !== movieStatus(media)) updateInspector();
    return;
  }
  const files = new Map((media.items || []).map((item) => [item.id, item]));
  document.querySelectorAll("[data-episode-status]").forEach((slot) => {
    const file = files.get(slot.dataset.episodeStatus);
    if (file) slot.outerHTML = renderEpisodeStatus(media.id, file);
  });
}

function movieStatus(item) {
  const job = state.queue.find((candidate) => candidate.mediaId === item.id && isActiveJob(candidate));
  return job ? job.status : item.downloadedCount ? "downloaded" : "";
}

function renderEpisodeStatus(mediaId, file) {
  const status = fileStatus(mediaId, file) || (file.isNew ? "new" : "available");
  return `<small class="episode-status is-${status}" data-episode-status="${escapeHtml(file.id)}">${{ ...STATUS_LABELS, new: "New", available: "Available" }[status]}</small>`;
}

function addButtonLabel(item, selectedCount) {
  const episodes = `${selectedCount} episode${selectedCount === 1 ? "" : "s"}`;
  if (item.type === "series") {
    if (!selectedCount) return "Select episodes to download";
    return state.forceDownload ? `Download ${episodes} again` : `Add ${episodes} to queue`;
  }
  const status = movieStatus(item);
  if (status && status !== "downloaded") return "Already in the queue";
  if (state.forceDownload) return "Download again";
  return status ? "Already downloaded" : "Add to queue";
}

function canAddToQueue(item, selectedCount) {
  if (item.type === "series") return selectedCount > 0;
  const status = movieStatus(item);
  return !status || (status === "downloaded" && state.forceDownload);
}

function selectedMedia() {
  return state.selected ? state.details.get(state.selected.id) || state.selected : null;
}

function monitoredFor(mediaId) {
  return state.monitored.find((item) => item.mediaId === mediaId) || null;
}

function canManageMonitoring() {
  return state.auth.user?.role === "admin";
}

function queueCount() {
  return state.queue.filter(isActiveJob).length;
}

function queueSpeed() {
  return state.queue.reduce((total, job) => total + (job.status === "downloading" ? job.speed || 0 : 0), 0);
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

// The time, with the date when it was not today.
function formatMoment(value) {
  const date = new Date(value);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return date.toDateString() === new Date().toDateString()
    ? time
    : `${date.toLocaleDateString([], { day: "numeric", month: "short" })} ${time}`;
}

function formatDay(value) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { day: "numeric", month: "short" });
}

function formatDuration(seconds) {
  if (seconds < 60) return "less than a minute";
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function toast(message, { error = false, view = "", action = "" } = {}) {
  let list = document.querySelector("#toasts");
  if (!list) {
    list = document.createElement("div");
    list.id = "toasts";
    list.setAttribute("role", "status");
    list.setAttribute("aria-live", "polite");
    document.body.append(list);
  }
  const item = document.createElement("div");
  item.className = `toast ${error ? "is-error" : ""}`;
  item.innerHTML = `<span>${escapeHtml(message)}</span>${view ? `<a href="#/${view}">${escapeHtml(action)}</a>` : ""}`;
  list.append(item);
  setTimeout(() => item.remove(), error ? 8000 : 5000);
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
}

function mediaPoster(item, large = false) {
  const initials = item.title.split(/\s+/).slice(0, 2).map((word) => word[0]).join("");
  return `
    <div class="poster ${large ? "poster-large" : ""}" style="${posterStyle(item)}">
      ${item.logo ? `<img src="${escapeHtml(item.logo)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
      <div class="poster-art" aria-hidden="true"><span>${escapeHtml(initials)}</span></div>
      <div class="poster-copy">
        <strong>${escapeHtml(item.title)}</strong>
        <small>${escapeHtml(item.group)}</small>
      </div>
    </div>`;
}

function render() {
  const activeNav = state.settingsOpen ? "settings" : state.activeNav;
  const libraryView = state.activeNav in LIBRARY_VIEWS;
  const monitoredCount = state.monitored.filter((item) => item.enabled).length;
  const [title, subtitle] = {
    new: ["New", "Added to the playlist in the last 30 days"],
    queue: ["Queue", '<span id="queue-summary"></span>'],
    monitor: ["Monitored", `${monitoredCount} titles watched for new availability`]
  }[state.activeNav] || [
    { all: "Library", movie: "Movies", series: "Series" }[state.selectedType],
    '<span id="library-summary"></span>'
  ];
  const view = captureView();

  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand"><img class="brand-mark" src="/logo.svg" alt="" width="34" height="34"><span>ReelFetch</span></div>
        <nav>
          <button class="nav-item ${activeNav === "library" ? "active" : ""}" data-view="library">${icons.library}<span>Library</span></button>
          <button class="nav-item ${activeNav === "movie" ? "active" : ""}" data-view="movies">${icons.movie}<span>Movies</span><small id="movie-count"></small></button>
          <button class="nav-item ${activeNav === "series" ? "active" : ""}" data-view="series">${icons.series}<span>Series</span><small id="series-count"></small></button>
          <button class="nav-item ${activeNav === "new" ? "active" : ""}" data-view="new">${icons.added}<span>New</span><small id="new-count"></small></button>
          <button class="nav-item ${activeNav === "queue" ? "active" : ""}" data-view="queue">${icons.queue}<span>Queue</span><small id="queue-count"></small></button>
          <button class="nav-item ${activeNav === "monitor" ? "active" : ""}" data-view="monitored">${icons.activity}<span>Monitored</span><small>${monitoredCount}</small></button>
          ${state.auth.user?.role === "admin" ? `<button class="nav-item settings-link ${activeNav === "settings" ? "active" : ""}" id="open-settings">${icons.settings}<span>Settings</span></button>` : ""}
        </nav>
        <div class="sidebar-foot" id="sidebar-foot">
          ${renderSidebarFoot()}
        </div>
      </aside>

      <main>
        <header class="topbar">
          <div>
            <h1>${title}</h1>
            <p>${subtitle}</p>
          </div>
          <div class="header-actions">
            ${libraryView ? `<label class="search">${icons.search}<input id="search" type="search" value="${escapeHtml(state.search)}" placeholder="Search movies and series" aria-label="Search movies and series"></label>` : ""}
            ${state.activeNav === "queue" ? "" : `<button class="icon-button" id="refresh" title="Refresh library" aria-label="Refresh library" ${state.refreshing ? "disabled" : ""}>${icons.refresh}</button>`}
            ${state.auth.mode === "forms" || state.auth.mode === "oidc" ? `<div class="user-menu"><span>${escapeHtml(state.auth.user?.displayName || state.auth.user?.username || "")}<small>${escapeHtml(state.auth.user?.role || "")}</small></span><a class="logout-button" href="/auth/logout">Log out</a></div>` : ""}
          </div>
        </header>
        ${renderMobileStorage()}

        <div id="source-notice">${renderSourceNotice()}</div>

        ${state.activeNav === "monitor" ? renderMonitoredWorkspace() : state.activeNav === "queue" ? renderQueue() : `<section class="workspace">
          <div class="library-panel">
            <div class="toolbar">
              <div class="segmented" id="type-tabs"></div>
              <div class="filters">
                <label class="hide-downloaded"><input type="checkbox" id="hide-downloaded" ${state.hideDownloaded ? "checked" : ""}><span class="check-ui">${icons.check}</span>Hide downloaded</label>
                <select id="genre" aria-label="Filter by group"></select>
                <select id="sort" aria-label="Sort library" ${state.onlyNew ? "hidden" : ""}>
                  <option value="title" ${state.sort === "title" ? "selected" : ""}>Title A–Z</option>
                  <option value="year" ${state.sort === "year" ? "selected" : ""}>Newest release</option>
                </select>
              </div>
            </div>
            <div class="results-line" id="results-line"></div>
            <div class="media-grid" id="media-grid"></div>
            <div id="load-more"></div>
          </div>
          <aside class="inspector ${state.detailOpen ? "is-open" : ""}" id="inspector" aria-label="Title details"></aside>
        </section>`}
      </main>
      ${state.settingsOpen ? renderSettings() : ""}
    </div>
    ${state.matchDialog ? renderMatchDialog() : ""}`;

  bindEvents();
  updateCounts();
  updateQueueSummary();
  if (libraryView) updateLibraryView();
  restoreView(view);
}

// render() replaces the page, so keep the reader's place and search cursor.
function captureView() {
  const search = document.activeElement?.id === "search" ? document.activeElement : null;
  return {
    inspector: document.querySelector("#inspector")?.scrollTop || 0,
    cursor: search ? [search.selectionStart, search.selectionEnd] : null
  };
}

function restoreView(view) {
  const inspector = document.querySelector("#inspector");
  if (inspector) inspector.scrollTop = view.inspector;
  if (!view.cursor) return;
  const search = document.querySelector("#search");
  search?.focus();
  search?.setSelectionRange(...view.cursor);
}

function setText(selector, text) {
  const element = document.querySelector(selector);
  if (element) element.textContent = text;
}

function updateCounts() {
  setText("#new-count", state.newCount ? formatNumber(state.newCount) : "");
  setText("#movie-count", formatNumber(state.counts.movie));
  setText("#series-count", formatNumber(state.counts.series));
  setText("#library-summary", state.loading && !state.total
    ? "Reading your playlist…"
    : `${formatNumber(state.selectedType === "all" ? state.counts.movie + state.counts.series : state.counts[state.selectedType])} titles`);
}

function episodeCount(count) {
  return `${count} episode${count === 1 ? "" : "s"}`;
}

function newMeta(item) {
  const what = item.type === "movie" ? item.year
    : item.newCount >= item.episodeCount ? "New series" : `${item.newCount} new episode${item.newCount === 1 ? "" : "s"}`;
  const day = formatDay(item.addedAt);
  return [what, item.addedAt > state.newSince ? `<b>${day}</b>` : day].filter(Boolean).join(" · ");
}

function renderCard(item, jobs) {
  return `
                <button class="media-card ${state.selected?.id === item.id ? "selected" : ""}" data-media="${escapeHtml(item.id)}">
                  <span class="poster-frame">${mediaPoster(item)}<span data-badge="${escapeHtml(item.id)}">${renderBadge(item, jobs)}</span></span>
                  <span class="media-title">${escapeHtml(item.title)}</span>
                  <span class="media-meta">${state.onlyNew ? newMeta(item) : [item.year, item.type === "series" ? episodeCount(item.episodeCount) : escapeHtml(item.group)].filter(Boolean).join(" · ")}</span>
                </button>`;
}

function renderCards(items) {
  const active = activeJobsByMedia();
  return items.map((item) => renderCard(item, active.get(item.id))).join("");
}

function renderEmptyLibrary() {
  if (state.meta.error) return `<div class="empty-state">${icons.library}<h2>The library could not be loaded</h2><p>Check the message above and try again.</p></div>`;
  if (state.meta.sourceConfigured === false) return `<div class="empty-state">${icons.library}<h2>No playlist yet</h2><p>An administrator can add the M3U address in Settings.</p></div>`;
  if (state.onlyNew && !state.search && state.genre === "all" && !state.hideDownloaded) return `<div class="empty-state">${icons.added}<h2>Nothing new yet</h2><p>ReelFetch remembers what is in your playlist. Titles and episodes that are added from now on appear here.</p></div>`;
  return `<div class="empty-state">${icons.search}<h2>No titles found</h2><p>Adjust your search or filters and try again.</p></div>`;
}

// Refreshes everything that depends on the current search and filters, without
// touching the search box or the menus around it.
function updateLibraryView() {
  const tabs = document.querySelector("#type-tabs");
  if (!tabs) return;
  tabs.innerHTML = [
    ["all", state.onlyNew ? "new" : "library", "All", state.matches.movie + state.matches.series],
    ["movie", state.onlyNew ? "new/movies" : "movies", "Movies", state.matches.movie],
    ["series", state.onlyNew ? "new/series" : "series", "Series", state.matches.series]
  ].map(([type, view, label, count]) => `<button class="${type === state.selectedType ? "active" : ""}" data-view="${view}" aria-pressed="${type === state.selectedType}">${label} <span>${formatNumber(count)}</span></button>`).join("");
  document.querySelector("#genre").innerHTML = `<option value="all">All groups</option>${state.groups.map((group) => `<option value="${escapeHtml(group)}" ${state.genre === group ? "selected" : ""}>${escapeHtml(group)}</option>`).join("")}`;
  document.querySelector("#media-grid").innerHTML = state.loading
    ? Array.from({ length: 12 }, () => '<div class="media-card skeleton"><div></div><span></span><small></small></div>').join("")
    : state.library.length ? renderCards(state.library) : renderEmptyLibrary();
  updateResults();
  updateInspector();
}

function updateResults() {
  const line = document.querySelector("#results-line");
  if (!line) return;
  line.innerHTML = state.loading ? "<span>Loading…</span>" : `<span>${formatNumber(state.total)} ${state.total === 1 ? "title" : "titles"}</span>`;
  const more = document.querySelector("#load-more");
  loadMoreObserver.disconnect();
  if (state.loading || state.nextOffset >= state.total) {
    more.innerHTML = "";
    return;
  }
  more.innerHTML = `<button class="secondary-button" id="load-more-button">${state.loadMoreFailed ? "Could not load more. Try again" : state.loadingMore ? "Loading more…" : "Load more"}</button>`;
  document.querySelector("#load-more-button").addEventListener("click", loadMore);
  if (!state.loadMoreFailed && !state.loadingMore) loadMoreObserver.observe(more);
}

function updateInspector({ keepScroll = true } = {}) {
  const inspector = document.querySelector("#inspector");
  if (!inspector) return;
  const scrollTop = keepScroll ? inspector.scrollTop : 0;
  const selected = selectedMedia();
  inspector.classList.toggle("is-open", state.detailOpen && Boolean(selected));
  inspector.innerHTML = selected
    ? `<button class="inspector-close" id="close-detail">${icons.close}<span>Back to titles</span></button>${renderInspector(selected)}`
    : '<div class="inspector-empty"><p>Select a title to see its details.</p></div>';
  inspector.scrollTop = scrollTop;
  bindInspectorEvents();
}

function renderSidebarFoot() {
  return `
          <button class="download-status" id="download-status" data-view="queue" hidden></button>
          ${renderStorage()}
          <div class="server-line"><span class="status-dot ${state.meta.error ? "error" : ""}"></span><span>${state.meta.error ? "Source unavailable" : "Server online"}</span></div>
          <small>${state.meta.refreshedAt ? `Synced ${formatMoment(state.meta.refreshedAt)}` : "Waiting for first sync"}</small>
  `;
}

function renderSourceNotice() {
  return `
        ${state.meta.error ? `
          <div class="notice">
            <div><strong>Could not load the playlist.</strong><span>${escapeHtml(state.meta.error)}${state.meta.refreshedAt ? `. Showing the titles from ${formatMoment(state.meta.refreshedAt)}` : ""}</span></div>
            <button id="notice-refresh">Try again</button>
          </div>` : ""}
  `;
}

function renderStorage() {
  if (!state.storage) return `<section class="storage-card"><div class="storage-title">${icons.drive}<strong>Storage</strong></div><small>Reading download volume…</small></section>`;
  return `
    <section class="storage-card">
      <div class="storage-title">${icons.drive}<strong>Storage</strong><span>${state.storage.usedPercent}%</span></div>
      <div class="storage-bar"><span style="width:${state.storage.usedPercent}%"></span></div>
      <div class="storage-values"><span>${formatBytes(state.storage.usedBytes)} used</span><strong>${formatBytes(state.storage.freeBytes)} free</strong></div>
      <small title="${escapeHtml(state.storage.path)}">${escapeHtml(state.storage.path)}</small>
    </section>`;
}

function renderMobileStorage() {
  if (!state.storage) {
    return `<section class="mobile-storage">${icons.drive}<div><strong>Storage</strong><small>Reading download volume…</small></div></section>`;
  }
  return `
    <section class="mobile-storage">
      ${icons.drive}
      <div class="mobile-storage-copy">
        <span><strong>Storage</strong><small>${state.storage.usedPercent}% used</small></span>
        <div class="storage-bar"><span style="width:${state.storage.usedPercent}%"></span></div>
        <span><small>${formatBytes(state.storage.usedBytes)} used</small><strong>${formatBytes(state.storage.freeBytes)} free</strong></span>
      </div>
    </section>`;
}

function authPasswordHelp(mode = state.settings.authMode) {
  if (mode === "forms") return "Uses the ReelFetch sign-in page and a secure session cookie.";
  if (mode === "basic") return "Uses the browser's standard HTTP Basic authentication prompt.";
  if (mode === "oidc") return "Required for the emergency /auth/local backup login when the identity provider is unavailable.";
  return "Local credentials are not used while authentication is disabled.";
}

const NOTIFICATION_CHANNELS = {
  discord: { label: "Discord", fields: [["webhook", "Webhook address", "https://discord.com/api/webhooks/…", true]] },
  telegram: { label: "Telegram", fields: [["token", "Bot token", "Token from BotFather", true], ["chatId", "Chat ID", "123456789", false]] },
  ntfy: { label: "ntfy", fields: [["url", "Topic address", "https://ntfy.sh/your-topic", false], ["token", "Access token (optional)", "Only for protected topics", true]] }
};
const NOTIFICATION_EVENTS = {
  downloads: ["Failed downloads", "After the automatic retries."],
  imports: ["Files that were not imported", "For automatic imports into Sonarr and Radarr."],
  playlist: ["Playlist problems", "After three failed refreshes, and when it works again."],
  storage: ["Low disk space", "When downloads start waiting for free space."],
  added: ["New movies and episodes", "Once a day, if something was added. Monitored titles come first."]
};

function renderNotificationSettings() {
  const { notifications } = state.settings;
  const toggle = (id, checked, title, help) => `<label class="settings-toggle compact"><span><strong>${title}</strong>${help ? `<small>${help}</small>` : ""}</span><input id="${id}" type="checkbox" ${checked ? "checked" : ""}><i></i></label>`;
  const channels = Object.entries(NOTIFICATION_CHANNELS).map(([name, { label, fields }]) => `
                    <div class="servarr-box">
                      ${toggle(`${name}-enabled`, notifications?.[name]?.enabled, label, "")}
                      ${fields.map(([field, title, hint, secret]) => {
                        const configured = secret && notifications?.[name]?.[`${field}Configured`];
                        return `<label class="field-label" for="${name}-${field}">${title}<input class="settings-input" id="${name}-${field}" type="${secret ? "password" : "text"}" autocomplete="off" value="${secret ? "" : escapeHtml(notifications?.[name]?.[field] || "")}" placeholder="${configured ? "Configured · enter a new value to replace it" : hint}"></label>`;
                      }).join("")}
                      <button type="button" class="secondary-button" data-test-channel="${name}">Send test message</button>
                      <p class="servarr-result" id="${name}-result" role="status"></p>
                    </div>`).join("");
  return `<section class="settings-panel ${state.settingsTab === "notifications" ? "active" : ""}" data-settings-panel="notifications">
                <div class="panel-heading"><h3>Notifications</h3><p>Get a message when something needs your attention. Events that happen close together are combined.</p></div>
                <section class="settings-card">
                  <div class="settings-section-title"><strong>Send to</strong><small>Turn on one or more channels.</small></div>
                  <div class="servarr-grid channel-grid">${channels}</div>
                </section>
                <section class="settings-card">
                  <div class="settings-section-title"><strong>Send a message for</strong></div>
                  ${Object.entries(NOTIFICATION_EVENTS).map(([event, [title, help]]) => toggle(`notify-${event}`, notifications?.events?.[event] ?? event !== "added", title, help)).join("")}
                  <label class="field-label daily-hour" for="daily-hour">Time of the daily message
                    <select id="daily-hour">${Array.from({ length: 24 }, (_, hour) => `<option value="${hour}" ${hour === (notifications?.daily?.hour ?? 18) ? "selected" : ""}>${String(hour).padStart(2, "0")}:00</option>`).join("")}</select>
                  </label>
                </section>
              </section>`;
}

function readChannel(name) {
  const config = { enabled: document.querySelector(`#${name}-enabled`).checked };
  for (const [field] of NOTIFICATION_CHANNELS[name].fields) config[field] = document.querySelector(`#${name}-${field}`).value;
  return config;
}

function readNotifications() {
  return {
    ...Object.fromEntries(Object.keys(NOTIFICATION_CHANNELS).map((name) => [name, readChannel(name)])),
    events: Object.fromEntries(Object.keys(NOTIFICATION_EVENTS).map((event) => [event, document.querySelector(`#notify-${event}`).checked])),
    daily: { hour: Number(document.querySelector("#daily-hour").value), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }
  };
}

async function testChannel(button) {
  const channel = button.dataset.testChannel;
  const result = document.querySelector(`#${channel}-result`);
  const show = (text, kind) => {
    result.textContent = text;
    result.className = `servarr-result ${kind}`;
  };
  button.disabled = true;
  show("Sending…", "");
  try {
    const response = await fetch("/api/notifications/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ channel, config: readChannel(channel) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The message could not be sent");
    show("Sent. Check whether the message arrived.", "is-ok");
  } catch (error) {
    show(error.message, "is-error");
  } finally {
    button.disabled = false;
  }
}

function renderGroupSettings() {
  if (!state.groupList) return '<p class="group-loading">Loading groups…</p>';
  if (!state.groupList.length) return '<p class="group-loading">The playlist has no groups yet.</p>';
  const hidden = new Set(state.settings.hiddenGroups);
  const amount = ({ movie, series }) => [
    movie && `${formatNumber(movie)} movie${movie === 1 ? "" : "s"}`,
    series && `${formatNumber(series)} series`
  ].filter(Boolean).join(", ");
  return [["Movies", (group) => group.movie >= group.series], ["Series", (group) => group.series > group.movie]].map(([title, belongs]) => {
    const groups = state.groupList.filter(belongs);
    if (!groups.length) return "";
    return `<section class="settings-card group-card">
                  <div class="group-heading"><strong>${title}</strong><button type="button" class="text-button" data-all-groups="on">Show all</button><button type="button" class="text-button" data-all-groups="off">Hide all</button></div>
                  <div class="group-grid">${groups.map((group) => `<label class="settings-toggle compact"><span><strong>${escapeHtml(group.name)}</strong><small>${amount(group)}</small></span><input type="checkbox" data-group="${escapeHtml(group.name)}" ${hidden.has(group.name) ? "" : "checked"}><i></i></label>`).join("")}</div>
                </section>`;
  }).join("");
}

async function loadGroups() {
  const response = await fetch("/api/groups").catch(() => null);
  if (!response?.ok) return;
  state.groupList = (await response.json()).items;
  const panel = document.querySelector("#group-settings");
  if (panel) panel.innerHTML = renderGroupSettings();
}

// Groups that are missing from the playlist right now stay hidden.
function readHiddenGroups() {
  const listed = [...document.querySelectorAll("[data-group]")];
  const names = new Set(listed.map((input) => input.dataset.group));
  return [
    ...state.settings.hiddenGroups.filter((name) => !names.has(name)),
    ...listed.filter((input) => !input.checked).map((input) => input.dataset.group)
  ];
}

function renderSettings() {
  return `
    <div class="modal-backdrop" id="settings-backdrop">
      <section class="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header>
          <div><h2 id="settings-title">Settings</h2><p>Configure ReelFetch, integrations, and access.</p></div>
          <button class="modal-close" id="close-settings" aria-label="Close settings">${icons.close}</button>
        </header>
        <form id="settings-form">
          <div class="settings-layout">
            <nav class="settings-tabs" aria-label="Settings sections">
              <button type="button" class="${state.settingsTab === "general" ? "active" : ""}" data-settings-tab="general" aria-selected="${state.settingsTab === "general"}">${icons.settings}<span><strong>General</strong><small>Source and folders</small></span></button>
              <button type="button" class="${state.settingsTab === "groups" ? "active" : ""}" data-settings-tab="groups" aria-selected="${state.settingsTab === "groups"}">${icons.folder}<span><strong>Groups</strong><small>What you see</small></span></button>
              <button type="button" class="${state.settingsTab === "integrations" ? "active" : ""}" data-settings-tab="integrations" aria-selected="${state.settingsTab === "integrations"}">${icons.activity}<span><strong>Integrations</strong><small>Sonarr and Radarr</small></span></button>
              <button type="button" class="${state.settingsTab === "notifications" ? "active" : ""}" data-settings-tab="notifications" aria-selected="${state.settingsTab === "notifications"}">${icons.bell}<span><strong>Notifications</strong><small>Messages to you</small></span></button>
              <button type="button" class="${state.settingsTab === "authentication" ? "active" : ""}" data-settings-tab="authentication" aria-selected="${state.settingsTab === "authentication"}">${icons.check}<span><strong>Authentication</strong><small>Login and OIDC</small></span></button>
              <button type="button" class="${state.settingsTab === "users" ? "active" : ""}" data-settings-tab="users" aria-selected="${state.settingsTab === "users"}">${icons.library}<span><strong>Users</strong><small>Accounts and roles</small></span></button>
            </nav>
            <div class="settings-content">
              <section class="settings-panel ${state.settingsTab === "general" ? "active" : ""}" data-settings-panel="general">
                <div class="panel-heading"><h3>General</h3><p>Manage the playlist, download locations, retention, and content visibility.</p></div>
                <div class="settings-card settings-group">
                  <div class="settings-section-title"><strong>M3U source</strong><small>Your playlist credential stays on the ReelFetch server.</small></div>
                  <label for="playlist-url">M3U playlist URL</label>
                  <div class="secret-field">
                    <input id="playlist-url" name="playlistUrl" type="password" value="" placeholder="${state.settings.playlistConfigured ? "Configured · enter a new URL to replace it" : "Enter your M3U playlist URL"}" autocomplete="off">
                    <button type="button" id="toggle-url">Show</button>
                  </div>
                </div>
                <section class="settings-card folder-settings">
                  <div class="settings-section-title"><strong>Download folders</strong><small>Choose separate Docker destinations for movies and series.</small></div>
                  <div class="folder-grid">
                    <label class="field-label" for="movie-download-path">Movies
                      <span class="path-input">${icons.movie}<input class="settings-input" id="movie-download-path" value="${escapeHtml(state.settings.movieDownloadPath)}" placeholder="/downloads/Movies"></span>
                    </label>
                    <label class="field-label" for="series-download-path">Series
                      <span class="path-input">${icons.series}<input class="settings-input" id="series-download-path" value="${escapeHtml(state.settings.seriesDownloadPath)}" placeholder="/downloads/Series"></span>
                    </label>
                  </div>
                </section>
                <section class="settings-card">
                  <div class="settings-section-title"><strong>Queue and content</strong><small>Control cleanup, disk space, and what appears in the library.</small></div>
                  <div class="folder-grid">
                    <label class="field-label" for="queue-retention-hours">Finished queue retention
                      <span class="retention-input"><input class="settings-input" id="queue-retention-hours" type="number" min="1" max="720" value="${escapeHtml(state.settings.queueRetentionHours)}"><small>hours</small></span>
                    </label>
                    <label class="field-label" for="monitor-interval-minutes">Background monitoring
                      <span class="retention-input"><input class="settings-input" id="monitor-interval-minutes" type="number" min="5" max="1440" value="${escapeHtml(state.settings.monitorIntervalMinutes)}"><small>minutes</small></span>
                    </label>
                    <label class="field-label" for="min-free-gb">Keep disk space free
                      <span class="retention-input"><input class="settings-input" id="min-free-gb" type="number" min="0" max="100000" step="any" value="${escapeHtml(state.settings.minFreeGb)}"><small>GB, 0 to turn off</small></span>
                    </label>
                  </div>
                  <label class="settings-toggle compact">
                    <span><strong>Adult content</strong><small>Include adult groups and titles in browsing and search.</small></span>
                    <input id="adult-content" type="checkbox" ${state.settings.adultContentEnabled ? "checked" : ""}>
                    <i></i>
                  </label>
                  <div class="privacy-note"><span>${icons.check}</span><p>Disabled by default and enforced by the server, including direct queue requests.</p></div>
                </section>
              </section>

              <section class="settings-panel ${state.settingsTab === "groups" ? "active" : ""}" data-settings-panel="groups">
                <div class="panel-heading"><h3>Groups</h3><p>Turn off playlist groups you never use. Their titles no longer show up in browsing, search, and New, for every user. Monitored titles keep working.</p></div>
                <div id="group-settings">${renderGroupSettings()}</div>
              </section>

              <section class="settings-panel ${state.settingsTab === "integrations" ? "active" : ""}" data-settings-panel="integrations">
                <div class="panel-heading"><h3>Integrations</h3><p>Connect Servarr applications. Wanted sync stays opt-in for each monitored title.</p></div>
                <section class="settings-card servarr-settings">
                  <div class="servarr-grid">
                    <div class="servarr-box">
                      <div class="integration-title">${icons.series}<span><strong>Sonarr</strong><small>${state.settings.sonarrApiKeyConfigured ? "API key configured" : "Not configured"}</small></span></div>
                      <label class="field-label" for="sonarr-url">URL<input class="settings-input" id="sonarr-url" type="url" value="${escapeHtml(state.settings.sonarrUrl)}" placeholder="http://sonarr:8989"></label>
                      <label class="field-label" for="sonarr-api-key">API key<input class="settings-input" id="sonarr-api-key" type="password" autocomplete="off" placeholder="${state.settings.sonarrApiKeyConfigured ? "Configured · enter a new key to replace it" : "Sonarr API key"}"></label>
                      <label class="settings-toggle compact"><span><strong>Import automatically</strong><small>Sonarr moves each file into its library and names it.</small></span><input id="sonarr-import" type="checkbox" ${state.settings.sonarrImport ? "checked" : ""}><i></i></label>
                      <label class="field-label" for="sonarr-path">Series folder as Sonarr sees it<input class="settings-input" id="sonarr-path" value="${escapeHtml(state.settings.sonarrPath)}" placeholder="Same as in ReelFetch: ${escapeHtml(state.settings.seriesDownloadPath)}"></label>
                      <button type="button" class="secondary-button" data-test-servarr="sonarr">Test connection</button>
                      <p class="servarr-result" id="sonarr-result" role="status"></p>
                    </div>
                    <div class="servarr-box">
                      <div class="integration-title">${icons.movie}<span><strong>Radarr</strong><small>${state.settings.radarrApiKeyConfigured ? "API key configured" : "Not configured"}</small></span></div>
                      <label class="field-label" for="radarr-url">URL<input class="settings-input" id="radarr-url" type="url" value="${escapeHtml(state.settings.radarrUrl)}" placeholder="http://radarr:7878"></label>
                      <label class="field-label" for="radarr-api-key">API key<input class="settings-input" id="radarr-api-key" type="password" autocomplete="off" placeholder="${state.settings.radarrApiKeyConfigured ? "Configured · enter a new key to replace it" : "Radarr API key"}"></label>
                      <label class="settings-toggle compact"><span><strong>Import automatically</strong><small>Radarr moves each file into its library and names it.</small></span><input id="radarr-import" type="checkbox" ${state.settings.radarrImport ? "checked" : ""}><i></i></label>
                      <label class="field-label" for="radarr-path">Movies folder as Radarr sees it<input class="settings-input" id="radarr-path" value="${escapeHtml(state.settings.radarrPath)}" placeholder="Same as in ReelFetch: ${escapeHtml(state.settings.movieDownloadPath)}"></label>
                      <button type="button" class="secondary-button" data-test-servarr="radarr">Test connection</button>
                      <p class="servarr-result" id="radarr-result" role="status"></p>
                    </div>
                  </div>
                  <div class="privacy-note"><span>${icons.check}</span><p>An import moves the file out of the download folder. Finished downloads can also be imported by hand on the Queue page. ReelFetch never adds or deletes titles in Sonarr or Radarr.</p></div>
                </section>
              </section>

              ${renderNotificationSettings()}

              <section class="settings-panel ${state.settingsTab === "authentication" ? "active" : ""}" data-settings-panel="authentication">
                <div class="panel-heading"><h3>Authentication</h3><p>Choose how users sign in and configure the emergency local administrator.</p></div>
                <section class="settings-card auth-settings">
                  <label class="field-label" for="auth-mode">Authentication mode</label>
                  <select id="auth-mode">
                    <option value="none" ${state.settings.authMode === "none" ? "selected" : ""}>No authentication</option>
                    <option value="basic" ${state.settings.authMode === "basic" ? "selected" : ""}>Basic authentication</option>
                    <option value="forms" ${state.settings.authMode === "forms" ? "selected" : ""}>Forms authentication</option>
                    <option value="oidc" ${state.settings.authMode === "oidc" ? "selected" : ""}>OpenID Connect (Pocket ID)</option>
                  </select>
                  <div class="auth-fields ${state.settings.authMode !== "none" ? "" : "is-hidden"}" data-auth-fields="password">
                    <label class="field-label" for="basic-username">${state.settings.authMode === "oidc" ? "Emergency local administrator" : "Username"}</label>
                    <input class="settings-input" id="basic-username" autocomplete="username" value="${escapeHtml(state.settings.basicUsername)}">
                    <label class="field-label" for="basic-password">Password</label>
                    <input class="settings-input" id="basic-password" type="password" autocomplete="new-password" placeholder="${state.settings.basicPasswordConfigured ? "Configured · enter a new password to replace it" : "Choose a password"}">
                    <small>${authPasswordHelp()}</small>
                  </div>
                  <div class="auth-fields ${state.settings.authMode === "oidc" ? "" : "is-hidden"}" data-auth-fields="oidc">
                    <label class="field-label" for="oidc-issuer">Issuer URL</label>
                    <input class="settings-input" id="oidc-issuer" type="url" value="${escapeHtml(state.settings.oidcIssuer)}" placeholder="https://id.example.com">
                    <label class="field-label" for="oidc-client-id">Client ID</label>
                    <input class="settings-input" id="oidc-client-id" value="${escapeHtml(state.settings.oidcClientId)}" autocomplete="off">
                    <label class="field-label" for="oidc-client-secret">Client secret</label>
                    <input class="settings-input" id="oidc-client-secret" type="password" autocomplete="off" placeholder="${state.settings.oidcClientSecretConfigured ? "Configured · enter a new secret to replace it" : "Client secret"}">
                    <label class="field-label" for="oidc-base-url">Public ReelFetch URL</label>
                    <input class="settings-input" id="oidc-base-url" type="url" value="${escapeHtml(state.settings.oidcBaseUrl)}" placeholder="https://reelfetch.example.com">
                    <div class="callback-note"><span>Callback URL</span><code>${escapeHtml((state.settings.oidcBaseUrl || "https://reelfetch.example.com").replace(/\/+$/, ""))}/auth/callback</code></div>
                    <label class="settings-toggle compact">
                      <span><strong>Force OIDC sign-in</strong><small>Redirect unauthenticated users directly to the provider.</small></span>
                      <input id="oidc-force-login" type="checkbox" ${state.settings.oidcForceLogin ? "checked" : ""}>
                      <i></i>
                    </label>
                    <div class="mapping-grid">
                      <label class="field-label" for="oidc-groups-claim">Groups claim<input class="settings-input" id="oidc-groups-claim" value="${escapeHtml(state.settings.oidcGroupsClaim)}"></label>
                      <label class="field-label" for="oidc-admin-group">Admin group<input class="settings-input" id="oidc-admin-group" value="${escapeHtml(state.settings.oidcAdminGroup)}"></label>
                      <label class="field-label" for="oidc-user-group">User group<input class="settings-input" id="oidc-user-group" value="${escapeHtml(state.settings.oidcUserGroup)}"></label>
                      <label class="field-label" for="oidc-unmatched-role">Unmatched users<select id="oidc-unmatched-role"><option value="deny" ${state.settings.oidcUnmatchedRole === "deny" ? "selected" : ""}>Deny access</option><option value="user" ${state.settings.oidcUnmatchedRole === "user" ? "selected" : ""}>Assign user role</option></select></label>
                    </div>
                    <div class="callback-note"><span>Backup login</span><code>${escapeHtml((state.settings.oidcBaseUrl || "https://reelfetch.example.com").replace(/\/+$/, ""))}/auth/local</code></div>
                    <small>Register the callback URL in Pocket ID. OIDC accounts are provisioned and assigned roles from group membership.</small>
                  </div>
                </section>
              </section>

              <section class="settings-panel ${state.settingsTab === "users" ? "active" : ""}" data-settings-panel="users">
                <div class="panel-heading"><h3>Users and roles</h3><p>Manage local accounts and review automatically provisioned OIDC users.</p></div>
                <section class="settings-card user-settings">
                  <div class="new-user-row">
                    <input class="settings-input" id="new-user-name" placeholder="Username">
                    <input class="settings-input" id="new-user-password" type="password" placeholder="Password">
                    <select id="new-user-role"><option value="user">User</option><option value="admin">Admin</option></select>
                    <button type="button" class="secondary-button" id="create-user">Add user</button>
                  </div>
                  <div class="users-table">
                    ${state.users.map((user) => `
                      <div class="user-row" data-user-row="${user.id}">
                        <div><strong>${escapeHtml(user.displayName)}</strong><small>${escapeHtml(user.username)} · ${escapeHtml(user.source)}</small></div>
                        <select data-user-role="${user.id}" ${user.source === "oidc" ? 'disabled title="Role managed by OIDC groups"' : ""}><option value="user" ${user.role === "user" ? "selected" : ""}>User</option><option value="admin" ${user.role === "admin" ? "selected" : ""}>Admin</option></select>
                        <label class="mini-toggle"><input type="checkbox" data-user-enabled="${user.id}" ${user.enabled ? "checked" : ""}><span></span></label>
                      </div>`).join("") || '<div class="users-empty">No persisted users yet.</div>'}
                  </div>
                </section>
              </section>
              </div>
            </div>
          <footer>
            <button type="button" class="secondary-button" id="cancel-settings">Cancel</button>
            <button type="submit" class="primary-button save-settings" ${state.savingSettings ? "disabled" : ""}>${state.savingSettings ? "Saving…" : "Save settings"}</button>
          </footer>
        </form>
        <div class="settings-unsaved-backdrop is-hidden" id="settings-unsaved-prompt">
          <section class="settings-unsaved-dialog" role="alertdialog" aria-modal="true" aria-labelledby="settings-unsaved-title">
            <span class="unsaved-icon">${icons.activity}</span>
            <div>
              <h3 id="settings-unsaved-title">Unsaved changes</h3>
              <p>Save your changes before opening <strong id="settings-pending-label">another section</strong>?</p>
            </div>
            <div class="settings-unsaved-actions">
              <button type="button" class="secondary-button" id="keep-editing-settings">Keep editing</button>
              <button type="button" class="secondary-button danger-text" id="discard-settings-tab">Discard &amp; switch</button>
              <button type="button" class="primary-button" id="save-settings-tab">Save &amp; switch</button>
            </div>
          </section>
        </div>
      </section>
    </div>`;
}

function renderInspector(item) {
  const monitoredItem = monitoredFor(item.id);
  const metadata = monitoredItem?.metadata || null;
  const displayItem = metadata ? { ...item, title: metadata.title || item.title, year: metadata.year || item.year, logo: metadata.poster || item.logo } : item;
  const seasons = item.seasons || [];
  const hasEpisodes = item.type !== "series" || Array.isArray(item.items);
  const selectedIds = state.selectedEpisodes.get(item.id) || new Set();
  const selectedCount = item.type === "series" ? selectedIds.size : 1;
  return `
    <section class="detail">
      <div class="detail-summary">
          <div class="detail-visual">${mediaPoster(displayItem, true)}</div>
          <div class="detail-heading">
          <div class="detail-title">
            <span class="eyeline">${item.type === "movie" ? "Movie" : "Series"}</span>
            <h2>${escapeHtml(displayItem.title)}</h2>
            <div class="metadata">
              <span>${displayItem.year || "Unknown year"}</span><i></i><span>${escapeHtml(item.group)}</span>
              ${item.type === "series" ? `<i></i><span>${item.episodeCount} episode${item.episodeCount === 1 ? "" : "s"}</span>${item.downloadedCount ? `<i></i><span>${item.downloadedCount} downloaded</span>` : ""}` : ""}
            </div>
          </div>
          ${monitoredItem ? `<span class="metadata-state ${escapeHtml(monitoredItem.metadataState)}">${escapeHtml(monitoredItem.metadataState.replace("-", " "))}</span>` : ""}
        </div>
      </div>
      <p class="synopsis">${metadata?.overview ? escapeHtml(metadata.overview) : item.type === "series"
        ? `Select complete seasons or open a season to choose individual episodes.`
        : `Download this title directly from your private media source into the configured movie folder.`}</p>
      ${canManageMonitoring() ? `<button class="monitor-button ${monitoredItem ? "is-monitored" : ""}" id="toggle-monitor" ${state.monitoringId === item.id ? "disabled" : ""}>${icons.activity}<span>${state.monitoringId === item.id ? "Matching metadata…" : monitoredItem ? "Stop monitoring" : "Monitor this title"}</span></button>` : ""}
      ${monitoredItem && canManageMonitoring() ? `
        <div class="match-actions">
          <button data-open-match="${monitoredItem.id}">${icons.search}<span>${metadata ? "Change metadata match" : "Match metadata"}</span></button>
          ${metadata ? `<button class="danger-link" data-unmatch="${monitoredItem.id}">${icons.close}<span>Unmatch</span></button>` : ""}
        </div>` : ""}
      ${item.type === "series" ? `
        <div class="episode-toolbar">
          <strong>Episodes</strong>
          <button id="toggle-all-episodes" ${!hasEpisodes ? "disabled" : ""}>${hasEpisodes && item.type === "series" && selectedCount >= firstVersions(item.items).length ? "Clear all" : "Select all"}</button>
        </div>
        <div class="season-browser">
          ${!hasEpisodes ? `<div class="episode-loading">Loading episode list…</div>` : seasons.map((season) => renderSeason(item, season, selectedIds)).join("")}
        </div>` : ""}
      <div class="detail-footer">
      <label class="download-override">
        <input id="force-download" type="checkbox" ${state.forceDownload ? "checked" : ""}>
        <span class="override-check">${icons.check}</span>
        <span><strong>Override completed download</strong><small>Download again and replace the destination file after completion.</small></span>
      </label>
      <button class="primary-button ${state.forceDownload ? "is-override" : ""}" id="add-queue" data-status="${item.type === "movie" ? movieStatus(item) : ""}" ${canAddToQueue(item, selectedCount) ? "" : "disabled"}>${icons.download}<span>${addButtonLabel(item, selectedCount)}</span></button>
      </div>
    </section>`;
}

function renderMonitoredWorkspace() {
  return `
    <section class="monitored-workspace">
      <header class="monitored-header">
        <div><h2>Wanted and monitored</h2><p>SkyHook enriches matches when available. Cached and M3U-only titles remain active.</p></div>
        ${canManageMonitoring() ? '<button class="secondary-button" id="refresh-monitored">Refresh metadata</button>' : ""}
      </header>
      <div class="monitored-list">
        ${state.monitored.length ? state.monitored.map((item) => {
          const metadata = item.metadata || {};
          const availability = item.availability || {};
          const title = metadata.title || item.sourceTitle;
          const image = metadata.poster || "";
          return `
            <article class="monitored-row" data-monitored-id="${item.id}">
              <div class="monitored-poster">${image ? `<img src="${escapeHtml(image)}" alt="">` : icons.movie}</div>
              <div class="monitored-copy">
                <div><strong>${escapeHtml(title)}</strong><span class="metadata-state ${escapeHtml(item.metadataState)}">${escapeHtml(item.metadataState.replace("-", " "))}</span></div>
                <small>${item.type === "series"
                  ? `${availability.availableCount || 0} of ${availability.expectedCount || 0} available · ${availability.downloadedCount || 0} downloaded`
                  : availability.downloadedCount ? "Downloaded and recorded in history" : item.sourceAvailable ? "Available in M3U source" : "Not currently available"}</small>
                <div class="availability-bar"><span style="width:${availability.expectedCount ? Math.min(100, availability.availableCount / availability.expectedCount * 100) : 0}%"></span></div>
                ${item.lastError ? `<em>${escapeHtml(item.lastError)}</em>` : ""}
              </div>
              <div class="download-policy">
                <label class="auto-download-toggle"><input type="checkbox" data-auto-download="${item.id}" ${item.autoDownload ? "checked" : ""} ${canManageMonitoring() ? "" : "disabled"}><span></span><small>All available</small></label>
                <label class="auto-download-toggle ${item.servarrAvailable && item.metadata ? "" : "is-disabled"}" title="${!item.metadata ? "Pin a metadata match first" : !item.servarrAvailable ? `Configure ${item.type === "series" ? "Sonarr" : "Radarr"} in Settings` : ""}"><input type="checkbox" data-servarr-sync="${item.id}" ${item.servarrSync ? "checked" : ""} ${canManageMonitoring() && item.servarrAvailable && item.metadata ? "" : "disabled"}><span></span><small>${item.type === "series" ? "Sonarr wanted" : "Radarr wanted"}</small></label>
                ${item.servarrSync ? `<em class="servarr-state ${item.servarrStatus === "error" ? "error" : ""}">${escapeHtml(item.servarrLastError || item.servarrStatus || "Waiting for check")}</em>` : ""}
              </div>
              <div class="monitored-actions">${canManageMonitoring() ? `
                <button data-open-match="${item.id}" title="${item.metadata ? "Change metadata match" : "Match metadata"}">${icons.search}</button>
                ${item.metadata ? `<button data-unmatch="${item.id}" title="Unmatch metadata">${icons.close}</button>` : ""}
                <button data-refresh-monitor="${item.id}" title="Refresh metadata">${icons.refresh}</button>
                <button data-remove-monitor="${item.id}" title="Stop monitoring">${icons.close}</button>` : ""}
              </div>
            </article>`;
        }).join("") : `<div class="monitored-empty">${icons.activity}<h2>Nothing monitored yet</h2><p>${canManageMonitoring() ? "Open a movie or series and choose Monitor this title." : "An administrator can add titles to monitor."}</p></div>`}
      </div>
    </section>`;
}

function renderMatchDialog() {
  const dialog = state.matchDialog;
  const monitoredItem = state.monitored.find((item) => item.id === dialog.id);
  return `
    <div class="modal-backdrop" id="match-backdrop">
      <section class="match-modal" role="dialog" aria-modal="true" aria-labelledby="match-title">
        <header>
          <div>
            <span class="eyeline">${monitoredItem?.type === "series" ? "Series" : "Movie"} metadata</span>
            <h2 id="match-title">Match ${escapeHtml(monitoredItem?.sourceTitle || "title")}</h2>
            <p>Search SkyHook and pin the correct result. Your choice remains fixed during metadata refreshes.</p>
          </div>
          <button class="modal-close" id="close-match" title="Close">${icons.close}</button>
        </header>
        <form id="match-search-form">
          <label class="match-search">${icons.search}<input id="match-query" value="${escapeHtml(dialog.query)}" placeholder="Search title" aria-label="Metadata search title"><button type="submit" ${dialog.loading ? "disabled" : ""}>${dialog.loading ? "Searching…" : "Search"}</button></label>
        </form>
        <div class="match-results">
          ${dialog.error ? `<div class="match-message error">${escapeHtml(dialog.error)}</div>` : ""}
          ${!dialog.loading && !dialog.error && !dialog.searched ? `<div class="match-message">Search for the movie or series title to see metadata candidates.</div>` : ""}
          ${!dialog.loading && dialog.searched && !dialog.items.length ? `<div class="match-message">No matches found. Try a shorter title or remove punctuation and version text.</div>` : ""}
          ${dialog.items.map((candidate) => `
            <article class="match-candidate">
              <div class="candidate-poster">${candidate.poster ? `<img src="${escapeHtml(candidate.poster)}" alt="">` : icons.movie}</div>
              <div class="candidate-copy">
                <div><strong>${escapeHtml(candidate.title)}</strong>${candidate.year ? `<span>${candidate.year}</span>` : ""}</div>
                <small>${candidate.tvdbId ? `TVDB ${candidate.tvdbId}` : candidate.tmdbId ? `TMDB ${candidate.tmdbId}` : candidate.imdbId || "SkyHook result"}</small>
                <p>${escapeHtml(candidate.overview || "No description available.")}</p>
              </div>
              <button class="secondary-button select-match" data-select-match="${escapeHtml(candidate.key)}" ${dialog.saving ? "disabled" : ""}>Select</button>
            </article>`).join("")}
        </div>
      </section>
    </div>`;
}

// The part after "S01E02", or else the number.
function episodeName(series, episode) {
  return episode.title
    .replace(/^.*?(?<![a-z0-9])S\d{1,5}[\s._-]*EP?[\s._]*\d{1,4}(?!\d)/i, "")
    .replace(series.title, "")
    .replace(/^[\s\-_.:|]+/, "") || `Episode ${episode.episode ?? ""}`.trim();
}

// Some playlists list an episode twice. Selecting a season takes the first one.
function firstVersions(items) {
  const seen = new Set();
  return items.filter((episode) => {
    const number = `${episode.season}x${episode.episode}`;
    return !seen.has(number) && seen.add(number);
  });
}

function renderSeason(item, season, selectedIds) {
  const episodes = item.items.filter((episode) => episode.season === season).sort((a, b) => a.episode - b.episode);
  const first = new Set(firstVersions(episodes));
  const selectedInSeason = episodes.filter((episode) => selectedIds.has(episode.id)).length;
  const expanded = state.expandedSeason === season;
  return `
    <section class="season-block ${expanded ? "expanded" : ""}">
      <div class="season-row">
        <label class="table-check">
          <input type="checkbox" data-season-check="${season}" ${selectedInSeason >= first.size ? "checked" : ""}>
          <span>${icons.check}</span>
        </label>
        <button class="season-expand" data-expand-season="${season}">
          <span class="season-chevron">${icons.chevron}</span>
          <strong>${season === 0 ? "Specials" : `Season ${season}`}</strong>
          <small>${selectedInSeason} of ${first.size} selected</small>
        </button>
      </div>
      ${expanded ? `
        <div class="episode-table">
          <div class="episode-head"><span></span><span>#</span><span>Episode title</span><span>Status</span></div>
          ${episodes.map((episode) => `
            <label class="episode-row">
              <input type="checkbox" data-episode-id="${episode.id}" ${selectedIds.has(episode.id) ? "checked" : ""}>
              <span class="check-ui">${icons.check}</span>
              <span class="episode-number">${String(episode.episode || 0).padStart(2, "0")}</span>
              <strong>${escapeHtml(episodeName(item, episode))}${first.has(episode) ? "" : " (other version)"}</strong>
              ${renderEpisodeStatus(item.id, episode)}
            </label>`).join("")}
        </div>` : ""}
    </section>`;
}

function isActiveJob(job) {
  return ["queued", "downloading", "paused"].includes(job.status);
}

function queueProgress(job) {
  if (job.totalBytes) return Math.min(100, job.downloadedBytes / job.totalBytes * 100);
  if (job.status === "completed") return 100;
  return job.status === "downloading" ? 7 : 0;
}

function queueStats(job) {
  const size = `${formatBytes(job.downloadedBytes)}${job.totalBytes ? ` of ${formatBytes(job.totalBytes)}` : ""}`;
  if (job.status === "completed") return `<span>${formatBytes(job.totalBytes || job.downloadedBytes)}</span>`;
  if (job.status !== "downloading") return job.downloadedBytes ? `<span>${size}</span>` : "";
  const remaining = job.speed && job.totalBytes ? (job.totalBytes - job.downloadedBytes) / job.speed : null;
  return `<span>${size}</span><span>${job.speed ? `${formatBytes(job.speed)}/s` : "Starting…"}${remaining === null ? "" : ` · ${formatDuration(remaining)} left`}</span>`;
}

function queueButton(action, title, icon, attributes) {
  return `<button data-queue-action="${action}" ${attributes} title="${title}" aria-label="${title}">${icons[icon]}</button>`;
}

function episodeLabel(job) {
  return job.type === "series" && Number.isInteger(job.season)
    ? `S${String(job.season).padStart(2, "0")}E${String(job.episode || 0).padStart(2, "0")}`
    : "";
}

function renderQueueItem(job, { nested = false } = {}) {
  const id = `data-id="${job.id}"`;
  const waiting = ["queued", "paused"].includes(job.status);
  const buttons = [
    waiting && queueButton("top", "Move to top", "top", id),
    ["queued", "downloading"].includes(job.status) && queueButton("pause", "Pause", "pause", id),
    job.status === "paused" && queueButton("resume", "Resume", "play", id),
    job.canImport && canManageMonitoring() && queueButton("import", job.type === "series" ? "Import into Sonarr" : "Import into Radarr", "import", id),
    ["failed", "cancelled"].includes(job.status) && queueButton("retry", "Retry", "refresh", id),
    isActiveJob(job) && queueButton("cancel", "Cancel", "close", id)
  ].filter(Boolean).join("");
  const showProgress = job.status === "downloading" || (waiting && job.downloadedBytes > 0);
  const episode = episodeLabel(job);
  return `
          <article class="queue-item" data-job="${job.id}">
            <div class="queue-row">
              <div class="queue-title"><strong>${nested && episode ? episode : escapeHtml(job.parentTitle)}</strong>${!nested && episode ? `<span>${episode}</span>` : ""}</div>
              <span class="queue-actions">${["queued", "downloading"].includes(job.status) ? "" : `<span class="job-state ${job.status}">${job.status}</span>`}${buttons}</span>
            </div>
            ${showProgress ? `<div class="progress ${job.status === "paused" ? "is-paused" : ""}"><span style="width:${queueProgress(job)}%"></span></div>` : ""}
            <div class="queue-stats">${queueStats(job)}</div>
            ${job.status === "completed" && job.importStatus ? `<p class="queue-import is-${job.importStatus}">${escapeHtml(importText(job))}</p>` : ""}
            ${job.status === "queued" && job.retryNote ? `<p class="queue-import is-waiting">${escapeHtml(job.retryNote)}</p>` : ""}
            ${job.status === "failed" && job.error ? `<p class="queue-error">${escapeHtml(job.error)}</p>` : ""}
          </article>`;
}

// Waiting episodes of one series share a row that opens to show them all.
function renderWaitingGroup([mediaId, jobs]) {
  if (jobs.length === 1) return renderQueueItem(jobs[0]);
  const media = `data-media-id="${escapeHtml(mediaId)}"`;
  const paused = jobs.filter((job) => job.status === "paused").length;
  const expanded = state.queueExpanded.has(mediaId);
  return `
          <article class="queue-group ${expanded ? "expanded" : ""}">
            <div class="queue-row">
              <button class="queue-expand" data-expand-queue="${escapeHtml(mediaId)}" aria-expanded="${expanded}">
                <span class="season-chevron">${icons.chevron}</span>
                <span class="queue-title"><strong>${escapeHtml(jobs[0].parentTitle)}</strong><span>${jobs.length} episodes · next ${episodeLabel(jobs[0]) || "episode"}</span></span>
              </button>
              <span class="queue-actions">
                ${paused ? `<span class="job-state paused">${paused === jobs.length ? "Paused" : `${paused} paused`}</span>` : ""}
                ${queueButton("top", "Move series to top", "top", media)}
                ${paused === jobs.length ? queueButton("resume", "Resume series", "play", media) : queueButton("pause", "Pause series", "pause", media)}
                ${queueButton("cancel", "Cancel series", "close", media)}
              </span>
            </div>
            ${expanded ? `<div class="queue-episodes">${jobs.map((job) => renderQueueItem(job, { nested: true })).join("")}</div>` : ""}
          </article>`;
}

function renderHolds() {
  return state.holds.map((hold) => `
        <div class="queue-hold" role="status">
          <strong>${hold.type === "series" ? "Series" : "Movies"} are waiting for free disk space</strong>
          <p>${hold.freeBytes === null ? "" : `${formatBytes(hold.freeBytes)} is free in ${escapeHtml(hold.folder)}. `}${hold.neededBytes ? `${escapeHtml(hold.title)} needs ${formatBytes(hold.neededBytes)}, and ` : ""}ReelFetch keeps ${formatBytes(hold.keepFreeBytes)} free. Downloads continue by themselves when there is room.</p>
        </div>`).join("");
}

// Finished episodes of one series share a row, with a count for each outcome.
function renderFinishedGroup([mediaId, jobs]) {
  if (jobs.length === 1) return renderQueueItem(jobs[0]);
  const key = `finished-${mediaId}`;
  const expanded = state.queueExpanded.has(key);
  const count = (matches) => jobs.filter(matches).length;
  const outcomes = [
    [count((job) => ["imported", "present"].includes(job.importStatus)), "imported"],
    [count((job) => ["pending", "waiting"].includes(job.importStatus)), "to import"],
    [count((job) => ["rejected", "skipped", "failed"].includes(job.importStatus)), "not imported"],
    [count((job) => job.status === "cancelled"), "cancelled"]
  ].filter(([amount]) => amount).map(([amount, label]) => `${amount} ${label}`).join(" · ");
  const importable = canManageMonitoring() && jobs.some((job) => job.canImport);
  return `
          <article class="queue-group ${expanded ? "expanded" : ""}">
            <div class="queue-row">
              <button class="queue-expand" data-expand-queue="${escapeHtml(key)}" aria-expanded="${expanded}">
                <span class="season-chevron">${icons.chevron}</span>
                <span class="queue-title"><strong>${escapeHtml(jobs[0].parentTitle)}</strong><span>${jobs.length} episodes${outcomes ? ` · ${outcomes}` : ""}</span></span>
              </button>
              <span class="queue-actions">${importable ? queueButton("import", "Import series into Sonarr", "import", `data-media-id="${escapeHtml(mediaId)}"`) : ""}</span>
            </div>
            ${expanded ? `<div class="queue-episodes">${jobs.map((job) => renderQueueItem(job, { nested: true })).join("")}</div>` : ""}
          </article>`;
}

function groupJobs(jobs) {
  const groups = new Map();
  for (const job of jobs) {
    const key = job.type === "series" ? job.mediaId : job.id;
    groups.set(key, [...(groups.get(key) || []), job]);
  }
  return [...groups];
}

function renderQueueSection(title, count, content, actions = "") {
  return `
        <section class="queue-section">
          <header><h2>${title}</h2><span>${formatNumber(count)}</span><div>${actions}</div></header>
          <div class="queue-list">${content}</div>
        </section>`;
}

function renderQueue() {
  const withStatus = (...statuses) => state.queue.filter((job) => statuses.includes(job.status));
  const running = withStatus("downloading");
  const waiting = withStatus("queued", "paused");
  const failed = withStatus("failed").reverse();
  const finished = withStatus("completed", "cancelled")
    .sort((left, right) => new Date(right.completedAt || right.finishedAt || 0) - new Date(left.completedAt || left.finishedAt || 0));
  const finishedGroups = groupJobs(finished);
  const visibleFinished = state.showAllFinished ? finishedGroups : finishedGroups.slice(0, 10);
  const pausable = state.queue.some((job) => ["queued", "downloading"].includes(job.status));
  const waitingActions = [
    pausable && '<button data-queue-action="pause" data-all>Pause all</button>',
    waiting.some((job) => job.status === "paused") && '<button data-queue-action="resume" data-all>Resume all</button>',
    waiting.length > 0 && '<button data-queue-action="cancel" data-all data-waiting>Cancel waiting</button>'
  ].filter(Boolean).join("");
  return `
    <section class="queue-page" id="queue-page">
      ${renderHolds()}
      ${state.queue.length ? `
        ${renderQueueSection("Downloading", running.length, running.map((job) => renderQueueItem(job)).join("") || `<p class="queue-none">${waiting.some((job) => job.status === "queued" && !state.holds.some((hold) => hold.type === job.type)) ? "The next download starts in a few seconds." : "Nothing is downloading right now."}</p>`, waitingActions)}
        ${failed.length ? renderQueueSection("Failed", failed.length, failed.map((job) => renderQueueItem(job)).join(""), '<button data-queue-action="retry" data-failed>Retry all</button><button data-clear="failed">Clear failed</button>') : ""}
        ${waiting.length ? renderQueueSection("Up next", waiting.length, groupJobs(waiting).map(renderWaitingGroup).join("")) : ""}
        ${finished.length ? renderQueueSection("Finished", finished.length, `${visibleFinished.map(renderFinishedGroup).join("")}${finishedGroups.length > 10 ? `<button class="queue-show-all" id="toggle-finished">${state.showAllFinished ? "Show fewer" : `Show all ${finishedGroups.length}`}</button>` : ""}`, `${canManageMonitoring() && finished.some((job) => job.canImport) ? '<button data-queue-action="import" data-all>Import all</button>' : ""}<button data-clear="completed,cancelled">Clear finished</button>`) : ""}`
      : `<div class="empty-state">${icons.queue}<h2>Your queue is empty</h2><p>Open a movie or series and choose Add to queue.</p><button class="secondary-button" data-view="library">Browse the library</button></div>`}
    </section>`;
}

// Live updates patch only their own part of the page. A full render() would
// reset scrolling, open menus, and text being typed.
function updateQueue() {
  updateQueueSummary();
  const page = document.querySelector("#queue-page");
  if (!page) return;
  const { queueAction, id, mediaId } = page.contains(document.activeElement) ? document.activeElement.dataset : {};
  page.outerHTML = renderQueue();
  bindQueueEvents();
  if (!queueAction) return;
  const target = id ? `[data-id="${CSS.escape(id)}"]` : mediaId ? `[data-media-id="${CSS.escape(mediaId)}"]` : "[data-all]";
  document.querySelector(`#queue-page [data-queue-action="${queueAction}"]${target}`)?.focus({ preventScroll: true });
}

function updateQueueSummary() {
  const count = (status) => state.queue.filter((job) => job.status === status).length;
  const importing = state.queue.filter((job) => job.importStatus === "pending").length;
  const running = count("downloading");
  const speed = queueSpeed();
  const rate = speed ? `${formatBytes(speed)}/s` : "";
  setText("#queue-count", queueCount() || "");
  setText("#queue-summary", [
    running && `${running} downloading`,
    rate,
    count("queued") && `${formatNumber(count("queued"))} waiting`,
    count("paused") && `${formatNumber(count("paused"))} paused`,
    count("failed") && `${formatNumber(count("failed"))} failed`,
    importing && `${formatNumber(importing)} to import`
  ].filter(Boolean).join(" · ") || "Nothing is waiting");
  const status = document.querySelector("#download-status");
  if (!status) return;
  status.hidden = !running;
  status.innerHTML = running ? `${icons.download}<span><strong>${running} downloading</strong><small>${rate || "Starting…"}</small></span>` : "";
}

function updateQueueProgress(progress) {
  const job = state.queue.find((candidate) => candidate.id === progress.id);
  if (!job) return;
  Object.assign(job, progress);
  updateQueueSummary();
  const row = document.querySelector(`[data-job="${job.id}"]`);
  if (!row) return;
  const bar = row.querySelector(".progress span");
  if (bar) bar.style.width = `${queueProgress(job)}%`;
  row.querySelector(".queue-stats").innerHTML = queueStats(job);
}

function updateSourceStatus() {
  const footer = document.querySelector("#sidebar-foot");
  if (footer) footer.innerHTML = renderSidebarFoot();
  updateQueueSummary();
  const notice = document.querySelector("#source-notice");
  if (notice) notice.innerHTML = renderSourceNotice();
  bindNoticeEvents();
}

function bindNoticeEvents() {
  document.querySelector("#notice-refresh")?.addEventListener("click", refreshLibrary);
}

function bindQueueEvents() {
  document.querySelectorAll("[data-queue-action]").forEach((button) => button.addEventListener("click", () => runQueueAction(button)));
  document.querySelectorAll("[data-expand-queue]").forEach((button) => button.addEventListener("click", () => {
    const key = button.dataset.expandQueue;
    if (!state.queueExpanded.delete(key)) state.queueExpanded.add(key);
    updateQueue();
  }));
  document.querySelector("#toggle-finished")?.addEventListener("click", () => {
    state.showAllFinished = !state.showAllFinished;
    updateQueue();
  });
  document.querySelectorAll("[data-clear]").forEach((button) => button.addEventListener("click", async () => {
    const response = await fetch(`/api/queue/finished?status=${button.dataset.clear}`, { method: "DELETE" });
    if (!response.ok) toast("Could not clear the list", { error: true });
  }));
}

function bindEvents() {
  document.querySelector("#search")?.addEventListener("input", (event) => {
    state.search = event.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadLibrary({ quiet: true }), 250);
  });
  document.querySelector("#genre")?.addEventListener("change", (event) => { state.genre = event.target.value; loadLibrary({ quiet: true }); });
  document.querySelector("#sort")?.addEventListener("change", (event) => { state.sort = event.target.value; loadLibrary({ quiet: true }); });
  document.querySelector("#hide-downloaded")?.addEventListener("change", (event) => { state.hideDownloaded = event.target.checked; loadLibrary({ quiet: true }); });
  document.querySelector("#refresh")?.addEventListener("click", refreshLibrary);
  bindNoticeEvents();
  document.querySelector("#open-settings")?.addEventListener("click", () => {
    settingsDirty = false;
    pendingSettingsTab = null;
    state.settingsOpen = true;
    state.settingsTab = "general";
    state.groupList = null;
    render();
    loadGroups();
  });
  document.querySelector("#group-settings")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-all-groups]");
    if (!button) return;
    button.closest(".group-card").querySelectorAll("[data-group]").forEach((input) => { input.checked = button.dataset.allGroups === "on"; });
    settingsDirty = true;
  });
  document.querySelector("#close-settings")?.addEventListener("click", closeSettings);
  document.querySelector("#cancel-settings")?.addEventListener("click", closeSettings);
  document.querySelector("#settings-backdrop")?.addEventListener("click", (event) => { if (event.target.id === "settings-backdrop") closeSettings(); });
  document.querySelector("#toggle-url")?.addEventListener("click", (event) => {
    const input = document.querySelector("#playlist-url");
    input.type = input.type === "password" ? "text" : "password";
    event.currentTarget.textContent = input.type === "password" ? "Show" : "Hide";
  });
  document.querySelector("#settings-form")?.addEventListener("submit", saveSettings);
  document.querySelector("#settings-form")?.addEventListener("input", (event) => {
    if (!event.target.closest(".user-settings")) settingsDirty = true;
  });
  document.querySelector("#settings-form")?.addEventListener("change", (event) => {
    if (!event.target.closest(".user-settings")) settingsDirty = true;
  });
  document.querySelectorAll("[data-settings-tab]").forEach((button) => button.addEventListener("click", () => requestSettingsTab(button.dataset.settingsTab)));
  document.querySelector("#keep-editing-settings")?.addEventListener("click", () => {
    pendingSettingsTab = null;
    hideSettingsUnsavedPrompt();
  });
  document.querySelector("#discard-settings-tab")?.addEventListener("click", () => {
    const targetTab = pendingSettingsTab;
    settingsDirty = false;
    pendingSettingsTab = null;
    state.settingsTab = targetTab || state.settingsTab;
    render();
  });
  document.querySelector("#save-settings-tab")?.addEventListener("click", () => {
    saveSettings(null, { closeAfterSave: false, targetTab: pendingSettingsTab });
  });
  document.querySelectorAll("[data-test-channel]").forEach((button) => button.addEventListener("click", () => testChannel(button)));
  document.querySelectorAll("[data-test-servarr]").forEach((button) => button.addEventListener("click", () => testServarr(button)));
  document.querySelector("#auth-mode")?.addEventListener("change", (event) => {
    document.querySelectorAll("[data-auth-fields]").forEach((section) => {
      const visible = section.dataset.authFields === "password"
        ? event.target.value !== "none"
        : section.dataset.authFields === event.target.value;
      section.classList.toggle("is-hidden", !visible);
    });
    const passwordHelp = document.querySelector('[data-auth-fields="password"] > small');
    if (passwordHelp) passwordHelp.textContent = authPasswordHelp(event.target.value);
  });
  document.querySelector("#create-user")?.addEventListener("click", createUser);
  document.querySelectorAll("[data-user-role]").forEach((select) => select.addEventListener("change", () => updateUser(select.dataset.userRole)));
  document.querySelectorAll("[data-user-enabled]").forEach((input) => input.addEventListener("change", () => updateUser(input.dataset.userEnabled)));
  if (state.activeNav === "monitor") bindMatchButtons(document);
  document.querySelector("#close-match")?.addEventListener("click", closeMatchDialog);
  document.querySelector("#match-backdrop")?.addEventListener("click", (event) => { if (event.target.id === "match-backdrop") closeMatchDialog(); });
  document.querySelector("#match-search-form")?.addEventListener("submit", searchMetadata);
  document.querySelectorAll("[data-select-match]").forEach((button) => button.addEventListener("click", () => selectMetadataMatch(button.dataset.selectMatch)));
  document.querySelector("#refresh-monitored")?.addEventListener("click", refreshAllMonitored);
  document.querySelectorAll("[data-auto-download]").forEach((input) => input.addEventListener("change", () => {
    if (input.checked && !window.confirm("Enable automatic downloading? ReelFetch will queue every available file that is not already present in the configured download folder.")) {
      input.checked = false;
      return;
    }
    updateMonitored(input.dataset.autoDownload, { autoDownload: input.checked });
  }));
  document.querySelectorAll("[data-servarr-sync]").forEach((input) => input.addEventListener("change", () => {
    if (input.checked && !window.confirm(`Enable ${input.closest(".auto-download-toggle").textContent.trim()}? ReelFetch will queue only files marked monitored and missing by Servarr.`)) {
      input.checked = false;
      return;
    }
    updateMonitored(input.dataset.servarrSync, { servarrSync: input.checked });
  }));
  document.querySelectorAll("[data-refresh-monitor]").forEach((button) => button.addEventListener("click", () => refreshMonitored(button.dataset.refreshMonitor)));
  document.querySelectorAll("[data-remove-monitor]").forEach((button) => button.addEventListener("click", () => removeMonitored(button.dataset.removeMonitor)));
  bindQueueEvents();
}

function bindMatchButtons(root) {
  root.querySelectorAll("[data-open-match]").forEach((button) => button.addEventListener("click", () => openMatchDialog(button.dataset.openMatch)));
  root.querySelectorAll("[data-unmatch]").forEach((button) => button.addEventListener("click", () => unmatchMetadata(button.dataset.unmatch)));
}

function bindInspectorEvents() {
  bindMatchButtons(document.querySelector("#inspector"));
  document.querySelector("#close-detail")?.addEventListener("click", closeDetail);
  document.querySelectorAll("[data-expand-season]").forEach((button) => button.addEventListener("click", () => {
    const season = Number(button.dataset.expandSeason);
    state.expandedSeason = state.expandedSeason === season ? null : season;
    updateInspector();
  }));
  document.querySelectorAll("[data-season-check]").forEach((input) => input.addEventListener("change", () => {
    const media = selectedMedia();
    const selected = state.selectedEpisodes.get(media.id) || new Set();
    const episodes = media.items.filter((episode) => episode.season === Number(input.dataset.seasonCheck));
    if (input.checked) firstVersions(episodes).forEach((episode) => selected.add(episode.id));
    else episodes.forEach((episode) => selected.delete(episode.id));
    state.selectedEpisodes.set(media.id, selected);
    updateInspector();
  }));
  document.querySelectorAll("[data-episode-id]").forEach((input) => input.addEventListener("change", () => {
    const media = selectedMedia();
    const selected = state.selectedEpisodes.get(media.id) || new Set();
    if (input.checked) selected.add(input.dataset.episodeId);
    else selected.delete(input.dataset.episodeId);
    state.selectedEpisodes.set(media.id, selected);
    updateInspector();
  }));
  document.querySelector("#toggle-all-episodes")?.addEventListener("click", () => {
    const media = selectedMedia();
    const current = state.selectedEpisodes.get(media.id) || new Set();
    const episodes = firstVersions(media.items);
    state.selectedEpisodes.set(media.id, current.size >= episodes.length ? new Set() : new Set(episodes.map((episode) => episode.id)));
    updateInspector();
  });
  document.querySelector("#add-queue")?.addEventListener("click", addSelectedToQueue);
  document.querySelector("#force-download")?.addEventListener("change", (event) => {
    state.forceDownload = event.target.checked;
    updateInspector();
  });
  document.querySelector("#toggle-monitor")?.addEventListener("click", toggleSelectedMonitoring);
}

function closeDetail() {
  state.detailOpen = false;
  updateInspector();
  document.querySelector(".media-card.selected")?.focus({ preventScroll: true });
}

function selectMedia(id) {
  const item = state.library.find((candidate) => candidate.id === id);
  if (!item) return;
  state.selected = item;
  state.detailOpen = true;
  state.forceDownload = false;
  state.expandedSeason = state.details.has(id) ? firstOpenSeason(state.details.get(id)) : null;
  document.querySelectorAll(".media-card.selected").forEach((card) => card.classList.remove("selected"));
  document.querySelector(`[data-media="${CSS.escape(id)}"]`)?.classList.add("selected");
  updateInspector({ keepScroll: false });
  loadMediaDetails(id);
}

// Each view has its own address, so reload, bookmarks, and Back work.
function applyRoute() {
  const route = window.location.hash.replace(/^#\/?/, "");
  const view = ROUTES[route] || "library";
  const type = ROUTE_TYPES[route] || LIBRARY_VIEWS[view];
  const onlyNew = view === "new";
  const typeChanged = type && (type !== state.selectedType || onlyNew !== state.onlyNew);
  if (type && onlyNew !== state.onlyNew) {
    state.onlyNew = onlyNew;
    // This page selects the new episodes, the others everything you still need.
    state.selectedEpisodes = new Map();
    if (onlyNew) state.newSince = lastNewVisit();
  }
  state.activeNav = view;
  state.detailOpen = false;
  if (typeChanged) {
    state.selectedType = type;
    state.genre = "all";
  }
  if (type && (typeChanged || !state.library.length)) loadLibrary();
  else {
    render();
    // Other pages still need the title counts and sync status once.
    if (state.loading) loadLibrary({ quiet: true });
  }
  window.scrollTo(0, 0);
}

// Remembered per browser. Without storage, it lasts until the page closes.
let newVisit = 0;
function lastNewVisit() {
  try {
    return Number(localStorage.getItem("reelfetch-new-visit")) || newVisit;
  } catch {
    return newVisit;
  }
}

function rememberNewVisit(moment) {
  newVisit = moment;
  try {
    localStorage.setItem("reelfetch-new-visit", moment);
  } catch {}
}

function openNew() {
  state.newSince = lastNewVisit();
  state.details.clear();
  loadLibrary({ quiet: true });
}

async function loadNewCount() {
  const since = lastNewVisit();
  const response = await fetch(`/api/new-titles?since=${since}`).catch(() => null);
  if (!response?.ok) return;
  const { count } = await response.json();
  // The New page may have been opened in the meantime.
  if (since !== lastNewVisit()) return;
  state.newCount = count;
  updateCounts();
}

// Tests what is typed in the form, before it is saved.
async function testServarr(button) {
  const name = button.dataset.testServarr;
  const label = name === "sonarr" ? "Sonarr" : "Radarr";
  const result = document.querySelector(`#${name}-result`);
  const show = (text, kind) => {
    result.textContent = text;
    result.className = `servarr-result ${kind}`;
  };
  button.disabled = true;
  show("Testing…", "");
  try {
    const response = await fetch("/api/servarr/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: name === "sonarr" ? "series" : "movie",
        url: document.querySelector(`#${name}-url`).value.trim(),
        apiKey: document.querySelector(`#${name}-api-key`).value,
        path: document.querySelector(`#${name}-path`).value
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The test failed");
    if (data.shared) show(`Connected to ${label} ${data.version}. It can see ${data.folder}.`, "is-ok");
    else show(`Connected to ${label} ${data.version}, but it cannot see ReelFetch's files in ${data.folder}. Give ${label} the same host folder, and enter the path it uses above.`, "is-warning");
  } catch (error) {
    show(error.message, "is-error");
  } finally {
    button.disabled = false;
  }
}

function importText(job) {
  const service = job.type === "series" ? "Sonarr" : "Radarr";
  return {
    pending: `Handing over to ${service}…`,
    waiting: `Waiting for ${service}: ${job.importMessage}. Trying again within 15 minutes`,
    imported: `Imported by ${service}`,
    present: `${service} already has it`,
    rejected: `${service} refused it: ${job.importMessage}`,
    skipped: `Not imported: ${job.importMessage}`,
    failed: `Import failed: ${job.importMessage}`
  }[job.importStatus] || "";
}

async function runQueueAction(button) {
  const { queueAction: action, id, mediaId } = button.dataset;
  const body = { action };
  if (id) body.ids = [id];
  else if (mediaId) body.mediaId = mediaId;
  else if ("failed" in button.dataset) body.ids = state.queue.filter((job) => job.status === "failed").map((job) => job.id);
  else body.all = true;
  if ("waiting" in button.dataset) body.waitingOnly = true;
  if (action === "cancel" && !id) {
    const jobs = state.queue.filter((job) => isActiveJob(job)
      && (!mediaId || job.mediaId === mediaId)
      && !(body.waitingOnly && job.status === "downloading"));
    const automated = jobs.some((job) => job.automated);
    if (!window.confirm(`Cancel ${jobs.length} download${jobs.length === 1 ? "" : "s"}?${automated ? " Monitored titles are queued again at the next refresh. Pause them or turn off their automatic downloading to prevent that." : ""}`)) return;
  }
  const response = await fetch("/api/queue/actions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) toast((await response.json()).error || "Could not change the queue", { error: true });
}

function closeSettings() {
  if (settingsDirty && !window.confirm("Discard your unsaved settings changes?")) return;
  settingsDirty = false;
  pendingSettingsTab = null;
  state.settingsOpen = false;
  render();
}

function switchSettingsTab(tab) {
  state.settingsTab = tab;
  document.querySelectorAll("[data-settings-tab]").forEach((button) => {
    const active = button.dataset.settingsTab === tab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-settings-panel]").forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.settingsPanel === tab);
  });
}

function hideSettingsUnsavedPrompt() {
  document.querySelector("#settings-unsaved-prompt")?.classList.add("is-hidden");
}

function requestSettingsTab(tab) {
  if (tab === state.settingsTab) return;
  if (!settingsDirty) {
    switchSettingsTab(tab);
    return;
  }
  pendingSettingsTab = tab;
  const label = document.querySelector(`[data-settings-tab="${tab}"] strong`)?.textContent || "another section";
  const pendingLabel = document.querySelector("#settings-pending-label");
  if (pendingLabel) pendingLabel.textContent = label;
  document.querySelector("#settings-unsaved-prompt")?.classList.remove("is-hidden");
  document.querySelector("#keep-editing-settings")?.focus();
}

function libraryParams(offset = 0) {
  const params = new URLSearchParams({ sort: state.onlyNew ? "added" : state.sort, limit: PAGE_SIZE, offset });
  if (state.onlyNew) params.set("new", "1");
  if (state.selectedType !== "all") params.set("type", state.selectedType);
  if (state.genre !== "all") params.set("group", state.genre);
  if (state.hideDownloaded) params.set("hide", "downloaded");
  if (state.search.trim()) params.set("search", state.search.trim());
  return params;
}

function applyLibrary(data) {
  state.meta = data.meta || {};
  state.library = data.items;
  state.nextOffset = data.items.length;
  for (const key of ["total", "counts", "matches", "groups"]) state[key] = data[key];
  state.loadingMore = false;
  state.loadMoreFailed = false;
  if (state.onlyNew && state.meta.refreshedAt) {
    rememberNewVisit(new Date(state.meta.refreshedAt).getTime());
    state.newCount = 0;
  }
  const current = data.items.find((item) => item.id === state.selected?.id);
  if (!current) state.detailOpen = false;
  state.selected = current || data.items[0] || null;
}

// A quiet load keeps the current titles on screen until the new ones arrive.
async function loadLibrary({ quiet = false } = {}) {
  clearTimeout(searchTimer);
  const request = ++libraryRequest;
  if (!quiet) {
    state.loading = true;
    render();
  }
  try {
    const response = await fetch(`/api/library?${libraryParams()}`);
    const data = await response.json();
    if (request !== libraryRequest) return;
    if (!response.ok) throw new Error(data.error || "Could not load the library");
    applyLibrary(data);
  } catch (error) {
    if (request !== libraryRequest) return;
    state.meta = { ...state.meta, error: error.message };
  }
  state.loading = false;
  updateCounts();
  updateSourceStatus();
  updateLibraryView();
  if (state.selected) loadMediaDetails(state.selected.id);
}

async function loadMore() {
  if (state.loading || state.loadingMore) return;
  const request = libraryRequest;
  state.loadingMore = true;
  state.loadMoreFailed = false;
  updateResults();
  try {
    const response = await fetch(`/api/library?${libraryParams(state.nextOffset)}`);
    const data = await response.json();
    if (request !== libraryRequest) return;
    if (!response.ok) throw new Error(data.error || "Could not load more titles");
    const known = new Set(state.library.map((item) => item.id));
    const added = data.items.filter((item) => !known.has(item.id));
    state.library.push(...added);
    state.nextOffset += data.items.length;
    state.total = data.items.length ? data.total : state.nextOffset;
    document.querySelector("#media-grid")?.insertAdjacentHTML("beforeend", renderCards(added));
  } catch {
    if (request !== libraryRequest) return;
    state.loadMoreFailed = true;
  }
  state.loadingMore = false;
  updateResults();
}

async function refreshLibrary() {
  const request = ++libraryRequest;
  state.refreshing = true;
  render();
  try {
    const response = await fetch(`/api/library/refresh?${libraryParams()}`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Refresh failed");
    state.details.clear();
    if (request === libraryRequest) {
      applyLibrary(data);
      state.loading = false;
    }
    await loadMonitored();
    if (state.selected) loadMediaDetails(state.selected.id);
  } catch (error) {
    state.meta.error = error.message;
    state.loading = false;
  } finally {
    state.refreshing = false;
    render();
  }
}

async function addSelectedToQueue() {
  const media = selectedMedia();
  const episodeIds = media.type === "series" ? [...(state.selectedEpisodes.get(media.id) || new Set())] : [];
  if (state.forceDownload && !window.confirm(
    `Download the selected ${media.type === "series" ? "episode(s)" : "movie"} again? The existing destination file will be replaced only after the new download completes.`
  )) return;
  const response = await fetch("/api/queue", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mediaId: media.id, episodeIds, force: state.forceDownload })
  });
  const data = await response.json();
  if (!response.ok) {
    toast(data.error || "Could not add item to queue", { error: true });
    return;
  }
  state.forceDownload = false;
  state.selectedEpisodes.set(media.id, new Set());
  updateInspector();
  toast(`${media.type === "series" ? `${data.items.length} episode${data.items.length === 1 ? "" : "s"} of ${media.title}` : media.title} added to the queue`, { view: "queue", action: "View queue" });
}

// What is selected at first: everything not downloaded, or only the new episodes.
function neededEpisodes(series) {
  return firstVersions(series.items).filter((episode) => !fileStatus(series.id, episode) && (!state.onlyNew || episode.isNew));
}

// Opens the first season that still has something to download.
function firstOpenSeason(series) {
  const open = neededEpisodes(series).map((episode) => episode.season);
  return series.seasons.find((season) => open.includes(season)) ?? series.seasons[0] ?? null;
}

function selectNeededEpisodes(series) {
  if (!state.selectedEpisodes.has(series.id)) {
    state.selectedEpisodes.set(series.id, new Set(neededEpisodes(series).map((episode) => episode.id)));
  }
  state.expandedSeason = firstOpenSeason(series);
}

async function loadMediaDetails(mediaId) {
  if (state.details.has(mediaId)) {
    if (!state.selectedEpisodes.has(mediaId)) {
      selectNeededEpisodes(state.details.get(mediaId));
      if (state.selected?.id === mediaId) updateInspector();
    }
    return;
  }
  const summary = state.library.find((item) => item.id === mediaId);
  if (!summary || summary.type !== "series") return;
  try {
    const response = await fetch(`/api/library/${encodeURIComponent(mediaId)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load series details");
    state.details.set(mediaId, data.item);
    selectNeededEpisodes(data.item);
    state.expandedSeason = firstOpenSeason(data.item);
    if (state.selected?.id === mediaId) updateInspector();
  } catch (error) {
    toast(error.message, { error: true });
  }
}

async function loadQueue() {
  const response = await fetch("/api/queue");
  const data = await response.json();
  state.queue = data.items || [];
  state.holds = data.holds || [];
  updateQueue();
  updateDownloadStatus();
}

async function loadMonitored() {
  const response = await fetch("/api/monitored");
  if (!response.ok) return;
  const data = await response.json();
  state.monitored = data.items || [];
  render();
}

function openMatchDialog(id) {
  const item = state.monitored.find((candidate) => candidate.id === id);
  if (!item) return;
  state.matchDialog = {
    id,
    query: item.matchQuery || item.sourceTitle,
    items: [],
    loading: false,
    saving: false,
    searched: false,
    error: ""
  };
  render();
}

function closeMatchDialog() {
  state.matchDialog = null;
  render();
}

async function searchMetadata(event) {
  event?.preventDefault();
  const dialog = state.matchDialog;
  if (!dialog) return;
  dialog.query = document.querySelector("#match-query")?.value.trim() || "";
  if (!dialog.query) return;
  dialog.loading = true;
  dialog.error = "";
  render();
  try {
    const response = await fetch(`/api/monitored/${encodeURIComponent(dialog.id)}/search`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: dialog.query })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not search metadata");
    dialog.query = data.query;
    dialog.items = data.items || [];
    dialog.searched = true;
  } catch (error) {
    dialog.error = error.message;
    dialog.items = [];
  } finally {
    dialog.loading = false;
    render();
  }
}

async function selectMetadataMatch(key) {
  const dialog = state.matchDialog;
  if (!dialog || dialog.saving) return;
  dialog.saving = true;
  render();
  try {
    const response = await fetch(`/api/monitored/${encodeURIComponent(dialog.id)}/match`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: dialog.query, key })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not save metadata match");
    state.matchDialog = null;
    await loadMonitored();
  } catch (error) {
    dialog.error = error.message;
    dialog.saving = false;
    render();
  }
}

async function unmatchMetadata(id) {
  const item = state.monitored.find((candidate) => candidate.id === id);
  if (!item || !window.confirm(`Remove the metadata match for “${item.sourceTitle}”? Monitoring and auto-download settings will remain unchanged.`)) return;
  const response = await fetch(`/api/monitored/${encodeURIComponent(id)}/unmatch`, { method: "POST" });
  const data = await response.json();
  if (!response.ok) toast(data.error || "Could not unmatch metadata", { error: true });
  await loadMonitored();
}

async function toggleSelectedMonitoring() {
  const media = selectedMedia();
  if (!media) return;
  const existing = monitoredFor(media.id);
  state.monitoringId = media.id;
  render();
  try {
    const response = await fetch(existing ? `/api/monitored/${encodeURIComponent(existing.id)}` : "/api/monitored", {
      method: existing ? "DELETE" : "POST",
      headers: { "content-type": "application/json" },
      body: existing ? undefined : JSON.stringify({ mediaId: media.id })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not update monitoring");
    await loadMonitored();
  } catch (error) {
    toast(error.message, { error: true });
  } finally {
    state.monitoringId = null;
    render();
  }
}

async function updateMonitored(id, changes) {
  const response = await fetch(`/api/monitored/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(changes)
  });
  const data = await response.json();
  if (!response.ok) {
    toast(data.error || "Could not update monitored title", { error: true });
    render();
    return;
  }
  await loadMonitored();
}

async function refreshMonitored(id) {
  const response = await fetch(`/api/monitored/${encodeURIComponent(id)}/refresh`, { method: "POST" });
  const data = await response.json();
  if (!response.ok) toast(data.error || "Could not refresh metadata", { error: true });
  await loadMonitored();
}

async function refreshAllMonitored() {
  for (const item of state.monitored) await refreshMonitored(item.id);
}

async function removeMonitored(id) {
  const response = await fetch(`/api/monitored/${encodeURIComponent(id)}`, { method: "DELETE" });
  const data = await response.json();
  if (!response.ok) toast(data.error || "Could not stop monitoring", { error: true });
  await loadMonitored();
}

async function loadStorage() {
  try {
    const response = await fetch("/api/storage");
    if (!response.ok) throw new Error("Storage unavailable");
    state.storage = await response.json();
    render();
  } catch {
    state.storage = null;
  }
}

async function loadSettings() {
  const response = await fetch("/api/settings");
  if (!response.ok) return;
  const data = await response.json();
  state.settings = data;
  render();
}

async function loadAuth() {
  const response = await fetch("/api/auth/status");
  state.auth = await response.json();
  render();
}

async function loadUsers() {
  if (state.auth.user?.role !== "admin") return;
  const response = await fetch("/api/users");
  if (!response.ok) return;
  const data = await response.json();
  state.users = data.items || [];
  render();
}

async function createUser() {
  const username = document.querySelector("#new-user-name").value.trim();
  const password = document.querySelector("#new-user-password").value;
  const role = document.querySelector("#new-user-role").value;
  const response = await fetch("/api/users", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password, role })
  });
  const data = await response.json();
  if (!response.ok) {
    toast(data.error || "Could not create user", { error: true });
    render();
    return;
  }
  await loadUsers();
}

async function updateUser(userId) {
  const role = document.querySelector(`[data-user-role="${userId}"]`).value;
  const enabled = document.querySelector(`[data-user-enabled="${userId}"]`).checked;
  const response = await fetch(`/api/users/${encodeURIComponent(userId)}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role, enabled })
  });
  const data = await response.json();
  if (!response.ok) toast(data.error || "Could not update user", { error: true });
  await loadUsers();
}

async function saveSettings(event, options = {}) {
  event?.preventDefault();
  const closeAfterSave = options.closeAfterSave !== false;
  const targetTab = options.targetTab || null;
  state.savingSettings = true;
  const playlistUrl = document.querySelector("#playlist-url").value;
  const movieDownloadPath = document.querySelector("#movie-download-path").value;
  const seriesDownloadPath = document.querySelector("#series-download-path").value;
  const adultContentEnabled = document.querySelector("#adult-content").checked;
  const authMode = document.querySelector("#auth-mode").value;
  const basicUsername = document.querySelector("#basic-username")?.value || state.settings.basicUsername || "";
  const basicPassword = document.querySelector("#basic-password")?.value || "";
  const oidcIssuer = document.querySelector("#oidc-issuer")?.value || state.settings.oidcIssuer || "";
  const oidcClientId = document.querySelector("#oidc-client-id")?.value || state.settings.oidcClientId || "";
  const oidcClientSecret = document.querySelector("#oidc-client-secret")?.value || "";
  const oidcBaseUrl = document.querySelector("#oidc-base-url")?.value || state.settings.oidcBaseUrl || "";
  const oidcForceLogin = document.querySelector("#oidc-force-login")?.checked ?? state.settings.oidcForceLogin;
  const oidcGroupsClaim = document.querySelector("#oidc-groups-claim")?.value || state.settings.oidcGroupsClaim;
  const oidcAdminGroup = document.querySelector("#oidc-admin-group")?.value ?? state.settings.oidcAdminGroup;
  const oidcUserGroup = document.querySelector("#oidc-user-group")?.value ?? state.settings.oidcUserGroup;
  const oidcUnmatchedRole = document.querySelector("#oidc-unmatched-role")?.value || state.settings.oidcUnmatchedRole;
  const sonarrUrl = document.querySelector("#sonarr-url")?.value || "";
  const sonarrApiKey = document.querySelector("#sonarr-api-key")?.value || "";
  const radarrUrl = document.querySelector("#radarr-url")?.value || "";
  const radarrApiKey = document.querySelector("#radarr-api-key")?.value || "";
  const imports = Object.fromEntries(["sonarr", "radarr"].flatMap((name) => [
    [`${name}Import`, document.querySelector(`#${name}-import`)?.checked ?? state.settings[`${name}Import`]],
    [`${name}Path`, document.querySelector(`#${name}-path`)?.value ?? state.settings[`${name}Path`]]
  ]));
  const minFreeGb = document.querySelector("#min-free-gb").value;
  const hiddenGroups = readHiddenGroups();
  const notifications = readNotifications();
  const queueRetentionHours = Number(document.querySelector("#queue-retention-hours")?.value || 24);
  const monitorIntervalMinutes = Number(document.querySelector("#monitor-interval-minutes")?.value || 15);
  const saveButtons = document.querySelectorAll(".save-settings, #save-settings-tab");
  saveButtons.forEach((button) => {
    button.disabled = true;
    button.dataset.originalText = button.textContent;
    button.textContent = "Saving…";
  });
  let saved = false;
  try {
    const response = await fetch("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        playlistUrl,
        movieDownloadPath,
        seriesDownloadPath,
        adultContentEnabled,
        hiddenGroups,
        authMode,
        basicUsername,
        basicPassword,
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
        ...imports,
        minFreeGb,
        notifications,
        queueRetentionHours,
        monitorIntervalMinutes
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not save settings");
    const { sourceChanged, signInAgain, ...settings } = data;
    state.settings = settings;
    settingsDirty = false;
    pendingSettingsTab = null;
    state.settingsTab = targetTab || state.settingsTab;
    state.settingsOpen = !closeAfterSave;
    saved = true;
    if (signInAgain) {
      if (["oidc", "forms"].includes(data.authMode)) window.location.assign("/auth/login");
      else window.location.reload();
      return;
    }
    state.selected = null;
    state.details.clear();
    if (settings.hiddenGroups.includes(state.genre)) state.genre = "all";
    await loadLibrary();
    loadGroups();
    loadNewCount();
  } catch (error) {
    toast(error.message, { error: true });
  } finally {
    state.savingSettings = false;
    if (saved) {
      render();
    } else {
      saveButtons.forEach((button) => {
        button.disabled = false;
        button.textContent = button.dataset.originalText || "Save settings";
      });
    }
  }
  return saved;
}

const events = new EventSource("/api/events");
events.addEventListener("queue", (event) => {
  const previous = state.queue;
  state.queue = JSON.parse(event.data);
  recordFinishedJobs(previous);
  updateQueue();
  updateDownloadStatus();
});
events.addEventListener("holds", (event) => {
  state.holds = JSON.parse(event.data);
  updateQueue();
});
events.addEventListener("progress", (event) => updateQueueProgress(JSON.parse(event.data)));
events.addEventListener("library", (event) => {
  loadNewCount();
  state.meta = { ...state.meta, ...JSON.parse(event.data) };
  updateSourceStatus();
});

render();
async function initialize() {
  await loadAuth();
  await Promise.all([
    state.auth.user?.role === "admin" ? loadSettings() : Promise.resolve(),
    state.auth.user?.role === "admin" ? loadUsers() : Promise.resolve()
  ]);
  applyRoute();
  await Promise.all([
    loadQueue(),
    loadStorage(),
    loadMonitored(),
    loadNewCount()
  ]);
}

initialize();
