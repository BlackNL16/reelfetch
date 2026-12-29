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
  markAdded,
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
  const xtream = "http://x:8080";
  assert.equal(classifyEntry("Comedy", "The Truman Show (1998)", `${xtream}/movie/user/pass/1.mkv`), "movie");
  assert.equal(classifyEntry("Thriller", "10x10 (2018)", `${xtream}/movie/user/pass/2.mkv`), "movie");
  assert.equal(classifyEntry("MotoGP", "MotoGp S2026 E14", `${xtream}/movie/user/pass/3.mkv`), "series");
  assert.equal(classifyEntry("Netflix", "No Marker", `${xtream}/series/user/pass/4.mkv`), "series");
  assert.equal(classifyEntry("Spanje", "A3 Series HD", `${xtream}/user/pass/5`, { typedAddresses: true }), "live");
  assert.equal(classifyEntry("Sky Cinema", "Movies 24/7", `${xtream}/user/pass/6.ts`, { typedAddresses: true }), "live");
  assert.equal(classifyEntry("KERSTFILMS", "A Film", "http://x/files/7.ts"), "movie");
  assert.equal(classifyEntry("KINDERSERIES", "Iets", "http://x/files/8.mp4"), "series");
});

test("extracts episode markers and sanitizes filenames", () => {
  const read = (title) => {
    const info = episodeInfo(title);
    return info && [info.seriesTitle, info.season, info.episode];
  };
  assert.deepEqual(read("My Show S03E12"), ["My Show", 3, 12]);
  assert.deepEqual(read("F1 1994-2017 S1996 E02"), ["F1 1994-2017", 1996, 2]);
  assert.deepEqual(read("F1 Races 2025 S2025 E100"), ["F1 Races", 2025, 100]);
  assert.deepEqual(read("Wie is de Mol? S2025 E03"), ["Wie is de Mol?", 2025, 3]);
  assert.deepEqual(read("NL | My Show - S01.E02 - Pilot"), ["My Show", 1, 2]);
  assert.deepEqual(read("My Show S00E04"), ["My Show", 0, 4]);
  assert.deepEqual(read("My Show S01E01E02"), ["My Show", 1, 1]);
  assert.deepEqual(read("My Show (2023) S01 Ep 5"), ["My Show (2023)", 1, 5]);
  assert.deepEqual(read("Mijn Serie Seizoen 2 Aflevering 7"), ["Mijn Serie", 2, 7]);
  assert.deepEqual(read("My Show 1x02"), ["My Show", 1, 2]);
  for (const title of ["Monster 4x4", "Apollo 13 (1995)", "The Witch: Part 2 (2022)", "Class S 2024"]) assert.equal(read(title), null, title);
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

test("groups episodes with a year as the season, and keeps specials and full titles", () => {
  const line = (title, path, group = "F1 RACES") => `#EXTINF:-1 group-title="${group}",${title}\nhttp://example.test/${path}`;
  const result = parseM3U(["#EXTM3U",
    line("F1 1994-2017 S1995 E03", "series/u/p/1.mkv"), line("F1 1994-2017 S1996 E01", "series/u/p/2.mkv"),
    line("F1 Races 2025 S2025 E01", "series/u/p/3.mkv"), line("F1 Races 2026 S2026 E01", "series/u/p/4.mkv"),
    line("My Show S00E01", "series/u/p/5.mkv", "Netflix"), line("My Show S01E01", "series/u/p/6.mkv", "Netflix"),
    line("Dune: Part Two (2024)", "movie/u/p/7.mkv", "Drama"), line("UK: Thor: Ragnarok (2017)", "movie/u/p/8.mkv", "Drama"),
    line("Game Show Network", "u/p/9", "USA")
  ].join("\n"));
  assert.deepEqual(result.map((item) => [item.type, item.title, item.year, item.seasons]), [
    ["movie", "Dune: Part Two (2024)", 2024, undefined],
    ["series", "F1 1994-2017", null, [1995, 1996]],
    ["series", "F1 Races", null, [2025, 2026]],
    ["series", "My Show", null, [0, 1]],
    ["movie", "Thor: Ragnarok (2017)", 2017, undefined]
  ]);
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

test("reads years and posters without mistaking a name for a year", () => {
  const line = (title) => `#EXTINF:-1 group-title=" Movies ",${title}\nhttp://example.test/movie/${title.length}.mkv`;
  const items = parseM3U(["#EXTM3U", line("1917"), line("2012 (2009)"), line("De Reddertjes - 1977")].join("\n"));
  assert.deepEqual(Object.fromEntries(items.map((item) => [item.title, item.year])), { 1917: null, "2012 (2009)": 2009, "De Reddertjes - 1977": 1977 });
  assert.equal(items[0].group, "Movies");
  assert.equal(titleSimilarity("1917", "1917"), 1);
  const poster = (size) => `https://image.tmdb.org/t/p/${size}/abc.jpg`;
  const confidence = (title, logo) => metadataConfidence({ title, logo }, { title: "Bad Boys", year: 1995, poster: poster("original") });
  assert.ok(confidence("Bad Boys", poster("w500")) > confidence("Bad Boys", ""));
  // Playlists also show posters of other movies.
  assert.ok(confidence("Viktoria Plzen at Bournemouth", poster("w500")) < 0.72);
});

test("knows which titles and episodes are new", () => {
  const line = (title, id) => `#EXTINF:-1 group-title="Mix",${title}\nhttp://example.test/${/S\d/.test(title) ? "series" : "movie"}/u/p/${id}.mkv`;
  const playlist = (...lines) => parseM3U(["#EXTM3U", ...lines].join("\n"));
  const start = [line("Movie A (2020)", 1), line("Movie B (2021)", 2), line("Show S01E01", 3)];
  const seen = new Map();
  assert.equal(markAdded(playlist(...start), seen, 1000).at, 0);

  const next = playlist(...start, line("Show S01E02", 4));
  assert.equal(markAdded(next, seen, 2000).added.length, 1);
  assert.deepEqual(Object.fromEntries(next.map((item) => [item.title, item.addedAt])), { "Movie A (2020)": 0, "Movie B (2021)": 0, Show: 2000 });
  assert.deepEqual(next.find((item) => item.title === "Show").items.map((item) => item.addedAt), [0, 2000]);

  // The same titles at another address are not new, and neither is another playlist.
  assert.equal(markAdded(playlist(line("Movie A (2020)", 99)), seen, 3000).added.length, 0);
  const other = playlist(line("Movie X (2020)", 1), line("Movie Y (2021)", 2), line("Movie A (2020)", 3));
  markAdded(other, seen, 4000);
  assert.deepEqual(other.map((item) => item.addedAt), [0, 0, 0]);
});
