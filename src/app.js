(function () {
  'use strict';

  var D = __DATA__;
  var CK = D.ck.data, DAYS = D.ck.days, F = D.F, SH = D.short, QZ = D.quiz,
      CATS = D.CATS, LEC = D.lec, VG = D.vg, SUB = D.sub || [];

  var P = 'elec.study.v1.';
  var QBY = {};
  QZ.forEach(function (q) { QBY[q.id] = q; });

  var ICO = {
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.6 2.6 5-5.2"/></svg>',
    no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4 10-11"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.6 12S6 5.6 12 5.6 21.4 12 21.4 12S18 18.4 12 18.4 2.6 12 2.6 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 6c.5-.1.9-.1 1.4-.1 6 0 9.4 6.1 9.4 6.1a17 17 0 0 1-2.6 3.4M6.2 7.6A16.7 16.7 0 0 0 2.6 12S6 18.1 12 18.1c1.5 0 2.8-.4 4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>'
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function get(k) { try { return localStorage.getItem(P + k); } catch (e) { return null; } }
  function put(k, v) {
    try { if (v === null || v === undefined) localStorage.removeItem(P + k); else localStorage.setItem(P + k, v); }
    catch (e) {}
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

  var toastT;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.remove('on'); }, 1800);
  }

  /* ---------------- state ---------------- */
  var S = {
    tab: 'ck',
    ck: { day: 0, q: '', hide: true, unmem: false, open: {} },
    note: { sub: 'formula', shortCat: '전체', shortQ: '', shortHide: true, shortUnmem: false, shortOpen: {} },
    quiz: { cat: '전체', ids: [], pos: 0 },
    lec: { cat: '전체', q: '', unseen: false },
    vid: { cat: 'all', q: '', unseen: false },
    sub: { type: 0, q: '', un: false, allOpen: false, open: {} }
  };
  var retryPicks = {};

  /* 검색용 평문 캐시 */
  var tmpEl = document.createElement('div');
  CK.forEach(function (it) {
    tmpEl.innerHTML = it.a || '';
    it.plain = (it.q + ' ' + tmpEl.textContent + ' ' + (it.note || '')).toLowerCase();
  });
  SH.forEach(function (it) {
    tmpEl.innerHTML = it.a || '';
    it.plain = (it.q + ' ' + tmpEl.textContent + ' ' + it.cat).toLowerCase();
  });
  SUB.forEach(function (it) {
    it.plain = (it.id + '번 유형' + it.type_code + ' ' + it.type_title + ' ' + it.years + ' '
      + (it.checkpoint || '')).toLowerCase();
  });

  function chipScroll(wrap) { return wrap ? wrap.scrollLeft : 0; }
  function restoreScroll(wrap, x) { if (wrap) wrap.scrollLeft = x; }

  /* ---------------- 단답 98 ---------------- */
  function ckDone(n) { return get('ck.' + n) === '1'; }
  function ckCard(it) {
    var done = ckDone(it.n);
    var open = S.ck.hide ? !!S.ck.open[it.n] : true;
    return '<article class="qcard' + (open ? '' : ' closed') + (done ? ' mem-on' : '') + '" data-cks="' + it.n + '">' +
      '<div class="qhead"><span class="qn">' + pad(it.n) + '</span><span class="qday">DAY ' + it.d + '</span>' +
      '<button class="mem" type="button" data-mem="' + it.n + '" aria-pressed="' + done + '">' + (done ? '외웠음 ✓' : '외웠음') + '</button></div>' +
      '<p class="qq">' + esc(it.q) + '</p>' +
      '<div class="qa">' + (it.a || '') +
      (it.note ? '<p class="qnote"><b>POINT</b>' + esc(it.note) + '</p>' : '') + '</div>' +
      '<p class="hint">답 보기<span>⌄</span></p>' +
      '</article>';
  }
  function renderCk() {
    var doneTotal = CK.filter(function (it) { return ckDone(it.n); }).length;
    $('#ckAll').textContent = doneTotal + '/' + CK.length;
    $('#ckBar').style.width = pct(doneTotal, CK.length) + '%';
    var dayObj = null;
    DAYS.forEach(function (d) { if (d.d === S.ck.day) dayObj = d; });
    if (dayObj) {
      var dd = CK.filter(function (it) { return it.d === dayObj.d && ckDone(it.n); }).length;
      $('#ckLeft').textContent = 'DAY ' + dayObj.d + ' · ' + dd + '/' + dayObj.n + ' 외웠음';
    } else {
      $('#ckLeft').textContent = (CK.length - doneTotal) + '문항 남음';
    }

    var wrap = $('#ckChips').parentElement;
    var sx = chipScroll(wrap);
    var chips = '<button class="chip" type="button" data-day="0" aria-pressed="' + (S.ck.day === 0) + '">전체 <b>' + CK.length + '</b></button>';
    DAYS.forEach(function (d) {
      var n = CK.filter(function (it) { return it.d === d.d && ckDone(it.n); }).length;
      chips += '<button class="chip" type="button" data-day="' + d.d + '" aria-pressed="' + (S.ck.day === d.d) + '">DAY ' + d.d + ' <b>' + n + '/' + d.n + '</b></button>';
    });
    $('#ckChips').innerHTML = chips;
    restoreScroll(wrap, sx);

    var term = S.ck.q.trim().toLowerCase();
    var list = CK.filter(function (it) {
      if (S.ck.day && it.d !== S.ck.day) return false;
      if (S.ck.unmem && ckDone(it.n)) return false;
      if (term && it.plain.indexOf(term) < 0) return false;
      return true;
    });
    $('#ckList').innerHTML = list.map(ckCard).join('');
    $('#ckCount').textContent = list.length + '문항' + (list.length === CK.length ? '' : ' · 전체 ' + CK.length);
    $('#ckEmpty').classList.toggle('on', !list.length);
    paintNav();
  }

  /* ---------------- 공식 6 ---------------- */
  function renderFormula() {
    var done = F.filter(function (f) { return get('f.' + f.id) === '1'; }).length;
    $('#fAll').textContent = done + '/' + F.length;
    $('#fBar').style.width = pct(done, F.length) + '%';
    $('#fList').innerHTML = F.map(function (f) {
      var on = get('f.' + f.id) === '1';
      return '<article class="qcard fcard' + (on ? ' mem-on' : '') + '">' +
        '<div class="qhead"><span class="qn">F' + f.id + '</span><span class="qday">' + esc(f.cat) + '</span>' +
        '<button class="mem" type="button" data-fmem="' + f.id + '" aria-pressed="' + on + '">' + (on ? '외웠음 ✓' : '외웠음') + '</button></div>' +
        '<h3 class="fttl">' + esc(f.title) + '</h3>' +
        '<pre class="flines">' + esc(f.lines.join('\n')) + '</pre>' +
        '<ul class="funits">' + f.units.map(function (u) { return '<li>' + esc(u) + '</li>'; }).join('') + '</ul>' +
        '<div class="feg"><b>적용 예</b>' + (f.eg || []).map(function (e) { return '<p>' + esc(e) + '</p>'; }).join('') + '</div>' +
        (f.note ? '<p class="qnote"><b>NOTE</b>' + esc(f.note) + '</p>' : '') +
        '</article>';
    }).join('');
    paintNav();
  }

  /* ---------------- 단답 50 ---------------- */
  function shCard(it) {
    var done = get('short.' + it.id) === '1';
    var open = S.note.shortHide ? !!S.note.shortOpen[it.id] : true;
    return '<article class="qcard' + (open ? '' : ' closed') + (done ? ' mem-on' : '') + '" data-shs="' + it.id + '">' +
      '<div class="qhead"><span class="qn">S' + pad(it.id) + '</span><span class="qday">' + esc(it.cat) + '</span>' +
      '<button class="mem" type="button" data-shmem="' + it.id + '" aria-pressed="' + done + '">' + (done ? '외웠음 ✓' : '외웠음') + '</button></div>' +
      '<p class="qq">' + esc(it.q) + '</p>' +
      '<div class="qa">' + (it.a || '') + '</div>' +
      '<p class="hint">답 보기<span>⌄</span></p>' +
      '</article>';
  }
  function renderShort() {
    var done = SH.filter(function (it) { return get('short.' + it.id) === '1'; }).length;
    $('#shAll').textContent = done + '/' + SH.length;
    $('#shBar').style.width = pct(done, SH.length) + '%';
    $('#shLeft').textContent = (SH.length - done) + '문항 남음';

    var wrap = $('#shChips').parentElement;
    var sx = chipScroll(wrap);
    var chips = '<button class="chip" type="button" data-shcat="전체" aria-pressed="' + (S.note.shortCat === '전체') + '">전체 <b>' + SH.length + '</b></button>';
    CATS.forEach(function (c) {
      var n = SH.filter(function (it) { return it.cat === c && get('short.' + it.id) === '1'; }).length;
      var t = SH.filter(function (it) { return it.cat === c; }).length;
      chips += '<button class="chip" type="button" data-shcat="' + esc(c) + '" aria-pressed="' + (S.note.shortCat === c) + '">' + esc(c) + ' <b>' + n + '/' + t + '</b></button>';
    });
    $('#shChips').innerHTML = chips;
    restoreScroll(wrap, sx);

    var term = S.note.shortQ.trim().toLowerCase();
    var list = SH.filter(function (it) {
      if (S.note.shortCat !== '전체' && it.cat !== S.note.shortCat) return false;
      if (S.note.shortUnmem && get('short.' + it.id) === '1') return false;
      if (term && it.plain.indexOf(term) < 0) return false;
      return true;
    });
    $('#shList').innerHTML = list.map(shCard).join('');
    $('#shEmpty').classList.toggle('on', !list.length);
    paintNav();
  }

  /* ---------------- 퀴즈 30 ---------------- */
  function buildQuiz(cat) {
    S.quiz.cat = cat;
    S.quiz.ids = QZ.filter(function (q) { return cat === '전체' || q.cat === cat; }).map(function (q) { return q.id; });
    S.quiz.pos = 0;
    paintQuizChips();
    renderQuiz();
  }
  function paintQuizChips() {
    var chips = '<button class="chip" type="button" data-qcat="전체" aria-pressed="' + (S.quiz.cat === '전체') + '">전체 <b>' + QZ.length + '</b></button>';
    CATS.forEach(function (c) {
      var n = QZ.filter(function (q) { return q.cat === c; }).length;
      chips += '<button class="chip" type="button" data-qcat="' + esc(c) + '" aria-pressed="' + (S.quiz.cat === c) + '">' + esc(c) + ' <b>' + n + '</b></button>';
    });
    $('#quizChips').innerHTML = chips;
  }
  function renderQuiz() {
    var ids = S.quiz.ids;
    var note = $('#quizNote');
    if (S.quiz.cat === '오답') {
      note.hidden = false;
      note.innerHTML = '오답만 이어 푸는 중 · ' + ids.length + '문항<button type="button" data-qcat="전체">전체 문제로</button>';
    } else {
      note.hidden = true;
      note.innerHTML = '';
    }
    if (!ids.length) {
      $('#quizCard').innerHTML = '<div class="empty on"><b>이 분야 문제가 없어요</b>다른 분야를 골라 주세요.</div>';
      paintQuizStats();
      return;
    }
    if (S.quiz.pos < 0) S.quiz.pos = 0;
    if (S.quiz.pos > ids.length - 1) S.quiz.pos = ids.length - 1;
    var q = QBY[ids[S.quiz.pos]];
    var ans = get('q.' + q.id);
    var answered = ans === '1' || ans === '0';
    var pick = get('qpick.' + q.id);
    var opts = q.opts.map(function (o, i) {
      var cls = 'opt';
      if (answered) {
        if (i === q.a) cls += ' ok';
        else if (String(pick) === String(i)) cls += ' ng';
      }
      return '<button class="' + cls + '" type="button" data-opt="' + i + '"' + (answered ? ' disabled' : '') + '>' +
        '<span class="k">' + 'ABCD'.charAt(i) + '</span><span class="ot">' + esc(o) + '</span></button>';
    }).join('');
    var fb = '';
    if (answered) {
      fb = ans === '1'
        ? '<div class="verdict ok">' + ICO.ok + '정답</div>'
        : '<div class="verdict ng">' + ICO.no + '오답 — 정답은 ' + 'ABCD'.charAt(q.a) + '</div>';
      fb += '<div class="exp"><b>해설</b>' + esc(q.exp) + '</div>';
      fb += '<div class="qfoot"><button class="mini" type="button" data-qretry="' + q.id + '">이 문제 다시 풀기</button>' +
        (ans === '0' ? '<span class="wtag">오답노트에 담김</span>' : '') + '</div>';
    }
    var pos = S.quiz.pos, last = ids.length - 1;
    $('#quizCard').innerHTML =
      '<article class="qcard quiz" data-qid="' + q.id + '">' +
        '<div class="qhead"><span class="qn">Q' + pad(q.id) + '</span><span class="qday">' + esc(q.cat) + '</span></div>' +
        '<p class="qq">' + esc(q.q) + '</p>' +
        '<div class="opts">' + opts + '</div>' + fb +
      '</article>' +
      '<div class="qnav">' +
        '<button type="button" data-qnav="prev"' + (pos === 0 ? ' disabled' : '') + '>← 이전</button>' +
        '<span class="pos">' + (pos + 1) + ' / ' + ids.length + '</span>' +
        '<button type="button" data-qnav="next"' + (pos === last ? ' disabled' : '') + '>다음 →</button>' +
      '</div>';
    paintQuizStats();
  }
  function paintQuizStats() {
    var answered = 0, ok = 0;
    QZ.forEach(function (q) {
      var v = get('q.' + q.id);
      if (v === '1' || v === '0') answered++;
      if (v === '1') ok++;
    });
    $('#quizOk').textContent = ok;
    $('#quizRate').textContent = answered + ' 푼 · ' + pct(ok, answered) + '%';
    paintNav();
  }
  function answerQuiz(id, idx) {
    var q = QBY[id];
    var ok = idx === q.a;
    put('q.' + id, ok ? '1' : '0');
    put('qpick.' + id, String(idx));
    renderQuiz();
    paintWrong();
    toast(ok ? '정답이에요' : '오답 — 해설을 확인하세요');
  }

  /* ---------------- 오답노트 ---------------- */
  function wrongIds() { return QZ.filter(function (q) { return get('q.' + q.id) === '0'; }).map(function (q) { return q.id; }); }
  function wrongCard(q) {
    var rp = retryPicks[q.id];
    var opts = q.opts.map(function (o, i) {
      var cls = 'opt';
      if (rp !== undefined) {
        if (i === q.a) cls += ' ok';
        else if (i === rp) cls += ' ng';
      }
      return '<button class="' + cls + '" type="button" data-wopt="' + i + '" data-wid="' + q.id + '">' +
        '<span class="k">' + 'ABCD'.charAt(i) + '</span><span class="ot">' + esc(o) + '</span></button>';
    }).join('');
    var fb = '';
    if (rp !== undefined) {
      fb = '<div class="verdict ' + (rp === q.a ? 'ok' : 'ng') + '">' + (rp === q.a ? ICO.ok + '정답' : ICO.no + '아직 아니에요 — 정답은 ' + 'ABCD'.charAt(q.a)) + '</div>' +
        '<div class="exp"><b>해설</b>' + esc(q.exp) + '</div>';
    }
    return '<article class="qcard quiz">' +
      '<div class="qhead"><span class="qn">Q' + pad(q.id) + '</span><span class="qday">' + esc(q.cat) + '</span></div>' +
      '<p class="qq">' + esc(q.q) + '</p><div class="opts">' + opts + '</div>' + fb + '</article>';
  }
  function paintWrong() {
    var ids = wrongIds();
    $('#wrongBadge').textContent = ids.length;
    $('#wrongCount').textContent = ids.length + '문항';
    $('#wrongBar').style.width = pct(QZ.length - ids.length, QZ.length) + '%';
    $('#btnWrongSession').disabled = !ids.length;
    $('#wrongEmpty').classList.toggle('on', !ids.length);
    $('#wrongList').innerHTML = ids.map(function (id) { return wrongCard(QBY[id]); }).join('');
    paintNav();
  }
  function renderWrong() { paintWrong(); }

  function answerWrong(id, idx) {
    var q = QBY[id];
    if (idx === q.a) {
      put('q.' + id, '1');
      put('qpick.' + id, null);
      delete retryPicks[id];
      paintWrong();
      toast('정답! 오답노트에서 지웠어요');
    } else {
      retryPicks[id] = idx;
      paintWrong();
    }
  }

  /* ---------------- 강의·영상 공통 행 ---------------- */
  function vrow(v, key) {
    var vid = v[key];
    var on = get('v.' + vid) === '1';
    return '<li class="vrow' + (on ? ' seen' : '') + '">' +
      '<span class="vnum">' + pad(v.n) + '</span>' +
      '<a class="vt" href="' + esc(v.href) + '" target="_blank" rel="noopener noreferrer">' + esc(v.title) + '</a>' +
      (v.dur ? '<span class="vdur">' + esc(v.dur) + '</span>' : '') +
      '<button class="vchk" type="button" data-vchk="' + esc(vid) + '" aria-pressed="' + on + '" aria-label="시청 체크">' + ICO.check + '</button>' +
      '</li>';
  }

  /* ---------------- 핵심강의 ---------------- */
  function renderLec() {
    var total = 0, seen = 0;
    LEC.forEach(function (g) {
      g.rows.forEach(function (r) { total++; if (get('v.' + r.vid) === '1') seen++; });
    });
    $('#lecAll').textContent = seen + '/' + total;
    $('#lecBar').style.width = pct(seen, total) + '%';
    $('#lecLeft').textContent = (total - seen) + '편 남음';

    var wrap = $('#lecChips').parentElement;
    var sx = chipScroll(wrap);
    var chips = '<button class="chip" type="button" data-leccat="전체" aria-pressed="' + (S.lec.cat === '전체') + '">전체 <b>' + total + '</b></button>';
    LEC.forEach(function (g) {
      var s = g.rows.filter(function (r) { return get('v.' + r.vid) === '1'; }).length;
      chips += '<button class="chip" type="button" data-leccat="' + esc(g.name) + '" aria-pressed="' + (S.lec.cat === g.name) + '">' + esc(g.name) + ' <b>' + s + '/' + g.rows.length + '</b></button>';
    });
    $('#lecChips').innerHTML = chips;
    restoreScroll(wrap, sx);

    var term = S.lec.q.trim().toLowerCase();
    var html = '', shown = 0;
    LEC.forEach(function (g) {
      if (S.lec.cat !== '전체' && g.name !== S.lec.cat) return;
      var rows = g.rows.filter(function (r) {
        if (S.lec.unseen && get('v.' + r.vid) === '1') return false;
        if (term && r.title.toLowerCase().indexOf(term) < 0) return false;
        return true;
      });
      if (!rows.length) return;
      shown += rows.length;
      var sCount = g.rows.filter(function (r) { return get('v.' + r.vid) === '1'; }).length;
      html += '<article class="vgroup">' +
        '<div class="vghead"><span class="vgname">' + esc(g.name) + '</span>' +
        (g.tag ? '<span class="vgtag">' + esc(g.tag) + '</span>' : '') +
        '<span class="vgprog' + (sCount === g.rows.length ? ' done' : '') + '">' + sCount + '/' + g.rows.length + '</span></div>' +
        '<p class="vgdesc">' + esc(g.desc) + '</p>' +
        (g.pl ? '<a class="plink" href="' + esc(g.pl) + '" target="_blank" rel="noopener noreferrer">▶ ' + esc(g.plText) + '</a>' : '') +
        '<ol class="vlist">' + rows.map(function (r) { return vrow(r, 'vid'); }).join('') + '</ol>' +
      '</article>';
    });
    $('#lecList').innerHTML = html;
    $('#lecCount').textContent = shown + '편' + (shown === total ? '' : ' · 전체 ' + total);
    $('#lecEmpty').classList.toggle('on', !shown);
    paintNav();
  }

  /* ---------------- 쇼츠·기출 ---------------- */
  function renderVid() {
    var total = 0, seen = 0;
    VG.forEach(function (g) {
      g.rows.forEach(function (r) { total++; if (get('v.' + r.id) === '1') seen++; });
    });
    $('#vidAll').textContent = seen + '/' + total;
    $('#vidBar').style.width = pct(seen, total) + '%';
    $('#vidLeft').textContent = (total - seen) + '편 남음';

    var wrap = $('#vidChips').parentElement;
    var sx = chipScroll(wrap);
    var chips = '<button class="chip" type="button" data-vidcat="all" aria-pressed="' + (S.vid.cat === 'all') + '">전체 <b>' + total + '</b></button>';
    VG.forEach(function (g) {
      var s = g.rows.filter(function (r) { return get('v.' + r.id) === '1'; }).length;
      chips += '<button class="chip" type="button" data-vidcat="' + esc(g.key) + '" aria-pressed="' + (S.vid.cat === g.key) + '">' + esc(g.name) + ' <b>' + s + '/' + g.rows.length + '</b></button>';
    });
    $('#vidChips').innerHTML = chips;
    restoreScroll(wrap, sx);

    var term = S.vid.q.trim().toLowerCase();
    var html = '', shown = 0;
    VG.forEach(function (g) {
      if (S.vid.cat !== 'all' && g.key !== S.vid.cat) return;
      var rows = g.rows.filter(function (r) {
        if (S.vid.unseen && get('v.' + r.id) === '1') return false;
        if (term && r.title.toLowerCase().indexOf(term) < 0) return false;
        return true;
      });
      if (!rows.length) return;
      shown += rows.length;
      var sCount = g.rows.filter(function (r) { return get('v.' + r.id) === '1'; }).length;
      html += '<article class="vgroup">' +
        '<div class="vghead"><span class="vgname">' + esc(g.name) + '</span>' +
        (g.tag ? '<span class="vgtag">' + esc(g.tag) + '</span>' : '') +
        '<span class="vgprog' + (sCount === g.rows.length ? ' done' : '') + '">' + sCount + '/' + g.rows.length + '</span></div>' +
        '<p class="vgdesc">' + esc(g.desc) + '</p>' +
        '<ol class="vlist">' + rows.map(function (r) { return vrow(r, 'id'); }).join('') + '</ol>' +
      '</article>';
    });
    $('#vidList').innerHTML = html;
    $('#vidCount').textContent = shown + '편' + (shown === total ? '' : ' · 전체 ' + total);
    $('#vidEmpty').classList.toggle('on', !shown);
    paintNav();
  }

  /* ---------------- 수변전 기출 풀이 ---------------- */
  var TYPES = (function () {
    var seen = {}, out = [];
    SUB.forEach(function (it) {
      if (!seen[it.type_code]) { seen[it.type_code] = 1; out.push({ code: it.type_code, title: it.type_title }); }
    });
    out.sort(function (a, b) { return a.code - b.code; });
    return out;
  })();
  var TYPE_NOTE = {
    83: '부등률 = 각 수용가 최대수요전력의 합 ÷ 합성 최대수요전력, 4 이상',
    84: '수용률·부등률로 수용가 합성 최대수요전력 계산',
    85: '수전전압을 한 번에 강압 — 변압기 용량 산정',
    86: '1차·2차로 나누어 두 번 강압 — 변압기 용량 산정',
    87: '부하설비표·전력퓨즈·배전용 변압기 정격으로 용량 선정',
    88: '부하율 = 평균전력 ÷ 최대수요전력 × 100[%], 부하곡선 면적',
    89: '설비용량·수용률·부등률로 계약전력 산정',
    90: '상정부하 = 표준부하[kVA/㎡] × 연면적[㎡]',
    1: 'PART 1 · 부등률, 수용률 — 유형 083·084',
    2: 'PART 2 · 수변전 특성에 따른 변압기 용량 — 유형 085·086·087',
    3: 'PART 3 · 부하율 및 부하곡선 — 유형 088',
    4: 'PART 4 · 상정부하에 따른 변압기 용량 — 유형 089·090'
  };
  function pad3(n) { return ('00' + n).slice(-3); }
  function subDone(n) { return get('sub.done.' + n) === '1'; }
  function subRnd(n) { return parseInt(get('sub.rnd.' + n) || '0', 10) || 0; }
  function subIsOpen(n) { return S.sub.allOpen || !!S.sub.open[n]; }
  function subImgs(list, id, kind) {
    return list.map(function (src, i) {
      var label = id + '번 ' + kind + (list.length > 1 ? ' (' + (i + 1) + '/' + list.length + ')' : '');
      return '<figure class="imgwrap"><img src="' + esc(src) + '" alt="' + esc(label) +
        '" loading="lazy" decoding="async" data-zoom="' + esc(src) + '" data-zlabel="' + esc(label) + '"></figure>';
    }).join('');
  }
  function subCard(it) {
    var done = subDone(it.id), open = subIsOpen(it.id), rnd = subRnd(it.id);
    var pri = it.priority === '동' ? ' pri-동' : '';
    return '<article class="qcard subcard' + (done ? ' done' : '') + '" data-subcard="' + it.id + '">' +
      '<div class="qhead">' +
        '<span class="qn">유형 ' + pad3(it.type_code) + '</span>' +
        '<span class="qnum">' + it.id + '번</span>' +
        '<span class="qday">' + esc(it.years) + '</span>' +
        '<span class="qpri' + pri + '">' + esc(it.priority) + '</span>' +
      '</div>' +
      subImgs(it.problem_imgs, it.id, '문제') +
      '<button class="solbtn" type="button" data-subopen="' + it.id + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        (open ? ICO.eyeOff + '풀이 접기' : ICO.eye + '풀이 및 정답 확인') + '</button>' +
      '<div class="solbox"' + (open ? '' : ' hidden') + '>' + subImgs(it.solution_imgs, it.id, '풀이') + '</div>' +
      '<div class="subfoot">' +
        '<button class="rnd" type="button" data-subrnd="' + it.id + '" aria-label="' + it.id + '번 회독 1회 추가">회독 <b>' + rnd + '회</b> +1</button>' +
        '<button class="mem" type="button" data-subdone="' + it.id + '" aria-pressed="' + (done ? 'true' : 'false') + '">' +
          (done ? '풀었음 ✓' : '✓ 풀었음') + '</button>' +
      '</div>' +
      '</article>';
  }
  function renderSub() {
    var doneTotal = SUB.filter(function (it) { return subDone(it.id); }).length;
    $('#subAll').textContent = doneTotal + '/' + SUB.length;
    $('#subBar').style.width = pct(doneTotal, SUB.length) + '%';
    $('#subLeft').textContent = (SUB.length - doneTotal) + '문항 남음 · ' + doneTotal + '문항 완료';

    var wrap = $('#subChips').parentElement;
    var sx = chipScroll(wrap);
    var chips = '<button class="chip" type="button" data-subtype="0" aria-pressed="' + (S.sub.type === 0) + '">전체 <b>' + doneTotal + '/' + SUB.length + '</b></button>';
    TYPES.forEach(function (t) {
      var all = SUB.filter(function (it) { return it.type_code === t.code; });
      var d = all.filter(function (it) { return subDone(it.id); }).length;
      chips += '<button class="chip" type="button" data-subtype="' + t.code + '" aria-pressed="' + (S.sub.type === t.code) + '">' +
        pad3(t.code) + ' ' + esc(t.title) + ' <b>' + d + '/' + all.length + '</b></button>';
    });
    $('#subChips').innerHTML = chips;
    restoreScroll(wrap, sx);

    $('#subAllOpen').setAttribute('aria-pressed', String(S.sub.allOpen));
    $('#subUn').setAttribute('aria-pressed', String(S.sub.un));

    var intro = $('#subIntro');
    if (S.sub.type) {
      var tt = '';
      TYPES.forEach(function (t) { if (t.code === S.sub.type) tt = t.title; });
      intro.innerHTML = '<b>유형 ' + pad3(S.sub.type) + ' ' + esc(tt) + '</b> · ' + esc(TYPE_NOTE[S.sub.type] || '');
    } else {
      intro.innerHTML = '<b>PART 1~4 · 8개 유형 · ' + SUB.length + '문항</b> · 부등률부터 상정부하까지 순서대로';
    }

    var term = S.sub.q.trim().toLowerCase();
    var list = SUB.filter(function (it) {
      if (S.sub.type && it.type_code !== S.sub.type) return false;
      if (S.sub.un && subDone(it.id)) return false;
      if (term && it.plain.indexOf(term) < 0) return false;
      return true;
    });
    $('#subList').innerHTML = list.map(subCard).join('');
    $('#subCount').textContent = list.length + '문항' + (list.length === SUB.length ? '' : ' · 전체 ' + SUB.length);
    $('#subEmpty').classList.toggle('on', !list.length);
    paintNav();
  }
  function openZoom(src, label) {
    var z = $('#zoom');
    var im = $('#zoomImg');
    im.src = src;
    im.alt = label || '';
    $('#zoomHint').textContent = label ? label + ' · 손가락으로 벌려 확대' : '손가락으로 벌려 확대';
    z.hidden = false;
    z.scrollTop = 0;
    z.scrollLeft = 0;
  }
  function closeZoom() { $('#zoom').hidden = true; $('#zoomImg').src = ''; }

  /* ---------------- 탭 / 진행률 ---------------- */
  function setTab(t) {
    if (['ck', 'note', 'lec', 'vid', 'sub'].indexOf(t) < 0) t = 'ck';
    S.tab = t;
    $$('.pane').forEach(function (p) { p.hidden = p.id !== 'pane-' + t; });
    $$('.tab').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === t)); });
    put('tab', t);
    window.scrollTo(0, 0);
    if (t === 'ck') renderCk();
    else if (t === 'note') renderNote();
    else if (t === 'lec') renderLec();
    else if (t === 'vid') renderVid();
    else renderSub();
    paintNav();
  }
  function setSub(s) {
    S.note.sub = s;
    $$('#noteSub button').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-sub') === s)); });
    $$('.subpane').forEach(function (p) { p.hidden = p.getAttribute('data-sub') !== s; });
    if (s === 'formula') renderFormula();
    else if (s === 'short') renderShort();
    else if (s === 'quiz') renderQuiz();
    else renderWrong();
  }
  function renderNote() {
    renderFormula();
    renderShort();
    renderQuiz();
    paintWrong();
    setSub(S.note.sub);
  }
  function paintNav() {
    var ckDone = CK.filter(function (it) { return get('ck.' + it.n) === '1'; }).length;
    var fDone = F.filter(function (f) { return get('f.' + f.id) === '1'; }).length;
    var shDone = SH.filter(function (it) { return get('short.' + it.id) === '1'; }).length;
    var qDone = QZ.filter(function (q) { return get('q.' + q.id) === '1'; }).length;
    var lecT = 0, lecS = 0;
    LEC.forEach(function (g) { g.rows.forEach(function (r) { lecT++; if (get('v.' + r.vid) === '1') lecS++; }); });
    var vidT = 0, vidS = 0;
    VG.forEach(function (g) { g.rows.forEach(function (r) { vidT++; if (get('v.' + r.id) === '1') vidS++; }); });
    var noteDone = fDone + shDone + qDone, noteTotal = F.length + SH.length + QZ.length;
    var subDoneN = SUB.filter(function (it) { return subDone(it.id); }).length;
    var bars = {
      ck: ckDone / CK.length,
      note: noteDone / noteTotal,
      lec: lecT ? lecS / lecT : 0,
      vid: vidT ? vidS / vidT : 0,
      sub: SUB.length ? subDoneN / SUB.length : 0
    };
    Object.keys(bars).forEach(function (k) {
      var b = $('[data-navbar="' + k + '"]');
      if (b) b.style.width = (bars[k] * 100).toFixed(1) + '%';
    });
  }

  /* ---------------- 진행 시트 ---------------- */
  function sheetRow(label, done, total) {
    return '<div class="srow"><span>' + label + '</span><b>' + done + '/' + total + '</b>' +
      '<div class="strack"><i style="width:' + pct(done, total) + '%"></i></div></div>';
  }
  function paintSheet() {
    var ckDone = CK.filter(function (it) { return get('ck.' + it.n) === '1'; }).length;
    var fDone = F.filter(function (f) { return get('f.' + f.id) === '1'; }).length;
    var shDone = SH.filter(function (it) { return get('short.' + it.id) === '1'; }).length;
    var qOk = QZ.filter(function (q) { return get('q.' + q.id) === '1'; }).length;
    var wrong = wrongIds().length;
    var lecT = 0, lecS = 0;
    LEC.forEach(function (g) { g.rows.forEach(function (r) { lecT++; if (get('v.' + r.vid) === '1') lecS++; }); });
    var vidT = 0, vidS = 0;
    VG.forEach(function (g) { g.rows.forEach(function (r) { vidT++; if (get('v.' + r.id) === '1') vidS++; }); });
    $('#sheetRows').innerHTML =
      sheetRow('단답 98', ckDone, CK.length) +
      sheetRow('핵심 공식', fDone, F.length) +
      sheetRow('단답 50', shDone, SH.length) +
      sheetRow('퀴즈 30 · 정답', qOk, QZ.length) +
      sheetRow('핵심강의 시청', lecS, lecT) +
      sheetRow('쇼츠·기출 시청', vidS, vidT) +
      sheetRow('수변전 기출 풀이', SUB.filter(function (it) { return subDone(it.id); }).length, SUB.length) +
      '<div class="srow"><span>오답노트</span><b>' + wrong + '문항</b></div>';
  }
  function openSheet() { paintSheet(); $('#sheetWrap').hidden = false; }
  function closeSheet() { $('#sheetWrap').hidden = true; }

  function clearPrefixes(list) {
    var kill = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(P) === 0 && list.some(function (p) { return k.indexOf(P + p) === 0; })) kill.push(k);
      }
    } catch (e) {}
    kill.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
  }
  function reset(which) {
    var msg = {
      ck: '단답 98의 외웠음 체크를 모두 지울까요?',
      note: '공식·단답 50·퀴즈·오답노트 기록을 모두 지울까요?',
      video: '강의와 쇼츠·기출의 시청 체크를 모두 지울까요?',
      sub: '수변전 기출의 풀었음·회독 기록을 모두 지울까요?'
    }[which];
    if (!msg || !window.confirm(msg)) return;
    if (which === 'ck') clearPrefixes(['ck.']);
    else if (which === 'note') clearPrefixes(['short.', 'f.', 'q.', 'qpick.']);
    else if (which === 'sub') { clearPrefixes(['sub.']); S.sub.open = {}; S.sub.allOpen = false; }
    else clearPrefixes(['v.']);
    S.ck.open = {}; S.note.shortOpen = {}; retryPicks = {};
    renderCk(); renderNote(); renderLec(); renderVid(); renderSub(); paintSheet();
    toast('기록을 지웠어요');
  }

  /* ---------------- 이벤트 ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var tab = t.closest('.tab');
    if (tab) { setTab(tab.getAttribute('data-tab')); return; }

    var sub = t.closest('#noteSub button');
    if (sub) { setSub(sub.getAttribute('data-sub')); return; }

    var close = t.closest('[data-close]');
    if (close) { closeSheet(); return; }
    if (t.closest('#btnSheet')) { openSheet(); return; }

    var rst = t.closest('[data-reset]');
    if (rst) { reset(rst.getAttribute('data-reset')); return; }

    var act = t.closest('[data-act]');
    if (act) {
      var k = act.getAttribute('data-act');
      var on = act.getAttribute('aria-pressed') === 'true';
      act.setAttribute('aria-pressed', String(!on));
      if (k === 'ckHide') { S.ck.hide = !on; renderCk(); }
      else if (k === 'ckUnmem') { S.ck.unmem = !on; renderCk(); }
      else if (k === 'shHide') { S.note.shortHide = !on; renderShort(); }
      else if (k === 'shUnmem') { S.note.shortUnmem = !on; renderShort(); }
      else if (k === 'lecUnseen') { S.lec.unseen = !on; renderLec(); }
      else if (k === 'vidUnseen') { S.vid.unseen = !on; renderVid(); }
      else if (k === 'subUn') { S.sub.un = !on; renderSub(); }
      else if (k === 'subAllOpen') { S.sub.allOpen = !on; renderSub(); toast(!on ? '모든 풀이를 펼쳤어요' : '풀이를 다시 접었어요'); }
      return;
    }

    /* --- 수변전 --- */
    var zimg = t.closest('[data-zoom]');
    if (zimg) {
      openZoom(zimg.getAttribute('data-zoom'), zimg.getAttribute('data-zlabel'));
      return;
    }
    if (t.closest('#zoomX') || (t.id === 'zoom')) { closeZoom(); return; }
    var stype = t.closest('[data-subtype]');
    if (stype) {
      S.sub.type = parseInt(stype.getAttribute('data-subtype'), 10) || 0;
      renderSub();
      window.scrollTo(0, 0);
      return;
    }
    var sopen = t.closest('[data-subopen]');
    if (sopen) {
      var sid = sopen.getAttribute('data-subopen');
      var card = sopen.closest('.subcard');
      var box = card ? card.querySelector('.solbox') : null;
      if (!box) return;
      var isOpen = !box.hidden;
      box.hidden = isOpen;
      if (!S.sub.allOpen) S.sub.open[sid] = !isOpen;
      sopen.setAttribute('aria-expanded', String(!isOpen));
      sopen.innerHTML = !isOpen ? ICO.eyeOff + '풀이 접기' : ICO.eye + '풀이 및 정답 확인';
      if (!isOpen) toast('모범답안과 STUDY BOOST를 펼쳤어요');
      return;
    }
    var sdone = t.closest('[data-subdone]');
    if (sdone) {
      var dn = sdone.getAttribute('data-subdone');
      var was = subDone(dn);
      put('sub.done.' + dn, was ? null : '1');
      renderSub();
      toast(was ? '풀었음 해제' : '풀었음으로 표시 — ' + SUB.filter(function (x) { return subDone(x.id); }).length + '/' + SUB.length);
      return;
    }
    var srnd = t.closest('[data-subrnd]');
    if (srnd) {
      var rn = srnd.getAttribute('data-subrnd');
      var next = subRnd(rn) + 1;
      put('sub.rnd.' + rn, String(next));
      renderSub();
      toast(rn + '번 ' + next + '회독');
      return;
    }

    /* --- 단답 98 --- */
    var day = t.closest('[data-day]');
    if (day) { S.ck.day = parseInt(day.getAttribute('data-day'), 10) || 0; renderCk(); return; }

    var mem = t.closest('[data-mem]');
    if (mem) {
      var n = mem.getAttribute('data-mem');
      var wasDone = ckDone(n);
      put('ck.' + n, wasDone ? null : '1');
      if (!wasDone) S.ck.open[n] = true;
      renderCk();
      toast(wasDone ? '외웠음 해제' : '외웠음으로 표시했어요');
      return;
    }
    var ckCardEl = t.closest('[data-cks]');
    if (ckCardEl) {
      var num = ckCardEl.getAttribute('data-cks');
      if (!S.ck.hide) return;
      S.ck.open[num] = !S.ck.open[num];
      ckCardEl.classList.toggle('closed', !S.ck.open[num]);
      return;
    }

    /* --- 공식 --- */
    var fmem = t.closest('[data-fmem]');
    if (fmem) {
      var fid = fmem.getAttribute('data-fmem');
      var fOn = get('f.' + fid) === '1';
      put('f.' + fid, fOn ? null : '1');
      renderFormula();
      toast(fOn ? '외웠음 해제' : '공식 외웠음으로 표시');
      return;
    }

    /* --- 단답 50 --- */
    var shcat = t.closest('[data-shcat]');
    if (shcat) { S.note.shortCat = shcat.getAttribute('data-shcat'); renderShort(); return; }
    var shmem = t.closest('[data-shmem]');
    if (shmem) {
      var sid = shmem.getAttribute('data-shmem');
      var sOn = get('short.' + sid) === '1';
      put('short.' + sid, sOn ? null : '1');
      if (!sOn) S.note.shortOpen[sid] = true;
      renderShort();
      toast(sOn ? '외웠음 해제' : '외웠음으로 표시했어요');
      return;
    }
    var shCardEl = t.closest('[data-shs]');
    if (shCardEl) {
      var sId = shCardEl.getAttribute('data-shs');
      if (!S.note.shortHide) return;
      S.note.shortOpen[sId] = !S.note.shortOpen[sId];
      shCardEl.classList.toggle('closed', !S.note.shortOpen[sId]);
      return;
    }

    /* --- 퀴즈 --- */
    var qcat = t.closest('[data-qcat]');
    if (qcat) { buildQuiz(qcat.getAttribute('data-qcat')); return; }
    var opt = t.closest('[data-opt]');
    if (opt) {
      var qid = S.quiz.ids[S.quiz.pos];
      if (qid) answerQuiz(qid, parseInt(opt.getAttribute('data-opt'), 10));
      return;
    }
    var qnav = t.closest('[data-qnav]');
    if (qnav) {
      S.quiz.pos += qnav.getAttribute('data-qnav') === 'next' ? 1 : -1;
      renderQuiz();
      return;
    }
    var qretry = t.closest('[data-qretry]');
    if (qretry) {
      var rid = qretry.getAttribute('data-qretry');
      put('q.' + rid, null); put('qpick.' + rid, null);
      renderQuiz(); paintWrong();
      return;
    }

    /* --- 오답노트 --- */
    var wopt = t.closest('[data-wopt]');
    if (wopt) {
      answerWrong(wopt.getAttribute('data-wid'), parseInt(wopt.getAttribute('data-wopt'), 10));
      return;
    }
    if (t.closest('#btnWrongSession')) {
      var ids = wrongIds();
      if (!ids.length) return;
      S.quiz.cat = '오답';
      S.quiz.ids = ids;
      S.quiz.pos = 0;
      setSub('quiz');
      renderQuiz();
      return;
    }

    /* --- 강의·영상 --- */
    var lcat = t.closest('[data-leccat]');
    if (lcat) { S.lec.cat = lcat.getAttribute('data-leccat'); renderLec(); return; }
    var vcat = t.closest('[data-vidcat]');
    if (vcat) { S.vid.cat = vcat.getAttribute('data-vidcat'); renderVid(); return; }
    var vchk = t.closest('[data-vchk]');
    if (vchk) {
      var vid = vchk.getAttribute('data-vchk');
      var vOn = get('v.' + vid) === '1';
      put('v.' + vid, vOn ? null : '1');
      if (S.tab === 'lec') renderLec(); else renderVid();
      toast(vOn ? '시청 체크 해제' : '시청 완료로 표시');
      return;
    }
  });

  /* 검색 */
  function bindSearch(id, key, render) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      if (key.indexOf('ck.') === 0) S.ck.q = this.value;
      else if (key === 'sh') S.note.shortQ = this.value;
      else if (key === 'lec') S.lec.q = this.value;
      else if (key === 'sub') { S.sub.q = this.value; }
      else if (key === 'vid') S.vid.q = this.value;
      render();
    });
  }
  bindSearch('#ckQ', 'ck.q', renderCk);
  bindSearch('#shQ', 'sh', renderShort);
  bindSearch('#lecQ', 'lec', renderLec);
  bindSearch('#vidQ', 'vid', renderVid);
  bindSearch('#subQ', 'sub', renderSub);

  /* ESC 닫기 */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeSheet(); closeZoom(); }
  });

  /* D-day */
  function paintDday() {
    var exam = new Date(2027, 3, 18);
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var d = Math.round((exam - today) / 86400000);
    var b = $('#dday b');
    b.textContent = d > 0 ? 'D-' + d : (d === 0 ? 'D-DAY' : 'D+' + (-d));
  }

  /* ---------------- 시작 ---------------- */
  paintDday();
  paintQuizChips();
  S.quiz.ids = QZ.map(function (q) { return q.id; });
  var saved = get('tab');
  setTab(saved || 'ck');
  renderFormula(); renderShort(); renderWrong(); renderLec(); renderVid(); renderSub();
  paintSheet();

  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
