const icons = {
  library: '<svg viewBox="0 0 24 24"><path d="M4 5.5h16v13H4zM8 5.5v13M16 5.5v13"/></svg>',
  movie: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5l3 4m1-4 3 4m1-4 3 4M3 10h18"/></svg>',
  series: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="13" rx="2"/><path d="m9 3 3 3 3-3"/></svg>',
  queue: '<svg viewBox="0 0 24 24"><path d="M4 6h11M4 12h11M4 18h7M18 15v6m-3-3 3 3 3-3"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 8A7 7 0 0 1 18 6l2 6M18 16a7 7 0 0 1-11.9 2L4 12"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M5 20h14"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>',
  top: '<svg viewBox="0 0 24 24"><path d="M5 4h14M12 20V8m-5 5 5-5 5 5"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 6h7l2 2h9v10H3z"/></svg>',
  activity: '<svg viewBox="0 0 24 24"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>',
  drive: '<svg viewBox="0 0 24 24"><path d="M5 4h14l2 11H3L5 4zM3 15v5h18v-5M7 17.5h.01"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/></svg>'
};

const demoLibrary = [
  movie("m1", "The Silent Meridian", 2025, "Science Fiction", "#b85d4b"),
  movie("m2", "After the Flood", 2024, "Drama", "#3a7c85"),
  movie("m3", "Northbound", 2023, "Thriller", "#4a5d72"),
  movie("m4", "The Last Archive", 2025, "Mystery", "#8a6348"),
  series("s1", "Harbor Lights", 3, 24, "Drama", "#244f63"),
  series("s2", "Signal Lost", 2, 16, "Science Fiction", "#74535f"),
  series("s3", "Paper Kingdom", 4, 38, "Crime", "#6c6044"),
  series("s4", "Low Orbit", 1, 8, "Adventure", "#804b3c")
];

function movie(id, title, year, group, color) {
  return { id, type: "movie", title, displayTitle: title, year, group, genres: [group], logo: "", color, items: [{ id: `${id}-file`, title, url: "" }] };
}

function series(id, title, seasonCount, episodeCount, group, color) {
  const seasons = Array.from({ length: seasonCount }, (_, index) => index + 1);
  const items = Array.from({ length: episodeCount }, (_, index) => ({
    id: `${id}-${index}`,
    title: `${title} S${String(Math.floor(index / Math.ceil(episodeCount / seasonCount)) + 1).padStart(2, "0")}E${String(index + 1).padStart(2, "0")}`,
    season: Math.floor(index / Math.ceil(episodeCount / seasonCount)) + 1,
    episode: index + 1,
    url: ""
  }));
  return { id, type: "series", title, displayTitle: title, year: 2022, group, genres: [group], logo: "", color, seasons, episodeCount, items };
}

const state = {
  library: [],
  meta: {},
  selectedType: "movie",
  selectedId: null,
  search: "",
  genre: "all",
  sort: "title",
  queue: [],
  details: new Map(),
  loading: true,
  refreshing: false,
  usingDemo: false,
  settingsOpen: false,
  settingsTab: "general",
  activeNav: "library",
  settings: {
    playlistConfigured: false,
    movieDownloadPath: "",
    seriesDownloadPath: "",
    adultContentEnabled: false,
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
    queueRetentionHours: 24,
    monitorIntervalMinutes: 15
  },
  savingSettings: false,
  storage: null,
  auth: { mode: "none", authenticated: true },
  expandedSeason: null,
  selectedEpisodes: new Map(),
  forceDownload: false,
  users: []
  ,
  monitored: [],
  monitoringId: null,
  matchDialog: null
};

const app = document.querySelector("#app");
let settingsDirty = false;
let pendingSettingsTab = null;

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function posterStyle(item) {
  const hue = Math.abs([...item.title].reduce((sum, char) => sum + char.charCodeAt(0), 0)) % 360;
  return `--poster-a:hsl(${hue} 30% 22%);--poster-b:hsl(${(hue + 36) % 360} 38% 42%)`;
}

function filteredLibrary() {
  return state.library
    .filter((item) => item.type === state.selectedType)
    .filter((item) => state.genre === "all" || item.group === state.genre)
    .filter((item) => item.title.toLowerCase().includes(state.search.toLowerCase()))
    .sort((a, b) => state.sort === "year"
      ? (b.year || 0) - (a.year || 0)
      : a.title.localeCompare(b.title));
}

function selectedMedia() {
  const visible = filteredLibrary();
  const summary = state.library.find((item) => item.id === state.selectedId) || visible[0] || null;
  return summary ? state.details.get(summary.id) || summary : null;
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
  const visible = filteredLibrary();
  const renderedItems = visible.slice(0, 80);
  const selected = selectedMedia();
  const genres = [...new Set(state.library.filter((item) => item.type === state.selectedType).map((item) => item.group))].sort();
  const movies = state.library.filter((item) => item.type === "movie").length;
  const seriesCount = state.library.filter((item) => item.type === "series").length;
  const activeNav = state.settingsOpen ? "settings" : state.activeNav;
  const monitoredCount = state.monitored.filter((item) => item.enabled).length;
  const monitoringView = state.activeNav === "monitor";

  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand"><span class="brand-mark">${icons.download}</span><span>ReelFetch</span></div>
        <nav>
          <button class="nav-item ${activeNav === "library" ? "active" : ""}" data-nav="library">${icons.library}<span>Library</span></button>
          <button class="nav-item ${activeNav === "movie" ? "active" : ""}" data-type-link="movie">${icons.movie}<span>Movies</span><small>${movies}</small></button>
          <button class="nav-item ${activeNav === "series" ? "active" : ""}" data-type-link="series">${icons.series}<span>Series</span><small>${seriesCount}</small></button>
          <button class="nav-item ${activeNav === "queue" ? "active" : ""}" data-scroll-queue="queue">${icons.queue}<span>Queue</span><small id="queue-count">${queueCount()}</small></button>
          <button class="nav-item ${activeNav === "monitor" ? "active" : ""}" data-nav="monitor">${icons.activity}<span>Monitored</span><small>${monitoredCount}</small></button>
          ${state.auth.user?.role === "admin" ? `<button class="nav-item settings-link ${activeNav === "settings" ? "active" : ""}" id="open-settings">${icons.settings}<span>Settings</span></button>` : ""}
        </nav>
        <div class="sidebar-foot" id="sidebar-foot">
          ${renderSidebarFoot()}
        </div>
      </aside>

      <main>
        <header class="topbar">
          <div>
            <h1>${monitoringView ? "Monitored" : "Library"}</h1>
            <p>${monitoringView ? `${monitoredCount} titles watched for new availability` : state.loading ? "Reading your playlist…" : `${state.library.length} titles ready to browse`}</p>
          </div>
          <div class="header-actions">
            <label class="search">${icons.search}<input id="search" type="search" value="${escapeHtml(state.search)}" placeholder="Search your library" aria-label="Search your library"></label>
            <button class="icon-button" id="refresh" title="Refresh library" ${state.refreshing ? "disabled" : ""}>${icons.refresh}</button>
            ${state.auth.mode === "forms" || state.auth.mode === "oidc" ? `<div class="user-menu"><span>${escapeHtml(state.auth.user?.displayName || state.auth.user?.username || "")}<small>${escapeHtml(state.auth.user?.role || "")}</small></span><a class="logout-button" href="/auth/logout">Log out</a></div>` : ""}
          </div>
        </header>
        ${renderMobileStorage()}

        <div id="source-notice">${renderSourceNotice()}</div>

        ${monitoringView ? renderMonitoredWorkspace() : `<section class="workspace">
          <div class="library-panel">
            <div class="toolbar">
              <div class="segmented" role="tablist">
                <button class="${state.selectedType === "movie" ? "active" : ""}" data-type="movie">Movies <span>${movies}</span></button>
                <button class="${state.selectedType === "series" ? "active" : ""}" data-type="series">Series <span>${seriesCount}</span></button>
              </div>
              <div class="filters">
                <select id="genre" aria-label="Filter by genre">
                  <option value="all">All genres</option>
                  ${genres.map((genre) => `<option ${state.genre === genre ? "selected" : ""}>${escapeHtml(genre)}</option>`).join("")}
                </select>
                <select id="sort" aria-label="Sort library">
                  <option value="title" ${state.sort === "title" ? "selected" : ""}>Title A–Z</option>
                  <option value="year" ${state.sort === "year" ? "selected" : ""}>Recently added</option>
                </select>
              </div>
            </div>

            <div class="results-line"><span>${visible.length} ${state.selectedType === "movie" ? "movies" : "series"}</span><small>${visible.length > renderedItems.length ? `Showing first ${renderedItems.length} · refine filters for more` : state.usingDemo ? "Preview catalog" : "From your M3U source"}</small></div>

            <div class="media-grid">
              ${state.loading ? Array.from({ length: 8 }, () => '<div class="media-card skeleton"><div></div><span></span><small></small></div>').join("") : ""}
              ${!state.loading && !visible.length ? `
                <div class="empty-state">${icons.search}<h2>No titles found</h2><p>Adjust your search or filters and try again.</p></div>` : ""}
              ${renderedItems.map((item) => `
                <button class="media-card ${selected?.id === item.id ? "selected" : ""}" data-media="${item.id}">
                  ${mediaPoster(item)}
                  <span class="media-title">${escapeHtml(item.title)}</span>
                  <span class="media-meta">${item.year || "Year unknown"} · ${item.type === "series" ? `${item.episodeCount} episodes` : escapeHtml(item.group)}</span>
                </button>`).join("")}
            </div>
          </div>

          <aside class="inspector">
            ${selected ? renderInspector(selected) : '<div class="inspector-empty"><p>Select a title to see its details.</p></div>'}
            ${renderQueue()}
          </aside>
        </section>`}
      </main>
      ${state.settingsOpen ? renderSettings() : ""}
    </div>
    ${state.matchDialog ? renderMatchDialog() : ""}`;

  bindEvents();
}

function renderSidebarFoot() {
  return `
          ${renderStorage()}
          <div class="server-line"><span class="status-dot ${state.meta.error ? "error" : ""}"></span><span>${state.meta.error ? "Source unavailable" : "Server online"}</span></div>
          <small>${state.meta.refreshedAt ? `Synced ${new Date(state.meta.refreshedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Waiting for first sync"}</small>
  `;
}

function renderSourceNotice() {
  return `
        ${state.meta.error ? `
          <div class="notice">
            <div><strong>Could not reach the playlist source.</strong><span>${escapeHtml(state.meta.error)}${state.usingDemo ? " Preview data is shown so you can still explore the interface." : ""}</span></div>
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
              <button type="button" class="${state.settingsTab === "general" ? "active" : ""}" data-settings-tab="general" aria-selected="${state.settingsTab === "general"}">${icons.settings}<span><strong>General</strong><small>Source, folders, content</small></span></button>
              <button type="button" class="${state.settingsTab === "integrations" ? "active" : ""}" data-settings-tab="integrations" aria-selected="${state.settingsTab === "integrations"}">${icons.activity}<span><strong>Integrations</strong><small>Sonarr and Radarr</small></span></button>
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
                  <div class="settings-section-title"><strong>Queue and content</strong><small>Control cleanup and what appears in the library.</small></div>
                  <div class="folder-grid">
                    <label class="field-label" for="queue-retention-hours">Finished queue retention
                      <span class="retention-input"><input class="settings-input" id="queue-retention-hours" type="number" min="1" max="720" value="${escapeHtml(state.settings.queueRetentionHours)}"><small>hours</small></span>
                    </label>
                    <label class="field-label" for="monitor-interval-minutes">Background monitoring
                      <span class="retention-input"><input class="settings-input" id="monitor-interval-minutes" type="number" min="5" max="1440" value="${escapeHtml(state.settings.monitorIntervalMinutes)}"><small>minutes</small></span>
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

              <section class="settings-panel ${state.settingsTab === "integrations" ? "active" : ""}" data-settings-panel="integrations">
                <div class="panel-heading"><h3>Integrations</h3><p>Connect Servarr applications. Sync remains opt-in for each monitored title.</p></div>
                <section class="settings-card servarr-settings">
                  <div class="servarr-grid">
                    <div class="servarr-box">
                      <div class="integration-title">${icons.series}<span><strong>Sonarr</strong><small>${state.settings.sonarrApiKeyConfigured ? "API key configured" : "Not configured"}</small></span></div>
                      <label class="field-label" for="sonarr-url">URL<input class="settings-input" id="sonarr-url" type="url" value="${escapeHtml(state.settings.sonarrUrl)}" placeholder="http://sonarr:8989"></label>
                      <label class="field-label" for="sonarr-api-key">API key<input class="settings-input" id="sonarr-api-key" type="password" autocomplete="off" placeholder="${state.settings.sonarrApiKeyConfigured ? "Configured · enter a new key to replace it" : "Sonarr API key"}"></label>
                    </div>
                    <div class="servarr-box">
                      <div class="integration-title">${icons.movie}<span><strong>Radarr</strong><small>${state.settings.radarrApiKeyConfigured ? "API key configured" : "Not configured"}</small></span></div>
                      <label class="field-label" for="radarr-url">URL<input class="settings-input" id="radarr-url" type="url" value="${escapeHtml(state.settings.radarrUrl)}" placeholder="http://radarr:7878"></label>
                      <label class="field-label" for="radarr-api-key">API key<input class="settings-input" id="radarr-api-key" type="password" autocomplete="off" placeholder="${state.settings.radarrApiKeyConfigured ? "Configured · enter a new key to replace it" : "Radarr API key"}"></label>
                    </div>
                  </div>
                  <div class="privacy-note"><span>${icons.check}</span><p>ReelFetch only reads monitored and missing status. It never edits your Sonarr or Radarr libraries.</p></div>
                </section>
              </section>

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
              ${item.type === "series" ? `<i></i><span>${item.episodeCount} episodes</span>` : ""}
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
          <button id="toggle-all-episodes" ${!hasEpisodes ? "disabled" : ""}>${selectedCount === item.episodeCount ? "Clear all" : "Select all"}</button>
        </div>
        <div class="season-browser">
          ${!hasEpisodes ? `<div class="episode-loading">Loading episode list…</div>` : seasons.map((season) => renderSeason(item, season, selectedIds)).join("")}
        </div>` : ""}
      <label class="download-override">
        <input id="force-download" type="checkbox" ${state.forceDownload ? "checked" : ""}>
        <span class="override-check">${icons.check}</span>
        <span><strong>Override completed download</strong><small>Download again and replace the destination file after completion.</small></span>
      </label>
      <button class="primary-button ${state.forceDownload ? "is-override" : ""}" id="add-queue" ${state.usingDemo || (item.type === "series" && !selectedCount) ? "disabled" : ""}>${icons.download}<span>${state.forceDownload ? (item.type === "series" ? `Download ${selectedCount} episode${selectedCount === 1 ? "" : "s"} again` : "Download again") : (item.type === "series" ? `Add ${selectedCount} episode${selectedCount === 1 ? "" : "s"} to queue` : "Add to queue")}</span></button>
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

function renderSeason(item, season, selectedIds) {
  const episodes = item.items.filter((episode) => episode.season === season).sort((a, b) => a.episode - b.episode);
  const selectedInSeason = episodes.filter((episode) => selectedIds.has(episode.id)).length;
  const expanded = state.expandedSeason === season;
  return `
    <section class="season-block ${expanded ? "expanded" : ""}">
      <div class="season-row">
        <label class="table-check">
          <input type="checkbox" data-season-check="${season}" ${selectedInSeason === episodes.length ? "checked" : ""}>
          <span>${icons.check}</span>
        </label>
        <button class="season-expand" data-expand-season="${season}">
          <span class="season-chevron">${icons.chevron}</span>
          <strong>Season ${season}</strong>
          <small>${selectedInSeason} of ${episodes.length} selected</small>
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
              <strong>${escapeHtml(episode.title.replace(item.title, "").replace(/\bS\d{1,2}\s*E\d{1,3}\b/i, "").replace(/^[-\s]+/, "") || `Episode ${episode.episode}`)}</strong>
              <small>Available</small>
            </label>`).join("")}
        </div>` : ""}
    </section>`;
}

function isActiveJob(job) {
  return ["queued", "downloading", "paused"].includes(job.status);
}

// Running downloads first, then recent failures, the next ones in line, and the
// latest finished.
function visibleQueueJobs() {
  const withStatus = (status) => state.queue.filter((job) => job.status === status);
  const running = withStatus("downloading");
  const finished = state.queue.filter((job) => !isActiveJob(job) && job.status !== "failed").reverse();
  const others = [...withStatus("failed").reverse().slice(0, 2), ...withStatus("queued"), ...withStatus("paused"), ...finished];
  return [...running, ...others.slice(0, Math.max(0, 6 - running.length))];
}

function queueProgress(job) {
  if (job.totalBytes) return Math.min(100, job.downloadedBytes / job.totalBytes * 100);
  if (job.status === "completed") return 100;
  return job.status === "downloading" ? 7 : 0;
}

function queueStats(job) {
  return `<span>${formatBytes(job.downloadedBytes)}${job.totalBytes ? ` / ${formatBytes(job.totalBytes)}` : ""}</span><span>${job.speed ? `${formatBytes(job.speed)}/s` : job.status}</span>`;
}

function queueButton(action, title, icon, attributes) {
  return `<button data-queue-action="${action}" ${attributes} title="${title}" aria-label="${title}">${icons[icon]}</button>`;
}

function renderQueueItem(job) {
  const id = `data-id="${job.id}"`;
  const buttons = [
    ["queued", "paused"].includes(job.status) && queueButton("top", "Move to top", "top", id),
    ["queued", "downloading"].includes(job.status) && queueButton("pause", "Pause", "pause", id),
    job.status === "paused" && queueButton("resume", "Resume", "play", id),
    ["failed", "cancelled"].includes(job.status) && queueButton("retry", "Retry", "refresh", id),
    isActiveJob(job) && queueButton("cancel", "Cancel", "close", id)
  ].filter(Boolean).join("");
  const label = job.type === "series" && job.season
    ? `S${String(job.season).padStart(2, "0")}E${String(job.episode || 0).padStart(2, "0")}`
    : escapeHtml(job.status);
  return `
            <article class="queue-item" data-job="${job.id}">
              <div class="queue-row">
                <div><strong>${escapeHtml(job.parentTitle)}</strong><small>${label}</small></div>
                <span class="queue-actions">${isActiveJob(job) ? "" : `<span class="job-state ${job.status}">${job.status}</span>`}${buttons}</span>
              </div>
              <div class="progress ${job.status === "paused" ? "is-paused" : ""}"><span style="width:${queueProgress(job)}%"></span></div>
              <div class="queue-stats">${queueStats(job)}</div>
              ${job.status === "failed" && job.error ? `<p class="queue-error">${escapeHtml(job.error)}</p>` : ""}
            </article>`;
}

// One row per series with several unfinished episodes, to act on all of them.
function renderQueueSeries() {
  const groups = new Map();
  for (const job of state.queue.filter((item) => item.type === "series" && isActiveJob(item))) {
    groups.set(job.mediaId, [...(groups.get(job.mediaId) || []), job]);
  }
  const rows = [...groups].filter(([, jobs]) => jobs.length > 1);
  if (!rows.length) return "";
  return `
      <div class="queue-series">
        <h4>By series</h4>
        ${rows.map(([mediaId, jobs]) => {
          const media = `data-media-id="${escapeHtml(mediaId)}"`;
          const paused = jobs.every((job) => job.status === "paused");
          return `
        <div class="queue-row">
          <div><strong>${escapeHtml(jobs[0].parentTitle)}</strong><small>${jobs.length} episodes</small></div>
          <span class="queue-actions">
            ${queueButton("top", "Move series to top", "top", media)}
            ${paused ? queueButton("resume", "Resume series", "play", media) : queueButton("pause", "Pause series", "pause", media)}
            ${queueButton("cancel", "Cancel series", "close", media)}
          </span>
        </div>`;
        }).join("")}
      </div>`;
}

function renderQueue() {
  const jobs = visibleQueueJobs();
  const count = (status) => state.queue.filter((job) => job.status === status).length;
  const active = count("downloading");
  const waiting = count("queued");
  const paused = count("paused");
  const failed = count("failed");
  const finished = state.queue.length - active - waiting - paused;
  const hidden = state.queue.filter(isActiveJob).length - jobs.filter(isActiveJob).length;
  const summary = [
    active && `${active} active`,
    waiting && `${waiting} waiting`,
    paused && `${paused} paused`,
    failed && `${failed} failed`
  ].filter(Boolean).join(" · ");
  const bulk = [
    active + waiting > 0 && '<button data-queue-action="pause" data-all>Pause all</button>',
    paused > 0 && '<button data-queue-action="resume" data-all>Resume all</button>',
    failed > 0 && '<button data-queue-action="retry" data-failed>Retry failed</button>',
    waiting + paused > 0 && '<button data-queue-action="cancel" data-all data-waiting>Cancel waiting</button>',
    finished > 0 && '<button id="clear-finished">Clear finished</button>'
  ].filter(Boolean).join("");
  return `
    <section class="queue-panel" id="queue-panel">
      <div class="queue-heading"><div><h3>Download queue</h3><span>${summary || `${state.queue.length} items`}</span></div>${icons.queue}</div>
      ${bulk ? `<div class="queue-bulk">${bulk}</div>` : ""}
      <div class="queue-list">
        ${!jobs.length ? `<div class="queue-empty">${icons.folder}<p>Your queue is quiet.</p><small>Add a movie or series to begin.</small></div>` : ""}
        ${jobs.map(renderQueueItem).join("")}
        ${hidden > 0 ? `<p class="queue-more">${hidden} more in the queue</p>` : ""}
      </div>
      ${renderQueueSeries()}
    </section>`;
}

// Live updates patch only their own part of the page. A full render() would
// reset scrolling, open menus, and text being typed.
function updateQueue() {
  const count = document.querySelector("#queue-count");
  if (count) count.textContent = queueCount();
  const panel = document.querySelector("#queue-panel");
  if (!panel) return;
  panel.outerHTML = renderQueue();
  bindQueueEvents();
}

function updateQueueProgress(progress) {
  const job = state.queue.find((candidate) => candidate.id === progress.id);
  if (!job) return;
  Object.assign(job, progress);
  const row = document.querySelector(`[data-job="${job.id}"]`);
  if (!row) return;
  row.querySelector(".progress span").style.width = `${queueProgress(job)}%`;
  row.querySelector(".queue-stats").innerHTML = queueStats(job);
}

function updateSourceStatus() {
  const footer = document.querySelector("#sidebar-foot");
  if (footer) footer.innerHTML = renderSidebarFoot();
  const notice = document.querySelector("#source-notice");
  if (notice) notice.innerHTML = renderSourceNotice();
  bindNoticeEvents();
}

function bindNoticeEvents() {
  document.querySelector("#notice-refresh")?.addEventListener("click", refreshLibrary);
}

function bindQueueEvents() {
  document.querySelectorAll("[data-queue-action]").forEach((button) => button.addEventListener("click", () => runQueueAction(button)));
  document.querySelector("#clear-finished")?.addEventListener("click", async () => {
    await fetch("/api/queue/finished", { method: "DELETE" });
  });
}

function bindEvents() {
  document.querySelector('[data-nav="library"]')?.addEventListener("click", () => {
    state.activeNav = "library";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.querySelector('[data-nav="monitor"]')?.addEventListener("click", () => {
    state.activeNav = "monitor";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.querySelector("#search")?.addEventListener("input", (event) => {
    state.search = event.target.value;
    state.selectedId = null;
    render();
    const input = document.querySelector("#search");
    input.focus();
    input.setSelectionRange(state.search.length, state.search.length);
  });
  document.querySelectorAll("[data-type], [data-type-link]").forEach((button) => button.addEventListener("click", async () => {
    state.selectedType = button.dataset.type || button.dataset.typeLink;
    if (button.dataset.typeLink) state.activeNav = button.dataset.typeLink;
    state.genre = "all";
    state.forceDownload = false;
    const first = state.library.find((item) => item.type === state.selectedType);
    state.selectedId = first?.id || null;
    render();
    if (first?.type === "series") await loadMediaDetails(first.id);
  }));
  document.querySelector("#genre")?.addEventListener("change", (event) => { state.genre = event.target.value; state.selectedId = null; render(); });
  document.querySelector("#sort")?.addEventListener("change", (event) => { state.sort = event.target.value; render(); });
  document.querySelectorAll("[data-media]").forEach((button) => button.addEventListener("click", async () => {
    state.selectedId = button.dataset.media;
    state.forceDownload = false;
    render();
    await loadMediaDetails(button.dataset.media);
  }));
  document.querySelector("#refresh")?.addEventListener("click", refreshLibrary);
  bindNoticeEvents();
  document.querySelectorAll("[data-scroll-queue]").forEach((button) => button.addEventListener("click", () => {
    state.activeNav = button.dataset.scrollQueue;
    render();
    requestAnimationFrame(() => document.querySelector("#queue-panel")?.scrollIntoView({ behavior: "smooth" }));
  }));
  document.querySelector("#open-settings")?.addEventListener("click", () => {
    settingsDirty = false;
    pendingSettingsTab = null;
    state.settingsOpen = true;
    state.settingsTab = "general";
    render();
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
  document.querySelectorAll("[data-expand-season]").forEach((button) => button.addEventListener("click", () => {
    const season = Number(button.dataset.expandSeason);
    state.expandedSeason = state.expandedSeason === season ? null : season;
    render();
  }));
  document.querySelectorAll("[data-season-check]").forEach((input) => input.addEventListener("change", () => {
    const media = selectedMedia();
    const selected = state.selectedEpisodes.get(media.id) || new Set();
    media.items.filter((episode) => episode.season === Number(input.dataset.seasonCheck)).forEach((episode) => {
      if (input.checked) selected.add(episode.id);
      else selected.delete(episode.id);
    });
    state.selectedEpisodes.set(media.id, selected);
    render();
  }));
  document.querySelectorAll("[data-episode-id]").forEach((input) => input.addEventListener("change", () => {
    const media = selectedMedia();
    const selected = state.selectedEpisodes.get(media.id) || new Set();
    if (input.checked) selected.add(input.dataset.episodeId);
    else selected.delete(input.dataset.episodeId);
    state.selectedEpisodes.set(media.id, selected);
    render();
  }));
  document.querySelector("#toggle-all-episodes")?.addEventListener("click", () => {
    const media = selectedMedia();
    const current = state.selectedEpisodes.get(media.id) || new Set();
    state.selectedEpisodes.set(media.id, current.size === media.items.length ? new Set() : new Set(media.items.map((episode) => episode.id)));
    render();
  });
  document.querySelector("#add-queue")?.addEventListener("click", addSelectedToQueue);
  document.querySelector("#force-download")?.addEventListener("change", (event) => {
    state.forceDownload = event.target.checked;
    render();
  });
  document.querySelector("#toggle-monitor")?.addEventListener("click", toggleSelectedMonitoring);
  document.querySelectorAll("[data-open-match]").forEach((button) => button.addEventListener("click", () => openMatchDialog(button.dataset.openMatch)));
  document.querySelectorAll("[data-unmatch]").forEach((button) => button.addEventListener("click", () => unmatchMetadata(button.dataset.unmatch)));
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
  if (!response.ok) window.alert((await response.json()).error || "Could not change the queue");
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

async function loadLibrary() {
  state.loading = true;
  render();
  try {
    const response = await fetch("/api/library");
    const data = await response.json();
    state.meta = data.meta || {};
    state.library = data.items || [];
    if (!state.library.length && state.meta.error) {
      state.library = demoLibrary;
      state.usingDemo = true;
    }
  } catch (error) {
    state.meta = { error: error.message };
    state.library = demoLibrary;
    state.usingDemo = true;
  } finally {
    state.loading = false;
    render();
  }
}

async function refreshLibrary() {
  state.refreshing = true;
  render();
  try {
    const response = await fetch("/api/library/refresh", { method: "POST" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Refresh failed");
    state.library = data.items;
    state.meta = data.meta;
    state.usingDemo = false;
    await loadMonitored();
  } catch (error) {
    state.meta.error = error.message;
  } finally {
    state.refreshing = false;
    render();
  }
}

async function addSelectedToQueue() {
  if (state.usingDemo) {
    state.meta.error = "Connect a reachable M3U source before starting downloads.";
    render();
    return;
  }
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
    state.meta.error = data.error || "Could not add item to queue";
    render();
    return;
  }
  state.forceDownload = false;
}

async function loadMediaDetails(mediaId) {
  if (state.usingDemo || state.details.has(mediaId)) return;
  const summary = state.library.find((item) => item.id === mediaId);
  if (!summary || summary.type !== "series") return;
  try {
    const response = await fetch(`/api/library/${encodeURIComponent(mediaId)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load series details");
    state.details.set(mediaId, data.item);
    if (!state.selectedEpisodes.has(mediaId)) {
      state.selectedEpisodes.set(mediaId, new Set(data.item.items.map((episode) => episode.id)));
      state.expandedSeason = data.item.seasons[0] || null;
    }
    if (state.selectedId === mediaId) render();
  } catch (error) {
    state.meta.error = error.message;
    render();
  }
}

async function loadQueue() {
  const response = await fetch("/api/queue");
  const data = await response.json();
  state.queue = data.items || [];
  render();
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
  if (!response.ok) state.meta.error = data.error || "Could not unmatch metadata";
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
    state.meta.error = error.message;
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
    state.meta.error = data.error || "Could not update monitored title";
    render();
    return;
  }
  await loadMonitored();
}

async function refreshMonitored(id) {
  const response = await fetch(`/api/monitored/${encodeURIComponent(id)}/refresh`, { method: "POST" });
  const data = await response.json();
  if (!response.ok) state.meta.error = data.error || "Could not refresh metadata";
  await loadMonitored();
}

async function refreshAllMonitored() {
  for (const item of state.monitored) await refreshMonitored(item.id);
}

async function removeMonitored(id) {
  const response = await fetch(`/api/monitored/${encodeURIComponent(id)}`, { method: "DELETE" });
  const data = await response.json();
  if (!response.ok) state.meta.error = data.error || "Could not stop monitoring";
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
    state.meta.error = data.error || "Could not create user";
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
  if (!response.ok) state.meta.error = data.error || "Could not update user";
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
        queueRetentionHours,
        monitorIntervalMinutes
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not save settings");
    state.settings = {
      playlistConfigured: data.playlistConfigured,
      movieDownloadPath: data.movieDownloadPath,
      seriesDownloadPath: data.seriesDownloadPath,
      adultContentEnabled: data.adultContentEnabled,
      authMode: data.authMode,
      basicUsername: data.basicUsername,
      basicPasswordConfigured: data.basicPasswordConfigured,
      oidcIssuer: data.oidcIssuer,
      oidcClientId: data.oidcClientId,
      oidcClientSecretConfigured: data.oidcClientSecretConfigured,
      oidcBaseUrl: data.oidcBaseUrl,
      oidcForceLogin: data.oidcForceLogin,
      oidcGroupsClaim: data.oidcGroupsClaim,
      oidcAdminGroup: data.oidcAdminGroup,
      oidcUserGroup: data.oidcUserGroup,
      oidcUnmatchedRole: data.oidcUnmatchedRole,
      sonarrUrl: data.sonarrUrl,
      sonarrApiKeyConfigured: data.sonarrApiKeyConfigured,
      radarrUrl: data.radarrUrl,
      radarrApiKeyConfigured: data.radarrApiKeyConfigured,
      queueRetentionHours: data.queueRetentionHours,
      monitorIntervalMinutes: data.monitorIntervalMinutes
    };
    settingsDirty = false;
    pendingSettingsTab = null;
    state.settingsTab = targetTab || state.settingsTab;
    state.settingsOpen = !closeAfterSave;
    saved = true;
    if (data.authMode === "oidc") {
      window.location.assign("/auth/login");
      return;
    }
    if (data.authMode === "basic") {
      window.location.reload();
      return;
    }
    if (data.authMode === "forms") {
      window.location.assign("/auth/login");
      return;
    }
    state.library = [];
    state.details.clear();
    await loadLibrary();
  } catch (error) {
    state.meta.error = error.message;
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
  state.queue = JSON.parse(event.data);
  updateQueue();
});
events.addEventListener("progress", (event) => updateQueueProgress(JSON.parse(event.data)));
events.addEventListener("library", (event) => {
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
  await loadLibrary();
  await Promise.all([
    loadQueue(),
    loadStorage(),
    loadMonitored()
  ]);
}

initialize();
