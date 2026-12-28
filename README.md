# ReelFetch

ReelFetch is a self-hosted web interface for browsing and downloading the movie
and series entries from an M3U playlist. Live TV groups are ignored.

## Run with Docker

1. Put your playlist URL in `.env`.
2. Pull and start the app:

   ```powershell
   docker compose pull
   docker compose up -d
   ```

3. Open `http://localhost:8787`.

Detailed examples are available for:

- [Docker Compose and Docker CLI](docs/deployment.md#docker-compose)
- [Portainer stacks](docs/deployment.md#portainer)
- [Unraid manual containers and templates](docs/deployment.md#unraid)

Downloads default to `/downloads/Movies` and `/downloads/Series`. Both destinations
can be changed independently in **Settings → Download folders**. Series retain
the `Show Name/Season 01/` organization inside the configured series folder.
Absolute paths work well with Docker volume mounts; relative paths are resolved
from the ReelFetch application directory.

## Settings

Open **Settings** in the sidebar to replace the M3U source or control adult
content. Adult content is disabled by default and filtered by the server, so
hidden entries are not returned to the normal library page or accepted through
direct queue requests.

Settings and application state are persisted in `data/reelfetch.db`. The
playlist credential is shown only as a masked configured state in the browser.

### Authentication

ReelFetch supports four authentication modes:

- **No authentication** for trusted private networks.
- **Basic authentication** using a server-side scrypt password hash and the
  browser's standard HTTP Basic prompt.
- **Forms authentication** using a ReelFetch-hosted login page, failed-attempt
  rate limiting, same-site login validation, and an HTTP-only session cookie.
- **OpenID Connect** for providers such as Pocket ID, using discovery,
  authorization code with PKCE, state validation, and an HTTP-only session
  cookie.

## Users and roles

ReelFetch persists multiple users in SQLite:

- **Admin** users can manage settings, authentication, users, roles, and
  monitored titles.
- **User** accounts can browse the library, view monitored titles, and queue
  downloads.

OIDC users are created automatically after their first successful sign-in.
Their role is recalculated at every login using the configured groups claim,
admin group, and user group. Unmatched users can either be denied or assigned
the regular user role. OIDC roles are provider-managed; administrators can
still disable an OIDC account locally.

When OIDC is enabled, it can be forced for normal sign-in. The emergency local
administrator login remains available at:

```text
https://your-reelfetch-host.example/auth/local
```

Keep at least one enabled local administrator for this recovery route.

For OpenID Connect, register this callback URL with the provider:

```text
https://your-reelfetch-host.example/auth/callback
```

Use HTTPS for any externally accessible deployment.

## Monitoring and SkyHook

Movies and series can be added to the **Monitored** view. ReelFetch uses the
same keyless Servarr metadata endpoints used by Radarr and Sonarr to find stable
TMDB/TVDB identifiers, posters, descriptions, seasons, and episodes.

Metadata responses are cached in SQLite. If SkyHook is
unavailable, cached matches continue working; unmatched titles remain monitored
using their M3U title and episode numbers. Low-confidence results are marked
**Needs review** instead of being accepted automatically.

Automatic matches can be removed or replaced from the title inspector and the
**Monitored** view. A manual match is pinned to its TMDB or TVDB identity during
later refreshes. An explicitly unmatched title remains M3U-only until a new
match is selected.

If the provider login or host changes, monitored movies are reconnected at the
next playlist refresh by title and year. Ambiguous matches are left unlinked.

Automatic downloading is disabled by default for every monitored title. When
enabled explicitly, ReelFetch queues available files that are not already in
the configured Movies or Series folder.

ReelFetch refreshes the playlist and reconciles enabled monitoring rules in the
background every 15 minutes by default. The interval is configurable from 5
minutes to 24 hours in **Settings → General**.

Sonarr and Radarr can be configured in **Settings** with their base URL and API
key. Each monitored title then has an independent **Sonarr wanted** or
**Radarr wanted** option. ReelFetch matches by pinned TVDB/TMDB ID and queues
only monitored files that Servarr reports as missing. Unaired Sonarr episodes
are ignored. This option is disabled by default for every title.

### Importing into Sonarr and Radarr

Turn on **Import automatically** for Sonarr or Radarr under **Settings →
Integrations** to hand over each download as soon as it completes. ReelFetch
tells them which episode or movie the file is, and they move and rename it by
their own rules. The **Queue** page shows whether a file was imported, or why it
was refused. Finished episodes of the same season are imported together.
Administrators can also import finished downloads by hand there,
with the setting on or off.

The title must already exist in Sonarr or Radarr. ReelFetch matches it by the ID
pinned under **Monitored**, or by an unambiguous title and year. Both apps need
access to the ReelFetch download folder. If they see it under another path, enter
that path. **Test connection** checks the address, API key, and shared folder.

Successful downloads are also written to SQLite. This history, rather than
permanent file presence in the download folder, prevents automatic
re-downloads. Sonarr or Radarr can therefore import and move a file out of
`/downloads` without ReelFetch considering it missing again.

The library marks titles and episodes from this history as downloaded, and can
hide titles that are fully downloaded.

Finished queue entries are automatically removed after 24 hours by default;
the retention is configurable in **Settings**, and **Clear finished** and
**Clear failed** on the **Queue** page remove them immediately. The hidden deduplication history is capped at 50,000 records
so it cannot grow without bound while still remembering files moved by Servarr.

Queue state is stored in SQLite. Queued and paused jobs survive restarts, and
downloads interrupted by a restart or graceful Docker shutdown are requeued
automatically.

Paused, interrupted, and retried downloads continue from the partial file when
the media server supports HTTP range requests and still reports the same file.
Otherwise they start again from the beginning. When a connection drops, ReelFetch
reconnects by itself up to five times in a row before it marks the download as
failed. After a download is stopped, it waits 5 seconds before opening the next
connection, so the provider does not count one too many. Set
`CONNECTION_COOLDOWN_SECONDS` to change that. Queue items can be paused,
resumed, retried, moved to the top, or cancelled one at a time, per series, or
all at once. Cancelling a download removes its partial file.

For an intentional replacement, enable **Override completed download** before
adding a movie or selected episodes to the queue. Active queue entries are
still protected from duplicates. ReelFetch downloads to a partial file first
and replaces the existing destination only after the new download completes.

## Run with Node

Node.js 22.5 or newer is required because ReelFetch uses the built-in SQLite
driver.

```powershell
node server.js
```

The server reads `.env` automatically. The playlist URL is never sent to the
browser.

## SQLite migration and backups

On the first startup after upgrading, ReelFetch imports the existing
`settings.json`, `users.json`, `monitored.json`, and `download-history.json`
files from the data directory. The JSON files are retained as untouched
backups, but all later reads and writes use `data/reelfetch.db`.

The existing Docker `./data:/app/data` volume already persists the database.
For a consistent manual backup, stop ReelFetch and copy `reelfetch.db` from
that directory.

The Compose service includes a health check against `/api/health` and allows a
20-second shutdown window so active downloads can be requeued and SQLite can be
checkpointed cleanly.

## Publishing

GitHub Actions builds `linux/amd64` and `linux/arm64` images and publishes them
to `blacknl/reelfetch`. Configure a GitHub Actions repository secret named
`DOCKERHUB_TOKEN` with a Docker Hub personal access token that has read/write
permission. Pushes to `main` update `latest`; tags such as `v1.0.0` also publish
`1.0.0` and `1.0`.
