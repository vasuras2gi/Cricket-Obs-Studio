// ============================================================
// ULTRA BROADCAST HD CRICKET STADIUM ENGINE v6
// Features: Looping Moving Floodlights + Lens Flares,
//           VIP Glass Press Box, 3D-Shaded Detailed Players,
//           Live Umpire + Signboard Zoom, Custom Jersey Colors
// ============================================================
window.StadiumEngine = (() => {
  let canvas, ctx;
  let bgCanvas = null;
  let isActive = false;
  let rafId = null;
  let t = 0;

  let lastScoreSig = '';
  let lastRuns = null;
  let lastWickets = null;
  let lastOvers = '';
  let lastBallEvent = '';

  const TOWERS = [210, 590, 1330, 1710];

  let matchData = {
    battingTeam: 'IND',
    runs: 0,
    wickets: 0,
    overs: '0.0',
    crr: '0.00',
    status: 'Live Match',
    ballEvent: 'LIVE',
    striker: { name: 'Striker', runs: '0', balls: '0' },
    nonStriker: { name: 'Non-Striker', runs: '0', balls: '0' },
    bowler: { name: 'Bowler', figures: '0-0 (0.0)' },
    batColor: '#0284c7',
    bowlColor: '#e11d48',
    ticker: 'LIVE CRICKET'
  };

  let anim = {
    phase: 'ready',
    timer: 0,
    action: 'DOT',
    label: 'READY FOR BALL',
    speedKmh: '138.4',
    dotStyle: 'block',
    catchSide: 1,
    caughtDone: false,
    throwHit: false,
    hitWktDone: false,
    bounced: false,
    shake: 0,
    ballTrail: [],
    sparks: [],
    rings: [],
    stumpsBroken: false,
    stumpPieces: [],
    shotAngle: 0.65
  };

  const flashSpots = Array.from({ length: 54 }, (_, i) => {
    const a = Math.PI * 1.05 + (i / 54) * Math.PI * 0.9;
    const tier = ((i * 53) % 100) / 100;
    return {
      x: 960 + Math.cos(a) * (820 + tier * 175),
      y: 435 + Math.sin(a) * (225 + tier * 68),
      offset: Math.floor(Math.random() * 180)
    };
  });

  // ==================== 1. STATIC HD STADIUM BASE (CACHED) ====================
  function buildStaticBackground() {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = 1920;
    bgCanvas.height = 1080;
    const bctx = bgCanvas.getContext('2d');

    // Deep Broadcast Night Sky + Atmospheric Horizon
    const sky = bctx.createLinearGradient(0, 0, 0, 480);
    sky.addColorStop(0, '#020617');
    sky.addColorStop(0.5, '#091128');
    sky.addColorStop(1, '#1e293b');
    bctx.fillStyle = sky;
    bctx.fillRect(0, 0, 1920, 480);

    // Stars
    for (let i = 0; i < 85; i++) {
      const sx = (i * 197) % 1920;
      const sy = (i * 89) % 210;
      bctx.fillStyle = `rgba(255,255,255,${0.2 + (i % 5) * 0.14})`;
      bctx.fillRect(sx, sy, 2, 2);
    }

    // 4 Lattice Floodlight Towers (Static Poles & LED Frames; Beams are dynamic!)
    TOWERS.forEach((tx) => {
      bctx.strokeStyle = '#334155';
      bctx.lineWidth = 4;
      bctx.beginPath();
      bctx.moveTo(tx - 14, 355); bctx.lineTo(tx - 5, 96);
      bctx.moveTo(tx + 14, 355); bctx.lineTo(tx + 5, 96);
      bctx.stroke();

      // Cross-bracing lattice
      bctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
      bctx.lineWidth = 1.5;
      for (let y = 120; y < 320; y += 34) {
        bctx.beginPath();
        bctx.moveTo(tx - 9, y); bctx.lineTo(tx + 9, y + 18);
        bctx.moveTo(tx + 9, y); bctx.lineTo(tx - 9, y + 18);
        bctx.stroke();
      }

      // LED Bank Housing
      bctx.fillStyle = '#0f172a';
      bctx.fillRect(tx - 36, 70, 72, 32);
      bctx.strokeStyle = '#94a3b8';
      bctx.lineWidth = 2;
      bctx.strokeRect(tx - 36, 70, 72, 32);

      // Individual LED Bulbs
      bctx.fillStyle = '#ffffff';
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 6; c++) {
          bctx.fillRect(tx - 30 + c * 10.5, 76 + r * 11, 7, 7);
        }
      }
    });

    // Stadium Roof Canopy + Metallic Rim
    bctx.strokeStyle = '#1e293b';
    bctx.lineWidth = 22;
    bctx.beginPath();
    bctx.ellipse(960, 445, 1072, 302, 0, Math.PI * 1.02, Math.PI * 1.98);
    bctx.stroke();

    bctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    bctx.lineWidth = 3;
    bctx.beginPath();
    bctx.ellipse(960, 445, 1060, 290, 0, Math.PI * 1.02, Math.PI * 1.98);
    bctx.stroke();

    // Stadium Bowl Stands
    bctx.fillStyle = '#090f1f';
    bctx.beginPath();
    bctx.ellipse(960, 455, 1055, 290, 0, Math.PI, 0);
    bctx.fill();

    // VIP Glass Press Box & Hospitality Suite Windows along Upper Back Stand
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * 1.24 + (i / 10) * Math.PI * 0.52;
      const wx = 960 + Math.cos(a) * 935;
      const wy = 448 + Math.sin(a) * 238;
      bctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      bctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      bctx.lineWidth = 1.5;
      bctx.fillRect(wx - 22, wy - 10, 44, 18);
      bctx.strokeRect(wx - 22, wy - 10, 44, 18);
    }

    // Tier Divider Glowing Strip
    bctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    bctx.lineWidth = 5;
    bctx.beginPath();
    bctx.ellipse(960, 455, 960, 205, 0, Math.PI * 1.03, Math.PI * 1.97);
    bctx.stroke();

    // Dense Multi-Colored Crowd
    for (let i = 0; i < 420; i++) {
      const a = Math.PI * 1.03 + (i / 420) * Math.PI * 0.94;
      const tier = ((i * 41) % 100) / 100;
      const cx = 960 + Math.cos(a) * (805 + tier * 200);
      const cy = 445 + Math.sin(a) * (202 + tier * 78);
      bctx.fillStyle = ['#f8fafc', '#38bdf8', '#fde047', '#f43f5e', '#a855f7', '#4ade80'][i % 6];
      bctx.globalAlpha = 0.58;
      bctx.beginPath();
      bctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
      bctx.fill();
    }
    bctx.globalAlpha = 1;

    // Broadcast Sightscreen behind Batter End
    bctx.fillStyle = '#0f172a';
    bctx.fillRect(860, 316, 200, 64);
    bctx.strokeStyle = '#64748b';
    bctx.lineWidth = 3;
    bctx.strokeRect(860, 316, 200, 64);

    // Lush Grass Outfield Base
    const grass = bctx.createRadialGradient(960, 580, 90, 960, 680, 1200);
    grass.addColorStop(0, '#16a34a');
    grass.addColorStop(0.52, '#15803d');
    grass.addColorStop(1, '#042a14');
    bctx.fillStyle = grass;
    bctx.beginPath();
    bctx.ellipse(960, 745, 1300, 430, 0, 0, Math.PI * 2);
    bctx.fill();

    // Concentric Mowed Turf Pattern
    bctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    bctx.lineWidth = 34;
    [230, 380, 530, 680].forEach((r) => {
      bctx.beginPath();
      bctx.ellipse(960, 650, r * 1.32, r * 0.36, 0, 0, Math.PI * 2);
      bctx.stroke();
    });

    // 30-Yard Inner Circle
    bctx.strokeStyle = 'rgba(255,255,255,0.36)';
    bctx.lineWidth = 2.5;
    bctx.setLineDash([14, 12]);
    bctx.beginPath();
    bctx.ellipse(960, 642, 475, 132, 0, 0, Math.PI * 2);
    bctx.stroke();
    bctx.setLineDash([]);

    // Perspective Clay Pitch + Border Shadow
    bctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    bctx.beginPath();
    bctx.moveTo(886, 432); bctx.lineTo(1034, 432);
    bctx.lineTo(1154, 916); bctx.lineTo(766, 916);
    bctx.closePath();
    bctx.fill();

    const pitchGrad = bctx.createLinearGradient(0, 430, 0, 915);
    pitchGrad.addColorStop(0, '#e7cfa4');
    pitchGrad.addColorStop(0.5, '#d5b480');
    pitchGrad.addColorStop(1, '#b58d53');
    bctx.fillStyle = pitchGrad;
    bctx.beginPath();
    bctx.moveTo(895, 435); bctx.lineTo(1025, 435);
    bctx.lineTo(1140, 910); bctx.lineTo(780, 910);
    bctx.closePath();
    bctx.fill();

    // Pitch Wear / Footmarks
    bctx.fillStyle = 'rgba(120, 82, 42, 0.24)';
    bctx.beginPath(); bctx.ellipse(945, 505, 19, 9, 0, 0, Math.PI * 2); bctx.fill();
    bctx.beginPath(); bctx.ellipse(975, 785, 25, 11, 0, 0, Math.PI * 2); bctx.fill();

    // Crisp White Creases
    bctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
    bctx.lineWidth = 3;
    bctx.beginPath();
    bctx.moveTo(874, 472); bctx.lineTo(1046, 472);
    bctx.moveTo(888, 448); bctx.lineTo(1032, 448);
    bctx.moveTo(902, 435); bctx.lineTo(898, 472);
    bctx.moveTo(1018, 435); bctx.lineTo(1022, 472);
    bctx.stroke();

    bctx.lineWidth = 4;
    bctx.beginPath();
    bctx.moveTo(790, 825); bctx.lineTo(1130, 825);
    bctx.moveTo(818, 862); bctx.lineTo(1102, 862);
    bctx.stroke();
  }

  function init() {
    canvas = document.getElementById('stadium-canvas');
    if (canvas) ctx = canvas.getContext('2d');
    if (!bgCanvas) buildStaticBackground();
  }

  function setActive(active) {
    isActive = Boolean(active);
    if (isActive && !rafId) {
      if (!canvas) init();
      loop();
    } else if (!isActive && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function detectWicketType(text = '') {
    const s = String(text).toLowerCase();
    if (/hit\s*wicket|hit\s*wkt/.test(s)) return { action: 'HIT_WICKET', label: 'HIT WICKET!' };
    if (/run\s*out|runout/.test(s)) return { action: 'RUN_OUT', label: 'RUN OUT!' };
    if (/caught|catch|c\s+&|c\s+[a-z]/.test(s)) return { action: 'CAUGHT', label: 'CAUGHT OUT!' };
    if (/lbw/.test(s)) return { action: 'LBW', label: 'OUT! LBW' };
    if (/stump/.test(s)) return { action: 'STUMPED', label: 'STUMPED OUT!' };
    if (/bowled/.test(s)) return { action: 'BOWLED', label: 'CLEAN BOWLED!' };
    return { action: 'BOWLED', label: 'WICKET!' };
  }

  function isWicketAction(act) {
    return ['WICKET', 'BOWLED', 'CAUGHT', 'HIT_WICKET', 'LBW', 'RUN_OUT', 'STUMPED'].includes(act);
  }

  function triggerBall(payload) {
    let rawAction = typeof payload === 'string' ? payload : payload.action || payload.type || 'DOT';
    let label = (typeof payload === 'object' && (payload.label || payload.title)) || rawAction;
    const hintText = typeof payload === 'object' ? `${payload.label || ''} ${payload.subtitle || ''} ${matchData.ballEvent || ''}` : '';

    if (rawAction === 'WICKET') {
      const detected = detectWicketType(hintText);
      rawAction = detected.action;
      if (!payload?.label && !payload?.title) label = detected.label;
    }

    const deg = typeof payload === 'object' && payload.angle !== undefined ? payload.angle : Math.random() * 360;
    const rad = ((deg - 180) * Math.PI) / 180;

    if (rawAction === 'DOT' && anim.phase !== 'ready' && anim.action !== 'DOT') return;

    if (anim.phase === 'runup' && anim.timer < 15) {
      anim.action = rawAction;
      anim.label = label;
      anim.shotAngle = rad;
      return;
    }

    anim.action = rawAction;
    anim.label = label;
    anim.speedKmh = (128 + Math.random() * 17).toFixed(1);
    anim.dotStyle = Math.random() > 0.45 ? 'block' : 'keeper';
    anim.catchSide = Math.sin(rad) >= 0 ? 1 : -1;
    anim.caughtDone = false;
    anim.throwHit = false;
    anim.hitWktDone = false;
    anim.bounced = false;
    anim.phase = 'runup';
    anim.timer = 0;
    anim.ballTrail = [];
    anim.sparks = [];
    anim.rings = [];
    anim.stumpsBroken = false;
    anim.stumpPieces = [];
    anim.shotAngle = rad;
  }

  function updateState(state) {
    const m = state.match || {};
    const batsmen = m.batsmen || [];
    const striker = batsmen.find((b) => b.onStrike || String(b.name).includes('*')) || batsmen[0] || {};
    const nonStriker = batsmen.find((b) => b !== striker) || batsmen[1] || {};

    const customColors = state.customColors || {};
    const primary = getComputedStyle(document.documentElement).getPropertyValue('--team-primary').trim() || '#0284c7';
    const isReddish = /#e11d48|#dc2626|#991b1b/i.test(primary);

    const batColor = customColors.bat || primary;
    const bowlColor = customColors.bowl || (isReddish ? '#0284c7' : '#e11d48');

    const curRuns = Number(m.runs) || 0;
    const curWickets = Number(m.wickets) || 0;
    const curOvers = String(m.overs || '0.0');
    const curBallEv = String(m.ballEvent || '').trim();
    const sig = `${curRuns}-${curWickets}-${curOvers}`;

    if (lastScoreSig) {
      const diff = curRuns - (lastRuns ?? curRuns);
      if (sig !== lastScoreSig) {
        if (curWickets > (lastWickets ?? curWickets)) {
          const wkt = detectWicketType(`${curBallEv} ${m.lastWicket || ''} ${m.commentary || ''}`);
          triggerBall(wkt);
        } else if (diff === 6) {
          triggerBall({ action: 'SIX', label: 'MAXIMUM SIX!' });
        } else if (diff === 4) {
          triggerBall({ action: 'FOUR', label: 'CRACKING FOUR!' });
        } else if (/wide|wd/i.test(curBallEv)) {
          triggerBall({ action: 'WIDE', label: 'WIDE BALL' });
        } else if (diff > 0 && diff <= 3) {
          triggerBall({ action: `RUN_${diff}`, label: `+${diff} RUN${diff > 1 ? 'S' : ''}` });
        } else if (curOvers !== lastOvers) {
          triggerBall({ action: 'DOT', label: 'DOT BALL • 0' });
        }
      } else if (curBallEv && curBallEv !== lastBallEvent) {
        const ev = curBallEv.toUpperCase();
        if (ev === '0' || /^DOT$/.test(ev)) {
          triggerBall({ action: 'DOT', label: 'DOT BALL • 0' });
        } else if (/STOP|ABORT|DEAD/.test(ev)) {
          triggerBall({ action: 'BOWLER_STOPPED', label: 'BOWLER STOPPED' });
        } else if (/^BALL$|BALL CHALU|IN PLAY/.test(ev)) {
          triggerBall({ action: 'BALL_LIVE', label: 'BALL IN PLAY!' });
        } else if (/BOUNCER/.test(ev)) {
          triggerBall({ action: 'BOUNCER', label: 'BOUNCER!' });
        } else if (/UMPIRE|REVIEW|DRS|CHECK/.test(ev)) {
          triggerBall({ action: 'THIRD_UMPIRE', label: 'THIRD UMPIRE' });
        } else if (/^OVER/.test(ev)) {
          triggerBall({ action: 'OVER_END', label: 'OVER COMPLETE' });
        }
      }
    }

    lastScoreSig = sig;
    lastRuns = curRuns;
    lastWickets = curWickets;
    lastOvers = curOvers;
    lastBallEvent = curBallEv;

    matchData = {
      battingTeam: m.battingTeam || 'LIVE',
      runs: curRuns,
      wickets: curWickets,
      overs: curOvers,
      crr: m.crr || '0.00',
      status: m.status || m.title || '',
      ballEvent: curBallEv || 'LIVE',
      striker: {
        name: String(striker.fullName || striker.name || 'Batter 1').replace('*', ''),
        runs: striker.runs ?? '0',
        balls: striker.balls ?? '0'
      },
      nonStriker: {
        name: String(nonStriker.fullName || nonStriker.name || 'Batter 2').replace('*', ''),
        runs: nonStriker.runs ?? '0',
        balls: nonStriker.balls ?? '0'
      },
      bowler: {
        name: m.bowler?.fullName || m.bowler?.name || 'Bowler',
        figures: m.bowler?.figures || '0-0 (0.0)'
      },
      batColor,
      bowlColor,
      ticker: state.channelName || 'LIVE CRICKET'
    };
  }

  function spawnSparks(x, y, color, count = 28) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 7.5;
      anim.sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 2.2, life: 1, color, size: 2.8 + Math.random() * 2.5 });
    }
  }

  function spawnRing(x, y, color, maxR = 48) {
    anim.rings.push({ x, y, r: 6, maxR, color, life: 1 });
  }

  function breakStumps(x, y) {
    anim.stumpsBroken = true;
    anim.shake = 14;
    anim.stumpPieces = [-1, 0, 1].map((idx) => ({
      x: x + idx * 8, y,
      vx: idx * 4.2 + (Math.random() - 0.5) * 4,
      vy: -6 - Math.random() * 5,
      rot: 0, vrot: (Math.random() - 0.5) * 0.38
    }));
    spawnSparks(x, y - 16, '#ef4444', 38);
    spawnSparks(x, y - 16, '#fde047', 22);
    spawnRing(x, y - 16, '#ef4444', 75);
  }

  // ==================== 2. LOOPING MOVING FLOODLIGHT BEAMS ====================
  function drawDynamicFloodlights() {
    const isParty = anim.phase === 'outcome' && (isWicketAction(anim.action) || anim.action === 'SIX' || anim.action === 'FOUR');
    const speed = isParty ? 0.045 : 0.018;
    const swayAmp = isParty ? 290 : 175;

    let tint = 'rgba(186, 230, 253, 0.20)';
    let midTint = 'rgba(56, 189, 248, 0.06)';
    if (isParty) {
      if (isWicketAction(anim.action)) {
        tint = 'rgba(254, 202, 202, 0.28)';
        midTint = 'rgba(239, 68, 68, 0.09)';
      } else if (anim.action === 'SIX') {
        tint = 'rgba(233, 213, 255, 0.28)';
        midTint = 'rgba(168, 85, 247, 0.09)';
      } else if (anim.action === 'FOUR') {
        tint = 'rgba(186, 230, 253, 0.28)';
        midTint = 'rgba(14, 165, 233, 0.09)';
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    TOWERS.forEach((tx, idx) => {
      const sway = Math.sin(t * speed + idx * 1.55) * swayAmp;
      const targetX = 960 + (idx < 2 ? -220 : 220) + sway;
      const targetY = 720 + Math.cos(t * speed * 0.8 + idx) * 40;

      // Sweeping Volumetric Light Cone
      const beam = ctx.createLinearGradient(tx, 86, targetX, targetY);
      beam.addColorStop(0, tint);
      beam.addColorStop(0.5, midTint);
      beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(tx - 32, 100);
      ctx.lineTo(tx + 32, 100);
      ctx.lineTo(targetX + 270, targetY);
      ctx.lineTo(targetX - 270, targetY);
      ctx.closePath();
      ctx.fill();

      // Glowing Lens Flare Halo on Tower Head
      const flare = ctx.createRadialGradient(tx, 86, 6, tx, 86, isParty ? 95 : 70);
      flare.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      flare.addColorStop(0.35, tint);
      flare.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(tx, 86, isParty ? 95 : 70, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  function drawJumbotron() {
    const isBig = anim.phase === 'outcome' && (isWicketAction(anim.action) || ['FOUR', 'SIX', 'THIRD_UMPIRE'].includes(anim.action));
    const screenBg = isBig && isWicketAction(anim.action) ? '#991b1b'
      : isBig && anim.action === 'SIX' ? '#6d28d9'
      : isBig && anim.action === 'FOUR' ? '#0369a1'
      : '#020617';

    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = isBig ? '#fde047' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(805, 138, 310, 86, 10); ctx.fill(); ctx.stroke();

    ctx.fillStyle = screenBg;
    ctx.beginPath(); ctx.roundRect(813, 146, 294, 70, 6); ctx.fill();

    ctx.textAlign = 'center';
    if (isBig) {
      ctx.fillStyle = '#fde047';
      ctx.font = '900 34px Chakra Petch, Inter, sans-serif';
      ctx.fillText(String(anim.label).toUpperCase().slice(0, 14), 960, 193);
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 14px Inter, sans-serif';
      ctx.fillText(`${matchData.battingTeam} LIVE`, 960, 168);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 32px Chakra Petch, Inter, sans-serif';
      ctx.fillText(`${matchData.runs}/${matchData.wickets} (${matchData.overs})`, 960, 203);
    }
    ctx.restore();
  }

  function drawDynamicPerimeterAndFlashes() {
    let ledColor = '#0284c7';
    if (anim.phase === 'outcome') {
      if (isWicketAction(anim.action)) ledColor = t % 12 < 6 ? '#ef4444' : '#fde047';
      else if (anim.action === 'SIX') ledColor = t % 10 < 5 ? '#a855f7' : '#f472b6';
      else if (anim.action === 'FOUR') ledColor = '#38bdf8';
    }
    ctx.strokeStyle = ledColor;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.ellipse(960, 495, 920, 125, 0, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();

    ctx.strokeStyle = anim.phase === 'outcome' && anim.action === 'FOUR' ? '#38bdf8' : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = anim.phase === 'outcome' && anim.action === 'FOUR' ? 8 : 5;
    ctx.beginPath();
    ctx.ellipse(960, 645, 860, 225, 0, 0, Math.PI * 2);
    ctx.stroke();

    const excited = anim.phase === 'outcome' && (['FOUR', 'SIX'].includes(anim.action) || isWicketAction(anim.action));
    const mod = excited ? 22 : 90;
    ctx.fillStyle = '#ffffff';
    flashSpots.forEach((f) => {
      if ((t + f.offset) % mod < 3) {
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.arc(f.x, f.y, excited ? 3.8 : 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  function drawStumps(cx, cy, scale, broken = false) {
    if (broken && anim.stumpPieces.length) {
      anim.stumpPieces.forEach((p) => {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 14;
        ctx.fillRect(-2.8 * scale, -22 * scale, 5.6 * scale, 44 * scale);
        ctx.restore();
      });
      return;
    }
    ctx.fillStyle = '#fef08a';
    [-1, 0, 1].forEach((o) => ctx.fillRect(cx + o * 10 * scale - 2.5 * scale, cy - 46 * scale, 5 * scale, 46 * scale));
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(cx - 12 * scale, cy - 49 * scale, 24 * scale, 3.8 * scale);
  }

  function drawUmpire(x, y, scale) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(0, 6, 20, 6, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-10, -34, 8, 36);
    ctx.fillRect(2, -34, 8, 36);

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.roundRect(-14, -70, 28, 38, 6); ctx.fill();
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-4, -70, 8, 12);

    ctx.fillStyle = '#e2a77f';
    ctx.beginPath(); ctx.arc(0, -83, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.ellipse(0, -90, 19, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-10, -98, 20, 9);

    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    const isOutcome = anim.phase === 'outcome';
    if (isOutcome && isWicketAction(anim.action)) {
      ctx.beginPath(); ctx.moveTo(12, -62); ctx.lineTo(14, -104); ctx.stroke();
      ctx.fillStyle = '#e2a77f'; ctx.beginPath(); ctx.arc(14, -106, 4, 0, Math.PI * 2); ctx.fill();
    } else if (isOutcome && anim.action === 'SIX') {
      ctx.beginPath();
      ctx.moveTo(-12, -62); ctx.lineTo(-18, -102);
      ctx.moveTo(12, -62); ctx.lineTo(18, -102);
      ctx.stroke();
    } else if (isOutcome && anim.action === 'WIDE') {
      ctx.beginPath();
      ctx.moveTo(-12, -60); ctx.lineTo(-42, -60);
      ctx.moveTo(12, -60); ctx.lineTo(42, -60);
      ctx.stroke();
    } else if (isOutcome && anim.action === 'FOUR') {
      const wave = Math.sin(t * 0.45) * 20;
      ctx.beginPath(); ctx.moveTo(12, -60); ctx.lineTo(14 + wave, -48); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-13, -62); ctx.lineTo(-16, -38);
      ctx.moveTo(13, -62); ctx.lineTo(16, -38);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawUmpireSignboardOverlay(totalFrames) {
    if (anim.phase !== 'outcome') return;

    const act = anim.action;
    const isWkt = isWicketAction(act);
    const showFor = isWkt || ['FOUR', 'SIX', 'WIDE', 'NOBALL', 'THIRD_UMPIRE'].includes(act);
    if (!showFor) return;

    const startF = 22;
    const endF = totalFrames - 4;
    if (anim.timer < startF || anim.timer > endF) return;

    const elapsed = anim.timer - startF;
    const remaining = endF - anim.timer;

    let zoom = 1;
    let alpha = 1;
    if (elapsed < 16) {
      const k = elapsed / 16;
      zoom = 1 - Math.pow(1 - k, 3) + Math.sin(k * Math.PI) * 0.14;
      alpha = Math.min(k * 1.6, 1);
    } else if (remaining < 14) {
      const k = remaining / 14;
      zoom = k * k;
      alpha = k;
    }

    const boardText =
      act === 'CAUGHT' ? 'CAUGHT OUT!'
      : act === 'BOWLED' ? 'BOWLED!'
      : act === 'LBW' ? 'OUT! LBW'
      : act === 'RUN_OUT' ? 'RUN OUT!'
      : act === 'HIT_WICKET' ? 'HIT WICKET!'
      : act === 'STUMPED' ? 'STUMPED!'
      : isWkt ? 'OUT!'
      : act === 'SIX' ? 'MAXIMUM 6!'
      : act === 'FOUR' ? 'FOUR! 4'
      : act === 'WIDE' ? 'WIDE BALL'
      : act === 'NOBALL' ? 'NO BALL!'
      : '3RD UMPIRE';

    const boardBg = isWkt ? '#dc2626'
      : act === 'SIX' ? '#7c3aed'
      : act === 'FOUR' ? '#0284c7'
      : '#ca8a04';

    const wave = Math.sin(t * 0.22) * 0.04;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(310, 915);
    ctx.scale(zoom, zoom);

    const halo = ctx.createRadialGradient(0, -140, 20, 0, -140, 220);
    halo.addColorStop(0, isWkt ? 'rgba(239,68,68,0.42)' : act === 'SIX' ? 'rgba(168,85,247,0.42)' : 'rgba(56,189,248,0.42)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, -140, 220, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#f1f5f9'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-52, -145, 104, 145, [28, 28, 8, 8]); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#0284c7';
    ctx.beginPath(); ctx.moveTo(-22, -145); ctx.lineTo(22, -145); ctx.lineTo(0, -112); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#e2a77f';
    ctx.beginPath(); ctx.arc(0, -182, 34, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(-11, -185, 3.5, 0, Math.PI * 2); ctx.arc(11, -185, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -176, 10, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();

    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, -206, 56, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-30, -230, 60, 26, [14, 14, 4, 4]); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0284c7'; ctx.fillRect(-30, -212, 60, 6);

    ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = 18; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-46, -120); ctx.lineTo(-92, -235);
    ctx.moveTo(46, -120); ctx.lineTo(92, -235);
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -285);
    ctx.rotate(wave);

    ctx.fillStyle = '#b45309';
    ctx.fillRect(-98, 25, 10, 36);
    ctx.fillRect(88, 25, 10, 36);

    ctx.fillStyle = boardBg; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 5;
    ctx.shadowColor = boardBg; ctx.shadowBlur = 24;
    ctx.beginPath(); ctx.roundRect(-165, -52, 330, 96, 16); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Chakra Petch, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(boardText, 0, 12);

    ctx.fillStyle = '#e2a77f';
    ctx.beginPath(); ctx.arc(-93, 42, 11, 0, Math.PI * 2); ctx.arc(93, 42, 11, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  // ==================== 3. PREMIUM 3D-SHADED ARTICULATED PLAYER ====================
  function drawPlayer(x, y, scale, jerseyColor, role, swing = 0, running = false, armsUp = false) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);

    // Soft Ground Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath(); ctx.ellipse(0, 6, 25, 8, 0, 0, Math.PI * 2); ctx.fill();

    const legStride = running ? Math.sin(t * 0.55) * 14 : 0;
    const isLightJersey = /^#f|^#e|#fff/i.test(jerseyColor);
    const strokeOutline = isLightJersey ? 'rgba(15, 23, 42, 0.48)' : 'rgba(255, 255, 255, 0.25)';

    // Athletic Spikes / Shoes
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(-14, -3 + legStride * 0.35, 12, 6, 2);
    ctx.roundRect(2, -3 - legStride * 0.35, 12, 6, 2);
    ctx.fill();

    // Legs / Batting Pads with Straps
    ctx.fillStyle = role === 'batter' ? '#f8fafc' : jerseyColor;
    ctx.beginPath();
    ctx.roundRect(-13, -37, 11, 36 + legStride * 0.4, 3.5);
    ctx.roundRect(2, -37, 11, 36 - legStride * 0.4, 3.5);
    ctx.fill();
    ctx.strokeStyle = strokeOutline; ctx.lineWidth = 1; ctx.stroke();

    if (role === 'batter') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-13, -24, 11, 3.5);
      ctx.fillRect(2, -24, 11, 3.5);
      ctx.fillRect(-13, -13, 11, 2.5);
      ctx.fillRect(2, -13, 11, 2.5);
    }

    // Sleeves / Shoulders
    ctx.fillStyle = jerseyColor;
    ctx.beginPath();
    ctx.roundRect(-21, -74, 42, 16, 7);
    ctx.fill();

    // 3D Shaded Jersey Torso
    ctx.fillStyle = jerseyColor;
    ctx.beginPath(); ctx.roundRect(-17, -76, 34, 43, 9); ctx.fill();

    // 3D Cylindrical Lighting Overlay
    const torsoLight = ctx.createLinearGradient(-17, 0, 17, 0);
    torsoLight.addColorStop(0, 'rgba(0,0,0,0.22)');
    torsoLight.addColorStop(0.45, 'rgba(255,255,255,0.18)');
    torsoLight.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = torsoLight;
    ctx.beginPath(); ctx.roundRect(-17, -76, 34, 43, 9); ctx.fill();
    ctx.strokeStyle = strokeOutline; ctx.lineWidth = 1.2; ctx.stroke();

    // Chest Accent Band & V-Neck Collar
    ctx.fillStyle = isLightJersey ? 'rgba(2, 132, 199, 0.28)' : 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(-17, -56, 34, 7);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.moveTo(-6, -76); ctx.lineTo(6, -76); ctx.lineTo(0, -68); ctx.closePath(); ctx.fill();

    // Head / Helmet / Cap
    ctx.fillStyle = role === 'batter' ? jerseyColor : '#e2a77f';
    ctx.beginPath(); ctx.arc(0, -90, 13.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = strokeOutline; ctx.lineWidth = 1; ctx.stroke();

    if (role === 'batter') {
      ctx.fillStyle = '#0f172a'; ctx.fillRect(-11, -93, 22, 4.5); // Visor Peak
      ctx.fillStyle = '#e2e8f0'; ctx.fillRect(-8, -87, 16, 6);    // Steel Grill
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(-4, -96, 4, 0, Math.PI * 2); ctx.fill(); // Helmet Gloss
    } else {
      // Fielder / Bowler Athletic Cap
      ctx.fillStyle = jerseyColor;
      ctx.beginPath(); ctx.arc(0, -93, 13.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-11, -94, 22, 3);
    }

    // Arms / Bat / Gloves
    if (armsUp) {
      ctx.strokeStyle = jerseyColor; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, -66); ctx.lineTo(-25, -102);
      ctx.moveTo(16, -66); ctx.lineTo(25, -102);
      ctx.stroke();
      ctx.fillStyle = '#e2a77f';
      ctx.beginPath(); ctx.arc(-25, -104, 4.5, 0, Math.PI * 2); ctx.arc(25, -104, 4.5, 0, Math.PI * 2); ctx.fill();
    } else if (role === 'batter') {
      ctx.save(); ctx.translate(14, -54); ctx.rotate(swing);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -10, 5.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a'; ctx.fillRect(-2.3, -18, 4.6, 18); // Grip
      ctx.fillStyle = '#fde68a'; ctx.fillRect(-6, 0, 12, 46);      // Willow Blade
      ctx.fillStyle = '#d97706'; ctx.fillRect(-1.5, 2, 3, 41);     // Bat Spine
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-5, 2, 2, 41); // Edge Highlight
      ctx.restore();
    } else if (role === 'bowler') {
      ctx.save(); ctx.translate(17, -65); ctx.rotate(swing);
      ctx.strokeStyle = '#e2a77f'; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -36); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-4, -10, 8, 4); // Wristband
      ctx.restore();
    }
    ctx.restore();
  }

  function drawNameTag(x, y, label, title, sub, accent) {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 11, 22, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x - 140, y - 35, 280, 70, 12); ctx.fill(); ctx.stroke();

    ctx.fillStyle = accent; ctx.font = '800 12px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x, y - 14);
    ctx.fillStyle = '#f8fafc'; ctx.font = '800 21px Inter, sans-serif';
    ctx.fillText(title.slice(0, 18), x, y + 9);
    ctx.fillStyle = '#fde047'; ctx.font = '800 16px Chakra Petch, Inter, sans-serif';
    ctx.fillText(sub, x, y + 28);
    ctx.restore();
  }

  function drawStatusPill() {
    const isReady = anim.phase === 'ready';
    const pulseDot = (Math.sin(t * 0.1) + 1) * 0.5;
    const txt = isReady ? `LIVE • LAST BALL: ${matchData.ballEvent || 'READY'}` : anim.label;
    const bg = !isReady && isWicketAction(anim.action) ? '#dc2626'
      : !isReady && anim.action === 'SIX' ? '#7c3aed'
      : !isReady && anim.action === 'FOUR' ? '#0284c7'
      : !isReady && anim.action.startsWith('RUN_') ? '#ca8a04'
      : !isReady && anim.action === 'DOT' ? '#334155'
      : 'rgba(15, 23, 42, 0.92)';

    ctx.save();
    ctx.fillStyle = bg;
    ctx.strokeStyle = isReady ? 'rgba(56, 189, 248, 0.75)' : '#fde047';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(700, 32, 520, 56, 28); ctx.fill(); ctx.stroke();

    ctx.fillStyle = isReady ? `rgba(74, 222, 128, ${0.4 + pulseDot * 0.6})` : '#fde047';
    ctx.beginPath(); ctx.arc(734, 60, 7.5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 23px Chakra Petch, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(txt).toUpperCase().slice(0, 28), 972, 68);
    ctx.restore();
  }

  function drawSpeedGun() {
    if (anim.phase !== 'delivery' && anim.phase !== 'outcome') return;
    if (['THIRD_UMPIRE', 'OVER_END', 'BOWLER_STOPPED'].includes(anim.action)) return;

    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(540, 788, 175, 48, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#38bdf8'; ctx.font = '800 11px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('DELIVERY SPEED', 627, 806);
    ctx.fillStyle = '#fde047'; ctx.font = '900 21px Chakra Petch, Inter, sans-serif';
    ctx.fillText(`${anim.speedKmh} KM/H`, 627, 829);
    ctx.restore();
  }

  function drawBottomHud() {
    ctx.fillStyle = 'rgba(6, 11, 24, 0.95)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(60, 944, 1800, 94, 16); ctx.fill(); ctx.stroke();

    ctx.fillStyle = matchData.batColor;
    ctx.beginPath(); ctx.roundRect(60, 944, 370, 94, [16, 0, 0, 16]); ctx.fill();

    const isLight = /^#f|^#e|#fff/i.test(matchData.batColor);
    const scoreTxtCol = isLight ? '#090d16' : '#ffffff';

    ctx.fillStyle = scoreTxtCol; ctx.font = '900 22px Inter, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(matchData.battingTeam, 92, 978);
    ctx.font = '900 48px Chakra Petch, Inter, sans-serif';
    ctx.fillText(`${matchData.runs}/${matchData.wickets}`, 92, 1026);
    ctx.font = '800 21px Inter, sans-serif';
    ctx.fillText(`(${matchData.overs} ov)`, 282, 1022);

    ctx.fillStyle = '#fde047'; ctx.font = '800 25px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(matchData.status.slice(0, 62), 1025, 986);
    ctx.fillStyle = '#cbd5e1'; ctx.font = '700 19px Inter, sans-serif';
    ctx.fillText(`CRR: ${matchData.crr}  •  Non-Striker: ${matchData.nonStriker.name} ${matchData.nonStriker.runs}(${matchData.nonStriker.balls})`, 1025, 1022);

    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(1658, 991, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.font = '900 21px Inter, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(matchData.ticker.slice(0, 16), 1678, 998);
  }

  function updateAndDrawScene() {
    ctx.save();

    // Camera Shake
    if (anim.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * anim.shake, (Math.random() - 0.5) * anim.shake);
      anim.shake *= 0.88;
    } else {
      anim.shake = 0;
    }

    // Smooth Broadcast Camera Zoom-In / Zoom-Out on Big Events (Independent of shake)
    const isBigOutcome =
      anim.phase === 'outcome' &&
      (isWicketAction(anim.action) || ['FOUR', 'SIX'].includes(anim.action));
    if (isBigOutcome) {
      const zp = Math.min(anim.timer / 95, 1);
      const camZoom = 1 + Math.sin(zp * Math.PI) * 0.075;
      ctx.translate(960, 560);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-960, -560);
    }

    ctx.drawImage(bgCanvas, 0, 0);
    drawDynamicFloodlights();
    drawJumbotron();
    drawDynamicPerimeterAndFlashes();

    const breathe = Math.sin(t * 0.09);
    const fShift = Math.sin(t * 0.04) * 5;

    let bowlerY = 922 + breathe * 3.5;
    let bowlerArm = 0.25 + Math.sin(t * 0.07) * 0.22;
    let bowlerRunning = false;

    let batterX = 935, batterY = 476, batterScale = 0.95;
    let batterSwing = 0.22 + Math.sin(t * 0.11) * 0.14;
    let batterRunning = false;

    let nonStrikerX = 835, nonStrikerY = 800 + Math.cos(t * 0.08) * 2, nonStrikerScale = 1.35;
    let keeperX = 960, keeperY = 425 + breathe * 1.5, keeperArmsUp = false;
    let leftFieldX = 610 + fShift, leftFieldY = 560, leftFieldArmsUp = false;
    let rightFieldX = 1310 - fShift, rightFieldY = 560, rightFieldArmsUp = false;

    let ball = null;
    let ballShadow = null;
    let pitchBadgeText = '';

    if (anim.phase !== 'ready') anim.timer++;

    if (anim.phase === 'runup') {
      if (anim.action === 'THIRD_UMPIRE' || anim.action === 'OVER_END') {
        anim.phase = 'outcome'; anim.timer = 0;
      } else if (anim.action === 'BOWLER_STOPPED') {
        const p = Math.min(anim.timer / 30, 1);
        bowlerY = 925 - p * 48;
        bowlerArm = p * 1.2;
        bowlerRunning = p < 0.85;
        if (p >= 1) { anim.phase = 'outcome'; anim.timer = 0; }
      } else {
        const p = Math.min(anim.timer / 38, 1);
        bowlerY = 925 - p * 110;
        bowlerArm = p * Math.PI * 2;
        bowlerRunning = true;
        if (p >= 1) { anim.phase = 'delivery'; anim.timer = 0; anim.ballTrail = []; anim.bounced = false; }
      }
    } else if (anim.phase === 'delivery') {
      bowlerY = 815;
      const p = Math.min(anim.timer / 26, 1);
      bowlerArm = Math.PI * 2 + p * 0.9;
      const targetX = anim.action === 'WIDE' ? 1055 : 960;
      const bx = 975 + (targetX - 975) * p;
      const by = 730 + (465 - 730) * p;
      const arc = p < 0.65 ? Math.sin((p / 0.65) * Math.PI) * -28 : Math.sin(((p - 0.65) / 0.35) * Math.PI) * -22;
      ball = { x: bx, y: by + arc, r: 9 - p * 4, color: '#ffffff' };
      ballShadow = { x: bx, y: by + 4, r: 7 - p * 2.5 };

      if (p >= 0.65 && !anim.bounced) {
        anim.bounced = true;
        spawnRing(bx, by, 'rgba(255, 255, 255, 0.85)', 24);
      }

      if (p > 0.55) batterSwing = -1.25 * ((p - 0.55) / 0.45);
      if (p >= 1) {
        anim.phase = 'outcome'; anim.timer = 0;
        if (anim.action === 'BOWLED' || anim.action === 'WICKET') {
          breakStumps(960, 448);
        } else if (anim.action === 'LBW') {
          anim.shake = 10;
          spawnRing(942, 466, '#ef4444', 65);
          spawnRing(942, 466, '#fde047', 42);
          spawnSparks(942, 466, '#ef4444', 24);
        } else if (anim.action === 'DOT') {
          if (anim.dotStyle === 'block') spawnRing(952, 468, '#cbd5e1', 34);
        } else if (anim.action === 'SIX') {
          anim.shake = 10;
          spawnSparks(960, 465, '#c084fc', 34);
        } else if (anim.action === 'FOUR') {
          spawnSparks(960, 465, '#38bdf8', 26);
        }
      }
    } else if (anim.phase === 'outcome') {
      bowlerY = 815;
      const isRun = anim.action.startsWith('RUN_');
      const runCount = isRun ? (Number(anim.action.split('_')[1]) || 1) : 1;
      const totalFrames = isRun ? (runCount === 3 ? 155 : runCount === 2 ? 125 : 95)
        : ['CAUGHT', 'RUN_OUT', 'HIT_WICKET'].includes(anim.action) ? 115 : 95;
      const p = Math.min(anim.timer / totalFrames, 1);

      batterSwing = anim.action === 'WIDE' ? -0.2 : anim.action === 'DOT' ? 0.55 : 1.5;

      if (anim.action === 'DOT') {
        pitchBadgeText = 'DOT BALL • 0';
        if (anim.dotStyle === 'block') {
          const d = Math.min(p * 1.4, 1);
          const bx = 960 + Math.sin(anim.shotAngle) * 105 * d;
          const by = 468 + d * 115;
          const bounce = Math.abs(Math.sin(d * Math.PI * 2.5)) * (1 - d) * -14;
          ball = { x: bx, y: by + bounce, r: 5.5, color: '#e2e8f0' };
          ballShadow = { x: bx, y: by + 3, r: 5 };
        } else {
          batterSwing = 0.9;
          const d = Math.min(p * 3.2, 1);
          ball = { x: 960, y: 465 + (408 - 465) * d, r: 5, color: '#ffffff' };
          if (anim.timer === 28) spawnRing(960, 408, '#94a3b8', 30);
        }
      } else if (anim.action === 'FOUR') {
        const d = Math.min(p * 1.45, 1);
        const bx = 960 + Math.sin(anim.shotAngle) * 790 * d;
        const by = 465 + Math.cos(anim.shotAngle) * 215 * d;
        ball = { x: bx, y: by, r: 6.5, color: '#38bdf8' };
        ballShadow = { x: bx, y: by + 4, r: 6 };
      } else if (anim.action === 'SIX') {
        const d = Math.min(p * 1.25, 1);
        const bx = 960 + Math.sin(anim.shotAngle) * 860 * d;
        const groundY = 465 + Math.cos(anim.shotAngle) * 240 * d;
        const by = 465 - Math.sin(d * Math.PI) * 380 - d * 160;
        ball = { x: bx, y: by, r: 7 + Math.sin(d * Math.PI) * 5, color: '#e879f9' };
        ballShadow = { x: bx, y: groundY, r: 9 - Math.sin(d * Math.PI) * 4 };
        if (anim.timer === 50) spawnSparks(bx, by, '#fde047', 42);
      } else if (anim.action === 'WIDE') {
        pitchBadgeText = 'WIDE BALL';
        const d = Math.min(p * 1.5, 1);
        ball = { x: 1055 + d * 35, y: 465 - d * 45, r: 5, color: '#facc15' };
      } else if (isRun) {
        pitchBadgeText = `+${runCount} RUN${runCount > 1 ? 'S' : ''}`;
        const d = Math.min(p * 1.3, 1);
        const bx = 960 + Math.sin(anim.shotAngle) * 480 * d;
        const by = 465 + Math.cos(anim.shotAngle) * 175 * d;
        ball = { x: bx, y: by, r: 6, color: '#facc15' };
        ballShadow = { x: bx, y: by + 4, r: 5 };

        const clamped = Math.min(p * 1.12, 1);
        const progress = 0.5 - 0.5 * Math.cos(clamped * Math.PI * runCount);
        batterRunning = clamped < 0.98;
        batterSwing = 0.7;

        batterX = 995 + (1055 - 995) * progress;
        batterY = 476 + (800 - 476) * progress;
        batterScale = 0.95 + (1.35 - 0.95) * progress;

        nonStrikerX = 845 + (910 - 845) * progress;
        nonStrikerY = 800 + (476 - 800) * progress;
        nonStrikerScale = 1.35 + (0.95 - 1.35) * progress;
      } else if (anim.action === 'CAUGHT') {
        pitchBadgeText = 'CAUGHT OUT!';
        const fx = anim.catchSide > 0 ? 1270 : 650;
        const fy = 550;
        const catchP = Math.min(p / 0.68, 1);
        const jump = catchP > 0.8 ? Math.sin(((catchP - 0.8) / 0.2) * Math.PI) * -28 : 0;

        if (anim.catchSide > 0) {
          rightFieldX = 1310 + (fx - 1310) * catchP;
          rightFieldY = 560 + (fy - 560) * catchP + jump;
          rightFieldArmsUp = catchP >= 0.92;
        } else {
          leftFieldX = 610 + (fx - 610) * catchP;
          leftFieldY = 560 + (fy - 560) * catchP + jump;
          leftFieldArmsUp = catchP >= 0.92;
        }

        if (catchP < 1) {
          const bx = 960 + (fx - 960) * catchP;
          const groundY = 465 + (fy - 465) * catchP;
          const by = 465 + (fy - 52 - 465) * catchP - Math.sin(catchP * Math.PI) * 230;
          ball = { x: bx, y: by, r: 6 + Math.sin(catchP * Math.PI) * 3.5, color: '#f87171' };
          ballShadow = { x: bx, y: groundY, r: 8 - Math.sin(catchP * Math.PI) * 3.5 };
        } else {
          ball = { x: fx, y: fy - 62, r: 6, color: '#fde047' };
          if (!anim.caughtDone) {
            anim.caughtDone = true;
            anim.shake = 10;
            spawnSparks(fx, fy - 58, '#ef4444', 34);
            spawnSparks(fx, fy - 58, '#fde047', 20);
            spawnRing(fx, fy - 58, '#ef4444', 65);
          }
        }
      } else if (anim.action === 'HIT_WICKET') {
        pitchBadgeText = 'HIT WICKET!';
        const stepP = Math.min(p / 0.25, 1);
        batterX = 935 + (954 - 935) * stepP;
        batterY = 476 + (458 - 476) * stepP;
        batterSwing = -2.1 * stepP;
        if (stepP >= 0.85 && !anim.hitWktDone) {
          anim.hitWktDone = true;
          breakStumps(960, 448);
        }
      } else if (anim.action === 'LBW') {
        pitchBadgeText = 'OUT! LBW';
        batterSwing = -0.35;
        ball = { x: 942, y: 466, r: 6, color: '#ef4444' };
      } else if (anim.action === 'STUMPED') {
        pitchBadgeText = 'STUMPED!';
        batterY = 502;
        batterSwing = 1.4;
        const kp = Math.min(p / 0.32, 1);
        keeperY = 425 + (442 - 425) * kp;
        if (kp < 1) {
          ball = { x: 960, y: 465 + (440 - 465) * kp, r: 5.5, color: '#ffffff' };
        } else if (!anim.stumpsBroken) {
          breakStumps(960, 448);
          keeperArmsUp = true;
        } else {
          keeperArmsUp = true;
        }
      } else if (anim.action === 'RUN_OUT') {
        pitchBadgeText = 'RUN OUT!';
        const runP = Math.min(p * 1.15, 0.72);
        batterRunning = p < 0.72;
        batterX = 995 + (1040 - 995) * runP;
        batterY = 476 + (740 - 476) * runP;
        batterScale = 0.95 + (1.28 - 0.95) * runP;

        if (p < 0.38) {
          const d = p / 0.38;
          ball = { x: 960 + (1290 - 960) * d, y: 465 + (555 - 465) * d, r: 5.8, color: '#ffffff' };
        } else if (p < 0.68) {
          const d = (p - 0.38) / 0.3;
          ball = { x: 1290 + (960 - 1290) * d, y: 555 + (448 - 555) * d, r: 6.2, color: '#ef4444' };
        } else if (!anim.throwHit) {
          anim.throwHit = true;
          breakStumps(960, 448);
          rightFieldArmsUp = true;
        } else {
          rightFieldArmsUp = true;
        }
      } else if (anim.action === 'BOWLED' || anim.action === 'WICKET') {
        pitchBadgeText = 'CLEAN BOWLED!';
        batterSwing = -0.35;
      } else if (anim.action === 'BALL_LIVE') {
        pitchBadgeText = 'BALL IN PLAY!';
        const d = Math.min(p * 1.8, 1);
        ball = { x: 960, y: 465 - d * 45, r: 5, color: '#38bdf8' };
      } else if (anim.action === 'BOWLER_STOPPED') {
        pitchBadgeText = 'BOWLER STOPPED';
        bowlerY = 877 + p * 48;
        bowlerArm = 0.2;
      } else if (anim.action === 'BOUNCER') {
        pitchBadgeText = 'BOUNCER!';
        batterY = 486;
        batterSwing = -0.9;
        const d = Math.min(p * 1.5, 1);
        ball = { x: 960, y: 465 - d * 125, r: 5.5, color: '#facc15' };
      } else if (anim.action === 'THIRD_UMPIRE') {
        pitchBadgeText = 'THIRD UMPIRE';
        if (anim.timer % 25 === 0) spawnRing(960, 452, '#ef4444', 95);
      } else if (anim.action === 'OVER_END') {
        pitchBadgeText = 'OVER COMPLETE';
        leftFieldX = 610 + Math.sin(p * Math.PI) * 70;
        rightFieldX = 1310 - Math.sin(p * Math.PI) * 70;
      }

      if (anim.stumpsBroken) {
        anim.stumpPieces.forEach((sp) => { sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.35; sp.rot += sp.vrot; });
      }

      if (p >= 1) {
        anim.phase = 'ready';
        anim.timer = 0;
        anim.stumpsBroken = false;
        anim.ballTrail = [];
      }
    }

    // Ring Fielders
    drawPlayer(leftFieldX, leftFieldY, 0.72, matchData.bowlColor, 'keeper', 0, false, leftFieldArmsUp);
    drawPlayer(rightFieldX, rightFieldY, 0.72, matchData.bowlColor, 'keeper', 0, false, rightFieldArmsUp);

    // Wicketkeeper + Batter Stumps
    drawPlayer(keeperX, keeperY, 0.72, matchData.bowlColor, 'keeper', 0, false, keeperArmsUp);
    drawStumps(960, 452, 0.9, anim.stumpsBroken);

    // Batters in 3D Depth Order
    if (batterY < nonStrikerY) {
      drawPlayer(batterX, batterY, batterScale, matchData.batColor, 'batter', batterSwing, batterRunning);
      drawPlayer(nonStrikerX, nonStrikerY, nonStrikerScale, matchData.batColor, 'batter', 0.4, batterRunning);
    } else {
      drawPlayer(nonStrikerX, nonStrikerY, nonStrikerScale, matchData.batColor, 'batter', 0.4, batterRunning);
      drawPlayer(batterX, batterY, batterScale, matchData.batColor, 'batter', batterSwing, batterRunning);
    }

    // 3D Ground Ball Shadow
    if (ballShadow) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.ellipse(ballShadow.x, ballShadow.y, Math.max(2, ballShadow.r * 1.3), Math.max(1.5, ballShadow.r * 0.5), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ball + Glowing Trail
    if (ball) {
      anim.ballTrail.push({ x: ball.x, y: ball.y, r: ball.r });
      if (anim.ballTrail.length > 14) anim.ballTrail.shift();
      anim.ballTrail.forEach((pt, idx) => {
        ctx.fillStyle = ball.color; ctx.globalAlpha = (idx / anim.ballTrail.length) * 0.65;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (idx / anim.ballTrail.length), 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = ball.color;
      ctx.shadowColor = ball.color;
      ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Umpire standing right behind bowler's stumps
    drawUmpire(926, 845, 1.32);

    // Bowler Stumps + Bowler
    drawStumps(960, 840, 1.45, false);
    drawPlayer(995, bowlerY, 1.45, matchData.bowlColor, 'bowler', bowlerArm, bowlerRunning);

    // Expanding Impact Rings
    anim.rings = anim.rings.filter((r) => r.life > 0);
    anim.rings.forEach((r) => {
      r.r += (r.maxR - r.r) * 0.14;
      r.life -= 0.035;
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(r.life, 0);
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.globalAlpha = 1;

    // Sparks
    anim.sparks = anim.sparks.filter((s) => s.life > 0);
    anim.sparks.forEach((s) => {
      s.x += s.vx; s.y += s.vy; s.vy += 0.12; s.life -= 0.025;
      ctx.fillStyle = s.color; ctx.globalAlpha = Math.max(s.life, 0);
      ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Floating On-Pitch Outcome Callout
    if (pitchBadgeText && anim.phase === 'outcome') {
      ctx.save();
      ctx.fillStyle = isWicketAction(anim.action) ? 'rgba(220, 38, 38, 0.94)'
        : anim.action === 'DOT' ? 'rgba(30, 41, 59, 0.94)'
        : 'rgba(202, 138, 4, 0.94)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(800, 305, 320, 54, 14); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 26px Chakra Petch, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pitchBadgeText, 960, 341);
      ctx.restore();
    }

    ctx.restore();

    drawUmpireSignboardOverlay(
      ['CAUGHT', 'RUN_OUT', 'HIT_WICKET'].includes(anim.action) ? 115 : 95
    );
    drawSpeedGun();
    drawNameTag(1225, 455, '● ON STRIKE', matchData.striker.name, `${matchData.striker.runs} (${matchData.striker.balls})`, '#4ade80');
    drawNameTag(1285, 815, '● BOWLING', matchData.bowler.name, matchData.bowler.figures, '#38bdf8');
    drawStatusPill();
    drawBottomHud();
  }

  function loop() {
    if (!isActive) return;
    t++;
    updateAndDrawScene();
    rafId = requestAnimationFrame(loop);
  }

  return { init, setActive, updateState, triggerAction: triggerBall, triggerBall };
})();







// test3

// // ============================================================
// // ZERO-LAG SCORE-REACTIVE CRICKET STADIUM ENGINE (100% EVENT-DRIVEN)
// // ============================================================
// window.StadiumEngine = (() => {
//   let canvas, ctx;
//   let bgCanvas = null;
//   let isActive = false;
//   let rafId = null;
//   let t = 0;

//   let lastScoreSig = '';
//   let lastRuns = null;
//   let lastWickets = null;
//   let lastOvers = '';

//   let matchData = {
//     battingTeam: 'IND',
//     runs: 0,
//     wickets: 0,
//     overs: '0.0',
//     crr: '0.00',
//     status: 'Live Match',
//     ballEvent: 'LIVE',
//     striker: { name: 'Striker', runs: '0', balls: '0' },
//     nonStriker: { name: 'Non-Striker', runs: '0', balls: '0' },
//     bowler: { name: 'Bowler', figures: '0-0 (0.0)' },
//     batColor: '#0284c7',
//     bowlColor: '#e11d48',
//     ticker: 'LIVE CRICKET'
//   };

//   let anim = {
//     phase: 'ready', // 'ready' | 'runup' | 'delivery' | 'outcome'
//     timer: 0,
//     action: 'DOT',
//     label: 'READY FOR BALL',
//     ballTrail: [],
//     sparks: [],
//     stumpsBroken: false,
//     stumpPieces: [],
//     shotAngle: 0.65
//   };

//   function buildStaticBackground() {
//     bgCanvas = document.createElement('canvas');
//     bgCanvas.width = 1920;
//     bgCanvas.height = 1080;
//     const bctx = bgCanvas.getContext('2d');

//     const sky = bctx.createLinearGradient(0, 0, 0, 480);
//     sky.addColorStop(0, '#020617');
//     sky.addColorStop(0.65, '#0f172a');
//     sky.addColorStop(1, '#1e293b');
//     bctx.fillStyle = sky;
//     bctx.fillRect(0, 0, 1920, 480);

//     [220, 620, 1300, 1700].forEach((tx, idx) => {
//       bctx.strokeStyle = '#334155';
//       bctx.lineWidth = 6;
//       bctx.beginPath();
//       bctx.moveTo(tx, 340);
//       bctx.lineTo(tx, 105);
//       bctx.stroke();

//       bctx.fillStyle = '#f8fafc';
//       bctx.fillRect(tx - 24, 92, 48, 18);

//       const beam = bctx.createRadialGradient(tx, 105, 10, 960, 560, 780);
//       beam.addColorStop(0, 'rgba(224, 242, 254, 0.22)');
//       beam.addColorStop(0.5, 'rgba(56, 189, 248, 0.05)');
//       beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
//       bctx.fillStyle = beam;
//       bctx.beginPath();
//       bctx.moveTo(tx - 22, 105);
//       bctx.lineTo(tx + 22, 105);
//       bctx.lineTo(960 + (idx < 2 ? 260 : 520), 680);
//       bctx.lineTo(960 + (idx < 2 ? -520 : -260), 680);
//       bctx.closePath();
//       bctx.fill();
//     });

//     bctx.fillStyle = '#0f172a';
//     bctx.beginPath();
//     bctx.ellipse(960, 450, 1050, 290, 0, Math.PI, 0);
//     bctx.fill();

//     for (let i = 0; i < 220; i++) {
//       const a = Math.PI + (i / 220) * Math.PI;
//       const tier = ((i * 37) % 100) / 100;
//       const cx = 960 + Math.cos(a) * (830 + tier * 150);
//       const cy = 430 + Math.sin(a) * (230 + tier * 70);
//       bctx.fillStyle = ['#f8fafc', '#38bdf8', '#fde047', '#f43f5e', '#a855f7', '#4ade80'][i % 6];
//       bctx.globalAlpha = 0.65;
//       bctx.beginPath();
//       bctx.arc(cx, cy, 3, 0, Math.PI * 2);
//       bctx.fill();
//     }
//     bctx.globalAlpha = 1;

//     bctx.strokeStyle = '#0284c7';
//     bctx.lineWidth = 22;
//     bctx.beginPath();
//     bctx.ellipse(960, 495, 920, 125, 0, Math.PI * 1.04, Math.PI * 1.96);
//     bctx.stroke();

//     const grass = bctx.createRadialGradient(960, 580, 120, 960, 680, 1150);
//     grass.addColorStop(0, '#16a34a');
//     grass.addColorStop(0.55, '#15803d');
//     grass.addColorStop(1, '#052e16');
//     bctx.fillStyle = grass;
//     bctx.beginPath();
//     bctx.ellipse(960, 740, 1280, 420, 0, 0, Math.PI * 2);
//     bctx.fill();

//     bctx.strokeStyle = 'rgba(255,255,255,0.28)';
//     bctx.lineWidth = 2.5;
//     bctx.setLineDash([12, 10]);
//     bctx.beginPath();
//     bctx.ellipse(960, 640, 470, 130, 0, 0, Math.PI * 2);
//     bctx.stroke();
//     bctx.setLineDash([]);

//     const pitchGrad = bctx.createLinearGradient(0, 430, 0, 920);
//     pitchGrad.addColorStop(0, '#e2c799');
//     pitchGrad.addColorStop(1, '#b8925a');
//     bctx.fillStyle = pitchGrad;
//     bctx.beginPath();
//     bctx.moveTo(895, 435);
//     bctx.lineTo(1025, 435);
//     bctx.lineTo(1140, 910);
//     bctx.lineTo(780, 910);
//     bctx.closePath();
//     bctx.fill();

//     bctx.strokeStyle = '#ffffff';
//     bctx.lineWidth = 3;
//     bctx.beginPath();
//     bctx.moveTo(875, 470);
//     bctx.lineTo(1045, 470);
//     bctx.moveTo(888, 448);
//     bctx.lineTo(1032, 448);
//     bctx.stroke();
//     bctx.lineWidth = 4;
//     bctx.beginPath();
//     bctx.moveTo(790, 825);
//     bctx.lineTo(1130, 825);
//     bctx.stroke();
//   }

//   function init() {
//     canvas = document.getElementById('stadium-canvas');
//     if (canvas) ctx = canvas.getContext('2d');
//     if (!bgCanvas) buildStaticBackground();
//   }

//   function setActive(active) {
//     isActive = Boolean(active);
//     if (isActive && !rafId) {
//       if (!canvas) init();
//       loop();
//     } else if (!isActive && rafId) {
//       cancelAnimationFrame(rafId);
//       rafId = null;
//     }
//   }

//   function triggerBall(payload) {
//     const action = typeof payload === 'string' ? payload : payload.action || 'DOT';
//     const label = (typeof payload === 'object' && payload.label) ? payload.label : action;
//     const deg = typeof payload === 'object' && payload.angle !== undefined ? payload.angle : Math.random() * 360;
//     const rad = ((deg - 180) * Math.PI) / 180;

//     // Split-update guard: agar RUN/4/6/WICKET chal raha hai to late DOT usse cancel na kare
//     if (action === 'DOT' && anim.phase !== 'ready' && anim.action !== 'DOT') {
//       return;
//     }

//     // Agar same ball ka update dubara aaye to animation restart mat karo
//     if (anim.phase === 'runup' && anim.timer < 15) {
//       anim.action = action;
//       anim.label = label;
//       anim.shotAngle = rad;
//       return;
//     }

//     anim.action = action;
//     anim.label = label;
//     anim.phase = 'runup';
//     anim.timer = 0;
//     anim.ballTrail = [];
//     anim.sparks = [];
//     anim.stumpsBroken = false;
//     anim.stumpPieces = [];
//     anim.shotAngle = rad;
//   }

//   function updateState(state) {
//     const m = state.match || {};
//     const batsmen = m.batsmen || [];
//     const striker = batsmen.find((b) => b.onStrike || String(b.name).includes('*')) || batsmen[0] || {};
//     const nonStriker = batsmen.find((b) => b !== striker) || batsmen[1] || {};

//     const primary = getComputedStyle(document.documentElement).getPropertyValue('--team-primary').trim() || '#0284c7';
//     const isReddish = /#e11d48|#dc2626|#991b1b/i.test(primary);

//     const curRuns = Number(m.runs) || 0;
//     const curWickets = Number(m.wickets) || 0;
//     const curOvers = String(m.overs || '0.0');
//     const sig = `${curRuns}-${curWickets}-${curOvers}`;

//     // Auto-detect EVERY ball (0, 1, 2, 3, 4, 6, W, WD) directly from score changes
//     if (lastScoreSig && sig !== lastScoreSig) {
//       const diff = curRuns - (lastRuns ?? curRuns);
//       if (curWickets > (lastWickets ?? curWickets)) {
//         triggerBall({ action: 'WICKET', label: m.ballEvent || 'WICKET!' });
//       } else if (diff === 6) {
//         triggerBall({ action: 'SIX', label: 'MAXIMUM SIX!' });
//       } else if (diff === 4) {
//         triggerBall({ action: 'FOUR', label: 'CRACKING FOUR!' });
//       } else if (/wide|wd/i.test(m.ballEvent || '')) {
//         triggerBall({ action: 'WIDE', label: 'WIDE BALL' });
//       } else if (diff > 0 && diff <= 3) {
//         triggerBall({ action: `RUN_${diff}`, label: `+${diff} RUN${diff > 1 ? 'S' : ''}` });
//       } else if (curOvers !== lastOvers) {
//         triggerBall({ action: 'DOT', label: 'DOT BALL' });
//       }
//     }

//     lastScoreSig = sig;
//     lastRuns = curRuns;
//     lastWickets = curWickets;
//     lastOvers = curOvers;

//     matchData = {
//       battingTeam: m.battingTeam || 'LIVE',
//       runs: curRuns,
//       wickets: curWickets,
//       overs: curOvers,
//       crr: m.crr || '0.00',
//       status: m.status || m.title || '',
//       ballEvent: m.ballEvent || 'LIVE',
//       striker: {
//         name: String(striker.fullName || striker.name || 'Batter 1').replace('*', ''),
//         runs: striker.runs ?? '0',
//         balls: striker.balls ?? '0'
//       },
//       nonStriker: {
//         name: String(nonStriker.fullName || nonStriker.name || 'Batter 2').replace('*', ''),
//         runs: nonStriker.runs ?? '0',
//         balls: nonStriker.balls ?? '0'
//       },
//       bowler: {
//         name: m.bowler?.fullName || m.bowler?.name || 'Bowler',
//         figures: m.bowler?.figures || '0-0 (0.0)'
//       },
//       batColor: primary,
//       bowlColor: isReddish ? '#0284c7' : '#e11d48',
//       ticker: state.channelName || 'LIVE CRICKET'
//     };
//   }

//   function spawnSparks(x, y, color, count = 26) {
//     for (let i = 0; i < count; i++) {
//       const a = Math.random() * Math.PI * 2;
//       const spd = 2 + Math.random() * 7;
//       anim.sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 2, life: 1, color, size: 3 });
//     }
//   }

//   function breakStumps(x, y) {
//     anim.stumpsBroken = true;
//     anim.stumpPieces = [-1, 0, 1].map((idx) => ({
//       x: x + idx * 8, y,
//       vx: idx * 3.8 + (Math.random() - 0.5) * 4,
//       vy: -5 - Math.random() * 5,
//       rot: 0, vrot: (Math.random() - 0.5) * 0.35
//     }));
//     spawnSparks(x, y - 16, '#ef4444', 32);
//     spawnSparks(x, y - 16, '#fde047', 16);
//   }

//   function drawStumps(cx, cy, scale, broken = false) {
//     if (broken && anim.stumpPieces.length) {
//       anim.stumpPieces.forEach((p) => {
//         ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
//         ctx.fillStyle = '#fef08a'; ctx.fillRect(-2.5 * scale, -22 * scale, 5 * scale, 44 * scale);
//         ctx.restore();
//       });
//       return;
//     }
//     ctx.fillStyle = '#fef08a';
//     [-1, 0, 1].forEach((o) => ctx.fillRect(cx + o * 10 * scale - 2.5 * scale, cy - 46 * scale, 5 * scale, 46 * scale));
//     ctx.fillStyle = '#ef4444'; ctx.fillRect(cx - 12 * scale, cy - 49 * scale, 24 * scale, 3.5 * scale);
//   }

//   function drawPlayer(x, y, scale, jerseyColor, role, swing = 0, running = false) {
//     ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);

//     ctx.fillStyle = 'rgba(0,0,0,0.35)';
//     ctx.beginPath(); ctx.ellipse(0, 6, 22, 7, 0, 0, Math.PI * 2); ctx.fill();

//     const legStride = running ? Math.sin(t * 0.55) * 14 : 0;
//     ctx.fillStyle = role === 'batter' ? '#f8fafc' : jerseyColor;
//     ctx.fillRect(-11, -34, 9, 36 + legStride * 0.45);
//     ctx.fillRect(2, -34, 9, 36 - legStride * 0.45);

//     ctx.fillStyle = jerseyColor;
//     ctx.beginPath(); ctx.roundRect(-15, -72, 30, 42, 8); ctx.fill();

//     ctx.fillStyle = role === 'batter' ? jerseyColor : '#e2a77f';
//     ctx.beginPath(); ctx.arc(0, -86, 13, 0, Math.PI * 2); ctx.fill();
//     if (role === 'batter') { ctx.fillStyle = '#94a3b8'; ctx.fillRect(-8, -84, 16, 6); }

//     if (role === 'batter') {
//       ctx.save(); ctx.translate(14, -52); ctx.rotate(swing);
//       ctx.fillStyle = '#d97706'; ctx.fillRect(-2, -16, 4, 16);
//       ctx.fillStyle = '#fde68a'; ctx.fillRect(-5, 0, 10, 44);
//       ctx.restore();
//     } else if (role === 'bowler') {
//       ctx.save(); ctx.translate(16, -64); ctx.rotate(swing);
//       ctx.strokeStyle = '#e2a77f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
//       ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
//       ctx.restore();
//     }
//     ctx.restore();
//   }

//   function drawNameTag(x, y, label, title, sub, accent) {
//     ctx.save();
//     ctx.fillStyle = 'rgba(7, 11, 22, 0.9)'; ctx.strokeStyle = accent; ctx.lineWidth = 2;
//     ctx.beginPath(); ctx.roundRect(x - 135, y - 34, 270, 68, 12); ctx.fill(); ctx.stroke();
//     ctx.fillStyle = accent; ctx.font = '800 12px Inter, sans-serif'; ctx.textAlign = 'center';
//     ctx.fillText(label, x, y - 14);
//     ctx.fillStyle = '#f8fafc'; ctx.font = '800 20px Inter, sans-serif';
//     ctx.fillText(title.slice(0, 18), x, y + 8);
//     ctx.fillStyle = '#fde047'; ctx.font = '700 15px Chakra Petch, Inter, sans-serif';
//     ctx.fillText(sub, x, y + 26);
//     ctx.restore();
//   }

//   function drawStatusPill() {
//     const isReady = anim.phase === 'ready';
//     const pulseDot = (Math.sin(t * 0.1) + 1) * 0.5;
//     const txt = isReady ? `LIVE • LAST BALL: ${matchData.ballEvent || 'READY'}` : anim.label;
//     const bg = !isReady && anim.action === 'WICKET' ? '#dc2626'
//       : !isReady && anim.action === 'SIX' ? '#7c3aed'
//       : !isReady && anim.action === 'FOUR' ? '#0284c7'
//       : !isReady && anim.action.startsWith('RUN_') ? '#ca8a04'
//       : 'rgba(15, 23, 42, 0.92)';

//     ctx.save();
//     ctx.fillStyle = bg;
//     ctx.strokeStyle = isReady ? 'rgba(56, 189, 248, 0.7)' : '#fde047';
//     ctx.lineWidth = 2.5;
//     ctx.beginPath(); ctx.roundRect(710, 34, 500, 54, 27); ctx.fill(); ctx.stroke();

//     ctx.fillStyle = isReady ? `rgba(74, 222, 128, ${0.4 + pulseDot * 0.6})` : '#fde047';
//     ctx.beginPath(); ctx.arc(744, 61, 7, 0, Math.PI * 2); ctx.fill();

//     ctx.fillStyle = '#ffffff';
//     ctx.font = '900 22px Chakra Petch, Inter, sans-serif';
//     ctx.textAlign = 'center';
//     ctx.fillText(String(txt).toUpperCase().slice(0, 28), 972, 69);
//     ctx.restore();
//   }

//   function drawBottomHud() {
//     ctx.fillStyle = 'rgba(6, 11, 24, 0.94)'; ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)'; ctx.lineWidth = 2;
//     ctx.beginPath(); ctx.roundRect(60, 945, 1800, 92, 16); ctx.fill(); ctx.stroke();

//     ctx.fillStyle = matchData.batColor;
//     ctx.beginPath(); ctx.roundRect(60, 945, 360, 92, [16, 0, 0, 16]); ctx.fill();

//     ctx.fillStyle = '#ffffff'; ctx.font = '900 22px Inter, sans-serif'; ctx.textAlign = 'left';
//     ctx.fillText(matchData.battingTeam, 92, 980);
//     ctx.font = '900 44px Chakra Petch, Inter, sans-serif';
//     ctx.fillText(`${matchData.runs}/${matchData.wickets}`, 92, 1024);
//     ctx.font = '700 20px Inter, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.9)';
//     ctx.fillText(`(${matchData.overs} ov)`, 275, 1020);

//     ctx.fillStyle = '#fde047'; ctx.font = '800 24px Inter, sans-serif'; ctx.textAlign = 'center';
//     ctx.fillText(matchData.status.slice(0, 62), 1020, 986);
//     ctx.fillStyle = '#cbd5e1'; ctx.font = '700 18px Inter, sans-serif';
//     ctx.fillText(`CRR: ${matchData.crr}  •  Non-Striker: ${matchData.nonStriker.name} ${matchData.nonStriker.runs}(${matchData.nonStriker.balls})`, 1020, 1020);

//     ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(1660, 991, 8, 0, Math.PI * 2); ctx.fill();
//     ctx.fillStyle = '#f8fafc'; ctx.font = '900 20px Inter, sans-serif'; ctx.textAlign = 'left';
//     ctx.fillText(matchData.ticker.slice(0, 16), 1680, 998);
//   }

//   function updateAndDrawScene() {
//     ctx.drawImage(bgCanvas, 0, 0);

//     ctx.strokeStyle = anim.phase === 'outcome' && anim.action === 'FOUR' ? '#38bdf8' : 'rgba(255,255,255,0.85)';
//     ctx.lineWidth = anim.phase === 'outcome' && anim.action === 'FOUR' ? 8 : 5;
//     ctx.beginPath(); ctx.ellipse(960, 645, 860, 225, 0, 0, Math.PI * 2); ctx.stroke();

//     const breathe = Math.sin(t * 0.09);
//     let bowlerY = 922 + breathe * 3.5;
//     let bowlerArm = 0.25 + Math.sin(t * 0.07) * 0.22;
//     let bowlerRunning = false;

//     let batterX = 935, batterY = 476, batterScale = 0.95;
//     let batterSwing = 0.22 + Math.sin(t * 0.11) * 0.14;
//     let batterRunning = false;

//     let nonStrikerX = 835, nonStrikerY = 800 + Math.cos(t * 0.08) * 2, nonStrikerScale = 1.35;
//     let ball = null;

//     if (anim.phase !== 'ready') anim.timer++;

//     if (anim.phase === 'runup') {
//       const p = Math.min(anim.timer / 40, 1);
//       bowlerY = 925 - p * 110;
//       bowlerArm = p * Math.PI * 2;
//       bowlerRunning = true;
//       if (p >= 1) { anim.phase = 'delivery'; anim.timer = 0; anim.ballTrail = []; }
//     } else if (anim.phase === 'delivery') {
//       bowlerY = 815;
//       const p = Math.min(anim.timer / 26, 1);
//       bowlerArm = Math.PI * 2 + p * 0.9;
//       const targetX = anim.action === 'WIDE' ? 1055 : 960;
//       const bx = 975 + (targetX - 975) * p;
//       const by = 730 + (465 - 730) * p;
//       const arc = p < 0.65 ? Math.sin((p / 0.65) * Math.PI) * -28 : Math.sin(((p - 0.65) / 0.35) * Math.PI) * -22;
//       ball = { x: bx, y: by + arc, r: 9 - p * 4, color: '#ffffff' };

//       if (p > 0.55) batterSwing = -1.25 * ((p - 0.55) / 0.45);
//       if (p >= 1) {
//         anim.phase = 'outcome'; anim.timer = 0;
//         if (anim.action === 'WICKET') breakStumps(960, 448);
//         else if (anim.action === 'SIX') spawnSparks(960, 465, '#c084fc', 30);
//         else if (anim.action === 'FOUR') spawnSparks(960, 465, '#38bdf8', 24);
//       }
//     } else if (anim.phase === 'outcome') {
//       bowlerY = 815;
//       const isRun = anim.action.startsWith('RUN_');
//       const runCount = isRun ? (Number(anim.action.split('_')[1]) || 1) : 1;
//       const totalFrames = isRun ? (runCount === 3 ? 155 : runCount === 2 ? 125 : 95) : 100;
//       const p = Math.min(anim.timer / totalFrames, 1);

//       batterSwing = anim.action === 'WICKET' || anim.action === 'WIDE' ? -0.2 : anim.action === 'DOT' ? 0.55 : 1.5;

//       if (anim.action === 'FOUR') {
//         const d = Math.min(p * 1.45, 1);
//         ball = { x: 960 + Math.sin(anim.shotAngle) * 790 * d, y: 465 + Math.cos(anim.shotAngle) * 215 * d, r: 6.5, color: '#38bdf8' };
//       } else if (anim.action === 'SIX') {
//         const d = Math.min(p * 1.25, 1);
//         const bx = 960 + Math.sin(anim.shotAngle) * 860 * d;
//         const by = 465 - Math.sin(d * Math.PI) * 380 - d * 160;
//         ball = { x: bx, y: by, r: 7 + Math.sin(d * Math.PI) * 5, color: '#e879f9' };
//         if (anim.timer === 50) spawnSparks(bx, by, '#fde047', 36);
//       } else if (anim.action === 'DOT') {
//         const d = Math.min(p * 1.6, 1);
//         ball = { x: 960 + Math.sin(anim.shotAngle) * 85 * d, y: 465 + d * 115, r: 5.5, color: '#cbd5e1' };
//       } else if (anim.action === 'WIDE') {
//         const d = Math.min(p * 1.5, 1);
//         ball = { x: 1055 + d * 35, y: 465 - d * 45, r: 5, color: '#facc15' };
//       } else if (isRun) {
//         const d = Math.min(p * 1.3, 1);
//         ball = { x: 960 + Math.sin(anim.shotAngle) * 480 * d, y: 465 + Math.cos(anim.shotAngle) * 175 * d, r: 6, color: '#facc15' };

//         // Smooth, unmistakable crossing sprint between wickets in separate lanes
//         const clamped = Math.min(p * 1.12, 1);
//         const progress = 0.5 - 0.5 * Math.cos(clamped * Math.PI * runCount);
//         batterRunning = clamped < 0.98;
//         batterSwing = 0.7;

//         // Striker sprints down right side of pitch
//         batterX = 995 + (1055 - 995) * progress;
//         batterY = 476 + (800 - 476) * progress;
//         batterScale = 0.95 + (1.35 - 0.95) * progress;

//         // Non-striker sprints up left side of pitch
//         nonStrikerX = 845 + (910 - 845) * progress;
//         nonStrikerY = 800 + (476 - 800) * progress;
//         nonStrikerScale = 1.35 + (0.95 - 1.35) * progress;
//       }

//       if (anim.stumpsBroken) {
//         anim.stumpPieces.forEach((sp) => { sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.35; sp.rot += sp.vrot; });
//       }

//       if (p >= 1) {
//         anim.phase = 'ready';
//         anim.timer = 0;
//         anim.stumpsBroken = false;
//         anim.ballTrail = [];
//       }
//     }

//     const fShift = Math.sin(t * 0.04) * 5;
//     drawPlayer(610 + fShift, 560, 0.72, matchData.bowlColor, 'keeper', 0, false);
//     drawPlayer(1310 - fShift, 560, 0.72, matchData.bowlColor, 'keeper', 0, false);

//     drawPlayer(960, 425 + breathe * 1.5, 0.72, matchData.bowlColor, 'keeper', 0, false);
//     drawStumps(960, 452, 0.9, anim.stumpsBroken);

//     // Draw farther batter first for correct 3D perspective depth
//     if (batterY < nonStrikerY) {
//       drawPlayer(batterX, batterY, batterScale, matchData.batColor, 'batter', batterSwing, batterRunning);
//       drawPlayer(nonStrikerX, nonStrikerY, nonStrikerScale, matchData.batColor, 'batter', 0.4, batterRunning);
//     } else {
//       drawPlayer(nonStrikerX, nonStrikerY, nonStrikerScale, matchData.batColor, 'batter', 0.4, batterRunning);
//       drawPlayer(batterX, batterY, batterScale, matchData.batColor, 'batter', batterSwing, batterRunning);
//     }

//     if (ball) {
//       anim.ballTrail.push({ x: ball.x, y: ball.y, r: ball.r });
//       if (anim.ballTrail.length > 14) anim.ballTrail.shift();
//       anim.ballTrail.forEach((pt, idx) => {
//         ctx.fillStyle = ball.color; ctx.globalAlpha = (idx / anim.ballTrail.length) * 0.65;
//         ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (idx / anim.ballTrail.length), 0, Math.PI * 2); ctx.fill();
//       });
//       ctx.globalAlpha = 1;
//       ctx.fillStyle = ball.color;
//       ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
//     }

//     drawStumps(960, 840, 1.45, false);
//     drawPlayer(995, bowlerY, 1.45, matchData.bowlColor, 'bowler', bowlerArm, bowlerRunning);

//     anim.sparks = anim.sparks.filter((s) => s.life > 0);
//     anim.sparks.forEach((s) => {
//       s.x += s.vx; s.y += s.vy; s.vy += 0.12; s.life -= 0.025;
//       ctx.fillStyle = s.color; ctx.globalAlpha = Math.max(s.life, 0);
//       ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill();
//     });
//     ctx.globalAlpha = 1;

//     drawNameTag(1210, 455, '● ON STRIKE', matchData.striker.name, `${matchData.striker.runs} (${matchData.striker.balls})`, '#4ade80');
//     drawNameTag(1275, 815, '● BOWLING', matchData.bowler.name, matchData.bowler.figures, '#38bdf8');
//     drawStatusPill();
//     drawBottomHud();
//   }

//   function loop() {
//     if (!isActive) return;
//     t++;
//     updateAndDrawScene();
//     rafId = requestAnimationFrame(loop);
//   }

//   return { init, setActive, updateState, triggerAction: triggerBall, triggerBall };
// })();









// test2

// // ============================================================
// // SCORE-REACTIVE 2D/3D CRICKET STADIUM ENGINE (EVENT-DRIVEN)
// // ============================================================
// window.StadiumEngine = (() => {
//   let canvas, ctx;
//   let isActive = false;
//   let rafId = null;
//   let t = 0;

//   let matchData = {
//     battingTeam: 'IND',
//     runs: 0,
//     wickets: 0,
//     overs: '0.0',
//     crr: '0.00',
//     status: 'Live Match',
//     ballEvent: 'LIVE',
//     striker: { name: 'Striker', runs: '0', balls: '0' },
//     nonStriker: { name: 'Non-Striker', runs: '0', balls: '0' },
//     bowler: { name: 'Bowler', figures: '0-0 (0.0)' },
//     batColor: '#0284c7',
//     bowlColor: '#dc2626',
//     ticker: 'LIVE CRICKET'
//   };

//   // Event-driven phases: 'idle' | 'runup' | 'delivery' | 'outcome'
//   let anim = {
//     phase: 'idle',
//     timer: 0,
//     action: 'DOT',
//     label: 'READY FOR NEXT BALL',
//     ballTrail: [],
//     sparks: [],
//     stumpsBroken: false,
//     stumpPieces: [],
//     shotAngle: 0.65
//   };

//   const crowdDots = Array.from({ length: 240 }, (_, i) => {
//     const angle = Math.PI + (i / 240) * Math.PI;
//     const tier = Math.random();
//     return {
//       x: 960 + Math.cos(angle) * (830 + tier * 150),
//       y: 430 + Math.sin(angle) * (230 + tier * 70),
//       color: ['#f8fafc', '#38bdf8', '#fde047', '#f43f5e', '#a855f7', '#4ade80'][i % 6],
//       phase: Math.random() * Math.PI * 2,
//       size: 2.5 + Math.random() * 2.5
//     };
//   });

//   function init() {
//     canvas = document.getElementById('stadium-canvas');
//     if (canvas) ctx = canvas.getContext('2d');
//   }

//   function setActive(active) {
//     isActive = Boolean(active);
//     if (isActive && !rafId) {
//       if (!canvas) init();
//       loop();
//     } else if (!isActive && rafId) {
//       cancelAnimationFrame(rafId);
//       rafId = null;
//     }
//   }

//   function updateState(state) {
//     const m = state.match || {};
//     const batsmen = m.batsmen || [];
//     const striker = batsmen.find((b) => b.onStrike || String(b.name).includes('*')) || batsmen[0] || {};
//     const nonStriker = batsmen.find((b) => b !== striker) || batsmen[1] || {};

//     // Always ensure high-contrast distinct team jersey colors
//     const primary = getComputedStyle(document.documentElement).getPropertyValue('--team-primary').trim() || '#0284c7';
//     const isReddish = /#e11d48|#dc2626|#991b1b/i.test(primary);

//     matchData = {
//       battingTeam: m.battingTeam || 'LIVE',
//       runs: m.runs ?? 0,
//       wickets: m.wickets ?? 0,
//       overs: m.overs || '0.0',
//       crr: m.crr || '0.00',
//       status: m.status || m.title || '',
//       ballEvent: m.ballEvent || 'LIVE',
//       striker: {
//         name: String(striker.fullName || striker.name || 'Batter 1').replace('*', ''),
//         runs: striker.runs ?? '0',
//         balls: striker.balls ?? '0'
//       },
//       nonStriker: {
//         name: String(nonStriker.fullName || nonStriker.name || 'Batter 2').replace('*', ''),
//         runs: nonStriker.runs ?? '0',
//         balls: nonStriker.balls ?? '0'
//       },
//       bowler: {
//         name: m.bowler?.fullName || m.bowler?.name || 'Bowler',
//         figures: m.bowler?.figures || '0-0 (0.0)'
//       },
//       batColor: primary,
//       bowlColor: isReddish ? '#0284c7' : '#e11d48',
//       ticker: state.channelName || 'LIVE CRICKET'
//     };
//   }

//   // Triggered ONLY when a real ball/score event arrives
//   function triggerBall(payload) {
//     const action = typeof payload === 'string' ? payload : payload.action || 'DOT';
//     const deg = typeof payload === 'object' && payload.angle !== undefined ? payload.angle : Math.random() * 360;
//     anim.action = action;
//     anim.label = (typeof payload === 'object' && payload.label) ? payload.label : action;
//     anim.phase = 'runup';
//     anim.timer = 0;
//     anim.ballTrail = [];
//     anim.sparks = [];
//     anim.stumpsBroken = false;
//     anim.stumpPieces = [];
//     anim.shotAngle = ((deg - 180) * Math.PI) / 180;
//   }

//   function spawnSparks(x, y, color, count = 30) {
//     for (let i = 0; i < count; i++) {
//       const a = Math.random() * Math.PI * 2;
//       const spd = 2 + Math.random() * 7;
//       anim.sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 2, life: 1, color, size: 2.5 + Math.random() * 3.5 });
//     }
//   }

//   function breakStumps(x, y) {
//     anim.stumpsBroken = true;
//     anim.stumpPieces = [-1, 0, 1].map((idx) => ({
//       x: x + idx * 8, y,
//       vx: idx * 3.8 + (Math.random() - 0.5) * 4,
//       vy: -5 - Math.random() * 5,
//       rot: 0, vrot: (Math.random() - 0.5) * 0.35
//     }));
//     spawnSparks(x, y - 16, '#ef4444', 38);
//     spawnSparks(x, y - 16, '#fde047', 20);
//   }

//   function drawSkyAndStadium() {
//     const sky = ctx.createLinearGradient(0, 0, 0, 480);
//     sky.addColorStop(0, '#020617'); sky.addColorStop(0.65, '#0f172a'); sky.addColorStop(1, '#1e293b');
//     ctx.fillStyle = sky; ctx.fillRect(0, 0, 1920, 480);

//     [220, 620, 1300, 1700].forEach((tx, idx) => {
//       ctx.strokeStyle = '#334155'; ctx.lineWidth = 6;
//       ctx.beginPath(); ctx.moveTo(tx, 340); ctx.lineTo(tx, 105); ctx.stroke();
//       ctx.fillStyle = '#f8fafc'; ctx.fillRect(tx - 24, 92, 48, 18);

//       const beam = ctx.createRadialGradient(tx, 105, 10, 960, 560, 780);
//       beam.addColorStop(0, 'rgba(224, 242, 254, 0.22)');
//       beam.addColorStop(0.5, 'rgba(56, 189, 248, 0.05)');
//       beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
//       ctx.fillStyle = beam;
//       ctx.beginPath();
//       ctx.moveTo(tx - 22, 105); ctx.lineTo(tx + 22, 105);
//       ctx.lineTo(960 + (idx < 2 ? 260 : 520), 680);
//       ctx.lineTo(960 + (idx < 2 ? -520 : -260), 680);
//       ctx.closePath(); ctx.fill();
//     });

//     ctx.fillStyle = '#0f172a';
//     ctx.beginPath(); ctx.ellipse(960, 450, 1050, 290, 0, Math.PI, 0); ctx.fill();

//     const excited = anim.phase === 'outcome' && ['FOUR', 'SIX', 'WICKET'].includes(anim.action);
//     const cheerBoost = excited ? 6 : 1.2;
//     crowdDots.forEach((d) => {
//       const bounce = Math.sin(t * 0.1 * cheerBoost + d.phase) * cheerBoost;
//       ctx.fillStyle = d.color; ctx.globalAlpha = 0.72;
//       ctx.beginPath(); ctx.arc(d.x, d.y + bounce, d.size, 0, Math.PI * 2); ctx.fill();
//     });
//     ctx.globalAlpha = 1;

//     ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 22;
//     ctx.beginPath(); ctx.ellipse(960, 495, 920, 125, 0, Math.PI * 1.04, Math.PI * 1.96); ctx.stroke();

//     const grass = ctx.createRadialGradient(960, 580, 120, 960, 680, 1150);
//     grass.addColorStop(0, '#16a34a'); grass.addColorStop(0.55, '#15803d'); grass.addColorStop(1, '#052e16');
//     ctx.fillStyle = grass;
//     ctx.beginPath(); ctx.ellipse(960, 740, 1280, 420, 0, 0, Math.PI * 2); ctx.fill();

//     ctx.strokeStyle = anim.phase === 'outcome' && anim.action === 'FOUR' ? '#38bdf8' : 'rgba(255,255,255,0.85)';
//     ctx.lineWidth = 5;
//     ctx.beginPath(); ctx.ellipse(960, 645, 860, 225, 0, 0, Math.PI * 2); ctx.stroke();

//     ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2.5;
//     ctx.setLineDash([12, 10]);
//     ctx.beginPath(); ctx.ellipse(960, 640, 470, 130, 0, 0, Math.PI * 2); ctx.stroke();
//     ctx.setLineDash([]);
//   }

//   function drawPitch() {
//     const pitchGrad = ctx.createLinearGradient(0, 430, 0, 920);
//     pitchGrad.addColorStop(0, '#e2c799'); pitchGrad.addColorStop(1, '#b8925a');
//     ctx.fillStyle = pitchGrad;
//     ctx.beginPath();
//     ctx.moveTo(895, 435); ctx.lineTo(1025, 435);
//     ctx.lineTo(1140, 910); ctx.lineTo(780, 910);
//     ctx.closePath(); ctx.fill();

//     ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
//     ctx.beginPath(); ctx.moveTo(875, 470); ctx.lineTo(1045, 470); ctx.moveTo(888, 448); ctx.lineTo(1032, 448); ctx.stroke();
//     ctx.lineWidth = 4;
//     ctx.beginPath(); ctx.moveTo(790, 825); ctx.lineTo(1130, 825); ctx.stroke();
//   }

//   function drawStumps(cx, cy, scale, broken = false) {
//     if (broken && anim.stumpPieces.length) {
//       anim.stumpPieces.forEach((p) => {
//         ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
//         ctx.fillStyle = '#fef08a'; ctx.fillRect(-2.5 * scale, -22 * scale, 5 * scale, 44 * scale);
//         ctx.restore();
//       });
//       return;
//     }
//     ctx.fillStyle = '#fef08a';
//     [-1, 0, 1].forEach((o) => ctx.fillRect(cx + o * 10 * scale - 2.5 * scale, cy - 46 * scale, 5 * scale, 46 * scale));
//     ctx.fillStyle = '#ef4444'; ctx.fillRect(cx - 12 * scale, cy - 49 * scale, 24 * scale, 3.5 * scale);
//   }

//   function drawPlayer(x, y, scale, jerseyColor, role, swing = 0, running = false) {
//     ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);

//     ctx.fillStyle = 'rgba(0,0,0,0.35)';
//     ctx.beginPath(); ctx.ellipse(0, 6, 22, 7, 0, 0, Math.PI * 2); ctx.fill();

//     const legStride = running ? Math.sin(t * 0.5) * 12 : 0;
//     ctx.fillStyle = role === 'batter' ? '#f8fafc' : jerseyColor;
//     ctx.fillRect(-11, -34, 9, 36 + legStride * 0.4);
//     ctx.fillRect(2, -34, 9, 36 - legStride * 0.4);

//     ctx.fillStyle = jerseyColor;
//     ctx.beginPath(); ctx.roundRect(-15, -72, 30, 42, 8); ctx.fill();

//     ctx.fillStyle = role === 'batter' ? jerseyColor : '#e2a77f';
//     ctx.beginPath(); ctx.arc(0, -86, 13, 0, Math.PI * 2); ctx.fill();
//     if (role === 'batter') { ctx.fillStyle = '#94a3b8'; ctx.fillRect(-8, -84, 16, 6); }

//     if (role === 'batter') {
//       ctx.save(); ctx.translate(14, -52); ctx.rotate(swing);
//       ctx.fillStyle = '#d97706'; ctx.fillRect(-2, -16, 4, 16);
//       ctx.fillStyle = '#fde68a'; ctx.fillRect(-5, 0, 10, 44);
//       ctx.restore();
//     } else if (role === 'bowler') {
//       ctx.save(); ctx.translate(16, -64); ctx.rotate(swing);
//       ctx.strokeStyle = '#e2a77f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
//       ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
//       ctx.restore();
//     }
//     ctx.restore();
//   }

//   function drawNameTag(x, y, label, title, sub, accent) {
//     ctx.save();
//     ctx.fillStyle = 'rgba(7, 11, 22, 0.9)'; ctx.strokeStyle = accent; ctx.lineWidth = 2;
//     ctx.beginPath(); ctx.roundRect(x - 135, y - 34, 270, 68, 12); ctx.fill(); ctx.stroke();
//     ctx.fillStyle = accent; ctx.font = '800 12px Inter, sans-serif'; ctx.textAlign = 'center';
//     ctx.fillText(label, x, y - 14);
//     ctx.fillStyle = '#f8fafc'; ctx.font = '800 20px Inter, sans-serif';
//     ctx.fillText(title.slice(0, 18), x, y + 8);
//     ctx.fillStyle = '#fde047'; ctx.font = '700 15px Chakra Petch, Inter, sans-serif';
//     ctx.fillText(sub, x, y + 26);
//     ctx.restore();
//   }

//   function drawStatusPill() {
//     const txt = anim.phase === 'idle' ? `LIVE • ${matchData.ballEvent || 'WAITING FOR BALL'}` : anim.label;
//     const isBig = ['FOUR', 'SIX', 'WICKET'].includes(anim.action) && anim.phase === 'outcome';
//     const bg = anim.action === 'WICKET' && anim.phase === 'outcome' ? '#dc2626'
//       : anim.action === 'SIX' && anim.phase === 'outcome' ? '#7c3aed'
//       : anim.action === 'FOUR' && anim.phase === 'outcome' ? '#0284c7'
//       : 'rgba(15, 23, 42, 0.9)';

//     ctx.save();
//     ctx.fillStyle = bg;
//     ctx.strokeStyle = isBig ? '#fde047' : 'rgba(56, 189, 248, 0.6)';
//     ctx.lineWidth = 2.5;
//     ctx.beginPath(); ctx.roundRect(740, 36, 440, 56, 28); ctx.fill(); ctx.stroke();
//     ctx.fillStyle = '#ffffff';
//     ctx.font = '900 24px Chakra Petch, Inter, sans-serif';
//     ctx.textAlign = 'center';
//     ctx.fillText(String(txt).toUpperCase().slice(0, 26), 960, 72);
//     ctx.restore();
//   }

//   function drawBottomHud() {
//     ctx.fillStyle = 'rgba(6, 11, 24, 0.94)'; ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)'; ctx.lineWidth = 2;
//     ctx.beginPath(); ctx.roundRect(60, 945, 1800, 92, 16); ctx.fill(); ctx.stroke();

//     ctx.fillStyle = matchData.batColor;
//     ctx.beginPath(); ctx.roundRect(60, 945, 360, 92, [16, 0, 0, 16]); ctx.fill();

//     ctx.fillStyle = '#ffffff'; ctx.font = '900 22px Inter, sans-serif'; ctx.textAlign = 'left';
//     ctx.fillText(matchData.battingTeam, 92, 980);
//     ctx.font = '900 44px Chakra Petch, Inter, sans-serif';
//     ctx.fillText(`${matchData.runs}/${matchData.wickets}`, 92, 1024);
//     ctx.font = '700 20px Inter, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.9)';
//     ctx.fillText(`(${matchData.overs} ov)`, 275, 1020);

//     ctx.fillStyle = '#fde047'; ctx.font = '800 24px Inter, sans-serif'; ctx.textAlign = 'center';
//     ctx.fillText(matchData.status.slice(0, 62), 1020, 986);
//     ctx.fillStyle = '#cbd5e1'; ctx.font = '700 18px Inter, sans-serif';
//     ctx.fillText(`CRR: ${matchData.crr}  •  Non-Striker: ${matchData.nonStriker.name} ${matchData.nonStriker.runs}(${matchData.nonStriker.balls})`, 1020, 1020);

//     ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(1660, 991, 8, 0, Math.PI * 2); ctx.fill();
//     ctx.fillStyle = '#f8fafc'; ctx.font = '900 20px Inter, sans-serif'; ctx.textAlign = 'left';
//     ctx.fillText(matchData.ticker.slice(0, 16), 1680, 998);
//   }

//   function updateAndDrawScene() {
//     let bowlerY = 925, bowlerArm = 0.2, bowlerRunning = false;
//     let batterX = 935, batterY = 476, batterScale = 0.95, batterSwing = 0.25 + Math.sin(t * 0.08) * 0.06, batterRunning = false;
//     let nonStrikerX = 835, nonStrikerY = 800, nonStrikerScale = 1.35;
//     let ball = null;

//     if (anim.phase !== 'idle') anim.timer++;

//     if (anim.phase === 'runup') {
//       const p = Math.min(anim.timer / 48, 1);
//       bowlerY = 925 - p * 110;
//       bowlerArm = p * Math.PI * 2;
//       bowlerRunning = true;
//       if (p >= 1) { anim.phase = 'delivery'; anim.timer = 0; anim.ballTrail = []; }
//     } else if (anim.phase === 'delivery') {
//       bowlerY = 815;
//       const p = Math.min(anim.timer / 30, 1);
//       bowlerArm = Math.PI * 2 + p * 0.9;
//       const targetX = anim.action === 'WIDE' ? 1055 : 960;
//       const bx = 975 + (targetX - 975) * p;
//       const by = 730 + (465 - 730) * p;
//       const arc = p < 0.65 ? Math.sin((p / 0.65) * Math.PI) * -28 : Math.sin(((p - 0.65) / 0.35) * Math.PI) * -22;
//       ball = { x: bx, y: by + arc, r: 9 - p * 4, color: '#ffffff' };

//       if (p > 0.55) batterSwing = -1.25 * ((p - 0.55) / 0.45);
//       if (p >= 1) {
//         anim.phase = 'outcome'; anim.timer = 0;
//         if (anim.action === 'WICKET') breakStumps(960, 448);
//         else if (anim.action === 'SIX') spawnSparks(960, 465, '#c084fc', 32);
//         else if (anim.action === 'FOUR') spawnSparks(960, 465, '#38bdf8', 26);
//       }
//     } else if (anim.phase === 'outcome') {
//       bowlerY = 815;
//       const p = Math.min(anim.timer / 110, 1);
//       batterSwing = anim.action === 'WICKET' || anim.action === 'WIDE' ? -0.2 : anim.action === 'DOT' ? 0.55 : 1.6;

//       if (anim.action === 'FOUR') {
//         const d = Math.min(p * 1.45, 1);
//         ball = { x: 960 + Math.sin(anim.shotAngle) * 790 * d, y: 465 + Math.cos(anim.shotAngle) * 215 * d, r: 6.5, color: '#38bdf8' };
//       } else if (anim.action === 'SIX') {
//         const d = Math.min(p * 1.25, 1);
//         const bx = 960 + Math.sin(anim.shotAngle) * 860 * d;
//         const by = 465 - Math.sin(d * Math.PI) * 380 - d * 160;
//         ball = { x: bx, y: by, r: 7 + Math.sin(d * Math.PI) * 5, color: '#e879f9' };
//         if (anim.timer === 55) spawnSparks(bx, by, '#fde047', 42);
//       } else if (anim.action === 'DOT') {
//         const d = Math.min(p * 1.6, 1);
//         ball = { x: 960 + Math.sin(anim.shotAngle) * 85 * d, y: 465 + d * 115, r: 5.5, color: '#cbd5e1' };
//       } else if (anim.action === 'WIDE') {
//         const d = Math.min(p * 1.5, 1);
//         ball = { x: 1055 + d * 35, y: 465 - d * 45, r: 5, color: '#facc15' };
//       } else if (anim.action.startsWith('RUN_')) {
//         const runs = Number(anim.action.split('_')[1]) || 1;
//         const d = Math.min(p * 1.35, 1);
//         ball = { x: 960 + Math.sin(anim.shotAngle) * 440 * d, y: 465 + Math.cos(anim.shotAngle) * 165 * d, r: 5.8, color: '#facc15' };

//         // Batters actually sprint between wickets!
//         const runCycle = Math.sin(p * Math.PI * runs);
//         const progress = Math.abs(runCycle);
//         batterRunning = true;
//         batterX = 935 + (835 - 935) * progress;
//         batterY = 476 + (800 - 476) * progress;
//         batterScale = 0.95 + (1.35 - 0.95) * progress;

//         nonStrikerX = 835 + (935 - 835) * progress;
//         nonStrikerY = 800 + (476 - 800) * progress;
//         nonStrikerScale = 1.35 + (0.95 - 1.35) * progress;
//       }

//       if (anim.stumpsBroken) {
//         anim.stumpPieces.forEach((sp) => { sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.35; sp.rot += sp.vrot; });
//       }

//       // Return cleanly to IDLE ready stance until next actual ball
//       if (p >= 1) {
//         anim.phase = 'idle';
//         anim.timer = 0;
//         anim.stumpsBroken = false;
//         anim.ballTrail = [];
//       }
//     }

//     drawSkyAndStadium();
//     drawPitch();
//     drawPlayer(960, 425, 0.72, matchData.bowlColor, 'keeper', 0, false);
//     drawStumps(960, 452, 0.9, anim.stumpsBroken);
//     drawPlayer(batterX, batterY, batterScale, matchData.batColor, 'batter', batterSwing, batterRunning);
//     drawPlayer(nonStrikerX, nonStrikerY, nonStrikerScale, matchData.batColor, 'batter', 0.2, batterRunning);

//     if (ball) {
//       anim.ballTrail.push({ x: ball.x, y: ball.y, r: ball.r });
//       if (anim.ballTrail.length > 16) anim.ballTrail.shift();
//       anim.ballTrail.forEach((pt, idx) => {
//         ctx.fillStyle = ball.color; ctx.globalAlpha = (idx / anim.ballTrail.length) * 0.65;
//         ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (idx / anim.ballTrail.length), 0, Math.PI * 2); ctx.fill();
//       });
//       ctx.globalAlpha = 1;
//       ctx.fillStyle = ball.color; ctx.shadowColor = ball.color; ctx.shadowBlur = 14;
//       ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
//       ctx.shadowBlur = 0;
//     }

//     drawStumps(960, 840, 1.45, false);
//     drawPlayer(995, bowlerY, 1.45, matchData.bowlColor, 'bowler', bowlerArm, bowlerRunning);

//     anim.sparks = anim.sparks.filter((s) => s.life > 0);
//     anim.sparks.forEach((s) => {
//       s.x += s.vx; s.y += s.vy; s.vy += 0.12; s.life -= 0.022;
//       ctx.fillStyle = s.color; ctx.globalAlpha = Math.max(s.life, 0);
//       ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill();
//     });
//     ctx.globalAlpha = 1;

//     drawNameTag(1210, 455, '● ON STRIKE', matchData.striker.name, `${matchData.striker.runs} (${matchData.striker.balls})`, '#4ade80');
//     drawNameTag(1275, 815, '● BOWLING', matchData.bowler.name, matchData.bowler.figures, '#38bdf8');
//     drawStatusPill();
//     drawBottomHud();
//   }

//   function loop() {
//     if (!isActive) return;
//     t++;
//     ctx.clearRect(0, 0, 1920, 1080);
//     updateAndDrawScene();
//     rafId = requestAnimationFrame(loop);
//   }

//   return { init, setActive, updateState, triggerAction: triggerBall, triggerBall };
// })();












// test1

// // ============================================================
// // LIVE REACTIVE 2D/PERSPECTIVE CRICKET STADIUM ENGINE (60FPS)
// // ============================================================
// window.StadiumEngine = (() => {
//   let canvas, ctx;
//   let isActive = false;
//   let rafId = null;
//   let t = 0;

//   let matchData = {
//     battingTeam: 'IND',
//     runs: 0,
//     wickets: 0,
//     overs: '0.0',
//     crr: '0.00',
//     status: 'Live Match',
//     striker: { name: 'Striker', runs: '0', balls: '0' },
//     nonStriker: { name: 'Non-Striker', runs: '0', balls: '0' },
//     bowler: { name: 'Bowler', figures: '0-0 (0.0)' },
//     batColor: '#0284c7',
//     bowlColor: '#dc2626',
//     ticker: 'LIVE CRICKET'
//   };

//   // Animation State Machine: 'idle' | 'runup' | 'delivery' | 'outcome'
//   let anim = {
//     phase: 'runup',
//     timer: 0,
//     action: 'NORMAL', // 'NORMAL' | 'FOUR' | 'SIX' | 'WICKET'
//     ballTrail: [],
//     sparks: [],
//     stumpsBroken: false,
//     stumpPieces: [],
//     shotAngle: 0.65
//   };

//   // Pre-generate crowd & stars once for 60fps performance
//   const crowdDots = Array.from({ length: 260 }, (_, i) => {
//     const angle = Math.PI + (i / 260) * Math.PI;
//     const tier = Math.random();
//     const rx = 830 + tier * 150;
//     const ry = 230 + tier * 70;
//     return {
//       x: 960 + Math.cos(angle) * rx,
//       y: 430 + Math.sin(angle) * ry,
//       color: ['#f8fafc', '#38bdf8', '#fde047', '#f43f5e', '#a855f7', '#4ade80'][i % 6],
//       phase: Math.random() * Math.PI * 2,
//       size: 2.5 + Math.random() * 2.5
//     };
//   });

//   function init() {
//     canvas = document.getElementById('stadium-canvas');
//     if (!canvas) return;
//     ctx = canvas.getContext('2d');
//   }

//   function setActive(active) {
//     isActive = Boolean(active);
//     if (isActive && !rafId) {
//       if (!canvas) init();
//       loop();
//     } else if (!isActive && rafId) {
//       cancelAnimationFrame(rafId);
//       rafId = null;
//     }
//   }

//   function updateState(state) {
//     const m = state.match || {};
//     const batsmen = m.batsmen || [];
//     const striker = batsmen.find((b) => b.onStrike || String(b.name).includes('*')) || batsmen[0] || {};
//     const nonStriker = batsmen.find((b) => b !== striker) || batsmen[1] || {};

//     const primary = getComputedStyle(document.documentElement).getPropertyValue('--team-primary').trim() || '#0284c7';

//     matchData = {
//       battingTeam: m.battingTeam || 'LIVE',
//       runs: m.runs ?? 0,
//       wickets: m.wickets ?? 0,
//       overs: m.overs || '0.0',
//       crr: m.crr || '0.00',
//       status: m.status || m.title || '',
//       striker: {
//         name: String(striker.fullName || striker.name || 'Batter 1').replace('*', ''),
//         runs: striker.runs ?? '0',
//         balls: striker.balls ?? '0'
//       },
//       nonStriker: {
//         name: String(nonStriker.fullName || nonStriker.name || 'Batter 2').replace('*', ''),
//         runs: nonStriker.runs ?? '0',
//         balls: nonStriker.balls ?? '0'
//       },
//       bowler: {
//         name: m.bowler?.fullName || m.bowler?.name || 'Bowler',
//         figures: m.bowler?.figures || '0-0 (0.0)'
//       },
//       batColor: primary,
//       bowlColor: primary === '#dc2626' ? '#0284c7' : '#e11d48',
//       ticker: state.channelName || 'LIVE CRICKET'
//     };
//   }

//   function triggerAction(type) {
//     const valid = ['FOUR', 'SIX', 'WICKET'].includes(type) ? type : 'NORMAL';
//     anim.action = valid;
//     anim.phase = 'runup';
//     anim.timer = 0;
//     anim.ballTrail = [];
//     anim.sparks = [];
//     anim.stumpsBroken = false;
//     anim.stumpPieces = [];
//     anim.shotAngle = (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.55);
//   }

//   function spawnSparks(x, y, color, count = 28) {
//     for (let i = 0; i < count; i++) {
//       const a = Math.random() * Math.PI * 2;
//       const spd = 2 + Math.random() * 7;
//       anim.sparks.push({
//         x, y,
//         vx: Math.cos(a) * spd,
//         vy: Math.sin(a) * spd - 2,
//         life: 1,
//         color,
//         size: 2.5 + Math.random() * 3.5
//       });
//     }
//   }

//   function breakStumps(x, y) {
//     anim.stumpsBroken = true;
//     anim.stumpPieces = [-1, 0, 1].map((idx) => ({
//       x: x + idx * 8,
//       y,
//       vx: idx * 3.5 + (Math.random() - 0.5) * 4,
//       vy: -5 - Math.random() * 5,
//       rot: 0,
//       vrot: (Math.random() - 0.5) * 0.35
//     }));
//     spawnSparks(x, y - 16, '#ef4444', 36);
//     spawnSparks(x, y - 16, '#fde047', 18);
//   }

//   // ==================== DRAWING HELPERS ====================

//   function drawSkyAndStadium() {
//     // Night Sky
//     const sky = ctx.createLinearGradient(0, 0, 0, 480);
//     sky.addColorStop(0, '#020617');
//     sky.addColorStop(0.65, '#0f172a');
//     sky.addColorStop(1, '#1e293b');
//     ctx.fillStyle = sky;
//     ctx.fillRect(0, 0, 1920, 480);

//     // 4 Stadium Floodlight Towers + Volumetric Light Beams
//     const towers = [220, 620, 1300, 1700];
//     towers.forEach((tx, idx) => {
//       // Tower Pole
//       ctx.strokeStyle = '#334155';
//       ctx.lineWidth = 6;
//       ctx.beginPath();
//       ctx.moveTo(tx, 340);
//       ctx.lineTo(tx, 105);
//       ctx.stroke();

//       // Light Head
//       ctx.fillStyle = '#f8fafc';
//       ctx.fillRect(tx - 24, 92, 48, 18);

//       // Volumetric Cone Beam
//       const beam = ctx.createRadialGradient(tx, 105, 10, 960, 560, 780);
//       beam.addColorStop(0, 'rgba(224, 242, 254, 0.22)');
//       beam.addColorStop(0.5, 'rgba(56, 189, 248, 0.05)');
//       beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
//       ctx.fillStyle = beam;
//       ctx.beginPath();
//       ctx.moveTo(tx - 22, 105);
//       ctx.lineTo(tx + 22, 105);
//       ctx.lineTo(960 + (idx < 2 ? 260 : 520), 680);
//       ctx.lineTo(960 + (idx < 2 ? -520 : -260), 680);
//       ctx.closePath();
//       ctx.fill();
//     });

//     // Stadium Bowl Stands
//     ctx.fillStyle = '#0f172a';
//     ctx.beginPath();
//     ctx.ellipse(960, 450, 1050, 290, 0, Math.PI, 0);
//     ctx.fill();

//     // Animated Cheering Crowd
//     const cheerBoost = anim.phase === 'outcome' && anim.action !== 'NORMAL' ? 5 : 1.5;
//     crowdDots.forEach((d) => {
//       const bounce = Math.sin(t * 0.12 * cheerBoost + d.phase) * cheerBoost;
//       ctx.fillStyle = d.color;
//       ctx.globalAlpha = 0.72;
//       ctx.beginPath();
//       ctx.arc(d.x, d.y + bounce, d.size, 0, Math.PI * 2);
//       ctx.fill();
//     });
//     ctx.globalAlpha = 1;

//     // LED Perimeter Advertising Board
//     ctx.strokeStyle = '#0284c7';
//     ctx.lineWidth = 22;
//     ctx.beginPath();
//     ctx.ellipse(960, 495, 920, 125, 0, Math.PI * 1.04, Math.PI * 1.96);
//     ctx.stroke();

//     // Lush Striped Outfield
//     const grass = ctx.createRadialGradient(960, 580, 120, 960, 680, 1150);
//     grass.addColorStop(0, '#16a34a');
//     grass.addColorStop(0.55, '#15803d');
//     grass.addColorStop(1, '#052e16');
//     ctx.fillStyle = grass;
//     ctx.beginPath();
//     ctx.ellipse(960, 740, 1280, 420, 0, 0, Math.PI * 2);
//     ctx.fill();

//     // Mowed Grass Rings
//     ctx.strokeStyle = 'rgba(255,255,255,0.05)';
//     ctx.lineWidth = 26;
//     [280, 420, 580].forEach((r) => {
//       ctx.beginPath();
//       ctx.ellipse(960, 660, r * 1.85, r * 0.56, 0, 0, Math.PI * 2);
//       ctx.stroke();
//     });

//     // Boundary Rope
//     ctx.strokeStyle = anim.phase === 'outcome' && anim.action === 'FOUR' ? '#38bdf8' : 'rgba(255,255,255,0.85)';
//     ctx.lineWidth = 5;
//     ctx.beginPath();
//     ctx.ellipse(960, 645, 860, 225, 0, 0, Math.PI * 2);
//     ctx.stroke();

//     // 30-Yard Circle
//     ctx.strokeStyle = 'rgba(255,255,255,0.28)';
//     ctx.lineWidth = 2.5;
//     ctx.setLineDash([12, 10]);
//     ctx.beginPath();
//     ctx.ellipse(960, 640, 470, 130, 0, 0, Math.PI * 2);
//     ctx.stroke();
//     ctx.setLineDash([]);
//   }

//   function drawPitch() {
//     // 3D Perspective Pitch Trapezoid
//     const pitchGrad = ctx.createLinearGradient(0, 430, 0, 920);
//     pitchGrad.addColorStop(0, '#e2c799');
//     pitchGrad.addColorStop(0.5, '#d4b27d');
//     pitchGrad.addColorStop(1, '#b8925a');
//     ctx.fillStyle = pitchGrad;
//     ctx.beginPath();
//     ctx.moveTo(895, 435); // Top-left (Batter end)
//     ctx.lineTo(1025, 435); // Top-right
//     ctx.lineTo(1140, 910); // Bottom-right (Bowler end)
//     ctx.lineTo(780, 910); // Bottom-left
//     ctx.closePath();
//     ctx.fill();

//     // Crease Lines (Batter End)
//     ctx.strokeStyle = '#ffffff';
//     ctx.lineWidth = 3;
//     ctx.beginPath();
//     ctx.moveTo(875, 470);
//     ctx.lineTo(1045, 470);
//     ctx.moveTo(888, 448);
//     ctx.lineTo(1032, 448);
//     ctx.stroke();

//     // Crease Lines (Bowler End)
//     ctx.lineWidth = 4;
//     ctx.beginPath();
//     ctx.moveTo(790, 825);
//     ctx.lineTo(1130, 825);
//     ctx.stroke();
//   }

//   function drawStumps(cx, cy, scale, broken = false) {
//     if (broken && anim.stumpPieces.length) {
//       anim.stumpPieces.forEach((p) => {
//         ctx.save();
//         ctx.translate(p.x, p.y);
//         ctx.rotate(p.rot);
//         ctx.fillStyle = '#fef08a';
//         ctx.fillRect(-2.5 * scale, -22 * scale, 5 * scale, 44 * scale);
//         ctx.restore();
//       });
//       return;
//     }

//     ctx.fillStyle = '#fef08a';
//     [-1, 0, 1].forEach((offset) => {
//       ctx.fillRect(cx + offset * 10 * scale - 2.5 * scale, cy - 46 * scale, 5 * scale, 46 * scale);
//     });
//     // Bails
//     ctx.fillStyle = '#ef4444';
//     ctx.fillRect(cx - 12 * scale, cy - 49 * scale, 24 * scale, 3.5 * scale);
//   }

//   function drawPlayer(x, y, scale, jerseyColor, role, swing = 0) {
//     ctx.save();
//     ctx.translate(x, y);
//     ctx.scale(scale, scale);

//     // Ground Shadow
//     ctx.fillStyle = 'rgba(0,0,0,0.35)';
//     ctx.beginPath();
//     ctx.ellipse(0, 6, 22, 7, 0, 0, Math.PI * 2);
//     ctx.fill();

//     // Legs / Pads
//     const legStride = role === 'bowler' ? Math.sin(t * 0.45) * 10 : 0;
//     ctx.fillStyle = role === 'batter' ? '#f8fafc' : jerseyColor;
//     ctx.fillRect(-11, -34, 9, 36 + legStride * 0.4);
//     ctx.fillRect(2, -34, 9, 36 - legStride * 0.4);

//     // Torso (Team Jersey)
//     ctx.fillStyle = jerseyColor;
//     ctx.beginPath();
//     ctx.roundRect(-15, -72, 30, 42, 8);
//     ctx.fill();

//     // Head / Helmet
//     ctx.fillStyle = role === 'batter' ? jerseyColor : '#e2a77f';
//     ctx.beginPath();
//     ctx.arc(0, -86, 13, 0, Math.PI * 2);
//     ctx.fill();
//     if (role === 'batter') {
//       // Helmet Grill
//       ctx.fillStyle = '#94a3b8';
//       ctx.fillRect(-8, -84, 16, 6);
//     }

//     // Bat (for Batter) or Bowling Arm (for Bowler)
//     if (role === 'batter') {
//       ctx.save();
//       ctx.translate(14, -52);
//       ctx.rotate(swing);
//       ctx.fillStyle = '#d97706'; // Handle
//       ctx.fillRect(-2, -16, 4, 16);
//       ctx.fillStyle = '#fde68a'; // Blade
//       ctx.fillRect(-5, 0, 10, 44);
//       ctx.restore();
//     } else if (role === 'bowler') {
//       ctx.save();
//       ctx.translate(16, -64);
//       ctx.rotate(swing);
//       ctx.strokeStyle = '#e2a77f';
//       ctx.lineWidth = 7;
//       ctx.lineCap = 'round';
//       ctx.beginPath();
//       ctx.moveTo(0, 0);
//       ctx.lineTo(0, -34);
//       ctx.stroke();
//       ctx.restore();
//     }

//     ctx.restore();
//   }

//   function drawNameTag(x, y, label, title, sub, accent) {
//     ctx.save();
//     ctx.fillStyle = 'rgba(7, 11, 22, 0.88)';
//     ctx.strokeStyle = accent;
//     ctx.lineWidth = 2;
//     ctx.beginPath();
//     ctx.roundRect(x - 135, y - 34, 270, 68, 12);
//     ctx.fill();
//     ctx.stroke();

//     ctx.fillStyle = accent;
//     ctx.font = '800 12px Inter, sans-serif';
//     ctx.textAlign = 'center';
//     ctx.fillText(label, x, y - 14);

//     ctx.fillStyle = '#f8fafc';
//     ctx.font = '800 20px Inter, sans-serif';
//     ctx.fillText(title.slice(0, 18), x, y + 8);

//     ctx.fillStyle = '#fde047';
//     ctx.font = '700 15px Chakra Petch, Inter, sans-serif';
//     ctx.fillText(sub, x, y + 26);
//     ctx.restore();
//   }

//   function drawBottomHud() {
//     // Sleek Integrated Score Strip at Bottom
//     ctx.fillStyle = 'rgba(6, 11, 24, 0.92)';
//     ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
//     ctx.lineWidth = 2;
//     ctx.beginPath();
//     ctx.roundRect(60, 945, 1800, 92, 16);
//     ctx.fill();
//     ctx.stroke();

//     // Team + Score Pill
//     ctx.fillStyle = matchData.batColor;
//     ctx.beginPath();
//     ctx.roundRect(60, 945, 360, 92, [16, 0, 0, 16]);
//     ctx.fill();

//     ctx.fillStyle = '#ffffff';
//     ctx.font = '900 22px Inter, sans-serif';
//     ctx.textAlign = 'left';
//     ctx.fillText(matchData.battingTeam, 92, 980);

//     ctx.font = '900 44px Chakra Petch, Inter, sans-serif';
//     ctx.fillText(`${matchData.runs}/${matchData.wickets}`, 92, 1024);

//     ctx.font = '700 20px Inter, sans-serif';
//     ctx.fillStyle = 'rgba(255,255,255,0.9)';
//     ctx.fillText(`(${matchData.overs} ov)`, 275, 1020);

//     // Center Match Status & CRR
//     ctx.fillStyle = '#fde047';
//     ctx.font = '800 24px Inter, sans-serif';
//     ctx.textAlign = 'center';
//     ctx.fillText(matchData.status.slice(0, 62), 1020, 986);

//     ctx.fillStyle = '#cbd5e1';
//     ctx.font = '700 18px Inter, sans-serif';
//     ctx.fillText(`CRR: ${matchData.crr}  •  Non-Striker: ${matchData.nonStriker.name} ${matchData.nonStriker.runs}(${matchData.nonStriker.balls})`, 1020, 1020);

//     // Right Live Tag
//     ctx.fillStyle = '#ef4444';
//     ctx.beginPath();
//     ctx.arc(1660, 991, 8, 0, Math.PI * 2);
//     ctx.fill();

//     ctx.fillStyle = '#f8fafc';
//     ctx.font = '900 20px Inter, sans-serif';
//     ctx.textAlign = 'left';
//     ctx.fillText(matchData.ticker.slice(0, 16), 1680, 998);
//   }

//   // ==================== ANIMATION LOOP ====================

//   function updateAndDrawScene() {
//     anim.timer++;

//     // Phase durations (in frames at 60fps)
//     let bowlerY = 910;
//     let bowlerArm = 0;
//     let batterSwing = 0.25;
//     let ball = null;

//     if (anim.phase === 'runup') {
//       const p = Math.min(anim.timer / 55, 1);
//       bowlerY = 930 - p * 115; // Runs up to bowling crease (815)
//       bowlerArm = p * Math.PI * 2;
//       if (p >= 1) {
//         anim.phase = 'delivery';
//         anim.timer = 0;
//         anim.ballTrail = [];
//       }
//     } else if (anim.phase === 'delivery') {
//       bowlerY = 815;
//       const p = Math.min(anim.timer / 34, 1);
//       bowlerArm = Math.PI * 2 + p * 0.9;

//       // Ball travels from Bowler (975, 730) -> Bounce (960, 560) -> Batter (960, 465)
//       const bx = 975 + (960 - 975) * p;
//       const by = 730 + (465 - 730) * p;
//       const arc = p < 0.65 ? Math.sin((p / 0.65) * Math.PI) * -28 : Math.sin(((p - 0.65) / 0.35) * Math.PI) * -22;
//       const br = 9 - p * 4;
//       ball = { x: bx, y: by + arc, r: br, color: '#ffffff' };

//       if (p > 0.6) batterSwing = -1.2 * ((p - 0.6) / 0.4); // Backlift

//       if (p >= 1) {
//         anim.phase = 'outcome';
//         anim.timer = 0;
//         if (anim.action === 'WICKET') {
//           breakStumps(960, 448);
//         } else if (anim.action === 'SIX') {
//           spawnSparks(960, 465, '#c084fc', 30);
//         } else if (anim.action === 'FOUR') {
//           spawnSparks(960, 465, '#38bdf8', 24);
//         }
//       }
//     } else if (anim.phase === 'outcome') {
//       bowlerY = 815;
//       const p = Math.min(anim.timer / 95, 1);
//       batterSwing = anim.action === 'WICKET' ? -0.4 : 1.55; // Follow-through swing

//       if (anim.action === 'FOUR') {
//         const dist = Math.min(p * 1.4, 1);
//         const bx = 960 + Math.sin(anim.shotAngle) * 780 * dist;
//         const by = 465 + Math.cos(anim.shotAngle) * 210 * dist;
//         ball = { x: bx, y: by, r: 6.5, color: '#38bdf8' };
//       } else if (anim.action === 'SIX') {
//         const dist = Math.min(p * 1.25, 1);
//         const bx = 960 + Math.sin(anim.shotAngle) * 860 * dist;
//         const by = 465 - Math.sin(dist * Math.PI) * 380 - dist * 160;
//         ball = { x: bx, y: by, r: 7 + Math.sin(dist * Math.PI) * 5, color: '#e879f9' };
//         if (anim.timer === 55) spawnSparks(bx, by, '#fde047', 40);
//       } else if (anim.action === 'NORMAL') {
//         const dist = Math.min(p * 1.3, 1);
//         const bx = 960 + Math.sin(anim.shotAngle) * 290 * dist;
//         const by = 465 + Math.cos(anim.shotAngle) * 140 * dist;
//         ball = { x: bx, y: by, r: 5.5, color: '#ffffff' };
//       }

//       // Physics for flying stumps on Wicket
//       if (anim.stumpsBroken) {
//         anim.stumpPieces.forEach((sp) => {
//           sp.x += sp.vx;
//           sp.y += sp.vy;
//           sp.vy += 0.35;
//           sp.rot += sp.vrot;
//         });
//       }

//       if (p >= 1) {
//         // Loop back to normal delivery automatically
//         anim.action = 'NORMAL';
//         anim.phase = 'runup';
//         anim.timer = 0;
//         anim.stumpsBroken = false;
//         anim.ballTrail = [];
//       }
//     }

//     // Draw Layers in Perspective Order (Far -> Near)
//     drawSkyAndStadium();
//     drawPitch();

//     // Wicketkeeper behind batter stumps
//     drawPlayer(960, 425, 0.72, matchData.bowlColor, 'keeper', 0);

//     // Batter Stumps
//     drawStumps(960, 452, 0.9, anim.stumpsBroken);

//     // Striker (Batter)
//     drawPlayer(935, 476, 0.95, matchData.batColor, 'batter', batterSwing);

//     // Non-Striker (at bowler end side)
//     drawPlayer(830, 800, 1.35, matchData.batColor, 'batter', 0.2);

//     // Ball + Glowing Trail
//     if (ball) {
//       anim.ballTrail.push({ x: ball.x, y: ball.y, r: ball.r });
//       if (anim.ballTrail.length > 16) anim.ballTrail.shift();

//       anim.ballTrail.forEach((pt, idx) => {
//         ctx.fillStyle = ball.color;
//         ctx.globalAlpha = (idx / anim.ballTrail.length) * 0.65;
//         ctx.beginPath();
//         ctx.arc(pt.x, pt.y, pt.r * (idx / anim.ballTrail.length), 0, Math.PI * 2);
//         ctx.fill();
//       });
//       ctx.globalAlpha = 1;

//       ctx.fillStyle = ball.color;
//       ctx.shadowColor = ball.color;
//       ctx.shadowBlur = 14;
//       ctx.beginPath();
//       ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
//       ctx.fill();
//       ctx.shadowBlur = 0;
//     }

//     // Bowler Stumps (foreground)
//     drawStumps(960, 840, 1.45, false);

//     // Bowler (foreground running in)
//     drawPlayer(995, bowlerY, 1.45, matchData.bowlColor, 'bowler', bowlerArm);

//     // Sparks / Fireworks Particles
//     anim.sparks = anim.sparks.filter((s) => s.life > 0);
//     anim.sparks.forEach((s) => {
//       s.x += s.vx;
//       s.y += s.vy;
//       s.vy += 0.12;
//       s.life -= 0.022;
//       ctx.fillStyle = s.color;
//       ctx.globalAlpha = Math.max(s.life, 0);
//       ctx.beginPath();
//       ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
//       ctx.fill();
//     });
//     ctx.globalAlpha = 1;

//     // Live Floating Player Nameplates
//     drawNameTag(
//       1210, 455,
//       '● ON STRIKE',
//       matchData.striker.name,
//       `${matchData.striker.runs} (${matchData.striker.balls})`,
//       '#4ade80'
//     );
//     drawNameTag(
//       1275, 815,
//       '● BOWLING',
//       matchData.bowler.name,
//       matchData.bowler.figures,
//       '#38bdf8'
//     );

//     drawBottomHud();
//   }

//   function loop() {
//     if (!isActive) return;
//     t++;
//     ctx.clearRect(0, 0, 1920, 1080);
//     updateAndDrawScene();
//     rafId = requestAnimationFrame(loop);
//   }

//   return { init, setActive, updateState, triggerAction };
// })();