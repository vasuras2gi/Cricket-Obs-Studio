// ============================================================
// CREX DOM SCRAPER v8 (PHOTOS + HYPHEN TEAMS + SAFE SYNC)
// ============================================================

document.getElementById('obs-sync-badge')?.remove();

const badge = document.createElement('div');
badge.id = 'obs-sync-badge';
badge.style.cssText = `
  position: fixed; bottom: 16px; right: 16px; z-index: 999999;
  background: #0f172a; color: #38bdf8; border: 2px solid #38bdf8;
  padding: 8px 14px; border-radius: 999px; font: 700 13px system-ui;
  box-shadow: 0 6px 20px rgba(0,0,0,0.45); pointer-events: none;
`;
badge.textContent = 'OBS Sync v8: Scanning...';
document.body.appendChild(badge);

function getText(selector, root = document) {
  const el = root.querySelector(selector);
  return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
}

function cleanImgUrl(imgEl) {
  const src = imgEl?.getAttribute('src') || '';
  return src.startsWith('http') ? src : '';
}

function parseScore(raw) {
  const match = raw.match(/(\d+)\s*[\/\-]\s*(\d+)/);
  if (match) return { runs: Number(match[1]), wickets: Number(match[2]) };
  const single = raw.match(/(\d+)/);
  return { runs: single ? Number(single[1]) : 0, wickets: 0 };
}

function extractTeamName() {
  const teamEl = document.querySelector('.team-name.team-1');
  if (!teamEl) return 'LIVE';
  const textNode = Array.from(teamEl.childNodes).find(
    (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()
  );
  return textNode ? textNode.textContent.trim() : teamEl.textContent.replace(/PP/g, '').trim();
}

function extractRates() {
  let crr = '0.00';
  let rrr = '';
  document.querySelectorAll('.team-run-rate .title').forEach((el) => {
    const label = el.textContent.trim();
    const val = el.querySelector('.data')?.textContent?.trim() || '';
    if (/CRR/i.test(label) && val) crr = val;
    if (/RRR/i.test(label) && val) rrr = val;
  });
  return { crr, rrr };
}

function extractPlayers() {
  const cards = Array.from(document.querySelectorAll('app-match-live-player .batsmen-partnership'));
  const batsmen = [];
  let bowler = {
    name: 'Bowler',
    fullName: 'Bowler',
    figures: '0-0 (0.0)',
    econ: '',
    photo: '',
    jersey: '',
    profileUrl: ''
  };

  cards.forEach((card) => {
    const isBowler = Boolean(card.querySelector('.bowler'));
    const shortName = getText('.batsmen-name p', card);
    const fullName = getText('.p-name', card) || getText('.player-wrapper p', card) || shortName;
    if (!shortName) return;

    const profileUrl =
      card.querySelector('a[href*="/player/"]')?.getAttribute('href') ||
      card.closest('a[href*="/player/"]')?.getAttribute('href') ||
      '';
    const imgs = Array.from(card.querySelectorAll('.batsmen-image img'));
    const photo = cleanImgUrl(imgs[0]);
    const jersey = cleanImgUrl(imgs[1]);

    const scoreParts = Array.from(card.querySelectorAll('.batsmen-score p')).map((p) =>
      p.textContent.trim()
    );
    const statText = getText('.player-strike-wrapper', card);

    if (isBowler) {
      const econMatch = statText.match(/Econ:\s*([\d.]+)/i);
      bowler = {
        name: shortName,
        fullName,
        figures: scoreParts.join(' ') || '0-0 (0.0)',
        econ: econMatch ? econMatch[1] : '',
        photo,
        jersey,
        profileUrl
      };
    } else {
      const onStrike = Boolean(card.querySelector('.circle-strike-icon'));
      const runs = scoreParts[0] || '0';
      const balls = (scoreParts[1] || '0').replace(/[()]/g, '');
      const fours = statText.match(/4s:\s*(\d+)/i)?.[1] || '0';
      const sixes = statText.match(/6s:\s*(\d+)/i)?.[1] || '0';
      const sr = statText.match(/SR:\s*([\d.]+)/i)?.[1] || '0.00';

      batsmen.push({
        name: onStrike ? `${shortName}*` : shortName,
        fullName: onStrike ? `${fullName}*` : fullName,
        onStrike,
        runs,
        balls,
        fours,
        sixes,
        sr,
        photo,
        jersey,
        profileUrl
      });
    }
  });

  return { batsmen, bowler };
}

function extractOversTimeline() {
  const slides = Array.from(document.querySelectorAll('.overs-timeline .overs-slide'));
  return slides
    .slice(-3)
    .map((slide) => {
      const label = getText('.content > span', slide);
      const balls = Array.from(slide.querySelectorAll('.over-ball'))
        .map((b) => b.textContent.trim())
        .filter((t) => t && t.length <= 4);
      const total = getText('.total', slide);
      return { label, balls, total };
    })
    .filter((o) => o.label);
}

function extractProjectedScore() {
  const host = document.querySelector('app-match-projected-score');
  if (!host) return null;
  const headers = Array.from(host.querySelectorAll('.pr-table-head .rr-data')).map((el) =>
    el.textContent.trim()
  );
  const overLabels = Array.from(host.querySelectorAll('.bg-projected .over-text')).map((el) =>
    el.textContent.trim()
  );
  const rows = Array.from(host.querySelectorAll('table.p-score tbody tr')).map((tr, i) => ({
    overs: overLabels[i] || '',
    values: Array.from(tr.querySelectorAll('.over-data')).map((td) => td.textContent.trim())
  }));

  if (!headers.length || !rows.length) return null;
  return { headers, rows };
}

function extractWinProb() {
  const teams = Array.from(document.querySelectorAll('.odds-session-left .teamNameScreenText')).map((e) =>
    e.textContent.trim()
  );
  const pcts = Array.from(document.querySelectorAll('.odds-session-left .percentageScreenText')).map((e) =>
    e.textContent.trim()
  );
  const barEl = document.getElementById('favTeamProgress');
  if (teams.length >= 2 && pcts.length >= 2) {
    return {
      team1: teams[0],
      team1Pct: pcts[0],
      team2: teams[1],
      team2Pct: pcts[1],
      color: barEl?.style?.background || '#38bdf8'
    };
  }
  return null;
}

function extractLatestCommentary() {
  const cards = Array.from(document.querySelectorAll('#topDiv .cm-b-roundcard')).slice(0, 4);
  for (const card of cards) {
    const over = getText('.cm-b-over', card);
    const pair = getText('.cm-b-comment-c1', card);
    const desc = getText('.cm-b-comment-c2', card);
    if (desc || over) {
      return [over, pair, desc].filter(Boolean).join(' • ');
    }
  }
  return '';
}

function scrapeLiveTab() {
  const rawTitle = getText('h1.name-wrapper') || document.title.replace(' | CREX', '');
  const title = rawTitle.replace(/\s*live$/i, '').trim();

  const battingTeam = extractTeamName();
  const teamLogo = cleanImgUrl(document.querySelector('.team-inning .team-img img'));
  const isPowerplay = Boolean(document.querySelector('.team-name.team-1 .pp-icon'));

  const rawScore = getText('.team-score .runs > span:first-child') || getText('.team-score .runs');
  const { runs, wickets } = parseScore(rawScore);

  const overs = getText('.team-score .over-text') || '0.0';
  const { crr, rrr } = extractRates();

  const status = getText('.final-result.comment') || getText('.final-result') || title;
  const ballEvent = getText('.team-result .result-box');

  const { batsmen, bowler } = extractPlayers();
  const oversTimeline = extractOversTimeline();
  const projectedScore = extractProjectedScore();

  const balls = Array.from(document.querySelectorAll('.overs-timeline .over-ball'))
    .map((el) => el.textContent.trim())
    .filter((t) => t && t.length <= 4)
    .slice(-6);

  const partnership = getText('.p-lw-card .p-ship').replace(/^P'ship\s*:\s*/i, '');
  const lastWicket = getText('.p-lw-card .l-wicket').replace(/^Last Wkt\s*:\s*/i, '');
  const winProb = extractWinProb();
  const commentary = extractLatestCommentary();

  return {
    source: 'live',
    title,
    battingTeam,
    teamLogo,
    isPowerplay,
    runs,
    wickets,
    overs,
    crr,
    target: rrr ? `RRR: ${rrr}` : '',
    status,
    ballEvent,
    partnership,
    lastWicket,
    winProb,
    commentary,
    batsmen: batsmen.length ? batsmen : undefined,
    bowler: bowler.name !== 'Bowler' ? bowler : undefined,
    recentBalls: balls,
    oversTimeline,
    projectedScore
  };
}

function scrapeScorecardTab() {
  const inningsSummary = [];
  document.querySelectorAll('button, div, span').forEach((el) => {
    if (el.children.length <= 3) {
      const txt = el.textContent.replace(/\s+/g, ' ').trim();
      if (/^[A-Z0-9-]{2,8}\s+\d+[-/]\d+\s*\([\d.]+\)$/.test(txt) && !inningsSummary.includes(txt)) {
        inningsSummary.push(txt);
      }
    }
  });

  const activeTabBtn = document.querySelector('button.active, .tab-active, [class*="active"]');
  const activeTabTxt = activeTabBtn ? activeTabBtn.textContent.trim() : '';
  const activeTeamMatch =
    activeTabTxt.match(/^([A-Z0-9-]{2,8})\b/i) ||
    (inningsSummary[0] ? inningsSummary[0].match(/^([A-Z0-9-]{2,8})\b/i) : null);
  const scorecardTeam = activeTeamMatch ? activeTeamMatch[1].toUpperCase() : '';

  const tables = Array.from(document.querySelectorAll('table'));

  // Batting Scorecard Table
  const battingCard = [];
  const batTable = tables.find((t) => /Batter/i.test(t.textContent) && /SR/i.test(t.textContent));
  if (batTable) {
    batTable.querySelectorAll('tbody tr').forEach((tr) => {
      const cells = Array.from(tr.querySelectorAll('td')).map((td) =>
        td.textContent.replace(/\s+/g, ' ').trim()
      );
      if (cells.length >= 6) {
        const name = cells[0];
        const dismissal = cells.length >= 7 ? cells[1] : '';
        const offset = cells.length >= 7 ? 2 : 1;
        const imgs = tr.querySelectorAll('img');
        if (name && !/Extras|Total/i.test(name)) {
          battingCard.push({
            name,
            dismissal,
            runs: cells[offset] || '0',
            balls: cells[offset + 1] || '0',
            fours: cells[offset + 2] || '0',
            sixes: cells[offset + 3] || '0',
            sr: cells[offset + 4] || '0.00',
            photo: cleanImgUrl(imgs[0]),
            jersey: cleanImgUrl(imgs[1]),
            isBatting: /Batting/i.test(dismissal)
          });
        }
      }
    });
  }

  // Bowling Scorecard Table
  const bowlingCard = [];
  const bowlTable = tables.find(
    (t) =>
      /Bowler|Bowling/i.test(t.textContent) &&
      /(ER|ECO|Econ)/i.test(t.textContent) &&
      !/Batter/i.test(t.querySelector('thead')?.textContent || '')
  );
  if (bowlTable) {
    bowlTable.querySelectorAll('tbody tr').forEach((tr) => {
      const cells = Array.from(tr.querySelectorAll('td')).map((td) =>
        td.textContent.replace(/\s+/g, ' ').trim()
      );
      if (cells.length >= 5 && cells[0] && !/Bowler|Bowling/i.test(cells[0])) {
        const hasMaidens = cells.length >= 6;
        const imgs = tr.querySelectorAll('img');
        bowlingCard.push({
          name: cells[0],
          overs: cells[1] || '0.0',
          maidens: hasMaidens ? cells[2] : '0',
          runs: hasMaidens ? cells[3] : cells[2],
          wickets: hasMaidens ? cells[4] : cells[3],
          econ: hasMaidens ? cells[5] : cells[4],
          photo: cleanImgUrl(imgs[0]),
          jersey: cleanImgUrl(imgs[1])
        });
      }
    });
  }

  // Extras
  let extras = '';
  const allEls = Array.from(document.querySelectorAll('div, tr, p'));
  for (const el of allEls) {
    const txt = el.textContent.replace(/\s+/g, ' ').trim();
    if (/^Extras\s*:/i.test(txt) && txt.length < 100) {
      extras = txt.replace(/^Extras\s*:\s*/i, '');
      break;
    }
  }

  // Yet To Bat Cards
  const yetToBat = [];
  const seenNames = new Set();
  document.querySelectorAll('div').forEach((el) => {
    const imgs = el.querySelectorAll('img');
    if (imgs.length === 0 || imgs.length > 2) return;
    const txt = el.textContent.replace(/\s+/g, ' ').trim();
    if (/Avg:/i.test(txt) && txt.length < 65) {
      const photo = cleanImgUrl(imgs[0]);
      const jersey = cleanImgUrl(imgs[1]);
      const profileUrl =
        el.querySelector('a[href*="/player/"]')?.getAttribute('href') ||
        el.closest('a[href*="/player/"]')?.getAttribute('href') ||
        '';
      const avgMatch = txt.match(/Avg:\s*[\d.]*/i);
      const name = txt.replace(/Avg:\s*[\d.]*/i, '').trim();
      if (name && !seenNames.has(name)) {
        seenNames.add(name);
        yetToBat.push({ name, avg: avgMatch ? avgMatch[0].trim() : 'Avg: -', photo, jersey, profileUrl });
      }
    }
  });

  return {
    source: 'scorecard',
    scorecardTeam,
    inningsSummary: inningsSummary.slice(0, 2),
    battingCard,
    bowlingCard,
    extras,
    yetToBat
  };
}

let lastPayloadStr = '';
let lastPushTime = 0;

const syncInterval = setInterval(() => {
  if (!chrome.runtime?.id) {
    clearInterval(syncInterval);
    badge.textContent = 'OBS Sync v8: Refresh Tab';
    badge.style.color = '#facc15';
    badge.style.borderColor = '#facc15';
    return;
  }

  if (/\/player\//i.test(window.location.pathname)) {
    badge.textContent = 'OBS Sync v8: Player Profile Ready';
    badge.style.color = '#38bdf8';
    badge.style.borderColor = '#38bdf8';
    return;
  }

  const isScorecard =
    /scorecard/i.test(window.location.pathname) ||
    Boolean(
      Array.from(document.querySelectorAll('table')).find(
        (t) => /Batter/i.test(t.textContent) && /SR/i.test(t.textContent)
      )
    );

  const hasLiveCard = Boolean(document.querySelector('.live-score-card'));

  if (!isScorecard && !hasLiveCard) {
    badge.textContent = 'OBS Sync v8: Open a Live Match';
    badge.style.color = '#94a3b8';
    badge.style.borderColor = '#64748b';
    return;
  }

  let payload;
  try {
    payload = isScorecard ? scrapeScorecardTab() : scrapeLiveTab();
  } catch (err) {
    console.warn('[OBS Sync v8] Scrape error:', err);
    return;
  }

  const payloadStr = JSON.stringify(payload);
  const now = Date.now();

  if (payloadStr === lastPayloadStr && now - lastPushTime < 5000) return;

  try {
    chrome.runtime.sendMessage({ type: 'PUSH_SCORE', payload }, (res) => {
      if (chrome.runtime.lastError || !res || !res.ok) {
        lastPayloadStr = '';
        badge.textContent = 'OBS Sync v8: Server Offline';
        badge.style.color = '#f87171';
        badge.style.borderColor = '#f87171';
        return;
      }

      lastPayloadStr = payloadStr;
      lastPushTime = Date.now();

      if (isScorecard) {
        badge.textContent = `OBS Sync v8: SCORECARD (${payload.battingCard.length}B / ${payload.bowlingCard.length}W)`;
        badge.style.color = '#facc15';
        badge.style.borderColor = '#facc15';
      } else {
        badge.textContent = `OBS Sync v8: LIVE (${payload.battingTeam} ${payload.runs}/${payload.wickets})`;
        badge.style.color = '#4ade80';
        badge.style.borderColor = '#4ade80';
      }
    });
  } catch (err) {
    lastPayloadStr = '';
  }
}, 700);