import {
  alustaDb, lueKaikki, tallenna, naytaIlmoitus, parsiAika, seuraavaId, matkaSallittu, yhdistaMatkarajoitus,
} from './db.js';

const lomake = document.getElementById('lisayslomake');
lomake.elements.pvm.value = new Date().toISOString().slice(0, 10);
const paivitaMatkat = yhdistaMatkarajoitus(lomake.elements.laji, lomake.elements.matka);

lomake.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = lomake.elements;
  const aika = parsiAika(f.aika.value);
  if (aika === null) {
    naytaIlmoitus('Aika on virheellinen. Käytä muotoa 27.42 tai 1:05.32.');
    return;
  }
  if (!matkaSallittu(f.laji.value, f.matka.value)) {
    naytaIlmoitus(`Lajia ${f.laji.value} ei voi uida matkalla ${f.matka.value} m.`);
    return;
  }
  try {
    const ajat = await lueKaikki();
    ajat.push({
      id: seuraavaId(ajat),
      uimari: f.uimari.value.trim(),
      syntymavuosi: Number(f.syntymavuosi.value),
      seura: f.seura.value.trim(),
      kilpailu: f.kilpailu.value.trim(),
      pvm: f.pvm.value,
      laji: f.laji.value,
      matka: Number(f.matka.value),
      allas: Number(f.allas.value),
      aika,
    });
    await tallenna(ajat);
    lomake.reset();
    paivitaMatkat();
    f.pvm.value = new Date().toISOString().slice(0, 10);
    naytaIlmoitus('Aika tallennettu.');
  } catch (err) {
    if (err.message !== 'EI_YHTEYTTA') naytaIlmoitus('Tallennus epäonnistui: ' + err.message);
  }
});

alustaDb();
