/* 一笔画修路工：关卡数据与字符表（无 DOM 依赖，Node / 浏览器通用） */
(function (root) {
  'use strict';

  // 地图字符：
  // # 障碍（水坑/树/岩石，不可通行）   S 施工基地（起点）   E 通车大门（终点）
  // 1 破损泥地（需压 1 次）             2 水泥加固地（需压 2 次）
  // B 立交桥（横向、纵向各可压 1 次）   G 加油站（首次驶入补满油量）
  // U D L R 单行道（只可顺箭头方向驶入：U上 D下 L左 R右）
  const TILE = {
    WALL: '#', START: 'S', END: 'E', MUD: '1', CONCRETE: '2',
    BRIDGE: 'B', GAS: 'G',
    ONEWAY_UP: 'U', ONEWAY_DOWN: 'D', ONEWAY_LEFT: 'L', ONEWAY_RIGHT: 'R'
  };
  const ONEWAY_DIR = {
    U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0]
  };
  const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

  // 每关提示配额；fuel 为 0 表示油量无限。全部关卡均由内置 DFS 求解器验证可解。
  const LEVELS = [
    {
      id: 1, title: '开工第一铲', fuel: 0, hint: 2,
      rows: [
        'S111#',
        '###1#',
        '###1#',
        '###11',
        '####E'
      ]
    },
    {
      id: 2, title: '泥泞小院', fuel: 0, hint: 2,
      rows: [
        'S111',
        '1111',
        '1111',
        '#111'
      ]
    },
    {
      id: 3, title: '双层地基', fuel: 0, hint: 2,
      rows: [
        'S11#',
        '##1#',
        '#121',
        '#111'
      ]
    },
    {
      id: 4, title: '双段加固', fuel: 0, hint: 2,
      rows: [
        'S11##',
        '#121#',
        '#111#',
        '#121#',
        '#11##'
      ]
    },
    {
      id: 5, title: '单行道口', fuel: 0, hint: 2,
      rows: [
        'S1111',
        '11111',
        '11R11',
        '11111',
        '1111E'
      ]
    },
    {
      id: 6, title: '导流迷局', fuel: 0, hint: 2,
      rows: [
        'S1111',
        '11L11',
        'D1111',
        '11111',
        '1111E'
      ]
    },
    {
      id: 7, title: '立交初架', fuel: 0, hint: 2,
      rows: [
        'S11E',
        '#11#',
        '#1B1',
        '##11'
      ]
    },
    {
      id: 8, title: '双桥枢纽', fuel: 0, hint: 2,
      rows: [
        'S####',
        '11111',
        '#1B11',
        '##111',
        '#1B11',
        '#11##'
      ]
    },
    {
      id: 9, title: '油料紧缺', fuel: 17, hint: 2,
      rows: [
        'S111',
        'G111',
        '1111',
        '1111',
        '1111',
        'E111'
      ]
    },
    {
      id: 10, title: '竣工总攻', fuel: 14, hint: 2,
      rows: [
        'SR11',
        '#111',
        '#1B1',
        '##1#',
        '111#',
        '12G#',
        '#1E#'
      ]
    }
  ];

  const OSData = { TILE, ONEWAY_DIR, DIRS, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = OSData;
  else root.OSData = OSData;
})(typeof window !== 'undefined' ? window : globalThis);
