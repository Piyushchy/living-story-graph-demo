// A story's setup is everything that used to be fixed in code: what things are called, which
// ranks, place levels, genders, statuses and relationship tones exist, and any types or actions
// the author invents. It travels inside the story data as `data.setup`. A story without one reads
// exactly as the original cultivation setup, so older published data needs no migration.

export const DEMO_TEMPLATE_ID = "innkeeper-demo";
export const SETUP_VERSION = 1;

export const BASE_KINDS = ["character", "organization", "location", "system", "quest"];

export const WORD_KEYS = [
  { key: "character", one: "Character", many: "Characters", hint: "A person in the story" },
  { key: "organization", one: "Organization", many: "Organizations", hint: "A group, faction, guild, school" },
  { key: "location", one: "Location", many: "Locations", hint: "Anywhere on the map" },
  { key: "system", one: "System", many: "Systems", hint: "A power, artifact or AI that has hosts" },
  { key: "quest", one: "Quest", many: "Quests", hint: "A mission, goal or task" },
  { key: "chapter", one: "Chapter", many: "Chapters", hint: "One step of the timeline" },
  { key: "volume", one: "Volume", many: "Volumes", hint: "A block of the timeline" },
  { key: "progression", one: "Cultivation", many: "Cultivation", hint: "What climbing a rank ladder is called" },
];

const CULTIVATION_RANKS = ["Mortal", "Body Tempering", "Qi Training", "Foundation Establishment", "Golden Core", "Nascent Soul", "Earth Immortal", "Heaven Immortal", "Celestial Immortal", "Demi Dao Lord", "Dao Lord", "Above Dao Lord"];

const clone = value => JSON.parse(JSON.stringify(value));
const ACTION_ID = /^[a-z0-9_]+$/;
const defaultWords = () => Object.fromEntries(WORD_KEYS.map(({ key, one, many }) => [key, { one, many }]));

const CURRENT_SETUP = {
  version: SETUP_VERSION,
  template: "cultivation",
  words: defaultWords(),
  hiddenKinds: [],
  categories: [],
  hiddenActions: [],
  actionLabels: {},
  actionColors: {},
  customActions: [],
  genders: [
    { id: "unknown", label: "Unknown", color: "#4f8df7" },
    { id: "female", label: "Female", color: "#ef71b8" },
    { id: "male", label: "Male", color: "#4f8df7" },
  ],
  statuses: [
    { id: "unknown", label: "Unknown status", ring: "unknown", color: "#7f8da3" },
    { id: "alive", label: "Alive", ring: "alive", color: "#45c98b" },
    { id: "dead", label: "Dead", ring: "dead", color: "#ef5d67" },
  ],
  relationships: [
    { id: "friendly", label: "Friendly", color: "#45c98b" },
    { id: "hostile", label: "Hostile", color: "#ef5d67" },
    { id: "neutral", label: "Neutral", color: "#9aa9c0" },
  ],
  placeTiers: [
    { name: "Universe", label: "Universe", size: 33, top: false },
    { name: "Realm", label: "Realm", size: 31, top: true },
    { name: "World", label: "World / planet", size: 28, top: false },
    { name: "Continent", label: "Continent", size: 27, top: false },
    { name: "Country", label: "Country / empire", size: 26, top: false },
    { name: "State", label: "State / province", size: 25, top: false },
    { name: "City", label: "City / settlement", size: 24, top: false },
    { name: "District", label: "District", size: 23, top: false },
    { name: "Site", label: "Site / estate", size: 22, top: false },
    { name: "Building", label: "Building", size: 21, top: false },
    { name: "Room", label: "Room / area", size: 20, top: false },
    { name: "Other", label: "Other", size: 22, top: false },
  ],
  defaultPlaceTier: "Site",
  lists: {
    grades: ["Destiny", "Fate", "Divine", "Oblivion", "Death", "Spirit", "Life", "Chaos"],
    questBadges: ["Hidden", "World", "Chain", "Daily", "Urgent", "Punishment"],
    locationRoles: ["Headquarters", "Branch", "Base", "Territory", "Outpost"],
    identityRelations: ["Clone", "Avatar", "Persona", "Public face", "Puppet", "Fragment"],
    residenceRoles: ["Home", "Permanent resident", "Temporary lodging", "Staff quarters"],
  },
};

const blankSetup = () => {
  const setup = clone(CURRENT_SETUP);
  setup.template = "blank";
  Object.assign(setup.words, {
    organization: { one: "Group", many: "Groups" },
    system: { one: "Power", many: "Powers" },
    progression: { one: "Level", many: "Levels" },
  });
  setup.genders = [
    { id: "unknown", label: "Unspecified", color: "#8b7cf6" },
    { id: "female", label: "Female", color: "#ef71b8" },
    { id: "male", label: "Male", color: "#4f8df7" },
    { id: "other", label: "Other", color: "#22c7b8" },
  ];
  setup.placeTiers = [
    { name: "World", label: "World", size: 31, top: true },
    { name: "Region", label: "Region", size: 27, top: false },
    { name: "Town", label: "Town", size: 24, top: false },
    { name: "Building", label: "Building", size: 21, top: false },
    { name: "Room", label: "Room", size: 20, top: false },
  ];
  setup.defaultPlaceTier = "Town";
  setup.lists = { grades: [], questBadges: ["Main", "Side"], locationRoles: ["Headquarters", "Branch"], identityRelations: ["Alter ego", "Disguise"], residenceRoles: ["Home"] };
  return setup;
};

export const TEMPLATES = [
  { id: DEMO_TEMPLATE_ID, name: "The Innkeeper (current setup + demo story)", summary: "Everything as it is today, with the sample cast and chapters.", demo: true },
  { id: "cultivation", name: "Cultivation novel (current setup, empty)", summary: "Today's names, ranks and place levels, with no cast or events.", demo: false },
  { id: "blank", name: "Blank — make it your own", summary: "Plain names and a five-step ladder. Rename anything.", demo: false },
];

export function templateSetup(id) {
  if (id === "blank") return blankSetup();
  const setup = clone(CURRENT_SETUP);
  setup.template = id === DEMO_TEMPLATE_ID ? DEMO_TEMPLATE_ID : "cultivation";
  return setup;
}

export function templateTracks(id) {
  return id === "blank"
    ? [{ id: "level", name: "Level", levels: ["Level 1", "Level 2", "Level 3", "Level 4", "Level 5"] }]
    : [{ id: "cultivation", name: "Cultivation", levels: [...CULTIVATION_RANKS] }];
}

export function slugId(text, taken = []) {
  const base = String(text || "").toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "item";
  let id = base, n = 2;
  while (taken.includes(id)) id = `${base}-${n++}`;
  return id;
}

const text = value => String(value ?? "").trim();
// The author's words are written into the page in many places, and a template file can come from
// anybody, so nothing that could open a tag or close an attribute is kept.
const word = value => text(value).replace(/[<>"`]/g, "").trim().slice(0, 80);
const colour = (value, fallback = "#9aa9c0") => /^#[0-9a-f]{6}$/i.test(text(value)) ? text(value).toLowerCase() : fallback;

// Ids end up in class names and stored events, so they are always cleaned, never trusted.
function namedRows(rows, extra) {
  const taken = [];
  return (Array.isArray(rows) ? rows : []).filter(row => row && word(row.label)).map(row => {
    const id = slugId(row.id || row.label, taken);
    taken.push(id);
    return { id, label: word(row.label), color: colour(row.color), ...(extra ? extra(row) : {}) };
  });
}

// Takes anything — nothing, an old story, a hand-edited template file — and returns a whole setup.
export function normalizeSetup(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const base = source.template === "blank" ? blankSetup() : clone(CURRENT_SETUP);
  const setup = { ...base, template: text(source.template) || base.template, version: SETUP_VERSION };

  WORD_KEYS.forEach(({ key }) => {
    const given = source.words?.[key];
    if (given && word(given.one)) setup.words[key] = { one: word(given.one), many: word(given.many) || word(given.one) };
  });

  setup.hiddenKinds = (Array.isArray(source.hiddenKinds) ? source.hiddenKinds : []).filter(kind => BASE_KINDS.includes(kind) && kind !== "character");
  setup.hiddenActions = (Array.isArray(source.hiddenActions) ? source.hiddenActions : []).map(text).filter(Boolean);
  setup.actionLabels = Object.fromEntries(Object.entries(source.actionLabels || {}).map(([k, v]) => [k, word(v)]).filter(([k, v]) => v && ACTION_ID.test(k)));
  setup.actionColors = Object.fromEntries(Object.entries(source.actionColors || {}).filter(([k, v]) => ACTION_ID.test(k) && /^#[0-9a-f]{6}$/i.test(text(v))));

  setup.categories = namedRows(source.categories, row => ({ base: BASE_KINDS.includes(row.base) && row.base !== "quest" ? row.base : "character" }));
  setup.customActions = namedRows(source.customActions, row => ({ sentence: text(row.sentence) }));

  const genders = namedRows(source.genders);
  if (genders.length) setup.genders = genders;

  // The graph itself sets these (an appearance means alive, a corpse means dead), so they stay.
  const statuses = namedRows(source.statuses, row => ({ ring: ["alive", "dead", "unknown"].includes(row.ring) ? row.ring : "unknown" }));
  if (statuses.length) {
    CURRENT_SETUP.statuses.forEach(needed => { if (!statuses.some(row => row.id === needed.id)) statuses.push({ ...needed }); });
    setup.statuses = statuses;
  }

  // "neutral" is what two people are before anything else is said, so there is always one.
  const relationships = namedRows(source.relationships);
  if (relationships.length) {
    if (!relationships.some(row => row.id === "neutral")) relationships.push({ ...CURRENT_SETUP.relationships[2] });
    setup.relationships = relationships;
  }

  const seen = new Set();
  const tiers = (Array.isArray(source.placeTiers) ? source.placeTiers : []).filter(tier => {
    const key = word(tier?.name || tier?.label).toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(tier => ({ name: word(tier.name || tier.label), label: word(tier.label || tier.name), size: Math.min(40, Math.max(17, Number(tier.size) || 22)), top: tier.top === true }));
  if (tiers.length) setup.placeTiers = tiers;
  const wanted = word(source.defaultPlaceTier);
  setup.defaultPlaceTier = setup.placeTiers.some(tier => tier.name === wanted) ? wanted
    : setup.placeTiers.some(tier => tier.name === setup.defaultPlaceTier) ? setup.defaultPlaceTier : setup.placeTiers.at(-1).name;

  Object.keys(CURRENT_SETUP.lists).forEach(key => {
    if (Array.isArray(source.lists?.[key])) setup.lists[key] = source.lists[key].map(word).filter(Boolean);
  });
  return setup;
}

// Returns a function that rewrites the app's own wording into the author's words. It is only ever
// given interface text — never names or prose the author wrote.
export function makeTranslator(setup) {
  const words = setup?.words || {};
  const swaps = new Map();
  const add = (from, to) => { if (to && from.toLowerCase() !== to.toLowerCase()) swaps.set(from.toLowerCase(), to); };
  WORD_KEYS.forEach(({ key, one, many }) => {
    const mine = words[key];
    if (!mine) return;
    add(many, mine.many);
    add(one, mine.one);
  });
  const place = words.location;
  if (place && place.one.toLowerCase() !== "location") { add("Places", place.many); add("Place", place.one); }
  // "Cultivation level" would read "Level level" in a story that calls the ladder Level.
  const ladder = words.progression?.one || "";
  if (/\b(level|rank|tier|grade)s?$/i.test(ladder)) swaps.set("cultivation level", ladder);
  if (!swaps.size) return value => value;
  const pattern = new RegExp(`\\b(?:(an?) )?(${[...swaps.keys()].sort((a, b) => b.length - a.length).join("|")})\\b`, "gi");
  const matchCase = (model, word) => {
    if (model.length > 1 && model === model.toUpperCase()) return word.toUpperCase();
    if (model[0] === model[0].toUpperCase()) return word[0].toUpperCase() + word.slice(1);
    return word === word.toUpperCase() && word.length > 1 ? word : word[0].toLowerCase() + word.slice(1);
  };
  return value => String(value ?? "").replace(pattern, (whole, article, found) => {
    const next = matchCase(found, swaps.get(found.toLowerCase()));
    if (!article) return next;
    const fixed = /^[aeiou]/i.test(next) ? "an" : "a";
    return `${article[0] === "A" ? fixed[0].toUpperCase() + fixed.slice(1) : fixed} ${next}`;
  });
}

// Colours the author picked, written once as a stylesheet.
export function setupStyles(setup) {
  const rules = [];
  setup.genders.forEach(row => rules.push(`.core-${row.id}{fill:${row.color}}`, `.dot.gender-${row.id}{background:${row.color}}`));
  setup.statuses.forEach(row => {
    const shape = row.ring === "alive" ? "stroke-width:4" : row.ring === "dead" ? "stroke-width:4;stroke-dasharray:5 4" : "stroke-width:3;stroke-dasharray:2 5";
    rules.push(`.life-${row.id}{fill:none;stroke:${row.color};${shape}}`, `.ring.status-${row.id}{border-color:${row.color}}`);
  });
  setup.relationships.forEach(row => rules.push(`.line-key.${row.id}{background:${row.color}}`, `.relation-card.${row.id}{border-left-color:${row.color}}`, `.summary-pills .tone-${row.id}{border-color:${row.color};color:${row.color}}`));
  setup.categories.forEach(row => rules.push(`.node.category-${row.id} :is(circle[class*="core-"],polygon,path.location-shape,.system-core){stroke:${row.color};stroke-width:4}`, `.dot.category-${row.id}{background:transparent;border:3px solid ${row.color};box-sizing:border-box}`));
  [...Object.entries(setup.actionColors), ...setup.customActions.map(row => [`custom-${row.id}`, row.color])]
    .forEach(([type, value]) => rules.push(`.event-type.event-${type}{color:${value};border-color:${value}}`, `.timeline-dot.event-${type}{background:${value}}`));
  return rules.join("\n");
}

export function fillSentence(sentence, parts) {
  return String(sentence || "").replace(/\{(source|target|value|location)\}/g, (_, key) => parts[key] || "…");
}

// A template file carries the setup and the ladders — the shape of a story, none of its content.
export function templateFile(name, data) {
  return { kind: "living-story-template", version: SETUP_VERSION, name: text(name) || "My template", setup: normalizeSetup(data.setup), progressionTracks: clone(data.progressionTracks || templateTracks(data.setup?.template)) };
}

export function readTemplateFile(parsed) {
  if (!parsed || parsed.kind !== "living-story-template" || !parsed.setup) return null;
  const tracks = (Array.isArray(parsed.progressionTracks) ? parsed.progressionTracks : [])
    .filter(track => track && text(track.id) && Array.isArray(track.levels) && track.levels.map(text).filter(Boolean).length)
    .map(track => ({ id: text(track.id), name: text(track.name) || text(track.id), levels: track.levels.map(text).filter(Boolean) }));
  const setup = normalizeSetup(parsed.setup);
  if (setup.template === DEMO_TEMPLATE_ID) setup.template = "cultivation";
  return { kind: parsed.kind, version: SETUP_VERSION, name: text(parsed.name) || "My template", setup, progressionTracks: tracks.length ? tracks : templateTracks(setup.template) };
}

export function emptyStory({ name, setup, progressionTracks }) {
  const shape = normalizeSetup(setup);
  return {
    schemaVersion: 24, novel: text(name) || "My story", setup: shape, moments: [], lexicon: [],
    volumes: [{ id: "v1", name: `${shape.words.volume.one} 1`, from: 1, to: 40 }],
    progressionTracks: clone(progressionTracks), cultivationLevels: [...progressionTracks[0].levels],
    chapterUrlTemplate: "", chapterSources: {}, entities: [], events: [],
  };
}
