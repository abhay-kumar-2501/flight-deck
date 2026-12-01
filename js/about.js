'use strict';
/* ============================================================
   FLIGHT DECK — About / credits / licence notice
   About.html() returns the markup for the overlay; the shell
   (ui.js) decides where to show it (hangar footer, menu, CDU).
   Plain semantic HTML with an `.about` wrapper so the theme can
   style it; no inline styles and no emoji.
   ============================================================ */
const About = (() => {
  const VERSION = '1.0';
  const REPO = 'https://github.com/abhay-kumar-2501/flight-deck';
  const MODELS = [
    ['Airbus A380', 'A380', 'Ampere.K, I.Cunningham, F.Dalvi, S.Hamilton et al', 'GPL-2.0'],
    ['Airbus A350-900', 'A350XWB', 'vezza', 'GPL-2.0'],
    ['Boeing 747-400', '747-400', 'Gijs de Rooy, Jonathan Redpath, Ivan Ngeow, Markus Bulik and others', 'GPL-2.0'],
    ['Boeing 787-9', '787-9', 'Gijs de Rooy, Ivan Ngeow, Markus Bulik and others', 'GPL-2.0'],
    ['F-16 Fighting Falcon', 'f16', 'Erik Hofman, Pensacola, Martin Schmitt, Richard Harrison, Nikolai V. Chr.', 'upstream repository has no licence file'],
    ['F/A-18 Hornet', 'f18', 'Fabrice Kauffmann', 'upstream repository has no licence file']
  ];
  const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;

  function html() {
    const rows = MODELS.map(([name, repo, who, lic]) =>
      `<tr><th scope="row">${name}</th><td>${who}</td><td>${lic}</td><td>${ext('https://github.com/FGMEMBERS/' + repo, 'source')}</td></tr>`).join('');
    return `<div class="about">
  <h2>About Flight Deck</h2>
  <p class="about-lead">A ground-systems simulator for aircraft enthusiasts. Pick an aircraft, sit in a cold, dark cockpit and bring it to life: every switch is wired into a simplified live model of the electrical, pneumatic, hydraulic, fuel and engine systems, and the 3D aircraft outside moves with them.</p>

  <h3>What it is not</h3>
  <p><strong>A learning toy, not a training device.</strong> Engine and systems behaviour is a simplified model tuned by hand against publicly available figures. The procedures are simplified flows written for this simulator, not any manufacturer's checklist. Display styling follows general flight-deck conventions and is not a reproduction of any specific display. Not for real-world use.</p>
  <p class="about-disclaimer"><strong>Not affiliated with or endorsed by Airbus, Boeing, Lockheed Martin or Boeing/McDonnell Douglas.</strong> Aircraft and manufacturer names identify the aircraft being simulated and nothing more.</p>

  <h3>3D models and licence</h3>
  <p>The exterior 3D models are by FlightGear community contributors. The A380, A350, 747-400 and 787-9 models are published by their authors under the GNU General Public License, version 2 (GPL-2.0); their source files (<code>.ac.gz</code> geometry, model XML and textures) are included in this repository under <code>models/</code>, with the licence text in each aircraft folder. If you redistribute them, the GPL-2.0 terms apply. Files were copied from the FGMEMBERS mirrors on GitHub; unused files were removed and textures converted to PNG. See ${ext(REPO + '/blob/main/models/CREDITS.md', 'models/CREDITS.md')} for the full list of changes.</p>
  <table class="about-models">
    <thead><tr><th scope="col">Aircraft</th><th scope="col">Model authors</th><th scope="col">Licence</th><th scope="col">Upstream</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p>The simulator code (everything outside <code>models/</code>) is released under the MIT licence, copyright 2026 Abhay Kumar. See ${ext(REPO + '/blob/main/LICENSE', 'LICENSE')}.</p>

  <h3>Built with</h3>
  <ul>
    <li>${ext('https://threejs.org/', 'three.js')} (MIT licence) for the 3D view.</li>
    <li>${ext('https://github.com/polarsys/b612', 'B612 and B612 Mono')} by Airbus and ENAC with PolarSys (SIL Open Font License 1.1), designed for cockpit legibility.</li>
  </ul>

  <p class="about-foot">Version ${VERSION} · ${ext(REPO, 'Source on GitHub')}</p>
</div>`;
  }
  return { html, version: VERSION };
})();
