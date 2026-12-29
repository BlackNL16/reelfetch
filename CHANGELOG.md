# Changelog

## 1.3.0 - 2026-12-30

### Added

- A **New** page with the movies and episodes that were added to the playlist in the last
  30 days. The menu shows how many there are since your last visit. Opening a series there
  selects only its new episodes
- An optional daily message with what was added, with the monitored titles first
- Playlist groups can be hidden under **Settings → Groups**

ReelFetch starts keeping track after this update, so the New page is empty at first.

## 1.2.1 - 2026-12-29

Published as part of 1.3.0.

### Added

- A ReelFetch logo, in the app, on the sign-in page, in the browser tab, and in the
  Unraid template

### Changed

- Series and movies are recognised better. Seasons with a year, such as
  "F1 Races 2025 S2025 E14", are grouped into one series
- The type in the stream address and the playlist group decide whether something is a
  movie or a series, and no longer a word like "Show" in the title
- More titles are matched with Sonarr and Radarr, such as "Baptiste - 2019",
  "1: Iron Man (2008) 4K HDR", and "Aladdin (2019)(NL Gesproken)"
- Movies without a year are matched when both the title and the TMDB poster are the same
  as in Radarr

### Fixed

- TV channels with "Series" or "Movies" in their name stay out of the library
- An episode that is listed twice is downloaded once. Both copies used to be written to
  the same file. The page shows the second one as "other version"
- "1917" and "1923" are read as a name and no longer as a release year
- Specials (season 0) can be selected
- Titles such as "Dune: Part Two" keep the word before the colon
- The details panel is no longer cut off in narrower windows

## 1.2.0 - 2026-12-28

### Added

- Messages through Discord, Telegram, or ntfy for failed downloads, refused imports,
  playlist problems, and low disk space
- The queue waits when free disk space would drop below 5 GB. The amount can be
  changed under Settings
- The last playlist is saved, so the library is available right after a restart, even
  when the provider is not

### Changed

- Finished episodes are grouped by series, with a count for each import result
- Small text in Settings and other screens is larger
- A playlist without entries is treated as an error, and the current library stays

### Fixed

- Restarts and most settings no longer sign everyone out
- A new password signs that user out in other browsers
- Empty season and series folders are removed after an import

## 1.1.0 - 2026-12-28

### Added

- A separate Queue page, grouped by series, with time remaining and failure reasons
- Pause, resume, retry, move to top, and cancel, per download, per series, or for all
- Downloads continue from their partial file after a pause, restart, or lost connection
- Automatic reconnects when a connection drops
- Imports into Sonarr and Radarr, by hand or automatic, a season at a time
- A connection test for Sonarr and Radarr that also checks the shared folder
- Search across movies and series, and endless scrolling
- Downloaded and queued labels on titles and episodes, and a Hide downloaded filter
- An address for each page, so reload, bookmarks, and Back work

### Changed

- Only administrators can change monitored titles
- Opening a series selects only the episodes that still need downloading
- After a download stops early, the next connection waits 5 seconds
  (`CONNECTION_COOLDOWN_SECONDS`)
- The made-up preview titles are gone. A playlist problem now shows only the error

### Fixed

- The page no longer redraws completely on every download update
- Cancelling one download no longer drops another with providers that limit connections
- The adult content filter now covers series
- Stream addresses, which can contain the provider login, are no longer sent to the
  browser
- A disk write error fails the download instead of stopping ReelFetch
- Monitored movies stay linked when the provider login or host changes
- Movies with titles in a non-Latin script are no longer mistaken for each other

### Upgrading from 1.0.0

No manual steps are needed. Downloads that are active during this update start from
the beginning once. Before going back to 1.0.0, resume all paused downloads, because
that version removes them.

## 1.0.0 - 2026-06-22

First published version.
