// Happy Hangouts · Reel 1 — "One street, one Sunday". Isometric People Scene, 1080×1920, 30 fps.
// One continuous street along +x: café (x 0) → trailhead (14) → stage (21) → badminton court (30) → three paid helpers (42–52)
// → "same vibe" spot (59) → the Happy Hangouts hub (66–74) → ID gate (77) → public plaza (80–92). The camera keeps the iso angle and travels.
import {
  C, W, H, iso, tri, C30, mix, hex, css, TAU, clamp, lerp, seg, ss, eo, eio, hash, TOPS, LEGS,
  fillPoly, onPlane, rect, quad, phraseLayout, floorType, phraseBox, phraseWorld, drawPerson, drawSeated, subtitles, subtitleBox, font,
} from './kit.js';

export const DUR = 68;

// ---------- narration (scratch voice, the founder re-records over the same timing) ----------
const VO = [
  [0.00, 3.81, 'Main ek app bana raha hoon… jahan aap kisi ko pay karke uske saath hangout kar sakte ho.'],
  [4.36, 6.55, 'Haan… mujhe pata hai ye kaisa sound karta hai.'],
  [6.55, 10.12, "Jab maine friends ko bataya… 'Bhai, dating app hai kya?'"],
  [10.62, 12.12, "Doosra… 'Kuch gadbad toh nahi?'"],
  [12.65, 15.79, 'Toh aaj seedhi baat. Socho, aapko trek pe jaana hai.'],
  [16.24, 16.83, 'Ya concert.'],
  [17.21, 18.29, 'Ya bas Sunday ko badminton.'],
  [18.95, 20.63, 'Group mein message kiya… ek busy.'],
  [21.01, 23.40, "Ek ka family function. Ek bola 'next week pakka.'"],
  [23.97, 25.21, 'Aur plan… cancel.'],
  [26.31, 27.32, 'Hum coach ko pay karte hain.'],
  [27.81, 29.74, 'Guide ko pay karte hain. Photographer ko pay karte hain.'],
  [30.32, 33.61, 'Toh us insaan ko kyun nahi… jisko wahi cheez pasand hai, jo aapko?'],
  [34.40, 38.52, 'Happy Hangouts pe, aap apne interest ke hisaab se Hangout Partner choose karte ho.'],
  [39.11, 43.06, 'Trekker. Guitarist. Gym buddy. Ya bas coffee pe achhi baat karne wala.'],
  [43.76, 45.78, 'Aur rules bilkul clear hain.'],
  [46.20, 48.10, 'Har partner, Government ID se verified.'],
  [48.68, 50.50, 'Milna, sirf public places pe.'],
  [51.35, 54.22, 'Venue pe dono ek code swap karte ho… tabhi hangout start hota hai.'],
  [54.65, 58.62, 'Aur app mein SOS button hai… ek tap, aur help aapke paas.'],
  [59.45, 61.72, 'Ab honest answer chahiye… would you try it?'],
  [62.24, 63.35, 'Ya abhi bhi thoda weird lag raha hai?'],
  [64.13, 66.52, 'Comment mein likho. Main har ek comment ka… khud reply karunga.'],
];
const CUES = VO.map(([a, b, text], i) => ({ t0: Math.max(0, a - .05), t1: Math.min(i < VO.length - 1 ? VO[i + 1][0] - .05 : DUR, b + .6), text }));

// ---------- shots ----------
export const S = [[0, 4.3], [4.3, 6.6], [6.6, 12.85], [12.85, 18.8], [18.8, 23.95], [23.95, 26.3], [26.3, 30.9], [30.9, 34.3],
  [34.3, 38.9], [38.9, 43.6], [43.6, 51.1], [51.1, 54.5], [54.5, 59.2], [59.2, 64.0], [64.0, DUR]];
const sh = i => S[i - 1];
const T = {
  TREK: 15.0, CONCERT: 16.25, BAD: 17.25, BUSY: 20.15, FAMILY: 21.1, NEXT: 21.85, CANCEL: 24.2,
  COACH: 26.35, GUIDE: 27.85, PHOTO: 28.8, VIBE: 31.6, LID0: 34.55, LID1: 36.3,
  TREKKER: 39.15, GUITAR: 39.95, GYM: 40.75, COFFEE: 41.75, OUT0: 44.0, GATE: 46.3, PUBLIC: 48.75, ARRIVE: 50.4,
  CODE: 51.6, START: 53.3, SOS: 54.8, HELP: 56.8, TRY: 61.15, COMMENT: 64.2,
};

// ---------- people ----------
const P = (top, legs, h = 1.74, o = {}) => ({ top, legs, h, ...o });
const HERO = P(TOPS[0], LEGS[0], 1.8);
const F1 = P(TOPS[1], LEGS[1], 1.72), F2 = P(TOPS[2], LEGS[2], 1.66, { hairLong: true }), F3 = P(TOPS[3], LEGS[3], 1.76);
const PARTNER = P(C.greenMid, LEGS[2], 1.72);
const COACH = P('#7F98AE', LEGS[0], 1.78), GUIDE = P('#D3C29E', LEGS[1], 1.7, { hairLong: true }), PHOTOG = P('#8C8199', LEGS[3], 1.74);
const VA = P('#8C8199', LEGS[1], 1.68, { hairLong: true }), VB = P('#7F98AE', LEGS[0], 1.76);
const TILE_P = [P('#B9824F', LEGS[3], 1.74), P('#8C8199', LEGS[0], 1.7, { hairLong: true }), P('#7F98AE', LEGS[1], 1.8), PARTNER];

function stand(p, x, y, pose = {}, a = 1, prop = null, z = 0) {
  if (a <= 0) return;
  iso.bill(x, y, z, g => { g.globalAlpha *= a; drawPerson(g, p, pose); if (prop) prop(g, p.h); }, { r: 2.2, bias: .02 });
}
function walkTo(p, A, B, t, t0, t1, prop) { // walk from A to B between t0 and t1 at a steady pace (ease only at the ends)
  const u = seg(t, t0, t1), e = u < .08 ? ss(u / .08) * .08 : u > .92 ? 1 - ss((1 - u) / .08) * .08 : u;
  const x = lerp(A[0], B[0], e), y = lerp(A[1], B[1], e), d = Math.hypot(B[0] - A[0], B[1] - A[1]) * e;
  stand(p, x, y, { walking: u > 0 && u < 1, phase: d / .72 * Math.PI }, 1, prop);
  return [x, y];
}
// props, drawn in the person's billboard (metres, x right, y down, feet at 0)
const racket = (g, h) => { g.save(); g.translate(.2 * h, -.42 * h); g.rotate(.35); g.fillStyle = C.ink; g.fillRect(-.012, 0, .024, .3); g.beginPath(); g.ellipse(0, -.13, .1, .14, 0, 0, TAU); g.lineWidth = .025; g.strokeStyle = C.ink; g.stroke(); g.fillStyle = 'rgba(250,244,232,.8)'; g.fill(); g.restore(); };
const flag = (g, h) => { g.fillStyle = C.ink; g.fillRect(.2 * h, -1.25 * h, .018, .85 * h); g.beginPath(); g.moveTo(.2 * h + .018, -1.25 * h); g.lineTo(.2 * h + .4, -1.16 * h); g.lineTo(.2 * h + .018, -1.07 * h); g.closePath(); g.fillStyle = C.ginger; g.fill(); };
const pack = (g, h) => { g.fillStyle = hex(mix('#6E9886', '#2A2E29', .25)); g.beginPath(); g.roundRect(-.1 * h, -.8 * h, .2 * h, .26 * h, .03); g.fill(); };
const guitar = (g, h) => { g.save(); g.translate(-.02 * h, -.58 * h); g.rotate(-.6); g.fillStyle = '#9C6B45'; g.beginPath(); g.ellipse(0, .1, .13, .16, 0, 0, TAU); g.fill(); g.fillStyle = C.ink; g.fillRect(-.018, -.42, .036, .42); g.restore(); };
const dumbbell = (g, h) => { g.save(); g.translate(.17 * h, -.5 * h); g.fillStyle = C.dark; g.fillRect(-.09, -.012, .18, .024); g.fillRect(-.11, -.05, .04, .1); g.fillRect(.07, -.05, .04, .1); g.restore(); };
const cupInHand = (g, h) => { g.fillStyle = '#FAF4E8'; g.fillRect(.17 * h, -.53 * h, .07, .09); g.fillStyle = '#9C6B45'; g.fillRect(.17 * h, -.53 * h, .07, .02); };
const clip = (g, h) => { g.fillStyle = '#FAF4E8'; g.fillRect(.15 * h, -.56 * h, .14, .18); g.fillStyle = C.ginger; g.fillRect(.15 * h, -.56 * h, .14, .03); };

// ---------- world: ground ----------
const ROAD = [-12, -4.5], X0 = -40, X1 = 140;
function ground(g) {
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  fillPoly(g, quad(rect(X0, X1, ROAD[1], 40), 0), C.apron);                       // pavement / plaza
  g.save(); g.strokeStyle = C.apronJoint; g.lineWidth = 1; g.globalAlpha = .65; g.beginPath();
  for (let x = X0; x <= X1; x += 2.5) { g.moveTo(...iso.P(x, ROAD[1], 0)); g.lineTo(...iso.P(x, 40, 0)); }
  for (let y = ROAD[1]; y <= 40; y += 2.5) { g.moveTo(...iso.P(X0, y, 0)); g.lineTo(...iso.P(X1, y, 0)); }
  g.stroke(); g.restore();
  fillPoly(g, quad(rect(X0, X1, ROAD[0], ROAD[1]), 0), '#D8CFBF');                // road
  fillPoly(g, quad(rect(X0, X1, ROAD[1] - .25, ROAD[1]), .001), '#CFC5B3');      // kerb
  g.save(); g.strokeStyle = 'rgba(250,246,238,.95)'; g.lineWidth = Math.max(1.5, iso.cam.k * .08); g.setLineDash([iso.cam.k * 1.5, iso.cam.k * 1.2]);
  g.beginPath(); g.moveTo(...iso.P(X0, (ROAD[0] + ROAD[1]) / 2, .001)); g.lineTo(...iso.P(X1, (ROAD[0] + ROAD[1]) / 2, .001)); g.stroke(); g.restore();
  for (let k = 0; k < 6; k++) fillPoly(g, quad(rect(35.2 + k * .55, 35.5 + k * .55, ROAD[0] + .3, ROAD[1] - .3), .002), '#F6F1E6');   // zebra at the court
  // badminton court (x 27–33, y −2…8), lines in the marking colour
  fillPoly(g, quad(rect(26.6, 33.4, -2.4, 8.4), .001), '#E2D6C0');
  g.save(); g.strokeStyle = C.ginger; g.lineWidth = Math.max(1.5, iso.cam.k * .06); g.beginPath();
  const L = (a, b) => { g.moveTo(...iso.P(a[0], a[1], .002)); g.lineTo(...iso.P(b[0], b[1], .002)); };
  for (const [a, b] of [[[27, -2], [33, -2]], [[33, -2], [33, 8]], [[33, 8], [27, 8]], [[27, 8], [27, -2]], [[27.5, -2], [27.5, 8]], [[32.5, -2], [32.5, 8]], [[27, 1.2], [33, 1.2]], [[27, 4.8], [33, 4.8]], [[30, -2], [30, 1.2]], [[30, 4.8], [30, 8]]]) L(a, b);
  g.stroke(); g.restore();
  // trail: a dirt path leaving the pavement toward the back
  fillPoly(g, quad([[8.6, ROAD[1]], [10.2, ROAD[1]], [10.6, 4], [9.0, 4]], .001), '#DCCBAE');
  // the hub's forecourt and the plaza
  fillPoly(g, quad(rect(64.5, 93, -3.6, 9.5), .001), '#EFE6D6');
  fillPoly(g, quad(rect(80, 92, -3.2, 9), .002), '#E6DCC9');
}
// stand-here outline: two dashed footprint boxes on the floor
function standHere(g, x, y, a, col = C.ink) {
  if (a <= 0) return;
  g.save(); g.globalAlpha *= a; g.strokeStyle = col; g.lineWidth = Math.max(1.5, iso.cam.k * .035); g.setLineDash([iso.cam.k * .12, iso.cam.k * .09]);
  g.beginPath(); quad(rect(x - .35, x + .35, y - .3, y + .3), .003).forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.stroke(); g.restore();
}
function ringOnFloor(g, x, y, r, a, col = C.accent, lw = .09) {
  if (a <= 0 || r <= 0) return;
  g.save(); g.globalAlpha *= a; onPlane(g, x, y, .004, 'xy', g2 => { g2.strokeStyle = col; g2.lineWidth = lw; g2.beginPath(); g2.arc(0, 0, r, 0, TAU); g2.stroke(); }); g.restore();
}

// ---------- world: things standing up ----------
function tree(x, y, s = 1) { iso.box(x - .08, y - .08, 0, .16, .16, 1.1 * s, tri('#7C6650', .2, .25)); iso.cone(x, y, .9 * s, .75 * s, 2.3 * s, tri(C.green, .25, .22), { n: 6 }); }
function lamp(x, y) { iso.box(x - .05, y - .05, 0, .1, .1, 4, tri('#9A9387', .25, .2)); iso.box(x - .05, y - .5, 3.9, .1, .55, .1, tri('#9A9387', .25, .2)); }
function chair(x, y, back) { // back: [dx, dy] side of the backrest
  iso.box(x - .22, y - .22, 0, .44, .44, .45, tri('#C9A874', .25, .25));
  const [bx, by] = back; iso.box(x - .22 + (bx > 0 ? .36 : 0), y - .22 + (by > 0 ? .36 : 0), .45, bx ? .08 : .44, by ? .08 : .44, .38, tri('#C9A874', .25, .25), { bias: .4 });
}
function table(x, y) { iso.cyl(x, y, 0, .07, .72, tri(C.dark, .2, .2), { n: 8 }); iso.cyl(x, y, .72, .45, .05, tri('#F6F0E4', .1, .2), { n: 20 }); }
function cup(x, y) { iso.cyl(x, y, .77, .06, .09, tri('#FAF4E8', .05, .2), { n: 10 }); }
function seated(p, x, y, a = 1) { if (a <= 0) return; iso.bill(x, y, 0, g => { g.globalAlpha *= a; drawSeated(g, p); }, { r: 1.5, bias: .2 }); }
function cafe(t, o = {}) {
  // kiosk with a green awning, at the back of the terrace
  iso.box(-3.2, -4.2, 0, 4.4, 1.8, 2.6, tri('#EFE6D6', .2, .16));
  iso.box(-3.4, -2.5, 2.3, 4.8, .9, .16, tri(C.green, .25, .22));
  iso.box(-2.8, -2.45, .0, 3.6, .25, 1.0, tri('#C9A874', .2, .22));
  for (const [x, y] of [[-5.6, -2.2], [3.6, -2.4]]) tree(x, y, .9);
  // table A (two seats) and table B (the friends)
  table(0, 1); chair(0, 1.8, [0, 1]); chair(.8, 1, [1, 0]); cup(-.1, .95);
  if (o.two) { seated(o.partner || PARTNER, .8, 1); cup(.15, 1.05); }
  seated(HERO, 0, 1.8, o.heroA ?? 1);
  table(-3.4, .2); chair(-3.4, 1, [0, 1]); chair(-2.6, .2, [1, 0]); cup(-3.5, .15); cup(-3.25, .3);
  seated(F1, -3.4, 1, o.fA ?? 1); seated(F2, -2.6, .2, o.fA ?? 1);
}
function trail() {
  iso.box(9.2, ROAD[1] + 1.6, 0, .14, .14, 2.2, tri('#8A6A4C', .2, .25));
  iso.box(9.2, ROAD[1] + .9, 1.6, .1, 1.3, .45, tri(C.green, .25, .2));
  for (const [x, y, s] of [[7, -3.2, 1.2], [11.8, -3.6, 1.1], [6.6, -1, .9], [12.4, -1.2, 1], [8, 1.6, .8]]) tree(x, y, s);
}
function stage() {
  iso.box(16, -3.8, 0, 5, 3.4, .7, tri('#B9B2A5', .25, .2));
  iso.box(16.1, -3.9, .7, .2, .2, 3.2, tri(C.dark, .2, .2)); iso.box(20.7, -3.9, .7, .2, .2, 3.2, tri(C.dark, .2, .2)); iso.box(16.1, -3.9, 3.9, 4.8, .2, .2, tri(C.dark, .2, .2));
  iso.box(16.3, -.9, .7, .7, .6, 1.1, tri(C.dark, .2, .2)); iso.box(20.1, -.9, .7, .7, .6, 1.1, tri(C.dark, .2, .2));
}
function court(t) { // the net and its posts
  iso.box(26.85, 2.95, 0, .1, .1, 1.55, tri(C.dark, .2, .2)); iso.box(33.05, 2.95, 0, .1, .1, 1.55, tri(C.dark, .2, .2));
  iso.box(26.95, 2.98, .8, 6.1, .04, .72, tri('#F6F1E6', .05, .15), { bias: -.5 });
}
function shopRow() { // background buildings behind the road
  const cols = ['#E6DCC9', '#D9CDB7', '#E8D8BC', '#DCD3C2', '#E3D2B7'];
  for (let i = 0; i < 22; i++) {
    const x = -38 + i * 8 + hash(i) * 1.5, w = 6 + hash(i + 9) * 1.5, h = 3 + hash(i + 3) * 4;
    iso.box(x, -19, 0, w, 5, h, tri(cols[i % 5], .2, .16));
    iso.box(x + .4, -14.2, .0, w - .8, .1, 2.1, tri(i % 3 ? '#C3D8D1' : '#D7C6A6', .1, .2));
  }
  for (let x = -36; x < 130; x += 9) lamp(x, ROAD[1] + .5);
}
// three helpers we already pay, each on a stand-here square
const HELP = [{ x: 42, y: -1.5, p: COACH, prop: clip, t: T.COACH }, { x: 45, y: 1.5, p: GUIDE, prop: flag, t: T.GUIDE }, { x: 48, y: 4.5, p: PHOTOG, prop: null, t: T.PHOTO }];
function tripod(x, y) { iso.box(x - .03, y - .03, 0, .06, .06, 1.3, tri(C.dark, .2, .2)); iso.box(x - .14, y - .1, 1.3, .28, .2, .2, tri(C.dark, .2, .2)); }
// the hub (x 66–74, y −3…5): green walls, paper lid. Its near walls drop to a parapet as the lid lifts (the cut-away)
const HUB = { x0: 66, x1: 74, y0: -3, y1: 5, h: 3.0 };
const TILES = [{ x: 68, y: -1, w: 'TREK', t: T.TREKKER, prop: pack }, { x: 68, y: 2.8, w: 'GUITAR', t: T.GUITAR, prop: guitar }, { x: 71.6, y: -1, w: 'GYM', t: T.GYM, prop: dumbbell }, { x: 71.6, y: 2.8, w: 'COFFEE', t: T.COFFEE, prop: cupInHand }];
const TILE_COL = [C.green, C.ginger, '#7F98AE', '#B9824F'];
function hub(g, t) {
  const lid = eio(seg(t, T.LID0, T.LID1)), front = lerp(HUB.h, .7, lid), G = tri(C.green, .22, .25), GL = tri(C.greenLt, .2, .2);
  const { x0, x1, y0, y1, h } = HUB, th = .22;
  for (let y = y0; y < y1; y += 2) iso.box(x0 - th, y, 0, th, 2, h, GL);                         // back wall (−x)
  for (let x = x0; x < x1; x += 2) iso.box(x, y0 - th, 0, 2, th, h, GL);                         // back wall (−y)
  for (let x = x0; x < x1; x += 2) iso.box(x, y1, 0, 2, th, front, G);                          // near wall (+y)
  for (let y = y0; y < y1; y += 2) { if (y === 1) continue; iso.box(x1, y, 0, th, 2, front, G); }   // near wall (+x), door at y 1…3
  iso.box(x1, 1, 2.3 * (front / h), th, 2, Math.max(0, front - 2.3 * (front / h)), G);
  // lid: hinges up on its far edge, turns paper side up, glides off toward the back
  if (lid < 1) {
    const ang = eio(seg(lid, 0, .72)) * Math.PI, slide = ss(seg(lid, .55, 1)) * 7, fade = 1 - ss(seg(lid, .75, 1));
    iso.add(x0 + y0 + h + 30, () => {
      const hy = y0 - .2 - slide, hz = h + .02, c = Math.cos(ang), s = Math.sin(ang), D = y1 - y0 + .4, th = .18;
      const pt = (x, d, e = 0) => iso.P(x, hy + d * c - e * s, hz + d * s + e * c);
      const top = [pt(x0 - .3, 0, th), pt(x1 + .3, 0, th), pt(x1 + .3, D, th), pt(x0 - .3, D, th)];
      const under = [pt(x0 - .3, 0), pt(x1 + .3, 0), pt(x1 + .3, D), pt(x0 - .3, D)];
      const edge = [pt(x1 + .3, 0), pt(x1 + .3, D), pt(x1 + .3, D, th), pt(x1 + .3, 0, th)], front = [pt(x0 - .3, D), pt(x1 + .3, D), pt(x1 + .3, D, th), pt(x0 - .3, D, th)];
      if (ang < Math.PI / 2) { fillPoly(iso.g, front, G[1], fade); fillPoly(iso.g, edge, G[2], fade); fillPoly(iso.g, top, G[0], fade); }
      else { fillPoly(iso.g, edge, G[2], fade); fillPoly(iso.g, under, '#F6EFE2', fade); }
    }, 2);
  }
}
function hubFloor(g, t) {
  fillPoly(g, quad(rect(HUB.x0, HUB.x1, HUB.y0, HUB.y1), .003), '#F7F0E3');
  TILES.forEach((T0, i) => {
    const on = ss(seg(t, T0.t, T0.t + .35));
    fillPoly(g, quad(rect(T0.x - 1.4, T0.x + 1.4, T0.y - 1.4, T0.y + 1.4), .004), hex(mix('#E8DFCF', TILE_COL[i], .15 + .55 * on)));
  });
}
function gate(t) {
  const x = 77, on = ss(seg(t, T.GATE, T.GATE + .3));
  iso.box(x - .15, -.4, 0, .3, .3, 2.4, tri('#B9B2A5', .25, .2)); iso.box(x - .15, 2.6, 0, .3, .3, 2.4, tri('#B9B2A5', .25, .2));
  iso.box(x - .15, -.4, 2.4, .3, 3.3, .3, tri('#B9B2A5', .25, .2));
  iso.box(x - .1, .9, 2.7, .2, .7, .35, tri(on ? hex(mix(C.ginger, C.green, on)) : C.ginger, .2, .2));
}
function plaza() {
  for (const [x, y] of [[81, -2.4], [91, -2.4]]) tree(x, y, .95);
  iso.box(83, -2.6, 0, 3, .6, .45, tri('#C9A874', .25, .25)); iso.box(87.6, -2.6, 0, 3, .6, .45, tri('#C9A874', .25, .25));
}

// ---------- floor type ----------
const PH = {}, LAY = {};
function phrase(key, cx, cy, lines, t0, t1, o = {}) { // centred on world point (cx, cy)
  const Pp = { x: 0, y: 0, z: o.z ?? .005, t0, t1, scale: o.scale || 1, lines, step: o.step, indent: o.indent ?? 0, dv: o.dv };
  const L = phraseLayout(Pp), [a, b, c, d] = phraseWorld(Pp, L);
  Pp.x = cx - (a + b) / 2; Pp.y = cy - (c + d) / 2; PH[key] = { ...Pp, strike: o.strike, pass: o.pass }; LAY[key] = L;
}
// hook
phrase('pay', 2.17, 3.37, [[['PAY ', 'B'], ['₹', 'A']], [['TO HANG OUT', 's']]], .6, 4.25, { scale: 0.7 });
phrase('weird', 2.15, 3.35, [[['WEIRD', 'B'], ['?', 'A']]], 4.45, 6.55, { scale: 0.75 });
phrase('dating', 1.2, 3.6, [[['DATING APP?', 'B']]], 8.3, 10.55, { strike: 9.75, scale: 0.55 });
phrase('gadbad', 1.2, 3.6, [[['GADBAD?', 'B']]], 10.85, 12.85, { strike: 12.0, scale: 0.65 });
phrase('trek', 11.5, 2.9, [[['TREK', 'B']]], T.TREK, 17.2, { pass: true });
phrase('concert', 22.3, 2.6, [[['CONCERT', 'B']]], T.CONCERT, 18.6, { pass: true, scale: 0.75 });
phrase('bad', 32.65, 5.65, [[['BADMINTON', 'B']]], T.BAD, 18.75, { scale: 0.65, pass: true });
phrase('busy', 36.9, 2.5, [[['BUSY', 'B']]], T.BUSY, 23.9, { scale: 0.6 });
phrase('family', 38.0, 3.6, [[['FAMILY', 'B']]], T.FAMILY, 23.9, { scale: 0.6 });
phrase('next', 39.1, 4.7, [[['NEXT WEEK', 'B']]], T.NEXT, 23.9, { scale: 0.6 });
phrase('cancel', 32.6, 7.6, [[['CANCEL', 'A']]], T.CANCEL, 26.25, { scale: 0.8 });
HELP.forEach((h, i) => phrase(['coach', 'guide', 'photo'][i], h.x + 1.5, h.y - 1.0, [[[['COACH ', 'GUIDE ', 'PHOTO '][i], 'B'], ['₹', 'A']]], h.t, 30.85, { scale: .55 }));
phrase('vibe', 57.1, 4.3, [[['SAME VIBE', 'B']]], T.VIBE, 34.25, { scale: 0.7 });
phrase('hh', 77.2, 8.2, [[['HAPPY', 'B']], [['HANGOUTS', 'B']]], T.LID0 + .2, 38.85, { scale: 0.9, dv: 1.7 });
TILES.forEach((T0, i) => phrase('tile' + i, T0.x + 1.05, T0.y + .15, [[[T0.w, 'B']]], T0.t, 43.5, { scale: .36, z: .006 }));
phrase('id', 82.5, 4.6, [[['ID ', 'B'], ['✓', 'A']], [['VERIFIED', 's']]], T.GATE + .1, 49.6, { scale: .7 });
phrase('public', 86.75, 5.25, [[['PUBLIC', 'B']]], T.PUBLIC, 51.0, { scale: .8 });
phrase('code', 86.4, 4.2, [[['4 2 7 9', 'B']]], T.CODE, 54.4, { scale: 0.55, step: .22 });
phrase('sos', 86.5, 4.3, [[['SOS', 'A']]], T.SOS, 59.1, { scale: 0.85 });
phrase('try', 76.85, 33.35, [[['TRY IT', 'B'], ['?', 'A']]], T.TRY, 63.95, { scale: 6 });
phrase('comment', 1.9, 3.1, [[['COMMENT', 'B']], [['& I REPLY', 's']]], T.COMMENT, DUR + 1, { scale: 0.6 });
const SHOT_KEYS = [['pay'], ['weird'], ['dating', 'gadbad'], ['trek', 'concert', 'bad'], ['bad', 'busy', 'family', 'next'], ['cancel'], ['coach', 'guide', 'photo'], ['vibe'], ['hh', 'tile0', 'tile1', 'tile2', 'tile3'],
  ['tile0', 'tile1', 'tile2', 'tile3'], ['id', 'public'], ['code'], ['sos', 'code'], ['try'], ['comment']];
function strike(g, t, k) {
  const Pp = PH[k]; if (!Pp.strike) return; const p = eo(seg(t, Pp.strike, Pp.strike + .3)); if (p <= 0) return;
  const fade = 1 - ss(seg(t, Pp.t1, Pp.t1 + .3)); if (fade <= 0) return;
  const [a, b, c, d] = phraseWorld(Pp, LAY[k]), xm = (a + b) / 2;
  g.save(); g.globalAlpha *= fade; fillPoly(g, quad(rect(xm - .09, xm + .09, d + .3 - (d - c + .6) * p, d + .3), .007), C.accent); g.restore();
}
// the check mark after "ID" is drawn as a stroke (the face has no ✓): replace that glyph with a path
function checkMarks(g, t) {
  const k = 'id', Pp = PH[k]; if (t < Pp.t0 || t >= Pp.t1 + .3) return;
  const c = LAY[k].find(c => c.ch === '✓'), a = eo(seg(t, c.tc, c.tc + .3)) * (1 - ss(seg(t, Pp.t1, Pp.t1 + .3))); if (a <= 0) return;
  onPlane(g, Pp.x + c.v, Pp.y - c.u, Pp.z, 'xy', g2 => {
    g2.globalAlpha = a; g2.strokeStyle = C.accent; g2.lineWidth = .16 * Pp.scale; g2.lineCap = 'round'; g2.lineJoin = 'round';
    const s = c.size; g2.beginPath(); g2.moveTo(.05 * s, -.38 * s); g2.lineTo(.3 * s, -.12 * s); g2.lineTo(.75 * s, -.72 * s); g2.stroke();
  });
}
function typeAt(g, t, keys) {
  for (const k of keys) {
    if (k === 'id') { const L = LAY.id.filter(c => c.ch !== '✓'); floorType(g, t, PH.id, L); checkMarks(g, t); continue; }
    floorType(g, t, PH[k], LAY[k]); strike(g, t, k);
  }
}

// ---------- camera ----------
const F = (x, y, k, z = 0) => ({ x: x + 1.2, y: y + 1.2, z, k });   // frame a point a little above the centre (type sits below)
const KEY = (a, b, e) => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), z: lerp(a.z, b.z, e), k: lerp(a.k, b.k, e) });
const CAM = {
  c1a: F(.3, 1.5, 128), c1b: F(.3, 1.5, 136), c3: F(-1.4, 1.0, 100), c3b: F(-1.3, 1.1, 104),
  trail: F(9, .4, 70), stage: F(18.5, -1, 70), courtW: F(30, 3, 62),
  cross: F(34.6, 3.4, 92), crossB: F(34.8, 3.5, 86), alone: F(30, 5, 62), aloneB: F(30, 5, 66),
  help0: F(45, 1.5, 84), help1: F(45, 1.5, 90), vibeA: F(55, 2.2, 95), vibeB: F(55, 2.2, 102),
  hubA: { x: 74.85, y: 5.85, z: 0, k: 70 }, hubB: { x: 75.05, y: 6.05, z: 0, k: 56 }, tiles: { x: 74.4, y: 5.4, z: 0, k: 70 }, tilesB: { x: 74.4, y: 5.4, z: 0, k: 74 },
  meet: F(84.3, 2.1, 100), meetB: F(84.3, 2.1, 108), sos: F(84.3, 2.1, 90), sosB: F(84.3, 2.1, 96),
  wide: { x: 64.1, y: 20.6, z: 0, k: 11 }, end: F(.4, 1.4, 136),
};
export function camAt(t) {
  const u = i => seg(t, sh(i)[0], sh(i)[1]);
  if (t < sh(3)[0]) return KEY(CAM.c1a, CAM.c1b, ss(seg(t, 0, sh(2)[1])));
  if (t < sh(4)[0]) return t < 7.3 ? KEY(CAM.c1b, CAM.c3, eio(seg(t, 6.6, 7.3))) : KEY(CAM.c3, CAM.c3b, ss(seg(t, 7.3, 12.85)));
  if (t < sh(5)[0]) { // travel along the street: café → trail → stage → court
    const K = [[12.85, CAM.c3b], [14.6, CAM.trail], [15.6, CAM.trail], [16.1, CAM.stage], [16.8, CAM.stage], [17.5, CAM.courtW], [18.8, CAM.courtW]];
    for (let i = 1; i < K.length; i++) if (t < K[i][0]) return KEY(K[i - 1][1], K[i][1], eio(seg(t, K[i - 1][0], K[i][0])));
    return CAM.courtW;
  }
  if (t < sh(6)[0]) return KEY(CAM.cross, CAM.crossB, ss(u(5)));
  if (t < sh(7)[0]) return KEY(CAM.alone, CAM.aloneB, ss(u(6)));
  if (t < sh(8)[0]) return KEY(CAM.help0, CAM.help1, ss(u(7)));
  if (t < sh(9)[0]) return KEY(CAM.vibeA, CAM.vibeB, ss(u(8)));
  if (t < sh(10)[0]) return KEY(CAM.hubA, CAM.hubB, eio(seg(t, sh(9)[0], T.LID1 + .4)));
  if (t < sh(11)[0]) return t < 39.6 ? KEY(CAM.hubB, CAM.tiles, eio(seg(t, 38.9, 39.6))) : KEY(CAM.tiles, CAM.tilesB, ss(seg(t, 39.6, 43.6)));
  if (t < sh(12)[0]) { const p = partnerPos(t); return F(p[0] + 1.0, p[1] + 1.0, 80); }
  if (t < sh(13)[0]) return KEY(CAM.meet, CAM.meetB, ss(u(12)));
  if (t < sh(14)[0]) return KEY(CAM.sos, CAM.sosB, ss(u(13)));
  if (t < sh(15)[0]) { // scale jump out: stay a beat, then rise over the whole street
    // zoom about the pair: their screen position slides linearly while the scale changes exponentially, so they never leave the frame
    const e = eio(seg(t, 59.4, 61.0)), a = CAM.sosB, b = CAM.wide, Q = [84.3, 2.1];
    const scr = c => [(Q[0] - c.x - (Q[1] - c.y)) * C30 * c.k, (Q[0] - c.x + Q[1] - c.y) * .5 * c.k];
    const s0 = scr(a), s1 = scr(b), k = Math.exp(lerp(Math.log(a.k), Math.log(b.k), e)), sx = lerp(s0[0], s1[0], e), sy = lerp(s0[1], s1[1], e);
    const d = sx / (C30 * k), su = sy / (.5 * k), X = (d + su) / 2, Y = (su - d) / 2;
    return { x: Q[0] - X, y: Q[1] - Y, z: 0, k };
  }
  return CAM.end;
}
// partner: out of the hub door, through the ID gate, onto the plaza
const PATH = [[71.6, 2.8, 43.9], [73.4, 2.0, 44.9], [75.4, 1.6, 45.9], [77, 1.6, 46.6], [80.5, 1.6, 48.4], [84.0, 1.2, 50.4]];
function partnerPos(t) {
  if (t <= PATH[0][2]) return PATH[0]; if (t >= PATH.at(-1)[2]) return PATH.at(-1);
  for (let i = 1; i < PATH.length; i++) if (t < PATH[i][2]) { const a = PATH[i - 1], b = PATH[i], e = seg(t, a[2], b[2]); return [lerp(a[0], b[0], e), lerp(a[1], b[1], e)]; }
}
const pathLen = t => { let d = 0; for (let i = 1; i < PATH.length; i++) { const a = PATH[i - 1], b = PATH[i]; const e = seg(t, a[2], b[2]); d += Math.hypot(b[0] - a[0], b[1] - a[1]) * e; } return d; };

// ---------- the whole street at time t ----------
function people(t) {
  const s = S.findIndex(([a, b]) => t >= a && t < b) + 1 || 15;
  // café
  const two = t >= sh(15)[0];
  cafe(t, { two, heroA: s <= 4 || s === 15 ? 1 : 0, fA: 1 });
  // the crossing at the court: three friends leave one by one, each on a different axis
  if (s === 5) {
    stand(HERO, 34.2, 3.4, {}, 1, racket);
    walkTo(F1, [34.9, 2.2], [36.2, -14], t, T.BUSY, T.BUSY + 5.5);
    walkTo(F2, [35.3, 3.4], [25, .5], t, T.FAMILY, T.FAMILY + 5);
    walkTo(F3, [34.0, 4.2], [26, 10], t, T.NEXT, T.NEXT + 5);
  }
  if (s === 6) stand(HERO, 30.2, 5.6, {}, 1, racket);
  if (s >= 14 || s === 13) { // pairs everywhere in the wide (court, trail, stage)
    const a = s === 14 ? ss(seg(t, 59.6, 60.6)) : 0;
    stand(VA, 29.4, 6.4, {}, a, racket); stand(VB, 30.6, -.6, {}, a, racket);
    stand(F1, 9.6, 1.6, {}, a, pack); stand(F3, 10.3, 2.2, {}, a, pack);
    stand(F2, 18.2, 1.4, {}, a); stand(COACH, 19, 1.8, {}, a);
  }
  // paid helpers appear as they are named
  if (s === 7) HELP.forEach(h => stand(h.p, h.x, h.y, {}, ss(seg(t, h.t, h.t + .3)), h.prop));
  // same vibe: two people with the same racket walk to the two outlines
  if (s === 8) { walkTo(VA, [51.6, 1.6], [54.6, 1.75], t, 30.9, 32.8, racket); walkTo(VB, [59.1, -1.8], [55.6, 2.65], t, 31.0, 33.1, racket); }
  // hub: partners on their tiles
  if (s >= 9 && s <= 11) TILES.forEach((T0, i) => { if (i === 3 && t >= PATH[0][2]) return; stand(TILE_P[i], T0.x, T0.y, {}, 1, T0.prop); });
  if (s === 11 || s === 12 || s === 13 || s === 14) {
    const p = partnerPos(t), moving = t > PATH[0][2] && t < PATH.at(-1)[2];
    stand(PARTNER, p[0], p[1], { walking: moving, phase: pathLen(t) / .72 * Math.PI }, 1, cupInHand);
    if (t > 47.5) stand(HERO, 84.6, 3.0, {}, ss(seg(t, 47.5, 48.2)));
  }
}
function floorMarks(g, t, s) {
  if (s === 8) { standHere(g, 54.6, 1.75, 1 - ss(seg(t, 33.0, 33.5)) * .6); standHere(g, 55.6, 2.65, 1 - ss(seg(t, 33.2, 33.7)) * .6); }
  if (s === 7) HELP.forEach(h => standHere(g, h.x, h.y, ss(seg(t, h.t - .3, h.t))));
  if (s >= 12 && s <= 13) { // the code spot: a ginger outline that turns into a ring when the hangout starts
    standHere(g, 84.0, 1.2, 1, C.ink); standHere(g, 84.6, 3.0, 1, C.ink);
    ringOnFloor(g, 84.3, 2.1, 1.9, ss(seg(t, T.START, T.START + .4)), C.ginger, .07);
  }
  if (s === 13 || (s === 14 && t < 60.4)) { // SOS: pulses of the accent ring around the pair
    const fade = s === 14 ? 1 - ss(seg(t, 59.4, 60.2)) : 1;
    for (let k = 0; k < 4; k++) { const t0 = T.SOS + k * .9 + (t > T.HELP ? 0 : 0), u = seg(t, t0, t0 + 1.6); if (u > 0 && u < 1) ringOnFloor(g, 84.3, 2.1, lerp(1.2, 3.6, eo(u)), (1 - u) * fade, C.accent, .12); }
    ringOnFloor(g, 84.3, 2.1, 1.15, ss(seg(t, T.SOS, T.SOS + .3)) * fade, C.accent, .14);
  }
}

export function render(g, t, Q) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  iso.g = g; iso.cam = camAt(t);
  const s = S.findIndex(([a, b]) => t >= a && t < b) + 1 || 15;
  ground(g); hubFloor(g, t);
  floorMarks(g, t, s);
  typeAt(g, t, SHOT_KEYS[s - 1]);
  shopRow(); trail(); stage(); court(t);
  HELP.forEach(h => { if (h.p === PHOTOG) tripod(h.x - .5, h.y + .6); });
  hub(g, t); gate(t); plaza();
  people(t);
  iso.flush();
  if (!Q.has('nosub')) subtitles(g, t, CUES);
}

// ---------- readcheck: floor words meant to be read ----------
export function texts(t) {
  iso.cam = camAt(t); const out = [];
  const s = S.findIndex(([a, b]) => t >= a && t < b) + 1 || 15;
  for (const k of SHOT_KEYS[s - 1]) {
    const Pp = PH[k], L = LAY[k]; if (t < L[0].tc || t >= Pp.t1) continue;
    for (const li of [...new Set(L.map(c => c.li))]) out.push({ id: `${k}.${li}`, text: L.filter(c => c.li === li).map(c => c.ch).join(''), pass: !!Pp.pass || k.startsWith('tile'), ...phraseBox(Pp, L, li) });
  }
  return out;
}
export const CUE_LIST = CUES;
export const subtitleBoxes = g => CUES.map(c => subtitleBox(g, c));

// ---------- sound cues ----------
export function events() {
  const ev = [], E = (t, type, o = {}) => ev.push({ t: +t.toFixed(3), type, ...o });
  E(0, 'timeline', { T, S, DUR, VO: VO.map(v => v[0]) });
  E(.4, 'clink'); E(6.6, 'move'); E(12.85, 'whoosh'); E(14.6, 'whoosh'); E(16.1, 'whoosh'); E(17.5, 'whoosh');
  E(T.BUSY, 'steps', { d: 5 }); E(T.FAMILY, 'steps', { d: 5 }); E(T.NEXT, 'steps', { d: 4 });
  E(23.95, 'silence', { d: 2.35 }); E(T.CANCEL, 'racket_down');
  for (const k of ['COACH', 'GUIDE', 'PHOTO']) E(T[k], 'pop');
  E(T.LID0, 'lid_open'); E(T.LID1 - .2, 'lid_clear');
  for (const k of ['TREKKER', 'GUITAR', 'GYM', 'COFFEE']) E(T[k], 'tile');
  E(T.OUT0, 'steps', { d: 6.4 }); E(T.GATE, 'beep'); E(T.START, 'start');
  for (let k = 0; k < 4; k++) E(T.SOS + k * .9, 'pulse');
  E(59.2, 'silence', { d: .5 }); E(59.4, 'rise'); E(64.0, 'clink');
  for (const k of Object.keys(PH)) LAY[k].forEach((c, i) => E(c.tc, 'char', { p: k, i, big: c.size >= 1.2, acc: c.col === C.accent }));
  VO.forEach(([a, b, text], i) => E(a, 'vo', { id: i, dur: b - a }));
  return ev.sort((a, b) => a.t - b.t);
}
export const TIMES = T, SHOT_LIST = S;
