/* ================= NETWORK (PeerJS) ================= */
    /* الثوابت NET_HEARTBEAT_INTERVAL_MS / NET_SILENCE_TIMEOUT_MS / NET_RESEND_INTERVAL_MS
       معرّفة في 03-state.js (بيستخدمها الاتنين). */
    const NET_FAIL_DELAY_MS = 600;            // مهلة قبل الرجوع للشاشة بعد فشل الاتصال
    let netSetupGeneration = 0;
    function killNet() {
      netSetupGeneration++;
      clearHandshakeTimer();
      netGraceCleanup();
      stopNetMonitor();
      stopTeamResultRetry();
      pickOutClear();
      readyOutClear();
      srvClear();
      oppWaitReset();
      localTeamResult = null;
      try { conn && conn.close() } catch (e) { }
      try { peer && peer.destroy() } catch (e) { }
      conn = null; peer = null;
      activeRoomType = "draft";
    }
    function netFail(msg, returnScreen = screenModes) {
      killNet();
      toast(msg || "مشكلة في الاتصال");
      setTimeout(returnScreen, NET_FAIL_DELAY_MS);
    }
    const NET_TURN_CREDENTIALS_URL = "https://gg-turn-credentials.gg-32frit.workers.dev/";
    /* سيرفر الإشارات بقى بتاعنا على Cloudflare (متوافق مع PeerJS):
       PeerJS بيبني من الخيارات دي عنوان الويب سوكت والـ id:
         wss://<host>:<port><path>peerjs?key=<key>&id=...
         https://<host>:<port><path><key>/id
       path لازم يفضل "/" لأن الـ path بيتحط قبل "peerjs" على طول، فلو حطينا
       "/peerjs" الطلبات تبقى /peerjspeerjs و /peerjspeerjs/id ومش هتوصل.
       key لازم يفضل "peerjs" لأنه جزء من المسار على السيرفر. */
    const NET_SIGNAL_OPTIONS = {
      host: "gg-signal.gg-32frit.workers.dev",
      port: 443,
      secure: true,
      path: "/",
      key: "peerjs"
    };
    /* على localhost بس نقدر نوجّه الإشارات على سيرفر تاني للاختبار
       (window.GG_SIGNAL قبل ما الـ script ده يشتغل). الإنتاج مش بيتأثر. */
    function signalPeerOptions() {
      const override = window.GG_SIGNAL;
      if (override && typeof override === "object") return Object.assign({}, NET_SIGNAL_OPTIONS, override);
      return NET_SIGNAL_OPTIONS;
    }
    const NET_JOIN_TIMEOUT_MS = 20000;        // أقصى وقت لفتح الاتصال بعد دخول الغرفة
    const NET_JOIN_RETRY_MS = 2000;           // مهلة بين محاولات الدخول لو الغرفة لسه بتتجهز
    const NET_JOIN_TRIES = 6;
    const NET_HOST_LOBBY_TIMEOUT_MS = 30000;   // أقصى وقت لانتظار لاعب في الأونلاين العام
    const NET_HANDSHAKE_TIMEOUT_MS = 18000;    // أقصى وقت بعد فتح الاتصال لحد ما الاتنين يدخلوا الماتش
    const NET_WAIT_TITLE = "مش قادرين نوصل بينكم";
    const NET_WAIT_SUB = "جرّب تاني. ولو المشكلة بتتكرر، خلّوا الاتنين على نفس شبكة الواي فاي، واتأكدوا إن النت شغال عندكم الاتنين.";
    let netHandshakeTimer = null;
    let netWaitRetry = null, netWaitBack = null;
    function clearHandshakeTimer() {
      if (netHandshakeTimer) { clearTimeout(netHandshakeTimer); netHandshakeTimer = null; }
      netWaitRetry = null; netWaitBack = null;
    }
    /* لو الاتصال فتح بس اللعبة مابدأتش، بنقول للاعب بوضوح بدل سبينر مالوش نهاية */
    function armHandshakeTimer(retry, returnScreen) {
      clearHandshakeTimer();
      netWaitRetry = retry; netWaitBack = returnScreen;
      netHandshakeTimer = setTimeout(() => {
        netHandshakeTimer = null;
        if (!document.querySelector(".spin")) return;   /* اللعب بدأ خلاص */
        netWaitFail(NET_WAIT_TITLE, NET_WAIT_SUB, retry, returnScreen);
      }, NET_HANDSHAKE_TIMEOUT_MS);
    }
    /* نفس الشاشة لو الاتصال قطع قبل ما الماتش يبدأ (شاشة الانتظار لسه ظاهرة) */
    function netWaitingFail() {
      if (!netWaitRetry) return false;
      if (!document.querySelector(".spin")) return false;
      const retry = netWaitRetry, back = netWaitBack;
      netWaitFail(NET_WAIT_TITLE, NET_WAIT_SUB, retry, back);
      return true;
    }
    /* شاشة فشل واضحة: سبب مفهوم + «جرّب تاني» + رجوع. من غير أي كلام تقني. */
    function netWaitFail(title, sub, retry, returnScreen) {
      killNet();
      document.querySelectorAll(".toast").forEach(t => t.remove());
      const backScreen = typeof returnScreen === "function" ? returnScreen : screenModes;
      const host = document.getElementById("app");
      if (!host) { toast(title); return; }
      host.innerHTML =
        '<div class="center" style="padding-top:40px">' +
        '<div style="font-size:34px;line-height:1;margin-bottom:12px">⚠️</div>' +
        '<h2 style="font-size:19px;font-weight:900">' + title + '</h2>' +
        '<p class="mu" style="font-size:13.5px;margin-top:10px;line-height:1.95;max-width:300px;margin-inline:auto">' + sub + '</p>' +
        '<div style="margin:24px auto 0;max-width:280px;display:flex;flex-direction:column;gap:10px">' +
        '<button class="btn w" type="button" id="nwf-retry">جرّب تاني</button>' +
        '<button class="btn g w" type="button" id="nwf-back">رجوع</button>' +
        '</div></div>';
      const r = document.getElementById("nwf-retry");
      const b = document.getElementById("nwf-back");
      if (r) r.onclick = () => { if (typeof retry === "function") retry(); else backScreen(); };
      if (b) b.onclick = () => { try { backScreen(); } catch (e) { } };
    }
    /* وسط الماتش: لو الاتصال قطع، منقفلش اللعبة على طول — ندي فرصة قصيرة ونقول للاعب إيه بيحصل */
    const NET_DROP_GRACE_MS = 20000;
    let netGraceTimer = null, netGraceConn = null, netGraceTick = null, netGraceEndAt = 0;
    let netRoomRetry = null;   /* إعادة فتح نفس الغرفة لو المباراة اتوقفت */
    function netGraceCleanup() {
      if (netGraceTimer) { clearTimeout(netGraceTimer); netGraceTimer = null; }
      if (netGraceTick) { clearInterval(netGraceTick); netGraceTick = null; }
      netGraceConn = null;
      const el = document.getElementById("netdrop");
      if (el) el.remove();
    }
    function netDropOverlay() {
      if (document.getElementById("netdrop")) return;
      const el = document.createElement("div");
      el.id = "netdrop";
      el.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(6,20,14,.94);display:flex;align-items:center;justify-content:center;padding:24px;text-align:center";
      el.innerHTML = '<div><div class="spin" style="margin:0 auto 14px"></div>' +
        '<h2 style="font-size:19px;font-weight:900;color:#fff">الاتصال اتقطع</h2>' +
        '<p style="font-size:13.5px;color:#9fb3a8;margin-top:10px;line-height:1.9">بنحاول نرجّع اللعبة… <span id="netdrop-secs">' +
        Math.ceil(NET_DROP_GRACE_MS / 1000) + '</span></p></div>';
      document.body.appendChild(el);
      const secs = el.querySelector("#netdrop-secs");
      netGraceTick = setInterval(() => {
        if (!secs) return;
        secs.textContent = Math.max(0, Math.ceil((netGraceEndAt - Date.now()) / 1000));
      }, 500);
    }
    function netDropGrace(connection) {
      if (netGraceConn === connection) return true;   /* مستنيين نفس الاتصال يرجع */
      if (!S) return false;
      netGraceConn = connection;
      netGraceEndAt = Date.now() + NET_DROP_GRACE_MS;
      netDropOverlay();
      if (netGraceTimer) clearTimeout(netGraceTimer);
      netGraceTimer = setTimeout(netDropGiveUp, NET_DROP_GRACE_MS);
      return true;
    }
    /* وصل كلام تاني على نفس الاتصال — اللعبة رجعت */
    function netGraceRecovered() {
      if (!netGraceConn) return;
      netGraceCleanup();
      toast("رجعت اللعبة تاني");
    }
    function netDropGiveUp() {
      netGraceCleanup();
      gameLive = false;
      cancelGameTimers();
      S = null;
      killNet();
      resetOpponent();
      netWaitFail("الاتصال اتقطع",
        "المباراة اتوقفت. جرّب تاني، وخلّوا الاتنين على نفس شبكة الواي فاي، واتأكدوا إن النت شغال عندكم الاتنين.",
        netRoomRetry, screenModes);
    }
    /* بيانات TURN مؤقتة من وركر Cloudflare، والضيف (من غير حساب) بياخدها كمان:
       الوركر بقى بيصدر بيانات من غير تسجيل دخول، بحد 5 طلبات لكل IP كل 10
       دقايق و 2000 طلب في اليوم. أي رفض (429 أو غيره) أو تعذر وصول بنكمل
       بعده على STUN بس، عشان الغرفة تفتح في كل الأحوال. */
    const NET_TURN_TIMEOUT_MS = 5000;
    async function peerOptions(label) {
      const stun = [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:global.stun.twilio.com:3478" }
      ];
      let turn = null;
      try {
        const session = window.ggCloud && typeof window.ggCloud.session === "function"
          ? window.ggCloud.session() : null;
        /* الضيف مابعتش Authorization خالص، والوركر بيقبل الطلب ده كضيف. */
        const headers = { "Content-Type": "application/json" };
        if (session && session.access_token) headers.Authorization = "Bearer " + session.access_token;
        /* لو الوركر اتأخر، منستناش أكتر من 5 ثواني: نكمل على STUN بدل ما
           إنشاء الغرفة يتعلّق قبل ما الـ Peer يتعمل. */
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), NET_TURN_TIMEOUT_MS) : null;
        try {
          const response = await fetch(NET_TURN_CREDENTIALS_URL, {
            method: "POST",
            headers: headers,
            body: "{}",
            cache: "no-store",
            signal: controller ? controller.signal : undefined
          });
          if (response.ok) {
            const data = await response.json();
            if (data && Array.isArray(data.iceServers) && data.iceServers.length) turn = data.iceServers;
          }
        } finally {
          if (timer) clearTimeout(timer);
        }
      } catch (_) { /* الوركر مش متاح أو رفض الطلب: بنكمل على STUN بس */ }
      /* config هنا بيستبدل إعداد PeerJS الافتراضي بالكامل (شامل TURN بتاعه
         و sdpSemantics)، عشان كده بنحدد الاتنين بأنفسنا. */
      const servers = stun.concat(turn || []);
      /* سطر واحد للتشخيص: الاتصال ده ماشي على TURN ولا STUN بس. */
      const turnCount = servers.filter(s => JSON.stringify(s.urls).indexOf("turn:") >= 0).length;
      console.log("[gg-net] ice " + (label || "peer") + ": stun=" + (servers.length - turnCount) + " turn=" + turnCount);
      /* host/port/path/secure/key بتروح مع نفس الكائن: كل اللي بيعمل Peer
         (الأونلاين، الدوري، «مين اللاعب») بياخد ناتج الدالة دي زي ما هو. */
      return Object.assign({ config: { iceServers: servers, sdpSemantics: "unified-plan" } }, signalPeerOptions());
    }
    function joinErrorText(e) {
      const type = e && e.type;
      if (type === "peer-unavailable") return "مفيش غرفة بالكود ده";
      if (type === "network" || type === "server-error" || type === "socket-error" || type === "socket-closed") return "مفيش اتصال بالسيرفر، اتأكد من النت وجرّب تاني";
      return "مش قادر أدخل الغرفة، جرّب تاني";
    }
    const ROOM_CODE_LENGTH = 6;
    /* No 0/O/1/I/L so a code read aloud or typed by hand stays unambiguous. */
    const ROOM_CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
    function newRoomCode() {
      const bytes = new Uint8Array(ROOM_CODE_LENGTH);
      if (window.crypto && typeof crypto.getRandomValues === "function") crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      return Array.from(bytes, byte => ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length]).join("");
    }
    function roomPeerId(code, gameType) {
      return `${gameType === "club" ? "ggc-" : gameType === "coach" ? "ggk-" : "ggf-"}${code}`;
    }
    function roomReturnScreen(gameType) {
      if (gameType === "coach" && window.ggCoach && window.ggCoach.home) return window.ggCoach.home;
      return screenModes;
    }
    function hostRoom(code, lobby, gameType = "draft", onReady) {
      netRoomRetry = () => hostRoom(code, lobby, gameType, onReady);
      resetOpponent();
      const returnScreen = roomReturnScreen(gameType);
      if ((gameType === "club" || gameType === "coach") && !getClubMatchSetup()) return;
      if (typeof Peer === "undefined") return netFail("مكتبة الاتصال لسه بتحمّل، جرّب تاني", returnScreen);
      killNet();
      activeRoomType = gameType;
      const setupGeneration = netSetupGeneration;
      peerOptions("host:" + gameType).then(options => {
        if (setupGeneration !== netSetupGeneration) return;
        try { peer = new Peer(roomPeerId(code, gameType), options) } catch (e) { return netFail(undefined, returnScreen) }
        peer.on("open", () => {
          if (typeof onReady === "function") { try { onReady() } catch (_) { } }
          if (lobby) screenWait("بندور على لاعب", "هنتوصل بأول لاعب متاح...", undefined, returnScreen);
          else screenWait("الغرفة جاهزة", "ابعت الكود لصاحبك", code, returnScreen);
          if (lobby) {
            setTimeout(() => {
              if (setupGeneration !== netSetupGeneration) return;
              if (conn) return;
              if (!document.querySelector(".spin")) return;
              netWaitFail("مفيش لاعب جاهز دلوقتي",
                "مقدرناش نلاقي حد يلعب معاك في الوقت ده. جرّب تاني بعد شوية، أو اعمل غرفة وابعت الكود لصاحبك.",
                () => hostRoom(code, true, gameType, onReady), returnScreen);
            }, NET_HOST_LOBBY_TIMEOUT_MS);
          }
        });
        peer.on("connection", c => {
          if (conn) { try { c.close() } catch (_) { } return; }
          conn = c; link(true, gameType);
          armHandshakeTimer(() => hostRoom(code, lobby, gameType, onReady), returnScreen);
        });
        peer.on("error", e => {
          if (lobby && e && e.type === "unavailable-id") joinRoom(code, gameType);
          else netFail("مش قادر أفتح الغرفة", returnScreen);
        });
      }).catch(() => netFail("مش قادر أفتح الغرفة", returnScreen));
    }
    function joinRoom(code, gameType = "draft") {
      netRoomRetry = () => joinRoom(code, gameType);
      resetOpponent();
      const returnScreen = roomReturnScreen(gameType);
      if ((gameType === "club" || gameType === "coach") && !getClubMatchSetup()) return;
      if (typeof Peer === "undefined") return netFail("مكتبة الاتصال لسه بتحمّل، جرّب تاني", returnScreen);
      killNet();
      activeRoomType = gameType;
      screenWait("بندخل الغرفة", "بنوصل بصاحبك...", undefined, returnScreen);
      const setupGeneration = netSetupGeneration;
      peerOptions("join:" + gameType).then(options => {
        if (setupGeneration !== netSetupGeneration) return;
        try { peer = new Peer(undefined, options) } catch (e) { return netFail(undefined, returnScreen) }
        const myPeer = peer;
        let tries = 0;
        const attempt = () => {
          if (peer !== myPeer) return;
          tries++;
          try { conn && conn.close() } catch (_) { }
          conn = myPeer.connect(roomPeerId(code, gameType), { reliable: true });
          const thisConn = conn;
          try {
            thisConn.on("open", () => {
              if (conn === thisConn) armHandshakeTimer(() => joinRoom(code, gameType), returnScreen);
            });
          } catch (_) { }
          link(false, gameType);
        };
        myPeer.on("open", () => {
          attempt();
          /* لو الاتصال ماتفتحش في الوقت ده، نقول للاعب بدل ما يفضل مستني */
          setTimeout(() => {
            if (peer !== myPeer || (conn && conn.open)) return;
            netWaitFail(NET_WAIT_TITLE, NET_WAIT_SUB, () => joinRoom(code, gameType), returnScreen);
          }, NET_JOIN_TIMEOUT_MS);
        });
        myPeer.on("error", e => {
          if (peer !== myPeer) return;
          /* الغرفة لسه بتتجهز عند صاحبك: نحاول تاني بدل ما نطرده */
          if (e && e.type === "peer-unavailable" && tries < NET_JOIN_TRIES && !(conn && conn.open)) {
            screenWait("بندخل الغرفة", "صاحبك بيجهز الغرفة...", undefined, returnScreen);
            setTimeout(attempt, NET_JOIN_RETRY_MS);
            return;
          }
          netFail(joinErrorText(e), returnScreen);
        });
      }).catch(() => netFail(undefined, returnScreen));
    }
    function validNetworkPlayer(player) {
      if (!player || typeof player !== "object" || typeof player.n !== "string" || !player.n) return false;
      if (!["G", "D", "M", "F"].includes(player.p) || typeof player.role !== "string" || !POSITION_GROUP[player.role]) return false;
      if (!Number.isInteger(player.r) || player.r < 1 || player.r > 99) return false;
      if (player.alt != null && (!Array.isArray(player.alt) || player.alt.some(role => !POSITION_GROUP[role]))) return false;
      /* مسار صورة بس: من غير تنصيص ولا أقواس ولا مسافات ولا خطة URL،
         وبيخلص بامتداد صورة معروف — كده مينفعش يخرج بره خاصية الـ src. */
      if (player.art != null && (typeof player.art !== "string" || player.art.length > 300 ||
        !/^(?:\.\/)?[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\.(?:webp|png|jpe?g)$/.test(player.art) ||
        /(^|\/)\.\.(\/|$)/.test(player.art))) return false;
      return true;
    }
    function validOpponentPick(d) {
      /* فحص شكل الرسالة بس. مفيش اشتراط إن d.i يساوي جولتنا الحالية: الرسالة
         اللي بتوصل بدري أو بعد ما الجولة اتحلت بتتخزن أو بتتجاهل، مش بترجع. */
      if (!d || !Number.isInteger(d.i) || d.i < 0 || d.i >= 11) return false;
      if (typeof d.n !== "string" || !Array.isArray(d.p)) return false;
      if (d.p.length !== 4 || new Set(d.p).size !== 4) return false;
      const roundRole = formationRoleSlots(opponentFormation)[d.i];
      if (!roundRole) return false;
      const fitsRound = name => {
        const player = PLAYER_BY_NAME.get(name);
        return !!player && (playsRole(player, roundRole) || playsGroup(player, POSITION_GROUP[roundRole]));
      };
      if (!d.p.every(fitsRound) || !d.p.includes(d.n)) return false;
      if (!(d.s === null || d.s === undefined ||
        typeof d.s === "string" && d.s !== d.n && d.p.includes(d.s))) return false;
      return !OPPK.slice(0, 11).some((name, index) => index !== d.i && name === d.n);
    }
    /* ---------- تسليم اختيار الدريفت: طابور + إقرار + إعادة إرسال ----------
       الاختيار مابيتسلمش مرة واحدة وبس: بنحتفظ بيه لحد ما الطرف التاني يبعت
       pick-ack. أول إرسال فوري، وبعد كده إعادة كل PICK_RETRY_MS من غير حد
       أقصى لحد ما الإقرار يوصل، ولو القناة مقفولة بنحتفظ بيه وبيتبعت أول ما
       تفتح. المنطق كله هنا في مكان واحد. */
    const PICK_RETRY_MS = 1200;
    let pickOut = null;                 /* { msg, timer } */

    function pickOutClear() {
      if (pickOut && pickOut.timer) clearTimeout(pickOut.timer);
      pickOut = null;
    }

    function pickOutArm() {
      if (!pickOut || pickOut.timer) return;
      pickOut.timer = setTimeout(() => { pickOut.timer = null; pickOutSend(); }, PICK_RETRY_MS);
    }

    /* بيبعت فورًا، وبيفضل يبعت كل PICK_RETRY_MS لحد ما ييجي pick-ack.
       مفيش حد أقصى للمحاولات: طالما الاختيار لسه مش متأكد، بيتعاد. */
    function pickOutSend() {
      if (!pickOut) return;
      const msg = pickOut.msg;
      if (conn && conn.open) {
        try { conn.send(msg) }
        catch (e) { /* القناة اتقفلت في اللحظة دي: بنحتفظ بالاختيار وبنعيد بعد شوية */ }
      }
      if (pickOut && pickOut.msg === msg) pickOutArm();
    }

    /* بيتنادى من keepPick بدل الإرسال المباشر */
    function sendPickReliable(msg) {
      pickOutClear();
      pickOut = { msg, timer: null };
      pickOutSend();
    }

    function pickAck(i) {
      if (pickOut && pickOut.msg && pickOut.msg.i === i) pickOutClear();
    }

    /* ---------- تسليم رسايل الاستعداد (دريفت الاختيار): طابور + إقرار + إعادة ----------
       choice-ready / choice-unready / choice-timeout كانت بتتبعت مرة واحدة بـtry/catch
       فاضي: لو رسالة "مستعد" ضاعت، الطرف التاني مابيعرفش أبدًا والاتنين يفضلوا واقفين
       "مستني خصمك". دلوقتي الرسالة بتتحفظ وتتعاد كل READY_RETRY_MS لحد ما ييجي
       ready-ack، وآخر حالة بس هي اللي بتتبعت (مستعد/مش مستعد بيلغي اللي قبله). */
    const READY_RETRY_MS = 1200;
    let readyOut = null;                /* { msg, timer } */

    function readyOutClear() {
      if (readyOut && readyOut.timer) clearTimeout(readyOut.timer);
      readyOut = null;
    }

    function readyOutArm() {
      if (!readyOut || readyOut.timer) return;
      readyOut.timer = setTimeout(() => { readyOut.timer = null; readyOutSend(); }, READY_RETRY_MS);
    }

    function readyOutSend() {
      if (!readyOut) return;
      const msg = readyOut.msg;
      if (conn && conn.open) {
        try { conn.send(msg) }
        catch (e) { /* القناة اتقفلت في اللحظة دي: بنحتفظ بالرسالة وبنعيد بعد شوية */ }
      }
      if (readyOut && readyOut.msg === msg) readyOutArm();
    }

    /* بيتنادى بدل conn.send المباشر لرسايل الاستعداد */
    function sendReadyReliable(msg) {
      readyOutClear();
      readyOut = { msg, timer: null };
      readyOutSend();
    }

    function readyAck(kind) {
      if (readyOut && readyOut.msg && readyOut.msg.t === kind) readyOutClear();
    }

    /* ---------- سجل الاختيارات على السيرفر (سلطة أخيرة، مش بديل للقناة) ----------
       كل اختيار بيتكتب في gg_match_picks عن طريق RPC، والجولة بتتقرأ منه لو
       القناة ضاعت. المضيف بيعمل الماتش مرة واحدة ويبعت رقمه مع معرفه للضيف،
       والضيف بينضم بيه وبيرد بمعرفه. لو مفيش سحابة أو اللاعب مش مسجل، كل
       الدوال دي بترجع null واللعبة بتكمل على القناة لوحدها زي ما كانت. */
    let srvMatch = null, srvMe = null, srvOpp = null, srvPending = null;

    function srvSession() {
      try {
        if (!window.ggCloud || typeof window.ggCloud.session !== "function") return null;
        return window.ggCloud.session() || null;
      } catch (e) { return null; }
    }

    function srvReady() {
      const s = srvSession();
      return !!(srvMatch && s && typeof window.ggCloud.rpc === "function");
    }

    function srvCall(name, body) {
      if (!srvReady()) return Promise.resolve(null);
      try { return Promise.resolve(window.ggCloud.rpc(name, body)).catch(() => null) }
      catch (e) { return Promise.resolve(null) }
    }

    function srvSetMatch(matchId, oppId) {
      const s = srvSession();
      srvMatch = matchId || null;
      srvMe = (s && s.user_id) || null;
      if (oppId) srvOpp = oppId;
      /* اختيار اتاخد قبل ما رقم الماتش يوصل: بنكتبه دلوقتي بدل ما يضيع */
      if (srvMatch && srvPending) {
        const pend = srvPending;
        srvPending = null;
        srvPutPick(pend.round, pend.card, null, false);
      }
    }

    function srvClear() {
      srvMatch = null; srvMe = null; srvOpp = null; srvPending = null;
    }

    function srvSendHello(matchId) {
      const s = srvSession();
      const uid = (s && s.user_id) || null;
      if (!uid) return;
      if (!conn || !conn.open) return;
      try { conn.send({ t: "srv", m: matchId || null, u: uid }) }
      catch (e) { /* القناة مقفولة: المطابقة الجاية (resync) هتغطي */ }
    }

    /* المضيف: بيعمل الماتش مرة واحدة بس، وبعدين يبعت رقمه للضيف */
    function srvStartHost() {
      if (srvMatch || srvPending) return;
      if (!srvSession() || typeof window.ggCloud.rpc !== "function") return;
      let p;
      try { p = window.ggCloud.rpc("gg_match_create", { p_mode: draftMode === "choice" ? "choice" : "draft" }) }
      catch (e) { return; }
      Promise.resolve(p).then(id => {
        if (typeof id !== "string" || !id) return;
        srvSetMatch(id, null);
        srvSendHello(id);
      }).catch(() => null);
    }

    /* الضيف: بينضم للماتش اللي جاله رقمها، وبيرد بمعرفه عشان المضيف يعرف يكتب له */
    function srvOnHello(d) {
      const s = srvSession();
      if (s && s.user_id) srvMe = s.user_id;
      if (d.m && !srvMatch) {
        const id = d.m;
        let p;
        try { p = window.ggCloud.rpc("gg_match_join", { p_match: id }) }
        catch (e) { p = null; }
        Promise.resolve(p).then(r => {
          if (!r || !r.ok) return;
          srvSetMatch(id, d.u || (r.host === srvMe ? r.guest : r.host));
          srvSendHello(null);
        }).catch(() => null);
        return;
      }
      if (d.u) srvOpp = d.u;
    }

    /* كتابة اختياري، أو اختيار عشوائي باسم الخصم لو اختياره ماجاش */
    function srvPutPick(round, card, forUser, random) {
      if (!card) return Promise.resolve(null);
      if (!srvMatch) {
        if (!forUser) srvPending = { round, card };
        return Promise.resolve(null);
      }
      return srvCall("gg_pick_put", {
        p_match: srvMatch, p_round: round, p_card: card,
        p_random: !!random, p_user: forUser || null
      });
    }

    /* قراءة الجولة من السجل: اختياري أنا واختيار الخصم */
    function srvPullRound(round) {
      return srvCall("gg_pick_round", { p_match: srvMatch, p_round: round }).then(r => {
        if (!r || !r.ok || !Array.isArray(r.picks)) return null;
        return {
          mine: r.picks.find(x => x.user_id === srvMe) || null,
          theirs: r.picks.find(x => x.user_id !== srvMe) || null
        };
      });
    }

    /* بعد كتابة اختيار عشوائي للخصم: بنقرأ اللي السيرفر حطه فعلًا (أول كتابة
       بتكسب) ونتبناه بدل تخميننا المحلي. محاولتين وخلاص. */
    function srvAdoptOppPick(round, fallback, tries) {
      if (!srvMatch) return Promise.resolve(fallback);
      const left = tries == null ? 2 : tries;
      return srvPullRound(round).then(r => {
        const card = r && r.theirs && r.theirs.card;
        if (card) return card;
        if (left <= 0) return fallback;
        return new Promise(res => setTimeout(res, 400)).then(() => srvAdoptOppPick(round, fallback, left - 1));
      });
    }

    /* مطابقة الجولة: كل طرف بيبعت رقم جولته والاختيارات اللي عنده، والتاني
       بيلزق اللي ناقص عنده. تكرارها مش بيضر لأننا بنملأ الفاضي بس. */
    function sendResync() {
      if (!conn || !conn.open || !S) return;
      try { conn.send({ t: "resync", i: S.i, opp: OPPK.slice() }) }
      catch (e) { /* لو الإرسال فشل، محاولة المطابقة الجاية هتغطي */ }
    }

    function mergeOppPicks(arr) {
      if (!Array.isArray(arr)) return false;
      let changed = false;
      for (let i = 0; i < 11; i++) {
        if (arr[i] && !OPPK[i]) { OPPK[i] = arr[i]; changed = true; }
      }
      return changed;
    }

    function link(isHost, gameType = "draft") {
      if (!conn) return;
      const connection = conn;
      const returnScreen = roomReturnScreen(gameType);
      netHostSide = !!isHost;
      /* بنقيس فرق العدّاد بدري، عشان أول دور يبقى على نفس اللحظة عند الاتنين */
      const pingNow = () => { try { connection.send({ t: "ping", c: netMono() }) } catch (_) { } };
      pingNow();
      try { connection.on("open", pingNow) } catch (_) { }
      connection.on("data", d => {
        if (conn !== connection || !d || typeof d !== "object" || !d.t) return;
        lastNetMessage = Date.now();
        /* وصل كلام حقيقي من الخصم — مفيش داعي لشاشة الفشل (الـ ping لوحده مش بداية لعب) */
        if (d.t !== "ping" && d.t !== "pong") clearHandshakeTimer();
        if (netGraceConn === connection) netGraceRecovered();
        if (d.t === "ping") {
          /* بنرد بوقت الاستقبال ووقت الإرسال: اللي برّه بيحسب بيهم فرق عدّاده عن المضيف */
          const received = netMono();
          try { connection.send({ t: "pong", c: d.c, hr: received, hs: netMono() }) }
          catch (e) { handleOpponentDisconnect(connection) }
          return;
        }
        if (d.t === "pong") {
          if (!netHostSide && typeof d.c === "number" && typeof d.hr === "number" && typeof d.hs === "number") {
            clockSample(d.c, d.hr, d.hs, netMono());
          }
          return;
        }
        if (d.t === "turn-deadline") { applyTurnDeadline(d); return; }
        if (typeof d.t === "string" && d.t.indexOf("coach-") === 0) {
          if (gameType === "coach" && window.ggCoach && window.ggCoach.onNet) window.ggCoach.onNet(d, isHost);
          return;
        }
        if (d.t === "skip-request" || d.t === "skip-accept" || d.t === "skip-decline") {
          handleMatchSkipMessage(d);
          return;
        }
        if (d.t === "team_ack") {
          stopTeamResultRetry();
          return;
        }
        if (d.t === "mode_error") {
          netFail("نوع المباراة مختلف بين اللاعبين", returnScreen);
          return;
        }
        if (d.t === "resign") {
          cancelGameTimers();
          S = null;
          killNet();
          resetOpponent();
          toast("الخصم انسحب من المباراة");
          returnScreen();
          return;
        }
        if (d.t === "rematch-choice") {
          const allowed = gameType === "club" ? ["same", "edit", "ready"] : ["same", "new"];
          if (!allowed.includes(d.action)) return;
          rematchRemote = d.action;
          checkRematchAgreement();
          if (rematchPending && rematchRemote !== rematchPending) toast("اختاروا نفس طريقة إعادة المباراة");
          return;
        }
        if (d.t === "hello" && isHost) {
          const remoteGameType = d.gameType === "club" ? "club" : d.gameType === "coach" ? "coach" : "draft";
          if (remoteGameType !== gameType) {
            try { connection.send({ t: "mode_error" }) }
            catch (e) { handleOpponentDisconnect(connection); return }
            return netFail("نوع المباراة مختلف بين اللاعبين", returnScreen);
          }
          if (gameType !== "coach" && draftMode !== (d.draftMode === "choice" ? "choice" : "hidden")) {
            try { connection.send({ t: "mode_error" }) }
            catch (e) { handleOpponentDisconnect(connection); return }
            return netFail("نوع الدريفت مختلف بين اللاعبين", returnScreen);
          }
          if (gameType !== "coach" && draftMode === "choice" && Number.isInteger(d.choiceMatchMinutes) && d.choiceMatchMinutes !== choiceMatchMinutes) {
            try { connection.send({ t: "mode_error" }) }
            catch (e) { handleOpponentDisconnect(connection); return }
            return netFail("وقت التشكيلة مختلف بين اللاعبين", returnScreen);
          }
          const formation = FORMATIONS.find(item => item.id === d.formation);
          if (!formation) return netFail("خطة الخصم غير صالحة", returnScreen);
          opponentFormation = formation.id;
          if (gameType === "coach") {
            try { connection.send({ t: "coach-link" }) }
            catch (e) { handleOpponentDisconnect(connection); return }
            if (window.ggCoach && window.ggCoach.onNet) window.ggCoach.onNet({ t: "coach-link" }, true);
            return;
          }
          if (gameType === "club") {
            try { connection.send({ t: "club-ready" }) }
            catch (e) { handleOpponentDisconnect(connection); return }
            return startClubMatch("online");
          }
          try { connection.send({ t: "cfg", tm: TM, formation: selectedFormation, gameType, draftMode, choiceMatchMinutes }) }
          catch (e) { handleOpponentDisconnect(connection); return }
          if (draftMode === "choice") startChoiceDraft();
          else startGame();
        }
        if (d.t === "club-ready" && !isHost && gameType === "club") {
          return startClubMatch("online");
        }
        if (d.t === "cfg" && !isHost) {
          if (gameType !== "draft" || (d.gameType && d.gameType !== "draft")) {
            return netFail("نوع المباراة مختلف بين اللاعبين", returnScreen);
          }
          const formation = FORMATIONS.find(item => item.id === d.formation);
          if (!formation) return netFail("خطة الخصم غير صالحة", returnScreen);
          TM = d.tm || TM;
          if (Number.isInteger(d.choiceMatchMinutes) && [3,5,10].includes(d.choiceMatchMinutes)) choiceMatchMinutes = d.choiceMatchMinutes;
          opponentFormation = formation.id;
          draftMode = d.draftMode === "choice" ? "choice" : "hidden";
          if (draftMode === "choice") startChoiceDraft();
          else startGame();
        }
        if (d.t === "choice-timeout") {
          try { connection.send({ t: "ready-ack", k: "choice-timeout" }) }
          catch (e) { /* الإقرار مش حرج */ }
          stopChoiceDeadline();
          toast("خصمك انتهى وقته — كسبت المباراة");
          gameLive = false;
          cancelGameTimers();
          killNet();
          resetOpponent();
          screenModes();
          return;
        }
        if (d.t === "ready-ack") {
          readyAck(d.k);
          return;
        }
        if (d.t === "choice-ready") {
          /* إقرار أول حاجة: الرسالة ممكن تكون وصلت قبل كده وضاع الإقرار بس */
          try { connection.send({ t: "ready-ack", k: "choice-ready" }) }
          catch (e) { /* الإقرار مش حرج: المرسل هيعيد ونرد تاني */ }
          if (!choiceReadyRemote) { choiceReadyRemote = true; toast("الخصم مستعد"); }
          if (choiceReadyLocal && S && S.draftMode === "choice" && S.phase !== "choice-result") finishChoiceDraft();
          return;
        }
        if (d.t === "choice-unready") {
          try { connection.send({ t: "ready-ack", k: "choice-unready" }) }
          catch (e) { /* نفس السبب: إعادة الإرسال بتغطي */ }
          if (choiceReadyRemote) { choiceReadyRemote = false; toast("الخصم عدّل التشكيلة ولم يعد مستعدًا"); }
          return;
        }
        if (d.t === "pick-ack") {
          pickAck(d.i);
          return;
        }
        if (d.t === "srv") {
          srvOnHello(d);
          return;
        }
        if (d.t === "resync") {
          mergeOppPicks(d.opp);
          try { connection.send({ t: "resync-state", i: S ? S.i : -1, opp: OPPK.slice() }) }
          catch (e) { /* الطرف التاني هيعيد الطلب */ }
          if (S && S.phase === "opp") paintOpp();
          return;
        }
        if (d.t === "resync-state") {
          mergeOppPicks(d.opp);
          if (S && S.phase === "opp") paintOpp();
          return;
        }
        if (d.t === "pick") {
          /* شكل الرسالة بس هو اللي بيتفلتر هنا؛ جولة متأخرة أو مكررة مش خطأ:
             بنخزنها في مكانها وبنرد إقرار، والتكرار بيتم تجاهله بهدوء. */
          if (!validOpponentPick(d)) return;
          if (!OPPK[d.i]) { OPPK[d.i] = d.n; OPPS[d.i] = d.s || null; OPPP[d.i] = d.p.slice(); }
          try { connection.send({ t: "pick-ack", i: d.i }) }
          catch (e) { /* الإقرار مش حرج: المرسل هيعيد الإرسال ونرد تاني */ }
          if (S && S.phase === "opp") paintOpp();
          return;
        }
        if (d.t === "team") {
          const coach = COACHES.find(item => item.n === d.coach);
          const formation = FORMATIONS.find(item => item.id === d.formation);
          const validNames = Array.isArray(d.names) && d.names.length === 11 && d.names.every(name => typeof name === "string") && new Set(d.names).size === 11;
          const payloadPlayers = gameType === "club" && Array.isArray(d.players) ? d.players : null;
          const validPayload = !payloadPlayers || (payloadPlayers.length === 11 &&
            payloadPlayers.every(validNetworkPlayer) &&
            new Set(payloadPlayers.map(player => player.n)).size === 11 &&
            payloadPlayers.every((player, index) => player.n === d.names[index]));
          const team = payloadPlayers
            ? validPayload ? payloadPlayers.map(player => ({ ...player, alt: Array.isArray(player.alt) ? player.alt.slice() : [] })) : []
            : validNames ? d.names.map(name => P.find(player => player.n === name)) : [];
          const slots = formation ? formationSlots(formation.id) : [];
          const calculatedBaseAvg = team.length === 11 && team.every(Boolean)
            ? (lineupBaseRating(team, formation.id) || Math.round(team.reduce((sum, player) => sum + player.r, 0) / 11))
            : null;
          const calculatedAvg = coach && calculatedBaseAvg !== null ? coachAdjustedPower(calculatedBaseAvg, coach) : null;
          const validSeed = Number.isSafeInteger(d.seed) && d.seed >= 0 && d.seed < 0x100000000;
          const benchPlayers = gameType === "club" && Array.isArray(d.benchPlayers) ? d.benchPlayers : null;
          const benchNames = benchPlayers ? benchPlayers.map(player => player ? player.n : null) : d.benchNames;
          const validBench = gameType !== "club" || (validNames &&
            (benchPlayers
              ? benchPlayers.length === BENCH_SLOT_POSITIONS.length &&
                benchPlayers.slice(0, 4).every(Boolean) &&
                benchPlayers.every((player, index) => player === null || validNetworkPlayer(player) &&
                  (!BENCH_SLOT_POSITIONS[index] || playsGroup(player, BENCH_SLOT_POSITIONS[index]))) &&
                new Set([...d.names, ...benchPlayers.filter(Boolean).map(player => player.n)]).size === 11 + benchPlayers.filter(Boolean).length
              : Array.isArray(benchNames) && benchNames.length === BENCH_SLOT_POSITIONS.length &&
                benchNames.slice(0, 4).every(Boolean) &&
                benchNames.every((name, index) => name === null || typeof name === "string" && !!P.find(player => player.n === name) &&
                  (!BENCH_SLOT_POSITIONS[index] || playsGroup(P.find(player => player.n === name), BENCH_SLOT_POSITIONS[index]))) &&
                new Set([...d.names, ...benchNames.filter(Boolean)]).size === 11 + benchNames.filter(Boolean).length));
          const validTeam = !!coach && !!formation && team.length === 11 && team.every(Boolean) &&
            team.every((player, index) => validNetworkPlayer(player) && playsGroup(player, slots[index])) && validNames && validPayload &&
            Number.isSafeInteger(d.avg) && d.avg === calculatedAvg && Number.isSafeInteger(d.baseAvg) &&
            d.baseAvg === calculatedBaseAvg && validSeed && validBench;
          if (!validTeam) {
            toast("بيانات فريق الخصم غير مكتملة، مش قادرين نعرض النتيجة");
            return;
          }
          /* هوية الخصم (اسم/اختصار/شعار) لو بعتها مع فريقه؛ لو مش موجودة نرجع لـ"الخصم".
             sanitizeTeamIdentity بتتحقق من كل حاجة جاية من الشبكة. */
          const incomingIdentity = typeof sanitizeTeamIdentity === "function" ? sanitizeTeamIdentity(d.identity) : null;
          OPP = {
            avg: d.avg,
            baseAvg: d.baseAvg,
            names: d.names,
            benchNames: Array.isArray(benchNames) ? benchNames.slice() : [],
            players: team,
            benchPlayers: Array.isArray(benchPlayers) ? benchPlayers.slice() : [],
            name: incomingIdentity ? incomingIdentity.name : "الخصم",
            identity: incomingIdentity,
            formation: formation.id,
            slots,
            coach,
            seed: d.seed
          };
          try { connection.send({ t: "team_ack" }) }
          catch (e) { handleOpponentDisconnect(connection); return }
          if (window.__showOpp) window.__showOpp();
        }
      });
      connection.on("close", () => handleOpponentDisconnect(connection));
      connection.on("error", () => {
        if (conn === connection) toast("مشكلة في الاتصال، بنحاول نتحقق من رجوع الخصم");
      });
      const go = () => {
        if (!isHost) {
          const formation = (gameType === "club" || gameType === "coach") && guestProgress.club
            ? guestProgress.club.formation
            : selectedFormation;
          try { connection.send({ t: "hello", formation, gameType, draftMode, choiceMatchMinutes }) }
          catch (e) { handleOpponentDisconnect(connection) }
        }
      };
      const onOpen = () => {
        if (conn !== connection) return;
        startNetMonitor(connection);
        go();
        /* اتصال جديد (أو رجع تاني): بنبعت الاختيار المعلّق ونطابق الجولة، فلو
           الطرفين مش على نفس الرقم بيتصلحوا على طول بدل ما يستنوا بعض */
        pickOutSend();
        sendResync();
        if (isHost) srvStartHost();
      };
      if (connection.open) onOpen(); else connection.on("open", onOpen);
    }


