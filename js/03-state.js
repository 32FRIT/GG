/* ================= STATE ================= */
    const NET_HEARTBEAT_INTERVAL_MS = 3000;   // فترة الـ ping لكل 3 ثواني
    const NET_SILENCE_TIMEOUT_MS = 12000;     // انقطاع بعد 12 ثانية صمت
    const NET_RESEND_INTERVAL_MS = 2000;      // إعادة إرسال نتيجة الفريق كل ثانيتين
    const PHASE_ADVANCE_TICK_MS = 200;        // دورة عداد الانتقال بين الجولات
    const TIMER_TICK_MS = 200;                // دورة عداد التايمر الرئيسي
    let S = null;
    let TM = 30;                 // seconds per pick
    let tmr = null, tEnd = 0, tCb = null, tTag = "", tSeq = 0;

    /* ===== ساعة مشتركة بين اللاعبين =====
       مصدر الوقت عدّاد رتيب من تحميل الصفحة (performance.now)، مش ساعة الجهاز:
       مش بيتأثر بوقت الجهاز ولا بتغييره. المضيف هو المرجع، والضيف بيقيس فرق
       عدّاده عن عدّاد المضيف من تبادل ping/pong ويحوّل بيه لحظة النهاية، فالطرفين
       بيقفلوا على نفس اللحظة ونفس الثواني المعروضة. */
    const NET_MONO_EPOCH = Date.now();
    function netMono() {
      return (window.performance && typeof performance.now === "function")
        ? performance.now()
        : Date.now() - NET_MONO_EPOCH;
    }
    let netHostSide = false;                        // بيتحدد في link() وقت الاتصال
    let clockOffset = 0, clockOffsetKnown = false, clockBestRtt = Infinity;
    let sharedDeadline = 0, sharedSeq = 0, sharedTag = "";
    /* وقت المضيف دلوقتي، من غير أي اعتماد على ساعة الجهاز */
    function clockNowHost() { return netMono() + (clockOffsetKnown ? clockOffset : 0); }
    function clockRtt() { return clockBestRtt === Infinity ? 0 : clockBestRtt; }
    /* عيّنة من تبادل ping/pong: بنحتفظ بأسرع عيّنة (أقل RTT) لأنها الأدق */
    function clockSample(localSend, hostRecv, hostSend, localRecv) {
      const rtt = (localRecv - localSend) - (hostSend - hostRecv);
      if (!(rtt >= 0) || rtt > clockBestRtt) return;
      clockBestRtt = rtt;
      clockOffset = ((hostRecv - localSend) + (hostSend - localRecv)) / 2;
      clockOffsetKnown = true;
    }
    /* إعلان لحظة نهاية دور: بتتبعت بوقت المضيف، والطرف اللي بيستقبلها بيحوّلها لعدّاده */
    function announceTurnDeadline(ms, tag, sender) {
      const d = Math.max(0, Math.round(Number(ms) || 0));
      sharedSeq++;
      sharedTag = tag || "";
      /* محليًا بنقفل على عدّادنا إحنا (نفس اللحظة، بس بوحدتنا)، والباقي بياخد وقت المضيف */
      sharedDeadline = netMono() + d;
      const msg = { t: "turn-deadline", tag: sharedTag, at: clockNowHost(), d: d, s: sharedSeq };
      /* sender للقنوات اللي مش على conn العام (زي مين اللاعب) */
      if (typeof sender === "function") { try { sender(msg) } catch (_) { } }
      else if (conn && conn.open) { try { conn.send(msg) } catch (_) { } }
      return sharedDeadline;
    }
    function applyTurnDeadline(msg) {
      const d = Number(msg.d), at = Number(msg.at);
      if (!isFinite(d) || !isFinite(at)) return;
      /* قبل ما الفرق يتقاس: بنعتمد على وقت الوصول ونص الـ RTT، وبعد أول عيّنة بنبقى بالظبط */
      /* المضيف هو المرجع: وقت الإعلان بتوقيته أصلاً. الضيف بيحوّله بعدّاده. */
      if (netHostSide) sharedDeadline = at + d;
      else if (clockOffsetKnown) sharedDeadline = at + d - clockOffset;
      else sharedDeadline = netMono() + Math.max(0, d - clockRtt() / 2);
      sharedSeq = Number(msg.s) || (sharedSeq + 1);
      sharedTag = typeof msg.tag === "string" ? msg.tag : "";
    }
    function netSharedDeadline(tag) {
      if (!sharedSeq || sharedTag !== tag) return null;
      return { deadline: sharedDeadline, seq: sharedSeq };
    }
    let phaseTimeout = null, advanceTimer = null, advanceAt = 0;
    let netHeartbeat = null, lastNetMessage = 0;
    let teamRetryTimer = null, pendingTeamResult = null, localTeamResult = null;
    let peer = null, conn = null, activeRoomType = "draft";
    let OPP = null;              // {avg,names,name}
    let OPPK = [], OPPS = [], OPPP = [];
    let rematchContext = null, rematchPending = null, rematchRemote = null, rematchLaunching = false;
    let choiceReadyLocal = false, choiceReadyRemote = false;
    let choiceMatchMinutes = 5;
    let choiceDeadline = 0, choiceDeadlineTimer = null;
    let activeMatchSkip = null, skipMatchProposalSent = false, skipMatchRemotePending = false;
    let gameLive = false;        // true while a draft or match is actually playing
    let draftMode = "hidden";

    function stopTeamResultRetry() {
      clearInterval(teamRetryTimer);
      teamRetryTimer = null;
      pendingTeamResult = null;
    }

    function sendTeamResult(connection) {
      if (!pendingTeamResult || conn !== connection || !connection.open) return;
      try { connection.send(pendingTeamResult) }
      catch (e) { handleOpponentDisconnect(connection) }
    }

    function publishTeamResult(connection, result) {
      if (localTeamResult) return;
      stopTeamResultRetry();
      localTeamResult = result;
      pendingTeamResult = result;
      teamRetryTimer = setInterval(() => sendTeamResult(connection), NET_RESEND_INTERVAL_MS);
      sendTeamResult(connection);
    }

    function resetOpponent() {
      stopTeamResultRetry();
      localTeamResult = null;
      OPP = null;
      OPPK = [];
      OPPS = [];
      OPPP = [];
      window.__showOpp = null;
      activeMatchSkip = null;
      skipMatchProposalSent = false;
      skipMatchRemotePending = false;
    }

    function stopNetMonitor() {
      clearInterval(netHeartbeat);
      netHeartbeat = null;
      lastNetMessage = 0;
    }
    function startNetMonitor(connection) {
      stopNetMonitor();
      lastNetMessage = Date.now();
      netHeartbeat = setInterval(() => {
        if (conn !== connection) {
          stopNetMonitor();
          return;
        }
        if (!connection.open || Date.now() - lastNetMessage > NET_SILENCE_TIMEOUT_MS) {
          handleOpponentDisconnect(connection);
          return;
        }
        try { connection.send({ t: "ping", c: netMono() }) }
        catch (e) { handleOpponentDisconnect(connection) }
      }, NET_HEARTBEAT_INTERVAL_MS);
    }
    /* لما اللاعب يرجع للتطبيق بعد ما الشاشة اتقفلت أو خرج منه: نبلّغ إننا موجودين
       قبل ما عدّاد الصمت يحسب الوقت اللي التطبيق كان واقف فيه */
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible" || !conn || !conn.open) return;
      lastNetMessage = Date.now();
      try { conn.send({ t: "ping" }) } catch (e) { }
    });
    function gameInProgress() {
      return gameLive && !!S;
    }
    function quitActiveGame() {
      if (conn && conn.open) {
        try { conn.send({ t: "resign" }) } catch (e) { }
      }
      gameLive = false;
      cancelGameTimers();
      if (typeof clearMatchSkipState === "function") clearMatchSkipState();
      S = null;
      killNet();
      resetOpponent();
    }
    function handleOpponentDisconnect(connection) {
      if (conn !== connection) return;
      /* فيه شاشة فشل ظاهرة بالفعل — مش محتاجين توست فوقيها بيقول نفس الكلام */
      if (document.getElementById("nwf-retry")) return;
      /* قبل ما الماتش يبدأ: شاشة واضحة فيها «جرّب تاني» بدل ما نرجع اللاعب من غير ما يفهم */
      if (!S && typeof netWaitingFail === "function" && netWaitingFail()) return;
      /* وسط الماتش: مهلة قصيرة ونقول للاعب إن الاتصال اتقطع، بدل ما اللعبة تتقفل فجأة */
      if (S && typeof netDropGrace === "function" && netDropGrace(connection)) return;
      const inGame = !!S;
      const coachRoom = activeRoomType === "coach";
      const returnScreen = screenModes;
      gameLive = false;
      cancelGameTimers();
      S = null;
      killNet();
      resetOpponent();
      if (coachRoom) {
        if (window.ggCoach && window.ggCoach.onNetClosed) window.ggCoach.onNetClosed();
        return;
      }
      toast(inGame ? "انقطع اتصال الخصم، انتهت المباراة" : "انقطع اتصال الخصم");
      returnScreen();
    }

    function stopTimer() { if (tmr) { clearInterval(tmr); tmr = null } tCb = null }
    function cancelGameTimers() {
      stopTimer();
      stopChoiceDeadline();
      clearTimeout(phaseTimeout);
      phaseTimeout = null;
      clearInterval(advanceTimer);
      advanceTimer = null;
    }
    function stopChoiceDeadline() {
      if (choiceDeadlineTimer) clearInterval(choiceDeadlineTimer);
      choiceDeadlineTimer = null;
      choiceDeadline = 0;
      document.querySelectorAll(".choice-match-clock").forEach(element => element.remove());
    }
    function startChoiceDeadline() {
      stopChoiceDeadline();
      choiceDeadline = Date.now() + choiceMatchMinutes * 60 * 1000;
      const clock = document.createElement("div");
      clock.className = "choice-match-clock";
      clock.setAttribute("aria-live", "polite");
      clock.textContent = `${choiceMatchMinutes}:00`;
      document.body.appendChild(clock);
      choiceDeadlineTimer = setInterval(() => {
        if (!S || S.draftMode !== "choice") return stopChoiceDeadline();
        const remaining = Math.max(0, choiceDeadline - Date.now());
        const clock = document.querySelector(".choice-match-clock");
        if (clock) {
          const minutes = Math.floor(remaining / 60000);
          const seconds = Math.floor((remaining % 60000) / 1000);
          clock.textContent = `${minutes}:${String(seconds).padStart(2, "0")}`;
          clock.classList.toggle("warn", remaining <= 30000);
        }
        if (remaining <= 0) choiceDraftTimedOut();
      }, 250);
    }
    function choiceDraftTimedOut() {
      stopChoiceDeadline();
      if (!S || S.draftMode !== "choice") return;
      if (conn && conn.open) {
        try { conn.send({ t: "choice-timeout" }); } catch (_) {}
      }
      quitActiveGame();
      toast(conn && conn.open ? "انتهى وقت تجهيز التشكيلة" : "انتهى وقت تجهيز التشكيلة");
      screenModes();
    }
    function bindQuitButton() {
      const button = $("quit");
      if (!button) return;
      button.onclick = () => {
        if (!confirm("متأكد إنك عايز تنسحب من المباراة؟")) return;
        const returnScreen = screenModes;
        quitActiveGame();
        returnScreen();
      };
    }
    function scheduleNextRound() {
      if (advanceTimer) return;
      advanceAt = Date.now() + 5000;
      const tick = () => {
        if (!S || S.phase !== "opp") {
          clearInterval(advanceTimer);
          advanceTimer = null;
          return;
        }
        const left = Math.max(0, Math.ceil((advanceAt - Date.now()) / 1000));
        const label = $("advance");
        if (label) label.textContent = left ? `الجولة التالية بعد ${left} ثواني` : "الجولة التالية...";
        if (left <= 0) {
          clearInterval(advanceTimer);
          advanceTimer = null;
          S.i++;
          round();
        }
      };
      tick();
      if (S && S.phase === "opp") advanceTimer = setInterval(tick, PHASE_ADVANCE_TICK_MS);
    }
    function startTimer(sec, cb, tag) {
      stopTimer();
      tTag = tag || "";
      /* بنبدأ من رقم الإعلان الحالي: الإعلان القديم بتاع الدور اللي فات مبيتحسبش */
      tSeq = sharedSeq;
      tEnd = netMono() + sec * 1000;
      tCb = cb;
      paintTimer();
      tmr = setInterval(paintTimer, TIMER_TICK_MS);
    }
    function paintTimer() {
      /* لو الخصم أعلن لحظة نهاية أحدث لدور من نفس النوع، بنقفل عليها */
      const shared = netSharedDeadline(tTag);
      if (shared && shared.seq > tSeq) { tSeq = shared.seq; tEnd = shared.deadline; }
      const left = Math.max(0, Math.ceil((tEnd - netMono()) / 1000));
      const t = $("tm"), b = $("bar");
      if (t) { t.textContent = left; t.classList.toggle("warn", left <= 10) }
      if (b) { b.style.width = (left / TM * 100) + "%"; b.classList.toggle("warn", left <= 10) }
      if (left <= 0 && tCb) { const cb = tCb; tCb = null; stopTimer(); cb() }
    }


