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
`/downloads/Series`. If Sonarr or Radarr imports from the same host, give those
containers access to the same host download directory. Keep the container path
identical where possible; otherwise configure a Servarr remote path mapping.

## Docker Compose

The repository [`compose.yaml`](../compose.yaml) can be used directly:

```bash
mkdir -p reelfetch/data reelfetch/downloads
cd reelfetch
curl -O https://raw.githubusercontent.com/BlackNL16/reelfetch/main/compose.yaml
docker compose pull
docker compose up -d
```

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

Use `blacknl/reelfetch:1.0.0` instead of `latest` when you want to pin a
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
| Container port | `8787` mapped to host `8787` |
| App data | `/mnt/user/appdata/reelfetch` → `/app/data` |
| Downloads | `/mnt/user/downloads` → `/downloads` |
| Extra Parameters | `--stop-timeout=20` |

Optional variables:

- `MAX_CONCURRENT_DOWNLOADS=2`
- `MONITOR_INTERVAL_MINUTES=15`

### XML template

[`deploy/unraid-reelfetch.xml`](../deploy/unraid-reelfetch.xml) contains the
same configuration in Unraid template format. Place it in the appropriate
Unraid user-template directory or use it as a reference when creating the
container manually.

## Port conflicts and reverse proxies

Change only the host side when port `8787` is already occupied, for example
`8788:8787`. Keep the internal container port at `8787`.

For external access, put ReelFetch behind an HTTPS reverse proxy and enable
Forms or OIDC authentication. Forward the original protocol so secure session
cookies work correctly:

```text
X-Forwarded-Proto: https
```

## Updates and backups

Update an unpinned deployment with:

```bash
docker compose pull
docker compose up -d
```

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
