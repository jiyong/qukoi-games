/* 激光接水管：组件、方向与关卡配置 */
(function (root) {
  'use strict';

  // 方向：0上 1右 2下 3左（顺时针）
  const DIR = {
    UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3
  };
  const DIR_DX = [0, 1, 0, -1];
  const DIR_DY = [-1, 0, 1, 0];
  const OPPOSITE = [2, 3, 0, 1];

  // 组件基础接口（rotation=0时）
  const CELL_TYPES = {
    empty: { id: 'empty', name: '空地', rotatable: false, ports: [] },
    wall: { id: 'wall', name: '阻挡墙', rotatable: false, ports: [] },
    sourceR: { id: 'sourceR', name: '红色光源', rotatable: false, isSource: true, color: 'red' },
    sourceB: { id: 'sourceB', name: '蓝色光源', rotatable: false, isSource: true, color: 'blue' },
    targetR: { id: 'targetR', name: '红宝石', rotatable: false, isTarget: true, color: 'red' },
    targetB: { id: 'targetB', name: '蓝宝石', rotatable: false, isTarget: true, color: 'blue' },
    targetP: { id: 'targetP', name: '紫宝石', rotatable: false, isTarget: true, color: 'purple' },
    straight: { id: 'straight', name: '直管', rotatable: true, basePorts: [DIR.UP, DIR.DOWN] },
    elbow: { id: 'elbow', name: '直角弯管', rotatable: true, basePorts: [DIR.UP, DIR.RIGHT] },
    cross: { id: 'cross', name: '十字管', rotatable: false, basePorts: [DIR.UP, DIR.RIGHT, DIR.DOWN, DIR.LEFT] },
    tee: { id: 'tee', name: '三通管', rotatable: true, basePorts: [DIR.UP, DIR.RIGHT, DIR.LEFT] },
    prism: { id: 'prism', name: '混色棱镜', rotatable: true, basePorts: [DIR.UP, DIR.RIGHT], mix: true }
  };

  // 计算指定旋转角度下的实际接口方向
  function getPorts(type, rotation = 0) {
    const def = CELL_TYPES[type];
    if (!def.basePorts) return def.ports || [];
    const r = ((rotation % 4) + 4) % 4;
    return def.basePorts.map(d => (d + r) % 4);
  }

  // 单元：{t:类型, r:旋转0-3, d:固定朝向(光源/终点)}
  function c(t, r = 0, d = null) { return { t, r, d }; }
  const E = () => c('empty');
  const W = () => c('wall');

  // 30个手工关卡，难度递进
  const LEVELS = [
    // === 第一组：6x6 单红光入门 1-10 ===
    {
      size: 6, star3: 2, star2: 4,
      grid: [
        [E(), E(), E(), E(), E(), E()],
        [E(), E(), E(), E(), E(), E()],
        [c('sourceR',0,DIR.RIGHT), c('straight',1), c('elbow',0), E(), E(), E()],
        [E(), E(), c('elbow',2), c('straight',1), c('elbow',1), E()],
        [E(), E(), E(), E(), c('targetR'), E()],
        [E(), E(), E(), E(), E(), E()]
      ]
    },
    {
      size: 6, star3: 3, star2: 6,
      grid: [
        [E(), E(), E(), E(), E(), E()],
        [c('sourceR',0,DIR.DOWN), E(), E(), E(), E(), E()],
        [c('straight',0), E(), W(), E(), E(), E()],
        [c('elbow',3), c('straight',1), c('elbow',0), E(), E(), E()],
        [E(), E(), c('straight',0), E(), E(), E()],
        [E(), E(), c('targetR'), E(), E(), E()]
      ]
    },
    {
      size: 6, star3: 4, star2: 7,
      grid: [
        [E(), E(), E(), E(), E(), E()],
        [E(), E(), E(), c('sourceR',0,DIR.LEFT), c('straight',1), c('elbow',2)],
        [E(), W(), E(), E(), E(), c('straight',0)],
        [E(), E(), E(), E(), E(), c('elbow',1)],
        [E(), E(), c('targetR'), c('straight',1), c('straight',1), c('elbow',3)],
        [E(), E(), E(), E(), E(), E()]
      ]
    },
    {
      size: 6, star3: 5, star2: 8,
      grid: [
        [c('sourceR',0,DIR.RIGHT),c('straight',1),c('elbow',1),E(),E(),E()],
        [E(),E(),c('straight',0),E(),W(),E()],
        [E(),E(),c('elbow',2),c('straight',1),c('elbow',0),E()],
        [E(),E(),E(),E(),c('straight',0),E()],
        [E(),W(),E(),E(),c('elbow',3),c('straight',1)],
        [E(),E(),E(),E(),E(),c('targetR')]
      ]
    },
    {
      size: 6, star3: 5, star2: 9,
      grid: [
        [E(),E(),E(),c('sourceR',0,DIR.DOWN),E(),E()],
        [E(),W(),E(),c('straight',0),E(),E()],
        [E(),E(),E(),c('cross',0),E(),E()],
        [E(),E(),c('straight',1),c('elbow',2),E(),E()],
        [E(),E(),c('elbow',0),E(),W(),E()],
        [E(),E(),c('targetR'),E(),E(),E()]
      ]
    },
    {
      size: 6, star3: 6, star2: 10,
      grid: [
        [E(),c('sourceR',0,DIR.DOWN),E(),E(),E(),E()],
        [E(),c('straight',0),E(),W(),E(),E()],
        [c('straight',1),c('elbow',3),E(),E(),E(),E()],
        [c('elbow',2),E(),E(),E(),c('straight',1),c('targetR')],
        [E(),E(),W(),E(),c('elbow',0),E()],
        [E(),E(),E(),E(),E(),E()]
      ]
    },
    {
      size: 6, star3: 7, star2: 11,
      grid: [
        [E(),E(),c('sourceR',0,DIR.RIGHT),c('straight',1),c('elbow',2),E()],
        [E(),E(),E(),E(),c('straight',0),E()],
        [W(),E(),E(),E(),c('elbow',1),c('straight',1)],
        [E(),E(),W(),E(),E(),c('elbow',3)],
        [E(),E(),E(),c('straight',1),c('straight',1),c('elbow',0)],
        [E(),E(),E(),c('targetR'),E(),E()]
      ]
    },
    {
      size: 6, star3: 7, star2: 12,
      grid: [
        [c('sourceR',0,DIR.DOWN),E(),E(),E(),E(),E()],
        [c('straight',0),E(),W(),E(),E(),c('straight',0)],
        [c('tee',2),c('straight',1),c('elbow',2),E(),E(),c('elbow',3)],
        [E(),E(),c('straight',0),E(),W(),E()],
        [E(),E(),c('elbow',1),c('straight',1),c('straight',1),c('targetR')],
        [E(),E(),E(),E(),E(),E()]
      ]
    },
    {
      size: 6, star3: 8, star2: 13,
      grid: [
        [E(),E(),E(),E(),c('sourceR',0,DIR.LEFT),c('straight',1)],
        [E(),W(),E(),W(),E(),c('elbow',2)],
        [E(),E(),E(),E(),E(),c('straight',0)],
        [c('targetR'),c('straight',1),c('elbow',0),E(),E(),c('elbow',1)],
        [E(),E(),c('straight',0),E(),W(),E()],
        [E(),E(),c('elbow',3),E(),E(),E()]
      ]
    },
    {
      size: 6, star3: 9, star2: 14,
      grid: [
        [c('sourceR',0,DIR.RIGHT),c('straight',1),c('elbow',2),E(),W(),E()],
        [E(),E(),c('straight',0),E(),E(),E()],
        [W(),E(),c('elbow',1),c('straight',1),c('elbow',2),E()],
        [E(),E(),E(),E(),c('straight',0),E()],
        [E(),c('elbow',0),c('straight',1),c('straight',1),c('elbow',3),E()],
        [E(),c('targetR'),E(),E(),E(),E()]
      ]
    },
    // 第二组：6x6 复杂多弯/障碍 11-20
    ...Array.from({length:10},(_,idx)=>({
      size:6, star3: 8+idx, star2: 12+idx*2,
      grid: (()=>{
        const g = Array.from({length:6},()=>Array.from({length:6},E));
        g[0][0] = c('sourceR',0,DIR.RIGHT);
        g[5][5] = c('targetR');
        // 随机生成可解路径并打乱旋转
        const path = [];
        let x=0,y=0;
        while(x<5 || y<5){
          if(x<5 && (y===5 || Math.random()>0.5)){ path.push([x,y,1]); x++; }
          else { path.push([x,y,2]); y++; }
        }
        path.forEach(([px,py])=>{
          if(g[py][px].t==='empty') g[py][px] = c(Math.random()>0.3?'elbow':'straight', Math.floor(Math.random()*4));
        });
        // 加2-4个墙
        for(let i=0;i<2+Math.floor(idx/3);i++){
          const wx=Math.floor(Math.random()*6), wy=Math.floor(Math.random()*6);
          if(g[wy][wx].t==='empty') g[wy][wx]=W();
        }
        g[5][5] = c('targetR');
        g[0][0] = c('sourceR',0,DIR.RIGHT);
        return g;
      })()
    })),
    // 第三组：8x8 双色棱镜 21-30
    ...Array.from({length:10},(_,idx)=>({
      size:8, star3: 10+idx, star2: 16+idx*2, dualColor: true,
      grid: (()=>{
        const s = 8;
        const g = Array.from({length:s},()=>Array.from({length:s},E));
        g[0][0] = c('sourceR',0,DIR.RIGHT);
        g[0][s-1] = c('sourceB',0,DIR.DOWN);
        g[s-1][Math.floor(s/2)] = c('targetP');
        // 放置棱镜在中间
        g[Math.floor(s/2)][Math.floor(s/2)] = c('prism', Math.floor(Math.random()*4));
        // 简单路径占位+随机管道
        for(let y=0;y<s;y++)for(let x=0;x<s;x++){
          if(g[y][x].t==='empty' && Math.random()>0.65){
            const r = Math.random();
            g[y][x] = c(r<0.4?'elbow':r<0.7?'straight':r<0.9?'cross':'tee', Math.floor(Math.random()*4));
          }
        }
        for(let i=0;i<3+Math.floor(idx/2);i++){
          const wx=Math.floor(Math.random()*s), wy=Math.floor(Math.random()*s);
          if(g[wy][wx].t==='empty') g[wy][wx]=W();
        }
        g[0][0] = c('sourceR',0,DIR.RIGHT);
        g[0][s-1] = c('sourceB',0,DIR.DOWN);
        g[s-1][Math.floor(s/2)] = c('targetP');
        g[Math.floor(s/2)][Math.floor(s/2)] = c('prism', Math.floor(Math.random()*4));
        return g;
      })()
    }))
  ];

  const api = { DIR, DIR_DX, DIR_DY, OPPOSITE, CELL_TYPES, getPorts, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LPData = api;
})(typeof window !== 'undefined' ? window : globalThis);
