const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { SqliteStore, SCHEMA_VERSION } = require("../storage");

function writeJson(directory, name, value) {
  const file = path.join(directory, name);
  fs.writeFileSync(file, JSON.stringify(value));
  return file;
}

test("imports legacy JSON into SQLite only once", (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-sqlite-"));
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const files = {
    settings: writeJson(directory, "settings.json", { authMode: "none", movieDownloadPath: "/legacy/movies" }),
    users: writeJson(directory, "users.json", [{
      id: "user-1",
      source: "local",
      username: "admin",
      role: "admin",
      enabled: true
    }]),
    monitored: writeJson(directory, "monitored.json", [{
      id: "monitor-1",
      mediaId: "movie-1",
      type: "movie",
      enabled: true
    }]),
    downloadHistory: writeJson(directory, "download-history.json", [{
      key: "movie|example|2026",
      mediaId: "movie-1",
      type: "movie",
      completedAt: "2026-06-13T12:00:00.000Z"
    }])
  };
  const databaseFile = path.join(directory, "reelfetch.db");
  const store = new SqliteStore(databaseFile);
  store.initialize(files);

  assert.equal(store.loadSettings().movieDownloadPath, "/legacy/movies");
  assert.equal(store.loadUsers()[0].username, "admin");
  assert.equal(store.loadMonitored()[0].mediaId, "movie-1");
  assert.equal(store.loadDownloadHistory()[0].key, "movie|example|2026");
  assert.equal(store.db.prepare("PRAGMA user_version").get().user_version, SCHEMA_VERSION);

  store.saveSettings({ authMode: "forms", movieDownloadPath: "/sqlite/movies" });
  store.close();
  fs.writeFileSync(files.settings, JSON.stringify({ authMode: "none", movieDownloadPath: "/stale/json" }));

  const reopened = new SqliteStore(databaseFile);
  reopened.initialize(files);
  assert.equal(reopened.loadSettings().movieDownloadPath, "/sqlite/movies");
  assert.equal(reopened.loadSettings().authMode, "forms");
  reopened.close();
});

test("persists replacement collections transactionally", (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-sqlite-"));
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const store = new SqliteStore(path.join(directory, "reelfetch.db"));
  store.initialize();

  store.saveUsers([
    { id: "one", source: "local", username: "one", role: "admin", enabled: true },
    { id: "two", source: "oidc", subject: "issuer|two", username: "two", role: "user", enabled: false }
  ]);
  store.saveMonitored([
    { id: "monitor", mediaId: "series-one", type: "series", enabled: true, metadata: { tvdbId: 123 } }
  ]);
  store.saveDownloadHistory([
    { key: "series|one|s01e01", mediaId: "series-one", type: "series", completedAt: "2026-06-13T12:00:00.000Z" }
  ]);

  assert.equal(store.loadUsers().length, 2);
  assert.equal(store.loadUsers().find((user) => user.id === "two").enabled, false);
  assert.equal(store.loadMonitored()[0].metadata.tvdbId, 123);
  assert.equal(store.loadDownloadHistory()[0].mediaId, "series-one");

  store.saveUsers([{ id: "three", source: "local", username: "three", role: "admin", enabled: true }]);
  assert.deepEqual(store.loadUsers().map((user) => user.id), ["three"]);
  store.close();
});

test("upserts and prunes download history without replacing the table", (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-sqlite-"));
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const store = new SqliteStore(path.join(directory, "reelfetch.db"));
  store.initialize();

  for (let index = 1; index <= 3; index += 1) {
    store.upsertDownloadHistory({
      key: `movie|${index}`,
      mediaId: `movie-${index}`,
      type: "movie",
      completedAt: `2026-06-1${index}T12:00:00.000Z`
    });
  }
  store.upsertDownloadHistory({
    key: "movie|3",
    mediaId: "movie-3",
    type: "movie",
    completedAt: "2026-06-20T12:00:00.000Z",
    destination: "updated.mkv"
  });
  store.pruneDownloadHistory(2);

  const history = store.loadDownloadHistory();
  assert.deepEqual(history.map((item) => item.key), ["movie|2", "movie|3"]);
  assert.equal(history.find((item) => item.key === "movie|3").destination, "updated.mkv");
  store.close();
});

test("persists queue jobs and their lifecycle state", (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-sqlite-"));
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const store = new SqliteStore(path.join(directory, "reelfetch.db"));
  store.initialize();
  const job = {
    id: "job-one",
    status: "queued",
    createdAt: "2026-06-13T12:00:00.000Z",
    item: { id: "source-one", title: "Example", url: "http://example.test/movie.ts" }
  };

  store.saveQueueJob(job);
  store.saveQueueJob({ ...job, status: "downloading", downloadedBytes: 1024 });
  assert.equal(store.loadQueueJobs()[0].downloadedBytes, 1024);
  assert.equal(store.loadQueueJobs()[0].status, "downloading");
  store.saveQueueJobs([{ ...job, status: "paused" }, { ...job, id: "job-two" }]);
  assert.deepEqual(store.loadQueueJobs().map((item) => item.status), ["paused", "queued"]);
  store.deleteQueueJobs([job.id, "job-two"]);
  assert.equal(store.loadQueueJobs().length, 0);
  store.checkpoint();
  store.close();
});
