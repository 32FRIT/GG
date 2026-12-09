/* ================= HELPERS ================= */
    const app = document.getElementById("app");
    const $ = id => document.getElementById(id);
    const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[b[i], b[j]] = [b[j], b[i]] } return b };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    let toastT = null;
    function toast(msg) {
      document.querySelectorAll(".toast").forEach(t => t.remove());
      const d = document.createElement("div");
      d.className = "toast"; d.innerHTML = "<i>" + esc(msg) + "</i>";
      document.body.appendChild(d);
      /* التوست ميتغطّاش على عنوان الشاشة: لو فيه هيدر ظاهر بننزل تحته. */
      const hdr = app.querySelector(".hdr");
      const hdrBox = hdr && hdr.getBoundingClientRect();
      if (hdrBox && hdrBox.height > 0 && hdrBox.top < 120) d.style.top = Math.round(hdrBox.bottom + 8) + "px";
      clearTimeout(toastT);
      toastT = setTimeout(() => d.remove(), 1800);
    }
    function buzz(ms) { try { navigator.vibrate && navigator.vibrate(ms) } catch (e) { } }

    const GUEST_PROGRESS_KEY = "gg_guest_progress_v1";

    /* Pack cards are resolved before the base catalog so a pack version wins
       over a same-named base card after it is claimed.
       المدخل ممكن يكون id كارت (الشكل الجديد) أو اسم (حفظة قديمة). */
    function findPlayer(ref) {
      if (typeof ref !== "string" || !ref) return null;
      return packRoster[ref] || cardOf(ref) || null;
    }

    const tournamentFlags = {};
    Object.keys(EVENT_TOURNAMENTS).forEach(eventId => {
      const state = readTournamentState(eventId);
      if (state) savedTournamentStates[eventId] = state;
      tournamentFlags[eventId] = {
        won: readFlag(EVENT_TOURNAMENTS[eventId].cupWonKey),
        granted: readFlag(EVENT_TOURNAMENTS[eventId].rewardKey)
      };
    });
    /* مكافأة الفوز بالبطولة بقت هدية بتتستلم من صندوق الهدايا الأول، وبعدها تتفتح يدويًا من شاشة الحزم.
       هنا بنجهز الهدية للحفظات القديمة اللي سجلت فوز من غير ما تتصرف المكافأة. */
    Object.keys(EVENT_TOURNAMENTS).forEach(eventId => {
      const flags = tournamentFlags[eventId];
      if (flags.won && !flags.granted) {
        flags.granted = true;
        writeFlag(EVENT_TOURNAMENTS[eventId].rewardKey);
        if (!grantTournamentGift(eventId)) {
          freePackChances++;
          savePackChances();
        }
      }
    });

    function emptyGuestProgress() {
      return {
        version: 8,
        record: { played: 0, wins: 0, draws: 0, losses: 0, bestRating: 0 },
        lastTeam: null,
        coins: STARTING_COINS,
        club: null
      };
    }

    function validGuestRecord(record) {
      const counts = record && [record.played, record.wins, record.draws, record.losses];
      return !!(counts && counts.every(value => Number.isSafeInteger(value) && value >= 0) &&
        Number.isInteger(record.bestRating) && record.bestRating >= 0 && record.bestRating <= 99 &&
        record.wins + record.draws + record.losses === record.played);
    }

    /* مراجع آخر فريق محفوظ (الشكل الجديد cardIds، والقديم names) */
    function lastTeamRefs(lastTeam) {
      if (!lastTeam) return [];
      if (Array.isArray(lastTeam.cardIds)) return lastTeam.cardIds;
      return Array.isArray(lastTeam.names) ? lastTeam.names : [];
    }

    function validLastTeam(lastTeam) {
      if (lastTeam === null) return true;
      const refs = lastTeamRefs(lastTeam);
      return !!(lastTeam && refs.length === 11 &&
        refs.every(ref => !!findPlayer(ref)) &&
        new Set(refs.map(personOf)).size === refs.length &&
        FORMATIONS.some(formation => formation.id === lastTeam.formation) &&
        COACHES.some(coach => coach.n === lastTeam.coach) &&
        Number.isInteger(lastTeam.rating) && lastTeam.rating >= 1 && lastTeam.rating <= 99);
    }

    function validCostTable(table, keys) {
      if (!table || typeof table !== "object" || Array.isArray(table)) return false;
      const entries = Object.entries(table);
      return entries.length === keys.length &&
        keys.every(key => Object.prototype.hasOwnProperty.call(table, key)) &&
        entries.every(([key, value]) => keys.includes(key) && Number.isSafeInteger(value) && value >= 0);
    }

    function clubSetupCostBreakdown(club) {
      const sum = table => Object.values(table).reduce((total, cost) => total + cost, 0);
      const players = sum(club.assetCosts.players);
      const coaches = sum(club.assetCosts.coaches);
      const formations = sum(club.assetCosts.formations);
      return { players, coaches, formations, total: players + coaches + formations };
    }

    function validClub(club) {
      if (club === null) return true;
      if (!club || !FORMATIONS.some(formation => formation.id === club.formation) ||
        typeof club.confirmed !== "boolean" ||
        !Array.isArray(club.ownedFormations) ||
        club.ownedFormations.some(id => !FORMATIONS.some(formation => formation.id === id)) ||
        new Set(club.ownedFormations).size !== club.ownedFormations.length ||
        !club.ownedFormations.includes(club.formation) ||
        !Array.isArray(club.starters) || club.starters.length !== 11 ||
        !Array.isArray(club.bench) || club.bench.length !== BENCH_SLOT_POSITIONS.length ||
        !Array.isArray(club.coaches) ||
        club.coaches.some(name => !COACHES.some(coach => coach.n === name)) ||
        new Set(club.coaches).size !== club.coaches.length ||
        (club.coach !== null && (!club.coaches.includes(club.coach) ||
          !COACHES.some(coach => coach.n === club.coach)))) return false;

      const refs = [...club.starters, ...club.bench].filter(ref => ref !== null);
      const costs = club.assetCosts;
      /* القيد على اللاعب مش على الكارت: تملك كذا كارت لنفس اللاعب، بس واحد بس في التشكيلة */
      if (refs.some(ref => !findPlayer(ref)) ||
        new Set(refs.map(personOf)).size !== refs.length ||
        !costs ||
        !validCostTable(costs.players, refs) ||
        !validCostTable(costs.coaches, club.coaches) ||
        !validCostTable(costs.formations, club.ownedFormations)) return false;
      /* أي لاعب ينفع في أي خانة (بما فيها الحارس): اللعبة بتعلّم الخانة الغلط
         بعلامة حمرا وبتخصم من التقييم، بس ممنعتش الوضع. فمفيش فحص مركز هنا. */
      return true;
    }

    /* Saves written before the catalog encoding fix hold names like "PelÃ©".
       Repair them instead of silently dropping the card from the squad. */
    function coherenceName(raw) {
      if (typeof raw !== "string" || packRoster[raw] || PLAYER_BY_NAME.has(raw) || COACH_BY_NAME.has(raw)) return raw;
      const chars = [...raw];
      if (!chars.some(char => char.charCodeAt(0) > 0x7F) ||
        chars.some(char => char.charCodeAt(0) > 0xFF)) return raw;
      try {
        return new TextDecoder("utf-8", { fatal: true })
          .decode(Uint8Array.from(chars, char => char.charCodeAt(0)));
      } catch (error) {
        return raw;
      }
    }

    function normalizeSavedTeam(lastTeam) {
      if (!lastTeam) return null;
      const refs = lastTeamRefs(lastTeam);
      const candidate = {
        ...lastTeam,
        cardIds: refs.map(ref => cardIdOfRef(coherenceName(ref))),
        coach: coherenceName(lastTeam.coach)
      };
      delete candidate.names;
      return validLastTeam(candidate) ? candidate : null;
    }

    /* 3-5-2 بقت 3-1-4-2: التشكيلة المحفوظة القديمة بتتحول بدل ما اللاعب يخسر فريقه */
    const LEGACY_FORMATION_IDS = { "3-5-2": "3-1-4-2" };
    function migrateClubFormations(club) {
      const legacy = id => LEGACY_FORMATION_IDS[id] || id;
      if (!club || typeof club !== "object") return club;
      const savedFormations = club.assetCosts && club.assetCosts.formations;
      return {
        ...club,
        formation: legacy(club.formation),
        ownedFormations: Array.isArray(club.ownedFormations)
          ? [...new Set(club.ownedFormations.map(legacy))]
          : club.ownedFormations,
        assetCosts: club.assetCosts ? {
          ...club.assetCosts,
          formations: savedFormations && typeof savedFormations === "object"
            ? Object.fromEntries(Object.entries(savedFormations).map(([id, cost]) => [legacy(id), cost]))
            : savedFormations
        } : club.assetCosts
      };
    }

    /* كروت زيادة لنفس اللاعب: بتتشال للأضافي بدل ما تضيع.
       بتتجمّع هنا لأن شاشة أضافي (05b-club-store) بتتحمّل بعد الملف ده. */
    let clubOverflowRefs = [];
    let unknownClubRefs = [];
    function takeClubOverflow() { const out = clubOverflowRefs.slice(); clubOverflowRefs = []; return out; }
    function takeUnknownClubRefs() { const out = unknownClubRefs.slice(); unknownClubRefs = []; return out; }

    /* الكروت اللي اتحصل عليها فعلًا: شراء من تريد، هدية، أو حزمة. كروت الدرافت
       المجانية مش هنا. الفرق بيهم إن الكارت المدفوع مايصحّش يضيع لما يتشال من
       التشكيلة قبل التأكيد — بيرجع لأضافي. */
    const OWNED_CARDS_KEY = "gg_owned_cards_v1";
    function ggOwnedRead() {
      try {
        const value = JSON.parse(localStorage.getItem(OWNED_CARDS_KEY) || "[]");
        return Array.isArray(value) ? value.filter(ref => typeof ref === "string" && ref) : [];
      } catch (_) { return []; }
    }
    function ggOwnedId(ref) {
      if (typeof ref !== "string" || !ref) return "";
      return (typeof packRefOf === "function" ? packRefOf(ref) : "") || cardIdOfRef(ref) || "";
    }
    function ggMarkOwned(ref) {
      const id = ggOwnedId(ref);
      if (!id) return;
      const list = ggOwnedRead();
      if (list.indexOf(id) !== -1) return;
      list.push(id);
      try { localStorage.setItem(OWNED_CARDS_KEY, JSON.stringify(list.slice(-2000))); } catch (_) { }
    }
    function ggIsOwned(ref) {
      const id = ggOwnedId(ref);
      return !!id && ggOwnedRead().indexOf(id) !== -1;
    }

    /* مرجع محفوظ في التشكيلة → id كارت. أي حاجة مش معروفة بتتسجل بدل ما تختفي. */
    function savedClubRef(ref) {
      if (ref === null || ref === undefined) return null;
      if (typeof ref !== "string" || !ref) return null;
      /* packRefOf الأول: كارت الحزمة (زي قلوب الدفاع) مش في كتالوج اللعبة،
         فـcardIdOfRef لوحده كان بيرجّع "" والخانة كانت بتفضى مع كل تحميل. */
      const id = (typeof packRefOf === "function" ? packRefOf(coherenceName(ref)) : "") || cardIdOfRef(coherenceName(ref));
      if (id) return id;
      unknownClubRefs.push(ref);
      return null;
    }

    function sanitizeSavedClub(club) {
      if (club === null) return null;
      club = migrateClubFormations(club);
      if (!club || !FORMATIONS.some(formation => formation.id === club.formation) ||
        !Array.isArray(club.starters) || club.starters.length !== 11 ||
        !Array.isArray(club.bench) || club.bench.length !== BENCH_SLOT_POSITIONS.length) return null;

      club = {
        ...club,
        /* الاسم القديم بيتحول لـid كارت هنا، مرة واحدة، وكل اللي بعده بيشتغل بالـid */
        starters: club.starters.map(savedClubRef),
        bench: club.bench.map(savedClubRef),
        coaches: Array.isArray(club.coaches) ? club.coaches.map(coherenceName) : club.coaches,
        coach: coherenceName(club.coach)
      };

      /* لاعب واحد بس في التشكيلة: أول خانة تحتفظ بالكارت، وأي نسخة تانية لنفس
         اللاعب في الأساسي أو الاحتياطي تتشال للأضافي (مش بتترمي). */
      const seenPeople = new Set();
      const keepOnePerPerson = list => list.map(ref => {
        if (!ref) return null;
        const person = personOf(ref);
        if (!seenPeople.has(person)) { seenPeople.add(person); return ref; }
        clubOverflowRefs.push(ref);
        return null;
      });
      club.starters = keepOnePerPerson(club.starters);
      club.bench = keepOnePerPerson(club.bench);

      const positions = formationSlots(club.formation);
      const resolved = refs => Array.isArray(refs) && refs.every(ref =>
        ref === null || typeof ref === "string" && !!findPlayer(ref));
      let starters, bench;
      if (resolved(club.starters) && resolved(club.bench)) {
        /* التشكيلة سليمة زي ما هي: بنسيب ترتيب اللاعب زي ما حفظه، أي خانة كانت.
           (إعادة التوزيع بالمركز بتلغي اختياره وبتضيّع أي لاعب مالوش خانة) */
        starters = club.starters.slice();
        bench = club.bench.slice();
      } else {
        const candidates = [...new Set([...club.starters, ...club.bench]
          .filter(ref => typeof ref === "string" && !!findPlayer(ref)))];
        const takePlayer = requiredPosition => {
          let index = candidates.findIndex(ref =>
            !requiredPosition || playsGroup(findPlayer(ref), requiredPosition));
          if (index === -1) index = 0; /* مفيش حد مناسب للخانة: أي حد أحسن من إنه يضيع */
          return index < 0 ? null : candidates.splice(index, 1)[0];
        };
        starters = positions.map(takePlayer);
        bench = BENCH_SLOT_POSITIONS.map(position => position ? takePlayer(position) : null);
        BENCH_SLOT_POSITIONS.forEach((position, index) => {
          if (position === null && candidates.length) bench[index] = candidates.shift();
        });
      }
      const ownedFormations = Array.isArray(club.ownedFormations)
        ? [...new Set(club.ownedFormations.filter(id => FORMATIONS.some(formation => formation.id === id)))]
        : [];
      if (!ownedFormations.includes(club.formation)) ownedFormations.unshift(club.formation);
      const activeCoach = COACHES.some(coach => coach.n === club.coach) ? club.coach : null;
      const coaches = Array.isArray(club.coaches)
        ? [...new Set(club.coaches.filter(name => COACHES.some(coach => coach.n === name)))]
        : [];
      if (activeCoach && !coaches.includes(activeCoach)) coaches.unshift(activeCoach);
      const playerRefs = [...starters, ...bench].filter(ref => ref !== null);
      const savedCosts = club.assetCosts || {};
      /* جدول التكاليف القديم كان مفتاحه اسم اللاعب؛ بنحوّله لـid كارت قبل الحساب */
      const savedPlayerCosts = {};
      Object.entries(savedCosts.players && typeof savedCosts.players === "object" ? savedCosts.players : {})
        .forEach(([key, cost]) => {
          const id = cardIdOfRef(coherenceName(key)) || key;
          if (!Object.prototype.hasOwnProperty.call(savedPlayerCosts, id)) savedPlayerCosts[id] = cost;
        });
      const costsFor = (table, keys, fallback) => Object.fromEntries(keys.map(key => {
        const savedCost = table && table[key];
        const defaultCost = fallback(key);
        return [key, Number.isSafeInteger(savedCost) && savedCost >= 0
          ? savedCost
          : Number.isSafeInteger(defaultCost) && defaultCost >= 0 ? defaultCost : 0];
      }));
      const sanitized = {
        formation: club.formation,
        confirmed: typeof club.confirmed === "boolean" ? club.confirmed : true,
        ownedFormations,
        starters,
        bench,
        coaches,
        coach: activeCoach,
        assetCosts: {
          players: costsFor(savedPlayerCosts, playerRefs, ref => findPlayer(ref)?.price),
          coaches: costsFor(savedCosts.coaches, coaches, name => coachPrice(COACHES.find(coach => coach.n === name))),
          formations: costsFor(savedCosts.formations, ownedFormations,
            id => id === ownedFormations[0] ? 0 : FORMATION_PRICE)
        }
      };
      return validClub(sanitized) ? sanitized : null;
    }

    function loadGuestProgress() {
      try {
        const raw = localStorage.getItem(GUEST_PROGRESS_KEY);
        if (!raw) return emptyGuestProgress();
        const saved = JSON.parse(raw);
        if (!saved || !validGuestRecord(saved.record)) {
          console.warn("Saved guest progress is invalid; starting a new local record.");
          toast("بيانات التقدم المحفوظ غير صالحة، بدأنا سجلًا جديدًا");
          return emptyGuestProgress();
        }
        const lastTeam = normalizeSavedTeam(saved.lastTeam);
        const club = sanitizeSavedClub(saved.club);
        if (saved.version === 1 || saved.version === 2) {
          return {
            version: 8,
            record: saved.record,
            lastTeam,
            coins: STARTING_COINS,
            club
          };
        }
        if (![3, 4, 5, 6, 7, 8].includes(saved.version) || !Number.isSafeInteger(saved.coins) || saved.coins < 0) {
          console.warn("Saved guest progress is invalid; starting a new local record.");
          toast("بيانات التقدم المحفوظ غير صالحة، بدأنا سجلًا جديدًا");
          return emptyGuestProgress();
        }
        return {
          version: 8,
          record: saved.record,
          lastTeam,
          coins: saved.coins,
          club
        };
      } catch (error) {
        console.error("Could not load guest progress from this device.", error);
        toast("تعذر تحميل التقدم المحفوظ من هذا الجهاز");
        return emptyGuestProgress();
      }
    }

    let guestProgress = loadGuestProgress();
    let clubProgressCommitHook = null;

    /* ترحيل مرة واحدة: أي حفظة قديمة بتتكتب بالشكل الجديد (id كارت) فورًا،
       وبنسخة احتياطية من الخام قبلها. */
    (function persistMigratedProgress() {
      try {
        const raw = localStorage.getItem(GUEST_PROGRESS_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (!saved || saved.version === guestProgress.version) return;
        try {
          if (!localStorage.getItem("gg_backup_pre_cardid_v1")) {
            localStorage.setItem("gg_backup_pre_cardid_v1", raw);
          }
        } catch (_) { }
        /* تقرير المراجعة بيقارن مفاتيح الكروت: بعد التحويل للـid لازم نبدأ من جديد
           عشان أول تقرير مايبانش كأن كل الكروت القديمة ضاعت. */
        try { localStorage.removeItem("gg_audit_v1"); } catch (_) { }
        saveGuestProgress();
      } catch (_) { }
    })();

    /* أي مرجع كارت مش معروف في بيانات اللعبة بيتسجل في مفتاح مستقل بدل ما يختفي. */
    function noteUnknownCards(list) {
      if (!Array.isArray(list) || !list.length) return;
      try { console.warn("GG: كروت مش موجودة في بيانات اللعبة:", list); } catch (_) { }
      try {
        const key = "gg_cards_unknown_v1";
        let prev = [];
        try { prev = JSON.parse(localStorage.getItem(key) || "[]"); } catch (_) { prev = []; }
        localStorage.setItem(key, JSON.stringify([...new Set([...(Array.isArray(prev) ? prev : []), ...list])]));
      } catch (_) { }
    }

    (function reportUnknownCards() {
      try { noteUnknownCards(takeUnknownClubRefs()); } catch (_) { }
    })();

    function saveGuestProgress() {
      try {
        localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify(guestProgress));
        try { ggAuditAfterSave(); } catch (_) { /* التقرير لا يوقف اللعبة أبدًا */ }
        try { ggWalletAfterSave(); } catch (_) { /* رصيد السيرفر لا يوقف اللعبة أبدًا */ }
        return true;
      } catch (error) {
        console.error("Could not save guest progress to this device.", error);
        toast("تعذر حفظ التقدم على هذا الجهاز");
        return false;
      }
    }

    /* ---- رصيد الكوينز على السيرفر (المرحلة 1) ----
       السيرفر هو صاحب الرصيد. أي تغيير محلي بيتحول لطلب زيادة/خصم، والسيرفر بيرجّع الرصيد
       النهائي واللعبة بتاخده زي ما هو. من غير تسجيل دخول (ضيف) الرصيد بيفضل على الجهاز زي الأول. */

    function snapshotClubProgress() {
      const club = guestProgress.club;
      return {
        coins: guestProgress.coins,
        club: club ? {
          ...club,
          ownedFormations: club.ownedFormations.slice(),
          starters: club.starters.slice(),
          bench: club.bench.slice(),
          coaches: club.coaches.slice(),
          assetCosts: {
            players: { ...club.assetCosts.players },
            coaches: { ...club.assetCosts.coaches },
            formations: { ...club.assetCosts.formations }
          }
        } : null
      };
    }

    function restoreClubProgress(snapshot) {
      guestProgress.coins = snapshot.coins;
      guestProgress.club = snapshot.club;
    }

    function commitClubProgress(snapshot, options) {
      const rollbackHook = typeof clubProgressCommitHook === "function"
        ? clubProgressCommitHook(snapshot, options || {})
        : null;
      if (rollbackHook === false) {
        restoreClubProgress(snapshot);
        return false;
      }
      if (saveGuestProgress()) {
        /* الملكية بقت على السيرفر: أي تغيير في التشكيلة بيتبعت صورة جديدة للنادي */
        try { if (typeof tradeInvSync === "function") tradeInvSync(); } catch (_) { }
        return true;
      }
      restoreClubProgress(snapshot);
      if (typeof rollbackHook === "function") rollbackHook();
      return false;
    }

    function recordGuestMatch(match, goalsFor, goalsAgainst) {
      const win = goalsFor > goalsAgainst;
      const draw = goalsFor === goalsAgainst;
      const online = match.mode === "online";
      if (!online && match.mode !== "ai") return;

      const rewards = online ? MATCH_REWARDS : OFFLINE_MATCH_REWARDS;
      const reward = win ? rewards.win : draw ? rewards.draw : rewards.loss;
      const previousCoins = guestProgress.coins;
      const previousRecord = online ? { ...guestProgress.record } : null;
      const previousTeam = online ? guestProgress.lastTeam : null;
      ggCoinTag("earn", online ? "match_online" : "match_ai");
      guestProgress.coins = Math.min(Number.MAX_SAFE_INTEGER, previousCoins + reward);

      if (online) {
        guestProgress.record.played++;
        if (win) guestProgress.record.wins++;
        else if (draw) guestProgress.record.draws++;
        else guestProgress.record.losses++;
        guestProgress.record.bestRating = Math.max(guestProgress.record.bestRating, match.avg);
        guestProgress.lastTeam = {
          cardIds: (match.names || []).map(name => cardIdOfRef(name)).filter(Boolean),
          formation: match.formation,
          coach: match.coach.n,
          rating: match.avg
        };
      }

      if (!saveGuestProgress()) {
        guestProgress.coins = previousCoins;
        if (online) {
          guestProgress.record = previousRecord;
          guestProgress.lastTeam = previousTeam;
        }
        return;
      }
      toast(online
        ? `مكافأة المباراة: +${reward.toLocaleString("en-US")} 🪙`
        : `مكافأة الأوفلاين: +${reward.toLocaleString("en-US")} 🪙`);
    }
    /* ---- sound (only after a real user gesture) ---- */
    let AC = null, muted = true;
    try { muted = localStorage.getItem("gg_muted") !== "false" } catch (e) { }
    function beep(freq, dur, type, vol) {
      if (muted) return;
      try {
        if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
        if (AC.state === "suspended") AC.resume();
        const o = AC.createOscillator(), g = AC.createGain();
        o.type = type || "sine"; o.frequency.value = freq;
        g.gain.setValueAtTime(0, AC.currentTime);
        g.gain.linearRampToValueAtTime(vol || .06, AC.currentTime + .01);
        g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + (dur || .12));
        o.connect(g); g.connect(AC.destination);
        o.start(); o.stop(AC.currentTime + (dur || .12) + .02);
      } catch (e) { }
    }
    const sfxPick = () => { beep(520, .09, "triangle", .05); setTimeout(() => beep(780, .1, "triangle", .05), 70) };
    const sfxGood = () => { beep(660, .1, "sine", .06); setTimeout(() => beep(990, .14, "sine", .06), 90) };
    const sfxBad = () => beep(180, .18, "sawtooth", .05);
    const sfxGoal = () => { beep(440, .1, "square", .05); setTimeout(() => beep(660, .1, "square", .05), 100); setTimeout(() => beep(880, .18, "square", .05), 200) };
    const sfxWhistle = () => { beep(900, .08, "sine", .07); setTimeout(() => beep(1100, .12, "sine", .07), 90); setTimeout(() => beep(900, .18, "sine", .05), 200) };
    const sfxYellow = () => { beep(440, .06, "square", .04); setTimeout(() => beep(330, .1, "square", .04), 70) };
    const sfxRed = () => { beep(220, .1, "sawtooth", .06); setTimeout(() => beep(180, .18, "sawtooth", .06), 110) };


