// Everything you hear. France is recorded: one small file for each word and sentence, made with computer
// voices by tools/audio.py.
// The other accents come from the browser's own voices, and Microsoft Edge has by far the best ones.
const ACCENTS = { FR: ['France', 'fr-fr'], CA: ['Québec', 'fr-ca'], BE: ['Belgium', 'fr-be'], CH: ['Switzerland', 'fr-ch'] };

const Speak = (() => {
  const files = {}, audio = new Audio();
  const saved = k => { try { return localStorage.getItem('cap7:' + k); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem('cap7:' + k, v); } catch { /* private window */ } };
  let accent = saved('accent') || 'FR', slow = saved('slow') === '1', turn = 0, end = null;

  const all = () => window.speechSynthesis?.getVoices() || [];
  const voices = code => all().filter(v => v.lang.replace('_', '-').toLowerCase() === ACCENTS[code][1] && !/undefined/i.test(v.name));
  const MEN = /henri|r[ée]my|antoine|jean|thierry|fabrice|g[ée]rard|paul|claude|guillaume|thomas|nicolas|daniel|alain|j[ée]r[ôo]me|maurice|yves|lucien/i;
  function voice(code, who) {
    const have = voices(code), natural = have.filter(v => /natural|online|enhanced|premium/i.test(v.name)), pool = natural.length ? natural : have;
    return pool.find(v => MEN.test(v.name) === (who === 'M')) || pool[0];
  }

  function stop() {
    turn++;
    audio.pause();
    window.speechSynthesis?.cancel();
    document.querySelectorAll('.saying').forEach(n => n.classList.remove('saying'));
    end?.(); end = null;
  }

  // Resolves when the sound is over or was stopped, and to false when it couldn't play at all
  function play(text, who, { rate } = {}) {
    stop();
    const mine = turn, speed = rate || (slow ? .72 : 1), file = files[who ? who + '|' + text : text] || files[text];
    const spoken = accent !== 'FR' || !file ? voice(accent, who) || (!file && voice('FR', who)) : null;
    document.querySelectorAll('[data-say]').forEach(n => { if (n.dataset.say === text && (n.dataset.who || '') === (who || '')) n.classList.add('saying'); });
    return new Promise(done => {
      const over = ok => { if (mine === turn) { end = null; stop(); } done(ok); };
      end = done;
      if (spoken) {
        const u = new SpeechSynthesisUtterance(text.replace(/…/g, ','));
        u.voice = spoken; u.lang = spoken.lang; u.rate = speed; u.onend = () => over(true); u.onerror = () => over(false);
        speechSynthesis.speak(u);
      } else if (file) {
        audio.src = 'audio/' + file + '.mp3';
        audio.preservesPitch = true; audio.playbackRate = audio.defaultPlaybackRate = speed;
        audio.onended = () => over(true);
        audio.onerror = () => { if (mine === turn) toast('That recording didn’t load. Check your connection.'); over(false); };
        audio.play().catch(e => { if (e.name !== 'AbortError') over(false); });
      } else over(false);
    });
  }

  return {
    play, stop,
    add: (level, list) => { for (const k in list) files[k] = level + '/' + list[k]; },
    has: (text, who) => !!(files[text] || (who && files[who + '|' + text])),
    get accent() { return accent; }, get slow() { return slow; }, get busy() { return !!end; },
    lang: () => accent === 'CA' ? 'fr-CA' : 'fr-FR',
    accents: () => Object.keys(ACCENTS).filter(c => c === 'FR' || c === 'CA' || voices(c).length),
    // Something written on the spot, like a date, has no recording. Only the browser can say it.
    free: () => !!(voice(accent) || voice('FR')),
    setAccent(code) {
      if (code !== 'FR' && !voices(code).length) {
        toast(`This browser has no ${ACCENTS[code][0]} voice. Open this page in Microsoft Edge to get one.`);
        return false;
      }
      accent = code; save('accent', code); return true;
    },
    setSlow(on) { slow = on; save('slow', on ? '1' : '0'); }
  };
})();

// Anything with data-say speaks when it's clicked, or when you press Enter or Space on it.
document.addEventListener('click', e => { const n = e.target.closest('[data-say]'); if (n) Speak.play(n.dataset.say, n.dataset.who); });
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('span[data-say]')) { e.preventDefault(); e.stopPropagation(); Speak.play(e.target.dataset.say, e.target.dataset.who); }
}, true);

// ---- your own voice ----
// The browser writes down what it hears. Edge and Chrome can do this, and they send the sound to Microsoft or Google for it.
const Mic = {
  can: 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window,
  on: null,
  // Resolves to what was heard, or '' when nothing was
  listen() {
    if (this.on) { this.on.stop(); return Promise.resolve(''); }
    Speak.stop();
    return new Promise(done => {
      const r = this.on = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
      let text = '';
      r.lang = Speak.lang(); r.interimResults = false; r.maxAlternatives = 1;
      r.onresult = e => { text = [...e.results].map(x => x[0].transcript).join(' ').trim(); };
      r.onerror = e => { if (e.error === 'not-allowed') toast('The microphone is blocked. Allow it next to the address bar and try again.'); else if (e.error !== 'aborted' && e.error !== 'no-speech') toast('Your browser couldn’t listen just now. Try again, or type it.'); };
      r.onend = () => { this.on = null; done(text); };
      r.start();
    });
  }
};
// A button that listens, and says so while it does
const micButton = (got, label = 'Say it') => Mic.can && el('button', { type: 'button', class: 'mic', onclick: async e => {
  const b = e.currentTarget;
  b.classList.add('on'); b.lastChild.textContent = 'Listening';
  const text = await Mic.listen();
  b.classList.remove('on'); b.lastChild.textContent = label;
  if (text) got(text); else if (!document.querySelector('#toast:not([hidden])')) toast('Nothing came through. Speak a little closer and try again.');
} }, icon('mic'), el('span', {}, label));

// Your sentence next to the one you were aiming for: the words that came through are lit
function echo(target, heard) {
  const got = loose(heard).split(' '), words = nice(target).split(' ');
  let hits = 0, all = 0;
  const line = words.map(w => {
    const parts = loose(w).split(/[ ']/).filter(Boolean);
    if (!parts.length) return w + ' ';
    all++;
    const ok = parts.every(p => got.some(g => g.split("'").includes(p) || g === p));
    if (ok) hits++;
    return el('span', { class: ok ? 'came' : 'lost' }, w + ' ');
  });
  return el('p', { class: 'echo', role: 'status' }, el('span', { lang: 'fr', class: 'fr' }, line),
    el('small', {}, hits === all ? 'Every word came through.' : `${hits} of ${all} words came through. It heard: “${heard}”`));
}
