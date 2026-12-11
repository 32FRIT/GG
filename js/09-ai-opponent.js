/* ================= AI OPPONENT ================= */
    function aiPlayerPool(role, used) {
      const exact = P.filter(player => playsRole(player, role) && !personUsed(used, player));
      const available = exact.length
        ? exact
        : P.filter(player => playsGroup(player, POSITION_GROUP[role]) && !personUsed(used, player));
      const strong = shuffle(available.filter(player => player.r >= 88));
      const medium = shuffle(available.filter(player => player.r >= 75 && player.r < 88));
      const weak = shuffle(available.filter(player => player.r < 75));
      const pool = [strong[0], medium[0], weak[0], weak[1]].filter(Boolean);
      shuffle(available).forEach(player => {
        if (pool.length < 4 && !pool.includes(player)) pool.push(player);
      });
      return shuffle(pool);
    }

    function aiTeam(formationId) {
      let sum = 0; const names = [], ids = [], sws = [], pools = [], used = new Set();
      const slots = formationSlots(formationId);
      const roles = formationRoleSlots(formationId);
      roles.forEach(role => {
        const c = aiPlayerPool(role, used);
        let i = 0;
        if (c[0] && c[0].r < 80 && c[1]) i = 1;
        const x = c[i] || c[0];
        sws.push(i && c[0] ? c[0].n : null);
        pools.push(c.map(z => z.n));
        personMark(used, x);
        names.push(x.n);
        ids.push(x.id);
        sum += x.r;
      });
      const baseAvg = Math.round(sum / 11);
      const coach = COACHES[Math.floor(Math.random() * COACHES.length)];
      return { avg: coachAdjustedPower(baseAvg, coach), baseAvg, names, ids, sws, pools, name: "الكمبيوتر", formation: formationId, slots, coach };
    }

    function aiClubTeam(difficulty) {
      const formation = FORMATIONS[Math.floor(Math.random() * FORMATIONS.length)];
      const slots = formationSlots(formation.id);
      const roles = formationRoleSlots(formation.id);
      const used = new Set();
      const picks = roles.map(role => {
        const exact = P.filter(player => playsRole(player, role) && !personUsed(used, player));
        const available = exact.length ? exact : P.filter(player => playsGroup(player, POSITION_GROUP[role]) && !personUsed(used, player));
        const inRange = available.filter(player => player.r >= difficulty.min && player.r <= difficulty.max);
        const candidates = inRange.length
          ? inRange
          : available.slice().sort((a, b) =>
            Math.abs(a.r - difficulty.target) - Math.abs(b.r - difficulty.target)).slice(0, 10);
        if (!candidates.length) throw new Error(`No computer players available for position ${role}.`);
        const player = candidates[Math.floor(Math.random() * candidates.length)];
        personMark(used, player);
        return player;
      });
      /* الكارت اللي اتاختار هو اللي بيلعب: بنشيل الـid مع الاسم عشان الاسم
         المتكرر مايبدّلش الكارت بعدين. */
      const names = picks.map(player => player.n);
      const ids = picks.map(player => player.id);
      const baseAvg = Math.round(picks.reduce((sum, player) => sum + player.r, 0) / picks.length);
      const coachCandidates = COACHES.slice()
        .sort((a, b) => Math.abs(a.r - difficulty.coachTarget) - Math.abs(b.r - difficulty.coachTarget))
        .slice(0, 12);
      const coach = coachCandidates[Math.floor(Math.random() * coachCandidates.length)];
      /* الخصم بيلبس نادي حقيقي: شعاره واسمه بيبانوا في شاشة المباراة زي فريقك بالظبط.
         بنستبعد نادي المستخدم نفسه عشان ما يلعبش ضد نفسه. */
      const rival = aiRivalClub();
      return {
        avg: coachAdjustedPower(baseAvg, coach),
        baseAvg,
        names,
        ids,
        name: rival ? rival.name : `الكمبيوتر · ${difficulty.name}`,
        club: rival ? rival.club : "",
        identity: rival,
        formation: formation.id,
        slots,
        coach
      };
    }

    /* نادي عشوائي للخصم من نفس قائمة الأندية اللي المستخدم بيختار منها شعاره */
    function aiRivalClub() {
      try {
        if (typeof TI_CLUBS === "undefined" || !TI_CLUBS.length) return null;
        let mine = "";
        try {
          const own = typeof loadTeamIdentity === "function" ? loadTeamIdentity() : null;
          mine = (own && own.club) || (own && typeof tiClubFromName === "function" ? tiClubFromName(own.name) : "") || "";
        } catch (e) { }
        const pool = TI_CLUBS.filter(club => club !== mine);
        const club = pool[Math.floor(Math.random() * pool.length)];
        if (!club) return null;
        return { v: 2, name: club, abbr: tiClubAbbr(club), club };
      } catch (e) { return null; }
    }

