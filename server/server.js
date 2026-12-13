try {
  require("dotenv").config();
} catch (_) {}

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const path = require("path");
const os = require("os");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json({ limit: "5mb" }));
app.use(express.static(path.join(__dirname, "public")));

const ZONE_ANGLES = [
  { regex: /straight|down the ground|bowler/i, angle: 0 },
  { regex: /long off/i, angle: 25 },
  { regex: /mid off/i, angle: 35 },
  { regex: /extra cover/i, angle: 55 },
  { regex: /cover point|deep cover|cover/i, angle: 75 },
  { regex: /backward point|point/i, angle: 100 },
  { regex: /third man|gully|slip/i, angle: 135 },
  { regex: /fine leg|behind square|wicketkeeper|keeper/i, angle: 215 },
  { regex: /backward square/i, angle: 245 },
  { regex: /square leg/i, angle: 265 },
  { regex: /midwicket|mid-wicket/i, angle: 300 },
  { regex: /long on|cow corner/i, angle: 330 },
  { regex: /mid on/i, angle: 342 },
];

function getShotAngle(commentary = "") {
  for (const z of ZONE_ANGLES) {
    if (z.regex.test(commentary)) {
      return z.angle + Math.floor(Math.random() * 12 - 6);
    }
  }
  return Math.floor(Math.random() * 360);
}

function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "localhost";
}

function detectWicketAction(text = "") {
  const s = String(text).toLowerCase();
  if (/hit\s*wicket|hit\s*wkt/.test(s))
    return { action: "HIT_WICKET", label: "HIT WICKET!" };
  if (/run\s*out|runout/.test(s))
    return { action: "RUN_OUT", label: "RUN OUT!" };
  if (/caught|catch|c\s+&|c\s+[a-z]/.test(s))
    return { action: "CAUGHT", label: "CAUGHT OUT!" };
  if (/lbw/.test(s)) return { action: "LBW", label: "OUT! LBW" };
  if (/stump/.test(s)) return { action: "STUMPED", label: "STUMPED OUT!" };
  return { action: "BOWLED", label: "WICKET!" };
}

function computeProjectedScore(
  runs,
  oversStr,
  crrStr,
  title = "",
  status = "",
) {
  const [ovPart, ballPart] = String(oversStr || "0.0").split(".");
  const bowledOvers = (Number(ovPart) || 0) + (Number(ballPart) || 0) / 6;
  const curRuns = Number(runs) || 0;
  const crr = Number(crrStr) || (bowledOvers > 0 ? curRuns / bowledOvers : 0);
  if (bowledOvers <= 0 || crr <= 0) return null;

  const isMultiDay =
    /test|day \d|trail|lead|session|stumps|trophy|first class/i.test(
      `${title} ${status}`,
    );
  const isODI =
    !isMultiDay && (bowledOvers > 20 || /odi|one day|list a|50/i.test(title));

  let targetOvers = 20;
  let label = "20 Overs";
  if (isMultiDay) {
    targetOvers = Math.ceil((bowledOvers + 15) / 5) * 5;
    label = `${targetOvers} Overs`;
  } else if (isODI) {
    targetOvers = 50;
    label = "50 Overs";
  }

  const rem = Math.max(targetOvers - bowledOvers, 0);
  const rates = [crr, crr + 1, crr + 2, crr + 3];
  const headers = rates.map((r, i) =>
    i === 0 ? `${r.toFixed(2)}*` : r.toFixed(2),
  );
  const values = rates.map((r) => String(Math.round(curRuns + rem * r)));

  return { headers, rows: [{ overs: label, values }] };
}

function upsertLiveBowler(bowlingCard, liveBowler) {
  if (!liveBowler || !liveBowler.name || liveBowler.name === "Bowler")
    return bowlingCard;
  const fig = String(liveBowler.figures || "");
  const m = fig.match(/(\d+)\s*[-/]\s*(\d+)\s*\(([\d.]+)\)/);
  if (!m) return bowlingCard;

  const entry = {
    name: liveBowler.fullName || liveBowler.name,
    wickets: m[1],
    runs: m[2],
    overs: m[3],
    maidens: "0",
    econ: liveBowler.econ || "0.00",
    photo: liveBowler.photo || "",
    jersey: liveBowler.jersey || "",
  };

  const list = [...(bowlingCard || [])];
  const idx = list.findIndex((b) =>
    b.name
      .toLowerCase()
      .includes(liveBowler.name.toLowerCase().split(" ").pop()),
  );
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      ...entry,
      maidens: list[idx].maidens || "0",
      photo: entry.photo || list[idx].photo || "",
      jersey: entry.jersey || list[idx].jersey || "",
    };
  } else {
    list.unshift(entry);
  }
  return list.slice(0, 8);
}

let autoPopupTimers = [];
let isAutoPopup = false;
let baseBoard = "none"; // Remembers whether you are on "none" (Main Board) or "cric_live"
let lastOverAutoTriggered = "";

function clearAutoTimers() {
  autoPopupTimers.forEach((t) => clearTimeout(t));
  autoPopupTimers = [];
  isAutoPopup = false;
}

const playerProfileCache = new Map();

function stripTags(html = "") {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function parseCrexPlayerHtml(html) {
  const cleanHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");

  const text = stripTags(cleanHtml);

  const age = text.match(/\b(\d{2}\s*yrs)\b/i)?.[1] || "";
  const style =
    text.match(
      /\b(?:Left|Right)\s*Handed\s*(?:Batter|Batsman|Bowler|All[- ]?Rounder)\b/i,
    )?.[0] || "";
  const ranking =
    text.match(
      /#\d+\s+(?:Batter|Bowler|All[- ]?Rounder)\s+in\s+(?:Test|ODI|T20I?)/i,
    )?.[0] || "";

  const recentBatting = [];
  const batFormRegex =
    /(\d+\s*\(\d+\)\s*\*?)\s+(vs\s+[A-Za-z0-9\- ]+,\s*[A-Za-z0-9 \-]{2,18})/gi;
  let m;
  while ((m = batFormRegex.exec(text)) !== null && recentBatting.length < 6) {
    recentBatting.push({ score: m[1].trim(), vs: m[2].trim() });
  }

  const recentBowling = [];
  const bowlFormRegex =
    /(\d+-\d+)\s+(vs\s+[A-Za-z0-9\- ]+,\s*[A-Za-z0-9 \-]{2,18})/gi;
  while ((m = bowlFormRegex.exec(text)) !== null && recentBowling.length < 6) {
    recentBowling.push({ fig: m[1].trim(), vs: m[2].trim() });
  }

  const careerBatting = [];
  const careerBowling = [];
  const tableMatches = cleanHtml.match(/<table[\s\S]*?<\/table>/gi) || [];

  tableMatches.forEach((tbl) => {
    const rows = (tbl.match(/<tr[\s\S]*?<\/tr>/gi) || []).map((tr) =>
      (tr.match(/<t[hd][\s\S]*?<\/t[hd]>/gi) || []).map((cell) =>
        stripTags(cell),
      ),
    );
    if (rows.length < 2) return;

    const headStr = rows[0].join(" ");
    const isBatTable = /Format/i.test(headStr) && /100s|HS/i.test(headStr);
    const isBowlTable = /Format/i.test(headStr) && /Econ|Best|5W/i.test(headStr);

    if (isBatTable && !careerBatting.length) {
      rows.slice(1).forEach((c) => {
        if (c.length >= 8 && c[0]) {
          careerBatting.push({
            format: c[0],
            mat: c[1],
            inn: c[2],
            r: c[3],
            hundreds: c[4],
            fifties: c[5],
            hs: c[6],
            sr: c[7],
            avg: c[8] || "-",
          });
        }
      });
    } else if (isBowlTable && !careerBowling.length) {
      rows.slice(1).forEach((c) => {
        if (c.length >= 7 && c[0]) {
          careerBowling.push({
            format: c[0],
            mat: c[1],
            inn: c[2],
            w: c[3],
            econ: c[4],
            avg: c[5],
            best: c[6],
            w3: c[7] || "0",
            w5: c[8] || "0",
            sr: c[9] || "-",
          });
        }
      });
    }
  });

  return {
    age,
    style,
    ranking,
    recentBatting,
    recentBowling,
    careerBatting,
    careerBowling,
  };
}

async function fetchCrexCareer(profileUrl) {
  if (!profileUrl) return null;
  const fullUrl = profileUrl.startsWith("http")
    ? profileUrl
    : `https://crex.com${profileUrl}`;
  if (playerProfileCache.has(fullUrl)) return playerProfileCache.get(fullUrl);

  try {
    const res = await fetch(fullUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const parsed = parseCrexPlayerHtml(html);
    if (
      parsed.careerBatting.length ||
      parsed.careerBowling.length ||
      parsed.recentBatting.length ||
      parsed.recentBowling.length
    ) {
      playerProfileCache.set(fullUrl, parsed);
    }
    return parsed;
  } catch (err) {
    console.log("[Profile Fetch Error]", err.message);
    return null;
  }
}

let state = {
  customFlags: { team1: "", team2: "" },
  customColors: { bat: "", bowl: "" },
  // crowdSoundEnabled: true,
  customGradient: { enabled: false, c1: "#1d4ed8", c2: "#0f172a" },
  playerPhotos: {},
  theme: "fullscreen",
  activePopup: "none",
  spotlightPlayer: null,
  opponentInfo: { name: "OPP", score: "BOWL", prevScore: "" },
  prediction: {
    title: "MATCH PREDICTION",
    text: "Who will win today? Vote in Live Chat!",
  },
  autoDirector: true,
  autoPlayerPopup: true,
  showWagonWheel: true,
  channelName: "LIVE CRICKET",
  ticker: "Subscribe for Ball-by-Ball Live Coverage & Analysis!",
  lastUpdated: null,
  liveSyncedAt: null,
  scorecardSyncedAt: null,
  matchInfo: {
    venue: "",
    toss: "",
    weather: "",
    pitch: "",
    headToHead: null,
    h2hMatches: [],
    teamComparison: [],
    teamForm: [],
    playingXI: {},
  },
  match: {
    title: "LIVE CRICKET MATCH",
    battingTeam: "IND",
    teamLogo: "",
    isPowerplay: false,
    runs: 0,
    wickets: 0,
    overs: "0.0",
    crr: "0.00",
    target: "",
    status: "Waiting for CREX data...",
    ballEvent: "",
    partnership: "",
    lastWicket: "",
    winProb: null,
    commentary: "",
    batsmen: [
      {
        name: "Batsman 1*",
        runs: "0",
        balls: "0",
        fours: "0",
        sixes: "0",
        sr: "0.00",
      },
      {
        name: "Batsman 2",
        runs: "0",
        balls: "0",
        fours: "0",
        sixes: "0",
        sr: "0.00",
      },
    ],
    bowler: { name: "Bowler", figures: "0-0 (0.0)", econ: "" },
    recentBalls: [],
    oversTimeline: [],
    projectedScore: null,
    shots: [],
    inningsSummary: [],
    battingCard: [],
    bowlingCard: [],
    fow: [],
    extras: "",
    yetToBat: [],
    teamCards: {},
  },
};

function cachePlayerPhoto(p) {
  if (!p || !p.photo) return;
  const keys = [p.fullName, p.name]
    .filter(Boolean)
    .map((n) =>
      String(n)
        .replace(/\*|\(c\)|\(wk\)/gi, "")
        .trim()
        .toLowerCase(),
    );
  keys.forEach((k) => {
    if (k) state.playerPhotos[k] = { photo: p.photo, jersey: p.jersey || "" };
  });
}

async function openSpotlight(playerObj, autoCloseMs = 0, popupMode = "player") {
  if (!playerObj) return;
  const cleanName = String(playerObj.fullName || playerObj.name || "")
    .replace("*", "")
    .trim();
  const cachedPic = state.playerPhotos[cleanName.toLowerCase()] || {};

  clearAutoTimers();
  isAutoPopup = autoCloseMs > 0;

  state.spotlightPlayer = {
    ...playerObj,
    photo: playerObj.photo || cachedPic.photo || "",
    jersey: playerObj.jersey || cachedPic.jersey || "",
    careerLoading: Boolean(playerObj.profileUrl),
    career: null,
  };
  state.activePopup = popupMode;
  io.emit("state_update", state);

  if (autoCloseMs > 0) {
    const closeTimer = setTimeout(() => {
      if (isAutoPopup && state.activePopup === popupMode) {
        state.activePopup = baseBoard;
        isAutoPopup = false;
        io.emit("state_update", state);
      }
    }, autoCloseMs);
    autoPopupTimers.push(closeTimer);
  }

  if (playerObj.profileUrl) {
    const career = await fetchCrexCareer(playerObj.profileUrl);
    if (
      (state.activePopup === "player" || state.activePopup === "player_history") &&
      String(
        state.spotlightPlayer?.fullName || state.spotlightPlayer?.name || "",
      )
        .replace("*", "")
        .trim() === cleanName
    ) {
      state.spotlightPlayer = {
        ...state.spotlightPlayer,
        careerLoading: false,
        career,
      };
      io.emit("state_update", state);
    }
  }
}

app.get("/", (req, res) => res.redirect("/admin"));
app.get("/overlay", (req, res) =>
  res.sendFile(path.join(__dirname, "public", "overlay.html")),
);
app.get("/pro", (req, res) =>
  res.sendFile(path.join(__dirname, "public", "pro-overlay.html")),
);
app.get("/admin", (req, res) =>
  res.sendFile(path.join(__dirname, "public", "admin.html")),
);
app.get("/api/state", (req, res) => res.json(state));

app.post("/api/score", (req, res) => {
  const incoming = req.body;
  if (!incoming) return res.status(400).json({ error: "No data" });

  let eventPayload = null;
  let ballAction = null;

  // 1. MATCH INFO + PLAYING XI TAB (/match-details)
  if (incoming.source === "info") {
    if (incoming.venue) state.matchInfo.venue = incoming.venue;
    if (incoming.toss) state.matchInfo.toss = incoming.toss;
    if (incoming.weather) state.matchInfo.weather = incoming.weather;
    if (incoming.pitch) state.matchInfo.pitch = incoming.pitch;
    if (incoming.headToHead) state.matchInfo.headToHead = incoming.headToHead;
    if (incoming.h2hMatches?.length) state.matchInfo.h2hMatches = incoming.h2hMatches;
    if (incoming.teamComparison?.length) state.matchInfo.teamComparison = incoming.teamComparison;
    if (incoming.teamForm?.length) state.matchInfo.teamForm = incoming.teamForm;

    if (Array.isArray(incoming.playingXI) && incoming.playingXI.length) {
      const key = String(
        incoming.squadTeam || state.match.battingTeam || "TEAM1",
      ).toUpperCase();
      state.matchInfo.playingXI[key] = incoming.playingXI;
      incoming.playingXI.forEach(cachePlayerPhoto);
    }
    state.lastUpdated = Date.now();
    io.emit("state_update", state);
    return res.json({ ok: true });
  }

  // 2. SCORECARD TAB
  if (incoming.source === "scorecard") {
    if (incoming.inningsSummary?.length)
      state.match.inningsSummary = incoming.inningsSummary;
    if (incoming.battingCard?.length)
      state.match.battingCard = incoming.battingCard;
    if (incoming.bowlingCard?.length)
      state.match.bowlingCard = incoming.bowlingCard;
    if (incoming.fow?.length) state.match.fow = incoming.fow;
    if (incoming.extras) state.match.extras = incoming.extras;
    if (incoming.yetToBat?.length) state.match.yetToBat = incoming.yetToBat;

    const teamKey = String(
      incoming.scorecardTeam || state.match.battingTeam || "TEAM1",
    ).toUpperCase();
    const prevCard = state.match.teamCards[teamKey] || {};
    state.match.teamCards[teamKey] = {
      team: teamKey,
      battingCard: incoming.battingCard?.length
        ? incoming.battingCard
        : prevCard.battingCard || [],
      bowlingCard: incoming.bowlingCard?.length
        ? incoming.bowlingCard
        : prevCard.bowlingCard || [],
      fow: incoming.fow?.length ? incoming.fow : prevCard.fow || [],
      yetToBat: incoming.yetToBat?.length
        ? incoming.yetToBat
        : prevCard.yetToBat || [],
      extras: incoming.extras || prevCard.extras || "",
    };
    state.scorecardSyncedAt = Date.now();
  } else {
    // 3. LIVE TAB — Auto-clear stale data when switching to a different match
    if (
      incoming.title &&
      state.match.title &&
      state.match.title !== "LIVE CRICKET MATCH" &&
      incoming.title.toLowerCase() !== state.match.title.toLowerCase()
    ) {
      state.match.inningsSummary = [];
      state.match.battingCard = [];
      state.match.bowlingCard = [];
      state.match.fow = [];
      state.match.yetToBat = [];
      state.match.shots = [];
      state.match.teamCards = {};
      state.matchInfo = {
        venue: "",
        toss: "",
        weather: "",
        pitch: "",
        headToHead: null,
        h2hMatches: [],
        teamComparison: [],
        teamForm: [],
        playingXI: {},
      };
    }

    const prevRuns = Number(state.match.runs) || 0;
    const prevWickets = Number(state.match.wickets) || 0;
    const prevBatsmen = state.match.batsmen || [];
    const prevBowlerName = String(
      state.match.bowler?.fullName || state.match.bowler?.name || "",
    ).trim();
    const prevOvers = String(state.match.overs || "");
    const prevBallEvent = String(state.match.ballEvent || "");

    const newRuns = Number(incoming.runs) || 0;
    const newWickets = Number(incoming.wickets) || 0;
    const newOvers = String(incoming.overs || "");
    const newBallEvent = String(incoming.ballEvent || "").trim();
    const runDiff = newRuns - prevRuns;
    const angle = getShotAngle(incoming.commentary);

    let newArrival = null;

    if (state.liveSyncedAt) {
      if (newWickets > prevWickets) {
        const wkt = detectWicketAction(
          `${newBallEvent} ${incoming.lastWicket || ""} ${incoming.commentary || ""}`,
        );
        eventPayload = {
          type: "WICKET",
          title: wkt.label,
          subtitle: newBallEvent || incoming.lastWicket || "BATTER OUT",
        };
        ballAction = { action: wkt.action, runs: 0, angle, label: wkt.label };
      } else if (runDiff === 6) {
        eventPayload = {
          type: "SIX",
          title: "MAXIMUM SIX!",
          subtitle: "MASSIVE HIT INTO THE CROWD",
        };
        ballAction = { action: "SIX", runs: 6, angle, label: "SIX!" };
      } else if (runDiff === 4) {
        eventPayload = {
          type: "FOUR",
          title: "CRACKING FOUR!",
          subtitle: "BULLET TO THE BOUNDARY",
        };
        ballAction = { action: "FOUR", runs: 4, angle, label: "FOUR!" };
      } else if (
        /wide|wd/i.test(newBallEvent) &&
        newBallEvent !== prevBallEvent
      ) {
        ballAction = {
          action: "WIDE",
          runs: runDiff || 1,
          angle,
          label: "WIDE BALL",
        };
      } else if (
        /no ball|nb|free hit/i.test(newBallEvent) &&
        newBallEvent !== prevBallEvent
      ) {
        eventPayload = {
          type: "FREEHIT",
          title: "FREE HIT!",
          subtitle: "NO BALL — EXTRA DELIVERY",
        };
        ballAction = {
          action: "NOBALL",
          runs: runDiff || 1,
          angle,
          label: "NO BALL",
        };
      } else if (runDiff > 0 && runDiff <= 3) {
        ballAction = {
          action: `RUN_${runDiff}`,
          runs: runDiff,
          angle,
          label: `+${runDiff} RUN${runDiff > 1 ? "S" : ""}`,
        };
      } else if (prevOvers && newOvers !== prevOvers) {
        ballAction = { action: "DOT", runs: 0, angle, label: "DOT BALL • 0" };
      } else if (
        (newBallEvent === "0" || /^dot$/i.test(newBallEvent)) &&
        newBallEvent !== prevBallEvent
      ) {
        ballAction = { action: "DOT", runs: 0, angle, label: "DOT BALL • 0" };
      } else if (newBallEvent && newBallEvent !== prevBallEvent) {
        const ev = newBallEvent.toUpperCase();
        if (/STOP|ABORT|DEAD/.test(ev)) {
          ballAction = {
            action: "BOWLER_STOPPED",
            runs: 0,
            angle,
            label: "BOWLER STOPPED",
          };
        } else if (/^BALL$|BALL CHALU|IN PLAY/.test(ev)) {
          ballAction = {
            action: "BALL_LIVE",
            runs: 0,
            angle,
            label: "BALL IN PLAY!",
          };
        } else if (/BOUNCER/.test(ev)) {
          ballAction = { action: "BOUNCER", runs: 0, angle, label: "BOUNCER!" };
        } else if (/UMPIRE|REVIEW|DRS|CHECK/.test(ev)) {
          ballAction = {
            action: "THIRD_UMPIRE",
            runs: 0,
            angle,
            label: "THIRD UMPIRE",
          };
        } else if (/^OVER/.test(ev)) {
          ballAction = {
            action: "OVER_END",
            runs: 0,
            angle,
            label: "OVER COMPLETE",
          };
        }
      }

      // 50 / 100 Milestone
      (incoming.batsmen || []).forEach((b) => {
        const cleanName = String(b.name || "")
          .replace("*", "")
          .trim();
        const oldB = prevBatsmen.find(
          (p) =>
            String(p.name || "")
              .replace("*", "")
              .trim() === cleanName,
        );
        const oldR = Number(oldB?.runs || 0);
        const curR = Number(b.runs || 0);
        if (oldR < 50 && curR >= 50) {
          eventPayload = {
            type: "MILESTONE",
            title: "HALF CENTURY!",
            subtitle: `${b.fullName || b.name} • ${curR} (${b.balls})`,
          };
        } else if (oldR < 100 && curR >= 100) {
          eventPayload = {
            type: "MILESTONE",
            title: "CENTURY!",
            subtitle: `${b.fullName || b.name} • ${curR} (${b.balls})`,
          };
        }
      });

      // Wagon Wheel Shot Auto-Record
      if (runDiff > 0 && runDiff <= 6) {
        state.match.shots.push({
          runs: runDiff,
          angle,
          batter: incoming.batsmen?.find((b) => b.onStrike)?.name || "",
        });
        if (state.match.shots.length > 60) state.match.shots.shift();
      }




      // Auto New Batsman / New Bowler Intro Card
      const isLiveBoardActive =
        state.activePopup === "none" || state.activePopup === "cric_live";
      const cleanNewOvers = newOvers.replace(/[()]/g, "").trim();
      const cleanPrevOvers = prevOvers.replace(/[()]/g, "").trim();

      // Auto New Batsman / New Bowler Intro Card (works on BOTH Main Board & CricTalks Board)
      if (state.autoPlayerPopup && isLiveBoardActive) {
        const oldBatNames = prevBatsmen
          .map((b) => String(b.fullName || b.name || "").replace("*", "").trim())
          .filter((n) => n && !/^Batsman \d$/i.test(n));

        if (oldBatNames.length && incoming.batsmen?.length) {
          const arrivedBat = incoming.batsmen.find(
            (b) =>
              !oldBatNames.includes(
                String(b.fullName || b.name || "").replace("*", "").trim(),
              ),
          );
          if (arrivedBat) {
            newArrival = {
              ...arrivedBat,
              role: "NEW BATTER AT CREASE",
              isBowler: false,
            };
          }
        }

        const curBowlerName = String(
          incoming.bowler?.fullName || incoming.bowler?.name || "",
        ).trim();
        if (
          !newArrival &&
          prevBowlerName &&
          prevBowlerName !== "Bowler" &&
          curBowlerName &&
          curBowlerName !== "Bowler" &&
          curBowlerName !== prevBowlerName
        ) {
          newArrival = {
            ...incoming.bowler,
            role: "NEW BOWLER INTO ATTACK",
            isBowler: true,
          };
        }
      }

      // Auto-Director (Innings End & Over-End Slides — works on BOTH boards & handles "(4.0)")
      if (state.autoDirector && !newArrival) {
        const isInningsEnd =
          (newWickets === 10 && prevWickets < 10) ||
          /innings break|won by|match tied|stumps|lunch|tea/i.test(
            incoming.status || "",
          );

        const isOverComplete =
          (cleanNewOvers.endsWith(".0") &&
            cleanNewOvers !== "0.0" &&
            cleanPrevOvers &&
            cleanPrevOvers !== cleanNewOvers) ||
          (/^OVER$/i.test(newBallEvent) &&
            cleanNewOvers &&
            cleanNewOvers !== lastOverAutoTriggered);

        if (isInningsEnd && state.activePopup !== "innings_summary") {
          clearAutoTimers();
          state.activePopup = "innings_summary";
        } else if (isLiveBoardActive && isOverComplete) {
          lastOverAutoTriggered = cleanNewOvers;
          clearAutoTimers();
          isAutoPopup = true;
          state.activePopup = "partnership";

          // Partnership slide: 10 seconds (0s -> 10s)
          const t1 = setTimeout(() => {
            if (isAutoPopup && state.activePopup === "partnership") {
              state.activePopup = "innings_summary";
              io.emit("state_update", state);
            }
          }, 10000);

          // Innings Summary slide: 12 seconds (10s -> 22s), then back to CricTalks/Main board
          const t2 = setTimeout(() => {
            if (isAutoPopup && state.activePopup === "innings_summary") {
              state.activePopup = baseBoard;
              isAutoPopup = false;
              io.emit("state_update", state);
            }
          }, 22000);

          autoPopupTimers.push(t1, t2);
        } else if (
          isAutoPopup &&
          cleanPrevOvers &&
          cleanNewOvers !== cleanPrevOvers &&
          !cleanNewOvers.endsWith(".0")
        ) {
          clearAutoTimers();
          state.activePopup = baseBoard;
        }
      }
    }

    const { source, ...liveFields } = incoming;
    Object.keys(liveFields).forEach((k) => {
      if (liveFields[k] === undefined) delete liveFields[k];
    });

    if (!liveFields.projectedScore) {
      liveFields.projectedScore = computeProjectedScore(
        liveFields.runs,
        liveFields.overs,
        liveFields.crr,
        liveFields.title,
        liveFields.status,
      );
    }

    state.match = { ...state.match, ...liveFields };

    if (liveFields.bowler) {
      state.match.bowlingCard = upsertLiveBowler(
        state.match.bowlingCard,
        liveFields.bowler,
      );
    }

    state.liveSyncedAt = Date.now();

    if (newArrival) {
      (state.match.batsmen || []).forEach(cachePlayerPhoto);
      if (state.match.bowler) cachePlayerPhoto(state.match.bowler);
      state.lastUpdated = Date.now();
      openSpotlight(newArrival, 10000, "player");
      if (ballAction) io.emit("ball_update", ballAction);
      if (eventPayload) io.emit("trigger_event", eventPayload);
      return res.json({
        ok: true,
        autoEvent: eventPayload?.type || null,
        ballAction: ballAction?.action || null,
      });
    }
  }

  // Auto-cache every player's photo & jersey across all tabs
  (state.match.batsmen || []).forEach(cachePlayerPhoto);
  if (state.match.bowler) cachePlayerPhoto(state.match.bowler);
  (state.match.yetToBat || []).forEach(cachePlayerPhoto);
  (state.match.battingCard || []).forEach(cachePlayerPhoto);
  (state.match.bowlingCard || []).forEach(cachePlayerPhoto);

  state.lastUpdated = Date.now();
  io.emit("state_update", state);
  if (ballAction) io.emit("ball_update", ballAction);
  if (eventPayload) io.emit("trigger_event", eventPayload);

  res.json({
    ok: true,
    autoEvent: eventPayload?.type || null,
    ballAction: ballAction?.action || null,
  });
});

io.on("connection", (socket) => {
  socket.emit("state_update", state);

  socket.on("update_flags", (flags) => {
    state.customFlags = { ...state.customFlags, ...flags };
    io.emit("state_update", state);
  });

  socket.on("change_theme", (theme) => {
    state.theme = theme;
    io.emit("state_update", state);
  });

  socket.on("update_branding", ({ channelName, ticker }) => {
    if (channelName !== undefined) state.channelName = channelName;
    if (ticker !== undefined) state.ticker = ticker;
    io.emit("state_update", state);
  });

  socket.on("manual_update", (partialMatch) => {
    state.match = { ...state.match, ...partialMatch };
    state.lastUpdated = Date.now();
    io.emit("state_update", state);
  });

  socket.on("manual_event", (payload) => {
    const normalized =
      typeof payload === "string" ? { type: payload } : payload;
    const rawType = normalized.type || "DOT";
    const isDismissal = [
      "WICKET",
      "CAUGHT",
      "HIT_WICKET",
      "RUN_OUT",
      "LBW",
      "BOWLED",
      "STUMPED",
    ].includes(rawType);

    if (rawType !== "DOT") {
      io.emit("trigger_event", {
        ...normalized,
        type: isDismissal ? "WICKET" : rawType,
      });
    }

    io.emit("ball_update", {
      action: rawType,
      runs: rawType === "SIX" ? 6 : rawType === "FOUR" ? 4 : 0,
      angle: Math.floor(Math.random() * 360),
      label: normalized.title || rawType,
    });
  });

  socket.on("toggle_wagon_wheel", (show) => {
    state.showWagonWheel = Boolean(show);
    io.emit("state_update", state);
  });

  socket.on("clear_wagon_wheel", () => {
    state.match.shots = [];
    io.emit("state_update", state);
  });

  socket.on("add_manual_shot", ({ runs, angle }) => {
    const a = Number(angle) || Math.floor(Math.random() * 360);
    const r = Number(runs) || 4;
    state.match.shots.push({ runs: r, angle: a });
    if (state.match.shots.length > 60) state.match.shots.shift();
    io.emit("state_update", state);
    io.emit("ball_update", {
      action: r >= 6 ? "SIX" : r === 4 ? "FOUR" : `RUN_${r}`,
      runs: r,
      angle: a,
      label: `+${r} RUN${r > 1 ? "S" : ""}`,
    });
  });

  socket.on("set_popup", (popupName) => {
    clearAutoTimers();
    const next = popupName || "none";
    if (next === "none" || next === "cric_live") baseBoard = next;
    state.activePopup = next;
    io.emit("state_update", state);
  });


  socket.on("show_player_spotlight", (playerObj) => {
    openSpotlight(playerObj, 0, "player");
  });

  socket.on("show_player_history", (playerObj) => {
    openSpotlight(playerObj, 0, "player_history");
  });

  socket.on("update_opponent", (opp) => {
    state.opponentInfo = { ...state.opponentInfo, ...opp };
    io.emit("state_update", state);
  });

  socket.on("update_prediction", (pred) => {
    clearAutoTimers();
    state.prediction = { ...state.prediction, ...pred };
    state.activePopup = "prediction";
    io.emit("state_update", state);
  });

  socket.on("toggle_auto_director", (enabled) => {
    clearAutoTimers();
    state.autoDirector = Boolean(enabled);
    io.emit("state_update", state);
  });

  socket.on("set_auto_popup", (enabled) => {
    state.autoPlayerPopup = Boolean(enabled);
    io.emit("state_update", state);
  });

  socket.on("update_colors", (colors) => {
    state.customColors = { ...state.customColors, ...colors };
    io.emit("state_update", state);
  });

  socket.on("set_gradient", ({ enabled, c1, c2 }) => {
    state.customGradient = {
      enabled: Boolean(enabled),
      c1: c1 || "#1d4ed8",
      c2: c2 || "#0f172a",
    };
    io.emit("state_update", state);
  });
});

const PORT = process.env.PORT || 5000;
const LOCAL_IP = getLocalIp();
const BASE_URL = process.env.SERVER_URL || `http://localhost:${PORT}`;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`\n🚀 Broadcast Server Running!`);
  console.log(`🔥 Master Pro Board : ${BASE_URL}/pro`);
  console.log(`📺 Standard Overlay : ${BASE_URL}/overlay`);
  console.log(`🎛️  Admin Controller : ${BASE_URL}/admin`);
  console.log(
    `📱 PHONE ADMIN URL  : http://${LOCAL_IP}:${PORT}/admin  <-- Phone me ye kholein\n`,
  );
});







// const express = require("express");
// const http = require("http");
// const { Server } = require("socket.io");
// const cors = require("cors");
// const path = require("path");
// const os = require("os");

// const app = express();
// const server = http.createServer(app);
// const io = new Server(server, { cors: { origin: "*" } });

// app.use(cors());
// app.use(express.json({ limit: "2mb" }));
// app.use(express.static(path.join(__dirname, "public")));

// const ZONE_ANGLES = [
//   { regex: /straight|down the ground|bowler/i, angle: 0 },
//   { regex: /long off/i, angle: 25 },
//   { regex: /mid off/i, angle: 35 },
//   { regex: /extra cover/i, angle: 55 },
//   { regex: /cover point|deep cover|cover/i, angle: 75 },
//   { regex: /backward point|point/i, angle: 100 },
//   { regex: /third man|gully|slip/i, angle: 135 },
//   { regex: /fine leg|behind square|wicketkeeper|keeper/i, angle: 215 },
//   { regex: /backward square/i, angle: 245 },
//   { regex: /square leg/i, angle: 265 },
//   { regex: /midwicket|mid-wicket/i, angle: 300 },
//   { regex: /long on|cow corner/i, angle: 330 },
//   { regex: /mid on/i, angle: 342 },
// ];

// function getShotAngle(commentary = "") {
//   for (const z of ZONE_ANGLES) {
//     if (z.regex.test(commentary)) {
//       return z.angle + Math.floor(Math.random() * 12 - 6);
//     }
//   }
//   return Math.floor(Math.random() * 360);
// }

// function getLocalIp() {
//   const nets = os.networkInterfaces();
//   for (const name of Object.keys(nets)) {
//     for (const net of nets[name]) {
//       if (net.family === "IPv4" && !net.internal) {
//         return net.address;
//       }
//     }
//   }
//   return "localhost";
// }

// function detectWicketAction(text = "") {
//   const s = String(text).toLowerCase();
//   if (/hit\s*wicket|hit\s*wkt/.test(s))
//     return { action: "HIT_WICKET", label: "HIT WICKET!" };
//   if (/run\s*out|runout/.test(s))
//     return { action: "RUN_OUT", label: "RUN OUT!" };
//   if (/caught|catch|c\s+&|c\s+[a-z]/.test(s))
//     return { action: "CAUGHT", label: "CAUGHT OUT!" };
//   if (/lbw/.test(s)) return { action: "LBW", label: "OUT! LBW" };
//   if (/stump/.test(s)) return { action: "STUMPED", label: "STUMPED OUT!" };
//   return { action: "BOWLED", label: "WICKET!" };
// }

// // Auto-calculates Projected Score when CREX doesn't provide it (e.g. Test / First-Class)
// function computeProjectedScore(
//   runs,
//   oversStr,
//   crrStr,
//   title = "",
//   status = "",
// ) {
//   const [ovPart, ballPart] = String(oversStr || "0.0").split(".");
//   const bowledOvers = (Number(ovPart) || 0) + (Number(ballPart) || 0) / 6;
//   const curRuns = Number(runs) || 0;
//   const crr = Number(crrStr) || (bowledOvers > 0 ? curRuns / bowledOvers : 0);
//   if (bowledOvers <= 0 || crr <= 0) return null;

//   const isMultiDay =
//     /test|day \d|trail|lead|session|stumps|trophy|first class/i.test(
//       `${title} ${status}`,
//     );
//   const isODI =
//     !isMultiDay && (bowledOvers > 20 || /odi|one day|list a|50/i.test(title));

//   let targetOvers = 20;
//   let label = "20 Overs";
//   if (isMultiDay) {
//     targetOvers = Math.ceil((bowledOvers + 15) / 5) * 5;
//     label = `${targetOvers} Overs`;
//   } else if (isODI) {
//     targetOvers = 50;
//     label = "50 Overs";
//   }

//   const rem = Math.max(targetOvers - bowledOvers, 0);
//   const rates = [crr, crr + 1, crr + 2, crr + 3];
//   const headers = rates.map((r, i) =>
//     i === 0 ? `${r.toFixed(2)}*` : r.toFixed(2),
//   );
//   const values = rates.map((r) => String(Math.round(curRuns + rem * r)));

//   return { headers, rows: [{ overs: label, values }] };
// }

// // Upserts live bowler into bowlingCard so Bowling Scorecard is never blank
// function upsertLiveBowler(bowlingCard, liveBowler) {
//   if (!liveBowler || !liveBowler.name || liveBowler.name === "Bowler")
//     return bowlingCard;
//   const fig = String(liveBowler.figures || "");
//   const m = fig.match(/(\d+)\s*[-/]\s*(\d+)\s*\(([\d.]+)\)/);
//   if (!m) return bowlingCard;

//   const entry = {
//     name: liveBowler.fullName || liveBowler.name,
//     wickets: m[1],
//     runs: m[2],
//     overs: m[3],
//     maidens: "0",
//     econ: liveBowler.econ || "0.00",
//   };

//   const list = [...(bowlingCard || [])];
//   const idx = list.findIndex((b) =>
//     b.name
//       .toLowerCase()
//       .includes(liveBowler.name.toLowerCase().split(" ").pop()),
//   );
//   if (idx >= 0) {
//     list[idx] = { ...list[idx], ...entry, maidens: list[idx].maidens || "0" };
//   } else {
//     list.unshift(entry);
//   }
//   return list.slice(0, 8);
// }

// let autoPopupTimers = [];
// let isAutoPopup = false;

// function clearAutoTimers() {
//   autoPopupTimers.forEach((t) => clearTimeout(t));
//   autoPopupTimers = [];
//   isAutoPopup = false;
// }

// const playerProfileCache = new Map();

// function stripTags(html = '') {
//   return html
//     .replace(/<[^>]+>/g, ' ')
//     .replace(/&nbsp;/gi, ' ')
//     .replace(/&amp;/gi, '&')
//     .replace(/\s+/g, ' ')
//     .trim();
// }

// function parseCrexPlayerHtml(html) {
//   const cleanHtml = html
//     .replace(/<script[\s\S]*?<\/script>/gi, ' ')
//     .replace(/<style[\s\S]*?<\/style>/gi, ' ');

//   const text = stripTags(cleanHtml);

//   // 1. Basic Meta (Age, Batting/Bowling Style, Ranking)
//   const age = text.match(/\b(\d{2}\s*yrs)\b/i)?.[1] || '';
//   const style =
//     text.match(/\b(?:Left|Right)\s*Handed\s*(?:Batter|Batsman|Bowler|All[- ]?Rounder)\b/i)?.[0] || '';
//   const ranking =
//     text.match(/#\d+\s+(?:Batter|Bowler|All[- ]?Rounder)\s+in\s+(?:Test|ODI|T20I?)/i)?.[0] || '';

//   // 2. Recent Form (Last 6 Batting & Bowling)
//   const recentBatting = [];
//   const batFormRegex = /(\d+\s*\(\d+\)\s*\*?)\s+(vs\s+[A-Za-z0-9\- ]+,\s*(?:Test|ODI|T20I?|Multi Day|List A|IPL|T20))/gi;
//   let m;
//   while ((m = batFormRegex.exec(text)) !== null && recentBatting.length < 6) {
//     recentBatting.push({ score: m[1].trim(), vs: m[2].trim() });
//   }

//   const recentBowling = [];
//   const bowlFormRegex = /(\d+-\d+)\s+(vs\s+[A-Za-z0-9\- ]+,\s*(?:Test|ODI|T20I?|Multi Day|List A|IPL|T20))/gi;
//   while ((m = bowlFormRegex.exec(text)) !== null && recentBowling.length < 6) {
//     recentBowling.push({ fig: m[1].trim(), vs: m[2].trim() });
//   }

//   // 3. Career Batting & Bowling Tables
//   const careerBatting = [];
//   const careerBowling = [];
//   const tableMatches = cleanHtml.match(/<table[\s\S]*?<\/table>/gi) || [];

//   tableMatches.forEach((tbl) => {
//     const rows = (tbl.match(/<tr[\s\S]*?<\/tr>/gi) || []).map((tr) =>
//       (tr.match(/<t[hd][\s\S]*?<\/t[hd]>/gi) || []).map((cell) => stripTags(cell))
//     );
//     if (rows.length < 2) return;

//     const headStr = rows[0].join(' ');
//     const isBatTable = /Format/i.test(headStr) && /100s|HS/i.test(headStr);
//     const isBowlTable = /Format/i.test(headStr) && /Econ|Best|5W/i.test(headStr);

//     if (isBatTable && !careerBatting.length) {
//       rows.slice(1).forEach((c) => {
//         if (c.length >= 8 && c[0]) {
//           careerBatting.push({
//             format: c[0], mat: c[1], inn: c[2], r: c[3],
//             hundreds: c[4], fifties: c[5], hs: c[6], sr: c[7], avg: c[8] || '-'
//           });
//         }
//       });
//     } else if (isBowlTable && !careerBowling.length) {
//       rows.slice(1).forEach((c) => {
//         if (c.length >= 7 && c[0]) {
//           careerBowling.push({
//             format: c[0], mat: c[1], inn: c[2], w: c[3],
//             econ: c[4], avg: c[5], best: c[6], w3: c[7] || '0', w5: c[8] || '0', sr: c[9] || '-'
//           });
//         }
//       });
//     }
//   });

//   return { age, style, ranking, recentBatting, recentBowling, careerBatting, careerBowling };
// }

// async function fetchCrexCareer(profileUrl) {
//   if (!profileUrl) return null;
//   const fullUrl = profileUrl.startsWith('http') ? profileUrl : `https://crex.com${profileUrl}`;
//   if (playerProfileCache.has(fullUrl)) return playerProfileCache.get(fullUrl);

//   try {
//     const res = await fetch(fullUrl, {
//       headers: {
//         'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
//         Accept: 'text/html,application/xhtml+xml'
//       }
//     });
//     if (!res.ok) return null;
//     const html = await res.text();
//     const parsed = parseCrexPlayerHtml(html);
//     if (parsed.careerBatting.length || parsed.careerBowling.length || parsed.recentBatting.length) {
//       playerProfileCache.set(fullUrl, parsed);
//     }
//     return parsed;
//   } catch (err) {
//     console.log('[Profile Fetch Error]', err.message);
//     return null;
//   }
// }

// let state = {
//   customFlags: { team1: '', team2: '' },
//   customColors: { bat: '', bowl: '' },
//   playerPhotos: {},
//   theme: "fullscreen",
//   activePopup: "none",
//   spotlightPlayer: null,
//   opponentInfo: { name: "OPP", score: "BOWL", prevScore: "" },
//   prediction: {
//     title: "MATCH PREDICTION",
//     text: "Who will win today? Vote in Live Chat!",
//   },
//   autoDirector: true,
//   showWagonWheel: true,
//   channelName: "LIVE CRICKET",
//   ticker: "Subscribe for Ball-by-Ball Live Coverage & Analysis!",
//   lastUpdated: null,
//   liveSyncedAt: null,
//   scorecardSyncedAt: null,
//   match: {
//     title: "LIVE CRICKET MATCH",
//     battingTeam: "IND",
//     teamLogo: "",
//     isPowerplay: false,
//     runs: 0,
//     wickets: 0,
//     overs: "0.0",
//     crr: "0.00",
//     target: "",
//     status: "Waiting for CREX data...",
//     ballEvent: "",
//     partnership: "",
//     lastWicket: "",
//     winProb: null,
//     commentary: "",
//     batsmen: [
//       {
//         name: "Batsman 1*",
//         runs: "0",
//         balls: "0",
//         fours: "0",
//         sixes: "0",
//         sr: "0.00",
//       },
//       {
//         name: "Batsman 2",
//         runs: "0",
//         balls: "0",
//         fours: "0",
//         sixes: "0",
//         sr: "0.00",
//       },
//     ],
//     bowler: { name: "Bowler", figures: "0-0 (0.0)", econ: "" },
//     recentBalls: [],
//     oversTimeline: [],
//     projectedScore: null,
//     shots: [],
//     inningsSummary: [],
//     battingCard: [],
//     bowlingCard: [],
//     extras: "",
//     yetToBat: [],
//     teamCards: {}, // Har team ka batting + bowling + YTB alag cache hoga
//   },
// };

// app.get("/overlay", (req, res) =>
//   res.sendFile(path.join(__dirname, "public", "overlay.html")),
// );
// app.get("/pro", (req, res) =>
//   res.sendFile(path.join(__dirname, "public", "pro-overlay.html")),
// );
// app.get("/admin", (req, res) =>
//   res.sendFile(path.join(__dirname, "public", "admin.html")),
// );

// app.post("/api/score", (req, res) => {
//   const incoming = req.body;
//   if (!incoming) return res.status(400).json({ error: "No data" });

//   let eventPayload = null;
//   let ballAction = null;

//   if (incoming.source === "scorecard") {
//     if (incoming.inningsSummary?.length)
//       state.match.inningsSummary = incoming.inningsSummary;
//     if (incoming.battingCard?.length)
//       state.match.battingCard = incoming.battingCard;
//     if (incoming.bowlingCard?.length)
//       state.match.bowlingCard = incoming.bowlingCard;
//     if (incoming.extras) state.match.extras = incoming.extras;
//     if (incoming.yetToBat?.length) state.match.yetToBat = incoming.yetToBat;
//     const teamKey = (incoming.scorecardTeam || state.match.battingTeam || 'TEAM1').toUpperCase();
//     state.match.teamCards[teamKey] = {
//       team: teamKey,
//       battingCard: incoming.battingCard?.length ? incoming.battingCard : (state.match.teamCards[teamKey]?.battingCard || []),
//       bowlingCard: incoming.bowlingCard?.length ? incoming.bowlingCard : (state.match.teamCards[teamKey]?.bowlingCard || []),
//       yetToBat: incoming.yetToBat?.length ? incoming.yetToBat : (state.match.teamCards[teamKey]?.yetToBat || []),
//       extras: incoming.extras || state.match.teamCards[teamKey]?.extras || ''
//     };
//     state.scorecardSyncedAt = Date.now();
//   } else {
//     const prevRuns = Number(state.match.runs) || 0;
//     const prevWickets = Number(state.match.wickets) || 0;
//     const prevBatsmen = state.match.batsmen || [];
//     const prevOvers = String(state.match.overs || "");
//     const prevBallEvent = String(state.match.ballEvent || "");

//     const newRuns = Number(incoming.runs) || 0;
//     const newWickets = Number(incoming.wickets) || 0;
//     const newOvers = String(incoming.overs || "");
//     const newBallEvent = String(incoming.ballEvent || "").trim();
//     const runDiff = newRuns - prevRuns;
//     const angle = getShotAngle(incoming.commentary);

//     if (state.liveSyncedAt) {
//       // Detect EVERY ball outcome for Dynamic Stadium & Pitch Preview
//       if (newWickets > prevWickets) {
//         const wkt = detectWicketAction(
//           `${newBallEvent} ${incoming.lastWicket || ""} ${incoming.commentary || ""}`,
//         );
//         eventPayload = {
//           type: "WICKET",
//           title: wkt.label,
//           subtitle: newBallEvent || incoming.lastWicket || "BATTER OUT",
//         };
//         ballAction = { action: wkt.action, runs: 0, angle, label: wkt.label };
//       } else if (runDiff === 6) {
//         eventPayload = {
//           type: "SIX",
//           title: "MAXIMUM SIX!",
//           subtitle: "MASSIVE HIT INTO THE CROWD",
//         };
//         ballAction = { action: "SIX", runs: 6, angle, label: "SIX!" };
//       } else if (runDiff === 4) {
//         eventPayload = {
//           type: "FOUR",
//           title: "CRACKING FOUR!",
//           subtitle: "BULLET TO THE BOUNDARY",
//         };
//         ballAction = { action: "FOUR", runs: 4, angle, label: "FOUR!" };
//       } else if (
//         /wide|wd/i.test(newBallEvent) &&
//         newBallEvent !== prevBallEvent
//       ) {
//         ballAction = {
//           action: "WIDE",
//           runs: runDiff || 1,
//           angle,
//           label: "WIDE BALL",
//         };
//       } else if (
//         /no ball|nb|free hit/i.test(newBallEvent) &&
//         newBallEvent !== prevBallEvent
//       ) {
//         eventPayload = {
//           type: "FREEHIT",
//           title: "FREE HIT!",
//           subtitle: "NO BALL — EXTRA DELIVERY",
//         };
//         ballAction = {
//           action: "NOBALL",
//           runs: runDiff || 1,
//           angle,
//           label: "NO BALL",
//         };
//       } else if (runDiff > 0 && runDiff <= 3) {
//         ballAction = {
//           action: `RUN_${runDiff}`,
//           runs: runDiff,
//           angle,
//           label: `+${runDiff} RUN${runDiff > 1 ? "S" : ""}`,
//         };
//       } else if (prevOvers && newOvers !== prevOvers) {
//         ballAction = { action: "DOT", runs: 0, angle, label: "DOT BALL • 0" };
//       } else if (
//         (newBallEvent === "0" || /^dot$/i.test(newBallEvent)) &&
//         newBallEvent !== prevBallEvent
//       ) {
//         ballAction = { action: "DOT", runs: 0, angle, label: "DOT BALL • 0" };
//       } else if (newBallEvent && newBallEvent !== prevBallEvent) {
//         const ev = newBallEvent.toUpperCase();
//         if (/STOP|ABORT|DEAD/.test(ev)) {
//           ballAction = {
//             action: "BOWLER_STOPPED",
//             runs: 0,
//             angle,
//             label: "BOWLER STOPPED",
//           };
//         } else if (/^BALL$|BALL CHALU|IN PLAY/.test(ev)) {
//           ballAction = {
//             action: "BALL_LIVE",
//             runs: 0,
//             angle,
//             label: "BALL IN PLAY!",
//           };
//         } else if (/BOUNCER/.test(ev)) {
//           ballAction = { action: "BOUNCER", runs: 0, angle, label: "BOUNCER!" };
//         } else if (/UMPIRE|REVIEW|DRS|CHECK/.test(ev)) {
//           ballAction = {
//             action: "THIRD_UMPIRE",
//             runs: 0,
//             angle,
//             label: "THIRD UMPIRE",
//           };
//         } else if (/^OVER/.test(ev)) {
//           ballAction = {
//             action: "OVER_END",
//             runs: 0,
//             angle,
//             label: "OVER COMPLETE",
//           };
//         }
//       }

//       // 50 / 100 Milestone
//       (incoming.batsmen || []).forEach((b) => {
//         const cleanName = String(b.name || "")
//           .replace("*", "")
//           .trim();
//         const oldB = prevBatsmen.find(
//           (p) =>
//             String(p.name || "")
//               .replace("*", "")
//               .trim() === cleanName,
//         );
//         const oldR = Number(oldB?.runs || 0);
//         const curR = Number(b.runs || 0);
//         if (oldR < 50 && curR >= 50) {
//           eventPayload = {
//             type: "MILESTONE",
//             title: "HALF CENTURY!",
//             subtitle: `${b.fullName || b.name} • ${curR} (${b.balls})`,
//           };
//         } else if (oldR < 100 && curR >= 100) {
//           eventPayload = {
//             type: "MILESTONE",
//             title: "CENTURY!",
//             subtitle: `${b.fullName || b.name} • ${curR} (${b.balls})`,
//           };
//         }
//       });

//       // Wagon Wheel Shot Auto-Record
//       if (runDiff > 0 && runDiff <= 6) {
//         state.match.shots.push({
//           runs: runDiff,
//           angle,
//           batter: incoming.batsmen?.find((b) => b.onStrike)?.name || "",
//         });
//         if (state.match.shots.length > 60) state.match.shots.shift();
//       }

//       // Auto-Director (Innings End & Chained Over-End Sequence)
//       if (state.autoDirector) {
//         const isInningsEnd =
//           (newWickets === 10 && prevWickets < 10) ||
//           /innings break|won by|match tied|stumps|lunch|tea/i.test(
//             incoming.status || "",
//           );

//         if (isInningsEnd && state.activePopup !== "innings_summary") {
//           clearAutoTimers();
//           state.activePopup = "innings_summary";
//         } else if (
//           state.activePopup === "none" &&
//           prevOvers &&
//           newOvers.endsWith(".0") &&
//           prevOvers !== newOvers &&
//           newOvers !== "0.0"
//         ) {
//           // Step 1: 6 sec Over / Partnership Ring
//           clearAutoTimers();
//           isAutoPopup = true;
//           state.activePopup = "partnership";

//           // Step 2: 6 sec baad Innings Summary (7 sec ke liye)
//           const t1 = setTimeout(() => {
//             if (isAutoPopup && state.activePopup === "partnership") {
//               state.activePopup = "innings_summary";
//               io.emit("state_update", state);
//             }
//           }, 6000);

//           // Step 3: Total 13 sec baad wapas Main Master Board
//           const t2 = setTimeout(() => {
//             if (isAutoPopup && state.activePopup === "innings_summary") {
//               state.activePopup = "none";
//               isAutoPopup = false;
//               io.emit("state_update", state);
//             }
//           }, 13000);

//           autoPopupTimers.push(t1, t2);
//         } else if (
//           isAutoPopup &&
//           prevOvers &&
//           newOvers !== prevOvers &&
//           !newOvers.endsWith(".0")
//         ) {
//           // Next over ki 1st ball (.1) aate hi turant Main Board par wapas
//           clearAutoTimers();
//           state.activePopup = "none";
//         }
//       }
//     }

//     const { source, ...liveFields } = incoming;
//     Object.keys(liveFields).forEach((k) => {
//       if (liveFields[k] === undefined) delete liveFields[k];
//     });

//     if (!liveFields.projectedScore) {
//       liveFields.projectedScore = computeProjectedScore(
//         liveFields.runs,
//         liveFields.overs,
//         liveFields.crr,
//         liveFields.title,
//         liveFields.status,
//       );
//     }

//     state.match = { ...state.match, ...liveFields };

//     if (liveFields.bowler) {
//       state.match.bowlingCard = upsertLiveBowler(
//         state.match.bowlingCard,
//         liveFields.bowler,
//       );
//     }

//     state.liveSyncedAt = Date.now();
//   }

//   // Auto-cache every player's photo & jersey across Live & Scorecard tabs
//   const cachePlayerPhoto = (p) => {
//     if (!p || !p.photo) return;
//     const keys = [p.fullName, p.name]
//       .filter(Boolean)
//       .map((n) => String(n).replace(/\*|\(c\)|\(wk\)/gi, '').trim().toLowerCase());
//     keys.forEach((k) => {
//       if (k) state.playerPhotos[k] = { photo: p.photo, jersey: p.jersey || '' };
//     });
//   };
//   (state.match.batsmen || []).forEach(cachePlayerPhoto);
//   if (state.match.bowler) cachePlayerPhoto(state.match.bowler);
//   (state.match.yetToBat || []).forEach(cachePlayerPhoto);
//   (state.match.battingCard || []).forEach(cachePlayerPhoto);
//   (state.match.bowlingCard || []).forEach(cachePlayerPhoto);

//   state.lastUpdated = Date.now();
//   io.emit("state_update", state);
//   if (ballAction) io.emit("ball_update", ballAction);
//   if (eventPayload) io.emit("trigger_event", eventPayload);

//   res.json({
//     ok: true,
//     autoEvent: eventPayload?.type || null,
//     ballAction: ballAction?.action || null,
//   });
// });

// io.on("connection", (socket) => {
//   socket.emit("state_update", state);

//   socket.on('update_flags', (flags) => {
//     state.customFlags = { ...state.customFlags, ...flags };
//     io.emit('state_update', state);
//   });

//   socket.on("change_theme", (theme) => {
//     state.theme = theme;
//     io.emit("state_update", state);
//   });

//   socket.on("update_branding", ({ channelName, ticker }) => {
//     if (channelName !== undefined) state.channelName = channelName;
//     if (ticker !== undefined) state.ticker = ticker;
//     io.emit("state_update", state);
//   });

//   socket.on("manual_update", (partialMatch) => {
//     state.match = { ...state.match, ...partialMatch };
//     state.lastUpdated = Date.now();
//     io.emit("state_update", state);
//   });

//   socket.on("manual_event", (payload) => {
//     const normalized =
//       typeof payload === "string" ? { type: payload } : payload;
//     const rawType = normalized.type || "DOT";
//     const isDismissal = [
//       "WICKET",
//       "CAUGHT",
//       "HIT_WICKET",
//       "RUN_OUT",
//       "LBW",
//       "BOWLED",
//       "STUMPED",
//     ].includes(rawType);

//     // Trigger full-screen stinger for major events (skip giant stinger for DOT ball)
//     if (rawType !== "DOT") {
//       io.emit("trigger_event", {
//         ...normalized,
//         type: isDismissal ? "WICKET" : rawType,
//       });
//     }

//     // Trigger exact animation on Full Stadium & Mini Pitch Cam
//     io.emit("ball_update", {
//       action: rawType,
//       runs: rawType === "SIX" ? 6 : rawType === "FOUR" ? 4 : 0,
//       angle: Math.floor(Math.random() * 360),
//       label: normalized.title || rawType,
//     });
//   });

//   socket.on("toggle_wagon_wheel", (show) => {
//     state.showWagonWheel = Boolean(show);
//     io.emit("state_update", state);
//   });

//   socket.on("clear_wagon_wheel", () => {
//     state.match.shots = [];
//     io.emit("state_update", state);
//   });

//   socket.on("add_manual_shot", ({ runs, angle }) => {
//     const a = Number(angle) || Math.floor(Math.random() * 360);
//     const r = Number(runs) || 4;
//     state.match.shots.push({ runs: r, angle: a });
//     if (state.match.shots.length > 60) state.match.shots.shift();
//     io.emit("state_update", state);
//     io.emit("ball_update", {
//       action: r >= 6 ? "SIX" : r === 4 ? "FOUR" : `RUN_${r}`,
//       runs: r,
//       angle: a,
//       label: `+${r} RUN${r > 1 ? "S" : ""}`,
//     });
//   });

//   socket.on("set_popup", (popupName) => {
//     clearAutoTimers();
//     state.activePopup = popupName || "none";
//     io.emit("state_update", state);
//   });

//   socket.on('show_player_spotlight', async (playerObj) => {
//     clearAutoTimers();
//     const cleanName = String(playerObj?.fullName || playerObj?.name || '').replace('*', '').trim();

//     // Immediately show card with loading indicator so OBS responds with zero delay
//     state.spotlightPlayer = {
//       ...playerObj,
//       careerLoading: Boolean(playerObj?.profileUrl),
//       career: null
//     };
//     state.activePopup = 'player';
//     io.emit('state_update', state);

//     // Dynamically fetch full CREX Career Stats & Recent Form
//     if (playerObj?.profileUrl) {
//       const career = await fetchCrexCareer(playerObj.profileUrl);
//       if (
//         state.activePopup === 'player' &&
//         String(state.spotlightPlayer?.fullName || state.spotlightPlayer?.name || '').replace('*', '').trim() === cleanName
//       ) {
//         state.spotlightPlayer = {
//           ...state.spotlightPlayer,
//           careerLoading: false,
//           career
//         };
//         io.emit('state_update', state);
//       }
//     }
//   });

//   socket.on("update_opponent", (opp) => {
//     state.opponentInfo = { ...state.opponentInfo, ...opp };
//     io.emit("state_update", state);
//   });

//   socket.on("update_prediction", (pred) => {
//     clearAutoTimers();
//     state.prediction = { ...state.prediction, ...pred };
//     state.activePopup = "prediction";
//     io.emit("state_update", state);
//   });

//   socket.on("toggle_auto_director", (enabled) => {
//     clearAutoTimers();
//     state.autoDirector = Boolean(enabled);
//     io.emit("state_update", state);
//   });

//   socket.on('update_colors', (colors) => {
//     state.customColors = { ...state.customColors, ...colors };
//     io.emit('state_update', state);
//   });
// });

// const PORT = 5000;
// const LOCAL_IP = getLocalIp();
// server.listen(PORT, () => {
//   console.log(`\n🚀 Broadcast Server Running!`);
//   console.log(`🔥 Master Pro Board : http://localhost:${PORT}/pro`);
//   console.log(`📺 Standard Overlay : http://localhost:${PORT}/overlay`);
//   console.log(`🎛️  Admin Controller : http://localhost:${PORT}/admin\n`);
//   console.log(`📱 PHONE ADMIN URL  : http://${LOCAL_IP}:${PORT}/admin  <-- Phone me ye kholein\n`);
// });
