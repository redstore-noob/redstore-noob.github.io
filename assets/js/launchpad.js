/* ============================================================
   发射台：体素场景（WebGL）+ 2027 倒计时 + 到点发射
   依赖：index.html 里带 [data-launchpad] 的区块；没有该区块时直接退出
   ============================================================ */
(function () {
  "use strict";

  var root = document.querySelector("[data-launchpad]");
  if (!root) return;

  var doc = document;
  var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var $ = function (sel) { return root.querySelector(sel); };

  var cells = $("[data-countdown]");
  var doneBox = $("[data-lp-done]");
  var note = $("[data-lp-note]");
  var digits = { d: $('[data-cd="d"]'), h: $('[data-cd="h"]'), m: $('[data-cd="m"]'), s: $('[data-cd="s"]') };
  var secCell = digits.s ? digits.s.parentNode : null;

  /* ---------- 目标时刻：本地时区的 2027-01-01 00:00:00 ---------- */
  var TARGET = new Date(2027, 0, 1, 0, 0, 0, 0).getTime();

  /* ---------- 发射状态 ---------- */
  var state = "idle";      // idle → ignite → liftoff → gone
  var tState = 0, armT = 0;
  var rocketY = 0, armY = 0, shake = 0, rocketOn = true;
  var launched = false;
  var IGNITE = 1.6, ACCEL = 30, ARM_DROP = 8, ARM_TIME = 0.5;

  var pad2 = function (n) { return (n < 10 ? "0" : "") + n; };
  var lastDigits = { d: "", h: "", m: "", s: "" };

  function restart(el, cls) {
    if (!el || reduce) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function setDigits(total) {
    var d = Math.floor(total / 86400);
    var h = Math.floor((total % 86400) / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var v = { d: d < 10 ? "0" + d : String(d), h: pad2(h), m: pad2(m), s: pad2(s) };
    var secChanged = v.s !== lastDigits.s;
    for (var k in v) {
      if (v[k] !== lastDigits[k] && digits[k]) {
        digits[k].textContent = v[k];
        lastDigits[k] = v[k];
      }
    }
    if (secChanged) restart(secCell, "is-tick");
  }

  function markLaunched() {
    root.classList.add("is-launched");
    if (cells) cells.hidden = true;
    if (doneBox) doneBox.hidden = false;
    if (note) note.textContent = "火箭已经升空，2027 新年快乐！";
  }

  function launch() {
    state = "ignite";
    tState = 0;
    armT = 0;
    rocketY = 0;
    armY = 0;
    rocketOn = true;
  }

  function tick() {
    var left = TARGET - Date.now();
    if (left > 0) {
      setDigits(Math.ceil(left / 1000));   // 用 ceil：归零的那一刻才显示 00:00:00
      return;
    }
    if (launched) return;
    launched = true;
    setDigits(0);
    launch();
    markLaunched();
  }

  /* ============================================================
     体素场景：一枚火箭 + 发射台（底板、混凝土平台、导流孔、支撑立柱）
     ============================================================ */
  var stage = $("[data-lp-stage]");
  var canvas = $("[data-lp-canvas]");
  var gl = null;
  if (canvas) {
    var attrs = { antialias: true, alpha: true, premultipliedAlpha: true, depth: true, stencil: false, powerPreference: "high-performance" };
    try {
      gl = canvas.getContext("webgl2", attrs) || canvas.getContext("webgl", attrs) || canvas.getContext("experimental-webgl", attrs);
    } catch (err) { gl = null; }
  }

  if (!gl || !stage) {
    if (stage) stage.classList.add("is-fallback");
  } else {
    /* ---------- 调色板 ---------- */
    var PAL = [[0, 0, 0]];
    var EMISSIVE = [0];
    var colorIndex = {};
    var col = function (hex, em) {
      if (colorIndex[hex] !== undefined) return colorIndex[hex];
      var n = parseInt(hex.slice(1), 16);
      var i = PAL.length;
      PAL.push([(n >> 16) & 255, (n >> 8) & 255, n & 255]);
      EMISSIVE.push(em ? 255 : 0);
      colorIndex[hex] = i;
      return i;
    };

    var C = {
      plateA: col("#222C52"), plateB: col("#26315A"), plateRim: col("#3A4878"),
      stone: col("#B9B2A6"), stoneDark: col("#9C958A"),
      steel: col("#8D97B2"), steelDark: col("#5A6585"), steelHi: col("#AEB7CE"),
      hazardA: col("#FF9466"), hazardB: col("#1B2442"),
      pit: col("#1B2442"), trench: col("#0D1226"),
      rocketBody: col("#FBF7F1"), rocketShade: col("#E6DED1"), rocketInk: col("#2A3350"),
      bandMint: col("#23B08C"), bandBlue: col("#2B63F6"),
      nose: col("#FF9466"), noseDark: col("#E97A4C"),
      glass: col("#2B63F6"), glassHi: col("#6E9BFF"), glassGlint: col("#FFFFFF"), glassDark: col("#16245E"),
      nozzle: col("#64708F"), nozzleDark: col("#2B3355"),
      light: col("#FFD166", true),
      smokeA: col("#FFFFFF"), smokeB: col("#E9EDF5"), smokeC: col("#D3D9E6"),
      flameA: col("#FFD166", true), flameB: col("#FF9466", true), flameC: col("#FFF6DC", true)
    };

    /* ---------- 体素网格 ---------- */
    var X0 = -43, Y0 = -3, Z0 = -43, NX = 87, NY = 118, NZ = 87;
    var grid = new Uint16Array(NX * NY * NZ);
    var G_STATIC = 0, G_ROCKET = 1, G_ARMS = 2, G_BLINK = 3;

    var idx = function (x, y, z) { return (x - X0) + (z - Z0) * NX + (y - Y0) * NX * NZ; };
    var inside = function (x, y, z) {
      return x >= X0 && x < X0 + NX && y >= Y0 && y < Y0 + NY && z >= Z0 && z < Z0 + NZ;
    };
    var get = function (x, y, z) { return inside(x, y, z) ? grid[idx(x, y, z)] : 0; };
    var put = function (x, y, z, c, g) { if (inside(x, y, z)) grid[idx(x, y, z)] = ((g || 0) << 8) | c; };
    var paint = function (x, y, z, c) { if (inside(x, y, z)) grid[idx(x, y, z)] = (grid[idx(x, y, z)] & 0xff00) | c; };
    var box = function (x0, y0, z0, x1, y1, z1, c, g) {
      var ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1), az = Math.min(z0, z1), bz = Math.max(z0, z1);
      for (var x = ax; x <= bx; x++) for (var y = ay; y <= by; y++) for (var z = az; z <= bz; z++) put(x, y, z, c, g);
    };
    var clear = function (x0, y0, z0, x1, y1, z1) {
      for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) for (var z = z0; z <= z1; z++) if (inside(x, y, z)) grid[idx(x, y, z)] = 0;
    };
    var disc = function (cx, cz, r, y, c, g) {
      var rr = r * r + 0.3, m = Math.ceil(r);
      for (var dx = -m; dx <= m; dx++) for (var dz = -m; dz <= m; dz++) if (dx * dx + dz * dz <= rr) put(cx + dx, y, cz + dz, c, g);
    };
    var blink = function (x, y, z) { put(x, y, z, C.light, G_BLINK); };

    var x, y, z, i, k;
    var PLATE = 42;            // 底板半宽
    var PAD = 28;              // 发射台半宽
    var PAD_TOP = 6;           // 发射台顶面（体素 y = 0..5）
    var HOLE = 8.5;            // 导流孔半径
    var R = 10;                // 箭体半径
    var NOZ_Y = 8;             // 喷管出口高度
    var TOP = 114;             // 火箭顶端

    // 底板：4×4 的地砖 + 描边
    for (x = -PLATE; x <= PLATE; x++) {
      for (z = -PLATE; z <= PLATE; z++) {
        var tile = (Math.floor((x + PLATE) / 4) + Math.floor((z + PLATE) / 4)) % 2 ? C.plateA : C.plateB;
        if (Math.max(Math.abs(x), Math.abs(z)) >= PLATE - 1) tile = C.plateRim;
        put(x, -2, z, tile); put(x, -1, z, tile);
      }
    }

    // 发射台：混凝土平台，中间开导流孔，顶面一圈警示边
    box(-PAD, 0, -PAD, PAD, PAD_TOP - 1, PAD, C.stone);
    for (x = -PAD; x <= PAD; x++) {
      for (z = -PAD; z <= PAD; z++) {
        var edge = Math.max(Math.abs(x), Math.abs(z));
        var d2 = x * x + z * z;
        if (d2 <= HOLE * HOLE + 0.3) {                 // 导流孔：一直通到底板
          clear(x, 0, z, x, PAD_TOP - 1, z);
          put(x, -1, z, C.trench);
          continue;
        }
        if (d2 <= 116) {                               // 孔壁压黑，孔口留一圈钢环
          for (y = 0; y < PAD_TOP - 1; y++) put(x, y, z, C.pit);
          put(x, PAD_TOP - 1, z, C.steel);
          continue;
        }
        if (edge === PAD) { put(x, 0, z, C.stoneDark); put(x, 1, z, C.stoneDark); }
        if (edge >= PAD - 1) put(x, PAD_TOP - 1, z, (((x + z) >> 2) & 1) ? C.hazardA : C.hazardB);
        else if (x % 8 === 0 || z % 8 === 0) put(x, PAD_TOP - 1, z, C.stoneDark);
      }
    }

    // 台阶：从平台左侧下到底板
    for (k = 1; k <= 6; k++) {
      box(-PAD - 2 * k, 0, -5, -PAD - 2 * k + 1, PAD_TOP - 1 - k, 4, C.stone);
      box(-PAD - 2 * k, PAD_TOP - 1 - k, -5, -PAD - 2 * k + 1, PAD_TOP - 1 - k, 4, C.stoneDark);
    }

    // 栏杆：沿平台四边，台阶口留空
    var rail = function (fixed, alongX, gap) {
      for (var a = -PAD; a <= PAD; a++) {
        if (gap && a >= gap[0] && a <= gap[1]) continue;
        var px = alongX ? a : fixed, pz = alongX ? fixed : a;
        put(px, PAD_TOP + 3, pz, C.steelHi);
        if ((a + PAD) % 7 === 0) for (y = PAD_TOP; y < PAD_TOP + 3; y++) put(px, y, pz, C.steel);
      }
    };
    rail(PAD, true); rail(-PAD, true); rail(PAD, false); rail(-PAD, false, [-5, 4]);

    // 四角的警示灯
    var blinkers = [];
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s) {
      box(s[0] * PAD, PAD_TOP, s[1] * PAD, s[0] * PAD, PAD_TOP + 5, s[1] * PAD, C.steelDark);
      blink(s[0] * PAD, PAD_TOP + 6, s[1] * PAD);
      blinkers.push([s[0] * PAD + 0.5, PAD_TOP + 6.5, s[1] * PAD + 0.5]);
    });

    // 火箭
    var GR = G_ROCKET;
    // 发动机：中心一台 + 四角四台钟形喷管
    var BELL = [1, 0.95, 0.85, 0.74, 0.64];
    [[0, 0, 3.4], [5, 5, 2.4], [5, -5, 2.4], [-5, 5, 2.4], [-5, -5, 2.4]].forEach(function (n) {
      for (i = 0; i < BELL.length; i++) disc(n[0], n[1], n[2] * BELL[i], NOZ_Y + i, i === 0 ? C.nozzleDark : C.nozzle, GR);
    });
    // 尾段、芯级、级间段、上面级
    for (y = 13; y <= 17; y++) disc(0, 0, R, y, C.rocketInk, GR);
    disc(0, 0, R, 18, C.steel, GR);
    for (y = 19; y <= 78; y++) disc(0, 0, R, y, C.rocketBody, GR);
    for (y = 79; y <= 82; y++) disc(0, 0, R - 0.4, y, C.rocketInk, GR);
    for (y = 83; y <= 98; y++) disc(0, 0, R, y, C.rocketBody, GR);
    // 色带
    for (y = 70; y <= 72; y++) disc(0, 0, R, y, C.bandBlue, GR);
    for (y = 84; y <= 85; y++) disc(0, 0, R, y, C.bandMint, GR);
    // 黑白格滚转标记：一圈 16 格、上下两排错开半格，读起来是棋盘带
    for (y = 64; y <= 67; y++) {
      var row = (y - 64) >> 1;
      for (x = -R; x <= R; x++) for (z = -R; z <= R; z++) {
        if (x * x + z * z <= R * R + 0.3 && ((Math.floor((Math.atan2(x, z) + Math.PI / 16) / (Math.PI / 8)) + row) & 1)) put(x, y, z, C.rocketInk, GR);
      }
    }
    // 蒙皮接缝
    [30, 46, 58].forEach(function (sy) {
      for (x = -R; x <= R; x++) for (z = -R; z <= R; z++) {
        var q = x * x + z * z;
        if (q <= R * R + 0.3 && q > 77) paint(x, sy, z, C.rocketShade);
      }
    });
    for (y = 20; y <= 78; y++) {
      if (y >= 63 && y <= 73) continue;
      [[R, 0], [-R, 0], [0, R], [0, -R]].forEach(function (s) { paint(s[0], y, s[1], C.rocketShade); });
    }
    // 舷窗：四个方向各一个；每个面的左右按观察者视角算，这样高光都在左上
    var paintSide = function (u, py, axis, sgn, c) {
      for (var kk = R; kk >= 0; kk--) {
        var px = axis === 0 ? sgn * kk : u;
        var pz = axis === 0 ? u : sgn * kk;
        var v = get(px, py, pz);
        if (v && ((v >> 8) & 0xff) === GR) { paint(px, py, pz, c); return; }
      }
    };
    var SIDES = [[1, 1, -1], [1, -1, 1], [0, 1, 1], [0, -1, -1]];   // [朝向轴, 正负, 观察者左手边的 u 方向]
    for (var dy = -5; dy <= 5; dy++) {
      for (var u = -5; u <= 5; u++) {
        var q2 = u * u + dy * dy;
        if (q2 > 5.6 * 5.6 + 0.3) continue;
        SIDES.forEach(function (side) {
          var ul = u * side[2], pc = C.rocketInk;
          if (q2 <= 4.3 * 4.3 + 0.3) {
            pc = C.glass;
            if (dy >= 3 || ul <= -3) pc = C.glassHi;
            if (dy <= -3 || ul >= 3) pc = C.glassDark;
            if (ul >= -2 && ul <= -1 && dy >= 1 && dy <= 2) pc = C.glassGlint;
          }
          paintSide(u, 91 + dy, side[0], side[1], pc);
        });
      }
    }
    // 整流罩（尖拱形）+ 顶部探针
    for (i = 0; i <= 13; i++) {
      disc(0, 0, R * (1 - Math.pow(i / 13, 1.5)) + 0.4, 99 + i, i === 0 ? C.noseDark : C.nose, GR);
    }
    put(0, 112, 0, C.rocketInk, GR); put(0, 113, 0, C.rocketInk, GR);
    // 尾翼：四片后掠翼，沿 45° 斜向伸出，根部厚、翼尖薄
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (d) {
      for (var a = 8; a <= 18; a++) {
        var yTop = 35 - 2 * (a - 8), yBot = 13 - Math.round((a - 8) * 0.5);   // 前缘每格降 2、后缘每两格降 1：都是整齐的阶梯
        for (var fy = yBot; fy <= yTop; fy++) {
          var fc = (fy === yTop || a === 18) ? C.noseDark : C.nose;
          put(d[0] * a, fy, d[1] * a, fc, GR);
          if (a <= 10) { put(d[0] * a, fy, d[1] * (a - 1), fc, GR); put(d[0] * (a - 1), fy, d[1] * a, fc, GR); }
        }
      }
    });

    // 支撑立柱：托住尾段，点火时沉入平台
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      for (var r = 9; r <= 11; r++) for (var w = -1; w <= 1; w++) {
        for (y = PAD_TOP; y <= 12; y++) put(d[0] ? d[0] * r : w, y, d[1] ? d[1] * r : w, y === PAD_TOP ? C.steelDark : y === 12 ? C.steelHi : C.steel, G_ARMS);
      }
    });

    /* ---------- 网格化：只保留外露面，并烘焙顶点环境光遮蔽 ---------- */
    var DIRS = [
      [1, 0, 0, 0, 1, 0, 0, 0, 1],
      [-1, 0, 0, 0, 0, 1, 0, 1, 0],
      [0, 1, 0, 0, 0, 1, 1, 0, 0],
      [0, -1, 0, 1, 0, 0, 0, 0, 1],
      [0, 0, 1, 1, 0, 0, 0, 1, 0],
      [0, 0, -1, 0, 1, 0, 1, 0, 0]
    ];
    var SU = [-1, 1, 1, -1], SV = [-1, -1, 1, 1];
    var TRI_A = [0, 1, 2, 0, 2, 3], TRI_B = [1, 2, 3, 1, 3, 0];
    var AO_LEVEL = [128, 173, 217, 255];
    var STRIDE = 20;
    var scratch = new ArrayBuffer(4 * STRIDE);
    var sf = new Float32Array(scratch), su8 = new Uint8Array(scratch);
    var qa = [255, 255, 255, 255];

    // 写入一个面（4 个顶点 + 2 个三角形），返回新的写入偏移；(cx,cy,cz) 是立方体中心，hs 是半边长
    function quad(f32, u8, o, d, cx, cy, cz, hs, c, ao) {
      var D = DIRS[d], nx = D[0], ny = D[1], nz = D[2], ux = D[3], uy = D[4], uz = D[5], vx = D[6], vy = D[7], vz = D[8];
      var rgb = PAL[c], em = EMISSIVE[c];
      for (var j = 0; j < 4; j++) {
        var su = SU[j], sv = SV[j];
        var f = j * 5, b = j * STRIDE;
        sf[f] = cx + (nx + ux * su + vx * sv) * hs;
        sf[f + 1] = cy + (ny + uy * su + vy * sv) * hs;
        sf[f + 2] = cz + (nz + uz * su + vz * sv) * hs;
        su8[b + 12] = nx + 1; su8[b + 13] = ny + 1; su8[b + 14] = nz + 1; su8[b + 15] = ao[j];
        su8[b + 16] = rgb[0]; su8[b + 17] = rgb[1]; su8[b + 18] = rgb[2]; su8[b + 19] = em;
      }
      // 按三角剖分顺序写出 6 个顶点（剖分方向跟着 AO 走，避免各向异性的暗斑）
      var tri = (ao[0] + ao[2] > ao[1] + ao[3]) ? TRI_A : TRI_B;
      for (j = 0; j < 6; j++) {
        var src = tri[j] * STRIDE;
        u8.set(su8.subarray(src, src + STRIDE), o + j * STRIDE);
      }
      return o + 6 * STRIDE;
    }

    var solid = function (sx, sy, sz, g) { var v = get(sx, sy, sz); return v !== 0 && ((v >> 8) & 0xff) === g; };

    function buildMesh(group) {
      var faces = 0, d, v, g;
      for (y = Y0; y < Y0 + NY; y++) {
        for (z = Z0; z < Z0 + NZ; z++) {
          for (x = X0; x < X0 + NX; x++) {
            v = grid[idx(x, y, z)];
            if (!v || ((v >> 8) & 0xff) !== group) continue;
            for (d = 0; d < 6; d++) {
              var nv = get(x + DIRS[d][0], y + DIRS[d][1], z + DIRS[d][2]);
              if (nv && ((nv >> 8) & 0xff) === group) continue;
              faces++;
            }
          }
        }
      }
      var buf = new ArrayBuffer(faces * 6 * STRIDE);
      var f32 = new Float32Array(buf), u8 = new Uint8Array(buf), o = 0;
      for (y = Y0; y < Y0 + NY; y++) {
        for (z = Z0; z < Z0 + NZ; z++) {
          for (x = X0; x < X0 + NX; x++) {
            v = grid[idx(x, y, z)];
            if (!v || ((v >> 8) & 0xff) !== group) continue;
            g = group;
            for (d = 0; d < 6; d++) {
              var D = DIRS[d];
              var ax = x + D[0], ay = y + D[1], az = z + D[2];
              var nn = get(ax, ay, az);
              if (nn && ((nn >> 8) & 0xff) === g) continue;
              for (var j = 0; j < 4; j++) {
                var s1 = solid(ax + D[3] * SU[j], ay + D[4] * SU[j], az + D[5] * SU[j], g) ? 1 : 0;
                var s2 = solid(ax + D[6] * SV[j], ay + D[7] * SV[j], az + D[8] * SV[j], g) ? 1 : 0;
                var cr = solid(ax + D[3] * SU[j] + D[6] * SV[j], ay + D[4] * SU[j] + D[7] * SV[j], az + D[5] * SU[j] + D[8] * SV[j], g) ? 1 : 0;
                qa[j] = AO_LEVEL[(s1 && s2) ? 0 : 3 - (s1 + s2 + cr)];
              }
              o = quad(f32, u8, o, d, x + 0.5, y + 0.5, z + 0.5, 0.5, v & 0xff, qa);
            }
          }
        }
      }
      return { buf: buf, count: faces * 6 };
    }

    var meshStatic = buildMesh(G_STATIC);
    var meshRocket = buildMesh(G_ROCKET);
    var meshArms = buildMesh(G_ARMS);
    var meshBlink = buildMesh(G_BLINK);

    /* ---------- 着色器 ---------- */
    var VS_MAIN = [
      "attribute vec3 aPos;",
      "attribute vec4 aNor;",
      "attribute vec4 aCol;",
      "uniform mat4 uMVP;",
      "uniform mat4 uModel;",
      "uniform vec3 uLight;",
      "uniform vec3 uTint;",
      "uniform float uEmMul;",
      "varying vec3 vCol;",
      "varying float vShade;",
      "varying float vAO;",
      "varying float vEm;",
      "void main() {",
      "  vec3 n = aNor.xyz - 1.0;",
      "  float d = max(dot(n, uLight), 0.0);",
      "  float hemi = n.y * 0.5 + 0.5;",
      "  vShade = mix(0.62, 0.80, hemi) + 0.42 * d;",
      "  vAO = aNor.w;",
      "  vCol = aCol.rgb * uTint;",
      "  vEm = aCol.a * uEmMul;",
      "  gl_Position = uMVP * (uModel * vec4(aPos, 1.0));",
      "}"
    ].join("\n");
    var FS_MAIN = [
      "precision mediump float;",
      "varying vec3 vCol;",
      "varying float vShade;",
      "varying float vAO;",
      "varying float vEm;",
      "void main() {",
      "  vec3 c = vCol * vShade * mix(0.66, 1.0, vAO);",
      "  c = mix(c, vCol * 1.12 + 0.06, vEm);",
      "  gl_FragColor = vec4(c, 1.0);",
      "}"
    ].join("\n");
    var VS_SHADOW = [
      "attribute vec3 aPos;",
      "uniform mat4 uMVP;",
      "uniform mat4 uModel;",
      "uniform vec3 uLight;",
      "uniform float uPlaneY;",
      "varying vec2 vXZ;",
      "varying float vBelow;",
      "void main() {",
      "  vec4 wp = uModel * vec4(aPos, 1.0);",
      "  float above = wp.y - uPlaneY;",
      "  vBelow = above <= 0.01 ? 1.0 : 0.0;",
      "  float t = max(above, 0.0) / uLight.y;",
      "  vec3 sp = vec3(wp.x - uLight.x * t, uPlaneY, wp.z - uLight.z * t);",
      "  vXZ = sp.xz;",
      "  gl_Position = uMVP * vec4(sp, 1.0);",
      "}"
    ].join("\n");
    var FS_SHADOW = [
      "precision mediump float;",
      "uniform vec4 uBounds;",
      "uniform vec3 uHole;",
      "varying vec2 vXZ;",
      "varying float vBelow;",
      "void main() {",
      "  if (vBelow > 0.001) discard;",
      "  if (vXZ.x < uBounds.x || vXZ.x > uBounds.y || vXZ.y < uBounds.z || vXZ.y > uBounds.w) discard;",
      "  if (uHole.z > 0.0 && distance(vXZ, uHole.xy) < uHole.z) discard;",
      "  gl_FragColor = vec4(0.02, 0.03, 0.08, 0.34);",
      "}"
    ].join("\n");
    var VS_GLOW = [
      "attribute vec2 aCorner;",
      "uniform vec2 uCenter;",
      "uniform vec2 uRadius;",
      "uniform float uZ;",
      "varying vec2 vUV;",
      "void main() {",
      "  vUV = aCorner;",
      "  gl_Position = vec4(uCenter + aCorner * uRadius, uZ, 1.0);",
      "}"
    ].join("\n");
    var FS_GLOW = [
      "precision mediump float;",
      "uniform float uIntensity;",
      "varying vec2 vUV;",
      "void main() {",
      "  float a = max(0.0, 1.0 - length(vUV));",
      "  a = a * a * a * uIntensity;",
      "  gl_FragColor = vec4(vec3(1.0, 0.80, 0.42) * a, a);",
      "}"
    ].join("\n");

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader compile failed");
      return s;
    }
    function program(vs, fs, attribs) {
      var p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
      attribs.forEach(function (a, i) { gl.bindAttribLocation(p, i, a); });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "program link failed");
      return p;
    }
    var uni = function (p, name) { return gl.getUniformLocation(p, name); };

    var progMain, progShadow, progGlow;
    try {
      progMain = program(VS_MAIN, FS_MAIN, ["aPos", "aNor", "aCol"]);
      progShadow = program(VS_SHADOW, FS_SHADOW, ["aPos"]);
      progGlow = program(VS_GLOW, FS_GLOW, ["aCorner"]);
    } catch (err) {
      stage.classList.add("is-fallback");
      return;
    }

    var U = {
      mvp: uni(progMain, "uMVP"), model: uni(progMain, "uModel"), light: uni(progMain, "uLight"),
      tint: uni(progMain, "uTint"), em: uni(progMain, "uEmMul"),
      sMvp: uni(progShadow, "uMVP"), sModel: uni(progShadow, "uModel"), sLight: uni(progShadow, "uLight"),
      sPlane: uni(progShadow, "uPlaneY"), sBounds: uni(progShadow, "uBounds"), sHole: uni(progShadow, "uHole"),
      gCenter: uni(progGlow, "uCenter"), gRadius: uni(progGlow, "uRadius"), gIntensity: uni(progGlow, "uIntensity"), gZ: uni(progGlow, "uZ")
    };

    function makeBuffer(data, usage) {
      var b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      return b;
    }
    var bufStatic = makeBuffer(meshStatic.buf, gl.STATIC_DRAW);
    var bufRocket = makeBuffer(meshRocket.buf, gl.STATIC_DRAW);
    var bufArms = makeBuffer(meshArms.buf, gl.STATIC_DRAW);
    var bufBlink = makeBuffer(meshBlink.buf, gl.STATIC_DRAW);

    var MAXP = 640;
    var pBuf = new ArrayBuffer(MAXP * 36 * STRIDE);
    var pf = new Float32Array(pBuf), pu8 = new Uint8Array(pBuf);
    var bufParticles = makeBuffer(pBuf, gl.DYNAMIC_DRAW);
    var qFull = [255, 255, 255, 255];

    var glowCorner = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    var bufGlow = makeBuffer(glowCorner, gl.STATIC_DRAW);

    /* ---------- 矩阵 ---------- */
    var mul = function (a, b) {
      var r = new Float32Array(16);
      for (var c = 0; c < 4; c++) {
        for (var rw = 0; rw < 4; rw++) {
          r[c * 4 + rw] = a[rw] * b[c * 4] + a[4 + rw] * b[c * 4 + 1] + a[8 + rw] * b[c * 4 + 2] + a[12 + rw] * b[c * 4 + 3];
        }
      }
      return r;
    };
    var perspective = function (fovy, aspect, near, far) {
      var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
      return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
    };
    var lookAt = function (ex, ey, ez, tx, ty, tz) {
      var zx = ex - tx, zy = ey - ty, zz = ez - tz;
      var zl = Math.sqrt(zx * zx + zy * zy + zz * zz);
      zx /= zl; zy /= zl; zz /= zl;
      var xx = zz, xz = -zx;
      var xl = Math.sqrt(xx * xx + xz * xz);
      xx /= xl; xz /= xl;
      var yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
      return new Float32Array([
        xx, yx, zx, 0,
        0, yy, zy, 0,
        xz, yz, zz, 0,
        -(xx * ex + xz * ez), -(yx * ex + yy * ey + yz * ez), -(zx * ex + zy * ey + zz * ez), 1
      ]);
    };
    var rotY = function (a) {
      var c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
    };

    /* ---------- 画布与相机 ---------- */
    // 取景用的关键点（底板四角、火箭尖、尾翼尖、四角警示灯）
    var FIT = [
      [-PLATE, 0, -PLATE], [PLATE, 0, -PLATE], [-PLATE, 0, PLATE], [PLATE, 0, PLATE],
      [-PLATE, -2, PLATE], [PLATE, -2, PLATE], [-PLATE, -2, -PLATE], [PLATE, -2, -PLATE],
      [0, TOP, 0],
      [18, 8, 18], [18, 8, -18], [-18, 8, 18], [-18, 8, -18],
      [PAD, PAD_TOP + 7, PAD], [-PAD, PAD_TOP + 7, PAD], [PAD, PAD_TOP + 7, -PAD], [-PAD, PAD_TOP + 7, -PAD]
    ];
    FIT.forEach(function (pt) { pt.push(0, 0, 0); });
    var W = 1, H = 1, DPR = 1, aspect = 1;
    var FOV = 20 * Math.PI / 180, PITCH = 0.5, COSP = Math.cos(PITCH), SINP = Math.sin(PITCH);
    var NEAR = 40, FAR = 1400;
    var TARGET_Y = 40;
    var PX = 4;     // 目标精度：舞台 640px 时，一格体素在屏幕上正好 4px；舞台更小则等比缩小
    var LIGHT_VIEW = (function () {
      var v = [-0.45, 0.80, 0.42], l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
      return [v[0] / l, v[1] / l, v[2] / l];
    })();

    function resize() {
      var r = stage.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      DPR = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      gl.viewport(0, 0, canvas.width, canvas.height);
      aspect = W / H;
    }

    /* ---------- 粒子（不透明的体素烟团 / 火焰） ---------- */
    var particles = [];
    var rnd = function (a, b) { return a + Math.random() * (b - a); };
    var SMOKE = [C.smokeA, C.smokeB, C.smokeC];
    var FLAME = [C.flameA, C.flameB, C.flameC];

    function addP(px, py, pz, vx, vy, vz, size, grow, life, c) {
      if (particles.length >= MAXP) return;
      particles.push({ x: px, y: py, z: pz, vx: vx, vy: vy, vz: vz, size: size, grow: grow, life: life, max: life, c: c });
    }
    function padSmoke() {
      var ang = Math.random() * Math.PI * 2, r = 9.5 + Math.random() * 4;
      var sp = 12 + Math.random() * 10;
      addP(Math.cos(ang) * r, PAD_TOP + 0.5 + Math.random() * 2, Math.sin(ang) * r,
        Math.cos(ang) * sp, 1 + Math.random() * 4, Math.sin(ang) * sp,
        2 + Math.random() * 1.6, 1.6 + Math.random() * 1.6, 2.2 + Math.random() * 1.4, SMOKE[(Math.random() * 3) | 0]);
    }
    function flame() {
      var ang = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 7;
      addP(Math.cos(ang) * r, NOZ_Y + rocketY, Math.sin(ang) * r,
        rnd(-3, 3), -16 - Math.random() * 10, rnd(-3, 3),
        2.6 + Math.random() * 2.2, -5, 0.32 + Math.random() * 0.28, FLAME[(Math.random() * 3) | 0]);
    }
    function groundFlame() {
      var ang = Math.random() * Math.PI * 2, r = 8.5 + Math.random() * 3;
      var sp = 10 + Math.random() * 10;
      addP(Math.cos(ang) * r, PAD_TOP + 0.5 + Math.random() * 1.5, Math.sin(ang) * r,
        Math.cos(ang) * sp, 1 + Math.random() * 3, Math.sin(ang) * sp,
        2.8 + Math.random() * 1.8, -4, 0.35 + Math.random() * 0.3, FLAME[(Math.random() * 3) | 0]);
    }
    function holeFlame() {
      var ang = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 7.5;
      addP(Math.cos(ang) * r, PAD_TOP - 3 + Math.random() * 4, Math.sin(ang) * r,
        rnd(-2, 2), 3 + Math.random() * 5, rnd(-2, 2),
        3 + Math.random() * 2, -4, 0.3 + Math.random() * 0.3, FLAME[(Math.random() * 3) | 0]);
    }
    function trail() {
      addP(rnd(-4, 4), NOZ_Y + rocketY - Math.random() * 10, rnd(-4, 4),
        rnd(-3, 3), -4 - Math.random() * 5, rnd(-3, 3),
        2.2 + Math.random() * 2.2, 3, 2 + Math.random() * 1.2, SMOKE[(Math.random() * 3) | 0]);
    }

    var accSmoke = 0, accFlame = 0, accTrail = 0, accGround = 0, accHole = 0;
    function emit(acc, rate, dt, fn) {
      acc += rate * dt;
      while (acc >= 1) { acc -= 1; fn(); }
      return acc;
    }

    function update(dt) {
      tState += dt;

      if (state === "ignite") {
        shake = Math.min(1, tState / IGNITE) * 3;
        if (tState > 0.3) accSmoke = emit(accSmoke, 60, dt, padSmoke);
        accFlame = emit(accFlame, 90, dt, flame);
        accGround = emit(accGround, 50, dt, groundFlame);
        accHole = emit(accHole, 70, dt, holeFlame);
        if (tState >= IGNITE) { state = "liftoff"; tState = 0; }
      } else if (state === "liftoff") {
        rocketY = 0.5 * ACCEL * tState * tState;
        shake = 3 * Math.max(0, 1 - tState / 3.2);
        accFlame = emit(accFlame, 90, dt, flame);
        accTrail = emit(accTrail, 60, dt, trail);
        if (tState < 2.6) accSmoke = emit(accSmoke, 50, dt, padSmoke);
        if (tState < 0.8) accGround = emit(accGround, 40, dt, groundFlame);
        if (tState < 0.8) accHole = emit(accHole, 60, dt, holeFlame);
        if (rocketY > 240) { state = "gone"; rocketOn = false; shake = 0; }
      }
      if (state === "ignite" || state === "liftoff") {
        // 支撑立柱在点火后 0.5 秒内沉入平台
        armT = Math.min(ARM_TIME, armT + dt);
        armY = -ARM_DROP * (1 - Math.pow(1 - armT / ARM_TIME, 3));
      }

      for (var j = particles.length - 1; j >= 0; j--) {
        var p = particles[j];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(j, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        var drag = Math.exp(-1.5 * dt);
        p.vx *= drag; p.vy *= drag; p.vz *= drag;
        p.size = Math.max(0.3, p.size + p.grow * dt);
      }
    }

    /* ---------- 绘制 ---------- */
    var yawBase = 0, dragYaw = 0;     // 尾翼在 45° 斜向：镜头正对时四片都能看清，不会出现侧对镜头的薄片

    function bindAttribs(buf, full) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
      if (full) {
        gl.enableVertexAttribArray(1);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, STRIDE, 12);
        gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, STRIDE, 16);
      } else {
        gl.disableVertexAttribArray(1);
        gl.disableVertexAttribArray(2);
      }
    }

    function render(now) {
      var yaw = yawBase + dragYaw + (reduce ? 0 : Math.sin(now * 0.00022) * 0.38);

      // 在模型坐标 (mx,my,mz) 处画一个朝向镜头的光晕；bias 是往镜头方向提前的格数：
      // 灯用 3（不被自己的灯柱挡住，但会被前面的箭体、烟团挡住），底部火光用 34（盖住整个平台面）
      function glowAt(mx, my, mz, radius, intensity, bias) {
        var wx = mx * cs + mz * sn, wz = -mx * sn + mz * cs;
        var vy = my - TARGET_Y;
        var ey = vy * COSP - wz * SINP, ez = vy * SINP + wz * COSP;
        var depth = dist - ez;
        gl.uniform2f(U.gCenter, wx / (depth * tanH * aspect) - offX, ey / (depth * tanH) - offY);
        gl.uniform2f(U.gRadius, radius / (depth * tanH * aspect), radius / (depth * tanH));
        gl.uniform1f(U.gZ, (FAR + NEAR) / (FAR - NEAR) - 2 * FAR * NEAR / ((FAR - NEAR) * (depth - bias)));
        gl.uniform1f(U.gIntensity, intensity);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      var cs = Math.cos(yaw), sn = Math.sin(yaw);
      var rot = rotY(yaw);

      // 光源固定在屏幕左上方：换算到模型空间
      var L = [LIGHT_VIEW[0] * cs - LIGHT_VIEW[2] * sn, LIGHT_VIEW[1], LIGHT_VIEW[0] * sn + LIGHT_VIEW[2] * cs];

      // 取景：让所有关键点都落在画面内（留 8% 边距），再把画面中心对到场景中心
      var tanH = Math.tan(FOV / 2), margin = 0.9, need = 0, j, pt;
      for (j = 0; j < FIT.length; j++) {
        pt = FIT[j];
        pt[3] = pt[0] * cs + pt[2] * sn;
        var fz = -pt[0] * sn + pt[2] * cs, fy = pt[1] - TARGET_Y;
        pt[4] = fy * COSP - fz * SINP;
        pt[5] = fy * SINP + fz * COSP;
        need = Math.max(need, pt[5] + Math.abs(pt[3]) / (tanH * aspect * margin), pt[5] + Math.abs(pt[4]) / (tanH * margin));
      }
      // 镜头再退到"一格 4px"的距离：画面够大时精度就是 4px/格，不够大时按取景结果等比缩小
      var dist = Math.max(need, H / (2 * tanH * PX));
      var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (j = 0; j < FIT.length; j++) {
        pt = FIT[j];
        var fd = dist - pt[5];
        var nx = pt[3] / (fd * tanH * aspect), ny = pt[4] / (fd * tanH);
        if (nx < minX) minX = nx; if (nx > maxX) maxX = nx;
        if (ny < minY) minY = ny; if (ny > maxY) maxY = ny;
      }
      var offX = (minX + maxX) / 2, offY = (minY + maxY) / 2;
      var proj = perspective(FOV, aspect, NEAR, FAR);
      proj[12] -= offX;
      proj[13] -= offY;
      if (shake > 0.02) {
        proj[12] += (Math.random() - 0.5) * shake * 0.012;
        proj[13] += (Math.random() - 0.5) * shake * 0.012;
      }
      var view = lookAt(0, TARGET_Y + SINP * dist, COSP * dist, 0, TARGET_Y, 0);
      var mvp = mul(proj, view);

      var rocketModel = rotY(yaw);
      rocketModel[13] = rocketY;
      var armsModel = rotY(yaw);
      armsModel[13] = armY;
      var staticModel = rot;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.depthMask(true);

      gl.useProgram(progMain);
      gl.uniformMatrix4fv(U.mvp, false, mvp);
      gl.uniform3f(U.light, L[0], L[1], L[2]);
      gl.uniform3f(U.tint, 1, 1, 1);
      gl.uniform1f(U.em, 1);

      bindAttribs(bufStatic, true);
      gl.uniformMatrix4fv(U.model, false, staticModel);
      gl.drawArrays(gl.TRIANGLES, 0, meshStatic.count);

      bindAttribs(bufArms, true);
      gl.uniformMatrix4fv(U.model, false, armsModel);
      gl.drawArrays(gl.TRIANGLES, 0, meshArms.count);

      if (rocketOn) {
        bindAttribs(bufRocket, true);
        gl.uniformMatrix4fv(U.model, false, rocketModel);
        gl.drawArrays(gl.TRIANGLES, 0, meshRocket.count);
      }

      var blinkOn = ((now * 0.001) % 1.4) < 0.7;
      bindAttribs(bufBlink, true);
      gl.uniformMatrix4fv(U.model, false, staticModel);
      if (blinkOn) { gl.uniform3f(U.tint, 1, 1, 1); gl.uniform1f(U.em, 1); }
      else { gl.uniform3f(U.tint, 0.45, 0.38, 0.3); gl.uniform1f(U.em, 0); }
      gl.drawArrays(gl.TRIANGLES, 0, meshBlink.count);
      gl.uniform3f(U.tint, 1, 1, 1);
      gl.uniform1f(U.em, 1);

      // 粒子
      var np = particles.length, o = 0;
      for (var j = 0; j < np; j++) {
        var p = particles[j];
        var age = 1 - p.life / p.max;
        var s = p.size * (age < 0.12 ? age / 0.12 : 1) * (p.life / p.max < 0.4 ? (p.life / p.max) / 0.4 : 1);
        var h = s * 0.5;
        for (var d = 0; d < 6; d++) o = quad(pf, pu8, o, d, p.x, p.y, p.z, h, p.c, qFull);
      }
      if (np) {
        bindAttribs(bufParticles, true);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, pu8.subarray(0, o));
        gl.uniformMatrix4fv(U.model, false, staticModel);
        gl.drawArrays(gl.TRIANGLES, 0, np * 36);
      }

      // 投影：先落在底板上，再落在发射台面上（导流孔上方不画）
      gl.useProgram(progShadow);
      gl.uniformMatrix4fv(U.sMvp, false, mvp);
      gl.uniform3f(U.sLight, L[0], L[1], L[2]);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-1, -1);

      var passes = [
        [0.02, -PLATE, PLATE + 1, -PLATE, PLATE + 1, 0],
        [PAD_TOP + 0.02, -PAD, PAD + 1, -PAD, PAD + 1, HOLE + 0.6]
      ];
      for (var pi = 0; pi < passes.length; pi++) {
        var ps = passes[pi];
        gl.uniform1f(U.sPlane, ps[0]);
        gl.uniform4f(U.sBounds, ps[1], ps[2], ps[3], ps[4]);
        gl.uniform3f(U.sHole, 0, 0, ps[5]);
        bindAttribs(bufStatic, false);
        gl.uniformMatrix4fv(U.sModel, false, staticModel);
        gl.drawArrays(gl.TRIANGLES, 0, meshStatic.count);
        bindAttribs(bufArms, false);
        gl.uniformMatrix4fv(U.sModel, false, armsModel);
        gl.drawArrays(gl.TRIANGLES, 0, meshArms.count);
        if (rocketOn) {
          bindAttribs(bufRocket, false);
          gl.uniformMatrix4fv(U.sModel, false, rocketModel);
          gl.drawArrays(gl.TRIANGLES, 0, meshRocket.count);
        }
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);

      // 光晕：四角闪烁灯 + 点火后箭体底部的火光
      var fire = state === "ignite" ? Math.min(1, tState / 0.45) : state === "liftoff" ? Math.max(0, 1 - tState / 2.4) : 0;
      if (blinkOn || fire > 0.01) {
        gl.useProgram(progGlow);
        gl.enable(gl.DEPTH_TEST);          // 被箭体挡住的灯不透光晕
        gl.disable(gl.CULL_FACE);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufGlow);
        gl.enableVertexAttribArray(0);
        gl.disableVertexAttribArray(1);
        gl.disableVertexAttribArray(2);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        if (blinkOn) for (var b = 0; b < blinkers.length; b++) glowAt(blinkers[b][0], blinkers[b][1], blinkers[b][2], 4, 0.75, 3);
        if (fire > 0.01) {
          glowAt(0, PAD_TOP + 1, 0, 20, 0.38 * fire, 34);
          if (rocketOn) glowAt(0, NOZ_Y + rocketY - 3, 0, 12, 0.42 * fire, 34);
        }
      }

      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
    }

    /* ---------- 主循环 ---------- */
    var visible = true;
    if ("IntersectionObserver" in window) {
      visible = false;
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { visible = e.isIntersecting; });
      }, { threshold: 0.02 });
      io.observe(root);
    }

    var lastFrame = 0;
    function frame(now) {
      window.requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - lastFrame) / 1000);
      lastFrame = now;
      if (!visible) return;
      update(dt);
      render(now);
    }

    var dragging = false, lastX = 0;
    canvas.addEventListener("pointerdown", function (e) {
      dragging = true;
      lastX = e.clientX;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      dragYaw += (e.clientX - lastX) * 0.008;
      lastX = e.clientX;
    });
    var endDrag = function () { dragging = false; };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    window.addEventListener("resize", resize);
    resize();

    // 页面打开时已经过了目标时刻：直接呈现"已发射"
    if (TARGET - Date.now() <= 0) {
      launched = true;
      state = "gone";
      rocketOn = false;
      armY = -ARM_DROP;
      markLaunched();
    }

    window.requestAnimationFrame(frame);
  }

  tick();
  window.setInterval(tick, 200);
})();
