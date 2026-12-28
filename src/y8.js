// The Y8 upload (npm run build:y8). Their rules: the SDK comes from their server, no ads but theirs (we show none), and a game that loses
// the keyboard or sits in a hidden tab stops and goes quiet. Every other build carries only the `Y8 = false` line.
export const Y8 = import.meta.env.MODE === 'y8';
const SDK_URL = 'https://cdn.y8.com/minimal-sdk/2-0/y8.min.js', APP = '6b31c704f42f72da4fb92e64'; // public: it's in the page of every Y8 game
export const y8 = { sdk: null, error: '' };

// Never waited for: a blocked or slow SDK must not hold the game up. onLocale(l) = the language of the Y8 site they're on ('es' on es.y8.com;
// the main site says 'en' whoever is looking, so that one means nothing)
export function startY8(onLocale) {
  if (!Y8) return;
  const ready = () => {
    try {
      const sdk = y8.sdk = window.y8.sdk();
      sdk.init({ appId: APP, autoLogin: false }); sdk.onAuth(() => {}); // no accounts: saves stay in the browser
      sdk.getPlatformLocale().then(l => { if (l && l !== 'en') onLocale(l); }).catch(() => {});
    } catch (e) { y8.error = String(e?.message || e); }
  };
  addEventListener('y8sdk.ready', ready, { once: true });
  const s = document.createElement('script'); s.async = true; s.src = SDK_URL; s.onerror = () => (y8.error = 'sdk script'); document.head.append(s);
}

// away.on = nobody is at the wheel: another tab, another window, or a click on the page around the game
export const away = { on: false };
export function watchAway(onChange) {
  if (!Y8) return;
  const set = on => { if (on !== away.on) { away.on = on; onChange(on); } };
  addEventListener('blur', () => set(true)); addEventListener('focus', () => set(document.hidden));
  document.addEventListener('visibilitychange', () => set(document.hidden || !document.hasFocus()));
}
