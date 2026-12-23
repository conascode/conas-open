(function(){
  var $ = function(s){ return document.querySelector(s); };
  var panel = $('#panel'), top_ = $('#mapTop'), SUN = '#F39A1E', GOOD = '#1B7F55', BAD = '#C6362B', INK = '#1D2F4F';
  var LEVEL = ['#FFFFFF', '#FBE08F', '#F5BE3A', '#E08E12'];
  var C = Study.countries, L = Study.lands, P = Study.places, G = CLIMATE_GROUPS, K = CLIMATES, M = Study.MODES;
  var pref = {center:150, layer:'country', kind:'mt', mode:'find', region:'all', level:'core', qkind:'all', zone:'all'};
  try { Object.assign(pref, JSON.parse(localStorage.getItem('conas-worldmap-pref'))); } catch (e) {}
  if (!M[pref.mode]) pref.mode = 'find';
  function keep(){ try { localStorage.setItem('conas-worldmap-pref', JSON.stringify(pref)); } catch (e) {} }

  var tab = 'explore', sel = null, cult = null, zone = null, clim = null, spot = null, quiz = null;
  var map = WorldMap($('#map'), tap);
  window.__map = map;
  map.build(pref.center);

  function regionName(id){ var r = REGIONS.find(function(x){ return x.id === id; }); return r ? r.name : ''; }
  function chips(list, act, cur){
    return '<div class="chips">' + list.map(function(x){
      return '<button data-act="' + act + '" data-v="' + x.id + '"' + (cur === undefined ? '' : ' aria-pressed="' + (x.id === cur) + '"') + '>' +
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
        (c.tip ? '<p>' + c.tip + '</p>' : '');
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
  function scopeNow(){ return {region:pref.region, level:pref.level, kind:pref.qkind, zone:pref.zone}; }
  function quizRegion(){ return M[pref.mode].of === 'country' && !(quiz && quiz.review) ? pref.region : 'all'; }
  function setup(){
    var of = M[pref.mode].of, land = of === 'land', place = of === 'place', scope = scopeNow();
    var n = Study.pool(pref.mode, scope).length, due = Study.due().length;
    setPanel((due ? '<button class="sub-btn" style="margin-top:0" data-act="review">오늘 복습할 문제 ' + due + '개 풀기</button>' : '') +
      '<div class="field"' + (due ? '' : ' style="margin-top:0"') + '><h2>무엇을 외울까요?</h2>' + chips(Object.keys(M).map(function(k){ return {id:k, name:M[k].name}; }), 'mode', pref.mode) + '</div>' +
      (land ? '<div class="field"><h2>종류</h2>' + chips([{id:'all',name:'전체'}].concat(kindList), 'qkind', pref.qkind) + '</div>'
        : place ? '<div class="field"><h2>기후</h2>' + chips([{id:'all',name:'전체'}].concat(zones), 'qzone', pref.zone) + '</div>'
        : '<div class="field"><h2>지역</h2>' + chips(REGIONS, 'region', pref.region) + '</div>' +
          '<div class="field">' + seg([{id:'core',name:'핵심 국가'},{id:'all',name:'모든 나라'}], 'level', pref.level) + '</div>') +
      '<button class="main-btn" data-act="start"' + (n ? '' : ' disabled') + '>' + (n ? Math.min(10, n) + '문제 시작' : '낼 문제가 없습니다') + '</button>');
    var ids = new Set(Study.pool(pref.mode, scope).map(function(x){ return x.id; }));
    if (place) return map.set({climate:climFill(pref.zone === 'all' ? null : G[pref.zone].of), labels:false, kinds:[], landLabels:false, snap:null});
    map.set({fill:function(id){ return !land && ids.has(id) ? '#F7D980' : '#FFFFFF'; }, labels:false,
      kinds: land ? (pref.qkind === 'all' ? Object.keys(KINDS) : [pref.qkind]) : [], landLabels:false, snap:null});
  }

  /* ───── 문제 풀기 ───── */
  function start(list){
    quiz = {list:list.slice(), i:0, first:list.length, ok:0, wrong:[], pick:null, done:false};
    document.body.classList.add('playing'); ask(true);
  }
  function ask(fresh){
    var q = quiz.list[quiz.i], m = M[q.mode], it = Study.get(q.mode, q.id);
    quiz.pick = null; quiz.done = false; quiz.opts = m.type === 'choice' ? Study.choices(q.mode, it) : null;
    top_.innerHTML = '<div class="play-top"><div class="bar"><i style="width:' + quiz.i / quiz.list.length * 100 + '%"></i></div><span class="small">' + (quiz.i + 1) + '/' + quiz.list.length + '</span><button data-act="quit" aria-label="퀴즈 그만두기">✕</button></div>';
    showAsk();
    var marks = {}, tags = [];
    if (m.type === 'choice'){
      if (m.of !== 'place') marks[q.id] = SUN;
      if (q.mode === 'capital' || q.mode === 'culture') tags = [{id:q.id, text:it.name, color:INK}];
    }
    quiz.view = {fill:function(){ return '#FFFFFF'; }, labels:false, landLabels:false,
      kinds: m.of === 'land' && m.type === 'map' ? [it.kind] : [],
      snap: m.of === 'country' && m.type === 'map' ? new Set(Study.pool(q.mode, {region:'all', level:it.core ? pref.level : 'all'}).map(function(x){ return x.id; }).concat(q.id)) : null};
    map.set(Object.assign({}, quiz.view, {marks:marks, tags:tags, place:m.of === 'place' ? {id:q.id, text:it.name.replace(/ \(.*/, '')} : null}));
    if (m.type === 'choice') map.focus(q.id);
    else {
      // 지역을 골라 풀 때는 그 지역을, 아니면 전 세계를 보여 준다. 같은 화면이면 확대 상태를 유지한다.
      var r = m.of === 'country' && !quiz.review ? pref.region : 'all';
      if (fresh || quiz.moved || r === 'all'){ if (r === 'all') map.home(); else map.fitRegion(r); }
      quiz.moved = false;
    }
  }
  var NAMED = {capital:1, culture:1, climate:1};   // 이름을 보여 주고 다른 것을 묻는 문제
  function showAsk(){
    var q = quiz.list[quiz.i], m = M[q.mode], it = Study.get(q.mode, q.id), html = '';
    if (m.type === 'map'){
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
      Study.grade(q.mode, q.id, ok);
      if (ok) quiz.ok++;
      else { quiz.wrong.push(q); quiz.list.push({mode:q.mode, id:q.id, again:true}); }
    } else if (!ok) Study.grade(q.mode, q.id, false);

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
    if (m.type === 'map' && !ok){ quiz.moved = true; map.focus(q.id); }
    panel.querySelector('.main-btn').focus({preventScroll:true});
  }
  function result(){
    var z = quiz; document.body.classList.remove('playing'); top_.innerHTML = '';
    setPanel('<div class="info" style="margin-top:0"><h1>' + z.first + '문제 중 ' + z.ok + '개를 한 번에 맞혔습니다</h1></div>' +
      (z.wrong.length ? '<ul class="rows">' + z.wrong.map(function(q){ var it = Study.get(q.mode, q.id);
        return '<li><button data-act="go" data-v="' + q.id + '"><b>' + it.name + '</b><span class="wide">' + (NAMED[q.mode] ? Study.answerOf(q.mode, it) : '지도에서 보기') + '</span></button></li>'; }).join('') + '</ul>' +
        '<button class="main-btn" data-act="retry">틀린 문제 다시 풀기</button>' : '<button class="main-btn" data-act="again">이어서 더 풀기</button>') +
      '<button class="sub-btn" data-act="setup">다른 문제 고르기</button>');
    var marks = {}; z.wrong.forEach(function(q){ marks[q.id] = BAD; });
    z.list.forEach(function(q){ if (!marks[q.id]) marks[q.id] = GOOD; });
    map.set({fill:function(){ return '#FFFFFF'; }, labels:false, kinds:[], landLabels:false, snap:null, marks:marks});
    map.fitRegion(z.review || M[z.list[0].mode].of !== 'country' ? 'all' : pref.region);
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
    tab = t; quiz = null; document.body.classList.remove('playing');
    document.querySelectorAll('#tabs button').forEach(function(b){ if (b.dataset.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    top_.innerHTML = '';
    if (t === 'explore'){ searchBox(); explore(); if (!stay) map.home(); }
    else if (t === 'quiz'){ setup(); map.fitRegion(quizRegion()); }
    else { record(); map.fitRegion('all'); }
  }
  function show(id){
    if (P[id]){
      var p = P[id]; pref.layer = 'climate'; sel = cult = null; clim = p.climate; zone = zoneOf(clim); spot = {at:p.at, text:p.name, tip:p.tip};
      open('explore', true); map.focus(id); return;
    }
    sel = id; cult = null;
    if (L[id]){ pref.layer = 'land'; pref.kind = L[id].kind; } else if (pref.layer === 'land' || pref.layer === 'climate') pref.layer = 'country';
    open('explore', true); map.focus(id);
  }
  function tap(x, y){
    if (document.activeElement && document.activeElement.id === 'q') document.activeElement.blur();
    if (quiz){
      var q = quiz.list[quiz.i]; if (!q || quiz.done || M[q.mode].type !== 'map') return;
      var id = M[q.mode].of === 'land' ? map.pickLand(x, y) : map.pickCountry(x, y);
      if (!id) return;
      if (id === quiz.pick) return judge(id);
      quiz.pick = id; var mk = {}; mk[id] = SUN; map.set(Object.assign({}, quiz.view, {marks:mk})); showAsk();
    } else if (tab === 'explore' && pref.layer === 'climate'){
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
    zone:function(x){ zone = zone === x ? null : x; spot = null; clim = zone && G[zone].of.length === 1 ? G[zone].of[0] : null; explore(); if (zone) map.fitRegion('all'); },
    clim:function(x){ clim = clim === x ? null : x; spot = null; explore(); },
    layer:function(x){ pref.layer = x; sel = cult = zone = clim = spot = null; keep(); explore(); },
    kind:function(x){ pref.kind = x; sel = null; keep(); explore(); },
    cult:function(x){ cult = cult === x ? null : x; sel = null; explore(); if (cult) map.fitRegion('all'); },
    jump:function(x){ sel = null; explore(); map.fitRegion(x); },
    center:function(){ pref.center = pref.center === 150 ? 11 : 150; keep(); map.build(pref.center); explore(); map.fitRegion('all'); },
    go:show,
    mode:function(x){ pref.mode = x; keep(); setup(); map.fitRegion(quizRegion()); },
    qzone:function(x){ pref.zone = x; keep(); setup(); },
    region:function(x){ pref.region = x; keep(); setup(); map.fitRegion(x); },
    level:function(x){ pref.level = x; keep(); setup(); },
    qkind:function(x){ pref.qkind = x; keep(); setup(); },
    start:function(){ start(Study.round(pref.mode, scopeNow(), 10)); },
    again:function(){ if (quiz && quiz.review) open('quiz'); else act.start(); },
    review:function(){ var l = Study.shuffle(Study.due()).slice(0, 15); start(l); quiz.review = true; },
    retry:function(){ var r = quiz.review; start(quiz.wrong.map(function(q){ return {mode:q.mode, id:q.id}; })); quiz.review = r; },
    answer:function(){ if (quiz.pick) judge(quiz.pick); },
    choose:function(x){ if (!quiz.done) judge(+x); },
    next:function(){ quiz.i++; if (quiz.i < quiz.list.length) ask(); else result(); },
    quit:function(){ open('quiz'); }, setup:function(){ open('quiz'); },
    train:function(x){ pref.region = x; if (M[pref.mode].of !== 'country') pref.mode = 'find'; keep(); open('quiz'); },
    reset:function(){ if (confirm('외운 기록을 모두 지울까요? 되돌릴 수 없습니다.')){ Study.reset(); record(); } }
  };
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-act],[data-tab]'); if (!b || b.disabled) return;
    if (b.dataset.tab){ sel = cult = zone = clim = spot = null; open(b.dataset.tab); } else act[b.dataset.act](b.dataset.v);
  });
  document.addEventListener('keydown', function(e){
    if (!quiz || e.isComposing) return;
    var q = quiz.list[quiz.i];
    if (q && !quiz.done && M[q.mode].type === 'choice' && quiz.opts[e.key - 1]) judge(e.key - 1);
  });
  $('#zin').onclick = function(){ map.zoom(1.8); };
  $('#zout').onclick = function(){ map.zoom(1 / 1.8); };
  $('#zfit').onclick = function(){
    if (quiz || tab === 'quiz') map.fitRegion(quizRegion()); else map.fitRegion('all');
  };
  open('explore');
})();
