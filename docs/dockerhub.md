# ReelFetch

ReelFetch is a self-hosted web app for browsing and downloading the movies and
series in an M3U playlist. It can hand finished downloads to Sonarr and Radarr.
Live TV entries are ignored.

![The queue page, with downloads grouped by series](https://raw.githubusercontent.com/BlackNL16/reelfetch/main/docs/images/queue.png)

## Features

- Search and filter movies and series together, and see what you already have
- A page with the movies and episodes that are new in the playlist
- Hide playlist groups you never use
- A download queue with pause, resume, retry, and priorities, per item or series
- Downloads that continue after a dropped connection or a restart
- Automatic downloads for monitored titles, or only for what Sonarr or Radarr misses
- Imports into Sonarr and Radarr, with the result shown in the queue
- Messages through Discord, Telegram, or ntfy
- Local accounts or OpenID Connect, with admin and user roles

## Quick start

```yaml
services:
  reelfetch:
    image: blacknl/reelfetch:latest
    container_name: reelfetch
    restart: unless-stopped
    stop_grace_period: 20s
    ports:
      - "8787:8787"
    volumes:
      - ./data:/app/data
      - ./downloads:/downloads
```

Start it with `docker compose up -d`, open `http://HOST_IP:8787`, and enter your
playlist address under **Settings → General**.

**Turn on sign-in** under **Settings → Authentication** before other people can
reach ReelFetch. It is off after a new installation.

Or use the Docker CLI:

```bash
docker run -d \
  --name reelfetch \
  --restart unless-stopped \
  --stop-timeout 20 \
  -p 8787:8787 \
  -v /path/to/data:/app/data \
  -v /path/to/downloads:/downloads \
  blacknl/reelfetch:latest
```

There are also steps for [Portainer](https://github.com/BlackNL16/reelfetch/blob/main/docs/deployment.md#portainer)
and [Unraid](https://github.com/BlackNL16/reelfetch/blob/main/docs/deployment.md#unraid).

## Tags

| Tag | Contents |
| --- | --- |
| `latest` | The newest build |
| `1.3` | The newest release within 1.3 |
| `1.3.0` | One fixed release |

All images support `linux/amd64` and `linux/arm64`. The
[changelog](https://github.com/BlackNL16/reelfetch/blob/main/CHANGELOG.md) lists
what is new in each version.

## Volumes and port

| Container | Purpose |
| --- | --- |
| `/app/data` | Database, settings, and the last playlist. Keep this folder private |
| `/downloads` | Finished downloads and partial files |
| TCP `8787` | Web interface |

## Common settings

All variables are optional.

| Variable | Default | Purpose |
| --- | --- | --- |
| `MAX_CONCURRENT_DOWNLOADS` | `2` | Downloads at the same time. Stay within your provider's connection limit |
| `CONNECTION_COOLDOWN_SECONDS` | `5` | Wait after a download stops early, before the next connection |
| `MONITOR_INTERVAL_MINUTES` | `15` | Time between playlist refreshes. A value saved in Settings is used instead |

See [all variables](https://github.com/BlackNL16/reelfetch/blob/main/docs/deployment.md#environment-variables).

## Sonarr and Radarr

Give Sonarr and Radarr access to the same host folder that ReelFetch uses for
`/downloads`. Then enter their address and API key under **Settings →
Integrations**, and use **Test connection**. The guide explains
[how to share the folder](https://github.com/BlackNL16/reelfetch/blob/main/docs/deployment.md#sharing-downloads-with-sonarr-and-radarr).

## Updating

```bash
docker compose pull
docker compose up -d
```

Interrupted downloads go back in the queue, and continue from their partial file
if the provider allows it.

## Links

- [Documentation](https://github.com/BlackNL16/reelfetch#readme)
- [Deployment guide and troubleshooting](https://github.com/BlackNL16/reelfetch/blob/main/docs/deployment.md)
- [Source code](https://github.com/BlackNL16/reelfetch)
- [Report a problem](https://github.com/BlackNL16/reelfetch/issues)
