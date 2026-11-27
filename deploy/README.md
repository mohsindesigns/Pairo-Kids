# Server setup (pairokids.pk)

Copies of the files that run the store on the server, from `/var/opt/offcut/` (the app code itself lives in `/var/opt/offcut/src`, which is the root of this repo):

- `docker-compose.yml` — the three containers: `web` (store), `three-d` (3D model service), `caddy` (HTTPS entry on port 2053, Cloudflare only).
- `Caddyfile` — routing for pairokids.pk, www redirect, the old clothing.mohsindesigns.com redirect, and the 3D service.
- `setup-tunnel.py` — one-off script that created the old Cloudflare Tunnel.

Not in git on purpose: `.env` (secrets; see `.env.example`), `data/` and `data-3d/` (database, uploaded images, 3D models made at runtime) and `certs/` (Cloudflare Origin Certificates).
