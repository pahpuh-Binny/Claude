#!/usr/bin/env node
/* Checks the grammar engine and the course content. Run: node tests/check.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '../web', f), 'utf8');
const ctx = vm.createContext({});
const names = ['SOUNDS', 'LEXICON', 'EXTRA_FORMS', 'TEXTS', 'LESSONS', 'Grammar'];
const D = vm.runInContext(`${read('data.js')}\n${read('grammar.js')}\n({${names.join(',')}})`, ctx);
const G = D.Grammar;
const errors = [];
const eq = (got, want, what) => { if (String(got) !== String(want)) errors.push(`${what}: got ${got}, want ${want}`); };
const row = w => { const r = G.ROW.get(w); assert(r, `no headword ${w}`); return r; };

/* Paradigms, as printed in standard grammars. */
const noun = (w, sg, pl) => {
  const f = G.nounForms(row(w));
  if (sg) eq(G.CASES.map(c => f.sg[c]).join(' '), sg, w + ' sg');
  eq(G.CASES.map(c => f.pl[c]).join(' '), pl, w + ' pl');
};
noun('puella', 'puella puellae puellae puellam puellā', 'puellae puellārum puellīs puellās puellīs');
noun('amīcus', 'amīcus amīcī amīcō amīcum amīcō', 'amīcī amīcōrum amīcīs amīcōs amīcīs');
noun('puer', 'puer puerī puerō puerum puerō', 'puerī puerōrum puerīs puerōs puerīs');
noun('ager', 'ager agrī agrō agrum agrō', 'agrī agrōrum agrīs agrōs agrīs');
noun('bellum', 'bellum bellī bellō bellum bellō', 'bella bellōrum bellīs bella bellīs');
noun('rēx', 'rēx rēgis rēgī rēgem rēge', 'rēgēs rēgum rēgibus rēgēs rēgibus');
noun('urbs', 'urbs urbis urbī urbem urbe', 'urbēs urbium urbibus urbēs urbibus');
noun('flūmen', 'flūmen flūminis flūminī flūmen flūmine', 'flūmina flūminum flūminibus flūmina flūminibus');
noun('mare', 'mare maris marī mare marī', 'maria marium maribus maria maribus');
noun('manus', 'manus manūs manuī manum manū', 'manūs manuum manibus manūs manibus');
noun('diēs', 'diēs diēī diēī diem diē', 'diēs diērum diēbus diēs diēbus');
noun('rēs', 'rēs reī reī rem rē', 'rēs rērum rēbus rēs rēbus');
noun('arma', null, 'arma armōrum armīs arma armīs');
noun('moenia', null, 'moenia moenium moenibus moenia moenibus');
noun('tenebrae', null, 'tenebrae tenebrārum tenebrīs tenebrās tenebrīs');
noun('Gallī', null, 'Gallī Gallōrum Gallīs Gallōs Gallīs');

const verb = (w, t, want) => eq(G.verbForms(row(w))[t].join(' '), want, `${w} ${t}`);
verb('amō', 'pres', 'amō amās amat amāmus amātis amant');
verb('amō', 'impf', 'amābam amābās amābat amābāmus amābātis amābant');
verb('amō', 'fut', 'amābō amābis amābit amābimus amābitis amābunt');
verb('amō', 'perf', 'amāvī amāvistī amāvit amāvimus amāvistis amāvērunt');
verb('amō', 'plup', 'amāveram amāverās amāverat amāverāmus amāverātis amāverant');
verb('amō', 'futp', 'amāverō amāveris amāverit amāverimus amāveritis amāverint');
verb('amō', 'pass', 'amor amāris amātur amāmur amāminī amantur');
verb('videō', 'pres', 'videō vidēs videt vidēmus vidētis vident');
verb('videō', 'fut', 'vidēbō vidēbis vidēbit vidēbimus vidēbitis vidēbunt');
verb('mittō', 'pres', 'mittō mittis mittit mittimus mittitis mittunt');
verb('mittō', 'fut', 'mittam mittēs mittet mittēmus mittētis mittent');
verb('mittō', 'pass', 'mittor mitteris mittitur mittimur mittiminī mittuntur');
verb('capiō', 'pres', 'capiō capis capit capimus capitis capiunt');
verb('capiō', 'impf', 'capiēbam capiēbās capiēbat capiēbāmus capiēbātis capiēbant');
verb('capiō', 'fut', 'capiam capiēs capiet capiēmus capiētis capient');
verb('capiō', 'pass', 'capior caperis capitur capimur capiminī capiuntur');
verb('audiō', 'pres', 'audiō audīs audit audīmus audītis audiunt');
verb('audiō', 'pass', 'audior audīris audītur audīmur audīminī audiuntur');
verb('sum', 'fut', 'erō eris erit erimus eritis erunt');
verb('sum', 'futp', 'fuerō fueris fuerit fuerimus fueritis fuerint');
verb('possum', 'fut', 'poterō poteris poterit poterimus poteritis poterunt');
eq(G.dictionaryForm(row('dūcō')), 'dūcō, dūcere, dūxī, ductum', 'dūcō');
eq(G.dictionaryForm(row('omnis')), 'omnis, omne', 'omnis');
eq(G.dictionaryForm(row('fēlīx')), 'fēlīx, fēlīcis', 'fēlīx');
eq(G.adjForms(row('omnis')).f.sg.abl, 'omnī', 'omnī');
eq(G.adjForms(row('pulcher')).f.pl.gen, 'pulchrārum', 'pulchrārum');
eq(G.verbEnglish(row('scrībō'), 'impf', 0), 'I was writing', 'english');
eq(G.verbEnglish(row('portō'), 'pres', 2), 'he/she/it carries', 'english');
eq(G.verbEnglish(row('cūrō'), 'impf', 3), 'we were looking after', 'english');
eq(G.verbEnglish(row('videō'), 'pass', 5), 'they are seen', 'english');

/* Syllables and stress. */
for (const s of ['a·MĪ·cus', 'FĒ·mi·na', 'a·GRI·co·la', 'ma·GIS·ter', 'fa·MI·li·a', 'PO·pu·lus', 'TE·ne·brae', 'ĪN·su·la',
  'IŪ·li·a', 'TRŌ·ia', 'LIN·gua', 'im·pe·RĀ·tor', 'PU·er', 'dis·CI·pu·lus', 'QUAT·tu·or', 'the·Ā·trum', 'e·PIS·tu·la',
  'E·ius', 'DI·ēs', 'per·PE·tu·us', 'SPĪ·ri·tus', 'pu·EL·la', 'VĒ·ri·tās', 'pe·RĪ·cu·lum', 'for·TŪ·na', 'O·cu·lus', 'an·TĪ·quus']) {
  const w = s.replace(/·/g, '').toLowerCase();
  const { parts, stress } = G.syllables(w);
  eq(parts.map((p, i) => (i === stress && parts.length > 1 ? p.toUpperCase() : p)).join('·'), s, w);
}

/* Lexicon. */
const seen = new Set();
for (const r of D.LEXICON) {
  if (seen.has(r[0])) errors.push(`duplicate headword ${r[0]}`);
  seen.add(r[0]);
  if (!G.lookup(r[0], true).some(h => h.lemma === r[0])) errors.push(`headword not indexed: ${r[0]}`);
  if (r[2] === 'v' && /^\d|dō/.test(r[3]) && !r[6]) errors.push(`no English for ${r[0]}`);
}
for (const [f, [lemma]] of Object.entries(D.EXTRA_FORMS)) if (!seen.has(lemma)) errors.push(`extra form ${f}: no ${lemma}`);

/* Texts: every word needs a gloss and exactly one headword. */
let words = 0;
for (const t of D.TEXTS) t.lines.forEach(([la, en, gl], i) => {
  const toks = la.split(/\s+/).filter(x => /[a-zāēīōū]/i.test(x));
  const gloss = gl.split('|');
  if (toks.length !== gloss.length) errors.push(`text ${t.n}.${i + 1}: ${toks.length} words, ${gloss.length} glosses`);
  toks.forEach((tok, j) => {
    words++;
    const lemmas = [...new Set(G.lookup(tok, true).map(h => h.lemma))];
    const want = (gloss[j] || '').split('@')[1];
    if (!lemmas.length) errors.push(`text ${t.n}.${i + 1}: “${tok}” not found`);
    else if (want ? !lemmas.includes(want) : lemmas.length > 1) errors.push(`text ${t.n}.${i + 1}: “${tok}” could be ${lemmas}`);
  });
});

/* Lessons only use known content. */
const ids = new Set();
for (const l of D.LESSONS) {
  if (ids.has(l.id)) errors.push(`duplicate lesson ${l.id}`);
  ids.add(l.id);
  const check = w => { if (!seen.has(w)) errors.push(`${l.id}: no headword ${w}`); };
  (l.words || []).forEach(check);
  (l.sounds || []).forEach(s => { if (!D.SOUNDS.some(x => x.id === s)) errors.push(`${l.id}: no sound ${s}`); });
  if (l.quiz) {
    [...(l.quiz.nouns || []), ...(l.quiz.verbs || []), ...(l.quiz.stress || [])].forEach(check);
    for (const s of l.quiz.sent || []) if (s.length !== 5 || new Set(s).size !== 5) errors.push(`${l.id}: bad question ${s[0]}`);
    for (const v of l.quiz.verbs || []) for (const t of l.quiz.tenses) if (!G.verbForms(row(v))[t]) errors.push(`${l.id}: ${v} has no ${t}`);
    for (const s of l.quiz.sent || []) if (!s[0].includes('___')) for (const w of s[0].split(/\s+/)) if (!G.lookup(w, true).length) errors.push(`${l.id}: “${w}” not found`);
  }
  for (const c of l.cards || []) if (c.table) check(c.table[0]);
  if (l.kind === 'text' && !D.TEXTS.find(t => t.n === l.text).lines[l.to - 1]) errors.push(`${l.id}: line out of range`);
}

/* EB Garamond draws u as v in text marked as Latin. */
if (/[ (]lang="la"[ >]/.test(read('app.js').replace(/\/\*.*?\*\//g, ''))) errors.push('app.js marks text with lang="la"');

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`OK: ${D.LEXICON.length} headwords, ${G.INDEX.size} forms, ${words} words of text, ${D.LESSONS.length} lessons.`);
