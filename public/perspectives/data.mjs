export const YEAR_DAYS = 365.2425;
export const YEAR_SECONDS = YEAR_DAYS * 86400;
export const C = 299792458;
// Light-years use the Julian year; everyday scenarios use the mean Gregorian year.
export const LIGHT_YEAR = C * 365.25 * 86400;
export const AU = 149597870700;
export const SUN_DIAMETER = 1391400000;
export const LENSES = [
  {id:'all',label:'All perspectives',number:'00',question:'A wider view'},
  {id:'space',label:'Size & space',number:'01',question:'From a proton to the universe'},
  {id:'time',label:'Time & life',number:'02',question:'A lifetime, counted'},
  {id:'money',label:'Money & value',number:'03',question:'The real cost of things'},
  {id:'attention',label:'Attention & habits',number:'04',question:'Where the days go'},
  {id:'people',label:'People & connection',number:'05',question:'Time shared with others'},
  {id:'world',label:'Body & planet',number:'06',question:'What moves through us'}
];
export const SCALE = [
  {id:'proton',name:'A proton',value:1.68e-15,unit:'1.68 femtometres',caption:'Charge diameter, approximately',line:'At this scale, even an atom is mostly distance.',note:'Twice the approximate 0.84 fm RMS charge radius; a proton has no hard surface.',source:'https://physics.nist.gov/cuu/Constants/Table/allascii.txt'},
  {id:'hydrogen',name:'A hydrogen atom',value:1.06e-10,unit:'106 picometres',caption:'Approximate characteristic diameter',line:'The everyday world is built from things we will never see with our eyes.',note:'Twice the Bohr radius is a characteristic size, not a sharp atomic boundary.',source:'https://physics.nist.gov/cuu/Constants/Table/allascii.txt'},
  {id:'dna',name:'The DNA double helix',value:2e-9,unit:'2 nanometres',caption:'Approximate width',line:'Instructions for a body, written on a molecular thread.',source:'https://www.nih.gov/sites/default/files/research-training/nanotechnology-brochure.pdf'},
  {id:'redcell',name:'A red blood cell',value:8e-6,unit:'8 micrometres',caption:'Representative diameter',line:'A whole working world travels through a capillary.',source:'https://pmc.ncbi.nlm.nih.gov/articles/PMC9283769/'},
  {id:'hair',name:'A strand of hair',value:5e-5,unit:'50 micrometres',caption:'Illustrative thickness; varies widely',line:'Something almost too fine to notice is enormous from another point of view.',note:'An illustrative order of magnitude, not a measured standard. Hair thickness differs from person to person and along a single strand.',source:null},
  {id:'you',name:'A human being',value:1.7,unit:'1.70 metres',caption:'Reference height · adjust your baseline to personalize',line:'This is where we begin. One person, in one place, at one moment.',source:null},
  {id:'eiffel',name:'The Eiffel Tower',value:330,unit:'330 metres',caption:'Height including its antenna',line:'A structure that fills a skyline fits in a single thought.',source:'https://www.toureiffel.paris/en/the-monument/key-figures'},
  {id:'everest',name:'Mount Everest',value:8848.86,unit:'8.85 kilometres',caption:'Summit elevation above sea level',line:'Even our highest summit is a small detail on a planet.',source:'https://giwmscdntwo.gov.np/media/pdf_upload/Mountaineering%20Fact%20and%20Figure%202023_aolusdr.pdf'},
  {id:'earth',name:'Earth',value:1.2742e7,unit:'12,742 kilometres',caption:'Earth’s mean diameter',line:'Every place you have ever been is here.',source:'https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html'},
  {id:'earthmoon',name:'The Moon’s distance',value:3.844e8,unit:'384,400 kilometres',caption:'Average centre-to-centre distance',line:'Moonlight is already a little over a second old when it reaches us.',source:'https://science.nasa.gov/moon/facts/'},
  {id:'sun',name:'The Sun',value:SUN_DIAMETER,unit:'1.39 million kilometres',caption:'Approximate diameter',line:'A million Earths could fit inside the star that makes our days.',source:'https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html'},
  {id:'au',name:'One astronomical unit',value:AU,unit:'149.6 million kilometres',caption:'Sun–Earth distance reference',line:'Sunlight takes about eight minutes to cross this space.',source:'https://science.nasa.gov/universe/glossary/'},
  {id:'solarsystem',name:'Neptune’s orbit',value:8.996e12,unit:'9 trillion metres',caption:'Approximate orbit diameter',line:'Our planetary neighbourhood begins to look like one small system.',source:'https://science.nasa.gov/neptune/facts/'},
  {id:'lightyear',name:'One light-year',value:LIGHT_YEAR,unit:'9.46 trillion kilometres',caption:'Distance light travels in one Julian year',line:'A year of travel for the fastest signal in the universe.',source:'https://science.nasa.gov/exoplanets/what-is-a-light-year/'},
  {id:'proxima',name:'The nearest star beyond the Sun',value:4.25*LIGHT_YEAR,unit:'4.25 light-years',caption:'Approximate distance to Proxima Centauri',line:'Even our nearest stellar neighbour is years away by light.',source:'https://science.nasa.gov/exoplanets/other-stars-other-worlds/our-nearest-celestial-neighbor-an-exotic-3-star-system/'},
  {id:'milkyway',name:'The Milky Way',value:1e5*LIGHT_YEAR,unit:'100,000 light-years',caption:'Approximate stellar disc diameter',line:'Our star is one of billions. Our address is a galaxy.',source:'https://www.nasa.gov/science-research/astrophysics/how-big-is-space-we-asked-a-nasa-expert-episode-61/'},
  {id:'andromeda',name:'Andromeda’s distance',value:2.5e6*LIGHT_YEAR,unit:'2.5 million light-years',caption:'Approximate distance from Earth',line:'The light arriving now began its journey before our species existed.',source:'https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31/'},
  {id:'universe',name:'The observable universe',value:92e9*LIGHT_YEAR,unit:'92 billion light-years',caption:'Approximate present-day diameter',line:'The limit of our view is not necessarily the limit of what exists.',note:'The present-day observable diameter exceeds 2 × age × light speed because space expands.',source:'https://www.nasa.gov/science-research/astrophysics/how-big-is-space-we-asked-a-nasa-expert-episode-61/'}
];
export const MODELS = [
  ['life-weeks','time','Your life in weeks','A lifetime, made countable.','weeks','A dot for every week, up to an age you choose.'],
  ['day','time','The shape of a day','Twenty-four hours. Many lives inside.','day','See how work, sleep, and everything else share the same day.'],
  ['cosmic-calendar','time','The cosmic calendar','13.8 billion years. One calendar.','calendar','Compress the history of the universe into a single year.'],
  ['deep-time','time','A second, a civilisation','Duration beyond intuition.','time','Move from a heartbeat to the age of the universe.'],
  ['seasons','time','Summers, counted','Count the returns, not just the years.','seasons','Count a recurring moment across a chosen span.'],
  ['earth-clock','time','Earth in a day','Our history enters very late.','earth','Put the age of Earth on a twenty-four-hour clock.'],
  ['scale','space','Powers of perspective','From a proton to everything we can see.','scale','An uninterrupted journey through about 42 orders of magnitude.'],
  ['light','space','Travelling at light speed','Distance is also a kind of time.','light','See how long light has travelled before it reaches your eyes.'],
  ['solar','space','A solar system on your street','Make the Sun small. Keep the distances honest.','solar','Shrink the Sun and see where the planets would actually be.'],
  ['human-scale','space','The world in your height','You are a unit of measurement.','human','Compare a strand of DNA, a mountain, and a planet to yourself.'],
  ['journey-distance','space','The distance in a lifetime','Small journeys add up.','journey','Translate a daily journey into a distance around the Earth.'],
  ['million-billion','money','A million. A billion.','A thousandfold difference hides in a word.','money','Count a million and a billion in seconds.'],
  ['real-cost','money','The hours behind a price','Put a price tag in units of your life.','cost','Turn any purchase into working hours using your own assumptions.'],
  ['compound','money','The shape of compounding','Small amounts. Long horizons.','compound','Growth, contributions and inflation, side by side.'],
  ['recurring','money','The quiet cost of repeating','A small purchase, again and again.','repeat','See what a repeated expense becomes over a chosen horizon.'],
  ['money-stack','money','A stack of money','A number, made physical.','stack','Build a hypothetical stack of US banknotes.'],
  ['attention','attention','Where attention goes','Minutes become parts of a life.','attention','Translate daily screen time into hours and day equivalents.'],
  ['habit','attention','A little, often','Practice, accumulated.','habit','See how a few minutes of deliberate practice accumulate.'],
  ['reading','attention','A lifetime of pages','A library hidden in a daily habit.','reading','Turn reading minutes into pages and books.'],
  ['reclaimed','attention','Make room for something','Trade a habit for an intention.','room','See what redirecting a small amount of daily time could create.'],
  ['together','people','Time together','Give connection a place on the calendar.','people','Model visits over a horizon you choose.'],
  ['shared-years','people','Where our lives overlap','Two timelines. One shared stretch.','overlap','See the years between now and two chosen age milestones.'],
  ['generations','people','A bridge through generations','Lifetimes, linked into history','generations','Count the lifetimes between you and another era.'],
  ['heartbeat','world','The rhythm of being here','A small motion, millions of times.','heart','Turn a chosen heart rate into a sense of repetition.'],
  ['breathing','world','A day of breathing','The ordinary, multiplied.','breath','A steady breath rate, counted over time.'],
  ['water','world','A lifetime of water','A daily amount becomes a landscape.','water','Translate an everyday quantity into a larger volume.'],
  ['energy','world','The energy in the everyday','A watt becomes a world of work.','energy','Compare appliance use in kilowatt-hours and human-scale equivalents.'],
  ['steps','world','Footsteps around a planet','The world arrives one step at a time.','steps','Turn a daily step count into distance across years.'],
  ['chance','world','One chance, many tries','Repetition changes possibility.','chance','See how separate chances add up.'],
  ['population','people','One person among many','Keep a single life visible.','population','Any group, as one hundred dots.']
].map(([id,lens,title,subtitle,visual,description],i)=>({id,lens,title,subtitle,visual,description,number:String(i+1).padStart(2,'0')}));
