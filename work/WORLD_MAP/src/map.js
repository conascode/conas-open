/* 캔버스 지도: 그리기, 끌기, 확대, 누른 곳 판별 */
var WorldMap = function(canvas, onTap){
  var W = 1000, ctx = canvas.getContext('2d'), dpr = 1, w = 0, h = 0;
  var v = {k:1, x:0, y:0}, proj, H, shapes = [], byId = {}, landShapes = {}, lines = [], raf = 0, anim = 0;
  var INK = '#1D2F4F', TINT = ['#F8DDB4','#D3E6B6','#F5C9CB','#DDD0EC','#F7EBA6','#C9E3DC'];
  var s = {fill:null, labels:true, kinds:[], landLabels:true, marks:{}, tags:[], snap:null, cap:null, climate:null, place:null, badges:[], lands:null, bands:false, west:null};
  var feats = topojson.feature(GEO_TOPO, GEO_TOPO.objects.c).features;
  var climF = Object.keys(CLIMATE_TOPO.objects).map(function(k){ return {id:k, f:topojson.feature(CLIMATE_TOPO, CLIMATE_TOPO.objects[k])}; });
  var climP = null, landP = null, placeAt = {}, polar = false, local = false, snapTo = false, sphereP, gratP, uralP, mid = 0;
  var calm = matchMedia('(prefers-reduced-motion:reduce)');

  // 이웃한 나라끼리 다른 색
  var nb = topojson.neighbors(GEO_TOPO.objects.c.geometries), tint = [];
  feats.forEach(function(f, i){
    var used = nb[i].map(function(j){ return tint[j]; }), c = 0, start = i % TINT.length;
    for (c = 0; c < TINT.length; c++) if (used.indexOf((start + c) % TINT.length) < 0) break;
    tint[i] = (start + c) % TINT.length;
  });

  /* 이름을 놓을 자리: 가로로 잘랐을 때 가장 넓은 구간의 가운데 (항상 나라 안쪽) */
  function inner(r, b){
    var best = 0, at = [(b[0][0]+b[1][0])/2, (b[0][1]+b[1][1])/2];
    for (var n = 1; n < 16; n++){
      var y = b[0][1] + (b[1][1]-b[0][1]) * n / 16, xs = [];
      for (var i = 1; i < r.length; i++){
        var p = r[i-1], q = r[i];
        if ((p[1] > y) !== (q[1] > y) && Math.abs(p[0]-q[0]) < 300) xs.push(p[0] + (y-p[1]) / (q[1]-p[1]) * (q[0]-p[0]));
      }
      xs.sort(function(a, c){ return a - c; });
      for (i = 1; i < xs.length; i += 2){
        var len = (xs[i]-xs[i-1]) * (1 - Math.abs(n - 8) / 14);   // 위아래 가운데 쪽을 조금 더 좋아한다
        if (len > best){ best = len; at = [(xs[i]+xs[i-1])/2, y]; }
      }
    }
    return at;
  }
  /* center: 가운데 경도(세계지도), 'polar', 또는 {at:[경도,위도]}(지역 지도).
     세계지도의 가장자리에서는 모양이 기울고 눌리므로, 지역은 그곳을 가운데 둔 정적 도법으로 따로 그린다 */
  /* 한 번 만든 지도는 다시 쓴다 (문제마다 지역이 바뀌어도 느려지지 않게) */
  var made = {}, cur = null;
  /* 세계지도: 경선과 위선이 모두 곧은 원통 도법. 메르카토르의 위도에 .9를 곱해 만든 밀러식 도법이라
     어느 곳도 기울지 않고 모양이 실제와 비슷하다. 대신 고위도가 실제보다 넓게 보인다 */
  function flat(x, y){ return [x, Math.log(Math.tan(Math.PI/4 + .45*y)) / .9]; }
  flat.invert = function(x, y){ return [x, (Math.atan(Math.exp(.9*y)) - Math.PI/4) / .45]; };
  function build(center){
    var key = JSON.stringify(center); cur = made[key];
    if (cur){
      W = cur.W; H = cur.H; proj = cur.proj; polar = cur.polar; local = cur.local; shapes = cur.shapes; byId = cur.byId; landShapes = cur.landShapes;
      placeAt = cur.placeAt; lines = cur.lines; mid = cur.mid; sphereP = cur.sphereP; gratP = cur.gratP; uralP = cur.uralP; climP = cur.climP; landP = cur.landP;
      return;
    }
    byId = {}; landShapes = {};
    make(center);
    cur = made[key] = {W:W, H:H, proj:proj, polar:polar, local:local, shapes:shapes, byId:byId, landShapes:landShapes,
      placeAt:placeAt, lines:lines, mid:mid, sphereP:sphereP, gratP:gratP, uralP:uralP, climP:null, landP:null};
  }
  function make(center){
    local = !!center.at; W = local ? 634 : 1000;
    // 'polar'는 북극을 가운데 둔 정거방위도법. 0도 경선이 오른쪽에 오고, 동경은 시계 반대 방향
    polar = center === 'polar';
    if (polar){
      proj = d3.geoAzimuthalEquidistant().rotate([90, -90]).clipAngle(125).fitExtent([[20, 20], [W-20, W-20]], {type:'Sphere'}).precision(.3);
      center = 0;
    } else if (local){
      // 축척을 세계지도의 가운데와 같게 두어 확대 기준을 함께 쓴다
      proj = d3.geoAzimuthalEqualArea().rotate([-center.at[0], -center.at[1]]).clipAngle(120).scale(183).translate([W/2, W/2]).precision(.3);
      center = center.at[0];
    } else proj = d3.geoProjection(flat).rotate([-center, 0]).fitWidth(W, {type:'Sphere'}).precision(.3);
    var path = d3.geoPath(proj);
    H = polar || local ? W : path.bounds({type:'Sphere'})[1][1];
    if (polar) sphereP = new Path2D(path({type:'Sphere'})), gratP = new Path2D(path(d3.geoGraticule().step([30, 20]).extent([[-180, -90], [180, 90.1]])()));
    // 러시아를 우랄산맥에서 나눠 칠하기 위한 서쪽 영역
    uralP = new Path2D(path({type:'Polygon', coordinates:[[[19,40],[19,82],[68,82],[66,68],[60,64],[59,56],[60,50],[50,46],[48,40],[19,40]]]}) || '');
    shapes = feats.map(function(f, i){
      var polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      var parts = polys.map(function(c){ var p = {type:'Polygon', coordinates:c};
        return {g:c[0], a:path.area(p), b:path.bounds(p), c:path.centroid(p)}; })
        .filter(function(p){ return isFinite(p.b[0][0]); }).sort(function(a, b){ return b.a - a.a; });
      if (!parts.length){ var no = {id:f.id, i:i, p:new Path2D(), c:[-9999,-9999], b:[[-9999,-9999],[-9999,-9999]], all:[[-9999,-9999],[-9999,-9999]], parts:[], size:0}; byId[f.id] = no; return no; }
      var m = parts[0], ring = m.g.map(proj);
      if (m.b[1][0] - m.b[0][0] > W * .6 && f.id !== 'ATA' && !polar && !local){
        // 지도 가장자리에서 둘로 잘린 땅(그린란드)은 더 큰 쪽만 기준으로 삼는다
        var pts = ring, R = pts.filter(function(p){ return p[0] > W/2; }), Lf = pts.filter(function(p){ return p[0] <= W/2; });
        var side = R.length > Lf.length ? R : Lf, xs = side.map(function(p){ return p[0]; }), ys = side.map(function(p){ return p[1]; });
        ring = side.concat([side[0]]);
        m.b = [[Math.min.apply(0,xs), Math.min.apply(0,ys)], [Math.max.apply(0,xs), Math.max.apply(0,ys)]];
      }
      var o = {id:f.id, i:i, p:new Path2D(path(f) || ''), c:inner(ring, m.b), b:m.b, all:path.bounds(f), parts:parts,
        size:Math.max(m.b[1][0] - m.b[0][0], m.b[1][1] - m.b[0][1])};
      byId[f.id] = o; return o;
    });
    climP = landP = null; placeAt = {};
    PLACES.forEach(function(p){ placeAt[p.id] = {c:proj(p.at)}; });
    LANDS.forEach(function(l){
      var o = {l:l};
      if (l.p.length > 1) o.pts = l.p.map(proj);
      else {
        o.c = proj(l.p[0]);
        if (l.rx){
          var lo = l.p[0][0], la = l.p[0][1];
          o.rx = Math.min(Math.abs(proj([lo + l.rx, la])[0] - o.c[0]), Math.abs(proj([lo - l.rx, la])[0] - o.c[0]));
          o.ry = Math.abs(proj([lo, Math.min(89, la + l.ry)])[1] - o.c[1]);
        }
      }
      landShapes[l.id] = o;
    });
    mid = center;
    lines = polar ? [] : [[0,'적도'],[23.44,'북회귀선'],[-23.44,'남회귀선']].map(function(q){
      var p = [];
      if (!local) p = [proj([center - 179.9, q[0]]), proj([center + 179.9, q[0]])];
      else for (var d = -100; d <= 100; d += 4) p.push(proj([center + d, q[0]]));
      return {p:p, n:q[1]};
    });
  }

  /* 기후 도형은 무거워서 처음 볼 때 만든다 */
  function climate(){
    if (climP) return;
    var path = d3.geoPath(proj);
    climP = climF.map(function(c){ return {id:c.id, p:new Path2D(path(c.f) || '')}; });
    landP = new Path2D(); shapes.forEach(function(o){ landP.addPath(o.p); });
    cur.climP = climP; cur.landP = landP;
  }
  function resize(){
    var r = canvas.getBoundingClientRect(), nd = Math.min(devicePixelRatio || 1, 2);
    if (r.width === w && r.height === h && nd === dpr) return;
    v.x += (r.width - w) / 2; v.y += (r.height - h) / 2;
    w = r.width; h = r.height; dpr = nd;
    bv = null; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    clamp(); draw();
  }
  function minK(){ return Math.min(w / W, h / H); }
  function clamp(){
    v.k = Math.max(minK(), Math.min(60, v.k));
    var ww = W * v.k, hh = H * v.k;
    // 가장자리 나라도 화면 가운데로 올 수 있게 여유를 둔다
    var ax = ww > w * 1.02 ? w * .4 : 0, ay = hh > h * 1.02 ? h * .3 : 0;
    v.x = ww <= w ? (w - ww) / 2 : Math.max(w - ww - ax, Math.min(ax, v.x));
    v.y = hh <= h ? (h - hh) / 2 : Math.max(h - hh - ay, Math.min(Math.max(ay, 60), v.y));
  }
  function draw(){ if (!raf) raf = requestAnimationFrame(function(){ raf = 0; paint(); }); }
  function sx(p){ return p[0] * v.k + v.x; }
  function sy(p){ return p[1] * v.k + v.y; }
  function visible(b, mx, my){ mx = mx || 0; my = my || 0;
    return b[1][0]*v.k+v.x > -mx && b[0][0]*v.k+v.x < w+mx && b[1][1]*v.k+v.y > -my && b[0][1]*v.k+v.y < h+my; }

  function traceLand(o){
    ctx.beginPath();
    if (o.pts){
      var p = o.pts; ctx.moveTo(sx(p[0]), sy(p[0]));
      for (var i = 1; i < p.length - 1; i++)
        ctx.quadraticCurveTo(sx(p[i]), sy(p[i]), (sx(p[i]) + sx(p[i+1])) / 2, (sy(p[i]) + sy(p[i+1])) / 2);
      ctx.lineTo(sx(p[p.length-1]), sy(p[p.length-1]));
    } else if (o.rx) ctx.ellipse(sx(o.c), sy(o.c), Math.max(4, o.rx*v.k), Math.max(4, o.ry*v.k), 0, 0, 7);
    else ctx.arc(sx(o.c), sy(o.c), 6, 0, 7);
  }
  function paintLand(o, mark){
    var col = mark || KINDS[o.l.t].color;
    ctx.lineCap = ctx.lineJoin = 'round'; traceLand(o);
    if (o.pts){
      ctx.strokeStyle = '#fff'; ctx.lineWidth = mark ? 10 : 6; ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = mark ? 6 : 3;
      if (o.l.t === 'mt') ctx.setLineDash(mark ? [1, 8] : [1, 5]);
      ctx.stroke(); ctx.setLineDash([]);
    } else {
      ctx.fillStyle = col; ctx.globalAlpha = o.rx ? (mark ? .55 : .22) : 1; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = o.rx ? col : '#fff'; ctx.lineWidth = mark ? 3 : 1.5;
      if (o.rx && !mark) ctx.setLineDash([4, 4]);
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  function landAnchor(o){ return o.pts ? o.pts[Math.floor(o.pts.length / 2)] : o.c; }

  /* 땅과 기후는 화면보다 넓게 따로 그려 두고, 끌거나 확대하는 동안에는 그 그림을 옮겨 쓴다 */
  var base = document.createElement('canvas'), g = base.getContext('2d'), bv = null, moving = 0;
  function latY(la){ return proj([mid, la])[1] * v.k + v.y; }
  function touchMove(){ clearTimeout(moving); moving = setTimeout(function(){ moving = 0; draw(); }, 110); }
  function blitBase(){
    var f = bv && v.k / bv.k, x = bv && v.x - (bv.x + bv.mx) * f, y = bv && v.y - (bv.y + bv.my) * f;
    var covers = bv && x <= .5 && y <= .5 && x + bv.w * f >= w - .5 && y + bv.h * f >= h - .5;
    if (!covers || (f !== 1 && !moving)){ paintBase(); f = 1; x = -bv.mx; y = -bv.my; }
    ctx.drawImage(base, 0, 0, base.width, base.height, x, y, bv.w * f, bv.h * f);
  }
  function paintBase(){
    var mx = Math.round(w * .3), my = Math.round(h * .3), bw = w + mx*2, bh = h + my*2;
    if (base.width !== Math.round(bw*dpr) || base.height !== Math.round(bh*dpr)){ base.width = Math.round(bw*dpr); base.height = Math.round(bh*dpr); }
    bv = {k:v.k, x:v.x, y:v.y, mx:mx, my:my, w:bw, h:bh};
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = polar ? '#EEF4F7' : '#BFDDE8'; g.fillRect(0, 0, bw, bh);
    g.setTransform(dpr*v.k, 0, 0, dpr*v.k, dpr*(v.x + mx), dpr*(v.y + my));
    g.lineJoin = 'round'; g.lineWidth = Math.min(1, .5 + v.k * .1) / v.k; g.strokeStyle = '#6B7F9A';
    if (polar){ g.fillStyle = '#BFDDE8'; g.fill(sphereP); g.stroke(sphereP); }
    var marked = [];
    if (s.climate){
      climate();
      g.fillStyle = '#fff'; g.fill(landP);
      g.save(); g.clip(landP);
      climP.forEach(function(c){ var col = s.climate(c.id); if (col){ g.fillStyle = col; g.fill(c.p); } });
      g.restore();
      if (s.climate('ice')){ g.fillStyle = s.climate('ice'); g.fill(byId.ATA.p); }
      g.strokeStyle = 'rgba(29,47,79,.45)'; g.stroke(landP);
    }
    shapes.forEach(function(o){
      if (s.climate && !s.marks[o.id]) return;
      if (!visible(o.all, mx, my)) return;
      if (s.marks[o.id]) { marked.push(o); return; }
      g.fillStyle = (s.fill ? s.fill(o.id) : TINT[tint[o.i]]) || '#fff';
      g.fill(o.p);
      if (o.id === 'RUS' && s.west){ g.save(); g.clip(uralP); g.fillStyle = s.west; g.fill(o.p); g.restore(); }
      g.stroke(o.p);
    });
    marked.forEach(function(o){
      g.fillStyle = s.marks[o.id]; g.strokeStyle = INK; g.lineWidth = 2 / v.k; g.fill(o.p); g.stroke(o.p);
    });
    if (polar){ g.lineWidth = .8 / v.k; g.strokeStyle = 'rgba(29,47,79,.45)'; g.stroke(gratP); }
  }
  function paint(){
    if (!w) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    blitBase();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (s.bands && !polar) [[90,60,'rgba(70,120,205,.38)'],[60,30,'rgba(120,180,110,.32)'],[30,-30,'rgba(233,120,60,.32)'],[-30,-60,'rgba(120,180,110,.32)'],[-60,-90,'rgba(70,120,205,.38)']].forEach(function(b){
      var y0 = latY(b[0]), y1 = latY(b[1]); ctx.fillStyle = b[2]; ctx.fillRect(0, y0, w, y1 - y0);
      ctx.fillStyle = '#fff'; if (b[1] > -90) ctx.fillRect(0, y1 - 1, w, 2);
    });
    ctx.setLineDash([5, 5]); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(29,47,79,.4)';
    lines.forEach(function(l, i){
      if (!i) ctx.setLineDash([]); else ctx.setLineDash([5, 5]);
      ctx.beginPath(); l.p.forEach(function(p){ ctx.lineTo(sx(p), sy(p)); }); ctx.stroke();
    });
    ctx.setLineDash([]);

    // 너무 작아 보이지 않는 나라는 동그라미로 알려 준다
    shapes.forEach(function(o){
      var m = s.marks[o.id];
      if (!m && !(s.snap && s.snap.has(o.id))) return;
      if (o.size * v.k > (m ? 16 : 7)) return;
      ctx.beginPath(); ctx.arc(sx(o.c), sy(o.c), m ? 11 : 6, 0, 7);
      ctx.strokeStyle = m ? '#fff' : INK; ctx.lineWidth = m ? 6 : 1; ctx.stroke();
      if (m) { ctx.strokeStyle = m; ctx.lineWidth = 3; ctx.stroke(); }
    });
    // 독도: 원본 지도 데이터에 없어서 직접 찍는다
    if (v.k > 6){
      var dk = proj([131.87, 37.24]); ctx.beginPath(); ctx.arc(sx(dk), sy(dk), 2.5, 0, 7); ctx.fillStyle = INK; ctx.fill();
    }

    LANDS.forEach(function(l){ if (!s.marks[l.id] && (s.lands ? s.lands.indexOf(l.id) >= 0 : s.kinds.indexOf(l.t) >= 0)) paintLand(landShapes[l.id]); });
    LANDS.forEach(function(l){ if (s.marks[l.id]) paintLand(landShapes[l.id], s.marks[l.id]); });

    if (s.place){
      var pp = s.place.at ? proj(s.place.at) : placeAt[s.place.id].c;
      ctx.beginPath(); ctx.arc(sx(pp), sy(pp), 8, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(sx(pp), sy(pp), 4, 0, 7); ctx.fillStyle = INK; ctx.fill();
    }

    var boxes = [];
    function text(t, x, y, o){
      o = o || {}; var fs = o.fs || 12;
      ctx.font = (o.bold ? '700 ' : '500 ') + fs + 'px "IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      var tw = ctx.measureText(t).width;
      if (o.max !== undefined && tw > o.max) return;
      if (o.force){ x = Math.max(tw/2 + 8, Math.min(w - tw/2 - 8, x)); y = Math.max(70, Math.min(h - 14, y)); }
      var b = [x - tw/2 - 3, y - fs/2 - 2, x + tw/2 + 3, y + fs/2 + 2];
      if (b[2] < 0 || b[0] > w || b[3] < 0 || b[1] > h) return;
      if (!o.force && boxes.some(function(q){ return b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]; })) return;
      boxes.push(b); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (o.pill){ ctx.fillStyle = o.pill; ctx.beginPath(); ctx.rect(b[0]-4, b[1]-3, b[2]-b[0]+8, b[3]-b[1]+6); ctx.fill(); ctx.fillStyle = '#fff'; }
      else { ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = o.halo || 'rgba(255,255,255,.9)'; ctx.strokeText(t, x, y); ctx.fillStyle = o.col || INK; }
      ctx.fillText(t, x, y);
    }
    var br = h < 300 ? 8 : 10;
    s.badges.forEach(function(b){
      var o = byId[b.id] || landShapes[b.id], a = o && (o.l ? landAnchor(o) : o.c), q = b.at ? proj(b.at) : a;
      if (!q) return;
      var x = sx(q), y = sy(q), col = b.color || INK;
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) return;
      if (b.at && a && !b.inside){ ctx.beginPath(); ctx.moveTo(sx(a), sy(a)); ctx.lineTo(x, y); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); }
      if (b.text){
        ctx.beginPath(); ctx.arc(x, y, br, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.font = '700 ' + (br + 2) + 'px "IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(b.text, x, y + .5);
        boxes.push([x - br, y - br, x + br, y + br]);
      }
    });
    s.tags.forEach(function(t){
      var o = byId[t.id] || landShapes[t.id], a = o.l ? landAnchor(o) : o.c;
      text(t.text, sx(a), sy(a) - (o.l || o.size*v.k < 60 ? 28 : 0), {force:true, bold:true, fs:14, pill:t.color});
    });
    s.badges.forEach(function(b){
      var o = byId[b.id] || landShapes[b.id], a = o && (o.l ? landAnchor(o) : o.c), q = b.at ? proj(b.at) : a;
      if (q && b.name) text(b.name, sx(q), sy(q) + (b.text ? 18 : 0), {bold:true});
    });
    if (polar) [[0,'0° 본초 자오선'],[90,'동경 90°'],[180,'180°'],[-90,'서경 90°']].forEach(function(m){ var q = proj([m[0], -24]); text(m[1], Math.max(44, Math.min(w - 44, sx(q))), sy(q), {fs:12, bold:true}); });
    if (s.bands && !polar) [[72,'고위도'],[45,'중위도'],[7,'저위도'],[-45,'중위도'],[-70,'고위도']].forEach(function(m){ text(m[1], w - 34, latY(m[0]), {fs:13, bold:true}); });
    if (s.bands && !polar) [60,30,-30,-60].forEach(function(m){ text(Math.abs(m) + '°', 20, latY(m), {fs:11}); });
    if (s.place && s.place.text) text(s.place.text, sx(pp), sy(pp) - 24, {force:true, bold:true, fs:14, pill:INK});
    var cc = s.cap && Study.countries[s.cap];
    if (cc && cc.capital && cc.capAt && byId[s.cap].size * v.k > 40){
      var cp = proj(cc.capAt); ctx.beginPath(); ctx.arc(sx(cp), sy(cp), 5, 0, 7);
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      text(cc.capital, sx(cp), sy(cp) + 16, {bold:true, fs:13});
    }
    if (s.landLabels) LANDS.forEach(function(l){
      if (s.kinds.indexOf(l.t) < 0) return;
      var o = landShapes[l.id], a = landAnchor(o);
      text(l.n, sx(a), sy(a) + (o.rx ? 0 : 13), {bold:true, col:KINDS[l.t].color});
    });
    if (s.labels){
      shapes.slice().sort(function(a, b){ return b.size - a.size; }).forEach(function(o){
        var c = Study.countries[o.id]; if (!c || !visible(o.all)) return;
        var px = o.size * v.k;
        text(c.name, sx(o.c), sy(o.c), {max:v.k > 9 ? 400 : px * 1.25, fs:px > 160 ? 15 : 12});
      });
      if (v.k > 6) text('독도', sx(dk), sy(dk) + 12, {});
      if (v.k > 3){ var es = proj([134.6, 39.8]); text('동해', sx(es), sy(es), {col:'#24527A', halo:'#BFDDE8', bold:true}); }
    }
    lines.forEach(function(l){
      // 이름은 선이 화면에 들어오는 왼쪽 끝에 적는다
      var x = Math.max(sx(l.p[0]), 0) + 34, i = 1; while (i < l.p.length - 1 && sx(l.p[i]) < x) i++;
      var a = l.p[i-1], b = l.p[i], y = sy(a) + (sy(b) - sy(a)) * (x - sx(a)) / (sx(b) - sx(a));
      text(l.n, x, y - 9, {fs:11, col:'#53627C', halo:'#BFDDE8'});
    });
  }

  function pickCountry(x, y){
    var wx = (x - v.x) / v.k, wy = (y - v.y) / v.k, hit = null;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (var i = 0; i < shapes.length && !hit; i++) if (ctx.isPointInPath(shapes[i].p, wx, wy)) hit = shapes[i];
    ctx.restore();
    if (hit && hit.size * v.k < 14) return hit.id;
    // 땅을 정확히 눌렀으면 그 나라가 우선. 점처럼 작은 나라 바로 위일 때만 예외
    var best = null, bd = hit ? Math.min(7, Math.hypot(hit.c[0]-wx, hit.c[1]-wy) * v.k / 2) : 24;
    shapes.forEach(function(o){
      if (s.snap && !s.snap.has(o.id)) return;
      if (hit && o.size * v.k > 6) return;
      o.parts.forEach(function(p){
        // 바다를 눌렀을 때는 가장 가까운 땅까지의 거리로 판단
        var dx = Math.max(p.b[0][0] - wx, 0, wx - p.b[1][0]), dy = Math.max(p.b[0][1] - wy, 0, wy - p.b[1][1]);
        var big = (p.b[1][0]-p.b[0][0]) * v.k > 40 || (p.b[1][1]-p.b[0][1]) * v.k > 40;
        if (big) return;
        var d = Math.hypot(dx, dy) * v.k + Math.hypot(p.c[0]-wx, p.c[1]-wy) * v.k * .01;
        if (d < bd){ bd = d; best = o.id; }
      });
    });
    return best || (hit && hit.id);
  }
  function pickClimate(x, y){
    climate(); var wx = (x - v.x) / v.k, wy = (y - v.y) / v.k, r = null;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (ctx.isPointInPath(byId.ATA.p, wx, wy)) r = 'ice';
    else if (ctx.isPointInPath(landP, wx, wy)) climP.forEach(function(c){ if (!r && ctx.isPointInPath(c.p, wx, wy)) r = c.id; });
    ctx.restore();
    return r && {id:r, at:proj.invert([wx, wy])};
  }
  function pickLand(x, y){
    var best = null, bs = 1e9;
    LANDS.forEach(function(l){
      if (s.lands ? s.lands.indexOf(l.id) < 0 : s.kinds.indexOf(l.t) < 0) return;
      var o = landShapes[l.id], score = 1e9;
      if (o.pts) for (var i = 1; i < o.pts.length; i++){
        var ax = sx(o.pts[i-1]), ay = sy(o.pts[i-1]), bx = sx(o.pts[i]), by = sy(o.pts[i]);
        var t = Math.max(0, Math.min(1, ((x-ax)*(bx-ax) + (y-ay)*(by-ay)) / ((bx-ax)*(bx-ax) + (by-ay)*(by-ay) || 1)));
        score = Math.min(score, Math.hypot(x - ax - t*(bx-ax), y - ay - t*(by-ay)));
      } else {
        var dx = x - sx(o.c), dy = y - sy(o.c), rx = Math.max(4, (o.rx||0)*v.k), ry = Math.max(4, (o.ry||0)*v.k);
        var q = Math.hypot(dx/rx, dy/ry), d = Math.hypot(dx, dy);
        score = q <= 1 ? Math.min(12, q * 12) : d * (1 - 1/q);
      }
      if (score < 26 && score < bs){ bs = score; best = l.id; }
    });
    return best;
  }

  function stop(){ cancelAnimationFrame(anim); anim = 0; }
  function go(t){
    stop(); var a = {k:v.k, x:v.x, y:v.y}, old = {k:v.k, x:v.x, y:v.y};
    v.k = t.k; v.x = t.x; v.y = t.y; clamp(); t = {k:v.k, x:v.x, y:v.y};
    // 도법이 바뀐 직후에는 옛 좌표에서 움직일 수 없으니 바로 옮긴다
    if (snapTo || calm.matches || document.hidden){ snapTo = false; draw(); return; }
    v.k = old.k; v.x = old.x; v.y = old.y;
    // 화면 가운데가 가리키는 지점을 부드럽게 옮긴다
    var c0 = [(w/2-a.x)/a.k, (h/2-a.y)/a.k], c1 = [(w/2-t.x)/t.k, (h/2-t.y)/t.k], t0 = performance.now();
    (function step(now){
      var p = Math.min(1, Math.max(0, now - t0) / 420), e = 1 - Math.pow(1 - p, 3);
      v.k = a.k * Math.pow(t.k / a.k, e);
      v.x = w/2 - (c0[0] + (c1[0]-c0[0])*e) * v.k; v.y = h/2 - (c0[1] + (c1[1]-c0[1])*e) * v.k;
      touchMove(); clamp(); paint(); if (p < 1) anim = requestAnimationFrame(step);
    })(t0);
  }
  function fit(b, pad, maxK){
    resize(); var top = 56, bw = b[1][0]-b[0][0], bh = b[1][1]-b[0][1];
    var k = Math.min((w - pad*2) / bw, (h - top - pad*2) / bh, maxK || 60); k = Math.max(k, minK());
    go({k:k, x:w/2 - (b[0][0]+b[1][0])/2*k, y:(h+top)/2 - (b[0][1]+b[1][1])/2*k});
  }
  /* 지역 상자의 테두리와 안쪽을 고르게 찍은 점 */
  function corners(id){
    var rs = id && id.box ? [id] : REGIONS.filter(function(x){ return x.box && [].concat(id).indexOf(x.id) >= 0; }), out = [];
    rs.forEach(function(r){ var a = r.box[0], b = r.box[1]; for (var i = 0; i <= 4; i++) for (var j = 0; j <= 4; j++)
      out.push([a[0]+(b[0]-a[0])*i/4 - (b[0] === 180 && i === 4 ? 1 : 0), a[1]+(b[1]-a[1])*j/4]); });
    return out;
  }
  function near(b, part, maxK){
    resize(); var bw = Math.max(b[1][0]-b[0][0], .5), bh = Math.max(b[1][1]-b[0][1], .5);
    fit(b, 0, Math.min(maxK, w * part / bw, (h - 56) * part / bh));
  }
  function zoomAt(f, x, y){
    var k = Math.max(minK(), Math.min(60, v.k * f));
    v.x = x - (x - v.x) * k / v.k; v.y = y - (y - v.y) * k / v.k; v.k = k; touchMove(); clamp(); draw();
  }

  var ptr = new Map(), moved = 0, multi = false;
  canvas.addEventListener('pointerdown', function(e){
    stop(); canvas.setPointerCapture(e.pointerId);
    if (!ptr.size){ moved = 0; multi = false; } else multi = true;
    ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
  });
  canvas.addEventListener('pointermove', function(e){
    var p = ptr.get(e.pointerId); if (!p) return;
    var n = [e.offsetX, e.offsetY];
    if (ptr.size === 1){ moved += Math.hypot(n[0]-p[0], n[1]-p[1]); if (moved > 7 || multi){ v.x += n[0]-p[0]; v.y += n[1]-p[1]; touchMove(); clamp(); draw(); } }
    else {
      var o = Array.from(ptr.entries()).find(function(q){ return q[0] !== e.pointerId; })[1];
      var d0 = Math.hypot(p[0]-o[0], p[1]-o[1]), d1 = Math.hypot(n[0]-o[0], n[1]-o[1]);
      v.x += (n[0]-p[0]) / 2; v.y += (n[1]-p[1]) / 2;
      zoomAt(d0 ? d1 / d0 : 1, (n[0]+o[0]) / 2, (n[1]+o[1]) / 2);
    }
    ptr.set(e.pointerId, n);
  });
  function up(e){
    if (!ptr.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && !ptr.size && !multi && moved <= 7) onTap(e.offsetX, e.offsetY);
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', function(e){ e.preventDefault(); stop();
    zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? .05 : e.ctrlKey ? .01 : .0018)), e.offsetX, e.offsetY); }, {passive:false});
  canvas.addEventListener('keydown', function(e){
    var m = {ArrowLeft:[60,0], ArrowRight:[-60,0], ArrowUp:[0,60], ArrowDown:[0,-60]}[e.key];
    if (m){ e.preventDefault(); v.x += m[0]; v.y += m[1]; clamp(); draw(); }
    else if (e.key === '+' || e.key === '=') zoomAt(1.5, w/2, h/2);
    else if (e.key === '-') zoomAt(1/1.5, w/2, h/2);
  });
  new ResizeObserver(resize).observe(canvas);
  if (document.fonts) document.fonts.ready.then(draw);

  return {
    build:function(c){ build(c); bv = null; snapTo = true; stop(); draw(); },
    /* 지역(들)을 가운데 둔 지도의 중심. 한 화면에 담기 어려울 만큼 넓으면 null */
    centerOf:function(id){
      var c = corners(id); if (!c.length) return null;
      var at = d3.geoCentroid({type:'MultiPoint', coordinates:c}).map(Math.round);
      return c.every(function(p){ return d3.geoDistance(at, p) < 80 * Math.PI / 180; }) ? {at:at} : null;
    },
    set:function(o){ Object.assign(s, {marks:{}, tags:[], cap:null, climate:null, place:null, badges:[], lands:null, bands:false, west:null}, o); bv = null; draw(); },
    pickCountry:pickCountry, pickLand:pickLand, pickClimate:pickClimate,
    zoom:function(f){ stop(); go({k:v.k*f, x:w/2-(w/2-v.x)*f, y:h/2-(h/2-v.y)*f}); },
    marked:function(){ return Object.keys(s.marks); },
    pins:function(){ return s.badges.filter(function(b){ return b.at; }).map(function(b){ var q = proj(b.at); return [b.text, sx(q), sy(q)]; }); },
    invert:function(x, y){ return proj.invert([(x - v.x) / v.k, (y - v.y) / v.k]); },
    /* 지역 이름, 지역 이름 배열, 'all', 'whole', 또는 {box:[[서,남],[동,북]]} */
    fitRegion:function(id){
      var c = polar ? [] : corners(id).map(proj), x = c.map(function(p){ return p[0]; }), y = c.map(function(p){ return p[1]; });
      if (!c.length){
        // 'all'은 사람이 사는 곳까지, 'whole'은 남극까지
        fit(polar || local ? [[0, 0], [W, H]] : [[0, proj([mid, 83])[1]], [W, proj([mid, id === 'whole' ? -82 : -57])[1]]], 0); return;
      }
      fit([[Math.min.apply(0,x), Math.min.apply(0,y)], [Math.max.apply(0,x), Math.max.apply(0,y)]], 8);
    },
    /* 처음 화면: 휴대폰에서는 아시아를 가운데 두고 조금 크게 */
    home:function(){
      resize(); if (w >= 700) return this.fitRegion('all');
      var c = proj([98, 22]), k = Math.min(h / (H * .75), w / W * 2.1);
      go({k:k, x:w/2 - c[0]*k, y:h/2 - c[1]*k});
    },
    /* 주변 나라가 함께 보일 만큼만 다가간다 */
    focus:function(id){
      var o = byId[id];
      if (o) return near(o.b, .4, 9);
      o = landShapes[id] || placeAt[id];
      if (placeAt[id] && !landShapes[id]) return near([[o.c[0]-45, o.c[1]-45], [o.c[0]+45, o.c[1]+45]], 1, 5);
      if (o.pts){ var xs = o.pts.map(function(p){ return p[0]; }), ys = o.pts.map(function(p){ return p[1]; });
        return near([[Math.min.apply(0,xs), Math.min.apply(0,ys)], [Math.max.apply(0,xs), Math.max.apply(0,ys)]], .6, 5); }
      var rx = o.rx || 10, ry = o.ry || 10;
      near([[o.c[0]-rx, o.c[1]-ry], [o.c[0]+rx, o.c[1]+ry]], .6, 5);
    },
    /* 고른 곳이 검색창이나 화면 밖에 가려지면 그만큼만 옮긴다 */
    reveal:function(id){
      resize(); var o = byId[id] || landShapes[id], a = !o ? proj(id) : o.l ? landAnchor(o) : o.c, x = sx(a), y = sy(a);
      var dx = Math.max(50 - x, 0) || Math.min(w - 50 - x, 0), dy = Math.max(110 - y, 0) || Math.min(h - 90 - y, 0);
      if (dx || dy) go({k:v.k, x:v.x + dx, y:v.y + dy});
    },
    /* 테스트용: 화면 좌표 */
    at:function(id){ var o = byId[id] || landShapes[id] || placeAt[id], a = o.l ? landAnchor(o) : o.c; return [sx(a), sy(a)]; },
    has:function(id){ return !!byId[id]; }
  };
};
