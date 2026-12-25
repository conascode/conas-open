(function(){
  var $ = function(s){ return document.querySelector(s); };
  var panel = $('#panel'), top_ = $('#mapTop'), SUN = '#F39A1E', GOOD = '#1B7F55', BAD = '#C6362B', INK = '#1D2F4F';
  var LEVEL = ['#FFFFFF', '#FBE08F', '#F5BE3A', '#E08E12'];
  var C = Study.countries, L = Study.lands, P = Study.places, G = CLIMATE_GROUPS, K = CLIMATES, M = Study.MODES;
  var pref = {center:150, layer:'country', kind:'mt', mode:'find', regions:[], len:'10', level:'core', qkind:'all', zone:'all'};
  try { Object.assign(pref, JSON.parse(localStorage.getItem('conas-worldmap-pref'))); } catch (e) {}
  if (!M[pref.mode]) pref.mode = 'find';
  // 예전에는 지역을 하나만 골라 region에 저장했다
  if (pref.region){ if (pref.region !== 'all') pref.regions = [pref.region]; delete pref.region; }
  pref.regions = [].concat(pref.regions).filter(function(x){ return REGIONS.some(function(r){ return r.box && r.id === x; }); });
  function regs(){ return pref.regions.length ? pref.regions : 'all'; }
  function keep(){ try { localStorage.setItem('conas-worldmap-pref', JSON.stringify(pref)); } catch (e) {} }

  var tab = 'explore', sel = null, cult = null, zone = null, clim = null, spot = null, quiz = null;
  var map = WorldMap($('#map'), tap);
  window.__map = map;
  var built = pref.center; map.build(built);
  function project(c){ if (JSON.stringify(built) !== JSON.stringify(c)){ built = c; map.build(c); } }
  /* 지역은 그 지역을 가운데 둔 지도로, 전 세계나 멀리 떨어진 여러 지역은 세계지도로 보여 준다 */
  function centerOf(r){ return map.centerOf(r) || pref.center; }
  function view(r){ project(centerOf(r)); map.fitRegion(r); }
  function regionAt(at){
    return REGIONS.filter(function(r){ return r.box; }).map(function(r){ return {id:r.id, d:d3.geoDistance(map.centerOf(r.id).at, at)}; }).sort(function(a, b){ return a.d - b.d; })[0].id;
  }
  /* 한 곳을 가까이 볼 때 쓸 지도. 큰 바다는 세계지도에서 본다 */
  function centerFor(id){
    if (C[id]) return centerOf(C[id].region);
    var l = L[id] && L[id].land; if (l && l.rx > 12) return pref.center;
    return centerOf(regionAt(l ? l.p[Math.floor(l.p.length / 2)] : P[id].at));
  }
  function look(id){ project(centerFor(id)); map.focus(id); }

  function regionName(id){ var r = REGIONS.find(function(x){ return x.id === id; }); return r ? r.name : ''; }
  function chips(list, act, cur){
    return '<div class="chips">' + list.map(function(x){
      return '<button data-act="' + act + '" data-v="' + x.id + '"' + (cur === undefined ? '' : ' aria-pressed="' + ([].concat(cur).indexOf(x.id) >= 0) + '"') + '>' +
        (x.color ? '<i style="background:' + x.color + '"></i>' : '') + x.name + '</button>'; }).join('') + '</div>';
  }
  function seg(list, act, cur){
    return '<div class="seg">' + list.map(function(x){
      return '<button data-act="' + act + '" data-v="' + x.id + '" aria-pressed="' + (x.id === cur) + '">' + x.name + '</button>'; }).join('') + '</div>';
  }
  var kindList = Object.keys(KINDS).map(function(k){ return {id:k, name:KINDS[k].name, color:KINDS[k].color}; });
  function setPanel(html){
    // 가로로 넘긴 버튼 줄이 다시 그려질 때 처음으로 튀지 않게 한다
    var old = Array.from(panel.querySelectorAll('.chips')).map(function(c){ return c.scrollLeft; });
    var focus = document.activeElement && panel.contains(document.activeElement) ? document.activeElement.dataset : null;
    panel.innerHTML = html; panel.scrollTop = 0;
    var now = panel.querySelectorAll('.chips');
    if (now.length === old.length) now.forEach(function(c, i){ c.scrollLeft = old[i]; });
    if (focus && focus.act){
      var f = panel.querySelector('[data-act="' + focus.act + '"][data-v="' + focus.v + '"]'); if (f) f.focus({preventScroll:true});
    }
  }

  /* ───── 지도 보기 ───── */
  var LAYERS = [{id:'country',name:'나라'},{id:'climate',name:'기후'},{id:'culture',name:'문화권'},{id:'land',name:'지형·바다'}];
  var zones = Object.keys(G).map(function(k){ return {id:k, name:G[k].name, color:G[k].color}; });
  function zoneOf(c){ return Object.keys(G).find(function(k){ return G[k].of.indexOf(c) >= 0; }); }
  /* 고른 기후만 색을 남긴다 */
  function climFill(only){ return function(id){ return !only || only.indexOf(id) >= 0 ? K[id].color : null; }; }
  function exploreClimate(){
    var info;
    if (clim){
      info = '<h1>' + K[clim].name + '</h1>' + (spot ? '<p class="cap">' + spot.text + '</p>' : '') +
        (spot && spot.note ? '<p class="muted small">' + spot.note + '</p>' : '') +
        '<p>' + (spot && spot.tip ? spot.tip + ' ' : '') + K[clim].tip + '</p>';
    } else if (zone){
      info = '<h1>' + G[zone].name + ' 기후</h1><p>' + G[zone].tip + '</p>';
    } else info = '<p class="muted">기후를 고르거나 땅을 눌러 보세요. 그곳의 기후가 나옵니다.</p>';
    var subs = zone && G[zone].of.length > 1 ? chips(G[zone].of.map(function(k){ return {id:k, name:K[k].name.replace(/ 기후$/, ''), color:K[k].color}; }), 'clim', clim) : '';
    setPanel(seg(LAYERS, 'layer', pref.layer) + chips(zones, 'zone', zone) + subs + '<div class="info">' + info + '</div>' + centerBtn());
    map.set({climate:climFill(clim ? [clim] : zone ? G[zone].of : null), labels:false, kinds:[], snap:null,
      place:spot ? {at:spot.at, text:spot.text} : null});
  }
  function centerBtn(){
    return '<button class="text-btn small" data-act="center">' + (pref.center === 150 ? '대서양 중심 지도로 보기' : '태평양 중심 지도로 보기') + '</button>';
  }
  function explore(){
    if (pref.layer === 'climate') return exploreClimate();
    var info = '', marks = {}, tags = [];
    if (sel && C[sel]){
      var c = C[sel], cu = CULTURES[c.culture]; marks[sel] = SUN; tags = [{id:sel, text:c.name, color:INK}];
      info = '<h1>' + c.name + '</h1>' + (c.capital ? '<p class="cap">수도 ' + c.capital + '</p>' : '') +
        (CAPITAL_NOTE[sel] ? '<p class="muted small">' + CAPITAL_NOTE[sel] + '</p>' : '') +
        (cu ? '<p class="muted">' + cu.name + (CULTURE_SKIP.indexOf(sel) >= 0 ? ' (교과서에 따라 다르게 나누기도 합니다)' : '') + '</p>' : '') +
        (c.tip ? '<p>' + c.tip + '</p>' : '') + factList(Book.factsOf(sel));
    } else if (sel && L[sel]){
      marks[sel] = SUN; tags = [{id:sel, text:L[sel].name, color:INK}];
      info = '<h1>' + L[sel].name + '</h1><p>' + L[sel].tip + '</p>';
    } else if (pref.layer === 'culture' && cult){
      info = '<h1>' + CULTURES[cult].name + '</h1><p>' + CULTURES[cult].tip + '</p>';
    } else info = '<p class="muted">' + (pref.layer === 'land' ? '표시된 곳을 누르면 설명이 나옵니다.' : pref.layer === 'culture' ? '문화권을 고르거나 나라를 눌러 보세요.' : '나라를 누르면 수도와 암기 포인트가 나옵니다.') + '</p>';

    var row = pref.layer === 'land' ? chips(kindList, 'kind', pref.kind)
      : pref.layer === 'culture' ? chips(Object.keys(CULTURES).map(function(k){ return {id:k, name:CULTURES[k].name.replace(' 문화권',''), color:CULTURES[k].color}; }), 'cult', cult)
      : chips(REGIONS, 'jump');
    setPanel(seg(LAYERS, 'layer', pref.layer) + row +
      '<div class="info">' + info + '</div>' +
      (sel ? '' : centerBtn()));
    map.set({
      fill: pref.layer === 'culture' ? function(id){ var k = C[id] && C[id].culture; return k ? (cult && k !== cult ? '#F4F6F8' : CULTURES[k].color) : '#F4F6F8'; }
        : pref.layer === 'land' ? function(){ return '#FBFAF3'; } : null,
      labels: pref.layer !== 'land', kinds: pref.layer === 'land' ? [pref.kind] : [], landLabels:true, snap:null, marks:marks, tags:tags, cap:sel });
  }
  function searchBox(){
    top_.innerHTML = '<div class="search"><input id="q" type="search" placeholder="나라, 수도, 지형 찾기" aria-label="나라, 수도, 지형 찾기" autocomplete="off" enterkeyhint="search"><ul class="results" hidden></ul></div>';
    var q = $('#q'), ul = top_.querySelector('ul');
    function find(){
      var t = q.value.replace(/\s/g, ''), out = [];
      if (t){
        var hit = function(s){ return s && s.replace(/\s/g, '').indexOf(t) >= 0; };
        Object.values(C).forEach(function(c){ if (map.has(c.id) && (hit(c.name) || hit(c.capital) || hit(ALIAS[c.id]))) out.push([c.id, c.name, c.capital || '', c.core ? 0 : 1]); });
        PLACES.forEach(function(p){ if (hit(p.name)) out.push([p.id, p.name, K[p.climate].name, 2]); });
        Object.values(L).forEach(function(l){ if (hit(l.name)) out.push([l.id, l.name, KINDS[l.kind].name, 0]); });
        out.sort(function(a, b){ return (a[1].indexOf(q.value) !== 0) - (b[1].indexOf(q.value) !== 0) || a[3] - b[3]; });
      }
      ul.hidden = !t;
      ul.innerHTML = out.slice(0, 8).map(function(r){ return '<li><button data-act="go" data-v="' + r[0] + '">' + r[1] + '<span>' + r[2] + '</span></button></li>'; }).join('') || '<p>찾는 이름이 없습니다. 다른 표기로 검색해 보세요.</p>';
    }
    q.addEventListener('input', find);
    q.addEventListener('keydown', function(e){
      if (e.isComposing) return;
      if (e.key === 'Enter'){ var b = ul.querySelector('button'); if (b) b.click(); }
      if (e.key === 'Escape'){ q.value = ''; find(); }
    });
  }

  /* ───── 퀴즈 고르기 ───── */
  function scopeNow(){ return {region:regs(), level:pref.level, kind:pref.qkind, zone:pref.zone}; }
  function quizRegion(){ return M[pref.mode].of === 'country' && !(quiz && quiz.review) ? regs() : 'all'; }
  function setup(){
    var of = M[pref.mode].of, land = of === 'land', place = of === 'place', scope = scopeNow();
    var n = Study.pool(pref.mode, scope).length, due = Study.due().length;
    setPanel('<div class="field" style="margin-top:0">' + (due ? '<button class="due" data-act="review">오늘 복습 ' + due + '개</button>' : '') + '<h2>무엇을 외울까요?</h2>' + chips(Object.keys(M).filter(function(k){ return k !== 'book'; }).map(function(k){ return {id:k, name:M[k].name}; }), 'mode', pref.mode) + '</div>' +
      (land ? '<div class="field"><h2>종류</h2>' + chips([{id:'all',name:'전체'}].concat(kindList), 'qkind', pref.qkind) + '</div>'
        : place ? '<div class="field"><h2>기후</h2>' + chips([{id:'all',name:'전체'}].concat(zones), 'qzone', pref.zone) + '</div>'
        : '<div class="field"><h2>지역 <span class="muted">' + (pref.regions.length ? pref.regions.length + '곳 선택' : '여러 곳을 고를 수 있습니다') + '</span></h2>' + chips(REGIONS, 'region', regs()) + '</div>') +
      '<div class="field pair">' + (land || place ? '' : seg([{id:'core',name:'핵심 국가'},{id:'all',name:'모든 나라'}], 'level', pref.level)) +
        seg([{id:'10',name:'10문제'},{id:'inf',name:'무제한'}], 'len', pref.len) + '</div>' +
      '<button class="main-btn go" data-act="start"' + (n ? '' : ' disabled') + '>' + (n ? (pref.len === 'inf' ? '무제한' : Math.min(10, n) + '문제') + ' 시작' : '낼 문제가 없습니다') + '</button>');
    var ids = new Set(Study.pool(pref.mode, scope).map(function(x){ return x.id; }));
    if (place) return map.set({climate:climFill(pref.zone === 'all' ? null : G[pref.zone].of), labels:false, kinds:[], landLabels:false, snap:null});
    map.set({fill:function(id){ return !land && ids.has(id) ? '#F7D980' : '#FFFFFF'; }, labels:false,
      kinds: land ? (pref.qkind === 'all' ? Object.keys(KINDS) : [pref.qkind]) : [], landLabels:false, snap:null});
  }

  /* ───── 문제 풀기 ───── */
  function start(list, opt){
    document.body.classList.remove('lesson');
    quiz = {list:list.slice(), i:0, first:list.length, n:0, ok:0, wrong:[], pick:null, done:false};
    Object.assign(quiz, opt);
    document.body.classList.add('playing'); ask(true);
  }
  function ask(fresh){
    var q = quiz.list[quiz.i], m = M[q.mode], it = Study.get(q.mode, q.id);
    quiz.pick = null; quiz.done = false; quiz.opts = m.type === 'choice' ? Study.choices(q.mode, it) : null;
    top_.innerHTML = quiz.endless ? '<div class="play-top"><b>' + (quiz.i + 1) + '번째</b><span class="score">맞힘 ' + quiz.ok + ' · 틀림 ' + (quiz.n - quiz.ok) + '</span><button class="end" data-act="quit">끝내기</button></div>'
      : '<div class="play-top"><div class="bar"><i style="width:' + quiz.i / quiz.list.length * 100 + '%"></i></div><span class="small">' + (quiz.i + 1) + '/' + quiz.list.length + '</span><button data-act="quit" aria-label="퀴즈 그만두기">✕</button></div>';
    showAsk();
    if (m.of === 'book'){ quiz.view = questionView(it); project(quiz.view.polar ? 'polar' : quiz.view.center || centerOf(quiz.view.fit)); map.set(quiz.view); map.fitRegion(quiz.view.fit); return; }
    var marks = {}, tags = [];
    if (m.type === 'choice'){
      if (m.of !== 'place') marks[q.id] = SUN;
      if (q.mode === 'capital' || q.mode === 'culture') tags = [{id:q.id, text:it.name, color:INK}];
    }
    quiz.view = {fill:function(){ return '#FFFFFF'; }, labels:false, landLabels:false,
      kinds: m.of === 'land' && m.type === 'map' ? [it.kind] : [],
      snap: m.of === 'country' && m.type === 'map' ? new Set(Study.pool(q.mode, {region:'all', level:it.core ? pref.level : 'all'}).map(function(x){ return x.id; }).concat(q.id)) : null};
    map.set(Object.assign({}, quiz.view, {marks:marks, tags:tags, place:m.of === 'place' ? {id:q.id, text:it.name.replace(/ \(.*/, '')} : null}));
    if (m.type === 'choice') look(q.id);
    else {
      // 지역을 골라 풀 때는 그 지역을, 아니면 전 세계를 보여 준다. 같은 화면이면 확대 상태를 유지한다.
      var r = quiz.fit || quizRegion();
      if (fresh || quiz.moved || r === 'all'){ if (r === 'all'){ project(pref.center); map.home(); } else view(r); }
      quiz.moved = false;
    }
  }
  var NAMED = {capital:1, culture:1, climate:1};   // 이름을 보여 주고 다른 것을 묻는 문제
  function showAsk(){
    var q = quiz.list[quiz.i], m = M[q.mode], it = Study.get(q.mode, q.id), html = '';
    if (m.of === 'book'){
      html = '<h1 class="ask sm">' + it.ask + '</h1>' + (it.part === 'fact' && !it.hide ? '<p class="stem"><b>' + it.name + '</b><br>' + it.stem + '</p>' : it.stem ? '<div class="stem">' + it.stem + '</div>' : '') +
        (it.fig ? FIG[it.fig]() : '') +
        '<div data-q="' + it.id + '" class="choices' + (it.fixed ? ' n' + quiz.opts.length : '') + '">' + quiz.opts.map(function(o, i){ return '<button data-act="choose" data-v="' + i + '">' + o + '</button>'; }).join('') + '</div>';
    } else if (m.type === 'map'){
      html = '<p class="muted">' + m.ask + '</p><h1 class="ask">' + it.name + '</h1>' +
        '<button class="main-btn" data-act="answer"' + (quiz.pick ? '' : ' disabled') + '>' + (quiz.pick ? '여기로 답하기' : '지도를 눌러 고르세요') + '</button>';
    } else {
      var named = NAMED[q.mode];
      html = (named ? '<p class="muted">' + m.ask + '</p><h1 class="ask">' + it.name + '</h1>' : '<h1 class="ask">' + m.ask + '</h1>') +
        '<div class="choices">' + quiz.opts.map(function(o, i){ return '<button data-act="choose" data-v="' + i + '">' + o + '</button>'; }).join('') + '</div>';
    }
    setPanel(html);
  }
  function judge(given){
    var q = quiz.list[quiz.i], m = M[q.mode], it = Study.get(q.mode, q.id), right = Study.answerOf(q.mode, it);
    var ok = m.type === 'map' ? given === q.id : quiz.opts[given] === right;
    quiz.done = true;
    if (!q.again){
      quiz.n++; Study.grade(q.mode, q.id, ok);
      if (ok) quiz.ok++;
      else { if (!quiz.wrong.some(function(w){ return w.id === q.id; })) quiz.wrong.push(q); if (!quiz.endless) quiz.list.push({mode:q.mode, id:q.id, again:true}); }
    } else if (!ok || q.last) Study.grade(q.mode, q.id, ok);
    if (quiz.endless){ quiz.endless.answer(q, ok); quiz.list.push(quiz.endless.next()); }

    if (m.of === 'book') return judgeBook(it, ok, quiz.opts[given]);
    var marks = {}, tags = [{id:q.id, text:it.name, color:GOOD}], extra = '';
    if (m.of === 'place') tags = []; else marks[q.id] = GOOD;
    if (m.type === 'map' && !ok){
      var g = m.of === 'land' ? L[given] : C[given];
      marks[given] = BAD; tags.unshift({id:given, text:g ? g.name : '다른 곳', color:BAD});
      extra = g ? '<p class="muted">고른 곳은 ' + g.name + '입니다.</p>' : '';
    } else if (m.type === 'choice' && !ok) extra = '<p class="muted">고른 답: ' + quiz.opts[given] + '</p>';
    var note = q.mode === 'capital' ? CAPITAL_NOTE[q.id] : q.mode === 'culture' ? CULTURES[it.culture].tip : q.mode === 'climate' ? it.tip + ' ' + K[it.climate].tip : '';
    setPanel('<p class="verdict ' + (ok ? 'good">맞았습니다' : 'bad">틀렸습니다') + '</p>' +
      '<div class="info" style="margin-top:4px"><h1>' + it.name + '</h1>' +
      (NAMED[q.mode] ? '<p class="cap">' + right + '</p>' : '') + extra +
      (note || it.tip ? '<p>' + (note || it.tip) + '</p>' : '') + '</div>' +
      '<button class="main-btn" data-act="next">' + (quiz.i + 1 < quiz.list.length ? '다음 문제' : '결과 보기') + '</button>');
    map.set(Object.assign({}, quiz.view, {marks:marks, tags:tags, cap:q.mode === 'capital' ? q.id : null,
      climate:m.of === 'place' ? climFill([it.climate]) : null, place:m.of === 'place' ? {id:q.id, text:it.name.replace(/ \(.*/, '')} : null}));
    if (m.type === 'map' && !ok){ quiz.moved = true; if (built.at) map.focus(q.id); else look(q.id); }
    panel.querySelector('.main-btn').focus({preventScroll:true});
  }
  function judgeBook(it, ok, given){
    setPanel('<p class="verdict ' + (ok ? 'good">맞았습니다' : 'bad">틀렸습니다') + '</p>' +
      '<div class="info" style="margin-top:4px"><h1>' + it.answer + '</h1>' + (it.answer !== it.name ? '<p class="cap">' + it.name + '</p>' : '') +
      (ok ? '' : '<p class="muted">고른 답: ' + given + '</p>') + (it.fig ? FIG[it.fig]() : '') + (it.tip ? '<p>' + it.tip + '</p>' : '') +
      (it.hide && C[it.target] ? factList(Book.factsOf(it.target)) : '') + '</div>' +
      '<button class="main-btn" data-act="next">' + (quiz.i + 1 < quiz.list.length ? '다음 문제' : '결과 보기') + '</button>');
    map.set(questionView(it, true)); if (it.target && !CONTINENTS[it.target]) map.reveal(it.target); else if (it.mark && it.mark[0]) map.reveal(it.mark[0]);
    panel.querySelector('.main-btn').focus({preventScroll:true});
  }
  function resultBook(z){
    setPanel('<div class="info" style="margin-top:0"><h1>' + z.first + '문제 중 ' + z.ok + '개를 한 번에 맞혔습니다</h1></div>' +
      (z.wrong.length ? '<ul class="rows">' + z.wrong.map(function(q){ var it = Study.get(q.mode, q.id);
        return '<li class="plain"><b>' + it.name + '</b><span class="wide">' + (it.answer && it.answer !== it.name ? it.answer : M[q.mode].name) + '</span></li>'; }).join('') + '</ul>' +
        '<button class="main-btn" data-act="retry">틀린 문제 다시 풀기</button>' : '<button class="main-btn" data-act="again">이어서 더 풀기</button>') +
      '<button class="sub-btn" data-act="backles">' + (z.les ? '단원으로 돌아가기' : '단원 목록으로') + '</button>');
    project(pref.center); map.set({labels:true}); map.fitRegion('all');
  }
  function result(){
    if (quiz.book){ document.body.classList.remove('playing'); top_.innerHTML = ''; return resultBook(quiz); }
    var z = quiz; document.body.classList.remove('playing'); top_.innerHTML = '';
    setPanel('<div class="info" style="margin-top:0"><h1>' + z.first + '문제 중 ' + z.ok + '개를 한 번에 맞혔습니다</h1></div>' +
      (z.wrong.length ? '<ul class="rows">' + z.wrong.map(function(q){ var it = Study.get(q.mode, q.id);
        if (q.mode === 'book') return '<li class="plain"><b>' + it.name + '</b><span class="wide">' + it.answer + '</span></li>';
        return '<li><button data-act="go" data-v="' + q.id + '"><b>' + it.name + '</b><span class="wide">' + (NAMED[q.mode] ? Study.answerOf(q.mode, it) : '지도에서 보기') + '</span></button></li>'; }).join('') + '</ul>' +
        '<button class="main-btn" data-act="retry">틀린 문제 다시 풀기</button>' : '<button class="main-btn" data-act="again">이어서 더 풀기</button>') +
      '<button class="sub-btn" data-act="setup">다른 문제 고르기</button>');
    project(pref.center);
    var marks = {}; z.wrong.forEach(function(q){ marks[q.id] = BAD; });
    z.list.forEach(function(q){ if (!marks[q.id]) marks[q.id] = GOOD; });
    map.set({fill:function(){ return '#FFFFFF'; }, labels:false, kinds:[], landLabels:false, snap:null, marks:marks});
    view(z.review || M[z.list[0].mode].of !== 'country' ? 'all' : regs());
  }

  /* ───── 단원 ───── */
  var les = null, veil = false, rank = 'top', PALE = '#F4F2EA', PAL = ['#F3C9A5','#C5DEA2','#F1B6BA','#CDBCE6','#F2E08A','#A9D3D9','#E9B7D3','#B7C8EE'];
  function factList(a){ return a.length ? '<dl class="facts">' + a.map(function(f){ return '<div><dt>' + f[0] + '</dt><dd>' + f[1] + '</dd></div>'; }).join('') + '</dl>' : ''; }
  function continentOf(id){
    var g = GEO_INFO[id]; if (!g || id === 'ATA') return null;
    return {Asia:'asia', Europe:'europe', Africa:'africa', Oceania:'oceania', Americas:g.s === 'South America' ? 'samerica' : 'namerica'}[g.r] || null;
  }
  /* 단원 지도. o: {hide:이름 숨김, target, color, name:대상 이름 보이기} */
  function lessonView(l, o){
    o = o || {};
    var no = '', t = o.target, v = {labels:false, kinds:[], landLabels:false, snap:null, marks:{}, tags:[], badges:[], fit:l.box ? {box:l.box} : l.region || 'all'};
    l.items.forEach(function(it, i){
      var id = it[0], b = {id:id, text:it[1], name:o.hide ? '' : Book.nameOf(id)};
      if (CONTINENTS[id]) b.at = CONTINENTS[id][1]; else if (it[3] && it[3].at) { b.at = it[3].at; b.inside = it[3].in; }
      if (id === t && o.name && !CONTINENTS[id]){ no = it[1]; return; }
      if (b.text || b.name) v.badges.push(b);
    });
    if (l.view === 'cont'){
      var paint = function(c){ return !c ? PALE : c === t ? (o.color || SUN) : CONTINENTS[t] ? '#FBFAF3' : CONTINENTS[c][2]; };
      v.fill = function(id){ return paint(id === 'RUS' ? 'asia' : continentOf(id)); }; v.west = paint('europe');
      v.lands = l.items.map(function(i){ return i[0]; }).filter(function(id){ return L[id]; });
      if (CONTINENTS[t] && o.name) v.badges.forEach(function(b){ if (b.id === t) b.name = Book.nameOf(t); });
    } else if (l.view === 'land'){
      v.fill = function(){ return '#FBFAF3'; }; v.lands = l.items.map(function(i){ return i[0]; });
    } else if (l.view === 'lat'){ v.fill = function(){ return '#fff'; }; v.bands = true; }
    else if (l.view === 'polar'){ v.polar = true; v.fill = function(){ return '#FBFAF3'; }; }
    else if (l.view === 'gdp'){
      var rows = l.ranks.find(function(r){ return r.id === (o.rank || rank); }).rows, at = {}; rows.forEach(function(r, i){ at[r[0]] = i; });
      v.fill = function(id){ return id in at && !o.hide ? ['#E08E12','#F0A93A','#F5BE5A','#F8CF82','#FBE0A8'][Math.min(4, at[id])] : PALE; };
      v.badges = o.hide && !o.name ? [] : rows.map(function(r, i){ return {id:r[0], text:String(i + 1)}; }).filter(function(b){ if (b.id === t) no = b.text; return b.id !== t; });
    } else {
      var idx = {}; l.items.forEach(function(it, i){ idx[it[0]] = i; });
      v.fill = function(id){ return id in idx ? (t && C[t] ? '#FFFDF5' : PAL[idx[id] % PAL.length]) : PALE; };
    }
    if (t && !CONTINENTS[t]){ v.marks[t] = o.color || SUN; if (o.name) v.tags = [{id:t, text:(no ? no + ' ' : '') + Book.nameOf(t), color:o.color || INK}]; }
    return v;
  }
  var PINS = {
    latpins:{bands:true, pins:[[[104,52],'A'],[[174.8,-41.3],'B'],[[166.7,-77.8],'C']]},
    // 위도가 비슷한 곳을 비교하는 문제라 위선이 곧은 세계지도를 쓴다
    eurasia:{center:65, box:[[-12,22],[142,62]], pins:[[[-.1,51.5],'A'],[[23.7,38],'B'],[[126.7,37.5],'C']]},
    heritage:{pins:[[[-72,-13.5],'A'],[[100.5,14.5],'B']]},
    lang:{box:[[-12,35],[17,60]], marks:['GBR','FRA','PRT','ESP'], pins:[[[-1.5,52.6],'A'],[[2.5,46.8],'B'],[[-8,39.6],'C'],[[-3.7,40],'D']]},
    polarpins:{polar:true, pins:[[[-42,72],'A'],[[-153,65],'B']]}
  };
  function questionView(q, answered){
    var l = Book.lesson(q.lesson);
    if (q.part !== 'app'){
      // 지형·나라를 묻는 문제는 가린 채로, 답한 뒤에는 이름과 함께 보여 준다
      if (answered) return lessonView(l, {hide:!q.rank, target:q.target, color:GOOD, name:true, rank:q.rank});
      return lessonView(l, {hide:true, target:q.hide ? null : q.target, name:q.part === 'fact', rank:q.rank});
    }
    var s = typeof q.view === 'string' ? PINS[q.view] : q.view || {}, v = {labels:false, kinds:[], landLabels:false, snap:null, marks:{}, tags:[], badges:[],
      fit:s.box ? {box:s.box} : 'all', bands:!!s.bands, polar:!!s.polar, center:s.center, fill:function(id){ return s.fill && C[id] && s.fill[C[id].culture] || '#FFFDF5'; }};
    v.badges = (s.pins || []).map(function(p){ return Array.isArray(p) ? {at:p[0], text:p[1]} : p; });
    (s.marks || []).forEach(function(id){ v.marks[id] = '#F7D980'; });
    if (answered) q.mark.forEach(function(id){ v.marks[id] = GOOD; v.tags.push({id:id, text:C[id].name, color:GOOD}); });
    if (!s.box && (l.box || l.region) && !s.pins) v.fit = l.box ? {box:l.box} : l.region;
    return v;
  }
  var FIG = {
    pop:function(){
      var d = [['(가)',24,73,3,155],['(나)',46,51,3,100],['(다)',13,65,22,97]];
      return '<svg class="fig" viewBox="0 0 320 172" role="img" aria-label="(가) 0~14세 24%, 성비 155. (나) 0~14세 46%, 성비 100. (다) 0~14세 13%, 65세 이상 22%, 성비 97.">' +
        [0,50,100].map(function(p){ var y = 130 - p * 1.1; return '<path d="M34 ' + y + 'H286" stroke="#D5DEE6"/><text x="28" y="' + (y + 4) + '" text-anchor="end">' + p + '</text><text x="292" y="' + (y + 4) + '">' + p * 2 + '</text>'; }).join('') +
        '<text x="4" y="12">%</text><text x="292" y="12">성비</text>' +
        d.map(function(r, i){ var x = 62 + i * 78, y = 130; return [['#8CC58A',r[1]],['#9CC3EA',r[2]],['#F2B3AC',r[3]]].map(function(b){ y -= b[1] * 1.1; return '<rect x="' + x + '" y="' + y + '" width="40" height="' + b[1] * 1.1 + '" fill="' + b[0] + '"/>'; }).join('') +
          '<circle cx="' + (x + 20) + '" cy="' + (130 - r[4] * .55) + '" r="5" fill="#C6362B" stroke="#fff" stroke-width="1.5"/><text x="' + (x + 20) + '" y="146" text-anchor="middle">' + r[0] + '</text>'; }).join('') +
        [['#8CC58A','0~14세',34],['#9CC3EA','15~64세',100],['#F2B3AC','65세 이상',172]].map(function(k){ return '<rect x="' + k[2] + '" y="156" width="10" height="10" fill="' + k[0] + '"/><text x="' + (k[2] + 14) + '" y="165">' + k[1] + '</text>'; }).join('') +
        '<circle cx="256" cy="161" r="4.5" fill="#C6362B"/><text x="264" y="165">성비</text></svg>';
    },
    clim:function(){
      return '<table class="fig-t"><tr><th>지역</th><th>1월 기온</th><th>7월 강수량</th></tr><tr><td>(가)</td><td>+0.9℃</td><td>-84.2mm</td></tr><tr><td>(나)</td><td>-6.3℃</td><td>+206.3mm</td></tr><tr><td>(다)</td><td>+5.3℃</td><td>-122.0mm</td></tr></table><p class="muted small">세 지역 평균과의 차이입니다.</p>';
    }
  };
  function bar(d){ return '<span class="bar"><i style="width:' + (d.n ? d.ok / d.n * 100 : 0) + '%"></i></span><em>' + d.ok + '/' + d.n + '</em>'; }
  function lessonHome(){
    les = null; document.body.classList.add('lesson');
    var part = '', all = Book.done(), apps = Book.done(null, 'app');
    setPanel('<div class="info" style="margin-top:0"><h1>단원별로 공부하기</h1><p class="muted">단원을 골라 정리를 읽고, 가리고 외운 뒤 문제를 푸세요. 맞힌 문제 ' + all.ok + '/' + all.n + '</p></div>' +
      '<ul class="rows">' + Book.lessons.map(function(l){
        var h = l.part !== part ? '<li class="part">' + l.part + '</li>' : ''; part = l.part;
        return h + '<li><button data-act="lesson" data-v="' + l.id + '"><b>' + l.name + '</b>' + bar(Book.done(l.id)) + '</button></li>'; }).join('') + '</ul>' +
      '<button class="main-btn" data-act="bookq" data-v="fact">전 단원 섞어 10문제</button>' +
      '<button class="sub-btn" data-act="bookq" data-v="app">적용 문제 모두 풀기 (' + apps.ok + '/' + apps.n + ')</button>');
    project(pref.center); map.set({labels:true, kinds:[], snap:null}); map.fitRegion('all');
  }
  function cz(t){
    return t.replace(Book.CLOZE, function(_, b){ var a = b.split('/')[0];
      return veil ? '<button class="cz" data-act="peek" aria-label="빈칸 열기"><span>' + a + '</span></button>' : '<mark>' + a + '</mark>'; });
  }
  function lessonPage(keepMap){
    var l = Book.lesson(les), d = function(p){ return Book.done(l.id, p); }, b = d('blank'), f = d('fact'), a = d('app');
    var ctry = l.items.filter(function(i){ return C[i[0]]; }).length;
    document.body.classList.add('lesson');
    var dl = function(lines){ return '<dl class="facts">' + lines.map(function(t){ var p = t.split('|'); return '<div><dt>' + p[0] + '</dt><dd>' + cz(p[1]) + '</dd></div>'; }).join('') + '</dl>'; };
    var rk = l.ranks.length && l.ranks.find(function(r){ return r.id === rank; });
    setPanel('<button class="text-btn back" data-act="backhome">단원 목록</button><div class="info" style="margin-top:0"><h1>' + l.name + '</h1><p class="muted">' + l.intro + '</p></div>' +
      '<div class="tasks">' + (b.n ? '<button data-act="bookq" data-v="blank"><b>지도 빈칸</b><span>' + b.ok + '/' + b.n + '</span></button>' : '') +
      '<button data-act="bookq" data-v="fact"><b>내용 문제</b><span>' + f.ok + '/' + f.n + '</span></button>' +
      (a.n ? '<button data-act="bookq" data-v="app"><b>적용 문제</b><span>' + a.ok + '/' + a.n + '</span></button>' : '') +
      (ctry ? '<button data-act="bookfind"><b>지도에서 찾기</b><span>' + ctry + '개 나라</span></button>' : '') + '</div>' +
      '<div class="stick">' + seg([{id:'0',name:'정리 보기'},{id:'1',name:'가리고 외우기'}], 'veil', veil ? '1' : '0') + '</div>' +
      '<p id="lat" class="latinfo" hidden></p>' +
      (l.common.length ? '<section class="it"><h2>공통</h2>' + dl(l.common) + '</section>' : '') +
      l.items.map(function(it){ return '<section class="it" id="it-' + it[0] + '"><button class="it-h" data-act="pick" data-v="' + it[0] + '">' + (it[1] ? '<i>' + it[1] + '</i>' : '') +
        '<b' + (veil ? ' class="hid"' : '') + '>' + Book.nameOf(it[0]) + '</b></button>' + dl(it[2]) + '</section>'; }).join('') +
      (rk ? chips(l.ranks, 'rank', rank) + '<ol class="rank">' + rk.rows.map(function(r, i){ return '<li><i>' + (i + 1) + '</i><b>' + (veil ? '<button class="cz" data-act="peek" aria-label="빈칸 열기"><span>' + Book.nameOf(r[0]) + '</span></button>' : Book.nameOf(r[0])) + '</b><span class="bar"><i style="width:' + Math.max(1, r[1] / rk.rows[0][1] * 100) + '%"></i></span><em>' + r[1] + '조</em></li>'; }).join('') + '</ol>' : '') +
      l.blocks.map(function(x){ return '<section class="it"><h2>' + x.h + '</h2><ul class="lines">' + x.lines.map(function(t){ return '<li>' + cz(t) + '</li>'; }).join('') + '</ul></section>'; }).join(''));
    var v = lessonView(l, {hide:veil && l.view !== 'gdp'}); project(v.polar ? 'polar' : centerOf(v.fit)); map.set(v); if (!keepMap) map.fitRegion(v.fit);
  }
  function stickH(){ return panel.querySelector('.stick').offsetHeight; }
  function pickItem(id, scroll){
    var l = Book.lesson(les), el = document.getElementById('it-' + id); if (!el) return;
    panel.querySelectorAll('.it.on').forEach(function(x){ x.classList.remove('on'); }); el.classList.add('on');
    el.querySelector('.it-h b').classList.remove('hid');
    if (scroll) panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top - stickH();
    map.set(lessonView(l, {hide:veil, target:id, color:SUN, name:true})); if (!CONTINENTS[id]) map.reveal(id);
  }
  function tapLesson(x, y){
    var l = les && Book.lesson(les); if (!l) return;
    if (l.view === 'lat'){
      var g = map.invert(x, y); if (!g || Math.abs(g[1]) > 90) return;
      var a = Math.abs(g[1]), z = a < 30 ? '저위도. 일사량이 많고 기온이 높습니다.' : a < 60 ? '중위도. 계절에 따라 일사량 차이가 큽니다.' : '고위도. 일사량이 적고 기온이 낮습니다.';
      var t = (a < .5 ? '적도' : (g[1] > 0 ? '북위 ' : '남위 ') + Math.round(a) + '°'), el = $('#lat'); el.hidden = false; el.textContent = t + ', ' + z; panel.scrollTop = el.offsetTop - panel.offsetTop - stickH();
      map.set(Object.assign(lessonView(l), {place:{at:g, text:t}})); return;
    }
    var id = l.view === 'land' || l.view === 'cont' ? map.pickLand(x, y) : null;
    if (!id) id = map.pickCountry(x, y);
    if (l.view === 'cont' && id && !L[id]){ var q = map.invert(x, y); id = id === 'RUS' && q[0] > 0 && q[0] < 60 ? 'europe' : continentOf(id); }
    if (id) pickItem(id, true);
  }

  /* ───── 내 백지도 ───── */
  function record(){
    var all = Object.values(C).filter(function(c){ return c.quiz && map.has(c.id); });
    var known = all.filter(function(c){ return Study.level(c.id) > 0; }).length, due = Study.due().length;
    setPanel('<div class="info" style="margin-top:0"><h1>' + (known ? '백지도에 ' + known + '개 나라를 칠했습니다' : '아직 하얀 백지도입니다') + '</h1><p class="muted">' +
      (known ? '날을 두고 다시 맞히면 색이 진해집니다. 틀리면 다시 하얘집니다.' : '나라 찾기나 나라 이름 문제를 맞히면 그 나라에 색이 칠해집니다.') + '</p></div>' +
      '<button class="main-btn" data-act="' + (due ? 'review' : 'setup') + '">' + (due ? '오늘 복습할 문제 ' + due + '개 풀기' : '퀴즈 풀러 가기') + '</button>' +
      '<ul class="rows">' + REGIONS.slice(1).map(function(r){
        var a = all.filter(function(c){ return c.region === r.id; }), k = a.filter(function(c){ return Study.level(c.id) > 0; }).length;
        return '<li><button data-act="train" data-v="' + r.id + '"><b>' + r.name + '</b><span class="bar"><i style="width:' + k / a.length * 100 + '%"></i></span><em>' + k + '/' + a.length + '</em></button></li>'; }).join('') + '</ul>' +
      (known || due ? '<button class="text-btn small" data-act="reset">기록 모두 지우기</button>' : ''));
    map.set({fill:function(id){ return LEVEL[C[id] && C[id].quiz ? Study.level(id) : 0]; }, labels:false, kinds:[], landLabels:false, snap:null});
  }

  function open(t, stay){
    tab = t; quiz = null; document.body.classList.remove('playing', 'lesson'); if (t !== 'lesson') project(pref.center);
    document.querySelectorAll('#tabs button').forEach(function(b){ if (b.dataset.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    top_.innerHTML = '';
    if (t === 'explore'){ searchBox(); explore(); if (!stay) map.home(); }
    else if (t === 'lesson'){ if (stay && les) lessonPage(); else lessonHome(); }
    else if (t === 'quiz'){ setup(); view(quizRegion()); }
    else { record(); map.fitRegion('all'); }
  }
  function show(id){
    if (P[id]){
      var p = P[id]; pref.layer = 'climate'; sel = cult = null; clim = p.climate; zone = zoneOf(clim); spot = {at:p.at, text:p.name, tip:p.tip};
      open('explore', true); look(id); return;
    }
    sel = id; cult = null;
    if (L[id]){ pref.layer = 'land'; pref.kind = L[id].kind; } else if (pref.layer === 'land' || pref.layer === 'climate') pref.layer = 'country';
    open('explore', true); look(id);
  }
  function tap(x, y){
    if (document.activeElement && document.activeElement.id === 'q') document.activeElement.blur();
    if (quiz){
      var q = quiz.list[quiz.i]; if (!q || quiz.done || M[q.mode].type !== 'map') return;
      var id = M[q.mode].of === 'land' ? map.pickLand(x, y) : map.pickCountry(x, y);
      if (!id) return;
      if (id === quiz.pick) return judge(id);
      quiz.pick = id; var mk = {}; mk[id] = SUN; map.set(Object.assign({}, quiz.view, {marks:mk})); showAsk();
    } else if (tab === 'lesson') tapLesson(x, y);
    else if (tab === 'explore' && pref.layer === 'climate'){
      var hit = map.pickClimate(x, y), c = hit && C[map.pickCountry(x, y)];
      clim = hit ? hit.id : null; zone = clim && zoneOf(clim); spot = hit ? {at:hit.at, text:c ? c.name : '고른 곳', note:c && CLIMATE_NOTE[c.id]} : null;
      explore(); if (hit) map.reveal(hit.at);
    } else if (tab === 'explore'){
      sel = pref.layer === 'land' ? map.pickLand(x, y) : map.pickCountry(x, y);
      if (sel && !L[sel] && !C[sel]) sel = null;
      if (pref.layer === 'culture' && sel) cult = C[sel].culture;
      explore(); if (sel) map.reveal(sel);
    }
  }

  var act = {
    zone:function(x){ zone = zone === x ? null : x; spot = null; clim = zone && G[zone].of.length === 1 ? G[zone].of[0] : null; explore(); if (zone) view('all'); },
    clim:function(x){ clim = clim === x ? null : x; spot = null; explore(); },
    layer:function(x){ pref.layer = x; sel = cult = zone = clim = spot = null; keep(); explore(); },
    kind:function(x){ pref.kind = x; sel = null; keep(); explore(); },
    cult:function(x){ cult = cult === x ? null : x; sel = null; explore(); if (cult) view('all'); },
    jump:function(x){ sel = null; explore(); view(x); },
    center:function(){ pref.center = pref.center === 150 ? 11 : 150; keep(); project(pref.center); explore(); map.fitRegion('all'); },
    go:show,
    mode:function(x){ pref.mode = x; keep(); setup(); view(quizRegion()); },
    qzone:function(x){ pref.zone = x; keep(); setup(); },
    // 누를 때마다 켜고 끈다. 모두 끄거나 모두 켜면 전 세계와 같다
    region:function(x){
      var a = pref.regions, i = a.indexOf(x);
      pref.regions = x === 'all' ? [] : i < 0 ? a.concat(x) : a.filter(function(r){ return r !== x; });
      if (pref.regions.length === REGIONS.length - 1) pref.regions = [];
      keep(); setup(); view(regs());
    },
    len:function(x){ pref.len = x; keep(); setup(); },
    level:function(x){ pref.level = x; keep(); setup(); },
    qkind:function(x){ pref.qkind = x; keep(); setup(); },
    start:function(){
      if (pref.len === 'inf'){ var run = Study.endless(pref.mode, scopeNow()); return start([run.next()], {endless:run}); }
      start(Study.round(pref.mode, scopeNow(), 10)); },
    again:function(){ if (quiz && quiz.book){ if (quiz.book === 'find') act.bookfind(); else act.bookq(quiz.book); } else if (quiz && quiz.review) open('quiz'); else act.start(); },
    lesson:function(x){ les = x; veil = false; rank = 'top'; lessonPage(); },
    backhome:function(){ lessonHome(); }, backles:function(){ open('lesson', true); },
    veil:function(x){ veil = x === '1'; lessonPage(true); },
    rank:function(x){ rank = x; lessonPage(true); },
    pick:function(x){ pickItem(x); },
    peek:function(x, el){ el.classList.toggle('open'); },
    bookq:function(p){ start(Study.round('book', {lesson:les, part:p}, p === 'app' ? 30 : 10), {book:p, les:les}); },
    bookfind:function(){ var l = Book.lesson(les);
      start(Study.shuffle(l.items.filter(function(i){ return C[i[0]]; })).slice(0, 10).map(function(i){ return {mode:'find', id:i[0]}; }), {book:'find', les:les, fit:l.box ? {box:l.box} : l.region}); },
    review:function(){ var l = Study.shuffle(Study.due()).slice(0, 15); start(l, {review:true}); },
    retry:function(){ start(quiz.wrong.map(function(q){ return {mode:q.mode, id:q.id}; }), {review:quiz.review, book:quiz.book, les:quiz.les, fit:quiz.fit}); },
    answer:function(){ if (quiz.pick) judge(quiz.pick); },
    choose:function(x){ if (!quiz.done) judge(+x); },
    next:function(){ quiz.i++; if (quiz.i < quiz.list.length) ask(); else result(); },
    quit:function(){
      if (quiz.endless && quiz.n){   // 여기까지 푼 것으로 결과를 보여 준다
        quiz.list = quiz.list.slice(0, quiz.i + (quiz.done ? 1 : 0)); quiz.first = quiz.n; quiz.done = true; return result();
      }
      if (quiz.book) open('lesson', true); else open('quiz');
    }, setup:function(){ open('quiz'); },
    train:function(x){ pref.regions = [x]; if (M[pref.mode].of !== 'country') pref.mode = 'find'; keep(); open('quiz'); },
    reset:function(){ if (confirm('외운 기록을 모두 지울까요? 되돌릴 수 없습니다.')){ Study.reset(); record(); } }
  };
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-act],[data-tab]'); if (!b || b.disabled) return;
    if (b.dataset.tab){ sel = cult = zone = clim = spot = null; open(b.dataset.tab); } else act[b.dataset.act](b.dataset.v, b);
  });
  document.addEventListener('keydown', function(e){
    if (!quiz || e.isComposing) return;
    var q = quiz.list[quiz.i];
    if (q && !quiz.done && M[q.mode].type === 'choice' && quiz.opts[e.key - 1]) judge(e.key - 1);
  });
  $('#zin').onclick = function(){ map.zoom(1.8); };
  $('#zout').onclick = function(){ map.zoom(1 / 1.8); };
  $('#zfit').onclick = function(){
    if (quiz && (quiz.fit || quiz.view && quiz.view.fit)) map.fitRegion(quiz.fit || quiz.view.fit);
    else if (tab === 'lesson' && les && !quiz) map.fitRegion(lessonView(Book.lesson(les)).fit);
    else if (quiz || tab === 'quiz') view(quizRegion()); else view('all');
  };
  open('explore');
})();
