// Navigointi: napit pysyvät rivissä niin kauan kuin ne mahtuvat.
// Kun tila loppuu, html-elementille tulee luokka "kompakti" ja napit siirtyvät hampurilaisvalikkoon.
const juuri = document.documentElement;
const header = document.querySelector('.site-header');
const nappi = document.querySelector('.nav-toggle');
const paneeli = document.getElementById('nav-paneeli');

if (header && nappi && paneeli) {
  const onAuki = () => nappi.getAttribute('aria-expanded') === 'true';

  const aseta = (auki) => {
    paneeli.classList.toggle('auki', auki);
    nappi.setAttribute('aria-expanded', String(auki));
    nappi.setAttribute('aria-label', auki ? 'Sulje valikko' : 'Avaa valikko');
  };

  // Mittaa rivinäkymän: jos headerin sisältö ylittää sen leveyden, napit eivät mahdu riviin.
  // Luokka poistetaan ja asetetaan samassa tahdissa, joten välitilaa ei piirretä ruudulle.
  const mittaa = () => {
    juuri.classList.remove('kompakti');
    const mahtuu = header.scrollWidth <= header.clientWidth;
    juuri.classList.toggle('kompakti', !mahtuu);
    if (mahtuu) aseta(false);
  };

  let odottaa = false;
  const mittaaMyohemmin = () => {
    if (odottaa) return;
    odottaa = true;
    requestAnimationFrame(() => {
      odottaa = false;
      mittaa();
    });
  };

  mittaa();
  window.addEventListener('resize', mittaaMyohemmin);
  document.fonts?.ready.then(mittaaMyohemmin);

  nappi.addEventListener('click', () => aseta(!onAuki()));

  // Escape sulkee valikon ja palauttaa kohdistuksen painikkeeseen
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && onAuki()) {
      aseta(false);
      nappi.focus();
    }
  });

  // Klikkaus headerin ulkopuolelle sulkee valikon
  document.addEventListener('click', (e) => {
    if (onAuki() && !e.target.closest('.site-header')) aseta(false);
  });
}
