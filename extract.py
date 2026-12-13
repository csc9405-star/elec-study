#!/usr/bin/env python3
"""Extract study data from the four existing single-file mini apps into JSON."""
import json, os, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(__file__).resolve().parent / "data"
OUT.mkdir(parents=True, exist_ok=True)


def dump(name, obj):
    p = OUT / name
    p.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
    print(name, "->", len(json.dumps(obj, ensure_ascii=False)), "bytes")


with sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = b.new_page()

    # 1) cheatkey 98
    pg.goto((ROOT / "elec-cheatkey-98-app/index.html").as_uri())
    pg.wait_for_timeout(400)
    ck = pg.evaluate("() => ({data: DATA, days: DAYS})")
    dump("cheatkey.json", ck)

    # 2) practical: formulas / short / quiz / lectures
    pg.goto((ROOT / "elec-practical-app/index.html").as_uri())
    pg.wait_for_timeout(400)
    pr = pg.evaluate("""() => {
      const src = Array.from(document.scripts).map(s => s.textContent).join('\\n');
      function grab(name){
        const i = src.indexOf('var ' + name + ' =');
        if (i < 0) throw new Error('not found: ' + name);
        let s = src.indexOf('=', i) + 1;
        while (s < src.length && /\\s/.test(src[s])) s++;
        const open = src[s], close = open === '[' ? ']' : '}';
        let depth = 0, j = s, mode = null;
        for (; j < src.length; j++){
          const c = src[j], n = src[j+1];
          if (mode){
            if (mode === '`' && c === '\\\\'){ j++; continue; }
            if (c === mode) mode = null;
            continue;
          }
          if (c === '/' && n === '*'){ j = src.indexOf('*/', j) + 1; continue; }
          if (c === '/' && n === '/'){ j = src.indexOf('\\n', j); if (j < 0) break; continue; }
          if (c === "'" || c === '"' || c === '`'){ mode = c; continue; }
          if (c === open) depth++;
          else if (c === close){ depth--; if (!depth){ j++; break; } }
        }
        return new Function('return (' + src.slice(s, j) + ')')();
      }
      return {
      F: grab('F'), S: grab('S'), Q: grab('Q'), CATS: grab('CATS'),
      lec: Array.from(document.querySelectorAll('#lecList .leccard')).map(c => ({
        cat: c.getAttribute('data-lec-cat'),
        name: c.getAttribute('data-lec-name'),
        tag: (c.querySelector('.ltag')||{}).textContent || '',
        desc: (c.querySelector('.ldesc')||{}).textContent || '',
        rows: Array.from(c.querySelectorAll('.lecrow')).map(r => ({
          vid: r.getAttribute('data-vid'),
          title: (r.querySelector('.ltxt')||{}).textContent || '',
          dur: (r.querySelector('.ldur')||{}).textContent || '',
          href: (r.querySelector('.lgo')||{}).href || ''
        })),
        pl: (c.querySelector('.lpl')||{}).href || '',
        plText: (c.querySelector('.lpl')||{}).textContent || ''
      }))
      };
    }""")
    dump("practical.json", pr)

    # 3) gichul 1 and 2: static rows
    for key, path in (("gichul1", "elec-gichul-1-app/index.html"), ("gichul2", "elec-gichul-2-app/index.html")):
        pg.goto((ROOT / path).as_uri())
        pg.wait_for_timeout(300)
        g = pg.evaluate("""() => ({
          subtitle: (document.querySelector('.sub')||{}).textContent || '',
          groups: Array.from(document.querySelectorAll('article.card')).map(c => ({
            cat: c.getAttribute('data-cat'),
            name: (c.querySelector('h2')||{}).textContent || '',
            tag: (c.querySelector('.ctag')||{}).textContent || '',
            desc: (c.querySelector('.cdesc')||{}).textContent || '',
            rows: Array.from(c.querySelectorAll('.row')).map(r => ({
              id: r.getAttribute('data-id'),
              title: (r.querySelector('.ttl')||{}).textContent || '',
              href: (r.querySelector('.go')||{}).href || ''
            }))
          }))
        })""")
        dump(key + ".json", g)

    b.close()
print("done")
