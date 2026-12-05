/* 逆向推箱子：数据与配置层（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  // 地图字符：
  // 地表：# 墙  . 空地  X 裂纹地板  E 出口传送带  K 蓝色按钮  D 受按钮控制的大门
  // 单向门：^ 上  v 下  < 左  > 右（空手只可顺箭头通过，携箱一律禁止）
  // 实体：P 搬运工起点  B 木箱(可推可拉)  H 铁箱(只能拉)  b 蓝箱(可推可拉，压住按钮开门)
  const TILE = {
    WALL: '#', FLOOR: '.', CRACK: 'X', EXIT: 'E',
    BUTTON: 'K', DOOR: 'D',
    GATE_UP: '^', GATE_DOWN: 'v', GATE_LEFT: '<', GATE_RIGHT: '>'
  };
  const GATE_DIR = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] };
  const BOX_KIND = { B: 'wood', H: 'iron', b: 'blue' };

  // 解析字符地图为静态地表 + 初始实体
  function parseMap(rows) {
    const h = rows.length;
    const w = rows[0].length;
    for (const r of rows) {
      if (r.length !== w) throw new Error('地图各行长度必须一致');
    }
    const tiles = [];
    let player = null;
    const boxes = [];
    for (let y = 0; y < h; y++) {
      const line = [];
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x];
        if (ch === 'P') { player = { x, y }; line.push(TILE.FLOOR); }
        else if (BOX_KIND[ch]) { boxes.push({ id: boxes.length + 1, x, y, kind: BOX_KIND[ch] }); line.push(TILE.FLOOR); }
        else if (Object.values(TILE).includes(ch)) line.push(ch);
        else throw new Error(`未知地图字符: ${ch}`);
      }
      tiles.push(line);
    }
    if (!player) throw new Error('地图缺少玩家起点 P');
    if (!boxes.length) throw new Error('地图至少需要一个箱子');
    if (!rows.some(r => r.includes(TILE.EXIT))) throw new Error('地图缺少出口 E');
    return { w, h, tiles, player, boxes };
  }

  // 三星：≤par 三星；≤par 的 1.3 倍（至少多 4 步）二星；其余一星
  function starsFor(steps, par) {
    if (steps <= par) return 3;
    if (steps <= par + Math.max(4, Math.ceil(par * 0.3))) return 2;
    return 1;
  }

  // 10 个关卡由 engine.test.js 的 BFS 求解器逐关验证有解，par 取最短通关步数（三星线）
  const LEVELS = [
    {
      id: 1, name: '死角拔萝卜', par: 14,
      hint: '绕到箱子正面，按住抓取再后退，把它从凹槽里拉出来。',
      map: [
        '########',
        '#......#',
        '##B....#',
        '##.....#',
        '#......#',
        '#P....E#',
        '########'
      ]
    },
    {
      id: 2, name: '长廊转运', par: 15,
      hint: '封闭长廊里推不动箱子，只能抓住它一步步倒着拉出来。',
      map: [
        '########',
        '#......#',
        '#.####.#',
        '#B...E.#',
        '#.####.#',
        '#P.....#',
        '########'
      ]
    },
    {
      id: 3, name: '双箱错车', par: 36,
      hint: '两只箱子抢一条道，先想好拉动顺序，给彼此留出错身的格子。',
      map: [
        '########',
        '#......#',
        '##.##..#',
        '#.B..B.#',
        '##.##..#',
        '#P....E#',
        '########'
      ]
    },
    {
      id: 4, name: '铁箱难推', par: 6,
      hint: '铁箱纹丝不动推不得，只能抓牢拉环，倒退着拖上传送带。',
      map: [
        '########',
        '#......#',
        '#......#',
        '#.H.E..#',
        '#......#',
        '#P.....#',
        '########'
      ]
    },
    {
      id: 5, name: '单行通道', par: 10,
      hint: '单向门只许空手顺箭头通过，拉着箱子谁也过不去。',
      map: [
        '########',
        '#P.....#',
        '#....v.#',
        '#####.##',
        '#....B.#',
        '#.....E#',
        '########'
      ]
    },
    {
      id: 6, name: '门后双箱', par: 21,
      hint: '穿过单向门后没有回头路，进门之前先规划好两只箱子的运法。',
      map: [
        '########',
        '#P.....#',
        '#...v..#',
        '####.###',
        '#..BB..#',
        '#......#',
        '#.....E#',
        '########'
      ]
    },
    {
      id: 7, name: '裂纹险境', par: 10,
      hint: '箱子压过裂纹砖，离开后地板就会塌陷，选一条不会封死自己的路。',
      map: [
        '########',
        '#......#',
        '#......#',
        '#.B..X.#',
        '#.##...#',
        '#P....E#',
        '########'
      ]
    },
    {
      id: 8, name: '步步塌陷', par: 12,
      hint: '铁箱沉重，拖过裂纹同样会踩塌地板，留意先后次序。',
      map: [
        '########',
        '#......#',
        '#......#',
        '#.H.XE.#',
        '#.B....#',
        '#......#',
        '#P.....#',
        '########'
      ]
    },
    {
      id: 9, name: '蓝箱开门', par: 30,
      hint: '先把蓝色电源箱拉到按钮上，大门开启后才能把木箱运进后室。',
      map: [
        '#########',
        '#P....E.#',
        '#.K..D..#',
        '#.b.....#',
        '######..#',
        '#B......#',
        '#########'
      ]
    },
    {
      id: 10, name: '仓库总管', par: 24,
      hint: '综合大考：电源箱压住开关，避开裂纹、穿过大门，把铁箱拖到传送带。',
      map: [
        '#########',
        '#P......#',
        '#.K..D..#',
        '#.b...E.#',
        '#####..v#',
        '#H..X...#',
        '#########'
      ]
    }
  ];

  const api = { TILE, GATE_DIR, BOX_KIND, parseMap, starsFor, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NXData = api;
})(typeof window !== 'undefined' ? window : globalThis);
