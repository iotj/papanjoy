/* =========================================================
   20개의 관문 — 배경 이미지 로더(내장 PNG data URL) & cover 그리기 헬퍼
   ========================================================= */
'use strict';

const IMG = {};
const BG_FILES = ['bg_sakura.png', 'bg_palace.png', 'bg_cloud.png', 'bg_runway.png'];

function loadAssets() {
  for (const f of BG_FILES) {
    const im = new Image();
    im.onload = function () { im._ok = true; };
    im.src = (typeof BG_DATA !== 'undefined' && BG_DATA[f]) ? BG_DATA[f] : f;
    IMG[f] = im;
  }
  if (typeof preloadSprites === 'function') preloadSprites();
}
function bgImg(file) {
  const im = IMG[file];
  return (im && im.complete && im.naturalWidth) ? im : null;
}
function coverRect(img, W, H) {
  const iw = (img && img.naturalWidth) || 756, ih = (img && img.naturalHeight) || 1344;
  const s = Math.max(W / iw, H / ih);
  const dw = iw * s, dh = ih * s;
  return { x: (W - dw) / 2, y: (H - dh) / 2, w: dw, h: dh };
}
function drawCover(ctx, img, x, y, w, h) {
  const iw = img && img.naturalWidth, ih = img && img.naturalHeight;
  if (!iw || !ih) return;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  const sx = (iw - sw) / 2, sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}
