const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { SqliteStore } = require("../storage");

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

function waitForStartup(child) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timeout = setTimeout(() => reject(new Error(`ReelFetch did not start:\n${output}`)), 10000);
    child.stdout.on("data", (chunk) => {
      output += chunk;
      const match = output.match(/localhost:(\d+)/);
      if (!match) return;
      clearTimeout(timeout);
      resolve(Number(match[1]));
    });
    child.stderr.on("data", (chunk) => { output += chunk; });
    child.once("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`ReelFetch exited with ${code}:\n${output}`));
    });
  });
}

test("serves health, loads a playlist, authenticates forms users, and shuts down cleanly", async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-server-"));
  const dataDirectory = path.join(directory, "data");
  const downloadDirectory = path.join(directory, "downloads");
  const playlistServer = http.createServer((request, response) => {
    if (request.url === "/media/movie.ts") {
      response.writeHead(200, { "content-type": "video/mp2t" });
      response.write(Buffer.alloc(1024));
      return;
    }
    response.writeHead(200, { "content-type": "audio/x-mpegurl" });
    response.end(`#EXTM3U
#EXTINF:-1 group-title="Movies",Integration Movie (2026)
http://127.0.0.1:${playlistServer.address().port}/media/movie.ts`);
  });
  const playlistPort = await listen(playlistServer);
  const database = new SqliteStore(path.join(dataDirectory, "reelfetch.db"));
  database.initialize();
  database.saveQueueJob({
    id: "recovered-job",
    mediaId: "integration-movie",
    parentTitle: "Integration Movie (2026)",
    type: "movie",
    status: "downloading",
    downloadedBytes: 512,
    totalBytes: null,
    speed: 0,
    createdAt: "2026-06-13T12:00:00.000Z",
    item: {
      id: "integration-source",
      title: "Integration Movie (2026)",
      url: `http://127.0.0.1:${playlistPort}/media/movie.ts`
    }
  });
  database.close();
  const child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    cwd: path.join(__dirname, ".."),
    env: {
      ...process.env,
      PORT: "0",
      DATA_DIR: dataDirectory,
      DOWNLOAD_DIR: downloadDirectory,
      MOVIES_DOWNLOAD_DIR: path.join(downloadDirectory, "Movies"),
      SERIES_DOWNLOAD_DIR: path.join(downloadDirectory, "Series"),
      M3U_URL: `http://127.0.0.1:${playlistPort}/playlist.m3u`,
      MONITOR_INTERVAL_MINUTES: "5"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  context.after(async () => {
    if (child.exitCode === null) child.kill("SIGKILL");
    await close(playlistServer);
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const port = await waitForStartup(child);
  const baseUrl = `http://127.0.0.1:${port}`;

  const health = await fetch(`${baseUrl}/api/health`).then((response) => response.json());
  assert.equal(health.ok, true);
  assert.equal(health.monitorIntervalMinutes, 5);
  assert.equal(health.activeJobs, 1);
  const recoveredQueue = await fetch(`${baseUrl}/api/queue`).then((response) => response.json());
  assert.equal(recoveredQueue.items[0].id, "recovered-job");
  assert.equal(recoveredQueue.items[0].recoveryNote, "Requeued after ReelFetch restarted");
  const library = await fetch(`${baseUrl}/api/library`).then((response) => response.json());
  assert.equal(library.items.length, 1);
  assert.equal(library.items[0].title, "Integration Movie (2026)");

  const settingsResponse = await fetch(`${baseUrl}/api/settings`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      authMode: "forms",
      basicUsername: "admin",
      basicPassword: "integration-password",
      movieDownloadPath: path.join(downloadDirectory, "Movies"),
      seriesDownloadPath: path.join(downloadDirectory, "Series"),
      queueRetentionHours: 24,
      monitorIntervalMinutes: 10,
      adultContentEnabled: false
    })
  });
  assert.equal(settingsResponse.status, 200);

  assert.equal((await fetch(`${baseUrl}/api/library`)).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/health`)).status, 200);
  const loginPage = await fetch(`${baseUrl}/auth/login`, { redirect: "manual" });
  const csrfCookie = loginPage.headers.get("set-cookie").split(";")[0];
  const csrfToken = (await loginPage.text()).match(/name="csrf" value="([^"]+)"/)[1];
  const login = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      cookie: csrfCookie
    },
    body: new URLSearchParams({ username: "admin", password: "integration-password", csrf: csrfToken })
  });
  assert.equal(login.status, 302);
  const sessionCookie = login.headers.get("set-cookie").split(";")[0];
  const auth = await fetch(`${baseUrl}/api/auth/status`, { headers: { cookie: sessionCookie } }).then((response) => response.json());
  assert.equal(auth.authenticated, true);
  assert.equal(auth.user.role, "admin");

  child.kill("SIGTERM");
  const exit = await new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  if (process.platform === "win32") assert.equal(exit.signal, "SIGTERM");
  else {
    assert.equal(exit.code, 0);
    const stoppedDatabase = new SqliteStore(path.join(dataDirectory, "reelfetch.db"));
    stoppedDatabase.initialize();
    assert.equal(stoppedDatabase.loadQueueJobs()[0].status, "queued");
    stoppedDatabase.close();
  }
});
