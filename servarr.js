// Hands finished downloads to Sonarr or Radarr. ReelFetch says which episode or
// movie a file is, so the file name does not have to be understood. Sonarr and
// Radarr still apply their own import rules, and ReelFetch respects a refusal.

const COMMAND_TIMEOUT = 15 * 60 * 1000;

function serviceName(type) {
  return type === "series" ? "Sonarr" : "Radarr";
}

function compact(value) {
  return String(value || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function withoutYear(value) {
  return compact(String(value || "").replace(/\((?:19|20)\d{2}\)/g, " ")) || compact(value);
}

// Leaves the name of a playlist title: "1: Iron Man (2008) 4K HDR" becomes
// "Iron Man", and "Baptiste - 2019" becomes "Baptiste".
function plainTitle(value) {
  const title = String(value || "").trim();
  const quality = /\b(?:2160p|1080p|720p|4k|uhd|hdr|sdr|web[- .]?dl|webrip|bluray|brrip|dvdrip|x26[45]|h26[45])\b/gi;
  const plain = title
    // Whatever follows the year is a note, such as the quality or the language.
    .replace(/(\S)\s*\((?:19|20)\d{2}\).*$/, "$1")
    .replace(/(\S)\s+[-–]\s+(?:19|20)\d{2}$/, "$1")
    .replace(/\([^)]*\b(?:gesproken|dual audio|subs?)\b[^)]*\)/gi, " ")
    // "24: Legacy" keeps its number. Only numbered 4K lists lose it.
    .replace(/^\d{1,3}\s*:\s*/, (number) => title.search(quality) >= 0 ? "" : number)
    .replace(quality, " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain || title;
}

// Playlists often use the same TMDB poster as Radarr. The size in the address
// can differ, the file name does not.
function posterName(url) {
  return String(url || "").match(/^https?:\/\/image\.tmdb\.org\/t\/p\/[^/]+\/([\w-]+)\.\w+$/)?.[1] || null;
}

function names(entry) {
  return [entry.title, entry.originalTitle, ...(entry.alternateTitles || []).map((item) => item.title)].filter(Boolean);
}

// Finds the library entry for a download. A pinned TVDB or TMDB ID always wins.
// Otherwise only an unambiguous title counts, because a wrong match would file
// the download under another title.
function findEntry(type, entries, { title, year = null, providerId = null, poster = null }) {
  if (providerId) {
    return entries.find((entry) => Number(type === "series" ? entry.tvdbId : entry.tmdbId) === Number(providerId)) || null;
  }
  const only = (matches) => matches.length === 1 ? matches[0] : null;
  if (year) {
    const plain = plainTitle(title);
    // The last form also reads "Medisch Centrum West 2024", with a loose year.
    for (const wanted of new Set([title, plain, plain.replace(/\s+(?:19|20)\d{2}$/, "")].map(withoutYear))) {
      const sameTitle = entries.filter((entry) => names(entry).some((name) => withoutYear(name) === wanted));
      const match = only(sameTitle.filter((entry) => Number(entry.year) === Number(year)))
        || only(sameTitle.filter((entry) => Math.abs(Number(entry.year) - Number(year)) <= 1));
      if (match) return match;
      if (sameTitle.length) break;
    }
  }
  // Remakes often share a title, so a movie without a year also needs the same
  // poster. The poster alone is not enough, because playlists mix them up.
  if (type === "movie") {
    const wanted = posterName(poster);
    const name = withoutYear(plainTitle(title));
    return wanted && !year
      ? only(entries.filter((entry) => names(entry).some((other) => withoutYear(other) === name)
        && (entry.images || []).some((image) => posterName(image.remoteUrl) === wanted)))
      : null;
  }
  if (year) return null;
  for (const wanted of new Set([title, plainTitle(title)].map(compact))) {
    const match = only(entries.filter((entry) => compact(entry.title) === wanted))
      || only(entries.filter((entry) => names(entry).some((name) => compact(name) === wanted)));
    if (match) return match;
  }
  return null;
}

// Translates a local file to the path Sonarr or Radarr sees.
function remotePath(relative, localRoot, remoteRoot, path) {
  if (!remoteRoot) return path.join(localRoot, relative);
  if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("The file is outside the configured download folder");
  const separator = remoteRoot.includes("\\") ? "\\" : "/";
  return [remoteRoot.replace(/[\\/]+$/, ""), ...relative.split(path.sep)].join(separator);
}

// Imports files that belong to one movie, or to one season of one series, with a
// single command. Every file gets one report(file, status, message):
//   imported, present (already in the library), rejected, skipped, or failed.
// Connection problems are thrown. Files without a report can be tried again.
async function importFiles({ type, title, year, providerId, poster, season, files, entries, request, report, pollInterval = 250 }) {
  const service = serviceName(type);
  const reportAll = (status, message) => files.forEach((file) => report(file, status, message));
  const entry = findEntry(type, entries, { title, year, providerId, poster });
  if (!entry) {
    return reportAll("skipped", type === "movie" && !year && !providerId
      ? "The title has no release year. Match it under Monitored first"
      : `No clear match in ${service}. Add it there, or match it under Monitored`);
  }

  // Maps each episode number, or the movie, to its ID and the file it has now.
  const readLibrary = async () => {
    if (type === "movie") {
      const movie = await request(`/api/v3/movie/${entry.id}`);
      return new Map([[null, { id: movie.id, fileId: movie.hasFile ? movie.movieFileId || movie.movieFile?.id || true : 0 }]]);
    }
    const episodes = await request(`/api/v3/episode?seriesId=${entry.id}&seasonNumber=${Number(season)}`);
    return new Map(episodes.map((item) => [Number(item.episodeNumber), { id: item.id, fileId: item.hasFile ? item.episodeFileId || true : 0 }]));
  };
  const keyOf = (file) => type === "movie" ? null : Number(file.episode);
  const before = await readLibrary();
  const candidates = [];
  for (const file of files) {
    const known = before.get(keyOf(file));
    if (!known) report(file, "skipped", "Sonarr does not know this episode");
    else if (!file.missing) candidates.push(file);
    else if (known.fileId) report(file, "present", null);
    else report(file, "skipped", `The file is no longer in the download folder, and ${service} does not have it`);
  }
  if (!candidates.length) return;

  // One scan of the season folder is much faster than a scan for every file.
  const scanPath = async (target) => (await request(`/api/v3/manualimport?folder=${encodeURIComponent(target)}&filterExistingFiles=false`))
    .map((item) => [item.path, item]);
  const scanned = new Map(await scanPath(candidates.length > 1 ? candidates[0].path.replace(/[\\/][^\\/]*$/, "") : candidates[0].path));
  // A folder scan can leave files out, so look those up by themselves.
  if (candidates.length > 1 && scanned.size) {
    for (const file of candidates.filter((item) => !scanned.has(item.path))) {
      for (const [target, item] of await scanPath(file.path)) scanned.set(target, item);
    }
  }
  const found = candidates.filter((file) => {
    if (scanned.has(file.path)) return true;
    report(file, "failed", `${service} cannot find ${file.path}. Check the folder under Settings, Integrations`);
    return false;
  });
  if (!found.length) return;

  // Ask again with the known episodes or movie to get the final verdict.
  const checks = found.map((file, index) => {
    const item = scanned.get(file.path);
    const { id } = before.get(keyOf(file));
    return {
      id: index + 1,
      path: file.path,
      quality: item.quality,
      languages: item.languages || [],
      releaseGroup: item.releaseGroup || "",
      indexerFlags: item.indexerFlags || 0,
      ...(item.releaseType ? { releaseType: item.releaseType } : {}),
      ...(type === "movie" ? { movieId: id } : { seriesId: entry.id, seasonNumber: Number(season), episodeIds: [id] })
    };
  });
  const verdicts = new Map((await request("/api/v3/manualimport", { method: "POST", body: checks })).map((item) => [item.path, item]));
  let waiting = [];
  const accepted = [];
  found.forEach((file, index) => {
    const verdict = verdicts.get(file.path);
    const reasons = (verdict?.rejections || []).map((item) => item.reason).filter(Boolean);
    if (reasons.length) return report(file, "rejected", reasons.join(". "));
    const { id, seasonNumber, ...details } = checks[index];
    accepted.push({ ...details, quality: verdict?.quality || details.quality, languages: verdict?.languages || details.languages });
    waiting.push(file);
  });
  if (!accepted.length) return;

  const command = await request("/api/v3/command", { method: "POST", body: { name: "ManualImport", importMode: "move", files: accepted } });
  const reportImported = async () => {
    const now = await readLibrary();
    waiting = waiting.filter((file) => {
      const fileId = now.get(keyOf(file))?.fileId;
      if (!fileId || fileId === before.get(keyOf(file)).fileId) return true;
      report(file, "imported", null);
      return false;
    });
  };
  const deadline = Date.now() + COMMAND_TIMEOUT;
  let pause = pollInterval;
  let status = "timeout";
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, pause));
    pause = Math.min(2000, pause * 1.5);
    const current = await request(`/api/v3/command/${command.id}`);
    if (["completed", "failed", "aborted", "cancelled", "orphaned"].includes(current.status)) {
      status = current.status;
      break;
    }
    // Large files on another disk take a while, so show each one as it lands.
    if (waiting.length > 1 && pause >= 2000) await reportImported();
  }
  await reportImported();
  for (const file of waiting) {
    report(file, "failed", status === "timeout"
      ? `${service} is still working on it. Check its activity page`
      : `${service} could not import the file. Check its log, and that it may move files out of the download folder`);
  }
}

module.exports = { findEntry, importFiles, plainTitle, posterName, remotePath, serviceName };
