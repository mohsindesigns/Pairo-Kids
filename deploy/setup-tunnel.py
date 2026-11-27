#!/usr/bin/env python3
"""Creates the Cloudflare Tunnel for clothing.mohsindesigns.com via the API (token from .env), points DNS at it,
and saves the tunnel token to .env. Touches only this hostname and /var/opt/offcut. Never prints secrets."""
import json, os, sys, urllib.request, urllib.error

BASE = "/var/opt/offcut"
HOST = "clothing.mohsindesigns.com"
ZONE = "mohsindesigns.com"
NAME = "offcut-clothing"

env = dict(l.split("=", 1) for l in open(f"{BASE}/.env").read().splitlines() if "=" in l and not l.startswith("#"))
TOKEN = env.get("CF_API_TOKEN", "").strip()
if not TOKEN:
    sys.exit("CF_API_TOKEN missing")


def cf(method, path, body=None):
    req = urllib.request.Request(
        "https://api.cloudflare.com/client/v4" + path, method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.load(r)
    except urllib.error.HTTPError as e:
        d = json.load(e)
    if not d.get("success"):
        msgs = [x.get("message") for x in d.get("errors", [])]
        sys.exit(f"Cloudflare API error on {method} {path.split('?')[0]}: {msgs}")
    return d["result"]


z = cf("GET", f"/zones?name={ZONE}")
if not z:
    sys.exit("Token cannot see the zone " + ZONE)
zone_id, acct = z[0]["id"], z[0]["account"]["id"]
print("zone OK")

existing = cf("GET", f"/accounts/{acct}/cfd_tunnel?name={NAME}&is_deleted=false")
tun = existing[0] if existing else cf("POST", f"/accounts/{acct}/cfd_tunnel", {"name": NAME, "config_src": "cloudflare"})
tid = tun["id"]
print("tunnel", "reused" if existing else "created", tid)

cf("PUT", f"/accounts/{acct}/cfd_tunnel/{tid}/configurations", {"config": {"ingress": [
    {"hostname": HOST, "service": "http://offcut-web:3000"}, {"service": "http_status:404"}]}})
print(f"ingress set: {HOST} -> offcut-web:3000")

recs = cf("GET", f"/zones/{zone_id}/dns_records?name={HOST}")
json.dump(recs, open(f"{BASE}/dns-backup-before-tunnel.json", "w"), indent=2)
target = {"type": "CNAME", "name": HOST, "content": f"{tid}.cfargotunnel.com", "proxied": True, "ttl": 1,
          "comment": "OFFCUT store tunnel (managed from /var/opt/offcut)"}
ok = [r for r in recs if r["type"] == "CNAME" and r["content"] == target["content"]]
for r in recs:
    if r not in ok:
        cf("DELETE", f"/zones/{zone_id}/dns_records/{r['id']}")
        print(f"removed old {r['type']} record for {HOST} (backed up)")
if not ok:
    cf("POST", f"/zones/{zone_id}/dns_records", target)
print(f"DNS: {HOST} -> tunnel")

tok = cf("GET", f"/accounts/{acct}/cfd_tunnel/{tid}/token")
lines = [l for l in open(f"{BASE}/.env").read().splitlines() if not l.startswith("TUNNEL_TOKEN=")]
lines.append("TUNNEL_TOKEN=" + tok)
open(f"{BASE}/.env", "w").write("\n".join(lines) + "\n")
os.chmod(f"{BASE}/.env", 0o600)
print("tunnel token saved to .env")
