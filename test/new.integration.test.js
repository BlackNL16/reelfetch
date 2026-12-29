const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { dailyMessageDate, mergeNotifications } = require("../notify");

test("sends the daily message by the clock of the person who set it", () => {
  const { daily, events } = mergeNotifications({ daily: { hour: 18, timeZone: "Europe/Amsterdam" } });
  assert.equal(events.added, false);
  assert.equal(dailyMessageDate(daily, Date.UTC(2026, 6, 1, 15, 59)), null);
  assert.equal(dailyMessageDate(daily, Date.UTC(2026, 6, 1, 16, 0)), "2026-07-01");
  assert.equal(dailyMessageDate({ hour: 0, timeZone: "Europe/Amsterdam" }, Date.UTC(2026, 11, 31, 23, 30)), "2027-01-01");
  assert.deepEqual(mergeNotifications({ daily: { hour: 99, timeZone: "Nowhere" } }).daily, { hour: 18, timeZone: "UTC" });
});

test("shows what is new and leaves out hidden groups", async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-new-"));
  const messages = [];
  const line = (group, title, id) => `#EXTINF:-1 group-title="${group}",${title}\n${address}/${/S\d/.test(title) ? "series" : "movie"}/u/p/${id}.mkv`;
  let entries = [];
  const source = http.createServer(async (request, response) => {
    if (request.url === "/topic") {
      let body = "";
      for await (const chunk of request) body += chunk;
      messages.push(body);
    }
    response.end(["#EXTM3U", ...entries].join("\n"));
  });
  await new Promise((resolve) => source.listen(0, "127.0.0.1", resolve));
  const address = `http://127.0.0.1:${source.address().port}`;
  entries = [line("Drama", "Old Movie (2020)", 1), line("Drama", "Other Movie (2020)", 2), line("Sports", "Match (2020)", 3), line("Netflix", "Show S01E01", 4), line("Netflix", "Show S01E02", 5)];
  let child;
  let port;
  const launch = async () => {
    child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
      env: {
        ...process.env, PORT: "0", DATA_DIR: path.join(directory, "data"), DOWNLOAD_DIR: directory,
        MOVIES_DOWNLOAD_DIR: path.join(directory, "Movies"), SERIES_DOWNLOAD_DIR: path.join(directory, "Series"),
        M3U_URL: `${address}/playlist.m3u`, NOTIFICATION_DELAY_SECONDS: "0.1"
      },
      stdio: ["ignore", "pipe", "ignore"]
    });
    port = await new Promise((resolve) => child.stdout.on("data", (chunk) => {
      const match = String(chunk).match(/localhost:(\d+)/);
      if (match) resolve(Number(match[1]));
    }));
  };
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGKILL");
    await exited;
  };
  context.after(async () => {
    await stop();
    source.closeAllConnections();
    await new Promise((resolve) => source.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const api = async (method, pathname, body) => (await fetch(`http://127.0.0.1:${port}${pathname}`, { method, body: body && JSON.stringify(body) })).json();
  const added = async () => (await api("GET", "/api/library?new=1&sort=added")).items;

  // Everything that is already there is the starting point.
  await launch();
  await api("POST", "/api/library/refresh");
  assert.deepEqual(await added(), []);

  entries.push(line("Netflix", "Show S01E03", 6), line("Drama", "Fresh Movie (2026)", 7), line("Sports", "New Match (2026)", 8));
  await api("PUT", "/api/settings", {
    hiddenGroups: ["Sports"],
    notifications: { ntfy: { enabled: true, url: `${address}/topic` }, events: { added: true }, daily: { hour: 0, timeZone: "UTC" } }
  });
  await api("POST", "/api/library/refresh");
  const items = await added();
  assert.deepEqual(items.map((item) => item.title).sort(), ["Fresh Movie (2026)", "Show"]);
  const show = items.find((item) => item.title === "Show");
  assert.equal(show.newCount, 1);
  assert.deepEqual((await api("GET", `/api/library/${show.id}`)).item.items.map((item) => item.isNew), [false, false, true]);
  assert.equal((await api("GET", "/api/new-titles?since=0")).count, 2);
  assert.equal((await api("GET", `/api/new-titles?since=${show.addedAt}`)).count, 0);

  // Hidden groups are left out of the library, but can be turned on again.
  const library = await api("GET", "/api/library?search=match");
  assert.equal(library.total, 0);
  assert.ok(!library.groups.includes("Sports"));
  assert.deepEqual((await api("GET", "/api/groups")).items.find((group) => group.name === "Sports"), { name: "Sports", movie: 2, series: 0 });

  // One message a day, without the hidden group.
  for (let attempt = 0; attempt < 100 && !messages.length; attempt += 1) await new Promise((resolve) => setTimeout(resolve, 25));
  assert.match(messages[0], /New in the playlist \(2\)/);
  assert.match(messages[0], /Show: 1 episode$/m);
  assert.doesNotMatch(messages[0], /Match/);
  await api("POST", "/api/library/refresh");
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(messages.length, 1);

  // Both survive a restart, also when another setting is saved.
  await stop();
  await launch();
  await api("PUT", "/api/settings", { minFreeGb: 1 });
  assert.equal((await api("GET", "/api/settings")).hiddenGroups[0], "Sports");
  assert.equal((await added()).length, 2);
});
