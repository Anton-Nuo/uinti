import {
  alustaDb, lueKaikki, tallenna, naytaIlmoitus,
  parsiAika, muotoileAika, muotoilePvm, matkaSallittu, yhdistaMatkarajoitus,
} from './db.js';

const $ = (id) => document.getElementById(id);
let ajat = [];
let poistettavaId = null;

function luoElementti(tag, luokka, teksti) {
  const el = document.createElement(tag);
  if (luokka) el.className = luokka;
  if (teksti !== undefined) el.textContent = teksti;
  return el;
}

function suodataJaJarjesta() {
  const haku = $('haku').value.trim().toLowerCase();
  const laji = $('suodata-laji').value;
  const matka = $('suodata-matka').value;
  const allas = $('suodata-allas').value;
  const jarjestys = $('jarjestys').value;

  const tulos = ajat.filter((a) =>
    (!haku || a.uimari.toLowerCase().includes(haku) || a.seura.toLowerCase().includes(haku)) &&
    (!laji || a.laji === laji) &&
    (!matka || String(a.matka) === matka) &&
    (!allas || String(a.allas) === allas));

  const vertailut = {
    'pvm-desc': (a, b) => b.pvm.localeCompare(a.pvm) || b.id - a.id,
    'pvm-asc': (a, b) => a.pvm.localeCompare(b.pvm) || a.id - b.id,
    'aika-asc': (a, b) => a.aika - b.aika,
    'uimari-asc': (a, b) => a.uimari.localeCompare(b.uimari, 'fi'),
  };
  return tulos.sort(vertailut[jarjestys]);
}

function piirra() {
  const alue = $('tulokset');
  alue.replaceChildren();
  const lista = suodataJaJarjesta();
  if (lista.length === 0) {
    alue.append(luoElementti('p', '', ajat.length ? 'Ei hakua vastaavia aikoja.' : 'Aikoja ei ole vielä lisätty.'));
    return;
  }
  for (const a of lista) {
    const kortti = luoElementti('article', 'card');
    kortti.append(luoElementti('h3', '', a.uimari));
    kortti.append(luoElementti('p', 'meta', `${a.seura}, s. ${a.syntymavuosi}`));
    kortti.append(luoElementti('p', 'aika', muotoileAika(a.aika)));
    kortti.append(luoElementti('p', 'laji', `${a.laji} ${a.matka} m, ${a.allas} m allas`));
    kortti.append(luoElementti('p', 'meta', `${a.kilpailu}, ${muotoilePvm(a.pvm)}`));

    const toiminnot = luoElementti('div', 'actions');
    const muokkaa = luoElementti('button', 'btn secondary', 'Muokkaa');
    muokkaa.type = 'button';
    muokkaa.addEventListener('click', () => avaaMuokkaus(a.id));
    const poista = luoElementti('button', 'btn danger', 'Poista');
    poista.type = 'button';
    poista.addEventListener('click', () => avaaPoisto(a.id));
    toiminnot.append(muokkaa, poista);
    kortti.append(toiminnot);
    alue.append(kortti);
  }
}

async function lataa() {
  try {
    ajat = await lueKaikki();
    piirra();
  } catch (e) {
    console.error(e);
    $('tulokset').replaceChildren(luoElementti('p', '', 'Tietojen lataus epäonnistui. Varmista, että db.json on samassa kansiossa ja sivu avataan Live Serverillä.'));
  }
}

/* ---------- Muokkaus ---------- */
function avaaMuokkaus(id) {
  const a = ajat.find((x) => x.id === id);
  if (!a) return;
  const lomake = $('muokkauslomake');
  lomake.elements.id.value = a.id;
  lomake.elements.uimari.value = a.uimari;
  lomake.elements.syntymavuosi.value = a.syntymavuosi;
  lomake.elements.seura.value = a.seura;
  lomake.elements.kilpailu.value = a.kilpailu;
  lomake.elements.pvm.value = a.pvm;
  lomake.elements.laji.value = a.laji;
  paivitaMuokMatkat();
  lomake.elements.matka.value = String(a.matka);
  lomake.elements.allas.value = String(a.allas);
  lomake.elements.aika.value = muotoileAika(a.aika);
  $('muokkausdialogi').showModal();
}

$('muokkauslomake').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const aika = parsiAika(f.aika.value);
  if (aika === null) {
    naytaIlmoitus('Aika on virheellinen. Käytä muotoa 27.42 tai 1:05.32.');
    return;
  }
  if (!matkaSallittu(f.laji.value, f.matka.value)) {
    naytaIlmoitus(`Lajia ${f.laji.value} ei voi uida matkalla ${f.matka.value} m.`);
    return;
  }
  const id = Number(f.id.value);
  const uusi = {
    id,
    uimari: f.uimari.value.trim(),
    syntymavuosi: Number(f.syntymavuosi.value),
    seura: f.seura.value.trim(),
    kilpailu: f.kilpailu.value.trim(),
    pvm: f.pvm.value,
    laji: f.laji.value,
    matka: Number(f.matka.value),
    allas: Number(f.allas.value),
    aika,
  };
  const uudet = ajat.map((a) => (a.id === id ? uusi : a));
  try {
    await tallenna(uudet);
    ajat = uudet;
    $('muokkausdialogi').close();
    piirra();
    naytaIlmoitus('Muutokset tallennettu.');
  } catch (err) {
    if (err.message !== 'EI_YHTEYTTA') naytaIlmoitus('Tallennus epäonnistui: ' + err.message);
  }
});
$('peruuta-muokkaus').addEventListener('click', () => $('muokkausdialogi').close());

/* ---------- Poisto ---------- */
function avaaPoisto(id) {
  const a = ajat.find((x) => x.id === id);
  if (!a) return;
  poistettavaId = id;
  $('poistettava').textContent = `${a.uimari}, ${a.laji} ${a.matka} m (${muotoileAika(a.aika)})`;
  $('poistodialogi').showModal();
}
$('vahvista-poisto').addEventListener('click', async () => {
  const uudet = ajat.filter((a) => a.id !== poistettavaId);
  try {
    await tallenna(uudet);
    ajat = uudet;
    $('poistodialogi').close();
    piirra();
    naytaIlmoitus('Aika poistettu.');
  } catch (err) {
    $('poistodialogi').close();
    if (err.message !== 'EI_YHTEYTTA') naytaIlmoitus('Poisto epäonnistui: ' + err.message);
  }
});
$('peruuta-poisto').addEventListener('click', () => $('poistodialogi').close());

/* ---------- Suodattimet ---------- */
yhdistaMatkarajoitus($('suodata-laji'), $('suodata-matka'));
const paivitaMuokMatkat = yhdistaMatkarajoitus($('muok-laji'), $('muok-matka'));
$('haku').addEventListener('input', piirra);
for (const id of ['suodata-laji', 'suodata-matka', 'suodata-allas', 'jarjestys']) {
  $(id).addEventListener('change', piirra);
}

alustaDb(lataa);
lataa();
