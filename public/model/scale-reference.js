/* FINITE — SCALE reference dataset (§13–18, §114, §132, §148).
 *
 * A versioned, static set of reference measurements spanning ~42 orders
 * of magnitude, from an atomic nucleus to the observable universe. These
 * are STATIC SCIENTIFIC REFERENCE data (§82): stable published values
 * that ship with the app and carry their sources, not live feeds.
 *
 * Honesty rules, per §114:
 *  · Atoms, cells and galaxies have no hard edge. Each entry states which
 *    measure is shown (charge radius, van der Waals radius, mean diameter,
 *    commonly cited span) rather than pretending to a crisp boundary.
 *  · Values are given to the precision the source supports, no more.
 *  · The dataset never claims a person's own height — that value comes
 *    from the profile, is labelled USER PROVIDED, and lives outside this
 *    file.
 */
(function (global) {
  'use strict';

  var LY = 9.4607e15; /* IAU light-year, metres */

  function src(org, dataset, url) { return { org: org, dataset: dataset, url: url }; }

  /* kind: 'inward' | 'human' | 'outward' — which direction of the zoom
     the entry belongs to. metres is the canonical value; exp is derived. */
  var ENTRIES = [
    { id: 'proton', label: 'Proton', metres: 8.41e-16, kind: 'inward',
      measure: 'Root-mean-square charge radius ≈ 8.41 × 10⁻¹⁶ m',
      note: 'A proton has no surface; the charge radius is the standard size measure.',
      source: src('NIST', 'CODATA — proton rms charge radius', 'https://physics.nist.gov/cgi-bin/cuu/Value?rp') },
    { id: 'hydrogen', label: 'Hydrogen atom', metres: 1.06e-10, kind: 'inward',
      measure: 'Twice the Bohr radius (5.29 × 10⁻¹¹ m)',
      note: 'Electron clouds have no edge; the Bohr radius is the reference scale.',
      source: src('NIST', 'CODATA — Bohr radius', 'https://physics.nist.gov/cgi-bin/cuu/Value?bohrrada0') },
    { id: 'water', label: 'Water molecule', metres: 2.75e-10, kind: 'inward',
      measure: 'Commonly cited effective diameter ≈ 0.275 nm',
      note: 'Molecular “size” depends on the measure used; this is the conventional value.',
      source: src('RCSB Protein Data Bank', 'PDB-101 educational resources', 'https://pdb101.rcsb.org/') },
    { id: 'dna', label: 'DNA double helix', metres: 2e-9, kind: 'inward',
      measure: 'Helix width ≈ 2 nm',
      note: 'Width of the double helix, not its length — uncoiled, one cell’s DNA is metres long.',
      source: src('RCSB Protein Data Bank', 'PDB-101 — DNA', 'https://pdb101.rcsb.org/motm/23') },
    { id: 'redcell', label: 'Red blood cell', metres: 7.5e-6, kind: 'inward',
      measure: 'Typical diameter ≈ 7.5 µm',
      note: 'A standard hematology reference figure; real cells vary.',
      source: src('National Cancer Institute', 'SEER Training Modules — blood cells', 'https://training.seer.cancer.gov/anatomy/cardiovascular/blood/classification.html') },
    { id: 'hair', label: 'Human hair', metres: 7e-5, kind: 'inward',
      measure: 'Width, shown at 70 µm',
      note: 'Published range is roughly 17–180 µm; 70 µm is a representative middle.',
      source: src('NIST', 'Forensic fiber/hair reference literature', 'https://www.nist.gov/') },

    { id: 'you', label: 'You', metres: 1.7, kind: 'human',
      measure: 'Human height',
      note: 'Anchored to your own height when you have entered one; otherwise a 1.70 m reference figure.',
      source: src('Finite', 'Your details, or a 1.70 m reference figure', null) },

    { id: 'eiffel', label: 'Eiffel Tower', metres: 330, kind: 'outward',
      measure: 'Height including antennas',
      note: null,
      source: src('Société d’Exploitation de la tour Eiffel', 'Official figures', 'https://www.toureiffel.paris/en/the-monument/key-figures') },
    { id: 'everest', label: 'Mount Everest', metres: 8849, kind: 'outward',
      measure: 'Summit elevation above sea level (8,848.86 m, 2020 joint survey)',
      note: null,
      source: src('Government of Nepal / China joint survey (2020)', 'Announced revised elevation', 'https://www.nationalgeographic.com/science/article/mount-everest-height-new-measurement') },
    { id: 'earth', label: 'Earth', metres: 1.2742e7, kind: 'outward',
      measure: 'Mean diameter (volumetric mean radius 6,371 km)',
      note: 'Earth is not a perfect sphere; the mean diameter is the standard figure.',
      source: src('NASA', 'NSSDC Earth Fact Sheet', 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html') },
    { id: 'earthmoon', label: 'Earth to Moon', metres: 3.844e8, kind: 'outward',
      measure: 'Mean distance (semi-major axis 384,400 km)',
      note: 'The Moon’s distance varies by about ±6% over an orbit.',
      source: src('NASA', 'NSSDC Moon Fact Sheet', 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html') },
    { id: 'sun', label: 'The Sun', metres: 1.3914e9, kind: 'outward',
      measure: 'Diameter (volumetric mean radius 695,700 km)',
      note: null,
      source: src('NASA', 'NSSDC Sun Fact Sheet', 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html') },
    { id: 'au', label: 'Earth to Sun', metres: 1.495978707e11, kind: 'outward',
      measure: 'One astronomical unit (exact IAU definition)',
      note: null,
      source: src('International Astronomical Union', 'IAU 2012 Resolution B2 — the astronomical unit', 'https://www.iau.org/static/resolutions/IAU2012_English.pdf') },
    { id: 'solarsystem', label: 'Neptune’s orbit', metres: 9.0e12, kind: 'outward',
      measure: 'Approximate diameter (Neptune orbits ≈ 30.1 AU out)',
      note: 'The solar system has no wall; Neptune’s orbit is a conventional marker, far inside the Oort cloud.',
      source: src('NASA', 'NSSDC Neptune Fact Sheet', 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/neptunefact.html') },
    { id: 'lightyear', label: 'One light-year', metres: LY, kind: 'outward',
      measure: 'Distance light travels in one Julian year (IAU)',
      note: null,
      source: src('International Astronomical Union', 'IAU — measuring the universe', 'https://www.iau.org/public/themes/measuring/') },
    { id: 'proxima', label: 'To Proxima Centauri', metres: 4.017e16, kind: 'outward',
      measure: 'Distance to the nearest star beyond the Sun (≈ 4.25 light-years)',
      note: null,
      source: src('NASA', 'Exoplanet exploration — Proxima Centauri', 'https://science.nasa.gov/exoplanet-catalog/proxima-centauri-b/') },
    { id: 'milkyway', label: 'The Milky Way', metres: 9.5e20, kind: 'outward',
      measure: 'Commonly cited stellar-disk diameter ≈ 100,000 light-years',
      note: 'Galaxies have no edge; this is the conventional bright-disk span.',
      source: src('NASA', 'Imagine the Universe — the Milky Way', 'https://imagine.gsfc.nasa.gov/science/objects/milkyway1.html') },
    { id: 'andromeda', label: 'To Andromeda', metres: 2.37e22, kind: 'outward',
      measure: 'Distance to the nearest large galaxy (≈ 2.5 million light-years)',
      note: null,
      source: src('NASA', 'Hubble — Andromeda (M31)', 'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31/') },
    { id: 'universe', label: 'Observable universe', metres: 8.8e26, kind: 'outward',
      measure: 'Comoving diameter ≈ 93 billion light-years',
      note: 'The observable universe is a horizon, not an object — what light has had time to reach us from.',
      source: src('NASA', 'WMAP — universe content and size', 'https://map.gsfc.nasa.gov/universe/') }
  ];

  ENTRIES.forEach(function (e) { e.exp = Math.log10(e.metres); });
  ENTRIES.sort(function (a, b) { return a.metres - b.metres; });

  var MIN_EXP = -16, MAX_EXP = 27;

  function atExp(exp) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < ENTRIES.length; i++) {
      var d = Math.abs(ENTRIES[i].exp - exp);
      if (d < bestD) { bestD = d; best = ENTRIES[i]; }
    }
    return best;
  }
  function neighbours(id) {
    var i = ENTRIES.findIndex(function (e) { return e.id === id; });
    return {
      smaller: i > 0 ? ENTRIES[i - 1] : null,
      larger: i >= 0 && i < ENTRIES.length - 1 ? ENTRIES[i + 1] : null
    };
  }

  global.FiniteScaleRef = {
    datasetVersion: '1.0',
    reviewed: '2026-08',
    minExp: MIN_EXP,
    maxExp: MAX_EXP,
    entries: ENTRIES,
    atExp: atExp,
    neighbours: neighbours,
    caveat: 'Scale models simplify shape while preserving order of magnitude. Several of these objects — atoms, galaxies, the observable universe — have no hard edge, and each entry names the measure actually shown.'
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* CommonJS bridge so the node test suites exercise the same object the page loads. */
if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).FiniteScaleRef;
