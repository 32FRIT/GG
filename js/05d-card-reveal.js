/* ================= كشف الكارت (١٥ أو ٢٠ ثانية حسب الندرة) =================
   حركة واحدة مشتركة لكل الكروت؛ مدة التشغيل تتحدد من ندرة الكارت:
   Special وما فوقها ٢٠ ثانية، وما دون Special ١٥ ثانية.
   سرعة كل طبقات الحركة والصوت تتغير معًا بنفس النسبة، مع الحفاظ على ترتيب
   طلوع الباكيتة وفتحها وخروج الكارت والقلبة والكشف وظهور البيانات.
   الوش بيتولد من cardHTML نفسه والبيانات من داتا اللاعب الحقيقية. */

const GGR_TOTAL_MS = 10600;
/* زمن الحركة الأساسي قبل ضبطه إلى مدة الندرة المطلوبة. */
const GGR_CLOSE_MS = 11800;
const GGR_DURATION_HIGH_MS = 20000;
const GGR_DURATION_BASE_MS = 15000;
const GGR_SKIP_AFTER_MS = 6600;
const GGR_SOUND_KEY = "gg_reveal_sound";
const GGR_DEFAULT_PACK = "assets/pack-art/pack-green.webp";

/* صوت الكشف شغال افتراضيًا، وبيحترم كتم اللعبة العام لو اللاعب ظابطه بنفسه */
function ggrSoundOn() {
  try {
    if (localStorage.getItem(GGR_SOUND_KEY) === "off") return false;
    if (localStorage.getItem("gg_muted") === "true") return false;
    return true;
  } catch (e) { return true }
}
function ggrSetSound(on) {
  try { localStorage.setItem(GGR_SOUND_KEY, on ? "on" : "off") } catch (e) { }
}
function ggrText(v) {
  const s = v == null ? "" : String(v);
  return typeof esc === "function" ? esc(s) : s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- الندرة: هي اللي بتحدد الشرر والاهتزاز ونغمة الصوت ---------- */
function ggrTier(player) {
  const p = player || {};
  if (p.rarity === "icon" || p.isIcon) return "icon";
  if (p.rarity === "legendary" && !p.isIcon) return "legendary";
  if (p.rarity === "special" && !p.isIcon) return "special";
  if (p.rarity === "gold" || p.rarity === "silver" || p.rarity === "bronze") return p.rarity;
  return "normal";
}
const GGR_TIER = {
  icon: { fx: "storm", shake: 1.6, tone: "thunder" },
  gold: { fx: "gold", shake: .85, tone: "warm" },
  legendary: { fx: "storm", shake: 1.5, tone: "thunder" },
  special: { fx: "special", shake: .8, tone: "warm" },
  silver: { fx: "plain", shake: .5, tone: "soft" },
  bronze: { fx: "plain", shake: .45, tone: "soft" },
  normal: { fx: "plain", shake: .4, tone: "soft" }
};

/* ---------- الصوت ---------- */
let ggrAC = null, ggrNoiseBuf = null, ggrAudioScale = 1;

function ggrAudio() {
  try {
    if (!ggrAC) ggrAC = new (window.AudioContext || window.webkitAudioContext)();
    if (ggrAC.state === "suspended") ggrAC.resume();
    return ggrAC;
  } catch (e) { return null }
}
function ggRevealUnlock() { ggrAudio(); }
window.ggRevealUnlock = ggRevealUnlock;

function ggrNoiseBuffer(ctx) {
  if (ggrNoiseBuf && ggrNoiseBuf.sampleRate === ctx.sampleRate) return ggrNoiseBuf;
  const n = Math.floor(ctx.sampleRate * 3);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  ggrNoiseBuf = buf;
  return buf;
}

function ggrBeep(ctx, out, o) {
  const t = o.t, dur = (o.dur || .2) * ggrAudioScale;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = o.type || "sine";
  osc.frequency.setValueAtTime(Math.max(1, o.f0), t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t + ((o.sweep || (o.dur || .2)) * ggrAudioScale));
  g.gain.setValueAtTime(.0001, t);
  g.gain.linearRampToValueAtTime(o.vol, t + ((o.attack || .012) * ggrAudioScale));
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  osc.connect(g); g.connect(out);
  osc.start(t); osc.stop(t + dur + .05);
}

function ggrAir(ctx, out, o) {
  const t = o.t, dur = (o.dur || .4) * ggrAudioScale;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = ggrNoiseBuffer(ctx); src.loop = true;
  f.type = o.filter || "bandpass"; f.Q.value = o.q == null ? 1 : o.q;
  f.frequency.setValueAtTime(Math.max(20, o.f0), t);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + dur);
  g.gain.setValueAtTime(.0001, t);
  g.gain.linearRampToValueAtTime(o.vol, t + ((o.attack || Math.min(.12, (o.dur || .4) * .25)) * ggrAudioScale));
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(out);
  src.start(t); src.stop(t + dur + .05);
}

function ggrCrowd(ctx, out, t, dur, vol) {
  dur *= ggrAudioScale;
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = ggrNoiseBuffer(ctx); src.loop = true;
  bp.type = "bandpass"; bp.frequency.value = 820; bp.Q.value = .55;
  lp.type = "lowpass"; lp.frequency.value = 3600;
  g.gain.setValueAtTime(.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + .34 * ggrAudioScale);
  for (let i = 0; i < 14; i++) {
    g.gain.linearRampToValueAtTime(vol * (.6 + Math.random() * .4), t + .34 * ggrAudioScale + i * (dur / 14));
  }
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out);
  src.start(t); src.stop(t + dur + .1);
}

/* كل صوت مربوط بلحظة في الحركة: باكيتة → همس اللف → ضربة الكشف → نغمة الندرة */
/* ===== توقيت واحد للحركة والصوت =====
   كل الأرقام اللي بتحرّك الأنيميشن (تأخيرات الـCSS) مكتوبة هنا مرة واحدة، وبتتحقن في
   العنصر كمتغيرات CSS (--ggr-t-*) قبل ما الحركة تبدأ. الصوت بيتحسب من نفس الأرقام،
   فأي تعديل في التوقيت بيحرّك الحركة والصوت مع بعض، ومفيش رقم صوت مكتوب لوحده. */
const GGR_T = {
  rise: .05, crack: 1.66, core: 1.2,
  appear: 2.7, appearVis: 2.68,
  flip: 3.1, flipDur: 1.1,
  impact: 5.58, vfxOut: 5.8, hit: 6.3, float: 7.4,
  row: 7.62, meta: 7.85, stat: 7.95
};
function ggrSetTiming(el) {
  if (!el || !el.style) return;
  Object.keys(GGR_T).forEach(key => el.style.setProperty("--ggr-t-" + key, GGR_T[key] + "s"));
  /* نفس أرقام GGR_T بتتحقن كتأخيرات للحركة نفسها (بدل ما تكون مكتوبة في الـCSS)،
     فالحركة والصوت بيقروا من مصدر واحد ومستحيل يتفرّقوا. */
  let tag = document.getElementById("ggr-timing");
  if (!tag) { tag = document.createElement("style"); tag.id = "ggr-timing"; (document.head || document.documentElement).appendChild(tag); }
  tag.textContent = "#ggr-overlay.is-playing .ggr-pack3d{animation-delay:var(--ggr-t-rise)} #ggr-overlay.is-playing .ggr-half.top,#ggr-overlay.is-playing .ggr-half.bot{animation-delay:var(--ggr-t-crack)} #ggr-overlay.is-playing .ggr-core{animation-delay:var(--ggr-t-core)} #ggr-overlay.is-playing .ggr-card3d{animation-delay:var(--ggr-t-appear),var(--ggr-t-appear-vis)} #ggr-overlay.is-playing .ggr-flip{animation-delay:var(--ggr-t-flip)} #ggr-overlay.is-playing .ggr-impact i{animation-delay:calc(var(--ggr-t-impact) + var(--d))} #ggr-overlay.is-playing .ggr-vfx{animation-delay:.05s,var(--ggr-t-vfxout)} #ggr-overlay.is-playing .ggr-hit{animation-delay:var(--ggr-t-hit)} #ggr-overlay.is-playing .ggr-float{animation-delay:var(--ggr-t-float)} #ggr-overlay.is-playing .ggr-drow{animation-delay:var(--ggr-t-row)} #ggr-overlay.is-playing .ggr-meta{animation-delay:var(--ggr-t-meta)} #ggr-overlay.is-playing .ggr-stat{animation-delay:calc(var(--ggr-t-stat) + var(--s) * .12s)} /* الكارت جوه الكشف يتقاس بالطول فيفضل بنسبة الكارت 3/4.05؛ من غير كده بلاطة الاسم وصف الأرقام في كروت الدرع (أيقونة/ليجند/سبيشال) بيقعوا على بعض */ .ggr-front{display:flex;align-items:center;justify-content:center} .ggr-front .fc{width:auto;height:100%;aspect-ratio:3/4.05;max-width:100%}";
}

/* زغرودة الكروت العالية: نغمة بتطلع لفوق بهزّة سريعة فوق هتاف الجمهور */
function ggrUlulate(ctx, out, t, dur) {
  dur *= ggrAudioScale;
  const osc = ctx.createOscillator(), lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
  const gain = ctx.createGain(), band = ctx.createBiquadFilter();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(520, t);
  osc.frequency.linearRampToValueAtTime(900, t + dur);
  lfo.frequency.value = 7.5 / ggrAudioScale;
  lfoGain.gain.value = 55;
  lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
  band.type = "bandpass"; band.frequency.value = 1250; band.Q.value = 1.1;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(.17, t + .12 * ggrAudioScale);
  gain.gain.linearRampToValueAtTime(0, t + dur);
  osc.connect(band); band.connect(gain); gain.connect(out);
  osc.start(t); osc.stop(t + dur + .05);
  lfo.start(t); lfo.stop(t + dur + .05);
}

/* كل الأصوات بتتولّد هنا بـWebAudio (مفيش ملفات صوت) وبتتجدول على توقيتات GGR_T:
   هواء مع طلوع الباكيتة، تكة مع فتح الفلقتين، هواء القلبة مع بداية .ggr-flip،
   ارتطام مع لحظة الكشف، وهتاف جمهور قوته حسب ريتينج الكارت. */
function ggrRevealSound(tier, ctx, opts) {
  ctx = ctx || ggrAudio();
  if (!ctx) return null;
  const o = opts || {}, T = GGR_T, rating = Number(o.rating) || 0;
  const scale = Math.max(.1, Number(o.scale) || 1);
  ggrAudioScale = scale;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 22; comp.ratio.value = 6;
  comp.attack.value = .004; comp.release.value = .25;
  const master = ctx.createGain();
  master.gain.value = .85;
  comp.connect(master); master.connect(ctx.destination);
  const t0 = ctx.currentTime + .06;
  const at = s => t0 + s * scale;

  /* ١) الباكيتة بتطلع وتتوهج — بيبدأ مع .ggr-pack3d */
  ggrAir(ctx, comp, { t: at(T.rise), f0: 180, f1: 860, dur: .95, vol: .12, q: .9 });
  ggrBeep(ctx, comp, { t: at(T.rise + .85), f0: 90, f1: 50, dur: .45, vol: .22, sweep: .38 });
  ggrBeep(ctx, comp, { t: at(T.rise + .95), f0: 196, dur: .7, vol: .05, type: "triangle", attack: .25 });
  ggrBeep(ctx, comp, { t: at(T.rise + 1.2), f0: 294, dur: .55, vol: .045, type: "triangle", attack: .2 });
  ggrAir(ctx, comp, { t: at(T.rise + 1.3), f0: 900, f1: 2600, dur: .35, vol: .07, q: 1.2, attack: .2 });
  ggrAir(ctx, comp, { t: at(T.rise + 1.45), f0: 300, f1: 900, dur: 1.1, vol: .06, q: .8, attack: .5 });

  /* ٢) الفلقتين بتتفتح — نفس لحظة .ggr-half */
  ggrAir(ctx, comp, { t: at(T.crack), f0: 1400, f1: 3400, dur: .3, vol: .13, q: 1.1 });
  ggrBeep(ctx, comp, { t: at(T.crack + .01), f0: 70, f1: 42, dur: .55, vol: .3, sweep: .45 });
  [1320, 1760, 2340].forEach((f, i) => ggrBeep(ctx, comp, { t: at(T.crack + .01 + i * .055), f0: f, dur: .3, vol: .06, type: "triangle" }));

  /* ٣) الكارت بيطلع من الباكيتة — نفس لحظة .ggr-card3d */
  ggrAir(ctx, comp, { t: at(T.appear - .02), f0: 300, f1: 1200, dur: .9, vol: .09, q: .7, attack: .2 });
  ggrBeep(ctx, comp, { t: at(T.appear), f0: 120, f1: 70, dur: .35, vol: .2, sweep: .25 });

  /* ٤) هواء القلبة — بيبدأ مع .ggr-flip بالظبط */
  ggrAir(ctx, comp, { t: at(T.flip), f0: 700, f1: 3200, dur: T.flipDur * .8, vol: .1, q: .9 });
  ggrAir(ctx, comp, { t: at(T.flip + T.flipDur * .2), f0: 2600, f1: 6200, dur: .55, vol: .06, q: 2, attack: .3 });

  /* ٥) الوش استقر — نهاية القلبة */
  const settle = T.flip + T.flipDur;
  ggrBeep(ctx, comp, { t: at(settle), f0: 120, f1: 62, dur: .3, vol: .18, sweep: .22 });
  ggrAir(ctx, comp, { t: at(settle), f0: 900, f1: 400, dur: .25, vol: .07, filter: "lowpass" });
  ggrAir(ctx, comp, { t: at(settle + .2), f0: 4200, f1: 7200, dur: .55, vol: .045, q: 2 });

  /* ٦) لحظة الكشف — نفس لحظة .ggr-impact و .ggr-vfx-out */
  ggrBeep(ctx, comp, { t: at(T.impact), f0: 180, f1: 40, dur: .85, vol: .46, sweep: .62 });
  ggrAir(ctx, comp, { t: at(T.impact), f0: 2200, f1: 240, dur: .24, vol: .2, filter: "lowpass", q: .7, attack: .004 });
  ggrBeep(ctx, comp, { t: at(T.impact + .01), f0: 1400, dur: .07, vol: .055, type: "triangle" });
  /* الجمهور: أعلى وأطول كل ما الريتينج يعلى — ٩٠+ بياخد زغرودة كاملة */
  const cheer = rating >= 90 ? { dur: 4.2, vol: .5 } : rating >= 85 ? { dur: 3.4, vol: .34 } : { dur: 2.4, vol: .2 };
  ggrCrowd(ctx, comp, at(T.impact + .04), cheer.dur, cheer.vol);
  if (rating >= 90) ggrUlulate(ctx, comp, at(T.impact + .32), 1.15);

  /* نغمة الندرة */
  if (tier === "thunder") {
    /* قصف رعد: تكة حادة فوق + دمدمة تحت + ذيل طويل */
    ggrAir(ctx, comp, { t: at(T.impact - .01), f0: 6200, f1: 3200, dur: .07, vol: .3, q: 1.2, attack: .002 });
    ggrBeep(ctx, comp, { t: at(T.impact - .01), f0: 2400, f1: 900, dur: .05, vol: .12, type: "square", sweep: .04 });
    ggrBeep(ctx, comp, { t: at(T.impact), f0: 90, f1: 34, dur: 1.4, vol: .4, sweep: .9 });
    ggrAir(ctx, comp, { t: at(T.impact), f0: 900, f1: 180, dur: 1.1, vol: .28, filter: "lowpass", q: .5, attack: .01 });
    ggrAir(ctx, comp, { t: at(T.impact + .06), f0: 220, f1: 90, dur: 2.6, vol: .22, filter: "lowpass", q: .4, attack: .25 });
    [120, 380, 640].forEach((ms, i) => ggrAir(ctx, comp, { t: at(T.impact + ms / 1000), f0: 3200, f1: 1400, dur: .12, vol: .09 - i * .02, q: 1.4 }));
  } else if (tier === "warm") {
    ggrAir(ctx, comp, { t: at(T.impact + .18), f0: 720, f1: 180, dur: .95, vol: .1, filter: "lowpass", q: .6, attack: .08 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => ggrBeep(ctx, comp, { t: at(T.impact + .2 + i * .024), f0: f, dur: 1.7, vol: .07, type: "triangle", attack: .03 }));
    ggrBeep(ctx, comp, { t: at(T.impact + .2), f0: 261.63, dur: 1.3, vol: .11, type: "sine", attack: .04 });
  } else {
    [659.25, 987.77].forEach((f, i) => ggrBeep(ctx, comp, { t: at(T.impact + .2 + i * .11), f0: f, dur: 1, vol: .07, type: "triangle", attack: .02 }));
  }

  /* ٧) الكارت بيرجع لمكانه في الواجهة وهو بيستقر — نفس لحظة .ggr-hit */
  ggrBeep(ctx, comp, { t: at(T.hit), f0: 320, f1: 190, dur: .2, vol: .09, type: "triangle" });
  ggrApplause(ctx, comp, at(T.hit + .28), 2.0, .1);

  /* ٨) البيانات بتطلع واحدة واحدة + لمعة اللوجو الأخيرة */
  [T.row, T.meta, T.stat, T.stat + .14].forEach(ms => ggrBeep(ctx, comp, { t: at(ms), f0: 1500, dur: .05, vol: .032, type: "square" }));
  ggrAir(ctx, comp, { t: at(T.stat + .92), f0: 4200, f1: 7200, dur: .6, vol: .045, q: 2 });
  [T.stat + .99, T.stat + 1.07].forEach((ms, i) => ggrBeep(ctx, comp, { t: at(ms), f0: 1980 + i * 520, dur: .1, vol: .025, type: "triangle" }));
  ggrBeep(ctx, comp, { t: at(T.stat + 1.15), f0: 98, f1: 58, dur: .5, vol: .1, sweep: .4 });

  ggrAudioScale = 1;
  return {
    ctx: ctx,
    stop: () => {
      try {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0, now, .07);
      } catch (e) { }
    }
  };
}

/* تصفيق: نبضات نويز قصيرة عشوائية — بيبان إيدين بتصفق مش موجة واحدة */
function ggrApplause(ctx, out, t, dur, vol) {
  dur *= ggrAudioScale;
  const n = Math.floor(dur * 22);
  for (let i = 0; i < n; i++) {
    const when = t + (i / n) * dur + Math.random() * .03;
    ggrAir(ctx, out, {
      t: when, f0: 1600 + Math.random() * 2600, f1: 900 + Math.random() * 1200,
      dur: .035 + Math.random() * .03, vol: vol * (.35 + Math.random() * .65), q: 1.4, attack: .004
    });
  }
}

/* ---------- البيانات تحت الكارت (داتا اللاعب الحقيقية) ---------- */
function ggrSlug(v) {
  if (typeof shieldSlug === "function") return shieldSlug(v);
  return String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function ggrStatsHTML(player) {
  const stats = (typeof cardStatsOf === "function" && cardStatsOf(player)) || [0, 0, 0, 0];
  const labels = ["ATK", "MID", "DEF", "GK"];
  return stats.map((v, i) => {
    const num = Math.max(0, Math.min(99, Number(v) || 0));
    return `<span class="ggr-stat" style="--i:${i};--s:${i}"><i>${labels[i]}</i><b>${num}</b><u><s style="--v:${Math.max(3, num)}%"></s></u></span>`;
  }).join("");
}

function ggrShownRating(player, role) {
  if (role && typeof slotCardRating === "function") {
    const slot = slotCardRating(player, role);
    if (slot != null) return Number(slot) || 0;
  }
  return Number(player && player.r) || 0;
}

function ggrDataHTML(player, role) {
  const rec = (typeof customPlayerRecord === "function" && customPlayerRecord(player.n)) || {};
  const nat = player.nat || rec.nat || "";
  const club = player.club || rec.club || "";
  const league = player.league || rec.league || "";
  const arName = player.ar || rec.ar || "";
  const flag = (typeof SHIELD_FLAG !== "undefined" && SHIELD_FLAG[nat]) || "";
  const clubFile = (club && typeof clubLogoAvailable === "function" && clubLogoAvailable(club)) ? `assets/clubs/${ggrSlug(club)}.webp` : "";
  const lgSlug = league ? ((typeof LEAGUE_ALIAS !== "undefined" && LEAGUE_ALIAS[ggrSlug(league)]) || ggrSlug(league)) : "";
  const leagueFile = lgSlug ? `assets/leagues/${lgSlug}.webp` : "";
  /* «Custom» مش نادي حقيقي — بتطلع في الكروت اللي مالهاش نادي، فمش بنعرضها */
  const skip = v => !v || /^(custom|none|n\/a|—|-)$/i.test(String(v).trim());
  const meta = [club, league, nat].filter(v => !skip(v)).map(v => `<span>${ggrText(v)}</span>`).join("<em>·</em>");
  /* الرقم والمركز تحت الكارت لازم يطابقوا اللي مكتوب على الكارت نفسه:
     لو الكارت اتعرض في خانة (بره مركزه) بناخد تقييم الخانة زي ما الرندرر بيعمل. */
  const shownRating = ggrShownRating(player, role);
  const shownPos = role || player.role || player.p || "";
  return `<div class="ggr-data">
    <div class="ggr-drow" style="--i:0">
      <div class="ggr-rating"><b class="ggr-rate">0</b><i>${ggrText(shownPos)}</i></div>
      <div class="ggr-names"><b dir="ltr">${ggrText(player.n || "")}</b>${arName ? `<small>${ggrText(arName)}</small>` : ""}</div>
    </div>
    ${meta ? `<div class="ggr-meta" style="--i:1">${flag ? `<img src="assets/flags/${flag}.webp" alt="" onerror="this.remove()">` : ""}${leagueFile ? `<img src="${leagueFile}" alt="" onerror="this.remove()">` : ""}${clubFile ? `<img src="${clubFile}" alt="" onerror="this.remove()">` : ""}${meta}</div>` : ""}
    <div class="ggr-stats">${ggrStatsHTML(player)}</div>
  </div>`;
}

/* صاعقة متفرعة بتنزل من فوق الشاشة لحد الكارت (إحداثيات 0-100 والنسبة بتتمد) */
function ggrBoltMarkup() {
  const steps = 9, pts = [];
  let x = 50 + (Math.random() * 8 - 4);
  for (let i = 0; i <= steps; i++) {
    const y = -2 + (49 / steps) * i;
    if (i) x += (Math.random() * 9 - 4.5) * (1 - (i / steps) * .45);
    pts.push([x, y]);
  }
  const line = list => list.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  let branches = "";
  [2, 4, 6].forEach((idx, k) => {
    const start = pts[idx], dir = k % 2 ? 1 : -1, list = [start];
    let bx = start[0], by = start[1];
    for (let j = 0; j < 3; j++) { bx += dir * (3 + Math.random() * 5); by += 3 + Math.random() * 4; list.push([bx, by]) }
    branches += `<polyline class="br" points="${line(list)}"></polyline>`;
  });
  return `<polyline class="main" points="${line(pts)}"></polyline>${branches}`;
}

/* أقواس كهربا بتزحف على حواف الكارت */
function ggrArcsMarkup() {
  const zig = (x1, y1, x2, y2, n) => {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      out.push([x1 + (x2 - x1) * t + (i && i < n ? (Math.random() * 7 - 3.5) : 0),
      y1 + (y2 - y1) * t + (i && i < n ? (Math.random() * 7 - 3.5) : 0)]);
    }
    return out.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  };
  return `<polyline points="${zig(3, 12, 3, 88, 7)}"></polyline>
    <polyline points="${zig(97, 10, 97, 90, 7)}"></polyline>
    <polyline points="${zig(12, 96, 88, 96, 6)}"></polyline>
    <polyline points="${zig(8, 6, 92, 6, 6)}"></polyline>`;
}


/* الباكيتة البلورية: بلورة خضرا غامقة بحواف دهبي + لوجو GG + طاقة حوالين الحواف */
function ggrCrystalMarkup() {
  const dots = Array.from({ length: 7 }, (_, i) =>
    `<i style="--x:${12 + (i * 13) % 76}%;--d:${(i * .37).toFixed(2)}s;--s:${(2 + (i % 3)).toFixed(1)}px"></i>`).join("");
  const facets = `<svg class="ggr-gem-facets" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
    <g class="fill">
      <path d="M50 4 L96 26 L50 62 Z"></path>
      <path d="M4 26 L50 62 L4 116 Z"></path>
      <path d="M96 26 L96 116 L50 62 Z"></path>
      <path d="M50 136 L4 116 L50 92 Z"></path>
      <path d="M50 136 L96 116 L50 92 Z"></path>
    </g>
    <g class="ln">
      <path d="M50 4 L4 26 M50 4 L96 26 M50 4 L50 136"></path>
      <path d="M4 26 L50 62 L96 26 M4 116 L50 92 L96 116"></path>
      <path d="M4 26 L4 116 M96 26 L96 116 M4 116 L50 136 L96 116"></path>
    </g>
  </svg>`;
  return `<span class="ggr-gem-aura"></span>
    <span class="ggr-gem">
      <span class="ggr-gem-body">
        ${facets}
        <span class="ggr-gem-logo"><img src="assets/icon-512.png" alt="GG"></span>
        <span class="ggr-gem-sheen"></span>
      </span>
    </span>
    <span class="ggr-gem-smoke s1"></span>
    <span class="ggr-gem-smoke s2"></span>
    <span class="ggr-gem-smoke s3"></span>
    <span class="ggr-gem-sparks">${dots}</span>`;
}

/* ---------- الشكل ---------- */
function ggrMarkup(player, opts, tier) {
  const role = opts.role || null;
  const front = typeof cardHTML === "function" ? cardHTML(player, "pack-player-card ggr-front-card", "", role) : "";
  const packArt = opts.packArt || GGR_DEFAULT_PACK;
  const slotLabel = opts.slotLabel || player.role || player.p || "";
  const fx = GGR_TIER[tier] ? GGR_TIER[tier].fx : "plain";
  let fxHTML = "";
  if (fx === "gold" || fx === "special") fxHTML = `<div class="ggr-flames"><i></i><i></i><i></i></div>`;
  else if (fx === "storm") fxHTML = `<svg class="ggr-arcs" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ggrArcsMarkup()}</svg>`;
  const threads = Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36}deg;--d:${(i % 3) * .06}s"></i>`).join("");
  return `${opts.title ? `<div class="ggr-title">${ggrText(opts.title)}</div>` : ""}
  <div class="ggr-sky" aria-hidden="true"></div>
  <img class="ggr-bg" src="assets/pack-stadium/stadium-plain.webp" alt="" aria-hidden="true">
  <div class="ggr-vignette" aria-hidden="true"></div>
  <div class="ggr-flood l" aria-hidden="true"></div>
  <div class="ggr-flood r" aria-hidden="true"></div>
  <div class="ggr-lights" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="ggr-vfx" aria-hidden="true">
    <span class="ggr-vfx-gem">
      <span class="ggr-gem-aura"></span>
      <span class="ggr-gem-smoke s1"></span>
      <span class="ggr-gem-smoke s2"></span>
      <span class="ggr-gem-smoke s3"></span>
      <span class="ggr-gem-sparks">${Array.from({ length: 9 }, (_, i) => `<i style="--x:${8 + (i * 11) % 84}%;--d:${(i * .31).toFixed(2)}s;--s:${(2 + (i % 3)).toFixed(1)}px"></i>`).join("")}</span>
    </span>
  </div>
  <div class="ggr-stage">
    <div class="ggr-scene">
      <div class="ggr-camera">
        <div class="ggr-ground" aria-hidden="true"></div>
        <div class="ggr-glow" aria-hidden="true"></div>
        <div class="ggr-pack3d" aria-hidden="true">
          <span class="ggr-half top"><span class="ggr-crystal-wrap"><span class="ggr-crystal">${ggrCrystalMarkup()}</span></span></span>
          <span class="ggr-half bot"><span class="ggr-crystal-wrap"><span class="ggr-crystal">${ggrCrystalMarkup()}</span></span></span>
          <span class="ggr-core"></span>
        </div>
        <div class="ggr-card3d">
          <div class="ggr-tilt">
          <div class="ggr-float">
          <div class="ggr-hit">
          <div class="ggr-flip">
            <div class="ggr-body">
            <span class="ggr-side s-r" aria-hidden="true"></span>
            <span class="ggr-side s-l" aria-hidden="true"></span>
            <span class="ggr-side s-t" aria-hidden="true"></span>
            <span class="ggr-side s-b" aria-hidden="true"></span>
            <div class="ggr-face ggr-back">
              <div class="ggr-back-in">
                <div class="ggr-plate"><img src="assets/icon-512.png" alt="GG"></div>
                <div class="ggr-word" dir="ltr">GG</div>
                <div class="ggr-tag" dir="ltr">FOOTBALL</div>
              </div>
              <span class="ggr-sheen" aria-hidden="true"></span>
            </div>
            <div class="ggr-face ggr-front">${front}</div>
            <span class="ggr-spec" aria-hidden="true"></span>
            ${fx === "storm" ? `<span class="ggr-holo" aria-hidden="true"></span>` : ""}
            </div>
          </div>
          <div class="ggr-impact" aria-hidden="true"></div>
          </div>
          </div>
          </div>
        </div>
        <div class="ggr-threads" aria-hidden="true">${threads}</div>
        <div class="ggr-orbit" aria-hidden="true"></div>
        <div class="ggr-slot" aria-hidden="true"><span>${ggrText(slotLabel)}</span></div>
        <div class="ggr-fx ${fx}" aria-hidden="true">${fxHTML}</div>
      </div>
      <div class="ggr-rays" aria-hidden="true"><span></span></div>
      <div class="ggr-burst" aria-hidden="true"></div>
      <div class="ggr-shock" aria-hidden="true"></div>
    </div>
    ${ggrDataHTML(player, role)}
    <div class="ggr-mark" aria-hidden="true"><img src="assets/icon-512.png" alt=""><span></span></div>
  </div>
  ${fx === "storm" ? `<svg class="ggr-strike" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ggrBoltMarkup()}</svg><div class="ggr-ice" aria-hidden="true"></div>` : ""}
  <div class="ggr-confetti" aria-hidden="true"></div>
  <div class="ggr-sparks" aria-hidden="true"></div>
  <div class="ggr-flash" aria-hidden="true"></div>
  <button class="ggr-sound" type="button" aria-label="الصوت">🔊</button>
  <button class="ggr-done" type="button">تمام</button>
  <div class="ggr-hint">حرّك صباعك على الكارت تشوف اللمعة</div>`;
}

/* شرر الكشف: لونه حسب الندرة */
function ggrScatter(el, tier) {
  const fx = (GGR_TIER[tier] || GGR_TIER.normal).fx;
  const colors = fx === "electric" ? ["#bfe9ff", "#8fd0ff", "#ffffff"]
    : fx === "gold" ? ["#ffd875", "#ffb347", "#fff6e0"]
      : fx === "special" ? ["#d9b3ff", "#ffd875", "#ffffff"]
        : ["#ffffff", "#e6f3ff", "#cfe0ea"];
  const sparks = el.querySelector(".ggr-sparks");
  if (sparks) {
    let html = "";
    for (let i = 0; i < 26; i++) {
      const s = (2 + Math.random() * 3).toFixed(1);
      html += `<i style="--x:${(8 + Math.random() * 84).toFixed(1)}%;--y:${(34 + Math.random() * 30).toFixed(1)}%;--s:${s}px;--d:${(6.4 + Math.random() * 1.4).toFixed(2)}s;--t:${(1 + Math.random() * 1.2).toFixed(2)}s;--c:${colors[i % colors.length]}"></i>`;
    }
    sparks.innerHTML = html;
  }
  const orbit = el.querySelector(".ggr-orbit");
  if (orbit) {
    const oc = fx === "electric" ? ["#d6f2ff", "#8fd0ff", "#ffffff"]
      : fx === "gold" ? ["#ffe2a0", "#ffc65c", "#fff6e0"]
        : fx === "special" ? ["#e6ccff", "#ffd875", "#ffffff"]
          : ["#ffffff", "#e8f2ff", "#d5e3ec"];
    let html = "";
    for (let i = 0; i < 20; i++) {
      const a = Math.round(Math.random() * 360);
      
      html += `<i style="--a:${a}deg;--f:${(0.55 + Math.random() * 0.95).toFixed(2)};--s:${(2 + Math.random() * 2.4).toFixed(1)}px;--d:${(2 + Math.random() * 2.6).toFixed(2)}s;--c:${oc[i % oc.length]}"></i>`;
    }
    orbit.innerHTML = html;
  }
  const impact = el.querySelector(".ggr-impact");
  if (impact) {
    let html = "";
    for (let i = 0; i < 16; i++) {
      html += `<i style="--a:${Math.round(-160 + Math.random() * 320)}deg;--f:${(0.35 + Math.random() * 0.8).toFixed(2)};--s:${(1.8 + Math.random() * 2.6).toFixed(1)}px;--d:${(0.05 + Math.random() * 0.2).toFixed(2)}s"></i>`;
    }
    impact.innerHTML = html;
  }
  const conf = el.querySelector(".ggr-confetti");
  if (conf) {
    let html = "";
    for (let i = 0; i < 22; i++) {
      html += `<i style="--x:${(6 + Math.random() * 88).toFixed(1)}%;--dx:${((Math.random() - .5) * 110).toFixed(0)}px;--d:${(6.4 + Math.random() * .5).toFixed(2)}s;--t:${(1.6 + Math.random() * 1).toFixed(2)}s;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;--c:${colors[i % colors.length]}"></i>`;
    }
    conf.innerHTML = html;
  }
}

function ggrCountUp(el, target) {
  if (!el) return;
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / 600);
    el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 2))));
    if (p < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* كشف كارت واحد.
   opts: {title, packArt, role, slotLabel, freezeAt (ثواني — للاختبار)} */
function ggCardReveal(player, opts) {
  opts = opts || {};
  if (!player || typeof document === "undefined") return Promise.resolve();
  const old = document.getElementById("ggr-overlay");
  if (old) old.remove();

  const tier = ggrTier(player);
  const meta = GGR_TIER[tier] || GGR_TIER.normal;
  const highTier = tier === "special" || tier === "legendary" || tier === "icon";
  const durationMs = highTier ? GGR_DURATION_HIGH_MS : GGR_DURATION_BASE_MS;
  const playbackScale = durationMs / GGR_CLOSE_MS;
  const el = document.createElement("div");
  el.id = "ggr-overlay";
  el.className = `ggr tier-${tier} fx-${meta.fx}`;
  el.style.setProperty("--ggr-shake", meta.shake + "px");
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", `كشف كارت ${player.n || ""}`);
  el.innerHTML = ggrMarkup(player, opts, tier);
  document.body.appendChild(el);
  ggrSetTiming(el);
  /* الخلفية من غير أي كارت: ملعب + إضاءة + جزيئات، والباكيتة البلورية بتطلع وتتفتح.
     مفيش فيديو بكارت مكبّر ورا الكارت المكشوف. */
  el.classList.add("ggr-video-failed");
  ggrScatter(el, tier);

  const born = performance.now();
  const shownRating = Number(ggrShownRating(player, opts.role)) || 0;
  const rateEl = el.querySelector(".ggr-rate");
  const soundBtn = el.querySelector(".ggr-sound");
  let finished = false, autoT = 0, countT = 0, safety = 0, audio = null;

  const paintSound = () => {
    const on = ggrSoundOn();
    soundBtn.textContent = on ? "🔊" : "🔇";
    soundBtn.classList.toggle("is-off", !on);
  };
  paintSound();
  soundBtn.onclick = event => {
    event.stopPropagation();
    const on = !ggrSoundOn();
    ggrSetSound(on);
    paintSound();
    if (on) ggRevealUnlock();
  };

  return new Promise(resolve => {
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(autoT); clearTimeout(countT); clearTimeout(safety);
      if (audio) audio.stop();
      el.classList.add("ggr-out");
      setTimeout(() => el.remove(), 320);
      resolve();
    };

    const start = () => {
      if (!el.isConnected || finished) return;
      const begin = () => {
        if (!el.isConnected || finished || el.classList.contains("is-playing")) return;
        el.classList.add("is-playing");
        /* إبطاء كل طبقات CSS animations وتأخيراتها بنفس نسبة مدة الكشف. */
        requestAnimationFrame(() => {
          if (!el.isConnected || !el.getAnimations) return;
          const rate = 1 / playbackScale;
          el.getAnimations({ subtree: true }).forEach(animation => {
            try { animation.playbackRate = rate; } catch (_) { }
          });
        });
        if (ggrSoundOn()) audio = ggrRevealSound(meta.tone, null, { rating: shownRating, scale: playbackScale });
        countT = setTimeout(() => ggrCountUp(rateEl, ggrShownRating(player, opts.role)), 7500 * playbackScale);
        autoT = setTimeout(finish, durationMs);
      };
      const vid = el.querySelector(".ggr-vid");
      if (!vid) { begin(); return; }
      /* الأنيميشن كله بيتزامن مع أول لحظة الفيديو بيلعب فيها فعليًا،
         عشان فوتاج طارق يبقى هوا الساعة والكارت يطلع في نفس لحظته */
      try { vid.currentTime = 0; const pr = vid.play(); if (pr && pr.catch) pr.catch(() => { }); } catch (e) { }
      const t0 = performance.now();
      const wait = () => {
        if (!el.isConnected || finished) return;
        if ((vid.currentTime > 0.02 && vid.readyState >= 2) || performance.now() - t0 > 1200) { begin(); return; }
        requestAnimationFrame(wait);
      };
      wait();
    };

    /* لو الفوتاج مش موجود، البلورة المبنية بالكود تبقى البديل */
    const vidEl = el.querySelector(".ggr-vid");
    if (vidEl) vidEl.addEventListener("error", () => { el.classList.add("ggr-video-failed"); }, { once: true });

    /* صور الكارت واللاعب لازم تكون جاهزة قبل الحركة، بحد أقصى ٧٠٠ مللي */
    const imgs = Array.from(el.querySelectorAll("img"));
    const waits = imgs.map(img => img.complete ? Promise.resolve() : new Promise(done => {
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    }));
    Promise.race([Promise.all(waits), new Promise(done => setTimeout(done, 700))]).then(start);

    /* شبكة أمان: الكشف بيقفل لوحده مهما حصل عشان فتح الحزمة ما يعلّقش */
    safety = setTimeout(finish, durationMs + 2000);

    /* بعد ما الكارت يستقر: السحب بيميل الكارت، واللمعة والهولوغرام بيتحركوا مع الميل */
    const card = el.querySelector(".ggr-card3d");
    const doneBtn = el.querySelector(".ggr-done");
    let dragging = false, pid = null, sx = 0, sy = 0;
    const setTilt = (dx, dy) => {
      const max = 18;
      const tx = Math.max(-max, Math.min(max, -dy * .11));
      const ty = Math.max(-max, Math.min(max, dx * .11));
      const mag = Math.min(1, Math.hypot(tx, ty) / max);
      card.style.setProperty("--sc", (1 + mag * .055).toFixed(3));
      card.style.setProperty("--tx", tx.toFixed(2) + "deg");
      card.style.setProperty("--ty", ty.toFixed(2) + "deg");
      card.style.setProperty("--px", (50 + ty * 2.6).toFixed(1) + "%");
      card.style.setProperty("--py", (50 - tx * 2.6).toFixed(1) + "%");
    };
    const resetTilt = () => {
      card.style.setProperty("--tx", "0deg");
      card.style.setProperty("--ty", "0deg");
      card.style.setProperty("--px", "50%");
      card.style.setProperty("--py", "50%");
      card.style.setProperty("--sc", "1");
    };
    if (doneBtn) doneBtn.onclick = event => { event.stopPropagation(); finish(); };

    el.addEventListener("pointerdown", event => {
      if (event.target.closest(".ggr-sound") || event.target.closest(".ggr-done")) return;
      if (performance.now() - born < GGR_SKIP_AFTER_MS * playbackScale) return;
      if (event.target.closest(".ggr-card3d")) {
        dragging = true; pid = event.pointerId;
        sx = event.clientX; sy = event.clientY;
        el.classList.add("is-tilting");
        try { el.setPointerCapture(pid) } catch (e) { }
        event.preventDefault();
        return;
      }
      finish();
    });
    el.addEventListener("pointermove", event => {
      if (!dragging) return;
      setTilt(event.clientX - sx, event.clientY - sy);
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      el.classList.remove("is-tilting");
      resetTilt();
    };
    el.addEventListener("pointerup", endDrag);
    el.addEventListener("pointercancel", endDrag);
    el.addEventListener("pointerleave", endDrag);

    /* وضع الصور الثابتة: نوقف الحركة عند لحظة معيّنة (للاختبار بس) */
    if (opts.freezeAt != null) {
      start();
      requestAnimationFrame(() => {
        const ms = Math.max(0, Number(opts.freezeAt) * 1000);
        document.getAnimations().forEach(anim => {
          try { anim.currentTime = ms; anim.pause(); } catch (e) { }
        });
        if (rateEl) rateEl.textContent = String(ggrShownRating(player, opts.role));
        clearTimeout(countT); clearTimeout(autoT);
      });
    }
  });
}

window.ggCardReveal = ggCardReveal;
