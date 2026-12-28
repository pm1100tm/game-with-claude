// WebAudio 합성 효과음과 배경음
var G = globalThis.G = globalThis.G || {};
(function () {
  let ac, mg, sg; const vol = { bgm: .5, sfx: .7 };
  try { Object.assign(vol, JSON.parse(localStorage.getItem('apt.vol') || '{}')); } catch { }
  const init = () => { if (ac) { if (ac.state === 'suspended') ac.resume(); return; } ac = new AudioContext(); mg = ac.createGain(); sg = ac.createGain(); mg.connect(ac.destination); sg.connect(ac.destination); set(); };
  const set = () => { if (!ac) return; mg.gain.value = vol.bgm * .22; sg.gain.value = vol.sfx * .35; };
  const tone = (f, t, d, type = 'square', v = .5, to, dest) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(dest || sg); o.start(t); o.stop(t + d + .02); };
  const noise = (t, d, v = .4, hp = 800) => { const n = ac.sampleRate * d, b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; s.buffer = b; g.gain.value = v; s.connect(f).connect(g).connect(sg); s.start(t); };
  const S = {
    ok: t => { tone(660, t, .08); tone(880, t + .08, .14); }, no: t => { tone(220, t, .12, 'sawtooth', .35); tone(165, t + .1, .2, 'sawtooth', .35); },
    click: t => tone(520, t, .04, 'square', .25), move: t => tone(380, t, .03, 'square', .15), text: t => tone(300 + Math.random() * 60, t, .025, 'triangle', .35),
    new: t => { tone(988, t, .1, 'triangle', .6); tone(784, t + .13, .22, 'triangle', .6); }, step: t => noise(t, .03, .06, 2500),
    win: t => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .09, .18)), up: t => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * .07, .25, 'triangle', .7)),
    lose: t => [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * .14, .2, 'triangle', .6)), hit: t => { noise(t, .12, .5); tone(180, t, .15, 'square', .4, 70); }, hurt: t => { noise(t, .2, .4, 300); tone(120, t, .2, 'sawtooth', .4, 60); },
    coin: t => { tone(1175, t, .06); tone(1568, t + .06, .2); }, stamp: t => { noise(t, .07, .8, 100); tone(90, t, .12, 'sine', 1, 45); }, heal: t => { tone(600, t, .2, 'sine', .6, 1000); }, sweep: t => noise(t, .05, .12, 3000)
  };
  G.sfx = k => { if (!ac) return; try { S[k](ac.currentTime); } catch { } };
  // 배경음: 코드 진행에 맞춘 단순한 멜로디
  const SONGS = {
    title: { bpm: 84, ch: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], mel: [76, 0, 72, 74, 76, 0, 79, 0, 77, 0, 72, 0, 74, 76, 74, 0, 72, 0, 67, 0, 72, 74, 76, 0, 74, 0, 71, 0, 67, 0, 0, 0] },
    day: { bpm: 112, ch: [[60, 64, 67], [57, 60, 64], [65, 69, 72], [55, 59, 62]], mel: [79, 0, 76, 77, 79, 0, 84, 0, 81, 0, 79, 76, 72, 0, 0, 0, 77, 0, 81, 79, 77, 0, 76, 0, 74, 0, 76, 74, 71, 0, 67, 0] },
    battle: { bpm: 140, ch: [[57, 60, 64], [57, 60, 64], [53, 57, 60], [52, 56, 59]], mel: [69, 0, 69, 72, 0, 71, 69, 0, 76, 0, 74, 72, 0, 71, 69, 0, 65, 0, 69, 72, 0, 76, 74, 0, 71, 0, 68, 71, 0, 76, 0, 0] }
  };
  let song = 'title', step = 0, next = 0;
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  setInterval(() => {
    if (!ac || ac.state !== 'running' || !vol.bgm || document.hidden) { next = 0; return; }
    const s = SONGS[song], d = 60 / s.bpm / 2; if (next < ac.currentTime) next = ac.currentTime + .05;
    while (next < ac.currentTime + .25) {
      const b = Math.floor(step / 8) % 4, c = s.ch[b], i = step % 8, n = s.mel[step % 32], tr = song === 'day' && G.s ? [0, 2, -3, 0, 4, -1][G.s.stage] : 0;
      if (n && !(Math.floor(step / 32) % 4 === 3 && i % 2)) tone(hz(n + tr), next, d * 1.7, 'triangle', .5, 0, mg);
      if (i % 4 === 0) tone(hz(c[0] - 12 + tr), next, d * 3, 'triangle', .75, 0, mg);
      if (i % 2) tone(hz(c[(i >> 1) % 3] + tr), next, d * .9, 'square', .1, 0, mg);
      next += d; step++;
    }
  }, 60);
  G.music = k => { if (song !== k) { song = k; step = 0; } };
  G.audio = { init, vol, setVol: (k, v) => { vol[k] = v; localStorage.setItem('apt.vol', JSON.stringify(vol)); set(); } };
})();
