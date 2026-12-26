// Teksty gry. Domyślnie angielski; wybór zapamiętuje przeglądarka.
const T = {
  en: {
    title: 'Tofu vs. the Chef', sub: 'vs. the chef', load: 'Slicing the ingredients…', nogl: 'The game could not start. Check that WebGL 2 is enabled in your browser.',
    intro: 'Run down the cutting board and reach the chef before less than 10% of you is left.', play: 'Run', dodge: 'dodge', jump: 'jump', duck: 'flatten',
    skip: 'Skip', whole: 'tofu still in one piece', pause: 'Paused', resume: 'Back to the game', mute: 'Mute sound', unmute: 'Unmute sound', sound: 'Sound (M)', lang: 'Language',
    domain: 'Domain Expansion', domainInfo: 'A dark, much faster stretch in the middle of the run', d1: 'Domain Expansion', d2: 'Malevolent Kitchen', d3: 'Domain shattered',
    c1: 'A kitchen. Just before midnight.', c2: 'The chef is missing only one ingredient.', c3: 'Tofu.', run: 'Run!', served: 'Dinner is served.',
    phases: ['', 'Faster', 'Finely diced', 'No mercy', 'A thousand cuts'], hSide: 'Dodge sideways', hJump: 'Jump', hDuck: 'Flatten',
    win: 'Freedom!', winClean: 'Not a scratch. The chef handed over the hat without a word.', winCut: 'A little smaller, but free. The hat is yours now.', lose: 'Diced', loseText: 'The miso soup turned out wonderful. The chef recommends today’s special.',
    sTofu: 'Tofu saved', sDodged: 'Cuts dodged', sTime: 'Time', sDist: 'Board covered', sBest: 'Best run', again: 'Play again', retry: 'Try again',
  },
  pl: {
    title: 'Tofu kontra Kucharz', sub: 'kontra kucharz', load: 'Kroję składniki…', nogl: 'Gra nie ruszyła. Sprawdź, czy przeglądarka ma włączone WebGL 2.',
    intro: 'Przebiegnij deskę do krojenia i dotrzyj do kucharza, zanim zostanie z ciebie mniej niż 10%.', play: 'Biegnij', dodge: 'unik', jump: 'skok', duck: 'rozpłaszcz się',
    skip: 'Pomiń', whole: 'tofu w jednym kawałku', pause: 'Pauza', resume: 'Wróć do gry', mute: 'Wycisz dźwięk', unmute: 'Włącz dźwięk', sound: 'Dźwięk (M)', lang: 'Język',
    domain: 'Domain Expansion', domainInfo: 'Mroczny i dużo szybszy odcinek w środku biegu', d1: 'Rozszerzenie domeny', d2: 'Złowroga Kuchnia', d3: 'Domena pękła',
    c1: 'Kuchnia. Tuż przed północą.', c2: 'Kucharzowi brakuje tylko jednego składnika.', c3: 'Tofu.', run: 'Biegnij!', served: 'Kolacja podana.',
    phases: ['', 'Szybciej', 'Drobna kostka', 'Bez litości', 'Tysiąc cięć'], hSide: 'Unik w bok', hJump: 'Skacz', hDuck: 'Rozpłaszcz się',
    win: 'Wolność!', winClean: 'Ani jednej rysy. Kucharz oddał czapkę bez dyskusji.', winCut: 'Trochę mniejsze, ale wolne. Czapka teraz należy do ciebie.', lose: 'Skrojone', loseText: 'Zupa miso wyszła wyśmienita. Kucharz poleca danie dnia.',
    sTofu: 'Ocalone tofu', sDodged: 'Uniknięte cięcia', sTime: 'Czas', sDist: 'Przebyta deska', sBest: 'Rekord deski', again: 'Zagraj jeszcze raz', retry: 'Spróbuj ponownie',
  },
};
export let lang = T[localStorage.getItem('tofu-lang')] ? localStorage.getItem('tofu-lang') : 'en';
export const t = (k) => T[lang][k];
const subs = [];
export const onLang = (f) => subs.push(f);
export function setLang(l, save = true) {
  lang = T[l] ? l : 'en'; if (save) localStorage.setItem('tofu-lang', lang);
  document.documentElement.lang = lang; document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((e) => (e.textContent = t(e.dataset.t)));
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  document.getElementById('lang').setAttribute('aria-label', t('lang')); document.getElementById('mute').title = t('sound');
  subs.forEach((f) => f());
}
