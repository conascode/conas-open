/* 단원 내용(data-book.js)에서 문제를 만든다. 화면과 무관한 순수 로직. */
var Book = (function(){
  var C = Study.countries, L = Study.lands, byId = {}, qs = {};
  var CLOZE = /\{([^{}]+)\}/g;
  var RELIGION = ['이슬람교','크리스트교','불교','힌두교','유대교'];
  var climates = Object.values(CLIMATES).map(function(c){ return c.name; }).concat('열대 몬순 기후');
  var caps = Object.values(C).filter(function(c){ return c.core && c.capital; }).map(function(c){ return c.capital; });
  var names = Object.values(C).filter(function(c){ return c.core; }).map(function(c){ return c.name; });

  function nameOf(id){ return CONTINENTS[id] ? CONTINENTS[id][0] : L[id] ? L[id].name : C[id].name; }
  function plain(t){ return t.replace(CLOZE, function(_, a){ return a.split('/')[0]; }); }
  /* 오답 후보. 직접 적은 오답이 없으면 정답의 종류를 보고 고른다. */
  function wrongs(list, local){
    var a = list[0], m;
    if (list.length > 1) return list.slice(1);
    if ((m = /^(\d+)위$/.exec(a))){
      var n = +m[1], out = [];
      for (var d = 1; d <= 6; d++){ if (n - d > 0) out.push(n - d + '위'); out.push(n + d + '위'); }
      return out.slice(0, 8);
    }
    if (climates.indexOf(a) >= 0) return climates;
    if (RELIGION.indexOf(a) >= 0) return RELIGION;
    if (caps.indexOf(a) >= 0) return local.caps.length > 4 ? local.caps : caps;
    if (names.indexOf(a) >= 0) return local.names.length > 4 ? local.names : names;
    return [];
  }
  function add(q){ q.mode = 'book'; q.stem = q.stem || ''; qs[q.id] = q; return q; }

  LESSONS.forEach(function(l){
    byId[l.id] = l; l.items = l.items || []; l.blocks = l.blocks || []; l.apps = l.apps || []; l.common = l.common || []; l.ranks = l.ranks || [];
    var local = {
      names:l.items.map(function(i){ return nameOf(i[0]); }),
      caps:l.items.map(function(i){ return C[i[0]] && C[i[0]].capital; }).filter(Boolean) };
    function cloze(key, head, text, target){
      var n = 0;
      text.replace(CLOZE, function(_, body, at){
        var list = body.split('/'), pool = wrongs(list, local), i = n++;
        if (!pool.length) throw new Error('오답이 없는 빈칸: ' + l.id + ' ' + body);
        add({id:l.id + '-c-' + key + '-' + i, lesson:l.id, part:'fact', name:head || l.name, ask:'빈칸에 들어갈 말은?',
          stem:plain(text.slice(0, at)) + '<u class="gap">?</u>' + plain(text.slice(at + body.length + 2)),
          answer:list[0], pool:pool, target:target, tip:plain(text)});
      });
    }
    l.items.forEach(function(it){
      var id = it[0], no = it[1], opt = it[3] || {}, kind = CONTINENTS[id] ? '대륙' : L[id] ? '곳' : '나라';
      add({id:l.id + '-n-' + id, lesson:l.id, part:'blank', name:nameOf(id), ask:(no ? no + '번 ' : '색칠된 ') + (kind === '곳' ? '곳의' : kind + '의') + ' 이름은?',
        answer:nameOf(id), pool:sameKind(l, id), target:id, tip:it[2].map(function(f){ return plain(f.split('|')[1]); }).join('. ') + '.'});
      it[2].forEach(function(f, k){ var p = f.split('|'); cloze(id + k, nameOf(id), p[0] + ': ' + p[1], id); });
      var clues = it[2].filter(function(f){ return !/수도|^위치/.test(f.split('|')[0]); });
      if (C[id] && opt.who !== 0 && clues.length)
        add({id:l.id + '-w-' + id, lesson:l.id, part:'fact', name:nameOf(id), ask:'설명에 맞는 나라는?',
          stem:'<ul>' + clues.slice(0, 5).map(function(f){ return '<li>' + plain(f.split('|')[1]) + '</li>'; }).join('') + '</ul>',
          answer:nameOf(id), pool:local.names.length > 4 ? local.names : names, target:id, hide:true, tip:''});
    });
    l.common.forEach(function(f, k){ var p = f.split('|'); cloze('common' + k, l.name + ' 공통', p[0] + ': ' + p[1]); });
    l.blocks.forEach(function(b, i){ b.lines.forEach(function(t, k){ cloze('b' + i + '_' + k, b.h, t); }); });
    l.ranks.forEach(function(r){ r.rows.forEach(function(row, i){
      add({id:l.id + '-r-' + r.id + i, lesson:l.id, part:'fact', name:r.name + ' ' + (i + 1) + '위', ask:r.name + (r.id === 'top' ? ' 가운데 GDP ' : '에서 GDP ') + (i + 1) + '위는?',
        answer:nameOf(row[0]), pool:r.rows.length > 3 ? r.rows.map(function(x){ return nameOf(x[0]); }) : ['멕시코','브라질','영국'].concat(r.rows.map(function(x){ return nameOf(x[0]); })),
        target:row[0], hide:true, rank:r.id, tip:'약 ' + row[1] + '조 달러입니다.'}); }); });
    l.apps.forEach(function(a, i){
      add({id:l.id + '-a-' + i, lesson:l.id, part:'app', name:a.n, ask:a.ask, stem:a.stem || '', fig:a.fig, fixed:!!a.fix, opts:a.o, answer:a.a,
        view:a.view, mark:a.mark || [], tip:a.tip});
    });
  });
  function sameKind(l, id){
    return l.items.filter(function(i){
      return L[id] ? L[i[0]] && L[i[0]].kind === L[id].kind : !L[i[0]];
    }).map(function(i){ return nameOf(i[0]); });
  }
  function list(lesson, part){ return Object.values(qs).filter(function(q){ return (!lesson || q.lesson === lesson) && (!part || q.part === part); }); }
  function choices(q, rnd){
    if (q.opts) return q.fixed ? q.opts.slice() : Study.shuffle(q.opts, rnd);
    var rest = q.pool.filter(function(x, i){ return x !== q.answer && q.pool.indexOf(x) === i; });
    if (rest.length < 3 && q.part === 'blank') rest = rest.concat(names.filter(function(x){ return x !== q.answer && rest.indexOf(x) < 0; }).slice(0, 3 - rest.length));
    return Study.shuffle(Study.shuffle(rest, rnd).slice(0, 3).concat(q.answer), rnd);
  }
  function done(lesson, part){ var a = list(lesson, part); return {n:a.length, ok:a.filter(function(q){ return Study.box('book', q.id) > 0; }).length}; }
  /* 나라 화면에 보여 줄 사실 */
  function factsOf(id){
    var out = [];
    LESSONS.forEach(function(l){ l.items.forEach(function(it){ if (it[0] === id && C[id]) out = it[2].map(function(f){ var p = f.split('|'); return [p[0], plain(p[1])]; }); }); });
    return out;
  }
  Study.register('book', {name:'단원', type:'choice', of:'book', ask:''}, qs, choices);
  return {lessons:LESSONS, lesson:function(id){ return byId[id]; }, q:qs, list:list, done:done, nameOf:nameOf, plain:plain, factsOf:factsOf, CLOZE:CLOZE};
})();
