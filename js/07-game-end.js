/* ================= END ================= */
    function endGame() {
      cancelGameTimers();
      gameLive = true;
      if (S) S.phase = "match";
      const returnToModeMenu = screenModes;
      const lineupTeam = S.draftMode === "choice" && S.starters ? S.starters : S.team;
      const lineupBaseAvg = lineupBaseRating(lineupTeam, S.formation);
      const baseAvg = lineupBaseAvg === null
        ? Math.round(S.team.reduce((a, t) => a + t.r, 0) / 11)
        : lineupBaseAvg;
      const avg = coachAdjustedPower(baseAvg, S.coach);
      app.innerHTML = `
    <div id="match" class="mt"></div>
    <div class="rating-compare" id="rating-compare">
      <div class="rating-card">
        <div class="label">تقييم فريقك</div>
        <div class="value">${avg}</div>
        <small>${esc(S.coach.n)} · <bdi dir="ltr">${formationById(S.formation).id}</bdi></small>
      </div>
      <div class="rating-card opponent">
        <div class="label">تقييم الخصم</div>
        <div class="value">—</div>
      </div>
    </div>
    <div class="sec-title">المدربين</div>
    <div class="coach-compare" id="coach-compare">
      <div class="coach-compare-item">
        <div class="coach-compare-title">مدربك · ${esc(S.coach.n)}</div>
        <div class="fcwrap">${coachCardHTML(S.coach, "win")}</div>
      </div>
      <div class="coach-compare-item">
        <div class="coach-compare-title">مدرب الخصم · في انتظار بياناته</div>
        <div class="fcwrap"><div class="fc back" aria-hidden="true"><span>؟</span></div></div>
      </div>
    </div>
    <div class="mt" style="display:flex;gap:10px">
      <button class="btn" id="again" style="flex:1" ${S.entry === "event" ? "disabled" : ""}>${S.entry === "event" ? `مباراة ${esc(eventTournamentRoundLabel)} جارية` : "إعادة المباراة"}</button>
      <button class="btn g" id="hm" style="flex:1">الرئيسية</button>
    </div>`;
      $("again").onclick = () => S && S.entry === "event" ? continueTournament() : showRematchChoices();
      $("hm").onclick = () => { clearMatchSkipState(); killNet(); screenHome() };
      runMatch(avg);
    }

    function showRematchChoices() {
      rematchLaunching = false;
      const isClub = S && S.entry === "club";
      // Keep the session's original mode: a dropped peer must never turn
      // an online rematch into two unrelated local matches.
      const online = !!(S && S.mode === "online");
      const overlay = document.createElement("div");
      overlay.className = "pick-overlay sale-overlay";
      overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true" aria-labelledby="rematch-title">
        <div class="pick-dialog-title" id="rematch-title">إعادة المباراة</div>
        <div class="pick-actions">
          <button class="btn" type="button" data-rematch="same">بنفس التشكيلة</button>
          <button class="btn g" type="button" data-rematch="${isClub ? "edit" : "new"}">${isClub ? "تعديل التشكيلة" : "تشكيلة جديدة"}</button>
          <button class="btn g" type="button" data-rematch-cancel>إلغاء</button>
        </div></div>`;
      document.body.appendChild(overlay);
      overlay.querySelector("[data-rematch-cancel]").onclick = () => overlay.remove();
      overlay.querySelectorAll("[data-rematch]").forEach(button => button.onclick = () => {
        const action = button.dataset.rematch; overlay.remove();
        if (online) {
          if (!conn || !conn.open) return netFail("اتصال المباراة انقطع، ارجعوا للغرفة وحاولوا تاني", screenModes);
          // Do not clear rematchRemote here: the other player may have chosen
          // first while this device was still showing the result screen.
          rematchPending = action; rematchLaunching = false;
          try { conn.send({ t: "rematch-choice", action }) }
          catch (e) { return netFail("الاتصال بالخصم غير جاهز", screenModes) }
          toast("مستني اختيار صاحبك"); checkRematchAgreement();
        } else if (action === "same") launchSameLineupRematch();
        else if (isClub) { rematchContext = { online: false, difficulty: S.difficulty }; screenMyTeam() }
        else screenModes();
      });
    }

    function launchSameLineupRematch() {
      if (!S) return;
      const previous = S, club = previous.entry === "club";
      if (previous.mode === "online" && (!conn || !conn.open)) {
        return netFail("اتصال المباراة انقطع، مش هنبدأ مباراة منفصلة", screenModes);
      }
      if (club) return startClubMatch(previous.mode === "online" ? "online" : "ai", previous.difficulty);
      cancelGameTimers(); resetOpponent();
      S = { i: 11, team: previous.team.slice(), bench: previous.bench ? previous.bench.slice() : Array(12).fill(null), used: new Set(previous.team.map(player => player.n)), pool: [], shown: new Set(), sw: 0,
        phase: "match", sel: null, formation: previous.formation, slots: formationSlots(previous.formation), roles: formationRoleSlots(previous.formation),
        coach: previous.coach, coachPool: [], coachShown: new Set(), coachSwap: 0, mode: conn && conn.open ? "online" : "ai", entry: "draft",
        matchSeed: Math.floor(Math.random() * 0x100000000) };
      if (!(conn && conn.open)) {
        opponentFormation = FORMATIONS[Math.floor(Math.random() * FORMATIONS.length)].id;
        OPP = aiTeam(opponentFormation);
        OPP.seed = Math.floor(Math.random() * 0x100000000);
      }
      endGame();
    }

    function checkRematchAgreement() {
      if (rematchLaunching || !rematchPending || !rematchRemote || rematchPending !== rematchRemote) return;
      if (S && S.mode === "online" && (!conn || !conn.open)) {
        rematchPending = rematchRemote = null;
        rematchLaunching = false;
        return netFail("اتصال المباراة انقطع، ارجعوا للغرفة وحاولوا تاني", screenModes);
      }
      rematchLaunching = true;
      const action = rematchPending;
      rematchPending = rematchRemote = null;
      const club = S && S.entry === "club";
      if (action === "ready" && club) { rematchContext = null; return startClubMatch("online"); }
      if (action === "same") return launchSameLineupRematch();
      if (action === "edit" && club) { rematchLaunching = false; rematchContext = { online: true }; return screenMyTeam(); }
      if (action === "new" && !club) return startGame();
    }

    function clearMatchSkipState() {
      activeMatchSkip = null;
      skipMatchProposalSent = false;
      skipMatchRemotePending = false;
      document.querySelectorAll("[data-match-skip-overlay]").forEach(overlay => overlay.remove());
    }

    function requestMatchSkip() {
      if (!activeMatchSkip) return;
      if (conn && conn.open) {
        if (skipMatchProposalSent) return toast("طلب التخطي اتبعت بالفعل");
        skipMatchProposalSent = true;
        try { conn.send({ t: "skip-request" }); toast("بعتّ لصاحبك طلب تخطي المباراة"); }
        catch (error) { skipMatchProposalSent = false; toast("تعذر إرسال طلب التخطي"); }
        return;
      }
      activeMatchSkip();
    }

    function handleMatchSkipMessage(message) {
      if (!message) return;
      if (message.t === "skip-request" && (!S || S.phase !== "match" || !activeMatchSkip)) {
        // The peer may have received the request before its match UI is ready.
        // Decline explicitly so the proposer can try again instead of getting stuck.
        try { conn && conn.open && conn.send({ t: "skip-decline" }); } catch (_) {}
        return;
      }
      if (!S || S.phase !== "match" || !activeMatchSkip) return;
      if (message.t === "skip-request") {
        if (skipMatchRemotePending) return;
        if (skipMatchProposalSent) {
          skipMatchProposalSent = false;
          try { conn && conn.open && conn.send({ t: "skip-accept" }); } catch (_) {}
          activeMatchSkip();
          return;
        }
        skipMatchRemotePending = true;
        const overlay = document.createElement("div");
        overlay.className = "pick-overlay sale-overlay";
        overlay.setAttribute("data-match-skip-overlay", "");
        overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
          <div class="pick-dialog-title">طلب تخطي المباراة</div>
          <p>صاحبك بيقترح تخطي المباراة والانتقال للنتيجة النهائية. توافق؟</p>
          <div class="pick-actions">
            <button class="btn" type="button" data-skip-accept>موافق</button>
            <button class="btn g" type="button" data-skip-decline>رفض</button>
          </div></div>`;
        document.body.appendChild(overlay);
        overlay.querySelector("[data-skip-accept]").onclick = () => {
          try { conn && conn.open && conn.send({ t: "skip-accept" }); } catch (_) {}
          overlay.remove(); skipMatchRemotePending = false;
          if (activeMatchSkip) activeMatchSkip();
        };
        overlay.querySelector("[data-skip-decline]").onclick = () => {
          try { conn && conn.open && conn.send({ t: "skip-decline" }); } catch (_) {}
          overlay.remove(); skipMatchRemotePending = false;
          toast("رفضت طلب تخطي المباراة");
        };
        return;
      }
      if (message.t === "skip-accept") {
        if (!skipMatchProposalSent) return;
        skipMatchProposalSent = false;
        toast("صاحبك وافق على تخطي المباراة");
        activeMatchSkip();
      } else if (message.t === "skip-decline") {
        if (!skipMatchProposalSent) return;
        skipMatchProposalSent = false;
        toast("صاحبك رفض تخطي المباراة");
      }
    }

    /* شعار + اختصار + اسم الفريق لسكوربورد المباراة (شكل FIFA/PES).
       الهوية بتيجي من 13-team-identity.js لو الملف متحمّل. */
    function matchTeamBadge(identity, fallbackName) {
      const clean = typeof sanitizeTeamIdentity === "function" ? sanitizeTeamIdentity(identity) : null;
      const name = (clean && clean.name) || fallbackName || "فريق";
      /* مفيش هوية = مفيش اختصار، بنعرض الاسم بس بدل حروف مقطوعة */
      const abbr = clean && clean.abbr ? clean.abbr : "";
      /* شعار النادي: من الهوية، أو من اسم الفريق لو هو اسم نادي معروف */
      const crest = typeof crestSVG === "function" ? crestSVG(clean || { name }, 34) : "";
      return { name, abbr, crest };
    }

    function ensureMatchBadgeStyle() {
      if (document.getElementById("gg-match-badge-style")) return;
      const style = document.createElement("style");
      style.id = "gg-match-badge-style";
      style.textContent = `
.match-scoreboard{display:flex;align-items:center;justify-content:center;gap:clamp(6px,2.4vw,12px);margin:6px 0 0}
.match-scoreboard .score{flex:none}
.msb-side{display:flex;align-items:center;gap:6px;min-width:0;flex:1 1 0}
.msb-side-mine{justify-content:flex-end}
.msb-crest{display:inline-flex;flex:none}
.msb-crest svg{display:block;width:clamp(24px,7.5vw,32px);height:auto}
.msb-info{display:flex;flex-direction:column;min-width:0;line-height:1.2;text-align:left}
.msb-side-mine .msb-info{text-align:right}
.msb-abbr{font-size:clamp(12px,3.6vw,15px);font-weight:900;letter-spacing:.6px;color:var(--tx);white-space:nowrap}
.msb-name{display:block;font-size:clamp(8px,2.6vw,9.5px);font-weight:700;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
`;
      document.head.appendChild(style);
    }

    function runMatch(me) {
      const box = $("match"); if (!box) return;
      const matchState = S;
      const lineupTeam = S.draftMode === "choice" && S.starters ? S.starters : S.team;
      const lineupBaseAvg = lineupBaseRating(lineupTeam, S.formation);
      const baseAvg = lineupBaseAvg === null
        ? Math.round(S.team.reduce((a, t) => a + t.r, 0) / 11)
        : lineupBaseAvg;
      const mt = {
        avg: me,
        baseAvg: baseAvg,
        names: S.team.map(t => t.n),
        benchNames: Array.isArray(matchState.bench) ? matchState.bench.map(player => player ? player.n : null) : null,
        players: S.team.slice(),
        benchPlayers: Array.isArray(matchState.bench) ? matchState.bench.slice() : null,
        formation: S.formation,
        slots: S.slots,
        coach: S.coach,
        mode: S.mode,
        entry: S.entry,
        seed: S.matchSeed
      };
      /* هوية فريقي (اسم/اختصار/شعار) بتروح للخصم عشان يشوفها في السكوربورد */
      const myIdentity = typeof loadTeamIdentity === "function" ? loadTeamIdentity() : null;
      if (conn && conn.open) {
        publishTeamResult(conn, {
          t: "team",
          avg: mt.avg,
          baseAvg: mt.baseAvg,
          names: mt.names,
          benchNames: mt.benchNames,
          players: mt.players,
          benchPlayers: mt.benchPlayers,
          formation: mt.formation,
          coach: mt.coach.n,
          seed: mt.seed,
          identity: myIdentity
        });
      }

      const coaches = $("coach-compare");
      if (coaches) {
        coaches.innerHTML = `<div class="coach-compare-item">
        <div class="coach-compare-title">مدربك · ${esc(S.coach.n)}</div>
        <div class="fcwrap">${coachCardHTML(S.coach, "win")}</div>
      </div>
      <div class="coach-compare-item">
        <div class="coach-compare-title">${OPP ? `مدرب الخصم · ${esc(OPP.coach.n)}` : "مدرب الخصم · في انتظار بياناته"}</div>
        <div class="fcwrap">${OPP ? coachCardHTML(OPP.coach, "win") : `<div class="fc back" aria-hidden="true"><span>؟</span></div>`}</div>
      </div>`;
      }
      if (!OPP) {
        const comparison = $("rating-compare");
        if (comparison) {
          comparison.innerHTML = `<div class="rating-card">
        <div class="label">تقييم فريقك</div>
        <div class="value">${me}</div>
        <small>${esc(S.coach.n)} · <bdi dir="ltr">${formationById(S.formation).id}</bdi></small>
      </div>
      <div class="rating-card opponent">
        <div class="label">تقييم الخصم</div>
        <div class="value">—</div>
        <small>مستني الخصم يخلص فريقه</small>
      </div>`;
        }
        box.innerHTML = `<div class="rows"><div class="row"><span class="n">مستني الخصم يخلص فريقه...</span></div></div>`;
        window.__showOpp = () => { window.__showOpp = null; runMatch(me) };
        return;
      }
      const comparison = $("rating-compare");
      if (comparison) {
        comparison.innerHTML = `<div class="rating-card">
        <div class="label">تقييم فريقك</div>
        <div class="value">${me}</div>
        <small>${esc(S.coach.n)} · <bdi dir="ltr">${formationById(S.formation).id}</bdi></small>
      </div>
      <div class="rating-card opponent">
        <div class="label">تقييم الخصم</div>
        <div class="value">${OPP.avg}</div>
        <small>${esc(OPP.coach.n)} · <bdi dir="ltr">${formationById(OPP.formation).id}</bdi></small>
      </div>`;
      }
      ensureMatchBadgeStyle();
      const myBadge = matchTeamBadge(myIdentity, "فريقي");
      const oppBadge = OPP
        ? matchTeamBadge(OPP.identity || null, OPP.name || "الخصم")
        : { name: "الخصم", abbr: "خصم", crest: "" };
      /* النتيجة بتيجي من محرك اللعب نفسه (نفس محرك وضع المدرب: فرصة كل دقيقة)،
         مش من قرار فوز/خسارة مسبق. لو المحرك مش موجود لأي سبب، بنرجع للمحاكي القديم. */
      const r = (window.ggEngine && typeof window.ggEngine.playMatch === "function")
        ? window.ggEngine.playMatch(mt, OPP)
        : simulate(mt, OPP);
      /* وضع المشاهدة: الأحداث اللي اتسجلت وقت الجولة على السيرفر هي اللي بتتعرض،
         عشان النتيجة على الشاشة تبقى هي نفس النتيجة المسجّلة في صف الجولة. */
      const recorded = Array.isArray(matchState.watchEvents) && matchState.watchEvents.length
        ? matchState.watchEvents.map(e => ({
            m: Number(e.m) || 0, type: String(e.type || ""), who: e.who || "",
            assist: e.assist || null, for: e.for || null, secondYellow: !!e.second,
            me: !!e.mine
          })).filter(e => e.m > 0 && e.type).sort((x, y) => x.m - y.m)
        : null;
      const evs = recorded || r.ev.map(e => ({ ...e, me: (e.s === "A") === r.mine }));
      const motm = { ...r.motm, me: (r.motm.s === "A") === r.mine };
      box.innerHTML = `
    <div class="sec-title">المباراة</div>
    <div class="match-score-card" style="background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:16px;text-align:center">

      <div class="match-scoreboard" dir="ltr">
        <div class="msb-side">
          ${oppBadge.crest ? `<span class="msb-crest">${oppBadge.crest}</span>` : ""}
          <span class="msb-info">${oppBadge.abbr ? `<b class="msb-abbr">${esc(oppBadge.abbr)}</b>` : ""}<small class="msb-name" title="${esc(oppBadge.name)}">${esc(oppBadge.name)}</small></span>
        </div>
        <div class="score" id="sc" style="font-size:clamp(38px,12vw,52px);margin:0;display:flex;align-items:center;justify-content:center;gap:clamp(8px,3vw,14px)"><span id="sc-opp">0</span><i id="mn" style="font-style:normal;font-size:clamp(15px,4.5vw,20px);font-weight:900;color:var(--mu);min-width:clamp(34px,10vw,46px);text-align:center">0'</i><span id="sc-mine">0</span></div>
        <div class="msb-side msb-side-mine">
          <span class="msb-info">${myBadge.abbr ? `<b class="msb-abbr">${esc(myBadge.abbr)}</b>` : ""}<small class="msb-name" title="${esc(myBadge.name)}">${esc(myBadge.name)}</small></span>
          ${myBadge.crest ? `<span class="msb-crest">${myBadge.crest}</span>` : ""}
        </div>
      </div>
      <div id="match-live" style="display:flex;justify-content:center;margin:4px 0 0">
        <button class="btn g sm" id="skip-match" type="button" disabled>تخطي للنتيجة</button>
      </div>
      <div id="match-pitch" style="margin-top:10px"></div>
      <div id="lg" style="margin-top:12px;text-align:right"></div>
    </div>`;
      sfxWhistle();
      let m = 0, a = 0, b = 0, matchFinished = false, t = null;
      const TICK_MS = Math.round(30000 / 90);
      const tick = () => {
        if (!$("sc") || S !== matchState) { clearInterval(t); return }
        m = Math.min(m + 1, 90);
        evs.filter(e => e.m === m).forEach(e => {
          const teamName = e.me ? "فريقك" : esc(OPP.name);
          const icon = e.type === "goal" ? "⚽" : e.type === "yellow" ? "🟨" : e.type === "red" ? "🟥" : "🔁";
          const detail = e.type === "goal"
            ? `${esc(e.who)}${e.assist ? ` · أسيست ${esc(e.assist)}` : ""}`
            : e.type === "yellow" ? `إنذار · ${esc(e.who)}`
              : e.type === "red" ? `${e.secondYellow ? "طرد بعد الإنذار الثاني" : "طرد"} · ${esc(e.who)}`
                : `تبديل · ${esc(e.who)}${e.for ? ` بدل ${esc(e.for)}` : ""}`;
          if (e.type === "goal") {
            if (e.me) a++; else b++;
            sfxGoal();
            const sc = $("sc"); if (sc) { sc.style.transform = "scale(1.18)"; setTimeout(() => { if (sc) sc.style.transform = "" }, 300) }
          } else if (e.type === "yellow") {
            sfxYellow();
          } else if (e.type === "red") {
            sfxRed();
          }
          $("lg").insertAdjacentHTML("beforeend",
            `<div class="row" style="padding:8px 0;background:transparent;border-color:rgba(255,255,255,.06)">
          <span class="n" style="font-size:12.5px">${icon} ${e.m}' ${detail}</span>
          <span class="r" style="font-size:11px">${teamName}</span>
        </div>`);
        });
        const scoreOpp = $("sc-opp"), scoreMine = $("sc-mine"), mn = $("mn");
        if (scoreOpp) scoreOpp.textContent = b;
        if (scoreMine) scoreMine.textContent = a;
        if (mn) mn.textContent = m + "'";
        if (m >= 90) {
          if (matchFinished) return;
          matchFinished = true;
          gameLive = false;
          clearMatchSkipState();
          const liveBar = $("match-live");
          if (liveBar) liveBar.remove();
          clearInterval(t);
          const win = a > b;
          sfxWhistle();
          if (win) buzz([20, 60, 20]);
          const mvpTeamLabel = motm.me ? "فريقك" : esc(OPP.name);
          $("lg").insertAdjacentHTML("beforeend",
            `<div class="row" style="margin-top:10px;padding:10px;background:rgba(255,207,74,.08);border-color:rgba(255,207,74,.25)">
          <span class="n" style="font-size:12.5px">⭐ MVP: ${esc(motm.who.toLocaleUpperCase())} · ${mvpTeamLabel}</span>
          <span class="r" dir="ltr" style="font-size:11px;direction:ltr;unicode-bidi:isolate;text-align:left">${esc(motm.reason)}</span>
        </div>`);
          const mySide = r.mine ? "A" : "B", opponentSide = r.mine ? "B" : "A";
          const opponentTeam = (OPP.players || OPP.names.map(name => findPlayer(name))).filter(Boolean);
          const matchPitch = $("match-pitch");
          if (matchPitch) {
            matchPitch.innerHTML = matchFormationHTML(
              S.team, S.formation, r.ratings[mySide], motm.me ? motm.who : null,
              opponentTeam, OPP.formation, r.ratings[opponentSide], motm.me ? null : motm.who
            );
            matchPitch.querySelectorAll("[data-match-view]").forEach(button => {
              button.onclick = () => {
                const view = button.dataset.matchView;
                const lineup = matchPitch.querySelector(".match-lineup");
                if (!lineup) return;
                lineup.dataset.view = view;
                lineup.querySelectorAll("[data-lineup]").forEach(panel => {
                  panel.hidden = panel.dataset.lineup !== view;
                });
                matchPitch.querySelectorAll("[data-match-view]").forEach(item => {
                  const active = item.dataset.matchView === view;
                  item.classList.toggle("active", active);
                  item.setAttribute("aria-pressed", String(active));
                });
              };
            });
          }
          recordGuestMatch(mt, a, b);
          if (matchState.entry === "event") resolveTournamentMatch(a, b);
        }
      };
      t = setInterval(tick, TICK_MS);
      activeMatchSkip = () => {
        if (matchFinished || S !== matchState || !$("sc")) {
          activeMatchSkip = null;
          return;
        }
        clearInterval(t);
        while (m < 90 && !matchFinished) {
          // tick() intentionally does nothing if the match screen was torn down.
          // Detect that state before/after each tick to avoid an infinite loop.
          if (!$("sc") || S !== matchState) {
            activeMatchSkip = null;
            break;
          }
          const before = m;
          tick();
          if (m === before) {
            activeMatchSkip = null;
            break;
          }
        }
      };
      const skipButton = $("skip-match");
      if (skipButton) { skipButton.disabled = false; skipButton.onclick = requestMatchSkip; }
    }


