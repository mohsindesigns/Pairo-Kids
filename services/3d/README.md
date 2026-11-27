# OFFCUT 3D service

Turns product photos into web-ready 3D garment models. Each client calls it with **its own Tripo API key**,
so generation is billed to that client. The service:

1. takes 1–4 photos (front, plus optional left / back / right);
2. has Tripo generate a textured PBR model;
3. normalises it for a clothes rack — 1.0 tall, top-centre at the origin, shoulders along Z, front facing +X;
4. makes two files: **rack** (~20k triangles, 512px WebP textures) and **detail** (~50k triangles, 1024px textures),
   quantised and in a single `.glb` each.

It can also optimise a `.glb` you already have (no AI credits used).

## Auth

| Header | |
|---|---|
| `X-Tripo-Key: <key>` | Required. The client's Tripo key. It also identifies the client: you only see models made with your key. The key is stored encrypted only while a model is being made, then wiped. |
| `Authorization: Bearer <token>` | Required when the service runs with `SERVICE_TOKENS` set. |

## Endpoints

```
POST   /v1/models                 create (202)
GET    /v1/models                 list yours   (?status= ?external_id= ?limit=)
GET    /v1/models/:id             status, progress, file links
POST   /v1/models/:id/retry       run a failed model again
POST   /v1/models/:id/reprocess   re-optimise a finished model, e.g. { "rotate_y": 180 } (no credits)
DELETE /v1/models/:id
GET    /v1/account                Tripo balance (also a key check)
GET    /files/:id/rack.glb | detail.glb | preview.webp | source.glb   (public, CORS *)
GET    /health
```

### Create from photos

```json
POST /v1/models
{
  "images": { "front": "data:image/jpeg;base64,...", "back": "https://example.com/back.jpg" },
  "name": "Heavy Hoodie — Ecru",
  "external_id": "product-7-ecru",
  "quality": "detailed",
  "callback_url": "https://shop.example.com/hooks/3d"
}
```

`images` can also be a single string (front only) or an array `[front, left, back, right]`.
Photos: JPEG/PNG/WebP, at least 256 × 256, max 20 MB. One photo uses Tripo image-to-model; two or more use multiview.
Optional: `model_version` (`v3.1-20260211` default, `v3.0-20250812`, `v2.5-20250123`), `rotate_y` (`"auto"` or degrees), `face_limit`.

### Import a model you already have

```json
POST /v1/models
{ "glb": "data:model/gltf-binary;base64,...", "name": "Own scan" }
```

### Model object

```json
{
  "id": "m_9ed77f16b91310395083b5ec",
  "status": "processing",            // queued | processing | ready | failed
  "stage": "generating",             // uploading | generating | downloading | optimising
  "progress": 46,
  "error": null,
  "files": { "rack": "https://3d.example.com/files/m_…/rack.glb", "detail": "…/detail.glb", "preview": "…/preview.webp", "source": "…/source.glb" },
  "meta": { "dims": { "depth": 0.47, "height": 1, "width": 0.83 }, "rack_tris": 20000, "detail_tris": 50000, "credits": 40, "rotated": 90 }
}
```

Poll `GET /v1/models/:id` every few seconds (generation usually takes 1–3 minutes), or pass `callback_url`
to get a `POST { event: "model.ready" | "model.failed", model }`.
Files are kept for `FILE_TTL_DAYS` (default 30) — download the ones you need.

If a garment comes out facing backwards, `POST /v1/models/:id/reprocess { "rotate_y": 270 }` turns it round from the original without new credits.

## Errors

JSON `{ "error": "…" }`: 400 bad input, 401 bad key/token, 404 not yours / not found, 409 wrong state,
424 Tripo problem (credits, outage), 429 too many models in progress.

## Running

```
npm ci && npm start          # port 4000, data in ./data
npm test                     # end-to-end tests against a fake Tripo
node test/shop.mjs           # store back office → service → fake Tripo → homepage rack
node test/demo.mjs           # local demo of the whole flow on http://localhost:4593 (build the site first)
```

| Env | Default | |
|---|---|---|
| `PORT` | 4000 | |
| `DATA_DIR` | ./data | database + files |
| `PUBLIC_URL` | request host | used for absolute file links |
| `SERVICE_TOKENS` | (none) | comma-separated; when set, every `/v1` call needs one |
| `SERVICE_SECRET` | generated in `DATA_DIR/.secret` | encrypts keys of running jobs |
| `CONCURRENCY` | 2 | models made at once |
| `MAX_ACTIVE_PER_CLIENT` | 10 | |
| `FILE_TTL_DAYS` | 30 | 0 = keep forever |
| `GENERATION_TIMEOUT_MIN` | 20 | |
