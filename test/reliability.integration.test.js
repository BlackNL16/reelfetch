const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { buildRequest, checkChannel, formatMessage, mergeNotifications, publicNotifications } = require("../notify");

test("keeps notification secrets on the server and combines events", () => {
  const saved = mergeNotifications({
    discord: { enabled: true, webhook: " https://discord.test/hook/secret " },
    telegram: { token: "bot-secret", chatId: "42" },
    events: { imports: false }
  });
  const updated = mergeNotifications({ discord: { webhook: "" }, telegram: { chatId: "43" } }, saved);
  assert.equal(updated.discord.webhook, "https://discord.test/hook/secret");
  assert.deepEqual([updated.telegram.token, updated.telegram.chatId, updated.discord.enabled], ["bot-secret", "43", true]);
  assert.deepEqual([updated.events.imports, updated.events.downloads], [false, true]);
  assert.doesNotMatch(JSON.stringify(publicNotifications(updated)), /secret/);
  assert.equal(publicNotifications(updated).telegram.tokenConfigured, true);

  const text = formatMessage(new Map([["imports", Array.from({ length: 24 }, (_, index) => `Show E${index + 1}`)], ["playlist", ["Down"]]]));
  assert.match(text, /Not imported \(24\)/);
  assert.match(text, /and 14 more/);
  assert.equal(buildRequest("telegram", updated.telegram, "Hi").url, "https://api.telegram.org/botbot-secret/sendMessage");
  assert.deepEqual(JSON.parse(buildRequest("discord", updated.discord, "@everyone").body).allowed_mentions, { parse: [] });
  assert.throws(() => checkChannel("telegram", { token: "x", chatId: "" }), /Telegram/);
  assert.throws(() => checkChannel("ntfy", { url: "https://ntfy.sh/" }), /full ntfy address/);
});

test("survives restarts, provider outages, and low disk space", async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-reliability-"));
  const series = path.join(directory, "Series");
  const messages = [];
  const state = { online: true, empty: false };
  const source = http.createServer(async (request, response) => {
    if (request.url === "/topic") {
      let body = "";
      for await (const chunk of request) body += chunk;
      messages.push({ body, token: request.headers.authorization });
      return response.end("{}");
    }
    if (!state.online) return request.socket.destroy();
    const base = `http://127.0.0.1:${source.address().port}`;
    if (request.url === "/playlist.m3u") {
      return response.end(state.empty ? "" : `#EXTM3U
#EXTINF:-1 group-title="Movies",Good Movie (2026)
${base}/movie/1.ts
#EXTINF:-1 group-title="Movies",Missing Movie (2026)
${base}/movie/404.ts
#EXTINF:-1 group-title="Series",Show S01E01
${base}/series/2.ts`);
    }
    if (request.url.endsWith("404.ts")) response.writeHead(404);
    return response.end(Buffer.alloc(1000, 1));
  });
  await new Promise((resolve) => source.listen(0, "127.0.0.1", resolve));
  const address = `http://127.0.0.1:${source.address().port}`;
  let child;
  let port;
  let cookie = "";
  const launch = async () => {
    child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
      env: {
        ...process.env, PORT: "0", DATA_DIR: path.join(directory, "data"), DOWNLOAD_DIR: directory,
        MOVIES_DOWNLOAD_DIR: path.join(directory, "Movies"), SERIES_DOWNLOAD_DIR: series,
        M3U_URL: `${address}/playlist.m3u`, NOTIFICATION_DELAY_SECONDS: "0.1", CONNECTION_COOLDOWN_SECONDS: "0"
      },
      stdio: ["ignore", "pipe", "ignore"]
    });
    port = await new Promise((resolve, reject) => {
      child.once("exit", (code) => reject(new Error(`ReelFetch exited with ${code}`)));
      child.stdout.on("data", (chunk) => {
        const match = String(chunk).match(/localhost:(\d+)/);
        if (match) resolve(Number(match[1]));
      });
    });
  };
  const stop = async (signal) => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill(signal);
    await exited;
  };
  context.after(async () => {
    await stop("SIGKILL");
    source.closeAllConnections();
    await new Promise((resolve) => source.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const api = async (method, pathname, body) => {
    const response = await fetch(`http://127.0.0.1:${port}${pathname}`, { method, headers: { cookie }, body: body && JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  const eventually = async (check, label) => {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const value = await check();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Timed out: ${label}`);
  };
  const signIn = async (password) => {
    const page = await fetch(`http://127.0.0.1:${port}/auth/login`, { redirect: "manual" });
    const csrf = (await page.text()).match(/name="csrf" value="([^"]+)"/)[1];
    const response = await fetch(`http://127.0.0.1:${port}/auth/login`, {
      method: "POST",
      redirect: "manual",
      headers: { cookie: page.headers.get("set-cookie").split(";")[0] },
      body: new URLSearchParams({ username: "admin", password, csrf })
    });
    return response.headers.get("set-cookie").split(";")[0];
  };
  await launch();

  // Notifications: the token stays hidden, and a failed download is reported.
  const ntfy = { enabled: true, url: `${address}/topic`, token: "topic-secret" };
  assert.equal((await api("POST", "/api/notifications/test", { channel: "ntfy", config: ntfy })).status, 200);
  assert.equal(messages[0].token, "Bearer topic-secret");
  assert.equal((await api("PUT", "/api/settings", { notifications: { ntfy: { enabled: true } } })).status, 400);
  const saved = await api("PUT", "/api/settings", { notifications: { ntfy } });
  assert.doesNotMatch(JSON.stringify(saved.body), /topic-secret/);
  assert.equal(saved.body.signInAgain, false);
  const library = (await api("GET", "/api/library")).body.items;
  const add = async (title) => (await api("POST", "/api/queue", { mediaId: library.find((item) => item.title === title).id })).body.items[0].id;
  const job = async (id) => (await api("GET", "/api/queue")).body.items.find((item) => item.id === id);
  await add("Missing Movie (2026)");
  await eventually(() => messages.some(({ body }) => /Downloads failed\nMissing Movie \(2026\): Download failed with 404/.test(body)), "failure message");

  // Low disk space holds the queue without failing, and lets it go on later.
  await api("PUT", "/api/settings", { minFreeGb: 100000 });
  const held = await add("Good Movie (2026)");
  const hold = await eventually(async () => (await api("GET", "/api/queue")).body.holds[0], "hold");
  assert.deepEqual([hold.type, hold.title], ["movie", "Good Movie (2026)"]);
  assert.equal((await job(held)).status, "queued");
  await eventually(() => messages.some(({ body }) => /waiting for free disk space/.test(body)), "space message");
  await api("PUT", "/api/settings", { minFreeGb: 0 });
  await eventually(async () => (await job(held)).status === "completed", "download after hold");
  assert.deepEqual((await api("GET", "/api/queue")).body.holds, []);

  // Sessions survive a restart and other settings, but not a new sign-in mode.
  const forms = await api("PUT", "/api/settings", { authMode: "forms", basicUsername: "admin", basicPassword: "first-password" });
  assert.equal(forms.body.signInAgain, true);
  assert.equal((await api("GET", "/api/library")).status, 401);
  // The sign-in page can show the logo, and other files stay closed.
  const file = (name) => fetch(`http://127.0.0.1:${port}${name}`, { redirect: "manual" });
  assert.equal((await file("/logo.svg")).headers.get("content-type"), "image/svg+xml");
  assert.equal((await file("/favicon.png")).headers.get("content-type"), "image/png");
  assert.equal((await file("/app.js")).status, 302);
  cookie = await signIn("first-password");
  const other = await signIn("first-password");
  assert.equal(fs.readFileSync(path.join(directory, "data", "reelfetch.db-wal")).includes(cookie.split("=")[1]), false);
  assert.equal((await api("PUT", "/api/settings", { queueRetentionHours: 48 })).body.signInAgain, false);
  assert.equal((await api("GET", "/api/library")).status, 200);

  // A restart works from the saved playlist while the provider is down.
  state.online = false;
  await stop("SIGTERM");
  await launch();
  const offline = await api("GET", "/api/library");
  assert.equal(offline.status, 200);
  assert.equal(offline.body.items.length, 3);
  assert.ok(offline.body.meta.refreshedAt);
  assert.equal(fs.statSync(path.join(directory, "data", "playlist-cache.m3u.gz")).size > 0, true);
  state.online = true;
  state.empty = true;
  assert.equal((await api("POST", "/api/library/refresh")).status, 500);
  assert.equal((await api("GET", "/api/library")).body.items.length, 3);

  // A new password signs out the other browser only.
  assert.equal((await api("PUT", "/api/settings", { basicUsername: "admin", basicPassword: "second-password" })).body.signInAgain, false);
  assert.equal((await api("GET", "/api/library")).status, 200);
  cookie = other;
  assert.equal((await api("GET", "/api/library")).status, 401);
});
