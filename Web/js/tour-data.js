// Landmark tours (tour-play.js): short routes through the town's landmarks, followed by the GPS route from stop to
// stop, with a fact shown at each. Each stop is an id in city-config.js's TELEPORT_LOCATIONS (the viewpoint the route
// leads to, each chosen for a clear view of its model) and, for its name and where it stands, LANDMARKS; a stop that
// isn't a landmark (Main Street) gives its own `name`. A stop that can't be found is left out of its tour, with a line
// in the log.
//
// `travel` is a hint shown in the Tours menu; any way of getting around counts. Facts are one or two short sentences,
// from the landmark modules' own notes (campus-landmarks.js, more-landmarks.js, cascades.js, burton-bells.js) where
// they have them.
export const TOURS = [
  {
    id: 'campus',
    name: 'Central Campus',
    travel: 'On foot',
    stops: [
      { id: 'union', fact: 'Built in 1919 in Collegiate Gothic brick and limestone. John F. Kennedy proposed what became the Peace Corps from its steps in 1960.' },
      { id: 'umma', fact: 'The museum\'s home is Alumni Memorial Hall, built in 1910 behind its Ionic colonnade; the glass Frankel Wing was added in 2009.' },
      { id: 'diag', fact: 'Hatcher Graduate Library\'s 1920 front faces the Diag. Legend says stepping on the bronze block M before your first exam means you\'ll fail it.' },
      { id: 'league', fact: 'Opened in 1929 as a social centre for the university\'s women, the counterpart to the then men-only Michigan Union.' },
      { id: 'burton', fact: 'Albert Kahn\'s 1936 tower stands 192 ft tall and holds the Charles Baird Carillon, whose 12-ton bourdon bell strikes the hours.' },
      { id: 'rackham', fact: 'The graduate school\'s 1938 Art Deco home: limestone on a granite base, with bronze windows set deep between fluted piers.' },
      { id: 'hill', fact: 'Albert Kahn designed Hill Auditorium, opened in 1913 and famous for its acoustics.' },
      { id: 'nickels', fact: 'Built from 1915 to 1918 as a glass-roofed shopping arcade running from State Street through to Maynard.' }
    ]
  },
  {
    id: 'downtown',
    name: 'Downtown & Kerrytown',
    travel: 'On foot or by bike',
    stops: [
      { id: 'mainst', name: 'Main Street', fact: 'Ann Arbor was founded in 1824 by John Allen and Elisha Rumsey, who named it for their wives, both named Ann.' },
      { id: 'library', fact: 'The downtown branch of the Ann Arbor District Library, which lends telescopes, tools and musical instruments as well as books.' },
      { id: 'graffiti', fact: 'Anyone may paint here, so the alley beside the Michigan Theater changes layer by layer, week by week.' },
      { id: 'market', fact: 'The Farmers Market has run since 1919; its long open sheds fill with stalls on Wednesdays and Saturdays.' },
      { id: 'kerrytown', fact: 'Three old brick buildings round a courtyard hold Kerrytown\'s shops, and its belfry houses the Kerrytown Chime.' },
      { id: 'gandy', fact: 'The Michigan Central\'s 1886 depot in fieldstone and red sandstone, now a restaurant named for the railroad\'s track workers.' },
      { id: 'amtrak', fact: 'Amtrak\'s Wolverine trains stop here on their runs between Chicago and Detroit.' },
      { id: 'cascades', fact: 'Rebuilt in 2012 from the old millrace beside Argo Dam: nine drops of about a foot each, made for paddlers and tubers.' }
    ]
  },
  {
    id: 'river',
    name: 'Huron River',
    travel: 'By bike',
    stops: [
      { id: 'cascades', fact: 'Paddlers and tubers ride the Cascades\' nine drops from Argo Pond down to the Huron below the dam.' },
      { id: 'arb', fact: 'Nichols Arboretum\'s Peony Garden holds one of North America\'s largest collections of heirloom peonies, in bloom in late May and June.' },
      { id: 'gallup', fact: 'Gallup Park\'s livery rents canoes, kayaks and pedal boats, and the Border to Border Trail runs through the park.' }
    ]
  }
];
