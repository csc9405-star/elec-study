#!/usr/bin/env python3
"""Build the unified 전기 실기 PWA (index.html + manifest + sw.js + icons)."""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
DATA = ROOT / "data"

ck = json.loads((DATA / "cheatkey.json").read_text("utf-8"))
pr = json.loads((DATA / "practical.json").read_text("utf-8"))
g1 = json.loads((DATA / "gichul1.json").read_text("utf-8"))
g2 = json.loads((DATA / "gichul2.json").read_text("utf-8"))
sub = json.loads((DATA / "substation_problems.json").read_text("utf-8"))

# --- lectures: number rows in order ---
lec = []
for g in pr["lec"]:
    rows = []
    for i, r in enumerate(g["rows"], 1):
        rows.append({"n": i, "vid": r["vid"], "title": r["title"].strip(),
                     "dur": r["dur"].strip(), "href": r["href"]})
    lec.append({"cat": g["cat"], "name": g["name"], "tag": g["tag"].strip(),
                "desc": g["desc"].strip(), "rows": rows,
                "pl": g["pl"], "plText": g["plText"].strip().rstrip("↗ ").strip()})

# --- shorts / gichul groups ---
vg = []
for g in g1["groups"] + g2["groups"]:
    rows = []
    for i, r in enumerate(g["rows"], 1):
        rows.append({"n": i, "id": r["id"], "title": r["title"].strip(),
                     "dur": "", "href": r["href"]})
    vg.append({"key": g["cat"], "name": g["name"].strip(), "tag": g["tag"].strip(),
               "desc": g["desc"].strip(), "rows": rows})

data = {
    "ck": {"data": ck["data"], "days": ck["days"]},
    "F": pr["F"], "short": pr["S"], "quiz": pr["Q"], "CATS": pr["CATS"],
    "lec": lec, "vg": vg, "sub": sub,
}
payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
payload = payload.replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
(ROOT / "data" / "bundle.json").write_text(payload, encoding="utf-8")

css = (SRC / "style.css").read_text("utf-8")
body = (SRC / "app.html").read_text("utf-8")
js = (SRC / "app.js").read_text("utf-8").replace("var D = __DATA__;", "var D = " + payload + ";")

html = f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>전기 실기 통합 노트</title>
<meta name="description" content="전기기사 실기 단답 98 · 단답 50 · 퀴즈 30 · 핵심강의 94편 · 쇼츠·기출 165편 · 수변전 특성 43문항 유형별 풀이를 한 곳에 담은 오프라인 학습 노트">
<meta name="theme-color" content="#F3F7FC" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0A1220" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="전기실기">
<meta name="format-detection" content="telephone=no">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">
<style>
{css}
</style>
</head>
<body>
{body}
<script>
{js}
</script>
</body>
</html>
"""
(ROOT / "index.html").write_text(html, encoding="utf-8")

manifest = {
    "name": "전기 실기 통합 노트",
    "short_name": "전기실기",
    "description": "전기기사 실기 단답 98 · 단답 50 · 퀴즈 30 · 강의 94편 · 쇼츠·기출 165편 · 수변전 기출 43문항 통합 학습 노트",
    "lang": "ko",
    "dir": "ltr",
    "display": "standalone",
    "orientation": "portrait",
    "start_url": "./",
    "scope": "./",
    "background_color": "#F3F7FC",
    "theme_color": "#F3F7FC",
    "categories": ["education", "productivity"],
    "icons": [
        {"src": "icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        {"src": "icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
    ],
}
(ROOT / "manifest.webmanifest").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

sw = """/* 전기 실기 통합 노트 — 오프라인 캐시 */
const CACHE = 'elec-study-v3';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    }))
  );
});
"""
(ROOT / "sw.js").write_text(sw, encoding="utf-8")
(ROOT / ".nojekyll").write_text("", encoding="utf-8")

print("items:", len(data["ck"]["data"]), "ck /", len(pr["F"]), "F /", len(pr["S"]), "S /",
      len(pr["Q"]), "Q /", sum(len(g["rows"]) for g in lec), "lec /",
      sum(len(g["rows"]) for g in vg), "vid /", len(sub), "sub")
print("index.html bytes:", len(html))
