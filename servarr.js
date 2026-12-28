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

function names(entry) {
  return [entry.title, entry.originalTitle, ...(entry.alternateTitles || []).map((item) => item.title)].filter(Boolean);
}

// Finds the library entry for a download. A pinned TVDB or TMDB ID always wins.
// Otherwise only an unambiguous title counts, because a wrong match would file
// the download under another title.
function findEntry(type, entries, { title, year = null, providerId = null }) {
  if (providerId) {
    return entries.find((entry) => Number(type === "series" ? entry.tvdbId : entry.tmdbId) === Number(providerId)) || null;
  }
  const only = (matches) => matches.length === 1 ? matches[0] : null;
  if (year) {
    const sameTitle = entries.filter((entry) => names(entry).some((name) => withoutYear(name) === withoutYear(title)));
    return only(sameTitle.filter((entry) => Number(entry.year) === Number(year)))
      || only(sameTitle.filter((entry) => Math.abs(Number(entry.year) - Number(year)) <= 1));
  }
  // Remakes often share a title, so a movie needs its year.
  if (type === "movie") return null;
  return only(entries.filter((entry) => compact(entry.title) === compact(title)))
    || only(entries.filter((entry) => names(entry).some((name) => compact(name) === compact(title))));
}

// Translates a local file to the path Sonarr or Radarr sees.
function remotePath(relative, localRoot, remoteRoot, path) {
  if (!remoteRoot) return path.join(localRoot, relative);
  if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("The file is outside the configured download folder");
  const separator = remoteRoot.includes("\\") ? "\\" : "/";
  return [remoteRoot.replace(/[\\/]+$/, ""), ...relative.split(path.sep)].join(separator);
}

async function waitForCommand(request, id, pollInterval) {
  const deadline = Date.now() + COMMAND_TIMEOUT;
  while (Date.now() < deadline) {
    const command = await request(`/api/v3/command/${id}`);
    if (["completed", "failed", "aborted", "cancelled", "orphaned"].includes(command.status)) return command;
    await new Promise((resolve) => setTimeout(resolve, pollInterval));
  }
  return { status: "timeout" };
}

// Resolves to { status: "imported" | "rejected" | "skipped" | "failed", message }.
// Connection problems are thrown, so the caller can try again later.
async function importDownload({ type, file, title, year, season, episode, providerId, entries, request, pollInterval = 1000 }) {
  const service = serviceName(type);
  const entry = findEntry(type, entries, { title, year, providerId });
  if (!entry) {
    return {
      status: "skipped",
      message: type === "movie" && !year && !providerId
        ? "The title has no release year. Match it under Monitored first"
        : `No clear match in ${service}. Add it there, or match it under Monitored`
    };
  }

  let target = { movieId: entry.id };
  let currentFile = async () => {
    const movie = await request(`/api/v3/movie/${entry.id}`);
    return movie.hasFile ? movie.movieFileId || movie.movieFile?.id || true : 0;
  };
  if (type === "series") {
    const findEpisode = async () => (await request(`/api/v3/episode?seriesId=${entry.id}&seasonNumber=${Number(season)}`))
      .find((item) => Number(item.episodeNumber) === Number(episode));
    const match = await findEpisode();
    if (!match) return { status: "skipped", message: "Sonarr does not know this episode" };
    target = { seriesId: entry.id, seasonNumber: Number(season), episodeIds: [match.id] };
    currentFile = async () => {
      const found = await findEpisode();
      return found?.hasFile ? found.episodeFileId || true : 0;
    };
  }

  const [found] = await request(`/api/v3/manualimport?folder=${encodeURIComponent(file)}&filterExistingFiles=false`);
  if (!found) return { status: "failed", message: `${service} cannot find ${file}. Check the folder under Settings, Integrations` };
  const details = {
    path: found.path,
    quality: found.quality,
    languages: found.languages || [],
    releaseGroup: found.releaseGroup || "",
    indexerFlags: found.indexerFlags || 0,
    ...(found.releaseType ? { releaseType: found.releaseType } : {}),
    ...target
  };
  // Ask again with the known episode or movie to get the final verdict.
  const [checked] = await request("/api/v3/manualimport", { method: "POST", body: [{ id: found.id, ...details }] });
  const rejections = (checked?.rejections || []).map((item) => item.reason).filter(Boolean);
  if (rejections.length) return { status: "rejected", message: rejections.join(". ") };

  const before = await currentFile();
  const { seasonNumber, ...importFile } = details;
  const command = await request("/api/v3/command", {
    method: "POST",
    body: {
      name: "ManualImport",
      importMode: "move",
      files: [{ ...importFile, quality: checked?.quality || details.quality, languages: checked?.languages || details.languages }]
    }
  });
  const result = await waitForCommand(request, command.id, pollInterval);
  const after = await currentFile();
  if (after && after !== before) return { status: "imported", message: entry.title };
  return {
    status: "failed",
    message: result.status === "timeout"
      ? `${service} is still working on it. Check its activity page`
      : `${service} could not import the file. ${result.exception ? "Its log has the details" : `Check that ${service} may move files out of the download folder`}`
  };
}

module.exports = { findEntry, importDownload, remotePath, serviceName };
