/* ================= الدوري الخاص بي · المحرّك (js/15a-myleague-engine.js) =================
   منطق صافي من غير DOM: كتالوج الدوريات والأندية، جدول الجولات (ذهاب وعودة)،
   الترتيب، محاكاة ماتشات الخصوم، وإحصائيات اللاعبين (أهداف/أسيست/كروت).
   الشاشات في 15b-myleague.js. */
(function () {
  "use strict";

  /* كل دوري: اسمه الإنجليزي (زي ما بيظهر في اللعبة)، شعاره في assets/leagues،
     ومصدره في كتالوج اللاعبين، وحجمه الحقيقي (عدد الأندية). */
  const LEAGUES = [
    { id: "premier-league", name: "Premier League", ar: "الدوري الإنجليزي", logo: "premier-league", src: "Premier League", size: 20 },
    { id: "laliga", name: "LaLiga", ar: "الدوري الإسباني", logo: "laliga", src: "LaLiga", size: 20 },
    { id: "serie-a", name: "Serie A", ar: "الدوري الإيطالي", logo: "serie-a", src: "Serie A", size: 20 },
    { id: "bundesliga", name: "Bundesliga", ar: "الدوري الألماني", logo: "bundesliga", src: "Bundesliga", size: 18 },
    { id: "ligue-1", name: "Ligue 1", ar: "الدوري الفرنسي", logo: "ligue-1", src: "Ligue 1", size: 18 },
    { id: "eredivisie", name: "Eredivisie", ar: "الدوري الهولندي", logo: "eredivisie", src: "Eredivisie", size: 18 },
    { id: "saudi-pro-league", name: "Saudi Pro League", ar: "الدوري السعودي", logo: "saudi-pro-league", src: "Saudi Pro League", size: 18 },
    { id: "mls", name: "MLS", ar: "الدوري الأمريكي", logo: "mls", src: "MLS", size: 20 },
    { id: "egyptian-premier-league", name: "Egyptian Premier", ar: "الدوري المصري", logo: "egyptian-premier-league", src: "Egyptian Premier League", size: 18 }
  ];

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function hashStr(text) {
    let h = 2166136261;
    const s = String(text);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function poisson(lambda, rand) {
    const L = Math.exp(-clamp(lambda, 0.05, 6));
    let k = 0, p = 1;
    do { k++; p *= rand(); } while (p > L && k < 12);
    return k - 1;
  }

  /* ---------- الكتالوج: الأندية ولاعبيها من كتالوج اللعبة ---------- */
  /* نفس الدوري بيتكتب بأكتر من اسم في الكتالوج (EPL / SerieA / Ligue1 / Saudi)،
     ولو أخدنا الاسم زي ما هو الكروت دي بتقع من النادي وعدد كارته يطلع ناقص. */
  const LEAGUE_ALIAS = { epl: "Premier League", seriea: "Serie A", ligue1: "Ligue 1", saudi: "Saudi Pro League" };
  /* أندية موجودة في كتالوج اللاعبين بس مش في الدوري الحالي — بتتشال من الموسم واللوبي
     (الكروت بتاعة لاعيبتها بتفضل في السوق عادي). المفاتيح زي ما clubKey بيطلعها. */
  const LEAGUE_NOT_IN = {
    "premier-league": ["ipswichtown", "coventrycity", "hullcity"]
  };
  function normLeague(name) {
    const key = String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    return LEAGUE_ALIAS[key] || name;
  }
  let CATALOG = null;
  function playerRoleGroup(role) {
    const r = String(role || "").toUpperCase();
    if (r === "GK" || r === "G") return "G";
    if (/^(CB|LB|RB|LWB|RWB|SW)$/.test(r)) return "D";
    if (/^(ST|CF|LW|RW)$/.test(r)) return "F";
    return "M";
  }
  function catalog() {
    if (CATALOG) return CATALOG;
    const all = Array.isArray(window.GG_CUSTOM_PLAYERS) ? window.GG_CUSTOM_PLAYERS : [];
    const byLeague = {};
    all.forEach(function (p) {
      if (!p || !p.club || !p.league || !Number.isFinite(Number(p.r))) return;
      const league = normLeague(p.league);
      const lg = byLeague[league] || (byLeague[league] = {});
      (lg[p.club] || (lg[p.club] = [])).push(p);
    });
    /* نفس النادي ممكن يتحفظ بأكتر من اسم (Bournemouth / AFC Bournemouth) فبنجمعهم في نادي واحد */
    /* وبعض الأندية مكتوبة بصيغتين مختلفتين خالص (Brighton / Brighton Hove Albion، Hoffenheim / TSG Hoffenheim)،
       فكانت بتظهر في القايمة مرتين والكروت بتتقسم بينهم وعدد كروت النادي يطلع ناقص. */
    const CLUB_ALIAS = {
      brightonhovealbion: "brighton", tsghoffenheim: "hoffenheim", caosasuna: "osasuna",
      rcdespanyol: "espanyol", royalantwerp: "antwerp", rclens: "lens",
      levanteud: "levante", intermilan: "inter",
      /* نفس النادي مكتوب بصيغتين مختلفتين خالص، فكان بيتحسب ناديين ويلعب ضد نفسه */
      deportivoalaves: "alaves", rccelta: "celtavigo", rcdeportivoacoruna: "deportivolacoruna",
      "1koln": "koln", psv: "psveindhoven", az: "azalkmaar"
    };
    /* الاسم اللي بيتعرض بعد الدمج: نضيف ومطابق لصورة النادي في assets/clubs */
    const CLUB_DISPLAY = {
      alaves: "Alavés", atleticomadrid: "Atlético Madrid", celtavigo: "Celta Vigo",
      deportivolacoruna: "Deportivo La Coruña", koln: "FC Köln",
      psveindhoven: "PSV Eindhoven", azalkmaar: "AZ Alkmaar", malaga: "Málaga CF"
    };
    /* الحروف اللي عليها علامات (é / ñ / ö) كانت بتتشال، فـ«Coruña» و«Coruna» بيطلعوا مفتاحين
       مختلفين لنفس النادي. بنفكّ العلامة الأول وبعدين بنشيل اللي مش حرف. */
    function foldAccents(text) {
      return String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }
    function clubKey(name) {
      const key = foldAccents(name).toLowerCase()
        .replace(/\b(afc|fc|cf|sc|ac|as|ss|us|cd|club|the)\b/g, " ")
        .replace(/[^a-z0-9\u0600-\u06ff]+/g, "");
      return CLUB_ALIAS[key] || key;
    }
    CATALOG = LEAGUES.map(function (def) {
      const srcMap = byLeague[def.src] || {};
      const clubsMap = {};
      Object.keys(srcMap).forEach(function (name) {
        const key = clubKey(name) || name;
        if (!clubsMap[key]) clubsMap[key] = { name: name, list: [] };
        else if (srcMap[name].length > clubsMap[key].list.length) clubsMap[key].name = name;
        clubsMap[key].list = clubsMap[key].list.concat(srcMap[name]);
      });
      const names = Object.keys(clubsMap);
      /* متوسط تقييم كل نادي من كارته المتاحة، ومتوسط الدوري كمرجع للأندية اللي كارتها قليلة */
      const raw = names.map(function (key) {
        const club = CLUB_DISPLAY[key] || clubsMap[key].name;
        /* نادي اتجمع من أكتر من اسم: نفس اللاعب ممكن يكون متسجل في الاتنين، فبنسيبه مرة. */
        const seenPlayers = {};
        const squad = clubsMap[key].list.filter(function (p) {
          if (seenPlayers[p.n]) return false;
          seenPlayers[p.n] = 1;
          return true;
        }).sort(function (a, b) { return Number(b.r) - Number(a.r); });
        const top = squad.slice(0, 11);
        return { club: club, squad: squad, avg: top.reduce(function (sum, p) { return sum + Number(p.r); }, 0) / top.length, count: top.length, total: squad.length };
      });
      const sortedAvgs = raw.map(function (r) { return r.avg; }).sort(function (a, b) { return a - b; });
      const median = sortedAvgs.length ? sortedAvgs[Math.floor(sortedAvgs.length / 2)] : 75;
      const clubs = raw.map(function (r) {
        /* نادي كارته كتير: تقييمه من لاعبيه. نادي كارته قليلة: بنخلط بين لاعبيه ومتوسط الدوري
           عشان نجمة واحدة في فريق ضعيف ميرفعوش فوق مستواه. */
        const weight = Math.min(1, r.count / 6);
        const rating = Math.round(clamp(r.avg * weight + median * (1 - weight), 60, 92));
        return {
          club: r.club, rating: rating, depth: r.total,
          squad: r.squad.slice(0, 18).map(function (p) {
            return { n: p.n, role: p.role || "", grp: playerRoleGroup(p.role), r: Number(p.r) || 0, price: Number(p.price) || 0, atk: (p.stats && p.stats.atk) || 0, mid: (p.stats && p.stats.mid) || 0 };
          })
        };
      });
      clubs.sort(function (a, b) { return b.rating - a.rating || a.club.localeCompare(b.club); });
      /* الدوري بيتعرض بعدد أنديته الحقيقي (def.size) مش بعدد الأندية اللي في كتالوج اللاعبين:
         الكتالوج فيه أندية مش في الدوري الحالي (وهي اللي كانت بتخلي البريميرليج ٢١ نادي)،
         فبنشيلها الأول وبعد كده بنسيب أقوى عدد الأندية المطلوب. */
      /* أندية مش في الدوري الحالي بتتأخر لآخر الترتيب بدل ما تتشال خالص: لو الدوري
         ناقص أندية حقيقية (مالهاش كروت في الكتالوج) بيكمل العدد منها بدل ما يبقى أقل. */
      const notInLeague = LEAGUE_NOT_IN[def.id] || [];
      const kept = notInLeague.length
        ? clubs.slice().sort(function (a, b) {
          const ea = notInLeague.indexOf(clubKey(a.club)) === -1 ? 0 : 1;
          const eb = notInLeague.indexOf(clubKey(b.club)) === -1 ? 0 : 1;
          return ea - eb || b.rating - a.rating || a.club.localeCompare(b.club);
        })
        : clubs;
      /* slice() مهم: من غير كده kept بتبقى نفس مصفوفة clubs وبنفضّيها بنفسنا */
      const finalClubs = def.size && kept.length > def.size ? kept.slice(0, def.size) : kept.slice();
      clubs.length = 0;
      finalClubs.forEach(function (c) { clubs.push(c); });
      /* مجموعة الدوري: كل لاعيبة الدوري ده بس، هي اللي بيتشترى منها لفريقك.
         دوري مالوش لاعيبة كفاية (11 + 4) بيتقفل ويظهر «قريبًا». */
      const seen = {}, pool = [];
      clubs.forEach(function (c) {
        c.squad.forEach(function (p) {
          if (seen[p.n]) return;
          seen[p.n] = true;
          pool.push({ n: p.n, r: p.r, role: p.role, grp: p.grp, club: c.club, price: p.price });
        });
      });
      pool.sort(function (a, b) { return b.r - a.r || a.n.localeCompare(b.n); });
      return {
        id: def.id, name: def.name, ar: def.ar, logo: def.logo, size: def.size, clubs: clubs,
        pool: pool, playable: pool.length >= 15
      };
    });
    return CATALOG;
  }
  function leagueById(id) { return catalog().find(function (l) { return l.id === id; }) || null; }

  /* ---------- الجدولات: ذهاب وعودة ---------- */
  function singleLeg(ids) {
    const teams = ids.slice();
    if (teams.length % 2) teams.push("BYE");
    const n = teams.length, rounds = [];
    let order = teams.slice();
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) {
        const a = order[i], b = order[n - 1 - i];
        if (a !== "BYE" && b !== "BYE") pairs.push(r % 2 ? [b, a] : [a, b]);
      }
      rounds.push(pairs);
      order = [order[0]].concat(order.slice(-1), order.slice(1, -1));
    }
    return rounds;
  }
  function fixturesFor(ids) {
    const first = singleLeg(ids);
    const second = first.map(function (round) { return round.map(function (pair) { return [pair[1], pair[0]]; }); });
    return first.concat(second);
  }

  function blankRow() { return { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; }

  /* ---------- تشكيلة كل نادي ----------
     الأساس لاعيبة النادي اللي في الكتالوج. النادي اللي كارته قليلة بيتكمّل من كارتَين
     اللعبة بنفس مستوى النادي (نفس اللي بيحصل في ماتشات وضع المدرب: الخصم بيتجمّع من
     الكارت المتاح). الاسم بيتحسب مرة واحدة لكل موسم، فمفيش لاعب في ناديين. */
  function grpOfRole(role) {
    const r = String(role || "").toUpperCase();
    if (r === "GK") return "G";
    if (/^(CB|LB|RB|LWB|RWB)$/.test(r)) return "D";
    if (/^(ST|CF|LW|RW)$/.test(r)) return "F";
    return "M";
  }
  function buildSquads(league, clubs) {
    const own = {};
    clubs.forEach(function (c) { own[c.club] = c.squad.slice(); });
    const used = {};
    clubs.forEach(function (c) { (own[c.club] || []).forEach(function (p) { used[p.n] = true; }); });
    const pool = (window.GG_CUSTOM_PLAYERS || []).filter(function (p) {
      return p && p.n && p.club && Number.isFinite(Number(p.r));
    }).map(function (p) {
      return { n: p.n, role: p.role || "", grp: playerRoleGroup(p.role), r: Number(p.r) || 0, atk: (p.stats && p.stats.atk) || 0, mid: (p.stats && p.stats.mid) || 0 };
    });
    const squads = {};
    clubs.forEach(function (c) {
      const rand = rng(hashStr("squad|" + league.id + "|" + c.club));
      const squad = (own[c.club] || []).slice();
      const want = 14;
      const needRoles = function () {
        const have = { G: 0, D: 0, M: 0, F: 0 };
        squad.forEach(function (p) { have[p.grp] = (have[p.grp] || 0) + 1; });
        const plan = [["G", 1], ["D", 4], ["M", 5], ["F", 3]];
        const gaps = [];
        plan.forEach(function (pair) { for (let i = have[pair[0]] || 0; i < pair[1]; i++) gaps.push(pair[0]); });
        return gaps;
      };
      let guard = 0;
      while (squad.length < want && guard++ < 80) {
        const gaps = needRoles();
        const wantGrp = gaps.length ? gaps[Math.floor(rand() * gaps.length)] : "M";
        const band = [];
        for (let tries = 0; tries < 60; tries++) {
          const cand = pool[Math.floor(rand() * pool.length)];
          if (!cand || used[cand.n]) continue;
          if (Math.abs(cand.r - c.rating) > 9) continue;
          if (cand.grp !== wantGrp) continue;
          band.push(cand);
          break;
        }
        if (!band.length) {
          /* مفيش لاعب في نفس المستوى والمركز: نوسّع المدى شوية */
          for (let tries = 0; tries < 200; tries++) {
            const cand = pool[Math.floor(rand() * pool.length)];
            if (!cand || used[cand.n]) continue;
            if (Math.abs(cand.r - c.rating) > 16) continue;
            band.push(cand);
            break;
          }
        }
        if (!band.length) break;
        used[band[0].n] = true;
        squad.push(band[0]);
      }
      squads[c.club] = squad;
    });
    return squads;
  }

  /* ---------- موسم جديد ---------- */
  function newSeason(leagueId, opts) {
    opts = opts || {};
    const league = leagueById(leagueId);
    if (!league) return null;
    const myClub = String(opts.myClub || "").trim();
    let pool = league.clubs.slice();
    /* لو فريقك من نفس الدوري، بنشيله من قايمة الخصوم عشان ميبقاش فيه ناديين بنفس الاسم */
    if (myClub) pool = pool.filter(function (c) { return c.club.toLowerCase() !== myClub.toLowerCase(); });
    /* فريقك بياخد مكان في الدوري: عدد الأندية = حجم الدوري ناقص واحد،
       عشان مجموع الفرق يبقى زوجي والجولات تطلع مضاعفة كاملة من غير راحة. */
    let clubs = pool.slice(0, Math.max(2, Math.min(league.size - 1, pool.length)));
    if (clubs.length % 2 === 0) clubs = clubs.slice(0, clubs.length - 1);
    const ids = ["me"].concat(clubs.map(function (c) { return c.club; }));
    const rows = {};
    ids.forEach(function (id) { rows[id] = blankRow(); });
    return {
      leagueId: league.id, round: 0, done: false,
      seed: String(league.id) + ":" + Date.now().toString(36),
      clubs: clubs.map(function (c) { return { club: c.club, rating: c.rating }; }),
      squads: buildSquads(league, clubs),
      fixtures: fixturesFor(ids),
      rows: rows,
      stats: { players: {} },
      history: [],
      my: { formation: "4-3-3", starters: [null, null, null, null, null, null, null, null, null, null, null], bench: [null, null, null, null], store: [] }
    };
  }

  function leaguePool(leagueId) {
    const lg = leagueById(leagueId);
    return (lg && lg.pool) ? lg.pool : [];
  }

  function teamRating(season, id) {
    if (id === "me") return Number(season.myRating) || 80;
    const club = (season.clubs || []).find(function (c) { return c.club === id; });
    return club ? club.rating : 78;
  }
  function squadOf(season, id) {
    if (id === "me") return Array.isArray(season.mySquad) ? season.mySquad : [];
    return (season.squads && season.squads[id]) || [];
  }

  function standings(season) {
    const list = Object.keys(season.rows || {}).map(function (id) {
      const row = season.rows[id];
      return {
        id: id, isMe: id === "me", club: id, rating: teamRating(season, id),
        p: row.p, w: row.w, d: row.d, l: row.l, gf: row.gf, ga: row.ga, pts: row.pts, gd: row.gf - row.ga
      };
    });
    list.sort(function (a, b) { return b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || String(a.club).localeCompare(String(b.club)); });
    list.forEach(function (row, i) { row.pos = i + 1; });
    return list;
  }
  function myRow(season) { return (standings(season).find(function (r) { return r.isMe; })) || null; }
  function roundPairOf(season, round) {
    const pairs = (season.fixtures || [])[round] || [];
    return pairs.find(function (p) { return p.indexOf("me") >= 0; }) || null;
  }
  function opponentOf(season) {
    const pair = roundPairOf(season, season.round);
    if (!pair) return null;
    const other = pair[0] === "me" ? pair[1] : pair[0];
    return { club: other, rating: teamRating(season, other), home: pair[0] === "me" };
  }

  /* ---------- إحصائيات اللاعبين ---------- */
  function statKey(club, name) { return club + "|" + name; }
  function bumpPlayer(season, club, name, field, amount) {
    if (!name) return;
    const key = statKey(club, name);
    const map = season.stats.players;
    const row = map[key] || (map[key] = { n: name, club: club, g: 0, a: 0, y: 0, r: 0, apps: 0 });
    row[field] = (row[field] || 0) + (amount || 1);
  }
  function weightFor(player, kind) {
    const base = Math.max(1, Number(player.r) || 60);
    const grp = player.grp;
    if (kind === "goal") {
      if (grp === "F") return base * 5.2;
      if (grp === "M") return base * 2.1;
      if (grp === "D") return base * 0.6;
      return base * 0.02;
    }
    if (grp === "M") return base * 4.4;
    if (grp === "F") return base * 3.1;
    if (grp === "D") return base * 1.1;
    return base * 0.05;
  }
  function pickPlayer(squad, rand, kind, exclude) {
    if (!squad || !squad.length) return null;
    const pool = exclude ? squad.filter(function (p) { return p.n !== exclude; }) : squad;
    if (!pool.length) return null;
    const weights = pool.map(function (p) { return weightFor(p, kind); });
    const total = weights.reduce(function (a, b) { return a + b; }, 0);
    let roll = rand() * total;
    for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll <= 0) return pool[i]; }
    return pool[pool.length - 1];
  }

  /* ماتش بين فريقين بالريتينج: النتيجة + مسجلي الأهداف + الكروت */
  function simulateMatch(season, homeId, awayId, rand) {
    const rh = teamRating(season, homeId), ra = teamRating(season, awayId);
    const diff = clamp((rh - ra) / 26, -2.2, 2.2);
    const gh = poisson(1.32 * Math.exp(diff * 0.42) + 0.12, rand);
    const ga = poisson(1.32 * Math.exp(-diff * 0.42), rand);
    const side = function (id, goals, conceded) {
      const squad = squadOf(season, id);
      const goalsList = [];
      for (let i = 0; i < goals; i++) {
        const scorer = pickPlayer(squad, rand, "goal");
        const assist = rand() < 0.72 ? pickPlayer(squad, rand, "assist", scorer && scorer.n) : null;
        goalsList.push({ n: scorer ? scorer.n : "", a: assist ? assist.n : "", m: 1 + Math.floor(rand() * 90), pen: rand() < 0.09 });
      }
      const yellows = rand() < 0.55 ? 1 + Math.floor(rand() * 2) : 0;
      const reds = rand() < 0.05 ? 1 : 0;
      const cards = [];
      for (let i = 0; i < yellows; i++) { const p = pickPlayer(squad, rand, "assist"); if (p) cards.push({ n: p.n, t: "y" }); }
      for (let i = 0; i < reds; i++) { const p = pickPlayer(squad, rand, "assist"); if (p) cards.push({ n: p.n, t: "r" }); }
      return { goals: goalsList, cards: cards };
    };
    return { gh: gh, ga: ga, home: side(homeId, gh, ga), away: side(awayId, ga, gh) };
  }

  function recordRow(season, id, gf, ga) {
    const row = season.rows[id] || (season.rows[id] = blankRow());
    row.p += 1; row.gf += gf; row.ga += ga;
    if (gf > ga) { row.w += 1; row.pts += 3; }
    else if (gf === ga) { row.d += 1; row.pts += 1; }
    else { row.l += 1; }
  }
  function applySideStats(season, id, side, isMeSide) {
    (side.goals || []).forEach(function (goal) {
      bumpPlayer(season, id, goal.n, "g");
      if (goal.a) bumpPlayer(season, id, goal.a, "a");
    });
    (side.cards || []).forEach(function (card) {
      bumpPlayer(season, id, card.n, card.t === "r" ? "r" : "y");
    });
    const squad = squadOf(season, id);
    if (squad.length) squad.forEach(function (p) { bumpPlayer(season, id, p.n, "apps"); });
  }

  /* ---------- نتيجة ماتشي أنا + باقي الجولة ---------- */
  /* mine: { gf, ga, goals:[{n,a,m,pen}], cards:[{n,t}], oppGoals:[{n,a,m}], oppCards:[{n,t}] } */
  function applyRound(season, mine) {
    const next = JSON.parse(JSON.stringify(season));
    const round = (next.fixtures || [])[next.round] || [];
    const pair = round.find(function (p) { return p.indexOf("me") >= 0; });
    if (!pair) return next;
    const myHome = pair[0] === "me";
    const oppId = myHome ? pair[1] : pair[0];
    const rand = rng(hashStr(next.seed + "|" + next.round));
    const others = [];
    round.forEach(function (p) {
      const homeId = p[0], awayId = p[1];
      if (homeId === "me" || awayId === "me") {
        const myGoals = Math.max(0, Math.round(mine.gf || 0));
        const oppGoals = Math.max(0, Math.round(mine.ga || 0));
        const mySide = { goals: (mine.goals || []).slice(0, myGoals), cards: (mine.cards || []).slice() };
        const oppSide = { goals: (mine.oppGoals || []).slice(0, oppGoals), cards: (mine.oppCards || []).slice() };
        if (myHome) {
          recordRow(next, "me", myGoals, oppGoals);
          recordRow(next, oppId, oppGoals, myGoals);
        } else {
          recordRow(next, oppId, oppGoals, myGoals);
          recordRow(next, "me", myGoals, oppGoals);
        }
        applySideStats(next, "me", mySide, true);
        applySideStats(next, oppId, oppSide, false);
        others.push({ a: homeId, b: awayId, ga: myHome ? myGoals : oppGoals, gb: myHome ? oppGoals : myGoals, mine: true });
        return;
      }
      const sim = simulateMatch(next, homeId, awayId, rand);
      recordRow(next, homeId, sim.gh, sim.ga);
      recordRow(next, awayId, sim.ga, sim.gh);
      applySideStats(next, homeId, sim.home, false);
      applySideStats(next, awayId, sim.away, false);
      others.push({ a: homeId, b: awayId, ga: sim.gh, gb: sim.ga });
    });
    next.history = (next.history || []).concat([{ round: next.round, opp: oppId, gf: mine.gf, ga: mine.ga, others: others }]).slice(-64);
    next.round = next.round + 1;
    if (next.round >= (next.fixtures || []).length) next.done = true;
    return next;
  }

  /* هدّافو الخصم في ماتشي: الإنجن بيسجّل اسم لاعب من تشكيلة الخصم المولّدة،
     وإحنا عايزين إحصائيات على لاعيبة النادي الحقيقيين، فبنختار من تشكيلته بنفس عدد الأهداف. */
  function oppGoalsFor(season, club, count, seedText) {
    const rand = rng(hashStr("opp|" + season.seed + "|" + seedText + "|" + club));
    const squad = squadOf(season, club);
    const out = [];
    for (let i = 0; i < count; i++) {
      const scorer = pickPlayer(squad, rand, "goal");
      const assist = rand() < 0.7 ? pickPlayer(squad, rand, "assist", scorer && scorer.n) : null;
      out.push({ n: scorer ? scorer.n : "", a: assist ? assist.n : "", m: 1 + Math.floor(rand() * 90), pen: rand() < 0.09 });
    }
    return out;
  }

  /* ---------- ترتيب الهدافين / صنّاع الأهداف ---------- */
  function leaders(season, field, limit) {
    const rows = Object.keys(season.stats.players || {}).map(function (key) {
      const row = season.stats.players[key];
      return { n: row.n, club: row.club, value: row[field] || 0, apps: row.apps || 0 };
    }).filter(function (row) { return row.value > 0; });
    rows.sort(function (a, b) { return b.value - a.value || a.n.localeCompare(b.n); });
    return rows.slice(0, limit || 20);
  }

  const API = {
    catalog, leagueById, leaguePool, newSeason, opponentOf, applyRound,
    standings, leaders, oppGoalsFor, clamp
  };
  window.GGMyLeagueEngine = API;
})();
