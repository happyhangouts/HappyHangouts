const Q = new URLSearchParams(location.search);
const cv = document.getElementById('c'), g = cv.getContext('2d');
await Promise.all(['400', '500', '600', '700'].map(w => document.fonts.load(`${w} 40px Newsreader`, 'ABC ₹ ✓ abc')));
const film = await import('./film.js');
window.DUR = film.DUR; window.T = film.TIMES; window.SHOTS = film.SHOT_LIST; window.EV = film.events(); window.TEXTS = film.texts;
window.render = t => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; film.render(g, t, Q); };
window.SUBBOX = () => film.subtitleBoxes(g).map((b, i) => ({ ...b, t0: film.CUE_LIST[i].t0, t1: film.CUE_LIST[i].t1 }));
window.READY = true;
