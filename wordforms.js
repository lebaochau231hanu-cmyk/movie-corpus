// Word families: "go" -> go, goes, going, went, gone (and the reverse: "went" -> the same list).
// Regular English inflection rules + a table of common irregular forms.
(function () {
  // base: other forms (verbs: past, past participle; nouns: plural; plus a few special forms)
  const IRREGULAR = `
be: am is are was were been being
have: has had having
do: does did done doing
go: goes went gone going
say: says said
get: got gotten
make: made
know: knew known
think: thought
take: took taken
see: saw seen
come: came
give: gave given
find: found
tell: told
become: became
leave: left
feel: felt
bring: brought
begin: began begun
keep: kept
hold: held
write: wrote written
stand: stood
hear: heard
let: let
mean: meant
set: set
meet: met
run: ran
pay: paid
sit: sat
speak: spoke spoken
lie: lay lain lying
lay: laid
lead: led
read: read
grow: grew grown
lose: lost
fall: fell fallen
send: sent
build: built
understand: understood
draw: drew drawn
break: broke broken
spend: spent
cut: cut
rise: rose risen
drive: drove driven
buy: bought
wear: wore worn
choose: chose chosen
seek: sought
throw: threw thrown
catch: caught
deal: dealt
win: won
forget: forgot forgotten
sell: sold
fight: fought
eat: ate eaten
sing: sang sung
drink: drank drunk
swim: swam swum
sleep: slept
hit: hit
hurt: hurt
put: put
shut: shut
quit: quit
teach: taught
wake: woke woken
ride: rode ridden
hide: hid hidden
bite: bit bitten
blow: blew blown
fly: flew flown flies
freeze: froze frozen
steal: stole stolen
shake: shook shaken
forgive: forgave forgiven
feed: fed
light: lit
shoot: shot
dig: dug
hang: hung
stick: stuck
swing: swung
ring: rang rung
sink: sank sunk
spin: spun
split: split
spread: spread
strike: struck
swear: swore sworn
tear: tore torn
bend: bent
lend: lent
bet: bet
burn: burnt
dream: dreamt
learn: learnt
smell: smelt
mistake: mistook mistaken
slide: slid
undo: undid undone
show: shown
prove: proven
cost: cost
beat: beaten
bear: bore born borne
bind: bound
fit: fit
forbid: forbade forbidden
lean: leant
overhear: overheard
upset: upset
man: men
woman: women
child: children
person: people
foot: feet
tooth: teeth
mouse: mice
goose: geese
life: lives
wife: wives
knife: knives
leaf: leaves
half: halves
wolf: wolves
shelf: shelves
thief: thieves
`;
  const BASE = new Map();   // base -> Set(forms)
  const LEMMA = new Map();  // form -> Set(bases)
  for (const line of IRREGULAR.trim().split('\n')) {
    const [base, rest] = line.split(':');
    const forms = rest.trim().split(/\s+/);
    BASE.set(base, new Set(forms));
    for (const f of forms) { if (!LEMMA.has(f)) LEMMA.set(f, new Set()); LEMMA.get(f).add(base); }
  }

  const V = 'aeiou';
  const isCVC = w => /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w);   // one syllable, e.g. stop, plan, hug

  function regularForms(w) {
    const out = new Set([w]);
    // -s / -es
    if (/(s|x|z|ch|sh|o)$/.test(w)) out.add(w + 'es');
    else if (/[^aeiou]y$/.test(w)) out.add(w.slice(0, -1) + 'ies');
    else out.add(w + 's');
    // -ed
    if (w.endsWith('e')) out.add(w + 'd');
    else if (/[^aeiou]y$/.test(w)) out.add(w.slice(0, -1) + 'ied');
    else { out.add(w + 'ed'); if (isCVC(w)) out.add(w + w.slice(-1) + 'ed'); }
    // -ing
    if (w.endsWith('ie')) out.add(w.slice(0, -2) + 'ying');
    else if (w.endsWith('e') && !w.endsWith('ee') && w.length > 2) out.add(w.slice(0, -1) + 'ing');
    else { out.add(w + 'ing'); if (isCVC(w)) out.add(w + w.slice(-1) + 'ing'); }
    return out;
  }
  function expandBase(b) {
    const out = regularForms(b);
    if (BASE.has(b)) for (const f of BASE.get(b)) out.add(f);
    return out;
  }
  // Possible dictionary forms of a word the user typed (e.g. "stopped" -> "stop")
  function lemmas(w) {
    const c = new Set([w]);
    if (LEMMA.has(w)) for (const b of LEMMA.get(w)) c.add(b);
    const add = s => { if (s.length >= 3) c.add(s); };
    if (w.endsWith('ies')) add(w.slice(0, -3) + 'y');
    else if (w.endsWith('es')) { add(w.slice(0, -2)); add(w.slice(0, -1)); }
    else if (w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1));
    if (w.endsWith('ied')) add(w.slice(0, -3) + 'y');
    else if (w.endsWith('ed')) {
      const s = w.slice(0, -2); add(s); add(s + 'e');
      if (/(.)\1$/.test(s)) add(s.slice(0, -1));
    }
    if (w.endsWith('ying')) add(w.slice(0, -4) + 'ie');
    if (w.endsWith('ing')) {
      const s = w.slice(0, -3); add(s); add(s + 'e');
      if (/(.)\1$/.test(s)) add(s.slice(0, -1));
    }
    return c;
  }
  // All forms in the family of one word
  window.wordFamily = function (word) {
    const w = word.toLowerCase();
    if (w.length < 2 || !/^[a-z]+$/.test(w)) return [w];
    const out = new Set();
    for (const b of lemmas(w)) for (const f of expandBase(b)) out.add(f);
    // longest first so the regex prefers the full word
    return [...out].sort((a, b) => b.length - a.length);
  };
})();
