import test from "node:test";
import assert from "node:assert/strict";
import { DEMO_TEMPLATE_ID, emptyStory, fillSentence, makeTranslator, normalizeSetup, readTemplateFile, setupStyles, templateFile, templateSetup, templateTracks } from "../src/setup.js";

test("a story with no setup reads as the original cultivation vocabulary", () => {
  const setup = normalizeSetup(undefined);
  assert.deepEqual(setup.relationships.map(row => row.id), ["friendly", "hostile", "neutral"]);
  assert.equal(setup.placeTiers.find(tier => tier.top).name, "Realm");
  assert.equal(setup.words.progression.one, "Cultivation");
  const T = makeTranslator(setup);
  assert.equal(T("Chapter 4 · Cultivation"), "Chapter 4 · Cultivation");
});

test("renamed words are applied with matching case, plurals and articles", () => {
  const setup = templateSetup("blank");
  setup.words.chapter = { one: "Episode", many: "Episodes" };
  const T = makeTranslator(normalizeSetup(setup));
  assert.equal(T("Chapter 4"), "Episode 4");
  assert.equal(T("3 chapters"), "3 episodes");
  assert.equal(T("a chapter"), "an episode");
  assert.equal(T("an organization"), "a group");
  assert.equal(T("SYSTEM"), "POWER");
});

test("renamed words are replaced in one pass, so a new name is never renamed again", () => {
  const setup = normalizeSetup({ words: { system: { one: "Magic System", many: "Magic Systems" }, quest: { one: "System", many: "Systems" } } });
  assert.equal(makeTranslator(setup)("system quest"), "magic System system");
});

test("hostile or broken input is cleaned into a whole setup", () => {
  const setup = normalizeSetup({
    genders: [{ id: "x\"} body{", label: "Void", color: "red;}" }],
    relationships: [{ label: "Rival", color: "#ff0000" }],
    statuses: [{ label: "Sealed", ring: "sideways" }],
    placeTiers: [{ name: "Plane", size: 900 }, { name: "plane" }],
    hiddenKinds: ["character", "quest"],
  });
  assert.match(setup.genders[0].id, /^[a-z0-9-]+$/);
  assert.equal(setup.genders[0].color, "#9aa9c0");
  assert.deepEqual(setup.relationships.map(row => row.id), ["rival", "neutral"]);
  assert.deepEqual(setup.statuses.map(row => row.id), ["sealed", "unknown", "alive", "dead"]);
  assert.deepEqual(setup.placeTiers.map(tier => [tier.name, tier.size]), [["Plane", 40]]);
  assert.equal(setup.defaultPlaceTier, "Plane");
  assert.deepEqual(setup.hiddenKinds, ["quest"]);
  assert.doesNotMatch(setupStyles(setup), /(^|[\s}])body\{|red;/m);
});

test("a template file round-trips the setup and ladders without any story content", () => {
  const data = { setup: templateSetup("blank"), progressionTracks: [{ id: "rank", name: "Rank", levels: ["Rookie", "Captain"] }], entities: [{ id: "secret" }] };
  const file = JSON.parse(JSON.stringify(templateFile("Mine", data)));
  assert.equal(file.entities, undefined);
  const back = readTemplateFile(file);
  assert.deepEqual(back.progressionTracks, data.progressionTracks);
  assert.equal(back.setup.words.organization.one, "Group");
  assert.equal(readTemplateFile({ entities: [] }), null);
});

test("a loaded template can never claim the demo's sample profiles", () => {
  const file = templateFile("Copy", { setup: templateSetup(DEMO_TEMPLATE_ID), progressionTracks: templateTracks("cultivation") });
  assert.notEqual(readTemplateFile(file).setup.template, DEMO_TEMPLATE_ID);
});

test("a new story from a template is empty and valid for publishing", () => {
  const story = emptyStory({ name: "Ash", setup: templateSetup("blank"), progressionTracks: templateTracks("blank") });
  assert.equal(story.novel, "Ash");
  assert.deepEqual([story.entities, story.events], [[], []]);
  assert.equal(story.volumes.length, 1);
});

test("invented action sentences fill their blanks", () => {
  assert.equal(fillSentence("{source} betrays {target} at {location}.", { source: "Ana", target: "Bo" }), "Ana betrays Bo at ….");
});

test("words from a shared template cannot carry markup or style rules into the page", () => {
  const setup = normalizeSetup({
    words: { chapter: { one: '<img src=x onerror=alert(1)>', many: '"x' } },
    actionColors: { "x{}body": "#ffffff", cultivation: "#ffffff" },
    categories: [{ label: "<b>Bad</b>" }],
  });
  assert.doesNotMatch(JSON.stringify([setup.words, setup.categories.map(row => row.label)]), /[<>`]/);
  assert.deepEqual(Object.keys(setup.actionColors), ["cultivation"]);
});

test("a ladder called Level does not read as Level level", () => {
  assert.equal(makeTranslator(templateSetup("blank"))("Cultivation level"), "Level");
});
