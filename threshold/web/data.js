'use strict';
/* Threshold: reference data. Palettes, option lists, symbol notes and
   starting designs. Plain objects: edit or append freely. */
(() => {
const T = window.T = window.T || {};

/* Colour palettes for the artwork (not the app's own chrome).
   skySol / skyLuna: sky colour at the solar and lunar ends of the polarity slider.
   art: true makes the palette line-art only (no fills), for tracing. */
T.PALETTES = [
  { id: 'lapis', name: 'Lapis and gold', skySol: '#1f418f', skyLuna: '#0a1433', stone: '#22306a', leaf: '#17245a',
    line: '#f1dfa8', sol: '#f2b632', luna: '#dfe3ee', inner: '#050a1e', glow: '#fff1c4', star: '#fff4d6', guide: '#ff6b4a' },
  { id: 'saffron', name: 'Saffron temple', skySol: '#e3821f', skyLuna: '#6e2410', stone: '#b9542a', leaf: '#82361a',
    line: '#2a1206', sol: '#ffd23f', luna: '#fff3e0', inner: '#2b0f06', glow: '#fff0b8', star: '#fff6dc', guide: '#1356a0' },
  { id: 'peacock', name: 'Peacock', skySol: '#127070', skyLuna: '#062630', stone: '#0d4b54', leaf: '#093a43',
    line: '#ecdcab', sol: '#e9b949', luna: '#c3e8e4', inner: '#021317', glow: '#d9fff6', star: '#f0fff9', guide: '#ff5d8f' },
  { id: 'rubedo', name: 'Rubedo', skySol: '#901d14', skyLuna: '#3a090e', stone: '#6a1418', leaf: '#4a0d11',
    line: '#f6d69a', sol: '#ffc23d', luna: '#f3e6e0', inner: '#1a0306', glow: '#ffe3a3', star: '#ffe9c2', guide: '#ffffff' },
  { id: 'nigredo', name: 'Nigredo', skySol: '#2b2521', skyLuna: '#0b0a0c', stone: '#1d1b1f', leaf: '#141216',
    line: '#efe6d6', sol: '#e9c46a', luna: '#cfd3dc', inner: '#000000', glow: '#f5ead0', star: '#f3ecdc', guide: '#e4572e' },
  { id: 'albedo', name: 'Albedo', skySol: '#f4f1ea', skyLuna: '#d8dce4', stone: '#e7e3da', leaf: '#d3cec4',
    line: '#26262c', sol: '#cf9b25', luna: '#8a93a6', inner: '#ffffff', glow: '#ffffff', star: '#3e4350', guide: '#d23c3c' },
  { id: 'vellum', name: 'Ink on paper', art: true, skySol: '#ffffff', skyLuna: '#ffffff', stone: '#ffffff', leaf: '#ffffff',
    line: '#111111', sol: '#ffffff', luna: '#ffffff', inner: '#ffffff', glow: '#ffffff', star: '#111111', guide: '#e4002b' },
  { id: 'chalk', name: 'Chalk on slate', art: true, skySol: '#1d2023', skyLuna: '#1d2023', stone: '#1d2023', leaf: '#1d2023',
    line: '#f2f2ee', sol: '#1d2023', luna: '#1d2023', inner: '#1d2023', glow: '#1d2023', star: '#f2f2ee', guide: '#ffb000' }
];

T.ARCHES = [
  ['flat', 'Lintel'], ['round', 'Round'], ['pointed', 'Pointed'], ['lancet', 'Lancet'],
  ['horseshoe', 'Horseshoe'], ['ogee', 'Ogee'], ['trefoil', 'Trefoil'], ['gable', 'Gable'],
  ['stepped', 'Stepped'], ['keyhole', 'Keyhole'], ['moongate', 'Moon gate'], ['vesica', 'Mandorla']
];

T.SYMBOLS = [
  ['sun', 'Sun'], ['moon', 'Moon'], ['conj', 'Sun in moon'], ['eclipse', 'Eclipse'],
  ['star', 'Star'], ['shatkona', 'Shatkona'], ['sriyantra', 'Sri Yantra'], ['lotus', 'Lotus'],
  ['taijitu', 'Yin yang'], ['tomoe', 'Tadpoles'], ['spiral', 'Twin spiral'], ['ouroboros', 'Ouroboros'],
  ['seed', 'Seed of life'], ['flower', 'Flower of life'], ['vesica', 'Vesica'], ['stone', 'Maier\u2019s stone'],
  ['kundli', 'Birth chart'], ['triple', 'Triple moon'], ['eye', 'Eye'], ['none', 'None']
];

T.RATIOS = { golden: 1.618034, root2: 1.414214, root3: 1.732051, double: 2, root5: 2.236068 };

T.ASPECTS = {
  portrait: { h: 1400, gy: 1130 },
  tall: { h: 1778, gy: 1450 },
  square: { h: 1000, gy: 835 }
};

/* Short readings shown in the Meaning tab. */
T.NOTES = {
  polarity: {
    sol: ['Leaning solar', 'Straight rays, gold and the active, outward pole. In many traditions the sun is the masculine light.'],
    union: ['Union', 'Straight and wavy rays alternate and gold meets silver: the door stands where the two poles meet.'],
    luna: ['Leaning lunar', 'Wavy rays, silver and the receptive, reflecting pole. In many traditions the moon is the feminine light.']
  },
  arch: {
    flat: 'Post and lintel, the oldest doorway: verticals and one horizontal. A square, earthly, measured threshold.',
    round: 'The semicircle: the dome of heaven resting on the square of the earth.',
    pointed: 'The equilateral pointed arch is drawn from two circles that pass through each other\u2019s centres, the vesica construction. Rising and aspiring.',
    lancet: 'A tall, narrow pointed arch drawn from circles wider than the door. All upward reach.',
    horseshoe: 'The horseshoe arch holds more than half a circle, so the curve closes round the space like a cup.',
    ogee: 'The ogee joins a convex curve to a concave one, an S that flips at the apex: a flame shape where opposites meet in a point.',
    trefoil: 'Three lobes: the number three, as in creation, preservation and dissolution, or the triple moon.',
    gable: 'The upward triangle: fire, the active pole, the mountain.',
    stepped: 'Stepped corbels, as on ziggurats and temple towers: a stair between earth and sky.',
    keyhole: 'A circle over a flared opening: the key and the lock, the head over the body.',
    moongate: 'The full circle of the moon gate: the unbroken cycle, the whole.',
    vesica: 'The mandorla, where two equal circles overlap: the gate of birth, where two become a third.'
  },
  symbol: {
    sun: 'Sol: gold, day, the radiant active principle. Old sun emblems often alternate straight and wavy rays; here the polarity slider decides which.',
    moon: 'Luna: silver, night, reflected light, tides and cycles. Western traditions mostly make the moon feminine, though in Hindu myth Chandra is a god, and Japan\u2019s sun, Amaterasu, is a goddess.',
    conj: 'Coniunctio: the alchemists\u2019 wedding of sun and moon, king and queen, which gives birth to the Rebis, the \u201cdouble thing\u201d.',
    eclipse: 'In Hindu myth the serpent-demon Rahu swallows the sun or the moon, and the eclipse lasts until it slips out through his severed throat.',
    star: 'A star polygon drawn as one unbroken line where the point count allows.',
    shatkona: 'Shatkona: the upward triangle of Shiva (fire, masculine) laced with the downward triangle of Shakti (water, feminine). The same figure is the Seal of Solomon and the Star of David.',
    sriyantra: 'Sri Yantra: four upward triangles of Shiva and five downward triangles of Shakti interlock round a central point, the bindu, inside lotus petals and a square with four gates. Drawn here in a simplified form.',
    lotus: 'Lotus (padma): rooted in mud, opening in light. The seat of the gods and the flower of each chakra.',
    taijitu: 'Yin and yang: two tadpole shapes swimming round each other, each carrying a seed of the other, so neither pole is ever pure.',
    tomoe: 'Tomoe: three tadpole swirls chasing each other round a centre, a motion with no first and no last. Seen on Japanese shrine drums and roof tiles.',
    spiral: 'Twin golden spirals, gold and silver, unwinding from one centre. Each quarter turn grows by the golden ratio.',
    ouroboros: 'Ouroboros: the serpent eating its tail, from Egyptian and Greek alchemy. The end feeds the beginning.',
    seed: 'Seed of life: seven equal circles, each passing through its neighbours\u2019 centres. The flower of life grows from it.',
    flower: 'Flower of life: nineteen circles on a six-fold lattice, an ornament carved and painted since antiquity.',
    vesica: 'Vesica piscis: two equal circles, each through the other\u2019s centre. The almond where they overlap is the mandorla.',
    stone: 'From Michael Maier\u2019s Atalanta Fugiens (1617): make a circle of a man and a woman, then a square, then a triangle, then a circle, and you will have the philosophers\u2019 stone.',
    kundli: 'The North Indian birth chart (kundli): a square cut by its diagonals and an inner diamond into twelve houses. The top diamond is the first house, the ascendant.',
    triple: 'Waxing, full and waning moon: the triple moon of modern paganism, maiden, mother and crone.',
    eye: 'The open eye: witness and insight. In India the third eye sits between the brows, where the serpents of kundalini end their climb.',
    none: ''
  },
  star: {
    5: 'Five points: the pentagram, drawn in one line, often read as the four elements crowned by spirit.',
    6: 'Six points: two triangles, one rising and one falling.',
    7: 'Seven points: the seven visible planets of the old sky and the seven days named after them.',
    8: 'Eight points: the ancient star of Inanna and Ishtar, the planet Venus.',
    9: 'Nine points: the nine grahas of Indian astrology.',
    12: 'Twelve points: the twelve signs of the zodiac, the rashis.'
  },
  pillars: 'A sun pillar and a moon pillar. Temple doors from Solomon\u2019s Jachin and Boaz to the Tarot\u2019s High Priestess stand between such a pair: to go through, you pass between the opposites.',
  serpents: {
    kundalini: 'Kundalini: Ida, the cool lunar channel, and Pingala, the hot solar channel, wind up the spine and cross at the chakras. The seam where the doors meet is Sushumna, the central channel: open the doors and the way between them opens. The symbol on the doors sits at the heart chakra, Anahata, whose own sign is a six-pointed star in a lotus.',
    pillars: 'A serpent coils round each pillar. Nagas and naginis, the serpent kings and queens, often wind up the jambs of Indian temple doorways.'
  },
  band: {
    stars: 'A band of stars: the doorway framed in night sky.',
    phases: 'The moon\u2019s phases run round the frame: the month as a doorway.',
    swirls: 'Tadpole swirls swim round the frame, each one chasing the next.',
    lotus: 'Lotus petals line the frame, as on the carved door frames of Indian temples.',
    nakshatra: 'Twenty-seven marks for the nakshatras, the lunar mansions of Indian astrology: the moon lodges in one each night of its circuit.',
    nagas: 'Two nagas rise up the jambs, one gold and one silver, and meet at the crown.',
    beads: 'A string of beads, like a mala.'
  },
  lintel: {
    keystone: 'The keystone locks the arch: the last stone set, on which all the others depend.',
    navagraha: 'The nine grahas of Jyotish: Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn and the shadow planets Rahu and Ketu, the serpent\u2019s head and tail. Many Indian temple doorways carry them on the lintel.'
  },
  beyond: {
    stars: 'Beyond the door: the night sky.',
    river: 'Beyond the door, a long river runs to a far mountain. The river goddesses Ganga and Yamuna stand either side of many Indian temple doors: going in is a crossing.',
    light: 'Beyond the door: light.',
    void: 'Beyond the door: nothing yet, the dark before creation.',
    infinite: 'Beyond the door, another door: a door within a door within a door.'
  },
  floor: 'Black and white squares: day and night underfoot, so every step lands on one or the other.',
  steps: 'Steps up to the threshold: a door you rise to.',
  milky: 'The Milky Way, which India calls Akash Ganga, the Ganges of the sky.',
  wheel: {
    rashi: 'The twelve rashis, the signs of the zodiac, in a ring round the door.',
    nakshatra: 'The twenty-seven nakshatras, the lunar mansions, ringing the door.'
  },
  phases: 'An arc of nine moons, from new to full and back to new.',
  luminaries: 'Sun and moon in the upper corners, as they hang over the scene in alchemical engravings.'
};

T.NAMES = {
  kind: ['Door', 'Gate', 'Portal', 'Threshold'],
  sol: ['Golden', 'Burning', 'Noonday', 'Rising', 'Radiant'],
  union: ['Wedded', 'Twilight', 'Twofold', 'Eclipsed', 'Balanced'],
  luna: ['Silver', 'Veiled', 'Midnight', 'Tidal', 'Dreaming'],
  noun: { sun: 'Sun', moon: 'Moon', conj: 'Lights', eclipse: 'Eclipse', star: 'Star', shatkona: 'Seal',
    sriyantra: 'Yantra', lotus: 'Lotus', taijitu: 'Pair', tomoe: 'Swirl', spiral: 'Spiral', ouroboros: 'Serpent',
    seed: 'Seed', flower: 'Flower', vesica: 'Mandorla', stone: 'Stone', kundli: 'Houses', triple: 'Moons', eye: 'Eye' },
  beyond: { stars: 'Night', river: 'River', light: 'Dawn', void: 'Abyss', infinite: 'Mirror' }
};

T.DEFAULT = {
  v: 1, name: '', nameLocked: false, seed: 7,
  polarity: 0.5, sunLeft: true,
  arch: 'pointed', ratio: 'golden', size: 1, frames: 3, band: 'stars', lintel: 'keystone',
  pillars: true, serpents: 'kundalini', leaves: 'panels', open: 0.22, steps: 3, floor: true, beyond: 'stars',
  crown: 'conj', heart: 'shatkona', points: 7, rays: 24,
  stars: 0.6, constellations: true, milky: false, luminaries: true, phases: true, wheel: 'none',
  guides: { axis: false, golden: false, vesica: false, lattice: false, thirds: false }, guideAlpha: 0.75,
  palette: 'lapis', art: false, weight: 1, aspect: 'portrait'
};

/* Starting points in the Saved tab. Each overrides the defaults. */
T.PRESETS = [
  { name: 'The Gate of the Wedded Lights', state: {} },
  { name: 'The Moon Gate of the Long River', state: {
    arch: 'moongate', polarity: 0.82, frames: 2, band: 'lotus', lintel: 'none', pillars: false, serpents: 'none',
    leaves: 'none', beyond: 'river', crown: 'triple', heart: 'none', rays: 0, steps: 2, floor: false,
    milky: true, phases: false, luminaries: false, palette: 'peacock', seed: 21 } },
  { name: 'The Temple Door of the Nine Grahas', state: {
    arch: 'trefoil', ratio: 'root3', polarity: 0.5, frames: 4, band: 'swirls', lintel: 'navagraha',
    serpents: 'pillars', leaves: 'studs', open: 0.55, beyond: 'river', crown: 'sriyantra', heart: 'lotus',
    rays: 32, wheel: 'nakshatra', phases: false, palette: 'saffron', seed: 5 } },
  { name: 'The Portal of the Burning Sun', state: {
    arch: 'gable', ratio: 'double', polarity: 0.06, frames: 5, band: 'beads', lintel: 'none', serpents: 'none',
    leaves: 'panels', open: 0, crown: 'sun', heart: 'star', points: 5, rays: 40, phases: false,
    wheel: 'rashi', palette: 'rubedo', seed: 3 } },
  { name: 'The Door of the Serpent Swirl', state: {
    arch: 'horseshoe', ratio: 'root2', polarity: 0.66, frames: 3, band: 'nagas', lintel: 'keystone',
    pillars: false, serpents: 'kundalini', leaves: 'plain', open: 0.1, beyond: 'infinite', crown: 'ouroboros',
    heart: 'tomoe', rays: 18, milky: true, phases: true, palette: 'nigredo', seed: 13 } },
  { name: 'Tracing sheet', state: {
    arch: 'pointed', frames: 3, band: 'none', lintel: 'keystone', serpents: 'none', leaves: 'plain', open: 0,
    crown: 'vesica', heart: 'seed', rays: 0, stars: 0, constellations: false, luminaries: false, phases: false,
    floor: false, steps: 2, palette: 'vellum', art: true,
    guides: { axis: true, golden: true, vesica: true, lattice: false, thirds: false } } }
];
})();
