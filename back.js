(function () {
  'use strict';
  // Add a "back to portal" button to every game page.
  // Place this script at the end of <body>, after all other scripts.
  var btn = document.createElement('a');
  btn.href = '../../index.html';
  btn.textContent = '← 返回';
  btn.title = '返回游戏大厅';
  btn.setAttribute('aria-label', '返回游戏大厅');
  Object.assign(btn.style, {
    position: 'fixed', top: '8px', left: '8px', zIndex: '9999',
    padding: '4px 12px', borderRadius: '8px', fontSize: '14px',
    background: 'rgba(0,0,0,.55)', color: '#fff', textDecoration: 'none',
    border: '1px solid rgba(255,255,255,.3)', backdropFilter: 'blur(4px)',
    cursor: 'pointer', transition: 'opacity .2s', opacity: '0.7',
    fontFamily: 'system-ui, sans-serif', lineHeight: '1.4',
  });
  btn.addEventListener('mouseenter', function () { btn.style.opacity = '1'; });
  btn.addEventListener('mouseleave', function () { btn.style.opacity = '0.7'; });
  document.body.appendChild(btn);
})();
