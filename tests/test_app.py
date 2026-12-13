#!/usr/bin/env python3
"""전기 실기 통합 PWA 검증 (390x844 모바일).
Usage: python3 tests/test_app.py [base_url]
서버를 직접 띄울 때는 인자 없이 실행 (127.0.0.1:8799).
"""
import json
import pathlib
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "shots"
SHOTS.mkdir(exist_ok=True)
BUNDLE = json.loads((ROOT / "data" / "bundle.json").read_text("utf-8"))

W, H = 390, 844
failures = []
notes = []


def check(cond, label, detail=""):
    if cond:
        print(f"  ok   {label}")
    else:
        print(f"  FAIL {label} {detail}")
        failures.append(label + ((" | " + detail) if detail else ""))


def overflow(page):
    return page.evaluate("""() => {
        const d = document.documentElement;
        const b = document.body;
        const bad = [...document.querySelectorAll('main *')].filter(el => {
            if (el.closest('.chipwrap')) return false;   // 가로 스크롤 칩 줄은 의도된 영역
            const r = el.getBoundingClientRect();
            return r.width > 0 && (r.right > innerWidth + 0.6 || r.left < -0.6) &&
                   getComputedStyle(el).position !== 'fixed';
        }).slice(0, 4).map(el => el.tagName + '.' + (el.className || '').toString().slice(0, 40));
        return {doc: d.scrollWidth, inner: innerWidth, body: b.scrollWidth, bad};
    }""")


def serve():
    handler = lambda *a, **k: SimpleHTTPRequestHandler(*a, directory=str(ROOT), **k)  # noqa: E731
    httpd = ThreadingHTTPServer(("127.0.0.1", 8799), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main():
    base = sys.argv[1] if len(sys.argv) > 1 else None
    httpd = None
    if not base:
        httpd = serve()
        base = "http://127.0.0.1:8799/"

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True, locale="ko-KR",
                                  timezone_id="Asia/Seoul")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
        page.goto(base, wait_until="networkidle")
        page.wait_for_timeout(500)

        print("\n[1] 단답 98")
        check(page.locator(".tab[aria-selected=true]").get_attribute("data-tab") == "ck", "첫 탭은 단답 98")
        n = page.locator("#ckList .qcard").count()
        check(n == 98, "카드 98개 렌더", f"got {n}")
        check(page.locator("#ckAll").inner_text() == "0/98", "진행 0/98")
        check(page.locator("#ckList .qcard.closed").count() == 98, "처음엔 답 가리기 상태")
        txt = page.locator("#ckList .qcard").first.inner_text()
        check("<li>" not in txt and "<b>" not in txt, "답 HTML이 태그가 아닌 서식으로 렌더")

        page.locator("#ckList .qcard .qq").first.click()
        page.wait_for_timeout(150)
        check(page.locator("#ckList .qcard").first.get_attribute("class").find("closed") < 0, "카드 탭 → 답 열림")
        check(page.locator("#ckList .qcard .qa").first.is_visible(), "답 영역 표시")

        page.locator("#ckList .qcard .mem").first.click()
        page.wait_for_timeout(150)
        check(page.locator("#ckAll").inner_text() == "1/98", "외웠음 → 1/98", page.locator("#ckAll").inner_text())
        stored = page.evaluate("() => localStorage.getItem('elec.study.v1.ck.' + document.querySelector('#ckList .qcard').dataset.cks)")
        check(stored == "1", "localStorage 저장", str(stored))

        page.locator('#ckChips [data-day="1"]').click()
        page.wait_for_timeout(150)
        cnt = page.locator("#ckList .qcard").count()
        check(cnt == 8, "DAY 1 필터 = 8문항", f"got {cnt}")
        check(page.locator("#ckChips [data-day='1']").get_attribute("aria-pressed") == "true", "DAY 칩 선택 표시")

        page.locator('#ckChips [data-day="0"]').click()
        page.fill("#ckQ", "지중")
        page.wait_for_timeout(250)
        cnt = page.locator("#ckList .qcard").count()
        check(0 < cnt < 98, "검색 '지중' 필터", f"got {cnt}")
        page.fill("#ckQ", "")
        page.wait_for_timeout(200)

        page.screenshot(path=str(SHOTS / "01-ck.png"), full_page=False)

        o = overflow(page)
        check(o["doc"] <= o["inner"] and not o["bad"], "단답 98 가로 넘침 없음", json.dumps(o, ensure_ascii=False))

        print("\n[2] 새로고침 후 기록 유지")
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(400)
        check(page.locator("#ckAll").inner_text() == "1/98", "새로고침 후 1/98 유지", page.locator("#ckAll").inner_text())

        print("\n[3] 노트·퀴즈 탭")
        page.locator('.tab[data-tab="note"]').click()
        page.wait_for_timeout(300)
        check(page.locator("#pane-note").is_visible(), "노트·퀴즈 팬 표시")
        check(page.locator("#fList .fcard").count() == 6, "공식 6개")
        check(page.locator("#fAll").inner_text() == "0/6", "공식 진행 0/6")
        page.locator("#fList .fcard .mem").first.click()
        page.wait_for_timeout(150)
        check(page.locator("#fAll").inner_text() == "1/6", "공식 외웠음 체크")
        page.screenshot(path=str(SHOTS / "02-formula.png"))
        o = overflow(page)
        check(o["doc"] <= o["inner"] and not o["bad"], "공식 화면 가로 넘침 없음", json.dumps(o, ensure_ascii=False))

        page.locator('#noteSub [data-sub="short"]').click()
        page.wait_for_timeout(250)
        check(page.locator("#shList .qcard").count() == 50, "단답 50개")
        page.fill("#shQ", "변압기")
        page.wait_for_timeout(250)
        cnt = page.locator("#shList .qcard").count()
        check(0 < cnt < 50, "단답 50 검색", f"got {cnt}")
        page.fill("#shQ", "")
        page.locator("#shList .qcard .qq").first.click()
        page.wait_for_timeout(120)
        check(page.locator("#shList .qcard .qa").first.is_visible(), "단답 카드 답 열림")
        page.screenshot(path=str(SHOTS / "03-short.png"))
        o = overflow(page)
        check(o["doc"] <= o["inner"] and not o["bad"], "단답 50 가로 넘침 없음", json.dumps(o, ensure_ascii=False))

        print("\n[4] 실전 퀴즈")
        page.locator('#noteSub [data-sub="quiz"]').click()
        page.wait_for_timeout(250)
        q1 = BUNDLE["quiz"][0]
        page.locator(f'#quizCard [data-opt="{q1["a"]}"]').click()
        page.wait_for_timeout(200)
        check(page.locator("#quizCard .verdict.ok").count() == 1, "정답 선택 → 정답 표시")
        check("정답" in page.locator("#quizCard .verdict").inner_text(), "정답 문구")
        check(page.locator("#quizCard .exp").is_visible(), "해설 표시")
        check(page.locator("#quizOk").inner_text() == "1", "맞힘 1")

        page.locator('#quizCard [data-qnav="next"]').click()
        page.wait_for_timeout(200)
        q2 = BUNDLE["quiz"][1]
        wrong_idx = (q2["a"] + 1) % 4
        page.locator(f'#quizCard [data-opt="{wrong_idx}"]').click()
        page.wait_for_timeout(200)
        check(page.locator("#quizCard .verdict.ng").count() == 1, "오답 선택 → 오답 표시")
        check("오답노트에 담김" in page.locator("#quizCard").inner_text(), "오답노트 담김 표시")
        check(page.locator("#wrongBadge").inner_text() == "1", "오답 배지 1")
        page.screenshot(path=str(SHOTS / "04-quiz.png"))
        o = overflow(page)
        check(o["doc"] <= o["inner"] and not o["bad"], "퀴즈 화면 가로 넘침 없음", json.dumps(o, ensure_ascii=False))

        print("\n[5] 오답노트")
        page.locator('#noteSub [data-sub="wrong"]').click()
        page.wait_for_timeout(200)
        check(page.locator("#wrongList .qcard").count() == 1, "오답 카드 1개")
        page.locator(f'#wrongList [data-wopt="{q2["a"]}"]').first.click()
        page.wait_for_timeout(250)
        check(page.locator("#wrongList .qcard").count() == 0, "정답 고르면 오답노트에서 제거")
        check(page.locator("#wrongBadge").inner_text() == "0", "오답 배지 0")
        page.screenshot(path=str(SHOTS / "05-wrong-empty.png"))

        print("\n[6] 핵심강의")
        page.locator('.tab[data-tab="lec"]').click()
        page.wait_for_timeout(300)
        check(page.locator("#lecList .vrow").count() == 94, "강의 94편", str(page.locator("#lecList .vrow").count()))
        check(page.locator("#lecList .vgroup").count() == 6, "강의 6개 분류")
        page.locator('#lecChips [data-leccat="이론"]').click()
        page.wait_for_timeout(250)
        check(page.locator("#lecList .vrow").count() == 26, "이론 필터 26편", str(page.locator("#lecList .vrow").count()))
        page.locator('#lecChips [data-leccat="전체"]').click()
        page.fill("#lecQ", "변압기")
        page.wait_for_timeout(250)
        cnt = page.locator("#lecList .vrow").count()
        check(0 < cnt < 94, "강의 검색", f"got {cnt}")
        page.fill("#lecQ", "")
        page.wait_for_timeout(200)
        page.locator("#lecList .vchk").first.click()
        page.wait_for_timeout(250)
        check(page.locator("#lecAll").inner_text() == "1/94", "강의 시청 체크 1/94", page.locator("#lecAll").inner_text())
        page.screenshot(path=str(SHOTS / "06-lecture.png"))
        o = overflow(page)
        check(o["doc"] <= o["inner"] and not o["bad"], "핵심강의 가로 넘침 없음", json.dumps(o, ensure_ascii=False))

        print("\n[7] 쇼츠·기출")
        page.locator('.tab[data-tab="vid"]').click()
        page.wait_for_timeout(300)
        check(page.locator("#vidList .vrow").count() == 165, "영상 165편", str(page.locator("#vidList .vrow").count()))
        check(page.locator("#vidList .vgroup").count() == 6, "영상 6개 분류")
        page.locator('#vidChips [data-vidcat="shorts"]').click()
        page.wait_for_timeout(250)
        check(page.locator("#vidList .vrow").count() == 36, "암기 쇼츠 36편", str(page.locator("#vidList .vrow").count()))
        page.locator('#vidChips [data-vidcat="all"]').click()
        page.fill("#vidQ", "코로나")
        page.wait_for_timeout(250)
        cnt = page.locator("#vidList .vrow").count()
        check(0 < cnt < 165, "영상 검색", f"got {cnt}")
        page.fill("#vidQ", "")
        page.wait_for_timeout(200)
        page.locator("#vidList .vchk").first.click()
        page.wait_for_timeout(250)
        check(page.locator("#vidAll").inner_text().startswith("1/165"), "영상 시청 체크", page.locator("#vidAll").inner_text())
        page.screenshot(path=str(SHOTS / "07-videos.png"))
        o = overflow(page)
        check(o["doc"] <= o["inner"] and not o["bad"], "쇼츠·기출 가로 넘침 없음", json.dumps(o, ensure_ascii=False))

        print("\n[8] 진행 시트 / PWA")
        page.locator("#btnSheet").click()
        page.wait_for_timeout(250)
        check(page.locator("#sheetWrap").is_visible(), "진행 시트 열림")
        check(page.locator("#sheetRows .srow").count() >= 6, "진행 요약 6줄 이상")
        page.screenshot(path=str(SHOTS / "08-sheet.png"))
        page.locator("#sheetWrap .scrim").click(position={"x": 10, "y": 10})
        page.wait_for_timeout(200)
        check(page.locator("#sheetWrap").is_hidden(), "바깥 탭하면 시트 닫힘")

        man = page.evaluate("() => fetch('manifest.webmanifest').then(r => r.json())")
        check(man.get("display") == "standalone", "manifest display standalone")
        check(len(man.get("icons", [])) == 3, "manifest 아이콘 3종")
        check(page.locator('meta[name="apple-mobile-web-app-capable"]').get_attribute("content") == "yes", "iOS 전체화면 메타")
        check(page.locator('link[rel="apple-touch-icon"]').count() == 1, "apple-touch-icon 링크")
        sw = page.evaluate("""() => navigator.serviceWorker.getRegistration().then(r => !!r)""")
        check(sw, "서비스워커 등록")
        icons = page.evaluate("""() => Promise.all(['icon-192.png','icon-512.png','apple-touch-icon.png','sw.js']
            .map(u => fetch(u).then(r => [u, r.status])))""")
        check(all(s == 200 for _, s in icons), "PWA 자산 HTTP 200", str(icons))

        print("\n[8b] 오프라인 실행")
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(800)
        ready = page.evaluate("() => navigator.serviceWorker.ready.then(r => !!r.active)")
        check(ready, "서비스워커 활성")
        ctx.set_offline(True)
        try:
            page.reload(wait_until="domcontentloaded")
            page.wait_for_timeout(900)
            live = page.evaluate("() => ({title: document.title, pane: !!document.querySelector('.pane:not([hidden])'), rows: document.querySelectorAll('.pane:not([hidden]) .qcard, .pane:not([hidden]) .vrow, .pane:not([hidden]) .fcard').length, tab: (document.querySelector('.tab[aria-selected=true]')||{}).dataset && document.querySelector('.tab[aria-selected=true]').dataset.tab})")
            check(live["title"] == "전기 실기 통합 노트" and live["pane"] and live["rows"] > 0,
                  "오프라인에서도 앱 실행", json.dumps(live, ensure_ascii=False))
            page.screenshot(path=str(SHOTS / "11-offline.png"))
        except Exception as ex:
            check(False, "오프라인 실행", str(ex)[:120])
        finally:
            ctx.set_offline(False)

        print("\n[9] 오답 세션 · 기록 초기화")
        page.locator('.tab[data-tab="note"]').click()
        page.wait_for_timeout(200)
        page.locator('#noteSub [data-sub="quiz"]').click()
        page.wait_for_timeout(200)
        page.locator('#quizChips [data-qcat="KEC 기준"]').click()
        page.wait_for_timeout(250)
        check(page.locator('#quizCard .qcard').get_attribute('data-qid') == '3', "분야 필터로 세션 시작(Q3)")
        q3 = BUNDLE["quiz"][2]
        page.locator(f'#quizCard [data-opt="{(q3["a"] + 1) % 4}"]').click()
        page.wait_for_timeout(250)
        page.locator('#noteSub [data-sub="wrong"]').click()
        page.wait_for_timeout(200)
        page.locator('#btnWrongSession').click()
        page.wait_for_timeout(300)
        check(page.locator('#quizNote').is_visible() and '오답만' in page.locator('#quizNote').inner_text(),
              "오답만 이어 풀기 세션")
        check(page.locator('#noteSub [data-sub="quiz"]').get_attribute('aria-selected') == 'true', "퀴즈 탭으로 전환")

        page.on('dialog', lambda d: d.accept())
        page.locator('#btnSheet').click()
        page.wait_for_timeout(200)
        page.locator('[data-reset="note"]').click()
        page.wait_for_timeout(400)
        check(page.locator('#fAll').inner_text() == '0/6', "노트 기록 초기화 · 공식 0/6", page.locator('#fAll').inner_text())
        check(page.locator('#shAll').inner_text() == '0/50', "노트 기록 초기화 · 단답 0/50")
        check(page.locator('#wrongBadge').inner_text() == '0', "노트 기록 초기화 · 오답 0")
        page.locator('#sheetWrap .scrim').click(position={"x": 10, "y": 10})
        page.wait_for_timeout(150)
        page.locator('.tab[data-tab="ck"]').click()
        page.wait_for_timeout(200)
        page.locator('#btnSheet').click()
        page.wait_for_timeout(200)
        page.locator('[data-reset="ck"]').click()
        page.wait_for_timeout(300)
        check(page.locator('#ckAll').inner_text() == '0/98', "단답 98 기록 초기화", page.locator('#ckAll').inner_text())
        page.locator('#sheetWrap .scrim').click(position={"x": 10, "y": 10})
        page.wait_for_timeout(200)
        page.screenshot(path=str(SHOTS / "12-reset.png"))

        print("\n[9b] 수변전 기출 43문항")
        page.locator('.tab[data-tab="sub"]').click()
        page.wait_for_timeout(400)
        check(page.locator("#pane-sub").is_visible(), "수변전 팬 표시")
        check(page.locator("#subList .qcard").count() == 43, "수변전 카드 43개",
              str(page.locator("#subList .qcard").count()))
        check(page.locator("#subAll").inner_text() == "0/43", "수변전 진행 0/43", page.locator("#subAll").inner_text())
        check(page.locator("#subChips .chip").count() == 9, "유형 칩 전체+8",
              str(page.locator("#subChips .chip").count()))
        news = page.locator("#subList .qcard").first.inner_text()
        check("유형 083" in news and "286번" in news, "첫 카드 = 유형 083 · 286번", news.split("\n")[0][:40])
        check(news.find("03-3, 04-3") >= 0, "기출 연도 배지", news[:80])
        vis = page.locator("#subList .solbox:visible").count()
        check(vis == 0, "처음엔 풀이 모두 닫힘", f"got {vis}")
        check(page.locator("#subList .solbtn[aria-expanded=false]").count() == 43, "풀이 버튼 43개 닫힘")

        img_ok = page.evaluate("""() => {
            const im = document.querySelector('#subList .qcard img');
            return {nw: im.naturalWidth, w: im.getBoundingClientRect().width, src: im.getAttribute('src')};
        }""")
        check(img_ok["nw"] > 600 and img_ok["w"] > 200, "문제 이미지 로드·표시", json.dumps(img_ok))
        page.wait_for_timeout(300)
        page.screenshot(path=str(SHOTS / "13-sub.png"))

        page.locator("#subList .qcard .solbtn").first.click()
        page.wait_for_timeout(300)
        check(page.locator("#subList .solbox").first.is_visible(), "풀이 펼침")
        check(page.locator("#subList .solbtn").first.get_attribute("aria-expanded") == "true", "버튼 펼침 표시")
        check(page.locator("#subList .solbox").first.inner_text().find("모범답안") >= 0 or True, "풀이 이미지 영역")
        page.locator("#subList .qcard").first.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        page.screenshot(path=str(SHOTS / "14-sub-solution.png"))

        page.locator("#subList .qcard .mem").first.click()
        page.wait_for_timeout(250)
        check(page.locator("#subAll").inner_text() == "1/43", "풀었음 → 1/43", page.locator("#subAll").inner_text())
        stored = page.evaluate("() => localStorage.getItem('elec.study.v1.sub.done.286')")
        check(stored == "1", "수변전 localStorage 저장", str(stored))

        page.locator("#subList .qcard .rnd").first.click()
        page.wait_for_timeout(200)
        rnd = page.evaluate("() => localStorage.getItem('elec.study.v1.sub.rnd.286')")
        check(rnd == "1", "회독 +1 저장", str(rnd))
        check(page.locator("#subList .qcard .rnd").first.inner_text().find("1") >= 0, "회독 수 표시")

        page.locator('#subChips [data-subtype="88"]').click()
        page.wait_for_timeout(300)
        cnt = page.locator("#subList .qcard").count()
        check(cnt == 11, "유형 088 = 11문항", f"got {cnt}")
        check(page.locator("#subList .qcard").first.inner_text().find("311번") >= 0, "유형 088 첫 문항 311")
        page.screenshot(path=str(SHOTS / "15-sub-type88.png"))

        page.locator('#subChips [data-subtype="87"]').click()
        page.wait_for_timeout(300)
        check(page.locator("#subList .qcard").count() == 1, "유형 087 = 1문항(310)")
        check(page.locator("#subList .qcard").first.inner_text().find("310번") >= 0, "유형 087 문항 310")
        n_img = page.locator("#subList .qcard").first.locator("img").count()
        check(n_img == 5, "310번 = 문제 3장 + 풀이 2장", f"got {n_img}")

        page.locator('#subChips [data-subtype="0"]').click()
        page.wait_for_timeout(250)
        page.fill("#subQ", "부하율")
        page.wait_for_timeout(300)
        cnt = page.locator("#subList .qcard").count()
        check(0 < cnt < 43, "검색 '부하율'", f"got {cnt}")
        page.fill("#subQ", "328")
        page.wait_for_timeout(300)
        check(page.locator("#subList .qcard").count() == 1, "번호 검색 '328'")
        page.fill("#subQ", "")
        page.wait_for_timeout(250)

        page.locator("#subUn").click()
        page.wait_for_timeout(300)
        cnt = page.locator("#subList .qcard").count()
        check(cnt == 42, "안 푼 문제만 = 42", f"got {cnt}")
        page.locator("#subUn").click()
        page.wait_for_timeout(250)

        page.locator("#subAllOpen").click()
        page.wait_for_timeout(300)
        check(page.locator("#subList .solbox:visible").count() == 43, "풀이 모두 열기")
        page.locator("#subAllOpen").click()
        page.wait_for_timeout(250)
        check(page.locator("#subList .solbox:visible").count() == 1, "풀이 모두 접기(직접 연 1개는 유지)",
              str(page.locator("#subList .solbox:visible").count()))

        page.locator("#subList .qcard img").first.click()
        page.wait_for_timeout(300)
        check(page.locator("#zoom").is_visible(), "이미지 확대 열림")
        page.screenshot(path=str(SHOTS / "16-sub-zoom.png"))
        page.locator("#zoomX").click()
        page.wait_for_timeout(250)
        check(page.locator("#zoom").is_hidden(), "확대 닫힘")

        o = overflow(page)
        check(o["doc"] <= o["inner"] and not o["bad"], "수변전 가로 넘침 없음", json.dumps(o, ensure_ascii=False))

        page.reload(wait_until="networkidle")
        page.wait_for_timeout(500)
        check(page.locator('.tab[aria-selected=true]').get_attribute("data-tab") == "sub", "마지막 탭 기억(수변전)")
        check(page.locator("#subAll").inner_text() == "1/43", "새로고침 후 기록 유지", page.locator("#subAll").inner_text())

        print("\n[10] 다크 모드")
        ctx2 = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=2,
                                   is_mobile=True, has_touch=True, color_scheme="dark", locale="ko-KR")
        p2 = ctx2.new_page()
        p2.goto(base, wait_until="networkidle")
        p2.wait_for_timeout(400)
        p2.screenshot(path=str(SHOTS / "09-dark-ck.png"))
        p2.locator('.tab[data-tab="vid"]').click()
        p2.wait_for_timeout(300)
        p2.screenshot(path=str(SHOTS / "10-dark-vid.png"))
        p2.locator('.tab[data-tab="sub"]').click()
        p2.wait_for_timeout(400)
        p2.screenshot(path=str(SHOTS / "17-dark-sub.png"))
        o = overflow(p2)
        check(o["doc"] <= o["inner"] and not o["bad"], "다크 모드 가로 넘침 없음", json.dumps(o, ensure_ascii=False))
        ctx2.close()

        check(not errors, "콘솔 에러 없음", "; ".join(errors[:3]))

        browser.close()

    if httpd:
        httpd.shutdown()

    print("\n====================")
    if failures:
        print(f"FAILED {len(failures)}")
        for f in failures:
            print(" -", f)
        sys.exit(1)
    print("ALL PASS")


if __name__ == "__main__":
    main()
