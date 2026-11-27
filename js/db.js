// Yhteinen tietokantamoduuli.
// Lukeminen: fetch('db.json') tai valittu tiedosto. Kirjoittaminen: File System Access API.
const DB_URL = 'db.json';
const IDB_NAME = 'uintiajat';
const STORE = 'kv';
const KEY = 'db-handle';

let handle = null;      // FileSystemFileHandle
let kirjoitus = false;  // onko kirjoituslupa annettu

/* ---------- IndexedDB: muistaa valitun tiedoston ---------- */
function avaaIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB estetty'));
  });
}
async function idbGet(key) {
  const db = await avaaIdb();
  return new Promise((resolve, reject) => {
    const r = db.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function idbSet(key, value) {
  const db = await avaaIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbDelete(key) {
  const db = await avaaIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ---------- Ilmoitus (Popover API) ---------- */
let ilmoitusAjastin;
export function naytaIlmoitus(teksti) {
  const el = document.getElementById('ilmoitus');
  if (!el) return;
  el.textContent = teksti;
  try {
    if (!el.matches(':popover-open')) el.showPopover();
  } catch { /* popover ei tuettu */ }
  clearTimeout(ilmoitusAjastin);
  ilmoitusAjastin = setTimeout(() => {
    try { el.hidePopover(); } catch { /* ei väliä */ }
  }, 4000);
}

/* ---------- Lajit ja sallitut matkat ---------- */
export const MATKAT = {
  Vapaauinti: [50, 100, 200, 400, 800, 1500],
  Selkäuinti: [50, 100, 200],
  Rintauinti: [50, 100, 200],
  Perhosuinti: [50, 100, 200],
  Sekauinti: [100, 200, 400],
};
export function matkaSallittu(laji, matka) {
  return Boolean(MATKAT[laji]?.includes(Number(matka)));
}
// Päivittää matkavalinnan sen mukaan, mikä laji on valittu. Palauttaa päivitysfunktion.
// Jos lajivalinnassa on tyhjä vaihtoehto (Kaikki), näytetään kaikki matkat.
export function yhdistaMatkarajoitus(lajiSel, matkaSel) {
  const kaikki = [...new Set(Object.values(MATKAT).flat())].sort((a, b) => a - b);
  const tyhja = matkaSel.querySelector('option[value=""]');
  const paivita = () => {
    const sallitut = lajiSel.value ? MATKAT[lajiSel.value] : kaikki;
    const edellinen = matkaSel.value;
    const valinnat = sallitut.map((m) => {
      const o = document.createElement('option');
      o.value = String(m);
      o.textContent = String(m);
      return o;
    });
    matkaSel.replaceChildren(...(tyhja ? [tyhja] : []), ...valinnat);
    const ok = sallitut.map(String).includes(edellinen) || (tyhja && edellinen === '');
    matkaSel.value = ok ? edellinen : (tyhja ? '' : String(sallitut[0]));
  };
  lajiSel.addEventListener('change', paivita);
  paivita();
  return paivita;
}

/* ---------- Ajan muunnokset (sadasosasekunteja) ---------- */
export function parsiAika(teksti) {
  const m = /^(?:(\d{1,2}):)?(\d{1,2})\.(\d{2})$/.exec(teksti.trim());
  if (!m) return null;
  const min = m[1] ? Number(m[1]) : 0;
  const s = Number(m[2]);
  const hs = Number(m[3]);
  if (s > 59) return null;
  return min * 6000 + s * 100 + hs;
}
export function muotoileAika(t) {
  const pad = (n) => String(n).padStart(2, '0');
  const min = Math.floor(t / 6000);
  const s = Math.floor((t % 6000) / 100);
  const hs = t % 100;
  return min > 0 ? `${min}:${pad(s)}.${pad(hs)}` : `${s}.${pad(hs)}`;
}
export function muotoilePvm(iso) {
  const [v, k, p] = iso.split('-');
  return `${Number(p)}.${Number(k)}.${v}`;
}
export function seuraavaId(ajat) {
  return ajat.reduce((max, a) => Math.max(max, a.id), 0) + 1;
}

/* ---------- Lukeminen ---------- */
function korjaaLajit(ajat) {
  return ajat.map((a) => (a.laji === 'Yhdistetty' ? { ...a, laji: 'Sekauinti' } : a));
}

export async function lueKaikki() {
  if (handle && kirjoitus) {
    try {
      const tiedosto = await handle.getFile();
      const data = JSON.parse(await tiedosto.text());
      if (Array.isArray(data.ajat)) return korjaaLajit(data.ajat);
    } catch (e) {
      console.warn('Tiedoston luku epäonnistui, haetaan fetchillä', e);
    }
  }
  const vastaus = await fetch(DB_URL, { cache: 'no-store' });
  if (!vastaus.ok) throw new Error(`db.json: HTTP ${vastaus.status}`);
  const data = await vastaus.json();
  return korjaaLajit(data.ajat ?? []);
}

/* ---------- Kirjoittaminen ---------- */
export function voiKirjoittaa() {
  return Boolean(handle && kirjoitus);
}
export async function tallenna(ajat) {
  if (!voiKirjoittaa()) {
    naytaIlmoitus('Paina ensin yläreunan painiketta "Yhdistä db.json" ja valitse tiedosto.');
    throw new Error('EI_YHTEYTTA');
  }
  const kirjoittaja = await handle.createWritable();
  await kirjoittaja.write(JSON.stringify({ ajat }, null, 2) + '\n');
  await kirjoittaja.close();
}

/* ---------- Yhdistä db.json -painike ---------- */
function paivitaNappi(nappi) {
  nappi.classList.toggle('yhdistetty', voiKirjoittaa());
  if (voiKirjoittaa()) nappi.textContent = 'db.json yhdistetty';
  else if (handle) nappi.textContent = 'Salli db.json:n muokkaus';
  else nappi.textContent = 'Yhdistä db.json';
}

async function varmistaTiedosto(h) {
  // Tarkistaa, että valittu tiedosto on kelvollinen db.json
  const teksti = await (await h.getFile()).text();
  const data = JSON.parse(teksti);
  if (!Array.isArray(data.ajat)) throw new Error('Tiedostosta puuttuu "ajat"-taulukko');
}

export function alustaDb(paivita) {
  const nappi = document.getElementById('db-yhteys');
  if (!nappi) return;

  if (!('showOpenFilePicker' in window) || !window.isSecureContext) {
    nappi.disabled = true;
    nappi.textContent = 'Vain luku';
    nappi.title = !window.isSecureContext
      ? 'Avaa sivu osoitteesta http://localhost (Live Server), ei tiedostona.'
      : 'Selaimesi ei tue tiedostoon kirjoittamista. Käytä Chromea tai Edgeä.';
    return;
  }

  // Kuuntelija lisätään heti ja synchronisesti, jotta painike ei ole koskaan "kuollut"
  nappi.addEventListener('click', async () => {
    try {
      let tehty = false;
      if (handle && !kirjoitus) {
        // Lupapyyntö suoraan klikkauksen yhteydessä
        try {
          kirjoitus = (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
          tehty = true;
        } catch (e) {
          console.warn('Tallennettu tiedosto ei kelpaa, valitaan uusi', e);
          handle = null;
          kirjoitus = false;
          idbDelete(KEY).catch(() => {});
        }
      }
      if (!tehty) {
        const [uusi] = await window.showOpenFilePicker({
          types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
          multiple: false,
        });
        const lupa = await uusi.requestPermission({ mode: 'readwrite' });
        if (lupa !== 'granted') {
          naytaIlmoitus('Muokkauslupaa ei annettu.');
          return;
        }
        await varmistaTiedosto(uusi);
        handle = uusi;
        kirjoitus = true;
        idbSet(KEY, handle).catch((e) => console.warn('Valintaa ei voitu muistaa', e));
      }
      paivitaNappi(nappi);
      if (voiKirjoittaa()) {
        naytaIlmoitus('db.json yhdistetty. Muutokset tallentuvat tiedostoon.');
        await paivita?.();
      } else {
        naytaIlmoitus('Muokkauslupaa ei annettu.');
      }
    } catch (e) {
      if (e.name === 'AbortError') return; // käyttäjä peruutti
      console.error(e);
      naytaIlmoitus('Yhdistäminen epäonnistui: ' + e.message);
    }
  });

  // Aiemmin valitun tiedoston palautus taustalla
  (async () => {
    try {
      const tallennettu = await idbGet(KEY);
      if (tallennettu) {
        handle = tallennettu;
        kirjoitus = (await handle.queryPermission({ mode: 'readwrite' })) === 'granted';
        paivitaNappi(nappi);
        if (kirjoitus) await paivita?.();
      }
    } catch (e) {
      console.warn('Tallennetun tiedoston palautus epäonnistui', e);
      handle = null;
      kirjoitus = false;
    }
  })();
}
