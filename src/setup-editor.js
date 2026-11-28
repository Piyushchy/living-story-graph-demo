// The editor card where an author shapes their own story: names, colours, lists, invented types
// and actions, and templates. It only reads and builds plain setup objects; saving is the app's job.
import { BASE_KINDS, TEMPLATES, WORD_KEYS, normalizeSetup, slugId } from "./setup.js";

const esc = value => String(value ?? "").replace(/[&<>'"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));

const KIND_OPTIONS = [["character", "Behaves like a character"], ["organization", "Behaves like an organization"], ["location", "Behaves like a location"], ["system", "Behaves like a system"]];

const TABLES = {
  genders: { add: "Add a gender", columns: [["label", "text", "Name"], ["color", "color", "Colour"]] },
  statuses: { add: "Add a status", columns: [["label", "text", "Name"], ["ring", "select", "Ring style", [["alive", "Solid"], ["dead", "Dashed"], ["unknown", "Dotted"]]], ["color", "color", "Colour"]] },
  relationships: { add: "Add a relationship type", columns: [["label", "text", "Name"], ["color", "color", "Line colour"]] },
  placeTiers: { add: "Add a place level", ordered: true, columns: [["label", "text", "Name"], ["size", "number", "Size on graph (17–40)"], ["top", "checkbox", "Widest (never inside another)"]] },
  categories: { add: "Add your own type", columns: [["label", "text", "Name, e.g. Monster"], ["base", "select", "Behaves like", KIND_OPTIONS], ["color", "color", "Outline colour"]] },
  customActions: { add: "Add your own action", columns: [["label", "text", "Name, e.g. Betrayal"], ["sentence", "text", "Sentence: {source} betrays {target}"], ["color", "color", "Colour"]] },
};

const LISTS = [["grades", "Grades and ratings"], ["questBadges", "Quest badges"], ["locationRoles", "Organization place roles"], ["identityRelations", "Linked-identity roles"], ["residenceRoles", "Residence types"]];

const BLANK_ROW = { color: "#8b7cf6", size: 24, ring: "unknown", base: "character" };

function cell([key, type, label, options], row) {
  const value = row[key] ?? BLANK_ROW[key] ?? "";
  if (type === "select") return `<label class="field"><span>${esc(label)}</span><select data-column="${key}">${options.map(([id, name]) => `<option value="${id}"${id === value ? " selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`;
  if (type === "checkbox") return `<label class="setup-check"><input type="checkbox" data-column="${key}"${value ? " checked" : ""}><span>${esc(label)}</span></label>`;
  return `<label class="field${type === "color" ? " setup-colour" : ""}"><span>${esc(label)}</span><input type="${type}" data-column="${key}" value="${esc(value)}"${type === "number" ? ' min="17" max="40"' : ""}></label>`;
}

function rowMarkup(name, row = {}) {
  const table = TABLES[name];
  const key = name === "placeTiers" ? row.name : row.id;
  return `<div class="setup-row" data-key="${esc(key || "")}">${table.columns.map(column => cell(column, row)).join("")}<div class="setup-row-actions">${table.ordered ? '<button type="button" class="button ghost" data-move="-1" aria-label="Move up">↑</button><button type="button" class="button ghost" data-move="1" aria-label="Move down">↓</button>' : ""}<button type="button" class="button ghost" data-remove aria-label="Remove">✕</button></div></div>`;
}

const tableMarkup = (name, rows) => `<div class="setup-table" data-table="${name}"><div class="setup-rows">${rows.map(row => rowMarkup(name, row)).join("")}</div><button type="button" class="button ghost" data-add="${name}">＋ ${esc(TABLES[name].add)}</button></div>`;

const section = (title, note, body, open) => `<details class="setup-section" data-section="${esc(title)}"${open ? " open" : ""}><summary>${esc(title)}</summary><p class="order-hint">${esc(note)}</p>${body}</details>`;

export function setupEditorShell() {
  return `<section id="setup-card" class="admin-card setup-card">
    <div class="volume-editor-heading"><div><span class="editor-kicker">Make it yours</span><h2>Story setup</h2><p>Name things your own way, add your own types, ranks and actions. Nothing changes until you save.</p></div></div>
    <div class="setup-templates">
      <label class="field"><span>Start a new story from a template</span><select id="template-choice"></select><small class="field-note" id="template-summary"></small></label>
      <label class="field"><span>New story name</span><input id="template-story-name" placeholder="My story" maxlength="120"></label>
      <div class="form-actions"><button type="button" class="button primary" id="template-start">Start new story</button><button type="button" class="button ghost" id="template-apply">Apply setup to this story</button></div>
      <div class="form-actions"><button type="button" class="button ghost" id="template-save">Save my setup as a template</button><button type="button" class="button ghost" id="template-download">Download template file</button><label class="button ghost" for="template-upload">Load template file</label><input id="template-upload" type="file" accept="application/json" hidden><button type="button" class="button danger" id="template-remove" hidden>Remove saved template</button></div>
    </div>
    <form id="setup-form"><div id="setup-body"></div><p id="setup-error" class="volume-error" role="alert"></p><div class="form-actions setup-save"><button type="submit" class="button primary">Save story setup</button><button type="button" class="button ghost" id="setup-revert">Undo unsaved changes</button></div></form>
  </section>`;
}

export function templateOptions(saved, selected) {
  const builtIn = TEMPLATES.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join("");
  const mine = saved.length ? `<optgroup label="My templates">${saved.map((item, index) => `<option value="saved:${index}">${esc(item.name)}</option>`).join("")}</optgroup>` : "";
  return { html: builtIn + mine, value: selected };
}

export function renderSetupBody(host, { setup, storyName, actions }) {
  const open = new Set([...host.querySelectorAll("details[open]")].map(node => node.dataset.section));
  const first = !host.childElementCount;
  const isOpen = (title, fallback = false) => first ? fallback : open.has(title);
  const part = (title, note, body, fallback) => section(title, note, body, isOpen(title, fallback));
  const words = `<label class="field"><span>Story name</span><input id="setup-story-name" value="${esc(storyName)}" maxlength="120"></label><div class="setup-words">${WORD_KEYS.map(({ key, one, hint }) => `<div class="setup-word" data-word="${key}"><strong>${esc(one)}</strong><small>${esc(hint)}</small><label class="field"><span>Call one</span><input data-form="one" value="${esc(setup.words[key].one)}" maxlength="40"></label><label class="field"><span>Call many</span><input data-form="many" value="${esc(setup.words[key].many)}" maxlength="40"></label>${BASE_KINDS.includes(key) && key !== "character" ? `<label class="setup-check"><input type="checkbox" data-use-kind="${key}"${setup.hiddenKinds.includes(key) ? "" : " checked"}><span>Used in this story</span></label>` : ""}</div>`).join("")}</div>`;
  const actionRows = `<div class="setup-actions">${actions.map(({ type, label, color }) => `<div class="setup-action" data-action-type="${esc(type)}" data-default-label="${esc(label)}" data-default-color="${esc(color)}"><label class="setup-check"><input type="checkbox" data-use-action${setup.hiddenActions.includes(type) ? "" : " checked"} aria-label="Use ${esc(label)}"><span>${esc(label)}</span></label><input data-action-label value="${esc(setup.actionLabels[type] || "")}" placeholder="Your name for it" maxlength="60" aria-label="New name for ${esc(label)}"><input type="color" data-action-color value="${esc(setup.actionColors[type] || color)}" aria-label="Colour for ${esc(label)}"></div>`).join("")}</div>`;
  const lists = `<div class="form-grid">${LISTS.map(([key, label]) => `<label class="field"><span>${esc(label)} — one per line</span><textarea data-list="${key}" data-plain-text rows="5">${esc((setup.lists[key] || []).join("\n"))}</textarea></label>`).join("")}</div>`;
  host.innerHTML = [
    part("Names", "What your story calls each thing. Switch off anything you do not use.", words, true),
    part("Your own types", "A new kind of thing on the graph. It works like the type you pick, with your name and colour.", tableMarkup("categories", setup.categories)),
    part("Genders", "Choices offered for a character, and the colour of their node.", tableMarkup("genders", setup.genders)),
    part("Statuses", "Alive, dead, missing, sealed… and the ring drawn for each.", tableMarkup("statuses", setup.statuses)),
    part("Relationships", "The ways two characters can stand with each other.", tableMarkup("relationships", setup.relationships)),
    part("Place levels", "Widest first. Rank ladders have their own card further down.", tableMarkup("placeTiers", setup.placeTiers)),
    part("Your own actions", "A new kind of chapter event. Use {source}, {target}, {value} and {location} in its sentence.", tableMarkup("customActions", setup.customActions)),
    part("Built-in actions", "Rename, recolour or switch off the events you can record.", actionRows),
    part("Suggestions", "Words offered while you type.", lists),
  ].join("");
  host.onclick = event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.add) { button.previousElementSibling.insertAdjacentHTML("beforeend", rowMarkup(button.dataset.add)); button.previousElementSibling.lastElementChild.querySelector("input").focus(); }
    if (button.hasAttribute("data-remove")) button.closest(".setup-row").remove();
    if (button.dataset.move) {
      const row = button.closest(".setup-row");
      if (button.dataset.move === "-1" && row.previousElementSibling) row.previousElementSibling.before(row);
      if (button.dataset.move === "1" && row.nextElementSibling) row.nextElementSibling.after(row);
    }
  };
}

// Reads the form back into a setup. `renamedTiers` maps a place level's old stored name to its new
// one, so places already filed under it follow the rename.
export function readSetupBody(host, previous) {
  const next = { ...previous, words: {}, hiddenKinds: [], hiddenActions: [], actionLabels: {}, actionColors: {}, lists: {} };
  const renamedTiers = {};
  host.querySelectorAll(".setup-word").forEach(node => {
    next.words[node.dataset.word] = { one: node.querySelector('[data-form="one"]').value, many: node.querySelector('[data-form="many"]').value };
  });
  host.querySelectorAll("[data-use-kind]").forEach(box => { if (!box.checked) next.hiddenKinds.push(box.dataset.useKind); });
  host.querySelectorAll(".setup-table").forEach(table => {
    const name = table.dataset.table;
    const rows = [...table.querySelectorAll(".setup-row")].map(node => {
      const row = Object.fromEntries([...node.querySelectorAll("[data-column]")].map(input => [input.dataset.column, input.type === "checkbox" ? input.checked : input.value.trim()]));
      row.key = node.dataset.key;
      return row;
    }).filter(row => row.label);
    // Existing rows keep their id through a rename; new rows must not collide with any of them.
    const taken = rows.map(row => row.key).filter(Boolean);
    next[name] = rows.map(({ key, ...row }) => {
      if (name === "placeTiers") {
        if (key && key !== row.label) {
          const before = previous.placeTiers.find(tier => tier.name === key);
          // An untouched label such as "World / planet" keeps its shorter stored name.
          if (before && before.label === row.label) return { ...row, name: key };
          renamedTiers[key] = row.label;
        }
        return { ...row, name: row.label };
      }
      const id = key || slugId(row.label, taken);
      if (!key) taken.push(id);
      return { ...row, id };
    });
  });
  host.querySelectorAll(".setup-action").forEach(node => {
    const type = node.dataset.actionType, label = node.querySelector("[data-action-label]").value.trim(), color = node.querySelector("[data-action-color]").value;
    if (!node.querySelector("[data-use-action]").checked) next.hiddenActions.push(type);
    if (label) next.actionLabels[type] = label;
    if (color.toLowerCase() !== node.dataset.defaultColor.toLowerCase()) next.actionColors[type] = color;
  });
  host.querySelectorAll("[data-list]").forEach(area => { next.lists[area.dataset.list] = area.value.split("\n").map(line => line.trim()).filter(Boolean); });
  next.defaultPlaceTier = renamedTiers[previous.defaultPlaceTier] || previous.defaultPlaceTier;
  const storyName = host.querySelector("#setup-story-name")?.value.trim() || "";
  const duplicate = Object.keys(TABLES).find(name => { const labels = (next[name] || []).map(row => row.label.toLowerCase()); return new Set(labels).size !== labels.length; });
  const empty = ["genders", "statuses", "relationships", "placeTiers"].find(name => !next[name]?.length);
  const titles = { genders: "Genders", statuses: "Statuses", relationships: "Relationships", placeTiers: "Place levels", categories: "Your own types", customActions: "Your own actions" };
  const error = duplicate ? `${titles[duplicate]} has the same name twice.` : empty ? `${titles[empty]} needs at least one entry.` : "";
  return { setup: normalizeSetup(next), renamedTiers, storyName, error };
}
