const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const SIZE = 6 * 1024 * 1024;
const CHUNK = 128 * 1024;

// Bytes depend on their position, so a wrong offset corrupts the comparison.
function content(seed) {
  const buffer = Buffer.alloc(SIZE);
  for (let index = 0; index < SIZE; index += 4) buffer.writeUInt32LE((index * 31 + seed) >>> 0, index);
  return buffer;
}

async function start(context, env = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "reelfetch-queue-"));
  const source = { ranges: true, etag: '"one"', body: content(1), slow: true, requests: [], dropAfter: 0, limit: 0, lingering: 300, open: [] };
  const server = http.createServer((request, response) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    if (request.url === "/playlist.m3u") {
      return response.end(["#EXTM3U",
        `#EXTINF:-1 group-title="Movies",Movie One (2026)\n${base}/movie/1.ts`,
        `#EXTINF:-1 group-title="Movies",Movie Two (2026)\n${base}/movie/2.ts`,
        ...[1, 2, 3].map((episode) => `#EXTINF:-1 group-title="Series",Show S01E0${episode}\n${base}/series/${episode}.ts`),
        ...[21, 22].map((id) => `#EXTINF:-1 group-title="Series",Listed Twice S01E01\n${base}/series/${id}.ts`)
      ].join("\n"));
    }
    source.requests.push({ url: request.url, range: request.headers.range || null });
    const match = (request.headers.range || "").match(/^bytes=(\d+)-$/);
    const validator = request.headers["if-range"];
    const partial = source.ranges && match && (!validator || validator === source.etag);
    let position = partial ? Number(match[1]) : 0;
    const headers = { "content-length": SIZE - position };
    if (source.etag) headers.etag = source.etag;
    if (partial) headers["content-range"] = `bytes ${position}-${SIZE - 1}/${SIZE}`;
    response.writeHead(partial ? 206 : 200, headers);
    const { body, slow, dropAfter } = source;
    // Like a provider that counts a closed connection for a little longer, and
    // drops the oldest one when there are too many.
    source.open.push(response);
    response.on("close", () => setTimeout(() => source.open.splice(source.open.indexOf(response), 1), source.lingering));
    if (source.limit && source.open.length > source.limit) source.open.find((item) => !item.destroyed)?.destroy();
    const timer = setInterval(() => {
      if (dropAfter && position >= dropAfter) return response.destroy();
      response.write(body.subarray(position, position + (slow ? CHUNK : SIZE)));
      position += slow ? CHUNK : SIZE;
      if (position >= SIZE) {
        clearInterval(timer);
        response.end();
      }
    }, 25);
    response.on("close", () => clearInterval(timer));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  const app = { directory, source, child: null, port: null };
  app.launch = async () => {
    app.child = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
      env: {
        ...process.env, PORT: "0", MAX_CONCURRENT_DOWNLOADS: "1", CONNECTION_COOLDOWN_SECONDS: "0", DOWNLOAD_RETRY_SECONDS: "0.1,0.1", DATA_DIR: path.join(directory, "data"),
        DOWNLOAD_DIR: directory, MOVIES_DOWNLOAD_DIR: path.join(directory, "Movies"),
        SERIES_DOWNLOAD_DIR: path.join(directory, "Series"),
        M3U_URL: `http://127.0.0.1:${server.address().port}/playlist.m3u`,
        ...env
      },
      stdio: ["ignore", "pipe", "ignore"]
    });
    app.port = await new Promise((resolve, reject) => {
      app.child.once("exit", (code) => reject(new Error(`ReelFetch exited with ${code}`)));
      app.child.stdout.on("data", (chunk) => {
        const match = String(chunk).match(/localhost:(\d+)/);
        if (match) resolve(Number(match[1]));
      });
    });
  };
  app.stop = async (signal) => {
    if (app.child.exitCode !== null || app.child.signalCode !== null) return;
    const exited = new Promise((resolve) => app.child.once("exit", resolve));
    app.child.kill(signal);
    await exited;
  };
  app.api = async (method, pathname, body) => {
    const response = await fetch(`http://127.0.0.1:${app.port}${pathname}`, { method, body: body && JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  app.action = (body) => app.api("POST", "/api/queue/actions", body);
  app.queue = async () => (await app.api("GET", "/api/queue")).body.items;
  app.add = async (title) => {
    const media = (await app.api("GET", "/api/library")).body.items.find((item) => item.title === title);
    const selection = media.type === "series" ? { seasons: [1] } : {};
    return (await app.api("POST", "/api/queue", { mediaId: media.id, ...selection })).body.items;
  };
  app.until = async (id, check) => {
    for (let attempt = 0; attempt < 400; attempt += 1) {
      const job = (await app.queue()).find((item) => item.id === id);
      if (check(job)) return job;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Timed out: ${JSON.stringify((await app.queue()).find((item) => item.id === id))}`);
  };
  app.file = (name) => path.join(directory, "Movies", name);
  // The partial file on disk, not the progress counter, decides the resume point.
  app.partial = async (id, bytes = 3 * 1024 * 1024) => {
    for (let attempt = 0; attempt < 400; attempt += 1) {
      if (fs.statSync(app.file("Movie One (2026).ts.part"), { throwIfNoEntry: false })?.size >= bytes) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(`No partial file: ${JSON.stringify((await app.queue()).find((item) => item.id === id))}`);
  };
  context.after(async () => {
    await app.stop("SIGKILL");
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  await app.launch();
  return app;
}

function offsets(app) {
  return app.source.requests.filter((request) => request.url === "/movie/1.ts")
    .map((request) => request.range && Number(request.range.match(/\d+/)[0]));
}

test("pauses and resumes a download from the partial file", async (context) => {
  const app = await start(context);
  const [job] = await app.add("Movie One (2026)");
  await app.partial(job.id);
  assert.equal((await app.action({ action: "pause", ids: [job.id] })).body.changed, 1);
  const paused = await app.until(job.id, (item) => item.status === "paused");
  assert.ok(paused.downloadedBytes > 0);
  assert.equal("resume" in paused, false);
  assert.equal((await app.api("POST", "/api/queue", { mediaId: job.mediaId })).status, 500);
  await app.action({ action: "resume", ids: [job.id] });
  const done = await app.until(job.id, (item) => item.status === "completed");
  assert.equal(done.downloadedBytes, SIZE);
  assert.ok(offsets(app)[1] > 0);
  assert.ok(fs.readFileSync(app.file("Movie One (2026).ts")).equals(app.source.body));
});

for (const signal of ["SIGTERM", "SIGKILL"]) {
  test(`continues a download after ${signal}`, async (context) => {
    const app = await start(context);
    const [job] = await app.add("Movie One (2026)");
    await app.partial(job.id);
    await app.stop(signal);
    await app.launch();
    await app.until(job.id, (item) => item.status === "completed");
    assert.ok(offsets(app)[1] > 0);
    assert.ok(fs.readFileSync(app.file("Movie One (2026).ts")).equals(app.source.body));
  });
}

test("starts over when the file changed or ranges are unsupported", async (context) => {
  const app = await start(context);
  const [job] = await app.add("Movie One (2026)");
  await app.partial(job.id);
  await app.action({ action: "pause", ids: [job.id] });
  await app.until(job.id, (item) => item.status === "paused");
  app.source.body = content(2);
  app.source.etag = '"two"';
  await app.action({ action: "resume", all: true });
  await app.partial(job.id);
  await app.until(job.id, (item) => item.downloadedBytes > 0);
  await app.action({ action: "pause", ids: [job.id] });
  await app.until(job.id, (item) => item.status === "paused");
  app.source.ranges = false;
  await app.action({ action: "resume", all: true });
  await app.until(job.id, (item) => item.status === "completed");
  assert.ok(fs.readFileSync(app.file("Movie One (2026).ts")).equals(content(2)));
});

test("cancelling one download leaves the other alone when connections are limited", async (context) => {
  const app = await start(context, { MAX_CONCURRENT_DOWNLOADS: "2", CONNECTION_COOLDOWN_SECONDS: "0.6" });
  app.source.limit = 2;
  const [first] = await app.add("Movie One (2026)");
  const [second] = await app.add("Movie Two (2026)");
  const [third] = await app.add("Show");
  await app.partial(first.id);
  await app.action({ action: "cancel", ids: [second.id] });
  await app.until(third.id, (item) => item.status === "downloading" && item.downloadedBytes > 0);
  await app.until(first.id, (item) => item.status === "completed");
  assert.deepEqual(offsets(app), [null]);
  assert.equal((await app.queue()).find((item) => item.id === second.id).status, "cancelled");
});

test("reconnects by itself when the connection drops", async (context) => {
  const app = await start(context);
  const [job] = await app.add("Movie One (2026)");
  await app.partial(job.id);
  app.source.open.at(-1).destroy();
  await app.until(job.id, (item) => item.status === "completed");
  assert.ok(offsets(app)[1] > 0);
  assert.ok(fs.readFileSync(app.file("Movie One (2026).ts")).equals(app.source.body));
});

test("retries a dropped download and removes the partial file on cancel", async (context) => {
  const app = await start(context);
  app.source.dropAfter = 4 * 1024 * 1024;
  const [job] = await app.add("Movie One (2026)");
  const failed = await app.until(job.id, (item) => item.status === "failed");
  assert.ok(failed.error);
  assert.equal(offsets(app).length, 3);
  app.source.dropAfter = 0;
  assert.equal((await app.action({ action: "retry", ids: [job.id] })).body.changed, 1);
  await app.until(job.id, (item) => item.status === "completed");
  assert.ok(offsets(app)[3] > 0);
  assert.ok(fs.readFileSync(app.file("Movie One (2026).ts")).equals(app.source.body));

  const library = async (query) => (await app.api("GET", `/api/library?${query}`)).body;
  const one = (await library("search=movie+one")).items[0];
  assert.equal(one.downloadedCount, 1);
  assert.equal((await app.api("GET", `/api/library/${one.id}`)).body.item.items[0].downloaded, true);
  const hidden = await library("hide=downloaded&type=movie");
  assert.deepEqual(hidden.items.map((item) => item.title), ["Movie Two (2026)"]);
  assert.deepEqual([hidden.total, hidden.counts.movie], [1, 2]);

  await app.api("DELETE", "/api/queue/finished?status=failed");
  assert.equal((await app.queue()).length, 1);
  await app.api("DELETE", "/api/queue/finished?status=completed,cancelled");
  assert.equal((await app.queue()).length, 0);

  const [second] = await app.add("Movie Two (2026)");
  await app.until(second.id, (item) => item.downloadedBytes > 0);
  await app.action({ action: "pause", ids: [second.id] });
  await app.until(second.id, (item) => item.status === "paused");
  assert.ok(fs.existsSync(app.file("Movie Two (2026).ts.part")));
  await app.action({ action: "cancel", ids: [second.id] });
  assert.equal((await app.queue()).some((item) => item.id === second.id), false);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(fs.existsSync(app.file("Movie Two (2026).ts.part")), false);
});

test("orders and cancels waiting jobs in groups", async (context) => {
  const app = await start(context);
  const [first] = await app.add("Movie One (2026)");
  const [second] = await app.add("Movie Two (2026)");
  const episodes = await app.add("Show");
  assert.equal(episodes.length, 3);
  const waiting = async () => (await app.queue()).filter((item) => item.status !== "downloading").map((item) => item.id);

  assert.equal((await app.action({ action: "pause", all: true, waitingOnly: true })).body.changed, 4);
  assert.equal((await app.action({ action: "top", mediaId: episodes[0].mediaId })).body.changed, 3);
  assert.deepEqual(await waiting(), [...episodes.map((item) => item.id), second.id]);
  await app.stop("SIGTERM");
  await app.launch();
  assert.deepEqual((await app.queue()).map((item) => item.id).filter((id) => id !== first.id), [...episodes.map((item) => item.id), second.id]);

  assert.equal((await app.action({ action: "cancel", mediaId: episodes[0].mediaId })).body.changed, 3);
  assert.deepEqual((await app.queue()).map((item) => item.id).sort(), [first.id, second.id].sort());
  assert.equal((await app.action({ action: "cancel", all: true, waitingOnly: true })).body.changed, 1);
  assert.equal((await app.queue()).length, 1);
  assert.equal((await app.action({ action: "explode", all: true })).status, 400);
  assert.equal((await app.action({ action: "cancel" })).status, 400);
});

test("an episode that is listed twice is downloaded once", async (context) => {
  const app = await startApp(context);
  const [job, ...others] = await app.add("Listed Twice");
  assert.equal(others.length, 0);
  // The other copy would write to the same file while this one is waiting.
  const { items } = (await app.api("GET", `/api/library/${job.mediaId}`)).body.item;
  assert.equal(items.length, 2);
  for (const { id } of items) {
    assert.equal((await app.api("POST", "/api/queue", { mediaId: job.mediaId, episodeIds: [id] })).status, 500);
  }
});
