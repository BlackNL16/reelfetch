const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseM3U,
  queryLibrary,
  relinkMonitoredMovies,
  classifyEntry,
  episodeInfo,
  sanitizeName,
  isAdultEntry,
  selectQueueItems,
  hashPassword,
  verifyPassword,
  mapGroupsToRole,
  resolveDownloadPath,
  normalizeMetadataTitle,
  titleSimilarity,
  metadataConfidence,
  metadataIdentity,
  sonarrWantedEpisodes,
  queueJobExpired,
  downloadKey,
  shouldQueueDownload,
  monitorInterval
} = require("../server");

test("parses movies and groups series while excluding live TV", () => {
  const playlist = `#EXTM3U
#EXTINF:-1 tvg-name="News Channel" group-title="Live TV",News Channel
http://example.test/live/1.ts
#EXTINF:-1 tvg-name="Example Movie (2024)" group-title="VOD Movies",Example Movie
http://example.test/movie/1.mp4
#EXTINF:-1 tvg-name="10,000 Example (2020)" tvg-logo="https://img.test/a,b.jpg" group-title="VOD Movies",10,000 Example (2020)
http://example.test/movie/2.mp4
#EXTINF:-1 tvg-name="Example Show S01E01" group-title="Series",Example Show S01E01
http://example.test/series/1.mkv
#EXTINF:-1 tvg-name="Example Show S01E02" group-title="Series",Example Show S01E02
http://example.test/series/2.mkv`;

  const result = parseM3U(playlist);
  assert.equal(result.length, 3);
  assert.equal(result.filter((item) => item.type === "movie").length, 2);
  assert.equal(result.find((item) => item.title.startsWith("10,000")).group, "VOD Movies");
  const show = result.find((item) => item.type === "series");
  assert.equal(show.title, "Example Show");
  assert.equal(show.episodeCount, 2);
  assert.deepEqual(show.seasons, [1]);
});

test("prefers a parenthesized release year over numbers in a movie title", () => {
  const result = parseM3U(`#EXTM3U
#EXTINF:-1 group-title="Movies",2001: A Space Odyssey (1968)
http://example.test/movie/space.mp4`);
  assert.equal(result[0].year, 1968);
});

test("classification is conservative about live entries", () => {
  assert.equal(classifyEntry("UK Live", "BBC One", "http://x/live/1.ts"), "live");
  assert.equal(classifyEntry("Movies", "A Film", "http://x/movie/1.ts"), "movie");
  assert.equal(classifyEntry("Shows", "A Show S02E03", "http://x/series/1.ts"), "series");
});

test("extracts episode markers and sanitizes filenames", () => {
  assert.deepEqual(episodeInfo("My Show S03E12"), { season: 3, episode: 12, seriesTitle: "My Show" });
  assert.equal(sanitizeName('Bad: Name? <2025>'), "Bad Name 2025");
});

test("detects adult content from groups and titles without broad false positives", () => {
  assert.equal(isAdultEntry("XXX Adults", "Example Title"), true);
  assert.equal(isAdultEntry("Movies", "18+ Collection"), true);
  assert.equal(isAdultEntry("Drama", "Sex Education"), false);
  assert.equal(isAdultEntry("Action", "The Adult in the Room"), false);
  assert.equal(isAdultEntry("Comedy", "Normal Movie"), false);
});

test("searches, filters, sorts, and pages the library", () => {
  const library = parseM3U(`#EXTM3U
#EXTINF:-1 group-title="Drama Movies",Amélie & Friends (2001)
http://example.test/movie/1.mp4
#EXTINF:-1 group-title="Drama Movies",Bright Harbor (2024)
http://example.test/movie/2.mp4
#EXTINF:-1 group-title="Action Movies",Harbor Chase (2010)
http://example.test/movie/3.mp4
#EXTINF:-1 group-title="Series",Harbor Town S01E01
http://example.test/series/4.mp4`);
  const query = (params) => queryLibrary(library, new URLSearchParams(params));
  const titles = (params) => query(params).items.map((item) => item.title);

  assert.equal(query({}).items.length, 4);
  assert.deepEqual(titles({ search: "amelie friends" }), ["Amélie & Friends (2001)"]);
  assert.deepEqual(titles({ search: "harbor", type: "movie", sort: "year" }), ["Bright Harbor (2024)", "Harbor Chase (2010)"]);
  assert.deepEqual(query({ search: "harbor", type: "movie" }).matches, { movie: 2, series: 1 });
  assert.deepEqual(query({ search: "harbor" }).counts, { movie: 3, series: 1 });
  assert.deepEqual(query({ type: "movie" }).groups, ["Action Movies", "Drama Movies"]);
  assert.deepEqual(titles({ group: "Drama Movies" }), ["Amélie & Friends (2001)", "Bright Harbor (2024)"]);
  assert.deepEqual([titles({ limit: "3" }).length, titles({ limit: "3", offset: "3" }).length, query({ limit: "3" }).total], [3, 1, 4]);
  assert.equal(titles({ limit: "-5", offset: "x" }).length, 4);
});

test("carries the adult flag onto grouped series", () => {
  const result = parseM3U(`#EXTM3U
#EXTINF:-1 group-title="XXX Series",Hidden Show S01E01
http://example.test/series/1.mkv
#EXTINF:-1 group-title="Series",Normal Show S01E01
http://example.test/series/2.mkv`);
  assert.equal(result.find((item) => item.title === "Hidden Show").isAdult, true);
  assert.equal(result.find((item) => item.title === "Normal Show").isAdult, false);
});

test("relinks monitored movies after the stream URL changes", () => {
  const playlist = (login, extra = "") => parseM3U(`#EXTM3U
#EXTINF:-1 group-title="Movies",Example Movie (2024)
http://example.test/movie/${login}/1.mkv
${extra}`);
  const duplicate = `#EXTINF:-1 group-title="Movies 4K",Example Movie (2024)
http://example.test/movie/new/2.mkv`;
  const item = { type: "movie", mediaId: playlist("old")[0].id, sourceTitle: "Example Movie (2024)", sourceYear: 2024 };
  assert.equal(relinkMonitoredMovies([item], playlist("old")), true);
  assert.equal(item.sourceFile, "1.mkv");
  assert.equal(relinkMonitoredMovies([item], playlist("old")), false);

  const changed = playlist("new", duplicate);
  assert.equal(relinkMonitoredMovies([item], changed), true);
  assert.equal(changed.find((movie) => movie.id === item.mediaId).items[0].url, "http://example.test/movie/new/1.mkv");

  const ambiguous = { type: "movie", mediaId: "gone", sourceTitle: "Example Movie (2024)", sourceYear: 2024 };
  assert.equal(relinkMonitoredMovies([ambiguous], changed), false);
  assert.equal(ambiguous.mediaId, "gone");
});

test("selects individual episodes before falling back to seasons", () => {
  const media = {
    type: "series",
    items: [
      { id: "s1e1", season: 1 },
      { id: "s1e2", season: 1 },
      { id: "s2e1", season: 2 }
    ]
  };
  assert.deepEqual(selectQueueItems(media, { episodeIds: ["s1e2"] }).map((item) => item.id), ["s1e2"]);
  assert.deepEqual(selectQueueItems(media, { seasonNumbers: [2] }).map((item) => item.id), ["s2e1"]);
  assert.equal(selectQueueItems(media).length, 3);
});

test("hashes and verifies basic authentication passwords", () => {
  const hash = hashPassword("correct horse battery staple");
  assert.notEqual(hash, "correct horse battery staple");
  assert.equal(verifyPassword("correct horse battery staple", hash), true);
  assert.equal(verifyPassword("wrong password", hash), false);
  assert.equal(verifyPassword("anything", "invalid"), false);
});

test("maps OIDC groups to ReelFetch roles with admin precedence", () => {
  const mapping = {
    adminGroup: "media-admins",
    userGroup: "media-users",
    unmatchedRole: "deny"
  };
  assert.equal(mapGroupsToRole(["media-users"], mapping), "user");
  assert.equal(mapGroupsToRole(["media-users", "media-admins"], mapping), "admin");
  assert.equal(mapGroupsToRole(["other"], mapping), null);
  assert.equal(mapGroupsToRole(["other"], { ...mapping, unmatchedRole: "user" }), "user");
});

test("resolves configurable download folders from the application directory", () => {
  assert.equal(resolveDownloadPath("downloads/Movies"), require("node:path").resolve(__dirname, "..", "downloads/Movies"));
  assert.equal(resolveDownloadPath("downloads/Series"), require("node:path").resolve(__dirname, "..", "downloads/Series"));
  assert.equal(resolveDownloadPath("/downloads/Movies"), require("node:path").resolve("/downloads/Movies"));
  assert.equal(resolveDownloadPath("/downloads/Series"), require("node:path").resolve("/downloads/Series"));
});

test("normalizes noisy provider titles for metadata matching", () => {
  assert.equal(normalizeMetadataTitle("1: Captain America: The First Avenger (2011) 4K HDR"), "captainamericathefirstavenger");
  assert.ok(titleSimilarity("[REC] (2007)", "REC") > 0.95);
  assert.ok(metadataConfidence(
    { title: "Three Amigos (1986)", year: 1986 },
    { title: "¡Three Amigos!", year: 1986 }
  ) > 0.95);
  assert.ok(metadataConfidence(
    { title: "De Mensen Die Rotterdam Kleur Geven", year: null },
    { title: "Van oude mensen, de dingen die voorbij gaan", year: 1975 }
  ) < 0.72);
});

test("creates stable download history keys independent of source URLs", () => {
  const series = { id: "one", type: "series", title: "Example Show" };
  assert.equal(
    downloadKey(series, { id: "old-url", title: "Example Show S01E02", season: 1, episode: 2 }),
    downloadKey(series, { id: "new-url", title: "Example Show S01E02", season: 1, episode: 2 })
  );
  assert.equal(
    downloadKey({ id: "movie", type: "movie", title: "Example Movie (2024)", year: 2024 }, { title: "Example Movie" }),
    "movie|examplemovie|2024"
  );
  const movie = (title) => downloadKey({ type: "movie", title, year: 2024 }, { title });
  assert.notEqual(movie("Сталкер (2024)"), movie("Солярис (2024)"));
});

test("requires an explicit override for completed or existing downloads", () => {
  assert.equal(shouldQueueDownload({ completed: true }), false);
  assert.equal(shouldQueueDownload({ existing: true }), false);
  assert.equal(shouldQueueDownload({ force: true, completed: true, existing: true }), true);
  assert.equal(shouldQueueDownload({ force: true, active: true, completed: true }), false);
});

test("uses stable provider identities for manual metadata matches", () => {
  assert.equal(metadataIdentity("movie", { tmdbId: 123, tvdbId: 456 }), "movie:123");
  assert.equal(metadataIdentity("series", { tmdbId: 123, tvdbId: 456 }), "series:456");
  assert.equal(metadataIdentity("movie", {}), null);
});

test("selects only aired, monitored, missing Sonarr episodes", () => {
  const now = Date.parse("2026-06-13T12:00:00Z");
  const episodes = [
    { seasonNumber: 1, episodeNumber: 1, monitored: true, hasFile: false, airDateUtc: "2026-06-12T12:00:00Z" },
    { seasonNumber: 1, episodeNumber: 2, monitored: false, hasFile: false, airDateUtc: "2026-06-12T12:00:00Z" },
    { seasonNumber: 1, episodeNumber: 3, monitored: true, hasFile: true, airDateUtc: "2026-06-12T12:00:00Z" },
    { seasonNumber: 1, episodeNumber: 4, monitored: true, hasFile: false, airDateUtc: "2026-06-14T12:00:00Z" },
    { seasonNumber: 0, episodeNumber: 1, monitored: true, hasFile: false, airDateUtc: "2026-06-12T12:00:00Z" }
  ];
  assert.deepEqual(sonarrWantedEpisodes(episodes, now), ["1:1"]);
});

test("expires only finished queue entries after the configured retention", () => {
  const now = Date.parse("2026-06-13T12:00:00Z");
  assert.equal(queueJobExpired({ status: "completed", completedAt: "2026-06-12T11:59:59Z" }, now, 24), true);
  assert.equal(queueJobExpired({ status: "failed", finishedAt: "2026-06-13T11:00:00Z" }, now, 24), false);
  assert.equal(queueJobExpired({ status: "downloading", createdAt: "2026-06-01T00:00:00Z" }, now, 1), false);
});

test("normalizes the background monitoring interval", () => {
  assert.equal(monitorInterval(undefined, 15), 15);
  assert.equal(monitorInterval(1, 15), 5);
  assert.equal(monitorInterval(30, 15), 30);
  assert.equal(monitorInterval(5000, 15), 1440);
});
