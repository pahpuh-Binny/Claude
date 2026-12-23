/*
 * Latin grammar engine: builds noun, adjective and verb forms from LEXICON,
 * splits words into syllables, and looks forms up again. No DOM code here,
 * so tests/check.js can run it in Node.
 */
'use strict';

const Grammar = (() => {
  const CASES = ['nom', 'gen', 'dat', 'acc', 'abl'];
  const CASE_NAME = { nom: 'nominative', gen: 'genitive', dat: 'dative', acc: 'accusative', abl: 'ablative' };
  const NUM_NAME = { sg: 'singular', pl: 'plural' };
  const GENDER_NAME = { m: 'masculine', f: 'feminine', n: 'neuter' };
  const TENSES = ['pres', 'impf', 'fut', 'perf', 'plup', 'futp', 'pass'];
  const TENSE_NAME = {
    pres: 'present', impf: 'imperfect', fut: 'future', perf: 'perfect',
    plup: 'pluperfect', futp: 'future perfect', pass: 'present passive',
  };
  const PERSON_NAME = ['I', 'you', 'he/she/it', 'we', 'you (several)', 'they'];

  /* ---------- text helpers ---------- */

  const strip = s => s.normalize('NFD').replace(/\u0304/g, '').normalize('NFC');
  const plain = s => strip(s).toLowerCase().replace(/j/g, 'i').replace(/[^a-z]/g, '');
  /* The way Romans carved it: capitals, V for u. */
  const inscription = s => strip(s).toUpperCase().replace(/U/g, 'V').replace(/J/g, 'I');

  /* ---------- syllables and stress ---------- */

  const isVowel = c => /[aeiouyāēīōūȳ]/.test(c || '');
  const isLong = c => /[āēīōūȳ]/.test(c);

  /* Splits a word into sounds: {s, v: is a vowel, long, w: weight in consonants}. */
  function sounds(word) {
    const w = word.toLowerCase();
    const out = [];
    for (let i = 0; i < w.length; i++) {
      const c = w[i], n = w[i + 1] || '';
      if (c === 'q' && n === 'u') { out.push({ s: 'qu', w: 1 }); i++; }
      else if (c === 'g' && n === 'u' && w[i - 1] === 'n' && isVowel(w[i + 2])) { out.push({ s: 'gu', w: 1 }); i++; }
      else if ((c === 'a' && (n === 'e' || n === 'u')) || (c === 'o' && n === 'e')) { out.push({ s: c + n, v: true, long: true }); i++; }
      else if (c === 'i' && isVowel(n) && (i === 0 || (isVowel(w[i - 1]) && !/i|ī/.test(w[i - 1])))) out.push({ s: c, w: 1 });
      else if (isVowel(c)) out.push({ s: c, v: true, long: isLong(c) });
      else if (/[pct]/.test(c) && n === 'h') { out.push({ s: c + n, w: 1 }); i++; }
      else out.push({ s: c, w: c === 'x' ? 2 : 1 });
    }
    return out;
  }

  /* Returns {parts: ['a','mī','cus'], stress: 1}. */
  function syllables(word) {
    const S = sounds(word);
    const vowels = S.map((x, i) => (x.v ? i : -1)).filter(i => i >= 0);
    if (!vowels.length) return { parts: [word], stress: 0 };
    const starts = [0];
    const heavy = [];
    vowels.forEach((v, k) => {
      const nextV = vowels[k + 1];
      if (nextV === undefined) { heavy.push(true); return; }
      const cons = S.slice(v + 1, nextV);
      let take = Math.min(1, cons.length); // consonants that start the next syllable
      if (cons.length >= 2 && /^(p|b|t|d|c|g|f|ph|th|ch)$/.test(cons[cons.length - 2].s) && /^[lr]$/.test(cons[cons.length - 1].s)) take = 2;
      const closing = cons.length - take;
      heavy.push(!!S[v].long || closing > 0 || (cons.length === 1 && cons[0].w === 2));
      starts.push(nextV - take);
    });
    const parts = starts.map((a, k) => S.slice(a, starts[k + 1]).map(x => x.s).join(''));
    const n = parts.length;
    const stress = n <= 2 ? 0 : heavy[n - 2] ? n - 2 : n - 3;
    return { parts, stress };
  }

  /* ---------- nouns ---------- */

  const DECL = {
    '1': { sg: ['a', 'ae', 'ae', 'am', 'ā'], pl: ['ae', 'ārum', 'īs', 'ās', 'īs'] },
    '2': { sg: ['us', 'ī', 'ō', 'um', 'ō'], pl: ['ī', 'ōrum', 'īs', 'ōs', 'īs'] },
    '2n': { sg: ['um', 'ī', 'ō', 'um', 'ō'], pl: ['a', 'ōrum', 'īs', 'a', 'īs'] },
    '3': { sg: ['', 'is', 'ī', 'em', 'e'], pl: ['ēs', 'um', 'ibus', 'ēs', 'ibus'] },
    '3n': { sg: ['', 'is', 'ī', '', 'e'], pl: ['a', 'um', 'ibus', 'a', 'ibus'] },
    '3i': { sg: ['', 'is', 'ī', 'em', 'e'], pl: ['ēs', 'ium', 'ibus', 'ēs', 'ibus'] },
    '3ni': { sg: ['', 'is', 'ī', '', 'ī'], pl: ['ia', 'ium', 'ibus', 'ia', 'ibus'] },
    '4': { sg: ['us', 'ūs', 'uī', 'um', 'ū'], pl: ['ūs', 'uum', 'ibus', 'ūs', 'ibus'] },
    '5': { sg: ['ēs', 'ēī', 'ēī', 'em', 'ē'], pl: ['ēs', 'ērum', 'ēbus', 'ēs', 'ēbus'] },
  };

  function nounInfo(row) {
    const [lemma, , , spec, givenStem] = row;
    const plural = spec.endsWith('+');
    const code = spec.replace('+', '').replace(' ', '');
    let decl, gender;
    if (code === '3ni') { decl = '3ni'; gender = 'n'; }
    else {
      const m = code.match(/^(\d)(i?)([mfn]?)$/);
      gender = m[3];
      decl = m[1] + (m[2] || (gender === 'n' ? 'n' : ''));
    }
    const cut = plural ? { 1: 2, 2: decl === '2n' ? 1 : 1 }[decl[0]] : { 1: 1, 2: 2, 4: 2, 5: 2 }[decl[0]];
    const stem = givenStem || lemma.slice(0, -cut);
    return { decl, gender, plural, stem };
  }

  function nounForms(row) {
    const lemma = row[0];
    const { decl, plural, stem } = nounInfo(row);
    const ends = DECL[decl];
    const out = {};
    for (const num of plural ? ['pl'] : ['sg', 'pl']) {
      out[num] = {};
      ends[num].forEach((e, i) => { out[num][CASES[i]] = stem + e; });
    }
    if (!plural) {
      out.sg.nom = lemma;
      if (gendered(decl)) out.sg.acc = lemma;
      if (decl === '5' && !/[iī]$/.test(stem)) { out.sg.gen = stem + 'eī'; out.sg.dat = stem + 'eī'; }
    }
    return out;
  }
  const gendered = decl => decl === '2n' || decl === '3n' || decl === '3ni';

  /* ---------- adjectives ---------- */

  function adjStem(row) {
    const [lemma, , , kind, stem] = row;
    return stem || lemma.slice(0, kind === '12' || kind === '3' ? -2 : undefined);
  }
  function adjForms(row) {
    const [lemma, , , kind] = row;
    const st = adjStem(row);
    const build = (decl, nomSg) => {
      const out = { sg: {}, pl: {} };
      for (const num of ['sg', 'pl']) DECL[decl][num].forEach((e, i) => { out[num][CASES[i]] = st + e; });
      if (nomSg) out.sg.nom = nomSg;
      return out;
    };
    if (kind === '12') return { m: build('2', lemma), f: build('1'), n: build('2n') };
    const mf = () => { const t = build('3i', lemma); t.sg.abl = st + 'ī'; return t; };
    const n = build('3ni');
    n.sg.nom = n.sg.acc = kind === '3x' ? lemma : st + 'e';
    return { m: mf(), f: mf(), n };
  }

  /* ---------- verbs ---------- */

  const PRES = {
    '1': ['ō', 'ās', 'at', 'āmus', 'ātis', 'ant'],
    '2': ['eō', 'ēs', 'et', 'ēmus', 'ētis', 'ent'],
    '3': ['ō', 'is', 'it', 'imus', 'itis', 'unt'],
    '3io': ['iō', 'is', 'it', 'imus', 'itis', 'iunt'],
    '4': ['iō', 'īs', 'it', 'īmus', 'ītis', 'iunt'],
  };
  const PASS = {
    '1': ['or', 'āris', 'ātur', 'āmur', 'āminī', 'antur'],
    '2': ['eor', 'ēris', 'ētur', 'ēmur', 'ēminī', 'entur'],
    '3': ['or', 'eris', 'itur', 'imur', 'iminī', 'untur'],
    '3io': ['ior', 'eris', 'itur', 'imur', 'iminī', 'iuntur'],
    '4': ['ior', 'īris', 'ītur', 'īmur', 'īminī', 'iuntur'],
  };
  const BA = ['bam', 'bās', 'bat', 'bāmus', 'bātis', 'bant'];
  const BO = ['bō', 'bis', 'bit', 'bimus', 'bitis', 'bunt'];
  const AM = ['am', 'ēs', 'et', 'ēmus', 'ētis', 'ent'];
  const PERF = ['ī', 'istī', 'it', 'imus', 'istis', 'ērunt'];
  const PLUP = ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant'];
  const FUTP = ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erint'];
  const FUT_SUM = ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erunt'];
  const add = (stem, ends) => ends.map(e => stem + e);

  function verbInfo(row) {
    const [lemma, , , conj, perf, sup, eng, flag] = row;
    if (conj === 'sum') return { conj, perf: 'fu', sup: '' };
    if (conj === 'possum') return { conj, perf: 'potu', sup: '' };
    const stem = lemma.slice(0, { '1': -1, 'dō': -1, '2': -2, '3': -1, '3io': -2, '4': -2 }[conj]);
    return { conj, stem, perf: perf || stem + 'āv', sup: sup || (conj === '1' ? stem + 'āt' : ''), eng, noPassive: flag === 'i' };
  }

  function verbForms(row) {
    const v = verbInfo(row);
    const f = {};
    if (v.conj === 'sum') {
      f.pres = ['sum', 'es', 'est', 'sumus', 'estis', 'sunt'];
      f.impf = PLUP.slice(); f.fut = FUT_SUM.slice();
      f.inf = 'esse'; f.imp = ['es', 'este'];
    } else if (v.conj === 'possum') {
      f.pres = ['possum', 'potes', 'potest', 'possumus', 'potestis', 'possunt'];
      f.impf = add('pot', PLUP); f.fut = add('pot', FUT_SUM);
      f.inf = 'posse'; f.imp = null;
    } else if (v.conj === 'dō') {
      f.pres = ['dō', 'dās', 'dat', 'damus', 'datis', 'dant'];
      f.impf = add('da', BA); f.fut = add('da', BO);
      f.inf = 'dare'; f.imp = ['dā', 'date'];
    } else {
      const s = v.stem, c = v.conj;
      f.pres = add(s, PRES[c]);
      f.impf = add(s + { '1': 'ā', '2': 'ē', '3': 'ē', '3io': 'iē', '4': 'iē' }[c], BA);
      f.fut = c === '1' ? add(s + 'ā', BO) : c === '2' ? add(s + 'ē', BO) : add(s + (c === '3' ? '' : 'i'), AM);
      f.inf = s + { '1': 'āre', '2': 'ēre', '3': 'ere', '3io': 'ere', '4': 'īre' }[c];
      f.imp = [s + { '1': 'ā', '2': 'ē', '3': 'e', '3io': 'e', '4': 'ī' }[c], s + { '1': 'āte', '2': 'ēte', '3': 'ite', '3io': 'ite', '4': 'īte' }[c]];
      if (row[0] === 'dīcō') f.imp[0] = 'dīc';
      if (row[0] === 'dūcō') f.imp[0] = 'dūc';
      if (row[0] === 'faciō') f.imp[0] = 'fac';
      if (!v.noPassive) f.pass = add(s, PASS[c]);
    }
    f.perf = add(v.perf, PERF);
    f.plup = add(v.perf, PLUP);
    f.futp = add(v.perf, FUTP);
    return f;
  }

  /* ---------- English for verb forms ---------- */

  const PRON = ['I', 'you', 'he/she/it', 'we', 'you (several)', 'they'];
  const third = b => {
    const [v, ...rest] = b.split(' ');
    const s = v === 'have' ? 'has' : v === 'do' ? 'does' : /(s|sh|ch|x|o)$/.test(v) ? v + 'es' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : v + 's';
    return [s, ...rest].join(' ');
  };
  const DOUBLE = new Set(['sit', 'put', 'run', 'set']);
  const ing = b => {
    const [v, ...rest] = b.split(' ');
    const s = DOUBLE.has(v) ? v + v.slice(-1) + 'ing' : /[^eoy]e$/.test(v) ? v.slice(0, -1) + 'ing' : v + 'ing';
    return [s, ...rest].join(' ');
  };

  function verbEnglish(row, tense, p) {
    const conj = row[3];
    const am = ['am', 'are', 'is', 'are', 'are', 'are'][p];
    const was = ['was', 'were', 'was', 'were', 'were', 'were'][p];
    const has = p === 2 ? 'has' : 'have';
    if (conj === 'sum' || conj === 'possum') {
      const t = conj === 'possum' ? ' able' : '';
      return `${PRON[p]} ${{ pres: am, impf: was, fut: 'will be', perf: has + ' been', plup: 'had been', futp: 'will have been' }[tense]}${t}`;
    }
    const [base, past, pp = past] = row[6].split('/');
    return `${PRON[p]} ${{
      pres: p === 2 ? third(base) : base,
      impf: `${was} ${ing(base)}`,
      fut: `will ${base}`,
      perf: past,
      plup: `had ${pp}`,
      futp: `will have ${pp}`,
      pass: `${am} ${pp}`,
    }[tense]}`;
  }

  /* ---------- dictionary form and label ---------- */

  function dictionaryForm(row) {
    const [lemma, , pos, spec] = row;
    if (pos === 'n') {
      const { gender, plural } = nounInfo(row);
      const f = nounForms(row);
      const g = gender ? ` ${gender}.` : '';
      return plural ? `${lemma}, ${f.pl.gen}${g} pl.` : `${lemma}, ${f.sg.gen}${g}`;
    }
    if (pos === 'a') {
      const f = adjForms(row);
      return spec === '3x' ? `${lemma}, ${f.m.sg.gen}` : spec === '3' ? `${lemma}, ${f.n.sg.nom}` : `${lemma}, ${f.f.sg.nom}, ${f.n.sg.nom}`;
    }
    if (pos === 'v') {
      const f = verbForms(row), v = verbInfo(row);
      return [lemma, f.inf, f.perf[0], v.sup && v.sup + 'um'].filter(Boolean).join(', ');
    }
    return '';
  }

  const ORD = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 5: '5th' };
  function label(row) {
    const [, , pos, spec] = row;
    if (pos === 'n') return `noun, ${ORD[spec[0]]} declension`;
    if (pos === 'a') return spec === '12' ? 'adjective, 1st and 2nd declension' : 'adjective, 3rd declension';
    if (pos === 'v') return /^\d/.test(spec) ? `verb, ${ORD[spec[0]]} conjugation` : 'verb (irregular)';
    return spec;
  }

  /* ---------- index of every form ---------- */

  /* Maps an exact lower-case form to [{lemma, form, what}]. */
  const INDEX = new Map();
  const PLAIN = new Map();
  function put(form, lemma, what) {
    const k = form.toLowerCase();
    if (!INDEX.has(k)) {
      INDEX.set(k, []);
      const p = plain(form);
      if (!PLAIN.has(p)) PLAIN.set(p, []);
      PLAIN.get(p).push(k);
    }
    const list = INDEX.get(k);
    if (!list.some(e => e.lemma === lemma && e.what === what)) list.push({ lemma, form, what });
  }
  const ROW = new Map(LEXICON.map(r => [r[0], r]));

  function indexAdj(forms, lemma, prefix = '') {
    const merged = new Map();
    for (const g of ['m', 'f', 'n']) for (const num of ['sg', 'pl']) for (const c of CASES) {
      const k = `${forms[g][num][c]}|${c}|${num}`;
      merged.set(k, (merged.get(k) || '') + g);
    }
    for (const [k, g] of merged) {
      const [form, c, num] = k.split('|');
      put(form, lemma, `${prefix}${CASE_NAME[c]} ${NUM_NAME[num]}${g.length < 3 ? ' ' + [...g].map(x => x + '.').join('/') : ''}`);
    }
  }

  for (const row of LEXICON) {
    const [lemma, , pos, spec, extra] = row;
    if (pos === 'n') {
      const f = nounForms(row);
      for (const num of Object.keys(f)) for (const c of CASES) put(f[num][c], lemma, `${CASE_NAME[c]} ${NUM_NAME[num]}`);
      const info = nounInfo(row);
      if (info.decl === '2' && !info.plural && lemma.endsWith('us') && lemma !== 'deus') {
        put(lemma.endsWith('ius') ? info.stem.slice(0, -1) + 'ī' : info.stem + 'e', lemma, 'vocative singular');
      }
    } else if (pos === 'a') indexAdj(adjForms(row), lemma);
    else if (pos === 'v') {
      const f = verbForms(row), v = verbInfo(row);
      for (const t of TENSES) if (f[t]) f[t].forEach((x, p) => put(x, lemma, `${TENSE_NAME[t]}, ${PERSON_NAME[p]}: “${verbEnglish(row, t, p)}”`));
      put(f.inf, lemma, 'infinitive');
      if (f.imp) { put(f.imp[0], lemma, 'command, to one person'); put(f.imp[1], lemma, 'command, to several people'); }
      if (v.sup) indexAdj(adjForms([v.sup + 'us', '', 'a', '12']), lemma, 'perfect participle, ');
    } else {
      put(lemma, lemma, spec);
      if (extra) extra.split(' ').forEach(x => put(x, lemma, `form of ${lemma}`));
    }
  }
  for (const [form, [lemma, what]] of Object.entries(EXTRA_FORMS)) put(form, lemma, what);

  /* Looks up a word as written, with or without long marks, and with -que, -ne or -ve attached. */
  function lookup(text, exact = false) {
    const w = text.toLowerCase().replace(/[^a-zāēīōūȳ]/g, '');
    const get = x => (exact ? INDEX.get(x) || [] : (PLAIN.get(plain(x)) || []).flatMap(k => INDEX.get(k)));
    const hits = get(w).map(h => Object.assign({ enclitic: '' }, h));
    if (hits.length) return hits;
    for (const [enc, len] of [['que', 3], ['ne', 2], ['ve', 2]]) {
      if (w.endsWith(enc) && w.length > len + 1) {
        const inner = get(w.slice(0, -len));
        if (inner.length) return inner.map(h => Object.assign({}, h, { enclitic: enc }));
      }
    }
    return [];
  }

  return {
    CASES, CASE_NAME, NUM_NAME, GENDER_NAME, TENSES, TENSE_NAME, PERSON_NAME, ROW, INDEX,
    strip, plain, inscription, syllables, nounInfo, nounForms, adjForms, verbInfo, verbForms,
    verbEnglish, dictionaryForm, label, lookup,
  };
})();

if (typeof module !== 'undefined') module.exports = Grammar;
