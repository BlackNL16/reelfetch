const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const SCHEMA_VERSION = 2;

function readJsonFile(file) {
  if (!file || !fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

class SqliteStore {
  constructor(databaseFile) {
    this.databaseFile = databaseFile;
    this.db = null;
  }

  initialize(legacyFiles = {}) {
    fs.mkdirSync(path.dirname(this.databaseFile), { recursive: true });
    this.db = new DatabaseSync(this.databaseFile);
    this.db.exec("PRAGMA journal_mode = WAL");
    this.db.exec("PRAGMA foreign_keys = ON");
    this.db.exec("PRAGMA busy_timeout = 5000");
    this.migrate();
    // Added without a new schema version, so an older ReelFetch can still open
    // the database and simply ignores this table.
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        session_key TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        method TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )
    `);
    // When each title and episode was first in the playlist. 0 means it was there
    // before ReelFetch kept track.
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS first_seen (
        title_key TEXT PRIMARY KEY,
        added_at INTEGER NOT NULL
      ) WITHOUT ROWID
    `);
    this.importLegacyFiles(legacyFiles);
  }

  migrate() {
    const currentVersion = Number(this.db.prepare("PRAGMA user_version").get().user_version || 0);
    if (currentVersion > SCHEMA_VERSION) {
      throw new Error(`Database schema ${currentVersion} is newer than this ReelFetch version supports`);
    }
    if (currentVersion < 1) {
      this.transaction(() => {
        this.db.exec(`
          CREATE TABLE IF NOT EXISTS app_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            payload TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            source TEXT NOT NULL,
            username TEXT NOT NULL,
            role TEXT NOT NULL,
            enabled INTEGER NOT NULL,
            subject TEXT,
            payload TEXT NOT NULL
          );
          CREATE UNIQUE INDEX IF NOT EXISTS users_oidc_subject
            ON users(subject) WHERE subject IS NOT NULL;
          CREATE INDEX IF NOT EXISTS users_source_username
            ON users(source, username);
          CREATE TABLE IF NOT EXISTS monitored_titles (
            id TEXT PRIMARY KEY,
            media_id TEXT NOT NULL,
            media_type TEXT NOT NULL,
            enabled INTEGER NOT NULL,
            payload TEXT NOT NULL
          );
          CREATE UNIQUE INDEX IF NOT EXISTS monitored_media_id
            ON monitored_titles(media_id);
          CREATE TABLE IF NOT EXISTS download_history (
            history_key TEXT PRIMARY KEY,
            media_id TEXT,
            media_type TEXT NOT NULL,
            completed_at TEXT NOT NULL,
            payload TEXT NOT NULL
          );
          CREATE INDEX IF NOT EXISTS download_history_completed_at
            ON download_history(completed_at);
          CREATE TABLE IF NOT EXISTS storage_meta (
            meta_key TEXT PRIMARY KEY,
            meta_value TEXT NOT NULL
          );
          PRAGMA user_version = 1;
        `);
      });
    }
    if (currentVersion < 2) {
      this.transaction(() => {
        this.db.exec(`
          CREATE TABLE IF NOT EXISTS download_jobs (
            id TEXT PRIMARY KEY,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            payload TEXT NOT NULL
          );
          CREATE INDEX IF NOT EXISTS download_jobs_status
            ON download_jobs(status);
          CREATE INDEX IF NOT EXISTS download_jobs_created_at
            ON download_jobs(created_at);
          PRAGMA user_version = 2;
        `);
      });
    }
  }

  transaction(callback) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = callback();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  imported(key) {
    return Boolean(this.db.prepare("SELECT 1 FROM storage_meta WHERE meta_key = ?").get(key));
  }

  markImported(key) {
    this.db.prepare(`
      INSERT INTO storage_meta(meta_key, meta_value) VALUES (?, ?)
      ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value
    `).run(key, new Date().toISOString());
  }

  importLegacyFiles(files) {
    const imports = [
      {
        key: "legacy-settings-json",
        file: files.settings,
        empty: () => !this.loadSettings(),
        apply: (value) => value && typeof value === "object" && !Array.isArray(value) && this.saveSettings(value)
      },
      {
        key: "legacy-users-json",
        file: files.users,
        empty: () => this.loadUsers().length === 0,
        apply: (value) => Array.isArray(value) && this.saveUsers(value)
      },
      {
        key: "legacy-monitored-json",
        file: files.monitored,
        empty: () => this.loadMonitored().length === 0,
        apply: (value) => Array.isArray(value) && this.saveMonitored(value)
      },
      {
        key: "legacy-download-history-json",
        file: files.downloadHistory,
        empty: () => this.loadDownloadHistory().length === 0,
        apply: (value) => Array.isArray(value) && this.saveDownloadHistory(value)
      }
    ];

    for (const item of imports) {
      if (this.imported(item.key)) continue;
      try {
        if (item.empty() && item.file && fs.existsSync(item.file)) {
          item.apply(readJsonFile(item.file));
        }
        this.markImported(item.key);
      } catch (error) {
        console.error(`Could not import legacy data from ${item.file}:`, error);
      }
    }
  }

  loadSettings() {
    const row = this.db.prepare("SELECT payload FROM app_settings WHERE id = 1").get();
    return row ? JSON.parse(row.payload) : null;
  }

  saveSettings(settings) {
    this.db.prepare(`
      INSERT INTO app_settings(id, payload, updated_at) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
    `).run(JSON.stringify(settings), new Date().toISOString());
  }

  loadUsers() {
    return this.db.prepare("SELECT payload FROM users ORDER BY username COLLATE NOCASE")
      .all()
      .map((row) => JSON.parse(row.payload));
  }

  saveUsers(users) {
    const insert = this.db.prepare(`
      INSERT INTO users(id, source, username, role, enabled, subject, payload)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    this.transaction(() => {
      this.db.exec("DELETE FROM users");
      for (const user of users) {
        insert.run(
          user.id,
          user.source || "local",
          user.username || "",
          user.role || "user",
          user.enabled === false ? 0 : 1,
          user.subject || null,
          JSON.stringify(user)
        );
      }
    });
  }

  loadMonitored() {
    return this.db.prepare("SELECT payload FROM monitored_titles ORDER BY rowid")
      .all()
      .map((row) => JSON.parse(row.payload));
  }

  saveMonitored(items) {
    const insert = this.db.prepare(`
      INSERT INTO monitored_titles(id, media_id, media_type, enabled, payload)
      VALUES (?, ?, ?, ?, ?)
    `);
    this.transaction(() => {
      this.db.exec("DELETE FROM monitored_titles");
      for (const item of items) {
        insert.run(item.id, item.mediaId, item.type, item.enabled === false ? 0 : 1, JSON.stringify(item));
      }
    });
  }

  loadDownloadHistory() {
    return this.db.prepare("SELECT payload FROM download_history ORDER BY completed_at")
      .all()
      .map((row) => JSON.parse(row.payload));
  }

  saveDownloadHistory(items) {
    const insert = this.db.prepare(`
      INSERT OR REPLACE INTO download_history(history_key, media_id, media_type, completed_at, payload)
      VALUES (?, ?, ?, ?, ?)
    `);
    this.transaction(() => {
      this.db.exec("DELETE FROM download_history");
      for (const item of items) {
        insert.run(item.key, item.mediaId || null, item.type || "movie", item.completedAt, JSON.stringify(item));
      }
    });
  }

  upsertDownloadHistory(item) {
    this.db.prepare(`
      INSERT INTO download_history(history_key, media_id, media_type, completed_at, payload)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(history_key) DO UPDATE SET
        media_id = excluded.media_id,
        media_type = excluded.media_type,
        completed_at = excluded.completed_at,
        payload = excluded.payload
    `).run(item.key, item.mediaId || null, item.type || "movie", item.completedAt, JSON.stringify(item));
  }

  pruneDownloadHistory(maxItems) {
    this.db.prepare(`
      DELETE FROM download_history
      WHERE history_key IN (
        SELECT history_key FROM download_history
        ORDER BY completed_at DESC
        LIMIT -1 OFFSET ?
      )
    `).run(Math.max(0, Number(maxItems) || 0));
  }

  loadQueueJobs() {
    return this.db.prepare("SELECT payload FROM download_jobs ORDER BY created_at")
      .all()
      .map((row) => JSON.parse(row.payload));
  }

  saveQueueJob(job) {
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO download_jobs(id, status, created_at, updated_at, payload)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        updated_at = excluded.updated_at,
        payload = excluded.payload
    `).run(job.id, job.status, job.createdAt || now, now, JSON.stringify(job));
  }

  saveQueueJobs(jobs) {
    this.transaction(() => jobs.forEach((job) => this.saveQueueJob(job)));
  }

  deleteQueueJobs(ids) {
    const statement = this.db.prepare("DELETE FROM download_jobs WHERE id = ?");
    this.transaction(() => ids.forEach((id) => statement.run(id)));
  }

  loadSessions() {
    return this.db.prepare("SELECT session_key AS key, user_id AS userId, method, expires_at AS expiresAt FROM sessions").all();
  }

  saveSession(key, session) {
    this.db.prepare("INSERT OR REPLACE INTO sessions(session_key, user_id, method, expires_at) VALUES (?, ?, ?, ?)")
      .run(key, session.userId, session.method, session.expiresAt);
  }

  deleteSession(key) {
    this.db.prepare("DELETE FROM sessions WHERE session_key = ?").run(key);
  }

  deleteExpiredSessions(now) {
    this.db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now);
  }

  loadFirstSeen() {
    return new Map(this.db.prepare("SELECT title_key AS key, added_at AS at FROM first_seen").all().map(({ key, at }) => [key, at]));
  }

  saveFirstSeen(keys, addedAt) {
    const insert = this.db.prepare("INSERT OR IGNORE INTO first_seen(title_key, added_at) VALUES (?, ?)");
    this.transaction(() => keys.forEach((key) => insert.run(key, addedAt)));
  }

  getMeta(key) {
    return this.db.prepare("SELECT meta_value AS value FROM storage_meta WHERE meta_key = ?").get(key)?.value ?? null;
  }

  setMeta(key, value) {
    this.db.prepare(`
      INSERT INTO storage_meta(meta_key, meta_value) VALUES (?, ?)
      ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value
    `).run(key, String(value));
  }

  checkpoint() {
    if (this.db) this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  }

  close() {
    if (!this.db) return;
    this.db.close();
    this.db = null;
  }
}

module.exports = { SqliteStore, SCHEMA_VERSION };
