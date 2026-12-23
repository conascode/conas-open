/* 문제 만들기와 복습 기록 (화면과 무관한 순수 로직) */
var Study = (function(){
  var MODES = {
    find:    {name:'나라 찾기',   type:'map',    of:'country', ask:'지도에서 찾아보세요'},
    name:    {name:'나라 이름',   type:'choice', of:'country', ask:'색칠된 나라의 이름은?'},
    capital: {name:'수도',        type:'choice', of:'country', ask:'이 나라의 수도는?'},
    climate: {name:'기후',        type:'choice', of:'place',   ask:'이곳의 기후는?'},
    culture: {name:'문화권',      type:'choice', of:'country', ask:'이 나라가 속한 문화권은?'},
    landfind:{name:'지형 찾기',   type:'map',    of:'land',    ask:'지도에서 찾아보세요'},
    landname:{name:'지형 이름',   type:'choice', of:'land',    ask:'표시된 곳의 이름은?'}
  };
  var GAP = [0,1,3,7,14,30];          // 상자별 다음 복습까지의 날짜
  var KEY = 'conas-worldmap-v1';

  var countries = {}, lands = {}, places = {}, inBook = {}, extra = {};
  LESSONS.forEach(function(l){ (l.items || []).forEach(function(i){ if (GEO_INFO[i[0]] && GEO_INFO[i[0]].un) inBook[i[0]] = 1; }); });
  Object.keys(GEO_INFO).forEach(function(id){
    var g = GEO_INFO[id];
    countries[id] = { id:id, name:NAME_FIX[id] || g.n, region:regionOf(id,g), culture:cultureOf(id,g),
      quiz:!!g.un, core:!!TIPS[id] || inBook[id] === 1, capital:CAPITALS[id] || null, capAt:g.c, tip:TIPS[id] || '' };
  });
  countries.XKX = {id:'XKX', name:'코소보', region:'eur', culture:'eu', quiz:false, core:false, capital:null, tip:''};
  LANDS.forEach(function(l){ lands[l.id] = {id:l.id, name:l.n, kind:l.t, tip:l.d, land:l}; });

  PLACES.forEach(function(p){ places[p.id] = p; });

  function register(mode, def, items, pick){ MODES[mode] = def; extra[mode] = {items:items, pick:pick}; }
  function get(mode, id){ if (extra[mode]) return extra[mode].items[id]; return {land:lands, place:places, country:countries}[MODES[mode].of][id]; }

  /* scope: {region:'all' 또는 하나 또는 배열, level:'core'|'all', kind} */
  function pool(mode, scope){
    if (extra[mode]) return Object.values(extra[mode].items).filter(function(q){ return (!scope.lesson || q.lesson === scope.lesson) && (!scope.part || q.part === scope.part); });
    if (MODES[mode].of === 'place') return PLACES.filter(function(p){
      return !scope.zone || scope.zone === 'all' || CLIMATE_GROUPS[scope.zone].of.indexOf(p.climate) >= 0; });
    if (MODES[mode].of === 'land')
      return Object.values(lands).filter(function(l){ return !scope.kind || scope.kind === 'all' || l.kind === scope.kind; });
    return Object.values(countries).filter(function(c){
      if (!c.quiz) return false;
      if (scope.region && scope.region !== 'all' && [].concat(scope.region).indexOf(c.region) < 0) return false;
      if (scope.level !== 'all' && !c.core) return false;
      if (mode === 'capital') return c.capital && CAPITAL_SKIP.indexOf(c.id) < 0;
      if (mode === 'culture') return c.culture && CULTURE_SKIP.indexOf(c.id) < 0;
      return true;
    });
  }
  function shuffle(a, rnd){
    a = a.slice(); rnd = rnd || Math.random;
    for (var i = a.length - 1; i > 0; i--){ var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function answerOf(mode, it){
    if (extra[mode]) return it.answer;
    return mode === 'capital' ? it.capital : mode === 'culture' ? CULTURES[it.culture].name : mode === 'climate' ? CLIMATES[it.climate].name : it.name;
  }
  function choices(mode, it, rnd){
    if (extra[mode]) return extra[mode].pick(it, rnd);
    var right = answerOf(mode, it), rest;
    if (mode === 'culture') rest = shuffle(Object.values(CULTURES).map(function(c){ return c.name; }), rnd);
    else if (mode === 'climate') {
      // 같은 기후대의 다른 기후를 먼저 넣어 헷갈리는 것끼리 고르게 한다
      var zone = Object.values(CLIMATE_GROUPS).find(function(z){ return z.of.indexOf(it.climate) >= 0; });
      rest = shuffle(zone.of, rnd).slice(0, 3).concat(shuffle(Object.keys(CLIMATES), rnd)).map(function(k){ return CLIMATES[k].name; });
    } else {
      var level = it.core ? 'core' : 'all';
      var near = shuffle(pool(mode, MODES[mode].of === 'land' ? {kind:it.kind} : {region:it.region, level:level}), rnd);
      var far = shuffle(pool(mode, {level:'core'}), rnd);
      rest = near.concat(far).map(function(x){ return answerOf(mode, x); });
    }
    rest = rest.filter(function(x, i){ return x !== right && rest.indexOf(x) === i; }).slice(0, 3);
    return shuffle(rest.concat(right), rnd);
  }

  function today(){ var d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 60000) / 864e5); }
  var rec = {};
  try { rec = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { rec = {}; }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) {} }
  function grade(mode, id, ok, day){
    day = day == null ? today() : day;
    var k = mode + ':' + id, r = rec[k] || {b:0, d:day};
    if (!ok) r = {b:0, d:day};
    else if (r.d <= day) { var b = Math.min(r.b + 1, 5); r = {b:b, d:day + GAP[b]}; }
    rec[k] = r; save();
    return r;
  }
  function box(mode, id){ var r = rec[mode + ':' + id]; return r ? r.b : 0; }
  function due(day){
    day = day == null ? today() : day;
    return Object.keys(rec).filter(function(k){ return rec[k].d <= day; }).map(function(k){
      var p = k.split(':'); return {mode:p[0], id:p[1]};
    }).filter(function(q){ return MODES[q.mode] && get(q.mode, q.id); });
  }
  /* 새 문제: 덜 외운 것부터, 같은 단계 안에서는 무작위 */
  function round(mode, scope, n){
    return shuffle(pool(mode, scope)).sort(function(a, b){ return box(mode, a.id) - box(mode, b.id); })
      .slice(0, n).map(function(x){ return {mode:mode, id:x.id}; });
  }
  /* 무제한: 남은 문제가 적으면 범위 전체를 한 바퀴 더 붙인다. 바퀴가 바뀔 때 같은 문제가 이어지지 않게 한다 */
  function refill(list, i, mode, scope){
    while (list.length - i < 8){
      var more = round(mode, scope, Infinity), last = list[list.length - 1];
      if (!more.length) break;
      if (last && more.length > 1 && more[0].id === last.id) more.push(more.shift());
      list.push.apply(list, more);
    }
    return list;
  }
  /* 무제한: 틀린 문제를 다섯 문제쯤 뒤에 다시 넣는다 */
  function requeue(list, i){
    var q = list[i], p = Math.min(i + 5, list.length);
    while (p < list.length && (list[p].id === q.id || list[p-1].id === q.id)) p++;
    list.splice(p, 0, {mode:q.mode, id:q.id, again:true});
  }
  function reset(){ rec = {}; save(); }

  return {MODES:MODES, countries:countries, lands:lands, places:places, get:get, pool:pool, shuffle:shuffle, answerOf:answerOf,
    choices:choices, grade:grade, box:box, due:due, round:round, refill:refill, requeue:requeue, reset:reset, today:today, register:register,
    /* 백지도 색칠 단계: 위치나 이름 중 더 잘 외운 쪽 */
    level:function(id){ return Math.min(3, Math.max(box('find', id), box('name', id))); }};
})();
