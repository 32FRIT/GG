/* ================= EVENT TOURNAMENT SCREENS · js/05d-events.js ================= */
/* شاشات البطولة: بلاطة البطولة في شاشة الأحداث، وبدء البطولة، وحالة تقدمها.
   القواعد والقراءة/الكتابة في 01b-tournaments.js، وشاشات الحزم في 05d-packs.js. */

    function tournamentProgressState(eventId) {
      if (activeTournament && activeTournament.event === eventId) {
        return { activeTournament, tournamentResult };
      }
      return savedTournamentStates[eventId] || null;
    }
    function tournamentTileHTML(eventId) {
      const config = EVENT_TOURNAMENTS[eventId];
      const flags = tournamentFlags[eventId] || {};
      const state = tournamentProgressState(eventId);
      const stage = state && state.activeTournament ? TOURNAMENT_ROUND_LABELS[Math.max(0, state.activeTournament.round - 1)] : null;
      const inProgress = !!(state && state.activeTournament);
      const icon = flags.won ? "🏆" : inProgress ? "▶️" : config.icon;
      const title = flags.won
        ? `العب ${config.name} مرة أخرى`
        : inProgress
          ? `استكمال البطولة · ${stage || "تجهيز الفريق"}`
          : `ابدأ ${config.name}`;
      const note = flags.won
        ? `${config.computerLabel} · المكافأة اتاخدت قبل كده`
        : inProgress
          ? `كمّل التحدي · ${config.computerLabel}`
          : `${config.computerLabel} · اربح فرصة فتح مجانية`;
      return `<button class="play-club-card" data-event="${eventId}"><span class="play-mode-icon">${icon}</span><span class="play-mode-copy"><b>${title}</b><small>${note}</small></span><span class="play-mode-arrow">‹</span></button>`;
    }
    /* الجولة والخصم من السيرفر قبل ما شاشة البراكت تتفتح: السيرفر هو اللي بيحدد الجولة،
       ولو مش متاح بنكمل بالمحلي زي ما إحنا. */
    function syncTournamentFromServer(eventId, done) {
      const Srv = window.ggTournamentServer;
      if (!Srv || !Srv.ready() || !activeTournament) return done();
      Srv.boot(eventId).then(function (b) {
        if (!b) return done();
        const serverRound = Number(b.round) || 1;
        if (Array.isArray(b.results)) {
          b.results.forEach(function (r) {
            const entry = tournamentRounds[r.round] = tournamentRounds[r.round] || {};
            entry.gf = r.gf; entry.ga = r.ga;
          });
        }
        if (b.done) {
          activeTournament.round = Number(b.total) || serverRound;
          tournamentResult = { won: !!b.won, final: true };
          return done();
        }
        activeTournament.round = serverRound;
        eventTournamentRoundLabel = TOURNAMENT_ROUND_LABELS[serverRound - 1] || TOURNAMENT_ROUND_LABELS[0];
        return Srv.play(eventId).then(function (p) {
          if (p && p.opp) window.ggTourServerOpp = { round: Number(p.round) || serverRound, opp: p.opp, seed: p.seed };
          done();
        }, done);
      }, done);
    }

    function startEventTournament(eventId) {
      if (!activateTournament(eventId)) return;
      try {
        if (tournamentResult) return continueTournament();
        if (tournamentTeam) return syncTournamentFromServer(eventId, function () { screenTournamentBracket(); });
        if (!activeTournament) {
          const setup = getClubMatchSetup(true, true);
          if (!setup) return;
          activeTournament = { round: 1, total: 3, event: eventId };
          tournamentTeam = { team: setup.team, bench: setup.bench, formation: setup.club.formation, coach: setup.coach };
          tournamentResult = null;
          eventTournamentRoundLabel = TOURNAMENT_ROUND_LABELS[0];
          saveTournamentProgress();
        }
        return syncTournamentFromServer(eventId, function () { screenTournamentBracket(); });
      } catch (error) {
        console.error("Could not start tournament.", error);
        toast("حصل خطأ أثناء بدء البطولة · راجع التشكيلة وحاول مرة تانية");
      }
    }

    /* مسار مباراة البطولة: بدء الجولة، حسم النتيجة، والانتقال للجولة اللي بعدها */
    function startTournamentMatchCoach() {
      if (!activeTournament || !tournamentTeam) return screenEvents();
      const config = EVENT_TOURNAMENTS[activeTournament.event] || EVENT_TOURNAMENTS["star-keeper"];
      /* خصم الجولة والبذرة من السيرفر: لو مش محمّلين، بنجيبه الأول وبعدين نبدأ الماتش */
      const srvTour = window.ggTournamentServer;
      const tourRound = activeTournament.round;
      const tourHave = window.ggTourServerOpp && Number(window.ggTourServerOpp.round) === Number(tourRound);
      if (srvTour && srvTour.ready() && !tourHave && !window.__ggTourFetching) {
        window.__ggTourFetching = true;
        srvTour.play(activeTournament.event).then(function (p) {
          window.__ggTourFetching = false;
          if (p && p.opp) window.ggTourServerOpp = { round: Number(p.round) || tourRound, opp: p.opp, seed: p.seed };
          startTournamentMatch();
        }, function () { window.__ggTourFetching = false; startTournamentMatch(); });
        return;
      }
      const serverOpp = tourHave ? window.ggTourServerOpp : null;
      const team = tournamentTeam.team.slice(), formation = tournamentTeam.formation;
      cancelGameTimers(); resetOpponent();
      const savedRound = tournamentRounds[activeTournament.round];
      OPP = (serverOpp && opponentFromPreview(serverOpp.opp, config)) || opponentFromPreview(savedRound && savedRound.opponent, config) || aiClubTeam(config.level);
      if (serverOpp && serverOpp.opp) {
        OPP.avg = serverOpp.opp.avg;
        OPP.baseAvg = serverOpp.opp.baseAvg;
      } else {
        OPP.avg = OPP.baseAvg = Number.isInteger(config.fixedAvg) ? config.fixedAvg : OPP.baseAvg;
      }
      opponentFormation = OPP.formation;
      OPP.seed = Math.floor(Math.random() * 0x100000000);
      const matchSeed = serverOpp && serverOpp.seed ? (serverOpp.seed >>> 0) : Math.floor(Math.random() * 0x100000000);
      S = { i: 11, team, bench: tournamentTeam.bench || Array(12).fill(null), used: new Set(team.map(player => player.n)), pool: [], shown: new Set(), sw: 0,
        phase: "match", sel: null, formation, slots: formationSlots(formation), roles: formationRoleSlots(formation),
        coach: tournamentTeam.coach, coachPool: [], coachShown: new Set(), coachSwap: 0, mode: "ai", entry: "event",
        matchSeed };
      /* بذرة السيرفر: نفس البذرة اللي بيعيد بيها الحساب، والتغييرات بتتبعت معاها */
      if (serverOpp) { window.ggTournamentSeed = matchSeed; window.ggTournamentMatch = true; }
      eventTournamentRoundLabel = TOURNAMENT_ROUND_LABELS[activeTournament.round - 1];
      saveTournamentProgress();
      endGame();
    }
    /* ================= وضع المشاهدة في البطولة =================
       نفس شاشة الموسم: اللاعب بيجهّز التشكيلة والاحتياطي وبس، وبعدها بيتفرج.
       صفر تحكم جوه الماتش. الأحداث من السيرفر (match_replay) لو متاحة،
       وإلا بنعيد نفس الجولة على الجهاز بنفس المحرك. */
    function startTournamentMatch() {
      if (!activeTournament || !tournamentTeam) return screenEvents();
      const W = window.ggSeasonWatch;
      if (!W || typeof W.open !== "function") return startTournamentMatchCoach();
      const round = activeTournament.round;
      const openLocal = function () {
        const payload = tournamentWatchPayload();
        if (!payload) return startTournamentMatchCoach();
        W.open(payload, { onEnd: finishTournamentWatch, onExit: leaveTournamentWatch });
      };
      if (typeof W.fetch === "function") {
        W.fetch("tournament", { event: activeTournament.event }).then(function (out) {
          const row = W.pickRound ? W.pickRound(out, round) : null;
          const payload = row ? W.fromReplay(row, { kind: "tournament", myClub: "فريقي", oppClub: (row.opp && row.opp.club) || "الكمبيوتر" }) : null;
          if (!payload) return openLocal();
          W.open(payload, { onEnd: finishTournamentWatch, onExit: leaveTournamentWatch });
        }, openLocal);
        return;
      }
      openLocal();
    }
    function leaveTournamentWatch() {
      if (tournamentResult && activeTournament) return continueTournament();
      return screenTournamentBracket();
    }
    function tournamentWatchPayload() {
      const W = window.ggSeasonWatch;
      if (!W || typeof W.fromTeams !== "function" || !window.ggEngine) return null;
      const team = (tournamentTeam && tournamentTeam.team) || [];
      if (team.length !== 11) return null;
      const formation = tournamentTeam.formation;
      const bench = (tournamentTeam.bench || []).filter(Boolean).slice(0, 9);
      const coach = tournamentTeam.coach;
      const seed = ((Number(window.ggTournamentSeed) || 0) >>> 0) || ((Math.random() * 0xFFFFFFFF) >>> 0);
      const ovr = Number(tournamentMyOvr()) || 80;
      const me = {
        club: "فريقي", names: team.map(function (p) { return p.n; }), players: team.slice(),
        slots: formationSlots(formation), formation: formation, coach: coach,
        avg: ovr, baseAvg: ovr,
        benchNames: bench.map(function (p) { return p.n; }), benchPlayers: bench.slice(), seed: seed
      };
      const opp = {
        club: (OPP && (OPP.name || OPP.club)) || "الكمبيوتر",
        names: (OPP && OPP.names ? OPP.names.slice() : []), players: [],
        slots: OPP && OPP.slots, formation: OPP && OPP.formation, coach: OPP && OPP.coach,
        avg: (OPP && OPP.avg) || 80, baseAvg: (OPP && OPP.baseAvg) || 80,
        seed: (seed ^ 0x9E3779B9) >>> 0
      };
      const idOf = function (n) { const p = findPlayer(n); return (p && p.id) || n; };
      const ratings = {};
      team.forEach(function (p) { if (p && p.n) ratings[p.n] = p.r; });
      return W.fromTeams({
        kind: "tournament", round: activeTournament.round,
        kickoff: Date.now(), duration: 180000, ratings: ratings,
        me: me, opp: opp,
        setup: {
          version: 1, lineup: me.names.map(idOf), bench: me.benchNames.map(idOf),
          formation: formation, coach: (coach && coach.n) || null, tactics: null
        }
      });
    }
    /* نهاية المشاهدة: النتيجة بتتسجل زي الأول، والسيرفر هو اللي بيعيد حسابها */
    function finishTournamentWatch(payload) {
      const round = activeTournament ? activeTournament.round : 0;
      const gf = payload && payload.me ? payload.me.score : 0;
      const ga = payload && payload.opp ? payload.opp.score : 0;
      if (!activeTournament || tournamentResult) return Promise.resolve({ gf: gf, ga: ga });
      tournamentResult = { won: gf > ga, final: round >= activeTournament.total };
      const entry = tournamentRounds[round] = tournamentRounds[round] || {};
      entry.gf = gf; entry.ga = ga;
      saveTournamentProgress();
      const note = function (won, final) {
        if (!won) return "خسرت الجولة";
        return final ? "البطولة خلصت — الجائزة مستنية" : "كسبت الجولة";
      };
      const srv = window.ggTournamentServer;
      const team = (tournamentTeam && tournamentTeam.team) || [];
      const xi = team.map(function (p) { return p && p.n; }).filter(Boolean).slice(0, 11);
      if (srv && srv.ready() && xi.length === 11 && payload && payload.setup) {
        return srv.finish(activeTournament.event, { xi: xi, formation: tournamentTeam.formation, setup: payload.setup }).then(function (r) {
          if (!r) return { gf: gf, ga: ga, note: note(tournamentResult.won, tournamentResult.final) };
          tournamentResult = { won: !!r.won, final: !!r.final };
          const e2 = tournamentRounds[round] = tournamentRounds[round] || {};
          e2.gf = r.gf; e2.ga = r.ga;
          saveTournamentProgress();
          return { gf: r.gf, ga: r.ga, note: note(!!r.won, !!r.final) };
        }, function () {
          return { gf: gf, ga: ga, note: "النتيجة مش اتسجلت على السيرفر — الجولة مش محسوبة", warn: true };
        });
      }
      return Promise.resolve({ gf: gf, ga: ga, note: note(tournamentResult.won, tournamentResult.final) });
    }

    function resolveTournamentMatch(goalsFor, goalsAgainst) {
      if (!activeTournament || tournamentResult) return;
      tournamentTeam = { team: S.team.slice(), bench: S.bench || Array(12).fill(null), formation: S.formation, coach: S.coach };
      tournamentResult = { won: goalsFor > goalsAgainst, final: activeTournament.round >= activeTournament.total };
      const entry = tournamentRounds[activeTournament.round] = tournamentRounds[activeTournament.round] || {};
      entry.gf = goalsFor; entry.ga = goalsAgainst;
      saveTournamentProgress();
      const button = $("again"); if (!button) return;
      button.disabled = false;
      button.textContent = tournamentResult.won ? tournamentResult.final ? "الجائزة والحزمة" : "الجولة التالية" : "محاولة مرة أخرى";
      /* السيرفر بيعيد حساب نفس الماتش بنفس البذرة، ونتيجته هي اللي بتتحسب */
      const srvTour = window.ggTournamentServer;
      if (srvTour && srvTour.ready() && activeTournament) {
        const xi = (S && Array.isArray(S.team) ? S.team : []).map(function (p) { return p && p.n; }).filter(Boolean).slice(0, 11);
        const roundNow = activeTournament.round;
        if (xi.length === 11) {
          srvTour.finish(activeTournament.event, { xi: xi, formation: S.formation, setup: typeof window.ggMatchSetup === "function" ? window.ggMatchSetup() : null }).then(function (r) {
            if (!r) return;
            tournamentResult = { won: !!r.won, final: !!r.final };
            const e2 = tournamentRounds[roundNow] = tournamentRounds[roundNow] || {};
            e2.gf = r.gf; e2.ga = r.ga;
            saveTournamentProgress();
            window.ggTourServerOpp = null;
            const b = $("again");
            if (b) { b.disabled = false; b.textContent = r.won ? (r.final ? "الجائزة والحزمة" : "الجولة التالية") : "محاولة مرة أخرى"; }
          }, function () { });
        }
      }
    }
    function continueTournament() {
      if (!tournamentResult) return toast("استنى نتيجة المباراة الأول");
      if (!tournamentResult.won) {
        activeTournament.round = 1; tournamentResult = null;
        saveTournamentProgress();
        toast("خسرت الجولة · جاهز تبدأ محاولة جديدة");
        return startTournamentMatch();
      }
      if (tournamentResult.final) {
        const eventId = activeTournament ? activeTournament.event : activeTournamentEvent;
        const config = EVENT_TOURNAMENTS[eventId] || EVENT_TOURNAMENTS["star-keeper"];
        activeTournament = tournamentTeam = tournamentResult = null;
        tournamentRounds = {};
        saveTournamentProgress();
        const flags = tournamentFlags[eventId] = tournamentFlags[eventId] || { won: false, granted: false };
        flags.won = true;
        writeFlag(config.cupWonKey);
        if (!flags.granted) {
          flags.granted = true;
          writeFlag(config.rewardKey);
          /* المكافأة بتتسجل على السيرفر مرة واحدة قبل ما تتستلم من صندوق الهدايا */
          if (window.ggTournamentServer && window.ggTournamentServer.ready()) {
            window.ggTournamentServer.claim(eventId).then(function () { }, function () { });
          }
          /* المكافأة بقت هدية في صندوق الهدايا: تتستلم من هناك الأول، وبعدين تتفتح يدويًا من شاشة الحزم */
          if (typeof window.ggGrantTournamentGift === "function") {
            window.ggGrantTournamentGift(eventId);
            toast(`كسبت ${config.name} · استلم هديتك من صندوق الهدايا 🎁`);
            return screenHome();
          }
          freePackChances++;
          savePackChances();
          return screenPacks();
        }
        screenEvents(); toast("كسبت البطولة · المكافأة اتاخدت قبل كده"); return;
      }
      activeTournament.round++; tournamentResult = null;
      saveTournamentProgress();
      /* الجولة الجديدة: الخصم بيتجاب من السيرفر قبل ما البراكت يتعرض */
      syncTournamentFromServer(activeTournament.event, function () { screenTournamentBracket(); });
      toast(`تأهلت إلى ${TOURNAMENT_ROUND_LABELS[activeTournament.round - 1]}`);
    }

    /* ================= شاشة البطولة (البراكت) ================= */
    /* بتفتح قبل كل جولة: بتوري الجولة اللي اتلعب نتيجتها، والجولة اللي عليها الدور،
       والنهائي المقفول. الخصم بيتقّرر هنا مرة واحدة وبيتخزن، والماتش بيلعب قصاده هو نفسه. */
    function ensureBracketStyle() {
      if (document.getElementById("gg-bracket-style")) return;
      const st = document.createElement("style");
      st.id = "gg-bracket-style";
      st.textContent = `
.ggbrk{direction:rtl;padding:0 0 104px}
.ggbrk *{box-sizing:border-box}
.ggbrk svg{display:block}
.ggbrk-hdr{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:2px 0 12px}
.ggbrk-hdr b{font-size:16px;font-weight:800}
.ggbrk-hdr small{display:block;font-size:11px;color:var(--mu);margin-top:2px}
.ggbrk-hero{position:relative;border-radius:20px;padding:13px;overflow:hidden;
  background:radial-gradient(120% 130% at 88% -25%,rgba(245,196,81,.24),transparent 60%),linear-gradient(158deg,#16392a,#0a1a12 72%);
  border:1px solid rgba(245,196,81,.32);box-shadow:0 16px 36px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.07)}
.ggbrk-hrow{display:flex;align-items:center;gap:12px;position:relative}
.ggbrk-cup{width:48px;height:48px;flex:0 0 48px;border-radius:15px;display:grid;place-items:center;color:#fff0c4;
  background:linear-gradient(160deg,rgba(245,196,81,.38),rgba(245,196,81,.08));border:1px solid rgba(245,196,81,.5);
  box-shadow:0 8px 20px rgba(245,196,81,.22)}
.ggbrk-cup svg{width:26px;height:26px}
.ggbrk-h1{font-size:18px;font-weight:800;line-height:1.2}
.ggbrk-h2{font-size:11.5px;color:var(--mu);margin-top:3px}
.ggbrk-pill{margin-inline-start:auto;font-size:11.5px;font-weight:900;color:#22160a;
  background:linear-gradient(180deg,#ffdd86,#eeb03a);padding:7px 11px;border-radius:999px;white-space:nowrap;
  box-shadow:0 6px 16px rgba(245,196,81,.35)}
.ggbrk-steps{display:flex;align-items:center;gap:6px;margin-top:11px}
.ggbrk-st{flex:1;display:flex;align-items:center;gap:6px;padding:7px 8px;border-radius:12px;background:rgba(0,0,0,.28);
  border:1px solid var(--line);min-width:0}
.ggbrk-st i{width:19px;height:19px;flex:0 0 19px;border-radius:7px;display:grid;place-items:center;font-size:10.5px;font-weight:900;font-style:normal}
.ggbrk-st i svg{width:11px;height:11px}
.ggbrk-st span{font-size:10.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ggbrk-st.done{border-color:rgba(46,224,138,.4);background:rgba(46,224,138,.12)}
.ggbrk-st.done i{background:linear-gradient(180deg,#2ee08a,#16a86a);color:#04140c}
.ggbrk-st.done span{color:#c8f6e0}
.ggbrk-st.now{border-color:rgba(245,196,81,.6);background:linear-gradient(180deg,rgba(245,196,81,.22),rgba(0,0,0,.25))}
.ggbrk-st.now i{background:linear-gradient(180deg,#ffdd86,#eeb03a);color:#22160a}
.ggbrk-st.lock i{background:rgba(255,255,255,.08);color:var(--mu)}
.ggbrk-st.lock span{color:var(--mu)}
.ggbrk-sec{display:flex;align-items:center;gap:8px;margin:13px 2px 8px;font-size:11.5px;color:var(--mu);font-weight:800}
.ggbrk-sec:after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
.ggbrk-round{position:relative;border-radius:17px;padding:11px 12px 10px;margin-bottom:9px;
  background:linear-gradient(180deg,#12291c,#0d1f16);border:1px solid var(--line);box-shadow:0 10px 22px rgba(0,0,0,.3)}
.ggbrk-round.done{border-color:rgba(46,224,138,.34)}
.ggbrk-round.now{border-color:rgba(46,224,138,.8);background:linear-gradient(180deg,rgba(46,224,138,.17),#0d1f16 68%);
  box-shadow:0 0 0 1px rgba(46,224,138,.3),0 16px 32px rgba(46,224,138,.15)}
.ggbrk-round.lock{opacity:.6}
.ggbrk-rtop{display:flex;align-items:center;gap:8px}
.ggbrk-rnum{width:22px;height:22px;flex:0 0 22px;border-radius:8px;display:grid;place-items:center;font-size:11px;font-weight:900;background:rgba(255,255,255,.08)}
.now .ggbrk-rnum{background:linear-gradient(180deg,#2ee08a,#16a86a);color:#04140c}
.done .ggbrk-rnum{background:rgba(46,224,138,.22);color:var(--ac)}
.ggbrk-rtop b{font-size:13.5px}
.ggbrk-state{margin-inline-start:auto;font-size:10px;font-weight:900;padding:5px 9px;border-radius:999px;white-space:nowrap;display:flex;align-items:center;gap:4px}
.ggbrk-state svg{width:10px;height:10px}
.done .ggbrk-state{color:#04140c;background:linear-gradient(180deg,#2ee08a,#17a869)}
.now .ggbrk-state{color:#22160a;background:linear-gradient(180deg,#ffdd86,#eeb03a)}
.lock .ggbrk-state{color:var(--mu);background:rgba(255,255,255,.07);border:1px solid var(--line)}
.ggbrk-match{display:flex;align-items:center;gap:8px;margin-top:9px}
.ggbrk-side{flex:1;min-width:0;display:flex;align-items:center;gap:7px;padding:8px 9px;border-radius:13px;
  background:rgba(0,0,0,.32);border:1px solid var(--line)}
.ggbrk-side.me{border-color:rgba(46,224,138,.42);background:rgba(46,224,138,.11)}
.ggbrk-side .t{flex:1 1 auto;min-width:0;display:block;overflow:hidden}
.ggbrk-side .n{display:block;font-size:12.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2}
.ggbrk-side .c{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:9px;color:var(--mu);margin-top:2px;white-space:normal;overflow:hidden;line-height:1.25;word-break:break-word;overflow-wrap:anywhere}
.ggbrk-side .o{margin-inline-start:auto;flex:0 0 auto;font-size:10.5px;font-weight:900;color:var(--mu);background:rgba(255,255,255,.07);padding:3px 5px;border-radius:7px}
.ggbrk-side.me .o{color:var(--ac);background:rgba(46,224,138,.14)}
.ggbrk-vs{flex:0 0 auto;text-align:center;min-width:44px}
.ggbrk-sc{font-size:20px;font-weight:900;letter-spacing:.5px;line-height:1;direction:rtl}
.ggbrk-vs small{display:block;font-size:9px;color:var(--mu);margin-top:4px;letter-spacing:.5px}
.ggbrk-win .ggbrk-sc{color:var(--ac)}
.ggbrk-foot{display:flex;align-items:center;gap:6px;margin-top:7px;font-size:10.5px;color:var(--mu)}
.ggbrk-foot .dot{width:5px;height:5px;border-radius:50%;background:var(--ac);flex:0 0 5px}
.now .ggbrk-foot{color:#c2ecd8}
.ggbrk-prize{display:flex;align-items:center;gap:10px;margin-top:2px;padding:10px 12px;border-radius:18px;
  background:linear-gradient(160deg,rgba(245,196,81,.16),rgba(15,38,25,.92));border:1px dashed rgba(245,196,81,.55)}
.ggbrk-prize .ic{width:38px;height:38px;flex:0 0 38px;border-radius:12px;display:grid;place-items:center;color:#ffe0a0;
  background:rgba(245,196,81,.14);border:1px solid rgba(245,196,81,.4)}
.ggbrk-prize .ic svg{width:19px;height:19px}
.ggbrk-prize b{font-size:12.5px;display:block}
.ggbrk-prize small{font-size:10.5px;color:var(--mu);display:block;margin-top:2px}
.ggbrk-cta{width:100%;margin-top:11px;border:0;border-radius:15px;padding:14px;font-size:15px;font-weight:900;color:#04140c;
  background:linear-gradient(180deg,#4df2a3,#16b972);box-shadow:0 14px 28px rgba(46,224,138,.3);font-family:inherit}
.ggbrk-hint{text-align:center;font-size:10px;color:var(--mu);margin-top:7px}
@media (max-width:380px){
  .ggbrk-st{padding:6px 6px;gap:5px}
  .ggbrk-st i{width:17px;height:17px;flex:0 0 17px}
  .ggbrk-st span{font-size:9.5px}
  .ggbrk-side .c{font-size:8.5px}
}`;
      document.head.appendChild(st);
    }

    const BRK_ICON = {
      cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v4.5a5 5 0 0 1-10 0V4Z"/><path d="M7 5.5H4.8a2.2 2.2 0 0 0 0 4.4H7M17 5.5h2.2a2.2 2.2 0 0 1 0 4.4H17"/><path d="M12 13.5V17M8.5 20h7M10 20c0-2 .7-3 2-3s2 1 2 3"/></svg>',
      gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="9" width="17" height="11.5" rx="2.4"/><path d="M3.5 13.4h17M12 9v11.5"/><path d="M12 9C10.2 9 7.8 8.2 7.8 6.4S9.8 4 12 9ZM12 9c1.8 0 4.2-.8 4.2-2.6S14.2 4 12 9Z"/></svg>',
      lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="5" y="10.2" width="14" height="9.8" rx="2.2"/><path d="M8.2 10.2V8a3.8 3.8 0 0 1 7.6 0v2.2"/></svg>',
      check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 9.5 17 19 7"/></svg>'
    };

    /* إعادة بناء الخصم من الحفظ: نفس اللاعيبة ونفس الخطة ونفس المدرب اللي اتوروا قبل الجولة. */
    function opponentFromPreview(preview, config) {
      if (!preview || !Array.isArray(preview.names) || preview.names.length !== 11) return null;
      /* حفظة جديدة فيها id الكروت، فبترجع لنفس الكروت بالظبط؛ حفظة قديمة بالاسم بس. */
      const refs = Array.isArray(preview.ids) && preview.ids.length === 11 ? preview.ids : preview.names;
      const players = refs.map(ref => findPlayer(ref));
      if (players.some(player => !player)) return null;
      const formation = FORMATIONS.find(item => item.id === preview.formation);
      const coach = COACHES.find(item => item.n === preview.coach);
      if (!formation || !coach) return null;
      return {
        avg: preview.avg, baseAvg: preview.baseAvg,
        names: players.map(player => player.n),
        ids: players.map(player => player.id),
        name: `الكمبيوتر · ${config.level.name}`, formation: formation.id,
        slots: formationSlots(formation.id), coach
      };
    }

    /* نفس دالة بناء الخصم من معاينة السيرفر، متاحة للّيج كمان (خصم الديفيجن) */
    window.ggOpponentFromPreview = opponentFromPreview;

    /* خصم الجولة: بيتقّرر أول مرة الشاشة بتفتح وبيتحفظ، عشان اللي بيتعرض هو اللي هيلعب. */
    function tournamentRoundOpponent(config, round) {
      const entry = tournamentRounds[round] = tournamentRounds[round] || {};
      if (entry.opponent) return entry.opponent;
      /* خصم السيرفر: اللي بيتعرض في البراكت هو نفسه اللي بيلعب واللي بيتحسب */
      const fromServer = window.ggTourServerOpp && Number(window.ggTourServerOpp.round) === Number(round) ? window.ggTourServerOpp.opp : null;
      if (fromServer && Array.isArray(fromServer.names) && fromServer.names.length === 11) {
        try {
          entry.opponent = {
            names: fromServer.names.slice(),
            ids: Array.isArray(fromServer.ids) && fromServer.ids.length === 11 ? fromServer.ids.slice() : fromServer.names.slice(),
            formation: fromServer.formation, coach: fromServer.coach,
            avg: fromServer.avg, baseAvg: fromServer.baseAvg
          };
          saveTournamentProgress();
          return entry.opponent;
        } catch (error) { console.warn("Could not use the server opponent.", error); }
      }
      try {
        const computer = aiClubTeam(config.level);
        entry.opponent = {
          names: computer.names.slice(), ids: computer.ids.slice(),
          formation: computer.formation, coach: computer.coach.n,
          avg: Number.isInteger(config.fixedAvg) ? config.fixedAvg : computer.baseAvg,
          baseAvg: Number.isInteger(config.fixedAvg) ? config.fixedAvg : computer.baseAvg
        };
        saveTournamentProgress();
        return entry.opponent;
      } catch (error) {
        console.warn("Could not pick tournament opponent.", error);
        return null;
      }
    }

    function tournamentMyOvr() {
      try {
        const base = lineupBaseRating(tournamentTeam.team, tournamentTeam.formation);
        return tournamentTeam.coach ? coachAdjustedPower(base, tournamentTeam.coach) : base;
      } catch (_) { return null }
    }

    function screenTournamentBracket() {
      if (!activeTournament || !tournamentTeam) return screenEvents();
      const config = EVENT_TOURNAMENTS[activeTournament.event] || EVENT_TOURNAMENTS["star-keeper"];
      ensureBracketStyle();
      _origPush(screenTournamentBracket);
      const round = activeTournament.round, total = activeTournament.total;
      const myFormation = (FORMATIONS.find(item => item.id === tournamentTeam.formation) || {}).name || tournamentTeam.formation;
      const myCoach = (tournamentTeam.coach && tournamentTeam.coach.n) || "—";
      const myOvr = tournamentMyOvr();
      const myOvrText = myOvr === null ? "—" : (Number.isInteger(myOvr) ? String(myOvr) : Number(myOvr).toFixed(1));
      const steps = TOURNAMENT_ROUND_LABELS.map((label, index) => {
        const number = index + 1;
        if (number < round) return `<div class="ggbrk-st done"><i>${BRK_ICON.check}</i><span>${esc(label)}</span></div>`;
        if (number === round) return `<div class="ggbrk-st now"><i>${number}</i><span>${esc(label)}</span></div>`;
        return `<div class="ggbrk-st lock"><i>${BRK_ICON.lock}</i><span>${esc(label)}</span></div>`;
      }).join("");
      const rounds = TOURNAMENT_ROUND_LABELS.map((label, index) => {
        const number = index + 1;
        const entry = tournamentRounds[number] || {};
        const played = number < round || (number === round && !!tournamentResult);
        const current = number === round && !tournamentResult;
        const state = played ? "done" : current ? "now" : "lock";
        const opponent = number <= round ? (entry.opponent || tournamentRoundOpponent(config, number)) : null;
        const opponentOvr = opponent ? (Number.isInteger(opponent.avg) ? String(opponent.avg) : Number(opponent.avg).toFixed(1))
          : (Number.isInteger(config.fixedAvg) ? String(config.fixedAvg) : "—");
        const opponentLine = opponent ? `${opponent.formation} · ${esc(opponent.coach)}` : "بيتقّرر قبل الجولة";
        const badge = played ? `<span class="ggbrk-state">${BRK_ICON.check} اتلعب</span>`
          : current ? '<span class="ggbrk-state">الجولة الجاية</span>'
            : `<span class="ggbrk-state">${BRK_ICON.lock} مقفول</span>`;
        const middle = played && Number.isInteger(entry.gf) && Number.isInteger(entry.ga)
          ? `<div class="ggbrk-vs"><div class="ggbrk-sc">${entry.gf} - ${entry.ga}</div><small>${entry.gf > entry.ga ? "فزت" : "خسرت"}</small></div>`
          : '<div class="ggbrk-vs"><div class="ggbrk-sc">VS</div><small>لسه</small></div>';
        const foot = played
          ? `<div class="ggbrk-foot"><span class="dot"></span>${Number.isInteger(entry.gf) ? `النتيجة اتسجلت · ${esc(label)} خلص` : `${esc(label)} خلص`}</div>`
          : current ? '<div class="ggbrk-foot"><span class="dot"></span>الماتش بيتلعب لوحده — بتتفرج بس</div>'
            : `<div class="ggbrk-foot"><span class="dot" style="background:#8aa79a"></span>بيفتح بعد ما تكسب ${esc(TOURNAMENT_ROUND_LABELS[number - 2] || "")}</div>`;
        return `<div class="ggbrk-round ${state}">
      <div class="ggbrk-rtop"><span class="ggbrk-rnum">${number}</span><b>${esc(label)}</b>${badge}</div>
      <div class="ggbrk-match ${played && Number.isInteger(entry.gf) && entry.gf > entry.ga ? "ggbrk-win" : ""}">
        <div class="ggbrk-side me"><span class="t"><span class="n">فريقي</span><span class="c">${esc(myFormation)} · ${esc(myCoach)}</span></span><span class="o">${myOvrText}</span></div>
        ${middle}
        <div class="ggbrk-side"><span class="t"><span class="n">الكمبيوتر</span><span class="c">${opponentLine}</span></span><span class="o">${opponentOvr}</span></div>
      </div>
      ${foot}
    </div>`;
      }).join("");
      app.innerHTML = `<div class="ggbrk">
  <div class="ggbrk-hdr"><div><b>البطولة</b><small>${esc(config.name)} · الجولة ${round} من ${total}</small></div>
    <button class="btn g sm" id="ggbrk-bk" type="button">رجوع</button></div>
  <div class="ggbrk-hero">
    <div class="ggbrk-hrow">
      <div class="ggbrk-cup">${BRK_ICON.cup}</div>
      <div><div class="ggbrk-h1">${esc(config.name)}</div><div class="ggbrk-h2">${esc(config.computerLabel)} · ${total} جولات</div></div>
      <div class="ggbrk-pill">الجولة ${round} من ${total}</div>
    </div>
    <div class="ggbrk-steps">${steps}</div>
  </div>
  <div class="ggbrk-sec">مسار البطولة</div>
  ${rounds}
  <div class="ggbrk-prize"><div class="ic">${BRK_ICON.gift}</div>
    <div><b>جائزة البطولة</b><small>تكسب البطولة = فرصة فتح مجانية، بتوصل هدية في صندوق الهدايا وتتفتح من شاشة الحزم</small></div></div>
  <button class="ggbrk-cta" id="ggbrk-play" type="button">${tournamentResult ? "إعادة" : "مشاهدة مباشر"} · ${esc(TOURNAMENT_ROUND_LABELS[round - 1])}</button>
  <div class="ggbrk-hint">بتتفرج بس · التشكيلة والاحتياطي بيتجهزوا قبل الجولة</div>
</div>`;
      $("ggbrk-bk").onclick = () => navBack(screenEvents);
      $("ggbrk-play").onclick = startTournamentMatch;
    }
