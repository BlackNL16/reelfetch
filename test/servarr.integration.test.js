const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { findEntry, remotePath } = require("../servarr");

test("matches library entries only when the title is unambiguous", () => {
  const series = [
    { id: 1, title: "Frasier", year: 1993, tvdbId: 77811 },
    { id: 2, title: "Frasier (2023)", year: 2023, tvdbId: 416741, alternateTitles: [{ title: "Frasier" }] },
    { id: 3, title: "Money Heist", year: 2017, tvdbId: 327417, alternateTitles: [{ title: "La Casa de Papel" }] }
  ];
  const id = (type, entries, wanted) => findEntry(type, entries, wanted)?.id;
  assert.equal(id("series", series, { title: "Frasier" }), 1);
  assert.equal(id("series", series, { title: "Frasier (2023)", year: 2023 }), 2);
  assert.equal(id("series", series, { title: "La casa de papel" }), 3);
  assert.equal(id("series", series, { title: "Frasier", providerId: 416741 }), 2);
  assert.equal(id("series", series, { title: "Frasier", providerId: 999 }), undefined);
  const movies = [{ id: 1, title: "Dune", year: 1984 }, { id: 2, title: "Dune", year: 2021 }, { id: 3, title: "Léon", year: 1994 }];
  assert.equal(id("movie", movies, { title: "Dune (2021)", year: 2021 }), 2);
  assert.equal(id("movie", movies, { title: "Dune" }), undefined);
  assert.equal(id("movie", movies, { title: "Leon (1995)", year: 1995 }), 3);

  // Titles and posters the way playlists write them.
  const poster = (size, name) => `https://image.tmdb.org/t/p/${size}/${name}.jpg`;
  const library = [
    { id: 1, title: "Iron Man", year: 2008 },
    { id: 2, title: "Aladdin", year: 2019 },
    { id: 3, title: "A Star Is Born", year: 2018, images: [{ coverType: "poster", remoteUrl: poster("original", "abc123") }] },
    { id: 4, title: "24: Legacy", year: 2017 }
  ];
  assert.equal(id("movie", library, { title: "3: Iron Man (2008) 4K HDR", year: 2008 }), 1);
  assert.equal(id("movie", library, { title: "Aladdin (2019)(NL en ENG Gesproken)", year: 2019 }), 2);
  assert.equal(id("movie", library, { title: "24: Legacy (2017)", year: 2017 }), 4);
  assert.equal(id("movie", library, { title: "A Star Is Born", poster: poster("w600_and_h900_bestv2", "abc123") }), 3);
  assert.equal(id("movie", library, { title: "A Star Is Born", poster: poster("w500", "other") }), undefined);
  assert.equal(id("movie", library, { title: "Another Title", poster: poster("w500", "abc123") }), undefined);
  const shows = [{ id: 1, title: "Baptiste", year: 2019 }, { id: 2, title: "1923", year: 2022 }, { id: 3, title: "Medisch Centrum West", year: 2024 }, { id: 4, title: "Bluey", year: 2018 }];
  assert.equal(id("series", shows, { title: "Bluey (NL en ENG Gesproken)" }), 4);
  assert.equal(id("series", shows, { title: "Baptiste - 2019", year: 2019 }), 1);
  assert.equal(id("series", shows, { title: "1923", year: null }), 2);
  assert.equal(id("series", shows, { title: "Medisch Centrum West 2024", year: 2024 }), 3);
});

test("translates paths for Sonarr and Radarr", () => {
  assert.equal(remotePath("Show/Season 01/a.mkv", "/downloads/Series", "", path.posix), "/downloads/Series/Show/Season 01/a.mkv");
  assert.equal(remotePath("Show/a.mkv", "/downloads/Series", "/data/iptv/", path.posix), "/data/iptv/Show/a.mkv");
  assert.equal(remotePath("Show/a.mkv", "/downloads/Series", "D:\\iptv\\", path.posix), "D:\\iptv\\Show\\a.mkv");
  assert.throws(() => remotePath("../a.mkv", "/downloads/Series", "/data", path.posix));
});

// Follows the behaviour of ManualImportController and ManualImportService.
function fakeSonarr(library) {
  const files = new Map();
  const state = { requests: 0, offline: false, imports: [], rejections: [], root: null };
  state.take = (id) => files.set(id, files.size + 1);
  const local = (remote) => remote.replace("/tv-in", state.root);
  const episode = (number) => ({
    id: 100 + number, seasonNumber: 1, episodeNumber: number, hasFile: files.has(100 + number), episodeFileId: files.get(100 + number) || 0
  });
  const server = http.createServer(async (request, response) => {
    if (state.offline) return request.socket.destroy();
    state.requests += 1;
    const url = new URL(request.url, "http://localhost");
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null;
    const reply = (value, status = 200) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(value));
    };
    if (request.headers["x-api-key"] !== "right-key") return reply({ error: "Unauthorized" }, 401);
    if (url.pathname === "/api/v3/system/status") return reply({ appName: "Sonarr", version: "4.0.0" });
    if (url.pathname === "/api/v3/filesystem") {
      const folder = local(url.searchParams.get("path"));
      return reply({ files: fs.existsSync(folder) ? fs.readdirSync(folder).map((name) => ({ name })) : [] });
    }
    if (url.pathname === "/api/v3/series") return reply([{ id: 7, title: "Show", year: 2020, tvdbId: 55 }]);
    if (url.pathname === "/api/v3/episode") return reply([1, 2, 3, 4, 5].map(episode));
    if (url.pathname === "/api/v3/manualimport" && request.method === "GET") {
      const target = url.searchParams.get("folder");
      if (!target.startsWith("/tv-in/") || !fs.existsSync(local(target))) return reply([]);
      const found = fs.statSync(local(target)).isDirectory()
        ? fs.readdirSync(local(target)).filter((name) => !name.includes("E04")).map((name) => `${target}/${name}`)
        : [target];
      return reply(found.map((file) => ({ id: 1, path: file, quality: { quality: { id: 9 } }, languages: [{ id: 1 }], rejections: [{ reason: "Unknown Series" }] })));
    }
    if (url.pathname === "/api/v3/manualimport") {
      assert.deepEqual([body[0].seriesId, body[0].seasonNumber], [7, 1]);
      return reply(body.map((item) => ({ ...item, rejections: state.rejections.map((reason) => ({ reason })) })));
    }
    if (url.pathname === "/api/v3/command" && request.method === "POST") {
      state.imports.push(body);
      for (const file of body.files) {
        fs.renameSync(local(file.path), path.join(library, `${file.episodeIds[0]}.ts`));
        files.set(file.episodeIds[0], files.size + 1);
      }
      return reply({ id: 3, status: "queued" });
    }
    if (url.pathname === "/api/v3/command/3") return reply({ id: 3, status: "completed" });
    return reply({}, 404);
  });
  return { server, state };
}

test("hands finished episodes to Sonarr and reports the outcome", async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-servarr-"));
  const library = path.join(directory, "library");
  const series = path.join(directory, "Series");
  fs.mkdirSync(library);
  const sonarr = fakeSonarr(library);
  sonarr.state.root = series;
  const source = http.createServer((request, response) => {
    if (request.url !== "/playlist.m3u") return response.end(Buffer.alloc(1000, 5));
    const base = `http://127.0.0.1:${source.address().port}`;
    const line = (title, id) => `#EXTINF:-1 group-title="Series",${title}\n${base}/series/${id}.ts`;
    response.end(["#EXTM3U", line("Show S01E01", 1), ...[2, 3, 4, 5].map((id) => line(`Show S01E0${id}`, id)), line("Show S01E09", 9), line("Other Show S01E01", 44)].join("\n"));
  });
  for (const server of [sonarr.server, source]) await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let child;
  let port;
  const launch = async () => {
    child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
      env: {
        ...process.env, PORT: "0", DATA_DIR: path.join(directory, "data"), DOWNLOAD_DIR: directory,
        MOVIES_DOWNLOAD_DIR: path.join(directory, "Movies"), SERIES_DOWNLOAD_DIR: series,
        M3U_URL: `http://127.0.0.1:${source.address().port}/playlist.m3u`
      },
      stdio: ["ignore", "pipe", "ignore"]
    });
    port = await new Promise((resolve) => child.stdout.on("data", (chunk) => {
      const match = String(chunk).match(/localhost:(\d+)/);
      if (match) resolve(Number(match[1]));
    }));
  };
  const stop = async (signal) => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill(signal);
    await exited;
  };
  context.after(async () => {
    await stop("SIGKILL");
    for (const server of [sonarr.server, source]) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    fs.rmSync(directory, { recursive: true, force: true });
  });
  await launch();
  const api = async (method, pathname, body) => {
    const response = await fetch(`http://127.0.0.1:${port}${pathname}`, { method, body: body && JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  const url = `http://127.0.0.1:${sonarr.server.address().port}`;
  const items = (await api("GET", "/api/library")).body.items;
  const details = (await api("GET", `/api/library/${items.find((item) => item.title === "Show").id}`)).body.item;
  const add = async (mediaId, number) => {
    const file = details.items.find((item) => item.episode === number);
    return (await api("POST", "/api/queue", { mediaId, episodeIds: file && mediaId === details.id ? [file.id] : [] })).body.items[0].id;
  };
  const until = async (id, status) => {
    let job;
    for (let attempt = 0; attempt < 200; attempt += 1) {
      job = (await api("GET", "/api/queue")).body.items.find((item) => item.id === id);
      if (job.status === "completed" && job.importStatus === status) return job;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Expected ${status}: ${JSON.stringify(job)}`);
  };

  const check = (extra) => api("POST", "/api/servarr/test", { type: "series", url, apiKey: "right-key", path: "/tv-in", ...extra });
  assert.deepEqual((await check()).body, { version: "4.0.0", folder: "/tv-in", shared: true });
  assert.equal((await check({ path: "/elsewhere" })).body.shared, false);
  assert.match((await check({ apiKey: "wrong" })).body.error, /API key/);
  assert.match((await check({ type: "movie" })).body.error, /not Radarr/);
  assert.equal(fs.readdirSync(series).length, 0);

  // Importing by hand works without the automatic setting.
  const first = await add(details.id, 1);
  assert.equal((await until(first, undefined)).canImport, false);
  await api("PUT", "/api/settings", { sonarrUrl: url, sonarrApiKey: "right-key", sonarrPath: "/tv-in" });
  assert.equal((await until(first, undefined)).canImport, true);
  assert.equal((await api("POST", "/api/queue/actions", { action: "import", all: true })).body.changed, 1);
  await until(first, "imported");
  assert.deepEqual([sonarr.state.imports[0].name, sonarr.state.imports[0].importMode], ["ManualImport", "move"]);
  assert.deepEqual(sonarr.state.imports[0].files[0].episodeIds, [101]);
  assert.ok(fs.existsSync(path.join(library, "101.ts")));

  await api("PUT", "/api/settings", { sonarrImport: true });
  sonarr.state.rejections = ["Not an upgrade for existing episode file(s)"];
  const second = await add(details.id, 2);
  assert.match((await until(second, "rejected")).importMessage, /Not an upgrade/);
  assert.equal(sonarr.state.imports.length, 1);
  await until(await add(details.id, 9), "skipped");
  await until(await add(items.find((item) => item.title === "Other Show").id), "skipped");

  // An outage waits instead of failing, and is picked up after a restart.
  sonarr.state.offline = true;
  sonarr.state.rejections = [];
  await api("POST", "/api/queue/actions", { action: "import", ids: [second] });
  assert.match((await until(second, "waiting")).importMessage, /Could not reach Sonarr/);
  await api("DELETE", "/api/queue/finished");
  assert.deepEqual((await api("GET", "/api/queue")).body.items.map((item) => item.id), [second]);
  await stop("SIGTERM");
  sonarr.state.offline = false;
  await launch();
  await until(second, "imported");
  assert.ok(fs.existsSync(path.join(library, "102.ts")));

  // A season is one command, and files that Sonarr already took are recognised.
  await api("PUT", "/api/settings", { sonarrImport: false });
  const ids = [];
  for (const number of [3, 4, 5]) ids.push(await add(details.id, number));
  for (const id of ids) await until(id, undefined);
  fs.renameSync(path.join(series, "Show", "Season 01", "S01E05 - Show S01E05.ts"), path.join(library, "105.ts"));
  sonarr.state.take(105);
  fs.rmSync(path.join(series, "Show", "Season 01", "S01E09 - Show S01E09.ts"));
  sonarr.state.requests = 0;
  const commands = sonarr.state.imports.length;
  await api("POST", "/api/queue/actions", { action: "import", all: true });
  await until(ids[0], "imported");
  await until(ids[1], "imported");
  await until(ids[2], "present");
  assert.equal(sonarr.state.imports.length, commands + 1);
  assert.deepEqual(sonarr.state.imports.at(-1).files.map((file) => file.episodeIds[0]), [103, 104]);
  assert.ok(sonarr.state.requests <= 9, `${sonarr.state.requests} requests`);

  // The emptied season and series folders are gone, and the download folder stays.
  for (let attempt = 0; attempt < 100 && fs.existsSync(path.join(series, "Show")); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(fs.existsSync(path.join(series, "Show")), false);
  assert.ok(fs.existsSync(series));
});
