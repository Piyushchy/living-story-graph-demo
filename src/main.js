import "./style.css";
import { normalizeIdentityIntroductionOrder } from "./order.js";
import { DEMO_TEMPLATE_ID, TEMPLATES, emptyStory, fillSentence, makeTranslator, normalizeSetup, readTemplateFile, setupStyles, templateFile, templateSetup, templateTracks } from "./setup.js";
import { readSetupBody, renderSetupBody, setupEditorShell, templateOptions } from "./setup-editor.js";

const COLORS = { friendly: "#45c98b", hostile: "#ef5d67", neutral: "#9aa9c0" };
const MARKED_EVENT_TYPES = new Set(["cultivation","relationship","status","alias","display_name","identity_parent","membership","movement","residency","location_parent","organization_location","system_host","system_parent","system_location","system_merge","system_end","departure","system_rank","quest_issue","quest_progress","quest_end","quest_part","quest_update","quest_contribution"]);
const EVENT_TYPE_COLORS = { cultivation:"#e8ad3c",relationship:"#45c98b",status:"#ef5d67",alias:"#9f7aea",display_name:"#7dd3fc",identity_parent:"#c084fc",membership:"#4f8df7",movement:"#22c7b8",residency:"#55d6a7",location_parent:"#f2c95e",organization_location:"#c084fc",meeting:"#27b8b8",conversation:"#ffd479",system_host:"#b98cff",system_parent:"#b98cff",system_location:"#8f74c4",system_merge:"#8f74c4",system_end:"#ef5d67",departure:"#8b93a7",system_rank:"#ffd479",quest_issue:"#ffb347",quest_progress:"#7dd3fc",quest_end:"#45c98b",quest_part:"#e8ad3c",quest_update:"#9f7aea",quest_contribution:"#22c7b8",awareness:"#36a8d4",mention:"#7f8da3",appearance:"#ef71b8",corpse_appearance:"#ef5d67",note:"#edf2ff" };
// What counts as a turning point for one person: the things that change who they are, what they
// hold, or where they stand — not every mention and meeting along the way.
// What may stand on either side of a clone / avatar / merged-identity link.
const IDENTITY_KINDS = new Set(["character","system"]);
// A conversation is not only people talking. A system speaks to its host, and some places in this
// story speak for themselves — anything that stands on the graph can hold one. A quest cannot: it
// is a record of terms, not a voice.
const CAN_SPEAK = new Set(["character","system","organization","location"]);
// Actions that undo or end something, where the wording of the thing being ended is not needed.
const REMOVAL_ACTIONS = new Set(["remove","end","close","withdraw"]);
const MAJOR_EVENT_TYPES = new Set(["appearance","corpse_appearance","cultivation","status","display_name","identity_parent","relationship","membership","system_host","system_rank","quest_end"]);
const STORAGE_KEY = "living-story-graph-demo-v1";
const VIEW_STATE_KEY = "living-story-graph-view-state-v1";
const PUBLISH_DIRTY_KEY = "living-story-graph-publish-dirty-v1";
const CHAPTER_REF_TOGGLE_KEY = "living-story-graph-chapter-refs-v1";
const SLIDER_MODE_KEY = "living-story-graph-slider-mode-v1";
const CHAPTER_REF_HINT_SEEN_KEY = "living-story-graph-chapter-ref-hint-seen-v1";
const SVG_NS = "http://www.w3.org/2000/svg";
const CULTIVATION_LEVELS = ["Mortal","Body Tempering","Qi Training","Foundation Establishment","Golden Core","Nascent Soul","Earth Immortal","Heaven Immortal","Celestial Immortal","Demi Dao Lord","Dao Lord","Above Dao Lord"];

const sampleData = {
  schemaVersion: 24,
  novel: "The Innkeeper — graph demonstration",
  // Words the story gives its own meaning to. Wherever one is written, it becomes a link out —
  // written once here rather than marked up every time it is mentioned.
  lexicon: [],
  // Combining actions changes nothing about what happens — it only says that these belong to
  // one moment, so they land together and the reader is given one sentence for them.
  moments: [
    { id: "m-inn-place", message: "The Midnight Inn Lobby stands in the Midnight Inn Estate, in the city of Stonevale, on the world Verdan.", members: ["hier-1","hier-2","hier-3"] }
  ],
  volumes: [
    { id: "v1", name: "Volume 1", from: 1, to: 40 },
    { id: "v2", name: "Volume 2", from: 41, to: 80 },
    { id: "v3", name: "Volume 3", from: 81, to: 120 }
  ],
  cultivationLevels: CULTIVATION_LEVELS,
  progressionTracks: [{ id: "cultivation", name: "Cultivation", levels: CULTIVATION_LEVELS }],
  entities: [
    { id: "inn", kind: "organization", name: "Midnight Inn", intro: 1, description: "A growing inter-realm sanctuary and organization." },
    { id: "jotun", kind: "organization", name: "Jotun Empire", intro: 30, description: "A major empire active across the story." },
    { id: "garden", kind: "organization", name: "Primordial Garden", intro: 45, description: "A primordial domain connected to Eclipse." },
    { id: "inn-estate", kind: "location", locationType: "Site", name: "Midnight Inn Estate", intro: 1, description: "The complete grounds and buildings controlled by the Midnight Inn." },
    { id: "inn-lobby", kind: "location", locationType: "Room", name: "Midnight Inn Lobby", intro: 1, description: "The Inn's central arrival hall and meeting place." },
    { id: "garden-realm", kind: "location", locationType: "Realm", name: "Primordial Garden Realm", intro: 45, description: "An ancient garden realm where primordial beings gather." },
    { id: "azure-realm", kind: "location", locationType: "Realm", name: "Azure Mortal Realm", intro: 1, description: "The mortal realm that contains the worlds where the Midnight Inn first took root." },
    { id: "verdan", kind: "location", locationType: "World", name: "Verdan", intro: 1, description: "A temperate world inside the Azure Mortal Realm." },
    { id: "stonevale", kind: "location", locationType: "City", name: "Stonevale", intro: 1, description: "The trade city on Verdan where the Midnight Inn was built." },
    { id: "garden-heart", kind: "location", locationType: "Site", name: "Heart of the Garden", intro: 45, description: "The still centre of the Primordial Garden Realm." },
    { id: "inn-system", kind: "system", name: "Midnight Inn System", intro: 1, authority: 7, grade: "S", description: "The system bonded to Lex that runs the Inn's holdings." },
    { id: "inn-taverns", kind: "system", name: "Midnight Taverns", intro: 12, description: "The tavern branch of the Midnight Inn System. Neither its authority nor its grade is known when it is founded." },
    { id: "hearth-system", kind: "system", name: "Hearthkeeper System", intro: 18, authority: 2, grade: "C", description: "A small hearth system that the Midnight Inn System later swallowed." },
    { id: "ash-system", kind: "system", name: "Ashfall System", intro: 26, authority: 4, grade: "B", description: "A rival system destroyed in the Inn's early years." },
    { id: "warden-system", kind: "system", name: "Warden System", intro: 34, authority: 6, grade: "A", description: "An authority-graded system bonded to Vane." },
    { id: "inn-resorts", kind: "system", name: "Midnight Resorts", intro: 50, authority: 5, grade: "A-", description: "The resort branch of the Midnight Inn System." },
    { id: "q-hearth", kind: "quest", issuer: "inn-system", name: "Keep the Hearth Lit", intro: 4, questBadge: "World", timeLimit: "Until the winter breaks", achievements: ["First Innkeeper"], failure: "The Inn loses its licence and Lex loses the deed.", description: "Hold the Midnight Inn open through the whole of the first winter. Three tasks make up the chain." },
    { id: "q-stock", kind: "quest", issuer: "inn-system", name: "Stock the Cellar", intro: 4, timeLimit: "Seven days", description: "Fill the Inn's cellar before the roads close." },
    { id: "q-cook", kind: "quest", issuer: "inn-system", name: "Find a Cook", intro: 8, failure: "The kitchen stays shut for a month.", description: "Hire someone who can feed a full house." },
    { id: "q-winter", kind: "quest", issuer: "inn-system", name: "Survive the Long Frost", intro: 18, countsAlone: true, questBadge: "Urgent", rating: "S", timeLimit: "Ninety days", failure: "Authority falls by one and the Hearthkeeper System is recalled.", description: "Keep every guest alive until the thaw." },
    { id: "q-envoy", kind: "quest", issuer: "inn-system", name: "Answer the Jotun Envoy", intro: 26, questBadge: "Hidden", achievements: ["Spoken For"], failure: "The Jotun Empire marks the Inn as hostile.", description: "Meet Envoy Luthor without giving the Inn away. Nobody was told this quest existed." },
    { id: "q-ledger", kind: "quest", issuer: "inn-system", name: "Balance the Winter Ledger", intro: 30, timeLimit: "Before the spring audit", description: "A quest with no reward stated — the ledger simply has to balance." },
    { id: "q-anomaly", kind: "quest", issuer: "warden-system", name: "Investigate the anomaly in the Azure Mortal Realm", intro: 20, questBadge: "Urgent", rating: "SSS", description: "Find whatever is bending the realm's edges. The terms of this one grew as the story turned — the objectives below were added chapter by chapter, not split into new quests." },
    { id: "q-caravan", kind: "quest", issuer: "inn-system", name: "Bring the Stonevale Caravan Through", intro: 28, description: "Lex and Vane are told to get the caravan across the pass together. Their systems are not the same and neither is their share of the work." },
    { id: "lex", kind: "character", name: "Lex", gender: "male", mentioned: 1, appeared: 1, description: "Founder and central figure of the Midnight Inn." },
    { id: "mary", kind: "character", name: "Mary", gender: "female", mentioned: 8, appeared: 8, description: "An administrator and adviser within the Inn." },
    { id: "gerald", kind: "character", name: "Gerald", gender: "male", mentioned: 18, appeared: 22, description: "A charming host known for welcoming guests." },
    { id: "luthor", kind: "character", name: "Luthor", gender: "male", mentioned: 18, appeared: 18, description: "A reliable but dangerous member of the Inn." },
    { id: "eclipse", kind: "character", name: "Eclipse", gender: "female", mentioned: 45, appeared: 58, description: "An ancient primordial queen whose identity resists perception." },
    { id: "caravan-hands", kind: "character", name: "Four caravan hands", gender: "unknown", mentioned: null, appeared: 28, description: "The crew who bring the Stonevale caravan through — one figure until the story picks somebody out of it." },
    { id: "mira", kind: "character", name: "Mira", gender: "female", mentioned: null, appeared: 29, description: "The hand who speaks up, and the only one of the four the story keeps." },
    { id: "vane", kind: "character", name: "Vane", gender: "female", mentioned: 30, appeared: 33, description: "A warden of Stonevale, bonded to the Warden System." },
    { id: "halden", kind: "character", name: "Halden", gender: "male", mentioned: 36, appeared: 36, description: "A courier whose body is found before he is ever seen alive." },
    { id: "eclipse-veil", kind: "character", name: "The Veil", gender: "female", mentioned: 62, appeared: 62, description: "An avatar Eclipse wears when she walks outside the Garden." }
  ],
  events: [
    { id: "e1", chapter: 1, type: "cultivation", source: "lex", level: 1, value: "Mortal", description: "Lex is recorded at Mortal cultivation." },
    { id: "e2", chapter: 1, type: "status", source: "lex", value: "alive", description: "Lex is alive." },
    { id: "e3", chapter: 1, type: "alias", source: "lex", value: "Innkeeper", description: "The identity Innkeeper becomes known." },
    { id: "e4", chapter: 1, type: "membership", source: "lex", target: "inn", value: "Founder", action: "join", description: "Lex establishes the Midnight Inn." },
    { id: "e5", chapter: 8, type: "cultivation", source: "mary", level: 4, value: "Foundation Establishment", description: "Mary is recorded at Foundation Establishment cultivation." },
    { id: "e6", chapter: 8, type: "status", source: "mary", value: "alive", description: "Mary is alive." },
    { id: "e7", chapter: 8, type: "membership", source: "mary", target: "inn", value: "Administrator", action: "join", description: "Mary joins the Inn as administrator." },
    { id: "e8", chapter: 8, type: "meeting", source: "lex", target: "mary", description: "Lex and Mary meet." },
    { id: "e9", chapter: 8, type: "relationship", source: "lex", target: "mary", value: "friendly", description: "Lex and Mary establish a friendly relationship." },
    { id: "e10", chapter: 18, type: "cultivation", source: "luthor", level: 6, value: "Nascent Soul", description: "Luthor is recorded at Nascent Soul cultivation." },
    { id: "e11", chapter: 18, type: "status", source: "luthor", value: "alive", description: "Luthor is alive." },
    { id: "e12", chapter: 18, type: "membership", source: "luthor", target: "inn", value: "Staff", action: "join", description: "Luthor joins the Inn staff." },
    { id: "e13", chapter: 18, type: "meeting", source: "lex", target: "luthor", personas: { lex: "the Innkeeper" }, description: "Lex and Luthor meet — though what Luthor meets is the Innkeeper." },
    { id: "e14", chapter: 18, type: "relationship", source: "lex", target: "luthor", value: "friendly", description: "Lex and Luthor begin as friendly allies." },
    { id: "e15", chapter: 18, type: "mention", source: "gerald", description: "Gerald is mentioned for the first time." },
    { id: "e16", chapter: 22, type: "cultivation", source: "gerald", level: 1, value: "Mortal", description: "Gerald is recorded at Mortal cultivation." },
    { id: "e17", chapter: 22, type: "status", source: "gerald", value: "alive", description: "Gerald is alive." },
    { id: "e18", chapter: 22, type: "membership", source: "gerald", target: "inn", value: "Host", action: "join", description: "Gerald joins the Midnight Inn as a host." },
    { id: "e19", chapter: 22, type: "meeting", source: "mary", target: "gerald", description: "Mary and Gerald meet." },
    { id: "e20", chapter: 22, type: "relationship", source: "mary", target: "gerald", value: "neutral", description: "Mary and Gerald begin with a neutral relationship." },
    { id: "e21", chapter: 22, type: "meeting", source: "gerald", target: "luthor", description: "Gerald and Luthor meet." },
    { id: "e22", chapter: 22, type: "relationship", source: "gerald", target: "luthor", value: "neutral", description: "Gerald and Luthor have a neutral relationship." },
    { id: "crowd-1", chapter: 28, order: 8, type: "appearance", source: "caravan-hands", creationManaged: true, description: "Four caravan hands appear for the first time." },
    { id: "crowd-2", chapter: 29, order: 1, type: "appearance", source: "mira", creationManaged: true, description: "Mira appears for the first time." },
    { id: "crowd-3", chapter: 29, order: 2, type: "part_of", source: "mira", target: "caravan-hands", action: "add", description: "Mira is one of the four caravan hands." },
    { id: "crowd-4", chapter: 29, order: 3, type: "conversation", source: "mira", target: null, characters: ["mira", "lex"], location: "stonevale", description: "One of the hands speaks up about the pass, and turns out to be called Mira." },
    { id: "crowd-5", chapter: 31, order: 1, type: "departure", source: "caravan-hands", action: "add", withInside: false, ghost: true, value: "The caravan is through and the crew go their own way", description: "Four caravan hands are gone from here on: the caravan is through and the crew go their own way." },
    { id: "e23", chapter: 30, type: "membership", source: "luthor", target: "jotun", value: "Envoy", action: "join", description: "Luthor becomes an envoy of the Jotun Empire." },
    { id: "e24", chapter: 35, type: "alias", source: "gerald", value: "Golf Cart Gerald", description: "The identity Golf Cart Gerald becomes known." },
    { id: "e25", chapter: 45, type: "mention", source: "eclipse", description: "Eclipse is mentioned but has not appeared." },
    { id: "e26", chapter: 45, type: "awareness", source: "eclipse", target: "gerald", description: "Eclipse mentions Gerald and knows he exists." },
    { id: "e27", chapter: 45, type: "relationship", source: "gerald", target: "eclipse", value: "neutral", description: "The known relation between Gerald and Eclipse is neutral." },
    { id: "e28", chapter: 45, type: "cultivation", source: "lex", level: 6, value: "Nascent Soul", description: "Lex reaches Nascent Soul cultivation." },
    { id: "e29", chapter: 48, type: "alias", source: "luthor", value: "Prince of Hell", description: "The identity Prince of Hell becomes known." },
    { id: "e30", chapter: 50, type: "awareness", source: "gerald", target: "eclipse", description: "Gerald becomes aware of Eclipse; awareness is mutual." },
    { id: "e31", chapter: 50, type: "relationship", source: "lex", target: "luthor", value: "hostile", description: "Lex and Luthor's relationship turns hostile." },
    { id: "e32", chapter: 55, type: "awareness", source: "eclipse", target: "lex", description: "Eclipse becomes aware of Lex, but Lex is unaware of Eclipse." },
    { id: "e33", chapter: 58, order: 3, type: "appearance", source: "eclipse", location: "garden-realm", description: "Eclipse appears for the first time." },
    { id: "e33b", chapter: 45, order: 5, type: "cultivation", source: "eclipse", level: 7, atLeast: true, description: "Nobody in the Garden can read Eclipse: all that is certain is that she is at least an Earth Immortal." },
    { id: "e34", chapter: 58, order: 4, type: "cultivation", source: "eclipse", location: "garden-realm", level: 9, value: "Primordial", description: "Eclipse is revealed at Primordial cultivation, equivalent to Celestial Immortal." },
    { id: "e35", chapter: 58, order: 5, type: "status", source: "eclipse", location: "garden-realm", value: "alive", description: "Eclipse is alive." },
    { id: "e36", chapter: 58, order: 6, type: "alias", source: "eclipse", location: "garden-realm", value: "Primordial Queen", description: "The identity Primordial Queen becomes known." },
    { id: "e37", chapter: 58, order: 7, type: "membership", source: "eclipse", target: "garden", location: "garden-realm", value: "Queen", action: "join", description: "Eclipse is revealed as Queen of the Primordial Garden." },
    { id: "e38", chapter: 58, order: 8, type: "meeting", source: "gerald", target: "eclipse", location: "garden-realm", description: "Gerald and Eclipse meet; awareness arrows become a normal relation line." },
    { id: "e39", chapter: 58, order: 9, type: "meeting", source: "lex", target: "eclipse", location: "garden-realm", description: "Lex meets Eclipse without prior mutual awareness." },
    { id: "e40", chapter: 58, order: 10, type: "relationship", source: "lex", target: "eclipse", location: "garden-realm", value: "hostile", description: "Lex and Eclipse begin with a hostile relationship." },
    { id: "loc-1", chapter: 1, order: 1, type: "movement", source: "lex", location: "inn-lobby", description: "Lex enters the Midnight Inn Lobby." },
    { id: "loc-2", chapter: 8, order: 1, type: "movement", source: "mary", location: "inn-lobby", description: "Mary begins working from the Midnight Inn Lobby." },
    { id: "loc-3", chapter: 18, order: 1, type: "movement", source: "luthor", location: "inn-lobby", description: "Luthor arrives in the Midnight Inn Lobby." },
    { id: "loc-4", chapter: 22, order: 1, type: "movement", source: "gerald", location: "inn-lobby", description: "Gerald takes up his post in the Midnight Inn Lobby." },
    { id: "loc-5", chapter: 45, order: 1, type: "movement", source: "eclipse", location: "garden-realm", description: "Eclipse is present somewhere within the Primordial Garden Realm." },
    { id: "loc-6", chapter: 58, order: 1, type: "movement", source: "gerald", location: "garden-realm", description: "Gerald enters the Primordial Garden Realm." },
    { id: "loc-7", chapter: 58, order: 2, type: "movement", source: "lex", location: "garden-realm", description: "Lex enters the Primordial Garden Realm." },
    { id: "loc-9", chapter: 58, order: 3, type: "movement", source: "eclipse", location: "garden-heart", description: "Eclipse withdraws into the Heart of the Garden." },
    { id: "loc-8", chapter: 58, order: 99, type: "movement", source: "lex", location: "inn-lobby", description: "Lex returns to the Midnight Inn Lobby later in the chapter." },
    { id: "orgloc-1", chapter: 1, order: 2, type: "organization_location", source: "inn", location: "inn-lobby", value: "Headquarters", action: "open", description: "The Midnight Inn Lobby serves as the Midnight Inn's headquarters." },
    { id: "orgloc-2", chapter: 45, order: 2, type: "organization_location", source: "garden", location: "garden-realm", value: "Headquarters", action: "open", description: "The Primordial Garden Realm is the Primordial Garden's headquarters." },
    { id: "hier-1", chapter: 1, order: 3, type: "location_parent", source: "inn-lobby", location: "inn-estate", action: "add", description: "The Midnight Inn Lobby is inside the Midnight Inn Estate." },
    { id: "hier-2", chapter: 1, order: 3, type: "location_parent", source: "inn-estate", location: "stonevale", action: "add", description: "The Midnight Inn Estate stands inside the city of Stonevale." },
    { id: "hier-3", chapter: 1, order: 3, type: "location_parent", source: "stonevale", location: "verdan", action: "add", description: "Stonevale is a city of the world Verdan." },
    { id: "hier-4", chapter: 1, order: 3, type: "location_parent", source: "verdan", location: "azure-realm", action: "add", ghost: true, description: "Verdan is one of the worlds held by the Azure Mortal Realm." },
    { id: "hier-5", chapter: 45, order: 3, type: "location_parent", source: "garden-heart", location: "garden-realm", action: "add", description: "The Heart of the Garden lies at the centre of the Primordial Garden Realm." },
    { id: "sys-1", chapter: 1, order: 5, type: "system_host", source: "inn-system", target: "lex", value: "Host", action: "add", description: "The Midnight Inn System bonds to Lex as its host." },
    { id: "sys-2", chapter: 12, order: 1, type: "system_parent", source: "inn-taverns", target: "inn-system", action: "add", description: "Midnight Taverns becomes a subsystem of the Midnight Inn System." },
    { id: "sys-3", chapter: 12, order: 2, type: "system_location", source: "inn-taverns", location: "inn-lobby", value: "Tavern", action: "open", description: "Midnight Taverns opens in the Midnight Inn Lobby." },
    { id: "sys-4", chapter: 30, order: 5, type: "system_location", source: "inn-taverns", location: "stonevale", value: "Tavern", action: "open", description: "Midnight Taverns opens a second house in Stonevale." },
    { id: "sys-7", chapter: 18, order: 6, type: "system_host", source: "hearth-system", target: "lex", value: "Host", action: "add", description: "The Hearthkeeper System bonds to Lex." },
    { id: "sys-8", chapter: 26, order: 6, type: "system_merge", source: "hearth-system", target: "inn-system", action: "add", description: "The Hearthkeeper System merges into the Midnight Inn System." },
    { id: "sys-9", chapter: 26, order: 7, type: "system_host", source: "ash-system", target: "luthor", value: "Host", action: "add", description: "The Ashfall System bonds to Luthor." },
    { id: "sys-10", chapter: 30, order: 6, type: "system_end", source: "ash-system", value: "Burned out in the Jotun campaign", action: "add", description: "The Ashfall System is destroyed." },
    { id: "sys-5", chapter: 50, order: 1, type: "system_parent", source: "inn-resorts", target: "inn-system", action: "add", description: "Midnight Resorts becomes a subsystem of the Midnight Inn System." },
    { id: "sys-6", chapter: 50, order: 2, type: "system_location", source: "inn-resorts", location: "garden-realm", value: "Resort", action: "open", description: "Midnight Resorts opens inside the Primordial Garden Realm." },
    { id: "age-1", chapter: 5, order: 6, type: "age", source: "lex", value: "Around thirty", description: "Lex is described as being around thirty." },
    { id: "note-1", chapter: 15, order: 1, type: "note", source: "inn", description: "The Inn survives its first hard winter without losing a guest." },
    { id: "dn-1", chapter: 30, order: 7, type: "display_name", source: "luthor", value: "Envoy Luthor", description: "Luthor is publicly styled Envoy Luthor once the Jotun posting is announced." },
    { id: "vane-1", chapter: 30, order: 8, type: "mention", source: "vane", description: "A warden named Vane is mentioned." },
    { id: "vane-2", chapter: 33, order: 1, type: "appearance", source: "vane", description: "Vane appears alive." },
    { id: "vane-3", chapter: 33, order: 2, type: "status", source: "vane", value: "alive", description: "Vane is alive." },
    { id: "auth-1", chapter: 33, order: 3, type: "cultivation", source: "vane", level: 5, value: "Golden Core", description: "Vane is recorded at Golden Core cultivation." },
    { id: "vane-4", chapter: 33, order: 4, type: "movement", source: "vane", location: "stonevale", description: "Vane takes up her post in Stonevale." },
    { id: "vsys-1", chapter: 34, order: 1, type: "system_host", source: "warden-system", target: "vane", value: "Host", action: "add", description: "The Warden System bonds to Vane." },
    { id: "vsys-2", chapter: 34, order: 2, type: "system_location", source: "warden-system", location: "stonevale", value: "Watchpost", action: "open", description: "The Warden System opens a watchpost in Stonevale." },
    { id: "corpse-1", chapter: 36, order: 1, type: "corpse_appearance", source: "halden", description: "Halden's body is found in Stonevale before anyone has seen him alive." },
    { id: "corpse-2", chapter: 36, order: 2, type: "movement", source: "halden", location: "stonevale", description: "Halden's body is recovered in Stonevale." },
    { id: "corpse-3", chapter: 37, order: 1, type: "departure", source: "halden", action: "add", value: "Buried in Stonevale; the story never returns to him", ghost: true, description: "Halden is gone from here on: buried in Stonevale; the story never returns to him." },
    { id: "gender-1", chapter: 38, order: 1, type: "gender", source: "vane", value: "female", description: "Vane, taken for a man behind the warden's mask, is confirmed to be a woman." },
    { id: "auth-2", chapter: 39, order: 1, type: "cultivation", source: "vane", level: 6, value: "Nascent Soul", description: "Vane reaches Nascent Soul cultivation." },
    { id: "veil-1", chapter: 62, order: 1, type: "mention", source: "eclipse-veil", description: "A figure called the Veil is mentioned." },
    { id: "veil-2", chapter: 62, order: 2, type: "appearance", source: "eclipse-veil", description: "The Veil appears alive." },
    { id: "veil-3", chapter: 62, order: 3, type: "status", source: "eclipse-veil", value: "alive", description: "The Veil is alive." },
    { id: "ip-1", chapter: 62, order: 4, type: "identity_parent", source: "eclipse-veil", target: "eclipse", value: "Avatar", action: "add", description: "The Veil is revealed to be an avatar Eclipse wears outside the Garden." },
    { id: "rank-1", chapter: 20, order: 1, type: "system_rank", source: "inn-system", grade: "S+", description: "The Midnight Inn System is regraded S+ after the winter." },
    { id: "rank-2", chapter: 28, order: 1, type: "system_rank", source: "inn-system", authority: 11, description: "The Midnight Inn System's authority rises to 11." },
    { id: "rank-3", chapter: 31, order: 1, type: "system_rank", source: "ash-system", authority: 2, grade: "D", description: "The Ashfall System is broken down to authority 2, grade D, before it is destroyed." },
    { id: "rank-4", chapter: 37, order: 1, type: "system_rank", source: "warden-system", authority: 9, grade: "Death", description: "The Warden System is raised to authority 9 and regraded Death, the second-highest grade anyone has seen." },
    { id: "rank-5", chapter: 24, order: 1, type: "system_rank", source: "inn-taverns", authority: 3, grade: "B", description: "The Midnight Taverns are rated for the first time: authority 3, grade B." },
    { id: "rank-6", chapter: 25, order: 1, type: "system_rank", source: "hearth-system", grade: null, description: "The Hearthkeeper System is left ungraded in the days before the Inn swallows it." },
    { id: "qa-1", chapter: 4, order: 1, type: "quest_issue", source: "q-hearth", target: "lex", action: "issue", description: "Keep the Hearth Lit is issued to Lex." },
    { id: "qa-2", chapter: 4, order: 2, type: "quest_issue", source: "q-stock", target: "lex", action: "issue", description: "Stock the Cellar is issued to Lex." },
    { id: "qa-3", chapter: 4, order: 3, type: "quest_part", source: "q-stock", target: "q-hearth", action: "add", description: "Stock the Cellar is part of Keep the Hearth Lit." },
    { id: "qa-4", chapter: 6, order: 1, type: "quest_progress", source: "q-stock", progress: 45, description: "The cellar is nearly half filled." },
    { id: "qa-5", chapter: 8, order: 1, type: "quest_issue", source: "q-cook", target: "lex", action: "issue", description: "Find a Cook is issued to Lex." },
    { id: "qa-6", chapter: 8, order: 2, type: "quest_part", source: "q-cook", target: "q-hearth", action: "add", description: "Find a Cook is part of Keep the Hearth Lit." },
    { id: "qa-7", chapter: 9, order: 1, type: "quest_end", source: "q-stock", action: "complete", rewards: ["40 contribution points", "Cellar Key"], performance: "B", description: "Quest complete. The cellar is full, a day early." },
    { id: "qa-8", chapter: 11, order: 1, type: "quest_end", source: "q-cook", action: "complete", rewards: ["Mary's service contract", "Kitchen rights", "Authority +1"], performance: "S", description: "Quest complete. Mary takes the kitchen and stays." },
    { id: "qa-9", chapter: 18, order: 1, type: "quest_issue", source: "q-winter", target: "lex", action: "issue", description: "Survive the Long Frost is issued to Lex." },
    { id: "qa-10", chapter: 18, order: 2, type: "quest_part", source: "q-winter", target: "q-hearth", action: "add", description: "Survive the Long Frost is part of Keep the Hearth Lit." },
    { id: "qa-11", chapter: 22, order: 6, type: "quest_progress", source: "q-winter", progress: 30, description: "A month of the frost is behind them." },
    { id: "qa-12", chapter: 26, order: 8, type: "quest_issue", source: "q-envoy", target: "lex", action: "issue", ghost: true, description: "Answer the Jotun Envoy is issued to Lex, though no one is told." },
    { id: "qa-13", chapter: 30, order: 1, type: "quest_issue", source: "q-ledger", action: "issue", description: "Balance the Winter Ledger is issued, to nobody in particular." },
    { id: "qa-14", chapter: 31, order: 2, type: "quest_progress", source: "q-winter", progress: 72, description: "The worst of the frost has passed." },
    { id: "qa-15", chapter: 34, order: 1, type: "quest_end", source: "q-envoy", action: "fail", performance: "E", description: "Luthor leaves unanswered. Quest failed." },
    { id: "qn-1", chapter: 20, order: 2, type: "quest_issue", source: "q-anomaly", target: "lex", action: "issue", description: "Investigate the anomaly in the Azure Mortal Realm is issued to Lex." },
    { id: "qn-2", chapter: 20, order: 3, type: "quest_update", source: "q-anomaly", value: "Remark", description: "Your reflection is not the anomaly. You really are that ugly." },
    { id: "qn-3", chapter: 23, order: 1, type: "quest_update", source: "q-anomaly", value: "Update", description: "Anomaly signature detected. Foreign presence identified — current designation: Hollowkin." },
    { id: "qn-4", chapter: 23, order: 2, type: "quest_update", source: "q-anomaly", value: "Hint", description: "The anomaly may be related to the non-indigenous Hollowkin." },
    { id: "qn-5", chapter: 24, order: 2, type: "quest_update", source: "q-anomaly", value: "Objective", description: "Trace where the Hollowkin are coming through." },
    { id: "qn-6", chapter: 27, order: 1, type: "quest_progress", source: "q-anomaly", progress: 60, description: "The trail leads under the Garden Heart." },
    { id: "qn-7", chapter: 32, order: 1, type: "quest_end", source: "q-anomaly", action: "complete", rewards: ["Realm Seed", "Warden rank raised to Destiny", "3,000 contribution points"], performance: "SSS+", description: "Quest complete. Anomaly source: a perpetual inter-realm wormhole." },
    { id: "qn-8", chapter: 32, order: 2, type: "quest_update", source: "q-anomaly", value: "Notification", description: "Realm Seed detected. It has been planted within the system and fertilised." },
    { id: "qj-1", chapter: 28, order: 1, type: "quest_issue", source: "q-caravan", target: "lex", characters: ["lex","vane"], action: "issue", description: "Bring the Stonevale Caravan Through is issued to Lex and Vane together." },
    { id: "qj-2", chapter: 33, order: 1, type: "quest_progress", source: "q-caravan", progress: 80, description: "The caravan clears the pass; only the last stretch remains." },
    { id: "qj-3", chapter: 36, order: 1, type: "quest_end", source: "q-caravan", action: "complete", rewards: ["Split by contribution"], performance: "A+", description: "Quest complete. The caravan reaches Stonevale intact." },
    { id: "qj-4", chapter: 36, order: 2, type: "quest_contribution", source: "q-caravan", target: "lex", value: "Held the rear against the frost", rewards: ["Frostbound Cloak", "600 contribution points"], performance: "A+", description: "Lex contributed the greater share." },
    { id: "qj-5", chapter: 36, order: 3, type: "quest_contribution", source: "q-caravan", target: "vane", value: "Broke the road ahead", rewards: ["300 contribution points"], performance: "B+", description: "Vane contributed the lesser share." },
    { id: "talk-3", chapter: 5, order: 4, type: "conversation", source: "inn-system", characters: ["inn-system","lex"], location: "inn-lobby", description: "The Midnight Inn System speaks to Lex directly for the first time. Nobody else in the room hears a word of it." },
    { id: "talk-4", chapter: 59, order: 4, type: "conversation", source: "garden-heart", characters: ["garden-heart","lex","inn-system"], location: "garden-realm", description: "The Heart of the Garden answers Lex out loud, and the Midnight Inn System answers it back." },
    { id: "talk-1", chapter: 22, order: 5, type: "conversation", source: "lex", characters: ["lex","mary","gerald"], location: "inn-lobby", mentions: ["stonevale","jotun"], relation: "friendly", holds: 3, description: "Lex, Mary, and Gerald settle how the Inn will run its front of house — and what to do if the Jotun Empire ever sends word from Stonevale." },
    { id: "talk-2", chapter: 58, order: 4, type: "conversation", source: "lex", characters: ["lex","gerald","eclipse"], location: "garden-realm", description: "Lex, Gerald, and Eclipse speak in the Primordial Garden Realm." },
    { id: "home-1", chapter: 1, order: 4, type: "residency", source: "lex", location: "inn-estate", value: "Home", action: "begin", description: "Lex makes the Midnight Inn Estate his home." },
    { id: "home-2", chapter: 8, order: 4, type: "residency", source: "mary", location: "inn-estate", value: "Resident staff", action: "begin", description: "Mary begins residing at the Midnight Inn Estate as resident staff." },
    { id: "home-3", chapter: 22, order: 4, type: "residency", source: "gerald", location: "inn-estate", value: "Resident staff", action: "begin", description: "Gerald begins residing at the Midnight Inn Estate as resident staff." },
    { id: "home-4", chapter: 58, order: 11, type: "residency", source: "eclipse", location: "garden-realm", value: "Domain", action: "begin", description: "The Primordial Garden Realm is Eclipse's permanent domain." },
    { id: "e41", chapter: 62, type: "relationship", source: "mary", target: "gerald", value: "friendly", description: "Mary and Gerald's relationship becomes friendly." },
    { id: "e42", chapter: 64, type: "alias", source: "lex", value: "Keeper of the Midnight Inn", description: "Keeper of the Midnight Inn becomes a known identity." },
    { id: "e43", chapter: 65, type: "cultivation", source: "luthor", level: 8, value: "Heaven Immortal", description: "Luthor reaches Heaven Immortal cultivation." },
    { id: "e44", chapter: 71, type: "alias", source: "luthor", value: "The Reliable One", description: "The Reliable One becomes a known identity." },
    { id: "e45", chapter: 74, type: "alias", source: "eclipse", value: "Queen of Eclipsecrawlers", description: "Queen of Eclipsecrawlers becomes a known identity." },
    { id: "e46", chapter: 75, type: "cultivation", source: "mary", level: 7, value: "Ascendant", description: "Mary reaches Ascendant cultivation, equivalent to Earth Immortal." },
    { id: "e47", chapter: 90, type: "cultivation", source: "gerald", level: 6, value: "Nascent Soul", description: "Gerald reaches Nascent Soul cultivation." },
    { id: "e48", chapter: 92, type: "alias", source: "lex", value: "Leo", description: "Leo becomes a known identity of Lex." },
    { id: "e49", chapter: 95, type: "cultivation", source: "lex", level: 8, value: "Heaven Immortal", description: "Lex reaches Heaven Immortal cultivation." },
    { id: "e50", chapter: 97, type: "relationship", source: "lex", target: "eclipse", value: "friendly", description: "Lex and Eclipse's relationship becomes friendly." },
    { id: "e51", chapter: 99, type: "alias", source: "luthor", value: "Warden of Abaddon", description: "Warden of Abaddon becomes a known identity." },
    { id: "e52", chapter: 103, type: "alias", source: "eclipse", value: "She Who Cannot Be Remembered", description: "A new identity of Eclipse becomes known." },
    { id: "e53", chapter: 105, type: "membership", source: "luthor", target: "inn", value: "Staff", action: "leave", description: "Luthor's active Inn staff membership ends." },
    { id: "e54", chapter: 108, type: "status", source: "luthor", value: "dead", description: "Luthor's status changes to dead." }
  ]
};

const deepClone = value => JSON.parse(JSON.stringify(value));
// The author's own vocabulary. `var`, because it is read before a story has loaded.
var activeSetup=normalizeSetup({template:DEMO_TEMPLATE_ID}),T=value=>value;
const isUploadRoute = location.pathname.replace(/\/+$/, "") === "/upload";
let adminAuthenticated = false;
let data = deepClone(sampleData);
let selectedId = null;
let openProfileId = null;
let locationPovId = null;
let expandedLocations = new Set(), expandedSystems = new Set(), expandedCrowds = new Set();
let lastLocationView = null, lastSystemView = null, lastCrowdView = null;
let collapsingLocationId = null, locationCollapseTimer = null, lastContentFit = 0;
// Ghosts of nodes on their way into whatever took them in. They are driven by the tick rather
// than by a css transition, because the thing they are travelling to is itself still moving.
let departingGhosts = [], questPulses = [];
let emergingLocations = new Set(), emergeTimer = null;
let activePodIds = [], activePodKey = "", retiringPodIds = [], podRetireTimer = null;
// Where a pod should start its journey from, when the place already had a node of its own a
// moment ago. Without this the node flies into its new parent while its pod flies back out of
// that same parent, and the reader sees the place going two ways at once.
let podOrigins = new Map();
let currentChapter = 1;
let currentActionIndex = 0;
let chapterAutoplayTimer=null,expandedChapter=null;
let eventScrollHold=false,autoplayHeldByHover=false;
// The slider either steps a chapter at a time, gathering that chapter's actions into one stop,
// or steps every action in turn. Which one is the reader's choice, kept between visits.
let sliderStepsEvents=false;
const SELECTION_EVENT_PAGE=30;
let selectionEventPage=SELECTION_EVENT_PAGE,lastEventSelection=null,questPageActive=0,questPageSettled=0;
let activeVolume = "";
let activeView = "graph";
let wheelDelta = 0;
let eventDrafts = [];
let hostedDataStatus = "checking";
const profileLoaders = import.meta.glob("./profiles/*.js");
const profilePromises = new Map();

const app = document.querySelector("#app");
app.innerHTML = `
  <div class="app">
    <header class="topbar">
      <div class="brand"><span class="brand-mark"></span><div><strong><span class="brand-long">Living </span>Story Graph</strong><small id="novel-name"></small></div></div>
      <div class="chapter-ref-toggle-wrap">
        <button type="button" id="toggle-chapter-refs" class="chapter-ref-toggle" data-chapter-ref-toggle aria-pressed="false" title="Hover marked text to reveal its chapter"><span aria-hidden="true">🔖</span> Chapter refs</button>
        <button type="button" id="toggle-slider-mode" class="chapter-ref-toggle" aria-pressed="false" title="Step the slider a chapter at a time, or one action at a time"><span aria-hidden="true">⏱</span> <span id="slider-mode-label">By chapter</span></button>
        <div id="chapter-ref-hint" class="chapter-ref-hint" hidden role="status">
          <p><strong>Chapter references</strong> — some text here links out to another page, and some cites the chapter it's from. Turn this on, then hover marked text to see which. Press <kbd>Alt</kbd> to toggle it quickly.</p>
          <button type="button" id="dismiss-chapter-ref-hint" aria-label="Dismiss">×</button>
        </div>
      </div>
      ${isUploadRoute?"":'<nav class="tabs" aria-label="Main navigation"><button class="tab active" data-view="graph">Public graph</button></nav>'}
    </header>
    <main>
      <section id="graph-view" class="view active">
        <div class="graph-page">
          <div class="controls">
            <label class="field search-field" for="search"><span>Search — a name, or <code>mentioned:velma</code></span><div class="search-chips" id="search-chips" hidden></div><input id="search" placeholder="Try mentioned:, appears:, from:, event:, at:" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="search-results" aria-autocomplete="list"><datalist id="entity-options" hidden></datalist><div class="search-results" id="search-results" role="listbox" hidden></div></label>
            <label class="field"><span>Volume</span><select id="volume"></select></label>
            <div class="field timeline-field"><span class="chapter-label"><span>Chapter <strong id="chapter-value">—</strong></span><span id="event-position"></span><button type="button" id="collapse-chapter-events" class="collapse-chapter-events" hidden>Collapse events ×</button></span><div class="range-row"><button class="step" id="previous" aria-label="Previous stop">−</button><div class="main-range-wrap"><input id="timeline" type="range"><div id="timeline-marks" class="main-timeline-marks"></div></div><button class="step" id="next" aria-label="Next stop">+</button></div></div>
          </div>
          <div class="graph-layout" id="graph-layout">
            <div class="graph-card"><svg id="graph" viewBox="0 0 720 520" role="img" aria-label="Chapter-aware novel relationship graph"></svg><div id="edge-tip" class="edge-tip" role="status" hidden></div><div id="slider-onboarding" class="slider-onboarding" hidden><span class="slider-pointer" aria-hidden="true">↑</span><strong>Use the slider</strong></div><div class="graph-zoom-controls"><button type="button" id="zoom-in" aria-label="Zoom in">+</button><button type="button" id="zoom-reset" aria-label="Reset view">⟲</button><button type="button" id="zoom-out" aria-label="Zoom out">−</button></div></div>
            <aside class="side">
              <div class="mobile-panel-tabs" role="tablist" aria-label="Graph information">
                <button class="mobile-panel-tab active" data-panel="info" role="tab">Info</button>
                <button class="mobile-panel-tab" data-panel="events" role="tab">Events</button>
                <button class="mobile-panel-tab" data-panel="quests" role="tab">Quests</button>
                <button class="mobile-panel-tab" data-panel="legend" role="tab">Legend</button>
              </div>
              <section id="summary" class="side-card summary mobile-active" data-panel-content="info"><div class="empty">Select a character, system, organization, or place. Double-click a node for full details.</div></section>
              <section class="side-card events-card" data-panel-content="events"><div class="events-head"><strong id="events-title">Chapter events</strong><span id="events-count"></span><span id="events-hold" class="events-hold" hidden>Paused</span></div><ul id="events-list" class="events-list"></ul></section>
              <section class="side-card quests-card" data-panel-content="quests" aria-label="Quests"><div class="events-head"><strong>Quests</strong><span id="quests-count"></span></div><div id="quests-list" class="quests-list"></div></section>
              <section class="side-card mobile-legend" data-panel-content="legend" aria-label="Mobile graph legend">
                <span><i class="dot female"></i>Female</span><span><i class="dot male"></i>Male</span><span><i class="hex"></i>Organization — opens too, if it holds places</span><span><i class="pin"></i>Place — click twice to open</span><span><i class="pin held"></i>Place inside an organization</span><span><i class="gem"></i>System — click to open its reach</span><span><i class="line-key conversation"></i>Conversation</span><span><i class="line-key mention"></i>Spoken of</span>
                <span><i class="line-key friendly"></i>Friendly</span><span><i class="line-key hostile"></i>Hostile</span><span><i class="line-key neutral"></i>Neutral / awareness</span><span><i class="line-key clone"></i>Clone / avatar</span><span><i class="line-key member"></i>Membership</span><span><i class="line-key crowd"></i>One of them</span><span><i class="line-key location"></i>Travel / activity</span><span><i class="line-key residence"></i>Residence</span><span><i class="line-key hierarchy"></i>Inside location</span><span><i class="line-key organization-location"></i>Organization place</span>
                <span><i class="ring mentioned"></i>Mentioned only</span><span><i class="ring unknown"></i>Unknown status</span><span><i class="ring"></i>Alive</span><span><i class="ring dead"></i>Dead</span><span><i class="diamond"></i>Alias count</span><span><i class="corona-key"></i>Cultivation level</span>
              </section>
            </aside>
          </div>
          <div class="legend desktop-legend" aria-label="Graph legend">
            <span><i class="dot female"></i>Female</span><span><i class="dot male"></i>Male</span><span><i class="hex"></i>Organization — opens too, if it holds places</span><span><i class="pin"></i>Place — click twice to open</span><span><i class="pin held"></i>Place inside an organization</span><span><i class="gem"></i>System — click to open its reach</span><span><i class="line-key conversation"></i>Conversation</span><span><i class="line-key mention"></i>Spoken of</span>
            <span><i class="line-key friendly"></i>Friendly</span><span><i class="line-key hostile"></i>Hostile</span><span><i class="line-key neutral"></i>Neutral / awareness arrow</span><span><i class="line-key clone"></i>Clone / avatar</span><span><i class="line-key member"></i>Membership</span><span><i class="line-key crowd"></i>One of them</span><span><i class="line-key location"></i>Travel / activity</span><span><i class="line-key residence"></i>Residence</span><span><i class="line-key hierarchy"></i>Inside location</span><span><i class="line-key organization-location"></i>Organization place</span>
            <span><i class="ring mentioned"></i>Mentioned only</span><span><i class="ring unknown"></i>Unknown status</span><span><i class="ring"></i>Alive</span><span><i class="ring dead"></i>Dead</span><span><i class="diamond"></i>Alias count</span><span><i class="corona-key"></i>Cultivation level</span>
          </div>
        </div>
      </section>
      <section id="admin-view" class="view">
        <div class="admin-page">
          <div class="admin-intro"><div><h1>Story data publisher</h1><p id="publishing-description">Checking whether changes can be published for everyone…</p></div><div class="admin-actions"><span class="hosted-save-state" id="hosted-save-state">Checking storage…</span><button class="button primary" id="publish-data" type="button">Publish changes</button><button class="button ghost" id="export-data">Export JSON</button><label class="button ghost" for="import-data">Import JSON</label><input id="import-data" type="file" accept="application/json" hidden><button class="button danger" id="reset-data">Reset sample</button><button class="button danger destructive" id="clear-all-data">Delete all story data</button></div></div>
          <div class="storage-warning" id="storage-warning" hidden><strong>Not publishing to the public graph</strong><span>Changes are currently saved only in this browser. Incognito and other visitors will not see them until Vercel Blob is connected to this project.</span><a href="https://vercel.com/piyush-chaudharys-projects/living-story-graph/stores" target="_blank" rel="noopener noreferrer">Open Vercel Storage ↗</a></div>
          <div class="entry-guide"><article><span>1</span><div><strong>Create the identity</strong><p>Use the first name or descriptor readers actually know.</p></div></article><article><span>2</span><div><strong>Write the wiki profile</strong><p>Biography, portrait, powers, achievements and permanent facts.</p></div></article><article><span>3</span><div><strong>Add chapter events</strong><p>Names, status, clones, locations and every later change belong on the timeline.</p></div></article></div>
          ${setupEditorShell()}<datalist id="setup-value-options"></datalist>
          <form id="volume-form" class="admin-card volume-editor">
            <div class="volume-editor-heading"><div><span class="editor-kicker">Story structure</span><h2>Manage volumes and chapter ranges</h2><p>Add every volume in reading order. The first and last chapter decide which events appear inside it.</p></div><button class="button primary" type="submit">Save all volumes</button></div>
            <div class="volume-columns" aria-hidden="true"><span>Order</span><span>Volume name</span><span>First chapter</span><span>Last chapter</span><span>Actions</span></div>
            <div id="volume-rows" class="volume-rows"></div>
            <p id="volume-error" class="volume-error" role="alert"></p>
            <div class="form-actions volume-actions"><button class="button ghost" id="add-volume" type="button">＋ Add another volume</button><button class="button primary" type="submit">Save all volumes</button></div>
          </form>
          <form id="chapter-links-form" class="admin-card">
            <div class="volume-editor-heading"><div><span class="editor-kicker">Chapter references</span><h2>Chapter links</h2><p>Every “Chapter N” mention across the whole site — profiles, events, achievements, and inline <code>[[12]]</code> markers in prose — resolves through this, so you only ever paste a chapter's URL once.</p></div><button class="button primary" type="submit">Save chapter links</button></div>
            <p id="missing-chapter-links" class="storage-warning" hidden><strong>Missing links</strong><span></span></p>
            <label class="field"><span>Explicit chapter links <small>(one per line: chapter number, then its URL — takes priority below)</small></span><textarea id="chapter-sources-text" name="sources" data-plain-text rows="4" placeholder="1 | https://www.webnovel.com/book/.../chapter-title_123456
2 | https://www.webnovel.com/book/.../chapter-title_789012"></textarea></label>
            <label class="field"><span>Fallback URL template <small>(only for sites where chapter URLs are just a number — optional)</small></span><input id="chapter-url-template" name="template" type="text" placeholder="https://your-site.com/chapter-{n}"></label>
            <p id="chapter-links-error" class="volume-error" role="alert"></p>
          </form>
          <form id="lexicon-form" class="admin-card">
            <div class="volume-editor-heading"><div><span class="editor-kicker">Linked words</span><h2>Words that carry a link</h2><p>Words the story gives its own meaning to. Add one here and every mention of it — in an action's message, a profile, a quest, anywhere — becomes a link out, without marking it up each time. They are searchable too: type one into the graph's search to jump straight to its page.</p></div></div>
            <div class="form-grid">
              <label class="field"><span>The word</span><input id="lexicon-term" placeholder="Starter Pack" autocomplete="off"></label>
              <label class="field"><span>Its link</span><input id="lexicon-url" placeholder="https://the-innkeeper.fandom.com/wiki/Starter_Pack" autocomplete="off"></label>
              <label class="field"><span>First mentioned in chapter <small>(optional)</small></span><input id="lexicon-chapter" type="text" inputmode="numeric" maxlength="6" placeholder="3" autocomplete="off"></label>
              <label class="field"><span>Note <small>(optional — this is what shows on hover)</small></span><input id="lexicon-note" placeholder="What Lex was given in the starting pack" autocomplete="off"></label>
            </div>
            <p id="lexicon-error" class="volume-error" role="alert"></p>
            <div class="form-actions"><button type="button" class="button ghost" id="lexicon-cancel" hidden>Cancel</button><button class="button primary" type="submit" id="lexicon-add">Add this word</button></div>
            <ul class="lexicon-list" id="lexicon-list"></ul>
            <details class="lexicon-bulk"><summary>Paste or edit them all as text</summary>
              <label class="field"><span>One per line: the word, its link, the chapter it is first mentioned in, and a note — separated by <code>|</code></span><textarea id="lexicon-text" data-plain-text rows="5" placeholder="Starter Pack | https://the-innkeeper.fandom.com/wiki/Starter_Pack | 3 | What Lex was given in the starting pack&#10;Protos Energy | https://the-innkeeper.fandom.com/wiki/Protos_Energy"></textarea></label>
              <p class="order-hint">The bars are optional, and the order after the word does not matter — <code>Starter Pack https://… 3</code> on its own line is read the same way.</p>
              <div class="form-actions"><button type="button" class="button" id="lexicon-save-text">Replace the list with this</button></div>
            </details>
          </form>
          <form id="chapter-quick-add-form" class="admin-card">
            <div class="volume-editor-heading"><div><span class="editor-kicker">Quick add</span><h2>Add or update one chapter link</h2><p>Faster than scrolling the list above for a single chapter. Typing an existing chapter number fills in its current link so you can review or replace it.</p></div><button class="button primary" type="submit">Save</button></div>
            <div class="form-grid">
              <label class="field"><span>Chapter number</span><input id="quick-add-chapter" type="number" min="1" step="1" required></label>
              <label class="field"><span>URL</span><input id="quick-add-url" type="url" required placeholder="https://..."></label>
            </div>
            <p id="quick-add-error" class="volume-error" role="alert"></p>
          </form>
          <section id="roll-card" class="admin-card">
            <div class="volume-editor-heading"><div><span class="editor-kicker">Chapter roll</span><h2>Where somebody turns up</h2><p>Read straight out of the actions: the chapters an identity is in, and the ones they are only spoken of in. Correct anything the reading got wrong. A correction is kept as a correction rather than a copy of the list, so later actions still feed in around it.</p></div><div class="manage-row"><input id="roll-entity" list="admin-entity-options" placeholder="Type a name" autocomplete="off"><button class="button ghost" id="roll-load" type="button">Show chapters</button></div></div>
            <div id="roll-body" class="roll-body"></div>
          </section>
          <div class="admin-grid">
            <form id="entity-form" class="admin-card"><div class="admin-card-heading"><h2 id="entity-form-title">Create character, organization, or location</h2><div class="manage-row"><input id="manage-entity" list="admin-entity-options" placeholder="Load an existing identity"><button class="button ghost" id="load-entity" type="button">Load</button></div></div><p id="creation-edit-note" class="event-edit-mode-note" hidden><strong>Editing a creation-generated row.</strong> These facts were made by this identity form, so saving here updates the original linked row instead of creating a chapter event.</p><input name="editingId" type="hidden"><input name="editingCreationEventId" type="hidden"><div class="form-grid">
              <label class="field"><span>Type</span><select name="kind"><option value="character">Character</option><option value="organization">Organization</option><option value="location">Location</option><option value="system">System</option><option value="quest">Quest</option></select></label>
              <label class="field"><span>Initial public name or descriptor</span><input name="name" required placeholder="E.g. Unknown Manufacturer"><small class="field-note">You may also paste <code>[[Visible name|https://fandom-page]]</code>; it will be separated automatically.</small></label>
              <label class="field" id="entity-gender-field"><span>Gender</span><select name="gender"><option value="unknown">Unknown</option><option value="female">Female</option><option value="male">Male</option></select></label>
              <label class="field" id="entity-authority-field" hidden><span>Authority (optional)</span><input name="authority" list="system-unknown-options" inputmode="numeric" maxlength="12" placeholder="7" /><small class="field-note">A plain number, nothing else. Leave it blank if this system has no authority or none has been revealed. This is the starting authority; use a rank action to change it later.</small></label>
              <label class="field" id="entity-grade-field" hidden><span>Grade (optional)</span><input name="grade" list="system-grade-options" maxlength="7" placeholder="S" /><datalist id="system-grade-options"><option value="Destiny"></option><option value="Fate"></option><option value="Divine"></option><option value="Oblivion"></option><option value="Death"></option><option value="Spirit"></option><option value="Life"></option><option value="Chaos"></option><option value="Unknown"></option></datalist><datalist id="system-unknown-options"><option value="Unknown"></option></datalist><small class="field-note">One to three letters with an optional + or − — S, A+, SS, SSS− — or one of the named ranks: Destiny, Fate, Divine, Oblivion, Death, Spirit, Life, Chaos. Leave it blank if this system is ungraded or its grade is unknown. This is the starting grade; use a rank action to change it later.</small></label>
              <label class="field" id="entity-quest-issuer-field" hidden><span>Issued by (optional)</span><input name="issuer" list="admin-entity-options" placeholder="Midnight Inn System" /><small class="field-note">The system — or organisation, or character — this quest comes from. Everything the quest does then shows in that issuer's own history too.</small></label>
              <label class="field checkbox-field" id="entity-quest-alone-field" hidden><input type="checkbox" name="countsAlone" /><span>Counted as its own active quest</span><small class="field-note">Off by default: a quest that is part of a larger one is counted with it, so a chain of three reads as one running quest. Turn this on where the story treats the part as a quest in its own right.</small></label>
              <label class="field" id="entity-quest-badge-field" hidden><span>Quest badge (optional)</span><input name="questBadge" list="quest-badge-options" maxlength="24" placeholder="Hidden" /><datalist id="quest-badge-options"><option value="Hidden"></option><option value="World"></option><option value="Chain"></option><option value="Daily"></option><option value="Urgent"></option><option value="Punishment"></option></datalist><small class="field-note">A short word for a special quest, shown as a badge in the quest tab. Leave it blank for an ordinary quest.</small></label>
              <label class="field" id="entity-quest-reward-rank-field" hidden><span>Quest rating (optional)</span><input name="rating" list="system-grade-options" maxlength="9" placeholder="SSS+" /><small class="field-note">How the mission itself is rated. Write it exactly as the story writes it — E through A+, S through SSS+, or a named rank such as Destiny, Divine, or Chaos. Most quests do not say until they are finished, so leave this blank and fill the rank in on the completion action instead.</small></label>
              <label class="field" id="entity-quest-time-limit-field" hidden><span>Time limit (optional)</span><input name="timeLimit" maxlength="80" placeholder="Three days" /><small class="field-note">Written however the story writes it — a count of days, a deadline, or nothing at all.</small></label>
              <label class="field" id="entity-quest-rewards-field" hidden><span>Rewards (optional)</span><textarea name="rewards" rows="2" placeholder="200 contribution points&#10;Hearth token"></textarea><small class="field-note">One per line, or separated by commas. A reward can carry a wiki link. A sub-quest can carry its own rewards, and many quests carry none.</small></label>
              <label class="field" id="entity-quest-achievements-field" hidden><span>Achievements (optional)</span><input name="achievements" maxlength="240" placeholder="First Innkeeper" /><small class="field-note">Separate them with commas.</small></label>
              <label class="field" id="entity-quest-failure-field" hidden><span>On failure (optional)</span><input name="failure" maxlength="240" placeholder="Authority falls by one" /><small class="field-note">What the punishment is if the quest is failed.</small></label>
              <label class="field" id="entity-location-type-field" hidden><span>Place level / type</span><select name="locationType"><option value="Universe">Universe</option><option value="Realm">Realm</option><option value="World">World / planet</option><option value="Continent">Continent</option><option value="Country">Country / empire</option><option value="State">State / province</option><option value="City">City / settlement</option><option value="District">District</option><option value="Site" selected>Site / estate</option><option value="Building">Building</option><option value="Room">Room / area</option><option value="Other">Other</option></select></label>
              <label class="field" id="entity-mentioned-field"><span id="entity-mentioned-label">First mentioned chapter (optional)</span><input name="mentioned" type="number" min="1" placeholder="Leave blank if they appear directly"></label>
              <label class="field" id="entity-appeared-field"><span id="entity-appeared-label">First appearance chapter (optional)</span><input name="appeared" type="number" min="1" placeholder="Leave blank if they have not appeared yet"></label>
              <label class="field" id="entity-initial-track-field"><span>Progression track</span><select name="initialTrack"></select></label><label class="field" id="entity-initial-cultivation-field"><span>Known rank when introduced (optional)</span><select name="initialLevel"><option value="">Unknown / not revealed</option>${CULTIVATION_LEVELS.map((name,index)=>`<option value="${index+1}">${name}</option>`).join("")}</select><small class="field-note">Unknown adds no cultivation ring. Choose Mortal only when the novel confirms it.</small></label>
              <label class="field checkbox-field" id="entity-initial-at-least-field"><input type="checkbox" name="initialAtLeast" /><span>Only a floor — at least this, possibly higher</span></label><label class="field" id="entity-initial-cultivation-alias-field"><span>Equivalent path title (optional)</span><input name="initialCultivationAlias" placeholder="E.g. Earthen Deity"><small class="field-note">Synchronized to the canonical tier selected above.</small></label>
              <label class="field span-2" id="entity-creation-source-field"><span>Introduction chapter source URL / citation (optional)</span><input name="creationSourceUrl" type="url" placeholder="https://www.webnovel.com/book/…"><small class="field-note">Applied to the appearance and initial-cultivation facts generated by this creation record.</small></label>
              <label class="field span-2" id="entity-creation-description-field" hidden><span>Selected creation-row wording</span><textarea name="creationEventDescription" rows="3"></textarea><small class="field-note">This changes only the creation row you clicked. Name, chapter, presence and initial cultivation remain controlled by the fields above.</small></label>
              <label class="field span-2"><span>Description</span><textarea name="description" rows="3" placeholder="Short spoiler-aware profile"></textarea></label>
            </div><p class="form-help" id="entity-help">Presence: enter First mentioned only when the character is named before appearing. Enter First appearance when they physically enter the story. Either field can be used by itself.</p><div class="form-actions"><button class="button danger" id="delete-entity" type="button" hidden>Delete identity</button><button class="button ghost" id="cancel-entity-edit" type="button" hidden>Cancel edit</button><button class="button primary" id="save-entity" type="submit">Create and add to graph</button></div></form>
            <form id="event-form" class="admin-card"><h2 id="event-form-title">Add chapter changes</h2><p id="event-edit-mode-note" class="event-edit-mode-note" hidden><strong>Editing this exact saved event.</strong> Saving replaces only the row you clicked; it does not create a new event or edit the identity form.</p><input name="editingId" type="hidden"><div class="form-grid">
              <label class="field"><span>Event type</span><select name="type"><option value="mention">Mentioned in this chapter</option><option value="appearance">Appears alive in this chapter</option><option value="corpse_appearance">Dead body / corpse appears</option><option value="display_name">Public/display name changes</option><option value="alias">Alias revealed</option><option value="identity_parent">Clone / avatar / identity hierarchy</option><option value="movement">Character travels / changes location</option><option value="residency">Character residence / long-term base</option><option value="location_parent">Location placed inside another location</option><option value="cultivation">Cultivation change</option><option value="status">Status becomes known or changes</option><option value="gender">Gender becomes known or changes</option><option value="age">Age stated or changes</option><option value="awareness">Awareness / mentioned by</option><option value="meeting">Meeting</option><option value="conversation">Conversation — characters, systems, or a place that speaks</option><option value="relationship">Relationship change</option><option value="membership">Organization membership</option><option value="organization_location">Organization headquarters / branch</option><option value="system_host">System bonds to a host</option><option value="system_parent">Subsystem of another system</option><option value="system_location">System operates at a location</option><option value="system_rank">System authority / grade changes</option><option value="system_merge">System merges into another system</option><option value="system_end">System is destroyed</option><option value="part_of">One of — picked out of a larger figure</option><option value="departure">Gone — taken off the graph</option><option value="quest_issue">Quest is issued</option><option value="quest_update">Quest update, hint, remark, or notification</option><option value="quest_progress">Quest progress changes</option><option value="quest_end">Quest completed, failed, or abandoned</option><option value="quest_part">Quest is part of a larger quest</option><option value="quest_contribution">Quest contribution and share of the reward</option><option value="note">Story event</option></select></label>
              <label class="field"><span>Chapter</span><input name="chapter" type="number" min="1" value="80" required></label>
              <label class="field" id="event-source-field"><span id="event-source-label">Character</span><input name="source" list="admin-entity-options" required placeholder="Type a name or alias"><datalist id="admin-entity-options"></datalist></label>
              <label class="field" id="event-location-field"><span id="event-location-label">Where this happened (optional)</span><input name="location" list="location-options" placeholder="Type a place or an organization"><datalist id="location-options"></datalist><small class="field-note" id="event-location-note">A place, or the organization it happened inside — an office, a sect hall, a guild.</small></label><label class="field" id="event-branch-field" hidden><span>Which branch of it (optional)</span><input name="branch" list="branch-options" placeholder="Leave empty for the original branch"><datalist id="branch-options"></datalist><small class="field-note" id="event-branch-note">Only when one branch takes part rather than the whole organization. Empty means the original branch — the first place it opened.</small></label>
              <label class="field" id="event-target-field"><span id="event-target-label">Second character</span><input name="target" list="admin-entity-options"></label><label class="field" id="event-authority-field"><span>New authority</span><input name="authority" list="system-unknown-options" inputmode="numeric" maxlength="12" placeholder="8" /><small class="field-note">Leave blank to keep the authority it already has. Write unknown to take it away entirely.</small></label><label class="field" id="event-grade-field"><span>New grade</span><input name="grade" list="system-grade-options" maxlength="9" placeholder="S+" /><small class="field-note">Leave blank to keep the grade it already has. Write unknown to take it away entirely.</small></label><label class="field" id="event-progress-field"><span>Progress %</span><input name="progress" inputmode="numeric" maxlength="3" placeholder="40" /><small class="field-note">Nought to a hundred. A quest made of parts, with no figure of its own, takes the average of its parts.</small></label><label class="field" id="event-note-kind-field"><span>Kind of note</span><select name="noteKind"><option value="Update">Quest update</option><option value="Hint">Quest hint</option><option value="Remark">Remark</option><option value="Notification">New notification</option><option value="Objective">Added objective</option></select><small class="field-note">A quest's terms can grow as the story turns — new objectives, hints, and the system's own remarks all belong here rather than in a second quest.</small></label><label class="field span-2" id="event-rewards-field"><span>Rewards (optional)</span><textarea name="rewards" rows="2" placeholder="Realm Seed&#10;200 contribution points&#10;Authority +1"></textarea><small class="field-note">One per line, or separated by commas — a quest can pay several things at once, and a reward can be an item, a quantity, a rank, or anything else the story gives.</small></label><label class="field" id="event-performance-field"><span>Performance grade (optional)</span><input name="performance" list="system-grade-options" maxlength="9" placeholder="A" /><small class="field-note">How the host performed, which is generally what the reward is scaled to.</small></label><label class="field checkbox-field" id="event-with-inside-field"><input type="checkbox" name="withInside" checked /><span>Take everyone standing inside it too</span><small class="field-note">Untick to leave them behind: the figure goes, and whoever was picked out of it stays on the graph in their own right.</small></label><label class="field checkbox-field" id="event-at-least-field"><input type="checkbox" name="atLeast" /><span>Only a floor — at least this, possibly higher</span><small class="field-note">For a rank the story never states outright: too high for the reader to see, or simply above a tier. Everything above it is then drawn as unread rather than as unattained.</small></label><label class="field checkbox-field" id="event-ghost-field"><input type="checkbox" name="ghost" /><span>Ghost action — change the world without appearing in the list</span></label><label class="field span-2" id="event-mentions-field"><span>Also spoken of (optional)</span><input name="mentions" list="admin-entity-options" placeholder="Jotun Empire, Stonevale" /><small class="field-note">People, places or groups this action only refers to. They are drawn as spoken of — a thin line to the one who spoke of them — not as being there.</small></label><label class="field" id="event-holds-field"><span>Lasts for (optional)</span><input name="holds" type="text" inputmode="numeric" maxlength="3" placeholder="3" /><small class="field-note">How many actions after its own this keeps showing on the graph, for something that is still going on while other things happen. Leave it empty for an action that is over as soon as it lands.</small></label><label class="field" id="event-relation-field"><span>How it leaves them</span><select name="relation"><option value="">Unchanged — neutral until something says otherwise</option><option value="neutral">Neutral</option><option value="friendly">Friendly</option><option value="hostile">Hostile</option></select><small class="field-note">Everyone in it ends up standing this way towards everyone else in it.</small></label><label class="field" id="event-persona-field"><span>Acting as (optional)</span><input name="persona" list="persona-options" maxlength="160" placeholder="Lex as the Innkeeper" /><datalist id="persona-options"></datalist><small class="field-note">The face the world sees here. Write <code>Name as Face</code> — or just the face, which then belongs to the subject. Several are separated by commas, because each side of a meeting may be seen as somebody else.</small></label><label class="field" id="event-characters-field"><span id="event-characters-label">Everyone in the conversation</span><input name="characters" list="admin-entity-options" placeholder="Lex, Mary, Gerald" /><small class="field-note" id="event-characters-note">Separate names with commas. One action covers the whole conversation, however many are in it.</small></label>
              <label class="field" id="event-value-field"><span id="event-value-label">Value</span><input name="value"><datalist id="location-role-options"><option value="Headquarters"></option><option value="Branch"></option><option value="Base"></option><option value="Territory"></option><option value="Outpost"></option></datalist><datalist id="identity-relation-options"><option value="Clone"></option><option value="Avatar"></option><option value="Persona"></option><option value="Public face"></option><option value="Puppet"></option><option value="Fragment"></option></datalist><datalist id="residence-role-options"><option value="Home"></option><option value="Permanent resident"></option><option value="Resident staff"></option><option value="Long-term guest"></option><option value="Camp"></option><option value="Domain"></option></datalist></label>
              <label class="field" id="event-track-field"><span>Progression track</span><select name="track"></select></label><label class="field" id="event-level-field"><span>Rank on that track</span><select name="level"><option value="">Choose a rank…</option></select><small class="field-note">The rank controls graph size and progression automatically.</small></label>
              <label class="field" id="event-action-field"><span id="event-action-label">Organization membership change</span><select name="action"><option value="reveal">Existing membership is revealed</option><option value="join">Joins in this chapter</option><option value="leave">Leaves / membership ends</option></select></label>
              <label class="field span-2"><span>Additional chapter details (optional)</span><textarea name="description" rows="3" placeholder="Example: Lex obtained [[Protos Energy|https://wiki.example.com/protos-energy]]"></textarea></label>
              <label class="field span-2"><span>Chapter source URL / citation (optional)</span><input name="sourceUrl" type="url" placeholder="https://the-innkeeper.fandom.com/wiki/Chapter_1"><small class="field-note">Shown publicly as a clickable “Chapter 1 ↗” citation beside this event.</small></label>
            </div><p class="form-help" id="event-help">Mention records that the character exists without making them physically appear.</p><div class="form-actions"><button class="button ghost" id="cancel-event-edit" type="button" hidden>Cancel edit</button><button class="button ghost" id="queue-event" type="button">Add to chapter batch</button><button class="button primary" id="save-event" type="submit">Save this change</button></div>
            <section id="event-batch" class="event-batch" hidden><div class="event-batch-heading"><div><span class="editor-kicker">Unsaved</span><strong>Changes for chapter <span id="event-batch-chapter"></span></strong></div><span id="event-batch-count"></span></div><ul id="event-batch-list"></ul><div class="form-actions"><button class="button ghost" id="clear-event-batch" type="button">Clear batch</button><button class="button primary" id="save-event-batch" type="button">Save all changes</button></div></section></form>
          </div>
          <form id="profile-form" class="admin-card profile-editor">
            <div class="editor-heading"><div><span class="editor-kicker">Fandom-style content</span><h2>Wiki profile editor</h2><p>Select an existing identity. Add a chapter citation to any written line with <code>text | chapter</code>, or make it clickable with <code>text | chapter | https://chapter-link</code>. Wiki links still use <code>[[visible text|https://wiki-link]]</code>.</p></div><div class="editor-actions"><button class="button danger" id="clear-profile" type="button">Clear profile</button><button class="button primary" type="submit">Save wiki profile</button></div></div>
            <div class="form-grid profile-form-grid">
              <label class="field"><span>Character, organization, or location</span><input name="entity" list="admin-entity-options" required placeholder="Type a canonical name or alias"></label>
              <label class="field"><span>Fandom / wiki page URL</span><input name="wikiUrl" type="url" placeholder="https://the-innkeeper.fandom.com/wiki/Character_Name"><small class="field-note">The identity’s name in details will link to this page.</small></label>
              <label class="field"><span>Page subtitle / primary title</span><input name="subtitle" placeholder="Founder of the Midnight Inn"></label>
              <label class="field"><span>Portrait image URL</span><input name="image" type="url" placeholder="https://…"></label>
              <label class="field"><span>Signature quote</span><input name="quote" placeholder="A memorable quote"></label>
              <label class="field character-profile-field"><span>Species</span><input name="species" placeholder="Human"></label>
              <label class="field character-profile-field"><span>Roles and titles (comma separated)</span><input name="roles" placeholder="Innkeeper, Founder, Cultivator"></label>
              <label class="field span-2"><span>Biography / history</span><textarea name="history" rows="5" placeholder="Write the complete spoiler-aware history visible on the page."></textarea></label>
              <label class="field character-profile-field"><span>Appearance</span><textarea name="appearance" rows="4" placeholder="A slightly chubby man | 1 | https://chapter-link"></textarea><small class="field-note">Finish a line with <strong>| chapter</strong>; add <strong>| URL</strong> after it to make the Chapter badge clickable.</small></label>
              <label class="field character-profile-field"><span>Personality</span><textarea name="personality" rows="4" placeholder="Temperament, behavior, motivations and habits."></textarea></label>
              <label class="field character-profile-field"><span>Known abilities — one per line</span><textarea name="abilities" rows="5" placeholder="Inn administration&#10;Cultivation&#10;Negotiation"></textarea></label>
              <label class="field character-profile-field"><span>Achievements — achievement | chapter | source URL</span><textarea name="achievements" rows="5" placeholder="Founded the Midnight Inn | 1 | https://example.com/chapter-1&#10;Reached Nascent Soul | 120"></textarea><small class="field-note">Chapter and URL are optional. Existing plain achievement lines still work.</small></label>
              <label class="field organization-profile-field"><span id="profile-purpose-label">Organization purpose</span><textarea name="purpose" rows="4" placeholder="Purpose, goals and place in the story."></textarea></label>
              <label class="field organization-profile-field"><span id="profile-traits-label">Defining traits — one per line</span><textarea name="traits" rows="4" placeholder="Neutral sanctuary&#10;Inter-realm hospitality"></textarea></label>
              <label class="field"><span>Trivia — one item per line</span><textarea name="trivia" rows="5" placeholder="Interesting detail&#10;Recurring joke&#10;Behind-the-scenes note"></textarea></label>
              <label class="field"><span>Extra infobox facts — Label: Value</span><textarea name="facts" rows="5" placeholder="Hobby: Game development&#10;Weapon: Midnight blade&#10;Home realm: Earth"></textarea></label>
            </div>
          </form>
          <section class="admin-card data-card"><div class="summary-title"><div><h2>All identities</h2><small>Characters, organizations, and locations exist independently from their events.</small></div><span class="chip" id="entity-count"></span></div><div class="table-wrap entity-data-table"><table><thead><tr><th>Name</th><th>Type</th><th>Introduced</th><th>Events</th><th></th></tr></thead><tbody id="entity-table"></tbody></table></div></section>
          <form id="track-form" class="admin-card"><div class="admin-card-heading"><h2>Progression tracks</h2></div>
            <p class="field-note">A track is just an ordered ladder of ranks — cultivation tiers, an authority grade from G to S, anything. Lowest first, one per line. Characters can be on different tracks.</p>
            <div id="track-rows" class="track-rows"></div>
            <div class="editor-actions"><button type="button" class="button ghost" id="add-track">Add a track</button><button class="button" type="submit">Save tracks</button></div>
          </form>
          <section class="admin-card data-card" id="order-card"><div class="summary-title"><div><h2>Chapter running order</h2><small>Order only matters inside a chapter, so this edits one chapter at a time — a thousand more chapters do not make this list longer.</small></div><span class="chip" id="order-count"></span></div>
            <div class="order-controls"><button type="button" class="button ghost" id="order-prev">◀ Earlier chapter</button><label class="field"><span>Chapter</span><input id="order-chapter" type="number" min="1" inputmode="numeric" /></label><button type="button" class="button ghost" id="order-next">Later chapter ▶</button></div>
            <p class="order-position" id="order-position"></p>
            <div class="order-combine" id="order-combine" hidden><div class="order-combine-head"><strong id="order-combine-count"></strong><span>They will land together in one step of the slider. Nothing is added to the story — only how it is read changes.</span></div><label class="field"><span>What the moment says (optional)</span><textarea id="order-combine-message" rows="2" placeholder="Lex's Apartment, which is in New York City."></textarea></label><div class="form-actions"><button type="button" class="button ghost" id="order-combine-clear">Clear the picks</button><button type="button" class="button primary" id="order-combine-save">Combine into one moment</button></div></div>
            <ol class="order-list" id="order-list"></ol>
            <p class="order-hint">Drag a row by its handle, or use the arrows. The slider plays a chapter's actions in exactly this order. Tick two or more to combine them into one moment: they still each do what they do, they simply happen together and are read as one sentence.</p>
          </section>
          <section class="admin-card data-card"><div class="summary-title"><h2>All chapter events</h2><span class="chip" id="data-count"></span></div><div class="table-wrap event-data-table"><table><thead><tr><th>Chapter</th><th>Type</th><th>Entities</th><th>Description</th><th></th></tr></thead><tbody id="event-table"></tbody></table></div></section>
        </div>
      </section>
    </main>
    <dialog id="profile-modal" class="modal"><div class="modal-head"><h2 id="profile-title"></h2><button class="button" id="close-profile">Close</button></div><div id="profile-body" class="modal-body"></div></dialog>
    ${isUploadRoute?`<section id="admin-login" class="admin-login" hidden><form id="admin-login-form"><span class="brand-mark"></span><p class="editor-kicker">Protected publisher</p><h1>Open the story editor</h1><p>Enter the administrator password to upload or change public story data.</p><label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required autofocus></label><p id="admin-login-error" class="login-error" role="alert"></p><button class="button primary" type="submit">Unlock editor</button><a href="/">Return to public graph</a></form></section>`:""}
    <div id="toast" class="toast"></div>
  </div>`;

const $ = selector => document.querySelector(selector);
const graph = $("#graph");
const timeline = $("#timeline");
const volumeSelect = $("#volume");
const searchInput = $("#search");
let searchChips=[];
let searchPage = 8;

function parseIdentityName(value){const raw=String(value||"").trim(),match=raw.match(/^\[\[([^\]|]+?)\|([^\]]+?)\]\]$/);if(!match)return {name:raw,wikiUrl:""};const wikiUrl=safeExternalUrl(match[2].trim());return wikiUrl?{name:match[1].trim(),wikiUrl}:{name:match[1].trim(),wikiUrl:""};}
function normalizeIdentityWikiNames(stored){(stored.entities||[]).forEach(item=>{const parsed=parseIdentityName(item.name);if(parsed.name&&parsed.name!==item.name){item.name=parsed.name;if(parsed.wikiUrl)item.profile={...(item.profile||{}),wikiUrl:item.profile?.wikiUrl||parsed.wikiUrl};}});return stored;}
function normalizeInitialCultivationOrder(stored){const entities=new Map((stored.entities||[]).map(item=>[item.id,item]));(stored.events||[]).filter(event=>event.type==="cultivation"&&event.initial===true).forEach(event=>{const presence=(stored.events||[]).filter(candidate=>candidate.source===event.source&&candidate.chapter===event.chapter&&["mention","appearance","corpse_appearance"].includes(candidate.type)).sort((a,b)=>(a.order||0)-(b.order||0)).at(-1);if(presence)event.order=(Number(presence.order)||1)+.01;if(/\bis introduced at\b/i.test(event.description||"")){const name=entities.get(event.source)?.name||"The character",shown=String(event.value||cultivationCanonical(event));event.description=`${name}'s cultivation is revealed as ${shown}${shown.toLowerCase()===cultivationCanonical(event).toLowerCase()?"":`, equivalent to ${cultivationCanonical(event)}`}.`;}});return stored;}
function migrateCultivationData(stored){
  normalizeIdentityWikiNames(stored);
  normalizeInitialCultivationOrder(stored);
  normalizeIdentityIntroductionOrder(stored);
  if((stored.schemaVersion||1)>=5){stored.cultivationLevels=deepClone(CULTIVATION_LEVELS);return stored;}
  const legacyByName={mortal:{level:1,value:"Mortal"},foundation:{level:4,value:"Foundation Establishment"},nascent:{level:6,value:"Nascent Soul"},ascendant:{level:7,value:"Ascendant"},immortal:{level:8,value:"Heaven Immortal"},sovereign:{level:9,value:"Sovereign"},primordial:{level:9,value:"Primordial"},transcendent:{level:10,value:"Transcendent"}},legacyByLevel={1:1,2:1,3:4,4:6,5:7,6:8,7:9,8:9,9:10};
  (stored.events||[]).filter(event=>event.type==="cultivation").forEach(event=>{const mapped=legacyByName[String(event.value||"").trim().toLowerCase()];event.level=mapped?.level||legacyByLevel[Number(event.level)]||Math.max(1,Math.min(CULTIVATION_LEVELS.length,Number(event.level)||1));if(mapped)event.value=mapped.value;});
  stored.cultivationLevels=deepClone(CULTIVATION_LEVELS);stored.schemaVersion=5;return stored;
}
// Progression ladders are data, not code: a story can run cultivation tiers, an authority grade
// from G to S, or anything else, and each ladder is whatever list the author typed in.
const DEFAULT_TRACK_ID = "cultivation";
// Authority is a plain number with no ceiling, so it reads as size rather than as a tier.
function systemGlyphRadius(state){const authority=Number(state?.authority);return 26+Math.min(16,Math.max(0,Number.isFinite(authority)?authority:0)**.6*3.4);}
// A grade is a short rank — one to three characters for most systems — or one of the named
// gradings that sit outside the letters entirely.
// Named ranks sit above the letters, in pairs. The order is the story's business, not this
// app's — these are only the words that count as a rank rather than a typo.
const SPECIAL_GRADES = ["destiny","fate","divine","oblivion","death","spirit","life","chaos"];
function isSpecialGrade(grade){return SPECIAL_GRADES.includes(String(grade||"").trim().toLowerCase());}
// Neither number nor grade is compulsory. A system can be born without one, lose it when it is
// swallowed by something bigger, or simply never have had it revealed — so there has to be a way
// to say "not this" as well as a way to leave a field alone.
const UNKNOWN_WORDS = ["unknown","none","ungraded","no grade","-","—","–","?"];
function meansUnknown(text){return UNKNOWN_WORDS.includes(String(text??"").trim().toLowerCase());}
function gradeIsValid(grade){const text=String(grade||"").trim();return !text||meansUnknown(text)||isSpecialGrade(text)||/^[A-Za-z]{1,3}[+-]?$/.test(text);}
// A rank that is absent and a rank that is unknown read the same on the graph: there isn't one.
function rankWord(value){const text=String(value??"").trim();return text===""?"none":text;}
function authorityIsValid(authority){const text=String(authority??"").trim();return !text||meansUnknown(text)||Number.isFinite(Number(text));}
function progressionTracks(){
  const list=(Array.isArray(data.progressionTracks)?data.progressionTracks:[]).filter(track=>track&&track.id&&Array.isArray(track.levels)&&track.levels.length);
  return list.length?list:[{id:DEFAULT_TRACK_ID,name:"Cultivation",levels:deepClone(data.cultivationLevels?.length?data.cultivationLevels:CULTIVATION_LEVELS)}];
}
function trackFor(id){const tracks=progressionTracks();return tracks.find(track=>track.id===id)||tracks[0];}
function trackLevels(id){return trackFor(id).levels;}
function trackName(id){return trackFor(id).name||"Progression";}
function trackIdOf(record){return record?.track&&progressionTracks().some(track=>track.id===record.track)?record.track:progressionTracks()[0].id;}
function cultivationCanonical(event){const ladder=trackLevels(trackIdOf(event));return ladder[Math.max(0,(Number(event?.level)||1)-1)]||"Unknown tier";}
function cultivationDisplay(event){return String(event?.value||"").trim()||cultivationCanonical(event);}
// A floor is not a rank: "Golden Core or above" is the whole of what was said.
function realmText(state,realm=state?.realm){return state?.atLeast?`${realm} or above`:realm;}
function cultivationLabel(event){const shown=cultivationDisplay(event),canonical=cultivationCanonical(event);return shown.toLowerCase()===canonical.toLowerCase()?shown:`${shown} · equivalent to ${canonical}`;}

function isDemoStory(store){return !store?.setup||store.setup.template===DEMO_TEMPLATE_ID;}

function loadLocalData() {
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!stored) return deepClone(sampleData);
    stored.entities = (stored.entities || []).map(item => {
      const sample = sampleData.entities.find(candidate => candidate.id === item.id);
      return sample&&isDemoStory(stored) ? {...sample,...item} : item;
    });
    stored.cultivationLevels ||= deepClone(sampleData.cultivationLevels);
    if((stored.schemaVersion||1)<2){
      const isBundledDemo=stored.novel===sampleData.novel&&stored.entities.some(item=>item.id==="lex")&&stored.entities.some(item=>item.id==="eclipse");
      if(isBundledDemo){const entityIds=new Set(stored.entities.map(item=>item.id));sampleData.entities.filter(item=>item.kind==="location"&&!entityIds.has(item.id)).forEach(item=>stored.entities.push(deepClone(item)));const sampleEvents=new Map(sampleData.events.map(event=>[event.id,event]));stored.events=(stored.events||[]).map(event=>{const sample=sampleEvents.get(event.id);return sample?.location&&!event.location?{...event,location:sample.location,order:sample.order}:event;});const eventIds=new Set(stored.events.map(event=>event.id));sampleData.events.filter(event=>event.type==="movement"&&!eventIds.has(event.id)).forEach(event=>stored.events.push(deepClone(event)));}
      stored.schemaVersion=2;localStorage.setItem(STORAGE_KEY,JSON.stringify(stored));
    }
    if((stored.schemaVersion||1)<3){
      const isBundledDemo=stored.novel===sampleData.novel&&stored.entities.some(item=>item.id==="lex")&&stored.entities.some(item=>item.id==="eclipse");
      if(isBundledDemo){const eventIds=new Set((stored.events||[]).map(event=>event.id));sampleData.events.filter(event=>event.type==="organization_location"&&!eventIds.has(event.id)).forEach(event=>stored.events.push(deepClone(event)));}
      stored.schemaVersion=3;localStorage.setItem(STORAGE_KEY,JSON.stringify(stored));
    }
    if((stored.schemaVersion||1)<4){
      const isBundledDemo=stored.novel===sampleData.novel&&stored.entities.some(item=>item.id==="lex")&&stored.entities.some(item=>item.id==="eclipse");
      stored.entities.forEach(item=>{if(item.kind==="location"&&!item.locationType)item.locationType=sampleData.entities.find(sample=>sample.id===item.id)?.locationType||"Other";});
      if(isBundledDemo){const entityIds=new Set(stored.entities.map(item=>item.id));sampleData.entities.filter(item=>item.id==="inn-estate"&&!entityIds.has(item.id)).forEach(item=>stored.entities.push(deepClone(item)));const eventIds=new Set((stored.events||[]).map(event=>event.id));sampleData.events.filter(event=>["residency","location_parent"].includes(event.type)&&!eventIds.has(event.id)).forEach(event=>stored.events.push(deepClone(event)));}
      stored.schemaVersion=4;localStorage.setItem(STORAGE_KEY,JSON.stringify(stored));
    }
    const migrated=migrateCultivationData(stored);
    if((migrated.schemaVersion||1)<6){
      const isBundledDemo=migrated.novel===sampleData.novel&&migrated.entities.some(item=>item.id==="lex")&&migrated.entities.some(item=>item.id==="eclipse");
      if(isBundledDemo){const entityIds=new Set(migrated.entities.map(item=>item.id));sampleData.entities.filter(item=>["azure-realm","verdan","stonevale","garden-heart"].includes(item.id)&&!entityIds.has(item.id)).forEach(item=>migrated.entities.push(deepClone(item)));const eventIds=new Set((migrated.events||[]).map(event=>event.id));sampleData.events.filter(event=>["hier-2","hier-3","hier-4","hier-5","loc-9"].includes(event.id)&&!eventIds.has(event.id)).forEach(event=>migrated.events.push(deepClone(event)));}
      migrated.schemaVersion=6;
    }
    if((migrated.schemaVersion||1)<7){
      if(!Array.isArray(migrated.progressionTracks)||!migrated.progressionTracks.length)
        migrated.progressionTracks=[{id:DEFAULT_TRACK_ID,name:"Cultivation",levels:deepClone(migrated.cultivationLevels?.length?migrated.cultivationLevels:CULTIVATION_LEVELS)}];
      (migrated.events||[]).forEach(event=>{if(event.type==="cultivation"&&!event.track)event.track=DEFAULT_TRACK_ID;});
      migrated.schemaVersion=7;
    }
    if((migrated.schemaVersion||1)<8){
      // Identified by its cast rather than its title, so a demo whose novel has been renamed
      // still picks up new sample material.
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      if(isBundledDemo){
        const entityIds=new Set(migrated.entities.map(item=>item.id));
        sampleData.entities.filter(item=>["inn-system","inn-taverns","inn-resorts"].includes(item.id)&&!entityIds.has(item.id)).forEach(item=>migrated.entities.push(deepClone(item)));
        const eventIds=new Set((migrated.events||[]).map(event=>event.id));
        sampleData.events.filter(event=>/^(sys-|talk-)/.test(event.id)&&!eventIds.has(event.id)).forEach(event=>migrated.events.push(deepClone(event)));
      }
      migrated.schemaVersion=8;
    }
    if((migrated.schemaVersion||1)<9){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      if(isBundledDemo){
        const entityIds=new Set(migrated.entities.map(item=>item.id));
        sampleData.entities.filter(item=>["hearth-system","ash-system"].includes(item.id)&&!entityIds.has(item.id)).forEach(item=>migrated.entities.push(deepClone(item)));
        sampleData.entities.filter(item=>item.kind==="system").forEach(sample=>{const stored=migrated.entities.find(item=>item.id===sample.id);if(stored&&stored.grade===undefined){stored.grade=sample.grade;stored.authority=sample.authority;}});
        const eventIds=new Set((migrated.events||[]).map(event=>event.id));
        sampleData.events.filter(event=>["sys-7","sys-8","sys-9","sys-10"].includes(event.id)&&!eventIds.has(event.id)).forEach(event=>migrated.events.push(deepClone(event)));
      }
      migrated.schemaVersion=9;
    }
    if((migrated.schemaVersion||1)<10){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      if(isBundledDemo){
        const entityIds=new Set(migrated.entities.map(item=>item.id));
        sampleData.entities.filter(item=>["vane","halden","eclipse-veil","warden-system"].includes(item.id)&&!entityIds.has(item.id)).forEach(item=>migrated.entities.push(deepClone(item)));
        const eventIds=new Set((migrated.events||[]).map(event=>event.id));
        sampleData.events.filter(event=>/^(age-|note-|dn-|vane-|auth-|vsys-|corpse-|gender-|veil-|ip-)/.test(event.id)&&!eventIds.has(event.id)).forEach(event=>migrated.events.push(deepClone(event)));
        const hierarchyFact=(migrated.events||[]).find(event=>event.id==="hier-4");
        if(hierarchyFact&&hierarchyFact.ghost===undefined)hierarchyFact.ghost=true;
      }
      migrated.schemaVersion=10;
    }
    if((migrated.schemaVersion||1)<11){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      if(isBundledDemo){
        // Authority belongs to systems and is a number; the character-side ladder added in the
        // previous version was a misreading and is withdrawn here.
        migrated.progressionTracks=(migrated.progressionTracks||[]).filter(track=>track.id!=="authority");
        (migrated.events||[]).filter(event=>["auth-1","auth-2"].includes(event.id)).forEach(event=>{
          const replacement=sampleData.events.find(sample=>sample.id===event.id);
          if(replacement){delete event.track;event.level=replacement.level;event.value=replacement.value;event.description=replacement.description;}
        });
        const eventIds=new Set((migrated.events||[]).map(event=>event.id));
        sampleData.events.filter(event=>/^rank-/.test(event.id)&&!eventIds.has(event.id)).forEach(event=>migrated.events.push(deepClone(event)));
      }
      migrated.schemaVersion=11;
    }
    if((migrated.schemaVersion||1)<12){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      if(isBundledDemo){
        // Authority and grade are both optional now, so the demo shows a system that starts with
        // neither and one that has its grade taken away before it is swallowed.
        const taverns=migrated.entities.find(item=>item.id==="inn-taverns");
        if(taverns){delete taverns.authority;delete taverns.grade;}
        const eventIds=new Set((migrated.events||[]).map(event=>event.id));
        sampleData.events.filter(event=>["rank-5","rank-6"].includes(event.id)&&!eventIds.has(event.id)).forEach(event=>migrated.events.push(deepClone(event)));
      }
      migrated.schemaVersion=12;
    }
    if((migrated.schemaVersion||1)<13){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      if(isBundledDemo){
        const entityIds=new Set(migrated.entities.map(item=>item.id));
        sampleData.entities.filter(item=>item.kind==="quest"&&!entityIds.has(item.id)).forEach(item=>migrated.entities.push(deepClone(item)));
        const eventIds=new Set((migrated.events||[]).map(event=>event.id));
        sampleData.events.filter(event=>/^qa-/.test(event.id)&&!eventIds.has(event.id)).forEach(event=>migrated.events.push(deepClone(event)));
      }
      migrated.schemaVersion=13;
    }
    if((migrated.schemaVersion||1)<14){
      // "Chain" said the wrong thing: grouping quests only means one quest is part of a bigger
      // one, and it has nothing to do with a joint quest, where two people work together.
      (migrated.events||[]).forEach(event=>{if(event.type==="quest_chain")event.type="quest_part";});
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      if(isBundledDemo){
        // The demo's quests shipped in the previous version and their terms have since changed
        // shape, so the bundled copy is taken whole rather than patched field by field. Quests a
        // reader wrote themselves are left exactly as they are.
        migrated.entities=migrated.entities.filter(item=>item.kind!=="quest"||!sampleData.entities.some(sample=>sample.id===item.id));
        migrated.events=(migrated.events||[]).filter(event=>!/^(qa-|qn-|qj-)/.test(event.id));
        sampleData.entities.filter(item=>item.kind==="quest").forEach(item=>migrated.entities.push(deepClone(item)));
        sampleData.events.filter(event=>/^(qa-|qn-|qj-)/.test(event.id)).forEach(event=>migrated.events.push(deepClone(event)));
      }
      migrated.schemaVersion=14;
    }
    if((migrated.schemaVersion||1)<15){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      if(isBundledDemo)
        // Quests now say who issued them, which is what puts them in that issuer's own history.
        sampleData.entities.filter(item=>item.kind==="quest").forEach(sample=>{
          const stored=migrated.entities.find(item=>item.id===sample.id);
          if(stored&&stored.issuer===undefined)stored.issuer=sample.issuer;
        });
      migrated.schemaVersion=15;
    }
    if((migrated.schemaVersion||1)<16){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      // One part of the chain is a quest in its own right, so the demo shows both sides of the
      // choice rather than only the default.
      if(isBundledDemo){const winter=migrated.entities.find(item=>item.id==="q-winter");if(winter&&winter.countsAlone===undefined)winter.countsAlone=true;}
      migrated.schemaVersion=16;
    }
    if((migrated.schemaVersion||1)<17){
      if(!Array.isArray(migrated.moments))migrated.moments=[];
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      // The demo's three nested places are one moment in the story, and now they are shown as one.
      if(isBundledDemo)sampleData.moments.forEach(sample=>{
        if(migrated.moments.some(moment=>moment.id===sample.id))return;
        if(sample.members.every(id=>(migrated.events||[]).some(event=>event.id===id)))migrated.moments.push(deepClone(sample));
      });
      migrated.schemaVersion=17;
    }
    if((migrated.schemaVersion||1)<18){
      if(!Array.isArray(migrated.lexicon))migrated.lexicon=[];
      migrated.schemaVersion=18;
    }
    if((migrated.schemaVersion||1)<19){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      // A system speaking to its host, and a place that speaks for itself, are both conversations.
      if(isBundledDemo){
        const eventIds=new Set((migrated.events||[]).map(event=>event.id));
        sampleData.events.filter(event=>["talk-3","talk-4"].includes(event.id)&&!eventIds.has(event.id)).forEach(event=>migrated.events.push(deepClone(event)));
      }
      migrated.schemaVersion=19;
    }
    if((migrated.schemaVersion||1)<20){
      // A reward is a thing the story hands over, and a quest can pay several. It has no rank of
      // its own — only the mission is rated — so what was stored as a reward rank is kept as one
      // more reward on the event, and a quest's own stated rank becomes its rating.
      (migrated.events||[]).forEach(event=>{
        if(!["quest_end","quest_contribution"].includes(event.type))return;
        const rewards=[...(Array.isArray(event.rewards)?event.rewards:[]),
          ...(event.type==="quest_end"&&event.value?String(event.value).split(",").map(part=>part.trim()).filter(Boolean):[]),
          ...(event.rewardRank?[`Rank ${event.rewardRank}`]:[])];
        if(rewards.length)event.rewards=rewards;
        if(event.type==="quest_end")delete event.value;
        delete event.rewardRank;
      });
      (migrated.entities||[]).forEach(item=>{if(item.kind!=="quest")return;if(item.rewardRank&&!item.rating)item.rating=item.rewardRank;delete item.rewardRank;});
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      if(isBundledDemo){
        sampleData.events.filter(event=>["quest_end","quest_contribution"].includes(event.type)).forEach(sample=>{
          const stored=(migrated.events||[]).find(event=>event.id===sample.id);
          if(stored){stored.rewards=deepClone(sample.rewards||[]);delete stored.value;if(sample.value)stored.value=sample.value;}
        });
        sampleData.entities.filter(item=>item.kind==="quest"&&item.rating).forEach(sample=>{
          const stored=migrated.entities.find(item=>item.id===sample.id);
          if(stored&&!stored.rating)stored.rating=sample.rating;
        });
      }
      migrated.schemaVersion=20;
    }
    if((migrated.schemaVersion||1)<21){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      // An action can now say which face was worn for it, and the demo shows one being worn.
      if(isBundledDemo){const meeting=(migrated.events||[]).find(event=>event.id==="e13");
        if(meeting&&!meeting.persona&&!meeting.personas){const sample=sampleData.events.find(event=>event.id==="e13");meeting.personas=deepClone(sample.personas);meeting.description=sample.description;}}
      migrated.schemaVersion=21;
    }
    if((migrated.schemaVersion||1)<22){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      // An action can now name what it only speaks of, and the demo speaks of two such things.
      if(isBundledDemo){const talk=(migrated.events||[]).find(event=>event.id==="talk-1");
        if(talk&&!talk.mentions){const sample=sampleData.events.find(event=>event.id==="talk-1");talk.mentions=deepClone(sample.mentions);talk.description=sample.description;}}
      migrated.schemaVersion=22;
    }
    if((migrated.schemaVersion||1)<23){
      // A face belongs to somebody in particular — in a conversation each side may be seen as
      // somebody else — so what was written for the whole action is moved onto its subject.
      (migrated.events||[]).forEach(event=>{
        if(!event.persona)return;
        if(event.source)event.personas={...(event.personas||{}),[event.source]:event.persona};
        delete event.persona;
      });
      migrated.schemaVersion=23;
    }
    if((migrated.schemaVersion||1)<24){
      const isBundledDemo=["lex","eclipse","inn-lobby"].every(id=>migrated.entities.some(item=>item.id===id));
      // A conversation can settle where people stand, and can go on while other things happen.
      if(isBundledDemo){const talk=(migrated.events||[]).find(event=>event.id==="talk-1"),sample=sampleData.events.find(event=>event.id==="talk-1");
        if(talk&&sample&&!talk.relation){talk.relation=sample.relation;talk.holds=sample.holds;}}
      migrated.schemaVersion=24;
    }
    localStorage.setItem(STORAGE_KEY,JSON.stringify(migrated));return migrated;
  }
  catch (error) { console.error("Story data could not be brought up to date; keeping it as it was.", error); return stored || deepClone(sampleData); }
}
async function loadData() {
  if(localStorage.getItem(PUBLISH_DIRTY_KEY)==="1"){hostedDataStatus="dirty";return loadLocalData();}
  try { const response=await fetch("/api/data");if(response.ok){const hosted=await response.json();if(Array.isArray(hosted.entities)&&Array.isArray(hosted.events)){hostedDataStatus="connected";const migrated=migrateCultivationData(hosted);if(isUploadRoute)localStorage.setItem(STORAGE_KEY,JSON.stringify(migrated));return migrated;}}hostedDataStatus=response.status===404?"empty":"unavailable"; }
  catch {hostedDataStatus="unavailable";}
  return loadLocalData();
}
function updatePublishingStatus(errorMessage=""){const state=$("#hosted-save-state"),warning=$("#storage-warning"),description=$("#publishing-description"),button=$("#publish-data");if(!state||!warning||!description||!button)return;const connected=hostedDataStatus==="connected",dirty=["dirty","empty"].includes(hostedDataStatus),failed=["unavailable","error"].includes(hostedDataStatus);state.textContent=connected?"Published":dirty?"Unpublished changes":"Storage unavailable";state.title=connected?"Public visitors have this version":dirty?"Drafts are safely stored in this browser":errorMessage||"Publishing is unavailable";state.classList.toggle("error",failed);state.classList.toggle("dirty",dirty);warning.hidden=!failed;description.textContent=connected?"Public graph is up to date.":dirty?"Draft saved locally. Continue editing, then publish the whole dataset once.":"Draft saved locally, but public storage could not be reached.";button.disabled=connected;button.textContent=connected?"Published":"Publish changes";}
var dataVersion=0;
// A moment is only a way of reading actions, so it never keeps hold of one that has been deleted,
// and a moment with nothing left to combine stops being a moment.
function pruneMoments(store){
  if(!Array.isArray(store.moments))return;
  const ids=new Set((store.events||[]).map(event=>event.id));
  store.moments=store.moments.map(moment=>({...moment,members:(moment.members||[]).filter(id=>ids.has(id))})).filter(moment=>moment.members.length>1);
}
function saveData() {
  normalizeIdentityIntroductionOrder(data);pruneMoments(data);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  localStorage.setItem(PUBLISH_DIRTY_KEY,"1");hostedDataStatus="dirty";updatePublishingStatus();
  dataVersion++;
}
async function publishData(){if(!isUploadRoute||!adminAuthenticated){toast("Unlock the editor before publishing");return;}normalizeIdentityIntroductionOrder(data);pruneMoments(data);localStorage.setItem(STORAGE_KEY,JSON.stringify(data));const state=$("#hosted-save-state"),button=$("#publish-data");if(state){state.textContent="Publishing…";state.classList.add("saving");}if(button)button.disabled=true;try{const response=await fetch("/api/data",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});if(!response.ok)throw new Error((await response.json().catch(()=>({}))).error||"Publish failed");localStorage.removeItem(PUBLISH_DIRTY_KEY);hostedDataStatus="connected";updatePublishingStatus();toast("Published once for all public visitors");}catch(error){hostedDataStatus="error";updatePublishingStatus(error.message);toast(`Not published: ${error.message}`);}finally{if(state)state.classList.remove("saving");if(button&&hostedDataStatus!=="connected")button.disabled=false;}}
function cacheActiveVolume(){try{localStorage.setItem(VIEW_STATE_KEY,JSON.stringify({activeVolume,currentChapter,currentActionIndex,openProfileId}));}catch{}}
function restoreActiveVolume(){let cached={};try{cached=JSON.parse(localStorage.getItem(VIEW_STATE_KEY)||"{}");}catch{}activeVolume=data.volumes.some(volume=>volume.id===cached.activeVolume)?cached.activeVolume:(data.volumes[0]?.id||"");const vol=activeVol(),inRange=vol&&Number.isFinite(cached.currentChapter)&&cached.currentChapter>=vol.from&&cached.currentChapter<=vol.to;currentChapter=inRange?cached.currentChapter:(vol?.from||1);currentActionIndex=inRange&&Number.isFinite(cached.currentActionIndex)?cached.currentActionIndex:0;openProfileId=typeof cached.openProfileId==="string"&&entity(cached.openProfileId)?cached.openProfileId:null;}
function slugify(value) { return value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"") || "entity"; }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>'"]/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[char])); }
function safeExternalUrl(value){
  try { const url=new URL(String(value||"").trim()); return ["http:","https:"].includes(url.protocol)?url.href:""; }
  catch { return ""; }
}
// A story gives its own words their own meaning. Written once here, each of them becomes a link
// wherever it is mentioned, so the prose never has to carry the mark-up.
function storyLexicon(){return Array.isArray(data.lexicon)?data.lexicon:[];}
// However the line is written down: bars with or without spaces around them, or no bar at all —
// the link is found by looking for it, and the word is whatever stands in front of it.
function readLexiconLine(line){
  const text=String(line||"").trim();
  if(!text)return {term:"",url:"",chapter:null,note:""};
  const parts=text.split(/\s*\|\s*/).map(part=>part.trim()).filter(Boolean);
  if(parts.length>1){
    // After the word, each part is taken for what it plainly is: the link is the one that looks
    // like a link, a bare number is the chapter it is first mentioned in, the rest is the note.
    const term=parts.shift(),rest=[];let url="",chapter=null;
    parts.forEach(part=>{
      if(!url&&safeExternalUrl(part)){url=safeExternalUrl(part);return;}
      if(chapter===null&&/^\d{1,6}$/.test(part)){chapter=validChapter(part);return;}
      rest.push(part);
    });
    return {term,url,chapter,note:rest.join(" | ")};
  }
  const at=text.search(/https?:\/\//i);
  if(at<0)return {term:text,url:"",chapter:null,note:""};
  const url=text.slice(at).split(/\s+/)[0],
    tail=text.slice(at+url.length).replace(/^\s*[|,:;–—-]+\s*/,"").trim(),
    lead=tail.match(/^(\d{1,6})\b\s*[|,:;–—-]?\s*/);
  return {term:text.slice(0,at).replace(/[|,:;–—-]+\s*$/,"").trim(),url:safeExternalUrl(url),chapter:lead?validChapter(lead[1]):null,note:(lead?tail.slice(lead[0].length):tail).trim()};
}
function lexiconEntry(term,url,note,chapter){const clean={term:String(term||"").trim(),url:safeExternalUrl(url)},first=validChapter(chapter);if(first)clean.chapter=first;if(String(note||"").trim())clean.note=String(note).trim();return clean;}
function lexiconFromText(raw){return listFromText(raw).map(line=>{const read=readLexiconLine(line);return lexiconEntry(read.term,read.url,read.note,read.chapter);}).filter(entry=>entry.term&&entry.url);}
function lexiconToText(){return storyLexicon().map(entry=>[entry.term,entry.url,entry.chapter||"",entry.note].filter(Boolean).join(" | ")).join("\n");}
function badLexiconLine(raw){return listFromText(raw).find(line=>{const read=readLexiconLine(line);return !(read.term&&read.url);});}
function lexiconTerms(){
  return storyLexicon().map(entry=>({term:String(entry.term||"").trim(),url:safeExternalUrl(entry.url),note:String(entry.note||"").trim(),chapter:validChapter(entry.chapter)}))
    .filter(entry=>entry.term&&entry.url).sort((a,b)=>b.term.length-a.term.length);
}
let lexiconPattern={version:-1,regex:null,byWord:new Map()};
function lexiconMatcher(){
  if(lexiconPattern.version===dataVersion)return lexiconPattern;
  const terms=lexiconTerms(),byWord=new Map();
  terms.forEach(entry=>{const key=escapeHtml(entry.term).toLowerCase();if(!byWord.has(key))byWord.set(key,entry);});
  // The prose is already escaped when this runs, so the terms are matched in the same shape, and
  // a term is only a term on its own — "inn" never lights up inside "inner".
  const regex=byWord.size?new RegExp(`(?<![\\w-])(${[...byWord.keys()].map(key=>key.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")})(?![\\w-])`,"gi"):null;
  lexiconPattern={version:dataVersion,regex,byWord};
  return lexiconPattern;
}
// Only the first mention in a line is linked: a paragraph peppered with the same link reads worse
// than the sentence it was meant to help.
function lexiconLink(html){
  const {regex,byWord}=lexiconMatcher();
  if(!regex||!html)return html;
  const used=new Set();
  regex.lastIndex=0;
  return html.replace(regex,(match)=>{
    const entry=byWord.get(match.toLowerCase());
    if(!entry||used.has(entry.term))return match;
    used.add(entry.term);
    const hover=[entry.note,entry.chapter?`First mentioned in chapter ${entry.chapter}`:""].filter(Boolean).join(" · ")||`Open ${entry.term}`,
      link=`<a class="lexicon-link" href="${escapeHtml(entry.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(hover)}">${match}<span aria-hidden="true">↗</span></a>`;
    // The chapter it was first mentioned in cites itself the way everything else does: out of the
    // way until the reader turns chapter references on.
    return entry.chapter?`<span class="prose-chapter-ref">${link}${chapterCitation({chapter:entry.chapter})}</span>`:link;
  });
}
function proseText(value){return lexiconLink(escapeHtml(value));}
function richInline(value){
  const text=String(value??""),pattern=/\[\[(cite|mark):(\d+)\]\]|\[\[\/(?:cite|mark)\]\]|\[\[([^\]|[]+?)\|([^\]|[]+?)(?:\|([^\]|[]+?))?\]\]|\[\[(\d+)\]\]/g;
  let html="",lastIndex=0,match,openChapter=null;
  const closeZone=()=>{html+=chapterCitation({chapter:openChapter})+"</span>";openChapter=null;};
  while((match=pattern.exec(text))){
    html+=proseText(text.slice(lastIndex,match.index));
    if(match[1]!==undefined){
      if(openChapter!==null)closeZone();
      const chapter=validChapter(match[2]);
      if(chapter){html+=`<span class="prose-chapter-ref sentence-cite${match[1]==="mark"?" perma-mark":""}" data-chapter="${chapter}">`;openChapter=chapter;}
      else html+=escapeHtml(match[0]);
      lastIndex=pattern.lastIndex;continue;
    }
    if(match[0]==="[[/cite]]"||match[0]==="[[/mark]]"){
      if(openChapter!==null)closeZone();else html+=escapeHtml(match[0]);
      lastIndex=pattern.lastIndex;continue;
    }
    if(match[6]!==undefined){
      const chapter=validChapter(match[6]);
      html+=chapter?`<span class="prose-chapter-ref">${chapterCitation({chapter})}</span>`:escapeHtml(match[0]);
      lastIndex=pattern.lastIndex;continue;
    }
    const label=match[3].trim();
    const wikiLink=url=>`<a class="wiki-external-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}<span aria-hidden="true">↗</span></a>`;
    if(match[5]!==undefined){
      let urlPart=match[4].trim(),chapterPart=match[5].trim();
      if(!validChapter(chapterPart)&&validChapter(urlPart))[urlPart,chapterPart]=[chapterPart,urlPart];
      const url=safeExternalUrl(urlPart),chapter=validChapter(chapterPart);
      const linkHtml=url?wikiLink(url):escapeHtml(label);
      html+=chapter?linkHtml+`<span class="prose-chapter-ref">${chapterCitation({chapter})}</span>`:linkHtml;
    }else{
      const target=match[4].trim(),chapter=validChapter(target);
      if(chapter){
        const url=chapterUrl(chapter),tag=url?"a":"span",attrs=url?` href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="Open the source for chapter ${chapter}"`:` title="No source saved for chapter ${chapter} yet"`;
        html+=`<span class="prose-chapter-ref"><${tag} class="chapter-ref-link${url?"":" uncited"}"${attrs}>${escapeHtml(label)}</${tag}>${chapterCitation({chapter})}</span>`;
      }else{
        const url=safeExternalUrl(target);
        html+=url?wikiLink(url):escapeHtml(label);
      }
    }
    lastIndex=pattern.lastIndex;
  }
  html+=proseText(text.slice(lastIndex));
  if(openChapter!==null)closeZone();
  return html;
}
function richText(value){
  return String(value??"").split(/\r?\n/).map(line=>{
    const parts=line.split(/\s+\|\s+/),chapterIndex=parts.length===2?1:parts.length>=3?parts.length-2:-1,chapter=chapterIndex>=0?validChapter(parts[chapterIndex]):null,sourceUrl=chapter&&parts.length>=3?safeExternalUrl(parts.at(-1)):"";
    if(!chapter)return richInline(line);
    const prose=parts.slice(0,chapterIndex).join(" | ").trim();
    return `<span class="cited-prose-line"><span>${richInline(prose)}</span>${chapterCitation({chapter,sourceUrl})}</span>`;
  }).join("<br>");
}
function chapterUrl(chapter){if(!chapter)return "";const explicit=safeExternalUrl(data?.chapterSources?.[chapter]);if(explicit)return explicit;const template=String(data?.chapterUrlTemplate||"").trim();if(!template)return "";return safeExternalUrl(template.replaceAll("{n}",String(chapter)));}
function chapterSourcesFromText(value){const map={};listFromText(value).forEach(line=>{const [chapterText,urlText]=line.split(/\s+\|\s+/,2);const chapter=validChapter(chapterText),url=safeExternalUrl(urlText);if(chapter&&url)map[chapter]=url;});return map;}
function chapterSourcesToText(map){return Object.keys(map||{}).map(Number).sort((a,b)=>a-b).map(chapter=>`${chapter} | ${map[chapter]}`).join("\n");}
var missingChapterLinksCache=null;
function referencedChaptersWithoutLinks(){
  if(missingChapterLinksCache&&missingChapterLinksCache.forVersion===dataVersion)return missingChapterLinksCache.list;
  const missing=new Set();
  data.events.forEach(event=>{const chapter=validChapter(event.chapter);if(chapter&&!safeExternalUrl(event.sourceUrl)&&!chapterUrl(chapter))missing.add(chapter);});
  const markerPattern=/\[\[(?:[^\]|]+?\|)?(\d+)\]\]/g;
  data.entities.forEach(item=>{
    const profile=item.profile||{};
    const fields=[profile.history,profile.appearance,profile.personality,profile.purpose,profile.quote,profile.subtitle,item.description,...(profile.trivia||[]),...(profile.abilities||[]),...(profile.traits||[]),...(profile.achievements||[]).map(entry=>typeof entry==="string"?entry:entry.text)];
    fields.filter(Boolean).forEach(text=>{let match;markerPattern.lastIndex=0;while((match=markerPattern.exec(text))){const chapter=validChapter(match[1]);if(chapter&&!chapterUrl(chapter))missing.add(chapter);}});
  });
  const list=[...missing].sort((a,b)=>a-b);
  missingChapterLinksCache={forVersion:dataVersion,list};
  return list;
}
function chapterCitation(record,{requireUrl=false}={}){const chapter=validChapter(record?.chapter);if(!chapter)return "";const url=safeExternalUrl(record?.sourceUrl)||chapterUrl(chapter);if(url)return `<a class="chapter-citation" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="Open the source for chapter ${chapter}"><span>${T("Chapter")} ${chapter}</span><i aria-hidden="true">↗</i></a>`;return requireUrl?"":`<span class="chapter-citation uncited" title="No external chapter source has been added">${T("Chapter")} ${chapter}</span>`;}
function eventOriginControl(event){const owner=entity(event.source),label=owner?.name||"event";return `<span class="event-controls">${chapterCitation(event)}<button class="event-origin-link" type="button" data-open-event="${escapeHtml(event.source)}" data-event-chapter="${event.chapter}" title="Open ${escapeHtml(label)}’s detailed timeline at chapter ${event.chapter}" aria-label="Open this event in ${escapeHtml(label)}’s detailed timeline"><span>Details</span><i aria-hidden="true">→</i></button></span>`;}
function entityWikiUrl(id){return safeExternalUrl(entity(id)?.profile?.wikiUrl);}
function entityNameLink(id,label=entity(id)?.name||id,className="entity-wiki-link"){const url=entityWikiUrl(id),text=escapeHtml(label);return url?`<a class="${className}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="Open ${text} on the wiki">${text}<span aria-hidden="true">↗</span></a>`:text;}
function achievementEntries(value){return listFromText(value).map(line=>{const [text,chapterText="",sourceUrl=""] = line.split(/\s+\|\s+/,3);const chapter=validChapter(chapterText);return chapter||sourceUrl.trim()?{text:text.trim(),...(chapter?{chapter}:{}),...(safeExternalUrl(sourceUrl)?{sourceUrl:safeExternalUrl(sourceUrl)}:{})}:text.trim();}).filter(item=>typeof item==="string"?item:Boolean(item.text));}
function achievementLine(item){if(typeof item==="string")return item;return [item.text,item.chapter||"",item.sourceUrl||""].filter((value,index)=>index===0||value!=="").join(" | ");}
function achievementList(items){return `<ul class="wiki-list achievement-list">${items.map(item=>{const entry=typeof item==="string"?{text:item}:item;return `<li><span>${richText(entry.text)}</span>${entry.chapter?chapterCitation(entry):""}</li>`;}).join("")}</ul>`;}
function entity(id) { return data.entities.find(item => item.id === id); }
function validChapter(value){const chapter=Number(value);return value!==null&&value!==undefined&&value!==""&&Number.isFinite(chapter)&&chapter>0?chapter:null;}
function earliestChapter(values){const chapters=values.map(validChapter).filter(Boolean);return chapters.length?Math.min(...chapters):null;}
function firstMention(item){return earliestChapter([item?.mentioned,...data.events.filter(event=>event.source===item?.id&&event.type==="mention").map(event=>event.chapter)]);}
// A place or a group does not walk on the way a person does: the row that introduces it is its
// appearance, and until there is one it is only ever spoken of. One written down before any row
// existed for it carries its own introduction chapter instead — unless all it has is a mention.
function firstAppearance(item){
  const rows=data.events.filter(event=>event.source===item?.id&&(["appearance","corpse_appearance"].includes(event.type)||event.identityIntro===true)).map(event=>event.chapter),
    declared=item&&item.kind!=="character"&&!validChapter(item.mentioned)?item.intro:undefined;
  return earliestChapter([item?.appeared,declared,...rows]);
}
function hasAppeared(item,chapter){const first=firstAppearance(item);return first!==null&&first<=chapter;}
function pairKey(a,b) { return [a,b].sort().join("|"); }
function activeVol() { return data.volumes.find(v => v.id === activeVolume) || data.volumes[0]; }
function absorbedInto(id,derived){const result=new Set(),queue=[id];while(queue.length){const current=queue.shift();(derived.systemMerges||[]).filter(link=>link.into===current).forEach(link=>{if(result.has(link.absorbed))return;result.add(link.absorbed);queue.push(link.absorbed);});}return result;}
// A quest's actions belong to whoever issued it as much as to whoever carries it, so selecting
// the system that hands out quests shows what those quests did.
// A face is worn by somebody in particular. In a conversation each side may be seen as somebody
// else — Bastet is not talking to Lex Williams, she is talking to the Innkeeper — so the faces
// are kept per identity rather than one to the whole action. A bare face belongs to the subject,
// which is what the older shape stored.
function personasOf(event){
  const worn=new Map();
  if(event?.persona&&event.source)worn.set(event.source,String(event.persona));
  Object.entries(event?.personas||{}).forEach(([id,face])=>{if(id&&face)worn.set(id,String(face));});
  return worn;
}
function personaListText(event){
  return [...personasOf(event)].map(([id,face])=>`${entity(id)?.name||id} as ${face}`).join(", ");
}
// Where somebody stands in the story, chapter by chapter: the ones they turn up in and the ones
// they are only spoken of in. Both are read out of the actions themselves, and both can be
// corrected by hand — the reading is a good first guess, not the last word.
function autoChapterRoll(id){
  const appeared=new Set(),mentioned=new Set();
  data.events.forEach(event=>{
    const chapter=validChapter(event.chapter);
    if(!chapter||!id)return;
    if((event.mentions||[]).includes(id)||(event.type==="mention"&&event.source===id))mentioned.add(chapter);
    if(event.type!=="mention"&&(event.source===id||event.target===id||(event.characters||[]).includes(id)))appeared.add(chapter);
  });
  return {appeared:[...appeared],mentioned:[...mentioned]};
}
function rollFixes(item,kind){const fix=item?.roll?.[kind]||{};return {add:(fix.add||[]).map(validChapter).filter(Boolean),remove:(fix.remove||[]).map(validChapter).filter(Boolean)};}
function chapterRoll(id){
  const item=entity(id),auto=autoChapterRoll(id),roll={};
  ["appeared","mentioned"].forEach(kind=>{
    const {add,remove}=rollFixes(item,kind),dropped=new Set(remove);
    roll[kind]=[...new Set([...auto[kind],...add])].filter(chapter=>!dropped.has(chapter)).sort((a,b)=>a-b);
  });
  // Being there is more than being spoken of, so a chapter counted as both is counted as being there.
  roll.mentioned=roll.mentioned.filter(chapter=>!roll.appeared.includes(chapter));
  return roll;
}
// A correction is kept as a correction, not as a copy of the list: later actions still feed in.
function correctRoll(id,kind,chapter,wanted){
  const item=entity(id),number=validChapter(chapter);
  if(!item||!number||!["appeared","mentioned"].includes(kind))return false;
  const auto=new Set(autoChapterRoll(id)[kind]),{add,remove}=rollFixes(item,kind),
    nextAdd=new Set(add),nextRemove=new Set(remove);
  if(wanted){nextRemove.delete(number);if(!auto.has(number))nextAdd.add(number);}
  else{nextAdd.delete(number);if(auto.has(number))nextRemove.add(number);}
  const roll={...(item.roll||{})};
  roll[kind]={...(nextAdd.size?{add:[...nextAdd].sort((a,b)=>a-b)}:{}),...(nextRemove.size?{remove:[...nextRemove].sort((a,b)=>a-b)}:{})};
  if(!Object.keys(roll[kind]).length)delete roll[kind];
  if(Object.keys(roll).length)item.roll=roll;else delete item.roll;
  return true;
}
function eventInvolves(event,id) {
  if(event.source === id || event.target === id || event.location === id || (event.characters || []).includes(id) || (event.mentions || []).includes(id)) return true;
  return String(event.type).startsWith("quest_") && entity(event.source)?.issuer === id;
}
function eventLocation(event){return event.location?entity(event.location):null;}
function eventsAtLocation(id,chapter=currentChapter){const source=chapter===currentChapter?appliedEvents():orderedEvents();return source.filter(event=>event.chapter===chapter&&event.location===id).sort((a,b)=>(a.order||0)-(b.order||0));}
function locationCharacterIds(event){return [...new Set([event.source,event.target,...(event.characters||[])].filter(id=>entity(id)?.kind==="character"))];}
function eventChapters(id, volume) { return [...new Set(data.events.filter(e => eventInvolves(e,id) && e.chapter >= volume.from && e.chapter <= volume.to).map(e => e.chapter))].sort((a,b)=>a-b); }
function timelineChaptersFor(chosen,volume){if(chosen?.kind==="location"&&locationPovId)return [...new Set(data.events.filter(event=>event.location===chosen.id&&event.chapter>=volume.from&&event.chapter<=volume.to&&locationCharacterIds(event).includes(locationPovId)).map(event=>event.chapter))].sort((a,b)=>a-b);return chosen?eventChapters(chosen.id,volume):[];}
function eventMatchesTimelineFocus(event,chosen){return !chosen||(chosen.kind==="location"&&locationPovId?event.location===chosen.id&&locationCharacterIds(event).includes(locationPovId):eventInvolves(event,chosen.id));}
function orderedEvents(){return data.events.map((event,index)=>({event,index})).sort((a,b)=>a.event.chapter-b.event.chapter||(a.event.order||0)-(b.event.order||0)||a.index-b.index).map(item=>item.event);}
function nextEventOrder(chapter,drafts=[]){const sameChapter=[...data.events,...drafts].filter(event=>event.chapter===chapter);return sameChapter.reduce((max,event,index)=>Math.max(max,Number(event.order)||index+1),0)+1;}
// A ghost action still changes the world but never takes a turn: it is not a stop on the slider
// and it is not listed, yet everything it does is in force from its chapter onward.
function volumeActions(volume=activeVol()){return orderedEvents().filter(event=>event.chapter>=volume.from&&event.chapter<=volume.to&&!event.ghost);}
// A ghost takes no turn on the slider, but it still happens somewhere in the running order and it
// comes into force there — not from the top of its chapter. A ghost late in chapter 4 that ends a
// residence must not already have undone the residence the reader watches begin earlier in
// chapter 4: everything in a chapter would otherwise arrive having already happened.
function ghostActions(volume=activeVol()){
  const ordered=orderedEvents(),reached=volumeActions(volume).slice(0,currentActionIndex).at(-1);
  if(!reached)return [];
  const cutoff=ordered.findIndex(event=>event.id===reached.id);
  return ordered.filter((event,index)=>event.ghost&&index<=cutoff&&event.chapter>=volume.from&&event.chapter<=volume.to);
}
// Ghost actions have to be folded back into story order, not appended: derivation is
// order-sensitive, so a ghost issued in chapter 26 must not be replayed after a chapter 34
// action that settles the same thing.
function revealedVolumeActions(){
  const chosen=new Set([...volumeActions().slice(0,currentActionIndex),...ghostActions()].map(event=>event.id));
  return orderedEvents().filter(event=>chosen.has(event.id));
}
// Two or three actions are often one moment in the story — a place is introduced, put inside a
// city, and made someone's home — and reading them as three beats reads wrong. Combining them
// records nothing new: the actions still each do what they do, they simply take one turn of the
// slider together, and the list shows the one sentence written for the moment instead of theirs.
function storyMoments(){if(!Array.isArray(data.moments))data.moments=[];return data.moments;}
function momentOf(eventId){return storyMoments().find(moment=>(moment.members||[]).includes(eventId))||null;}
function beatsFrom(actions){
  const beats=[];
  actions.forEach((event,index)=>{
    const moment=momentOf(event.id),last=beats.at(-1);
    // Only a run of neighbours folds together; a moment whose parts drifted apart in the order
    // still shows each run where it stands rather than jumping the reader about.
    if(moment&&last&&last.moment===moment)last.events.push(event);
    else beats.push({moment,events:[event],chapter:event.chapter,index:0});
    const beat=beats.at(-1);beat.index=index+1;beat.event=event;beat.chapter=event.chapter;
  });
  return beats;
}
function volumeBeats(volume=activeVol()){return beatsFrom(volumeActions(volume));}
function currentBeat(){return currentActionIndex>0?volumeBeats().find(beat=>beat.index===currentActionIndex)||null:null;}
function currentBeatEvents(){return currentBeat()?.events||[];}
// Not everything is over the moment the next thing starts. A conversation runs on while somebody
// rides for the door; a siege lasts a dozen actions. "Lasts for" is how many actions after its
// own an action keeps showing on the graph, and until that count runs out it is still happening.
function heldEvents(){
  if(currentActionIndex<=0)return [];
  return volumeActions().map((event,index)=>({event,at:index+1}))
    .filter(item=>item.at<currentActionIndex&&item.at+(Number(item.event.holds)||0)>=currentActionIndex)
    .map(item=>item.event);
}
function holdsLeft(event){
  const at=volumeActions().findIndex(item=>item.id===event.id)+1;
  // An action the reader has not reached is not going on yet, however long it will last.
  return at>0&&at<=currentActionIndex?Math.max(0,at+(Number(event.holds)||0)-currentActionIndex):0;
}
function stillHolding(event){
  const holds=Number(event.holds)||0;if(holds<1)return false;
  const at=volumeActions().findIndex(item=>item.id===event.id)+1;
  return at>0&&currentActionIndex>=at&&currentActionIndex<=at+holds;
}
// The slider stops on whole moments, so an index landing inside one is carried to its end.
function snapToBeat(index){if(index<=0)return 0;const beats=volumeBeats();return (beats.find(beat=>beat.index>=index)||beats.at(-1))?.index||0;}
function beatPosition(beats=volumeBeats()){return currentActionIndex<=0?0:beats.findIndex(beat=>beat.index===currentActionIndex)+1;}
function beatMessage(beat){return beat.moment?String(beat.moment.message||"").trim()||beat.events.map(event=>event.description).filter(Boolean).join(" "):beat.event.description||beat.event.type;}
function currentActionEvent(){return currentActionIndex>0?volumeActions()[currentActionIndex-1]||null:null;}
function appliedEvents(){const volume=activeVol(),selected=new Set(revealedVolumeActions().map(event=>event.id));return orderedEvents().filter(event=>event.chapter<volume.from||(event.chapter<=volume.to&&selected.has(event.id)));}
function resolveEntity(text) {
  const q = text.trim().toLowerCase();
  if (!q) return null;
  const direct = data.entities.find(item => item.name.toLowerCase() === q || item.id === q);
  if (direct) return direct;
  const aliasEvent = data.events.find(event => ["alias","display_name"].includes(event.type) && String(event.value).toLowerCase() === q);
  return aliasEvent ? entity(aliasEvent.source) : null;
}
function stateName(derived,id){return derived?.states?.get(id)?.displayName||entity(id)?.name||id;}
// A search that reads the way the story is talked about: "from:lex event:cultivation", or
// "from:Midnight Inn System quest:rewards". A field's value runs until the next field, so a name
// with spaces in it needs no quoting, and anything the field does not account for is kept as
// ordinary words to look for.
const SEARCH_FIELDS={from:"from",by:"from",source:"from",issuer:"from",with:"with",to:"with",target:"with",at:"at",in:"at",place:"at",where:"at",chapter:"chapter",ch:"chapter",chap:"chapter",event:"type",type:"type",action:"type",kind:"type",quest:"quest",text:"text",says:"text",word:"text",as:"persona",face:"persona",wearing:"persona",speaks:"spokenof",spoken:"spokenof",spokenof:"spokenof",names:"spokenof",is:"is",about:"about",any:"about",mention:"roll_mentioned",mentioned:"roll_mentioned",mentions:"roll_mentioned",appears:"roll_appeared",appeared:"roll_appeared",appearing:"roll_appeared",appearance:"roll_appeared",chapters:"roll_both",roll:"roll_both",both:"roll_both"};
// The roll fields do not narrow the actions at all — they ask a different question, and are
// answered with a list of chapters rather than a list of things that happened.
const ROLL_FIELDS={roll_appeared:["appeared"],roll_mentioned:["mentioned"],roll_both:["appeared","mentioned"]};
const SEARCH_FIELD_HELP=[["mentioned:","every chapter somebody is only spoken of in"],["appears:","every chapter somebody is actually in"],["chapters:","both lists at once"],["from:","who it comes from — a character, or the system that issued the quest"],["as:","the face worn for it — a name the world knows, not the person behind it"],["speaks:","actions that speak of somebody without them being there"],["with:","who else it touches"],["at:","where it happens"],["event:","the kind of change — cultivation, movement, quest…"],["quest:","a quest by name, or one of its terms: rewards, rank, achievements"],["chapter:","one chapter, a range like 12-40, or >60"],["is:","ghost, moment, quest"]];
function searchWords(text){return String(text||"").toLowerCase().split(/[^\p{L}\p{N}'’-]+/u).filter(word=>word.length>1);}
function parseSearchQuery(raw){
  const text=String(raw||"").replace(/\s+/g," ").trim();
  if(!text)return {filters:[],words:[],rolls:[]};
  const marks=[...text.matchAll(/(?:^|\s)([A-Za-z]{2,10})\s*:\s*/g)].filter(mark=>SEARCH_FIELDS[mark[1].toLowerCase()]);
  if(!marks.length)return {filters:[],words:searchWords(text),rolls:[]};
  const filters=[],rolls=[],words=searchWords(text.slice(0,marks[0].index));
  marks.forEach((mark,index)=>{
    const start=mark.index+mark[0].length,end=index+1<marks.length?marks[index+1].index:text.length,
      value=text.slice(start,end).trim().replace(/^"|"$/g,"").trim(),field=SEARCH_FIELDS[mark[1].toLowerCase()];
    if(!value)return;
    if(ROLL_FIELDS[field])rolls.push({kinds:ROLL_FIELDS[field],value});
    else filters.push({field,value});
  });
  return {filters,words,rolls};
}
// One letter out is still the word that was meant: "cultivatoin" finds cultivation.
function withinOneEdit(a,b){
  if(a===b)return true;
  if(Math.abs(a.length-b.length)>1||Math.max(a.length,b.length)<4)return false;
  // Two letters the wrong way round is one slip of the fingers: "cultivatoin" is cultivation.
  if(a.length===b.length)for(let at=0;at<a.length-1;at++)
    if(a[at]!==b[at]&&a[at]===b[at+1]&&a[at+1]===b[at]&&a.slice(at+2)===b.slice(at+2)&&a.slice(0,at)===b.slice(0,at))return true;
  const [short,long]=a.length<=b.length?[a,b]:[b,a];
  let i=0,j=0,slack=1;
  while(i<short.length&&j<long.length){
    if(short[i]===long[j]){i++;j++;continue;}
    if(!slack--)return false;
    if(short.length===long.length)i++;
    j++;
  }
  return true;
}
let searchCache={version:-1,names:null,values:new Map(),haystacks:new Map()};
function searchStore(){if(searchCache.version!==dataVersion)searchCache={version:dataVersion,names:null,values:new Map(),haystacks:new Map()};return searchCache;}
function searchNameRows(){
  const store=searchStore();if(store.names)return store.names;
  const rows=data.entities.map(item=>({id:item.id,kind:item.kind,names:[item.name]}));
  const byId=new Map(rows.map(row=>[row.id,row]));
  data.events.filter(event=>["alias","display_name"].includes(event.type)&&event.value).forEach(event=>byId.get(event.source)?.names.push(String(event.value)));
  store.names=rows;return rows;
}
// A value is read for the longest name inside it, and whatever is left over becomes words to look
// for — so "from:Midnight Inn System : Quest/Rewards" finds the system and still hunts for both.
function readEntityValue(value){
  const store=searchStore(),cached=store.values.get(value);
  if(cached)return cached;
  const lower=String(value||"").toLowerCase();
  let best=null,bestName="";
  searchNameRows().forEach(row=>row.names.forEach(name=>{
    const candidate=String(name||"").trim().toLowerCase();
    if(candidate.length<2||!lower.includes(candidate)||candidate.length<=bestName.length)return;
    best=row;bestName=candidate;
  }));
  const read=best?{id:best.id,words:searchWords(lower.replace(bestName,"　"))}:{id:null,words:searchWords(value)};
  store.values.set(value,read);return read;
}
function matchesTypeValue(value,type){
  const readable=String(type).replaceAll("_"," "),parts=readable.split(" ");
  return searchWords(value).some(token=>readable.includes(token)||parts.some(part=>part.startsWith(token)||withinOneEdit(token,part)));
}
function matchesChapterValue(value,chapter){
  const text=String(value).trim(),range=text.match(/^(\d+)\s*(?:-|–|to)\s*(\d+)$/),over=text.match(/^([<>])\s*(\d+)$/);
  if(range)return chapter>=Number(range[1])&&chapter<=Number(range[2]);
  if(over)return over[1]===">"?chapter>Number(over[2]):chapter<Number(over[2]);
  const exact=validChapter(text);
  return exact?chapter===exact:false;
}
// A quest's own terms are searchable by the name of the term as well as by what it says, so
// "quest:rewards" finds the quests that carry rewards at all.
function questSearchText(id){
  const quest=entity(id);
  if(!quest||quest.kind!=="quest")return "";
  return [quest.name,quest.issuer?entity(quest.issuer)?.name:"",quest.description,quest.rewards?.length?`rewards ${quest.rewards.join(" ")}`:"",quest.rating?`rating ${quest.rating}`:"",quest.achievements?`achievements ${quest.achievements}`:"",quest.failure?`failure punishment ${quest.failure}`:"",quest.timeLimit?`time limit ${quest.timeLimit}`:"",quest.rewardRank?`rank ${quest.rewardRank}`:"",quest.questBadge||""].filter(Boolean).join(" ").toLowerCase();
}
function actionHaystack(event){
  const store=searchStore(),cached=store.haystacks.get(event.id);
  if(cached!==undefined)return cached;
  const carried=[personasOf(event).size?`as ${[...personasOf(event).values()].join(" ")} persona alias face`:"",(event.mentions||[]).length?`spoken of mentions ${event.mentions.map(id=>entity(id)?.name||"").join(" ")}`:"",event.rewards?.length?`rewards reward ${event.rewards.join(" ")}`:"",String(event.type)==="quest_end"&&event.value?`rewards reward ${event.value}`:"",event.performance?`performance ${event.performance}`:"",event.grade?`grade ${event.grade}`:"",event.authority?`authority ${event.authority}`:""].filter(Boolean).join(" ");
  const text=[event.description,String(event.type).replaceAll("_"," "),carried,entity(event.source)?.name,entity(event.target)?.name,entity(event.location)?.name,event.value,event.noteKind,(event.characters||[]).map(id=>entity(id)?.name).join(" "),questSearchText(event.source),momentOf(event.id)?.message].filter(Boolean).join(" ").toLowerCase();
  store.haystacks.set(event.id,text);return text;
}
function actionMatchesFilter(event,filter){
  if(filter.field==="chapter")return matchesChapterValue(filter.value,event.chapter);
  if(filter.field==="type")return matchesTypeValue(filter.value,event.type);
  if(filter.field==="text")return searchWords(filter.value).every(word=>actionHaystack(event).includes(word));
  if(filter.field==="persona"){const worn=[...personasOf(event).values()].join(" ").toLowerCase();return Boolean(worn)&&searchWords(filter.value).every(word=>worn.includes(word));}
  if(filter.field==="spokenof"){const spoken=readEntityValue(filter.value);return spoken.id?(event.mentions||[]).includes(spoken.id):(event.mentions||[]).map(id=>entity(id)?.name||"").join(" ").toLowerCase().includes(String(filter.value).toLowerCase());}
  if(filter.field==="is"){
    return searchWords(filter.value).every(flag=>
      flag==="ghost"?Boolean(event.ghost)
      :flag==="moment"||flag==="combined"||flag==="together"?Boolean(momentOf(event.id))
      :flag==="quest"?String(event.type).startsWith("quest_")
      :actionHaystack(event).includes(flag));
  }
  if(filter.field==="quest"){
    if(!String(event.type).startsWith("quest_"))return false;
    const text=questSearchText(event.source);
    return searchWords(filter.value).every(word=>text.includes(word)||actionHaystack(event).includes(word));
  }
  const read=readEntityValue(filter.value),haystack=actionHaystack(event);
  if(read.id){
    const belongs=filter.field==="from"?event.source===read.id||(String(event.type).startsWith("quest_")&&entity(event.source)?.issuer===read.id)
      :filter.field==="with"?event.target===read.id||(event.characters||[]).includes(read.id)
      :filter.field==="at"?event.location===read.id
      :eventInvolves(event,read.id);
    if(!belongs)return false;
  }else if(!searchWords(filter.value).every(word=>haystack.includes(word)))return false;
  return read.words.every(word=>haystack.includes(word));
}
// What a half-typed query is reaching for. Two letters of a field name are enough to offer the
// field, and once a field is written the values it can take are offered by name — so the reader
// picks somebody out of the story rather than having to spell them.
const SEARCH_FIELD_NAME={from:"from",with:"with",at:"at",chapter:"chapter",type:"event",quest:"quest",text:"text",persona:"as",spokenof:"speaks",is:"is",about:"about",roll_mentioned:"mentioned",roll_appeared:"appears",roll_both:"chapters"};
const SEARCH_FIELD_NOTE=Object.fromEntries(SEARCH_FIELD_HELP.map(([label,note])=>[label.replace(":",""),note]));
function suggestFields(fragment){
  const canon=new Map();
  Object.entries(SEARCH_FIELDS).forEach(([alias,field])=>{if(alias.startsWith(fragment)&&!canon.has(field))canon.set(field,SEARCH_FIELD_NAME[field]||alias);});
  return [...canon.values()].map(alias=>({alias,note:SEARCH_FIELD_NOTE[alias]||""})).slice(0,6);
}
function suggestValues(field,fragment){
  const words=searchWords(fragment);
  if(field==="chapter"||field==="text"||field==="persona")return [];
  if(field==="is")return ["ghost","moment","quest"].filter(flag=>!words.length||flag.startsWith(words[0])).map(value=>({value,note:"actions like this"}));
  if(field==="type")return [...new Set(data.events.map(event=>String(event.type).replaceAll("_"," ")))].sort()
    .filter(type=>!words.length||words.every(word=>type.includes(word))).slice(0,6).map(value=>({value,note:"kind of change"}));
  const kinds=field==="quest"?["quest"]:field==="at"?["location","organization"]:null,found=[];
  searchNameRows().filter(row=>kinds?kinds.includes(row.kind):row.kind!=="quest").forEach(row=>row.names.forEach(name=>{
    const lower=String(name).toLowerCase();
    if(words.length&&!words.every(word=>lower.includes(word)))return;
    if(found.some(item=>item.value===name))return;
    found.push({value:name,note:row.kind});
  }));
  return found.slice(0,6);
}
function searchSuggestions(){
  const text=searchInput.value,rows=[],
    mark=text.match(/(^|\s)([A-Za-z]{2,10})\s*:\s*([^:]*)$/),
    word=text.match(/(^|\s)([A-Za-z]{2,})$/);
  if(mark&&SEARCH_FIELDS[mark[2].toLowerCase()]){
    const key=mark[2].toLowerCase(),fragment=mark[3].trim(),at=mark.index+mark[1].length;
    suggestValues(SEARCH_FIELDS[key],fragment).forEach(item=>rows.push({kind:"value",key,value:item.value,note:item.note,at}));
  }
  // The last word may be the start of a new field even while a value is being written, so both are
  // offered: whichever the reader meant is the one that has anything to show.
  if(word)suggestFields(word[2].toLowerCase()).forEach(item=>rows.push({kind:"field",alias:item.alias,note:item.note,at:word.index+word[1].length}));
  return rows.slice(0,8);
}
// A finished filter is lifted out of the box and kept as a block above it, so what is being asked
// stays legible however many filters it grows to.
function searchQueryText(){return [...searchChips.map(chip=>`${chip.key}:${chip.value}`),searchInput.value].join(" ").trim();}
function renderSearchChips(){
  const box=$("#search-chips");if(!box)return;
  box.hidden=!searchChips.length;
  box.innerHTML=searchChips.map((chip,index)=>`<span class="search-chip"><b>${escapeHtml(chip.key)}:</b>${escapeHtml(chip.value)}<button type="button" class="search-chip-drop" data-chip="${index}" aria-label="Drop ${escapeHtml(chip.key)} ${escapeHtml(chip.value)}">×</button></span>`).join("");
  box.querySelectorAll("[data-chip]").forEach(button=>button.onclick=()=>{
    searchChips.splice(Number(button.dataset.chip),1);searchPage=SEARCH_PAGE;renderSearchChips();renderSearchResults();searchInput.focus();
  });
}
function searchActions(query){
  // A query that only asks for somebody's chapters is not asking for actions at all, so it is
  // answered with chapters alone rather than with everything that ever happened.
  if(!query.filters.length&&!query.words.length)return {entries:[],loose:false};
  const beats=volumeBeats(),beatOf=new Map();
  beats.forEach(beat=>beat.events.forEach(event=>beatOf.set(event.id,beat)));
  const found=volumeActions().map((event,index)=>({event,index:index+1}))
    .filter(entry=>query.filters.every(filter=>actionMatchesFilter(entry.event,filter)));
  const narrowed=query.words.length?found.filter(entry=>query.words.every(word=>actionHaystack(entry.event).includes(word))):found;
  // Words that nothing carries are reported rather than obeyed: a query with a filter in it
  // never falls through to nothing when the filter itself found something.
  const loose=Boolean(query.words.length&&query.filters.length&&!narrowed.length&&found.length);
  return {entries:(loose?found:narrowed).map(entry=>({...entry,beat:beatOf.get(entry.event.id)})),loose};
}
function searchIdentities(query){
  if(query.filters.some(filter=>filter.field!=="from"&&filter.field!=="with"&&filter.field!=="at"&&filter.field!=="about"))return [];
  const wanted=[...query.words,...query.filters.flatMap(filter=>searchWords(filter.value))];
  if(!wanted.length)return [];
  const inVolume=new Set(volumeActions().flatMap(event=>[event.source,event.target,event.location,...(event.characters||[])].filter(Boolean))),gone=currentDerived().departures;
  return searchNameRows().filter(row=>row.kind!=="quest"&&inVolume.has(row.id)&&!gone.has(row.id)&&row.names.some(name=>{
    const lower=String(name).toLowerCase();
    return wanted.every(word=>lower.includes(word));
  })).slice(0,5);
}
function searchTerms(query){
  const wanted=[...query.words,...query.filters.flatMap(filter=>searchWords(filter.value))];
  if(!wanted.length)return [];
  return lexiconTerms().filter(entry=>{const lower=`${entry.term} ${entry.note}`.toLowerCase();return wanted.some(word=>lower.includes(word));}).slice(0,5);
}
// "mentioned:velma" is a different question from "what happened": it asks for the chapters
// themselves, so it is answered with a list of chapters rather than a list of actions.
function searchChapters(query){
  const wanted=new Map(),order=[];
  (query.rolls||[]).forEach(roll=>{
    const read=readEntityValue(roll.value),key=read.id||`?${roll.value.toLowerCase()}`;
    if(!wanted.has(key)){wanted.set(key,{id:read.id,name:read.id?entity(read.id)?.name||read.id:roll.value,kinds:new Set()});order.push(key);}
    roll.kinds.forEach(kind=>wanted.get(key).kinds.add(kind));
  });
  return order.map(key=>{
    const found=wanted.get(key);
    if(!found.id)return {...found,kinds:[...found.kinds],rows:[]};
    const roll=chapterRoll(found.id),rows=[];
    ["appeared","mentioned"].forEach(kind=>{if(found.kinds.has(kind))roll[kind].forEach(chapter=>rows.push({chapter,kind}));});
    return {...found,kinds:[...found.kinds],rows:rows.sort((a,b)=>a.chapter-b.chapter)};
  });
}
function volumeOfChapter(chapter){return data.volumes.find(volume=>chapter>=Number(volume.from)&&chapter<=Number(volume.to))||null;}
// Going to a chapter plays the volume up to the end of it, so the whole chapter is on the graph
// rather than its first line only. A chapter in another volume takes the reader there first.
function jumpToChapter(chapter){
  const number=validChapter(chapter);if(!number)return;
  const volume=volumeOfChapter(number);
  cancelChapterSequence();expandedChapter=null;
  if(volume&&volume.id!==activeVolume){activeVolume=volume.id;if(volumeSelect)volumeSelect.value=volume.id;selectedId=null;locationPovId=null;}
  const reached=volumeActions().reduce((found,event,index)=>event.chapter<=number?index:found,-1);
  currentActionIndex=reached>=0?snapToBeat(reached+1):0;
  currentChapter=number;cacheActiveVolume();setMobilePanel("events");renderAll();
}
function jumpToAction(index){
  cancelChapterSequence();expandedChapter=null;
  currentActionIndex=snapToBeat(index);
  currentChapter=currentActionEvent()?.chapter||activeVol().from;
  renderAll();
}
const SEARCH_PAGE=8;
function renderSearchResults(){
  const panel=$("#search-results");if(!panel)return;
  const raw=searchQueryText(),query=parseSearchQuery(raw);
  if(!raw.trim()){
    panel.innerHTML=`<p class="search-help-title">Search this volume</p><ul class="search-help">${SEARCH_FIELD_HELP.map(([field,note])=>`<li><code>${field}</code><span>${escapeHtml(note)}</span></li>`).join("")}</ul>`;
    panel.hidden=document.activeElement!==searchInput;searchInput.setAttribute("aria-expanded",String(!panel.hidden));return;
  }
  const {entries,loose}=searchActions(query),identities=searchIdentities(query),terms=searchTerms(query),chapterRolls=searchChapters(query),suggestions=searchSuggestions(),rows=[];
  if(suggestions.length)rows.push('<li class="search-group">Finish the line</li>',...suggestions.map((item,index)=>`<li><button type="button" class="search-row search-suggest" data-suggest="${index}"><span class="search-meta">${item.kind==="field"?"filter":`${escapeHtml(item.key)}:`}${item.note?` · ${escapeHtml(item.note)}`:""}</span><strong>${item.kind==="field"?`${escapeHtml(item.alias)}:`:escapeHtml(item.value)}</strong></button></li>`));
  chapterRolls.forEach(roll=>{
    const both=roll.kinds.length>1,
      label=both?"appears in or is spoken of in":roll.kinds[0]==="appeared"?"appears in":"is only spoken of in";
    if(!roll.id){if(!suggestions.some(item=>item.kind==="value"))rows.push('<li class="search-group">Chapters</li>',`<li><span class="search-row search-miss">Nothing in this story is named “${escapeHtml(roll.name)}”.</span></li>`);return;}
    rows.push(`<li class="search-group">Chapters · ${escapeHtml(roll.name)} ${label}${roll.rows.length?` · ${roll.rows.length}`:""}${both?' <span class="search-legend"><b class="roll-key appeared"></b>in it <b class="roll-key mentioned"></b>spoken of</span>':""}</li>`);
    if(!roll.rows.length){rows.push('<li><span class="search-row search-miss">No chapter yet. The editor\u2019s chapter roll can add one by hand.</span></li>');return;}
    rows.push(`<li class="search-chapter-set">${roll.rows.map(row=>{const away=volumeOfChapter(row.chapter),outside=away&&away.id!==activeVolume;return `<button type="button" class="search-chapter roll-${row.kind}${outside?" search-chapter-away":""}" data-search-chapter="${row.chapter}" title="${row.kind==="appeared"?"In chapter":"Spoken of in chapter"} ${row.chapter}${outside?` · ${escapeHtml(away.name)}`:""}">${row.chapter}</button>`;}).join("")}</li>`);
  });
  if(terms.length)rows.push(`<li class="search-group">Linked words</li>`,...terms.map(entry=>`<li><a class="search-row search-term" href="${escapeHtml(entry.url)}" target="_blank" rel="noopener noreferrer"><span class="search-meta">opens the wiki${entry.chapter?` · first mentioned in chapter ${entry.chapter}`:""}</span><strong>${escapeHtml(entry.term)}</strong>${entry.note?`<span class="search-note">${escapeHtml(entry.note)}</span>`:""}</a></li>`));
  if(identities.length)rows.push(`<li class="search-group">On the graph</li>`,...identities.map(row=>{const shown=revealedVolumeActions().some(event=>eventInvolves(event,row.id));return `<li><button type="button" class="search-row${shown?"":" search-ahead"}" data-search-entity="${escapeHtml(row.id)}"><span class="search-meta">${escapeHtml(kindLabel(entity(row.id)||row))}${shown?"":" · not reached yet"}</span><strong>${escapeHtml(stateName(currentDerived(),row.id)||row.names[0])}</strong></button></li>`;}));
  if(entries.length){
    rows.push(`<li class="search-group">Actions · ${entries.length}${loose?" · nothing also mentions every word":""}</li>`);
    entries.slice(0,searchPage).forEach(entry=>{
      const ahead=currentActionIndex>0&&entry.index>currentActionIndex,combined=entry.beat?.moment&&entry.beat.events.length>1;
      rows.push(`<li><button type="button" class="search-row${ahead?" search-ahead":""}" data-search-action="${entry.beat?.index||entry.index}"><span class="search-meta">${T("Chapter")} ${entry.event.chapter} · ${escapeHtml(String(entry.event.type).replaceAll("_"," "))}${combined?" · in a moment":""}${ahead?" · ahead":""}</span><span class="search-text">${escapeHtml(entry.event.description||entry.event.type)}</span></button></li>`);
    });
    if(entries.length>searchPage)rows.push(`<li><button type="button" class="search-row search-more" id="search-more">Show ${Math.min(entries.length-searchPage,SEARCH_PAGE)} more · ${entries.length-searchPage} left</button></li>`);
  }
  panel.innerHTML=rows.length?`<ul class="search-list">${rows.join("")}</ul>`:`<p class="search-empty">Nothing in ${escapeHtml(activeVol().name)} matches that.</p>`;
  panel.hidden=false;searchInput.setAttribute("aria-expanded","true");
  panel.querySelectorAll("[data-search-action]").forEach(button=>button.onclick=()=>{closeSearch();jumpToAction(Number(button.dataset.searchAction));});
  panel.querySelectorAll("[data-suggest]").forEach(button=>button.onclick=()=>{
    const item=suggestions[Number(button.dataset.suggest)];if(!item)return;
    const text=searchInput.value;
    if(item.kind==="field")searchInput.value=`${text.slice(0,item.at)}${item.alias}:`;
    else{searchChips.push({key:item.key,value:item.value});searchInput.value=text.slice(0,item.at).replace(/\s+$/,"");}
    searchPage=SEARCH_PAGE;renderSearchChips();renderSearchResults();searchInput.focus();
  });
  panel.querySelectorAll("[data-search-chapter]").forEach(button=>button.onclick=()=>{closeSearch();jumpToChapter(button.dataset.searchChapter);});
  panel.querySelectorAll("[data-search-entity]").forEach(button=>button.onclick=()=>{
    closeSearch();cancelChapterSequence();expandedChapter=null;selectedId=button.dataset.searchEntity;locationPovId=null;setMobilePanel("info");
    // Someone already on the graph is simply picked out; someone the reader has not reached yet
    // is worth going to, so the slider moves forward to where they first turn up.
    const shown=revealedVolumeActions().some(event=>eventInvolves(event,selectedId)),
      index=volumeActions().findIndex(event=>eventInvolves(event,selectedId));
    if(!shown&&index>=0)currentActionIndex=snapToBeat(index+1);
    currentChapter=currentActionEvent()?.chapter||activeVol().from;
    renderAll();
  });
  const more=$("#search-more");if(more)more.onclick=()=>{searchPage+=SEARCH_PAGE;renderSearchResults();};
}
function closeSearch(){const panel=$("#search-results");if(!panel)return;panel.hidden=true;searchInput.setAttribute("aria-expanded","false");searchInput.blur();}
function moveSearchCursor(step){
  const rows=[...document.querySelectorAll("#search-results .search-row")];
  if(!rows.length)return;
  const at=rows.indexOf(document.activeElement);
  (rows[Math.max(0,Math.min(rows.length-1,at<0?(step>0?0:rows.length-1):at+step))]).focus();
}
function resolvePublicEntity(text){const q=text.trim().toLowerCase();if(!q)return null;const d=currentDerived(),knownEvents=appliedEvents(),knownIds=new Set(knownEvents.flatMap(event=>[event.source,event.target,event.location,...(event.characters||[])].filter(Boolean))),direct=data.entities.find(item=>knownIds.has(item.id)&&(stateName(d,item.id).toLowerCase()===q||item.name.toLowerCase()===q||item.id===q));if(direct)return direct;const known=knownEvents.find(event=>["alias","display_name"].includes(event.type)&&String(event.value||"").toLowerCase()===q);return known?entity(known.source):null;}
function relationHistoryFor(a,b,chapter) { return data.events.filter(e => e.type === "relationship" && e.chapter <= chapter && pairKey(e.source,e.target) === pairKey(a,b)).sort((x,y)=>x.chapter-y.chapter); }
function meetingFor(a,b,chapter) { return data.events.find(e => e.type === "meeting" && e.chapter <= chapter && pairKey(e.source,e.target) === pairKey(a,b)); }
function currentRelation(a,b,chapter) { const history = relationHistoryFor(a,b,chapter); return history.length ? String(history.at(-1).value || "neutral").toLowerCase() : "neutral"; }
function locationLineage(id,derived){const chain=[],seen=new Set([id]);let cursor=id;while(true){const parent=locationParentOf(cursor,derived);if(!parent||seen.has(parent))break;chain.unshift(parent);seen.add(parent);cursor=parent;}return [...chain,id];}
// An organization can stand in more than one place at once: a head office, a branch, an outpost.
// Naming the organization as where something happened means one of those places — the branch the
// action names, or, when it names none, the original one: the first the organization opened.
function organizationBranches(id,links){return (links||[]).filter(link=>link.organization===id&&!link.pending).sort((a,b)=>(Number(a.from)||0)-(Number(b.from)||0));}
function branchOf(event,links){
  const branches=organizationBranches(event?.location,links);
  if(!branches.length)return null;
  return (branches.find(link=>link.location===event?.branch)||branches[0]).location;
}
function eventBranchId(event,derived){return entity(event?.location)?.kind==="organization"?branchOf(event,derived?.organizationLocations||[]):null;}
function locationDescendants(id,derived){const result=[],queue=[id],seen=new Set([id]);while(queue.length){const parent=queue.shift();derived.locationParents.filter(link=>link.parent===parent).forEach(link=>{if(seen.has(link.child))return;seen.add(link.child);result.push(link.child);queue.push(link.child);});}return result;}

// ---- Location hierarchy model -------------------------------------------------
// The graph never draws anything above a Realm: a Realm is always a root, and
// everything nested inside a location stays hidden until that location is opened
// (or an action highlights it, which pops it out as a temporary pod).
const LOCATION_TIER_RADIUS={Universe:33,Realm:31,World:28,Continent:27,Country:26,State:25,City:24,District:23,Site:22,Building:21,Room:20,Other:22};
// A widest level is never drawn inside another place. Which levels those are is the author's choice.
function isWidestPlace(type){return activeSetup.placeTiers.some(tier=>tier.top&&tier.name===type);}
function isLocationRoot(id,derived){const item=entity(id);if(!item)return true;if(isWidestPlace(String(item.locationType||"")))return true;return !derived.locationParents.some(link=>link.child===id);}
// A place still connecting to its parent is not inside it yet, so it keeps its own place on the
// graph — joined by a line that is visibly still being made — until the connection settles.
function locationParentOf(id,derived){if(isLocationRoot(id,derived))return null;const link=derived.locationParents.find(item=>item.child===id);return link&&!link.pending?link.parent:null;}
function hexPoints(r){return Array.from({length:6},(_,i)=>{const angle=Math.PI/3*i-Math.PI/6;return `${r*Math.cos(angle)},${r*Math.sin(angle)}`;}).join(" ");}
function roundedSquarePath(r,corner){const c=Math.min(corner,r);return `M ${-r+c} ${-r} H ${r-c} Q ${r} ${-r} ${r} ${-r+c} V ${r-c} Q ${r} ${r} ${r-c} ${r} H ${-r+c} Q ${-r} ${r} ${-r} ${r-c} V ${-r+c} Q ${-r} ${-r} ${-r+c} ${-r} Z`;}
// Builds the drawable location tree for the ids the current action has revealed.
// `parentOf` skips ancestors that are not revealed yet, so a deep location still
// attaches to the closest place the reader can actually see.
// A group that has places inside it is a place in its own right — the Inn is its own grounds —
// so it joins the place map as a container and opens exactly as any other place does. It is never
// inside anything itself: where it stands in the world is said by its branches, not by nesting.
// The other side of the same fact: a place whose parent is a group. It is a place like any other
// — it nests, it opens, it can be travelled to — but it belongs to the group rather than sitting
// on the map, and the graph says so rather than leaving the reader to work it out from the line.
function heldByGroup(id,derived){const link=(derived?.locationParents||[]).find(item=>item.child===id&&!item.pending);return entity(link?.parent)?.kind==="organization"?link.parent:null;}
function holdsPlaces(id,derived){return entity(id)?.kind==="organization"&&(derived?.locationParents||[]).some(link=>link.parent===id&&!link.pending);}
// People nest the way places do: a figure that stands for several, and whoever the story has
// picked out of it standing inside. It is never inside anybody itself unless the story says so.
// Taking a figure off the graph asks a question about everyone standing inside it, and only the
// writer knows the answer: the class is dismissed and every face in it is finished with, or the
// class is dismissed and the one girl who matters walks out of it. The action carries the answer.
function goneIds(derived){
  const gone=new Set(derived?.departures?.keys?.()||[]);
  [...(derived?.departures||new Map())].forEach(([id,event])=>{
    if(event?.withInside===false)return;
    const queue=[id],seen=new Set([id]);
    while(queue.length){
      const parent=queue.shift();
      (derived.crowds||[]).forEach(link=>{if(link.parent!==parent||seen.has(link.child))return;seen.add(link.child);gone.add(link.child);queue.push(link.child);});
    }
  });
  return gone;
}
function crowdParentOf(id,derived){const link=(derived?.crowds||[]).find(item=>item.child===id);return link&&!link.pending?link.parent:null;}
function holdsPeople(id,derived){return (derived?.crowds||[]).some(link=>link.parent===id&&!link.pending);}
function buildCrowdView(derived,visibleIds,alsoExpanded=null){
  const people=[...visibleIds].filter(id=>entity(id)?.kind==="character"),
    expanded=alsoExpanded&&alsoExpanded.size?new Set([...expandedCrowds,...alsoExpanded]):expandedCrowds;
  return buildDrillView(people,id=>crowdParentOf(id,derived),expanded);
}
function buildLocationView(derived,visibleIds){
  return buildDrillView([...visibleIds].filter(id=>entity(id)?.kind==="location"||holdsPlaces(id,derived)),id=>locationParentOf(id,derived),expandedLocations);
}
// Systems drill down exactly the way places do — collapsed to the outermost one, opened into a
// dot ringed by its subsystems — so both share one tree builder.
// `alsoExpanded` opens a branch for one beat without the reader having clicked: a subsystem that
// is doing something right now has to be visible for that action, then folds back on its own.
function buildSystemView(derived,systemIds,alsoExpanded=null){
  // A subsystem still being taken in stands on its own until the connection settles, the same
  // way a place does.
  const parentOf=new Map(derived.systemParents.filter(link=>!link.pending).map(link=>[link.child,link.parent])),
    expanded=alsoExpanded&&alsoExpanded.size?new Set([...expandedSystems,...alsoExpanded]):expandedSystems;
  return buildDrillView([...systemIds],id=>parentOf.get(id)||null,expanded);
}
// `parentOfRaw` gives the structural parent, which may not be on screen; the walk skips those so
// a deep node still attaches to the closest ancestor the reader can actually see.
function buildDrillView(nodeIds,parentOfRaw,expandedSet){
  const present=new Set(nodeIds),parentOf=new Map(),children=new Map(nodeIds.map(id=>[id,[]]));
  nodeIds.forEach(id=>{const seen=new Set([id]);let cursor=id,found=null;while(true){const parent=parentOfRaw(cursor);if(!parent||seen.has(parent))break;seen.add(parent);if(present.has(parent)){found=parent;break;}cursor=parent;}parentOf.set(id,found);});
  nodeIds.forEach(id=>{const parent=parentOf.get(id);if(parent)children.get(parent).push(id);});
  const rendered=new Set(),expanded=new Set(),depth=new Map();
  const walk=(id,level)=>{if(rendered.has(id))return;rendered.add(id);depth.set(id,level);const kids=children.get(id)||[];if(kids.length&&expandedSet.has(id)){expanded.add(id);kids.forEach(kid=>walk(kid,level+1));}};
  nodeIds.filter(id=>!parentOf.get(id)).forEach(id=>walk(id,0));
  const anchorOf=new Map();
  nodeIds.forEach(id=>{let cursor=id;const guard=new Set();while(cursor&&!rendered.has(cursor)&&!guard.has(cursor)){guard.add(cursor);cursor=parentOf.get(cursor);}anchorOf.set(id,cursor||null);});
  return {locationIds:nodeIds,present,rendered,expanded,children,parentOf,anchorOf,depth};
}

function renderedSubtree(id,view){const result=[],stack=[...(view.children.get(id)||[])];while(stack.length){const current=stack.pop();if(!view.rendered.has(current))continue;result.push(current);(view.children.get(current)||[]).forEach(kid=>stack.push(kid));}return result;}
function locationGlyphRadius(id,view){const base=LOCATION_TIER_RADIUS[entity(id)?.locationType]||LOCATION_TIER_RADIUS.Other;return Math.max(17,base-(view.depth.get(id)||0)*2);}
// One definition of how much room a node takes, so the layout can reserve space for a node
// before it is drawn. Mirrors the shapes built in renderGraph.
function nodeRadiusFor(item,state,view,chapter,systemView){
  if(item.kind==="organization")return view?.expanded.has(item.id)?20:42;
  if(item.kind==="system")return systemView?.expanded.has(item.id)?20:systemGlyphRadius(state);
  if(item.kind==="location")return view.expanded.has(item.id)?20:locationGlyphRadius(item.id,view)+8;
  const appeared=state?.appeared!==null&&state?.appeared<=chapter;
  return appeared?radius(state)+17:29;
}

function derive(chapter,eventSubset=null) {
  const states = new Map();
  const actionLimited=Array.isArray(eventSubset);
  data.entities.forEach(item => states.set(item.id,{...item,atLeast:false,displayName:item.name,nameHistory:[],mentioned:actionLimited?null:firstMention(item),appeared:actionLimited?null:firstAppearance(item),aliases:[],level:0,track:DEFAULT_TRACK_ID,realm:"Unrevealed",canonicalRealm:"Unrevealed",status:"unknown",memberships:[]}));
  const memberships = new Map();
  const awareness = new Map();
  const meetings = new Map();
  const relations = new Map();
  const locations = new Map();
  const locationVisits = [];
  const conversations = [];
  const organizationLocations = new Map();
  const residences = new Map();
  const locationParents = new Map();
  const identityParents = new Map();
  const departures = new Map();
  const crowds = new Map();
  const systemHosts = new Map();
  const systemParents = new Map();
  const systemLocations = new Map();
  const systemMerges = new Map();
  const systemEnds = new Map();
  const questRuns = new Map();
  const questChains = new Map();
  // A quest is a record with a life of its own: issued in one chapter, inched forward over
  // several more, and settled in another. Every one of those is an action, so the tab shows
  // exactly what the reader has read and nothing further.
  const questRun = id => {
    if(!questRuns.has(id))questRuns.set(id,{quest:id,status:"active",progress:0,explicitProgress:false,from:null,to:null,holders:[],updates:[],contributions:[],reward:"",rewards:[],performance:""});
    return questRuns.get(id);
  };
  (eventSubset||orderedEvents().filter(e=>e.chapter<=chapter)).forEach(event => {
    const source = states.get(event.source);
    if(event.type==="mention"&&source)source.mentioned=source.mentioned===null?event.chapter:Math.min(source.mentioned,event.chapter);
    if(["appearance","corpse_appearance"].includes(event.type)&&source)source.appeared=source.appeared===null?event.chapter:Math.min(source.appeared,event.chapter);
    if(event.identityIntro===true&&source)source.appeared=source.appeared===null?event.chapter:Math.min(source.appeared,event.chapter);
    if(event.type==="appearance"&&source&&source.status==="unknown")source.status="alive";
    if(event.type==="corpse_appearance"&&source)source.status="dead";
    if (event.type === "alias" && source) source.aliases.push({chapter:event.chapter,value:event.value});
    if (event.type === "display_name" && source && event.value) { source.displayName=event.value;source.nameHistory.push({chapter:event.chapter,value:event.value}); }
    if (event.type === "cultivation" && source) { source.track=trackIdOf(event); source.level = Number(event.level)||1; source.canonicalRealm=cultivationCanonical(event);source.realm=cultivationDisplay(event);source.atLeast=event.atLeast===true; }
    if (event.type === "status" && source) source.status = event.value || "unknown";
    if (event.type === "gender" && source && event.value) source.gender = event.value;
    if (event.type === "age" && source && event.value) source.age = event.value;
    // A connection does not always happen in one chapter: it can start forming and take many
    // chapters to finish. "begin" puts it on the graph as still forming; the next event of the
    // same kind settles it, and the chapter it started in is kept either way.
    const forming=(previous,record)=>{
      const since=event.action==="forming"?event.chapter:previous?.since;
      return {...record,from:event.chapter,...(since?{since}:{}),...(event.action==="forming"?{pending:true}:{})};
    };
    if (event.type === "membership" && source && states.has(event.target)) {
      const key = event.source+"|"+event.target;
      if (event.action === "leave") memberships.delete(key); else memberships.set(key,forming(memberships.get(key),{character:event.source,organization:event.target,role:event.value||"Member",revealed:event.action==="reveal"}));
    }
    if(event.type==="organization_location"&&source?.kind==="organization"&&states.get(event.location)?.kind==="location"){
      const key=event.source+"|"+event.location;
      if(event.action==="close")organizationLocations.delete(key);else organizationLocations.set(key,forming(organizationLocations.get(key),{organization:event.source,location:event.location,role:event.value||"Branch"}));
    }
    if(event.type==="residency"&&source?.kind==="character"&&["location","organization"].includes(states.get(event.location)?.kind)){
      const key=event.source+"|"+event.location;
      if(event.action==="end")residences.delete(key);else residences.set(key,forming(residences.get(key),{character:event.source,location:event.location,role:event.value||"Resident"}));
    }
    if(event.type==="location_parent"&&source?.kind==="location"&&["location","organization"].includes(states.get(event.location)?.kind)){
      if(event.action==="remove"){if(locationParents.get(event.source)?.parent===event.location)locationParents.delete(event.source);}else locationParents.set(event.source,forming(locationParents.get(event.source),{child:event.source,parent:event.location}));
    }
    if(event.type==="system_host"&&source?.kind==="system"&&states.get(event.target)?.kind==="character"){
      const key=event.source+"|"+event.target;
      if(event.action==="remove")systemHosts.delete(key);else systemHosts.set(key,forming(systemHosts.get(key),{system:event.source,host:event.target,role:event.value||"Host"}));
    }
    if(event.type==="system_parent"&&source?.kind==="system"&&states.get(event.target)?.kind==="system"){
      if(event.action==="remove"){if(systemParents.get(event.source)?.parent===event.target)systemParents.delete(event.source);}
      else systemParents.set(event.source,forming(systemParents.get(event.source),{child:event.source,parent:event.target}));
    }
    if(event.type==="system_rank"&&source?.kind==="system"){
      source.previousAuthority=source.authority;source.previousGrade=source.grade;
      if(event.authority===null)source.authority=undefined;else if(event.authority!==undefined&&String(event.authority).trim()!=="")source.authority=Number(event.authority);
      if(event.grade===null)source.grade=undefined;else if(event.grade)source.grade=String(event.grade).trim();
      source.rankFrom=event.chapter;
    }
    if(event.type==="system_merge"&&source?.kind==="system"&&states.get(event.target)?.kind==="system"){
      if(event.action==="remove")systemMerges.delete(event.source);
      else systemMerges.set(event.source,{absorbed:event.source,into:event.target,from:event.chapter});
    }
    if(String(event.type).startsWith("quest_")&&source?.kind==="quest"){
      if(event.type==="quest_part"){
        if(event.action==="remove"){if(questChains.get(event.source)?.parent===event.target)questChains.delete(event.source);}
        else if(states.get(event.target)?.kind==="quest"&&event.target!==event.source)questChains.set(event.source,{child:event.source,parent:event.target,from:event.chapter});
      }else{
        const run=questRun(event.source);
        if(run.from===null)run.from=event.chapter;
        if(event.type==="quest_issue"){
          if(event.action==="withdraw"){questRuns.delete(event.source);}
          else{run.status="active";run.to=null;
            // More than one holder makes it a joint quest: the work is shared and so, later, is
            // the reward, in whatever proportion the story says each of them contributed.
            [event.target,...(event.characters||[])].filter(Boolean).forEach(id=>{if(states.get(id)?.kind==="character"&&!run.holders.includes(id))run.holders.push(id);});
            run.updates.push({chapter:event.chapter,order:event.order||0,kind:"issued",text:event.description||"",progress:run.progress});}
        }
        if(event.type==="quest_update")run.updates.push({chapter:event.chapter,order:event.order||0,kind:"note",noteKind:event.value||"Update",text:event.description||"",progress:run.progress});
        if(event.type==="quest_contribution"&&states.get(event.target)?.kind==="character"){
          const existing=run.contributions.find(item=>item.character===event.target);
          const record={character:event.target,share:event.value||"",rewards:event.rewards||[],performance:event.performance||"",chapter:event.chapter};
          if(existing)Object.assign(existing,record);else run.contributions.push(record);
          if(!run.holders.includes(event.target))run.holders.push(event.target);
        }
        if(event.type==="quest_progress"){
          const percent=Math.max(0,Math.min(100,Number(event.progress)));
          if(Number.isFinite(percent)){run.progress=percent;run.explicitProgress=true;}
          run.updates.push({chapter:event.chapter,order:event.order||0,kind:"progress",text:event.description||"",progress:run.progress});
        }
        if(event.type==="quest_end"){
          const outcome=event.action||"complete";
          if(outcome==="reopen"){run.status="active";run.to=null;}
          else{run.status=outcome==="fail"?"failed":outcome==="abandon"?"abandoned":"complete";run.to=event.chapter;if(run.status==="complete"){run.progress=100;run.explicitProgress=true;}}
          // What the quest actually paid, and how well it was done, are told at the end — that is
          // the point at which most quests name a reward at all.
          if(event.rewards?.length)run.rewards=event.rewards;
          if(event.performance)run.performance=event.performance;
          if(event.value)run.reward=event.value;
          run.updates.push({chapter:event.chapter,order:event.order||0,kind:run.status,text:event.description||"",progress:run.progress});
        }
      }
    }
    // Gone from here on. Kept as an event like everything else, so sliding back before it puts
    // them back, and undoing it later brings them back for good.
    if(event.type==="departure"&&source){if(event.action==="remove")departures.delete(event.source);else departures.set(event.source,event);}
    // "Two girls and four guys" is one figure until the story picks somebody out of it. The one
    // picked out is their own identity from that moment, standing inside the figure they came from
    // and keeping every setting of their own.
    if(event.type==="part_of"&&source?.kind==="character"&&states.get(event.target)?.kind==="character"){
      if(event.action==="remove"){if(crowds.get(event.source)?.parent===event.target)crowds.delete(event.source);}
      else crowds.set(event.source,forming(crowds.get(event.source),{child:event.source,parent:event.target}));
    }
    if(event.type==="system_end"&&source?.kind==="system"){
      if(event.action==="remove")systemEnds.delete(event.source);
      else systemEnds.set(event.source,{system:event.source,from:event.chapter,reason:event.value||"Destroyed"});
    }
    if(event.type==="system_location"&&source?.kind==="system"&&["location","organization"].includes(states.get(event.location)?.kind)){
      const key=event.source+"|"+event.location;
      if(event.action==="close")systemLocations.delete(key);else systemLocations.set(key,forming(systemLocations.get(key),{system:event.source,location:event.location,role:event.value||"Branch"}));
    }
    // An identity link is not only one character standing in for another. A character can be
    // merged into a system and later separate from it again, which is the same fact changing its
    // wording chapter by chapter rather than a different kind of fact.
    if(event.type==="identity_parent"&&IDENTITY_KINDS.has(source?.kind)&&IDENTITY_KINDS.has(states.get(event.target)?.kind)){
      if(event.action==="remove"){if(identityParents.get(event.source)?.parent===event.target)identityParents.delete(event.source);}else identityParents.set(event.source,forming(identityParents.get(event.source),{child:event.source,parent:event.target,relation:event.value||"Clone"}));
    }
    if (event.type === "awareness" && source && states.has(event.target)) {
      const key = pairKey(event.source,event.target);
      if (!awareness.has(key)) awareness.set(key,{a:key.split("|")[0],b:key.split("|")[1],aToB:false,bToA:false,from:event.chapter});
      const pair = awareness.get(key); pair.from = event.chapter; if (event.source === pair.a) pair.aToB = true; else pair.bToA = true;
    }
    if (event.type === "meeting" && source && states.has(event.target)) meetings.set(pairKey(event.source,event.target),event);
    if (event.type === "conversation" && source) {
      const talkers=[...new Set([event.source,...(event.characters||[])])].filter(id=>CAN_SPEAK.has(states.get(id)?.kind)),
        // Meeting is a thing that happens between people; a system speaking to its host is not
        // two characters having met.
        met=talkers.filter(id=>states.get(id)?.kind==="character");
      met.forEach((a,index)=>met.slice(index+1).forEach(b=>{if(!meetings.has(pairKey(a,b)))meetings.set(pairKey(a,b),event);}));
      // Talking changes where people stand with each other. Left alone a conversation says
      // nothing about that — two who have only met are neutral — but it can settle it outright.
      if(event.relation)met.forEach((a,index)=>met.slice(index+1).forEach(b=>{
        const key=pairKey(a,b);if(!relations.has(key))relations.set(key,[]);
        relations.get(key).push({...event,type:"relationship",source:a,target:b,value:event.relation});
      }));
      if(talkers.length>1)conversations.push({id:event.id,chapter:event.chapter,order:event.order||0,location:event.location||null,talkers,description:event.description||""});
    }
    if (event.type === "relationship" && source && states.has(event.target)) {
      const key = pairKey(event.source,event.target); if (!relations.has(key)) relations.set(key,[]); relations.get(key).push(event);
    }
    // Whoever is in an action inside an organization is standing at the branch it resolves to, so
    // the place itself records the visit rather than the organization holding it in the abstract.
    if(states.get(event.location)?.kind==="organization"&&!['mention','membership','organization_location'].includes(event.type)){
      const branch=branchOf(event,[...organizationLocations.values()]);
      if(branch)locationCharacterIds(event).forEach(character=>locationVisits.push({character,location:branch,chapter:event.chapter,order:event.order||0,eventId:event.id,type:event.type,organization:event.location}));
      // Travelling to a group is travelling to one of its places. Where the character now stands
      // is that branch, and the group they went to is kept alongside it so the graph can say both.
      if(event.type==="movement")locationCharacterIds(event).forEach(character=>locations.set(character,{character,location:branch||event.location,organization:event.location,chapter:event.chapter,order:event.order||0,eventId:event.id,type:event.type,...(event.action==="forming"?{pending:true,since:event.chapter}:{})}));
    }
    if(event.location&&states.get(event.location)?.kind==="location"&&!['mention','residency','location_parent','organization_location'].includes(event.type)){
      locationCharacterIds(event).forEach(character=>{const visit={character,location:event.location,chapter:event.chapter,order:event.order||0,eventId:event.id,type:event.type};locationVisits.push(visit);});
      if(event.type==="movement")locationCharacterIds(event).forEach(character=>locations.set(character,{character,location:event.location,chapter:event.chapter,order:event.order||0,eventId:event.id,type:event.type,...(event.action==="forming"?{pending:true,since:event.chapter}:{})}));
    }
  });
  memberships.forEach(item => states.get(item.character)?.memberships.push(item));
  // A chain quest that carries no figure of its own reads as how far through its parts it is,
  // and a chain whose first part is issued gets a header even if the chain itself never was.
  const questChildren=new Map();
  questChains.forEach(link=>{if(!questChildren.has(link.parent))questChildren.set(link.parent,[]);questChildren.get(link.parent).push(link.child);});
  questChains.forEach(link=>{if(questRuns.has(link.child)&&!questRuns.has(link.parent))questRun(link.parent).from=questRuns.get(link.child).from;});
  const computedProgress=new Set(),rollUpQuest=id=>{
    const run=questRuns.get(id);if(!run)return 0;
    if(computedProgress.has(id))return run.progress;computedProgress.add(id);
    const kids=(questChildren.get(id)||[]).filter(child=>questRuns.has(child)),
      total=kids.reduce((sum,child)=>sum+rollUpQuest(child),0);
    if(!run.explicitProgress&&kids.length)run.progress=Math.round(total/kids.length);
    return run.progress;
  };
  [...questRuns.keys()].forEach(id=>rollUpQuest(id));
  return { states, departures, crowds:[...crowds.values()], quests:[...questRuns.values()], questChains:[...questChains.values()], memberships:[...memberships.values()], organizationLocations:[...organizationLocations.values()], residences:[...residences.values()], locationParents:[...locationParents.values()], identityParents:[...identityParents.values()], systemHosts:[...systemHosts.values()], systemParents:[...systemParents.values()], systemLocations:[...systemLocations.values()], systemMerges:[...systemMerges.values()], systemEnds:[...systemEnds.values()], awareness, meetings, relations, locations, locationVisits, conversations };
}
function currentDerived(){return derive(currentChapter,appliedEvents());}

// The ladders live in the data, so every control that offers a rank is filled from them.
function fillTrackSelect(select,selected){
  if(!select)return;
  const tracks=progressionTracks(),value=tracks.some(track=>track.id===selected)?selected:tracks[0].id;
  select.innerHTML=tracks.map(track=>`<option value="${escapeHtml(track.id)}">${escapeHtml(track.name||track.id)}</option>`).join("");
  select.value=value;
}
function fillLevelSelect(select,trackId,selected){
  if(!select)return;
  const ladder=trackLevels(trackId);
  select.innerHTML=`<option value="">Choose a rank…</option>`+ladder.map((name,index)=>`<option value="${index+1}">${index+1}. ${escapeHtml(name)}</option>`).join("");
  select.value=selected&&Number(selected)<=ladder.length?String(selected):"";
}
function refreshProgressionControls(){
  const eventForm=$("#event-form"),entityForm=$("#entity-form");
  if(eventForm){const keepLevel=eventForm.elements.level.value;fillTrackSelect(eventForm.elements.track,eventForm.elements.track.value);fillLevelSelect(eventForm.elements.level,eventForm.elements.track.value,keepLevel);}
  if(entityForm){const keepLevel=entityForm.elements.initialLevel.value;fillTrackSelect(entityForm.elements.initialTrack,entityForm.elements.initialTrack.value);fillLevelSelect(entityForm.elements.initialLevel,entityForm.elements.initialTrack.value,keepLevel);}
}
// ---- Story setup: putting the author's vocabulary onto the interface ----
const TEMPLATE_STORE_KEY="living-story-templates-v1";
const BASE_EVENT_COLORS={...EVENT_TYPE_COLORS};
// The interface's own wording, noted before any story is drawn into it, so it can be reworded
// again and again without ever touching a name or a sentence the author wrote.
const chromeText=(()=>{
  const found=[],walker=document.createTreeWalker(app,NodeFilter.SHOW_TEXT);
  for(let node=walker.nextNode();node;node=walker.nextNode()){
    if(!node.nodeValue.trim()||node.parentElement.closest("code,textarea,#setup-card"))continue;
    found.push({node,original:node.nodeValue});
  }
  app.querySelectorAll("[placeholder],[title],[aria-label]").forEach(element=>{
    if(element.closest("#setup-card"))return;
    ["placeholder","title","aria-label"].forEach(name=>{if(element.hasAttribute(name))found.push({element,name,original:element.getAttribute(name)});});
  });
  return found;
})();
const BASE_ACTIONS=[...document.querySelectorAll('#event-form select[name="type"] option')].map(option=>({type:option.value,label:option.textContent}));
const BASE_KIND_NAMES=Object.fromEntries([...document.querySelectorAll('#entity-form select[name="kind"] option')].map(option=>[option.value,option.textContent]));
const LEGEND_MARKUP=new Map([...document.querySelectorAll(".desktop-legend,.mobile-legend")].map(element=>[element,element.innerHTML]));
let appliedSetupSignature="",setupEditorSignature="",translatedNodes=new WeakSet();

function progressionWord(){return activeSetup.words.progression.one.toLowerCase();}
function matchRow(rows,value){const wanted=String(value||"").trim().toLowerCase();return rows.find(row=>row.id===wanted)||rows.find(row=>row.label.toLowerCase()===wanted);}
function rowLabel(rows,value){return matchRow(rows,value)?.label||value;}
function genderClass(value){return (matchRow(activeSetup.genders,value)||matchRow(activeSetup.genders,"male")||activeSetup.genders[0]).id;}
function withGenderName(state){return state?.gender?{...state,gender:String(rowLabel(activeSetup.genders,state.gender)).toLowerCase()}:state;}
function statusClass(value){return matchRow(activeSetup.statuses,value)?.id||"unknown";}
function statusText(value){return value==="unknown"?value:String(rowLabel(activeSetup.statuses,value)).toLowerCase();}
// Events remember ids, so renaming a status or a relationship later renames it everywhere.
function storedValue(type,value){const rows=type==="status"?activeSetup.statuses:type==="gender"?activeSetup.genders:type==="relationship"?activeSetup.relationships:null;return rows?matchRow(rows,value)?.id||value:value;}
function wordedValue(type,value){const worded=type==="status"||type==="relationship"?matchRow(type==="status"?activeSetup.statuses:activeSetup.relationships,value):null;return worded?worded.label.toLowerCase().replace(/ status$/,""):value;}
function categoryOf(item){return item?.category?activeSetup.categories.find(row=>row.id===item.category&&row.base===item.kind):null;}
function kindLabel(item){return categoryOf(item)?.label||activeSetup.words[item?.kind]?.one||item?.kind||"";}
function customAction(id){return id?activeSetup.customActions.find(row=>row.id===id):undefined;}
function actionKey(event){return event.custom?`custom-${event.custom}`:event.type;}
function actionName(event){
  if(event.custom)return customAction(event.custom)?.label||T(String(event.type).replaceAll("_"," "));
  return activeSetup.actionLabels[event.type]||T(String(event.type).replaceAll("_"," "));
}
function inventedSentence(action,record){
  const source=entity(record.source)?.name||"",target=entity(record.target)?.name||"",location=entity(record.location)?.name||"",value=record.value||"";
  return action.sentence?fillSentence(action.sentence,{source,target,location,value}):`${source}: ${action.label}${target?` — ${target}`:""}${value?` (${value})`:""}.`;
}
function selectValue(select,value){
  if(value&&![...select.options].some(option=>option.value===value))select.add(new Option(value.startsWith("custom:")?value.slice(7):value,value));
  select.value=value;
}
function selectKind(select,item){selectValue(select,categoryOf(item)?`${item.kind}:${item.category}`:item.kind);}
function translateParts(root,selector){
  document.querySelectorAll(selector.split(",").map(part=>`${root} ${part}`).join(",")).forEach(element=>element.childNodes.forEach(node=>{
    if(node.nodeType===3&&node.nodeValue.trim()){const next=T(node.nodeValue);if(next!==node.nodeValue&&!translatedNodes.has(node)){node.nodeValue=next;translatedNodes.add(node);}}
  }));
}
// Headings and captions that are redrawn with the story. Only wording the app wrote is listed here.
function watchChrome(){
  let queued=false;
  new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;translateChrome();});}).observe(app,{childList:true,subtree:true});
}
function translateChrome(){
  translateParts(".topbar","#slider-mode-label");
  translateParts("#graph-view",".quests-empty,#events-count,.event-chapter-heading>small,.event-panel-meta>span,.event-moment-row summary,.event-chapter-heading>span,.events-head>strong,#event-position,.summary>.empty,.summary-group>span,.summary-stats article>span,.quests-list .empty");
  translateParts("#admin-view",".summary-title .chip,.storage-warning span,.roll-hint,.inline-link-helper,.order-position,#entity-count,#data-count,.roll-group-head h3");
  translateParts("#profile-body",".profile-snapshot-note,.event-slider-head span,.event-marker-legend span,.wiki-section-heading span,.wiki-section-heading h2,.volume-snapshot-banner strong,.volume-snapshot-banner span,.profile-toc a,.progression-event p,[data-chapter-ref-toggle],.timeline-meta span,.hero-kicker,.profile-section h2,.profile-section h3,.section-kicker,.overview-stat-grid article>span,.profile-mobile-nav a,.fact dt,.profile-empty");
}
function fillOptions(select,options){
  const keep=select.value;
  select.replaceChildren(...options.map(([value,label])=>new Option(label,value)));
  if(options.some(([value])=>value===keep))select.value=keep;
}
function renderLegends(){
  LEGEND_MARKUP.forEach((markup,legend)=>{
    const holder=document.createElement("div");holder.innerHTML=markup;
    const hidden=activeSetup.hiddenKinds,drop=[".dot",".line-key.friendly",".line-key.hostile",".line-key.neutral",".ring:not(.mentioned)"];
    if(hidden.includes("organization"))drop.push(".hex",".line-key.member",".line-key.organization-location",".pin.held");
    if(hidden.includes("location"))drop.push(".pin",".line-key.location",".line-key.residence",".line-key.hierarchy",".line-key.organization-location");
    if(hidden.includes("system"))drop.push(".gem");
    holder.querySelectorAll(drop.join(",")).forEach(mark=>mark.closest("span")?.remove());
    const entry=(mark,label)=>`<span><i class="${mark}"></i>${escapeHtml(label)}</span>`;
    const people=hidden.includes("character")?[]:activeSetup.genders.filter(row=>row.id!=="unknown"||!activeSetup.genders.some(other=>other!==row&&other.color===row.color)).map(row=>entry(`dot gender-${row.id}`,row.label));
    const kinds=activeSetup.categories.map(row=>entry(`dot category-${row.id}`,row.label));
    const links=activeSetup.relationships.map(row=>entry(`line-key ${row.id}`,row.id==="neutral"?`${row.label} / awareness arrow`:row.label));
    const rings=activeSetup.statuses.map(row=>entry(`ring status-${row.id}`,row.label));
    holder.querySelectorAll("span").forEach(span=>span.childNodes.forEach(node=>{if(node.nodeType===3)node.nodeValue=T(node.nodeValue);}));
    legend.innerHTML=[...people,...kinds,holder.innerHTML,...links,...rings].join("");
  });
}
function applySetup(){
  const setup=normalizeSetup(data.setup||{template:DEMO_TEMPLATE_ID}),signature=JSON.stringify(setup);
  activeSetup=setup;
  if(signature!==appliedSetupSignature){
    appliedSetupSignature=signature;translatedNodes=new WeakSet();T=makeTranslator(setup);
    Object.keys(COLORS).forEach(key=>delete COLORS[key]);setup.relationships.forEach(row=>{COLORS[row.id]=row.color;});
    Object.keys(EVENT_TYPE_COLORS).forEach(key=>delete EVENT_TYPE_COLORS[key]);Object.assign(EVENT_TYPE_COLORS,BASE_EVENT_COLORS,setup.actionColors,Object.fromEntries(setup.customActions.map(row=>[`custom-${row.id}`,row.color])));
    setup.placeTiers.forEach(tier=>{LOCATION_TIER_RADIUS[tier.name]=tier.size;});
    SPECIAL_GRADES.splice(0,SPECIAL_GRADES.length,...setup.lists.grades.map(grade=>grade.toLowerCase()));
    let style=document.querySelector("#story-setup-style");
    if(!style){style=document.createElement("style");style.id="story-setup-style";document.head.appendChild(style);}
    style.textContent=setupStyles(setup);
    chromeText.forEach(item=>{if(item.node)item.node.nodeValue=T(item.original);else item.element.setAttribute(item.name,T(item.original));});
    const kinds=Object.keys(BASE_KIND_NAMES).filter(kind=>!setup.hiddenKinds.includes(kind));
    fillOptions($('#entity-form select[name="kind"]'),[...kinds.map(kind=>[kind,setup.words[kind].one]),...setup.categories.filter(row=>kinds.includes(row.base)).map(row=>[`${row.base}:${row.id}`,row.label])]);
    fillOptions($('#entity-form select[name="gender"]'),setup.genders.map(row=>[row.id,row.label]));
    const places=$('#entity-form select[name="locationType"]');
    fillOptions(places,setup.placeTiers.map(tier=>[tier.name,tier.label]));places.value=setup.defaultPlaceTier;
    [...places.options].forEach(option=>{option.defaultSelected=option.value===setup.defaultPlaceTier;});
    fillOptions($('#event-form select[name="type"]'),[
      ...BASE_ACTIONS.filter(action=>!setup.hiddenActions.includes(action.type)).map(action=>[action.type,setup.actionLabels[action.type]||T(action.label)]),
      ...setup.customActions.map(row=>[`custom:${row.id}`,row.label])]);
    const lists={"system-grade-options":[...setup.lists.grades,"Unknown"],"quest-badge-options":setup.lists.questBadges,"location-role-options":setup.lists.locationRoles,"identity-relation-options":setup.lists.identityRelations,"residence-role-options":setup.lists.residenceRoles};
    Object.entries(lists).forEach(([id,values])=>{const list=document.getElementById(id);if(list)list.replaceChildren(...values.map(value=>new Option("",value)));});
    renderLegends();
    const noQuests=setup.hiddenKinds.includes("quest");
    document.querySelectorAll('[data-panel="quests"],.quests-card').forEach(element=>{element.hidden=noQuests;});
    updateEntityFormFields();updateEventHelp();
  }
  renderSetupEditor();
}
function renderSetupEditor(force=false){
  const host=$("#setup-body");if(!host)return;
  const signature=JSON.stringify([activeSetup,data.novel]);
  if(!force&&signature===setupEditorSignature)return;
  setupEditorSignature=signature;
  renderSetupBody(host,{setup:activeSetup,storyName:data.novel||"",actions:BASE_ACTIONS.map(action=>({...action,color:BASE_EVENT_COLORS[action.type]||"#7f8da3"}))});
}
function savedTemplates(){try{const list=JSON.parse(localStorage.getItem(TEMPLATE_STORE_KEY)||"[]");return Array.isArray(list)?list.map(readTemplateFile).filter(Boolean):[];}catch{return [];}}
function storeTemplates(list){try{localStorage.setItem(TEMPLATE_STORE_KEY,JSON.stringify(list));return true;}catch{toast("This browser would not store the template — download it as a file instead");return false;}}
function renderTemplateChoices(selected){
  const select=$("#template-choice");if(!select)return;
  const saved=savedTemplates(),keep=selected||select.value||"blank";
  select.innerHTML=templateOptions(saved,keep).html;
  select.value=[...select.options].some(option=>option.value===keep)?keep:"blank";
  updateTemplateSummary();
}
function updateTemplateSummary(){
  const value=$("#template-choice").value,mine=value.startsWith("saved:");
  $("#template-summary").textContent=mine?"Your own saved setup.":TEMPLATES.find(item=>item.id===value)?.summary||"";
  $("#template-remove").hidden=!mine;
}
function chosenTemplate(){
  const value=$("#template-choice").value;
  if(value.startsWith("saved:"))return savedTemplates()[Number(value.slice(6))];
  return {id:value,setup:templateSetup(value),progressionTracks:templateTracks(value)};
}
function downloadJson(value,filename){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"})),link=document.createElement("a");link.href=url;link.download=filename;link.click();URL.revokeObjectURL(url);}
function replaceStory(next){
  cancelChapterSequence();expandedChapter=null;data=next;eventDrafts=[];selectedId=null;locationPovId=null;openProfileId=null;
  expandedLocations.clear();expandedSystems.clear();expandedCrowds.clear();
  activeVolume=data.volumes[0].id;currentActionIndex=0;currentChapter=data.volumes[0].from;cacheActiveVolume();
  physics.pos.clear();physics.vel.clear();lastAutoFitSignature="";
  saveData();configure();resetEntityEditor();resetEventEditor();renderEventBatch();renderSetupEditor(true);renderAll();
}
function bindSetupEditor(){
  if(!$("#setup-card"))return;
  renderTemplateChoices("blank");
  $("#template-choice").onchange=updateTemplateSummary;
  $("#template-start").onclick=()=>{
    const template=chosenTemplate();if(!template)return;
    if(!confirm("Start a new story? It replaces the one in this editor. A backup of the current story downloads first, and the public graph does not change until you publish."))return;
    downloadJson(data,"living-story-backup.json");
    const name=$("#template-story-name").value.trim();
    let next;
    if(template.id===DEMO_TEMPLATE_ID){next=deepClone(sampleData);next.setup=templateSetup(DEMO_TEMPLATE_ID);if(name)next.novel=name;}
    else next=emptyStory({name,setup:template.setup,progressionTracks:template.progressionTracks});
    replaceStory(next);toast("New story ready — publish when you want others to see it");
  };
  $("#template-apply").onclick=()=>{
    const template=chosenTemplate();if(!template)return;
    if(!confirm("Replace this story's names, types and lists with the template's? Your cast and events stay."))return;
    const setup=deepClone(template.setup);
    // The sample profiles belong to the sample cast, so applying a template never switches them on or off.
    setup.template=isDemoStory(data)?DEMO_TEMPLATE_ID:setup.template===DEMO_TEMPLATE_ID?"cultivation":setup.template;
    data.setup=normalizeSetup(setup);
    if(!data.events.some(record=>record.type==="cultivation"))data.progressionTracks=deepClone(template.progressionTracks);
    saveData();configure();renderSetupEditor(true);renderAll();toast("Template setup applied");
  };
  $("#template-save").onclick=()=>{
    const name=prompt("Name this template",data.novel||"My template");if(!name?.trim())return;
    const saved=savedTemplates(),entry=templateFile(name,{setup:data.setup||{template:"cultivation"},progressionTracks:progressionTracks()}),at=saved.findIndex(item=>item.name===entry.name);
    if(at>=0){if(!confirm(`Replace your saved template “${entry.name}”?`))return;saved[at]=entry;}else saved.push(entry);
    if(storeTemplates(saved)){renderTemplateChoices(`saved:${at>=0?at:saved.length-1}`);toast("Template saved in this browser");}
  };
  $("#template-download").onclick=()=>downloadJson(templateFile(data.novel,{setup:data.setup||{template:"cultivation"},progressionTracks:progressionTracks()}),"living-story-template.json");
  $("#template-upload").onchange=async event=>{
    const file=event.target.files[0];if(!file)return;
    try{const entry=readTemplateFile(JSON.parse(await file.text()));if(!entry)throw new Error();const saved=savedTemplates();saved.push(entry);if(storeTemplates(saved)){renderTemplateChoices(`saved:${saved.length-1}`);toast("Template loaded — start a new story or apply it");}}
    catch{toast("That file is not a story template");}
    event.target.value="";
  };
  $("#template-remove").onclick=()=>{
    const saved=savedTemplates(),at=Number($("#template-choice").value.slice(6));
    if(!saved[at]||!confirm(`Remove the saved template “${saved[at].name}”?`))return;
    saved.splice(at,1);storeTemplates(saved);renderTemplateChoices("blank");
  };
  $("#setup-revert").onclick=()=>{$("#setup-error").textContent="";renderSetupEditor(true);};
  $("#setup-form").addEventListener("submit",event=>{
    event.preventDefault();
    const previous={...activeSetup,template:data.setup?.template||DEMO_TEMPLATE_ID},result=readSetupBody($("#setup-body"),previous);
    $("#setup-error").textContent=result.error;if(result.error)return;
    data.entities.forEach(item=>{if(item.kind==="location"&&Object.hasOwn(result.renamedTiers,item.locationType))item.locationType=result.renamedTiers[item.locationType];});
    data.setup=result.setup;if(result.storyName)data.novel=result.storyName;
    saveData();configure();renderSetupEditor(true);renderAll();toast("Story setup saved");
  });
}

function configure() {
  applySetup();
  $("#novel-name").textContent = data.novel;
  refreshProgressionControls();
  volumeSelect.innerHTML = data.volumes.map(v=>`<option value="${escapeHtml(v.id)}">${escapeHtml(v.name)}</option>`).join("");
  volumeSelect.value = activeVolume;
  updateSuggestions();
  configureTimeline();
}
function updateSuggestions() {
  const d=currentDerived(),known=appliedEvents(),knownIds=new Set(known.flatMap(event=>[event.source,event.target,event.location,...(event.characters||[])].filter(Boolean))),publicOptions=[],adminOptions=[];
  // A quest is a record, not a node, so it is never offered by the graph search — only by the
// editor's own list, where it has to be pickable as an action's subject.
data.entities.forEach(item=>{const shown=stateName(d,item.id);if(knownIds.has(item.id)&&item.kind!=="quest"){publicOptions.push(`<option value="${escapeHtml(shown)}">${escapeHtml(kindLabel(item))}</option>`);if(shown!==item.name)publicOptions.push(`<option value="${escapeHtml(item.name)}">Earlier name of ${escapeHtml(shown)}</option>`);known.filter(e=>["alias","display_name"].includes(e.type)&&e.source===item.id).forEach(e=>publicOptions.push(`<option value="${escapeHtml(e.value)}">Known name of ${escapeHtml(shown)}</option>`));}adminOptions.push(`<option value="${escapeHtml(item.name)}">${escapeHtml(kindLabel(item))}</option>`);data.events.filter(e=>["alias","display_name"].includes(e.type)&&e.source===item.id).forEach(e=>adminOptions.push(`<option value="${escapeHtml(e.value)}">Name of ${escapeHtml(item.name)}</option>`));});
  $("#entity-options").innerHTML = publicOptions.join("");
  $("#admin-entity-options").innerHTML = adminOptions.join("");
  $("#location-options").innerHTML=data.entities.filter(item=>["location","organization"].includes(item.kind)).map(item=>`<option value="${escapeHtml(item.name)}">${item.kind==="organization"?"organization":""}</option>`).join("");
  // Any name the story has given out can be worn as a face: an alias, a display name, or another
  // identity that stands on its own.
  const personaOptions=new Set();
  data.events.filter(event=>["alias","display_name"].includes(event.type)&&event.value).forEach(event=>personaOptions.add(String(event.value)));
  data.entities.filter(item=>IDENTITY_KINDS.has(item.kind)).forEach(item=>personaOptions.add(item.name));
  const personaList=$("#persona-options");
  if(personaList)personaList.innerHTML=[...personaOptions].sort((a,b)=>a.localeCompare(b)).map(name=>`<option value="${escapeHtml(name)}"></option>`).join("");
}
// A marker is eight pixels across, so it can hold about three slices before it turns to mud.
// Where a chapter carries more kinds than that — and most chapters carry several — the three
// most common win and the rest are simply not shown.
const MARKER_SLICE_LIMIT = 3;
function eventMarkerFill(events,limit=MARKER_SLICE_LIMIT){
  const tally=new Map();
  events.forEach(event=>{const color=EVENT_TYPE_COLORS[event.custom?`custom-${event.custom}`:event.type]||"#7f8da3";tally.set(color,(tally.get(color)||0)+1);});
  const colors=[...tally].sort((a,b)=>b[1]-a[1]).slice(0,Math.max(1,limit)).map(([color])=>color);
  if(colors.length<2)return colors[0]||"#7f8da3";
  const size=100/colors.length;
  return `conic-gradient(${colors.map((color,index)=>`${color} ${index*size}% ${(index+1)*size}%`).join(",")})`;
}
function volumeChapterGroups(){const groups=[],byChapter=new Map();volumeBeats().forEach(beat=>{if(!byChapter.has(beat.chapter)){const group={chapter:beat.chapter,entries:[]};byChapter.set(beat.chapter,group);groups.push(group);}byChapter.get(beat.chapter).entries.push(beat);});return groups;}
function chapterEventEntries(chapter){return volumeChapterGroups().find(group=>group.chapter===chapter)?.entries||[];}
// One dot per chapter stops being readable — and stops being cheap to draw — the moment a volume
// runs to hundreds of chapters. Past what the track can physically show, neighbouring chapters
// are gathered into a single tick: its height says how busy that stretch is, its colour mixes
// the kinds of action inside it, and clicking it drops the reader at the first chapter in it.
// Dots give way in two stages rather than one. They shrink first, which keeps every chapter
// individually aimable for a volume of ordinary length, and only when even a small dot cannot
// hold its ground do neighbouring chapters gather into a bar.
// Whatever is being shown along the bar — chapters or one person's turning points — the same
// answer applies when there are more of them than the track can hold: gather neighbours into a
// bar whose height is how much falls in that stretch, and let it lead where the first one does.
function binTimelineUnits(units,budget){
  const perBin=Math.ceil(units.length/Math.max(1,budget)),bins=[];
  for(let start=0;start<units.length;start+=perBin){
    const slice=units.slice(start,start+perBin);
    bins.push({start,end:start+slice.length-1,from:slice[0].from,to:slice.at(-1).to,units:slice.length,
      events:slice.flatMap(unit=>unit.events),index:slice[0].index});
  }
  return bins;
}
function timelineMarkLayout(count){
  const width=$("#timeline-marks")?.clientWidth||520,per=count?width/count:width;
  if(per>=7)return {mode:"dots",size:Math.max(5,Math.min(8,per-5))};
  return {mode:"bins",budget:Math.max(12,Math.min(64,Math.floor(width/13)))};
}
function renderTimelineMarkers(){
  const marks=[],chapterGroups=volumeChapterGroups(),track=$("#timeline-marks");
  track.classList.remove("tight-marks");track.style.removeProperty("--mark-size");
  if(expandedChapter!==null){const entries=chapterEventEntries(expandedChapter),denominator=entries.length+1;marks.push(`<span class="expanded-boundary-mark previous-boundary" style="left:0" title="Drag here to close and go to the previous chapter">‹</span>`);entries.forEach((entry,index)=>{marks.push(`<button type="button" class="main-timeline-mark expanded-event-mark selectable" style="left:${(index+1)/denominator*100}%;--marker-fill:${EVENT_TYPE_COLORS[actionKey(entry.event)]||"#7f8da3"}" title="Event ${index+1} · ${escapeHtml(entry.event.type.replaceAll("_"," "))}" data-event-action="${entry.index}" aria-label="Show event ${index+1} of chapter ${expandedChapter}"></button>`);});marks.push(`<span class="expanded-boundary-mark next-boundary" style="left:100%" title="Drag here to close and go to the next chapter">›</span>`);}
  else{
    // The bar is not a list of chapters. Nearly every chapter carries several events, so marking
    // them all says nothing and crowds everything. What is marked is where the reader is — which
    // opens into that chapter's events — and, when someone is selected, that one's turning points
    // and nobody else's.
    if(selectedId&&chapterGroups.length){
      const chosen=entity(selectedId),
        milestones=volumeActions().slice(0,currentActionIndex).map((event,index)=>({event,index:snapToBeat(index+1)}))
          .filter(entry=>MAJOR_EVENT_TYPES.has(entry.event.type)&&eventInvolves(entry.event,selectedId)),
        // A chapter where four things turned is still one place on the bar.
        byChapter=new Map(),chapterAt=new Map(chapterGroups.map((group,index)=>[group.chapter,index]));
      milestones.forEach(entry=>{
        if(!chapterAt.has(entry.event.chapter))return;
        if(!byChapter.has(entry.event.chapter))byChapter.set(entry.event.chapter,{from:entry.event.chapter,to:entry.event.chapter,at:chapterAt.get(entry.event.chapter),events:[],index:entry.index});
        byChapter.get(entry.event.chapter).events.push(entry.event);
      });
      const units=[...byChapter.values()],fit=timelineMarkLayout(units.length),
        place=at=>(at+1)/chapterGroups.length*100;
      if(fit.mode==="dots"){
        track.style.setProperty("--mark-size",`${fit.size}px`);
        track.classList.toggle("tight-marks",fit.size<7);
        units.forEach(unit=>{
          const kinds=[...new Set(unit.events.map(event=>String(event.type).replaceAll("_"," ")))].join(", ");
          marks.push(`<button type="button" class="main-timeline-mark milestone-mark selectable" style="left:${place(unit.at)}%;--marker-fill:${eventMarkerFill(unit.events,fit.size<7?1:MARKER_SLICE_LIMIT)}" title="${T("Chapter")} ${unit.from} · ${escapeHtml(kinds)}" data-event-action="${unit.index}" aria-label="Go to chapter ${unit.from}"></button>`);
        });
      }else{
        // Even one person can turn more often than the track can hold, so their marks gather the
        // same way anything else would.
        const bins=binTimelineUnits(units,fit.budget),busiest=Math.max(1,...bins.map(bin=>bin.events.length));
        bins.forEach(bin=>{
          const span=bin.from===bin.to?`${T("Chapter")} ${bin.from}`:`Chapters ${bin.from}–${bin.to}`;
          marks.push(`<button type="button" class="main-timeline-mark binned-mark milestone-bin selectable" style="left:${place((units[bin.start].at+units[bin.end].at)/2)}%;--marker-fill:${eventMarkerFill(bin.events)};--mark-weight:${Math.sqrt(bin.events.length/busiest).toFixed(2)}" title="${span} · ${bin.events.length} turning point${bin.events.length===1?"":"s"} · click to go there" data-event-action="${bin.index}" aria-label="Go to ${span}"></button>`);
        });
      }
      $("#event-position").textContent=`${stateName(currentDerived(),selectedId)||chosen?.name||"Selected"} · ${milestones.length} turning point${milestones.length===1?"":"s"}`;
    }
    // Where the reader is, always, on top of anything else. The slider measures actions or
    // chapters depending on how it is set, and the mark has to sit where the thumb does.
    const hereIndex=chapterGroups.findIndex(group=>group.chapter===currentChapter),here=chapterGroups[hereIndex];
    if(here){
      const beats=volumeBeats(),
        position=sliderStepsEvents
          ?(beats.length?beatPosition(beats)/beats.length*100:0)
          :(hereIndex+1)/chapterGroups.length*100,
        several=here.entries.length>1;
      marks.push(several
        ?`<button type="button" class="main-timeline-mark here-mark expandable" style="left:${position}%;--marker-fill:${eventMarkerFill(here.entries.map(entry=>entry.event))}" title="${T("Chapter")} ${here.chapter} · ${here.entries.length} events · click to expand" data-expand-chapter="${here.chapter}" aria-label="Expand chapter ${here.chapter} events"></button>`
        :`<span class="main-timeline-mark here-mark" style="left:${position}%;--marker-fill:${eventMarkerFill(here.entries.map(entry=>entry.event))}" title="${T("Chapter")} ${here.chapter}"></span>`);
    }
  }
  $("#timeline-marks").innerHTML=marks.join("");document.querySelectorAll("[data-expand-chapter]").forEach(marker=>marker.onclick=event=>{event.preventDefault();event.stopPropagation();expandChapterEvents(Number(marker.dataset.expandChapter));});document.querySelectorAll("[data-event-action]").forEach(marker=>marker.onclick=event=>{event.preventDefault();event.stopPropagation();cancelChapterSequence();currentActionIndex=Number(marker.dataset.eventAction);currentChapter=currentActionEvent()?.chapter||activeVol().from;renderAll();});
}
function configureTimeline() {
  const volume=activeVol(),actions=volumeActions(),beats=volumeBeats(),groups=volumeChapterGroups();currentActionIndex=snapToBeat(Math.max(0,Math.min(actions.length,currentActionIndex)));const action=currentActionEvent(),field=document.querySelector(".timeline-field"),collapse=$("#collapse-chapter-events");currentChapter=action?.chapter||volume.from;
  if(expandedChapter!==null&&action?.chapter!==expandedChapter)expandedChapter=null;
  if(expandedChapter!==null){const entries=chapterEventEntries(expandedChapter),eventIndex=Math.max(0,entries.findIndex(entry=>entry.index===currentActionIndex));timeline.min=0;timeline.max=entries.length+1;timeline.value=eventIndex+1;timeline.dataset.mode="chapter-events";$("#event-position").textContent=`event ${eventIndex+1}/${entries.length} · ends close`;$("#previous").disabled=false;$("#next").disabled=false;$("#chapter-value").textContent=expandedChapter;collapse.hidden=false;field.classList.add("events-expanded","multi-event-chapter");}
  else if(sliderStepsEvents){const position=beatPosition(beats);timeline.min=0;timeline.max=beats.length;timeline.value=position;timeline.dataset.mode="actions";
    $("#chapter-value").textContent=action?action.chapter:"—";
    $("#event-position").textContent=position===0?`0 of ${beats.length} actions`:`action ${position} of ${beats.length}`;
    $("#previous").disabled=position<=0;$("#next").disabled=position>=beats.length;
    if(collapse)collapse.hidden=true;field?.classList.remove("chapter-events-mode");}
  else{const groupIndex=action?groups.findIndex(group=>group.chapter===action.chapter):-1,group=groups[groupIndex];timeline.min=0;timeline.max=groups.length;timeline.value=groupIndex+1;timeline.dataset.mode="chapters";$("#event-position").textContent=currentActionIndex===0?`0 of ${groups.length} chapters`:`chapter stop ${groupIndex+1} of ${groups.length}${group?.entries.length>1?` · ${group.entries.length} events`:""}`;$("#previous").disabled=groupIndex<0;$("#next").disabled=groupIndex===groups.length-1;$("#chapter-value").textContent=action?action.chapter:"—";collapse.hidden=true;field.classList.remove("events-expanded");field.classList.toggle("multi-event-chapter",Boolean(group&&group.entries.length>1));}
  renderTimelineMarkers();
}
function cancelChapterSequence(){clearTimeout(chapterAutoplayTimer);chapterAutoplayTimer=null;}
function expandChapterEvents(chapter){const entries=chapterEventEntries(chapter);if(entries.length<2)return;cancelChapterSequence();expandedChapter=chapter;if(currentActionEvent()?.chapter!==chapter)currentActionIndex=entries[0].index;currentChapter=chapter;renderAll();}
function collapseChapterEvents(){cancelChapterSequence();expandedChapter=null;renderAll();}
function scheduleChapterSequence(){cancelChapterSequence();
  // Stepping by action already advances one at a time; running the chapter sequence as well
  // would take two steps for every press.
  if(expandedChapter!==null||eventScrollHold||sliderStepsEvents)return;const beats=volumeBeats(),at=beats.findIndex(beat=>beat.index===currentActionIndex),next=at<0?null:beats[at+1];if(!next||next.chapter!==beats[at].chapter)return;chapterAutoplayTimer=setTimeout(()=>{chapterAutoplayTimer=null;currentActionIndex=next.index;currentChapter=currentActionEvent()?.chapter||activeVol().from;renderAll();scheduleChapterSequence();},1150);}
function applyTimeline() {
  const previous=currentActionIndex,value=Number(timeline.value);cancelChapterSequence();
  if(timeline.dataset.mode==="actions"){const beats=volumeBeats();currentActionIndex=value<=0?0:beats[Math.min(beats.length,value)-1]?.index||0;currentChapter=currentActionEvent()?.chapter||activeVol().from;renderAll();return;}
  if(timeline.dataset.mode==="chapter-events"){const groups=volumeChapterGroups(),groupIndex=groups.findIndex(group=>group.chapter===expandedChapter),entries=groups[groupIndex]?.entries||[];if(value<=0){expandedChapter=null;currentActionIndex=groupIndex>0?groups[groupIndex-1].entries.at(-1).index:0;currentChapter=currentActionEvent()?.chapter||activeVol().from;renderAll();return;}if(value>=entries.length+1){expandedChapter=null;const nextGroup=groups[groupIndex+1];currentActionIndex=nextGroup?nextGroup.entries[0].index:entries.at(-1)?.index||0;currentChapter=currentActionEvent()?.chapter||activeVol().from;renderAll();if(nextGroup)scheduleChapterSequence();return;}currentActionIndex=entries[value-1].index;currentChapter=expandedChapter;renderAll();return;}const groups=volumeChapterGroups();if(value<=0){currentActionIndex=0;currentChapter=activeVol().from;renderAll();return;}const group=groups[value-1];if(!group)return;currentActionIndex=group.entries[0].index;currentChapter=group.chapter;renderAll();if(currentActionIndex>previous)scheduleChapterSequence();
}
function stepTimeline(direction) { const next=Math.max(Number(timeline.min),Math.min(Number(timeline.max),Number(timeline.value)+direction));if(next===Number(timeline.value))return;timeline.value=next;applyTimeline(); }

function svgEl(name,attrs={}) { const element=document.createElementNS(SVG_NS,name); Object.entries(attrs).forEach(([key,value])=>element.setAttribute(key,String(value))); return element; }
function arcPath(cx,cy,r,startDeg,endDeg){const a=startDeg*Math.PI/180,b=endDeg*Math.PI/180;return `M ${cx+Math.cos(a)*r} ${cy+Math.sin(a)*r} A ${r} ${r} 0 0 1 ${cx+Math.cos(b)*r} ${cy+Math.sin(b)*r}`;}
function diamondPoints(cx,cy,s){return `${cx},${cy-s} ${cx+s},${cy} ${cx},${cy+s} ${cx-s},${cy}`;}
function seedPosition(item,index,total) {
  const fixed={lex:[125,90],eclipse:[585,80],inn:[355,165],mary:[595,225],luthor:[110,270],gerald:[350,305],jotun:[70,435],garden:[650,435],"inn-estate":[205,435],"inn-lobby":[365,435],"garden-realm":[525,435]};
  if(fixed[item.id]) return fixed[item.id];
  // The ring below is in world space, so once the view has moved to follow the story a newcomer
  // could be seeded outside what the reader can see. Spiral out from the middle of the visible
  // rectangle instead, and keep well inside its edges.
  const angle=index*2.3999632297,reach=58+27*Math.sqrt(index+1),
    left=(0-view.x)/view.scale,right=(720-view.x)/view.scale,
    top=(0-view.y)/view.scale,bottom=(520-view.y)/view.scale,
    cx=(left+right)/2,cy=(top+bottom)/2,
    limitX=Math.max(60,(right-left)/2-70),limitY=Math.max(50,(bottom-top)/2-60),
    r=Math.min(reach,limitX,limitY/.78);
  return [cx+Math.cos(angle)*r,cy+Math.sin(angle)*r*.78];
}
function visibleFrom(item){return item.kind!=="character"?(validChapter(item.intro)??Infinity):(firstMention(item)??firstAppearance(item)??Infinity);}
function radius(state){const ladder=trackLevels(state?.track);return 19+Math.min(1,Math.max(0,Number(state.level)||0)/ladder.length)*17;}

function createGradient(defs,id,history,chapter){
  if(!history.length)return {url:COLORS.neutral,el:null}; const gradient=svgEl("linearGradient",{id,gradientUnits:"userSpaceOnUse"}); const startChapter=history[0].chapter;
  history.forEach((event,i)=>{const denominator=Math.max(1,chapter-startChapter),instant=chapter===startChapter&&history.length===1,start=instant?0:Math.max(0,(event.chapter-startChapter)/denominator),next=i+1<history.length?history[i+1].chapter:chapter,end=instant?1:Math.min(1,(next-startChapter)/denominator),color=COLORS[event.value]||COLORS.neutral;gradient.append(svgEl("stop",{offset:start*100+"%","stop-color":color}),svgEl("stop",{offset:end*100+"%","stop-color":color}));}); defs.appendChild(gradient); return {url:`url(#${id})`,el:gradient};
}

// --- Flowy force-directed layout engine (Obsidian-style): positions persist across
// renders and drift continuously under simple physics, so the graph never "snaps" —
// it drags, settles, and re-flows smoothly whenever the underlying data changes.
const SEPARATION_GAP = 22, ACTION_ROOM = 24, POD_ROOM = 74;
let lastSpreadSignature="";
const POD_TRAVEL_MS = 520;
const physics = { pos: new Map(), vel: new Map(), bounds: new Map(), radii: new Map(), degree: new Map(), podPos: new Map(), hubPos: new Map(), calm: new Map(), spread: new Map(), edges: [], dragId: null, alpha: 0 };
const view = { x: 0, y: 0, scale: 1 };
let lastAutoFitSignature="";
let viewportGroup = null, activeEdgeLayer = null;
let dragMoved = false, dragOffset = { x: 0, y: 0 }, dragStartClient = { x: 0, y: 0 };
let panStart = null;
let autoFitTimers = [], viewPinnedByUser = false, viewTween = null;

function pointFor(id){return physics.pos.get(id)||physics.podPos.get(id)||physics.hubPos.get(id)||null;}
function ensurePos(id, seedFn) {
  if (!physics.pos.has(id)) { const [x, y] = seedFn(); physics.pos.set(id, { x, y }); physics.vel.set(id, { x: 0, y: 0 }); }
  return physics.pos.get(id);
}
// The layout used to run until it happened to go quiet, which after a busy action meant seconds
// of drifting — and with an action a second, it never stopped. It now runs on a budget: a change
// heats it, every frame cools it, and below a floor it stops dead. Motion is bounded to about
// half a second whatever happens.
const ALPHA_DECAY = 0.9, ALPHA_FLOOR = 0.02, ALPHA_CONTACT = 0.3;
function stepPhysics() {
  const ids = [...physics.pos.keys()]; if (!ids.length) return;
  if (physics.alpha < ALPHA_FLOOR && !physics.dragId) return;
  const force = new Map(ids.map(id => [id, { x: 0, y: 0 }]));
  // Both constants used to move with every single node, which changed the balance the whole
  // layout was resting in and slid everything across the screen each time one thing arrived.
  // Rounding the count to a step of eight means they change rarely instead of constantly.
  const scaleCount = Math.round(ids.length/8)*8;
  const REPEL = 2600+Math.min(6200,Math.max(0,scaleCount-10)*115), CENTER = Math.max(.00032,.00115-Math.max(0,scaleCount-12)*.000015), cx = 360, cy = 260;
  // A node that has been sitting still has earned the right to stay put: it takes a fraction of
  // the force until something actually touches it. New arrivals are fully mobile and find their
  // own place around a layout that no longer swims away from them.
  const disturbed = new Set(), overlapping = new Set();
  // Keeps one node's name from settling on top of another node's shape — label-versus-label
  // separation alone still let a long place name sit across a neighbouring character.
  const clearLabelOfShape=(labelPos,labelBox,shapePos,shapeRadius,labelForce,shapeForce)=>{
    if(!labelBox||!labelForce||!shapeForce)return;
    const dx=(labelPos.x+labelBox.ox)-shapePos.x,dy=(labelPos.y+labelBox.oy)-shapePos.y,
      overlapX=labelBox.hw+shapeRadius+14-Math.abs(dx),overlapY=labelBox.hh+shapeRadius+12-Math.abs(dy);
    if(overlapX<=0||overlapY<=0)return;
    if(overlapX<overlapY){const direction=dx>=0?1:-1,push=Math.min(3.5,.085*overlapX);labelForce.x+=direction*push;shapeForce.x-=direction*push;}
    else{const direction=dy>=0?1:-1,push=Math.min(3.5,.11*overlapY);labelForce.y+=direction*push;shapeForce.y-=direction*push;}
  };
  for (let i = 0; i < ids.length; i++) {
    const a = physics.pos.get(ids[i]), fa = force.get(ids[i]);
    for (let j = i + 1; j < ids.length; j++) {
      const b = physics.pos.get(ids[j]), fb = force.get(ids[j]);
      let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
      if (d2 < 9) { dx = (Math.random() - 0.5) * 3; dy = (Math.random() - 0.5) * 3; d2 = dx * dx + dy * dy || 1; }
      const d = Math.sqrt(d2), f = REPEL / d2, fx = dx / d * f, fy = dy / d * f;
      fa.x += fx; fa.y += fy; fb.x -= fx; fb.y -= fy;
      // Hard separation: inverse-square repulsion alone still lets two shapes sit on top of
      // each other once springs pull them together.
      const ra=physics.radii.get(ids[i])||24,rb=physics.radii.get(ids[j])||24,clearance=ra+rb+SEPARATION_GAP+(physics.spread.get(ids[i])||0)+(physics.spread.get(ids[j])||0);
      if(d<clearance){const push=Math.min(6,(clearance-d)*.24);fa.x+=dx/d*push;fa.y+=dy/d*push;fb.x-=dx/d*push;fb.y-=dy/d*push;disturbed.add(ids[i]);disturbed.add(ids[j]);
        // Only shapes genuinely on top of each other keep the run alive. Reheating merely
        // because two nodes are inside the comfort gap kept it awake for ever.
        if(d<ra+rb){overlapping.add(ids[i]);overlapping.add(ids[j]);}}
      const ab=physics.bounds.get(ids[i]),bb=physics.bounds.get(ids[j]);
      if(ab&&bb){const labelDx=(a.x+ab.ox)-(b.x+bb.ox),labelDy=(a.y+ab.oy)-(b.y+bb.oy),overlapX=ab.hw+bb.hw+16-Math.abs(labelDx),overlapY=ab.hh+bb.hh+10-Math.abs(labelDy);if(overlapX>0&&overlapY>0){const opposed=(a.y-b.y)*labelDy<0;if(opposed||overlapX<overlapY){const direction=labelDx>=0?1:-1,push=Math.min(5,.14*overlapX);fa.x+=direction*push;fb.x-=direction*push;}else{const direction=labelDy>=0?1:-1,push=Math.min(5,.18*overlapY);fa.y+=direction*push;fb.y-=direction*push;}}}
      clearLabelOfShape(a,ab,b,rb,fa,fb);clearLabelOfShape(b,bb,a,ra,fb,fa);
    }
    fa.x += (cx - a.x) * CENTER; fa.y += (cy - a.y) * CENTER;
  }
  // A place popped out of its parent hangs off that parent and cannot move itself, so it was
  // liable to be sat on by whoever happened to be standing there. The shapes give way instead.
  physics.podPos.forEach(pod => {
    ids.forEach(id => {
      const p = physics.pos.get(id), f = force.get(id); if (!p || !f) return;
      const radius = physics.radii.get(id) || 24, clear = radius + POD_ROOM;
      let dx = p.x - pod.x, dy = p.y - pod.y, d = Math.hypot(dx, dy);
      if (d >= clear) return;
      if (d < 1) { dx = Math.random() - .5; dy = Math.random() - .5; d = Math.hypot(dx, dy) || 1; }
      const push = Math.min(6, (clear - d) * .22);
      f.x += dx / d * push; f.y += dy / d * push; disturbed.add(id);
      if (d < radius + 30) overlapping.add(id);
    });
  });
  physics.edges.forEach(edge => {
    const a = physics.pos.get(edge.a), b = physics.pos.get(edge.b); if (!a || !b) return;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.max(1, Math.hypot(dx, dy));
    const f = (d - edge.length) * edge.strength, fx = dx / d * f, fy = dy / d * f;
    const fa = force.get(edge.a), fb = force.get(edge.b);
    if (fa) { fa.x += fx; fa.y += fy; } if (fb) { fb.x -= fx; fb.y -= fy; }
  });
  // Shapes actually sitting on top of each other re-heat the run, so a crowded arrival still
  // gets pushed apart however late it happens.
  if (overlapping.size) physics.alpha = Math.max(physics.alpha, ALPHA_CONTACT);
  const heat = physics.dragId ? 1 : Math.min(1, physics.alpha);
  physics.alpha = physics.dragId ? 1 : physics.alpha * ALPHA_DECAY;
  const DAMP = 0.82, MAXV = 13, REST_SPEED = 0.12;
  ids.forEach(id => {
    if (id === physics.dragId || physics.pos.get(id)?.pinned) { physics.calm.set(id,0); return; }
    const v = physics.vel.get(id), f = force.get(id), p = physics.pos.get(id);
    // Two shapes actually touching always get their full push, so nothing settles overlapping.
    const touching = disturbed.has(id), speed = Math.hypot(v.x,v.y),
      calm = touching ? 0 : Math.max(0, Math.min(1, (physics.calm.get(id)||0) + (speed < 1.2 ? .04 : -.3))),
      mobility = (1 - .78*calm) * heat;
    physics.calm.set(id,calm);
    v.x = Math.max(-MAXV, Math.min(MAXV, (v.x + f.x*mobility) * DAMP));
    v.y = Math.max(-MAXV, Math.min(MAXV, (v.y + f.y*mobility) * DAMP));
    if (Math.abs(v.x) < REST_SPEED && Math.abs(v.y) < REST_SPEED) { v.x = 0; v.y = 0; return; }
    p.x += v.x; p.y += v.y;
  });
}
let nodeEls = new Map(), labelEls = new Map(), edgeUpdaters = [];
let hoverId = null, labelCullFrame = 0;
function applyViewTransform() { if (viewportGroup) viewportGroup.setAttribute("transform", `translate(${view.x},${view.y}) scale(${view.scale})`); graph.style.setProperty("--label-scale", labelScale().toFixed(3)); }
// The fit used to jump straight to its new framing, which read as the graph lurching. Ease
// into it instead, and drop the tween the moment the reader takes hold of the view.
function glideViewTo(target,duration=700){
  if(!viewportGroup||!nodeEls.size){Object.assign(view,target);applyViewTransform();return;}
  viewTween={from:{x:view.x,y:view.y,scale:view.scale},to:target,start:performance.now(),duration};
}
function stepViewTween(){
  if(!viewTween)return;
  const progress=Math.min(1,(performance.now()-viewTween.start)/viewTween.duration),
    eased=progress<.5?4*progress**3:1-(-2*progress+2)**3/2,{from,to}=viewTween;
  view.x=from.x+(to.x-from.x)*eased;view.y=from.y+(to.y-from.y)*eased;view.scale=from.scale+(to.scale-from.scale)*eased;
  applyViewTransform();
  if(progress>=1)viewTween=null;
}
function labelScale() { return Math.min(1.25, Math.max(.8, 1 / view.scale)); }
// How many quiet nodes may keep a name. A handful of nodes keep all of them; a crowded graph
// hands names to the few that rank highest and lets hover reveal the rest.
function labelBudget(count) { return Math.max(9, Math.round(900 / Math.max(1, count))); }
function toSvgPoint(clientX, clientY) {
  const pt = graph.createSVGPoint(); pt.x = clientX; pt.y = clientY;
  const ctm = graph.getScreenCTM(); if (!ctm) return { x: 0, y: 0 };
  const p = pt.matrixTransform(ctm.inverse()); return { x: p.x, y: p.y };
}
function toContentPoint(clientX, clientY) { const u = toSvgPoint(clientX, clientY); return { x: (u.x - view.x) / view.scale, y: (u.y - view.y) / view.scale }; }
function zoomBy(factor, atX = 360, atY = 260) {
  viewPinnedByUser = true; viewTween = null;
  const contentX = (atX - view.x) / view.scale, contentY = (atY - view.y) / view.scale;
  view.scale = Math.max(0.35, Math.min(3, view.scale * factor));
  view.x = atX - contentX * view.scale; view.y = atY - contentY * view.scale;
  applyViewTransform();
}
// Seeded once per volume, not once per node. Re-guessing a scale from the node count on every
// action fought the real fit that follows a moment later, and the graph was seen lurching in and
// out on every step.
function fitGraphToCount(count,force=false){
  // The real fit, against the settled layout, gets its chance after every render. What happens
  // only once per volume is the crude guess below, made before the simulation has run at all —
  // re-guessing that on every action was what set the view lurching.
  scheduleAutoFit();
  const signature=`${activeVolume}`;if(!force&&signature===lastAutoFitSignature)return;lastAutoFitSignature=signature;const scale=Math.max(.38,Math.min(1,Math.sqrt(18/Math.max(18,count))));glideViewTo({scale,x:360*(1-scale),y:260*(1-scale)});viewPinnedByUser=false;}
// The seeded scale above is a guess made before the simulation has run. Once the layout
// settles, fit the real bounding box to the canvas so the graph fills the space instead of
// huddling in the middle — and so a big graph zooms out far enough for the declutter to work.
function scheduleAutoFit(){autoFitTimers.forEach(clearTimeout);autoFitTimers=[220,850,1900].map(delay=>setTimeout(()=>{if(!viewPinnedByUser&&!physics.dragId)fitGraphToContent();},delay));}
function fitGraphToContent(){
  const entries=[...physics.pos.entries()].filter(([id])=>nodeEls.has(id));
  if(entries.length<2)return;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  entries.forEach(([id,point])=>{const reach=(physics.radii.get(id)||24)+10,label=labelEls.get(id),top=label?Math.min(0,label.offset)-15:0,bottom=label?Math.max(0,label.offset)+15:0;
    minX=Math.min(minX,point.x-reach);maxX=Math.max(maxX,point.x+reach);minY=Math.min(minY,point.y-reach+top);maxY=Math.max(maxY,point.y+reach+bottom);});
  const width=Math.max(1,maxX-minX),height=Math.max(1,maxY-minY),padding=54,
    scale=Math.max(.3,Math.min(1.3,Math.min((720-padding*2)/width,(520-padding*2)/height))),
    target={scale,x:360-(minX+maxX)/2*scale,y:260-(minY+maxY)/2*scale};
  // The graph must still make room as the story grows — but a single threshold let it pull out
  // and straight back in, over and over. Pulling out and easing in therefore answer to different
  // thresholds: the moment the content needs more room the view gives it, while it only closes
  // back in once there is a great deal of empty space, which is what stops the two chasing each
  // other. A short cooldown keeps a busy chapter from refitting several times over.
  // Anything actually outside the canvas is a different case from a framing that has drifted:
  // it cannot wait for the cooldown or for the thresholds below, because the reader is looking
  // at a graph with something missing from it.
  const outside=entries.some(([id,point])=>{
    const reach=(physics.radii.get(id)||24)+10,
      sx=point.x*view.scale+view.x,sy=point.y*view.scale+view.y,pad=reach*view.scale;
    return sx-pad<0||sx+pad>720||sy-pad<0||sy+pad>520;
  });
  const now=performance.now(),needsRoom=target.scale<view.scale*.97,
    tooMuchRoom=target.scale>view.scale*1.5,
    offCentre=Math.hypot(target.x-view.x,target.y-view.y)>120;
  if(!outside&&now-lastContentFit<900)return;
  if(!outside&&!needsRoom&&!tooMuchRoom&&!offCentre)return;
  // When only the framing drifted, keep the scale rather than nudging it as well.
  lastContentFit=now;
  // Rescuing something off-frame may pan, and may pull back to make room, but must never close
  // in — that is the direction that sets the view chasing itself.
  glideViewTo(outside?{...target,scale:Math.min(view.scale,target.scale)}
    :needsRoom||tooMuchRoom?target:{...target,scale:view.scale});
  updateLabelVisibility();
}
// Follows the anchor as it settles, so the ghost arrives where the parent actually is rather
// than where it stood when the journey began.
function stepDepartingGhosts(){
  if(!departingGhosts.length)return;
  const now=performance.now();
  departingGhosts=departingGhosts.filter(ghost=>{
    const target=physics.pos.get(ghost.into),progress=Math.min(1,(now-ghost.start)/ghost.duration);
    if(!target||progress>=1){ghost.el.remove();return false;}
    const ease=1-Math.pow(1-progress,3),
      x=ghost.from.x+(target.x-ghost.from.x)*ease,y=ghost.from.y+(target.y-ghost.from.y)*ease;
    ghost.el.style.transform=`translate(${x}px,${y}px) scale(${(1-.74*ease).toFixed(3)})`;
    ghost.el.style.opacity=String((1-ease*ease).toFixed(3));
    return true;
  });
}
// Runs the mote down the line, following both ends as the layout settles, and flares as it
// lands. One beat only — the next action clears it.
function stepQuestPulses(){
  if(!questPulses.length)return;
  const now=performance.now();
  questPulses=questPulses.filter(pulse=>{
    const a=physics.pos.get(pulse.from),b=physics.pos.get(pulse.to),
      progress=Math.min(1,(now-pulse.start)/pulse.duration);
    if(!a||!b||progress>=1){pulse.el.remove();return false;}
    const ease=progress<.5?2*progress*progress:1-(-2*progress+2)**2/2,
      x=a.x+(b.x-a.x)*ease,y=a.y+(b.y-a.y)*ease,
      arrival=Math.max(0,(progress-.72)/.28);
    pulse.el.style.transform=`translate(${x}px,${y}px) scale(${(1+arrival*2.1).toFixed(2)})`;
    pulse.el.style.opacity=String((arrival?1-arrival:1).toFixed(3));
    return true;
  });
}
function tickGraph() {
  stepViewTween();
  stepDepartingGhosts();
  stepQuestPulses();
  if (activeView === "graph" && physics.pos.size) {
    stepPhysics();
    nodeEls.forEach((el, id) => { const p = physics.pos.get(id); if (p) el.setAttribute("transform", `translate(${p.x.toFixed(2)},${p.y.toFixed(2)})`); });
    labelEls.forEach((entry, id) => { const p = physics.pos.get(id); if (p) entry.group.setAttribute("transform", `translate(${p.x.toFixed(2)},${p.y.toFixed(2)})`); });
    edgeUpdaters.forEach(update => update());
    if ((labelCullFrame = (labelCullFrame + 1) % 6) === 0) updateLabelVisibility();
  }
  requestAnimationFrame(tickGraph);
}
function renderGraph() {
  const awaitingAction=currentActionIndex===0,layout=$("#graph-layout"),onboarding=$("#slider-onboarding");layout.classList.toggle("awaiting-action",awaitingAction);onboarding.hidden=!awaitingAction;
  if(awaitingAction){nodeEls=new Map();edgeUpdaters=[];physics.edges=[];graph.replaceChildren();requestAnimationFrame(positionSliderOnboarding);return;}
  const volumeApplied=revealedVolumeActions(),beatEvents=currentBeatEvents(),
    // Every part of a combined moment lands at once, so anything that lights up for "what is
    // happening now" has to look across all of them and not only the last one.
    beatDoes=(type,test)=>beatEvents.some(event=>event.type===type&&test(event)),
    beatOfType=type=>beatEvents.find(event=>event.type===type)||null,
    beatCultivations=beatEvents.filter(event=>event.type==="cultivation"),
    // Actions that have not finished yet: still drawn, still lit, but quieter than the one
    // happening now.
    holdingEvents=heldEvents(),
    holdingIds=new Set(holdingEvents.map(event=>event.id)),
    // The face worn for this beat. The action belongs to the person; what the world saw was a
    // name, and on the graph that name is written over whoever wore it.
    beatPersonas=new Map(beatEvents.flatMap(event=>[...personasOf(event)])),
    previousApplied=volumeActions().slice(0,Math.max(0,currentActionIndex-Math.max(1,beatEvents.length))),currentEvent=currentActionEvent(),appliedNow=appliedEvents(),fullDerived=derive(currentChapter,appliedNow),priorCultivationDerived=beatCultivations.length?derive(currentChapter,appliedNow.filter(event=>!beatCultivations.some(item=>item.id===event.id))):null,volumeDerived=derive(currentChapter,volumeApplied),derived={...volumeDerived,states:fullDerived.states,locationParents:fullDerived.locationParents},departed=goneIds(derived),visibleIds=new Set(volumeApplied.flatMap(event=>[event.source,event.target,event.location,...(event.characters||[]),...(event.mentions||[])].filter(Boolean)).filter(id=>!departed.has(id))),previousVisibleIds=new Set(previousApplied.flatMap(event=>[event.source,event.target,event.location,...(event.characters||[])].filter(Boolean))),chapterChangedIds=new Set(volumeApplied.filter(event=>event.chapter===currentChapter).flatMap(event=>[event.source,event.target,event.location,...(event.characters||[])].filter(Boolean)));
  // A system stands on the graph as soon as the story has touched it, the same as anyone else.
  // What stays folded away until you pick out the system or its host is the rest of its reach:
  // the places it runs at. That is the difference from places, whose links are drawn whenever
  // someone connected to them is on screen.
  const revealedSystems=new Set(),systemSatellites=[],focusSystems=new Set(),autoOpenSystems=new Set();
  const systemAction=beatEvents.find(event=>String(event.type).startsWith("system_")),
    actionSystem=systemAction?[systemAction.source,systemAction.target].find(id=>entity(id)?.kind==="system"):null;
  {
    const retired=new Set([...derived.systemMerges.map(link=>link.absorbed),...derived.systemEnds.map(link=>link.system)]),
      queue=[...visibleIds].filter(id=>entity(id)?.kind==="system");
    derived.systemHosts.forEach(link=>{if(visibleIds.has(link.host))queue.push(link.system);});
    if(actionSystem){queue.push(actionSystem);focusSystems.add(actionSystem);}
    if(selectedId){
      // Picking the host is what opens the system out: its subsystems come up as nodes of their
      // own and the places they run at come with them, the way a place opens into its children.
      derived.systemHosts.filter(link=>link.host===selectedId).forEach(link=>{queue.push(link.system);focusSystems.add(link.system);autoOpenSystems.add(link.system);});
      if(entity(selectedId)?.kind==="system"){
        focusSystems.add(selectedId);
        // Selecting a system that was swallowed should still bring up whatever swallowed it, so the
        // marker has something to sit on.
        let cursor=selectedId;const guard=new Set();
        while(cursor&&retired.has(cursor)&&!guard.has(cursor)){guard.add(cursor);cursor=derived.systemMerges.find(link=>link.absorbed===cursor)?.into||derived.systemParents.find(link=>link.child===cursor)?.parent||null;}
        if(cursor&&entity(cursor)?.kind==="system"){queue.push(cursor);focusSystems.add(cursor);}
      }
    }
    while(queue.length){const id=queue.shift();if(!id||revealedSystems.has(id)||entity(id)?.kind!=="system"||(retired.has(id)&&id!==actionSystem))continue;revealedSystems.add(id);
      derived.systemParents.filter(link=>link.parent===id).forEach(link=>{queue.push(link.child);if(focusSystems.has(id))focusSystems.add(link.child);});}
    focusSystems.forEach(id=>{if(revealedSystems.has(id))derived.systemLocations.filter(link=>link.system===id).forEach(link=>visibleIds.add(link.location));});
    // A system that was swallowed or destroyed keeps its history but stops taking up room: it
    // rides whatever succeeded it as a small marker instead of being a node of its own.
    derived.systemMerges.forEach(link=>{
      if(revealedSystems.has(link.into)||selectedId===link.absorbed)
        systemSatellites.push({id:link.absorbed,anchor:link.into,mode:"merged",from:link.from});
    });
    derived.systemEnds.forEach(link=>{
      if(systemSatellites.some(item=>item.id===link.system))return;
      const parent=derived.systemParents.find(edge=>edge.child===link.system)?.parent,
        host=derived.systemHosts.find(edge=>edge.system===link.system)?.host,
        anchor=parent&&revealedSystems.has(parent)?parent:(host&&visibleIds.has(host)?host:null);
      if(anchor)
        systemSatellites.push({id:link.system,anchor,mode:"ended",from:link.from,reason:link.reason});
    });
  }
  // Quests are records rather than actors, so they never become nodes — but who is carrying one
  // is a fact about that character, and the moment one is handed over is worth seeing.
  const questHolders=new Map();
  derived.quests.filter(run=>run.status==="active").forEach(run=>run.holders.forEach(id=>{
    if(!questHolders.has(id))questHolders.set(id,[]);
    questHolders.get(id).push(stateName(derived,run.quest)||entity(run.quest)?.name||run.quest);
  }));
  // Only an issue names who it is going to. Everything after that — progress, completion, a
  // failure — belongs to whoever is already carrying the quest, so the beat is marked on them.
  const questAction=beatEvents.find(event=>String(event.type).startsWith("quest_")&&event.type!=="quest_part"),
    questBeat=questAction
    ?{quest:questAction.source,name:entity(questAction.source)?.name||"",type:questAction.type,action:questAction.action||"",
      who:new Set([questAction.target,...(questAction.characters||[]),
        ...(derived.quests.find(run=>run.quest===questAction.source)?.holders||[])].filter(Boolean))}
    :null;
  const locView=buildLocationView(derived,visibleIds);lastLocationView=locView;
  // A system acting this beat has to be on screen for it, even when it normally sits folded
  // inside a bigger one.
  const actionAncestors=new Set();
  if(actionSystem){let cursor=derived.systemParents.find(link=>link.child===actionSystem)?.parent;while(cursor&&!actionAncestors.has(cursor)){actionAncestors.add(cursor);cursor=derived.systemParents.find(link=>link.child===cursor)?.parent;}}
  actionAncestors.forEach(id=>autoOpenSystems.add(id));
  const sysView=buildSystemView(derived,revealedSystems,autoOpenSystems);lastSystemView=sysView;
  [...expandedSystems].forEach(id=>{if(!sysView.expanded.has(id))expandedSystems.delete(id);});
  [...expandedLocations].forEach(id=>{if(!locView.expanded.has(id))expandedLocations.delete(id);});
  if(collapsingLocationId&&!locView.expanded.has(collapsingLocationId))collapsingLocationId=null;
  // Whoever the beat is about has to be on screen for it, even when they normally stand folded
  // inside the figure they were picked out of.
  const beatPeople=new Set([...beatEvents,...holdingEvents].flatMap(event=>[event.source,event.target,...(event.characters||[]),...(event.mentions||[])]).filter(Boolean)),
    openCrowds=new Set();
  beatPeople.forEach(id=>{let cursor=crowdParentOf(id,derived);while(cursor&&!openCrowds.has(cursor)){openCrowds.add(cursor);cursor=crowdParentOf(cursor,derived);}});
  const crowdView=buildCrowdView(derived,visibleIds,openCrowds);lastCrowdView=crowdView;
  [...expandedCrowds].forEach(id=>{if(!crowdView.expanded.has(id))expandedCrowds.delete(id);});
  const renderIds=new Set([...visibleIds].filter(id=>{const kind=entity(id)?.kind;if(kind==="system"||kind==="quest")return false;if(kind==="character")return crowdView.rendered.has(id);return kind!=="location"||locView.rendered.has(id);}));
  sysView.rendered.forEach(id=>renderIds.add(id));
  const visible=data.entities.filter(item=>renderIds.has(item.id));
  const resolveLocationId=id=>entity(id)?.kind==="location"?(locView.anchorOf.get(id)||id):id;
  if(selectedId&&!renderIds.has(selectedId)&&!systemSatellites.some(item=>item.id===selectedId))selectedId=null;
  // A place that is folded into its parent, or a system swallowed by another, used to blink out
  // of existence while the new connection appeared somewhere else. Before its position is
  // forgotten, note where it was and what it went into, so it can be seen going there.
  // The pods for this action are worked out the same way the pod pass will work them out, so a
  // place that is about to become one is known before its old position is forgotten.
  const podsComing=new Set(eventPodIds(locView,beatEvents)),departing=[];
  [...physics.pos.keys()].filter(id=>!renderIds.has(id)).forEach(id=>{
    const kind=entity(id)?.kind,
      into=kind==="location"?locView.anchorOf.get(id)
        :kind==="system"?(sysView.anchorOf.get(id)||systemSatellites.find(item=>item.id===id)?.anchor)
        :null;
    if(into&&into!==id&&renderIds.has(into)){
      // If the place is about to be shown as a pod anyway, the pod itself travels from here —
      // one continuous move — instead of a ghost going in and a pod coming straight back out.
      if(kind==="location"&&podsComing.has(id))podOrigins.set(id,{...physics.pos.get(id)});
      else departing.push({id,kind,from:{...physics.pos.get(id)},into,radius:physics.radii.get(id)||20});
    }
    physics.pos.delete(id);physics.vel.delete(id);physics.bounds.delete(id);physics.calm.delete(id);
  });
  visible.forEach((item,index)=>ensurePos(item.id,()=>seedPosition(item,index,visible.length)));
  fitGraphToCount(visible.length);
  const positions=physics.pos;
  const glyphRadius=id=>locView.expanded.has(id)?9:locationGlyphRadius(id,locView),locationDistance=id=>locView.expanded.has(id)?74:glyphRadius(id)+58;
  physics.bounds.clear();physics.radii.clear();
  visible.forEach(item=>physics.radii.set(item.id,nodeRadiusFor(item,derived.states.get(item.id),locView,currentChapter,sysView)));
  // A spring shorter than the two nodes need to sit apart fights the separation force forever,
  // which is what made the whole graph shiver. Every rest length clears both shapes.
  const restLength=(a,b,desired)=>Math.max(desired,(physics.radii.get(a)||24)+(physics.radii.get(b)||24)+SEPARATION_GAP+8);
  const springs=new Map(),addSpring=(a,b,desired,strength)=>{if(!a||!b||a===b||!renderIds.has(a)||!renderIds.has(b))return;const length=restLength(a,b,desired),key=a<b?`${a}|${b}`:`${b}|${a}`,existing=springs.get(key);if(existing){existing.length=Math.min(existing.length,length);existing.strength=Math.max(existing.strength,strength);return;}springs.set(key,{a,b,length,strength});};
  // Everything that orbits a hub — members of an organisation, everyone standing in a place, the
  // children of an opened place — is collected first so the ring can be widened to fit the crowd.
  // Eighteen people cannot all sit 90 units from one place: they end up pressed together, and the
  // contact solver shoves them apart again every frame, which never stops moving.
  const hubLinks=[],hubMembers=new Map();
  const queueHubLink=(member,hub,desired,strength)=>{
    if(!member||!hub||member===hub||!renderIds.has(member)||!renderIds.has(hub))return;
    hubLinks.push({member,hub,desired,strength});
    if(!hubMembers.has(hub))hubMembers.set(hub,new Set());
    hubMembers.get(hub).add(member);
  };
  derived.memberships.forEach(m=>queueHubLink(m.character,m.organization,105,.022));
  derived.organizationLocations.forEach(link=>queueHubLink(link.organization,resolveLocationId(link.location),locationDistance(resolveLocationId(link.location)),.032));
  derived.residences.forEach(link=>queueHubLink(link.character,resolveLocationId(link.location),locationDistance(resolveLocationId(link.location)),.04));
  [...derived.locations.values()].forEach(visit=>queueHubLink(visit.character,resolveLocationId(visit.location),locationDistance(resolveLocationId(visit.location)),.047));
  locView.rendered.forEach(id=>{if(!locView.expanded.has(id))return;(locView.children.get(id)||[]).forEach(kid=>queueHubLink(kid,id,86+glyphRadius(kid),.14));});
  const hubRing=new Map();
  hubMembers.forEach((members,hub)=>{
    if(members.size<2)return hubRing.set(hub,0);
    let circumference=0;members.forEach(id=>{circumference+=2*(physics.radii.get(id)||24)+SEPARATION_GAP;});
    hubRing.set(hub,circumference/(2*Math.PI));
  });
  hubLinks.forEach(link=>addSpring(link.member,link.hub,Math.max(link.desired,hubRing.get(link.hub)||0),link.strength));
  derived.systemHosts.forEach(link=>addSpring(link.system,link.host,120,.05));
  derived.systemLocations.forEach(link=>{if(focusSystems.has(link.system))addSpring(link.system,resolveLocationId(link.location),120,.03);});
  sysView.rendered.forEach(id=>{if(!sysView.expanded.has(id))return;(sysView.children.get(id)||[]).forEach(kid=>addSpring(kid,id,104,.12));});
  crowdView.rendered.forEach(id=>{if(!crowdView.expanded.has(id))return;(crowdView.children.get(id)||[]).forEach(kid=>addSpring(kid,id,96,.12));});
  derived.identityParents.forEach(link=>addSpring(link.child,link.parent,68,.09));
  [...derived.relations.keys(),...derived.awareness.keys()].forEach(key=>{const [a,b]=key.split("|");addSpring(a,b,150,.02);});
  physics.edges=[...springs.values()];
  nodeEls=new Map(); labelEls=new Map(); edgeUpdaters=[]; hoverId=null; departingGhosts=[]; questPulses=[]; physics.alpha=1;
  physics.degree.clear();physics.edges.forEach(edge=>{physics.degree.set(edge.a,(physics.degree.get(edge.a)||0)+1);physics.degree.set(edge.b,(physics.degree.get(edge.b)||0)+1);});
  graph.replaceChildren(); const defs=svgEl("defs"); Object.entries(COLORS).forEach(([type,color])=>{const marker=svgEl("marker",{id:`arrow-${type}`,viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:6,markerHeight:6,orient:"auto-start-reverse"});marker.appendChild(svgEl("path",{d:"M 0 0 L 10 5 L 0 10 z",fill:color}));defs.appendChild(marker);});graph.appendChild(defs);
  viewportGroup=svgEl("g",{class:`graph-viewport${currentEvent?" has-action-focus":""}${selectedId?" has-selection-focus":""}`});
  const edgeLayer=svgEl("g"),departLayer=svgEl("g",{class:"node-depart-layer"}),satelliteLayer=svgEl("g",{class:"system-satellite-layer"}),conversationLayer=svgEl("g",{class:"conversation-layer"}),nodeLayer=svgEl("g"),labelLayer=svgEl("g",{class:"node-label-layer"}),podLayer=svgEl("g",{class:"location-pod-layer"});activeEdgeLayer=svgEl("g",{class:"active-edge-layer"});viewportGroup.append(edgeLayer,departLayer,nodeLayer,activeEdgeLayer,satelliteLayer,conversationLayer,labelLayer,podLayer);graph.appendChild(viewportGroup);applyViewTransform();
  const layerFor=className=>/newly-revealed-edge/.test(String(className))?activeEdgeLayer:edgeLayer;
  // While an action pops a hidden place out of its parent, links point at the pod itself, so the
  // line sits on the place the reader is actually being shown and rides back in as it retracts.
  const podIds=syncPodTransitions(locView,beatEvents,derived),podSet=new Set([...podIds,...retiringPodIds]);
  physics.podPos.clear();
  podSet.forEach(id=>{const base=positions.get(locView.anchorOf.get(id));if(base)physics.podPos.set(id,{x:base.x,y:base.y});});
  const edgeLocationId=id=>entity(id)?.kind==="character"?(crowdView.anchorOf.get(id)||id):entity(id)?.kind!=="location"?id:(podSet.has(id)?id:(locView.anchorOf.get(id)||id));
  edgeIndex=[];
  const noteEdge=(a,b,chapter,note)=>{if(a&&b&&a!==b&&chapter)edgeIndex.push({a,b,chapter:Number(chapter),note});};
  const straightEdge=(a,b,className,dataA,dataB)=>{if(!a||!b||a===b)return null;const aPos=pointFor(a),bPos=pointFor(b);if(!aPos||!bPos)return null;const muted=locView.expanded.has(a)||locView.expanded.has(b),element=svgEl("line",{x1:aPos.x,y1:aPos.y,x2:bPos.x,y2:bPos.y,class:`${className}${muted?" opened-location-edge":""}`,"data-a":dataA,"data-b":dataB});layerFor(element.getAttribute("class")).appendChild(element);edgeUpdaters.push(()=>{const p1=pointFor(a),p2=pointFor(b);if(!p1||!p2)return;element.setAttribute("x1",p1.x);element.setAttribute("y1",p1.y);element.setAttribute("x2",p2.x);element.setAttribute("y2",p2.y);});return element;};
  // Having met is what lasts from a talk. It is not painted on the whole graph — in a full cast
  // everybody has met everybody — but when somebody is picked out, who they know is the question
  // being asked, so their acquaintances are drawn.
  const pairKeys=new Set([...derived.relations.keys(),...derived.awareness.keys(),...derived.meetings.keys()]);
  pairKeys.forEach((key,index)=>{const [aId,bId]=key.split("|"),aPos=positions.get(aId),bPos=positions.get(bId);if(!aPos||!bPos)return;const history=derived.relations.get(key)||[],met=derived.meetings.get(key),aware=derived.awareness.get(key),type=history.length?String(history.at(-1).value).toLowerCase():"neutral";let element;
    const newPair=beatEvents.some(event=>["awareness","relationship"].includes(event.type)&&pairKey(event.source,event.target)===key),edgeClass=`edge relation-edge${newPair?" newly-revealed-edge":""}`;
    if(aware&&!met){const ar=radius(derived.states.get(aId))+12,br=radius(derived.states.get(bId))+12,grad=createGradient(defs,`grad-a-${index}`,history,currentChapter),curve=(p1,p2)=>{const dx=p2.x-p1.x,dy=p2.y-p1.y,d=Math.max(1,Math.hypot(dx,dy)),x1=p1.x+dx/d*ar,y1=p1.y+dy/d*ar,x2=p2.x-dx/d*br,y2=p2.y-dy/d*br,cx=(x1+x2)/2-dy/d*16,cy=(y1+y2)/2+dx/d*16;return {x1,y1,x2,y2,cx,cy};},start=curve(aPos,bPos);
      element=svgEl("path",{d:`M ${start.x1} ${start.y1} Q ${start.cx} ${start.cy} ${start.x2} ${start.y2}`,class:edgeClass,stroke:grad.url,"data-a":aId,"data-b":bId});if(aware.aToB)element.setAttribute("marker-end",`url(#arrow-${type in COLORS?type:"neutral"})`);if(aware.bToA)element.setAttribute("marker-start",`url(#arrow-${type in COLORS?type:"neutral"})`);
      edgeUpdaters.push(()=>{const p1=positions.get(aId),p2=positions.get(bId);if(!p1||!p2)return;const c=curve(p1,p2);element.setAttribute("d",`M ${c.x1} ${c.y1} Q ${c.cx} ${c.cy} ${c.x2} ${c.y2}`);if(grad.el){grad.el.setAttribute("x1",c.x1);grad.el.setAttribute("y1",c.y1);grad.el.setAttribute("x2",c.x2);grad.el.setAttribute("y2",c.y2);}});
    } else if(!history.length&&met){
      // Met, with nothing said yet about how they stand: neutral, which is a standing fact and
      // stays drawn, rather than a line that only appears while somebody is picked out.
      element=svgEl("line",{x1:aPos.x,y1:aPos.y,x2:bPos.x,y2:bPos.y,class:`${edgeClass} met-edge`,stroke:COLORS.neutral,"data-a":aId,"data-b":bId});
      edgeUpdaters.push(()=>{const p1=positions.get(aId),p2=positions.get(bId);if(!p1||!p2)return;element.setAttribute("x1",p1.x);element.setAttribute("y1",p1.y);element.setAttribute("x2",p2.x);element.setAttribute("y2",p2.y);});
    } else if(history.length){const grad=createGradient(defs,`grad-r-${index}`,history,currentChapter);element=svgEl("line",{x1:aPos.x,y1:aPos.y,x2:bPos.x,y2:bPos.y,class:edgeClass,stroke:grad.url,"data-a":aId,"data-b":bId});
      edgeUpdaters.push(()=>{const p1=positions.get(aId),p2=positions.get(bId);if(!p1||!p2)return;element.setAttribute("x1",p1.x);element.setAttribute("y1",p1.y);element.setAttribute("x2",p2.x);element.setAttribute("y2",p2.y);if(grad.el){grad.el.setAttribute("x1",p1.x);grad.el.setAttribute("y1",p1.y);grad.el.setAttribute("x2",p2.x);grad.el.setAttribute("y2",p2.y);}});
    }
    const lastRelation=history.at(-1);
    noteEdge(aId,bId,lastRelation?.chapter??met?.chapter??aware?.from,lastRelation?`Relationship became ${String(lastRelation.value).toLowerCase()}`:met?"Met":"Became aware of each other");
    if(element)layerFor(element.getAttribute("class")).appendChild(element);
  });
  // A connection that has started but not finished is drawn as a line still being made, and says
  // so when it is hovered, rather than pretending the two are already joined.
  const forming=link=>link?.pending?" forming-edge":"",
    formingNote=link=>link?.pending?` · still connecting since chapter ${link.since||link.from}`:"";
  derived.memberships.forEach(m=>{noteEdge(m.character,m.organization,m.from,`${m.role}${formingNote(m)}`);return straightEdge(m.character,m.organization,`edge membership-edge${forming(m)}${beatDoes("membership",event=>event.source===m.character&&event.target===m.organization)?" newly-revealed-edge":""}`,m.character,m.organization);});
  // Location links are re-pointed at the deepest place the reader can currently see, so a
  // collapsed realm inherits every connection of the places folded inside it.
  const locationEdgeSeen=new Set(),locationEdge=(from,to,baseClass,active,chapter,note)=>{const target=edgeLocationId(to);if(!target||from===target)return;noteEdge(from,target,chapter,note);const key=`${baseClass}|${from}|${target}`;if(locationEdgeSeen.has(key)&&!active)return;locationEdgeSeen.add(key);straightEdge(from,target,`edge ${baseClass}${active?" newly-revealed-edge":""}`,from,target);};
  derived.organizationLocations.forEach(link=>locationEdge(link.organization,link.location,`organization-location-edge${forming(link)}`,beatDoes("organization_location",event=>event.source===link.organization&&event.location===link.location)||beatEvents.some(event=>event.location===link.organization&&eventBranchId(event,derived)===link.location),link.from,`${link.role} based here${formingNote(link)}`));
  derived.residences.forEach(link=>locationEdge(link.character,link.location,`residence-edge${forming(link)}`,beatDoes("residency",event=>event.source===link.character&&event.location===link.location),link.from,`${link.role} here${formingNote(link)}`));
  derived.locations.forEach((visit,character)=>locationEdge(character,visit.location,`location-edge${forming(visit)}`,beatDoes("movement",event=>locationCharacterIds(event).includes(character)&&(event.location===visit.location||event.location===visit.organization)),visit.chapter,visit.pending?`On the way here since chapter ${visit.since||visit.chapter}`:"Travelled here"));
  // Opened, a figure and the people picked out of it were joined by nothing at all, so they read
  // as strangers standing near each other. Closed, both ends resolve to the figure and no line is
  // drawn, which is right: there is only one thing there to look at.
  derived.crowds.forEach(link=>{const child=edgeLocationId(link.child),parent=edgeLocationId(link.parent);if(!child||!parent||child===parent)return;noteEdge(child,parent,link.from,`One of them${formingNote(link)}`);straightEdge(child,parent,`edge crowd-edge${forming(link)}${beatDoes("part_of",event=>event.source===link.child&&event.target===link.parent)?" newly-revealed-edge":""}`,child,parent);});
  derived.locationParents.forEach(link=>{const child=edgeLocationId(link.child),parent=edgeLocationId(link.parent);if(!child||!parent||child===parent)return;noteEdge(child,parent,link.from,`Sits inside${formingNote(link)}`);straightEdge(child,parent,`edge hierarchy-edge${forming(link)}${beatDoes("location_parent",event=>event.source===link.child&&event.location===link.parent)?" newly-revealed-edge":""}`,child,parent);});
  // A conversation is one thing that happened between several people, so three or more of them
  // meet at a marker joined to each — six lines between four people says nothing about them
  // being in the same room. It shows while its action plays, and whenever anyone who was in it
  // is selected, so it can still be found once the slider has moved on.
  physics.hubPos.clear();
  derived.conversations.filter(convo=>beatEvents.some(event=>event.id===convo.id)||holdingIds.has(convo.id)||(selectedId&&convo.talkers.includes(selectedId)&&convo.chapter===currentChapter)).forEach(convo=>{
    // A place that is folded into its parent speaks through the parent it is folded into, rather
    // than dropping out of the conversation entirely.
    const seen=new Set(),talkers=convo.talkers.map(edgeLocationId).filter(id=>{
      if(!id||seen.has(id)||!(renderIds.has(id)||podSet.has(id)))return false;
      seen.add(id);return true;
    });
    if(talkers.length<2)return;
    const live=beatEvents.some(event=>event.id===convo.id),held=holdingIds.has(convo.id),edgeClass=`edge conversation-edge${live?" newly-revealed-edge":""}${held?" holding-edge":""}`;
    if(talkers.length===2){noteEdge(talkers[0],talkers[1],convo.chapter,"In conversation");straightEdge(talkers[0],talkers[1],edgeClass,talkers[0],talkers[1]);return;}
    const hubId=`conversation:${convo.id}`,centre=()=>{const points=talkers.map(pointFor).filter(Boolean);return points.length?{x:points.reduce((sum,point)=>sum+point.x,0)/points.length,y:points.reduce((sum,point)=>sum+point.y,0)/points.length}:null;};
    const start=centre();if(!start)return;
    physics.hubPos.set(hubId,start);
    const hub=svgEl("g",{class:`conversation-hub${live?" conversation-hub-live":""}${held?" conversation-hub-held":""}`,"data-id":hubId});
    hub.append(svgEl("circle",{cx:0,cy:0,r:14,class:"conversation-hub-ring"}));
    const count=svgEl("text",{x:0,y:3.8,class:"conversation-hub-count"});count.textContent=String(talkers.length);hub.appendChild(count);
    conversationLayer.appendChild(hub);
    const place=()=>{const point=centre();if(!point)return;physics.hubPos.set(hubId,point);hub.setAttribute("transform",`translate(${point.x.toFixed(2)},${point.y.toFixed(2)})`);};
    place();edgeUpdaters.push(place);
    talkers.forEach(id=>{noteEdge(id,hubId,convo.chapter,convo.description||"In this conversation");straightEdge(id,hubId,edgeClass,id,hubId);});
  });
  // Plenty of actions name a place without being a movement — a meeting, a fight, a note. While
  // such an action is showing, tie everyone it involves to the place it names.
  // Being spoken of is drawn as a reference, not a presence: a thin line from whoever spoke to
  // whatever they spoke of. Once an action has spoken of somebody the line stays, faint, for the
  // rest of the reading — a name the story has raised does not stop having been raised — and it
  // comes up to full strength while the action plays, while it is still holding, or while either
  // end is picked out in the chapter it was spoken in.
  // Several actions naming the same pair share one line, so a name spoken of every other chapter
  // is drawn once rather than stacked, while each of those chapters still leaves its own note.
  const mentionLines=new Map();
  volumeApplied.filter(event=>(event.mentions||[]).length).forEach(event=>{
    const speaker=edgeLocationId(event.source),
      live=beatEvents.some(item=>item.id===event.id)||holdingIds.has(event.id),
      picked=Boolean(selectedId)&&event.chapter===currentChapter&&(event.source===selectedId||event.mentions.includes(selectedId));
    event.mentions.forEach(id=>{
      const spoken=edgeLocationId(id);
      if(!speaker||!spoken||speaker===spoken)return;
      noteEdge(speaker,spoken,event.chapter,`Spoken of, not present${personasOf(event).get(event.source)?` — by ${personasOf(event).get(event.source)}`:""}`);
      const key=`${speaker}|${spoken}`,held=mentionLines.get(key);
      if(held){held.live=held.live||live;held.picked=held.picked||picked;}
      else mentionLines.set(key,{speaker,spoken,live,picked});
    });
  });
  mentionLines.forEach(({speaker,spoken,live,picked})=>{
    straightEdge(speaker,spoken,`edge mention-edge${live||picked?"":" settled-mention-edge"}${live?" newly-revealed-edge":""}`,speaker,spoken);
  });
  beatEvents.filter(event=>{
    const where=entity(event.location)?.kind;
    if(!event.location||!["location","organization"].includes(where))return false;
    if(["residency","organization_location","location_parent"].includes(event.type))return false;
    return where==="organization"||event.type!=="movement";
  }).forEach(event=>{
    // Inside an organization, everyone in it is tied to the organization itself, because that is
    // the where the action names. Which of its branches is meant is said by that branch's own line
    // lighting up rather than by putting everybody on the place.
    const group=entity(event.location)?.kind==="organization"?entity(event.location):null,branch=eventBranchId(event,derived),place=edgeLocationId(event.location),
      note=group?`Here for this action — ${group.name}${branch?` · ${entity(branch)?.name||branch}`:""}`:"Here for this action";
    locationCharacterIds(event).forEach(who=>{noteEdge(who,place,event.chapter,note);straightEdge(who,place,"edge location-edge event-place-edge newly-revealed-edge",who,place);});
  });
  // On the beat a quest is handed over, draw the handing over: from whoever issued it to whoever
  // took it. It lasts only for that action, like the quest notice itself.
  if(questBeat&&["quest_issue","quest_end"].includes(questBeat.type)&&questBeat.action!=="withdraw"){
    const issuer=entity(questBeat.quest)?.issuer,
      // An issue runs from the one who set it to the one who took it; a settling runs back.
      settling=questBeat.type==="quest_end",
      tone=settling?(questBeat.action==="fail"?"quest-fail-edge":"quest-done-edge"):"quest-issue-edge";
    if(issuer)questBeat.who.forEach(holder=>{
      if(!positions.get(issuer)||!positions.get(holder))return;
      straightEdge(issuer,holder,`edge ${tone} newly-revealed-edge`,issuer,holder);
      // A mote runs down the line from the system that set the quest to whoever took it, so the
      // issuing is something seen happening rather than a mark left behind.
      const pulse=svgEl("g",{class:`quest-pulse${settling?` ${tone}-pulse`:""}`,"aria-hidden":"true"});
      pulse.append(svgEl("circle",{cx:0,cy:0,r:7,class:"quest-pulse-halo"}),svgEl("circle",{cx:0,cy:0,r:3.4,class:"quest-pulse-core"}));
      conversationLayer.appendChild(pulse);
      questPulses.push({el:pulse,from:settling?holder:issuer,to:settling?issuer:holder,start:performance.now(),duration:820});
    });
  }
  derived.systemHosts.forEach(link=>{noteEdge(link.system,link.host,link.from,`${link.role} of this system${formingNote(link)}`);straightEdge(link.system,link.host,`edge system-host-edge${forming(link)}${beatDoes("system_host",event=>event.source===link.system&&event.target===link.host)?" newly-revealed-edge":""}`,link.system,link.host);});
  derived.systemLocations.forEach(link=>{if(!focusSystems.has(link.system))return;const place=edgeLocationId(link.location);noteEdge(link.system,place,link.from,`${link.role} here${formingNote(link)}`);straightEdge(link.system,place,`edge${forming(link)} system-location-edge${beatDoes("system_location",event=>event.source===link.system&&event.location===link.location)?" newly-revealed-edge":""}`,link.system,place);});
  derived.systemParents.forEach(link=>{noteEdge(link.child,link.parent,link.from,`Subsystem of${formingNote(link)}`);straightEdge(link.child,link.parent,`edge system-parent-edge${forming(link)}${beatDoes("system_parent",event=>event.source===link.child&&event.target===link.parent)?" newly-revealed-edge":""}`,link.child,link.parent);});
  derived.identityParents.forEach(link=>{noteEdge(link.child,link.parent,link.from,`${link.relation}${formingNote(link)}`);return straightEdge(link.child,link.parent,`edge identity-edge${forming(link)}${beatDoes("identity_parent",event=>event.source===link.child&&event.target===link.parent)?" newly-revealed-edge":""}`,link.child,link.parent);});
  // A quest is a record, not a node, so an action about one names nothing that is on the graph:
  // without this the whole graph dimmed for it and nothing lit up at all. What is happening is
  // happening to whoever carries the quest and to whoever set it.
  const questActive=[...beatEvents,...holdingEvents].filter(event=>String(event.type).startsWith("quest_")).flatMap(event=>
    [entity(event.source)?.issuer,...(derived.quests.find(run=>run.quest===event.source)?.holders||[])]);
  const activeIds=new Set([...beatEvents,...holdingEvents].flatMap(event=>[event.source,event.target,event.location,eventBranchId(event,derived),...(event.characters||[])]).concat(questActive).filter(Boolean).map(edgeLocationId));
  // Being spoken of is part of what is happening — the reader is being told about somebody — but
  // it is not being there, so it is marked its own way rather than made to look like a presence.
  // Somebody both in it and spoken of in it is simply in it.
  const spokenIds=new Set([...beatEvents,...holdingEvents].flatMap(event=>event.mentions||[]).filter(Boolean).map(edgeLocationId).filter(id=>!activeIds.has(id)));
  // Two shapes that sit comfortably apart at rest can still end up close enough that the line
  // between them is a few pixels of nothing. While an action is about them they ask for more room,
  // through the same easing as every other movement, so they drift apart rather than jump.
  const inPlay=new Set([...activeIds,...spokenIds]),spreadSignature=[...inPlay].sort().join(",");
  physics.spread.clear();
  if(inPlay.size>1)inPlay.forEach(id=>physics.spread.set(id,ACTION_ROOM));
  if(spreadSignature!==lastSpreadSignature){lastSpreadSignature=spreadSignature;if(physics.spread.size)physics.alpha=Math.max(physics.alpha,ALPHA_CONTACT);}
  // Nothing on the graph belongs to this beat: dimming everything would leave the reader looking
  // at a dark graph wondering what happened.
  if(!activeIds.size&&!spokenIds.size)viewportGroup.setAttribute("class",String(viewportGroup.getAttribute("class")).replace(" has-action-focus",""));
  const retractingIds=collapsingLocationId?new Set([...renderedSubtree(collapsingLocationId,locView)]):new Set();
  visible.forEach(item=>{const state=derived.states.get(item.id),shownName=state.displayName||item.name,pos=positions.get(item.id),mentionedOnly=item.kind!=="quest"&&state.mentioned!==null&&(state.appeared===null||state.appeared>currentChapter),newlyRevealed=!previousVisibleIds.has(item.id),eventActive=activeIds.has(item.id),eventSpoken=spokenIds.has(item.id),chapterChanged=chapterChangedIds.has(item.id),cultivationReveal=beatDoes("cultivation",event=>event.source===item.id),priorCultivationState=cultivationReveal?priorCultivationDerived?.states.get(item.id):null,priorCultivationLevel=cultivationReveal?(priorCultivationState?.level||0):(state.level||0),openedLocation=((item.kind==="location"||item.kind==="organization")&&locView.expanded.has(item.id))||(item.kind==="system"&&sysView.expanded.has(item.id)),emerging=(item.kind==="location"||item.kind==="system"||item.kind==="organization")&&emergingLocations.has(item.id),retracting=retractingIds.has(item.id)||item.id===collapsingLocationId,group=svgEl("g",{class:`node ${item.kind}${item.category?` category-${item.category}`:""}${item.kind==="system"&&isSpecialGrade(state.grade)?` system-${String(state.grade).trim().toLowerCase()}`:""}${mentionedOnly?" mentioned-only":""}${newlyRevealed?" newly-revealed-node":""}${chapterChanged?" chapter-changed-node":""}${eventActive?" event-active-node":""}${eventSpoken?" event-spoken-node":""}${cultivationReveal?" cultivation-reveal":""}${openedLocation?" location-opened":""}${emerging?" location-emerging":""}${retracting?" location-retracting":""}`,"data-id":item.id,role:"button",tabindex:0,"aria-label":eventSpoken?`${shownName}, spoken of here`:mentionedOnly?`${shownName}, mentioned but not appeared`:shownName,transform:`translate(${pos.x},${pos.y})`});let labelY=item.kind==="character"?5:58,locationShell=null,rankLabel=null,questNotice=null,personaNotice=null;
    if(item.kind==="organization"){const holds=(locView.children.get(item.id)||[]).length;
      group.appendChild(svgEl("circle",{cx:0,cy:0,r:46,class:"node-hit-target"}));
      if(openedLocation){
        // Opened, it reads the same as any opened place: a dot with what it holds around it. It
        // stays an organization in every other way — its members and its branches are untouched.
        labelY=-28;locationShell=svgEl("g",{class:"location-shell"});
        locationShell.append(svgEl("circle",{cx:0,cy:0,r:18,class:"location-open-halo org-open-halo"}),svgEl("circle",{cx:0,cy:0,r:6.5,class:"location-open-dot org-open-dot"}));
        group.appendChild(locationShell);
        group.setAttribute("aria-label",`${shownName}, opened — ${holds} place${holds===1?"":"s"} inside, activate to close`);
      }else{
        const points=Array.from({length:6},(_,i)=>{const angle=Math.PI/3*i-Math.PI/6;return `${39*Math.cos(angle)},${39*Math.sin(angle)}`}).join(" ");
        group.appendChild(svgEl("polygon",{points,class:"org-shape"}));
        if(holds){group.append(svgEl("circle",{cx:28,cy:-24,r:9.5,class:"location-child-badge org-child-badge"}));const badge=svgEl("text",{x:28,y:-20.6,class:"location-child-badge-text"});badge.textContent=String(holds);group.appendChild(badge);group.setAttribute("aria-label",`${shownName}, contains ${holds} place${holds===1?"":"s"} — activate twice to open`);}
      }
    }else if(item.kind==="system"){const opened=sysView.expanded.has(item.id),childCount=(sysView.children.get(item.id)||[]).length,r=systemGlyphRadius(state),
        rankMoved=beatDoes("system_rank",event=>event.source===item.id);
      group.appendChild(svgEl("circle",{cx:0,cy:0,r:46,class:"node-hit-target"}));
      locationShell=svgEl("g",{class:"location-shell"});
      if(opened){labelY=-28;locationShell.append(svgEl("circle",{cx:0,cy:0,r:18,class:"system-open-halo"}),svgEl("circle",{cx:0,cy:0,r:6.5,class:"system-open-dot"}));
      }else{labelY=-r-14;
        const points=(size,rot=0)=>Array.from({length:4},(_,i)=>{const angle=Math.PI/2*i+rot;return `${size*Math.cos(angle)},${size*Math.sin(angle)}`}).join(" ");
        locationShell.append(svgEl("polygon",{points:points(r),class:"system-shape"}),svgEl("polygon",{points:points(r*.62),class:"system-shape-inner"}));
        // A grade is one to three characters, which is exactly what fits in the middle of the
        // diamond; the named grades get their own colour instead of a letter treatment.
        if(state.grade){const grade=svgEl("text",{x:0,y:isSpecialGrade(state.grade)?3:5,class:`system-grade${isSpecialGrade(state.grade)?` system-grade-special grade-len-${String(state.grade).trim().length}`:""}`});grade.textContent=String(state.grade).trim().toUpperCase();locationShell.appendChild(grade);}
        else locationShell.appendChild(svgEl("circle",{cx:0,cy:0,r:r*.17,class:"system-core"}));
        // The number gets its own pip under the diamond; the two move independently.
        if(Number.isFinite(Number(state.authority))){locationShell.append(svgEl("circle",{cx:0,cy:r-2,r:10,class:"system-authority-pip"}));const authority=svgEl("text",{x:0,y:r+1.6,class:"system-authority-text"});authority.textContent=String(state.authority);locationShell.appendChild(authority);}
        if(rankMoved){
          locationShell.appendChild(svgEl("polygon",{points:points(r+9),class:"system-rank-pulse"}));
          const moves=[];
          if(String(state.previousGrade??"")!==String(state.grade??""))moves.push(`${rankWord(state.previousGrade)} → ${rankWord(state.grade)}`);
          if(String(state.previousAuthority??"")!==String(state.authority??""))moves.push(`authority ${rankWord(state.previousAuthority)} → ${rankWord(state.authority)}`);
          // Losing a number counts as falling, the same as a smaller one would.
          const before=Number(state.previousAuthority),now=Number(state.authority),
            fell=Number.isFinite(before)&&(!Number.isFinite(now)||now<before);
          // The movement is written under the diamond, clear of the system's own name above it,
          // and it goes in the label layer so no other node can be drawn over it.
          if(moves.length)rankLabel={text:moves.join(" · "),y:r+(Number.isFinite(now)?26:19),tone:fell?"rank-fell":"rank-rose"};
        }
        if(childCount){locationShell.append(svgEl("circle",{cx:r-6,cy:-r+6,r:9.5,class:"system-child-badge"}));const badge=svgEl("text",{x:r-6,y:-r+9.4,class:"location-child-badge-text system-child-badge-text"});badge.textContent=String(childCount);locationShell.appendChild(badge);}
      }
      group.appendChild(locationShell);
    }else if(item.kind==="location"){const r=locationGlyphRadius(item.id,locView),childCount=(locView.children.get(item.id)||[]).length,inGroup=heldByGroup(item.id,derived);
      group.appendChild(svgEl("circle",{cx:0,cy:0,r:Math.max(38,r+16),class:"node-hit-target"}));
      locationShell=svgEl("g",{class:`location-shell${inGroup?" location-shell-held":""}`});
      if(openedLocation){labelY=-26;
        if(inGroup)locationShell.appendChild(svgEl("polygon",{points:hexPoints(26),class:"location-in-group"}));
        locationShell.append(svgEl("circle",{cx:0,cy:0,r:17,class:"location-open-halo"}),svgEl("circle",{cx:0,cy:0,r:6.5,class:"location-open-dot"}));group.setAttribute("aria-label",`${shownName}, opened — ${childCount} place${childCount===1?"":"s"} shown, activate to close`);
      }else{labelY=-r-13;
        if(inGroup)locationShell.appendChild(svgEl("polygon",{points:hexPoints(r+9),class:"location-in-group"}));
        locationShell.append(svgEl("path",{d:roundedSquarePath(r,r*.42),class:"location-glyph"}),svgEl("path",{d:roundedSquarePath(r*.44,r*.22),class:"location-glyph-core"}));
        if(childCount){locationShell.append(svgEl("circle",{cx:r-1,cy:-r+1,r:9.5,class:"location-child-badge"}));const badge=svgEl("text",{x:r-1,y:-r+4.4,class:"location-child-badge-text"});badge.textContent=String(childCount);locationShell.appendChild(badge);group.setAttribute("aria-label",`${shownName}${inGroup?`, inside ${entity(inGroup)?.name||inGroup}`:""}, contains ${childCount} place${childCount===1?"":"s"}`);}
      }
      group.appendChild(locationShell);
    }else{const appeared=state.appeared!==null&&state.appeared<=currentChapter,r=appeared?radius(state):20,inside=(crowdView.children.get(item.id)||[]).length,opened=crowdView.expanded.has(item.id);
      group.appendChild(svgEl("circle",{cx:0,cy:0,r:Math.max(44,r+22),class:"node-hit-target"}));
      // A figure that stands for several people, opened, is a ring with them around it — the same
      // reading a place gives when it is opened into what it holds.
      if(inside&&opened){group.append(svgEl("circle",{cx:0,cy:0,r:17,class:"crowd-open-halo"}),svgEl("circle",{cx:0,cy:0,r:6.5,class:"crowd-open-dot"}));labelY=-26;group.setAttribute("aria-label",`${shownName}, opened — ${inside} picked out of it, activate to close`);}
      if(beatPersonas.has(item.id))personaNotice={y:r+27,text:`really ${shownName}`};
      // What this character is carrying, and — for one beat — what just changed hands.
      const held=questHolders.get(item.id)||[];
      if(questBeat?.who.has(item.id)){
        const settled=questBeat.type==="quest_end",
          outcome=questBeat.action==="fail"?"failed":questBeat.action==="abandon"?"abandoned":questBeat.action==="reopen"?"reopened":"complete";
        questNotice={y:r+27,tone:settled?(outcome==="failed"?"quest-failed":outcome==="complete"?"quest-done":"quest-taken"):"quest-taken",
          text:questBeat.type==="quest_issue"?(questBeat.action==="withdraw"?`✕ ${questBeat.name}`:`⊕ ${questBeat.name}`)
            :settled?`${outcome==="failed"?"✕":outcome==="complete"?"✓":"⟲"} ${questBeat.name}`
            :`· ${questBeat.name}`};
      }if(inside&&opened){}else if(!appeared){group.append(svgEl("circle",{cx:0,cy:0,r:r+7,class:"ghost-ring"}),svgEl("circle",{cx:0,cy:0,r,class:`ghost-core ${`core-${genderClass(state.gender)}`}`}));}else{const lifeClass=`life-${statusClass(state.status)}`;group.append(svgEl("circle",{cx:0,cy:0,r:r+7,class:lifeClass}),svgEl("circle",{cx:0,cy:0,r,class:`core-${genderClass(state.gender)}`}));if(cultivationReveal)group.appendChild(svgEl("circle",{cx:0,cy:0,r:r+11,class:"cultivation-reveal-pulse"}));const ladder=trackLevels(state.track),segmentAngle=360/ladder.length;for(let seg=0;seg<ladder.length;seg++){const start=-88+seg*segmentAngle,isOn=state.level>seg,wasOn=priorCultivationLevel>seg,isChanged=cultivationReveal&&isOn!==wasOn,isGain=isChanged&&isOn;group.appendChild(svgEl("path",{d:arcPath(0,0,r+(isChanged?21:15),start,start+segmentAngle*.76),class:`${isOn?"corona-on":state.atLeast?"corona-unknown":"corona-off"}${isChanged?` cultivation-change-segment ${isGain?"cultivation-gain":"cultivation-loss"}`:""}`,...(isChanged?{pathLength:1,style:`--cultivation-delay:${Math.abs(seg-priorCultivationLevel)*55}ms`}:{})}));}if(cultivationReveal){const before=priorCultivationLevel?(priorCultivationState?.realm||priorCultivationState?.canonicalRealm||trackLevels(state.track)[priorCultivationLevel-1]):"Unrevealed",after=state.realm||state.canonicalRealm,changeLabel=svgEl("text",{x:0,y:-r-35,class:"cultivation-change-label"});changeLabel.textContent=currentEvent.initial===true&&!priorCultivationLevel?`Cultivation revealed: ${realmText(state,after)}`:before===after?realmText(state,after):`${before} → ${realmText(state,after)}`;group.appendChild(changeLabel);}const gems=Math.min(7,state.aliases.length),gemR=r+27;for(let i=0;i<gems;i++){const angle=Math.PI+(i+1)*Math.PI/(gems+1);group.appendChild(svgEl("polygon",{points:diamondPoints(Math.cos(angle)*gemR,Math.sin(angle)*gemR,4),class:"alias-gem"}));}}
      if(inside&&!opened){group.append(svgEl("circle",{cx:r-2,cy:-r+2,r:9.5,class:"crowd-child-badge"}));const badge=svgEl("text",{x:r-2,y:-r+5.4,class:"location-child-badge-text"});badge.textContent=String(inside);group.appendChild(badge);group.setAttribute("aria-label",`${shownName}, ${inside} picked out of it — activate twice to open`);}}
    // Labels live in their own layer above every shape, so a node can never be drawn over
    // another node's name, and so they can be culled independently when the graph gets dense.
    const labelGroup=svgEl("g",{class:`${group.getAttribute("class")} node-labels`,"data-id":item.id}),label=svgEl("text",{x:0,y:labelY,class:`node-label${item.kind==="location"?" location-region-label":""}${personaNotice?" worn-name":""}`});label.textContent=personaNotice?beatPersonas.get(item.id):shownName;labelGroup.appendChild(label);
    if(item.kind==="location"||item.kind==="system"){const tier=svgEl("text",{x:0,y:labelY-13,class:`location-tier-label${item.kind==="system"?" system-tier-label":""}`});tier.textContent=(item.kind==="system"||item.category?kindLabel(item):String(item.locationType||T("Place"))).toUpperCase();labelGroup.appendChild(tier);}
    if(rankLabel){const moved=svgEl("text",{x:0,y:rankLabel.y,class:`system-rank-label ${rankLabel.tone}`});moved.textContent=rankLabel.text;labelGroup.appendChild(moved);}
    if(questNotice){const notice=svgEl("text",{x:0,y:questNotice.y,class:`quest-notice ${questNotice.tone}`});notice.textContent=questNotice.text;labelGroup.appendChild(notice);}
    if(personaNotice){const worn=svgEl("text",{x:0,y:personaNotice.y,class:"persona-notice"});worn.textContent=personaNotice.text;labelGroup.appendChild(worn);}
    if(item.kind==="character"){
      // How many quests someone is carrying is worth knowing, but not worth painting on every
      // character for ever — with a dozen quests running that is all the graph becomes. It shows
      // on the one being looked at, and the tab carries the running total.
      const held=questHolders.get(item.id)||[];
      if(held.length&&selectedId===item.id){const r=state.appeared!==null&&state.appeared<=currentChapter?radius(state):20,
          x=r*.74,y=r*.74,mark=svgEl("g",{class:`quest-held${questBeat?.who.has(item.id)?" quest-held-active":""}`});
        mark.append(svgEl("circle",{cx:x,cy:y,r:9.5,class:"quest-held-pip"}));
        const count=svgEl("text",{x,y:y+3.4,class:"quest-held-count"});count.textContent=String(held.length);
        mark.appendChild(count);
        const hint=svgEl("title");hint.textContent=held.length===1?held[0]:`${held.length} quests: ${held.join(", ")}`;mark.appendChild(hint);
        group.appendChild(mark);}
    }
    if(mentionedOnly){const stateLabel=svgEl("text",{x:0,y:39,class:"node-state-label"});stateLabel.textContent="MENTIONED";labelGroup.appendChild(stateLabel);}
    labelLayer.appendChild(labelGroup);labelEls.set(item.id,{group:labelGroup,text:label,offset:labelY,kind:item.kind,tall:Boolean(rankLabel||questNotice||personaNotice),halfWidth:Math.min(150,Math.max(28,String(shownName).length*4.2)),halfHeight:9});
    const selectNode=()=>{cancelChapterSequence();if(item.kind==="character"&&(crowdView.children.get(item.id)||[]).length){activateCrowd(item.id);return;}if(item.kind==="location"||(locView.children.get(item.id)||[]).length){activateLocation(item.id);return;}if(item.kind==="system"){activateSystem(item.id);return;}locationPovId=null;selectedId=selectedId===item.id?null:item.id;setMobilePanel("info");renderAll();};
    // A character's name is drawn across the middle of its circle and lives in the layer above,
    // so the same gestures have to work from the label as from the shape — otherwise a press in
    // the middle of a node lands on the text and only the outer ring can start a drag.
    const bindGestures=target=>{
      target.addEventListener("pointerdown",event=>{if(event.button!==undefined&&event.button!==0)return;event.stopPropagation();physics.dragId=item.id;dragMoved=false;dragStartClient={x:event.clientX,y:event.clientY};const c=toContentPoint(event.clientX,event.clientY),p=positions.get(item.id);dragOffset={x:p.x-c.x,y:p.y-c.y};physics.vel.set(item.id,{x:0,y:0});group.classList.add("dragging");target.setPointerCapture(event.pointerId);});
      target.addEventListener("pointermove",event=>{if(physics.dragId!==item.id)return;const c=toContentPoint(event.clientX,event.clientY),p=positions.get(item.id);p.x=c.x+dragOffset.x;p.y=c.y+dragOffset.y;if(!dragMoved&&Math.hypot(event.clientX-dragStartClient.x,event.clientY-dragStartClient.y)>4)dragMoved=true;});
      const endDrag=event=>{if(physics.dragId!==item.id)return;physics.dragId=null;group.classList.remove("dragging");if(event.type==="pointerup"){if(dragMoved){const p=physics.pos.get(item.id);if(p)p.pinned=true;}else selectNode();}};
      target.addEventListener("pointerup",endDrag);target.addEventListener("pointercancel",endDrag);
      target.addEventListener("dblclick",event=>{event.stopPropagation();const p=physics.pos.get(item.id);if(p?.pinned){p.pinned=false;toast(`${item.name} released back into the layout`);}openProfile(item.id);});
      target.addEventListener("keydown",event=>{if(event.key!=="Enter"&&event.key!==" ")return;event.preventDefault();selectNode();});
      target.addEventListener("pointerenter",()=>setHoverNode(item.id));
      target.addEventListener("pointerleave",()=>setHoverNode(null));
    };
    // A glow can be mistaken for any other bright thing on a busy graph. A ring that keeps going
    // out cannot: it is the one mark on the graph that is still moving, so whoever the action is
    // about reads at a glance without counting shades of blue.
    if(eventActive||eventSpoken){const ringR=(physics.radii.get(item.id)||26)+7,ringClass=`action-focus-ring${eventSpoken?" spoken-focus-ring":""}`;group.append(svgEl("circle",{cx:0,cy:0,r:ringR,class:ringClass}),svgEl("circle",{cx:0,cy:0,r:ringR,class:`${ringClass} action-focus-ring-late`}));}
    bindGestures(group);bindGestures(labelGroup);
    nodeLayer.appendChild(group);nodeEls.set(item.id,group);
  });
  // Measure the names once they are all in the document. Guessing width from character count
  // under-read real text by about a third, which left the separation forces satisfied while
  // names still overlapped on screen. One pass after the loop keeps the layout thrash to one.
  // A system announcing a rank change reserves the whole strip — name above, movement below —
  // so nothing else is placed across it for that beat.
  labelEls.forEach((entry,id)=>{const box=(entry.tall?entry.group:entry.text).getBBox();if(!box.width)return;entry.halfWidth=box.width/2;entry.halfHeight=box.height/2;entry.offset=box.y+box.height/2;entry.box={ox:box.x+box.width/2,oy:entry.offset,hw:entry.halfWidth,hh:entry.halfHeight};physics.bounds.set(id,entry.box);});
  // Small, name-free markers unless the system they belong to is the one selected — a swallowed
  // system should be findable without competing with the systems still running.
  systemSatellites.forEach((satellite,index)=>{
    const anchorPoint=positions.get(satellite.anchor);if(!anchorPoint)return;
    const item=entity(satellite.id);if(!item)return;
    const named=selectedId===satellite.anchor||selectedId===satellite.id||sysView.expanded.has(satellite.anchor),
      angle=-Math.PI/2+(index-(systemSatellites.length-1)/2)*.5,distance=58,
      group=svgEl("g",{class:`system-satellite system-satellite-${satellite.mode}${selectedId===satellite.id?" satellite-selected":""}`,"data-id":satellite.id,role:"button",tabindex:0,"aria-label":`${item.name}, ${satellite.mode==="merged"?"merged away":"destroyed"} — open its history`});
    group.append(svgEl("circle",{cx:0,cy:0,r:13,class:"system-satellite-hit"}),svgEl("circle",{cx:0,cy:0,r:6,class:"system-satellite-mark"}));
    if(satellite.mode==="ended")group.append(svgEl("path",{d:"M -3.4 -3.4 L 3.4 3.4 M 3.4 -3.4 L -3.4 3.4",class:"system-satellite-cross"}));
    if(named){const label=svgEl("text",{x:0,y:-13,class:"system-satellite-label"});label.textContent=item.name;group.appendChild(label);}
    satelliteLayer.appendChild(group);
    const place=()=>{const base=positions.get(satellite.anchor);if(!base)return;const x=base.x+Math.cos(angle)*distance,y=base.y+Math.sin(angle)*distance;physics.hubPos.set(satellite.id,{x,y});group.setAttribute("transform",`translate(${x.toFixed(2)},${y.toFixed(2)})`);};
    place();edgeUpdaters.push(place);
    const open=()=>{cancelChapterSequence();selectedId=selectedId===satellite.id?satellite.anchor:satellite.id;setMobilePanel("info");renderAll();};
    group.addEventListener("pointerup",event=>{event.stopPropagation();open();});
    group.addEventListener("keydown",event=>{if(event.key!=="Enter"&&event.key!==" ")return;event.preventDefault();open();});
    noteEdge(satellite.id,satellite.anchor,satellite.from,satellite.mode==="merged"?"Merged into this system":satellite.reason||"Destroyed");
    straightEdge(satellite.id,satellite.anchor,`edge system-satellite-edge`,satellite.id,satellite.anchor);
  });
  renderLocationPods(locView,currentEvent,positions,podLayer,glyphRadius,podOrigins,activeIds,new Set(derived.locationParents.filter(link=>!link.pending&&entity(link.parent)?.kind==="organization").map(link=>link.child)));
  podOrigins=new Map();
  // Draw each departing node where it last stood, then let it travel into whatever took it in.
  departing.forEach(item=>{
    if(!positions.get(item.into))return;
    // The ghost is the node's own glyph, not a stand-in, so what travels is recognisably the
    // place or system that was standing there a moment ago.
    const ghost=svgEl("g",{class:`node-departing depart-${item.kind}`,"aria-hidden":"true"}),
      state=derived.states.get(item.id),
      radius=item.kind==="system"?systemGlyphRadius(state):locationGlyphRadius(item.id,locView),
      name=state?.displayName||entity(item.id)?.name||"";
    if(item.kind==="system")ghost.append(
      svgEl("polygon",{points:Array.from({length:4},(_,i)=>{const angle=Math.PI/2*i;return `${radius*Math.cos(angle)},${radius*Math.sin(angle)}`}).join(" "),class:"system-shape"}),
      svgEl("polygon",{points:Array.from({length:4},(_,i)=>{const angle=Math.PI/2*i;return `${radius*.62*Math.cos(angle)},${radius*.62*Math.sin(angle)}`}).join(" "),class:"system-shape-inner"}));
    else ghost.append(
      svgEl("path",{d:roundedSquarePath(radius,radius*.42),class:"location-glyph"}),
      svgEl("path",{d:roundedSquarePath(radius*.44,radius*.22),class:"location-glyph-core"}));
    if(name){const label=svgEl("text",{x:0,y:-radius-11,class:"depart-label"});label.textContent=name;ghost.appendChild(label);}
    ghost.style.transform=`translate(${item.from.x}px,${item.from.y}px)`;
    departLayer.appendChild(ghost);
    departingGhosts.push({el:ghost,from:item.from,into:item.into,start:performance.now(),duration:640});
  });
  applyGraphFocus(derived);
  updateLabelVisibility();
}

// A location that is folded away inside a collapsed parent still deserves a moment on
// screen when an action names it: it swells out of its visible ancestor as a round pod,
// then sinks back into that ancestor once the action moves on.
function eventPodIds(view,beatEvents,derived){
  // Everything in one moment comes out together, so the pods are gathered from all of its parts.
  // A group named as the where brings its branch out with it: "at Lex's Office" is no use if the
  // place it stands in is folded away inside Earth, so the branch itself comes out and is named.
  const named=[].concat(beatEvents||[]).filter(Boolean).flatMap(event=>[event.location,eventBranchId(event,derived),event.type==="location_parent"?event.source:null]).filter(Boolean).filter(id=>entity(id)?.kind==="location");
  return [...new Set(named)].filter(id=>view.present.has(id)&&!view.rendered.has(id)&&view.anchorOf.get(id));
}
// Decide which pods are coming out and which are sinking back BEFORE the links are drawn, so a
// link to a retracting pod stays attached and rides it home instead of snapping to the parent.
function syncPodTransitions(view,beatEvents,derived){
  const podIds=eventPodIds(view,beatEvents,derived),podKey=podIds.join("|");
  if(podKey!==activePodKey){
    const gone=activePodIds.filter(id=>!podIds.includes(id));
    activePodIds=podIds;activePodKey=podKey;
    if(gone.length){retiringPodIds=gone;clearTimeout(podRetireTimer);podRetireTimer=setTimeout(()=>{retiringPodIds=[];podRetireTimer=null;renderGraph();},POD_TRAVEL_MS);}
  }
  return podIds;
}
const POD_CLEARANCE=96;
function renderLocationPods(view,currentEvent,positions,layer,glyphRadius,origins=new Map(),liveIds=new Set(),heldIds=new Set()){
  const podIds=activePodIds;
  const placedPods=[];
  const draw=(id,retiring)=>{
    const anchor=view.anchorOf.get(id),anchorPos=anchor&&positions.get(anchor);if(!anchorPos)return;
    const item=entity(id);if(!item)return;
    // Park the pod in the emptiest direction around its ancestor, leaning upward, so it does
    // not land on top of whichever characters happen to be clustered nearby.
    const reach=glyphRadius(anchor)+112,spot=(()=>{let best={angle:-Math.PI/2,at:reach},bestScore=-Infinity;[reach,reach+64].forEach(at=>{for(let step=0;step<16;step++){const candidate=-Math.PI+step*(Math.PI/8),x=anchorPos.x+Math.cos(candidate)*at,y=anchorPos.y+Math.sin(candidate)*at;let score=(Math.sin(candidate)<0?90:0)-(at>reach?44:0),closest=Infinity;positions.forEach((point,other)=>{if(other===anchor)return;const away=Math.hypot(point.x-x,point.y-y);closest=Math.min(closest,away);score+=Math.min(170,away);});placedPods.forEach(point=>{const away=Math.hypot(point.x-x,point.y-y);closest=Math.min(closest,away*.7);score+=Math.min(170,away)*2.5;});
      // Whatever it would land nearest to decides first. Summing middling distances let a
      // direction that was roomy on average win over one shape sitting exactly where it goes.
      score+=Math.min(POD_CLEARANCE,closest)*22;
      if(score>bestScore){bestScore=score;best={angle:candidate,at};}}});return best;})(),angle=spot.angle,distance=spot.at,
      group=svgEl("g",{class:`location-pod${retiring?" pod-retracting":""}`,"data-id":id,role:"button",tabindex:0,"aria-label":`${item.name}, inside ${entity(anchor)?.name||anchor}`});
    const tether=svgEl("line",{class:"location-pod-tether"}),ring=svgEl("circle",{cx:0,cy:0,r:25,class:"location-pod-ring"}),core=svgEl("circle",{cx:0,cy:0,r:8,class:"location-pod-core"}),
      tier=svgEl("text",{x:0,y:-49,class:"location-pod-tier"}),label=svgEl("text",{x:0,y:-35,class:"location-pod-label"});
    tier.textContent=String(item.locationType||"Place").toUpperCase();label.textContent=item.name;
    const shell=svgEl("g",{class:"location-pod-shell"});
    if(heldIds.has(id))shell.appendChild(svgEl("polygon",{points:hexPoints(31),class:"location-in-group"}));
    shell.append(ring,core,tier,label);
    // A place popped out for an action is as much part of it as anybody standing there, so it
    // carries the same ring going out.
    if(liveIds.has(id)&&!retiring)shell.append(svgEl("circle",{cx:0,cy:0,r:32,class:"action-focus-ring"}),svgEl("circle",{cx:0,cy:0,r:32,class:"action-focus-ring action-focus-ring-late"}));
    group.append(shell);
    layer.append(tether,group);
    const bornAt=performance.now(),place=()=>{
      const base=positions.get(anchor);if(!base)return;
      const progress=Math.max(0,Math.min(1,(performance.now()-bornAt)/POD_TRAVEL_MS)),
        eased=retiring?1-progress**3:1-(1-progress)**3,
        target={x:base.x+Math.cos(angle)*distance,y:base.y+Math.sin(angle)*distance},
        // A pod normally grows out of its parent. One standing in for a node that was just
        // folded away sets off from where that node stood instead.
        origin=origins.get(id)||base,
        x=origin.x+(target.x-origin.x)*eased,y=origin.y+(target.y-origin.y)*eased;
      physics.podPos.set(id,{x,y});
      group.setAttribute("transform",`translate(${x.toFixed(2)},${y.toFixed(2)})`);
      tether.setAttribute("x1",base.x);tether.setAttribute("y1",base.y);tether.setAttribute("x2",x);tether.setAttribute("y2",y);
    };
    placedPods.push({x:anchorPos.x+Math.cos(angle)*distance,y:anchorPos.y+Math.sin(angle)*distance});
    place();edgeUpdaters.push(place);
    group.addEventListener("pointerup",event=>{event.stopPropagation();cancelChapterSequence();revealLocationPath(id);});
    group.addEventListener("keydown",event=>{if(event.key!=="Enter"&&event.key!==" ")return;event.preventDefault();cancelChapterSequence();revealLocationPath(id);});
  };
  podIds.forEach(id=>draw(id,false));
  retiringPodIds.filter(id=>!podIds.includes(id)).forEach(id=>draw(id,true));
}

// Click cycle for a place: first click selects it (and, because everything folded inside
// reports through it, shows the whole subtree's connections), second click opens it into a
// dot ringed by its children, and clicking that dot folds the children back in.
function activateLocation(id){
  const view=lastLocationView;
  if(!view||!view.rendered.has(id)){locationPovId=null;selectedId=selectedId===id?null:id;setMobilePanel("info");renderAll();return;}
  if(view.expanded.has(id)){closeLocation(id);return;}
  if(selectedId===id&&(view.children.get(id)||[]).length){openLocation(id);return;}
  locationPovId=null;selectedId=selectedId===id?null:id;setMobilePanel("info");renderAll();
}
// A system opens and closes like a place. The one difference is upstream: picking its host opens
// it for you, so opening one by hand never changes what is selected.
// The same cycle a place gives: first click picks the figure out, second opens it into the people
// standing inside, and the dot itself folds them back in.
function activateCrowd(id){
  const view=lastCrowdView;
  if(!view||!view.rendered.has(id)){locationPovId=null;selectedId=selectedId===id?null:id;setMobilePanel("info");renderAll();return;}
  if(view.expanded.has(id)){expandedCrowds.delete(id);renderedSubtree(id,view).forEach(child=>{expandedCrowds.delete(child);physics.pos.delete(child);physics.vel.delete(child);physics.bounds.delete(child);});if(selectedId&&renderedSubtree(id,view).includes(selectedId))selectedId=null;renderAll();return;}
  if(selectedId===id&&(view.children.get(id)||[]).length){
    const kids=view.children.get(id)||[],origin=physics.pos.get(id);
    expandedCrowds.add(id);selectedId=null;locationPovId=null;
    kids.forEach((kid,index)=>{const angle=-Math.PI/2+index*(Math.PI*2/kids.length);physics.pos.set(kid,{x:(origin?.x??360)+Math.cos(angle)*4,y:(origin?.y??260)+Math.sin(angle)*4});physics.vel.set(kid,{x:Math.cos(angle)*3.2,y:Math.sin(angle)*3.2});});
    emergingLocations=new Set(kids);clearTimeout(emergeTimer);emergeTimer=setTimeout(()=>{emergingLocations=new Set();emergeTimer=null;},760);
    setMobilePanel("info");renderAll();toast(`${entity(id)?.name||id} opened — ${kids.length} picked out of it`);return;
  }
  locationPovId=null;selectedId=selectedId===id?null:id;setMobilePanel("info");renderAll();
}
function activateSystem(id){
  const view=lastSystemView;
  if(!view||!view.rendered.has(id)){selectedId=id;setMobilePanel("info");renderAll();return;}
  if(view.expanded.has(id)){closeSystem(id);return;}
  // Same three steps as a place: select it — which lists its own history, including everything
  // merged into it — then open it into its subsystems, then close it again.
  if(selectedId===id&&(view.children.get(id)||[]).length){openSystem(id);return;}
  selectedId=id;setMobilePanel("info");renderAll();
}
function openSystem(id){
  const view=lastSystemView,kids=view?.children.get(id)||[];if(!kids.length)return;
  const origin=physics.pos.get(id);
  expandedSystems.add(id);
  kids.forEach((kid,index)=>{const angle=-Math.PI/2+index*(Math.PI*2/kids.length);physics.pos.set(kid,{x:(origin?.x??360)+Math.cos(angle)*4,y:(origin?.y??260)+Math.sin(angle)*4});physics.vel.set(kid,{x:Math.cos(angle)*3.2,y:Math.sin(angle)*3.2});});
  emergingLocations=new Set(kids);clearTimeout(emergeTimer);emergeTimer=setTimeout(()=>{emergingLocations=new Set();emergeTimer=null;},760);
  renderAll();toast(`${entity(id)?.name||id} opened — ${kids.length} subsystem${kids.length===1?"":"s"}`);
}
function closeSystem(id){
  if(!lastSystemView?.expanded.has(id))return;
  const subtree=renderedSubtree(id,lastSystemView);
  expandedSystems.delete(id);
  subtree.forEach(child=>{expandedSystems.delete(child);physics.pos.delete(child);physics.vel.delete(child);physics.bounds.delete(child);});
  renderAll();
}
function openLocation(id){
  const view=lastLocationView,kids=view?.children.get(id)||[];if(!kids.length)return;
  const origin=physics.pos.get(id);
  expandedLocations.add(id);selectedId=null;locationPovId=null;
  kids.forEach((kid,index)=>{const angle=-Math.PI/2+index*(Math.PI*2/kids.length);physics.pos.set(kid,{x:(origin?.x??360)+Math.cos(angle)*4,y:(origin?.y??260)+Math.sin(angle)*4});physics.vel.set(kid,{x:Math.cos(angle)*3.2,y:Math.sin(angle)*3.2});});
  emergingLocations=new Set(kids);clearTimeout(emergeTimer);emergeTimer=setTimeout(()=>{emergingLocations=new Set();emergeTimer=null;},760);
  setMobilePanel("info");renderAll();
  toast(`${entity(id)?.name||id} opened — ${kids.length} place${kids.length===1?"":"s"} inside`);
}
function closeLocation(id){
  if(collapsingLocationId)return;
  if(!lastLocationView?.expanded.has(id))return;
  collapsingLocationId=id;renderAll();
  clearTimeout(locationCollapseTimer);
  locationCollapseTimer=setTimeout(()=>{
    const subtree=lastLocationView?renderedSubtree(id,lastLocationView):[];
    expandedLocations.delete(id);
    subtree.forEach(child=>{expandedLocations.delete(child);physics.pos.delete(child);physics.vel.delete(child);physics.bounds.delete(child);});
    if(selectedId&&subtree.includes(selectedId))selectedId=null;
    collapsingLocationId=null;locationCollapseTimer=null;renderAll();
  },420);
}
// Used by the action pods: opens every collapsed ancestor so the named place stays on screen.
function revealLocationPath(id){
  const view=lastLocationView;if(!view)return;
  const guard=new Set();let cursor=view.parentOf.get(id);
  while(cursor&&!guard.has(cursor)){guard.add(cursor);expandedLocations.add(cursor);cursor=view.parentOf.get(cursor);}
  emergingLocations=new Set([id]);clearTimeout(emergeTimer);emergeTimer=setTimeout(()=>{emergingLocations=new Set();emergeTimer=null;},760);
  selectedId=id;locationPovId=null;setMobilePanel("info");renderAll();
}

// Obsidian-style hover focus: sweeping the pointer over a node lifts it and its links out of
// the web without changing what is selected. A real selection or an action focus outranks it.
// Every drawn link records when it last changed, so hovering one can answer the question the
// graph otherwise leaves open: which chapter is this connection actually from?
let edgeIndex = [];
function distanceToSegment(point,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,lengthSq=dx*dx+dy*dy;
  if(!lengthSq)return Math.hypot(point.x-a.x,point.y-a.y);
  const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/lengthSq));
  return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));
}
function edgeUnderPoint(point){
  let best=null,bestDistance=15/Math.max(.2,view.scale);
  edgeIndex.forEach(entry=>{
    const a=pointFor(entry.a),b=pointFor(entry.b);if(!a||!b)return;
    const distance=distanceToSegment(point,a,b);
    if(distance<bestDistance){bestDistance=distance;best=entry;}
  });
  return best;
}
function showEdgeTip(entry,clientX,clientY){
  const tip=$("#edge-tip"),card=tip.parentElement.getBoundingClientRect();
  tip.innerHTML=`<strong>${escapeHtml(edgeEndpointName(entry.a))} — ${escapeHtml(edgeEndpointName(entry.b))}</strong><span>${escapeHtml(entry.note)}</span><b>Last changed · Chapter ${entry.chapter}</b>`;
  tip.hidden=false;
  const width=tip.offsetWidth,height=tip.offsetHeight;
  tip.style.left=`${Math.max(6,Math.min(card.width-width-6,clientX-card.left-width/2))}px`;
  tip.style.top=`${Math.max(6,clientY-card.top-height-14)}px`;
}
function edgeEndpointName(id){return String(id).startsWith("conversation:")?"this conversation":stateName(currentDerived(),id);}
function hideEdgeTip(){const tip=$("#edge-tip");if(tip&&!tip.hidden)tip.hidden=true;}
function setHoverNode(id){
  if(hoverId===id)return;hoverId=id;
  const neighbors=new Set(id?[id]:[]);
  if(id)document.querySelectorAll("#graph .edge").forEach(edge=>{if(edge.dataset.a===id||edge.dataset.b===id){neighbors.add(edge.dataset.a);neighbors.add(edge.dataset.b);}});
  document.querySelectorAll("#graph .node").forEach(node=>{node.classList.toggle("hover-focus",Boolean(id)&&node.dataset.id===id);node.classList.toggle("hover-neighbor",Boolean(id)&&node.dataset.id!==id&&neighbors.has(node.dataset.id));});
  document.querySelectorAll("#graph .edge").forEach(edge=>edge.classList.toggle("hover-connection",Boolean(id)&&(edge.dataset.a===id||edge.dataset.b===id)));
  viewportGroup?.classList.toggle("has-hover-focus",Boolean(id));
  updateLabelVisibility();
}
// Declutter pass. Labels are ranked (selection and the current action first, then structural
// nodes, then how many links a node carries) and laid out greedily in screen space; a label
// that would land on one already placed is dropped rather than overprinted. Zooming out also
// drops the quiet ones outright, which is what keeps a dense graph readable.
function updateLabelVisibility(){
  if(!labelEls.size)return;
  const scale=view.scale,textScale=labelScale(),zoomedOut=scale<.55,entries=[];
  labelEls.forEach((entry,id)=>{
    const point=physics.pos.get(id);if(!point)return;
    const classes=entry.group.classList,
      focused=classes.contains("selected")||classes.contains("event-active-node")||classes.contains("hover-focus"),
      linked=classes.contains("selected-neighbor")||classes.contains("hover-neighbor");
    let rank=focused?7:linked?6:entry.kind==="character"?1:3;
    rank+=Math.min(2,(physics.degree.get(id)||0)*.4);
    entries.push({entry,id,rank,focused,linked,x:point.x*scale+view.x,y:(point.y+entry.offset)*scale+view.y,hw:entry.halfWidth*textScale*scale+3,hh:entry.halfHeight*textScale*scale+3});
  });
  entries.sort((a,b)=>b.rank-a.rank||a.id.localeCompare(b.id));
  // On a big graph, naming every node is what makes it unreadable, so quiet nodes give up
  // their label and earn it back on hover or selection. Small graphs keep every name.
  // A small graph has room for every name once the separation forces settle, so nothing is
  // hidden there; culling is for graphs where names genuinely cannot all fit.
  // A rank announcement is transient and must not be overprinted, so its beat is treated as
  // crowded even on a sparse graph, where names are otherwise all kept.
  const budget=labelBudget(entries.length),crowded=entries.length>10||entries.some(item=>item.entry.tall),placed=[];
  let spent=0;
  entries.forEach(item=>{
    // What the reader is looking at keeps its name whatever happens. Its neighbours skip the
    // budget but still give way rather than overprint each other; everyone else takes a slot.
    let visible=item.focused||(item.linked||!zoomedOut||item.rank>=3)&&(item.linked||spent<budget);
    if(visible&&crowded&&!item.focused)visible=!placed.some(other=>Math.abs(other.x-item.x)<other.hw+item.hw&&Math.abs(other.y-item.y)<other.hh+item.hh);
    item.entry.group.classList.toggle("label-culled",!visible);
    if(visible&&item.entry.box)physics.bounds.set(item.id,item.entry.box);else physics.bounds.delete(item.id);
    if(visible){placed.push(item);if(!item.focused&&!item.linked)spent++;}
  });
}
function applyGraphFocus(derived){if(!selectedId)return;const chosen=entity(selectedId),connected=new Set([selectedId]),revealedSystems=lastSystemView?lastSystemView.rendered:new Set();document.querySelectorAll("#graph .edge").forEach(edge=>{const match=edge.dataset.a===selectedId||edge.dataset.b===selectedId||revealedSystems.has(edge.dataset.a)||revealedSystems.has(edge.dataset.b)||String(edge.dataset.a).startsWith("conversation:")||String(edge.dataset.b).startsWith("conversation:");if(match){connected.add(edge.dataset.a);connected.add(edge.dataset.b);edge.classList.add("selected-connection");activeEdgeLayer?.appendChild(edge);}else edge.classList.add("dim");});document.querySelectorAll("#graph .node").forEach(node=>{if(node.dataset.id===selectedId)node.classList.add("selected");else if(connected.has(node.dataset.id))node.classList.add("selected-neighbor");else node.classList.add("dim");});if(chosen?.kind==="organization"||chosen?.kind==="location")document.querySelectorAll("#graph .relation-edge").forEach(edge=>edge.classList.add("hidden"));}

function summaryPills(items,limit=3){if(!items.length)return "";return `<div class="summary-pills">${items.slice(0,limit).map(item=>{const record=typeof item==="string"?{label:item}:item,label=record.label||item,url=record.id?entityWikiUrl(record.id):"";return url?`<a class="${escapeHtml(record.tone||"")}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}<i aria-hidden="true">↗</i></a>`:`<span class="${escapeHtml(record.tone||"")}">${escapeHtml(label)}</span>`;}).join("")}${items.length>limit?`<span class="more">+${items.length-limit}</span>`:""}</div>`;}
function summaryGroup(label,items,limit){return items.length?`<div class="summary-group"><span>${escapeHtml(label)}</span>${summaryPills(items,limit)}</div>`:"";}
function renderSummary(){
  const box=$("#summary"),chosen=entity(selectedId),panelActive=box.classList.contains("mobile-active");if(!chosen){box.className=`side-card summary${panelActive?" mobile-active":""}`;box.innerHTML='<div class="empty">Select a character, system, organization, or place. Double-click a node for full details.</div>';return;}
  const d=currentDerived(),state=d.states.get(chosen.id),shownName=state.displayName||chosen.name,header=`<div class="summary-title"><div><strong>${entityNameLink(chosen.id,shownName)}</strong><small>${escapeHtml(activeVol().name)} · action ${currentActionIndex}</small></div><button class="button ghost" id="full-details">Show more</button></div>`;
  if(chosen.kind==="system"){
    const host=d.systemHosts.filter(link=>link.system===chosen.id).map(link=>({id:link.host,label:`${stateName(d,link.host)} · ${link.role}`})),
      parent=d.systemParents.find(link=>link.child===chosen.id),
      subsystems=d.systemParents.filter(link=>link.parent===chosen.id).map(link=>({id:link.child,label:stateName(d,link.child)})),
      places=d.systemLocations.filter(link=>link.system===chosen.id).map(link=>({id:link.location,label:`${stateName(d,link.location)} · ${link.role}`}));
    box.className=`side-card summary${panelActive?" mobile-active":""}`;
    box.innerHTML=`${header}<div class="summary-stats"><article><span>Authority</span><strong>${Number.isFinite(Number(state.authority))?escapeHtml(String(state.authority)):"—"}</strong></article><article><span>Grade</span><strong>${state.grade?escapeHtml(String(state.grade)):"—"}</strong></article><article><span>Subsystems</span><strong>${subsystems.length}</strong></article><article><span>Places</span><strong>${places.length}</strong></article><article><span>Hosts</span><strong>${host.length}</strong></article></div><div class="summary-groups">${summaryGroup("Host",host,3)}${summaryGroup("Inside",parent?[{id:parent.parent,label:stateName(d,parent.parent)}]:[],1)}${summaryGroup("Subsystems",subsystems,6)}${summaryGroup("Operates at",places,6)}</div>${subsystems.length?`<p class="location-drill-hint">${lastSystemView?.expanded.has(chosen.id)?"Opened — click the dot to fold the subsystems back in.":`Click again on the graph to open ${subsystems.length} subsystem${subsystems.length===1?"":"s"}.`}</p>`:""}`;
    $("#full-details").onclick=()=>openProfile(chosen.id);return;
  }
  if(chosen.kind==="organization"){
    const members=d.memberships.filter(m=>m.organization===chosen.id).map(m=>({id:m.character,label:`${stateName(d,m.character)} · ${m.role}`})),places=d.organizationLocations.filter(link=>link.organization===chosen.id).map(link=>({id:link.location,label:`${stateName(d,link.location)} · ${link.role}`})),
      inside=d.locationParents.filter(link=>link.parent===chosen.id).map(link=>({id:link.child,label:stateName(d,link.child)})),
      based=d.residences.filter(link=>link.location===chosen.id).map(link=>({id:link.character,label:`${stateName(d,link.character)} · ${link.role}`})),
      here=[...d.locations.values()].filter(visit=>visit.location===chosen.id).map(visit=>({id:visit.character,label:stateName(d,visit.character)}));
    box.className=`side-card summary${panelActive?" mobile-active":""}`;
    box.innerHTML=`${header}<div class="summary-stats"><article><span>Active members</span><strong>${members.length}</strong></article><article><span>${inside.length?"Places inside":"Branches"}</span><strong>${inside.length||places.length}</strong></article><article><span>Introduced</span><strong>Ch. ${chosen.intro}</strong></article></div><div class="summary-groups">${summaryGroup("Contains",inside,6)}${summaryGroup("Branches",places,5)}${summaryGroup("Based here",based,5)}${summaryGroup("Here now",here,5)}${summaryGroup("Members",members,5)}</div>${inside.length?`<p class="location-drill-hint">${lastLocationView?.expanded.has(chosen.id)?"Opened — click the shape to fold these places back in.":`Click again on the graph to open ${inside.length} place${inside.length===1?"":"s"} inside.`}</p>`:""}`;
    $("#full-details").onclick=()=>openProfile(chosen.id);return;
  }
  if(chosen.kind==="location"){
    const chapterEvents=eventsAtLocation(chosen.id),visitors=[...new Set(chapterEvents.flatMap(locationCharacterIds))].map(id=>({id,label:entity(id)?.name||id})),occupants=[...d.locations.values()].filter(visit=>visit.location===chosen.id).map(visit=>({id:visit.character,label:entity(visit.character)?.name||visit.character})),residents=d.residences.filter(link=>link.location===chosen.id).map(link=>({id:link.character,label:`${entity(link.character)?.name} · ${link.role}`})),organizations=d.organizationLocations.filter(link=>link.location===chosen.id).map(link=>({id:link.organization,label:`${entity(link.organization)?.name} · ${link.role}`})),parentId=locationParentOf(chosen.id,d),children=d.locationParents.filter(link=>link.parent===chosen.id&&!isLocationRoot(link.child,d)).map(link=>({id:link.child,label:entity(link.child)?.name||link.child})),hierarchy=parentId?[{id:parentId,label:`Inside ${entity(parentId)?.name||parentId}`}]:[{label:isWidestPlace(String(chosen.locationType||""))?`Top-level ${String(chosen.locationType).toLowerCase()}`:"Top level"}],pov=locationPovId?[{id:locationPovId,label:`${entity(locationPovId)?.name||locationPovId} event POV`}]:[];box.className=`side-card summary${panelActive?" mobile-active":""}`;box.innerHTML=`${header}<div class="summary-stats"><article><span>Place type</span><strong>${escapeHtml(chosen.locationType||"Other")}</strong></article><article><span>Residents</span><strong>${residents.length}</strong></article><article><span>Here now</span><strong>${occupants.length}</strong></article></div><div class="summary-groups">${summaryGroup("Viewing",pov,1)}${summaryGroup("Hierarchy",hierarchy,1)}${summaryGroup("Contains",children,5)}${summaryGroup("Residents",residents,5)}${summaryGroup("Based here",organizations,5)}${summaryGroup("Here now",occupants,5)}${summaryGroup("Active chapter",visitors,5)}</div>${children.length?`<p class="location-drill-hint">${lastLocationView?.expanded.has(chosen.id)?"Opened — click the dot to fold these places back in.":`Click again on the graph to open ${children.length} place${children.length===1?"":"s"} inside.`}</p>`:""}`;$("#full-details").onclick=()=>openProfile(chosen.id);return;
  }
  const applied=appliedEvents(),unrevealed=state.appeared===null||state.appeared>currentChapter,relationItems=[...new Set(applied.filter(e=>e.type==="relationship"&&(e.source===chosen.id||e.target===chosen.id)).map(e=>pairKey(e.source,e.target)))].map(key=>{const [a,b]=key.split("|"),other=a===chosen.id?b:a,history=applied.filter(e=>e.type==="relationship"&&pairKey(e.source,e.target)===key),type=String(history.at(-1)?.value||"neutral").toLowerCase();return {id:other,label:stateName(d,other),tone:`tone-${type}`};}),meetingIds=[...new Set(applied.filter(e=>e.type==="meeting"&&(e.source===chosen.id||e.target===chosen.id)).map(e=>e.source===chosen.id?e.target:e.source))],meetings=meetingIds.map(id=>({id,label:stateName(d,id)})),awareOutIds=[...new Set(applied.filter(e=>e.type==="awareness"&&e.source===chosen.id).map(e=>e.target))],awareOut=awareOutIds.map(id=>({id,label:stateName(d,id)})),awareInIds=[...new Set(applied.filter(e=>e.type==="awareness"&&e.target===chosen.id).map(e=>e.source))],awareIn=awareInIds.map(id=>({id,label:stateName(d,id)})),aliases=state.aliases.map(alias=>({label:alias.value})),organizations=state.memberships.map(m=>({id:m.organization,label:`${stateName(d,m.organization)} · ${m.role}`})),identityParent=d.identityParents.find(link=>link.child===chosen.id),identityChildren=d.identityParents.filter(link=>link.parent===chosen.id).map(link=>({id:link.child,label:`${stateName(d,link.child)} · ${link.relation}`})),pickedOut=d.crowds.filter(link=>link.parent===chosen.id&&!link.pending).map(link=>({id:link.child,label:stateName(d,link.child)})),cameFromId=crowdParentOf(chosen.id,d),cameFrom=cameFromId?[{id:cameFromId,label:`One of ${stateName(d,cameFromId)}`}]:[],identityFamily=[...(identityParent?[{id:identityParent.parent,label:`${stateName(d,identityParent.parent)} · ${identityParent.relation} parent`}]:[]),...identityChildren];
  const currentPlace=d.locations.get(chosen.id),currentPlaces=currentPlace?[{id:currentPlace.location,label:`${entity(currentPlace.location)?.name||currentPlace.location}${currentPlace.organization&&currentPlace.organization!==currentPlace.location?` · ${entity(currentPlace.organization)?.name||currentPlace.organization}`:""}`}]:[],chapterPlaces=[...new Set(d.locationVisits.filter(visit=>visit.character===chosen.id&&visit.chapter===currentChapter).map(visit=>visit.location))].map(id=>({id,label:entity(id)?.name||id})),residences=d.residences.filter(link=>link.character===chosen.id).map(link=>({id:link.location,label:`${entity(link.location)?.name} · ${link.role}`}));
  const stats=[{label:"State",value:unrevealed?"Mentioned":"Appeared"},!unrevealed&&state.realm!=="Unrevealed"?{label:trackName(state.track),value:state.realm.toLowerCase()===state.canonicalRealm.toLowerCase()?realmText(state):`${realmText(state)} · ${state.canonicalRealm}`} : null,!unrevealed&&state.status!=="unknown"?{label:"Status",value:statusText(state.status)}:null].filter(Boolean);
  box.className=`side-card summary${panelActive?" mobile-active":""}${unrevealed?" muted":""}`;box.innerHTML=`${header}<div class="summary-stats">${stats.map(stat=>`<article><span>${escapeHtml(stat.label)}</span><strong>${escapeHtml(stat.value)}</strong></article>`).join("")}</div><div class="summary-groups">${summaryGroup("Picked out of it",pickedOut,6)}${summaryGroup("One of",cameFrom,1)}${summaryGroup("Identity family",identityFamily,4)}${summaryGroup("Current place",currentPlaces,1)}${summaryGroup("Homes / bases",residences,3)}${summaryGroup("Places this chapter",chapterPlaces,4)}${summaryGroup("Aliases",aliases,3)}${summaryGroup("Organizations",organizations,2)}${summaryGroup("Relations",relationItems,4)}${summaryGroup("Met",meetings,4)}${summaryGroup("Aware of",awareOut,4)}${summaryGroup("Known by",awareIn,4)}</div>`;$("#full-details").onclick=()=>openProfile(chosen.id);
}

// A message can run to several lines — a note about a chapter is rarely one sentence — so the
// in-place editors are text areas that grow with what is written, and Enter starts a new line.
function messageRows(text){return Math.min(8,Math.max(1,String(text||"").split(/\r?\n/).length));}
function messageBoxHtml(className,storyEvent){const text=storyEvent.description||"";return `<textarea class="${className}" data-plain-text data-id="${escapeHtml(storyEvent.id)}" rows="${messageRows(text)}" placeholder="${escapeHtml(storyEvent.type)} — describe what happens" aria-label="Message for this action">\n${escapeHtml(text)}</textarea>`;}
function growMessageBox(field){field.style.height="auto";if(field.scrollHeight)field.style.height=`${field.scrollHeight}px`;}
function bindMessageBox(field){
  growMessageBox(field);
  field.oninput=()=>growMessageBox(field);
  field.onchange=()=>{const record=data.events.find(event=>event.id===field.dataset.id);if(!record)return;record.description=field.value.trim();saveData();renderAll();toast("Message updated");};
  field.onkeydown=event=>{if(event.key==="Enter"&&(event.metaKey||event.ctrlKey)){event.preventDefault();field.blur();}};
}
// A completion's message says it completed; what it paid is on the action itself, and that is the
// part worth reading. It is written out wherever the action is, not only in the quest tab.
function actionPaidHtml(event){
  const rewards=event.rewards||[],performance=event.performance||"";
  if(!rewards.length&&!performance)return "";
  return `<div class="quest-paid action-paid">${rewards.length?`<span class="quest-paid-label">${event.type==="quest_contribution"?"Their share":"Rewards"}</span>${rewards.map(reward=>`<b class="quest-reward">${richInline(reward)}</b>`).join("")}`:""}${performance?`<span class="quest-performance">performance ${escapeHtml(performance)}</span>`:""}</div>`;
}
// "At Lex's Office" leaves out the half the reader wants: which of its places. A group says both.
function eventPlaceLine(event){
  const where=entity(event.location);if(!where)return String(event.location||"");
  if(where.kind!=="organization")return where.name;
  const branch=eventBranchId(event,currentDerived());
  return branch?`${where.name} · ${entity(branch)?.name||branch}`:where.name;
}
function eventPanelRow(event,index,{current=false,related=false,upcoming=false}={}){return `<li class="event-summary-row${current?" current-action":""}${related?" selection-related-event":""}${upcoming?" upcoming-action":""}"${index?` data-focus-action="${index}" title="Show this action on the graph"`:""}><div><div class="event-panel-meta"><span>${T("Chapter")} ${event.chapter}</span><b class="event-type event-${escapeHtml(actionKey(event))}">${escapeHtml(actionName(event))}</b>${personasOf(event).size?`<b class="event-persona" title="Seen under this name, not their own">${escapeHtml(personaListText(event))}</b>`:""}${(event.mentions||[]).length?`<b class="event-mentions" title="Spoken of here, not present">speaks of ${escapeHtml(event.mentions.map(id=>entity(id)?.name||id).join(", "))}</b>`:""}${stillHolding(event)?`<b class="event-holding" title="This is still going on while other things happen">still going${holdsLeft(event)>0?` · ${holdsLeft(event)} more`:""}</b>`:Number(event.holds)>0?`<b class="event-holding quiet">lasts ${Number(event.holds)} more</b>`:""}</div>${canEditEvents()?messageBoxHtml("event-message-edit",event):`<p>${richText(event.description||event.type)}</p>`}${actionPaidHtml(event)}${event.location?`<p class="event-panel-place"><small>· ${escapeHtml(eventPlaceLine(event))}</small></p>`:""}</div>${eventOriginControl(event)}</li>`;}
// Whether a moment arrives open is the writer's decision, made where the moment is made. Opening
// one by hand used to last until the next render, which on a slider that moves is no time at all,
// so a moment the reader turns the other way stays that way.
const momentPartsFlipped=new Set();
function momentPartsAreOpen(moment){const open=moment?.partsOpen===true;return momentPartsFlipped.has(moment?.id)?!open:open;}
function beatPanelRow(beat,options={}){return beat.moment&&beat.events.length>1?momentPanelRow(beat,options):eventPanelRow(beat.event,beat.index,options);}
// A combined moment is read as the one thing it is. What it is made of is still there to open,
// because the reader may well want to know which changes the sentence covers.
function momentPanelRow(beat,{current=false,related=false,upcoming=false}={}){
  const parts=beat.events;
  return `<li class="event-summary-row event-moment-row${current?" current-action":""}${related?" selection-related-event":""}${upcoming?" upcoming-action":""}" data-focus-action="${beat.index}" title="Show this moment on the graph"><div><div class="event-panel-meta"><span>${T("Chapter")} ${beat.chapter}</span><b class="event-type event-moment">together</b><small class="moment-count">${parts.length} changes</small></div><p class="moment-message">${richText(beatMessage(beat))}</p>${beat.moment.showParts===false?"":`<details class="moment-parts" data-moment-parts="${escapeHtml(beat.moment.id)}"${momentPartsAreOpen(beat.moment)?" open":""}><summary>What happens in it</summary><ul>${parts.map(part=>`<li><i class="event-type event-${escapeHtml(actionKey(part))}">${escapeHtml(actionName(part))}</i>${personasOf(part).size?`<b class="event-persona">${escapeHtml(personaListText(part))}</b>`:""}<span>${richText(part.description||part.type)}</span>${actionPaidHtml(part)}</li>`).join("")}</ul></details>`}</div>${eventOriginControl(beat.event)}</li>`;
}
function canEditEvents(){return isUploadRoute&&adminAuthenticated;}
function bindMomentParts(){
  document.querySelectorAll("[data-moment-parts]").forEach(box=>box.addEventListener("toggle",()=>{
    const moment=storyMoments().find(item=>item.id===box.dataset.momentParts);
    if(box.open===(moment?.partsOpen===true))momentPartsFlipped.delete(box.dataset.momentParts);else momentPartsFlipped.add(box.dataset.momentParts);
  }));
}
function bindEventPanelRows(){
  document.querySelectorAll(".event-message-edit").forEach(field=>{
    bindMessageBox(field);
    field.onclick=event=>event.stopPropagation();
  });
  document.querySelectorAll("[data-focus-action]").forEach(row=>row.onclick=event=>{if(event.target.closest("button,a,input,textarea,summary"))return;cancelChapterSequence();currentActionIndex=Number(row.dataset.focusAction);currentChapter=currentActionEvent()?.chapter||activeVol().from;renderAll();});}
function renderEvents(){const list=$("#events-list"),event=currentActionEvent(),card=list.closest(".events-card");
  // Paging through one character's history should not carry over to the next one picked.
  if(lastEventSelection!==selectedId){lastEventSelection=selectedId;selectionEventPage=SELECTION_EVENT_PAGE;}list.className="events-list";card.classList.toggle("selection-event-mode",Boolean(selectedId));card.classList.toggle("current-event-mode",Boolean(event&&!selectedId));if(!event){$("#events-title").textContent=`${activeVol().name} · Start`;$("#events-count").textContent="Action 0";list.innerHTML='<li class="slider-start-message"><strong>Use the slider to begin</strong><span>Each step reveals one story action in entry order.</span></li>';return;}if(selectedId){
    const chosen=entity(selectedId),family=new Set([selectedId,...(entity(selectedId)?.kind==="system"?absorbedInto(selectedId,currentDerived()):[])]),
      actions=volumeBeats().filter(beat=>beat.index<=currentActionIndex&&beat.events.some(item=>[...family].some(id=>eventInvolves(item,id)))),
      // Across three hundred chapters a well-connected character has hundreds of these. They are
      // headed by chapter so the run of them can be read, and only the most recent are built —
      // the rest come in a page at a time rather than all at once.
      newestFirst=actions.slice().reverse(),shown=newestFirst.slice(0,selectionEventPage),rest=newestFirst.length-shown.length,
      rows=[];
    let heading=null;
    shown.forEach(entry=>{
      if(entry.chapter!==heading){heading=entry.chapter;
        const count=actions.filter(item=>item.chapter===heading).length;
        rows.push(`<li class="event-chapter-heading"><span>Chapter ${heading}</span><small>${count} action${count===1?"":"s"}</small></li>`);}
      rows.push(beatPanelRow(entry,{current:entry.index===currentActionIndex,related:true}));
    });
    $("#events-title").textContent=`${stateName(currentDerived(),selectedId)} · connected events`;
    $("#events-count").textContent=`${newestFirst.length} shown`;
    list.innerHTML=`<li class="selection-event-note"><strong>Connection focus</strong><span>Click ${escapeHtml(chosen?.name||"this node")} again to return to the current event.</span></li>${rows.length?rows.join(""):'<li class="selection-event-empty">No connected event has been revealed yet.</li>'}${rest>0?`<li class="event-page-more"><button type="button" id="more-connected-events">Show ${Math.min(rest,SELECTION_EVENT_PAGE)} earlier · ${rest} left</button></li>`:""}`;
    bindEventPanelRows();bindMomentParts();
    $("#more-connected-events")?.addEventListener("click",()=>{selectionEventPage+=SELECTION_EVENT_PAGE;renderEvents();});
    return;
  }$("#events-title").textContent=`${T("Chapter")} ${event.chapter} · Action ${beatPosition()}`;
  // The whole chapter is listed, not just the action being played, so the reader can scroll
  // back and forth through it at their own pace while the slider keeps its place.
  const chapterRows=chapterEventEntries(event.chapter);
  $("#events-count").textContent=`${chapterRows.length} in chapter`;
  // Something begun in an earlier chapter and still running belongs at the top of what is
  // happening now, or the reader loses it the moment the chapter turns.
  const carried=heldEvents().filter(item=>item.chapter!==event.chapter);
  list.innerHTML=`${carried.length?`<li class="event-chapter-heading still-going"><span>Still going</span><small>from earlier</small></li>${carried.map(item=>eventPanelRow(item,volumeActions().findIndex(action=>action.id===item.id)+1,{related:true})).join("")}<li class="event-chapter-heading"><span>${T("Chapter")} ${event.chapter}</span><small>${chapterRows.length} action${chapterRows.length===1?"":"s"}</small></li>`:""}${chapterRows.map(entry=>beatPanelRow(entry,{current:entry.index===currentActionIndex,upcoming:entry.index>currentActionIndex})).join("")}`;
  bindEventPanelRows();bindMomentParts();
  if(!eventScrollHold)requestAnimationFrame(()=>list.querySelector(".current-action")?.scrollIntoView({block:"nearest"}));}

// The quest tab shows the run of a quest, not just its terms: how far along it is, which
// chapter each step landed in, and — for a chain — the quests inside it, each with its own
// rewards. A settled quest drops out of the active list rather than crowding it.
// A quest that is part of a larger one was being hidden inside it: the reader saw the name in a
// character's history and could not find it in this tab at all. Parts are shown by default now,
// and folding one away is the deliberate act.
const expandedQuests=new Set(),foldedQuestChains=new Set();
const QUEST_PAGE=10;
let questSettledOpen=false;
function questProgressTone(run){return run.status==="failed"?"failed":run.status==="abandoned"?"abandoned":run.status==="complete"?"complete":run.progress>=67?"high":run.progress>=34?"middle":"low";}
function questCardHtml(run,derived,children,depth,changedId=null,lifted=false){
  const item=entity(run.quest);if(!item)return "";
  const open=expandedQuests.has(run.quest),partsOpen=!foldedQuestChains.has(run.quest),
    kids=children.get(run.quest)||[],
    holders=run.holders.map(id=>stateName(derived,id)).filter(Boolean),
    joint=run.holders.length>1,
    settled=run.status!=="active",
    lastUpdate=run.updates.at(-1),
    // Most quests only say what they pay once they are finished, so until then the row says so
    // rather than pretending the reward is nothing.
    rewardList=run.rewards?.length?run.rewards:item.rewards?.length?item.rewards:[],
    rewardText=rewardList.length?rewardList.join(" · "):run.reward||(settled?"":"Told on completion"),
    rank=item.rating||"",
    facts=[
      item.issuer?{label:"Issued by",value:stateName(derived,item.issuer)||entity(item.issuer)?.name||item.issuer}:null,
      item.timeLimit?{label:"Time limit",value:item.timeLimit}:null,
      holders.length?{label:joint?"Working together":"Issued to",value:holders.join(", ")}:null,
      rewardList.length>1?{label:"Rewards",value:`<ul class="quest-reward-list">${rewardList.map(reward=>`<li>${richInline(reward)}</li>`).join("")}</ul>`,html:true}:rewardText?{label:rewardList.length?"Reward":"Rewards",value:rewardText}:null,
      run.performance?{label:"Performance",value:run.performance}:null,
      item.achievements?.length?{label:"Achievements",value:item.achievements.join(", ")}:null,
      item.failure?{label:"On failure",value:item.failure}:null,
    ].filter(Boolean);
  const statusWord=run.status==="complete"?"Completed":run.status==="failed"?"Failed":run.status==="abandoned"?"Abandoned":`${run.progress}%`;
  // A quest that moved this beat is worth noticing, so the card says so rather than quietly
  // reading a different number than it did a moment ago.
  const stirred=changedId===run.quest;
  return `<article class="quest-card tone-${questProgressTone(run)} depth-${Math.min(2,depth)}${open?" quest-open":""}${stirred?" quest-stirred":""}${lifted?" quest-lifted":""}" data-quest="${escapeHtml(run.quest)}" style="--quest-progress:${run.progress}%">
    <div class="quest-fill" aria-hidden="true"></div>
    <div class="quest-face">
      <button class="quest-toggle" type="button" data-quest-toggle="${escapeHtml(run.quest)}" aria-expanded="${open}"><span class="quest-name">${escapeHtml(item.name)}</span><span class="quest-status">${escapeHtml(statusWord)}</span></button>
      <div class="quest-chips">${item.questBadge?`<span class="quest-badge">${escapeHtml(item.questBadge)}</span>`:""}${joint?'<span class="quest-joint">Joint</span>':""}${rank?`<span class="quest-rank">${escapeHtml(rank)}</span>`:""}<span class="quest-chapter">${run.from?`${T("Chapter")} ${run.from}`:"Unissued"}${run.to&&run.to!==run.from?` → ${run.to}`:""}</span></div>
      ${kids.length?`<button class="quest-chain-toggle" type="button" data-quest-chain="${escapeHtml(run.quest)}" aria-expanded="${partsOpen}">${partsOpen?"▾":"▸"} ${kids.length} part${kids.length===1?"":"s"}</button>`:""}
    </div>
    ${open?`<div class="quest-detail">${item.description?`<p class="quest-description">${richText(item.description)}</p>`:""}
      ${facts.length?`<dl class="quest-facts">${facts.map(fact=>`<div><dt>${escapeHtml(fact.label)}</dt><dd>${fact.html?fact.value:richInline(fact.value)}</dd></div>`).join("")}</dl>`:""}
      ${run.contributions.length?`<dl class="quest-facts quest-shares">${run.contributions.map(share=>`<div><dt>${escapeHtml(stateName(derived,share.character)||share.character)}</dt><dd>${escapeHtml([share.share,share.performance?`performance ${share.performance}`:"",share.rewards?.length?`rewarded ${share.rewards.join(" · ")}`:""].filter(Boolean).join(" · ")||"contributed")}</dd></div>`).join("")}</dl>`:""}
      ${run.updates.length?`<ol class="quest-updates">${run.updates.slice().reverse().map(update=>`<li class="update-${escapeHtml(update.kind)}${update.noteKind?` note-${escapeHtml(String(update.noteKind).toLowerCase())}`:""}"><span class="quest-update-chapter">Ch ${update.chapter}</span><span class="quest-update-text">${update.noteKind?`<em>${escapeHtml(update.noteKind)}:</em> `:""}${escapeHtml(update.text||update.kind)}</span><span class="quest-update-progress">${update.progress}%</span></li>`).join("")}</ol>`:""}</div>`
      :lastUpdate?`<p class="quest-latest">${lastUpdate.noteKind?`<em>${escapeHtml(lastUpdate.noteKind)}:</em> `:""}${escapeHtml(lastUpdate.text||"")}</p>`:""}
    ${!open&&(rewardList.length||run.performance)?`<div class="quest-paid">${rewardList.length?`<span class="quest-paid-label">Rewards</span>${rewardList.map(reward=>`<b class="quest-reward">${richInline(reward)}</b>`).join("")}`:""}${run.performance?`<span class="quest-performance">performance ${escapeHtml(run.performance)}</span>`:""}</div>`:""}
    ${kids.length&&partsOpen?`<div class="quest-children">${kids.map(child=>questCardHtml(child,derived,children,depth+1,changedId)).join("")}</div>`:""}
  </article>`;
}
function renderQuests(){
  const box=$("#quests-list"),count=$("#quests-count");if(!box)return;
  const derived=derive(currentChapter,revealedVolumeActions()),runs=new Map(derived.quests.map(run=>[run.quest,run])),
    parentOf=new Map(derived.questChains.filter(link=>runs.has(link.child)&&runs.has(link.parent)).map(link=>[link.child,link.parent])),
    children=new Map();
  parentOf.forEach((parent,child)=>{if(!children.has(parent))children.set(parent,[]);children.get(parent).push(runs.get(child));});
  const roots=derived.quests.filter(run=>!parentOf.has(run.quest)),
    active=roots.filter(run=>run.status==="active"),
    settled=roots.filter(run=>run.status!=="active").sort((a,b)=>(b.to||0)-(a.to||0));
  // A part is counted with the quest it belongs to unless the story treats it as one of its own,
  // which is why a chain of three could read as "1 active" while three cards were on screen.
  const activeTotal=derived.quests.filter(run=>run.status==="active"&&(!parentOf.has(run.quest)||entity(run.quest)?.countsAlone===true)).length;
  count.textContent=activeTotal?`${activeTotal} active`:derived.quests.length?"none active":"";
  if(!derived.quests.length){box.innerHTML='<p class="quests-empty">No quest has been issued yet. Quests appear here as the chapters reveal them.</p>';return;}

  // Quests from different systems are different business and are never mixed together: each
  // issuer keeps its own section, in the order its first quest appeared.
  const sections=new Map(),issuerOf=run=>entity(run.quest)?.issuer||"";
  active.forEach(run=>{const key=issuerOf(run);if(!sections.has(key))sections.set(key,[]);sections.get(key).push(run);});
  const sectionKeys=[...sections.keys()],
    settledShown=questSettledOpen?settled.slice(0,QUEST_PAGE+questPageSettled):[],
    settledRest=settled.length-settledShown.length;

  // Whatever just changed is lifted to the top for its own beat, then takes its place in its
  // issuer's section like everything else.
  const beat=currentActionEvent(),
    justChanged=beat&&String(beat.type).startsWith("quest_")&&beat.type!=="quest_part"?runs.get(beat.source):null;

  const sectionHtml=key=>{
    const list=sections.get(key)||[],issuer=key?entity(key):null,
      shown=list.slice(0,QUEST_PAGE+(questPageActive||0)),rest=list.length-shown.length;
    return `<section class="quest-section">
      <h4 class="quest-section-head">${issuer?`<span class="quest-section-issuer">${escapeHtml(stateName(derived,key)||issuer.name)}</span>`:'<span class="quest-section-issuer none">Not issued by anyone</span>'}<span class="quest-section-count">${list.length}</span></h4>
      <div class="quest-group">${shown.map(run=>questCardHtml(run,derived,children,0,justChanged?.quest)).join("")}</div>
      ${rest>0?`<div class="quest-page-more"><button type="button" data-quest-more="${escapeHtml(key)}">Show ${Math.min(rest,QUEST_PAGE)} more · ${rest} left</button></div>`:""}
    </section>`;
  };

  box.innerHTML=`${justChanged?`<div class="quest-latest-change"><span class="quest-latest-head">Just now</span>${questCardHtml(justChanged,derived,children,0,justChanged.quest,true)}</div>`:""}
    ${sectionKeys.length?sectionKeys.map(sectionHtml).join(""):'<p class="quests-empty">Nothing is running right now.</p>'}
    ${settled.length?`<button class="quest-settled-toggle" type="button" id="quest-settled-toggle" aria-expanded="${questSettledOpen}">${questSettledOpen?"▾":"▸"} ${settled.length} settled</button>${questSettledOpen?`<div class="quest-group settled">${settledShown.map(run=>questCardHtml(run,derived,children,0)).join("")}</div>${settledRest>0?`<div class="quest-page-more"><button type="button" id="more-settled-quests">Show ${Math.min(settledRest,QUEST_PAGE)} older · ${settledRest} left</button></div>`:""}`:""}`:""}`;
  box.querySelectorAll("[data-quest-toggle]").forEach(button=>button.addEventListener("click",event=>{event.stopPropagation();const id=button.dataset.questToggle;if(expandedQuests.has(id))expandedQuests.delete(id);else expandedQuests.add(id);renderQuests();}));
  box.querySelectorAll("[data-quest-chain]").forEach(button=>button.addEventListener("click",event=>{event.stopPropagation();const id=button.dataset.questChain;if(foldedQuestChains.has(id))foldedQuestChains.delete(id);else foldedQuestChains.add(id);renderQuests();}));
  box.querySelectorAll("[data-quest-more]").forEach(button=>button.addEventListener("click",()=>{questPageActive+=QUEST_PAGE;renderQuests();}));
  $("#quest-settled-toggle")?.addEventListener("click",()=>{questSettledOpen=!questSettledOpen;questPageSettled=0;renderQuests();});
  $("#more-settled-quests")?.addEventListener("click",()=>{questPageSettled+=QUEST_PAGE;renderQuests();});
}

function renderAll(){configureTimeline();renderGraph();renderSummary();renderEvents();renderQuests();renderAdmin();updateSuggestions();cacheActiveVolume();}

function setMobilePanel(name){
  document.querySelectorAll(".mobile-panel-tab").forEach(tab=>tab.classList.toggle("active",tab.dataset.panel===name));
  document.querySelectorAll("[data-panel-content]").forEach(panel=>panel.classList.toggle("mobile-active",panel.dataset.panelContent===name));
}

function chipList(items){return items?.length?`<div class="profile-chips">${items.map(item=>`<span>${escapeHtml(item)}</span>`).join("")}</div>`:"";}
function proseList(items){return items?.length?`<ul class="wiki-list">${items.map(item=>`<li>${richText(item)}</li>`).join("")}</ul>`:"";}
function fact(label,value){if(value===undefined||value===null||value===""||value==="Unknown"||value==="unknown"||value==="Unrevealed"||value==="None")return "";return `<div class="fact"><dt>${escapeHtml(label)}</dt><dd>${richText(value)}</dd></div>`;}
function profileSection(id,title,body,kicker="Dossier"){return `<section class="wiki-section" id="${id}"><div class="wiki-section-heading"><span>${escapeHtml(kicker)}</span><h2>${escapeHtml(title)}</h2></div>${body}</section>`;}
function safeImageUrl(value){try{const url=new URL(value,location.href);return ["http:","https:"].includes(url.protocol)?url.href:"";}catch{return "";}}

async function loadProfileFor(item){
  if(item.profile===null)return {};
  if(item.profile&&Object.keys(item.profile).length)return item.profile;
  const loader=isDemoStory(data)&&profileLoaders[`./profiles/${item.id}.js`];if(!loader)return {};
  if(!profilePromises.has(item.id))profilePromises.set(item.id,loader().then(module=>module.default).catch(()=>({})));
  return profilePromises.get(item.id);
}

async function openProfile(id,focusChapter=null){
  const item=entity(id);if(!item)return;
  const volumeSnapshot=activeVol(),profileChapter=volumeSnapshot.to,applied=orderedEvents().filter(event=>event.chapter<=profileChapter),profile=await loadProfileFor(item),derived=derive(profileChapter,applied),state=withGenderName(derived.states.get(id)),shownName=state.displayName||item.name,events=applied.filter(e=>eventInvolves(e,id)),aliases=events.filter(e=>e.type==="alias"&&e.source===id),nameChanges=events.filter(e=>e.type==="display_name"&&e.source===id),cultivation=events.filter(e=>e.type==="cultivation"&&e.source===id),statuses=events.filter(e=>e.type==="status"&&e.source===id),membershipEvents=events.filter(e=>e.type==="membership"&&(e.source===id||e.target===id)),initials=shownName.split(/\s+/).map(word=>word[0]).join("").slice(0,2).toUpperCase();
  const profileEvents=events;
  const stopMap=new Map();profileEvents.forEach(event=>{if(!stopMap.has(event.chapter))stopMap.set(event.chapter,[]);stopMap.get(event.chapter).push(event);});const profileStops=[...stopMap].map(([chapter,stopEvents])=>({chapter,events:stopEvents}));
  const relationIds=item.kind==="character"?[...new Set(data.events.filter(e=>e.chapter<=profileChapter&&["relationship","awareness","meeting"].includes(e.type)&&(e.source===id||e.target===id)).map(e=>e.source===id?e.target:e.source).filter(Boolean))]:[];
  const relationCards=relationIds.map(otherId=>{
    const other=entity(otherId),history=relationHistoryFor(id,otherId,profileChapter),meeting=meetingFor(id,otherId,profileChapter),awareOut=data.events.some(e=>e.type==="awareness"&&e.chapter<=profileChapter&&e.source===id&&e.target===otherId),awareIn=data.events.some(e=>e.type==="awareness"&&e.chapter<=profileChapter&&e.source===otherId&&e.target===id),relation=history.length?String(history.at(-1).value||"neutral").toLowerCase():"neutral";
    const knowledge=meeting?`Met in chapter ${meeting.chapter}`:awareOut&&awareIn?"Mutually aware":awareOut?`${item.name} is aware of ${other?.name}`:`Known by ${other?.name}`;
    const changes=history.map(event=>`${T("Chapter")} ${event.chapter}: ${event.value}`).join(" → ")||"No formal relationship recorded";
    return `<article class="relation-card ${relation in COLORS?relation:"neutral"}"><div class="relation-card-head"><strong>${entityNameLink(otherId,other?.name||otherId)}</strong><span>${escapeHtml(relation)}</span></div><p>${escapeHtml(knowledge)}</p><small>${escapeHtml(changes)}</small></article>`;
  }).join("")||'<p class="profile-empty">No relationships are known by this chapter.</p>';
  const activeMemberships=item.kind==="character"?state.memberships:item.kind==="organization"?derived.memberships.filter(m=>m.organization===id):[];
  const organizationNames=activeMemberships.map(m=>item.kind==="character"?`${entity(m.organization)?.name} — ${m.role}`:`${entity(m.character)?.name} — ${m.role}`);
  const locationVisitors=item.kind==="location"?[...new Set(events.flatMap(locationCharacterIds))].map(visitorId=>entity(visitorId)?.name||visitorId):[];
  const currentLocation=item.kind==="character"?derived.locations.get(id):null,movementEvents=item.kind==="character"?events.filter(event=>event.type==="movement"&&event.source===id):[];
  const residenceEvents=events.filter(event=>event.type==="residency"&&(event.source===id||event.location===id)),activeResidences=item.kind==="character"?derived.residences.filter(link=>link.character===id):item.kind==="location"?derived.residences.filter(link=>link.location===id):[];
  const locationHistory=movementEvents.length||residenceEvents.length?profileSection("profile-locations","Travel & residences",`${movementEvents.length?`<h3>Movement</h3><div class="history-table">${movementEvents.map(event=>`<div><span>${T("Chapter")} ${event.chapter}</span><strong>${escapeHtml(entity(event.location)?.name||event.location||"Unknown location")}</strong><em>${richText(event.description||"Moved")}</em></div>`).join("")}</div>`:""}${residenceEvents.length?`<h3>Residence history</h3><div class="history-table">${residenceEvents.map(event=>`<div><span>${T("Chapter")} ${event.chapter}</span><strong>${escapeHtml(item.kind==="character"?(entity(event.location)?.name||event.location):(entity(event.source)?.name||event.source))}</strong><em>${escapeHtml(event.action==="end"?"Residence ended":event.value||"Resident")}</em></div>`).join("")}</div>`:""}`,"Whereabouts"):"";
  const profilePovIds=item.kind==="location"?[...new Set(events.flatMap(locationCharacterIds))]:[];
  const activeOrganizationLocations=item.kind==="organization"?derived.organizationLocations.filter(link=>link.organization===id):item.kind==="location"?derived.organizationLocations.filter(link=>link.location===id):[];
  const organizationLocationEvents=events.filter(event=>event.type==="organization_location");
  const organizationLocationBody=organizationLocationEvents.length?`<div class="history-table">${organizationLocationEvents.map(event=>`<div><span>${T("Chapter")} ${event.chapter}</span><strong>${escapeHtml(item.kind==="organization"?(entity(event.location)?.name||event.location):(entity(event.source)?.name||event.source))}</strong><em>${escapeHtml(event.action==="close"?`${event.value||"Location"} closed`:event.value||"Branch")}</em></div>`).join("")}</div>`:"";
  const parentLink=item.kind==="location"?derived.locationParents.find(link=>link.child===id):null,childLinks=item.kind==="location"?derived.locationParents.filter(link=>link.parent===id):[],lineageIds=item.kind==="location"?locationLineage(id,derived):[],isMasterLocation=item.kind==="location"&&lineageIds[0]===id;
  const locationNetwork=item.kind==="location"?profileSection("profile-places","Place network",`${parentLink?`<button type="button" class="location-up-link" data-open-location="${escapeHtml(parentLink.parent)}">← Go up to ${escapeHtml(entity(parentLink.parent)?.name||parentLink.parent)}</button>`:""}${lineageIds.length?`<h3>Hierarchy</h3><nav class="location-breadcrumb" aria-label="Location hierarchy">${lineageIds.map((locationId,index)=>index===lineageIds.length-1?`<span aria-current="page">${escapeHtml(entity(locationId)?.name||locationId)}</span>`:`<button type="button" data-open-location="${escapeHtml(locationId)}">${escapeHtml(entity(locationId)?.name||locationId)}</button><i>›</i>`).join("")}</nav>`:""}${childLinks.length?`<h3>Contains</h3><div class="location-nav-chips">${childLinks.map(link=>`<button type="button" data-open-location="${escapeHtml(link.child)}"><span>${escapeHtml(entity(link.child)?.locationType||"Place")}</span>${escapeHtml(entity(link.child)?.name||link.child)}</button>`).join("")}</div>`:""}${activeResidences.length?`<h3>Residents & long-term bases</h3>${chipList(activeResidences.map(link=>`${entity(link.character)?.name} — ${link.role}`))}`:""}${activeOrganizationLocations.length?`<h3>Organizations based here</h3>${chipList(activeOrganizationLocations.map(link=>`${entity(link.organization)?.name} — ${link.role}`))}`:""}${organizationLocationBody}`,"Hierarchy, residents, and organizations"):"";
  const branchArchives=isMasterLocation?childLinks.map(link=>{const locationIds=[link.child,...locationDescendants(link.child,derived)],locationSet=new Set(locationIds),branchEvents=data.events.filter(event=>event.chapter<=profileChapter&&locationSet.has(event.location)).sort((a,b)=>a.chapter-b.chapter||(a.order||0)-(b.order||0));return {id:link.child,locationIds,events:branchEvents};}).filter(branch=>branch.events.length):[];
  const descendantArchive=branchArchives.length?profileSection("profile-sub-locations","Sub-location activity",`<p class="sub-location-explainer">This master location keeps its own timeline separate. Open a branch only when you want the events recorded inside its descendant places.</p><div class="sub-location-archive">${branchArchives.map(branch=>{const lastChapter=branch.events.at(-1)?.chapter;return `<details data-sub-location-branch="${escapeHtml(branch.id)}"><summary><div><span>${escapeHtml(entity(branch.id)?.locationType||"Place")}</span><strong>${escapeHtml(entity(branch.id)?.name||branch.id)}</strong></div><div><b>${branch.locationIds.length} place${branch.locationIds.length===1?"":"s"}</b><b>${branch.events.length} event${branch.events.length===1?"":"s"}</b><small>through chapter ${lastChapter}</small></div></summary><div class="sub-location-branch-body"><p>Open to load this branch.</p></div></details>`;}).join("")}</div>`,"Collapsed descendant archive"):"";
  const organizationPlaces=item.kind==="organization"&&(activeOrganizationLocations.length||organizationLocationEvents.length)?profileSection("profile-places","Locations & branches",`${chipList(activeOrganizationLocations.map(link=>`${entity(link.location)?.name} — ${link.role}`))}${organizationLocationBody}`,"Organization map"):locationNetwork;
  const timeline=profileEvents.map(event=>{
    const counterpart=event.target&&event.target!==id?entity(event.target)?.name:event.source!==id?entity(event.source)?.name:null;
    return `<li class="profile-event-link" data-event-index="${profileStops.findIndex(stop=>stop.chapter===event.chapter)}" data-event-chapter="${event.chapter}"><span class="timeline-dot event-${escapeHtml(actionKey(event))}"></span><div><div class="timeline-meta"><strong>${T("Chapter")} ${event.chapter}</strong><span>${escapeHtml(event.type)}</span>${personasOf(event).size?`<b class="event-persona">${escapeHtml(personaListText(event))}</b>`:""}</div><p>${richText(event.description||event.type)}${counterpart?` <em>· ${richText(counterpart)}</em>`:""}${event.location&&event.location!==id?` <em>· at ${richText(entity(event.location)?.name||event.location)}</em>`:""}</p>${actionPaidHtml(event)}${chapterCitation(event)}</div></li>`;
  }).join("");
  const cultivationBody=cultivation.length?`<div class="progression-list">${cultivation.map((event,index)=>`<button type="button" class="progression-event" data-event-index="${profileStops.findIndex(stop=>stop.chapter===event.chapter)}"><span class="progression-index">${escapeHtml(event.level||index+1)}</span><div><strong>${escapeHtml(cultivationDisplay(event))}</strong><p>${cultivationDisplay(event).toLowerCase()===cultivationCanonical(event).toLowerCase()?"Canonical tier":`Equivalent to ${escapeHtml(cultivationCanonical(event))}`} · Chapter ${event.chapter}</p></div><span class="progression-jump">View event →</span></button>`).join("")}</div>`:"";
  const membershipBody=membershipEvents.length?`<div class="history-table">${membershipEvents.map(event=>`<div><span>${T("Chapter")} ${event.chapter}</span><strong>${escapeHtml(item.kind==="organization"?(entity(event.source)?.name||event.source):(entity(event.target)?.name||event.target))}</strong><em>${escapeHtml(event.action==="leave"?"Left":event.action==="reveal"?`${event.value||"Member"} · revealed`:event.value||"Member")}</em></div>`).join("")}</div>`:"";
  const initialProfilePov=item.kind==="location"?(profilePovIds.includes(locationPovId)?locationPovId:profilePovIds[0]||null):null,stopsForProfilePov=povId=>{const filtered=povId?profileEvents.filter(event=>locationCharacterIds(event).includes(povId)):profileEvents,map=new Map();filtered.forEach(event=>{if(!map.has(event.chapter))map.set(event.chapter,[]);map.get(event.chapter).push(event);});return [...map].map(([chapter,stopEvents])=>({chapter,events:stopEvents}));},initialNavigatorStops=stopsForProfilePov(initialProfilePov),marksForStops=stops=>stops.map((stop,index)=>{const types=[...new Set(stop.events.map(event=>event.type))];return `<button type="button" class="event-mark${index===stops.length-1?" active":""}" style="left:${stops.length===1?50:index/(stops.length-1)*100}%;--marker-fill:${eventMarkerFill(stop.events)}" data-event-index="${index}" title="${T("Chapter")} ${stop.chapter} · ${escapeHtml(types.join(", "))}" aria-label="${T("Chapter")} ${stop.chapter} ${escapeHtml(types.join(", "))}"></button>`;}).join("");
  const profilePovPicker=item.kind==="location"?`<label class="profile-pov-picker"><span>Character event POV</span><select id="profile-pov-select"><option value="">All characters (combined)</option>${profilePovIds.map(characterId=>`<option value="${escapeHtml(characterId)}"${initialProfilePov===characterId?" selected":""}>${escapeHtml(entity(characterId)?.name||characterId)}</option>`).join("")}</select></label>`:"";
  const eventNavigator=profileStops.length?profileSection("profile-events","Story event navigator",`<p class="profile-snapshot-note">The dossier above shows the end of ${escapeHtml(volumeSnapshot.name)}. Use this scroller to inspect each change through chapter ${profileChapter}.</p><div class="profile-event-navigator">${profilePovPicker}<div class="event-slider-head"><span>Chapter stop <strong id="profile-event-position">${initialNavigatorStops.length}</strong> of <span id="profile-event-total">${initialNavigatorStops.length}</span></span><span id="profile-event-chapter">${T("Chapter")} ${initialNavigatorStops.at(-1)?.chapter||profileChapter}</span></div><div class="event-range-row"><button type="button" id="profile-event-previous" aria-label="Previous event">−</button><div class="event-range-wrap"><input id="profile-event-range" type="range" min="0" max="${Math.max(0,initialNavigatorStops.length-1)}" value="${Math.max(0,initialNavigatorStops.length-1)}" step="1"><div class="event-marks">${marksForStops(initialNavigatorStops)}</div></div><button type="button" id="profile-event-next" aria-label="Next event">+</button></div><div class="event-marker-legend"><span class="cultivation">Cultivation</span><span class="relationship">Relationship</span><span class="status">Status</span><span class="alias">Alias</span><span class="membership">Membership</span><span class="movement">Travel</span><span class="residency">Residence</span><span class="location-parent">Hierarchy</span><span class="organization-location">Org location</span><span class="meeting">Meeting</span><span class="awareness">Awareness</span><span class="mention">Mention / appearance</span><span class="note">Story note</span></div><article id="profile-event-detail" class="profile-event-detail"></article></div>`,item.kind==="location"?"Character-filtered place history":"Changes through volume end"):"";
  const toc=["Overview",profile.history?"Biography":null,item.kind==="character"&&profile.appearance?"Appearance":null,item.kind==="character"&&profile.personality?"Personality":null,item.kind==="character"&&(cultivation.length||profile.abilities?.length)?"Cultivation":null,locationHistory?"Locations":null,item.kind!=="character"&&(profile.purpose||profile.traits?.length)?"Purpose":null,organizationPlaces?"Places":null,descendantArchive?"Sub-locations":null,(activeMemberships.length||membershipEvents.length)?"Affiliations":null,relationIds.length?"Relationships":null,profileStops.length?"Events":null,profileEvents.length?"Chronology":null,(profile.achievements?.length||profile.trivia?.length)?"Trivia":null].filter(Boolean);
  const sectionId=label=>`profile-${label.toLowerCase()}`;
  const portraitUrl=safeImageUrl(profile.image||"");
  const heroBadgeValues=item.kind==="character"?[state.status!=="unknown"?statusText(state.status):null,state.realm!=="Unrevealed"?state.realm:null,currentLocation?entity(currentLocation.location)?.name:null,...(profile.roles||[]).slice(0,2)]:item.kind==="organization"?[activeMemberships.length?`${activeMemberships.length} active members`:null,...(profile.roles||[]).slice(0,3)]:[item.locationType||"Location",activeResidences.length?`${activeResidences.length} residents`:null,locationVisitors.length?`${locationVisitors.length} recorded visitors`:null];
  const heroBadges=heroBadgeValues.filter(Boolean).map(value=>`<span class="${value===state.status?`status-${escapeHtml(state.status)}`:""}">${escapeHtml(value)}</span>`).join("");
  const genders=events.filter(e=>e.type==="gender"&&e.source===id),ages=events.filter(e=>e.type==="age"&&e.source===id),latestGenderEvent=genders.at(-1),latestAgeEvent=ages.at(-1);
  const citedFact=(value,event)=>event?`${value} | ${event.chapter}${event.sourceUrl?` | ${event.sourceUrl}`:""}`:value;
  const coreInfoboxFacts=item.kind==="character"?[
    fact("Species",profile.species||"Unknown"),fact("Gender",citedFact(state.gender,latestGenderEvent)),fact("Age",citedFact(state.age,latestAgeEvent)),fact("Presence",state.appeared===null||state.appeared>profileChapter?"Mentioned, not appeared":"Appeared"),fact("Status",statusText(state.status)),fact("Cultivation",state.appeared===null||state.appeared>profileChapter?"Unrevealed":state.realm.toLowerCase()===state.canonicalRealm.toLowerCase()?realmText(state):`${realmText(state)} (equivalent to ${state.canonicalRealm})`),fact("Current location",currentLocation?`${entity(currentLocation.location)?.name||currentLocation.location}${currentLocation.organization&&currentLocation.organization!==currentLocation.location?` · ${entity(currentLocation.organization)?.name||currentLocation.organization}`:""}`:"Unknown"),fact("First mentioned",state.mentioned!==null?`${T("Chapter")} ${state.mentioned}`:""),fact("First appearance",state.appeared!==null&&state.appeared<=profileChapter?`${T("Chapter")} ${state.appeared}`:""),fact("Affiliations",organizationNames.join(", ")||"None")
  ].join(""):item.kind==="organization"?[fact("Type","Organization"),fact("Introduced",`${T("Chapter")} ${item.intro}`),fact("Active members",String(activeMemberships.length)),fact("Active locations",String(activeOrganizationLocations.length)),fact("Purpose",profile.purpose||"Unknown")].join(""):[fact("Type",item.locationType||"Location"),fact("Inside",parentLink?entity(parentLink.parent)?.name:""),fact("Contains",String(childLinks.length)),fact("Residents",String(activeResidences.length)),fact("Introduced",`${T("Chapter")} ${item.intro}`),fact("Recorded visitors",String(locationVisitors.length)),fact("Organizations",String(activeOrganizationLocations.length)),fact("Description",profile.purpose||item.description||"Unknown")].join("");
  const infoboxFacts=coreInfoboxFacts+(profile.facts||[]).map(item=>fact(item.label,item.value)).join("");
  const overview=profileSection("profile-overview","Overview",`${item.description?`<p class="lead-copy">${richText(item.description)}</p>`:""}<div class="volume-snapshot-banner"><span>End-of-volume snapshot</span><strong>${escapeHtml(volumeSnapshot.name)} · Chapter ${profileChapter}</strong></div><div class="overview-stat-grid"><article><span>${item.kind==="character"?"Presence by volume end":"Known by volume end"}</span><strong>${escapeHtml(item.kind==="character"?(state.appeared===null||state.appeared>profileChapter?"Mentioned":"Appeared"):item.kind==="organization"?"Known organization":"Known location")}</strong></article><article><span>Events through volume end</span><strong>${events.length}</strong></article><article><span>${item.kind==="character"?"Known aliases":item.kind==="organization"?"Active members":"Recorded visitors"}</span><strong>${item.kind==="character"?aliases.length:item.kind==="organization"?activeMemberships.length:locationVisitors.length}</strong></article></div>`,"Volume-end knowledge");
  const biography=profile.history?profileSection("profile-biography",item.kind==="character"?"Biography":"History",`<p>${richText(profile.history)}</p>`,"Story"):"";
  const appearance=item.kind==="character"&&profile.appearance?profileSection("profile-appearance","Appearance",`<p>${richText(profile.appearance)}</p>`,"Physical description"):"";
  const personality=item.kind==="character"&&profile.personality?profileSection("profile-personality","Personality",`<p>${richText(profile.personality)}</p>`,"Characterization"):"";
  const powerOrPurpose=item.kind==="character"?(cultivation.length||profile.abilities?.length?profileSection("profile-cultivation",`${trackName(state.track)} & abilities`,`${cultivationBody}${profile.abilities?.length?`<h3>Known abilities</h3>${proseList(profile.abilities)}`:""}`,"Progression"):""):(profile.purpose||profile.traits?.length?profileSection("profile-purpose",item.kind==="location"?"Description & features":"Purpose & identity",`${profile.purpose?`<p>${richText(profile.purpose)}</p>`:""}${profile.traits?.length?`<h3>${item.kind==="location"?"Notable features":"Defining traits"}</h3>${chipList(profile.traits)}`:""}`,item.kind==="location"?"Location":"Organization"):"");
  const affiliations=activeMemberships.length||membershipEvents.length?profileSection("profile-affiliations","Affiliations",`${chipList(organizationNames)}${membershipBody}`,"Organizations"):"";
  const relationships=relationIds.length?profileSection("profile-relationships","Relationships",`<div class="relation-grid">${relationCards}</div>`,"Connections"):"";
  const chronology=profileEvents.length?profileSection("profile-chronology","Complete chronology",`<div class="chronology-scroll"><ol class="profile-timeline">${timeline}</ol></div>`,`${profileEvents.length} recorded events`):"";
  const achievementBlock=profile.achievements?.length?`<article><h3>Achievements</h3>${achievementList(profile.achievements)}</article>`:"",triviaBlock=profile.trivia?.length?`<article><h3>Trivia</h3>${proseList(profile.trivia)}</article>`:"";
  const trivia=achievementBlock||triviaBlock?profileSection("profile-trivia","Achievements & trivia",`<div class="trivia-grid">${achievementBlock}${triviaBlock}</div>`,"Additional information"):"";
  $("#profile-title").textContent=shownName;
  $("#profile-body").innerHTML=`
    <article class="wiki-profile ${item.kind} ${item.gender||item.kind}">
      <header class="profile-hero ${item.gender||item.kind}">
        <div class="hero-copy"><span class="hero-kicker">${item.kind==="character"?"Character dossier":item.kind==="organization"?"Organization archive":"Location archive"} · ${escapeHtml(volumeSnapshot.name)} through chapter ${profileChapter}</span><h1>${entityNameLink(item.id,shownName,"profile-wiki-name")}</h1>${profile.subtitle||item.description?`<p>${richText(profile.subtitle||item.description)}</p>`:""}${heroBadges?`<div class="hero-badges">${heroBadges}</div>`:""}</div>
        <button type="button" class="chapter-ref-toggle profile-hero-toggle" data-chapter-ref-toggle aria-pressed="false" title="Hover marked text to reveal its chapter"><span aria-hidden="true">🔖</span> Chapter refs</button>
        <div class="hero-orbit"><span>${escapeHtml(initials)}</span><i></i><i></i><i></i></div>
      </header>
      <nav class="profile-mobile-nav" aria-label="Profile sections">${["Overview","Cultivation","Locations","Places","Sub-locations","Events","Relationships","Chronology"].filter(label=>toc.includes(label)).map(label=>`<a href="#${sectionId(label)}">${escapeHtml(label)}</a>`).join("")}</nav>
      <div class="wiki-layout">
        <aside class="profile-toc"><strong>Contents</strong><ol>${toc.map(label=>`<li><a href="#${sectionId(label)}">${escapeHtml(label)}</a></li>`).join("")}</ol></aside>
        <main class="wiki-article">
          ${profile.quote?`<blockquote><span>“</span><p>${richText(profile.quote)}</p><cite>— ${escapeHtml(shownName)}</cite></blockquote>`:""}
          ${overview}${biography}${appearance}${personality}${powerOrPurpose}${locationHistory}${organizationPlaces}${descendantArchive}${affiliations}${relationships}${eventNavigator}${chronology}${trivia}
        </main>
        <aside class="profile-infobox${portraitUrl?"":" no-portrait"}">
          ${portraitUrl?`<div class="portrait-card ${item.gender||item.kind}"><img src="${escapeHtml(portraitUrl)}" alt="" loading="lazy" decoding="async"><small>${escapeHtml(profile.subtitle||kindLabel(item))}</small></div>`:""}
          <div class="infobox-name"><span>${escapeHtml(kindLabel(item))}</span><strong>${escapeHtml(shownName)}</strong></div>
          <dl>${infoboxFacts}</dl>
          <section><h3>Names & identities</h3>${chipList([shownName,...nameChanges.map(event=>event.value),...aliases.map(event=>event.value)])}</section>
          ${statuses.length?`<section><h3>Status history</h3>${proseList(statuses.map(event=>citedFact(event.value,event)))}</section>`:""}
          ${genders.length?`<section><h3>Gender history</h3>${proseList(genders.map(event=>citedFact(event.value,event)))}</section>`:""}
          ${ages.length?`<section><h3>Age history</h3>${proseList(ages.map(event=>citedFact(event.value,event)))}</section>`:""}
        </aside>
      </div>
    </article>`;
  syncChapterRefToggles(document.body.classList.contains("show-chapter-refs"));
  $("#profile-body").onclick=event=>{const navigation=event.target.closest("[data-open-location]");if(!navigation)return;event.preventDefault();const nextId=navigation.dataset.openLocation;if(!entity(nextId))return;selectedId=nextId;locationPovId=null;renderAll();openProfile(nextId);};
  document.querySelectorAll("#profile-body [data-sub-location-branch]").forEach(details=>details.addEventListener("toggle",()=>{if(!details.open||details.dataset.loaded)return;const branch=branchArchives.find(candidate=>candidate.id===details.dataset.subLocationBranch);if(!branch)return;const body=details.querySelector(".sub-location-branch-body"),eventsByLocation=new Map();branch.events.forEach(event=>{if(!eventsByLocation.has(event.location))eventsByLocation.set(event.location,[]);eventsByLocation.get(event.location).push(event);});body.innerHTML=`<div class="sub-location-groups">${branch.locationIds.filter(locationId=>eventsByLocation.has(locationId)).map(locationId=>{const locationEvents=eventsByLocation.get(locationId);return `<article class="sub-location-group"><header><button type="button" data-open-location="${escapeHtml(locationId)}"><span>${escapeHtml(entity(locationId)?.locationType||"Place")}</span><strong>${escapeHtml(entity(locationId)?.name||locationId)}</strong></button><b>${locationEvents.length} event${locationEvents.length===1?"":"s"}</b></header><div>${locationEvents.map(event=>`<section><span>${T("Chapter")} ${event.chapter}</span><i class="event-type event-${escapeHtml(actionKey(event))}">${escapeHtml(actionName(event))}</i><p>${richText(event.description||event.type)}${chapterCitation(event)}</p></section>`).join("")}</div></article>`;}).join("")}</div>`;details.dataset.loaded="true";}));
  const profileImage=$("#profile-body .portrait-card img");if(profileImage){const hideBrokenPortrait=()=>{profileImage.closest(".portrait-card")?.remove();$("#profile-body .profile-infobox")?.classList.add("no-portrait");};profileImage.addEventListener("error",hideBrokenPortrait,{once:true});if(profileImage.complete&&!profileImage.naturalWidth)hideBrokenPortrait();}
  if(!$("#profile-modal").open)$("#profile-modal").showModal();
  openProfileId=item.id;cacheActiveVolume();
  if(profileStops.length){
    const range=$("#profile-event-range"),previous=$("#profile-event-previous"),next=$("#profile-event-next"),detail=$("#profile-event-detail"),marks=$("#profile-body .event-marks");let navigatorStops=initialNavigatorStops;
    const showEvent=(rawIndex,jump=false)=>{
      if(!navigatorStops.length)return;const index=Math.max(0,Math.min(navigatorStops.length-1,Number(rawIndex))),stop=navigatorStops[index];
      range.value=index;$("#profile-event-position").textContent=index+1;$("#profile-event-chapter").textContent=`${T("Chapter")} ${stop.chapter}`;previous.disabled=index===0;next.disabled=index===navigatorStops.length-1;
      document.querySelectorAll(".event-mark").forEach(mark=>mark.classList.toggle("active",Number(mark.dataset.eventIndex)===index));
      detail.innerHTML=`<div class="event-detail-heading"><strong>${T("Chapter")} ${stop.chapter}</strong><span>${stop.events.length} change${stop.events.length===1?"":"s"}</span></div><div class="event-detail-list">${stop.events.map(event=>{const counterpartId=event.target&&event.target!==id?event.target:event.source!==id?event.source:null,placeId=event.location&&event.location!==id?event.location:null;return `<article><span class="event-type event-${escapeHtml(actionKey(event))}">${escapeHtml(actionName(event))}</span><div><p>${richText(event.description||event.type)}</p>${counterpartId?`<small>Connected identity: ${entityNameLink(counterpartId)}</small>`:""}${placeId?`<small>Location: ${entityNameLink(placeId)}</small>`:""}${chapterCitation(event)}</div></article>`;}).join("")}</div>`;
      if(jump)$("#profile-events").scrollIntoView({behavior:"smooth",block:"start"});
    };
    const bindMarks=()=>document.querySelectorAll("#profile-body .event-mark").forEach(mark=>mark.onclick=()=>showEvent(mark.dataset.eventIndex));
    const selectProfilePov=(povId,requestedChapter=null,jump=false)=>{navigatorStops=stopsForProfilePov(povId);const picker=$("#profile-pov-select");if(picker)picker.value=povId||"";range.max=Math.max(0,navigatorStops.length-1);$("#profile-event-total").textContent=navigatorStops.length;marks.innerHTML=marksForStops(navigatorStops);bindMarks();const requestedIndex=requestedChapter===null?-1:navigatorStops.findIndex(stop=>stop.chapter===Number(requestedChapter));showEvent(requestedIndex>=0?requestedIndex:navigatorStops.length-1,jump);};
    range.addEventListener("input",()=>showEvent(range.value));previous.onclick=()=>showEvent(Number(range.value)-1);next.onclick=()=>showEvent(Number(range.value)+1);
    bindMarks();const profilePovSelect=$("#profile-pov-select");if(profilePovSelect)profilePovSelect.onchange=event=>{const chapter=navigatorStops[Number(range.value)]?.chapter;selectProfilePov(event.currentTarget.value||null,chapter);};
    document.querySelectorAll(".progression-event,.profile-event-link").forEach(element=>element.addEventListener("click",event=>{if(event.target.closest("a"))return;if(item.kind==="location"){const chapter=Number(element.dataset.eventChapter),povId=element.dataset.characterPov||null;if(povId)selectProfilePov(povId,chapter,true);else{const index=navigatorStops.findIndex(stop=>stop.chapter===chapter);if(index>=0)showEvent(index,true);else selectProfilePov(null,chapter,true);}}else showEvent(element.dataset.eventIndex,true);}));
    const focusedIndex=focusChapter===null?-1:navigatorStops.findIndex(stop=>stop.chapter===Number(focusChapter));showEvent(focusedIndex>=0?focusedIndex:navigatorStops.length-1,focusedIndex>=0);
  }
}

function deleteIdentity(id){const item=entity(id);if(!item)return;const eventCount=data.events.filter(event=>eventInvolves(event,id)).length;if(!confirm(`Delete ${item.name} and ${eventCount} connected events?`))return;data.entities=data.entities.filter(candidate=>candidate.id!==id);data.events=data.events.filter(event=>!eventInvolves(event,id));if(selectedId===id)selectedId=null;if(locationPovId===id)locationPovId=null;if($("#entity-form").elements.editingId.value===id)resetEntityEditor();saveData();renderAll();toast(`${item.name} deleted`);}

function isCreationManagedEvent(record){
  if(!record)return false;
  if(record.creationManaged===true||record.identityIntro===true||record.initial===true)return true;
  const item=entity(record.source);
  if(!item)return false;
  if(item.kind==="character"&&record.type==="mention"&&record.chapter===validChapter(item.mentioned)&&/first time| is mentioned\.?$/i.test(record.description||""))return true;
  if(item.kind==="character"&&record.type==="appearance"&&record.chapter===validChapter(item.appeared)&&/first time| appears alive\.?$/i.test(record.description||""))return true;
  return item.kind!=="character"&&record.type==="note"&&/ is introduced\.?$/i.test(record.description||"");
}
function creationEventsFor(item){return orderedEvents().filter(record=>record.source===item?.id&&isCreationManagedEvent(record));}
function isAutomaticCreationDescription(record){
  if(!record)return true;
  if(record.type==="mention")return / is mentioned(?: for the first time)?\.?$/i.test(record.description||"");
  if(record.type==="appearance")return / appears(?: alive| for the first time)?\.?$/i.test(record.description||"");
  if(record.type==="cultivation")return /'s .+ is revealed as/i.test(record.description||"");
  return record.type==="note"&&/ is introduced\.?$/i.test(record.description||"");
}

let renderedChapterSources=undefined;
let orderChapter = null, orderDragRow = null;
function chaptersWithEvents(){return [...new Set(data.events.map(event=>Number(event.chapter)))].filter(Number.isFinite).sort((a,b)=>a-b);}
function commitEventOrder(ids){
  ids.forEach((id,index)=>{const record=data.events.find(event=>event.id===id);if(record)record.order=index+1;});
  saveData();renderAll();
}
function stepOrderChapter(direction){
  const chapters=chaptersWithEvents();if(!chapters.length)return;
  const at=chapters.indexOf(orderChapter),next=at<0?0:Math.max(0,Math.min(chapters.length-1,at+direction));
  orderChapter=chapters[next];renderOrderEditor();
}
// Reordering is scoped to one chapter because that is the only place order has any meaning:
// events sort by chapter first. So the list never grows with the size of the novel.
function trackRowMarkup(track){
  return `<div class="track-row" data-id="${escapeHtml(track.id)}"><label class="field"><span>Track name</span><input class="track-name" value="${escapeHtml(track.name||"")}" placeholder="Authority" /></label><label class="field"><span>Ranks, lowest first — one per line</span><textarea class="track-levels" data-plain-text rows="6" placeholder="G&#10;F&#10;E&#10;S-&#10;S&#10;S+&#10;Divine">${escapeHtml((track.levels||[]).join("\n"))}</textarea></label><button type="button" class="button ghost track-remove">Remove this track</button></div>`;
}
function renderTrackEditor(){
  const host=$("#track-rows");if(!host)return;
  host.innerHTML=progressionTracks().map(trackRowMarkup).join("");
  host.querySelectorAll(".track-remove").forEach(button=>button.onclick=()=>{
    if(host.querySelectorAll(".track-row").length<2){toast("Keep at least one track");return;}
    button.closest(".track-row").remove();
  });
}
function collectTrackRows(){
  return [...document.querySelectorAll("#track-rows .track-row")].map(row=>{
    const name=row.querySelector(".track-name").value.trim(),
      levels=row.querySelector(".track-levels").value.split("\n").map(line=>line.trim()).filter(Boolean);
    return {id:row.dataset.id||slugForTrack(name),name:name||"Progression",levels};
  }).filter(track=>track.levels.length);
}
function slugForTrack(name){const base=String(name||"track").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"track";let id=base,n=2;while(progressionTracks().some(track=>track.id===id))id=`${base}-${n++}`;return id;}
let pickedOrderIds=new Set(),pickedChapter=null;
function renderCombineBar(){
  const bar=$("#order-combine");if(!bar)return;
  const picked=[...document.querySelectorAll("#order-list .order-pick-box:checked")].map(box=>box.dataset.id);
  bar.hidden=picked.length<2;
  $("#order-combine-count").textContent=`${picked.length} actions picked`;
}
// Combining writes no event of its own: it records that these actions belong to one moment, sits
// them together in the running order, and gives the reader one sentence in place of theirs.
function combinePickedActions(){
  const ids=[...document.querySelectorAll("#order-list .order-pick-box:checked")].map(box=>box.dataset.id),
    events=ids.map(id=>data.events.find(event=>event.id===id)).filter(Boolean);
  if(events.length<2){toast("Pick at least two actions to combine");return;}
  if(new Set(events.map(event=>event.chapter)).size>1){toast("A moment holds actions from one chapter");return;}
  data.moments=storyMoments().map(moment=>({...moment,members:(moment.members||[]).filter(id=>!ids.includes(id))})).filter(moment=>moment.members.length>1);
  data.moments.push({id:`moment-${Date.now().toString(36)}`,message:$("#order-combine-message").value.trim(),members:ids});
  const chapterIds=orderedEvents().filter(event=>event.chapter===events[0].chapter).map(event=>event.id),merged=[];
  let placed=false;
  chapterIds.forEach(id=>{if(!ids.includes(id)){merged.push(id);return;}if(placed)return;placed=true;merged.push(...ids);});
  pickedOrderIds.clear();$("#order-combine-message").value="";
  commitEventOrder(merged);
  toast(`${ids.length} actions now happen as one moment`);
}
// The message on an action is prose — sometimes written by hand, sometimes generated and then
// left behind when a field changed. What the action actually does is its subject, its second
// identity and its place, so the row shows those from the record rather than from the sentence.
function actionSubjectLine(event){
  const name=id=>id?(entity(id)?.name||id):"",
    worn=personasOf(event),
    parts=[name(event.source)+(worn.get(event.source)?` as ${worn.get(event.source)}`:""),name(event.target)+(worn.get(event.target)?` as ${worn.get(event.target)}`:""),event.location?`at ${name(event.location)}${event.branch?` · ${name(event.branch)}`:""}`:"",(event.mentions||[]).length?`speaks of ${event.mentions.map(name).join(", ")}`:""].filter(Boolean);
  return parts.length?parts.join(" → ").replace(" → at "," · at ") : "";
}
// Derivation quietly ignores an action whose parts are the wrong kind — a residence at an
// organisation, a subsystem of a character. It saved, it reads properly, and nothing happens on
// the graph. Rather than leave that to be discovered by staring at it, the row says so.
function actionEffectProblem(event){
  const kind=id=>entity(id)?.kind||"",type=String(event.type);
  const needs=(ok,message)=>ok?"":message;
  if(event.branch&&kind(event.location)!=="organization")return "a branch needs its organization named as where this happened";
  if(type==="residency")return needs(kind(event.source)==="character"&&["location","organization"].includes(kind(event.location)),"a residence needs a character and somewhere to be based");
  if(type==="movement")return needs(kind(event.source)==="character"&&["location","organization"].includes(kind(event.location)),"travel needs a character and somewhere to go");
  if(type==="organization_location")return needs(kind(event.source)==="organization"&&kind(event.location)==="location","an organization place needs an organization and a place");
  if(type==="location_parent")return needs(kind(event.source)==="location"&&["location","organization"].includes(kind(event.location)),"nesting needs a place and something to put it inside");
  if(type==="system_host")return needs(kind(event.source)==="system"&&kind(event.target)==="character","a bond needs a system and a character");
  if(type==="system_parent"||type==="system_merge")return needs(kind(event.source)==="system"&&kind(event.target)==="system","this needs two systems");
  if(type==="system_location")return needs(kind(event.source)==="system"&&["location","organization"].includes(kind(event.location)),"a system place needs a system and somewhere it runs");
  if(type==="system_rank"||type==="system_end")return needs(kind(event.source)==="system","this needs a system");
  if(type==="departure")return needs(["character","organization","location","system"].includes(kind(event.source)),"this needs somebody or somewhere to be gone");
  if(type==="part_of")return needs(kind(event.source)==="character"&&kind(event.target)==="character","this needs a person and the figure they were picked out of");
  if(type==="identity_parent")return needs(IDENTITY_KINDS.has(kind(event.source))&&IDENTITY_KINDS.has(kind(event.target)),"this needs two identities");
  if(type==="membership")return needs(kind(event.source)==="character"&&Boolean(event.target),"a membership needs a character and an organization");
  if(["awareness","meeting","relationship"].includes(type))return needs(kind(event.source)==="character"&&kind(event.target)==="character","this needs two characters");
  if(type==="conversation")return needs([...new Set([event.source,...(event.characters||[])])].filter(id=>CAN_SPEAK.has(kind(id))).length>1,"a conversation needs at least two taking part");
  if(type.startsWith("quest_"))return needs(kind(event.source)==="quest","a quest action needs a quest as its subject");
  return "";
}
// The commonest slip of all: the message says one name and the action is about another. It
// happens because a run of actions keeps the last subject, and because a message written by hand
// survives a change of subject underneath it. Either way the graph obeys the record and the
// reader believes the sentence, so the two are compared here.
function namesWord(text,name){
  const word=String(name||"").trim();
  if(word.length<3)return false;
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}(?:[^\\p{L}\\p{N}]|$)`,"iu").test(String(text||""));
}
function messageMismatch(event){
  const text=String(event.description||""),subject=entity(event.source);
  if(!text||!subject)return "";
  const own=[event.source,event.target,event.location,...(event.characters||[])].filter(Boolean),
    ownNames=own.map(id=>entity(id)?.name).filter(Boolean);
  if(ownNames.some(name=>namesWord(text,name)))return "";
  // "Midnight Inn" written where the place is the Midnight Inn Estate is a shorter way of saying
  // the same thing, not somebody else.
  const nearOwn=name=>ownNames.some(own=>{const a=own.toLowerCase(),b=String(name).toLowerCase();return a.includes(b)||b.includes(a);});
  const strangers=data.entities.filter(item=>!own.includes(item.id)&&!nearOwn(item.name)&&namesWord(text,item.name))
    .sort((a,b)=>(b.kind===subject.kind)-(a.kind===subject.kind)||b.name.length-a.name.length);
  return strangers.length?`the message names ${strangers[0].name}, but this action is about ${subject.name}`:"";
}
function orderRowHtml(event,index,total,moment,twin=0){
  return `<li class="order-row${event.ghost?" order-row-ghost":""}${moment?" order-row-moment":""}${twin?" order-row-twin":""}" data-id="${escapeHtml(event.id)}"><label class="order-pick" title="Pick this to combine it with another action"><input type="checkbox" class="order-pick-box" data-id="${escapeHtml(event.id)}" aria-label="Pick this action to combine" /></label><button type="button" class="order-grip" aria-label="Drag to reorder">⠿</button><span class="order-index">${index+1}</span><div class="order-body"><div class="order-facts"><i class="event-type event-${escapeHtml(actionKey(event))}">${escapeHtml(actionName(event))}</i>${actionSubjectLine(event)?`<b class="order-subject">${escapeHtml(actionSubjectLine(event))}</b>`:""}${twin?`<b class="order-twin" title="This does exactly what action ${twin} in this chapter already does — if it was meant for somebody else, open it and change the name">same action as ${twin}</b>`:""}${actionEffectProblem(event)?`<b class="order-inert" title="${escapeHtml(actionEffectProblem(event))} — as it stands the graph ignores this action">changes nothing</b>`:""}${messageMismatch(event)?`<b class="order-mismatch" title="${escapeHtml(messageMismatch(event))} — the graph follows the action, not the sentence">message names someone else</b>`:""}</div>${messageBoxHtml("order-message",event)}</div><div class="order-actions"><button type="button" class="order-ghost${event.ghost?" is-ghost":""}" data-id="${escapeHtml(event.id)}" aria-label="${event.ghost?"Show this action in the list again":"Hide this action from the list, keeping its effects"}" title="${event.ghost?"Ghost — hidden from the list, still in force":"Make this a ghost action"}">${event.ghost?"◌":"◍"}</button><button type="button" class="order-edit" data-id="${escapeHtml(event.id)}" aria-label="Open the full editor for this action">✎</button><button type="button" class="order-delete" data-id="${escapeHtml(event.id)}" aria-label="Delete this action" title="Delete this action">🗑</button><button type="button" class="order-up" data-id="${escapeHtml(event.id)}" aria-label="Move earlier"${index===0?" disabled":""}>↑</button><button type="button" class="order-down" data-id="${escapeHtml(event.id)}" aria-label="Move later"${index===total-1?" disabled":""}>↓</button></div></li>`;
}
// The head names a moment and carries the one sentence it is read by; its parts stay listed
// underneath, because they are still separate actions and are still reordered and edited there.
function momentHeadHtml(moment,rows){
  const parts=rows.filter(event=>(moment.members||[]).includes(event.id)).length;
  return `<li class="order-moment-head" data-moment="${escapeHtml(moment.id)}"><div class="order-moment-title"><b class="event-type event-moment">together</b><span>${parts} action${parts===1?"":"s"} land as one moment</span></div><textarea class="order-moment-message" data-plain-text data-moment="${escapeHtml(moment.id)}" rows="${messageRows(moment.message)}" placeholder="What this moment says — shown in place of the parts" aria-label="What this moment says">\n${escapeHtml(moment.message||"")}</textarea><div class="order-moment-actions"><button type="button" class="order-moment-up" data-moment="${escapeHtml(moment.id)}" aria-label="Move this whole moment earlier" title="Move the whole moment earlier">↑</button><button type="button" class="order-moment-down" data-moment="${escapeHtml(moment.id)}" aria-label="Move this whole moment later" title="Move the whole moment later">↓</button><button type="button" class="button ghost order-moment-split" data-moment="${escapeHtml(moment.id)}">Separate</button></div><label class="order-moment-open"><span>What it is made of</span><select class="order-moment-parts-mode" data-moment="${escapeHtml(moment.id)}"><option value="folded"${moment.showParts===false||moment.partsOpen===true?"":" selected"}>Folded away — the reader can open it</option><option value="open"${moment.partsOpen===true?" selected":""}>Shown open</option><option value="hidden"${moment.showParts===false?" selected":""}>Not shown at all</option></select></label></li>`;
}
function renderOrderEditor(){
  const list=$("#order-list");if(!list)return;
  const chapters=chaptersWithEvents();
  $("#order-count").textContent=`${chapters.length} chapter${chapters.length===1?"":"s"} with events`;
  if(!chapters.length){list.innerHTML='<li class="order-empty">No events yet.</li>';$("#order-position").textContent="";return;}
  if(orderChapter===null||!chapters.includes(orderChapter))orderChapter=chapters.includes(currentChapter)?currentChapter:chapters[0];
  if(pickedChapter!==orderChapter){pickedChapter=orderChapter;pickedOrderIds.clear();}
  const field=$("#order-chapter");if(field&&document.activeElement!==field)field.value=orderChapter;
  const rows=orderedEvents().filter(event=>Number(event.chapter)===orderChapter),at=chapters.indexOf(orderChapter);
  $("#order-prev").disabled=at<=0;$("#order-next").disabled=at>=chapters.length-1;
  $("#order-position").textContent=`${T("Chapter")} ${orderChapter} — ${rows.length} action${rows.length===1?"":"s"} · ${at+1} of ${chapters.length} chapters that have events`;
  const html=[];let openMoment=null;
  rows.forEach((event,index)=>{
    const moment=momentOf(event.id),
      // Two actions that do exactly the same thing are almost always one of them written under
      // the wrong name — the message is generated, so the repeat reads as if it were right.
      twin=rows.findIndex(other=>sameAction(other,event));
    if(moment&&moment!==openMoment)html.push(momentHeadHtml(moment,rows));
    openMoment=moment;
    html.push(orderRowHtml(event,index,rows.length,moment,twin>=0&&twin<index?twin+1:0));
  });
  list.innerHTML=html.join("");
  // Every action's message is editable in place, whatever produced it — including the ones the
  // identity form generates, which otherwise had no obvious way in.
  list.querySelectorAll(".order-message").forEach(bindMessageBox);
  list.querySelectorAll(".order-moment-message").forEach(field=>{
    growMessageBox(field);
    field.oninput=()=>growMessageBox(field);
    field.onchange=()=>{const moment=storyMoments().find(item=>item.id===field.dataset.moment);if(!moment)return;moment.message=field.value.trim();saveData();renderAll();toast("Moment updated");};
    field.onkeydown=event=>{if(event.key==="Enter"&&(event.metaKey||event.ctrlKey)){event.preventDefault();field.blur();}};
  });
  list.querySelectorAll(".order-moment-parts-mode").forEach(field=>field.onchange=()=>{
    const moment=storyMoments().find(item=>item.id===field.dataset.moment);if(!moment)return;
    delete moment.showParts;delete moment.partsOpen;
    if(field.value==="hidden")moment.showParts=false;else if(field.value==="open")moment.partsOpen=true;
    momentPartsFlipped.delete(moment.id);
    saveData();renderAll();
    toast(field.value==="hidden"?"Only the moment is shown":field.value==="open"?"Its parts arrive open":"Its parts arrive folded away");
  });
  list.querySelectorAll(".order-moment-split").forEach(button=>button.onclick=()=>{
    data.moments=storyMoments().filter(moment=>moment.id!==button.dataset.moment);
    saveData();renderAll();toast("Separated — each action takes its own turn again");
  });
  list.querySelectorAll(".order-pick-box").forEach(box=>{box.checked=pickedOrderIds.has(box.dataset.id);box.onchange=()=>{if(box.checked)pickedOrderIds.add(box.dataset.id);else pickedOrderIds.delete(box.dataset.id);renderCombineBar();};});
  renderCombineBar();
  list.querySelectorAll(".order-edit").forEach(button=>button.onclick=()=>loadEventEditor(button.dataset.id));
  list.querySelectorAll(".order-delete").forEach(button=>button.onclick=()=>{
    const record=data.events.find(event=>event.id===button.dataset.id);if(!record)return;
    const subject=entity(record.source)?.name||record.source;
    if(!confirm(`Delete this action?\n\nChapter ${record.chapter} · ${String(record.type).replaceAll("_"," ")} · ${subject}\n“${record.description||""}”\n\nWhatever it did to the graph is undone with it.`))return;
    data.events=data.events.filter(event=>event.id!==button.dataset.id);
    syncPresenceFromEvents(record.source,record.type);
    if($("#event-form").elements.editingId.value===button.dataset.id)resetEventEditor();
    saveData();renderAll();toast("Action deleted");
  });
  list.querySelectorAll(".order-ghost").forEach(button=>button.onclick=()=>{const record=data.events.find(event=>event.id===button.dataset.id);if(!record)return;if(record.ghost)delete record.ghost;else record.ghost=true;saveData();renderAll();toast(record.ghost?"Ghost action — its effects stay, it leaves the list":"Back in the list");});
  const idsInOrder=()=>[...list.querySelectorAll(".order-row")].map(row=>row.dataset.id);
  // A moment is one thing in the running order, so it moves as one — and what it steps over is
  // whatever stands next to it, a lone action or another moment entire.
  const blockAt=(ids,index)=>{
    const moment=momentOf(ids[index]);
    if(!moment)return {from:index,to:index};
    let from=index,to=index;
    while(from>0&&momentOf(ids[from-1])===moment)from--;
    while(to<ids.length-1&&momentOf(ids[to+1])===moment)to++;
    return {from,to};
  };
  const moveBlock=(ids,block,direction)=>{
    const neighbourIndex=direction<0?block.from-1:block.to+1;
    if(neighbourIndex<0||neighbourIndex>=ids.length)return null;
    const neighbour=blockAt(ids,neighbourIndex),
      moving=ids.slice(block.from,block.to+1),
      stepped=ids.slice(neighbour.from,neighbour.to+1),
      rest=ids.filter((id,index)=>index<Math.min(block.from,neighbour.from)||index>Math.max(block.to,neighbour.to)),
      head=ids.slice(0,Math.min(block.from,neighbour.from));
    return [...head,...(direction<0?[...moving,...stepped]:[...stepped,...moving]),...rest.slice(head.length)];
  };
  const swap=(id,direction)=>{
    const ids=idsInOrder(),from=ids.indexOf(id);if(from<0)return;
    const moment=momentOf(id);
    // Inside a moment the arrows reorder its own parts and never carry one out of it.
    if(moment){const block=blockAt(ids,from),to=from+direction;if(to<block.from||to>block.to)return;ids.splice(to,0,ids.splice(from,1)[0]);commitEventOrder(ids);return;}
    const to=from+direction;if(to<0||to>=ids.length)return;
    const target=momentOf(ids[to]);
    if(target){const next=moveBlock(ids,{from,to:from},direction);if(next)commitEventOrder(next);return;}
    ids.splice(to,0,ids.splice(from,1)[0]);commitEventOrder(ids);
  };
  const moveMoment=(momentId,direction)=>{
    const ids=idsInOrder(),first=ids.findIndex(id=>momentOf(id)?.id===momentId);if(first<0)return;
    const next=moveBlock(ids,blockAt(ids,first),direction);
    if(next)commitEventOrder(next);
  };
  list.querySelectorAll(".order-moment-up").forEach(button=>button.onclick=()=>moveMoment(button.dataset.moment,-1));
  list.querySelectorAll(".order-moment-down").forEach(button=>button.onclick=()=>moveMoment(button.dataset.moment,1));
  list.querySelectorAll(".order-up").forEach(button=>button.onclick=()=>swap(button.dataset.id,-1));
  list.querySelectorAll(".order-down").forEach(button=>button.onclick=()=>swap(button.dataset.id,1));
  // The drag listens on the window rather than capturing the handle: reordering moves the row —
  // and the handle inside it — through the DOM, which drops a pointer capture mid-drag.
  list.querySelectorAll(".order-grip").forEach(grip=>{
    grip.addEventListener("pointerdown",event=>{
      if(event.button!==undefined&&event.button!==0)return;
      event.preventDefault();
      orderDragRow=grip.closest(".order-row");orderDragRow.classList.add("order-dragging");
      const move=moveEvent=>{
        if(!orderDragRow)return;
        const others=[...list.querySelectorAll(".order-row:not(.order-dragging)")],
          before=others.find(row=>{const box=row.getBoundingClientRect();return moveEvent.clientY<box.top+box.height/2;});
        if(before)list.insertBefore(orderDragRow,before);else list.appendChild(orderDragRow);
      };
      const finish=()=>{
        window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",finish);window.removeEventListener("pointercancel",finish);
        if(!orderDragRow)return;
        orderDragRow.classList.remove("order-dragging");orderDragRow=null;commitEventOrder(idsInOrder());
      };
      window.addEventListener("pointermove",move);window.addEventListener("pointerup",finish);window.addEventListener("pointercancel",finish);
    });
  });
}
let renderedLexicon=null,editingLexiconTerm="",rollEntityId="";
function renderLexiconEditor(){
  const list=$("#lexicon-list");if(!list)return;
  const field=$("#lexicon-text");
  if(field&&document.activeElement!==field&&renderedLexicon!==data.lexicon){field.value=lexiconToText();renderedLexicon=data.lexicon;}
  const words=storyLexicon();
  list.innerHTML=words.length
    ?words.map(entry=>`<li class="lexicon-row${entry.term.toLowerCase()===editingLexiconTerm?" lexicon-editing":""}"><div><strong>${escapeHtml(entry.term)}${validChapter(entry.chapter)?`<b class="lexicon-chapter">First mentioned · chapter ${validChapter(entry.chapter)}</b>`:""}</strong>${entry.note?`<small>${escapeHtml(entry.note)}</small>`:""}<a href="${escapeHtml(safeExternalUrl(entry.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.url)}</a></div><div class="table-actions"><button type="button" class="button ghost lexicon-edit" data-term="${escapeHtml(entry.term)}">Edit</button><button type="button" class="button ghost lexicon-remove" data-term="${escapeHtml(entry.term)}">Remove</button></div></li>`).join("")
    :'<li class="lexicon-empty">No linked words yet. The first one you add starts linking itself everywhere it is written.</li>';
  $("#lexicon-add").textContent=editingLexiconTerm?"Save this word":"Add this word";
  $("#lexicon-cancel").hidden=!editingLexiconTerm;
  list.querySelectorAll(".lexicon-edit").forEach(button=>button.onclick=()=>{
    const entry=storyLexicon().find(item=>item.term===button.dataset.term);if(!entry)return;
    editingLexiconTerm=entry.term.toLowerCase();
    $("#lexicon-term").value=entry.term;$("#lexicon-url").value=entry.url;$("#lexicon-note").value=entry.note||"";$("#lexicon-chapter").value=validChapter(entry.chapter)||"";
    $("#lexicon-error").textContent="";renderLexiconEditor();$("#lexicon-term").focus();
  });
  list.querySelectorAll(".lexicon-remove").forEach(button=>button.onclick=()=>{
    data.lexicon=storyLexicon().filter(entry=>entry.term!==button.dataset.term);
    if(editingLexiconTerm===String(button.dataset.term).toLowerCase())clearLexiconInputs();
    renderedLexicon=null;saveData();renderAll();toast(`${button.dataset.term} no longer carries a link`);
  });
}
function clearLexiconInputs(){editingLexiconTerm="";["#lexicon-term","#lexicon-url","#lexicon-note","#lexicon-chapter"].forEach(id=>{const field=$(id);if(field)field.value="";});$("#lexicon-error").textContent="";}
// The two lists a reader actually asks for — every chapter somebody is in, and every chapter they
// are only talked about in — with the reading laid open so a wrong call can be taken back by hand.
const rollKinds=[["appeared","Appears in","Chapters this identity is actually in."],["mentioned","Mentioned in","Chapters that only speak of them. A chapter counted as both is counted as being there."]];
function rollGroupHtml(id,kind,title,note){
  const chapters=chapterRoll(id)[kind],{add,remove}=rollFixes(entity(id),kind),added=new Set(add),
    setAside=remove.filter(chapter=>autoChapterRoll(id)[kind].includes(chapter)).sort((a,b)=>a-b),
    name=entity(id)?.name||id;
  return `<div class="roll-group" data-kind="${kind}"><div class="roll-group-head"><h3>${title}</h3><span class="chip">${chapters.length} chapter${chapters.length===1?"":"s"}</span></div><p class="roll-note">${note}</p>`
    +(chapters.length
      ?`<ul class="roll-chips">${chapters.map(chapter=>`<li class="roll-chip${added.has(chapter)?" roll-chip-added":""}"><span>${T("Chapter")} ${chapter}</span><button type="button" class="roll-drop" data-kind="${kind}" data-chapter="${chapter}" title="Take chapter ${chapter} off this list" aria-label="Take chapter ${chapter} off ${escapeHtml(name)}'s ${title.toLowerCase()} list">×</button></li>`).join("")}</ul>`
      :'<p class="roll-empty">Nothing here yet.</p>')
    +(setAside.length?`<p class="roll-set-aside">Set aside by hand: ${setAside.map(chapter=>`<button type="button" class="roll-restore" data-kind="${kind}" data-chapter="${chapter}">${T("Chapter")} ${chapter} ↩</button>`).join(" ")}</p>`:"")
    +`<div class="roll-add"><input class="roll-chapter" data-kind="${kind}" type="text" inputmode="numeric" maxlength="6" placeholder="Chapter number" autocomplete="off" aria-label="Chapter to add to ${escapeHtml(name)}'s ${title.toLowerCase()} list"><button type="button" class="button ghost roll-add-button" data-kind="${kind}">Add chapter</button></div></div>`;
}
function renderRollEditor(){
  const body=$("#roll-body");if(!body)return;
  const field=$("#roll-entity"),item=rollEntityId?entity(rollEntityId):null;
  if(!item){rollEntityId="";body.innerHTML='<p class="roll-hint">Pick an identity above to see the chapters it turns up in.</p>';return;}
  if(field&&document.activeElement!==field)field.value=item.name;
  body.innerHTML=`<div class="roll-groups">${rollKinds.map(([kind,title,note])=>rollGroupHtml(item.id,kind,title,note)).join("")}</div>`;
  const change=(kind,chapter,wanted)=>{
    if(!correctRoll(item.id,kind,chapter,wanted)){toast("That is not a chapter number");return;}
    saveData();renderAll();
    toast(`${T("Chapter")} ${validChapter(chapter)} ${wanted?"added to":"taken off"} ${item.name}'s ${kind==="appeared"?"appearances":"mentions"}`);
  };
  body.querySelectorAll(".roll-drop").forEach(button=>button.onclick=()=>change(button.dataset.kind,button.dataset.chapter,false));
  body.querySelectorAll(".roll-restore").forEach(button=>button.onclick=()=>change(button.dataset.kind,button.dataset.chapter,true));
  const addFrom=kind=>{const input=body.querySelector(`.roll-chapter[data-kind="${kind}"]`);if(!input)return;const chapter=validChapter(input.value);if(!chapter){toast("Write a chapter number first");input.focus();return;}input.value="";change(kind,chapter,true);};
  body.querySelectorAll(".roll-add-button").forEach(button=>button.onclick=()=>addFrom(button.dataset.kind));
  body.querySelectorAll(".roll-chapter").forEach(input=>input.onkeydown=event=>{if(event.key==="Enter"){event.preventDefault();addFrom(input.dataset.kind);}});
}
function renderAdmin(){
  renderVolumeEditor();
  const templateField=$("#chapter-url-template");if(templateField&&document.activeElement!==templateField)templateField.value=data.chapterUrlTemplate||"";
  const sourcesField=$("#chapter-sources-text");if(sourcesField&&document.activeElement!==sourcesField&&renderedChapterSources!==data.chapterSources){sourcesField.value=chapterSourcesToText(data.chapterSources);renderedChapterSources=data.chapterSources;}
  renderLexiconEditor();renderRollEditor();
  const missingBox=$("#missing-chapter-links");if(missingBox){const missing=referencedChaptersWithoutLinks();missingBox.hidden=!missing.length;if(missing.length)missingBox.querySelector("span").textContent=`Chapter${missing.length===1?"":"s"} ${missing.join(", ")} ${missing.length===1?"is":"are"} referenced somewhere but ${missing.length===1?"has":"have"} no saved link yet.`;}
  const sorted=[...data.events].sort((a,b)=>a.chapter-b.chapter||(a.order||0)-(b.order||0)||String(a.type).localeCompare(String(b.type)));$("#data-count").textContent=`${data.events.length} events`;$("#entity-count").textContent=`${data.entities.length} identities`;$("#entity-table").innerHTML=[...data.entities].sort((a,b)=>a.name.localeCompare(b.name)).map(item=>{const connected=data.events.filter(event=>eventInvolves(event,item.id)).length,intro=item.kind==="character"?(firstMention(item)||firstAppearance(item)||item.intro):item.intro;return `<tr class="${connected?"":"orphan-identity"}"><td><strong>${escapeHtml(item.name)}</strong>${connected?"":'<small class="orphan-warning">Not yet visible on graph</small>'}</td><td><span class="chip">${escapeHtml(kindLabel(item))}</span></td><td>${intro?`${T("Chapter")} ${intro}`:"—"}</td><td>${connected||'<span class="orphan-warning">0 — repair needed</span>'}</td><td><div class="table-actions"><button class="button ghost edit-identity" data-id="${escapeHtml(item.id)}">Edit identity</button><button class="button ghost delete-identity-row" data-id="${escapeHtml(item.id)}">Delete</button></div></td></tr>`;}).join("");$("#event-table").innerHTML=sorted.map(e=>{const creationManaged=isCreationManagedEvent(e);return `<tr data-event-id="${escapeHtml(e.id)}" data-event-owner="${creationManaged?"identity":"chapter"}"><td>${e.chapter}</td><td><span class="chip">${escapeHtml(actionName(e))}</span>${creationManaged?'<small class="table-location">creation record</small>':""}</td><td>${escapeHtml([entity(e.source)?.name,e.target?entity(e.target)?.name:null].filter(Boolean).join(" → "))}${e.location?`<small class="table-location">at ${escapeHtml(entity(e.location)?.name||e.location)}</small>`:""}</td><td>${escapeHtml(e.description||"")}</td><td><div class="table-actions"><button class="button ghost edit-event" data-id="${escapeHtml(e.id)}">${creationManaged?"Edit creation":"Edit event"}</button><button class="button ghost delete-event" data-id="${escapeHtml(e.id)}">Delete</button></div></td></tr>`;}).join("");
  renderOrderEditor();renderTrackEditor();
  document.querySelectorAll(".edit-identity").forEach(button=>button.onclick=()=>loadEntityEditor(button.dataset.id));
  document.querySelectorAll(".delete-identity-row").forEach(button=>button.onclick=()=>deleteIdentity(button.dataset.id));
  document.querySelectorAll(".edit-event").forEach(button=>button.onclick=()=>loadEventEditor(button.dataset.id));
  document.querySelectorAll(".delete-event").forEach(button=>button.onclick=()=>{const record=data.events.find(e=>e.id===button.dataset.id);if(!record||!confirm(`Delete this chapter ${record.chapter} ${record.type} event?`))return;data.events=data.events.filter(e=>e.id!==button.dataset.id);syncPresenceFromEvents(record.source,record.type);if($("#event-form").elements.editingId.value===button.dataset.id)resetEventEditor();saveData();renderAll();toast("Event deleted");});
}

function volumeRowMarkup(volume,index){const eventCount=data.events.filter(event=>event.chapter>=Number(volume.from)&&event.chapter<=Number(volume.to)).length;return `<div class="volume-row" data-volume-id="${escapeHtml(volume.id)}"><span class="volume-order">${index+1}</span><label class="field"><span>Volume name</span><input name="volumeName" value="${escapeHtml(volume.name||"")}" required placeholder="Volume ${index+1}"></label><label class="field"><span>First chapter</span><input name="volumeFrom" type="number" min="1" step="1" value="${escapeHtml(volume.from||1)}" required></label><label class="field"><span>Last chapter</span><input name="volumeTo" type="number" min="1" step="1" value="${escapeHtml(volume.to||volume.from||1)}" required></label><div class="volume-row-actions"><button type="button" class="volume-move" data-move="-1" aria-label="Move ${escapeHtml(volume.name||"volume")} earlier" title="Move earlier">↑</button><button type="button" class="volume-move" data-move="1" aria-label="Move ${escapeHtml(volume.name||"volume")} later" title="Move later">↓</button><button type="button" class="volume-remove" aria-label="Remove ${escapeHtml(volume.name||"volume")}" title="Remove volume">Remove</button></div><small class="volume-event-count">${eventCount} existing event${eventCount===1?"":"s"} in this range</small></div>`;}
function refreshVolumeRowOrder(){const rows=[...document.querySelectorAll("#volume-rows .volume-row")];rows.forEach((row,index)=>{row.querySelector(".volume-order").textContent=index+1;row.querySelector('[data-move="-1"]').disabled=index===0;row.querySelector('[data-move="1"]').disabled=index===rows.length-1;row.querySelector(".volume-remove").disabled=rows.length===1;});}
function renderVolumeEditor(){const rows=$("#volume-rows");if(!rows)return;rows.innerHTML=data.volumes.map(volumeRowMarkup).join("");$("#volume-error").textContent="";refreshVolumeRowOrder();}
function collectVolumeRows(){return [...document.querySelectorAll("#volume-rows .volume-row")].map(row=>({id:row.dataset.volumeId||`volume-${crypto.randomUUID()}`,name:row.querySelector('[name="volumeName"]').value.trim(),from:Number(row.querySelector('[name="volumeFrom"]').value),to:Number(row.querySelector('[name="volumeTo"]').value)}));}
function validateVolumes(volumes){if(!volumes.length)return "Add at least one volume.";const names=new Set();for(let index=0;index<volumes.length;index++){const volume=volumes[index];if(!volume.name)return `Enter a name for volume ${index+1}.`;if(!Number.isInteger(volume.from)||!Number.isInteger(volume.to)||volume.from<1||volume.to<1)return `${volume.name}: chapter numbers must be whole numbers starting from 1.`;if(volume.from>volume.to)return `${volume.name}: the first chapter cannot be after the last chapter.`;const key=volume.name.toLowerCase();if(names.has(key))return `Two volumes cannot both be named “${volume.name}”.`;names.add(key);if(index&&volume.from<=volumes[index-1].to)return `${volume.name} overlaps ${volumes[index-1].name}. Start it after chapter ${volumes[index-1].to}.`;}return "";}

function isQuestKind(kind){return kind==="quest";}
function updateEntityFormFields(){const form=$("#entity-form"),kind=form.elements.kind.value.split(":")[0],isCharacter=kind==="character",isLocation=kind==="location";$("#entity-gender-field").hidden=!isCharacter;$("#entity-location-type-field").hidden=!isLocation;$("#entity-mentioned-field").hidden=isQuestKind(kind);$("#entity-initial-cultivation-field").hidden=!isCharacter;$("#entity-initial-track-field").hidden=!isCharacter;const isSystem=kind==="system",isQuest=kind==="quest";$("#entity-authority-field").hidden=!isSystem;$("#entity-grade-field").hidden=!isSystem;["issuer","alone","badge","reward-rank","time-limit","rewards","achievements","failure"].forEach(name=>{$(`#entity-quest-${name}-field`).hidden=!isQuest;});$("#entity-initial-cultivation-alias-field").hidden=!isCharacter;$("#entity-initial-at-least-field").hidden=!isCharacter;$("#entity-appeared-label").textContent=isCharacter?"First appearance chapter (optional)":isQuest?"Chapter the quest first exists":"Introduction chapter (optional)";form.elements.appeared.placeholder=isCharacter?"Leave blank if they have not appeared yet":isQuest?`When this ${kind} becomes known`:"Leave blank if it is only spoken of so far";form.elements.appeared.required=isQuest;$("#entity-mentioned-label").textContent=isCharacter?"First mentioned chapter (optional)":"First spoken-of chapter (optional)";form.elements.mentioned.placeholder=isCharacter?"Leave blank if they appear directly":`Leave blank if the story shows this ${kind} straight away`;queueMicrotask(()=>translateParts("#entity-form",".field>span,.field-note,#entity-help"));$("#entity-help").textContent=isCharacter?"Presence and cultivation are separate facts. Use the cultivation fields above only for a level confirmed when the character is introduced. Leave Unknown when it has not been revealed; later breakthroughs belong in chapter events.":isLocation?"Choose the place's scale once. Use a hierarchy event to place it inside its direct parent; use movement for travel and residence for long-term homes or bases.":isQuest?"Write the quest once — its terms do not change. Issuing it, moving it along, settling it, and putting it inside a chain are all chapter actions, so the quest tab shows only as much as the reader has read.":"Create the organization once. Membership and headquarters or branch changes are recorded chapter by chapter.";}
function resetEntityEditor(){const form=$("#entity-form");form.reset();form.elements.editingId.value="";form.elements.editingCreationEventId.value="";$("#creation-edit-note").hidden=true;$("#entity-creation-description-field").hidden=true;$("#entity-form-title").textContent=T("Create character, organization, or location");$("#save-entity").textContent="Create and add to graph";$("#delete-entity").hidden=true;$("#cancel-entity-edit").hidden=true;$("#manage-entity").value="";updateEntityFormFields();}
function loadEntityEditor(id=null,{scroll=true,creationEventId=""}={}){const item=id?entity(id):resolveEntity($("#manage-entity").value);if(!item){toast("Choose an existing identity");return;}const form=$("#entity-form"),initialCultivation=item.kind==="character"?orderedEvents().find(event=>event.type==="cultivation"&&event.source===item.id&&event.initial===true):null,managedEvents=creationEventsFor(item),selectedCreationEvent=managedEvents.find(event=>event.id===creationEventId)||null,commonSourceUrl=selectedCreationEvent?.sourceUrl||managedEvents.find(event=>event.sourceUrl)?.sourceUrl||"";$("#manage-entity").value=item.name;form.elements.editingId.value=item.id;form.elements.editingCreationEventId.value=selectedCreationEvent?.id||"";selectKind(form.elements.kind,item);form.elements.name.value=item.name;selectValue(form.elements.gender,item.gender||activeSetup.genders[0].id);selectValue(form.elements.locationType,item.locationType||activeSetup.defaultPlaceTier);form.elements.authority.value=item.authority??"";form.elements.grade.value=item.grade||"";form.elements.issuer.value=item.issuer?(entity(item.issuer)?.name||item.issuer):"";form.elements.countsAlone.checked=item.countsAlone===true;form.elements.questBadge.value=item.questBadge||"";form.elements.rating.value=item.rating||"";form.elements.timeLimit.value=item.timeLimit||"";form.elements.rewards.value=(item.rewards||[]).join(", ");form.elements.achievements.value=(item.achievements||[]).join(", ");form.elements.failure.value=item.failure||"";form.elements.mentioned.value=item.kind==="quest"?"":(firstMention(item)||"");form.elements.appeared.value=item.kind==="quest"?(item.intro||""):(firstAppearance(item)||"");form.elements.initialLevel.value=initialCultivation?.level||"";form.elements.initialAtLeast.checked=initialCultivation?.atLeast===true;form.elements.initialCultivationAlias.value=initialCultivation&&cultivationDisplay(initialCultivation).toLowerCase()!==cultivationCanonical(initialCultivation).toLowerCase()?cultivationDisplay(initialCultivation):"";form.elements.creationSourceUrl.value=commonSourceUrl;form.elements.creationEventDescription.value=selectedCreationEvent?.description||"";form.elements.description.value=item.description||"";updateEntityFormFields();$("#creation-edit-note").hidden=!selectedCreationEvent;$("#entity-creation-description-field").hidden=!selectedCreationEvent;$("#entity-form-title").textContent=selectedCreationEvent?`Edit creation record — ${item.name}`:`Edit ${item.name}`;$("#save-entity").textContent=selectedCreationEvent?"Update linked creation record":"Save identity";$("#delete-entity").hidden=false;$("#cancel-entity-edit").hidden=false;if(scroll){form.scrollIntoView({behavior:"smooth",block:"start"});(selectedCreationEvent?form.elements.creationEventDescription:form.elements.name).focus({preventScroll:true});}toast(selectedCreationEvent?`Editing the original creation record for ${item.name}`:`${item.name} loaded in the identity form`);}
function resetEventEditor(){const form=$("#event-form");form.reset();form.elements.editingId.value="";form.elements.chapter.value=eventDrafts[0]?.chapter||currentChapter;$("#event-edit-mode-note").hidden=true;$("#event-form-title").textContent="Add chapter changes";$("#save-event").textContent="Save this change";$("#cancel-event-edit").hidden=true;$("#queue-event").hidden=false;updateEventHelp();}
function loadEventEditor(id){const record=data.events.find(event=>event.id===id);if(!record)return;if(isCreationManagedEvent(record)){resetEventEditor();loadEntityEditor(record.source,{creationEventId:record.id});return;}const form=$("#event-form"),isCanonicalCultivationName=record.type==="cultivation"&&trackLevels(trackIdOf(record)).some(name=>name.toLowerCase()===String(record.value||"").trim().toLowerCase());form.elements.editingId.value=record.id;selectValue(form.elements.type,record.custom?`custom:${record.custom}`:record.type);form.elements.chapter.value=record.chapter;form.elements.source.value=entity(record.source)?.name||record.source;form.elements.location.value=record.location?(entity(record.location)?.name||record.location):"";form.elements.branch.value=record.branch?(entity(record.branch)?.name||record.branch):"";form.elements.target.value=record.target?(entity(record.target)?.name||record.target):"";form.elements.characters.value=(record.characters||[]).filter(id=>id!==record.source).map(id=>entity(id)?.name||id).join(", ");form.elements.ghost.checked=record.ghost===true;form.elements.atLeast.checked=record.atLeast===true;form.elements.withInside.checked=record.withInside!==false;form.elements.progress.value=record.progress??"";form.elements.rewards.value=(record.rewards||[]).join("\n");form.elements.persona.value=personaListText(record);form.elements.mentions.value=(record.mentions||[]).map(id=>entity(id)?.name||id).join(", ");form.elements.relation.value=record.relation||"";form.elements.holds.value=record.holds||"";form.elements.performance.value=record.performance||"";if(record.type==="quest_update")form.elements.noteKind.value=record.value||"Update";form.elements.authority.value=record.authority??"";form.elements.grade.value=record.grade||"";form.elements.value.value=isCanonicalCultivationName?"":record.value||"";fillTrackSelect(form.elements.track,trackIdOf(record));fillLevelSelect(form.elements.level,trackIdOf(record),record.level||"");form.elements.description.value=record.description||"";form.elements.sourceUrl.value=record.sourceUrl||"";updateEventHelp();const defaults={organization_location:"open",residency:"begin",location_parent:"add",identity_parent:"add",membership:"reveal",system_host:"add",system_parent:"add",system_location:"open",system_merge:"add",system_end:"add",departure:"add",part_of:"add",movement:"add"};form.elements.action.value=record.action||defaults[record.type]||"join";$("#event-edit-mode-note").hidden=false;$("#event-form-title").textContent=`Edit this exact chapter ${record.chapter} event`;$("#save-event").textContent="Replace this event";$("#cancel-event-edit").hidden=false;$("#queue-event").hidden=true;form.scrollIntoView({behavior:"smooth",block:"start"});form.elements.type.focus({preventScroll:true});toast(`Editing only the selected chapter ${record.chapter} event`);}
function syncPresenceFromEvents(id,type){if(!["mention","appearance","corpse_appearance"].includes(type))return;const item=entity(id);if(!item||item.kind==="quest")return;const field=type==="mention"?"mentioned":"appeared",types=field==="appeared"?["appearance","corpse_appearance"]:["mention"],chapters=data.events.filter(event=>event.source===id&&types.includes(event.type)).map(event=>event.chapter);item[field]=earliestChapter(chapters);}

function listFromText(value,commas=false){return String(value||"").split(commas?/[,\n]/:/\n/).map(item=>item.trim()).filter(Boolean);}
function labelDivider(line){let depth=0;for(let i=0;i<line.length;i++){if(line[i]==="["&&line[i+1]==="["){depth++;i++;continue;}if(line[i]==="]"&&line[i+1]==="]"){depth=Math.max(0,depth-1);i++;continue;}if(line[i]===":"&&depth===0)return i;}return -1;}
function factsFromText(value){return listFromText(value).map(line=>{const divider=labelDivider(line);return divider<1?null:{label:line.slice(0,divider).trim(),value:line.slice(divider+1).trim()};}).filter(item=>item?.label&&item.value);}
function setProfileEditorMode(kind){document.querySelectorAll(".character-profile-field").forEach(field=>field.hidden=kind!=="character");document.querySelectorAll(".organization-profile-field").forEach(field=>field.hidden=kind==="character");$("#profile-purpose-label").textContent=kind==="location"?"Location description":"Organization purpose";$("#profile-traits-label").textContent=kind==="location"?"Notable features — one per line":"Defining traits — one per line";}
async function fillProfileEditor(){
  const form=$("#profile-form"),item=resolveEntity(form.elements.entity.value);if(!item){toast("Choose an existing character, organization, or location");return;}
  const requestedId=item.id,profile=await loadProfileFor(item);if(resolveEntity(form.elements.entity.value)?.id!==requestedId)return;["wikiUrl","subtitle","image","quote","species","history","appearance","personality","purpose"].forEach(name=>form.elements[name].value=profile[name]||"");
  form.elements.roles.value=(profile.roles||[]).join(", ");form.elements.abilities.value=(profile.abilities||[]).join("\n");form.elements.achievements.value=(profile.achievements||[]).map(achievementLine).join("\n");form.elements.traits.value=(profile.traits||[]).join("\n");form.elements.trivia.value=(profile.trivia||[]).join("\n");form.elements.facts.value=(profile.facts||[]).map(item=>`${item.label}: ${item.value}`).join("\n");setProfileEditorMode(item.kind);toast(`${item.name}'s wiki profile loaded`);
}
// The branch question only exists once the where is an organization, and the only answers to it
// are that organization's own places: nothing else can be a branch of it.
function updateBranchField(){
  const form=$("#event-form"),field=$("#event-branch-field");if(!form||!field)return;
  const where=resolveEntity(form.elements.location.value),
    placeOnly=["organization_location"].includes(form.elements.type.value),
    isGroup=where?.kind==="organization"&&!placeOnly;
  field.hidden=!isGroup;
  if(!isGroup){form.elements.branch.value="";return;}
  const branches=organizationBranches(where.id,derive(validChapter(form.elements.chapter.value)||currentChapter).organizationLocations);
  $("#branch-options").innerHTML=branches.map(link=>`<option value="${escapeHtml(entity(link.location)?.name||link.location)}">${escapeHtml(link.role)}</option>`).join("");
  $("#event-branch-note").textContent=branches.length
    ?`Only when one branch takes part rather than the whole of ${where.name}. Left empty it is ${entity(branches[0].location)?.name||branches[0].location}, the first place it opened.`
    :`${where.name} has no place of its own recorded yet, so the organization itself is what the graph lights. Record an organization location action to give it one.`;
}
function updateEventHelp(){
  const form=$("#event-form"),chosen=form.elements.type.value,invented=customAction(chosen.startsWith("custom:")?chosen.slice(7):""),type=chosen.startsWith("custom:")?"note":chosen,isOrgLocation=type==="organization_location",isResidence=type==="residency",isHierarchy=type==="location_parent",isIdentityHierarchy=type==="identity_parent",needsTarget=["awareness","meeting","relationship","membership","identity_parent","system_host","system_parent","system_merge","part_of","quest_part","quest_contribution"].includes(type),showsTarget=needsTarget||type==="note"||type==="quest_issue",needsValue=["alias","display_name","status","gender","age","relationship","organization_location","residency","identity_parent"].includes(type),showsSystemValue=["system_host","system_location","system_end","departure"].includes(type),showsValue=Boolean(invented)||needsValue||showsSystemValue||type==="membership"||type==="cultivation"||type==="quest_contribution",usesAction=["membership","organization_location","residency","location_parent","identity_parent","system_host","system_parent","system_location","system_merge","system_end","departure","part_of","quest_issue","quest_end","quest_part","movement"].includes(type),help={mention:"Use this when an identity is referred to without physically appearing. Status remains unknown.",appearance:"A normal physical appearance also proves that the character is alive at this action.",corpse_appearance:"Use when a dead body is the character's first physical appearance. This sets appearance and dead status together.",display_name:"Changes the public label from this exact action onward. Add another display-name event later to end a spy name or restore an earlier name.",identity_parent:"Keeps clones, avatars, incarnations, split souls, and their original identity close together in the graph. A character merged into a system belongs here too — record the merge now and change or remove the link in the chapter they separate.",movement:"Records travel and changes the character's current physical position.",residency:"Records a home, permanent residence, long-term stay, camp, personal domain, or the organization somebody is based at.",location_parent:"Places one location directly inside another — or inside an organization that is a place in its own right, the way an inn is its own grounds and its own rooms. The graph only draws the outermost one until you open it.",alias:"Adds another searchable name without changing the main displayed label.",cultivation:"Choose the canonical tier by name; an equivalent path title remains synchronized. When the story only says how far somebody is past — too high to read, or simply above a tier — tick the floor, and the graph draws everything above it as unread rather than as unattained.",status:"Use this for later changes or uncertain states such as missing and presumed dead.",gender:"Use this for a later reveal or an actual change — not needed if it was already set when the character was created.",age:"Use this whenever an age is stated or changes in-story — an exact number, a range, or a description.",awareness:"The first character knows the second exists.",meeting:"Records that two characters meet.",conversation:"One action for a whole conversation, however many are in it — a system talking to its host and a place that speaks both belong here. The people in it count as having met.",relationship:"Choose a second character and enter friendly, neutral, or hostile.",membership:"Choose whether the membership begins now, was already true but is only revealed now, or ends here.",organization_location:"Where the organization stands in the wider world — a headquarters, branch, base, territory, or outpost. This is different from what it holds inside itself, which is a nesting action.",system_host:"Bind a system to the character who carries it. A system can have no host, and a host can carry more than one.",system_parent:"Place one system inside another — the taverns and resorts that belong to a larger system.",system_location:"A system operates at this place. A system can operate at many places at once.",system_rank:"A system rises or falls. Fill in whichever of authority or grade changed — the other keeps its current value. Write unknown in a field to take that rank away, for a system that loses its grade or whose number was never known.",system_merge:"One system is swallowed by another. It keeps its own history, shown as a small marker on the system that took it.",system_end:"The system is destroyed. It stays on the graph as a small marker so its history is still reachable.",part_of:"For a figure that stands for several people — two girls and four guys, the guards at the gate — and whoever the story then picks out of it. The one picked out is their own identity with every setting of their own, standing folded inside the figure until it is opened or until an action is about them.",departure:"Whoever or whatever this is stops being drawn from this action onward — a character killed or written out, a place destroyed, a group dissolved, or a face who was only ever in one scene. Their history stays: slide back before this and they are there again. Tick ghost if the leaving itself is not a moment the reader needs told.",quest_issue:"A quest is handed out. Name the character who receives it if the story says who — a quest can be issued to nobody in particular. List more than one and it becomes a joint quest, worked in cooperation and rewarded by contribution.",quest_progress:"How far along the quest is, as a percentage. Record one of these each time the story moves it, and the quest tab fills its card to match.",quest_end:"The quest is settled. Most quests only name their reward here, scaled to how the host performed, so fill in the rank and the performance grade on this action. A completed quest leaves the active list; a failed one carries whatever punishment the quest itself names.",quest_update:"A quest's terms grow as the story turns. Record the update, hint, added objective, or the system's own remark here — it belongs to the same quest, not to a second one.",quest_part:"Put this quest inside a larger one. The larger quest shows as a single card that opens to reveal its parts, each with its own reward.",quest_contribution:"For a joint quest, what one character contributed and what they were given for it. Record one of these per character — their shares need not be equal, and their rewards need not match.",note:"A general story event."};
  $("#event-target-field").hidden=!showsTarget;$("#event-characters-field").hidden=!["conversation","quest_issue","note","movement"].includes(type);$("#event-authority-field").hidden=type!=="system_rank";$("#event-grade-field").hidden=type!=="system_rank";$("#event-progress-field").hidden=type!=="quest_progress";$("#event-note-kind-field").hidden=type!=="quest_update";$("#event-relation-field").hidden=type!=="conversation";$("#event-rewards-field").hidden=!["quest_end","quest_contribution"].includes(type);$("#event-performance-field").hidden=!["quest_end","quest_contribution"].includes(type);$("#event-value-field").hidden=!showsValue;$("#event-level-field").hidden=type!=="cultivation";$("#event-at-least-field").hidden=type!=="cultivation";$("#event-with-inside-field").hidden=type!=="departure";$("#event-action-field").hidden=!usesAction;
  // Ending something does not need the wording of what it was. Leaving this required meant the
  // browser silently refused to submit a removal at all — no toast, no event, nothing.
  const removing=REMOVAL_ACTIONS.has(form.elements.action.value);
  form.elements.target.required=needsTarget;form.elements.value.required=needsValue&&!removing;form.elements.location.required=["movement","organization_location","residency","location_parent","system_location"].includes(type);
  $("#event-location-label").textContent=type==="movement"?"Destination":isOrgLocation?"Headquarters / branch location":isResidence?"Home / long-term base":isHierarchy?"What it is inside":"Where this happened (optional)";
  const placeOnly=["organization_location"].includes(type);
  form.elements.location.placeholder=placeOnly?"Type a place":"Type a place or an organization";
  $("#event-location-note").hidden=placeOnly;
  updateBranchField();
  const charactersLabel=$("#event-characters-label"),charactersNote=$("#event-characters-note");
  if(charactersLabel)charactersLabel.textContent=type==="conversation"?"Everyone taking part":type==="note"?"Everyone else in it (optional)":type==="movement"?"Who else travels with them (optional)":"Who it is issued to";
  if(charactersNote)charactersNote.textContent=type==="conversation"
    ?"Separate names with commas. Anything that stands on the graph can take part — a character, a system speaking to its host, even a place that speaks. One action covers the whole conversation, however many are in it."
    :type==="note"?"Separate names with commas. Plenty of things happen to more than one person at once — one action covers all of them, rather than a copy of the same line each."
    :type==="movement"?"Separate names with commas. People who arrive together arrive in one action; each of them ends up at the destination."
    :"Separate names with commas. A quest issued to more than one person is one action, not several.";
  $("#event-source-label").textContent=type==="part_of"?"Who is picked out":type==="departure"?"Who or what is gone":String(type).startsWith("quest_")?"Quest":type==="conversation"?"Who speaks first":type==="movement"?"Character travelling":isOrgLocation?"Organization":isResidence?"Resident character":isHierarchy?"Child location":isIdentityHierarchy?"Clone / avatar / child identity":type==="note"?"Main character, organization, or location":"Identity / source";
  $("#event-target-label").textContent=type==="part_of"?"The figure they are one of":type==="quest_issue"?"Issued to (optional)":type==="quest_part"?"Larger quest this is part of":type==="quest_contribution"?"Who contributed":type==="membership"?"Organization":isIdentityHierarchy?"Original / parent identity":type==="note"?"Related identity (optional)":"Second character";
  $("#event-value-label").textContent=type==="departure"?"Why they are gone (optional)":type==="system_end"?"Why it was destroyed (optional)":type==="quest_end"?"What the reward turned out to be (optional)":type==="quest_contribution"?"Share of the work (optional)":type==="display_name"?"New public display name":type==="identity_parent"?"Identity relationship":type==="alias"?"New alias":type==="cultivation"?"Equivalent path name (optional)":type==="status"?"New status":type==="gender"?"Gender":type==="age"?"Age":type==="relationship"?"Relationship (friendly, neutral, or hostile)":isOrgLocation?"Organization location role":isResidence?"Residence type":"Role or title (optional)";
  form.elements.target.placeholder=type==="part_of"?"E.g. Two girls and four guys":type==="quest_issue"?"Character who receives it":type==="quest_part"?"The larger quest this sits inside":type==="quest_contribution"?"Character whose share this is":type==="membership"?"Type an organization name":isIdentityHierarchy?"Original character, parent clone, or the system they merged into":type==="note"?"Optional":"Type a character name or alias";
  form.elements.value.placeholder=type==="departure"?"Killed at the gate / never seen again / demolished":type==="system_end"?"Burned out in the Jotun campaign":type==="quest_end"?"Realm Seed, 200 contribution points":type==="quest_contribution"?"Two thirds of the work":type==="display_name"?"Name readers see from this action":type==="identity_parent"?"Clone / Avatar / Incarnation / Merged into":type==="alias"?"E.g. The Innkeeper":type==="cultivation"?"E.g. Earthen Deity":type==="status"?"Unknown / Alive / Dead / Missing":type==="gender"?"E.g. Male, Female, Unknown, Nonbinary":type==="age"?"E.g. 17, Early twenties, Over 900 years":type==="relationship"?"friendly / neutral / hostile":isOrgLocation?"Headquarters / Branch / Base / Outpost":isResidence?"Home / Permanent resident / Camp":"E.g. Founder or member";
  if(isOrgLocation)form.elements.value.setAttribute("list","location-role-options");else if(isResidence)form.elements.value.setAttribute("list","residence-role-options");else if(isIdentityHierarchy)form.elements.value.setAttribute("list","identity-relation-options");else form.elements.value.removeAttribute("list");
  const action=form.elements.action,keepAction=action.value;
  if(type==="movement"){action.innerHTML='<option value="add">Arrives there</option><option value="forming">On the way — has not arrived yet</option>';$("#event-action-label").textContent="Travel";}
  else if(type==="system_host"){action.innerHTML='<option value="add">Bonds to this host</option><option value="forming">Bond is forming — not sealed yet</option><option value="remove">Bond ends</option>';$("#event-action-label").textContent="System host change";}
  else if(type==="system_parent"){action.innerHTML='<option value="add">Becomes a subsystem</option><option value="forming">Being taken in — not a subsystem yet</option><option value="remove">No longer a subsystem</option>';$("#event-action-label").textContent="Subsystem change";}
  else if(type==="system_location"){action.innerHTML='<option value="open">Starts operating here</option><option value="forming">Opening here — not running yet</option><option value="close">Withdraws from here</option>';$("#event-action-label").textContent="System location change";}
  else if(type==="system_merge"){action.innerHTML='<option value="add">Merges into it</option><option value="remove">Merge undone</option>';$("#event-action-label").textContent="System merge";}
  else if(type==="system_end"){action.innerHTML='<option value="add">Destroyed</option><option value="remove">Destruction undone</option>';$("#event-action-label").textContent="System end";}
  else if(type==="departure"){action.innerHTML='<option value="add">Gone from here on</option><option value="remove">Back on the graph</option>';$("#event-action-label").textContent="Taken off the graph";}
  else if(type==="part_of"){action.innerHTML='<option value="add">One of it</option><option value="forming">Being counted among them — not yet</option><option value="remove">No longer one of it</option>';$("#event-action-label").textContent="Standing inside";}
  else if(type==="quest_issue"){action.innerHTML='<option value="issue">Issued</option><option value="withdraw">Withdrawn before it ran</option>';$("#event-action-label").textContent="Quest issue";}
  else if(type==="quest_end"){action.innerHTML='<option value="complete">Completed</option><option value="fail">Failed</option><option value="abandon">Abandoned</option><option value="reopen">Reopened</option>';$("#event-action-label").textContent="Quest outcome";}
  else if(type==="quest_part"){action.innerHTML='<option value="add">Part of it</option><option value="remove">No longer part of it</option>';$("#event-action-label").textContent="Quest grouping change";}
  else if(isOrgLocation){action.innerHTML='<option value="open">Establishes / opens here</option><option value="forming">Being established — not open yet</option><option value="close">Closes / leaves this location</option>';$("#event-action-label").textContent="Organization location change";}else if(isResidence){action.innerHTML='<option value="begin">Residence begins</option><option value="forming">Moving in — not settled yet</option><option value="end">Residence ends</option>';$("#event-action-label").textContent="Residence change";}else if(isHierarchy){action.innerHTML='<option value="add">Place inside parent</option><option value="forming">Connecting to it — not joined yet</option><option value="remove">Remove from parent</option>';$("#event-action-label").textContent="Location hierarchy change";}else if(isIdentityHierarchy){action.innerHTML='<option value="add">Connect to parent identity</option><option value="forming">Taking shape — not separate yet</option><option value="remove">Separate from parent identity</option>';$("#event-action-label").textContent="Identity hierarchy change";}else{action.innerHTML='<option value="reveal">Existing membership is revealed</option><option value="join">Joins in this chapter</option><option value="forming">Joining — not a member yet</option><option value="leave">Leaves / membership ends</option>';$("#event-action-label").textContent="Organization membership knowledge";}
  // The options are rebuilt above, which would otherwise throw away what was chosen — and this
  // runs whenever the action changes, so the choice must survive it.
  if([...action.options].some(option=>option.value===keepAction))action.value=keepAction;
  const removingNow=REMOVAL_ACTIONS.has(action.value);
  form.elements.value.required=needsValue&&!removingNow;
  $("#event-help").textContent=T(`${help[type]||"Record a story change."} Add a wiki link inside details as [[visible text|https://full-link]].`);
  if(invented){$("#event-help").textContent=invented.sentence?`Writes: ${invented.sentence}`:"Your own action. Describe it below, or give it a sentence in Story setup.";$("#event-source-label").textContent="Who it is about";$("#event-target-label").textContent="Second one involved (optional)";$("#event-value-label").textContent="Detail (optional)";form.elements.value.placeholder="";}
  const suggestions=type==="status"?activeSetup.statuses:type==="gender"?activeSetup.genders:type==="relationship"?activeSetup.relationships:null;
  if(suggestions){$("#setup-value-options").innerHTML=suggestions.map(row=>`<option value="${escapeHtml(row.label)}"></option>`).join("");form.elements.value.setAttribute("list","setup-value-options");}
  if(type==="relationship"){const names=activeSetup.relationships.map(row=>row.label).join(" / ");$("#event-value-label").textContent=`Relationship (${names})`;form.elements.value.placeholder=names;}
  translateParts("#event-form",".field>span:not(#event-value-label),.field-note:not(#event-location-note):not(#event-branch-note),#event-action-field option");
}

// A rank action can raise a system, lower it, or take a rank away altogether, and the sentence
// has to read properly in all three cases.
function rankPhrase(source,rankAuthority,rankGrade){
  const parts=[];
  if(rankAuthority)parts.push(meansUnknown(rankAuthority)?"no longer has a known authority":`is now authority ${String(rankAuthority).trim()}`);
  if(rankGrade)parts.push(meansUnknown(rankGrade)?"is left ungraded":`is now grade ${String(rankGrade).trim()}`);
  return `${source.name} ${parts.join(" and ")||"is re-ranked"}.`;
}
// "A and B and C" is not how anybody writes a cast list.
function nameList(names){const all=[...new Set(names.filter(Boolean))];return all.length<3?all.join(" and "):`${all.slice(0,-1).join(", ")} and ${all.at(-1)}`;}
function generatedEventDescription(type,source,target,location,value,level,action,initial=false,trackId=DEFAULT_TRACK_ID,participants=[],rankAuthority="",rankGrade="",progress="",atLeast=false){
  const other=target?.name;
  const canonical=trackLevels(trackId)[(Number(level)||1)-1]||"unknown rank",cultivationText=value?`${value}, equivalent to ${canonical}`:canonical;
  const membershipText=action==="leave"?`${source.name} leaves ${other}${value?` (${value})`:""}.`:action==="reveal"?`${source.name} is revealed to already be part of ${other}${value?` as ${value}`:""}.`:`${source.name} joins ${other}${value?` as ${value}`:""}.`;
  return {mention:`${source.name} is mentioned.`,appearance:`${source.name} appears alive.`,corpse_appearance:`${source.name}'s dead body appears.`,display_name:`${source.name} is now publicly known as ${value}.`,identity_parent:action==="remove"?`${source.name} is separated from ${other}.`:`${source.name} is connected to ${other} as ${value||"a clone"}.`,movement:`${nameList([source.name,...(participants||[])])} ${(participants||[]).filter(name=>name!==source.name).length?"travel":"travels"} to ${location?.name}.`,residency:action==="end"?`${source.name}'s ${value||"residence"} at ${location?.name} ends.`:`${source.name} begins using ${location?.name} as ${value||"a residence"}.`,location_parent:action==="remove"?`${source.name} is no longer recorded inside ${location?.name}.`:`${source.name} is inside ${location?.name}.`,alias:`${value} is revealed as an alias of ${source.name}.`,cultivation:atLeast?`${source.name} is at least ${cultivationText}.`:initial?`${source.name}'s ${progressionWord()} is revealed as ${cultivationText}.`:`${source.name} reaches ${cultivationText}.`,status:`${source.name}'s status changes to ${value}.`,awareness:`${source.name} becomes aware that ${other} exists.`,meeting:`${source.name} meets ${other}.`,conversation:`${source.name} talks with ${(participants||[]).filter(name=>name!==source.name).join(", ")||"others"}.`,relationship:`${source.name} and ${other}'s relationship becomes ${value}.`,membership:membershipText,system_host:action==="remove"?`${source.name} unbinds from ${other}.`:`${source.name} bonds to ${other}${value?` as ${value}`:""}.`,system_parent:action==="remove"?`${source.name} is no longer a subsystem of ${other}.`:`${source.name} becomes a subsystem of ${other}.`,system_location:action==="close"?`${source.name} withdraws from ${location?.name}.`:`${source.name} operates at ${location?.name}${value?` as ${value}`:""}.`,system_rank:rankPhrase(source,rankAuthority,rankGrade),system_merge:action==="remove"?`${source.name} separates from ${other} again.`:`${source.name} merges into ${other}.`,system_end:action==="remove"?`${source.name} is restored.`:`${source.name} is destroyed${value?` — ${value}`:""}.`,organization_location:action==="close"?`${source.name} closes its ${value||"location"} at ${location?.name}.`:`${location?.name} becomes ${source.name}'s ${value||"branch"}.`,quest_issue:action==="withdraw"?`${source.name} is withdrawn${other?` from ${other}`:""}.`:`${source.name} is issued${other?` to ${other}`:""}.`,quest_progress:`${source.name} stands at ${String(progress).trim()||"0"}%.`,quest_end:action==="fail"?`${source.name} is failed.`:action==="abandon"?`${source.name} is abandoned.`:action==="reopen"?`${source.name} is reopened.`:`${source.name} is completed${value?` — ${value}`:""}.`,quest_part:action==="remove"?`${source.name} is no longer part of ${other}.`:`${source.name} is part of ${other}.`,quest_update:`${source.name}: a new note.`,quest_contribution:`${other} contributed to ${source.name}${value?` — ${value}`:""}.`,part_of:action==="remove"?`${source.name} is no longer one of ${other}.`:action==="forming"?`${source.name} is being counted among ${other}.`:`${source.name} is one of ${other}.`,departure:action==="remove"?`${source.name} is back on the graph.`:`${source.name} is gone from here on${value?`: ${value}`:""}.`,note:`A story event involving ${nameList([source.name,...(participants||[])])}.`}[type]||`${source.name}: ${type}.`;
}

function isAutomaticCultivationDescription(description,previous){if(!previous||previous.type!=="cultivation")return false;const text=String(description||""),oldNames=[cultivationDisplay(previous),cultivationCanonical(previous)].filter(Boolean);return /\b(is revealed as|reaches|is introduced at)\b/i.test(text)&&oldNames.some(name=>text.toLowerCase().includes(name.toLowerCase()));}

function buildEventRecord(formElement,id="ev-"+crypto.randomUUID()){
  const form=new FormData(formElement),chosen=String(form.get("type")),invented=customAction(chosen.startsWith("custom:")?chosen.slice(7):""),type=chosen.startsWith("custom:")?"note":chosen,source=resolveEntity(String(form.get("source")||"")),target=resolveEntity(String(form.get("target")||"")),rawValue=storedValue(type,String(form.get("value")||"").trim()),value=type==="cultivation"&&trackLevels(String(form.get("track")||"")).some(name=>name.toLowerCase()===rawValue.toLowerCase())?"":rawValue,level=Number(form.get("level"))||undefined,action=String(form.get("action")||"join"),chapter=Number(form.get("chapter")),sourceUrl=String(form.get("sourceUrl")||"").trim();
  const location=resolveEntity(String(form.get("location")||""));
  if(!source){toast("Choose an existing character, organization, or location");return null;}
  if(!Number.isFinite(chapter)||chapter<1){toast("Enter a valid chapter");return null;}
  if(String(form.get("location")||"").trim()&&!location){toast("Choose an existing place or organization");return null;}
  // Plenty of scenes happen inside a group rather than at a place: an office, a sect hall, a
  // guild. Where it happened takes either, and so does nesting, housing somebody, and running a
  // system: a group can be a place in its own right and hold those directly. Only a branch still
  // insists on a real place, because a branch standing at another group means nothing.
  if(location&&!["location","organization"].includes(location.kind)){toast("Where this happened must be a place or an organization");return null;}
  if(type==="organization_location"&&location&&location.kind!=="location"){toast("A branch stands at a place, not at another organization");return null;}
  if(type==="movement"&&!location){toast("Choose the character's new location");return null;}
  if(type==="movement"&&source.kind!=="character"){toast("Only a character can change location");return null;}
  if(sourceUrl&&!safeExternalUrl(sourceUrl)){toast("The chapter citation must be a complete http:// or https:// URL");return null;}
  if(type==="residency"&&!location){toast("Choose the home or long-term location");return null;}
  if(type==="residency"&&source.kind!=="character"){toast("Choose the character who resides there");return null;}
  // "Where this happened" is optional on every action, this one included. A stray clause here
  // rejected the bond whenever a place was named, which is exactly when it is worth recording.
  if(type==="system_host"&&(source.kind!=="system"||target?.kind!=="character")){toast("A host bond needs a system and a character");return null;}
  if(type==="system_parent"&&(source.kind!=="system"||target?.kind!=="system")){toast("A subsystem link needs two systems");return null;}
  if(type==="system_parent"&&source.id===target?.id){toast("A system cannot be its own subsystem");return null;}
  if(type==="system_location"&&(source.kind!=="system"||!location||!["location","organization"].includes(location.kind))){toast("A system location needs a system and somewhere it runs");return null;}
  if(type==="system_merge"&&(source.kind!=="system"||target?.kind!=="system"||source.id===target.id)){toast("A merge needs two different systems");return null;}
  if(type==="system_end"&&source.kind!=="system"){toast("Only a system can be destroyed this way");return null;}
  if(type==="departure"&&!["character","organization","location","system"].includes(source.kind)){toast("Choose the character, place, organization, or system that is gone");return null;}
  if(type==="part_of"&&(source.kind!=="character"||target?.kind!=="character")){toast("Somebody is picked out of a figure that also stands on the graph as a character");return null;}
  if(type==="part_of"&&source.id===target.id){toast("Nobody is one of themselves");return null;}
  if(type==="part_of"&&action!=="remove"){let cursor=crowdParentOf(target.id,derive(chapter)),guard=new Set([target.id]);while(cursor&&!guard.has(cursor)){if(cursor===source.id){toast("That would put each of them inside the other");return null;}guard.add(cursor);cursor=crowdParentOf(cursor,derive(chapter));}}
  if(type==="location_parent"&&!location){toast("Choose the direct parent location");return null;}
  if(type==="location_parent"&&(source.kind!=="location"||!["location","organization"].includes(location.kind))){toast("Nesting puts a place inside another place, or inside an organization that is one");return null;}
  if(type==="location_parent"&&source.id===location.id){toast("A location cannot contain itself");return null;}
  if(type==="location_parent"&&action!=="remove"&&isWidestPlace(String(source.locationType||""))){toast("A widest place level is the widest the graph draws — it cannot sit inside another location");return null;}
  if(type==="location_parent"&&action!=="remove"&&locationLineage(location.id,derive(chapter)).includes(source.id)){toast("That would create a circular location hierarchy");return null;}
  if(type==="organization_location"&&!location){toast("Choose the headquarters or branch location");return null;}
  if(type==="organization_location"&&source.kind!=="organization"){toast("Choose the organization connected to this location");return null;}
  if(["awareness","meeting","relationship","membership","identity_parent"].includes(type)&&!target){toast(type==="membership"?"Choose the organization":type==="identity_parent"?"Choose the original or parent identity":"Choose the second character");return null;}
  if(["awareness","meeting","relationship"].includes(type)&&(source.kind!=="character"||target.kind!=="character")){toast("This event requires two characters");return null;}
  if(type==="membership"&&source.kind!=="character"){toast("Choose the character joining or leaving");return null;}
  if(type==="membership"&&target.kind!=="organization"){toast("Membership must point to an organization");return null;}
  if(type==="identity_parent"&&!(IDENTITY_KINDS.has(source.kind)&&IDENTITY_KINDS.has(target.kind))){toast("An identity link joins two characters, or a character and a system");return null;}
  if(type==="identity_parent"&&source.id===target.id){toast("An identity cannot be its own parent");return null;}
  if(["appearance","corpse_appearance"].includes(type)&&source.kind!=="character"){toast("Only a character can physically appear");return null;}
  if(["alias","display_name","identity_parent","status","gender","age","relationship","organization_location","residency"].includes(type)&&!value&&!REMOVAL_ACTIONS.has(action)){toast(`Enter the ${$("#event-value-label").textContent.toLowerCase()}`);return null;}
  if(type==="cultivation"&&!level){toast(T("Choose the canonical cultivation tier"));return null;}
  if(type==="relationship"&&!Object.keys(COLORS).includes(value.toLowerCase())){toast(`Relationship must be one of: ${activeSetup.relationships.map(row=>row.label).join(", ")}`);return null;}
  const previous=data.events.find(event=>event.id===id),enteredDescription=String(form.get("description")||"").trim(),previousGenerated=previous?generatedEventDescription(previous.type,entity(previous.source),entity(previous.target),entity(previous.location),wordedValue(previous.type,previous.value),previous.level,previous.action,previous.initial===true,trackIdOf(previous),(previous.characters||[]).map(id=>entity(id)?.name).filter(Boolean),previous.authority??"",previous.grade||"",previous.progress??"",previous.atLeast===true):"",useGenerated=!enteredDescription||enteredDescription===previousGenerated||isAutomaticCultivationDescription(enteredDescription,previous),description=useGenerated?generatedEventDescription(type,source,target,location,wordedValue(type,value),level,action,previous?.initial===true,String(form.get("track")||progressionTracks()[0].id),String(form.get("characters")||"").split(",").map(part=>part.trim()).filter(Boolean).map(part=>resolveEntity(part)?.name).filter(Boolean),String(form.get("authority")||"").trim(),String(form.get("grade")||"").trim(),String(form.get("progress")||"").trim(),Boolean(form.get("atLeast"))):enteredDescription,order=previous?.chapter===chapter&&previous?.order?previous.order:nextEventOrder(chapter,eventDrafts),record={id,chapter,order,type,source:source.id,description,...(sourceUrl?{sourceUrl:safeExternalUrl(sourceUrl)}:{})};
  if(type==="cultivation"&&form.get("atLeast"))record.atLeast=true;
  if(type==="departure"&&!form.get("withInside"))record.withInside=false;
  if(location)record.location=location.id;
  // Which branch of it: only meaningful when the where is an organization, and only one of the
  // places that organization is actually based at. Left empty, the original branch stands in.
  const branchText=String(form.get("branch")||"").trim(),branch=branchText?resolveEntity(branchText):null;
  if(branchText&&location?.kind!=="organization"){toast("A branch belongs to an organization. Name the organization as where this happened, or clear the branch.");return null;}
  if(branchText&&!branch){toast("Choose an existing place as the branch");return null;}
  if(branch&&!organizationBranches(location.id,derive(chapter).organizationLocations).some(link=>link.location===branch.id)){toast(`${location.name} has no branch at ${branch.name} by chapter ${chapter}. Record that first with an organization location action.`);return null;}
  if(branch)record.branch=branch.id;
  // Who did it and which face they wore are different questions. The graph keeps them apart:
  // the action belongs to the person, and says which name the world saw doing it.
  const heldFor=String(form.get("holds")||"").trim();
  if(heldFor&&!/^\d{1,3}$/.test(heldFor)){toast("How long it lasts is a whole number of actions, or empty");return null;}
  if(Number(heldFor)>0)record.holds=Number(heldFor);
  const conversationRelation=String(form.get("relation")||"").trim();
  if(type==="conversation"&&conversationRelation)record.relation=conversationRelation;
  const worn={};
  String(form.get("persona")||"").split(",").map(part=>part.trim()).filter(Boolean).forEach(part=>{
    const split=part.match(/^(.*?)\s+(?:as|:)\s+(.*)$/i),
      who=split?resolveEntity(split[1]):source,face=(split?split[2]:part).trim();
    if(!who||!face)return;
    if(face.toLowerCase()===String(stateName(currentDerived(),who.id)||who.name).toLowerCase())return;
    worn[who.id]=face;
  });
  if(Object.keys(worn).length)record.personas=worn;
  // Being spoken of is not being there. What an action refers to is kept apart from who was in it
  // and where it happened, and is drawn as a reference rather than a presence.
  const spokenOf=String(form.get("mentions")||"").split(",").map(part=>part.trim()).filter(Boolean).map(resolveEntity);
  if(spokenOf.some(item=>!item)){toast("One of the names spoken of does not match an identity");return null;}
  const here=new Set([source.id,target?.id,location?.id,...(record.characters||[])].filter(Boolean)),
    mentions=[...new Set(spokenOf.map(item=>item.id))].filter(id=>!here.has(id));
  if(mentions.length)record.mentions=mentions;
  // Every type whose form offers a second identity or a free-text value has to keep it. The
  // system and quest actions were reading both from the form and then dropping them.
  if(["awareness","meeting","relationship","membership","identity_parent","system_host","system_parent","system_merge","part_of","quest_part","quest_contribution","quest_issue"].includes(type)||(type==="note"&&target))record.target=target?.id;
  if(["alias","display_name","identity_parent","cultivation","status","relationship","membership","organization_location","residency","system_host","system_location","system_end","quest_end","quest_contribution"].includes(type)&&value)record.value=["relationship","status"].includes(type)?value.toLowerCase():value;
  if(type==="cultivation"){record.track=String(form.get("track")||progressionTracks()[0].id);record.level=level;if(!value)record.value=trackLevels(record.track)[level-1];}
  if(previous?.initial===true&&type==="cultivation")record.initial=true;
  if(previous?.identityIntro===true)record.identityIntro=true;
  if(type==="conversation"){
    const named=String(form.get("characters")||"").split(",").map(part=>part.trim()).filter(Boolean).map(resolveEntity);
    if(named.some(item=>!item)){toast("One of the conversation names does not match an identity");return null;}
    const speaking=[source,...named],mute=speaking.find(item=>!CAN_SPEAK.has(item.kind));
    if(mute){toast(`${mute.name} is a ${mute.kind} — it has no voice to take part with`);return null;}
    const talkers=[...new Set(speaking.map(item=>item.id))];
    if(talkers.length<2){toast("A conversation needs at least two taking part — characters, systems, or a place that speaks");return null;}
    record.characters=talkers;
  }
  // Plenty of things happen to more than one person at once, and travel is usually done together.
  // One action carries the whole cast rather than forcing a copy of the same line for each of them.
  if(["note","movement"].includes(type)){
    const named=String(form.get("characters")||"").split(",").map(part=>part.trim()).filter(Boolean).map(resolveEntity);
    if(named.some(item=>!item)){toast("One of those names does not match an identity");return null;}
    if(type==="movement"){const stuck=named.find(item=>item.kind!=="character");if(stuck){toast(`${stuck.name} is a ${stuck.kind} — only a character can travel`);return null;}}
    const everyone=[...new Set([source.id,...named.map(item=>item.id)])];
    if(everyone.length>1)record.characters=everyone;
  }
  if(String(type).startsWith("quest_")){
    if(source.kind!=="quest"){toast("A quest action needs a quest as its subject");return null;}
    if(type==="quest_part"&&(target?.kind!=="quest"||target.id===source.id)){toast("Grouping quests needs two different quests");return null;}
    if(type==="quest_issue"&&target&&target.kind!=="character"){toast("A quest is issued to a character");return null;}
    if(type==="quest_contribution"&&target?.kind!=="character"){toast("Choose the character whose contribution this is");return null;}
    if(type==="quest_progress"){
      const percent=String(form.get("progress")||"").trim();
      if(!percent||!Number.isFinite(Number(percent))||Number(percent)<0||Number(percent)>100){toast("Progress is a number between 0 and 100");return null;}
      record.progress=Number(percent);
    }
    if(type==="quest_update"){record.value=String(form.get("noteKind")||"Update");if(!enteredDescription){toast("Write the update, hint, or remark itself");return null;}}
    if(type==="quest_issue"){
      const joint=String(form.get("characters")||"").split(",").map(part=>part.trim()).filter(Boolean).map(part=>resolveEntity(part)).filter(item=>item?.kind==="character").map(item=>item.id);
      const everyone=[...new Set([...(target?.kind==="character"?[target.id]:[]),...joint])];
      if(everyone.length>1)record.characters=everyone;
    }
    if(["quest_end","quest_contribution"].includes(type)){
      // A reward is whatever the story hands over — an item, a quantity, a rank, a title — and a
      // quest can pay several at once. Only the mission itself carries a rating.
      const rewards=listFromText(form.get("rewards"),true),performance=String(form.get("performance")||"").trim();
      if(performance&&!gradeIsValid(performance)){toast("A performance grade is one to three letters with an optional + or −, or one of the named ranks");return null;}
      if(rewards.length)record.rewards=rewards;
      if(performance)record.performance=performance;
    }
  }
  if(type==="system_rank"){
    if(source.kind!=="system"){toast("Only a system has an authority and a grade");return null;}
    const rankAuthority=String(form.get("authority")||"").trim(),rankGrade=String(form.get("grade")||"").trim();
    if(!rankAuthority&&!rankGrade){toast("Give the new authority, the new grade, or both — or write unknown to take one away");return null;}
    if(!authorityIsValid(rankAuthority)){toast("Authority is a plain number, or unknown to take it away");return null;}
    if(rankGrade&&!gradeIsValid(rankGrade)){toast("A grade is one to three letters with an optional + or −, one of the named ranks, or unknown to take it away");return null;}
    if(rankAuthority)record.authority=meansUnknown(rankAuthority)?null:Number(rankAuthority);
    if(rankGrade)record.grade=meansUnknown(rankGrade)?null:rankGrade;
  }
  if(form.get("ghost"))record.ghost=true;
  if(["membership","organization_location","residency","location_parent","identity_parent","system_host","system_parent","system_location","system_merge","system_end","departure","part_of","quest_issue","quest_end","quest_part"].includes(type))record.action=action;
  if(invented){record.custom=invented.id;if(value)record.value=value;if(!String(form.get("description")||"").trim()||previous?.custom===invented.id&&String(form.get("description")).trim()===inventedSentence(invented,previous))record.description=inventedSentence(invented,record);}
  return record;
}

function renderEventBatch(){
  const box=$("#event-batch");box.hidden=!eventDrafts.length;if(!eventDrafts.length)return;
  $("#event-batch-chapter").textContent=eventDrafts[0].chapter;$("#event-batch-count").textContent=`${eventDrafts.length} change${eventDrafts.length===1?"":"s"}`;
  $("#event-batch-list").innerHTML=eventDrafts.map(draft=>`<li><span class="event-type event-${escapeHtml(actionKey(draft))}">${escapeHtml(actionName(draft))}</span><div><strong>${escapeHtml(entity(draft.source)?.name||draft.source)}${draft.location?` · ${escapeHtml(entity(draft.location)?.name||draft.location)}`:""}</strong><small>${escapeHtml(draft.description)}</small></div><button class="button ghost remove-draft" type="button" data-id="${escapeHtml(draft.id)}" aria-label="Remove change">Remove</button></li>`).join("");
  document.querySelectorAll(".remove-draft").forEach(button=>button.onclick=()=>{eventDrafts=eventDrafts.filter(draft=>draft.id!==button.dataset.id);renderEventBatch();});
}

// Writing a run of actions keeps the chapter, the subject and the place for the next one, which
// is what makes a batch quick — and what makes it easy to write the same action twice under the
// wrong name. The message is written for you, so a repeat reads as if it were correct. This
// catches it at the moment it is saved, when it is still one keystroke to fix.
function sameAction(a,b){return a.type===b.type&&a.source===b.source&&(a.target||"")===(b.target||"")&&(a.location||"")===(b.location||"")&&(a.action||"")===(b.action||"");}
function duplicateAction(record,drafts=[]){
  return [...data.events,...drafts].find(event=>event.id!==record.id&&Number(event.chapter)===Number(record.chapter)&&sameAction(event,record))||null;
}
function duplicateWarning(record,drafts=[]){
  const twin=duplicateAction(record,drafts);
  if(!twin)return true;
  const who=entity(record.source)?.name||record.source,where=record.location?` at ${entity(record.location)?.name||record.location}`:"",
    what=String(record.type).replaceAll("_"," ");
  return confirm(`${T("Chapter")} ${record.chapter} already has this exact action: ${who} · ${what}${where}.\n\n“${twin.description||what}”\n\nIf this was meant for somebody else, cancel and change the name. Add it a second time anyway?`);
}
function clearEventInputsForNext(){const form=$("#event-form"),chapter=form.elements.chapter.value,source=form.elements.source.value,location=form.elements.location.value,type=form.elements.type.value;form.reset();form.elements.chapter.value=chapter;form.elements.source.value=source;form.elements.location.value=location;form.elements.type.value=type;updateEventHelp();}

document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>{activeView=tab.dataset.view;document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===tab));$("#graph-view").classList.toggle("active",activeView==="graph");$("#admin-view").classList.toggle("active",activeView==="admin");if(activeView==="graph")renderAll();}));
document.querySelectorAll(".mobile-panel-tab").forEach(tab=>tab.addEventListener("click",()=>setMobilePanel(tab.dataset.panel)));
volumeSelect.addEventListener("change",()=>{cancelChapterSequence();expandedChapter=null;activeVolume=volumeSelect.value;cacheActiveVolume();currentActionIndex=0;currentChapter=activeVol().from;selectedId=null;locationPovId=null;setMobilePanel("events");renderAll();});
timeline.addEventListener("input",applyTimeline);timeline.addEventListener("wheel",event=>{event.preventDefault();wheelDelta+=Math.abs(event.deltaY)>=Math.abs(event.deltaX)?event.deltaY:event.deltaX;if(Math.abs(wheelDelta)>=24){stepTimeline(wheelDelta>0?1:-1);wheelDelta=0;}},{passive:false});
$("#collapse-chapter-events").onclick=collapseChapterEvents;
$("#previous").onclick=()=>stepTimeline(-1);$("#next").onclick=()=>stepTimeline(1);
searchInput.addEventListener("input",()=>{searchPage=SEARCH_PAGE;renderSearchResults();});
searchInput.addEventListener("focus",renderSearchResults);
$("#search-chips").addEventListener("mousedown",event=>{if(event.target===$("#search-chips")){event.preventDefault();searchInput.focus();}});
searchInput.addEventListener("keydown",event=>{
  if(event.key==="Escape"){event.preventDefault();if(searchInput.value)searchInput.value="";else if(searchChips.length)searchChips=[];else{closeSearch();return;}searchPage=SEARCH_PAGE;renderSearchChips();renderSearchResults();return;}
  // A block behaves the way a block should: backspace on an empty box takes the last one back.
  if(event.key==="Backspace"&&!searchInput.value&&searchChips.length){event.preventDefault();searchChips.pop();searchPage=SEARCH_PAGE;renderSearchChips();renderSearchResults();return;}
  if(event.key==="ArrowDown"||event.key==="ArrowUp"){event.preventDefault();renderSearchResults();moveSearchCursor(event.key==="ArrowDown"?1:-1);return;}
  if(event.key==="Enter"){event.preventDefault();document.querySelector("#search-results .search-row")?.click();}
});
document.addEventListener("keydown",event=>{if(event.key!=="Escape")return;const panel=$("#search-results");if(panel&&!panel.hidden&&panel.contains(document.activeElement))closeSearch();});
document.addEventListener("click",event=>{if(!event.target.closest(".search-field"))closeSearch();});
$("#close-profile").onclick=()=>{$("#profile-modal").close();openProfileId=null;cacheActiveVolume();};

$("#entity-form").addEventListener("submit",event=>{
  event.preventDefault();const form=new FormData(event.currentTarget),parsedName=parseIdentityName(form.get("name")),name=parsedName.name,existingName=resolveEntity(name);let editingId=String(form.get("editingId")||"");if(!name){toast("Enter a public name or descriptor");return;}if(existingName&&existingName.id!==editingId){const hasEvents=data.events.some(storyEvent=>eventInvolves(storyEvent,existingName.id));if(!editingId&&!hasEvents){editingId=existingName.id;toast(`${existingName.name} existed without a graph event; repairing it now`);}else{$("#manage-entity").value=existingName.name;loadEntityEditor();toast(`${existingName.name} already exists and has been loaded for editing`);return;}}
  const [kind,category]=String(form.get("kind")).split(":"),mentioned=validChapter(form.get("mentioned")),appeared=validChapter(form.get("appeared")),initialLevel=Number(form.get("initialLevel"))||0,initialCultivationAlias=String(form.get("initialCultivationAlias")||"").trim(),creationSourceUrl=String(form.get("creationSourceUrl")||"").trim(),editingCreationEventId=String(form.get("editingCreationEventId")||""),creationEventDescription=String(form.get("creationEventDescription")||"").trim();if(kind==="quest"&&!appeared){toast("A quest needs the chapter it first exists in");return;}if(kind!=="quest"&&!mentioned&&!appeared){toast(kind==="character"?"Enter either a first mention or a first appearance":`Enter the chapter this ${kind} is introduced in, or the chapter it is first spoken of in`);return;}if(initialCultivationAlias&&!initialLevel){toast(T("Choose the canonical cultivation tier for that equivalent path title"));return;}const ladder=trackLevels(String(form.get("initialTrack")||""));if(initialCultivationAlias&&ladder.some(tier=>tier.toLowerCase()===initialCultivationAlias.toLowerCase())){toast("An equivalent path title cannot be another canonical tier. Clear it or choose that tier above.");return;}if(creationSourceUrl&&!safeExternalUrl(creationSourceUrl)){toast("The introduction citation must be a complete http:// or https:// URL");return;}
  let id=editingId;if(!id){id=slugify(name);let suffix=2;while(entity(id))id=slugify(name)+"-"+suffix++;}
  if(kind==="system"&&!gradeIsValid(form.get("grade"))){toast("A grade is one to three letters with an optional + or −, one of the named ranks, or left blank");return null;}
  if(kind==="system"&&!authorityIsValid(form.get("authority"))){toast("Authority is a plain number, or left blank");return null;}
  if(kind==="quest"&&String(form.get("issuer")||"").trim()&&!resolveEntity(String(form.get("issuer")))){toast("Choose an existing identity as the issuer, or leave it blank");return null;}
  if(kind==="quest"&&!gradeIsValid(form.get("rating"))){toast("A quest rating is one to three letters with an optional + or −, one of the named ranks, or left blank");return null;}
  const record=editingId?entity(editingId):{id},managedBefore=data.events.filter(storyEvent=>storyEvent.source===id&&isCreationManagedEvent(storyEvent)),selectedBefore=managedBefore.find(storyEvent=>storyEvent.id===editingCreationEventId),initialCultivationEvent=managedBefore.find(storyEvent=>storyEvent.type==="cultivation"&&storyEvent.initial===true);Object.assign(record,{kind,category:category||undefined,name,gender:kind==="character"?String(form.get("gender")):undefined,locationType:kind==="location"?String(form.get("locationType")||"Other"):undefined,authority:kind==="system"?(String(form.get("authority")||"").trim()===""||meansUnknown(form.get("authority"))?undefined:Number(form.get("authority"))):undefined,grade:kind==="system"?(meansUnknown(form.get("grade"))?undefined:String(form.get("grade")||"").trim()||undefined):undefined,issuer:kind==="quest"?(resolveEntity(String(form.get("issuer")||""))?.id||undefined):undefined,countsAlone:kind==="quest"&&form.get("countsAlone")?true:undefined,questBadge:kind==="quest"?(String(form.get("questBadge")||"").trim()||undefined):undefined,rating:kind==="quest"?(meansUnknown(form.get("rating"))?undefined:String(form.get("rating")||"").trim()||undefined):undefined,timeLimit:kind==="quest"?(String(form.get("timeLimit")||"").trim()||undefined):undefined,rewards:kind==="quest"?(listFromText(form.get("rewards"),true).length?listFromText(form.get("rewards"),true):undefined):undefined,achievements:kind==="quest"?(listFromText(form.get("achievements"),true).length?listFromText(form.get("achievements"),true):undefined):undefined,failure:kind==="quest"?(String(form.get("failure")||"").trim()||undefined):undefined,mentioned:kind==="quest"?null:mentioned,appeared:kind==="quest"?null:appeared,intro:appeared||mentioned,description:String(form.get("description")||"")});if(parsedName.wikiUrl)record.profile={...(record.profile||{}),wikiUrl:parsedName.wikiUrl};if(!editingId)data.entities.push(record);
  const sourceFields=creationSourceUrl?{sourceUrl:safeExternalUrl(creationSourceUrl)}:{};
  const creationDescription=(previous,generated)=>previous?.id===selectedBefore?.id&&creationEventDescription&&!(creationEventDescription===previous?.description&&isAutomaticCreationDescription(previous))?creationEventDescription:isAutomaticCreationDescription(previous)?generated:(previous?.description||generated);
  if(kind==="character"){
    const previousPresence=managedBefore.filter(storyEvent=>["mention","appearance"].includes(storyEvent.type));
    data.events=data.events.filter(storyEvent=>!(storyEvent.source===id&&isCreationManagedEvent(storyEvent)&&["mention","appearance"].includes(storyEvent.type)));
    if(mentioned){const previous=previousPresence.find(storyEvent=>storyEvent.type==="mention"),sameChapter=previous?.chapter===mentioned,generated=`${name} is mentioned for the first time.`;data.events.push({id:previous?.id||"ev-"+crypto.randomUUID(),chapter:mentioned,order:sameChapter&&previous?.order?previous.order:nextEventOrder(mentioned),type:"mention",source:id,creationManaged:true,description:creationDescription(previous,generated),...sourceFields});}
    if(appeared){const previous=previousPresence.find(storyEvent=>storyEvent.type==="appearance"),sameChapter=previous?.chapter===appeared,generated=`${name} appears for the first time.`;data.events.push({id:previous?.id||"ev-"+crypto.randomUUID(),chapter:appeared,order:sameChapter&&previous?.order?previous.order:nextEventOrder(appeared),type:"appearance",source:id,creationManaged:true,description:creationDescription(previous,generated),...sourceFields});}
    const cultivationChapter=appeared||mentioned;if(initialLevel){const cultivationRecord=initialCultivationEvent||{id:"ev-"+crypto.randomUUID(),type:"cultivation",track:String(form.get("initialTrack")||progressionTracks()[0].id),source:id},presenceEvent=data.events.filter(storyEvent=>storyEvent.source===id&&storyEvent.creationManaged===true&&["mention","appearance"].includes(storyEvent.type)&&storyEvent.chapter===cultivationChapter).sort((a,b)=>(a.order||0)-(b.order||0)).at(-1),sameChapter=cultivationRecord.chapter===cultivationChapter,cultivationOrder=sameChapter&&cultivationRecord.order?cultivationRecord.order:presenceEvent?(Number(presenceEvent.order)||1)+.01:nextEventOrder(cultivationChapter),shownTier=initialCultivationAlias?`${initialCultivationAlias}, equivalent to ${ladder[initialLevel-1]}`:ladder[initialLevel-1],generated=form.get("initialAtLeast")?`${name} is at least ${shownTier}.`:`${name}'s ${progressionWord()} is revealed as ${shownTier}.`;Object.assign(cultivationRecord,{track:String(form.get("initialTrack")||progressionTracks()[0].id),chapter:cultivationChapter,order:cultivationOrder,creationManaged:true,initial:true,level:initialLevel,atLeast:form.get("initialAtLeast")?true:undefined,value:initialCultivationAlias||ladder[initialLevel-1],description:creationDescription(initialCultivationEvent,generated),...sourceFields});if(!creationSourceUrl)delete cultivationRecord.sourceUrl;if(!initialCultivationEvent)data.events.push(cultivationRecord);}else if(initialCultivationEvent)data.events=data.events.filter(storyEvent=>storyEvent.id!==initialCultivationEvent.id);
  }else{const previousMention=managedBefore.find(storyEvent=>storyEvent.type==="mention");data.events=data.events.filter(storyEvent=>!(storyEvent.source===id&&isCreationManagedEvent(storyEvent)&&["mention","appearance"].includes(storyEvent.type)));
    // A place or a group can be spoken of long before the story ever shows it, exactly as a person
    // can. Until it is introduced it stands on the graph as spoken of and nothing more.
    if(mentioned){const sameMentionChapter=previousMention?.chapter===mentioned,mentionText=`${name} is mentioned for the first time.`;data.events.push({id:previousMention?.id||"ev-"+crypto.randomUUID(),chapter:mentioned,order:sameMentionChapter&&previousMention?.order?previousMention.order:nextEventOrder(mentioned),type:"mention",source:id,creationManaged:true,description:creationDescription(previousMention,mentionText),...sourceFields});}
    const introEvent=managedBefore.find(storyEvent=>storyEvent.type==="note"),generated=`${name} is introduced.`;if(!appeared){if(introEvent)data.events=data.events.filter(storyEvent=>storyEvent.id!==introEvent.id);}else if(introEvent){const sameChapter=introEvent.chapter===appeared;introEvent.chapter=appeared;introEvent.order=sameChapter&&introEvent.order?introEvent.order:nextEventOrder(appeared);introEvent.creationManaged=true;introEvent.identityIntro=true;introEvent.description=creationDescription(introEvent,generated);if(creationSourceUrl)introEvent.sourceUrl=safeExternalUrl(creationSourceUrl);else delete introEvent.sourceUrl;if(kind==="location")introEvent.location=id;else delete introEvent.location;}else data.events.push({id:"ev-"+crypto.randomUUID(),chapter:appeared,order:nextEventOrder(appeared),type:"note",source:id,creationManaged:true,identityIntro:true,...sourceFields,...(kind==="location"?{location:id}:{}),description:generated});}
  saveData();resetEntityEditor();renderAll();toast(`${name} ${editingId?"updated":"created"}`);
});
$("#entity-form").elements.kind.addEventListener("change",updateEntityFormFields);
$("#load-entity").onclick=()=>loadEntityEditor();
$("#event-form").elements.location.addEventListener("input",updateBranchField);
$("#event-form").elements.chapter.addEventListener("input",updateBranchField);
$("#cancel-entity-edit").onclick=resetEntityEditor;
$("#delete-entity").onclick=()=>deleteIdentity($("#entity-form").elements.editingId.value);

$("#event-form").addEventListener("submit",event=>{event.preventDefault();const editingId=event.currentTarget.elements.editingId.value,previous=editingId?data.events.find(item=>item.id===editingId):null,record=buildEventRecord(event.currentTarget,editingId||undefined);if(!record)return;if(!duplicateWarning(record))return;if(editingId){const index=data.events.findIndex(item=>item.id===editingId);if(index>=0)data.events[index]=record;}else data.events.push(record);if(previous)syncPresenceFromEvents(previous.source,previous.type);syncPresenceFromEvents(record.source,record.type);saveData();resetEventEditor();
  // Point the running order at the chapter just written to. Filling in a gap — a scene remembered
  // for chapter 2 while the story is at 40 — lands at the end of that chapter, and this is what
  // puts it in front of the reader so the order can be changed like any other action's.
  orderChapter=record.chapter;
  renderAll();toast(`Change ${editingId?"updated":"saved"}; graph updated`);});
$("#event-form").elements.type.addEventListener("change",updateEventHelp);
$("#event-form").elements.action.addEventListener("change",updateEventHelp);
$("#event-form").elements.track.addEventListener("change",event=>{const form=$("#event-form");fillLevelSelect(form.elements.level,event.target.value,"");form.elements.value.value="";});
$("#entity-form").elements.initialTrack.addEventListener("change",event=>{const form=$("#entity-form");fillLevelSelect(form.elements.initialLevel,event.target.value,"");});
$("#event-form").elements.level.addEventListener("change",()=>{const form=$("#event-form"),value=form.elements.value.value.trim().toLowerCase();if(form.elements.type.value==="cultivation"&&trackLevels(form.elements.track.value).some(name=>name.toLowerCase()===value))form.elements.value.value="";});
function installWikiLinkHelpers(){document.querySelectorAll("#admin-view textarea:not([data-plain-text])").forEach(textarea=>{if(textarea.parentElement.querySelector(".inline-link-helper"))return;const button=document.createElement("button");button.type="button";button.className="inline-link-helper";button.textContent="＋ Link selected text to a wiki page";button.onclick=()=>{const start=textarea.selectionStart,end=textarea.selectionEnd,label=textarea.value.slice(start,end).trim()||prompt("Text readers should see (for example: Protos Energy)");if(!label)return;const url=prompt("Paste the full webpage URL");if(!safeExternalUrl(url)){if(url)toast("Use a complete http:// or https:// link");return;}const chapterInput=prompt("Also cite a chapter for this? Enter a chapter number, or leave blank to skip."),chapter=validChapter(chapterInput);if(chapterInput&&!chapter){toast("Enter a whole chapter number greater than 0 — link added without a chapter citation");}textarea.setRangeText(chapter?`[[${label}|${url.trim()}|${chapter}]]`:`[[${label}|${url.trim()}]]`,start,end,"end");textarea.focus();};const chapterHelper=(kind,label,title)=>{const helper=document.createElement("button");helper.type="button";helper.className=`inline-link-helper chapter-mark-helper${kind==="mark"?" perma-mark-helper":""}`;helper.textContent=label;helper.title=title;helper.onclick=()=>{const start=textarea.selectionStart,end=textarea.selectionEnd;if(start===end){toast("Select the sentence or passage this chapter reference belongs to first");return;}const selectedText=textarea.value.slice(start,end);const input=prompt("Which chapter does this belong to?"),chapter=validChapter(input);if(!chapter){if(input!==null)toast("Enter a whole chapter number greater than 0");return;}if(!chapterUrl(chapter)){const urlInput=prompt(`No link is saved for chapter ${chapter} yet. Paste its URL to save it once — every future reference to chapter ${chapter} anywhere will use it automatically. Leave blank to skip.`);const savedUrl=urlInput?safeExternalUrl(urlInput.trim()):"";if(urlInput&&!savedUrl)toast("That wasn't a complete http:// or https:// link — marker added without one");if(savedUrl){data.chapterSources={...(data.chapterSources||{}),[chapter]:savedUrl};saveData();}}textarea.setRangeText(`[[${kind}:${chapter}]]${selectedText}[[/${kind}]]`,start,end,"end");textarea.focus();};return helper;};
    const chapterButton=chapterHelper("cite","＋ Mark chapter for selected text","Cites the passage quietly — it shows itself when the reader turns chapter references on"),
      permaButton=chapterHelper("mark","＋ Highlight it and mark the chapter","Keeps the passage highlighted for every reader, whether or not chapter references are turned on");
    textarea.insertAdjacentElement("afterend",button);button.insertAdjacentElement("afterend",chapterButton);chapterButton.insertAdjacentElement("afterend",permaButton);});}
document.addEventListener("click",event=>{const link=event.target.closest("[data-open-event]");if(!link)return;event.preventDefault();event.stopPropagation();openProfile(link.dataset.openEvent,Number(link.dataset.eventChapter));});
$("#cancel-event-edit").onclick=resetEventEditor;
$("#queue-event").onclick=()=>{const record=buildEventRecord($("#event-form"));if(!record)return;if(!duplicateWarning(record,eventDrafts))return;if(eventDrafts.length&&record.chapter!==eventDrafts[0].chapter){toast(`This batch is for chapter ${eventDrafts[0].chapter}. Save or clear it before changing chapters.`);return;}eventDrafts.push(record);renderEventBatch();clearEventInputsForNext();toast("Change added to the chapter batch");};
$("#clear-event-batch").onclick=()=>{eventDrafts=[];renderEventBatch();resetEventEditor();};
$("#save-event-batch").onclick=()=>{if(!eventDrafts.length)return;data.events.push(...eventDrafts);orderChapter=eventDrafts.at(-1).chapter;eventDrafts.forEach(record=>syncPresenceFromEvents(record.source,record.type));const count=eventDrafts.length;eventDrafts=[];saveData();renderEventBatch();resetEventEditor();renderAll();toast(`${count} chapter changes saved; graph updated`);};

$("#profile-form").elements.entity.addEventListener("change",fillProfileEditor);
$("#profile-form").addEventListener("submit",event=>{
  event.preventDefault();const form=event.currentTarget,item=resolveEntity(form.elements.entity.value);if(!item){toast("Choose an existing character, organization, or location");return;}
  const wikiUrl=form.elements.wikiUrl.value.trim();if(wikiUrl&&!safeExternalUrl(wikiUrl)){toast("Use a complete http:// or https:// Fandom/wiki URL");return;}const profile={...(item.profile||{}),wikiUrl:safeExternalUrl(wikiUrl),subtitle:form.elements.subtitle.value.trim(),image:form.elements.image.value.trim(),quote:form.elements.quote.value.trim(),history:form.elements.history.value.trim(),trivia:listFromText(form.elements.trivia.value),facts:factsFromText(form.elements.facts.value)};
  if(item.kind==="character"){Object.assign(profile,{species:form.elements.species.value.trim(),roles:listFromText(form.elements.roles.value,true),appearance:form.elements.appearance.value.trim(),personality:form.elements.personality.value.trim(),abilities:listFromText(form.elements.abilities.value),achievements:achievementEntries(form.elements.achievements.value)});}else{Object.assign(profile,{purpose:form.elements.purpose.value.trim(),traits:listFromText(form.elements.traits.value)});}
  item.profile=profile;saveData();renderAll();toast(`${item.name}'s wiki profile saved`);
});
$("#clear-profile").onclick=()=>{const form=$("#profile-form"),item=resolveEntity(form.elements.entity.value);if(!item){toast("Choose an existing character, organization, or location");return;}if(!confirm(`Clear all wiki profile fields for ${item.name}? Chapter events will remain.`))return;item.profile=null;saveData();fillProfileEditor();renderAll();toast(`${item.name}'s wiki profile cleared`);};

$("#volume-rows").addEventListener("click",event=>{const button=event.target.closest("button"),row=button?.closest(".volume-row"),rows=$("#volume-rows");if(!button||!row)return;if(button.classList.contains("volume-remove")){row.remove();refreshVolumeRowOrder();return;}if(!button.classList.contains("volume-move"))return;const direction=Number(button.dataset.move),sibling=direction<0?row.previousElementSibling:row.nextElementSibling;if(!sibling)return;if(direction<0)rows.insertBefore(row,sibling);else rows.insertBefore(row,sibling.nextSibling);refreshVolumeRowOrder();});
$("#add-volume").onclick=()=>{const rows=$("#volume-rows"),last=rows.lastElementChild,lastChapter=Number(last?.querySelector('[name="volumeTo"]')?.value)||0,index=rows.children.length,newVolume={id:`volume-${crypto.randomUUID()}`,name:`${T("Volume")} ${index+1}`,from:lastChapter+1,to:lastChapter+1};rows.insertAdjacentHTML("beforeend",volumeRowMarkup(newVolume,index));refreshVolumeRowOrder();rows.lastElementChild.querySelector('[name="volumeName"]').select();rows.lastElementChild.scrollIntoView({behavior:"smooth",block:"nearest"});};
$("#volume-form").addEventListener("submit",event=>{event.preventDefault();const volumes=collectVolumeRows(),error=validateVolumes(volumes),errorBox=$("#volume-error");errorBox.textContent=error;if(error){errorBox.scrollIntoView({behavior:"smooth",block:"center"});return;}const orphanEvents=data.events.filter(storyEvent=>!volumes.some(volume=>storyEvent.chapter>=volume.from&&storyEvent.chapter<=volume.to));if(orphanEvents.length&&!confirm(`${orphanEvents.length} existing event${orphanEvents.length===1?" is":"s are"} outside these chapter ranges and will not appear in a volume. Save anyway?`))return;cancelChapterSequence();expandedChapter=null;data.volumes=volumes;activeVolume=volumes.some(volume=>volume.id===activeVolume)?activeVolume:volumes[0].id;cacheActiveVolume();currentActionIndex=0;currentChapter=activeVol().from;selectedId=null;locationPovId=null;lastAutoFitSignature="";saveData();configure();renderAll();toast(`${volumes.length} volume${volumes.length===1?"":"s"} saved`);});
$("#chapter-links-form").addEventListener("submit",event=>{event.preventDefault();const rawTemplate=$("#chapter-url-template").value.trim(),rawSources=$("#chapter-sources-text").value,errorBox=$("#chapter-links-error");errorBox.textContent="";if(rawTemplate&&!rawTemplate.includes("{n}")){errorBox.textContent="Include {n} in the template so each chapter number can be inserted — for example https://example.com/chapter-{n}.";return;}if(rawTemplate&&!safeExternalUrl(rawTemplate.replaceAll("{n}","1"))){errorBox.textContent="The fallback template must be a complete http:// or https:// URL.";return;}const badLine=listFromText(rawSources).find(line=>{const [chapterText,urlText]=line.split(/\s+\|\s+/,2);return !(validChapter(chapterText)&&safeExternalUrl(urlText));});if(badLine){errorBox.textContent=`Couldn't read this line — use "chapter number | full URL": ${badLine}`;return;}data.chapterUrlTemplate=rawTemplate;data.chapterSources=chapterSourcesFromText(rawSources);saveData();renderAll();toast("Chapter links saved");});
$("#quick-add-chapter").addEventListener("blur",()=>{const chapter=validChapter($("#quick-add-chapter").value);if(chapter){const existing=data.chapterSources?.[chapter];if(existing)$("#quick-add-url").value=existing;}});
$("#lexicon-form").addEventListener("submit",event=>{
  event.preventDefault();
  const errorBox=$("#lexicon-error"),typed=$("#lexicon-term").value.trim(),
    // Somebody who pastes the whole line into the first box still gets what they meant.
    read=typed.includes("|")||/https?:\/\//i.test(typed)?readLexiconLine(typed):{term:typed,url:$("#lexicon-url").value,note:$("#lexicon-note").value,chapter:$("#lexicon-chapter").value},
    entry=lexiconEntry(read.term,read.url||$("#lexicon-url").value,read.note||$("#lexicon-note").value,read.chapter||$("#lexicon-chapter").value);
  errorBox.textContent="";
  if(!entry.term){errorBox.textContent="Write the word first — the one that should carry the link wherever it appears.";return;}
  if(!entry.url){errorBox.textContent="That link is not a complete address. It has to start with http:// or https://.";return;}
  if($("#lexicon-chapter").value.trim()&&!validChapter($("#lexicon-chapter").value)){errorBox.textContent="A first mention is a whole chapter number greater than 0 — or leave it empty.";return;}
  const words=storyLexicon(),at=words.findIndex(item=>item.term.toLowerCase()===(editingLexiconTerm||entry.term.toLowerCase()));
  if(at>=0)words[at]=entry;else words.push(entry);
  data.lexicon=words;
  const replaced=at>=0;
  clearLexiconInputs();renderedLexicon=null;saveData();renderAll();
  toast(`${entry.term} ${replaced?"updated":"now links out wherever it is written"}`);
});
$("#lexicon-cancel").onclick=()=>{clearLexiconInputs();renderLexiconEditor();};
const showRoll=()=>{const item=resolveEntity($("#roll-entity").value);if(!item){toast("Choose an existing identity");return;}rollEntityId=item.id;renderRollEditor();};
$("#roll-load").onclick=showRoll;
$("#roll-entity").onkeydown=event=>{if(event.key==="Enter"){event.preventDefault();showRoll();}};
$("#roll-entity").onchange=showRoll;
$("#lexicon-save-text").onclick=()=>{
  const raw=$("#lexicon-text").value,errorBox=$("#lexicon-error"),bad=badLexiconLine(raw);
  errorBox.textContent="";
  if(bad){errorBox.textContent=`Couldn't read this line — it needs a word and a full http:// or https:// link: ${bad}`;return;}
  data.lexicon=lexiconFromText(raw);clearLexiconInputs();renderedLexicon=null;saveData();renderAll();
  toast(`${data.lexicon.length} linked word${data.lexicon.length===1?"":"s"} saved`);
};
$("#chapter-quick-add-form").addEventListener("submit",event=>{event.preventDefault();const chapter=validChapter($("#quick-add-chapter").value),url=safeExternalUrl($("#quick-add-url").value),errorBox=$("#quick-add-error");errorBox.textContent="";if(!chapter){errorBox.textContent="Enter a whole chapter number greater than 0.";return;}if(!url){errorBox.textContent="Enter a complete http:// or https:// URL.";return;}data.chapterSources={...(data.chapterSources||{}),[chapter]:url};saveData();renderAll();$("#quick-add-chapter").value="";$("#quick-add-url").value="";toast(`${T("Chapter")} ${chapter} link saved`);});

$("#export-data").onclick=()=>{const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="living-story-graph-data.json";link.click();URL.revokeObjectURL(url);};
$("#publish-data").onclick=publishData;
$("#import-data").addEventListener("change",async event=>{const file=event.target.files[0];if(!file)return;try{const parsed=JSON.parse(await file.text());if(!Array.isArray(parsed.entities)||!Array.isArray(parsed.events)||!Array.isArray(parsed.volumes)||validateVolumes(parsed.volumes))throw new Error();data=parsed;activeVolume=data.volumes[0].id;cacheActiveVolume();currentActionIndex=0;currentChapter=data.volumes[0].from;saveData();selectedId=null;locationPovId=null;configure();renderAll();toast("Data imported");}catch{toast("That JSON file is not valid graph data");}event.target.value="";});
$("#reset-data").onclick=()=>{if(!confirm("Reset this browser's demo data to the original sample?"))return;cancelChapterSequence();expandedChapter=null;data=deepClone(sampleData);saveData();selectedId=null;locationPovId=null;activeVolume=data.volumes[0].id;cacheActiveVolume();currentActionIndex=0;currentChapter=activeVol().from;configure();renderAll();toast("Sample data restored");};
$("#clear-all-data").onclick=()=>{const answer=prompt("This permanently deletes every character, organization, location, profile, and event from the published graph. Your volume structure will remain. Type DELETE to continue.");if(answer!=="DELETE"){if(answer!==null)toast("Nothing was deleted");return;}cancelChapterSequence();expandedChapter=null;data={schemaVersion:24,moments:[],lexicon:[],novel:data.novel||"Living Story Graph",volumes:deepClone(data.volumes?.length?data.volumes:sampleData.volumes),setup:data.setup,cultivationLevels:deepClone(CULTIVATION_LEVELS),progressionTracks:deepClone(data.progressionTracks?.length?data.progressionTracks:sampleData.progressionTracks),chapterUrlTemplate:data.chapterUrlTemplate||"",chapterSources:deepClone(data.chapterSources||{}),entities:[],events:[]};eventDrafts=[];selectedId=null;locationPovId=null;activeVolume=data.volumes[0].id;cacheActiveVolume();currentActionIndex=0;currentChapter=data.volumes[0].from;physics.pos.clear();physics.vel.clear();lastAutoFitSignature="";saveData();resetEntityEditor();resetEventEditor();renderEventBatch();configure();renderAll();toast("All story data deleted");};

function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2200);}

function positionSliderOnboarding(){const onboarding=$("#slider-onboarding"),card=onboarding?.parentElement;if(!onboarding||onboarding.hidden||!card)return;const sliderRect=timeline.getBoundingClientRect(),cardRect=card.getBoundingClientRect(),x=Math.max(72,Math.min(cardRect.width-72,sliderRect.left+sliderRect.width/2-cardRect.left));onboarding.style.setProperty("--slider-x",`${x}px`);}
window.addEventListener("resize",positionSliderOnboarding);
// How many marks fit is a question about the track's width, so a resize can change the answer.
let timelineMarkResize=null;
window.addEventListener("resize",()=>{clearTimeout(timelineMarkResize);timelineMarkResize=setTimeout(renderTimelineMarkers,120);});

function syncChapterRefToggles(on){document.body.classList.toggle("show-chapter-refs",on);document.querySelectorAll("[data-chapter-ref-toggle]").forEach(button=>{button.classList.toggle("active",on);button.setAttribute("aria-pressed",String(on));});}
function dismissChapterRefHint(){const hint=$("#chapter-ref-hint");if(hint)hint.hidden=true;localStorage.setItem(CHAPTER_REF_HINT_SEEN_KEY,"1");}
function toggleChapterRefs(){const next=!document.body.classList.contains("show-chapter-refs");syncChapterRefToggles(next);localStorage.setItem(CHAPTER_REF_TOGGLE_KEY,next?"1":"0");dismissChapterRefHint();}
syncChapterRefToggles(localStorage.getItem(CHAPTER_REF_TOGGLE_KEY)==="1");
function syncSliderModeToggle(){const button=$("#toggle-slider-mode");if(!button)return;
  button.setAttribute("aria-pressed",String(sliderStepsEvents));button.classList.toggle("active",sliderStepsEvents);
  $("#slider-mode-label").textContent=sliderStepsEvents?"By action":"By chapter";}
sliderStepsEvents=localStorage.getItem(SLIDER_MODE_KEY)==="events";
$("#toggle-slider-mode")?.addEventListener("click",()=>{
  // Keep the reader where they are: the position is an action index either way.
  sliderStepsEvents=!sliderStepsEvents;expandedChapter=null;cancelChapterSequence();
  localStorage.setItem(SLIDER_MODE_KEY,sliderStepsEvents?"events":"chapters");
  syncSliderModeToggle();renderAll();});
syncSliderModeToggle();
if(localStorage.getItem(CHAPTER_REF_HINT_SEEN_KEY)!=="1"){const hint=$("#chapter-ref-hint");if(hint)hint.hidden=false;}
$("#dismiss-chapter-ref-hint")?.addEventListener("click",event=>{event.stopPropagation();dismissChapterRefHint();});
document.addEventListener("click",event=>{if(event.target.closest("[data-chapter-ref-toggle]"))toggleChapterRefs();});
document.addEventListener("click",event=>{if(event.target.closest("a"))return;const zone=event.target.closest(".sentence-cite");if(!zone)return;if(!zone.classList.contains("perma-mark")&&!document.body.classList.contains("show-chapter-refs"))return;const url=zone.querySelector(".chapter-citation")?.getAttribute("href");if(url)window.open(url,"_blank","noopener,noreferrer");});
document.addEventListener("keydown",event=>{if(event.key==="Alt"&&!event.repeat){event.preventDefault();toggleChapterRefs();}});
graph.addEventListener("wheel",event=>{event.preventDefault();const {x:ux,y:uy}=toSvgPoint(event.clientX,event.clientY);zoomBy(event.deltaY>0?0.9:1.11,ux,uy);},{passive:false});
graph.addEventListener("pointerdown",event=>{if(event.button!==undefined&&event.button!==0)return;const p=toSvgPoint(event.clientX,event.clientY);panStart={ux:p.x,uy:p.y,viewX:view.x,viewY:view.y};graph.setPointerCapture(event.pointerId);});
graph.addEventListener("pointermove",event=>{if(!panStart)return;viewPinnedByUser=true;viewTween=null;const p=toSvgPoint(event.clientX,event.clientY);view.x=panStart.viewX+(p.x-panStart.ux);view.y=panStart.viewY+(p.y-panStart.uy);applyViewTransform();});
const endPan=()=>{panStart=null;};graph.addEventListener("pointerup",endPan);graph.addEventListener("pointercancel",endPan);
// Hit-testing the links in script rather than widening their strokes: a thin line stays thin,
// and the reachable band around it does not add an element per edge.
graph.addEventListener("pointermove",event=>{
  if(physics.dragId||panStart||event.target.closest(".node,.location-pod")){hideEdgeTip();return;}
  const found=edgeUnderPoint(toContentPoint(event.clientX,event.clientY));
  if(found)showEdgeTip(found,event.clientX,event.clientY);else hideEdgeTip();
});
graph.addEventListener("pointerleave",hideEdgeTip);
// Hovering the chapter list holds the auto-advance so the reader can scroll it without the
// slider moving under them. It resumes only if it was actually playing when they arrived.
const eventsCard=$("#events-list")?.closest(".events-card");
if(eventsCard){
  const hold=()=>{if(eventScrollHold)return;eventScrollHold=true;autoplayHeldByHover=Boolean(chapterAutoplayTimer);cancelChapterSequence();eventsCard.classList.add("events-holding");$("#events-hold").hidden=!autoplayHeldByHover;};
  const release=()=>{if(!eventScrollHold)return;eventScrollHold=false;eventsCard.classList.remove("events-holding");$("#events-hold").hidden=true;if(autoplayHeldByHover){autoplayHeldByHover=false;scheduleChapterSequence();}};
  eventsCard.addEventListener("pointerenter",hold);
  eventsCard.addEventListener("pointerleave",release);
  eventsCard.addEventListener("focusin",hold);
  eventsCard.addEventListener("focusout",event=>{if(!eventsCard.contains(event.relatedTarget))release();});
}
$("#add-track").onclick=()=>{const host=$("#track-rows");host.insertAdjacentHTML("beforeend",trackRowMarkup({id:"",name:"",levels:[]}));renderTrackEditorBindings();};
function renderTrackEditorBindings(){$("#track-rows").querySelectorAll(".track-remove").forEach(button=>button.onclick=()=>{if($("#track-rows").querySelectorAll(".track-row").length<2){toast("Keep at least one track");return;}button.closest(".track-row").remove();});}
$("#track-form").addEventListener("submit",event=>{
  event.preventDefault();
  const tracks=collectTrackRows();
  if(!tracks.length){toast("A track needs at least one rank");return;}
  // Ranks are re-read by name so an event keeps pointing at the same rung when a ladder is
  // reordered or renamed; a rung that disappears clamps to the closest one that remains.
  const before=new Map(progressionTracks().map(track=>[track.id,track.levels]));
  data.progressionTracks=tracks;
  data.events.filter(record=>record.type==="cultivation").forEach(record=>{
    const oldLadder=before.get(trackIdOf(record))||[],name=oldLadder[(Number(record.level)||1)-1],ladder=trackLevels(trackIdOf(record));
    const moved=name?ladder.indexOf(name):-1;
    record.level=moved>=0?moved+1:Math.min(Math.max(1,Number(record.level)||1),ladder.length);
    if(record.value&&oldLadder.includes(record.value))record.value=ladder[record.level-1];
  });
  saveData();configure();renderAll();toast("Progression tracks saved");
});
$("#order-combine-save").onclick=combinePickedActions;
$("#order-combine-clear").onclick=()=>{pickedOrderIds.clear();document.querySelectorAll("#order-list .order-pick-box").forEach(box=>{box.checked=false;});renderCombineBar();};
$("#order-prev").onclick=()=>stepOrderChapter(-1);
$("#order-next").onclick=()=>stepOrderChapter(1);
$("#order-chapter").addEventListener("change",event=>{const wanted=Number(event.target.value);if(!Number.isFinite(wanted))return;const chapters=chaptersWithEvents();if(!chapters.length)return;
  // Land on the nearest chapter that actually has events rather than showing an empty list.
  orderChapter=chapters.includes(wanted)?wanted:chapters.reduce((best,chapter)=>Math.abs(chapter-wanted)<Math.abs(best-wanted)?chapter:best,chapters[0]);
  renderOrderEditor();});
$("#zoom-in").onclick=()=>zoomBy(1.25);$("#zoom-out").onclick=()=>zoomBy(1/1.25);$("#zoom-reset").onclick=()=>{viewPinnedByUser=false;fitGraphToContent();};
bindSetupEditor();watchChrome();
requestAnimationFrame(tickGraph);

function setApplicationVisible(visible){document.querySelector(".app > header").hidden=!visible;document.querySelector(".app > main").hidden=!visible;const login=$("#admin-login");if(login)login.hidden=visible;}
function startApplication(openAdmin=false){configure();updateEntityFormFields();setProfileEditorMode("character");updateEventHelp();installWikiLinkHelpers();if(openAdmin){activeView="admin";document.querySelectorAll(".tab").forEach(tab=>tab.classList.toggle("active",tab.dataset.view==="admin"));$("#graph-view").classList.remove("active");$("#admin-view").classList.add("active");}updatePublishingStatus();renderAll();if(openProfileId&&entity(openProfileId))openProfile(openProfileId);}
async function bootstrap(){
  data=await loadData();
  restoreActiveVolume();
  if(isUploadRoute){
    if(import.meta.env.DEV&&new URLSearchParams(location.search).get("admin")==="1")adminAuthenticated=true;
    else try{const response=await fetch("/api/session",{cache:"no-store"}),session=await response.json();adminAuthenticated=Boolean(session.authenticated);}catch{adminAuthenticated=false;}
    if(!adminAuthenticated){setApplicationVisible(false);return;}
  }
  setApplicationVisible(true);startApplication(isUploadRoute);if(isUploadRoute&&adminAuthenticated&&hostedDataStatus==="empty")publishData();
}
const loginForm=$("#admin-login-form");if(loginForm)loginForm.addEventListener("submit",async event=>{event.preventDefault();const button=loginForm.querySelector("button"),error=$("#admin-login-error");button.disabled=true;button.textContent="Checking…";error.textContent="";try{const response=await fetch("/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:loginForm.elements.password.value})}),result=await response.json();if(!response.ok)throw new Error(result.error||"Login failed");adminAuthenticated=true;setApplicationVisible(true);startApplication(true);if(hostedDataStatus==="empty")publishData();}catch(loginError){error.textContent=loginError.message;}finally{button.disabled=false;button.textContent="Unlock editor";}});
bootstrap();
