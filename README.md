<img src="docs/images/logo.png" alt="" width="88" height="88">

# ReelFetch

ReelFetch is a self-hosted web app for browsing and downloading the movies and
series in an M3U playlist. It can hand finished downloads to Sonarr and Radarr.
Live TV entries are ignored.

![The queue page, with downloads grouped by series](docs/images/queue.png)

## Features

- Search and filter movies and series together, and see what you already have
- See what is new in the playlist, and hide groups you never use
- A download queue with pause, resume, retry, and priorities, per item or series
- Downloads that continue where they stopped after a dropped connection or restart
- Automatic downloads for monitored titles, or only for what Sonarr or Radarr misses
- Imports into Sonarr and Radarr, with the result shown in the queue
- Messages through Discord, Telegram, or ntfy when something needs attention
- Local accounts or OpenID Connect, with admin and user roles

## Quick start

Create a folder with [`compose.yaml`](compose.yaml) and an empty `.env` file,
then run:

```bash
docker compose pull
docker compose up -d
```

Open `http://localhost:8787` and enter your playlist address under **Settings →
General**.

The [deployment guide](docs/deployment.md) covers [Docker
Compose](docs/deployment.md#docker-compose),
[Portainer](docs/deployment.md#portainer), [Unraid](docs/deployment.md#unraid),
[environment variables](docs/deployment.md#environment-variables), [sharing the
download folder with Sonarr and
Radarr](docs/deployment.md#sharing-downloads-with-sonarr-and-radarr), and
[updates](docs/deployment.md#updates-and-backups). See the
[changelog](CHANGELOG.md) for what is new.

## Library

The library covers every movie and series in the playlist, and loads more titles
as you scroll. Search ignores accents and punctuation. Titles can be filtered by
playlist group and sorted by title or release year.

ReelFetch sorts entries into movies and series by the type in the stream address, the
episode number in the title, and the playlist group. It reads numbers such as
`S01E02`, `S2025 E14`, `1x02`, and `Seizoen 1 Aflevering 2`. Seasons can be a year,
and season 0 is shown as Specials.

**New** shows what was added to the playlist in the last 30 days, with the latest first.
The menu counts the titles since your last visit in that browser. ReelFetch compares
titles and episode numbers, so another provider login or a replaced file does not make
something new. The first playlist it reads is the starting point. That also goes for a
playlist that is mostly different, for example from another provider.

Under **Settings → Groups**, an administrator can turn off playlist groups that nobody
uses. Their titles are left out of browsing, search, and New for every user. Monitored
titles in those groups keep working.

Labels on posters and episodes show what is queued, downloading, paused, or
downloaded. **Hide downloaded** leaves out titles you have completely. Opening a
series selects only the episodes you still need. When a playlist lists an episode
twice, ReelFetch selects the first and marks the second as "other version".

"Downloaded" means ReelFetch has downloaded the file before. The label stays when
Sonarr or Radarr moves the file, or when you delete it. To download something
again, turn on **Override completed download**. The existing file is replaced only
after the new download completes.

Adult content is hidden by default. The server filters it, so hidden titles
cannot be opened or queued either. Change this under **Settings → General**.

## Queue

The **Queue** page groups downloads into Downloading, Failed, Up next, and
Finished. Waiting episodes of one series share a row that opens to show each
episode. Pause, resume, retry, move to top, and cancel work on one download, a
whole series, or everything.

- **Continuing:** a paused, interrupted, or retried download continues from its
  partial file if the provider supports it and still offers the same file.
  Otherwise it starts again.
- **Dropped connections:** ReelFetch reconnects by itself, up to five times in a
  row without progress, before it marks a download as failed.
- **Connection limits:** after a download stops early, ReelFetch waits 5 seconds
  before it opens the next connection. Providers may count a closed connection for
  a moment, and drop another download when there seem to be too many.
- **Restarts:** the queue is stored on disk. Interrupted downloads are queued
  again automatically.
- **Cancelling** a download removes its partial file.
- **Disk space:** ReelFetch keeps 5 GB free. When a download would use that space,
  the queue waits and continues by itself later. Change the amount under
  **Settings → General**, or enter 0 to turn it off.

Finished entries disappear after 24 hours. Change this under **Settings →
General**, or use **Clear finished** and **Clear failed**. The download history
that prevents duplicates is kept separately, for up to 50,000 files.

## Monitoring

Administrators can monitor a movie or series to follow what becomes available.
ReelFetch refreshes the playlist every 15 minutes by default, and then checks the
monitored titles. Choose what to download for each title:

- **All available** queues every file you do not have yet.
- **Sonarr wanted** or **Radarr wanted** queues only files that are monitored and
  missing there. Unaired episodes are skipped.

Both are off by default, and only one can be on. A download that you cancel is
queued again at the next refresh while its option is on. Pause it, or turn the
option off, to prevent that.

ReelFetch looks up each monitored title in the same public metadata services that
Sonarr and Radarr use. Uncertain matches are marked **Needs review**. You can
choose another match, which then stays pinned, or remove it. If the service is
unavailable, saved matches keep working.

When the provider login or host changes, monitored movies are linked again by
title and year at the next refresh. Unclear matches are left alone.

## Sonarr and Radarr

Enter the address and API key under **Settings → Integrations**, and use **Test
connection**. It also checks whether the app can see ReelFetch's download folder.
See [the deployment
guide](docs/deployment.md#sharing-downloads-with-sonarr-and-radarr) if it cannot.

Administrators can import finished downloads from the **Queue** page. With
**Import automatically** on, this happens as soon as a download completes.

ReelFetch tells Sonarr or Radarr exactly which episode or movie a file is. They
move and rename it by their own rules. Finished episodes of the same season are
imported together. The queue shows the outcome:

| Message | Meaning |
| --- | --- |
| Imported | The file was moved into the library. |
| Already has it | The file was moved earlier, and the library has this episode or movie. |
| Refused it | Sonarr or Radarr applied one of its rules, for example because the file is not an upgrade. |
| Not imported | There is no clear match, or the file is gone. |
| Waiting | The app could not be reached. ReelFetch tries again within 15 minutes. |
| Import failed | The app cannot find or move the file. |

Empty season and series folders are removed from the download folder after an
import.

A title must already exist in Sonarr or Radarr. ReelFetch matches it by the ID
pinned under **Monitored**, or by an unambiguous title. Notes such as `4K HDR` or
`(NL Gesproken)` are left out of the comparison. A movie that is not pinned needs its
release year in the title, or the same title and TMDB poster as in Radarr. ReelFetch
never adds or deletes titles there.

## Notifications

ReelFetch can send a message through Discord, Telegram, or ntfy. Set this up under
**Settings → Notifications**, and use **Send test message** to check it. You can
turn each kind of message on or off:

- A download failed, after the automatic retries
- A file was not imported automatically, with the reason
- The playlist could not be loaded three times in a row, and when it works again
- Downloads are waiting for free disk space
- Movies and episodes were added to the playlist. This one is off at first, and is sent
  once a day at the time you choose, if there is something new

Events within 30 seconds are combined into one message.

| Channel | What you need |
| --- | --- |
| Discord | A webhook address, from the channel's settings under Integrations |
| Telegram | A bot token from BotFather, and the ID of the chat. Send the bot a message first |
| ntfy | The full topic address, and an access token if the topic is protected |

## Users and sign-in

| Mode | Use |
| --- | --- |
| None | Trusted private networks only. Everyone is an administrator. |
| Basic | The browser's own sign-in prompt. |
| Forms | A ReelFetch sign-in page, with a limit on failed attempts. |
| OpenID Connect | Providers such as Pocket ID, using PKCE. |

**Administrators** manage settings, users, monitored titles, and imports.
**Users** can browse the library, view monitored titles, and use the queue. The
queue is shared, so users can also pause or cancel each other's downloads.

A sign-in lasts 12 hours, also when ReelFetch restarts. Everyone signs in again when
the sign-in settings change. A new password signs that user out everywhere else.

Use HTTPS when ReelFetch can be reached from outside your network.

### OpenID Connect

Register this callback address with your provider:

```text
https://your-reelfetch-host.example/auth/callback
```

Accounts are created at the first sign-in. The role is set again at every sign-in,
from the groups claim and the admin and user groups in **Settings →
Authentication**. People in neither group are refused, or become a regular user,
depending on that setting. Administrators can still disable an account.

If the provider is unavailable, a local administrator can sign in here. Keep at
least one enabled:

```text
https://your-reelfetch-host.example/auth/local
```

## Data and privacy

Settings, users, monitored titles, the queue, the download history, and the date each
title was first seen are stored in `data/reelfetch.db`. The last playlist is kept
beside it, so the library is available right after a restart, even when the provider is
not. Keep this folder private, because both files contain provider and account details.
The playlist address and stream addresses, which often contain your provider login, are
not sent to the browser. Saved API keys,
tokens, and passwords are not shown again.

## Development

ReelFetch needs Node.js 22.5 or newer and has no npm dependencies.

```bash
node server.js
npm test
```

The server reads `.env` from its own folder. [`.env.example`](.env.example) lists
the main options.

| File | Contents |
| --- | --- |
| `server.js` | Web server, playlist, downloads, monitoring, and sign-in |
| `servarr.js` | Imports into Sonarr and Radarr |
| `notify.js` | Messages to Discord, Telegram, and ntfy |
| `storage.js` | SQLite storage |
| `public/` | Web interface |
| `test/` | Unit and integration tests |

GitHub Actions runs the tests, and then publishes `linux/amd64` and `linux/arm64`
images to `blacknl/reelfetch`. A push to `main` updates `latest`. When the version
in `package.json` is new, it is published too, for example as `1.3.0` and `1.3`.
The tests check that the changelog and the guides mention the new version.
Published versions are not changed afterwards. The workflow needs a repository secret
named `DOCKERHUB_TOKEN`, with a Docker Hub token that can read, write, and delete.

A second workflow copies [`docs/dockerhub.md`](docs/dockerhub.md) to the overview on
Docker Hub whenever it changes. Docker Hub only accepts that from a token with
delete permission.
