const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { SqliteStore } = require("../storage");
const { hashPassword } = require("../server");

test("protects stream URLs and monitoring, and survives download and login changes", async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-regressions-"));
  const dataDirectory = path.join(directory, "data");
  const movies = path.join(directory, "Movies");
  let login = "old-secret";
  const source = http.createServer((request, response) => {
    if (request.url.endsWith("/4.ts")) {
      let chunks = 0;
      const timer = setInterval(() => {
        response.write(Buffer.alloc(1000));
        chunks += 1;
        if (chunks === 25) {
          clearInterval(timer);
          response.end();
        }
      }, 100);
      return;
    }
    if (request.url !== "/playlist.m3u") return response.end(Buffer.alloc(200000, 7));
    const base = `http://127.0.0.1:${source.address().port}`;
    response.end(`#EXTM3U
#EXTINF:-1 group-title="Movies",Broken Movie (2026)
${base}/movie/${login}/1.ts
#EXTINF:-1 group-title="Movies",Good Movie (2026)
${base}/movie/${login}/2.ts
#EXTINF:-1 group-title="Movies",Slow Movie (2026)
${base}/movie/${login}/4.ts
#EXTINF:-1 group-title="Series",Example Show S01E01
${base}/series/${login}/3.ts`);
  });
  await new Promise((resolve) => source.listen(0, "127.0.0.1", resolve));

  const user = (username, role) => ({
    id: username, source: "local", username, role, enabled: true, passwordHash: hashPassword("test-password")
  });
  const store = new SqliteStore(path.join(dataDirectory, "reelfetch.db"));
  store.initialize();
  store.saveSettings({ authMode: "basic", movieDownloadPath: movies, seriesDownloadPath: path.join(directory, "Series") });
  store.saveUsers([user("admin", "admin"), user("viewer", "user")]);
  store.saveMonitored([{
    id: "watched", mediaId: "stale-id", type: "movie", sourceTitle: "Good Movie (2026)", sourceYear: 2026,
    enabled: true, autoDownload: false, metadataState: "m3u-only"
  }]);
  store.close();
  // A directory where the partial file belongs makes the disk write fail.
  fs.mkdirSync(path.join(movies, "Broken Movie (2026).ts.part"), { recursive: true });

  const child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    env: {
      ...process.env, PORT: "0", CONNECTION_COOLDOWN_SECONDS: "0", DATA_DIR: dataDirectory, DOWNLOAD_DIR: directory,
      M3U_URL: `http://127.0.0.1:${source.address().port}/playlist.m3u`
    },
    stdio: ["ignore", "pipe", "ignore"]
  });
  context.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill("SIGKILL");
      await exited;
    }
    source.closeAllConnections();
    await new Promise((resolve) => source.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const port = await new Promise((resolve, reject) => {
    child.once("exit", (code) => reject(new Error(`ReelFetch exited with ${code}`)));
    child.stdout.on("data", (chunk) => {
      const match = String(chunk).match(/localhost:(\d+)/);
      if (match) resolve(Number(match[1]));
    });
  });
  const api = async (username, method, pathname, body) => {
    const response = await fetch(`http://127.0.0.1:${port}${pathname}`, {
      method,
      headers: { authorization: `Basic ${Buffer.from(`${username}:test-password`).toString("base64")}` },
      body: body && JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  };
  const finished = async (id) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const job = (await api("viewer", "GET", "/api/queue")).body.items.find((item) => item.id === id);
      if (!["queued", "downloading"].includes(job.status)) return job;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error("Download did not finish");
  };

  const library = (await api("viewer", "GET", "/api/library")).body.items;
  for (const item of library) {
    const details = (await api("viewer", "GET", `/api/library/${item.id}`)).body;
    assert.ok(details.item.items[0].id);
    assert.doesNotMatch(JSON.stringify(details), /old-secret/);
  }

  assert.equal((await api("viewer", "GET", "/api/monitored")).status, 200);
  assert.equal((await api("viewer", "POST", "/api/monitored", { mediaId: library[0].id })).status, 403);
  assert.equal((await api("viewer", "PUT", "/api/monitored/watched", { autoDownload: true })).status, 403);
  assert.equal((await api("viewer", "DELETE", "/api/monitored/watched")).status, 403);
  assert.equal((await api("admin", "PUT", "/api/monitored/watched", { enabled: true })).status, 200);

  const queueByTitle = async (title) => {
    const mediaId = library.find((item) => item.title === title).id;
    return finished((await api("viewer", "POST", "/api/queue", { mediaId })).body.items[0].id);
  };
  const broken = await queueByTitle("Broken Movie (2026)");
  assert.equal(broken.status, "failed");
  assert.match(broken.error, /EISDIR|EPERM|EACCES/);
  assert.equal((await queueByTitle("Good Movie (2026)")).status, "completed");
  assert.deepEqual(fs.readFileSync(path.join(movies, "Good Movie (2026).ts")), Buffer.alloc(200000, 7));

  // Progress is sent as small events, not by resending the whole queue.
  const eventStream = new AbortController();
  let events = "";
  const listening = fetch(`http://127.0.0.1:${port}/api/events`, {
    headers: { authorization: `Basic ${Buffer.from("viewer:test-password").toString("base64")}` },
    signal: eventStream.signal
  }).then(async (response) => {
    for await (const chunk of response.body) events += Buffer.from(chunk).toString();
  }).catch((error) => { if (error.name !== "AbortError") throw error; });
  assert.equal((await queueByTitle("Slow Movie (2026)")).status, "completed");
  eventStream.abort();
  await listening;
  assert.ok(events.split("event: progress").length - 1 >= 2);
  assert.ok(events.split("event: queue").length - 1 <= 4);

  const before = (await api("admin", "GET", "/api/monitored")).body.items[0];
  assert.equal(before.sourceAvailable, true);
  login = "new-secret";
  assert.equal((await api("admin", "POST", "/api/library/refresh")).status, 200);
  const after = (await api("admin", "GET", "/api/monitored")).body.items[0];
  assert.notEqual(after.mediaId, before.mediaId);
  assert.equal(after.sourceAvailable, true);
});
