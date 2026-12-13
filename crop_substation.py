#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""수변전 특성 43문항 이미지 크롭 (PyMuPDF + WebP)."""
import glob
import json
import os
import sys

import cv2
import numpy as np
import pymupdf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from substation_data import PROBLEMS, TYPE_TITLES  # noqa: E402

ROOT = os.path.dirname(os.path.abspath(__file__))
PDF = glob.glob("/workspace/attachments/2026-12-13/*.pdf")[0]
OUT = os.path.join(ROOT, "images", "sub")
DPI = 160
S = DPI / 100.0
WEBP_Q = 80

os.makedirs(OUT, exist_ok=True)


def render(doc, page_idx, dpi):
    pix = doc[page_idx].get_pixmap(dpi=dpi)
    return np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)[:, :, :3].copy()


def ink_rows(im100):
    g = cv2.cvtColor(im100, cv2.COLOR_RGB2GRAY)
    h, w = g.shape
    return (g[:, int(0.11 * w):int(0.94 * w)] < 200).mean(axis=1)


def x_bounds(im100):
    """본문 좌우 경계(100dpi 픽셀). 제본 링이 있는 쪽을 감지해 본문 구간만 남긴다."""
    g = cv2.cvtColor(im100, cv2.COLOR_RGB2GRAY)
    h, w = g.shape
    col = (g[85:1088, :] < 120).mean(axis=0)
    left_ring = float(col[:80].max()) if w > 80 else 0.0
    right_ring = float(col[750:].max()) if w > 750 else 0.0
    if right_ring > 0.35 and right_ring >= left_ring:
        return 52, 780
    if left_ring > 0.35:
        return 80, 786
    return 52, 780


def snap(prof, y, pad):
    best, bestv = y, 1.0
    for yy in range(max(0, y - pad), min(len(prof) - 1, y + pad) + 1):
        if prof[yy] < bestv:
            best, bestv = yy, prof[yy]
    return best if bestv < 0.004 else y


def main():
    doc = pymupdf.open(PDF)
    cache = {}
    meta = []
    for pid in sorted(PROBLEMS):
        tcode, years, prio, book, probs, sols, check = PROBLEMS[pid]
        item = {
            "id": pid,
            "type_code": tcode,
            "type_title": TYPE_TITLES[tcode],
            "part": 1 if tcode <= 84 else 2 if tcode <= 87 else 3 if tcode == 88 else 4,
            "years": years,
            "priority": prio,
            "book_page": book,
            "checkpoint": check,
            "problem_imgs": [],
            "solution_imgs": [],
        }
        for kind, spec in (("p", probs), ("s", sols)):
            for i, (page, y0, y1) in enumerate(spec, 1):
                if page not in cache:
                    im160 = render(doc, page - 1, DPI)
                    im100 = render(doc, page - 1, 100)
                    xa, xb = x_bounds(im100)
                    cache[page] = (im160, ink_rows(im100), xa, xb)
                im160, prof, xa, xb = cache[page]
                top, bot = y0, y1
                if y0 > 140:
                    top = snap(prof, y0, 12)
                bot = snap(prof, bot, 12)
                # 해답 크롭은 잘린 줄이 있으면 다음 빈 줄까지 늘린다
                if kind == "s" and i == len(spec) and bot < 1090:
                    if float(prof[max(0, bot - 14):bot].max()) > 0.02:
                        lim = min(len(prof) - 1, bot + 70)
                        yy = bot
                        while yy < lim and not all(prof[k] <= 0.004 for k in range(yy, min(yy + 8, lim))):
                            yy += 1
                        bot = min(lim, yy + 3)
                if bot - top < 40:
                    bot = top + 40
                c = im160[int(top * S):int(bot * S), int(xa * S):int(xb * S)]
                name = f"{pid}-{kind}{i}.webp"
                cv2.imwrite(os.path.join(OUT, name), cv2.cvtColor(c, cv2.COLOR_RGB2BGR),
                            [cv2.IMWRITE_WEBP_QUALITY, WEBP_Q])
                item["problem_imgs" if kind == "p" else "solution_imgs"].append("images/sub/" + name)
        meta.append(item)
    print("problems:", len(meta),
          "imgs:", sum(len(m["problem_imgs"]) + len(m["solution_imgs"]) for m in meta))
    with open(os.path.join(ROOT, "data", "substation_problems.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
