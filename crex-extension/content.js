// ============================================================
// CREX DOM SCRAPER v13 (LIVE + SCORECARD + INFO + POINTS TABLE)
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
badge.textContent = 'OBS Sync v13: Scanning...';
document.body.appendChild(badge);

function getText(selector, root = document) {
  const el = root.querySelector(selector);
  return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
}

function cleanImgUrl(imgEl) {
  if (!imgEl) return '';
  const src = imgEl.getAttribute('src') || imgEl.currentSrc || imgEl.src || '';
  return src.startsWith('http') ? src : '';
}

function cleanRowName(cellEl, fallbackText = '') {
  const linkTxt = cellEl?.querySelector('a')?.textContent?.replace(/\s+/g, ' ').trim();
  const raw = linkTxt || fallbackText || '';
  return raw
    .replace(/\|?\s*\b(IMPACT|SUB|BATTING)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getMatchKeyFromUrl() {
  const parts = window.location.pathname
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  const filtered = parts.filter(
    (p) =>
      !/^(cricket-live-score|live|scorecard|info|match-details|match-info|stats|discussions|news|points-table)$/i.test(
        p
      )
  );
  return filtered.join('/').toLowerCase() || '';
}

function getActiveMatchTeams() {
  const teams = new Set();
  const key = getMatchKeyFromUrl();
  const slugMatch = key.match(/([a-z0-9]+)-vs-([a-z0-9]+)/i);
  if (slugMatch) {
    teams.add(slugMatch[1].toUpperCase());
    teams.add(slugMatch[2].toUpperCase());
  }

  document
    .querySelectorAll('.team-name.team-1, .team-name.team-2, .team-inning .team-name')
    .forEach((el) => {
      const t = el.textContent.replace(/PP/gi, '').trim().toUpperCase();
      if (t && /^[A-Z0-9-]{2,8}$/.test(t)) teams.add(t);
    });

  return Array.from(teams);
}

function parseScore(raw) {
  const match = raw.match(/(\d+)\s*[\/\-]\s*(\d+)/);
  if (match) return { runs: Number(match[1]), wickets: Number(match[2]) };
  const single = raw.match(/(\d+)/);
  return { runs: single ? Number(single[1]) : 0, wickets: 0 };
}

function extractTeamName() {
  const teamEl =
    document.querySelector('.live-score-card .team-name.team-1') ||
    document.querySelector('.team-name.team-1');
  if (!teamEl) return '';
  const textNode = Array.from(teamEl.childNodes).find(
    (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()
  );
  const raw = textNode
    ? textNode.textContent.trim()
    : teamEl.textContent.replace(/PP/g, '').trim();
  return raw.toUpperCase();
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
  const cards = Array.from(
    document.querySelectorAll('app-match-live-player .batsmen-partnership')
  );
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
    const shortName = cleanRowName(card, getText('.batsmen-name p', card));
    const fullName =
      cleanRowName(card, getText('.p-name', card) || getText('.player-wrapper p', card)) ||
      shortName;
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
  const teams = Array.from(
    document.querySelectorAll('.odds-session-left .teamNameScreenText')
  ).map((e) => e.textContent.trim());
  const pcts = Array.from(
    document.querySelectorAll('.odds-session-left .percentageScreenText')
  ).map((e) => e.textContent.trim());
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
    if (desc || over) return [over, pair, desc].filter(Boolean).join(' • ');
  }
  return '';
}

function scrapeLiveTab() {
  const rawScore =
    getText('.team-score .runs > span:first-child') || getText('.team-score .runs');
  if (!rawScore) return null;

  const rawTitle = getText('h1.name-wrapper') || document.title.replace(' | CREX', '');
  const title = rawTitle.replace(/\s*live$/i, '').trim();
  const battingTeam = extractTeamName();
  if (!battingTeam) return null;

  const teamLogo = cleanImgUrl(document.querySelector('.team-inning .team-img img'));
  const isPowerplay = Boolean(document.querySelector('.team-name.team-1 .pp-icon'));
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
    matchKey: getMatchKeyFromUrl(),
    matchTeams: getActiveMatchTeams(),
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
  let scorecardTeam = '';

  document.querySelectorAll('button, div, span').forEach((el) => {
    if (el.children.length <= 3) {
      const txt = el.textContent.replace(/\s+/g, ' ').trim();
      const pillMatch = txt.match(/^([A-Z0-9-]{2,8})\s+\d+[-/]\d+\s*\([\d.]+\)$/);
      if (pillMatch) {
        if (!inningsSummary.includes(txt)) inningsSummary.push(txt);
        const cls =
          String(el.className || '') + ' ' + String(el.parentElement?.className || '');
        if (/active|selected/i.test(cls)) scorecardTeam = pillMatch[1].toUpperCase();
      }
    }
  });

  if (!scorecardTeam && inningsSummary[0]) {
    scorecardTeam = inningsSummary[0].split(/\s+/)[0].toUpperCase();
  }

  const tables = Array.from(document.querySelectorAll('table'));

  const battingCard = [];
  const batTable = tables.find(
    (t) => /Batter/i.test(t.textContent) && /SR/i.test(t.textContent)
  );
  if (batTable) {
    batTable.querySelectorAll('tr').forEach((tr) => {
      if (tr.querySelector('th')) return;
      const tds = Array.from(tr.querySelectorAll('td'));
      const cells = tds.map((td) => td.textContent.replace(/\s+/g, ' ').trim());
      if (cells.length >= 6) {
        const name = cleanRowName(tds[0], cells[0]);
        const dismissal = cells.length >= 7 ? cells[1] : '';
        const offset = cells.length >= 7 ? 2 : 1;
        const imgs = tr.querySelectorAll('img');
        const profileUrl = tr.querySelector('a[href*="/player/"]')?.getAttribute('href') || '';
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
            profileUrl,
            isBatting: /Batting/i.test(dismissal)
          });
        }
      }
    });
  }

  const bowlingCard = [];
  const bowlTable = tables.find(
    (t) =>
      /Bowler|Bowling/i.test(t.textContent) &&
      /(ER|ECO|Econ)/i.test(t.textContent) &&
      !/Batter/i.test(t.querySelector('tr')?.textContent || '')
  );
  if (bowlTable) {
    bowlTable.querySelectorAll('tr').forEach((tr) => {
      if (tr.querySelector('th')) return;
      const tds = Array.from(tr.querySelectorAll('td'));
      const cells = tds.map((td) => td.textContent.replace(/\s+/g, ' ').trim());
      if (cells.length >= 5 && cells[0] && !/Bowler|Bowling/i.test(cells[0])) {
        const name = cleanRowName(tds[0], cells[0]);
        const hasMaidens = cells.length >= 6;
        const imgs = tr.querySelectorAll('img');
        const profileUrl = tr.querySelector('a[href*="/player/"]')?.getAttribute('href') || '';
        bowlingCard.push({
          name,
          overs: cells[1] || '0.0',
          maidens: hasMaidens ? cells[2] : '0',
          runs: hasMaidens ? cells[3] : cells[2],
          wickets: hasMaidens ? cells[4] : cells[3],
          econ: hasMaidens ? cells[5] : cells[4],
          photo: cleanImgUrl(imgs[0]),
          jersey: cleanImgUrl(imgs[1]),
          profileUrl
        });
      }
    });
  }

  const fow = [];
  const fowTable = tables.find(
    (t) =>
      /Score/i.test(t.textContent) &&
      /Overs/i.test(t.textContent) &&
      /Batter/i.test(t.textContent)
  );
  if (fowTable) {
    fowTable.querySelectorAll('tr').forEach((tr) => {
      if (tr.querySelector('th')) return;
      const cells = Array.from(tr.querySelectorAll('td')).map((td) =>
        td.textContent.replace(/\s+/g, ' ').trim()
      );
      if (cells.length >= 3 && /\d+[-/]\d+/.test(cells[1])) {
        fow.push({ batter: cells[0], score: cells[1], overs: cells[2] });
      }
    });
  }

  let extras = '';
  for (const el of document.querySelectorAll('div, tr, p')) {
    const txt = el.textContent.replace(/\s+/g, ' ').trim();
    if (/^Extras\s*:/i.test(txt) && txt.length < 100) {
      extras = txt.replace(/^Extras\s*:\s*/i, '');
      break;
    }
  }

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
      const name = cleanRowName(el, txt.replace(/Avg:\s*[\d.]*/i, '').trim());
      if (name && !seenNames.has(name.toLowerCase())) {
        seenNames.add(name.toLowerCase());
        yetToBat.push({
          name,
          avg: avgMatch ? avgMatch[0].trim() : 'Avg: -',
          photo,
          jersey,
          profileUrl
        });
      }
    }
  });

  return {
    source: 'scorecard',
    matchKey: getMatchKeyFromUrl(),
    matchTeams: getActiveMatchTeams(),
    scorecardTeam,
    inningsSummary: inningsSummary.slice(0, 2),
    battingCard,
    bowlingCard,
    fow,
    extras,
    yetToBat
  };
}

// ================= POINTS TABLE & KEY STATS (/stats) SCRAPER =================
function scrapePointsTableTab() {
  const ptHost = document.querySelector('app-series-points-table-shared');
  const ksHost = document.querySelector('app-key-stats');

  let headers = ['TEAM', 'P', 'W', 'L', 'NR', 'NRR', 'PTS'];
  const rows = [];

  const ptTable =
    ptHost?.querySelector('table') ||
    Array.from(document.querySelectorAll('table')).find((tbl) => {
      const txt = (tbl.innerText || '').toUpperCase();
      return txt.includes('TEAM') && txt.includes('PTS');
    });

  if (ptTable) {
    const allTrs = Array.from(ptTable.querySelectorAll('tr'));
    const headerTr = allTrs.find((tr) => tr.querySelectorAll('th').length >= 4);
    if (headerTr) {
      const ths = Array.from(headerTr.querySelectorAll('th'))
        .map((th) => th.textContent.replace(/\s+/g, ' ').trim().toUpperCase())
        .filter(Boolean);
      if (ths.length >= 4) headers = ths;
    }

    allTrs.forEach((tr) => {
      if (tr === headerTr || tr.querySelectorAll('th').length > 0) return;
      const tds = Array.from(tr.querySelectorAll('td'));
      if (tds.length < 4) return;

      const firstTd = tds[0];
      const logo = cleanImgUrl(firstTd.querySelector('img'));
      const team =
        firstTd.querySelector('.team-wrapper > div:last-child')?.textContent?.trim() ||
        firstTd.textContent.replace(/\s+/g, ' ').trim();

      const vals = tds.slice(1).map((td) => td.textContent.replace(/\s+/g, ' ').trim());
      if (team && !/^team$/i.test(team) && vals.length >= 3) {
        rows.push({ team, logo, vals });
      }
    });
  }

  // Key Stats cards (Most Runs, Most Wickets, Most Sixes, Best Strike Rate)
  const keyStats = [];
  const cards = Array.from(
    (ksHost || document).querySelectorAll('app-player-stat-card .key-stat')
  );

  cards.forEach((card) => {
    const title = getText('.stat-title', card).toUpperCase();
    const name = getText('.name-wrapper .name', card);
    const team = getText('.name-wrapper .team-name', card);
    const valEl =
      card.querySelector('.stat-double-value > div:first-child') ||
      card.querySelector('.stat-single-value');
    const value = valEl ? valEl.textContent.replace(/\s+/g, ' ').trim() : '';

    const playerImgs = Array.from(card.querySelectorAll('app-player-profile-img img'));
    const photo = cleanImgUrl(playerImgs[0]);
    const jersey = cleanImgUrl(playerImgs[1]);

    if (name && value) {
      keyStats.push({ title: title || 'KEY STAT', name, team, value, photo, jersey });
    }
  });

  if (!rows.length && !keyStats.length) return null;

  const rawTitle =
    getText('h1.name-wrapper') || document.title.split('|')[0].trim();

  return {
    source: 'points_table',
    matchKey: getMatchKeyFromUrl(),
    matchTeams: getActiveMatchTeams(),
    seriesTitle:
      rawTitle.replace(/\s*(points table|stats)$/i, '').trim() + ' — POINTS TABLE',
    headers,
    rows,
    keyStats: keyStats.slice(0, 4),
    updatedAt: new Date().toISOString()
  };
}

// ================= MATCH DETAILS (/match-details) SCRAPER =================
function scrapeMatchInfoTab() {
  const bodyText = document.body.innerText || '';
  const extractLine = (regex) => {
    const m = bodyText.match(regex);
    return m ? m[1].replace(/\s+/g, ' ').trim() : '';
  };

  const rawTitle = getText('h1.name-wrapper') || document.title.replace(' | CREX', '');
  const title = rawTitle.replace(/\s*(info|match details)$/i, '').trim();
  const toss = extractLine(/([^\n]*(?:won the toss|opt to|elected to)[^\n]*)/i);

  const weatherReport =
    extractLine(/Weather\s*&\s*Pitch\s*Report[\s\n]+([^\n]{15,240})/i) ||
    extractLine(/(Weather in [^\n]{15,220})/i) ||
    extractLine(/(\d+(?:\.\d+)?\s*°\s*C[^\n]{0,60})/i);

  const venue =
    extractLine(
      /([A-Za-z0-9 .,'-]{4,60}(?:Stadium|Ground|Oval|Park|Arena)[^\n]{0,40})/i
    ) ||
    extractLine(/(?:Venue|Stadium)\s*[:\n]\s*([^\n]{5,90})/i) ||
    getText('.match-venue, .venue-name, .stadium-name');

  const pitch = extractLine(
    /(?:Pitch|Pace|Spin|Batting|Bowling friendly)\s*[:\n]\s*([^\n]{5,90})/i
  );

  const h2hMatch = bodyText.match(
    /Head to Head[\s\S]{0,160}?([A-Z0-9-]{2,8})\s+(\d+\s*-\s*\d+)\s+([A-Z0-9-]{2,8})/i
  );
  const headToHead = h2hMatch
    ? { team1: h2hMatch[1], score: h2hMatch[2], team2: h2hMatch[3] }
    : null;

  const h2hMatches = [];
  const h2hBlock = bodyText.match(/Head to Head[\s\S]{0,1400}/i)?.[0] || '';
  const h2hRowRegex =
    /([A-Z0-9-]{2,8})\s+(\d+\/\d+\s+[\d.]+)\s+([A-Z0-9- ]{2,18}\s+Won)[^\n]*\n?[^\n]{0,45}\s+([A-Z0-9-]{2,8})\s+([\d.]+\s+\d+\/\d+|\d+\/\d+\s+[\d.]+)/gi;
  let hm;
  while ((hm = h2hRowRegex.exec(h2hBlock)) !== null && h2hMatches.length < 5) {
    h2hMatches.push({
      t1: hm[1].trim(),
      s1: hm[2].trim(),
      result: hm[3].trim(),
      t2: hm[4].trim(),
      s2: hm[5].trim()
    });
  }

  const teamComparison = [];
  const compBlock = bodyText.match(/Team Comparison[\s\S]{0,900}/i)?.[0] || '';
  ['Matches Played', 'Win', 'Avg Score', 'Highest Score', 'Lowest Score'].forEach((lbl) => {
    const r = new RegExp(`([\\d.%]+)\\s+${lbl}\\s+([\\d.%]+)`, 'i');
    const cm = compBlock.match(r);
    if (cm) teamComparison.push({ label: lbl, v1: cm[1], v2: cm[2] });
  });

  const teamForm = [];
  const formBlock = bodyText.match(/Team Form[\s\S]{0,400}/i)?.[0] || '';
  const formLines = formBlock
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  for (let i = 0; i < formLines.length; i++) {
    const tokens = [];
    let j = i + 1;
    while (j < formLines.length && /^[WLDNT*]$/i.test(formLines[j])) {
      tokens.push(formLines[j].toUpperCase());
      j++;
    }
    if (
      tokens.length >= 3 &&
      formLines[i].length >= 2 &&
      formLines[i].length <= 24 &&
      !/Team Form|Last 5/i.test(formLines[i])
    ) {
      teamForm.push({ team: formLines[i], results: tokens.slice(0, 5) });
      i = j - 1;
    }
  }

  let xiContainer = document.body;
  const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, div, p'));
  const xiHead = headings.find(
    (el) =>
      el.children.length <= 2 &&
      /Playing XI/i.test(el.textContent) &&
      el.textContent.trim().length < 55
  );
  if (xiHead && xiHead.parentElement) xiContainer = xiHead.parentElement;

  let squadTeam = '';
  const xiTeamsMatch = xiHead?.textContent?.match(/([A-Z0-9-]{2,8})\s*&\s*([A-Z0-9-]{2,8})/i);
  const xiButtons = Array.from(
    xiContainer.querySelectorAll('button, [role="tab"], div')
  ).filter((el) => {
    if (el.children.length > 1) return false;
    const t = el.textContent.trim().toUpperCase();
    if (xiTeamsMatch) {
      return t === xiTeamsMatch[1].toUpperCase() || t === xiTeamsMatch[2].toUpperCase();
    }
    return /^[A-Z0-9-]{2,8}$/.test(t);
  });

  for (const btn of xiButtons) {
    const cls = String(btn.className || '');
    const bg = window.getComputedStyle(btn).backgroundColor || '';
    const isColoredBg =
      bg &&
      bg !== 'rgba(0, 0, 0, 0)' &&
      bg !== 'rgb(255, 255, 255)' &&
      bg !== 'transparent';
    if (/active|selected/i.test(cls) || isColoredBg) {
      squadTeam = btn.textContent.trim().toUpperCase();
      break;
    }
  }
  if (!squadTeam && xiTeamsMatch) squadTeam = xiTeamsMatch[1].toUpperCase();

  const playingXI = [];
  const seen = new Set();
  const benchEl = Array.from(xiContainer.querySelectorAll('div, p, h3, h4, span')).find(
    (el) => el.children.length === 0 && /^On Bench$/i.test(el.textContent.trim())
  );

  const playerLinks = Array.from(
    xiContainer.querySelectorAll('a[href*="/player/"], .playing-xi-card, .player-card')
  );
  for (const el of playerLinks) {
    if (benchEl && benchEl.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
      break;
    const imgs = Array.from(el.querySelectorAll('img'));
    const photo = cleanImgUrl(imgs[0]);
    const jersey = cleanImgUrl(imgs[1]);
    const profileUrl =
      el.getAttribute('href') ||
      el.querySelector('a[href*="/player/"]')?.getAttribute('href') ||
      '';
    const lines = (el.innerText || '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const name = cleanRowName(el, lines[0] || '');
    const role = lines[1] || '';

    if (name && name.length >= 2 && name.length <= 36 && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      playingXI.push({ name, role, photo, jersey, profileUrl });
      if (playingXI.length >= 11) break;
    }
  }

  return {
    source: 'info',
    matchKey: getMatchKeyFromUrl(),
    matchTeams: getActiveMatchTeams(),
    title,
    toss,
    venue,
    weather: weatherReport,
    pitch,
    headToHead,
    h2hMatches,
    teamComparison,
    teamForm: teamForm.slice(0, 2),
    squadTeam,
    playingXI
  };
}

let lastPayloadStr = '';
let lastPushTime = 0;

const syncInterval = setInterval(() => {
  if (!chrome.runtime?.id) {
    clearInterval(syncInterval);
    badge.textContent = 'OBS Sync v13: Refresh Tab';
    badge.style.color = '#facc15';
    return;
  }

  const pathname = window.location.pathname;
  if (/\/player\//i.test(pathname)) {
    badge.textContent = 'OBS Sync v13: Player Profile';
    badge.style.color = '#38bdf8';
    return;
  }

  const isPointsTable =
    Boolean(document.querySelector('app-series-points-table-shared')) ||
    /\/stats(\/|$|\?)|points-table/i.test(pathname);
  const isInfo =
    !isPointsTable && /\/match-details|\/info(\/|$|\?)|match-info/i.test(pathname);
  const isScorecard =
    !isPointsTable &&
    !isInfo &&
    (/scorecard/i.test(pathname) ||
      Boolean(
        Array.from(document.querySelectorAll('table')).find(
          (t) => /Batter/i.test(t.textContent) && /SR/i.test(t.textContent)
        )
      ));
  const hasLiveCard = Boolean(document.querySelector('.live-score-card'));

  if (!isPointsTable && !isInfo && !isScorecard && !hasLiveCard) {
    badge.textContent = 'OBS Sync v13: Open a Live Match';
    badge.style.color = '#94a3b8';
    return;
  }

  let payload = null;
  try {
    if (isPointsTable) payload = scrapePointsTableTab();
    else if (isInfo) payload = scrapeMatchInfoTab();
    else if (isScorecard) payload = scrapeScorecardTab();
    else payload = scrapeLiveTab();
  } catch (err) {
    console.warn('[OBS Sync v13] Scrape error:', err);
    return;
  }

  if (!payload) return;

  const payloadStr = JSON.stringify(payload);
  const now = Date.now();
  if (payloadStr === lastPayloadStr && now - lastPushTime < 8000) return;

  try {
    chrome.runtime.sendMessage({ type: 'PUSH_SCORE', payload }, (res) => {
      if (chrome.runtime.lastError || !res || !res.ok) {
        lastPayloadStr = '';
        badge.textContent = 'OBS Sync v13: Server Offline';
        badge.style.color = '#f87171';
        return;
      }

      lastPayloadStr = payloadStr;
      lastPushTime = Date.now();

      if (isPointsTable) {
        badge.textContent = `OBS Sync v13: POINTS TABLE (${payload.rows.length}T • ${payload.keyStats.length} Stats)`;
        badge.style.color = '#38bdf8';
        badge.style.borderColor = '#38bdf8';
      } else if (isInfo) {
        badge.textContent = `OBS Sync v13: INFO (${payload.squadTeam || 'XI'}: ${payload.playingXI.length} Players)`;
        badge.style.color = '#c084fc';
        badge.style.borderColor = '#c084fc';
      } else if (isScorecard) {
        badge.textContent = `OBS Sync v13: SCORECARD (${payload.battingCard.length}B / ${payload.bowlingCard.length}W)`;
        badge.style.color = '#facc15';
        badge.style.borderColor = '#facc15';
      } else {
        badge.textContent = `OBS Sync v13: LIVE (${payload.battingTeam} ${payload.runs}/${payload.wickets})`;
        badge.style.color = '#4ade80';
        badge.style.borderColor = '#4ade80';
      }
    });
  } catch (err) {
    lastPayloadStr = '';
  }
}, 900);