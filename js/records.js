import { alustaDb, lueKaikki, muotoileAika, muotoilePvm, yhdistaMatkarajoitus } from './db.js';

const $ = (id) => document.getElementById(id);
let ajat = [];

function piirra() {
  const laji = $('ranking-laji').value;
  const matka = $('ranking-matka').value;
  const allas = $('ranking-allas').value;

  // Jokaisen uimarin paras aika valitussa lajissa, matkalla ja altaassa
  const parhaat = new Map();
  for (const a of ajat) {
    if (a.laji !== laji || String(a.matka) !== matka || String(a.allas) !== allas) continue;
    const avain = `${a.uimari.toLowerCase()}|${a.syntymavuosi}`;
    const nykyinen = parhaat.get(avain);
    if (!nykyinen || a.aika < nykyinen.aika) parhaat.set(avain, a);
  }
  const lista = [...parhaat.values()].sort((a, b) => a.aika - b.aika);

  const ol = $('ranking');
  ol.replaceChildren();
  if (lista.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'Ei aikoja valituilla rajauksilla.';
    ol.append(li);
    return;
  }
  for (const a of lista) {
    const li = document.createElement('li');
    const nimi = document.createElement('span');
    nimi.className = 'nimi';
    nimi.textContent = a.uimari;
    const tiedot = document.createElement('span');
    tiedot.className = 'meta';
    tiedot.textContent = `${a.seura}, ${a.kilpailu}, ${muotoilePvm(a.pvm)}`;
    const aika = document.createElement('strong');
    aika.className = 'aika';
    aika.textContent = muotoileAika(a.aika);
    li.append(nimi, tiedot, aika);
    ol.append(li);
  }
}

async function lataa() {
  try {
    ajat = await lueKaikki();
    piirra();
  } catch (e) {
    console.error(e);
    $('ranking').innerHTML = '<li>Tietojen lataus epäonnistui. Avaa sivu Live Serverillä.</li>';
  }
}

yhdistaMatkarajoitus($('ranking-laji'), $('ranking-matka'));
for (const id of ['ranking-laji', 'ranking-matka', 'ranking-allas']) {
  $(id).addEventListener('change', piirra);
}
alustaDb(lataa);
lataa();
