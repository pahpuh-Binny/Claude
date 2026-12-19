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

/* [id, label, group]. Groups are the headings in the symbol picker. */
T.SYMBOLS = [
  ['sun', 'Sun', 'sky'], ['moon', 'Moon', 'sky'], ['conj', 'Sun in moon', 'sky'], ['eclipse', 'Eclipse', 'sky'],
  ['star', 'Star', 'sky'], ['triple', 'Triple moon', 'sky'], ['eye', 'Eye', 'sky'],
  ['seed', 'Seed of life', 'geometry'], ['flower', 'Flower of life', 'geometry'], ['vesica', 'Vesica', 'geometry'],
  ['spiral', 'Twin spiral', 'geometry'], ['taijitu', 'Yin yang', 'geometry'], ['tomoe', 'Tadpoles', 'geometry'],
  ['om', 'Om', 'hindu'], ['trishula', 'Trishula', 'hindu'], ['shankha', 'Conch', 'hindu'], ['chakra', 'Chakra', 'hindu'],
  ['damaru', 'Damaru', 'hindu'], ['lingam', 'Linga', 'hindu'], ['tilak', 'Tripundra', 'hindu'], ['kalasha', 'Kalasha', 'hindu'],
  ['diya', 'Diya lamp', 'hindu'], ['rangoli', 'Rangoli', 'hindu'], ['shatkona', 'Shatkona', 'hindu'], ['sriyantra', 'Sri Yantra', 'hindu'],
  ['lotus', 'Lotus', 'hindu'], ['kundli', 'Birth chart', 'hindu'], ['svastika', 'Swastika', 'hindu'],
  ['fire', 'Fire', 'alchemy'], ['water', 'Water', 'alchemy'], ['air', 'Air', 'alchemy'], ['earth', 'Earth', 'alchemy'],
  ['elements', 'Four elements', 'alchemy'], ['sulfur', 'Sulfur', 'alchemy'], ['mercury', 'Mercury', 'alchemy'], ['salt', 'Salt', 'alchemy'],
  ['gold', 'Gold, Sun', 'alchemy'], ['copper', 'Copper, Venus', 'alchemy'], ['iron', 'Iron, Mars', 'alchemy'], ['tin', 'Tin, Jupiter', 'alchemy'],
  ['lead', 'Lead, Saturn', 'alchemy'], ['antimony', 'Antimony', 'alchemy'], ['monas', 'Monad', 'alchemy'], ['caduceus', 'Caduceus', 'alchemy'],
  ['ouroboros', 'Ouroboros', 'alchemy'], ['stone', 'Maier\u2019s stone', 'alchemy'], ['opus', 'Great Work', 'alchemy'],
  ['none', 'None', null]
];
T.SYMBOL_GROUPS = [['sky', 'Sun, moon and stars'], ['geometry', 'Sacred geometry'], ['hindu', 'Hindu'], ['alchemy', 'Alchemy']];
/* Places on the door that hold a symbol: [state key, short label, description]. */
T.PLACES = [
  ['crown', 'Above', 'Above the door'],
  ['heart', 'Across doors', 'Across both doors (it splits as they open)'],
  ['leafL', 'Left door', 'On the left door'],
  ['leafR', 'Right door', 'On the right door'],
  ['pillarL', 'Left pillar', 'On top of the left pillar'],
  ['pillarR', 'Right pillar', 'On top of the right pillar'],
  ['ground', 'Ground', 'On the ground before the door']
];
/* Pairs for shuffle: one for each door. */
T.PAIRS = [['sun', 'moon'], ['sulfur', 'mercury'], ['fire', 'water'], ['iron', 'copper'], ['gold', 'mercury'],
  ['shankha', 'chakra'], ['trishula', 'damaru'], ['air', 'earth'], ['kalasha', 'kalasha'], ['diya', 'diya'], ['lotus', 'lotus']];
/* Kept out of shuffle: chosen on purpose only. */
T.NO_SHUFFLE = ['svastika', 'none'];

/* Fonts for text on the door (files in fonts/text, all SIL Open Font License). */
T.FONTS = [
  { id: 'cinzel', name: 'Cinzel', desc: 'Roman inscription', file: 'cinzel.ttf' },
  { id: 'cinzeldeco', name: 'Cinzel Decorative', desc: 'Roman with flourishes', file: 'cinzeldeco.ttf' },
  { id: 'fell', name: 'IM Fell English', desc: 'Old printed books', file: 'fell.ttf' },
  { id: 'fraktur', name: 'UnifrakturMaguntia', desc: 'Blackletter', file: 'fraktur.ttf' },
  { id: 'uncial', name: 'Uncial Antiqua', desc: 'Celtic manuscript', file: 'uncial.ttf' },
  { id: 'metamorphous', name: 'Metamorphous', desc: 'Medieval, arcane', file: 'metamorphous.ttf' },
  { id: 'almendra', name: 'Almendra', desc: 'Calligraphic', file: 'almendra.ttf' },
  { id: 'vibes', name: 'Great Vibes', desc: 'Flowing script', file: 'vibes.ttf' },
  { id: 'yatra', name: 'Yatra One', desc: 'Indian display, Devanagari', file: 'yatra.ttf' },
  { id: 'tiro', name: 'Tiro Devanagari Sanskrit', desc: 'Sanskrit, Devanagari', file: 'tiro.ttf' }
];
/* Where text can go: [id, short label]. */
T.TEXT_PLACES = [
  ['arch', 'Over the arch'], ['tablet', 'Tablet above'], ['doors', 'Across the doors'],
  ['step', 'On the step'], ['pillars', 'Down the pillars'], ['caption', 'Caption below']
];
/* Inscriptions to start from, with what they mean. */
T.INSCRIPTIONS = [
  { text: 'AS ABOVE, SO BELOW', font: 'cinzel', place: 'arch',
    note: 'From the Emerald Tablet of Hermes Trismegistus: what is below is like what is above. The small world mirrors the great one.' },
  { text: 'SOLVE ET COAGULA', font: 'fell', place: 'step',
    note: '\u201cDissolve and bind\u201d: the alchemists\u2019 motto. Break the matter down, then join it again, purer.' },
  { text: 'V.I.T.R.I.O.L.', font: 'cinzel', place: 'tablet',
    note: 'Visita interiora terrae, rectificando invenies occultum lapidem: visit the inside of the earth, and by setting right you will find the hidden stone. The way in leads down, into yourself.' },
  { text: 'VISITA INTERIORA TERRAE RECTIFICANDO INVENIES OCCULTUM LAPIDEM', font: 'fell', place: 'arch',
    note: 'Visit the inside of the earth, and by setting right you will find the hidden stone: the alchemists\u2019 sentence whose first letters spell VITRIOL.' },
  { text: 'NOSCE TE IPSUM', font: 'cinzel', place: 'tablet',
    note: 'Know thyself: the Latin of the Greek gn\u014Dthi seauton, carved at the entrance to the temple of Apollo at Delphi.' },
  { text: 'JACHIN / BOAZ', font: 'cinzel', place: 'pillars',
    note: 'The two bronze pillars at the porch of Solomon\u2019s temple (1 Kings 7:21): Jachin, \u201che establishes\u201d, and Boaz, \u201cin strength\u201d. Freemasons and the Tarot\u2019s High Priestess keep them by the door.' },
  { text: 'SOL / LUNA', font: 'cinzeldeco', place: 'pillars',
    note: 'Sun and moon, gold and silver: the king and queen of the alchemical wedding.' },
  { text: '\u0950 \u0928\u092E\u0903 \u0936\u093F\u0935\u093E\u092F', font: 'tiro', place: 'arch',
    note: 'Om namah shivaya, \u201cOm, I bow to Shiva\u201d: the five-syllable mantra, na-mah-shi-va-ya, whose syllables are often read as the five elements.' },
  { text: '\u0950 \u0924\u0924\u094D \u0938\u0924\u094D', font: 'tiro', place: 'tablet',
    note: 'Om tat sat, \u201cOm, that is the real\u201d: the threefold name of Brahman in the Bhagavad Gita (17.23).' },
  { text: '\u0905\u0938\u0924\u094B \u092E\u093E \u0938\u0926\u094D\u0917\u092E\u092F', font: 'tiro', place: 'caption',
    note: 'Asato ma sad gamaya, \u201clead me from the unreal to the real\u201d: from the Brihadaranyaka Upanishad (1.3.28), which goes on, from darkness to light, from death to the deathless.' },
  { text: 'TAT TVAM ASI', font: 'yatra', place: 'doors',
    note: 'Tat tvam asi, \u201cyou are that\u201d: from the Chandogya Upanishad. The self in you is the ground of everything.' },
  { text: 'SHIVA / SHAKTI', font: 'yatra', place: 'pillars',
    note: 'Shiva and Shakti: pure awareness and the power that moves, the masculine and feminine poles that are never apart.' },
  { text: 'SAT CHIT ANANDA', font: 'tiro', place: 'caption',
    note: 'Sat chit ananda: being, consciousness, bliss, the Vedantic description of the absolute, Brahman.' },
  { text: 'LUX IN TENEBRIS', font: 'fraktur', place: 'doors',
    note: 'Light in darkness: from the Gospel of John (1:5), \u201cthe light shines in the darkness\u201d.' }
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
    om: 'Om (Aum): the first sound, chanted at the start and end of prayers. The Mandukya Upanishad reads its three sounds, A, U and M, as waking, dreaming and deep sleep, and the silence after them as turiya, the fourth state. In a common reading of the written sign, the crescent is maya, the veil, and the dot is turiya.',
    trishula: 'Trishula: Shiva\u2019s trident. Its three prongs are read as creation, preservation and destruction, as the three gunas (sattva, rajas and tamas), or as past, present and future held in one hand. A small damaru drum often hangs from it.',
    shankha: 'Shankha: the conch of Vishnu, called Panchajanya. It is blown at the start of rituals, and its sound is likened to Om. A conch that opens to the right, as here, is rare and especially sacred to Lakshmi.',
    chakra: 'Sudarshana chakra, \u201cthe auspicious sight\u201d: Vishnu\u2019s spinning discus with its blazing rim. A wheel of time and of cosmic order that cuts through ignorance.',
    damaru: 'Damaru: Shiva\u2019s hourglass drum. Its two cones meet at a single point, Shiva and Shakti joined, and its beat keeps time for his dance of creation. The fourteen sutras of Sanskrit grammar are said to have come from its sound.',
    lingam: 'Shiva linga in its yoni: the upright, formless sign of Shiva standing in the basin of Shakti. Together they are the meeting of the masculine and the feminine, the source of all creation. Water poured over the linga runs off through the spout of the yoni.',
    tilak: 'Tripundra: three lines of sacred ash (vibhuti) worn across the forehead by devotees of Shiva, often with a red dot. The lines are read as the three gunas, the three worlds, or the three sounds of Om.',
    kalasha: 'Purna kalasha, the full pot: a vessel of water crowned with mango leaves and a coconut. A sign of abundance and of the goddess, it is set beside doorways and at the start of ceremonies to welcome good fortune.',
    diya: 'Diya: a small clay oil lamp. Rows of them line thresholds and windows at Diwali, the festival of lights, to welcome Lakshmi and to mark light\u2019s victory over darkness.',
    rangoli: 'Rangoli: patterns of coloured powder, rice flour or petals drawn on the ground at the entrance, above all at Diwali, to welcome guests and the goddess Lakshmi. In South India the daily threshold drawing is the kolam.',
    svastika: 'Swastika (svastika), from Sanskrit su, \u201cgood\u201d, and asti, \u201cit is\u201d: well-being. One of the oldest auspicious signs in India, sacred to Hindus, Jains and Buddhists. It is painted in red beside doors and on thresholds for Diwali and weddings, usually with a dot in each quarter. The Hindu form stands square, never tilted on a point.',
    fire: 'Fire: the upward triangle. Hot and dry, it rises: with air, one of the two active, masculine elements.',
    water: 'Water: the downward triangle. Cold and wet, it sinks: with earth, one of the two receptive, feminine elements.',
    air: 'Air: the triangle of fire, crossed by a line. Hot and wet, and like fire it rises.',
    earth: 'Earth: the triangle of water, crossed by a line. Cold and dry, the heaviest element.',
    elements: 'The four elements together: fire and air rise, water and earth sink. Lay their triangles over each other and they make the six-pointed star, which is why alchemists read that star as all the elements in balance.',
    sulfur: 'Sulfur: a triangle over a cross. One of the three principles of Paracelsus, the tria prima: the soul, fiery and combustible, the masculine partner of mercury.',
    mercury: 'Mercury, quicksilver: the horns of the moon over the circle of the sun over the cross of the elements. In the tria prima it is the spirit, volatile and feminine, the partner of sulfur.',
    salt: 'Salt: a circle cut by a line. The third principle of Paracelsus, the body: fixed and solid, the ground in which sulfur and mercury are joined.',
    gold: 'Gold, the sun: a circle round a point. The perfect metal that never tarnishes, the goal of the work. The point at the centre is also the bindu of Indian yantras, the seed from which creation unfolds.',
    copper: 'Copper, Venus: a circle over a cross. Venus was born from the sea off Cyprus, the copper island, which gave the metal its name. Today it is also the sign for female.',
    iron: 'Iron, Mars: a circle with an arrow. The metal of weapons and of the war god. Today it is also the sign for male.',
    tin: 'Tin, Jupiter: the sign of the king of the gods. Tin, soft and bright, was Jupiter\u2019s metal.',
    lead: 'Lead, Saturn: a cross over a sickle, the scythe of old Father Time. Heavy, dark and slow, lead is where the work begins, in the nigredo, the blackening.',
    antimony: 'Antimony: a circle under a cross, like a king\u2019s orb. Called the grey wolf, because it devoured the base metals when gold was refined with it.',
    monas: 'The Hieroglyphic Monad of John Dee (1564): the moon\u2019s horns over the sun\u2019s circle and point, over the cross of the elements, over the horns of Aries, the fire that sets the work going. All the planets folded into one sign.',
    caduceus: 'Caduceus: the winged staff of Hermes, messenger between worlds, after whom alchemy is called the hermetic art. Two serpents, here one gold and one silver, wind round it and face each other at the top: opposites joined in balance.',
    opus: 'The Great Work: the four stages of alchemy by colour. Nigredo, blackening; albedo, whitening; citrinitas, yellowing; and rubedo, reddening, when the stone is complete.',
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
    seed: 'Seed', flower: 'Flower', vesica: 'Mandorla', stone: 'Stone', kundli: 'Houses', triple: 'Moons', eye: 'Eye',
    om: 'Word', trishula: 'Trident', shankha: 'Conch', chakra: 'Discus', damaru: 'Drum', lingam: 'Linga', tilak: 'Ash',
    kalasha: 'Vessel', diya: 'Lamp', rangoli: 'Rangoli', svastika: 'Blessing', fire: 'Fire', water: 'Waters', air: 'Air',
    earth: 'Earth', elements: 'Elements', sulfur: 'Sulfur', mercury: 'Quicksilver', salt: 'Salt', gold: 'Gold',
    copper: 'Venus', iron: 'Mars', tin: 'Jupiter', lead: 'Saturn', antimony: 'Wolf', monas: 'Monad', caduceus: 'Staff', opus: 'Great Work' },
  beyond: { stars: 'Night', river: 'River', light: 'Dawn', void: 'Abyss', infinite: 'Mirror' }
};

T.DEFAULT = {
  v: 1, name: '', nameLocked: false, seed: 7,
  polarity: 0.5, sunLeft: true,
  arch: 'pointed', ratio: 'golden', size: 1, frames: 3, band: 'stars', lintel: 'keystone',
  pillars: true, serpents: 'kundalini', leaves: 'panels', open: 0.22, steps: 3, floor: true, beyond: 'stars',
  crown: 'conj', heart: 'shatkona', leafL: 'none', leafR: 'none', pillarL: 'auto', pillarR: 'auto', ground: 'none',
  points: 7, rays: 24, texts: [],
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
  { name: 'The Alchemist\u2019s Door', state: {
    arch: 'round', ratio: 'golden', polarity: 0.42, frames: 3, band: 'stars', lintel: 'keystone', pillars: true,
    serpents: 'none', leaves: 'panels', open: 0, beyond: 'void', crown: 'monas', heart: 'salt',
    leafL: 'sulfur', leafR: 'mercury', pillarL: 'gold', pillarR: 'antimony', ground: 'opus',
    rays: 16, steps: 1, floor: true, milky: false, phases: false, wheel: 'none', palette: 'nigredo', seed: 31,
    texts: [
      { text: 'Visita Interiora Terrae Rectificando Invenies Occultum Lapidem', font: 'fell', place: 'arch', size: 0.62, spacing: 0.06, style: 'gilded' },
      { text: 'SOLVE ET COAGULA', font: 'cinzel', place: 'step', size: 1, spacing: 0.2, style: 'gilded' }
    ] } },
  { name: 'The Door of Om', state: {
    arch: 'ogee', ratio: 'root3', polarity: 0.5, frames: 3, band: 'lotus', lintel: 'none', pillars: true,
    serpents: 'none', leaves: 'studs', open: 0, beyond: 'light', crown: 'om', heart: 'lotus',
    leafL: 'shankha', leafR: 'chakra', pillarL: 'kalasha', pillarR: 'kalasha', ground: 'rangoli',
    rays: 32, steps: 2, floor: false, phases: false, wheel: 'none', palette: 'saffron', seed: 8,
    texts: [
      { text: '\u0950 \u0928\u092e\u0903 \u0936\u093f\u0935\u093e\u092f', font: 'tiro', place: 'tablet', size: 1.1, spacing: 0, style: 'gilded' },
      { text: 'SHIVA / SHAKTI', font: 'yatra', place: 'pillars', size: 1, spacing: 0.1, style: 'ink' }
    ] } },
  { name: 'Tracing sheet', state: {
    arch: 'pointed', frames: 3, band: 'none', lintel: 'keystone', serpents: 'none', leaves: 'plain', open: 0,
    crown: 'vesica', heart: 'seed', rays: 0, stars: 0, constellations: false, luminaries: false, phases: false,
    floor: false, steps: 2, palette: 'vellum', art: true,
    guides: { axis: true, golden: true, vesica: true, lattice: false, thirds: false } } }
];
})();
