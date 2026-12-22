/* 激光接水管：场景与结算文案 */
(function (root) {
  'use strict';

  const SCENES = { PLAYING: 'playing', WIN: 'win', LEVEL_SELECT: 'select' };

  function getWinContent(stars, steps, isFinal) {
    const starText = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
    return {
      title: '光路连通成功！',
      body: `用时步数：${steps} 步\n评价：${starText}${isFinal ? '\n恭喜通关全部30关！' : ''}`,
      actionText: isFinal ? '重新开始' : '下一关'
    };
  }

  root.LPScene = { SCENES, getWinContent };
})(typeof window !== 'undefined' ? window : globalThis);
