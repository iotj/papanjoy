/* ============================================================================
   creatures.js — 공룡 12종 절차적 드로잉 + 화면 효과(독액·발톱자국·방패·링·플로터)
   - 좌표 규약: drawDino 안쪽은 "미터 단위, y가 위로" 가는 로컬 좌표계.
   - 각 종은 골격 파라미터(VIS)로 실루엣·특징(갑옷·프릴·뿔·골판·볏·돛 등)을 그림.
   ========================================================================== */
(function () {
  'use strict';
  const JAR = (window.JAR = window.JAR || {});
  const E = () => JAR.engine;
  const TAU = Math.PI * 2;

  /* ---------------------------- 종별 시각 파라미터 ---------------------------- */
  const VIS = {
    // ===== 초식 =====
    ankylo: {
      h: 1.25, bodyY: 0.68, bodyRx: 0.86, bodyRy: 0.56, quad: true, legH: 0.6, legW: 0.24,
      tailLen: 1.35, tailKind: 'club', backKind: 'armor', neckLen: 0.3, headLen: 0.46, headR: 0.28,
      color: '#7c6a4a', dark: '#4c3f2e', belly: '#cdb98c', accent: '#a08a5e', eye: '#ffd76a', step: 4.4
    },
    trike: {
      h: 2.0, bodyY: 1.08, bodyRx: 0.98, bodyRy: 0.78, quad: true, legH: 0.95, legW: 0.32,
      tailLen: 1.05, tailKind: 'taper', backKind: null, neckLen: 0.28, headLen: 0.7, headR: 0.45,
      frill: 'trike', horns: 'trike', beak: true, color: '#8c6040', dark: '#573a26', belly: '#d9bd92', accent: '#c9a15c', eye: '#ffe08a', step: 3.8
    },
    sinocera: {
      h: 1.9, bodyY: 1.02, bodyRx: 0.92, bodyRy: 0.72, quad: true, legH: 0.9, legW: 0.3,
      tailLen: 1.0, tailKind: 'taper', backKind: null, neckLen: 0.26, headLen: 0.62, headR: 0.4,
      frill: 'sino', horns: 'sino', beak: true, color: '#9a6a52', dark: '#5e3c2e', belly: '#e3c6a4', accent: '#e0b070', eye: '#ffe08a', step: 3.8
    },
    stego: {
      h: 2.1, bodyY: 1.12, bodyRx: 0.95, bodyRy: 0.74, quad: true, legH: 0.88, legW: 0.28, arch: true,
      tailLen: 1.5, tailKind: 'spikes', backKind: 'plates', neckLen: 0.42, headLen: 0.4, headR: 0.2, headLow: true,
      color: '#5f7c4a', dark: '#39502c', belly: '#c8cf9a', accent: '#d7a24a', eye: '#ffe08a', step: 3.4
    },
    para: {
      h: 1.95, bodyY: 1.05, bodyRx: 0.86, bodyRy: 0.72, quad: true, legH: 0.92, legW: 0.28,
      tailLen: 1.25, tailKind: 'taper', backKind: null, neckLen: 0.62, headLen: 0.6, headR: 0.27,
      crest: 'para', beak: true, color: '#4f8b86', dark: '#2c5654', belly: '#cfe3cf', accent: '#8fd6c8', eye: '#ffe08a', step: 3.9
    },
    brachio: {
      h: 5.4, bodyY: 3.4, bodyRx: 1.95, bodyRy: 1.45, quad: true, legH: 2.7, legW: 0.64, huge: true,
      tailLen: 2.6, tailKind: 'taper', backKind: null, neckLen: 3.1, longNeck: true, headLen: 0.86, headR: 0.34, headLow: false,
      color: '#6d7a5a', dark: '#3f4a34', belly: '#c2c79a', accent: '#93a07a', eye: '#ffe08a', step: 2.4
    },
    // ===== 육식 =====
    rex: {
      h: 3.15, bodyY: 1.72, bodyRx: 0.95, bodyRy: 0.82, biped: true, legH: 1.5, legW: 0.42,
      tailLen: 1.9, tailKind: 'taper', tinyArms: true, bigHead: true, teeth: true, stripes: true,
      neckLen: 0.35, headLen: 1.05, headR: 0.56, color: '#6f4a36', dark: '#40291f', belly: '#c9a682', accent: '#8e5f45', eye: '#ffd23e', step: 3.2, danger: 3
    },
    carno: {
      h: 2.6, bodyY: 1.45, bodyRx: 0.8, bodyRy: 0.68, biped: true, legH: 1.25, legW: 0.34,
      tailLen: 1.65, tailKind: 'taper', tinyArms: true, teeth: true, horns: 'carno',
      neckLen: 0.28, headLen: 0.86, headR: 0.44, color: '#a2453a', dark: '#5e221c', belly: '#dba48c', accent: '#c8604c', eye: '#ffe23e', step: 3.6, danger: 2
    },
    raptor: {
      h: 1.4, bodyY: 0.86, bodyRx: 0.5, bodyRy: 0.4, biped: true, legH: 0.72, legW: 0.17, slim: true,
      tailLen: 1.15, tailKind: 'taper', teeth: true, feathers: 'raptor', claw: true,
      neckLen: 0.34, headLen: 0.42, headR: 0.2, color: '#8c5c30', dark: '#4d3018', belly: '#d9b580', accent: '#d29a4c', eye: '#ffcf3a', step: 5.6, danger: 2
    },
    dilo: {
      h: 1.65, bodyY: 1.0, bodyRx: 0.5, bodyRy: 0.42, biped: true, legH: 0.85, legW: 0.18, slim: true,
      tailLen: 1.3, tailKind: 'taper', teeth: true, frill: 'dilo',
      neckLen: 0.4, headLen: 0.5, headR: 0.21, color: '#3f7a54', dark: '#1e4530', belly: '#e0d27a', accent: '#8fd05a', eye: '#ffd84a', step: 4.6, danger: 1
    },
    baryonyx: {
      h: 2.15, bodyY: 1.22, bodyRx: 0.62, bodyRy: 0.5, biped: true, legH: 1.05, legW: 0.26,
      tailLen: 1.7, tailKind: 'taper', crocSnout: true, claw: true, teeth: true, backKind: 'ridge',
      neckLen: 0.3, headLen: 0.9, headR: 0.26, color: '#496b6a', dark: '#253c3e', belly: '#cfd6b4', accent: '#6f9a8f', eye: '#ffe23e', step: 4.2, danger: 2
    },
    spino: {
      h: 3.5, bodyY: 1.95, bodyRx: 1.05, bodyRy: 0.85, biped: true, legH: 1.7, legW: 0.46,
      tailLen: 2.3, tailKind: 'taper', crocSnout: true, sail: true, teeth: true, tinyArms: true,
      neckLen: 0.42, headLen: 1.25, headR: 0.42, color: '#7a4e5a', dark: '#42262f', belly: '#d9b49a', accent: '#d0674a', eye: '#ff5a3a', step: 2.9, danger: 4, boss: true
    }
  };

  /* ---------------------------- 유틸 ---------------------------- */
  function P(x, y) { return [x, y]; }
  function caps(ctx, x0, y0, x1, y1, w, col) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.001, rx), Math.max(0.001, ry), rot || 0, 0, TAU); }
  function tri(ctx, ax, ay, bx, by, cx, cy) { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.closePath(); }
  // 꼬리: 밑동이 넓고 끝으로 갈수록 가늘어지는 곡선 폴리곤
  function taperTail(ctx, x0, y0, len, w0, tipY, bulgeUp, bulgeDown, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + w0 * 0.5);
    ctx.quadraticCurveTo(x0 - len * 0.5, y0 + bulgeUp, x0 - len, tipY);
    ctx.quadraticCurveTo(x0 - len * 0.5, y0 + bulgeDown, x0, y0 - w0 * 0.5);
    ctx.closePath(); ctx.fill();
  }

  // 몸통 입체 명암 (위·왼쪽에서 빛이 드는 그라디언트)
  function bodyGrad(ctx, rgb, rx, ry, cx, cy) {
    const Ee = E();
    const g = ctx.createRadialGradient(cx - rx * 0.35, cy + ry * 0.45, rx * 0.12, cx, cy, Math.max(rx, ry) * 1.4);
    g.addColorStop(0, Ee.css(Ee.mix(rgb, [255, 246, 214], 0.34)));
    g.addColorStop(0.45, Ee.css(rgb));
    g.addColorStop(1, Ee.css(Ee.mix(rgb, [10, 12, 22], 0.5)));
    return g;
  }
  function rimColor(rgb, a) { const Ee = E(); return Ee.css(Ee.mix(rgb, [255, 252, 230], 0.6), a == null ? 0.4 : a); }

  /* ---------------------------- 공룡 드로잉 ---------------------------- */
  function drawDino(ctx, d, sx, gy, s, ti, G, wild) {
    const Ee = E();
    const V = VIS[d.species] || VIS.ankylo;
    const t = G.t;
    const sleeping = d.state === 'sleep';
    const sleepingK = sleeping ? 1 : 0;
    const front = d.face === 'front';
    const sgn = front ? 1 : (d.dir || 1);
    const mob = d.moveAmt || 0;
    const ph = d.phase || 0;
    const breathe = Math.sin(t * 2.1 + ph) * 0.025;
    const glowVar = !!d.glow; // 야광 파라사우롤루스
    const danger = V.danger || 0;
    const el = d.telegraph;

    // ---- 접지 그림자 (화면 좌표) ----
    const shW = (V.huge ? V.bodyRx * 1.5 : (V.biped ? V.bodyRx * 1.25 : V.bodyRx * 1.2)) * s;
    ctx.fillStyle = 'rgba(0,0,0,' + (0.34 - sleepingK * 0.06) + ')';
    ell(ctx, sx, gy, Math.max(4, shW), Math.max(2, shW * 0.26)); ctx.fill();

    // ---- 풀숲 매복(랜턴 없으면 눈만 반짝) ----
    if (d.state === 'ambush' && !d.revealed && !G.lantern) {
      const rust = Math.sin(t * 9 + ph) * 0.04;
      ctx.fillStyle = Ee.tint('#123c28', ti, 0.96);
      const bw = s * 0.95, bh = s * 0.55;
      ell(ctx, sx + rust * s, gy - bh * 0.4, bw, bh, 0); ctx.fill();
      ell(ctx, sx - bw * 0.6 + rust * s, gy - bh * 0.25, bw * 0.65, bh * 0.75, 0); ctx.fill();
      ell(ctx, sx + bw * 0.6 + rust * s, gy - bh * 0.25, bw * 0.65, bh * 0.75, 0); ctx.fill();
      ctx.fillStyle = Ee.tint('#2a6a44', ti, 0.9);
      ell(ctx, sx + rust * s, gy - bh * 0.62, bw * 0.6, bh * 0.55, 0); ctx.fill();
      // 풀숲 사이 빛나는 눈 두 개
      const blink = (Math.sin(t * 2.3 + ph) > -0.92) ? 1 : 0.15;
      ctx.fillStyle = 'rgba(255,214,80,' + (0.85 * blink).toFixed(3) + ')';
      const ey = gy - bh * 0.55, ex = s * 0.12;
      ell(ctx, sx - ex, ey, Math.max(1.6, s * 0.045), Math.max(1.2, s * 0.028) * blink, 0); ctx.fill();
      ell(ctx, sx + ex, ey, Math.max(1.6, s * 0.045), Math.max(1.2, s * 0.028) * blink, 0); ctx.fill();
      return;
    }

    ctx.save();
    ctx.translate(sx, gy);
    ctx.scale(s * sgn, -s); // 이제 단위 = m, y 위쪽
    if (front && sgn < 0) ctx.scale(-1, 1);

    const cBody = Ee.tint(V.color, ti), cDark = Ee.tint(V.dark, ti), cBelly = Ee.tint(V.belly, ti), cAcc = Ee.tint(V.accent, ti);
    const legSwing = Math.sin(ph) * mob;
    const legSwing2 = Math.sin(ph + Math.PI) * mob;
    const yOff = sleeping ? -V.bodyY * 0.36 : 0;
    const lunge = d.state === 'strike' ? 0.22 * (d.strikeK || 1) : 0;
    const shakeK = d.state === 'angry' && !front ? Math.sin(t * 46) * 0.05 : 0;
    ctx.translate(lunge + shakeK, yOff);

    /* ======== 꼬리 (몸통 뒤) ======== */
    if (!front && !V.huge && !V.biped) {
      drawTailSide(ctx, V, V.bodyY + breathe, ph, cBody, cDark, cAcc, d, sleepingK);
    }

    if (V.biped) {
      if (front) drawBipedFront(ctx, V, d, ti, t, ph, mob, breathe, cBody, cDark, cBelly, cAcc, danger);
      else drawBipedBody(ctx, V, d, ti, t, ph, mob, legSwing, legSwing2, breathe, cBody, cDark, cBelly, cAcc, sleepingK, glowVar, danger);
    } else drawQuadBody(ctx, V, d, ti, t, ph, mob, legSwing, legSwing2, breathe, cBody, cDark, cBelly, cAcc, sleepingK, glowVar, front, danger);

    /* ======== 상태 표시: 잠듦 Zzz는 라벨로, 독/피격 플래시 ======== */
    if (d.hitT > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.55, d.hitT * 2).toFixed(3) + ')';
      ctx.globalCompositeOperation = 'source-over';
      ell(ctx, 0, V.bodyY * 0.9, V.bodyRx * 1.15, V.bodyRy * 1.25); ctx.fill();
    }
    ctx.restore();

    /* ======== 머리 위 게이지 (화면 공간) ======== */
    const topY = gy - (V.h + (V.boss ? 0.5 : 0)) * s;
    const barW = Math.max(34, Math.min(90, s * 0.9));
    // 수면 게이지
    if (d.tranq > 1 && !sleeping && wild) {
      const bx = sx - barW / 2, by = topY - 8;
      ctx.fillStyle = 'rgba(4,12,10,0.7)'; Ee.roundRectPath(ctx, bx, by, barW, 5, 2.5); ctx.fill();
      ctx.fillStyle = '#7fe8ff'; Ee.roundRectPath(ctx, bx, by, barW * Math.min(1, d.tranq / 100), 5, 2.5); ctx.fill();
    }
    // 친밀도 게이지 (초식, 만져본 경우)
    if (wild && d.affinity > 0 && d.diet !== 'carn') {
      const bx = sx - barW / 2, by = topY - 15;
      ctx.fillStyle = 'rgba(4,12,10,0.7)'; Ee.roundRectPath(ctx, bx, by, barW, 5, 2.5); ctx.fill();
      ctx.fillStyle = '#ff8fb0'; Ee.roundRectPath(ctx, bx, by, barW * Math.min(1, d.affinity / 100), 5, 2.5); ctx.fill();
    }
    // 텔레그래프 경고 아이콘
    if (el && el.p < 1) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 18);
      ctx.font = '800 ' + Math.round(Math.max(15, s * 0.28)) + 'px Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,70,50,' + (0.65 + 0.35 * pulse).toFixed(3) + ')';
      ctx.fillText('!', sx, topY - 26);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
    // 야광 변종 발광 (밤)
    if (glowVar && ti.night > 0.2) {
      const gr = ctx.createRadialGradient(sx, gy - V.h * 0.95 * s, 0, sx, gy - V.h * 0.95 * s, s * 1.4);
      gr.addColorStop(0, 'rgba(140,255,220,' + (0.35 * ti.night).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(120,255,210,0)');
      ctx.fillStyle = gr; ctx.fillRect(sx - s * 1.5, gy - V.h * s * 1.9, s * 3, s * 2.4);
    }
    // 목깃(딜로) 열림 전조: 초록빛
    if (el && el.type === 'dilo_spit' && el.p < 1) {
      const gr = ctx.createRadialGradient(sx, gy - V.h * 0.85 * s, 0, sx, gy - V.h * 0.85 * s, s * 1.1);
      gr.addColorStop(0, 'rgba(150,255,80,' + (0.5 * el.p).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(120,255,60,0)');
      ctx.fillStyle = gr; ctx.fillRect(sx - s * 1.2, gy - V.h * s * 1.6, s * 2.4, s * 2);
    }
    // 티라노 포효 충격파 링 (월드 공간이지만 화면에 원으로)
    if (el && el.type === 'rex_roar') {
      for (let i = 0; i < 3; i++) {
        const k = Ee.fract(el.p * 1.4 + i / 3);
        const rr = (0.5 + k * 2.4) * s;
        ctx.strokeStyle = 'rgba(255,70,50,' + ((1 - k) * 0.75).toFixed(3) + ')';
        ctx.lineWidth = Math.max(2, s * 0.06 * (1 - k));
        ctx.beginPath(); ctx.arc(sx, gy - V.h * 0.55 * s, rr, 0, TAU); ctx.stroke();
      }
    }
    // 포효·돌진·반격 전조: 입가 붉은 기운이 번쩍
    if (el && (el.type === 'rex_roar' || el.type === 'spino_sweep' || el.type === 'carno_ram' || el.type === 'herb_counter' || el.type === 'bite') && el.p < 1) {
      const kk = Math.sin(Ee.clamp(el.p, 0, 1) * Math.PI);
      const gx = sx, gy2 = gy - V.h * 0.8 * s;
      const gr = Math.max(12, s * 0.7) * (0.6 + 0.6 * kk);
      const gg = ctx.createRadialGradient(gx, gy2, 0, gx, gy2, gr * 2.1);
      gg.addColorStop(0, 'rgba(255,130,70,' + (0.3 * kk).toFixed(3) + ')');
      gg.addColorStop(0.5, 'rgba(255,70,40,' + (0.12 * kk).toFixed(3) + ')');
      gg.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = gg; ctx.fillRect(gx - gr * 2.1, gy2 - gr * 2.1, gr * 4.2, gr * 4.2);
    }
    // 스피노 보스 오라
    if (V.boss && wild) {
      const gr = ctx.createRadialGradient(sx, gy - V.h * 0.5 * s, 0, sx, gy - V.h * 0.5 * s, s * 2.2);
      gr.addColorStop(0, 'rgba(255,80,60,' + (0.1 + 0.06 * Math.sin(t * 3)).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = gr; ctx.fillRect(sx - s * 2.4, gy - V.h * s * 1.5, s * 4.8, s * 3);
    }
  }

  function drawTailSide(ctx, V, by, ph, cBody, cDark, cAcc, d, sleepingK) {
    const bx = -V.bodyRx * 0.8, ty = by + (sleepingK ? 0.02 : 0.08);
    const sway = Math.sin(ph * 0.8) * 0.12 * (d.moveAmt || 0) + Math.sin(ph * 0.3) * 0.05;
    const tipX = bx - V.tailLen, tipY = ty + (sleepingK ? -0.04 : 0.1) + sway;
    taperTail(ctx, bx + 0.05, ty, V.tailLen, V.bodyRy * 1.15, tipY, 0.1, -0.14, cBody);
    // 꼬리 위 묵은 빛(윗면)
    ctx.strokeStyle = cAcc; ctx.globalAlpha = 0.35; ctx.lineWidth = V.bodyRy * 0.12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx - V.tailLen * 0.15, ty + V.bodyRy * 0.38); ctx.quadraticCurveTo(bx - V.tailLen * 0.5, ty + 0.06, tipX + 0.1, tipY + 0.02); ctx.stroke();
    ctx.globalAlpha = 1;
    if (V.tailKind === 'club') {
      ctx.fillStyle = cDark;
      ell(ctx, tipX, tipY, 0.36, 0.3); ctx.fill();
      ctx.fillStyle = cAcc;
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26;
        ell(ctx, tipX + Math.cos(a) * 0.3, tipY + Math.sin(a) * 0.25, 0.07, 0.07); ctx.fill();
      }
    } else if (V.tailKind === 'spikes') {
      ctx.fillStyle = cAcc;
      for (let i = 0; i < 4; i++) {
        const a = i * 0.75 + 0.35;
        const sx0 = tipX + 0.25 + i * 0.14, sy0 = tipY + 0.08;
        tri(ctx, sx0 - 0.04, sy0, sx0 + 0.02 + Math.cos(a) * 0.26, sy0 + Math.sin(a) * 0.26, sx0 + 0.06, sy0 - 0.02); ctx.fill();
      }
    }
  }

  /* ======== 사족 보행 (초식) ======== */
  function drawQuadBody(ctx, V, d, ti, t, ph, mob, sw1, sw2, breathe, cBody, cDark, cBelly, cAcc, sleepingK, glowVar, front, danger) {
    const Ee = E();
    const by = V.bodyY + breathe + sleepingK * 0.05;
    const en = d.telegraph;
    const open = en ? Math.sin(Math.min(1, en.p) * Math.PI) : (d.state === 'strike' ? 1 : 0);
    const angry = d.state === 'angry';

    /* --- 다리 (사족) --- */
    const legTop = by - V.bodyRy * 0.42;
    const legLift = sleepingK * 0.4;
    const legs = [
      { x: -V.bodyRx * 0.58, sw: -sw1, far: true },
      { x: V.bodyRx * 0.52, sw: -sw2, far: true },
      { x: -V.bodyRx * 0.66, sw: sw1, far: false },
      { x: V.bodyRx * 0.6, sw: sw2, far: false }
    ];
    for (const L of legs) {
      const col = L.far ? cDark : cBody;
      const amp = V.huge ? 0.2 : 0.3;
      const footX = front ? L.x * 1.12 : L.x + L.sw * amp;
      const footY = 0 + (sleepingK ? 0 : Math.max(0, Math.sin((ph + (L.sw > 0 ? 0 : Math.PI)) * 1.0)) * 0.07 * mob);
      ctx.strokeStyle = col; ctx.lineWidth = V.legW * (L.far ? 0.9 : 1); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(L.x, legTop + legLift);
      ctx.quadraticCurveTo(L.x + (footX - L.x) * 0.3, legTop * 0.5, footX, Math.max(footY, V.legW * 0.5)); ctx.stroke();
      // 발톱/발굽
      ctx.fillStyle = cDark;
      ell(ctx, footX + (front ? 0 : 0.08), Math.max(footY, V.legW * 0.45) - 0.02, V.legW * 0.62, V.legW * 0.34); ctx.fill();
    }

    /* --- 몸통 (입체 명암) --- */
    const rgbQ = Ee.tintRgb(V.color, ti);
    ctx.fillStyle = V.arch ? cBody : bodyGrad(ctx, rgbQ, V.bodyRx, V.bodyRy, 0, by);
    if (V.arch) { // 스테고: 등이 높게 아치
      ctx.beginPath();
      ctx.moveTo(-V.bodyRx * 1.0, by - 0.1);
      ctx.quadraticCurveTo(-V.bodyRx * 0.6, by + V.bodyRy * 1.25, 0, by + V.bodyRy * 0.95);
      ctx.quadraticCurveTo(V.bodyRx * 0.6, by + V.bodyRy * 0.8, V.bodyRx * 1.0, by + 0.12);
      ctx.quadraticCurveTo(V.bodyRx * 0.7, by - V.bodyRy * 0.85, 0, by - V.bodyRy * 0.82);
      ctx.quadraticCurveTo(-V.bodyRx * 0.7, by - V.bodyRy * 0.85, -V.bodyRx * 1.0, by - 0.1);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rimColor(rgbQ, 0.32); ctx.lineWidth = 0.035; ctx.stroke();
    } else {
      ell(ctx, 0, by, V.bodyRx, V.bodyRy * (1 + breathe * 0.1), 0); ctx.fill();
      // 윗면 림 라이트
      ctx.strokeStyle = rimColor(rgbQ, 0.34); ctx.lineWidth = 0.04;
      ctx.beginPath(); ctx.ellipse(0, by, V.bodyRx * 0.97, V.bodyRy * 0.97, 0, Math.PI * 0.72, Math.PI * 1.62); ctx.stroke();
    }
    // 배 밝은 부분 (부드러운 그라디언트)
    const bg2 = ctx.createLinearGradient(0, by - V.bodyRy * 0.9, 0, by - V.bodyRy * 0.1);
    bg2.addColorStop(0, cBelly); bg2.addColorStop(1, Ee.css(Ee.mix(Ee.tintRgb(V.belly, ti), [6, 10, 16], 0.35), 0.85));
    ctx.fillStyle = bg2;
    ell(ctx, V.bodyRx * 0.05, by - V.bodyRy * 0.5, V.bodyRx * 0.78, V.bodyRy * 0.42); ctx.fill();

    /* --- 등 장식 --- */
    if (V.backKind === 'armor') { // 안킬로: 비대칭 갑옷 판 + 혹
      ctx.fillStyle = cDark;
      ctx.beginPath();
      ctx.ellipse(-0.05, by + V.bodyRy * 0.28, V.bodyRx * 1.08, V.bodyRy * 0.74, 0, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = cAcc;
      const bumps = [[-0.7, 0.72], [-0.38, 0.96], [-0.02, 1.08], [0.34, 0.98], [0.66, 0.74], [-0.52, 0.5], [0.18, 0.62], [0.52, 0.46], [-0.2, 0.66]];
      for (let i = 0; i < bumps.length; i++) {
        const bx = bumps[i][0] * V.bodyRx, byy = by + bumps[i][1] * V.bodyRy * 0.82;
        ell(ctx, bx, byy, 0.15 - (i % 3) * 0.02, 0.11 - (i % 2) * 0.015, i * 0.4); ctx.fill();
        // 비대칭 혹(한쪽만 큰 뿔 혹)
        if (i === 2 || i === 4) { tri(ctx, bx - 0.12, byy + 0.06, bx + 0.02, byy + 0.22, bx + 0.13, byy + 0.05); ctx.fill(); }
      }
      // 옆구리 가시 줄
      ctx.fillStyle = cDark;
      for (let i = 0; i < 4; i++) tri(ctx, -0.72 + i * 0.44, by - V.bodyRy * 0.18, -0.68 + i * 0.44, by - V.bodyRy * 0.18 + 0.16, -0.58 + i * 0.44, by - V.bodyRy * 0.28), ctx.fill();
    } else if (V.backKind === 'plates') { // 스테고: 두 줄 골판
      const plateXs = [-0.78, -0.42, -0.04, 0.34, 0.68];
      const plateH = [0.42, 0.58, 0.66, 0.58, 0.4];
      for (let row = 0; row < 2; row++) {
        ctx.fillStyle = row === 0 ? cAcc : Ee.tint('#b8843a', ti);
        for (let i = 0; i < plateXs.length; i++) {
          if (row === 1 && i % 2 === 1) continue;
          const px = plateXs[i] * V.bodyRx + (row ? 0.12 : 0);
          const py = by + V.bodyRy * (0.5 + 0.35 * (1 - Math.abs(px) / V.bodyRx)) + (row ? 0.04 : 0);
          const h = plateH[i] * (row ? 0.8 : 1) * (1 + 0.04 * Math.sin(t * 2 + i));
          ctx.beginPath();
          ctx.moveTo(px - 0.2, py);
          ctx.quadraticCurveTo(px - 0.1, py + h * 0.7, px, py + h);
          ctx.quadraticCurveTo(px + 0.12, py + h * 0.7, px + 0.22, py);
          ctx.closePath(); ctx.fill();
        }
      }
    } else if (V.backKind === 'ridge') { // 바리오닉스 등 융기
      ctx.fillStyle = cDark;
      for (let i = 0; i < 5; i++) {
        const px = -V.bodyRx * 0.8 + i * V.bodyRx * 0.4;
        const py = by + V.bodyRy * 0.86 * Math.sqrt(Math.max(0, 1 - (px / (V.bodyRx * 1.05)) ** 2));
        tri(ctx, px - 0.08, py - 0.04, px, py + 0.14, px + 0.08, py - 0.04); ctx.fill();
      }
    }

    /* --- 정면 보기 (분노 반격 등): 머리를 몸 정면 중앙에 --- */
    if (front) {
      const hy = by + V.bodyRy * 0.55 + (V.headLow ? 0.05 : 0.32) + (angry ? Math.sin(t * 40) * 0.04 : 0);
      if (V.frill === 'trike' || V.frill === 'sino') {
        ctx.fillStyle = Ee.tint(V.frill === 'trike' ? '#c46a3e' : '#c97a56', ti);
        ell(ctx, 0, hy + 0.05, V.headLen * 0.82, V.headR * 1.35, 0); ctx.fill();
        if (V.frill === 'sino') { ctx.fillStyle = Ee.tint('#3a1e16', ti, 0.9); ell(ctx, -V.headLen * 0.34, hy + V.headR * 0.78, V.headLen * 0.1, V.headR * 0.24, 0.2); ctx.fill(); ell(ctx, V.headLen * 0.34, hy + V.headR * 0.78, V.headLen * 0.1, V.headR * 0.24, -0.2); ctx.fill(); }
      }
      ctx.strokeStyle = cBody; ctx.lineWidth = V.headR * 1.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, by + V.bodyRy * 0.3); ctx.lineTo(0, hy); ctx.stroke();
      ctx.fillStyle = cBody; ell(ctx, 0, hy, V.headLen * 0.4, V.headR * 1.02, 0); ctx.fill();
      ctx.fillStyle = cBelly; ell(ctx, 0, hy - V.headR * 0.34, V.headLen * 0.3, V.headR * 0.5, 0); ctx.fill();
      // 입 벌림
      if (open > 0.05) { ctx.fillStyle = '#5a1c1c'; ell(ctx, 0, hy - V.headR * 0.55, V.headLen * 0.16, V.headR * 0.3 * open, 0); ctx.fill(); }
      if (V.beak) { ctx.fillStyle = cDark; ell(ctx, 0, hy - V.headR * 0.5, V.headLen * 0.14, V.headR * 0.28, 0); ctx.fill(); }
      drawEye(ctx, -V.headR * 0.62, hy + V.headR * 0.28, V.headR * 0.17, V, d, ti, false, t);
      drawEye(ctx, V.headR * 0.62, hy + V.headR * 0.28, V.headR * 0.17, V, d, ti, false, t);
      if (V.horns === 'trike') {
        ctx.fillStyle = Ee.tint('#f2e6c8', ti);
        tri(ctx, -V.headR * 0.55, hy + V.headR * 0.7, -V.headR * 0.85, hy + V.headR * 1.9, -V.headR * 0.22, hy + V.headR * 0.8); ctx.fill();
        tri(ctx, V.headR * 0.55, hy + V.headR * 0.7, V.headR * 0.85, hy + V.headR * 1.9, V.headR * 0.22, hy + V.headR * 0.8); ctx.fill();
        tri(ctx, -V.headR * 0.16, hy + V.headR * 0.05, 0, hy + V.headR * 1.05, V.headR * 0.16, hy + V.headR * 0.05); ctx.fill();
      } else if (V.horns === 'sino') {
        ctx.fillStyle = Ee.tint('#f6ecd2', ti);
        tri(ctx, -V.headR * 0.28, hy + V.headR * 0.1, 0, hy + V.headR * 1.55, V.headR * 0.28, hy + V.headR * 0.1); ctx.fill();
      } else if (V.crest === 'para') {
        ctx.fillStyle = cAcc; ell(ctx, 0, hy + V.headR * 1.25, V.headLen * 0.3, V.headR * 1.0, 0); ctx.fill();
      }
      return;
    }

    /* --- 목 + 머리 --- */
    const hx = V.bodyRx * 0.92 + V.neckLen * 0.8 + V.headLen * 0.28;
    const hy = by + (V.headLow ? -0.18 : 0.22) + (angry ? Math.sin(t * 40) * 0.04 : 0);
    if (V.longNeck && !front) {
      // 브라키오: 긴 목
      const neckBase = [V.bodyRx * 0.8, by + V.bodyRy * 0.4];
      const top = [V.bodyRx * 1.05 + 0.95 + Math.sin(t * 0.6) * 0.1, by + V.bodyRy + V.neckLen];
      ctx.strokeStyle = cBody; ctx.lineWidth = 0.68; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(neckBase[0], neckBase[1]);
      ctx.quadraticCurveTo(neckBase[0] + 0.4, (neckBase[1] + top[1]) * 0.52, top[0], top[1]); ctx.stroke();
      ctx.strokeStyle = cBelly; ctx.lineWidth = 0.34;
      ctx.beginPath(); ctx.moveTo(neckBase[0] + 0.14, neckBase[1] - 0.1);
      ctx.quadraticCurveTo(neckBase[0] + 0.55, (neckBase[1] + top[1]) * 0.54, top[0] + 0.06, top[1] - 0.08); ctx.stroke();
      // 작은 머리
      ctx.fillStyle = cBody; ell(ctx, top[0] + 0.32, top[1] + 0.02, 0.4, 0.24, -0.15); ctx.fill();
      ctx.fillStyle = cBelly; ell(ctx, top[0] + 0.5, top[1] - 0.04, 0.2, 0.13, -0.1); ctx.fill();
      drawEye(ctx, top[0] + 0.24, top[1] + 0.08, 0.055, V, d, ti, false, t);
      // 콧구멍
      ctx.fillStyle = cDark; ell(ctx, top[0] + 0.64, top[1] + 0.02, 0.035, 0.025); ctx.fill();
      return;
    }

    if (!front) {
      // 목
      ctx.strokeStyle = cBody; ctx.lineWidth = V.headR * 1.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(V.bodyRx * 0.78, by + V.bodyRy * 0.25);
      ctx.quadraticCurveTo(V.bodyRx * 0.95, (by + hy) * 0.5, hx - V.headLen * 0.3, hy); ctx.stroke();
      // 뒤쪽(어두운) 목
      ctx.strokeStyle = cDark; ctx.lineWidth = V.headR * 0.55;
      ctx.beginPath(); ctx.moveTo(V.bodyRx * 0.86, by + V.bodyRy * 0.4); ctx.quadraticCurveTo(V.bodyRx * 1.02, (by + hy) * 0.5, hx - V.headLen * 0.24, hy + V.headR * 0.15); ctx.stroke();

      // 머리
      ctx.fillStyle = cBody;
      ell(ctx, hx, hy, V.headLen * 0.5, V.headR, 0.06); ctx.fill();
      // 주둥이
      const snoutX = hx + V.headLen * (V.beak ? 0.42 : 0.36), snoutY = hy - V.headR * 0.18;
      ell(ctx, snoutX, snoutY, V.headLen * 0.3, V.headR * (V.beak ? 0.56 : 0.66), 0.1); ctx.fill();
      ctx.fillStyle = cBelly;
      ell(ctx, snoutX + V.headLen * 0.08, snoutY - V.headR * 0.22, V.headLen * 0.24, V.headR * 0.3, 0.08); ctx.fill();
      // 부리 (초식)
      if (V.beak) { ctx.fillStyle = cDark; ell(ctx, snoutX + V.headLen * 0.26, snoutY - V.headR * 0.2, V.headLen * 0.14, V.headR * 0.24, 0.2); ctx.fill(); }
      // 입 벌림(반격 전조)
      if (open > 0.05) { ctx.fillStyle = '#5a1c1c'; ctx.beginPath(); ctx.moveTo(snoutX, snoutY - V.headR * 0.15); ctx.lineTo(snoutX + V.headLen * 0.42, snoutY - V.headR * 0.05); ctx.lineTo(snoutX + V.headLen * 0.2, snoutY - V.headR * 0.55 * open); ctx.closePath(); ctx.fill(); }
      // 눈
      drawEye(ctx, hx + V.headLen * 0.14, hy + V.headR * 0.3, V.headR * 0.22, V, d, ti, false, t);
      // 콧구멍
      ctx.fillStyle = cDark; ell(ctx, snoutX + V.headLen * 0.22, snoutY + V.headR * 0.08, 0.035, 0.025); ctx.fill();
      // 뿔/프릴
      drawHeadGear(ctx, V, hx, hy, cAcc, cDark, cBody, open, glowVar, ti, t, false);
    }
  }

  /* ======== 두 발 보행 (육식/스피노/바리오닉스) ======== */
  function drawBipedBody(ctx, V, d, ti, t, ph, mob, sw1, sw2, breathe, cBody, cDark, cBelly, cAcc, sleepingK, glowVar, danger) {
    const Ee = E();
    const by = V.bodyY + breathe + sleepingK * -0.1;
    const en = d.telegraph;
    const p = en ? Math.min(1, en.p) : 0;
    const open = en ? Math.sin(p * Math.PI * 0.9) : (d.state === 'strike' ? 1 : 0);
    const roar = en && en.type === 'rex_roar';
    const ram = en && en.type === 'carno_ram';
    const spit = en && en.type === 'dilo_spit';

    /* --- 다리 (두 발) --- */
    const legTop = by - V.bodyRy * 0.25;
    for (let i = 0; i < 2; i++) {
      const far = i === 0;
      const sw = far ? sw2 : sw1;
      const col = far ? cDark : cBody;
      const amp = V.huge ? 0.32 : 0.42;
      const hipX = (far ? 0.1 : -0.08);
      const footX = hipX + sw * amp + (ram ? (far ? 0.25 : -0.1) : 0);
      const footY = Math.max(0, Math.sin(ph + (far ? Math.PI : 0)) * 0.12 * mob) + (sleepingK ? 0.05 : 0);
      // 허벅지
      ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = V.legW * (far ? 0.86 : 1) * 1.35;
      ctx.beginPath(); ctx.moveTo(hipX, legTop); ctx.lineTo(hipX + (footX - hipX) * 0.5 + (ram ? 0.12 : -0.04), legTop * 0.55); ctx.stroke();
      // 정강이
      ctx.lineWidth = V.legW * (far ? 0.8 : 0.92);
      ctx.beginPath(); ctx.moveTo(hipX + (footX - hipX) * 0.5 + (ram ? 0.12 : -0.04), legTop * 0.55);
      ctx.lineTo(footX, Math.max(footY, V.legW * 0.4)); ctx.stroke();
      // 발
      ctx.fillStyle = col;
      ell(ctx, footX + 0.12, Math.max(footY, V.legW * 0.34), V.legW * 0.95, V.legW * 0.3); ctx.fill();
      // 발톱
      ctx.fillStyle = cAcc;
      for (let k = 0; k < 3; k++) tri(ctx, footX + 0.18 + k * 0.09, Math.max(footY, V.legW * 0.34) + 0.02, footX + 0.32 + k * 0.08, Math.max(footY, V.legW * 0.34) - 0.02, footX + 0.18 + k * 0.09, Math.max(footY, V.legW * 0.34) - 0.08), ctx.fill();
      // 랩터 낫 발톱
      if (V.claw && !far) { ctx.fillStyle = cAcc; tri(ctx, footX + 0.1, Math.max(footY, 0.1) + 0.08, footX + 0.34, Math.max(footY, 0.1) + 0.3, footX + 0.18, Math.max(footY, 0.1) + 0.02); ctx.fill(); }
    }

    /* --- 꼬리 --- */
    const sway = Math.sin(ph * 0.7) * 0.12 * (d.moveAtk || d.moveAmt || 0);
    const tx0 = -V.bodyRx * 0.78, ty0 = by + 0.05;
    const tipY = ty0 - 0.08 + sway;
    taperTail(ctx, tx0, ty0, V.tailLen, V.bodyRy * 1.12, tipY, 0.08, -0.14, cBody);
    // 꼬리 줄무늬(육식)
    if (V.stripes) {
      ctx.strokeStyle = cDark; ctx.lineWidth = 0.07;
      for (let i = 0; i < 4; i++) {
        const k = 0.16 + i * 0.19, px = tx0 - V.tailLen * k, py = ty0 - 0.02 - k * 0.08;
        const hw = V.bodyRy * 0.5 * (1 - k * 0.78);
        ctx.beginPath(); ctx.moveTo(px, py + hw); ctx.lineTo(px + 0.04, py - hw); ctx.stroke();
      }
    }

    /* --- 몸통 (앞으로 기울임) --- */
    const lean = 0.12 + mob * 0.08 + (roar ? -0.22 : 0) + (ram ? 0.3 : 0) + (sleepingK ? -0.1 : 0);
    ctx.save();
    ctx.translate(0, by);
    ctx.rotate(lean);
    const rgbB = Ee.tintRgb(V.color, ti);
    ctx.fillStyle = bodyGrad(ctx, rgbB, V.bodyRx, V.bodyRy, 0, 0);
    ell(ctx, 0, 0, V.bodyRx, V.bodyRy, 0); ctx.fill();
    ctx.strokeStyle = rimColor(rgbB, 0.36); ctx.lineWidth = 0.04;
    ctx.beginPath(); ctx.ellipse(0, 0, V.bodyRx * 0.97, V.bodyRy * 0.97, 0, Math.PI * 0.75, Math.PI * 1.6); ctx.stroke();
    ctx.fillStyle = cBelly;
    ell(ctx, V.bodyRx * 0.1, -V.bodyRy * 0.45, V.bodyRx * 0.72, V.bodyRy * 0.42); ctx.fill();
    if (V.stripes) {
      ctx.strokeStyle = cDark; ctx.lineWidth = 0.09;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(i * V.bodyRx * 0.45, V.bodyRy * 0.85); ctx.lineTo(i * V.bodyRx * 0.45 + 0.08, V.bodyRy * 0.22); ctx.stroke();
      }
    }
    if (V.slim) { // 랩터/딜로 깃털
      ctx.fillStyle = cAcc;
      for (let i = 0; i < 4; i++) {
        tri(ctx, -V.bodyRx * 0.7 + i * 0.2, V.bodyRy * 0.8, -V.bodyRx * 0.5 + i * 0.2, V.bodyRy * 1.5, -V.bodyRx * 0.2 + i * 0.2, V.bodyRy * 0.86), ctx.fill();
      }
    }
    // 등 돛 (스피노)
    if (V.sail) {
      const grd = ctx.createLinearGradient(0, V.bodyRy * 0.5, 0, V.bodyRy * 2.4);
      grd.addColorStop(0, cDark); grd.addColorStop(0.6, cAcc); grd.addColorStop(1, Ee.tint('#ff8a5c', ti));
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(-V.bodyRx * 0.85, V.bodyRy * 0.55);
      ctx.quadraticCurveTo(-V.bodyRx * 0.9, V.bodyRy * 1.9, -V.bodyRx * 0.2, V.bodyRy * 2.1);
      ctx.quadraticCurveTo(V.bodyRx * 0.45, V.bodyRy * 2.0, V.bodyRx * 0.8, V.bodyRy * 0.6);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = cDark; ctx.lineWidth = 0.05;
      for (let i = 0; i < 5; i++) {
        const px = -V.bodyRx * 0.7 + i * V.bodyRx * 0.34;
        ctx.beginPath(); ctx.moveTo(px, V.bodyRy * 0.6); ctx.lineTo(px + 0.08, V.bodyRy * 1.85); ctx.stroke();
      }
    }

    ctx.restore();

    /* --- 작은 팔 / 긴 팔 --- */
    const shX = V.bodyRx * 0.72, shY = by + V.bodyRy * 0.05;
    if (V.tinyArms) {
      ctx.strokeStyle = cDark; ctx.lineWidth = V.legW * 0.5; ctx.lineCap = 'round';
      const wave = (roar ? Math.sin(t * 16) * 0.1 : 0);
      ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(shX + 0.3, shY - 0.22 + wave); ctx.stroke();
      ctx.strokeStyle = cAcc; ctx.lineWidth = 0.05;
      ctx.beginPath(); ctx.moveTo(shX + 0.3, shY - 0.22 + wave); ctx.lineTo(shX + 0.42, shY - 0.32 + wave); ctx.stroke();
    }
    if (V.claw && !V.tinyArms) {
      ctx.strokeStyle = cBody; ctx.lineWidth = V.legW * 0.62; ctx.lineCap = 'round';
      const sw = Math.sin(ph) * 0.12 * mob;
      ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(shX + 0.34, shY - 0.34 + sw); ctx.lineTo(shX + 0.56, shY - 0.2 + sw); ctx.stroke();
      ctx.fillStyle = cAcc; tri(ctx, shX + 0.52, shY - 0.22 + sw, shX + 0.82, shY - 0.36 + sw, shX + 0.56, shY - 0.12 + sw); ctx.fill();
    }

    /* --- 목 + 머리 --- */
    const hx = shX + V.headLen * 0.5 + V.neckLen * 0.4 + (spit ? 0.1 : 0) + (ram ? 0.25 : 0);
    const hy = shY + V.bodyRy * 0.55 + V.neckLen * 0.5 - (ram ? 0.72 : 0) + (roar ? 0.35 : 0);
    ctx.strokeStyle = cBody; ctx.lineWidth = V.headR * 1.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(shX - 0.05, shY + V.bodyRy * 0.35);
    ctx.quadraticCurveTo(shX + V.neckLen * 0.5, (shY + hy) * 0.5 + 0.1, hx - V.headLen * 0.3, hy); ctx.stroke();

    // 머리 회전
    const headRot = (roar ? -0.35 : 0) + (ram ? -0.5 : 0) + (spit ? -0.08 : 0.05);
    ctx.save();
    ctx.translate(hx, hy); ctx.rotate(headRot);
    const HL = V.headLen, HR = V.headR;
    // 두개골
    ctx.fillStyle = cBody;
    ell(ctx, HL * 0.1, 0, HL * 0.5, HR, 0.02); ctx.fill();
    // 주둥이
    if (V.crocSnout) {
      // 악어형 긴 주둥이 (바리오닉스/스피노)
      ctx.fillStyle = cBody;
      ctx.beginPath(); ctx.moveTo(HL * 0.2, HR * 0.55); ctx.lineTo(HL * 1.12, HR * 0.16);
      ctx.lineTo(HL * 1.12, -HR * 0.05); ctx.lineTo(HL * 0.2, -HR * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = cBelly;
      ctx.beginPath(); ctx.moveTo(HL * 0.22, -HR * 0.5); ctx.lineTo(HL * 1.08, -HR * 0.06); ctx.lineTo(HL * 0.3, -HR * 0.78); ctx.closePath(); ctx.fill();
      // 이빨
      ctx.fillStyle = '#fff6df';
      if (open > 0.15) {
        // 윗턱과 아랫턱 벌림
        ctx.save(); ctx.translate(HL * 0.2, -HR * 0.45); ctx.rotate(open * 0.5);
        ctx.fillStyle = cBody; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(HL * 0.86, -HR * 0.28); ctx.lineTo(HL * 0.86, -HR * 0.48); ctx.lineTo(0, -HR * 0.46); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff6df';
        for (let i = 0; i < 6; i++) tri(ctx, HL * (0.14 + i * 0.12), -HR * 0.44, HL * (0.2 + i * 0.12), -HR * 0.44 - HR * 0.3, HL * (0.26 + i * 0.12), -HR * 0.44), ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#fff6df';
      for (let i = 0; i < 6; i++) tri(ctx, HL * (0.3 + i * 0.13), -HR * 0.1, HL * (0.35 + i * 0.13), -HR * 0.32, HL * (0.4 + i * 0.13), -HR * 0.08), ctx.fill();
      // 콧구멍 혹 (스피노)
      if (V.sail) { ctx.fillStyle = cAcc; ell(ctx, HL * 0.82, HR * 0.2, HL * 0.1, HR * 0.22); ctx.fill(); }
    } else {
      // 육식 일반 주둥이
      ctx.fillStyle = cBody;
      ell(ctx, HL * 0.46, -HR * 0.1, HL * 0.36, HR * (V.bigHead ? 0.66 : 0.6), 0.06); ctx.fill();
      // 입 + 이빨
      const jawOpen = open * HR * 0.85;
      if (open > 0.05) {
        ctx.fillStyle = '#5a1414';
        ctx.beginPath(); ctx.moveTo(HL * 0.16, -HR * 0.3); ctx.lineTo(HL * 0.86, -HR * 0.24);
        ctx.lineTo(HL * 0.72, -HR * 0.3 - jawOpen); ctx.lineTo(HL * 0.2, -HR * 0.45 - jawOpen * 0.5); ctx.closePath(); ctx.fill();
        // 아랫턱
        ctx.fillStyle = cDark;
        ctx.beginPath(); ctx.moveTo(HL * 0.2, -HR * 0.45 - jawOpen * 0.5); ctx.lineTo(HL * 0.74, -HR * 0.32 - jawOpen);
        ctx.lineTo(HL * 0.66, -HR * 0.42 - jawOpen); ctx.lineTo(HL * 0.18, -HR * 0.58 - jawOpen * 0.5); ctx.closePath(); ctx.fill();
      } else {
        ctx.strokeStyle = cDark; ctx.lineWidth = 0.04;
        ctx.beginPath(); ctx.moveTo(HL * 0.24, -HR * 0.3); ctx.lineTo(HL * 0.82, -HR * 0.26); ctx.stroke();
      }
      if (V.teeth) {
        ctx.fillStyle = '#fff6df';
        const n = V.bigHead ? 6 : 5;
        for (let i = 0; i < n; i++) {
          const tx0 = HL * (0.3 + i * (0.5 / n));
          tri(ctx, tx0, -HR * 0.28, tx0 + HL * 0.035, -HR * 0.28 - HR * (0.22 + 0.1 * open), tx0 + HL * 0.07, -HR * 0.27); ctx.fill();
        }
      }
      // 콧구멍
      ctx.fillStyle = cDark; ell(ctx, HL * 0.76, HR * 0.06, 0.04, 0.03); ctx.fill();
    }
    // 눈
    drawEye(ctx, HL * 0.28, HR * 0.34, HR * 0.2, V, d, ti, true, t);
    // 머리 장식 (뿔/프릴/깃)
    drawHeadGear(ctx, V, 0, 0, cAcc, cDark, cBody, open, glowVar, ti, t, true);
    if (V.bigHead) { // 렉스 눈썹 융기
      ctx.fillStyle = cDark; ell(ctx, HL * 0.22, HR * 0.58, HL * 0.26, HR * 0.16, 0.2); ctx.fill();
    }
    ctx.restore();
  }

  /* ======== 두 발 보행 정면(공격 자세) ======== */
  function drawBipedFront(ctx, V, d, ti, t, ph, mob, breathe, cBody, cDark, cBelly, cAcc, danger) {
    const Ee = E();
    const by = V.bodyY + breathe;
    const en = d.telegraph;
    const p = en ? Math.min(1, en.p) : 0;
    const open = en ? Math.sin(p * Math.PI * 0.92) : (d.state === 'strike' ? 1 : 0);
    const ram = en && en.type === 'carno_ram';
    const roar = en && en.type === 'rex_roar';
    const spit = en && en.type === 'dilo_spit';
    const shake = Math.sin(t * 38) * 0.02 * (ram ? 1 : 0.4);
    ctx.translate(shake, 0);

    // 꼬리 (몸 뒤로 살짝 보이며 바닥에 드리움)
    taperTail(ctx, V.bodyRx * 0.45, by - V.bodyRy * 0.35, V.tailLen * 0.72, V.bodyRy * 0.62, by - V.bodyRy * 0.95, -V.bodyRy * 0.25, -V.bodyRy * 0.72, cDark);

    // 다리 두 개 (좌우)
    const legTop = by - V.bodyRy * 0.3;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const col = i === 0 ? cDark : cBody;
      const kneeX = side * (V.bodyRx * 0.42 + 0.08), footX = side * (V.bodyRx * 0.5 + (ram ? 0.25 : 0.02)) + Math.sin(ph + i * Math.PI) * 0.06 * mob;
      ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = V.legW * 1.25;
      ctx.beginPath(); ctx.moveTo(side * V.bodyRx * 0.36, legTop); ctx.lineTo(kneeX, legTop * 0.55); ctx.stroke();
      ctx.lineWidth = V.legW; ctx.beginPath(); ctx.moveTo(kneeX, legTop * 0.55); ctx.lineTo(footX, V.legW * 0.45); ctx.stroke();
      ctx.fillStyle = col; ell(ctx, footX + side * 0.06, V.legW * 0.36, V.legW * 0.8, V.legW * 0.3); ctx.fill();
      ctx.fillStyle = cAcc;
      for (let k = -1; k <= 1; k++) tri(ctx, footX + k * 0.1, V.legW * 0.42, footX + k * 0.12 + side * 0.08, V.legW * 0.22, footX + k * 0.1 + 0.03, V.legW * 0.44), ctx.fill();
    }

    // 몸통 (입체 명암)
    const rgbF = Ee.tintRgb(V.color, ti);
    ctx.fillStyle = bodyGrad(ctx, rgbF, V.bodyRx * 0.86, V.bodyRy * 1.02, 0, by);
    ell(ctx, 0, by, V.bodyRx * 0.86, V.bodyRy * 1.02, 0); ctx.fill();
    ctx.strokeStyle = rimColor(rgbF, 0.36); ctx.lineWidth = 0.04;
    ctx.beginPath(); ctx.ellipse(0, by, V.bodyRx * 0.83, V.bodyRy * 0.99, 0, Math.PI * 0.8, Math.PI * 1.55); ctx.stroke();
    ctx.fillStyle = cBelly;
    ell(ctx, 0, by - V.bodyRy * 0.32, V.bodyRx * 0.56, V.bodyRy * 0.56, 0); ctx.fill();
    if (V.stripes) {
      ctx.strokeStyle = cDark; ctx.lineWidth = 0.08;
      for (let i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.moveTo(i * V.bodyRx * 0.45, by + V.bodyRy * 0.8); ctx.lineTo(i * V.bodyRx * 0.32, by + V.bodyRy * 0.1); ctx.stroke(); }
    }
    // 등 돛 (정면)
    if (V.sail) {
      const g2 = ctx.createLinearGradient(0, by + V.bodyRy * 0.4, 0, by + V.bodyRy * 2.5);
      g2.addColorStop(0, cDark); g2.addColorStop(0.6, cAcc); g2.addColorStop(1, Ee.tint('#ff8a5c', ti));
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.moveTo(-V.bodyRx * 0.85, by + V.bodyRy * 0.5);
      ctx.quadraticCurveTo(-V.bodyRx * 0.9, by + V.bodyRy * 2.0, 0, by + V.bodyRy * 2.25);
      ctx.quadraticCurveTo(V.bodyRx * 0.9, by + V.bodyRy * 2.0, V.bodyRx * 0.85, by + V.bodyRy * 0.5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = cDark; ctx.lineWidth = 0.05;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 0.16, by + V.bodyRy * 0.6); ctx.lineTo(i * 0.22, by + V.bodyRy * 2.05); ctx.stroke(); }
    }
    // 작은 팔
    if (V.tinyArms || V.claw) {
      ctx.strokeStyle = cDark; ctx.lineWidth = V.legW * 0.55; ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i += 2) {
        const w2 = (roar ? Math.sin(t * 16 + i) * 0.08 : 0);
        ctx.beginPath(); ctx.moveTo(i * V.bodyRx * 0.5, by + V.bodyRy * 0.05); ctx.lineTo(i * (V.bodyRx * 0.95), by - V.bodyRy * 0.35 + w2); ctx.stroke();
      }
    }

    // 목 + 머리 (정면)
    const hx = 0, hy = by + V.bodyRy * 0.55 + V.neckLen * 0.55 - (ram ? 0.4 : 0) + (roar ? 0.2 : 0);
    ctx.strokeStyle = cBody; ctx.lineWidth = V.headR * 1.45; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, by + V.bodyRy * 0.4); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate((ram ? 0.15 : 0) + Math.sin(t * 30) * 0.015);
    const HL = V.headLen, HR = V.headR;
    // 목깃(딜로): 머리 뒤 화려한 부채
    if (V.frill === 'dilo') {
      const span = 0.55 + 0.45 * Math.min(1, open + 0.15);
      const cols = ['#ff8a4c', '#ffd04a', '#7be06a', '#4fc8e8', '#8a7bff'];
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (1.05 + i * 0.225);
        ctx.fillStyle = cols[i];
        ctx.beginPath(); ctx.moveTo(0, 0);
        const R = HR * (1.5 + 0.9 * span);
        ctx.lineTo(Math.cos(a - 0.12) * R, Math.sin(a - 0.12) * R + HR * 0.3);
        ctx.lineTo(Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.12 + HR * 0.3);
        ctx.lineTo(Math.cos(a + 0.12) * R, Math.sin(a + 0.12) * R + HR * 0.3); ctx.closePath(); ctx.fill();
      }
    }
    // 랩터 깃털
    if (V.feathers === 'raptor') {
      ctx.fillStyle = cAcc;
      for (let i = -2; i <= 2; i++) tri(ctx, i * HR * 0.2, HR * 0.7, i * HR * 0.36, HR * 2.1, i * HR * 0.2 + HR * 0.25, HR * 0.66), ctx.fill();
    }
    // 카르노 뿔
    if (V.horns === 'carno') {
      ctx.fillStyle = Ee.tint('#f3e4c4', ti);
      tri(ctx, -HR * 0.62, HR * 0.62, -HR * 0.45, HR * 1.85, -HR * 0.12, HR * 0.74), ctx.fill();
      tri(ctx, HR * 0.62, HR * 0.62, HR * 0.45, HR * 1.85, HR * 0.12, HR * 0.74), ctx.fill();
    }
    // 두개골
    ctx.fillStyle = cBody; ell(ctx, 0, 0, HL * 0.5, HR * 1.05, 0); ctx.fill();
    // 주둥이 (정면)
    const snoutL = V.crocSnout ? 0.5 : 0.42;
    ctx.fillStyle = cBody; ell(ctx, 0, -HR * 0.42, HL * snoutL, HR * (V.crocSnout ? 0.62 : 0.72), 0); ctx.fill();
    ctx.fillStyle = cBelly; ell(ctx, 0, -HR * 0.62, HL * snoutL * 0.7, HR * 0.4, 0); ctx.fill();
    // 벌린 입 + 이빨
    if (open > 0.05) {
      ctx.fillStyle = '#5a1414';
      ell(ctx, 0, -HR * (0.55 + 0.35 * open), HL * snoutL * 0.68, HR * 0.5 * open + 0.02, 0); ctx.fill();
      ctx.fillStyle = '#fff6df';
      const n = 5;
      for (let i = 0; i < n; i++) {
        const tx = (-1 + (i / (n - 1)) * 2) * HL * snoutL * 0.6;
        tri(ctx, tx - 0.05, -HR * 0.42, tx, -HR * (0.42 + 0.3 + 0.2 * open), tx + 0.05, -HR * 0.42), ctx.fill();
        tri(ctx, tx - 0.045, -HR * (0.5 + 0.45 * open), tx, -HR * (0.5 + 0.25 * open), tx + 0.045, -HR * (0.5 + 0.45 * open)), ctx.fill();
      }
    } else {
      ctx.strokeStyle = cDark; ctx.lineWidth = 0.045;
      ctx.beginPath(); ctx.moveTo(-HL * snoutL * 0.7, -HR * 0.5); ctx.quadraticCurveTo(0, -HR * 0.72, HL * snoutL * 0.7, -HR * 0.5); ctx.stroke();
      if (V.teeth) {
        ctx.fillStyle = '#fff6df';
        for (let i = 0; i < 4; i++) { const tx = (-1 + (i / 3) * 2) * HL * snoutL * 0.5; tri(ctx, tx - 0.04, -HR * 0.52, tx, -HR * 0.74, tx + 0.04, -HR * 0.52), ctx.fill(); }
      }
    }
    // 콧구멍
    ctx.fillStyle = cDark; ell(ctx, -HL * snoutL * 0.3, -HR * 0.2, 0.05, 0.035); ctx.fill(); ell(ctx, HL * snoutL * 0.3, -HR * 0.2, 0.05, 0.035); ctx.fill();
    // 눈 두 개 (포식자 = 빛남)
    drawEye(ctx, -HR * 0.62, HR * 0.32, HR * 0.22, V, d, ti, true, t);
    drawEye(ctx, HR * 0.62, HR * 0.32, HR * 0.22, V, d, ti, true, t);
    // 눈썹 융기
    ctx.fillStyle = cDark;
    ell(ctx, -HR * 0.55, HR * 0.6, HL * 0.16, HR * 0.12, -0.25); ctx.fill();
    ell(ctx, HR * 0.55, HR * 0.6, HL * 0.16, HR * 0.12, 0.25); ctx.fill();
    ctx.restore();
  }

  /* ======== 눈 ======== */
  function drawEye(ctx, x, y, r, V, d, ti, isPredator, t) {
    const Ee = E();
    const sleep = d.state === 'sleep';
    const angry = d.state === 'angry' || (d.telegraph && d.telegraph.p < 1);
    if (sleep) {
      ctx.strokeStyle = V.dark; ctx.lineWidth = r * 0.55; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - r, y); ctx.quadraticCurveTo(x, y - r * 0.9, x + r, y); ctx.stroke();
      return;
    }
    // 눈 깜빡임 (개체마다 다른 주기)
    const tt = t || 0;
    const bl = Ee.fract(tt * 0.27 + (d.phase || 0) * 0.31 + ((d.id || 0) * 0.137));
    if (!angry && bl < 0.05) {
      ctx.strokeStyle = V.dark; ctx.lineWidth = r * 0.62; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - r * 1.05, y + r * 0.1); ctx.quadraticCurveTo(x, y - r * 0.3, x + r * 1.05, y + r * 0.1); ctx.stroke();
      return;
    }
    ctx.fillStyle = '#fff8e8'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    const glow = isPredator || angry;
    ctx.fillStyle = glow ? (angry ? '#ff3a24' : V.eye) : V.eye;
    ctx.beginPath(); ctx.arc(x + r * 0.15, y, r * 0.62, 0, TAU); ctx.fill();
    ctx.fillStyle = '#120c08';
    ctx.beginPath(); ctx.arc(x + r * 0.22, y, r * 0.3, 0, TAU); ctx.fill();
    if (angry) {
      ctx.shadowColor = 'rgba(255,60,40,0.9)'; ctx.shadowBlur = 10;
      ctx.fillStyle = 'rgba(255,80,50,0.6)'; ctx.beginPath(); ctx.arc(x, y, r * 1.3, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    } else {
      // 살아 있는 반짝임 하이라이트
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(x - r * 0.28, y + r * 0.34, r * 0.2, 0, TAU); ctx.fill();
    }
  }

  /* ======== 머리 장식: 프릴·뿔·볏·목깃 ======== */
  function drawHeadGear(ctx, V, hx, hy, cAcc, cDark, cBody, open, glowVar, ti, t, isBiped) {
    const Ee = E();
    const HL = V.headLen, HR = V.headR;

    if (V.frill === 'trike') { // 트리케라: 큰 프릴 + 세 뿔
      ctx.fillStyle = Ee.tint('#c46a3e', ti);
      ctx.beginPath();
      ctx.ellipse(hx - HL * 0.18, hy + HR * 0.25, HL * 0.72, HR * 1.35, -0.25, Math.PI * 0.55, Math.PI * 1.92);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = cAcc;
      // 프릴 테두리 돌기
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * (0.68 + i * 0.2) - 0.25;
        const px = hx - HL * 0.18 + Math.cos(a) * HL * 0.72, py = hy + HR * 0.25 + Math.sin(a) * HR * 1.35;
        ell(ctx, px, py, HL * 0.1, HR * 0.16, a); ctx.fill();
      }
      // 프릴 무늬
      ctx.strokeStyle = cDark; ctx.lineWidth = 0.045;
      for (let i = 0; i < 3; i++) {
        const a = Math.PI * (0.95 + i * 0.22) - 0.25;
        ctx.beginPath(); ctx.moveTo(hx - HL * 0.05, hy + HR * 0.2);
        ctx.lineTo(hx - HL * 0.18 + Math.cos(a) * HL * 0.6, hy + HR * 0.25 + Math.sin(a) * HR * 1.1); ctx.stroke();
      }
      // 큰 눈썹 뿔 2개 + 코뿔 1개
      ctx.fillStyle = Ee.tint('#f2e6c8', ti);
      ctx.beginPath(); ctx.moveTo(hx + HL * 0.05, hy + HR * 0.82); ctx.lineTo(hx + HL * 0.62, hy + HR * 1.55); ctx.lineTo(hx + HL * 0.22, hy + HR * 0.72); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx + HL * 0.02, hy + HR * 0.5); ctx.lineTo(hx + HL * 0.55, hy + HR * 1.25); ctx.lineTo(hx + HL * 0.24, hy + HR * 0.45); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx + HL * 0.72, hy + HR * 0.28); ctx.lineTo(hx + HL * 0.95, hy + HR * 0.95); ctx.lineTo(hx + HL * 0.86, hy + HR * 0.18); ctx.closePath(); ctx.fill();
    } else if (V.frill === 'sino') { // 시노케라톱스: 구멍 난 둥근 프릴 + 큰 코뿔
      ctx.fillStyle = Ee.tint('#c97a56', ti);
      ell(ctx, hx - HL * 0.12, hy + HR * 0.3, HL * 0.68, HR * 1.28, -0.15); ctx.fill();
      ctx.strokeStyle = cAcc; ctx.lineWidth = 0.06;
      ell(ctx, hx - HL * 0.12, hy + HR * 0.3, HL * 0.68, HR * 1.28, -0.15); ctx.stroke();
      // 프릴 구멍 2개
      ctx.fillStyle = Ee.tint('#3a1e16', ti, 0.9);
      const holeX1 = hx - HL * 0.42, holeX2 = hx - HL * 0.0;
      ell(ctx, holeX1, hy + HR * 0.72, HL * 0.16, HR * 0.3, -0.2); ctx.fill();
      ell(ctx, holeX2 - HL * 0.22, hy + HR * 0.95, HL * 0.14, HR * 0.26, -0.2); ctx.fill();
      // 큰 코뿔
      ctx.fillStyle = Ee.tint('#f6ecd2', ti);
      ctx.beginPath(); ctx.moveTo(hx + HL * 0.62, hy + HR * 0.42); ctx.lineTo(hx + HL * 1.02, hy + HR * 1.5); ctx.lineTo(hx + HL * 0.86, hy + HR * 0.3); ctx.closePath(); ctx.fill();
      // 작은 눈썹 돌기
      ctx.beginPath(); ctx.moveTo(hx + HL * 0.18, hy + HR * 0.68); ctx.lineTo(hx + HL * 0.36, hy + HR * 0.96); ctx.lineTo(hx + HL * 0.3, hy + HR * 0.62); ctx.closePath(); ctx.fill();
    } else if (V.frill === 'dilo') { // 딜로포사우루스: 펼쳐지는 목깃
      const span = 0.45 + 0.55 * Math.min(1, open + 0.1);
      const fx = hx - HL * 0.32, fy = hy + HR * 0.15;
      const cols = ['#ff8a4c', '#ffd04a', '#7be06a', '#4fc8e8'];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = cols[i];
        const a0 = -0.9 + i * 0.45, a1 = a0 + 0.5;
        ctx.beginPath(); ctx.moveTo(fx, fy);
        const R = HR * (1.15 + 0.5 * span);
        ctx.lineTo(fx + Math.cos(a0) * R, fy + Math.sin(a0) * R + 0.15);
        ctx.lineTo(fx + Math.cos((a0 + a1) / 2) * R * 1.08, fy + Math.sin((a0 + a1) / 2) * R * 1.08 + 0.15);
        ctx.lineTo(fx + Math.cos(a1) * R, fy + Math.sin(a1) * R + 0.15);
        ctx.closePath(); ctx.fill();
      }
    } else if (V.crest === 'para') { // 파라사우롤로푸스: 긴 머리 볏 (뒤로 뻗음)
      ctx.fillStyle = cAcc;
      ctx.beginPath();
      ctx.moveTo(hx + HL * 0.05, hy + HR * 0.7);
      ctx.quadraticCurveTo(hx - HL * 0.15, hy + HR * 2.15, hx - HL * 1.35, hy + HR * 1.65);
      ctx.quadraticCurveTo(hx - HL * 0.6, hy + HR * 1.05, hx - HL * 0.15, hy + HR * 0.35);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = cDark; ctx.lineWidth = 0.035;
      ctx.beginPath(); ctx.moveTo(hx, hy + HR * 0.6); ctx.quadraticCurveTo(hx - HL * 0.4, hy + HR * 1.5, hx - HL * 1.2, hy + HR * 1.6); ctx.stroke();
      if (glowVar) { // 야광 변종 볏 발광
        ctx.fillStyle = 'rgba(150,255,225,0.75)';
        ctx.beginPath();
        ctx.moveTo(hx - HL * 0.05, hy + HR * 0.8);
        ctx.quadraticCurveTo(hx - HL * 0.2, hy + HR * 1.9, hx - HL * 1.2, hy + HR * 1.6);
        ctx.quadraticCurveTo(hx - HL * 0.55, hy + HR * 1.0, hx - HL * 0.05, hy + HR * 0.8);
        ctx.closePath(); ctx.fill();
      }
    } else if (V.horns === 'carno') { // 카르노타우루스: 두 뿔
      ctx.fillStyle = Ee.tint('#f3e4c4', ti);
      ctx.beginPath(); ctx.moveTo(hx + HL * 0.1, hy + HR * 0.85); ctx.lineTo(hx + HL * 0.02, hy + HR * 1.75); ctx.lineTo(hx + HL * 0.32, hy + HR * 0.78); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx + HL * 0.42, hy + HR * 0.72); ctx.lineTo(hx + HL * 0.5, hy + HR * 1.5); ctx.lineTo(hx + HL * 0.58, hy + HR * 0.66); ctx.closePath(); ctx.fill();
    } else if (V.feathers === 'raptor') { // 랩터: 머리 깃털
      ctx.fillStyle = cAcc;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(hx - HL * 0.1, hy + HR * 0.7);
        ctx.lineTo(hx - HL * (0.45 + i * 0.16), hy + HR * (1.35 + i * 0.12));
        ctx.lineTo(hx + HL * 0.05 - i * 0.04, hy + HR * 0.55); ctx.closePath(); ctx.fill();
      }
    }
  }

  /* ======== 라벨 ======== */
  function labelFor(d, pj, W, wild, G) {
    if (!pj || pj.sx < 10 || pj.sx > W - 10) return null;
    if (d.state === 'ambush' && !d.revealed && !(G && G.lantern)) return null;
    const V = VIS[d.species] || {};
    const name = d.name || '';
    const topY = pj.gy - ((V.h || 1.5) * pj.s) - 26;
    if (topY < 40) return null;
    if (d.state === 'sleep') return { x: pj.sx, y: topY, text: '💤 ' + name, color: '#bfe6ff', size: 12 };
    if (d.state === 'angry') return { x: pj.sx, y: topY, text: '💢 ' + name, color: '#ffb0a0', size: 12 };
    if (d.telegraph && d.telegraph.p < 1) return { x: pj.sx, y: topY, text: '⚠️ ' + name, color: '#ffb8a8', size: 12.5 };
    if (!wild) return { x: pj.sx, y: topY, text: '💚 ' + name, color: '#b6f5d0', size: 12 };
    if (d.distractUntil > 0) return { x: pj.sx, y: topY, text: '🍖 ' + name, color: '#ffe0a8', size: 12 };
    if (d.r < 10.5) return { x: pj.sx, y: topY, text: name + (d.diet === 'carn' ? ' · 육식' : ''), color: d.diet === 'carn' ? '#ffc2b8' : '#d8f5c8', size: 11.5 };
    return null;
  }

  /* ============================ 화면 오버레이 ============================ */
  function drawOverlays(ctx, G, W, H, ti) {
    const Ee = E();
    const t = G.t;
    // --- 독액 얼룩 ---
    if (G.venom && G.venom.length) {
      for (let i = 0; i < G.venom.length; i++) {
        const v = G.venom[i];
        const k = Math.max(0, 1 - (v.wipe || 0));
        if (k <= 0.02) continue;
        const cx = v.x * W, cy = v.y * H, R = v.r * Math.min(W, H) * (0.75 + 0.25 * k);
        ctx.save();
        ctx.globalAlpha = 0.86 * k;
        ctx.fillStyle = '#4f9a2a';
        ctx.beginPath();
        for (let j = 0; j < 12; j++) {
          const a = (j / 12) * TAU;
          const rr = R * (0.72 + 0.28 * Math.sin(a * 3 + v.seed) + 0.12 * Math.sin(a * 5 + v.seed * 2));
          const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.82;
          if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
        // 밝은 끈적 하이라이트
        ctx.globalAlpha = 0.5 * k;
        ctx.fillStyle = '#a6e04a';
        for (let j = 0; j < 4; j++) {
          const a = v.seed + j * 1.7;
          Ee.roundRectPath(ctx, cx + Math.cos(a) * R * 0.35 - R * 0.14, cy + Math.sin(a) * R * 0.28 - R * 0.1, R * 0.28, R * 0.22, R * 0.1);
          ctx.fill();
        }
        // 흘러내리는 방울
        ctx.fillStyle = '#4f9a2a';
        ctx.globalAlpha = 0.8 * k;
        for (let j = 0; j < 3; j++) {
          const dx = cx + (j - 1) * R * 0.5;
          const dl = R * (0.3 + 0.25 * Math.sin(v.seed + j * 2)) * (1 + 0.05 * Math.sin(t * 2 + j));
          ell(ctx, dx, cy + R * 0.66 + dl, R * 0.09, dl * 0.6); ctx.fill();
        }
        // 거품
        ctx.globalAlpha = 0.55 * k; ctx.fillStyle = '#d4ff8a';
        for (let j = 0; j < 4; j++) {
          const a = v.seed * 2 + j * 1.9 + t * 0.2;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R * 0.5, cy + Math.sin(a * 1.3) * R * 0.4, R * 0.035 + 2 * Math.sin(t * 4 + j), 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
    }
    // --- 발톱 할퀴기 자국 ---
    if (G.scratches && G.scratches.length) {
      for (let i = 0; i < G.scratches.length; i++) {
        const sc = G.scratches[i];
        const age = t - sc.t;
        if (age > sc.life) continue;
        const k = 1 - age / sc.life;
        const side = sc.side < 0 ? 0.2 : 0.8;
        ctx.save();
        ctx.globalAlpha = Math.min(1, k * 1.6) * 0.95;
        for (let j = 0; j < 3; j++) {
          const ox = (side + (j - 1) * 0.065 * (sc.side < 0 ? 1 : -1)) * W;
          const tiltD = (sc.side < 0 ? 1 : -1) * 0.32;
          const x0 = ox - Math.sin(tiltD) * H * 0.2, y0 = H * 0.3 + j * H * 0.035;
          const x1 = ox + Math.sin(tiltD) * H * 0.2, y1 = H * 0.62 + j * H * 0.035;
          const gr = ctx.createLinearGradient(x0, y0, x1, y1);
          gr.addColorStop(0, 'rgba(255,90,70,0)'); gr.addColorStop(0.3, '#ff5a4a'); gr.addColorStop(0.5, '#ffe6dc'); gr.addColorStop(0.7, '#ff3a2a'); gr.addColorStop(1, 'rgba(255,90,70,0)');
          ctx.strokeStyle = gr; ctx.lineWidth = Math.max(2.5, W * 0.012) * (0.6 + 0.4 * k); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(ox + Math.sin(tiltD) * H * 0.02 + (j - 1) * 6, (y0 + y1) / 2, x1, y1); ctx.stroke();
        }
        ctx.restore();
      }
    }
    // --- 링 이펙트 (충격파·길들이기 반짝임) ---
    if (G.rings && G.rings.length) {
      for (let i = 0; i < G.rings.length; i++) {
        const r = G.rings[i];
        const k = (t - r.t) / r.life;
        if (k < 0 || k > 1) continue;
        const rr = r.r0 + (r.r1 - r.r0) * k;
        ctx.save();
        ctx.globalAlpha = (1 - k) * (r.a || 0.8);
        ctx.strokeStyle = r.color || '#ff6a4a'; ctx.lineWidth = r.w || 4;
        ctx.beginPath(); ctx.arc(r.x * W, r.y * H, rr * Math.min(W, H), 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
    // --- 플로터 (데미지·획득 텍스트) ---
    if (G.floaters && G.floaters.length) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < G.floaters.length; i++) {
        const f = G.floaters[i];
        const k = (t - f.t) / f.life;
        if (k < 0 || k > 1) continue;
        ctx.globalAlpha = Math.min(1, (1 - k) * 2);
        ctx.font = '800 ' + (f.size || 15) + 'px Jua, Pretendard, sans-serif';
        const y = f.y * H - k * H * 0.09;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,14,10,0.85)';
        ctx.strokeText(f.text, f.x * W, y);
        ctx.fillStyle = f.color || '#fff3d6';
        ctx.fillText(f.text, f.x * W, y);
      }
      ctx.restore();
    }
  }

  function drawShield(ctx, G, W, H, ti) {
    const rem = Math.max(0, G.shieldUntil - G.t);
    const k = Math.min(1, rem / 0.35);
    const cx = W / 2, cy = H * 1.04, R = Math.min(W * 0.56, H * 0.4);
    const ccx = cx, ccy = cy - R * 0.2;
    ctx.save();
    ctx.globalAlpha = 0.72 + 0.14 * Math.sin(G.t * 14);
    // 은은한 돔 내부
    const gr = ctx.createRadialGradient(ccx, ccy, R * 0.55, ccx, ccy, R * 1.08);
    gr.addColorStop(0, 'rgba(120,200,255,0)');
    gr.addColorStop(0.8, 'rgba(110,190,255,0.08)');
    gr.addColorStop(0.97, 'rgba(160,225,255,0.34)');
    gr.addColorStop(1, 'rgba(110,190,255,0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(ccx, ccy, R * 1.08, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill();
    // 빛나는 테두리
    ctx.strokeStyle = 'rgba(190,235,255,' + (0.9 * k).toFixed(3) + ')'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(ccx, ccy, R * 1.05, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 * k).toFixed(3) + ')'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ccx, ccy, R * 1.01, Math.PI * 1.16, Math.PI * 1.84); ctx.stroke();
    // 잔여 시간 게이지
    ctx.strokeStyle = 'rgba(255,220,120,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ccx, ccy, R * 1.13, Math.PI * 1.5, Math.PI * 1.5 + Math.PI * 0.9 * (rem / 1.7)); ctx.stroke();
    ctx.restore();
  }

  JAR.creatures = { VIS, drawDino, labelFor, drawOverlays, drawShield };
})();
