# Deployment guide

ReelFetch is published as `blacknl/reelfetch` for `linux/amd64` and
`linux/arm64`.

## Container paths and ports

| Purpose | Container value | Required |
| --- | --- | --- |
| Web interface | TCP `8787` | Yes |
| SQLite database and settings | `/app/data` | Persistent volume required |
| Movie and series staging | `/downloads` | Persistent volume required |

Configure the M3U URL through the ReelFetch Settings page after startup. This
keeps the credential out of Compose files, Portainer stacks, and Unraid
templates.

The default download folders inside the container are `/downloads/Movies` and
`/downloads/Series`. Change them under **Settings → General**.

## Environment variables

All variables are optional.

| Variable | Default | Purpose |
| --- | --- | --- |
| `M3U_URL` | none | Playlist address |
| `MOVIES_DOWNLOAD_DIR` | `/downloads/Movies` | Movies folder |
| `SERIES_DOWNLOAD_DIR` | `/downloads/Series` | Series folder |
| `MONITOR_INTERVAL_MINUTES` | `15` | Time between playlist refreshes, from 5 to 1440 |
| `MAX_CONCURRENT_DOWNLOADS` | `2` | Downloads at the same time. Keep this within your provider's connection limit |
| `CONNECTION_COOLDOWN_SECONDS` | `5` | Wait after a download stops early, before the next connection |
| `DOWNLOAD_RETRY_SECONDS` | `5,15,30,60,120` | Wait before each automatic reconnect |
| `NOTIFICATION_DELAY_SECONDS` | `30` | Time in which events are combined into one message |
| `DOWNLOAD_DIR` | `/downloads` | Folder used for the storage indicator |
| `DATA_DIR` | `data` in the app folder | Database folder |
| `PORT` | `8787` | Port inside the container. The supplied health checks expect `8787` |

The first four are starting values. Once settings have been saved in ReelFetch,
the saved values are used instead.

## Docker Compose

The repository [`compose.yaml`](../compose.yaml) can be used directly:

```bash
mkdir -p reelfetch/data reelfetch/downloads
cd reelfetch
curl -O https://raw.githubusercontent.com/BlackNL16/reelfetch/main/compose.yaml
touch .env
docker compose pull
docker compose up -d
```

The `.env` file must exist, but it can stay empty. Use it for the [environment
variables](#environment-variables) you want to change.

The supplied file uses directories beside `compose.yaml`:

- `./data` for SQLite and settings
- `./downloads` for completed downloads and partial files

Open `http://HOST_IP:8787`, then configure the playlist and authentication.

## Docker CLI

```bash
docker run -d \
  --name reelfetch \
  --restart unless-stopped \
  --stop-timeout 20 \
  -p 8787:8787 \
  -v reelfetch-data:/app/data \
  -v /path/to/downloads:/downloads \
  -e MAX_CONCURRENT_DOWNLOADS=2 \
  -e MONITOR_INTERVAL_MINUTES=15 \
  blacknl/reelfetch:latest
```

Use `blacknl/reelfetch:1.3.0` instead of `latest` when you want to pin a
specific release.

## Portainer

1. Open **Stacks** and select **Add stack**.
2. Name the stack `reelfetch`.
3. Paste [`deploy/portainer-stack.yaml`](../deploy/portainer-stack.yaml) into
   the Web editor.
4. Replace `/srv/reelfetch/...` with directories available on the Docker host.
5. Deploy the stack and open `http://HOST_IP:8787`.

The Portainer example intentionally does not include `M3U_URL`. Enter it in the
web interface after deployment.

## Unraid

### Manual container

In **Docker → Add Container**, enable Advanced View and configure:

| Field | Value |
| --- | --- |
| Name | `ReelFetch` |
| Repository | `blacknl/reelfetch:latest` |
| Network Type | `bridge` |
| WebUI | `http://[IP]:[PORT:8787]/` |
| Icon URL | `https://raw.githubusercontent.com/BlackNL16/reelfetch/main/docs/images/logo.png` |
| Container port | `8787` mapped to host `8787` |
| App data | `/mnt/user/appdata/reelfetch` → `/app/data` |
| Downloads | `/mnt/user/downloads` → `/downloads` |
| Extra Parameters | `--stop-timeout=20` |

Optional variables:

- `MAX_CONCURRENT_DOWNLOADS=2`
- `MONITOR_INTERVAL_MINUTES=15`
- `CONNECTION_COOLDOWN_SECONDS=5`

### XML template

[`deploy/unraid-reelfetch.xml`](../deploy/unraid-reelfetch.xml) contains the
same configuration in Unraid template format. Place it in the appropriate
Unraid user-template directory or use it as a reference when creating the
container manually.

## Sharing downloads with Sonarr and Radarr

Sonarr and Radarr can only import files they can see and move. Give their
containers the same host folder that ReelFetch uses for `/downloads`, with write
access.

The simplest setup uses the same path everywhere:

```yaml
services:
  reelfetch:
    volumes:
      - /srv/media/downloads:/downloads
  sonarr:
    volumes:
      - /srv/media/downloads:/downloads
      - /srv/media/series:/series
```

If an app sees the folder under another path, enter that path under **Settings →
Integrations**. Use the full path to the series or movies folder:

| | ReelFetch | Sonarr |
| --- | --- | --- |
| Host folder `/srv/media/downloads` is mounted as | `/downloads` | `/data/iptv` |
| Series folder | `/downloads/Series` | `/data/iptv/Series` |

In this example, enter `/data/iptv/Series` for Sonarr. A remote path mapping in
Sonarr or Radarr is not needed.

**Test connection** places a small temporary file in the folder and asks the app
whether it can see it. It cannot check whether the app may move files. For each
import, ReelFetch makes the file and its folders writable for everyone, so an app
that runs as another user can move them.

Imports are fastest when the app has the downloads and its library under one
mount, such as `/srv/media:/data`. Moving a file is then immediate. With separate
mounts, the file has to be copied first.

## Port conflicts and reverse proxies

Change only the host side when port `8787` is already occupied, for example
`8788:8787`. Keep the internal container port at `8787`.

For external access, put ReelFetch behind an HTTPS reverse proxy and enable
Forms or OIDC authentication. Forward the original protocol so secure session
cookies work correctly:

```text
X-Forwarded-Proto: https
```

Live updates use one long-running request to `/api/events`. If progress does not
move behind a proxy, turn off response buffering for that address. In nginx:

```nginx
location /api/events {
    proxy_pass http://HOST_IP:8787;
    proxy_buffering off;
    proxy_read_timeout 1h;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## Updates and backups

Update an unpinned deployment with:

```bash
docker compose pull
docker compose up -d
```

Active downloads go back in the queue during an update, and continue from their
partial file where the provider allows it. The [changelog](../CHANGELOG.md) lists
what changed.

Before major updates, stop ReelFetch and back up the host directory mapped to
`/app/data`. Downloaded media under `/downloads` should be backed up according
to your normal media workflow.

## Health and troubleshooting

The unauthenticated health endpoint is:

```text
http://HOST_IP:8787/api/health
```

Useful commands:

```bash
docker logs --tail 100 reelfetch
docker inspect --format '{{json .State.Health}}' reelfetch
```

If ReelFetch cannot write files, ensure the host directories mapped to
`/app/data` and `/downloads` are writable by the container. Do not place the
SQLite database on an unreliable network filesystem.

| Problem | What to check |
| --- | --- |
| Another download stops when you cancel or pause one | Raise `CONNECTION_COOLDOWN_SECONDS`, for example to `15` |
| Downloads often lose their connection | Lower `MAX_CONCURRENT_DOWNLOADS` to your provider's limit |
| A resumed download starts from zero | The provider does not support resuming, or the file changed |
| Sonarr or Radarr cannot see the files | Compare the mounts, and enter the path the app uses |
| Sonarr or Radarr could not import a file | Give the app write access to the download folder, and check its log |
| The queue waits for free disk space | Free some space, or lower **Keep disk space free** under **Settings → General** |
| A title or group is missing from the library | Check **Settings → Groups**, and adult content under **Settings → General** |
| The New page is empty | It only shows what is added after the first playlist was read with version 1.3.0 or newer |
| "No clear match" for an import | Add the title in Sonarr or Radarr, or match it under **Monitored** |
