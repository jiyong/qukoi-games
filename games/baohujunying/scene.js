/* 保护军营：场景与覆盖层状态 */
(function (root) {
  'use strict';

  const SCENES = {
    READY: 'ready',
    FIGHTING: 'fighting',
    WIN: 'win',
    LOSE: 'lose',
    PAUSE: 'pause'
  };

  function getOverlayContent(gameState, level, isFinal) {
    if (gameState === 'win') {
      return {
        title: '关卡防守成功！',
        body: isFinal ? '恭喜通关全部8关！你已成功守护军营。' : '新单位已解锁，准备进入下一关。',
        actionText: isFinal ? '重新开始' : '下一关'
      };
    }
    if (gameState === 'lose') {
      return {
        title: '军营被突破，任务失败',
        body: '敌人冲破了最后防线，调整布置后重试本关。',
        actionText: '重试本关'
      };
    }
    return null;
  }

  root.BHJYScene = { SCENES, getOverlayContent };
})(typeof window !== 'undefined' ? window : globalThis);
