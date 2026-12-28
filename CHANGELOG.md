# Changelog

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
