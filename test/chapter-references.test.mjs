import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/main.js", import.meta.url), "utf8");
const styleSource = await readFile(new URL("../src/style.css", import.meta.url), "utf8");
const apiDataSource = await readFile(new URL("../api/data.js", import.meta.url), "utf8");

function functionBody(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} must exist`);
  const remainder = source.slice(start + 10), boundary = remainder.search(/\n(?:async )?function /), next = boundary < 0 ? -1 : start + 10 + boundary;
  return source.slice(start, next < 0 ? source.length : next);
}

function sandbox(dataValue) {
  const helperSource = [
    "var dataVersion=0,missingChapterLinksCache=null,T=value=>value;",
    functionBody("escapeHtml"),
    functionBody("safeExternalUrl"),
    functionBody("validChapter"),
    functionBody("chapterUrl"),
    functionBody("chapterCitation"),
    functionBody("storyLexicon"),
    functionBody("lexiconTerms"),
    functionBody("lexiconMatcher"),
    functionBody("lexiconLink"),
    functionBody("proseText"),
    functionBody("richInline"),
    functionBody("richText"),
    functionBody("listFromText"),
    functionBody("labelDivider"),
    functionBody("factsFromText"),
    functionBody("fact"),
    functionBody("referencedChaptersWithoutLinks"),
  ].join("\n");
  const ctx = { data: dataValue, URL };
  vm.createContext(ctx);
  vm.runInContext(helperSource, ctx);
  return ctx;
}

test("chapterUrl resolves every chapter from a single stored template", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  assert.equal(vm.runInContext("chapterUrl(18)", ctx), "https://example.com/ch-18");
  assert.equal(vm.runInContext("chapterUrl(1)", ctx), "https://example.com/ch-1");
});

test("chapterUrl returns nothing when no template is configured", () => {
  const ctx = sandbox({});
  assert.equal(vm.runInContext("chapterUrl(18)", ctx), "");
});

test("chapterCitation prefers a per-instance sourceUrl over the central template", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`chapterCitation({chapter:9, sourceUrl:"https://other-site.com/nine"})`, ctx);
  assert.match(html, /href="https:\/\/other-site\.com\/nine"/);
  assert.doesNotMatch(html, /example\.com/);
});

test("chapterCitation falls back to the central template when no sourceUrl is set", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`chapterCitation({chapter:9})`, ctx);
  assert.match(html, /href="https:\/\/example\.com\/ch-9"/);
});

test("richInline renders a bare [[12]] as a standalone point-citation, wrapping nothing else", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`richInline(${JSON.stringify("Luthor arrives in the lobby.[[18]] He waits by the door.")})`, ctx);
  assert.match(html, /^Luthor arrives in the lobby\.<span class="prose-chapter-ref"><a class="chapter-citation" href="https:\/\/example\.com\/ch-18"/);
  assert.match(html, /He waits by the door\.$/);
});

test("richInline with no template configured still renders a bare marker as an uncited badge", () => {
  const ctx = sandbox({});
  const html = vm.runInContext(`richInline(${JSON.stringify("Something happens.[[4]]")})`, ctx);
  assert.match(html, /Something happens\.<span class="prose-chapter-ref"><span class="chapter-citation uncited"[^>]*>Chapter 4<\/span><\/span>$/);
});

test("richInline [[Label|N]] wraps exactly the given label as a real clickable link, not a guessed range", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`richInline(${JSON.stringify("A Slightly Chubby [[man|2]] random text")})`, ctx);
  assert.equal(html, 'A Slightly Chubby <span class="prose-chapter-ref"><a class="chapter-ref-link" href="https://example.com/ch-2" target="_blank" rel="noopener noreferrer" title="Open the source for chapter 2">man</a><a class="chapter-citation" href="https://example.com/ch-2" target="_blank" rel="noopener noreferrer" title="Open the source for chapter 2"><span>Chapter 2</span><i aria-hidden="true">↗</i></a></span> random text');
});

test("richInline [[Label|N]] with no saved link renders an uncited, still-visible label", () => {
  const ctx = sandbox({});
  const html = vm.runInContext(`richInline(${JSON.stringify("[[man|2]] random text")})`, ctx);
  assert.match(html, /^<span class="prose-chapter-ref"><span class="chapter-ref-link uncited" title="No source saved for chapter 2 yet">man<\/span><span class="chapter-citation uncited"/);
  assert.match(html, / random text$/);
});

test("richInline leaves an invalid chapter number (0) as literal text", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`richInline(${JSON.stringify("Odd input.[[0]] more text")})`, ctx);
  assert.match(html, /\[\[0\]\]/);
  assert.doesNotMatch(html, /prose-chapter-ref/);
});

test("richInline still supports the existing [[Label|url]] wiki-link syntax unchanged", () => {
  const ctx = sandbox({});
  const html = vm.runInContext(`richInline(${JSON.stringify("See [[Protos Energy|https://example.com/protos]] for more.")})`, ctx);
  assert.match(html, /<a class="wiki-external-link" href="https:\/\/example\.com\/protos"[^>]*>Protos Energy/);
});

test("richInline [[Label|url|N]] attaches both an external link and a chapter citation to the same text — the originally reported bug", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`richInline(${JSON.stringify("[[Protos Energy|https://wiki.example.com/protos|12]] is important.")})`, ctx);
  // the external link must be exact — no swallowed "|12" corrupting the URL (the original bug)
  assert.match(html, /<a class="wiki-external-link" href="https:\/\/wiki\.example\.com\/protos"[^>]*>Protos Energy/);
  assert.doesNotMatch(html, /protos\|12/);
  // and a separate, correctly-parsed chapter citation must follow it
  assert.match(html, /<span class="prose-chapter-ref"><a class="chapter-citation" href="https:\/\/example\.com\/ch-12"/);
  assert.match(html, / is important\.$/);
});

test("richInline [[Label|N|url]] works with the URL and chapter given in either order", () => {
  const ctx = sandbox({});
  const html = vm.runInContext(`richInline(${JSON.stringify("[[Protos Energy|12|https://wiki.example.com/protos]]")})`, ctx);
  assert.match(html, /<a class="wiki-external-link" href="https:\/\/wiki\.example\.com\/protos"[^>]*>Protos Energy/);
  assert.match(html, /<span class="prose-chapter-ref"><span class="chapter-citation uncited"[^>]*>Chapter 12<\/span><\/span>/);
});

test("richInline [[Label|url|N]] with an invalid chapter number still renders the link, just without a citation", () => {
  const ctx = sandbox({});
  const html = vm.runInContext(`richInline(${JSON.stringify("[[Protos Energy|https://wiki.example.com/protos|0]]")})`, ctx);
  assert.match(html, /^<a class="wiki-external-link" href="https:\/\/wiki\.example\.com\/protos"[^>]*>Protos Energy<span aria-hidden="true">↗<\/span><\/a>$/);
});

test("richInline doesn't support nesting a marker inside another marker's label — it degrades gracefully, recovering the cleanly-formed inner marker instead of baking a stray bracket into the link", () => {
  const ctx = sandbox({});
  const html = vm.runInContext(`richInline(${JSON.stringify("[[[[System|https://the-innkeeper.fandom.com/wiki/Systems]]Creator|1]]")})`, ctx);
  assert.match(html, /<a class="wiki-external-link" href="https:\/\/the-innkeeper\.fandom\.com\/wiki\/Systems"[^>]*>System<span/);
  assert.doesNotMatch(html, />\[\[System</, "the label must not contain a leftover stray bracket");
  assert.doesNotMatch(html, />\[System</, "the label must not contain a leftover stray bracket");
});

test("richInline [[cite:N]]...[[/cite]] cites a whole sentence to a chapter while a word-level [[Label|url]] link inside it keeps working independently — the actual requested feature", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`richInline(${JSON.stringify("[[cite:1]]Something involving the [[System|https://the-innkeeper.fandom.com/wiki/Systems]] here.[[/cite]]")})`, ctx);
  assert.equal(html, '<span class="prose-chapter-ref sentence-cite" data-chapter="1">Something involving the <a class="wiki-external-link" href="https://the-innkeeper.fandom.com/wiki/Systems" target="_blank" rel="noopener noreferrer">System<span aria-hidden="true">↗</span></a> here.<a class="chapter-citation" href="https://example.com/ch-1" target="_blank" rel="noopener noreferrer" title="Open the source for chapter 1"><span>Chapter 1</span><i aria-hidden="true">↗</i></a></span>');
});

test("richInline supports multiple sentence-cite zones for different chapters in the same field", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`richInline(${JSON.stringify("[[cite:1]]Sentence one.[[/cite]] [[cite:2]]Sentence two.[[/cite]]")})`, ctx);
  assert.match(html, /data-chapter="1">Sentence one\.<a class="chapter-citation" href="https:\/\/example\.com\/ch-1"/);
  assert.match(html, /data-chapter="2">Sentence two\.<a class="chapter-citation" href="https:\/\/example\.com\/ch-2"/);
});

test("richInline auto-closes a sentence-cite zone left open at the end of the field, so a missing [[/cite]] doesn't swallow the rest of the text", () => {
  const ctx = sandbox({});
  const html = vm.runInContext(`richInline(${JSON.stringify("[[cite:1]]Forgot to close this")})`, ctx);
  assert.match(html, /^<span class="prose-chapter-ref sentence-cite" data-chapter="1">Forgot to close this<span class="chapter-citation uncited"[^>]*>Chapter 1<\/span><\/span>$/);
});

test("richInline treats a new [[cite:N]] as implicitly closing a still-open previous zone", () => {
  const ctx = sandbox({});
  const html = vm.runInContext(`richInline(${JSON.stringify("[[cite:1]]One[[cite:2]]Two[[/cite]]")})`, ctx);
  assert.equal((html.match(/class="prose-chapter-ref sentence-cite"/g) || []).length, 2);
  assert.match(html, /data-chapter="1">One<span class="chapter-citation uncited"/);
  assert.match(html, /data-chapter="2">Two<span class="chapter-citation uncited"/);
});

test("richInline leaves a stray [[/cite]] with no matching open zone as literal text", () => {
  const ctx = sandbox({});
  const html = vm.runInContext(`richInline(${JSON.stringify("nothing was open[[/cite]] after")})`, ctx);
  assert.equal(html, "nothing was open[[/cite]] after");
});

test("richInline sentence-cite zones use the existing hover-highlight rule for free, since it's the same base class as word-level refs", () => {
  assert.doesNotMatch(styleSource, /\.sentence-cite\{[^}]*background/, "should not need its own separate highlight rule");
  assert.match(styleSource, /body\.show-chapter-refs \.prose-chapter-ref:hover\{background/);
});

test("the Mark-chapter button now wraps the selection in a [[cite:N]]...[[/cite]] zone instead of a single-bracket marker that couldn't contain other markers", () => {
  const body = functionBody("installWikiLinkHelpers");
  assert.match(body, /textarea\.setRangeText\(`\[\[\$\{kind\}:\$\{chapter\}\]\]\$\{selectedText\}\[\[\/\$\{kind\}\]\]`,start,end,"end"\)/, "one helper built twice: a quiet cite, and a mark that stays lit");
  assert.match(body, /chapterHelper\("cite","＋ Mark chapter for selected text"/);
  assert.match(body, /permaButton=chapterHelper\("mark","＋ Highlight it and mark the chapter"/);
});

test("the wiki-link button can optionally attach a chapter citation too, producing the three-part syntax", () => {
  const body = functionBody("installWikiLinkHelpers");
  assert.match(body, /Also cite a chapter for this\?/);
  assert.match(body, /textarea\.setRangeText\(chapter\?`\[\[\$\{label\}\|\$\{url\.trim\(\)\}\|\$\{chapter\}\]\]`:`\[\[\$\{label\}\|\$\{url\.trim\(\)\}\]\]`,start,end,"end"\)/);
});

test("the chapter-links form validates the template, each explicit-link line, and saves both together", () => {
  assert.match(source, /if\(rawTemplate&&!rawTemplate\.includes\("\{n\}"\)\)/);
  assert.match(source, /if\(rawTemplate&&!safeExternalUrl\(rawTemplate\.replaceAll\("\{n\}","1"\)\)\)/);
  assert.match(source, /const badLine=listFromText\(rawSources\)\.find/);
  assert.match(source, /data\.chapterUrlTemplate=rawTemplate;data\.chapterSources=chapterSourcesFromText\(rawSources\)/);
});

test("the header exposes an on/off toggle for hover-revealed chapter markers, persisted per browser", () => {
  assert.match(source, /id="toggle-chapter-refs"/);
  assert.match(source, /CHAPTER_REF_TOGGLE_KEY/);
  assert.match(source, /document\.body\.classList\.toggle\("show-chapter-refs"/);
});

test("pressing Alt also toggles chapter refs, sharing the same toggle logic as clicking the button", () => {
  assert.match(source, /function toggleChapterRefs\(\)\{/);
  assert.match(source, /document\.addEventListener\("keydown",event=>\{if\(event\.key==="Alt"&&!event\.repeat\)\{event\.preventDefault\(\);toggleChapterRefs\(\);\}\}\)/);
  assert.match(source, /document\.addEventListener\("click",event=>\{if\(event\.target\.closest\("\[data-chapter-ref-toggle\]"\)\)toggleChapterRefs\(\);\}\)/);
});

test("selecting text and marking a chapter wraps it in [[cite:N]]...[[/cite]], not a single-bracket marker that couldn't contain other markers", () => {
  const body = functionBody("installWikiLinkHelpers");
  assert.match(body, /chapter-mark-helper/);
  assert.match(body, /Mark chapter for selected text/);
  assert.match(body, /const selectedText=textarea\.value\.slice\(start,end\)/);
  assert.match(body, /chapter=validChapter\(input\)/);
  assert.match(body, /textarea\.setRangeText\(`\[\[\$\{kind\}:\$\{chapter\}\]\]\$\{selectedText\}\[\[\/\$\{kind\}\]\]`,start,end,"end"\)/, "one helper built twice: a quiet cite, and a mark that stays lit");
  assert.match(body, /chapterHelper\("cite","＋ Mark chapter for selected text"/);
  assert.match(body, /permaButton=chapterHelper\("mark","＋ Highlight it and mark the chapter"/);
});

test("prose chapter refs are fully inert with the toggle off — no pointer-events, no visible decoration — and even with the toggle on, everything stays hidden until actual hover", () => {
  assert.match(styleSource, /\.prose-chapter-ref \.chapter-ref-link\{color:inherit;text-decoration:none;pointer-events:none/);
  assert.match(styleSource, /\.prose-chapter-ref \.chapter-citation\{position:absolute;left:0;bottom:100%;[^}]*opacity:0;pointer-events:none/);
  assert.doesNotMatch(styleSource, /body\.show-chapter-refs \.prose-chapter-ref \.chapter-ref-link\{[^}]*text-decoration:underline/, "underline must not appear from the toggle alone — only on :hover");
  assert.match(styleSource, /body\.show-chapter-refs \.prose-chapter-ref:hover \.chapter-ref-link\{[^}]*text-decoration:underline/);
  assert.match(styleSource, /body\.show-chapter-refs \.prose-chapter-ref:hover \.chapter-citation\{opacity:1;pointer-events:auto\}/);
});

test("the marked text is a real <a> link when a source exists, but only becomes clickable (pointer-events:auto) once the toggle is on", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`richInline(${JSON.stringify("[[man|2]] text")})`, ctx);
  assert.match(html, /^<span class="prose-chapter-ref"><a class="chapter-ref-link" href="https:\/\/example\.com\/ch-2"/);
  assert.match(styleSource, /body\.show-chapter-refs \.prose-chapter-ref \.chapter-ref-link\{pointer-events:auto\}/);
});

test("an explicit chapter link (for sites like webnovel.com with non-formulaic URLs) takes priority over the template", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}", chapterSources: { 1: "https://www.webnovel.com/book/x_1/a-shooting-star-and-a-wish_60202087178355517" } });
  assert.equal(vm.runInContext("chapterUrl(1)", ctx), "https://www.webnovel.com/book/x_1/a-shooting-star-and-a-wish_60202087178355517");
  assert.equal(vm.runInContext("chapterUrl(2)", ctx), "https://example.com/ch-2", "chapter 2 has no explicit entry, so it falls back to the template");
});

test("chapterSourcesFromText/ToText round-trip explicit chapter links as one line per chapter", () => {
  const ctx = sandbox({});
  vm.runInContext(functionBody("chapterSourcesFromText") + "\n" + functionBody("chapterSourcesToText") + "\n" + functionBody("listFromText"), ctx);
  const result = vm.runInContext(`(() => {
    const map = chapterSourcesFromText(${JSON.stringify("2 | https://example.com/two\n1 | https://example.com/one")});
    return JSON.stringify({ map, text: chapterSourcesToText(map) });
  })()`, ctx);
  const { map, text } = JSON.parse(result);
  assert.deepEqual(map, { "1": "https://example.com/one", "2": "https://example.com/two" });
  assert.equal(text, "1 | https://example.com/one\n2 | https://example.com/two");
});

test("marking a chapter with no saved link prompts to save one, so it's set once instead of re-entered every mention", () => {
  const body = functionBody("installWikiLinkHelpers");
  assert.match(body, /if\(!chapterUrl\(chapter\)\)\{/);
  assert.match(body, /data\.chapterSources=\{\.\.\.\(data\.chapterSources\|\|\{\}\),\[chapter\]:savedUrl\}/);
});

test("renderAdmin only re-syncs the explicit chapter-links textarea when the map actually changed, not on every render", () => {
  const body = functionBody("renderAdmin");
  assert.match(body, /renderedChapterSources!==data\.chapterSources/);
  assert.match(body, /renderedChapterSources=data\.chapterSources/);
});

test("Delete all story data preserves chapter links instead of silently discarding them, matching how volumes are already preserved", () => {
  assert.match(source, /chapterUrlTemplate:data\.chapterUrlTemplate\|\|""/);
  assert.match(source, /chapterSources:deepClone\(data\.chapterSources\|\|\{\}\)/);
});

test("saveData bumps a version counter used to invalidate the cached missing-links scan", () => {
  const body = functionBody("saveData");
  assert.match(body, /dataVersion\+\+/);
});

test("referencedChaptersWithoutLinks finds chapters cited by events and by [[N]]/[[Label|N]] prose markers that have no resolvable link", () => {
  const ctx = sandbox({
    chapterSources: { 3: "https://webnovel.example/three" },
    events: [
      { chapter: 3, type: "mention" }, // covered by the explicit chapterSources entry -> NOT missing
      { chapter: 9, type: "mention" }, // no template, no explicit entry -> missing
    ],
    entities: [
      { id: "lex", kind: "character", profile: { history: "He arrived.[[3]] Later, [[something odd|1234]] happened." } },
    ],
  });
  const missing = JSON.parse(vm.runInContext("JSON.stringify(referencedChaptersWithoutLinks())", ctx));
  assert.deepEqual(missing, [9, 1234]);
});

test("referencedChaptersWithoutLinks treats an event's own sourceUrl as satisfying that chapter, even with no template", () => {
  const ctx = sandbox({ events: [{ chapter: 5, sourceUrl: "https://example.com/five" }], entities: [] });
  const missing = JSON.parse(vm.runInContext("JSON.stringify(referencedChaptersWithoutLinks())", ctx));
  assert.deepEqual(missing, []);
});

test("referencedChaptersWithoutLinks result is cached against dataVersion, not recomputed on every call", () => {
  const ctx = sandbox({ events: [{ chapter: 7 }], entities: [] });
  vm.runInContext("referencedChaptersWithoutLinks()", ctx); // populate cache
  // mutate data without bumping dataVersion — a stale cache should still return the old (now-incorrect) result
  vm.runInContext(`data.chapterSources={7:"https://example.com/seven"}`, ctx);
  const stillCached = JSON.parse(vm.runInContext("JSON.stringify(referencedChaptersWithoutLinks())", ctx));
  assert.deepEqual(stillCached, [7], "cache should not have noticed the change yet");
  vm.runInContext("dataVersion++", ctx);
  const fresh = JSON.parse(vm.runInContext("JSON.stringify(referencedChaptersWithoutLinks())", ctx));
  assert.deepEqual(fresh, [], "bumping dataVersion should invalidate the cache");
});

test("the missing-chapter-links warning is wired into renderAdmin and hidden when nothing is missing", () => {
  const body = functionBody("renderAdmin");
  assert.match(body, /const missingBox=\$\("#missing-chapter-links"\)/);
  assert.match(body, /missingBox\.hidden=!missing\.length/);
});

test("a small quick-add form saves or updates a single chapter link without touching the bulk list, and prefills the URL for an existing chapter", () => {
  assert.match(source, /id="chapter-quick-add-form"/);
  assert.match(source, /id="quick-add-chapter"/);
  assert.match(source, /id="quick-add-url"/);
  assert.match(source, /\$\("#quick-add-chapter"\)\.addEventListener\("blur",\(\)=>\{const chapter=validChapter/);
  assert.match(source, /data\.chapterSources=\{\.\.\.\(data\.chapterSources\|\|\{\}\),\[chapter\]:url\}/);
});

test("the timeline position and open profile (not just the selected volume) are persisted and restored across a refresh, with range/existence validation", () => {
  assert.match(source, /function cacheActiveVolume\(\)\{try\{localStorage\.setItem\(VIEW_STATE_KEY,JSON\.stringify\(\{activeVolume,currentChapter,currentActionIndex,openProfileId\}\)\)/);
  const restoreBody = functionBody("restoreActiveVolume");
  assert.match(restoreBody, /inRange=vol&&Number\.isFinite\(cached\.currentChapter\)&&cached\.currentChapter>=vol\.from&&cached\.currentChapter<=vol\.to/);
  assert.match(restoreBody, /currentChapter=inRange\?cached\.currentChapter:\(vol\?\.from\|\|1\)/);
  assert.match(restoreBody, /openProfileId=typeof cached\.openProfileId==="string"&&entity\(cached\.openProfileId\)\?cached\.openProfileId:null/);
  assert.match(source, /function renderAll\(\)\{configureTimeline\(\);renderGraph\(\);renderSummary\(\);renderEvents\(\);renderQuests\(\);renderAdmin\(\);updateSuggestions\(\);cacheActiveVolume\(\);\}/);
});

test("closing the profile modal clears the persisted open-profile state, and starting the app reopens whatever profile was persisted", () => {
  assert.match(source, /\$\("#close-profile"\)\.onclick=\(\)=>\{\$\("#profile-modal"\)\.close\(\);openProfileId=null;cacheActiveVolume\(\);\}/);
  assert.match(source, /if\(openProfileId&&entity\(openProfileId\)\)openProfile\(openProfileId\);/);
  assert.match(source, /openProfileId=item\.id;cacheActiveVolume\(\);/);
});

test("a first-time explanation callout for chapter refs is shown once per browser and dismissed via its close button or by actually using the toggle", () => {
  assert.match(source, /id="chapter-ref-hint"/);
  assert.match(source, /CHAPTER_REF_HINT_SEEN_KEY/);
  assert.match(source, /function dismissChapterRefHint\(\)\{const hint=\$\("#chapter-ref-hint"\);if\(hint\)hint\.hidden=true;localStorage\.setItem\(CHAPTER_REF_HINT_SEEN_KEY,"1"\);\}/);
  assert.match(source, /if\(localStorage\.getItem\(CHAPTER_REF_HINT_SEEN_KEY\)!=="1"\)\{const hint=\$\("#chapter-ref-hint"\);if\(hint\)hint\.hidden=false;\}/);
  assert.match(source, /function toggleChapterRefs\(\)\{[^}]*dismissChapterRefHint\(\);\}/);
  assert.match(source, /\$\("#dismiss-chapter-ref-hint"\)\?\.addEventListener\("click"/);
});

test("gender and age are now event-tracked like status (can be revealed/changed at any chapter, with citation and link) instead of being static-only fields", () => {
  assert.match(source, /<option value="gender">Gender becomes known or changes<\/option>/);
  assert.match(source, /<option value="age">Age stated or changes<\/option>/);
  assert.match(source, /if \(event\.type === "gender" && source && event\.value\) source\.gender = event\.value;/);
  assert.match(source, /if \(event\.type === "age" && source && event\.value\) source\.age = event\.value;/);
  assert.match(source, /needsValue=\["alias","display_name","status","gender","age",/);
  assert.match(source, /if\(\["alias","display_name","identity_parent","status","gender","age",/);
});

test("the Gender and Age profile facts show a chapter citation (and link, if the event has one) once a reveal event exists, using the same ' | chapter | url' syntax richText already supports", () => {
  assert.match(source, /const citedFact=\(value,event\)=>event\?`\$\{value\} \| \$\{event\.chapter\}\$\{event\.sourceUrl\?` \| \$\{event\.sourceUrl\}`:""\}`:value;/);
  assert.match(source, /fact\("Gender",citedFact\(state\.gender,latestGenderEvent\)\)/);
  assert.match(source, /fact\("Age",citedFact\(state\.age,latestAgeEvent\)\)/);
});

test("Gender and Age history sections render on the profile alongside Status history, each entry individually cited", () => {
  assert.match(source, /\$\{genders\.length\?`<section><h3>Gender history<\/h3>\$\{proseList\(genders\.map\(event=>citedFact\(event\.value,event\)\)\)\}<\/section>`:""\}/);
  assert.match(source, /\$\{ages\.length\?`<section><h3>Age history<\/h3>\$\{proseList\(ages\.map\(event=>citedFact\(event\.value,event\)\)\)\}<\/section>`:""\}/);
});

test("citedFact produces a richText-compatible citation string that actually renders a chapter link", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  vm.runInContext(functionBody("richText"), ctx);
  const citedFact = (value, event) => event ? `${value} | ${event.chapter}${event.sourceUrl ? ` | ${event.sourceUrl}` : ""}` : value;
  const withoutSource = citedFact("Female", { chapter: 30 });
  const html1 = vm.runInContext(`richText(${JSON.stringify(withoutSource)})`, ctx);
  assert.match(html1, /Female<\/span><a class="chapter-citation" href="https:\/\/example\.com\/ch-30"/);
  const withSource = citedFact("Female", { chapter: 30, sourceUrl: "https://webnovel.example/ch30" });
  const html2 = vm.runInContext(`richText(${JSON.stringify(withSource)})`, ctx);
  assert.match(html2, /Female<\/span><a class="chapter-citation" href="https:\/\/webnovel\.example\/ch30"/);
  const noEvent = citedFact("male", null);
  assert.equal(noEvent, "male");
});

test("factsFromText finds the real Label: divider even when a [[cite:N]] marker's own colon appears earlier in the line — the exact reported bug", () => {
  const ctx = sandbox({});
  // Before the fix, indexOf(":") grabbed the colon inside [[cite:1]] itself,
  // producing label="[[cite" and a garbled value. The real divider must be
  // found after the bracket closes.
  const facts = JSON.parse(vm.runInContext(`JSON.stringify(factsFromText(${JSON.stringify("[[cite:1]]Age: 12 Elysian Cycle[[/cite]]")}))`, ctx));
  assert.equal(facts.length, 1);
  assert.doesNotMatch(facts[0].label, /^\[\[cite$/, "must not split on the marker's own colon");
});

test("factsFromText leaves ordinary Label: Value facts (including ones with a URL later in the value) working exactly as before", () => {
  const ctx = sandbox({});
  const facts = JSON.parse(vm.runInContext(`JSON.stringify(factsFromText(${JSON.stringify("Weapon: Twin Daggers\nWebsite: https://example.com/profile")}))`, ctx));
  assert.deepEqual(facts, [
    { label: "Weapon", value: "Twin Daggers" },
    { label: "Website", value: "https://example.com/profile" },
  ]);
});

test("the recommended simple form for citing a custom infobox fact — no zone syntax needed — renders a clean chapter citation", () => {
  const ctx = sandbox({ chapterUrlTemplate: "https://example.com/ch-{n}" });
  const facts = JSON.parse(vm.runInContext(`JSON.stringify(factsFromText(${JSON.stringify("Age: 12 Elysian Cycle | 1")}))`, ctx));
  assert.deepEqual(facts, [{ label: "Age", value: "12 Elysian Cycle | 1" }]);
  const html = vm.runInContext(`fact(${JSON.stringify(facts[0].label)}, ${JSON.stringify(facts[0].value)})`, ctx);
  assert.match(html, /<dt>Age<\/dt><dd><span class="cited-prose-line"><span>12 Elysian Cycle<\/span><a class="chapter-citation" href="https:\/\/example\.com\/ch-1"/);
});

test("with the toggle on, clicking anywhere in a cited sentence zone navigates to its chapter source — not just the tiny floating badge — while an embedded word-link or the badge itself still takes priority", () => {
  assert.match(source, /document\.addEventListener\("click",event=>\{if\(event\.target\.closest\("a"\)\)return;const zone=event\.target\.closest\("\.sentence-cite"\);if\(!zone\)return;if\(!zone\.classList\.contains\("perma-mark"\)&&!document\.body\.classList\.contains\("show-chapter-refs"\)\)return;const url=zone\.querySelector\("\.chapter-citation"\)\?\.getAttribute\("href"\);if\(url\)window\.open\(url,"_blank","noopener,noreferrer"\);\}\);/);
  assert.match(styleSource, /body\.show-chapter-refs \.prose-chapter-ref\.sentence-cite:hover:has\(\.chapter-citation:not\(\.uncited\)\)\{cursor:pointer\}/);
});

test("dragging a node pins it so the physics simulation stops pulling it back, and double-clicking a pinned node releases it", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /if\(dragMoved\)\{const p=physics\.pos\.get\(item\.id\);if\(p\)p\.pinned=true;\}else selectNode\(\);/);
  assert.match(body, /target\.addEventListener\("dblclick",event=>\{event\.stopPropagation\(\);const p=physics\.pos\.get\(item\.id\);if\(p\?\.pinned\)\{p\.pinned=false;/);
  assert.match(source, /if \(id === physics\.dragId \|\| physics\.pos\.get\(id\)\?\.pinned\) \{ physics\.calm\.set\(id,0\); return; \}/);
});

test("a node can be dragged from anywhere on it, including from its own name — a character's label covers the middle of its circle, so binding drag only to the shape left just the outer ring grabbable", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /const bindGestures=target=>\{/);
  assert.match(body, /target\.addEventListener\("pointerdown",event=>\{[^}]*physics\.dragId=item\.id;/);
  assert.match(body, /target\.addEventListener\("pointermove",event=>\{if\(physics\.dragId!==item\.id\)return;/);
  assert.match(body, /target\.setPointerCapture\(event\.pointerId\);/, "the element that started the drag must capture the pointer");
  assert.match(body, /group\.classList\.add\("dragging"\)/, "but the shape always carries the dragging state");
  assert.match(body, /bindGestures\(group\);bindGestures\(labelGroup\);/);
  assert.match(styleSource, /\.node-labels > \* \{ pointer-events: painted; \}/);
});

function locationView({ entities, parents, expanded = [], visible }) {
  const helperSource = [
    "var activeSetup={placeTiers:[{name:'Realm',top:true}]};",
    functionBody("isWidestPlace"),
    source.match(/^const LOCATION_TIER_RADIUS=.*$/m)[0],
    "var ENTITIES=new Map(__entities.map(item=>[item.id,item]));",
    "function entity(id){return ENTITIES.get(id)||null;}",
    "var expandedLocations=new Set(__expanded);",
    "var derived={locationParents:__parents};",
    functionBody("isLocationRoot"),
    functionBody("locationParentOf"),
    functionBody("holdsPlaces"),
    functionBody("buildLocationView"),
    functionBody("buildDrillView"),
    functionBody("renderedSubtree"),
    functionBody("locationGlyphRadius"),
  ].join("\n");
  const ctx = { __entities: entities, __parents: parents, __expanded: expanded };
  vm.createContext(ctx);
  vm.runInContext(helperSource, ctx);
  vm.runInContext(`var view=buildLocationView(derived,new Set(${JSON.stringify(visible)}));`, ctx);
  const read = expression => JSON.parse(vm.runInContext(`JSON.stringify(${expression})`, ctx));
  return {
    ctx,
    read,
    rendered: read("[...view.rendered].sort()"),
    opened: read("[...view.expanded].sort()"),
    anchorOf: read("Object.fromEntries(view.anchorOf)"),
    childrenOf: read("Object.fromEntries(view.children)"),
    parentOf: read("Object.fromEntries(view.parentOf)"),
  };
}

const NESTED_WORLD = {
  entities: [
    { id: "cosmos", kind: "location", locationType: "Universe", name: "Cosmos" },
    { id: "realm", kind: "location", locationType: "Realm", name: "Azure Realm" },
    { id: "world", kind: "location", locationType: "World", name: "Verdan" },
    { id: "city", kind: "location", locationType: "City", name: "Stonevale" },
    { id: "inn", kind: "location", locationType: "Site", name: "The Inn" },
    { id: "lex", kind: "character", name: "Lex" },
  ],
  parents: [
    { child: "realm", parent: "cosmos" },
    { child: "world", parent: "realm" },
    { child: "city", parent: "world" },
    { child: "inn", parent: "city" },
  ],
  visible: ["cosmos", "realm", "world", "city", "inn", "lex"],
};

test("a realm is the widest place the graph draws: it ignores any parent above it, and everything nested inside stays folded away until the realm is opened", () => {
  const view = locationView(NESTED_WORLD);
  assert.equal(view.parentOf.realm, null, "a realm never reports a parent, so nothing above it can be drawn");
  assert.deepEqual(view.rendered, ["cosmos", "realm"], "only top-level places are drawn while everything is closed");
  assert.deepEqual(view.childrenOf.cosmos, [], "the realm is not treated as a child of the universe above it");
  assert.deepEqual(view.childrenOf.realm, ["world"]);
});

test("every place folded inside a closed parent reports through that parent, so the parent carries all of its children's connections", () => {
  const view = locationView(NESTED_WORLD);
  assert.equal(view.anchorOf.world, "realm");
  assert.equal(view.anchorOf.city, "realm");
  assert.equal(view.anchorOf.inn, "realm", "a place four levels down still connects through the realm on screen");
  const body = functionBody("renderGraph");
  assert.match(body, /const resolveLocationId=id=>entity\(id\)\?\.kind==="location"\?\(locView\.anchorOf\.get\(id\)\|\|id\):id;/);
  assert.match(body, /const target=edgeLocationId\(to\);if\(!target\|\|from===target\)return;/);
});

test("opening a place moves the drill-down one level down: its children are drawn and now carry the connections that used to roll up to it", () => {
  const view = locationView({ ...NESTED_WORLD, expanded: ["realm"] });
  assert.deepEqual(view.rendered, ["cosmos", "realm", "world"]);
  assert.deepEqual(view.opened, ["realm"], "the opened parent is the one drawn as a dot");
  assert.equal(view.anchorOf.city, "world", "the child that came out now owns the connections below it");
  assert.equal(view.anchorOf.inn, "world");
  const deeper = locationView({ ...NESTED_WORLD, expanded: ["realm", "world"] });
  assert.deepEqual(deeper.rendered, ["city", "cosmos", "realm", "world"]);
  assert.deepEqual(deeper.opened, ["realm", "world"], "a child with children of its own opens the same way");
  assert.equal(deeper.anchorOf.inn, "city");
});

test("a place with no revealed children is never drawn as a dot, and closing a parent takes its whole opened subtree with it", () => {
  const view = locationView({ ...NESTED_WORLD, expanded: ["realm", "world", "city"] });
  assert.deepEqual(view.opened, ["city", "realm", "world"]);
  assert.deepEqual(view.read('renderedSubtree("realm",view).sort()'), ["city", "inn", "world"]);
  const leafOpen = locationView({ ...NESTED_WORLD, expanded: ["inn"], visible: ["realm", "inn"] });
  assert.deepEqual(leafOpen.opened, [], "opening a place that contains nothing revealed is a no-op");
});

test("a place skips ancestors the reader has not met yet, so a deep location still attaches to the closest place actually on screen", () => {
  const view = locationView({ ...NESTED_WORLD, visible: ["realm", "inn", "lex"] });
  assert.equal(view.parentOf.inn, "realm", "Stonevale and Verdan are unrevealed, so the Inn hangs straight off the realm");
  assert.deepEqual(view.rendered, ["realm"]);
  assert.equal(view.anchorOf.inn, "realm");
});

test("place glyphs stay in the same size band as characters — a realm never swallows the graph the way the old ellipse regions did", () => {
  const view = locationView({ ...NESTED_WORLD, expanded: ["realm", "world"] });
  const sizes = ["realm", "world", "city"].map(id => view.read(`locationGlyphRadius(${JSON.stringify(id)},view)`));
  assert.ok(sizes.every(size => size >= 17 && size <= 34), `place glyph radii stayed small: ${sizes.join(", ")}`);
  assert.ok(sizes[0] > sizes[2], "wider tiers still read as bigger, just not by orders of magnitude");
  assert.doesNotMatch(source, /class:"location-region"/, "the venn-style ellipse regions are gone");
  assert.doesNotMatch(source, /physics\.exclusions/, "and so is the force that shoved unrelated nodes out of those ellipses");
});

test("clicking a place cycles select -> open into a dot -> close, and the dot itself is the close control rather than a second selection", () => {
  const body = functionBody("activateLocation");
  assert.match(body, /if\(view\.expanded\.has\(id\)\)\{closeLocation\(id\);return;\}/);
  assert.match(body, /if\(selectedId===id&&\(view\.children\.get\(id\)\|\|\[\]\)\.length\)\{openLocation\(id\);return;\}/);
  assert.match(functionBody("openLocation"), /expandedLocations\.add\(id\);selectedId=null;/);
  const closeBody = functionBody("closeLocation");
  assert.match(closeBody, /collapsingLocationId=id;renderAll\(\);/, "the retract animation runs before the children are actually removed");
  assert.match(closeBody, /subtree\.forEach\(child=>\{expandedLocations\.delete\(child\);/, "closing a parent also closes everything opened inside it");
  assert.match(functionBody("renderGraph"), /if\(item\.kind==="location"\|\|\(locView\.children\.get\(item\.id\)\|\|\[\]\)\.length\)\{activateLocation\(item\.id\);return;\}/);
});

test("children scale out of the dot when a place opens and shrink back into it when it closes", () => {
  assert.match(styleSource, /\.node\.location-emerging \.location-shell\{animation:location-emerge/);
  assert.match(styleSource, /@keyframes location-emerge\{0%\{transform:scale\(\.05\);opacity:0\}/);
  assert.match(styleSource, /\.node\.location-retracting \.location-shell\{animation:location-retract/);
  assert.match(styleSource, /@keyframes location-retract\{0%\{transform:scale\(1\);opacity:1\}70%\{opacity:\.45\}100%\{transform:scale\(\.06\);opacity:0\}\}/);
});

test("an action that names a place hidden inside a closed parent pops it out as a round pod, which sinks back into that parent once the action moves on", () => {
  const body = functionBody("renderLocationPods");
  assert.match(functionBody("eventPodIds"), /return \[\.\.\.new Set\(named\)\]\.filter\(id=>view\.present\.has\(id\)&&!view\.rendered\.has\(id\)&&view\.anchorOf\.get\(id\)\);/);
  assert.match(functionBody("syncPodTransitions"), /if\(gone\.length\)\{retiringPodIds=gone;clearTimeout\(podRetireTimer\);podRetireTimer=setTimeout\(\(\)=>\{retiringPodIds=\[\];podRetireTimer=null;renderGraph\(\);\},POD_TRAVEL_MS\);\}/);
  assert.match(body, /retiringPodIds\.filter\(id=>!podIds\.includes\(id\)\)\.forEach\(id=>draw\(id,true\)\);/);
  assert.match(styleSource, /@keyframes pod-emerge\{0%\{transform:scale\(\.02\);opacity:0\}100%\{transform:scale\(1\);opacity:1\}\}/, "the swell is CSS; the travel is JS so an attached line rides with it");
  assert.match(styleSource, /@keyframes pod-retract\{0%\{transform:scale\(1\);opacity:1\}100%\{transform:scale\(\.05\);opacity:0\}\}/);
});

function pureSandbox(names) {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(names.map(name => functionBody(name)).join("\n"), ctx);
  return expression => JSON.parse(vm.runInContext(`JSON.stringify(${expression})`, ctx));
}

test("names are drawn in their own layer above every shape, so a node can never be painted over another node's label", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /viewportGroup\.append\(edgeLayer,departLayer,nodeLayer,activeEdgeLayer,satelliteLayer,conversationLayer,labelLayer,podLayer\);/, "labels sit above everything, including the conversation and system markers");
  assert.match(body, /labelLayer\.appendChild\(labelGroup\);labelEls\.set\(item\.id,\{group:labelGroup,text:label,offset:labelY,kind:item\.kind,tall:Boolean\(rankLabel\|\|questNotice\|\|personaNotice\),halfWidth:/);
  assert.match(body, /labelEls\.forEach\(\(entry,id\)=>\{const box=\(entry\.tall\?entry\.group:entry\.text\)\.getBBox\(\);if\(!box\.width\)return;entry\.halfWidth=box\.width\/2;/, "and the boxes the forces use are the measured ones, not a guess from character count");
  assert.doesNotMatch(body, /\(locationShell\|\|group\)\.appendChild\(label\)/, "labels must not go back inside the node group");
  assert.match(styleSource, /\.node-label-layer \{ pointer-events: none; \}/);
});

test("the layout runs on a budget, so a busy action cannot leave the graph drifting for seconds", () => {
  const body = functionBody("stepPhysics");
  assert.match(source, /const ALPHA_DECAY = 0\.9, ALPHA_FLOOR = 0\.02, ALPHA_CONTACT = 0\.3;/);
  assert.match(body, /if \(physics\.alpha < ALPHA_FLOOR && !physics\.dragId\) return;/, "below the floor it stops dead rather than drifting");
  assert.match(body, /physics\.alpha = physics\.dragId \? 1 : physics\.alpha \* ALPHA_DECAY;/, "every frame cools it");
  assert.match(body, /if\(d<ra\+rb\)\{overlapping\.add\(ids\[i\]\);overlapping\.add\(ids\[j\]\);\}/, "only shapes genuinely on top of each other reheat it — the comfort gap kept it awake for ever");
  assert.match(body, /if \(overlapping\.size\) physics\.alpha = Math\.max\(physics\.alpha, ALPHA_CONTACT\);/);
  assert.match(functionBody("renderGraph"), /departingGhosts=\[\]; questPulses=\[\]; physics\.alpha=1;/, "and a change heats it again");
  assert.match(body, /const scaleCount = Math\.round\(ids\.length\/8\)\*8;/, "the strength constants step in eights, so they do not shift the whole balance for one arrival");
  assert.match(body, /calm = touching \? 0 : Math\.max\(0, Math\.min\(1, \(physics\.calm\.get\(id\)\|\|0\) \+ \(speed < 1\.2 \? \.04 : -\.3\)\)\)/, "and a node that has been sitting still takes a fraction of the force");
});

test("shapes are pushed apart by their real radii, not just by inverse-square repulsion which let them settle on top of each other", () => {
  const body = functionBody("stepPhysics");
  assert.match(body, /const ra=physics\.radii\.get\(ids\[i\]\)\|\|24,rb=physics\.radii\.get\(ids\[j\]\)\|\|24,clearance=ra\+rb\+SEPARATION_GAP\+\(physics\.spread\.get\(ids\[i\]\)\|\|0\)\+\(physics\.spread\.get\(ids\[j\]\)\|\|0\);/);
  assert.match(body, /if\(d<clearance\)\{const push=Math\.min\(6,\(clearance-d\)\*\.24\);/);
  assert.match(functionBody("renderGraph"), /visible\.forEach\(item=>physics\.radii\.set\(item\.id,nodeRadiusFor\(item,derived\.states\.get\(item\.id\),locView,currentChapter,sysView\)\)\);/);
});

test("label text keeps a readable size across the zoom range instead of ballooning when zoomed out", () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext("var view={scale:1};\n" + functionBody("labelScale"), ctx);
  const measure = scale => { ctx.view.scale = scale; return vm.runInContext("labelScale()", ctx); };
  assert.equal(measure(1), 1);
  assert.ok(measure(0.35) <= 1.25, "zoomed far out, text must not balloon over the graph");
  assert.ok(measure(3) >= 0.8, "zoomed far in, text must not collapse");
  assert.ok(measure(0.8) > measure(1.4), "text still grows as the view shrinks, within those bounds");
});

test("a crowded graph hands out only a few names; a small one keeps every name", () => {
  const run = pureSandbox(["labelBudget"]);
  assert.ok(run("labelBudget(7)") >= 7, "a seven-node graph labels everything");
  assert.ok(run("labelBudget(20)") >= 20, "a twenty-node graph still labels everything");
  assert.ok(run("labelBudget(67)") < 20, "a sixty-seven node graph labels only the highest-ranked few");
  assert.equal(run("labelBudget(400)"), 9, "the budget bottoms out rather than reaching zero");
  const body = functionBody("updateLabelVisibility");
  assert.match(body, /focused=classes\.contains\("selected"\)\|\|classes\.contains\("event-active-node"\)\|\|classes\.contains\("hover-focus"\)/);
  assert.match(body, /linked=classes\.contains\("selected-neighbor"\)\|\|classes\.contains\("hover-neighbor"\)/);
  assert.match(body, /let visible=item\.focused\|\|\(item\.linked\|\|!zoomedOut\|\|item\.rank>=3\)&&\(item\.linked\|\|spent<budget\)/, "what the reader is looking at always keeps its name; its neighbours skip the budget");
  assert.match(body, /const budget=labelBudget\(entries\.length\),crowded=entries\.length>10/, "a small graph never hides a name — the separation forces have room to sort it out");
  assert.match(body, /if\(visible&&crowded&&!item\.focused\)visible=!placed\.some\(other=>Math\.abs\(other\.x-item\.x\)<other\.hw\+item\.hw&&Math\.abs\(other\.y-item\.y\)<other\.hh\+item\.hh\)/, "on a crowded one, a name that would land on one already placed is dropped");
});

test("a culled name is actually invisible — its rule outranks the action, selection and hover focus rules that force opacity onto every .node", () => {
  assert.match(styleSource, /#graph \.node-label-layer \.node-labels\.label-culled \{ opacity: 0 !important; \}/);
  assert.match(styleSource, /#graph \.graph-viewport\.has-hover-focus:not\(\.has-selection-focus\) \.node:not\(\.hover-focus\):not\(\.hover-neighbor\):not\(\.label-culled\)\{opacity:\.12!important/);
});

test("hovering a node lifts it and its links out of the web, and outranks the action spotlight but not a pinned selection", () => {
  const body = functionBody("setHoverNode");
  assert.match(body, /node\.classList\.toggle\("hover-focus",Boolean\(id\)&&node\.dataset\.id===id\)/);
  assert.match(body, /edge\.classList\.toggle\("hover-connection",Boolean\(id\)&&\(edge\.dataset\.a===id\|\|edge\.dataset\.b===id\)\)/);
  assert.match(body, /viewportGroup\?\.classList\.toggle\("has-hover-focus",Boolean\(id\)\);/);
  assert.match(styleSource, /#graph \.graph-viewport\.has-hover-focus:not\(\.has-selection-focus\)/, "a pinned selection still wins");
  assert.doesNotMatch(styleSource, /has-hover-focus:not\(\.has-selection-focus\):not\(\.has-action-focus\)/, "but the action spotlight must not suppress hover — it is on for almost every action");
  assert.match(functionBody("renderGraph"), /target\.addEventListener\("pointerenter",\(\)=>setHoverNode\(item\.id\)\);/);
});

test("once the simulation settles the view fits the real layout, and any zoom or pan by the reader stops it moving under them", () => {
  const body = functionBody("fitGraphToContent");
  assert.match(body, /scale=Math\.max\(\.3,Math\.min\(1\.3,Math\.min\(\(720-padding\*2\)\/width,\(520-padding\*2\)\/height\)\)\)/);
  assert.match(body, /target=\{scale,x:360-\(minX\+maxX\)\/2\*scale,y:260-\(minY\+maxY\)\/2\*scale\}/);
  assert.match(functionBody("scheduleAutoFit"), /if\(!viewPinnedByUser&&!physics\.dragId\)fitGraphToContent\(\)/);
  assert.match(source, /function zoomBy\(factor, atX = 360, atY = 260\) \{\n  viewPinnedByUser = true;/);
  assert.match(source, /if\(!panStart\)return;viewPinnedByUser=true;/);
});

test("a name never settles on top of another node's shape, which is what still read as cramped once label-versus-label separation was in", () => {
  const body = functionBody("stepPhysics");
  assert.match(body, /const clearLabelOfShape=\(labelPos,labelBox,shapePos,shapeRadius,labelForce,shapeForce\)=>\{/);
  assert.match(body, /overlapX=labelBox\.hw\+shapeRadius\+14-Math\.abs\(dx\),overlapY=labelBox\.hh\+shapeRadius\+12-Math\.abs\(dy\)/);
  assert.match(body, /clearLabelOfShape\(a,ab,b,rb,fa,fb\);clearLabelOfShape\(b,bb,a,ra,fb,fa\);/, "both directions, so neither node's name camps on the other");
  assert.match(body, /push=Math\.min\(3\.5,\.085\*overlapX\)/, "proportional, with no constant floor — a floor never reaches zero and the layout trembles instead of settling");
});

test("two names that meet in the gap between their nodes slide apart sideways, because separating them vertically would drag the shapes together and the clearance force would just undo it", () => {
  const body = functionBody("stepPhysics");
  assert.match(body, /const opposed=\(a\.y-b\.y\)\*labelDy<0;if\(opposed\|\|overlapX<overlapY\)\{const direction=labelDx>=0\?1:-1/);
});

test("spring rest lengths clear both nodes, so a link can never pull two shapes inside the distance the separation force insists on — the tug of war between them was the source of the shivering", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /const restLength=\(a,b,desired\)=>Math\.max\(desired,\(physics\.radii\.get\(a\)\|\|24\)\+\(physics\.radii\.get\(b\)\|\|24\)\+SEPARATION_GAP\+8\)/);
  assert.match(body, /addSpring=\(a,b,desired,strength\)=>\{[^}]*const length=restLength\(a,b,desired\)/);
  assert.match(functionBody("stepPhysics"), /if \(Math\.abs\(v\.x\) < REST_SPEED && Math\.abs\(v\.y\) < REST_SPEED\) \{ v\.x = 0; v\.y = 0; return; \}/, "and near-zero motion is snapped to rest so the graph stops moving entirely");
});

test("a place a character is standing in keeps the line while it is popped out, and the line rides back into the parent as the pod retracts rather than snapping across", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /const podIds=syncPodTransitions\(locView,beatEvents,derived\),podSet=new Set\(\[\.\.\.podIds,\.\.\.retiringPodIds\]\)/, "retracting pods stay valid endpoints so the line can follow them home");
  assert.ok(body.indexOf("syncPodTransitions(locView") < body.indexOf("const straightEdge="), "and the transition is decided before any link is drawn, or the line snaps home a render early");
  assert.match(body, /const edgeLocationId=id=>entity\(id\)\?\.kind==="character"\?\(crowdView\.anchorOf\.get\(id\)\|\|id\):entity\(id\)\?\.kind!=="location"\?id:\(podSet\.has\(id\)\?id:\(locView\.anchorOf\.get\(id\)\|\|id\)\)/);
  assert.match(body, /const aPos=pointFor\(a\),bPos=pointFor\(b\)/, "edges resolve pod positions as well as physics positions");
  assert.match(functionBody("renderLocationPods"), /eased=retiring\?1-progress\*\*3:1-\(1-progress\)\*\*3/, "the travel is driven in JS so an attached line moves with it");
  assert.match(functionBody("renderLocationPods"), /origin=origins\.get\(id\)\|\|base,\s*x=origin\.x\+\(target\.x-origin\.x\)\*eased/, "and a pod standing in for a node just folded away sets off from where that node stood");
  assert.match(functionBody("pointFor"), /return physics\.pos\.get\(id\)\|\|physics\.podPos\.get\(id\)\|\|physics\.hubPos\.get\(id\)\|\|null;/);
});

test("an action that merely names a place — a meeting, a note — still draws everyone it involves to that place while it is showing", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /if\(\["residency","organization_location","location_parent"\]\.includes\(event\.type\)\)return false;/, "the link types that already draw their own line are left alone, and every part of a moment names its own place");
  assert.match(body, /return where==="organization"\|\|event\.type!=="movement";/, "a move draws its own line to where the traveller lands, but a move into a group still wants the line to the group");
  assert.match(body, /locationCharacterIds\(event\)\.forEach\(who=>\{noteEdge\(who,place,event\.chapter,note\);straightEdge\(who,place,"edge location-edge event-place-edge newly-revealed-edge",who,place\);\}\)/);
});

test("the view eases into a new framing instead of jumping, and a reader's own zoom or pan drops the tween immediately", () => {
  assert.match(functionBody("glideViewTo"), /viewTween=\{from:\{x:view\.x,y:view\.y,scale:view\.scale\},to:target,start:performance\.now\(\),duration\}/);
  assert.match(functionBody("stepViewTween"), /eased=progress<\.5\?4\*progress\*\*3:1-\(-2\*progress\+2\)\*\*3\/2/);
  const fit = functionBody("fitGraphToContent");
  // Pulling out and easing back in answer to different thresholds. One shared threshold let the
  // view give room and take it straight back, over and over.
  assert.match(fit, /needsRoom=target\.scale<view\.scale\*\.97/, "the moment the content needs room, it gets it");
  assert.match(fit, /tooMuchRoom=target\.scale>view\.scale\*1\.5/, "but it only closes back in when there is a great deal of empty space");
  assert.match(fit, /if\(!outside&&now-lastContentFit<900\)return;/, "and a busy chapter cannot refit several times over — unless something is genuinely off-frame");
  assert.match(fit, /const outside=entries\.some\(/, "anything outside the canvas cannot wait for the cooldown or the thresholds");
  assert.match(fit, /glideViewTo\(outside\?\{\.\.\.target,scale:Math\.min\(view\.scale,target\.scale\)\}/, "rescuing it may pan or pull back, but never close in — that is what sets the view chasing itself");
  assert.match(fit, /:needsRoom\|\|tooMuchRoom\?target:\{\.\.\.target,scale:view\.scale\}/, "a drifted framing is recentred without touching the scale as well");
  assert.match(functionBody("seedPosition"), /left=\(0-view\.x\)\/view\.scale,right=\(720-view\.x\)\/view\.scale/, "a newcomer is seeded inside what the reader can actually see");
  assert.match(functionBody("fitGraphToCount"), /scheduleAutoFit\(\);\s*const signature=`\$\{activeVolume\}`;/, "the real fit runs after every render; only the crude pre-simulation guess is once per volume");
  assert.match(source, /viewPinnedByUser = true; viewTween = null;/);
  assert.match(source, /if\(!panStart\)return;viewPinnedByUser=true;viewTween=null;/);
  assert.match(functionBody("tickGraph"), /stepViewTween\(\);/);
});

test("hovering a link answers which chapter that connection last changed in, hit-tested in script so a thin line stays thin", () => {
  assert.match(functionBody("edgeUnderPoint"), /let best=null,bestDistance=15\/Math\.max\(\.2,view\.scale\)/, "the reachable band is in screen terms, so it does not shrink as you zoom out");
  assert.match(functionBody("showEdgeTip"), /Last changed · Chapter \$\{entry\.chapter\}/);
  assert.match(source, /if\(physics\.dragId\|\|panStart\|\|event\.target\.closest\("\.node,\.location-pod"\)\)\{hideEdgeTip\(\);return;\}/, "dragging, panning and hovering a node all suppress it");
  const body = functionBody("renderGraph");
  assert.match(body, /const noteEdge=\(a,b,chapter,note\)=>\{if\(a&&b&&a!==b&&chapter\)edgeIndex\.push\(\{a,b,chapter:Number\(chapter\),note\}\);\}/);
  assert.match(body, /locationEdge\(character,visit\.location,`location-edge\$\{forming\(visit\)\}`,beatDoes\("movement",event=>locationCharacterIds\(event\)\.includes\(character\)&&\(event\.location===visit\.location\|\|event\.location===visit\.organization\)\),visit\.chapter,visit\.pending\?/, "travel, and travel still under way — including a move written as going to the group rather than to the place");
  assert.match(body, /noteEdge\(m\.character,m\.organization,m\.from/, "membership");
  assert.match(body, /noteEdge\(child,parent,link\.from,`Sits inside\$\{formingNote\(link\)\}`\)/, "location nesting, and whether it is still being made");
  assert.match(source, /pair\.from = event\.chapter;/, "awareness had no chapter of its own to report until now");
});

test("event order is edited one chapter at a time, which is what keeps it usable at a couple of thousand chapters", () => {
  const body = functionBody("renderOrderEditor");
  assert.match(body, /const rows=orderedEvents\(\)\.filter\(event=>Number\(event\.chapter\)===orderChapter\)/, "never lists more than one chapter");
  assert.match(functionBody("chaptersWithEvents"), /\[\.\.\.new Set\(data\.events\.map\(event=>Number\(event\.chapter\)\)\)\]/, "and steps through only the chapters that have events");
  assert.match(body, /grip\.addEventListener\("pointerdown"/, "drag by handle");
  assert.match(body, /before=others\.find\(row=>\{const box=row\.getBoundingClientRect\(\);return moveEvent\.clientY<box\.top\+box\.height\/2;\}\)/, "dropping is decided by row midpoints");
  assert.match(body, /window\.addEventListener\("pointermove",move\);window\.addEventListener\("pointerup",finish\)/, "tracked on the window — reordering moves the handle through the DOM, which drops a pointer capture");
  assert.match(body, /list\.querySelectorAll\("\.order-up"\)\.forEach\(button=>button\.onclick=\(\)=>swap\(button\.dataset\.id,-1\)\)/, "with arrow buttons as the keyboard-reachable path");
  assert.match(functionBody("commitEventOrder"), /ids\.forEach\(\(id,index\)=>\{const record=data\.events\.find\(event=>event\.id===id\);if\(record\)record\.order=index\+1;\}\)/);
});

test("a node's radius is settled once, before the springs and the separation force need it — clearing the map after filling it left every shape asking for the fallback size, so big characters walked straight through each other", () => {
  const body = functionBody("renderGraph");
  const filled = body.indexOf("visible.forEach(item=>physics.radii.set(item.id,nodeRadiusFor(");
  assert.ok(filled > 0, "radii are filled from the same rule the renderer draws with");
  assert.ok(body.indexOf("const restLength=") > filled, "springs read them");
  assert.equal(body.split("physics.radii.clear()").length - 1, 1, "and nothing clears the map a second time");
  assert.match(functionBody("stepPhysics"), /const ra=physics\.radii\.get\(ids\[i\]\)\|\|24,rb=physics\.radii\.get\(ids\[j\]\)\|\|24,clearance=ra\+rb\+SEPARATION_GAP\+\(physics\.spread\.get\(ids\[i\]\)\|\|0\)\+\(physics\.spread\.get\(ids\[j\]\)\|\|0\);/);
});

test("a crowd sharing one place gets a ring wide enough to hold it, rather than everyone being pulled onto a circle with no room", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /hubMembers\.forEach\(\(members,hub\)=>\{[\s\S]*?circumference\+=2\*\(physics\.radii\.get\(id\)\|\|24\)\+SEPARATION_GAP;[\s\S]*?hubRing\.set\(hub,circumference\/\(2\*Math\.PI\)\)/);
  assert.match(body, /hubLinks\.forEach\(link=>addSpring\(link\.member,link\.hub,Math\.max\(link\.desired,hubRing\.get\(link\.hub\)\|\|0\),link\.strength\)\)/);
});

test("the chapter's actions are all listed and scrollable, and hovering the list holds the auto-advance so it can be read at the reader's pace", () => {
  const body = functionBody("renderEvents");
  assert.match(body, /const chapterRows=chapterEventEntries\(event\.chapter\)/);
  assert.match(body, /upcoming:entry\.index>currentActionIndex/, "actions not yet reached are shown but marked");
  assert.match(body, /if\(!eventScrollHold\)requestAnimationFrame\(\(\)=>list\.querySelector\("\.current-action"\)\?\.scrollIntoView\(\{block:"nearest"\}\)\)/, "and the list does not yank itself while the reader is in it");
  assert.match(functionBody("scheduleChapterSequence"), /if\(expandedChapter!==null\|\|eventScrollHold\|\|sliderStepsEvents\)return;/);
  assert.match(source, /autoplayHeldByHover=Boolean\(chapterAutoplayTimer\);cancelChapterSequence\(\)/, "only resumes if it was actually playing when the pointer arrived");
  assert.match(source, /eventsCard\.addEventListener\("pointerleave",release\)/);
  assert.match(styleSource, /\.events-list \{[^}]*overflow-y: auto/);
  assert.match(styleSource, /\.events-list > \.upcoming-action \{ opacity: \.5; \}/);
});

test("progression ladders are data the author types in, not a hardcoded tier list — a story can run cultivation, an authority grade from G to S, or both at once", () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext([
    "var data={progressionTracks:[{id:'cultivation',name:'Cultivation',levels:['Mortal','Qi Training']},{id:'authority',name:'Authority',levels:['G','F','S-','S','S+','Divine']}]};",
    "function deepClone(v){return JSON.parse(JSON.stringify(v));}",
    "var CULTIVATION_LEVELS=['Mortal'];",
    functionBody("progressionTracks"),
    functionBody("trackFor"),
    functionBody("trackLevels"),
    functionBody("trackName"),
    functionBody("trackIdOf"),
    functionBody("cultivationCanonical"),
    functionBody("radius"),
  ].join("\n"), ctx);
  const run = expression => JSON.parse(vm.runInContext(`JSON.stringify(${expression})`, ctx));
  assert.deepEqual(run("trackLevels('authority')"), ["G","F","S-","S","S+","Divine"]);
  assert.equal(run("cultivationCanonical({track:'authority',level:6})"), "Divine");
  assert.equal(run("cultivationCanonical({track:'cultivation',level:2})"), "Qi Training");
  assert.equal(run("trackIdOf({track:'nope'})"), "cultivation", "an unknown track falls back rather than breaking");
  const top = run("radius({track:'authority',level:6})"), topShort = run("radius({track:'cultivation',level:2})");
  assert.equal(top, topShort, "the top of any ladder draws the same size, however many rungs it has");
  assert.ok(run("radius({track:'authority',level:1})") < top);
  assert.match(source, /record\.track=String\(form\.get\("track"\)\|\|progressionTracks\(\)\[0\]\.id\)/, "and the chosen track is stored on the event");
});

test("renaming or reordering a ladder keeps existing events pointing at the same rung by name", () => {
  assert.match(source, /const oldLadder=before\.get\(trackIdOf\(record\)\)\|\|\[\],name=oldLadder\[\(Number\(record\.level\)\|\|1\)-1\],ladder=trackLevels\(trackIdOf\(record\)\)/);
  assert.match(source, /record\.level=moved>=0\?moved\+1:Math\.min\(Math\.max\(1,Number\(record\.level\)\|\|1\),ladder\.length\)/, "a rung that disappears clamps instead of dangling");
});

test("every action's message can be edited where the actions are listed, including the ones the identity form generates", () => {
  const body = functionBody("renderOrderEditor");
  assert.match(functionBody("orderRowHtml"), /\$\{messageBoxHtml\("order-message",event\)\}/);
  assert.match(body, /list\.querySelectorAll\("\.order-message"\)\.forEach\(bindMessageBox\)/);
  assert.match(functionBody("bindMessageBox"), /field\.onchange=\(\)=>\{const record=data\.events\.find\(event=>event\.id===field\.dataset\.id\);if\(!record\)return;record\.description=field\.value\.trim\(\);saveData\(\)/);
  assert.match(body, /list\.querySelectorAll\("\.order-edit"\)\.forEach\(button=>button\.onclick=\(\)=>loadEventEditor\(button\.dataset\.id\)\)/);
});

test("an action's message is a text area, so a note can run to several lines", () => {
  const html = functionBody("messageBoxHtml");
  assert.match(html, /<textarea class="\$\{className\}"/, "a text area, not a single-line input");
  assert.match(html, /aria-label="Message for this action">\\n\$\{escapeHtml\(text\)\}<\/textarea>/, "the leading newline the parser eats, so a message starting with a blank line survives");
  assert.match(functionBody("messageRows"), /Math\.min\(8,Math\.max\(1,String\(text\|\|""\)\.split\(\/\\r\?\\n\/\)\.length\)\)/, "it opens at the height of what is already written");
  const bind = functionBody("bindMessageBox");
  assert.match(bind, /field\.oninput=\(\)=>growMessageBox\(field\)/, "and grows as more is typed");
  assert.match(bind, /if\(event\.key==="Enter"&&\(event\.metaKey\|\|event\.ctrlKey\)\)\{event\.preventDefault\(\);field\.blur\(\);\}/, "plain Enter makes a new line; only Ctrl/Cmd+Enter finishes");
  assert.doesNotMatch(bind, /if\(event\.key==="Enter"\)\{event\.preventDefault/, "Enter no longer throws the writer out of the field");
});

test("two or more actions can be read as one moment, and that changes nothing about what they do", () => {
  const ctx = { data: { moments: [{ id: "m1", message: "One sentence for the three.", members: ["a","b","c"] }] } };
  vm.createContext(ctx);
  vm.runInContext([functionBody("storyMoments"), functionBody("momentOf"), functionBody("beatsFrom"), functionBody("beatMessage")].join("\n"), ctx);
  const beats = vm.runInContext(`beatsFrom([{id:"z",chapter:1,description:"Before."},{id:"a",chapter:2},{id:"b",chapter:2},{id:"c",chapter:2},{id:"y",chapter:2,description:"After."}])`, ctx);
  assert.equal(beats.length, 3, "the three members take one turn between them");
  assert.equal([...beats].map(beat => beat.index).join(","), "1,4,5", "an index still counts actions, so a moment ends on its last one");
  assert.equal([...beats[1].events].map(event => event.id).join(","), "a,b,c");
  assert.equal(vm.runInContext(`beatMessage(beatsFrom([{id:"a",chapter:2},{id:"b",chapter:2}])[0])`, ctx), "One sentence for the three.");
  // A moment whose parts drifted apart in the running order is not silently reassembled.
  const split = vm.runInContext(`beatsFrom([{id:"a",chapter:2},{id:"z",chapter:2},{id:"b",chapter:2}])`, ctx);
  assert.equal(split.length, 3, "only neighbours fold together");
});

test("a moment is only a way of reading actions, so it lets go of one that is deleted", () => {
  const ctx = { data: {} };
  vm.createContext(ctx);
  vm.runInContext(functionBody("pruneMoments"), ctx);
  const store = { events: [{ id: "a" }, { id: "b" }], moments: [
    { id: "m1", members: ["a","b","gone"] },
    { id: "m2", members: ["a","gone"] }
  ] };
  vm.runInContext("pruneMoments(store)", Object.assign(ctx, { store }));
  assert.deepEqual(store.moments.map(moment => moment.id), ["m1"], "nothing left to combine is no longer a moment");
  assert.deepEqual(store.moments[0].members, ["a","b"]);
  assert.match(functionBody("saveData"), /normalizeIdentityIntroductionOrder\(data\);pruneMoments\(data\);/, "so every way of deleting an event is covered");
});

test("the slider treats a combined moment as one stop, and an index inside one is carried to its end", () => {
  assert.match(functionBody("snapToBeat"), /return \(beats\.find\(beat=>beat\.index>=index\)\|\|beats\.at\(-1\)\)\?\.index\|\|0;/);
  assert.match(functionBody("configureTimeline"), /currentActionIndex=snapToBeat\(Math\.max\(0,Math\.min\(actions\.length,currentActionIndex\)\)\)/);
  assert.match(functionBody("volumeChapterGroups"), /volumeBeats\(\)\.forEach\(beat=>\{/, "a chapter's stops are its beats, so the count in the panel agrees with the slider");
  assert.match(functionBody("scheduleChapterSequence"), /next=at<0\?null:beats\[at\+1\]/, "playing a chapter through steps moment by moment");
});

test("everything in one moment lands together on the graph", () => {
  const graph = functionBody("renderGraph");
  assert.match(graph, /previousApplied=volumeActions\(\)\.slice\(0,Math\.max\(0,currentActionIndex-Math\.max\(1,beatEvents\.length\)\)\)/, "what came before is everything before the whole moment");
  assert.match(graph, /beatDoes=\(type,test\)=>beatEvents\.some\(event=>event\.type===type&&test\(event\)\)/, "and every part of it lights up, not only the last");
  assert.match(graph, /cultivationReveal=beatDoes\("cultivation",event=>event\.source===item\.id\)/, "a cultivation revealed inside a moment still plays its reveal");
  assert.match(graph, /priorCultivationDerived=beatCultivations\.length\?derive\(currentChapter,appliedNow\.filter\(event=>!beatCultivations\.some\(item=>item\.id===event\.id\)\)\)/, "measured against what it was before the whole moment");
  assert.match(graph, /const activeIds=new Set\(\[\.\.\.beatEvents,\.\.\.holdingEvents\]\.flatMap\(/, "every part of it is lit, not only the last — and anything still going on stays lit with it");
  assert.match(graph, /\[entity\(event\.source\)\?\.issuer,\.\.\.\(derived\.quests\.find\(run=>run\.quest===event\.source\)\?\.holders\|\|\[\]\)\]/, "a quest is not a node, so what lights up is who carries it and who set it");
  assert.match(graph, /if\(!activeIds\.size&&!spokenIds\.size\)viewportGroup\.setAttribute\("class"/, "and nothing at all is never a reason to dim the whole graph");
  assert.match(functionBody("eventPodIds"), /\[\]\.concat\(beatEvents\|\|\[\]\)/, "and every place it puts on the graph comes out at once");
});

test("a combined moment is read as one card, with what it is made of kept underneath", () => {
  const row = functionBody("momentPanelRow");
  assert.match(row, /<b class="event-type event-moment">together<\/b>/);
  assert.match(row, /<p class="moment-message">\$\{richText\(beatMessage\(beat\)\)\}<\/p>/, "the sentence written for the moment stands in for the parts'");
  assert.match(row, /\$\{beat\.moment\.showParts===false\?"":`<details class="moment-parts" data-moment-parts=/, "and the writer can keep the parts out of sight entirely");
  assert.match(row, /\$\{momentPartsAreOpen\(beat\.moment\)\?" open":""\}/, "whether they arrive open is written on the moment itself");
  assert.match(functionBody("momentPartsAreOpen"), /const open=moment\?\.partsOpen===true;return momentPartsFlipped\.has\(moment\?\.id\)\?!open:open;/, "and one the reader turns the other way stays that way through a re-render");
  assert.match(functionBody("momentHeadHtml"), /<select class="order-moment-parts-mode"/, "the choice is the writer's, made where the moment is made");
  assert.match(functionBody("momentHeadHtml"), /<option value="open"\$\{moment\.partsOpen===true\?" selected":""\}>Shown open<\/option>/);
  assert.doesNotMatch(source, /toggle-moment-parts/, "and is not a control the reader is handed");
  assert.match(functionBody("beatPanelRow"), /beat\.moment&&beat\.events\.length>1\?momentPanelRow\(beat,options\):eventPanelRow\(beat\.event,beat\.index,options\)/);
  assert.match(styleSource, /\.event-type\.event-moment\{/);
});

test("combining is done in the running order, writes no event of its own, and can be undone", () => {
  const combine = functionBody("combinePickedActions");
  assert.match(combine, /if\(new Set\(events\.map\(event=>event\.chapter\)\)\.size>1\)\{toast\("A moment holds actions from one chapter"\);return;\}/);
  assert.doesNotMatch(combine, /data\.events\.push/, "nothing is added to the story — only how it is read changes");
  assert.match(combine, /data\.moments\.push\(\{id:`moment-\$\{Date\.now\(\)\.toString\(36\)\}`,message:\$\("#order-combine-message"\)\.value\.trim\(\),members:ids\}\)/);
  assert.match(combine, /chapterIds\.forEach\(id=>\{if\(!ids\.includes\(id\)\)\{merged\.push\(id\);return;\}if\(placed\)return;placed=true;merged\.push\(\.\.\.ids\);\}\)/, "the picked actions are sat together where the first of them stood");
  assert.match(source, /list\.querySelectorAll\("\.order-moment-split"\)\.forEach\(button=>button\.onclick=\(\)=>\{\s*data\.moments=storyMoments\(\)\.filter\(moment=>moment\.id!==button\.dataset\.moment\)/, "and separating them again leaves every action where it is");
  assert.match(functionBody("momentHeadHtml"), /class="order-moment-message"/, "the sentence is written where the actions are ordered");
});

test("the demo ships a moment, and a stored copy is brought up to it", () => {
  assert.match(source, /schemaVersion: 24,/);
  assert.match(source, /\{ id: "m-inn-place", message: "The Midnight Inn Lobby stands in the Midnight Inn Estate, in the city of Stonevale, on the world Verdan\.", members: \["hier-1","hier-2","hier-3"\] \}/);
  assert.match(source, /if\(!Array\.isArray\(migrated\.moments\)\)migrated\.moments=\[\];/);
  assert.match(source, /if\(sample\.members\.every\(id=>\(migrated\.events\|\|\[\]\)\.some\(event=>event\.id===id\)\)\)migrated\.moments\.push\(deepClone\(sample\)\)/, "a reader who deleted one of those actions is left alone");
});

function constLine(name) {
  const found = source.match(new RegExp(`^const ${name}=.*$`, "m"));
  assert.ok(found, `${name} must exist`);
  return found[0];
}

function searchSandbox(dataValue) {
  const ctx = { data: dataValue, URL };
  vm.createContext(ctx);
  vm.runInContext([
    "var dataVersion=0;",
    functionBody("escapeHtml"),
    functionBody("safeExternalUrl"),
    functionBody("validChapter"),
    constLine("SEARCH_FIELDS"),
    constLine("ROLL_FIELDS"),
    functionBody("searchWords"),
    functionBody("parseSearchQuery"),
    functionBody("withinOneEdit"),
    functionBody("searchStore"),
    functionBody("searchNameRows"),
    functionBody("readEntityValue"),
    functionBody("matchesTypeValue"),
    functionBody("matchesChapterValue"),
  ].join("\n"), ctx);
  return ctx;
}

test("a search reads field:value the way the story is talked about, and a name with spaces needs no quoting", () => {
  const ctx = searchSandbox({ entities: [], events: [] });
  const parsed = vm.runInContext(`JSON.stringify(parseSearchQuery("from:Midnight Inn System event:quest end rewards"))`, ctx);
  assert.deepEqual(JSON.parse(parsed), { filters: [
    { field: "from", value: "Midnight Inn System" },
    { field: "type", value: "quest end rewards" }
  ], words: [], rolls: [] }, "a value runs until the next field, so it may hold spaces");
  const loose = JSON.parse(vm.runInContext(`JSON.stringify(parseSearchQuery("winter from:lex"))`, ctx));
  assert.deepEqual(loose.words, ["winter"], "anything written before the first field is words to look for");
  const unknown = JSON.parse(vm.runInContext(`JSON.stringify(parseSearchQuery("colour:red"))`, ctx));
  assert.deepEqual(unknown, { filters: [], words: ["colour", "red"], rolls: [] }, "a field nobody has heard of is read as ordinary words");
  assert.deepEqual(JSON.parse(vm.runInContext(`JSON.stringify(parseSearchQuery("   "))`, ctx)), { filters: [], words: [], rolls: [] });
});

test("asking for somebody's chapters is a different question from asking what happened", () => {
  const ctx = searchSandbox({ entities: [], events: [] });
  const parse = query => JSON.parse(vm.runInContext(`JSON.stringify(parseSearchQuery(${JSON.stringify(query)}))`, ctx));
  assert.deepEqual(parse("mention:Velma"), { filters: [], words: [], rolls: [{ kinds: ["mentioned"], value: "Velma" }] }, "mention: asks the roll, not the actions");
  assert.deepEqual(parse("mentioned:Velma").rolls, [{ kinds: ["mentioned"], value: "Velma" }], "however it is spelt");
  assert.deepEqual(parse("appears:Velma").rolls, [{ kinds: ["appeared"], value: "Velma" }]);
  assert.deepEqual(parse("appearance:Velma").rolls, [{ kinds: ["appeared"], value: "Velma" }], "a ten-letter field is still read");
  assert.deepEqual(parse("chapters:Velma").rolls, [{ kinds: ["appeared", "mentioned"], value: "Velma" }], "ticking both gets both");
  assert.deepEqual(parse("appears:Velma mention:Velma").rolls.length, 2, "both asked separately is the same as ticking both");
  assert.deepEqual(parse("speaks:Jotun"), { filters: [{ field: "spokenof", value: "Jotun" }], words: [], rolls: [] }, "what an action speaks of moved off mentions:");
  const mixed = parse("from:lex chapters:Velma");
  assert.deepEqual(mixed.filters, [{ field: "from", value: "lex" }], "a roll never narrows the actions");
  assert.equal(mixed.rolls.length, 1);
});

test("one letter out still finds the word that was meant", () => {
  const ctx = searchSandbox({ entities: [], events: [] });
  const near = query => vm.runInContext(`withinOneEdit(${JSON.stringify(query)},"cultivation")`, ctx);
  assert.equal(near("cultivation"), true);
  assert.equal(near("cultivatoin"), true, "two letters the wrong way round is one slip of the fingers");
  assert.equal(near("cultivaton"), true, "a letter missed");
  assert.equal(near("cultivationn"), true, "a letter doubled");
  assert.equal(near("movement"), false);
  assert.equal(vm.runInContext(`withinOneEdit("at","in")`, ctx), false, "short words are never guessed at");
  assert.equal(vm.runInContext(`matchesTypeValue("cultivatoin changes","cultivation")`, ctx), true);
  assert.equal(vm.runInContext(`matchesTypeValue("quest","quest_end")`, ctx), true, "a family of types is found by its family name");
});

test("a filter's value is read for the longest name inside it, and the rest stays as words to look for", () => {
  const ctx = searchSandbox({
    entities: [
      { id: "inn-system", kind: "system", name: "Midnight Inn System" },
      { id: "inn", kind: "organization", name: "Midnight Inn" },
      { id: "lex", kind: "character", name: "Lex" }
    ],
    events: [{ type: "alias", source: "lex", value: "Innkeeper" }]
  });
  const read = value => JSON.parse(vm.runInContext(`JSON.stringify(readEntityValue(${JSON.stringify(value)}))`, ctx));
  assert.deepEqual(read("Midnight Inn System : Quest/Rewards"), { id: "inn-system", words: ["quest","rewards"] }, "the longer name wins, and what is left over is still searched for");
  assert.deepEqual(read("innkeeper"), { id: "lex", words: [] }, "a name the story gave later counts as their name");
  assert.deepEqual(read("nobody at all"), { id: null, words: ["nobody","at","all"] });
});

test("a chapter filter takes one chapter, a range, or an open end", () => {
  const ctx = searchSandbox({ entities: [], events: [] });
  const at = (value, chapter) => vm.runInContext(`matchesChapterValue(${JSON.stringify(value)},${chapter})`, ctx);
  assert.equal(at("12", 12), true);
  assert.equal(at("12", 13), false);
  assert.equal(at("12-40", 22), true);
  assert.equal(at("12-40", 41), false);
  assert.equal(at(">60", 61), true);
  assert.equal(at("<5", 4), true);
  assert.equal(at("soon", 4), false);
});

test("what an action carries is searchable by the name of the thing it carries", () => {
  const haystack = functionBody("actionHaystack");
  assert.match(haystack, /event\.rewards\?\.length\?`rewards reward \$\{event\.rewards\.join\(" "\)\}`:""/);
  assert.match(haystack, /String\(event\.type\)==="quest_end"&&event\.value\?`rewards reward \$\{event\.value\}`:""/, "so quest:rewards finds the quests that ended with one");
  assert.match(haystack, /questSearchText\(event\.source\)/);
  assert.match(functionBody("questSearchText"), /quest\.rewards\?\.length\?`rewards \$\{quest\.rewards\.join\(" "\)\}`:"",quest\.rating\?`rating \$\{quest\.rating\}`:""/, "a term is findable by the name of the term as well as by what it says");
  const filter = functionBody("actionMatchesFilter");
  assert.match(filter, /filter\.field==="from"\?event\.source===read\.id\|\|\(String\(event\.type\)\.startsWith\("quest_"\)&&entity\(event\.source\)\?\.issuer===read\.id\)/, "a quest belongs to the system that issued it");
  assert.match(filter, /flag==="moment"\|\|flag==="combined"\|\|flag==="together"\?Boolean\(momentOf\(event\.id\)\)/);
});

test("words nothing carries are reported rather than obeyed, so a query with a filter never dead-ends", () => {
  const body = functionBody("searchActions");
  assert.match(body, /const loose=Boolean\(query\.words\.length&&query\.filters\.length&&!narrowed\.length&&found\.length\)/);
  assert.match(body, /entries:\(loose\?found:narrowed\)/);
  assert.match(functionBody("renderSearchResults"), /\$\{loose\?" · nothing also mentions every word":""\}/, "and the reader is told which half of the query answered");
});

test("a search result takes the reader to the whole moment, and to someone they have not reached yet", () => {
  assert.match(functionBody("jumpToAction"), /currentActionIndex=snapToBeat\(index\)/, "landing inside a combined moment plays all of it");
  const results = functionBody("renderSearchResults");
  assert.match(results, /const ahead=currentActionIndex>0&&entry\.index>currentActionIndex/, "nothing is 'ahead' before the reader has started");
  assert.match(results, /shown=revealedVolumeActions\(\)\.some\(event=>eventInvolves\(event,selectedId\)\),\s*index=volumeActions\(\)\.findIndex\(event=>eventInvolves\(event,selectedId\)\)/);
  assert.match(results, /if\(!shown&&index>=0\)currentActionIndex=snapToBeat\(index\+1\)/, "someone already on the graph is picked out, not jumped to");
  assert.match(source, /id="search"[^>]*role="combobox"/);
  assert.match(source, /<div class="search-results" id="search-results" role="listbox" hidden>/);
});

test("a word the story gives its own meaning to carries its link wherever it is written", () => {
  const ctx = sandbox({ lexicon: [
    { term: "Host Attire", url: "https://wiki.example.com/host-attire", note: "From the starter pack" },
    { term: "Inn", url: "https://wiki.example.com/inn" }
  ] });
  const html = vm.runInContext(`richInline("Lex wore the host attire into the Inn, then the inner room. Host Attire again.")`, ctx);
  assert.match(html, /<a class="lexicon-link" href="https:\/\/wiki\.example\.com\/host-attire"[^>]*title="From the starter pack">host attire/, "the writer's own casing is kept, and the note is the hover");
  assert.equal(html.match(/lexicon-link/g).length, 2, "only the first mention of each word is linked — a paragraph of the same link reads worse");
  assert.doesNotMatch(html, /<a[^>]*>inner/, "a word is only a word on its own — \"Inn\" never lights up inside \"inner\"");
  assert.match(vm.runInContext(`richInline("<b>Inn</b>")`, ctx), /&lt;b&gt;<a class="lexicon-link"/, "the prose is escaped before any of this, so nothing can be smuggled through it");
  assert.match(vm.runInContext(`richInline("[[Host Attire|https://elsewhere.example.com/x]]")`, ctx), /href="https:\/\/elsewhere\.example\.com\/x"/);
  assert.equal(vm.runInContext(`(richInline("[[Host Attire|https://elsewhere.example.com/x]]").match(/<a /g)||[]).length`, ctx), 1, "a link written by hand is left exactly as written");
});

test("linked words are written once, in their own editor card, and are searchable", () => {
  assert.match(source, /<form id="lexicon-form" class="admin-card">/);
  assert.match(source, /<textarea id="lexicon-text"/);
  assert.match(functionBody("badLexiconLine"), /const read=readLexiconLine\(line\);return !\(read\.term&&read\.url\)/, "a line with no link is refused, not silently dropped");
  assert.match(functionBody("searchTerms"), /lexiconTerms\(\)\.filter\(entry=>\{const lower=`\$\{entry\.term\} \$\{entry\.note\}`\.toLowerCase\(\)/);
  assert.match(functionBody("renderSearchResults"), /<li class="search-group">Linked words<\/li>/);
  assert.match(source, /if\(!Array\.isArray\(migrated\.lexicon\)\)migrated\.lexicon=\[\];/);
});

test("a conversation is not only people talking — a system speaks to its host, and some places speak", () => {
  assert.match(source, /const CAN_SPEAK = new Set\(\["character","system","organization","location"\]\);/);
  assert.match(source, /\{ id: "talk-3", chapter: 5, order: 4, type: "conversation", source: "inn-system", characters: \["inn-system","lex"\]/, "the demo shows a system talking to its host");
  assert.match(source, /\{ id: "talk-4", chapter: 59, order: 4, type: "conversation", source: "garden-heart", characters: \["garden-heart","lex","inn-system"\]/, "and a place speaking for itself");
  assert.match(functionBody("renderGraph"), /const seen=new Set\(\),talkers=convo\.talkers\.map\(edgeLocationId\)/, "a place folded into its parent speaks through it rather than dropping out");
  assert.match(source, /sampleData\.events\.filter\(event=>\["talk-3","talk-4"\]\.includes\(event\.id\)&&!eventIds\.has\(event\.id\)\)/, "a stored copy of the demo picks them up");
  assert.match(source, /type==="conversation"\?"Who speaks first"/, "and the editor stops asking only for a character");
  assert.match(source, /charactersLabel\.textContent=type==="conversation"\?"Everyone taking part":type==="note"\?"Everyone else in it \(optional\)"/);
});

test("a linked word is written however it comes to hand, and the mark-up helpers keep out of fields that are not prose", () => {
  const ctx = { data: {}, URL };
  vm.createContext(ctx);
  vm.runInContext([functionBody("safeExternalUrl"), functionBody("validChapter"), functionBody("readLexiconLine")].join("\n"), ctx);
  const read = line => JSON.parse(vm.runInContext(`JSON.stringify(readLexiconLine(${JSON.stringify(line)}))`, ctx));
  assert.deepEqual(read("Starter Pack|https://wiki.example.com/starter"), { term: "Starter Pack", url: "https://wiki.example.com/starter", chapter: null, note: "" }, "bars with no spaces around them — the way anyone would type it");
  assert.deepEqual(read("Starter Pack | https://wiki.example.com/starter | what it is"), { term: "Starter Pack", url: "https://wiki.example.com/starter", chapter: null, note: "what it is" });
  assert.deepEqual(read("Starter Pack   https://wiki.example.com/starter"), { term: "Starter Pack", url: "https://wiki.example.com/starter", chapter: null, note: "" }, "no bar at all: the link is found and the word is what stands in front of it");
  assert.deepEqual(read("Host Attire - https://wiki.example.com/a  the clothes"), { term: "Host Attire", url: "https://wiki.example.com/a", chapter: null, note: "the clothes" });
  assert.deepEqual(read("just some words"), { term: "just some words", url: "", chapter: null, note: "" }, "with no link there is nothing to carry, and that is what the error says");
  // The chapter a word is first mentioned in is read wherever it is written down.
  assert.deepEqual(read("Starter Pack|https://wiki.example.com/starter|3"), { term: "Starter Pack", url: "https://wiki.example.com/starter", chapter: 3, note: "" });
  assert.deepEqual(read("Starter Pack | 3 | https://wiki.example.com/starter | what it is"), { term: "Starter Pack", url: "https://wiki.example.com/starter", chapter: 3, note: "what it is" }, "the order after the word does not matter");
  assert.deepEqual(read("Starter Pack https://wiki.example.com/starter 3 what it is"), { term: "Starter Pack", url: "https://wiki.example.com/starter", chapter: 3, note: "what it is" });
  assert.match(functionBody("installWikiLinkHelpers"), /querySelectorAll\("#admin-view textarea:not\(\[data-plain-text\]\)"\)/, "inserting [[…]] into a list of words would break the list");
  assert.match(source, /<textarea id="lexicon-text" data-plain-text/);
  assert.match(source, /<textarea id="chapter-sources-text" name="sources" data-plain-text/);
  assert.match(source, /<button class="button primary" type="submit" id="lexicon-add">Add this word<\/button>/, "one word at a time, with the bulk text tucked away");
  assert.match(source, /<details class="lexicon-bulk"><summary>Paste or edit them all as text<\/summary>/);
  assert.match(functionBody("renderLexiconEditor"), /class="button ghost lexicon-remove" data-term=/, "each word can be edited or taken away without retyping the rest");
});

test("a linked word can say which chapter it is first mentioned in, and cites it the way everything else does", () => {
  const ctx = sandbox({ lexicon: [{ term: "Starter Pack", url: "https://wiki.example.com/sp", chapter: 3, note: "What Lex was given" }], chapterUrlTemplate: "https://example.com/ch-{n}" });
  const html = vm.runInContext(`richInline("The starter pack arrives with the deed.")`, ctx);
  assert.match(html, /<span class="prose-chapter-ref"><a class="lexicon-link"/, "quiet until the reader turns chapter references on, like every other citation");
  assert.match(html, /title="What Lex was given · First mentioned in chapter 3"/);
  assert.match(html, /href="https:\/\/example\.com\/ch-3"/, "and the citation resolves through the same chapter links as the rest of the site");
  const plain = sandbox({ lexicon: [{ term: "Hearth", url: "https://wiki.example.com/h" }] });
  assert.doesNotMatch(vm.runInContext(`richInline("Keep the hearth lit.")`, plain), /prose-chapter-ref/, "a word with no first mention carries no citation");
  assert.match(functionBody("lexiconToText"), /\[entry\.term,entry\.url,entry\.chapter\|\|"",entry\.note\]/);
  assert.match(source, /<input id="lexicon-chapter" type="text" inputmode="numeric"/, "a number input with a min silently refuses to submit, hiding the message");
  assert.match(source, /First mentioned · chapter \$\{validChapter\(entry\.chapter\)\}/, "and the editor's list says so at a glance");
  assert.match(functionBody("renderSearchResults"), /first mentioned in chapter \$\{entry\.chapter\}/);
});

test("a connection can take chapters to finish, and says so until it does", () => {
  const derived = functionBody("derive");
  assert.match(derived, /const since=event\.action==="forming"\?event\.chapter:previous\?\.since;/);
  assert.match(derived, /\.\.\.\(event\.action==="forming"\?\{pending:true\}:\{\}\)/, "and the next event of the same kind settles it");
  assert.match(derived, /locationParents\.set\(event\.source,forming\(locationParents\.get\(event\.source\)/);
  assert.match(derived, /systemHosts\.set\(key,forming\(systemHosts\.get\(key\)/);
  assert.match(functionBody("locationParentOf"), /return link&&!link\.pending\?link\.parent:null;/, "a place still connecting is not inside its parent yet, so it keeps its own place on the graph");
  assert.match(functionBody("buildSystemView"), /derived\.systemParents\.filter\(link=>!link\.pending\)/);
  const graph = functionBody("renderGraph");
  assert.match(graph, /const forming=link=>link\?\.pending\?" forming-edge":""/);
  assert.match(graph, /formingNote=link=>link\?\.pending\?` · still connecting since chapter \$\{link\.since\|\|link\.from\}`:""/, "and hovering the line says since when");
  assert.match(styleSource, /\.edge\.forming-edge\{stroke-dasharray/);
  assert.match(styleSource, /@keyframes forming-flow/);
  assert.match(source, /<option value="forming">Bond is forming — not sealed yet<\/option>/);
  assert.match(source, /<option value="forming">On the way — has not arrived yet<\/option>/, "a journey can be under way for chapters too");
});

test("a reward is a thing the story hands over, and a quest can pay several — only the mission is rated", () => {
  assert.match(source, /<textarea name="rewards" rows="2"/, "several rewards, one per line — and prose enough to carry a wiki link");
  assert.match(functionBody("questCardHtml"), /\$\{!open&&\(rewardList\.length\|\|run\.performance\)\?/, "what it paid is read without opening the card");
  assert.match(functionBody("questCardHtml"), /<b class="quest-reward">\$\{richInline\(reward\)\}<\/b>/, "and a reward that carries a link keeps it");
  const paid = functionBody("actionPaidHtml");
  assert.match(paid, /const rewards=event\.rewards\|\|\[\],performance=event\.performance\|\|""/);
  assert.match(paid, /event\.type==="quest_contribution"\?"Their share":"Rewards"/);
  assert.match(paid, /<b class="quest-reward">\$\{richInline\(reward\)\}<\/b>/, "a link written into a reward stays a link on the action itself");
  assert.match(functionBody("eventPanelRow"), /\$\{actionPaidHtml\(event\)\}/, "what an action paid is read where the action is, not only in the quest tab");
  assert.match(functionBody("momentPanelRow"), /\$\{actionPaidHtml\(part\)\}/, "including inside a combined moment");
  assert.match(functionBody("buildEventRecord"), /const rewards=listFromText\(form\.get\("rewards"\),true\),performance=String\(form\.get\("performance"\)\|\|""\)\.trim\(\)/);
  assert.doesNotMatch(source, /name="rewardRank"/, "a reward has no rank of its own");
  assert.match(source, /<span>Quest rating \(optional\)<\/span><input name="rating"/, "the mission is what carries a rating");
  assert.match(functionBody("questCardHtml"), /rewardList\.length>1\?\{label:"Rewards",value:`<ul class="quest-reward-list">/, "several rewards are read as several things, not one run-on line");
  assert.match(source, /if\(item\.rewardRank&&!item\.rating\)item\.rating=item\.rewardRank;delete item\.rewardRank;/, "a stored quest keeps what it said, under the name that now fits");
  assert.match(source, /\.\.\.\(event\.rewardRank\?\[`Rank \$\{event\.rewardRank\}`\]:\[\]\)/, "and a stored reward rank becomes one more reward rather than being thrown away");
});

test("writing the same action twice is caught, because the message is generated and a repeat reads as if it were right", () => {
  const ctx = { data: { events: [
    { id: "a", chapter: 4, type: "residency", source: "gerald", location: "inn", action: "begin", description: "Gerald begins using the Inn as Home/Work." }
  ] } };
  vm.createContext(ctx);
  vm.runInContext([functionBody("sameAction"), functionBody("duplicateAction")].join("\n"), ctx);
  const twin = id => vm.runInContext(`duplicateAction({id:"b",chapter:4,type:"residency",source:${JSON.stringify(id)},location:"inn",action:"begin"})`, ctx);
  assert.equal(twin("gerald")?.id, "a", "the same action for the same person in the same chapter");
  assert.equal(twin("velma"), null, "the same action for somebody else is exactly what was meant");
  assert.equal(vm.runInContext(`duplicateAction({id:"a",chapter:4,type:"residency",source:"gerald",location:"inn",action:"begin"})`, ctx), null, "editing an action is not a duplicate of itself");
  assert.match(source, /if\(!duplicateWarning\(record\)\)return;/, "saving one goes through it");
  assert.match(source, /if\(!duplicateWarning\(record,eventDrafts\)\)return;/, "and so does adding one to a chapter batch, where it is likeliest");
  assert.match(functionBody("duplicateWarning"), /If this was meant for somebody else, cancel and change the name/);
  assert.match(functionBody("renderOrderEditor"), /twin=rows\.findIndex\(other=>sameAction\(other,event\)\)/, "and one already written stays visible in the running order");
  assert.match(functionBody("orderRowHtml"), /same action as \$\{twin\}/);
});

test("the running order says what each action really does, not only what its message says", () => {
  const ctx = { data: { entities: [
    { id: "velma", kind: "character", name: "Velma" },
    { id: "inn", kind: "organization", name: "Midnight Inn" },
    { id: "inn-estate", kind: "location", name: "Midnight Inn Estate" }
  ] }, IDENTITY_KINDS: new Set(["character","system"]), CAN_SPEAK: new Set(["character","system","organization","location"]) };
  vm.createContext(ctx);
  vm.runInContext([functionBody("entity"), functionBody("personasOf"), functionBody("actionSubjectLine"), functionBody("actionEffectProblem")].join("\n"), ctx);
  assert.equal(vm.runInContext(`actionSubjectLine({type:"residency",source:"velma",location:"inn-estate"})`, ctx), "Velma · at Midnight Inn Estate", "the subject is read from the record, so a message left saying somebody else stands out");
  assert.equal(vm.runInContext(`actionSubjectLine({type:"meeting",source:"velma",target:"gerald",personas:{velma:"the Innkeeper"}})`, ctx), "Velma as the Innkeeper → gerald", "and the face each side is seen under");
  assert.equal(vm.runInContext(`actionEffectProblem({type:"residency",source:"velma",location:"inn-estate"})`, ctx), "");
  assert.equal(vm.runInContext(`actionEffectProblem({type:"residency",source:"velma",location:"inn"})`, ctx), "", "being based at a group is a real thing — the Inn is where they work");
  assert.match(vm.runInContext(`actionEffectProblem({type:"residency",source:"velma",location:"velma"})`, ctx), /a residence needs a character and somewhere to be based/, "though a person is still not somewhere to live");
  assert.match(vm.runInContext(`actionEffectProblem({type:"system_host",source:"velma",target:"inn"})`, ctx), /a bond needs a system and a character/);
  assert.match(functionBody("orderRowHtml"), /<b class="order-inert"[^>]*>changes nothing<\/b>/);
  assert.match(functionBody("orderRowHtml"), /<b class="order-subject">\$\{escapeHtml\(actionSubjectLine\(event\)\)\}<\/b>/);
});

test("a message that names one person while the action is about another is the commonest slip, and is called out", () => {
  const ctx = { data: { entities: [
    { id: "gerald", kind: "character", name: "Gerald" },
    { id: "velma", kind: "character", name: "Velma" },
    { id: "inn", kind: "organization", name: "Midnight Inn" },
    { id: "inn-estate", kind: "location", name: "Midnight Inn Estate" }
  ] } };
  vm.createContext(ctx);
  vm.runInContext([functionBody("entity"), functionBody("namesWord"), functionBody("messageMismatch")].join("\n"), ctx);
  const check = event => vm.runInContext(`messageMismatch(${JSON.stringify(event)})`, ctx);
  assert.match(check({ type: "residency", source: "gerald", location: "inn-estate", description: "Velma begins using Midnight Inn as Home/Work." }),
    /the message names Velma, but this action is about Gerald/, "the subject was never changed — only the sentence was");
  assert.match(check({ type: "residency", source: "velma", location: "inn-estate", description: "Gerald begins using Midnight Inn as Home/Work." }),
    /the message names Gerald, but this action is about Velma/, "and the other way round: the subject changed under a hand-written sentence");
  assert.equal(check({ type: "residency", source: "velma", location: "inn-estate", description: "Velma settles in for good." }), "");
  assert.equal(check({ type: "residency", source: "velma", location: "inn-estate", description: "Velma moves into the Midnight Inn." }), "", "a place written short is the same place, not somebody else");
  assert.equal(check({ type: "note", source: "gerald", description: "" }), "");
  assert.match(functionBody("orderRowHtml"), /<b class="order-mismatch"[^>]*>message names someone else<\/b>/);
});

test("a ghost late in a chapter has not happened yet while the reader is earlier in that chapter", () => {
  const ctx = { currentActionIndex: 0, activeVol: () => ({ from: 1, to: 40 }),
    data: { events: [
      { id: "a", chapter: 4, order: 4, type: "residency", source: "gerald", location: "inn", action: "begin" },
      { id: "b", chapter: 4, order: 7, type: "residency", source: "velma", location: "inn", action: "begin" },
      { id: "ghost", chapter: 4, order: 24, type: "residency", source: "velma", location: "inn", action: "end", ghost: true },
      { id: "c", chapter: 4, order: 26, type: "residency", source: "velma", location: "lobby", action: "begin" }
    ] } };
  vm.createContext(ctx);
  vm.runInContext([functionBody("orderedEvents"), functionBody("volumeActions"), functionBody("ghostActions")].join("\n"), ctx);
  const ghostsAt = index => { ctx.currentActionIndex = index; return vm.runInContext("ghostActions().map(event=>event.id).join(',')", ctx); };
  assert.equal(ghostsAt(0), "", "nothing has happened yet");
  assert.equal(ghostsAt(2), "", "the reader is at Velma taking up residence — the ghost that ends it is twenty actions away");
  assert.equal(ghostsAt(3), "ghost", "and it comes into force when the reader reaches its place in the order");
});

test("a face belongs to whoever wears it, and while the action plays the graph shows the face with the person named beneath", () => {
  const ctx = { data: { entities: [{ id: "lex", kind: "character", name: "Lex" }, { id: "luthor", kind: "character", name: "Envoy Luthor" }] } };
  vm.createContext(ctx);
  vm.runInContext([functionBody("entity"), functionBody("personasOf"), functionBody("personaListText")].join("\n"), ctx);
  assert.equal(vm.runInContext(`[...personasOf({source:"lex",personas:{lex:"the Innkeeper",luthor:"the Envoy"}})].map(pair=>pair.join("=")).join("|")`, ctx),
    "lex=the Innkeeper|luthor=the Envoy", "each side of a meeting may be seen as somebody else");
  assert.equal(vm.runInContext(`[...personasOf({source:"lex",persona:"the Innkeeper"})].map(pair=>pair.join("=")).join("|")`, ctx),
    "lex=the Innkeeper", "and what was written for the whole action still reads, belonging to its subject");
  assert.equal(vm.runInContext(`personaListText({source:"lex",personas:{lex:"the Innkeeper"}})`, ctx), "Lex as the Innkeeper");
  assert.match(source, /<input name="persona" list="persona-options" maxlength="160" placeholder="Lex as the Innkeeper"/);
  assert.match(functionBody("buildEventRecord"), /const split=part\.match\(\/\^\(\.\*\?\)\\s\+\(\?:as\|:\)\\s\+\(\.\*\)\$\/i\)/, "written as “Name as Face”, or a bare face for the subject");
  assert.match(functionBody("buildEventRecord"), /if\(face\.toLowerCase\(\)===String\(stateName\(currentDerived\(\),who\.id\)\|\|who\.name\)\.toLowerCase\(\)\)return;/, "wearing your own name is not wearing a face");
  const graph = functionBody("renderGraph");
  assert.match(graph, /beatPersonas=new Map\(beatEvents\.flatMap\(event=>\[\.\.\.personasOf\(event\)\]\)\)/);
  assert.match(graph, /label\.textContent=personaNotice\?beatPersonas\.get\(item\.id\):shownName;/, "the world's name stands where the node's name usually does");
  assert.match(graph, /if\(beatPersonas\.has\(item\.id\)\)personaNotice=\{y:r\+27,text:`really \$\{shownName\}`\}/, "with the person underneath it");
  assert.match(source, /personas: \{ lex: "the Innkeeper" \}/, "the demo shows one being worn");
  assert.match(source, /if\(event\.source\)event\.personas=\{\.\.\.\(event\.personas\|\|\{\}\),\[event\.source\]:event\.persona\};/, "a face already written for a whole action moves onto its subject");
  assert.match(styleSource, /\.node-label\.worn-name\{fill:#ffd479\}/);
});

test("what an action only speaks of is drawn as a reference, never as a presence", () => {
  assert.match(source, /<input name="mentions" list="admin-entity-options"/);
  const record = functionBody("buildEventRecord");
  assert.match(record, /const here=new Set\(\[source\.id,target\?\.id,location\?\.id,\.\.\.\(record\.characters\|\|\[\]\)\]\.filter\(Boolean\)\),\s*mentions=\[\.\.\.new Set\(spokenOf\.map\(item=>item\.id\)\)\]\.filter\(id=>!here\.has\(id\)\)/, "somebody who is actually in it is not merely spoken of");
  assert.match(record, /toast\("One of the names spoken of does not match an identity"\)/, "a name that matches nothing is refused rather than silently dropped");
  assert.match(functionBody("eventInvolves"), /\(event\.mentions \|\| \[\]\)\.includes\(id\)/, "so it belongs to the history of whatever was spoken of");
  const graph = functionBody("renderGraph");
  assert.match(graph, /\.\.\.\(event\.mentions\|\|\[\]\)\]\.filter\(Boolean\)\)\.filter\(id=>!departed\.has\(id\)\)\)/, "a name spoken of still comes onto the graph — unless the story has taken it off");
  assert.match(graph, /noteEdge\(speaker,spoken,event\.chapter,`Spoken of, not present\$\{personasOf\(event\)\.get\(event\.source\)\?/);
  assert.match(graph, /const key=`\$\{speaker\}\|\$\{spoken\}`,held=mentionLines\.get\(key\)/, "several actions naming the same pair share one line rather than stacking");
  assert.match(graph, /straightEdge\(speaker,spoken,`edge mention-edge\$\{live\|\|picked\?"":" settled-mention-edge"\}\$\{live\?" newly-revealed-edge":""\}`/, "kept once read, and brought up to strength while the action plays or either end is picked out");
  assert.match(styleSource, /\.edge\.mention-edge\{stroke:#c4a6ff/);
  assert.match(styleSource, /\.edge\.mention-edge\.settled-mention-edge\{opacity:\.22/, "a name once spoken of does not stop having been spoken of");
  assert.match(source, /<i class="line-key mention"><\/i>Spoken of<\/span>/, "and the key says what the line means");
  assert.match(source, /mentions: \["stonevale","jotun"\]/, "the demo speaks of a city and an empire nobody is anywhere near");
  assert.match(functionBody("actionMatchesFilter"), /if\(filter\.field==="spokenof"\)/, "searchable: speaks:jotun");
});

test("an action can be deleted where it is read, and says what it will take with it", () => {
  assert.match(functionBody("orderRowHtml"), /<button type="button" class="order-delete" data-id="\$\{escapeHtml\(event\.id\)\}" aria-label="Delete this action"/);
  const order = functionBody("renderOrderEditor");
  assert.match(order, /Whatever it did to the graph is undone with it/, "the confirmation quotes the action rather than asking in the abstract");
  assert.match(order, /data\.events=data\.events\.filter\(event=>event\.id!==button\.dataset\.id\);\s*syncPresenceFromEvents\(record\.source,record\.type\);/, "and a character's presence is recomputed without it");
  assert.match(order, /if\(\$\("#event-form"\)\.elements\.editingId\.value===button\.dataset\.id\)resetEventEditor\(\);/, "deleting the action being edited closes the editor rather than leaving it pointing at nothing");
});

test("an action can go on while other things happen, and says how much longer", () => {
  const ctx = { currentActionIndex: 0, activeVol: () => ({ from: 1, to: 40 }),
    data: { events: [
      { id: "a", chapter: 1, order: 1, type: "note", source: "lex" },
      { id: "talk", chapter: 1, order: 2, type: "conversation", source: "lex", holds: 3 },
      { id: "c", chapter: 1, order: 3, type: "note", source: "mary" },
      { id: "d", chapter: 2, order: 1, type: "note", source: "mary" },
      { id: "e", chapter: 2, order: 2, type: "note", source: "mary" },
      { id: "f", chapter: 3, order: 1, type: "note", source: "mary" }
    ] } };
  vm.createContext(ctx);
  vm.runInContext([functionBody("orderedEvents"), functionBody("volumeActions"), functionBody("heldEvents"), functionBody("holdsLeft"), functionBody("stillHolding")].join("\n"), ctx);
  const at = index => { ctx.currentActionIndex = index; return vm.runInContext("heldEvents().map(event=>event.id).join(',')", ctx); };
  assert.equal(at(2), "", "on its own beat it is the thing happening, not a thing still happening");
  assert.equal(at(3), "talk", "and it goes on while the next action plays");
  assert.equal(at(5), "talk", "across a chapter boundary");
  assert.equal(at(6), "", "until the count runs out");
  ctx.currentActionIndex = 4;
  assert.equal(vm.runInContext(`holdsLeft(data.events[1])`, ctx), 1, "the count says how much longer");
  assert.equal(vm.runInContext(`stillHolding(data.events[1])`, ctx), true);
  assert.equal(vm.runInContext(`stillHolding(data.events[0])`, ctx), false, "an action with no count is over when it lands");
  ctx.currentActionIndex = 1;
  assert.equal(vm.runInContext(`holdsLeft(data.events[1])`, ctx), 0, "an action the reader has not reached is not going on yet");
  const graph = functionBody("renderGraph");
  assert.match(graph, /holdingEvents=heldEvents\(\),\s*holdingIds=new Set\(holdingEvents\.map\(event=>event\.id\)\)/);
  assert.match(graph, /held=holdingIds\.has\(convo\.id\),edgeClass=`edge conversation-edge\$\{live\?" newly-revealed-edge":""\}\$\{held\?" holding-edge":""\}`/, "still drawn, quieter than the thing happening now");
  assert.match(functionBody("renderEvents"), /const carried=heldEvents\(\)\.filter\(item=>item\.chapter!==event\.chapter\)/, "and one begun in an earlier chapter is carried into what is happening now");
  assert.match(source, /if\(heldFor&&!\/\^\\d\{1,3\}\$\/\.test\(heldFor\)\)/, "how long it lasts is a whole number of actions");
});

test("a conversation can settle where the people in it stand, and says nothing about it by default", () => {
  assert.match(source, /<option value="">Unchanged — neutral until something says otherwise<\/option>/, "the default changes nothing: two who have only met are neutral already");
  assert.match(functionBody("derive"), /if\(event\.relation\)met\.forEach\(\(a,index\)=>met\.slice\(index\+1\)\.forEach\(b=>\{/, "everyone in it ends up standing that way towards everyone else in it");
  assert.match(functionBody("derive"), /relations\.get\(key\)\.push\(\{\.\.\.event,type:"relationship",source:a,target:b,value:event\.relation\}\)/);
  assert.match(functionBody("buildEventRecord"), /if\(type==="conversation"&&conversationRelation\)record\.relation=conversationRelation;/);
  assert.match(source, /\$\("#event-relation-field"\)\.hidden=type!=="conversation";/);
  assert.match(source, /relation: "friendly", holds: 3/, "the demo shows both");
});

test("having met is a standing fact: by the time two people have talked they stand somewhere with each other", () => {
  const graph = functionBody("renderGraph");
  assert.match(graph, /const pairKeys=new Set\(\[\.\.\.derived\.relations\.keys\(\),\.\.\.derived\.awareness\.keys\(\),\.\.\.derived\.meetings\.keys\(\)\]\)/, "a pair the story has brought together is a pair the graph knows about");
  assert.match(graph, /\} else if\(!history\.length&&met\)\{/, "met, with nothing said yet about how they stand: neutral");
  assert.match(graph, /class:`\$\{edgeClass\} met-edge`,stroke:COLORS\.neutral/, "drawn as the neutral it is, not as a line that waits to be asked for");
  assert.match(styleSource, /\.edge\.met-edge\{stroke-width:2\.6;opacity:\.28\}/, "and quietly, because everyone who has met carries one and they are not what is happening");
  assert.match(styleSource, /\.edge\.met-edge\.newly-revealed-edge\{stroke-width:4;opacity:1\}/, "unless it is the meeting being read");
  assert.match(styleSource, /\.relation-edge\[marker-end\],\.relation-edge\[marker-start\]\{stroke-width:2\.4;opacity:\.34\}/, "and having merely heard of somebody is a lighter line than standing with them");
});

test("a moment moves through the running order as one thing, and its parts cannot be carried out of it", () => {
  const ctx = { data: { moments: [
    { id: "m1", members: ["c","d"] },
    { id: "m2", members: ["f","g"] }
  ] } };
  vm.createContext(ctx);
  const body = functionBody("renderOrderEditor");
  const helpers = body.slice(body.indexOf("const blockAt="), body.indexOf("list.querySelectorAll(\".order-moment-up\")"));
  vm.runInContext([functionBody("storyMoments"), functionBody("momentOf"), helpers].join("\n"), ctx);
  const ids = ["a","b","c","d","e","f","g"];
  assert.deepEqual(JSON.parse(vm.runInContext(`JSON.stringify(blockAt(${JSON.stringify(ids)},3))`, ctx)), { from: 2, to: 3 }, "a member names the whole run it belongs to");
  assert.equal(vm.runInContext(`moveBlock(${JSON.stringify(ids)},{from:2,to:3},-1).join("")`, ctx), "acdbefg", "moving earlier steps over the action above it");
  assert.equal(vm.runInContext(`moveBlock(${JSON.stringify(ids)},{from:2,to:3},1).join("")`, ctx), "abecdfg", "and later steps over the one below");
  assert.equal(vm.runInContext(`moveBlock(${JSON.stringify(ids)},{from:4,to:4},1).join("")`, ctx), "abcdfge", "a lone action steps over a whole moment, not into the middle of one");
  assert.match(body, /if\(moment\)\{const block=blockAt\(ids,from\),to=from\+direction;if\(to<block\.from\|\|to>block\.to\)return;/, "inside a moment the arrows reorder its own parts and never carry one out");
  assert.match(functionBody("momentHeadHtml"), /class="order-moment-up"/);
});

test("a connection already made is left alone while an action plays; only a new one is drawn in", () => {
  assert.doesNotMatch(styleSource, /has-action-focus \.edge:not\(\.newly-revealed-edge\)\{opacity/, "fading every settled line away and bringing it back made the whole graph blink on every step");
  assert.match(styleSource, /@keyframes edge-reveal\{0%\{opacity:0;filter:drop-shadow\(0 0 0 rgba\(255,255,255,0\)\)\}45%\{opacity:1;filter:drop-shadow\(0 0 9px/, "what is new draws itself in and flares as it lands, which is what marks it out now");
  assert.match(styleSource, /100%\{opacity:1;filter:drop-shadow\(0 0 4px rgba\(255,255,255,\.42\)\)\}\}/, "and keeps its weight after landing, instead of settling back into looking like every other line");
  assert.match(styleSource, /\.newly-revealed-edge\{animation:edge-reveal \.52s ease \.2s both\}/);
  assert.match(styleSource, /\.graph-viewport\.has-action-focus \.node:not\(\.event-active-node\):not\(\.event-spoken-node\)\{/, "the nodes still step back for whatever is happening, bar whoever it is about and whoever it speaks of");
});

test("a character moving on only replaces where they are — leaving one place for another is a single action", () => {
  assert.match(source, /if\(event\.type==="movement"\)locationCharacterIds\(event\)\.forEach\(character=>locations\.set\(character,\{character,location:event\.location/, "keyed by character, so the previous place is dropped automatically");
});

test("a system stands on the graph as soon as the story touches it, but the places it runs at wait until it or its host is picked out", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /queue=\[\.\.\.visibleIds\]\.filter\(id=>entity\(id\)\?\.kind==="system"\)/, "no selection needed — an action that names a system puts it on screen");
  assert.match(body, /derived\.systemHosts\.forEach\(link=>\{if\(visibleIds\.has\(link\.host\)\)queue\.push\(link\.system\);\}\)/, "and a host on screen brings whatever they carry");
  assert.match(body, /derived\.systemHosts\.filter\(link=>link\.host===selectedId\)\.forEach\(link=>\{queue\.push\(link\.system\);focusSystems\.add\(link\.system\);autoOpenSystems\.add\(link\.system\);\}\)/, "picking the host is what opens the system out — subsystems become nodes and their places come with them");
  assert.match(body, /if\(cursor&&entity\(cursor\)\?\.kind==="system"\)\{queue\.push\(cursor\);focusSystems\.add\(cursor\);\}/, "selecting a system — even one that was swallowed — keeps its line up");
  assert.match(body, /const kind=entity\(id\)\?\.kind;if\(kind==="system"\|\|kind==="quest"\)return false;/, "a system still comes in through the system view, so the drill-down holds — and a quest is a record, never a node");
  assert.match(body, /sysView\.rendered\.forEach\(id=>renderIds\.add\(id\)\)/);
  assert.match(body, /focusSystems\.forEach\(id=>\{if\(revealedSystems\.has\(id\)\)derived\.systemLocations\.filter\(link=>link\.system===id\)\.forEach\(link=>visibleIds\.add\(link\.location\)\)\;\}\)/, "the places it operates at are the part that stays folded away");
  assert.match(body, /derived\.systemLocations\.forEach\(link=>\{if\(!focusSystems\.has\(link\.system\)\)return;/, "and those lines are not drawn either, unlike a place's, which show whenever anyone connected is up");
});

test("a system drills down exactly like a place, sharing one tree builder, and opening one never disturbs the selection that revealed it", () => {
  assert.match(functionBody("buildLocationView"), /return buildDrillView\(\[\.\.\.visibleIds\]\.filter\(id=>entity\(id\)\?\.kind==="location"\|\|holdsPlaces\(id,derived\)\),id=>locationParentOf\(id,derived\),expandedLocations\)/, "and a group that holds places joins the same tree");
  assert.match(functionBody("buildSystemView"), /return buildDrillView\(\[\.\.\.systemIds\],id=>parentOf\.get\(id\)\|\|null,expanded\)/);
  assert.match(functionBody("buildSystemView"), /expanded=alsoExpanded&&alsoExpanded\.size\?new Set\(\[\.\.\.expandedSystems,\.\.\.alsoExpanded\]\):expandedSystems/, "a subsystem acting this beat is shown for it, then folds back on its own");
  assert.match(functionBody("renderGraph"), /const sysView=buildSystemView\(derived,revealedSystems,autoOpenSystems\)/);
  const activate = functionBody("activateSystem");
  assert.match(activate, /if\(view\.expanded\.has\(id\)\)\{closeSystem\(id\);return;\}/);
  assert.match(activate, /if\(selectedId===id&&\(view\.children\.get\(id\)\|\|\[\]\)\.length\)\{openSystem\(id\);return;\}/);
  assert.match(activate, /selectedId=id;setMobilePanel\("info"\);renderAll\(\);/, "the first click selects it, which is how its own history is reached");
  assert.match(functionBody("renderGraph"), /if\(item\.kind==="system"\)\{activateSystem\(item\.id\);return;\}/);
});

test("a system subtree revealed by a selection counts as part of that focus, so its links to places are not dimmed away", () => {
  assert.match(functionBody("applyGraphFocus"), /revealedSystems=lastSystemView\?lastSystemView\.rendered:new Set\(\)/);
  assert.match(functionBody("applyGraphFocus"), /revealedSystems\.has\(edge\.dataset\.a\)\|\|revealedSystems\.has\(edge\.dataset\.b\)/);
});

test("systems carry a host, a parent system and any number of places, and are drawn as something no other kind looks like", () => {
  assert.match(source, /if\(event\.type==="system_host"&&source\?\.kind==="system"&&states\.get\(event\.target\)\?\.kind==="character"\)/);
  assert.match(source, /if\(event\.type==="system_parent"&&source\?\.kind==="system"&&states\.get\(event\.target\)\?\.kind==="system"\)/);
  assert.match(source, /if\(event\.type==="system_location"&&source\?\.kind==="system"&&\["location","organization"\]\.includes\(states\.get\(event\.location\)\?\.kind\)\)/, "many places per system — keyed by system and place together, and a group it runs out of counts");
  assert.match(source, /<option value="system">System<\/option>/);
  assert.match(functionBody("renderGraph"), /class:"system-shape"/);
  assert.match(styleSource, /\.system-shape \{ fill: rgba\(46,28,78,\.92\); stroke: #b98cff/);
  assert.match(source, /if\(type==="system_parent"&&source\.id===target\?\.id\)\{toast\("A system cannot be its own subsystem"\)/);
});

test("a conversation is one action covering everyone in it, not a pile of pairwise meetings", () => {
  assert.match(source, /<option value="conversation">Conversation — characters, systems, or a place that speaks<\/option>/);
  assert.match(source, /const talkers=\[\.\.\.new Set\(\[event\.source,\.\.\.\(event\.characters\|\|\[\]\)\]\)\]\.filter\(id=>CAN_SPEAK\.has\(states\.get\(id\)\?\.kind\)\)/, "a system talking to its host is a conversation, and so is a place that speaks");
  assert.match(source, /met=talkers\.filter\(id=>states\.get\(id\)\?\.kind==="character"\)/, "only the people in it count as having met");
  assert.match(source, /met\.forEach\(\(a,index\)=>met\.slice\(index\+1\)\.forEach\(b=>\{if\(!meetings\.has\(pairKey\(a,b\)\)\)meetings\.set\(pairKey\(a,b\),event\)/, "everyone in it counts as having met everyone else");
  const record = functionBody("buildEventRecord");
  assert.match(record, /if\(talkers\.length<2\)\{toast\("A conversation needs at least two taking part — characters, systems, or a place that speaks"\);return null;\}/);
  assert.match(record, /const speaking=\[source,\.\.\.named\],mute=speaking\.find\(item=>!CAN_SPEAK\.has\(item\.kind\)\)/, "a quest is a record of terms, not a voice");
  assert.match(source, /const CAN_SPEAK = new Set\(\["character","system","organization","location"\]\);/);
  assert.match(record, /if\(named\.some\(item=>!item\)\)\{toast\("One of the conversation names does not match an identity"\)/, "a name that matches nothing is refused rather than silently dropped");
  assert.match(functionBody("renderGraph"), /derived\.conversations\.filter\(convo=>beatEvents\.some\(event=>event\.id===convo\.id\)\|\|holdingIds\.has\(convo\.id\)\|\|\(selectedId&&convo\.talkers\.includes\(selectedId\)&&convo\.chapter===currentChapter\)\)/, "and the whole group is drawn joined up");
});

test("the demo story exercises systems and conversations, so both are visible without building a story first", () => {
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("function deepClone"));
  assert.match(sample, /id: "inn-system", kind: "system"/);
  assert.match(sample, /id: "inn-taverns", kind: "system"/);
  assert.match(sample, /type: "system_host", source: "inn-system", target: "lex"/);
  assert.match(sample, /type: "system_location", source: "inn-taverns", location: "inn-lobby"/);
  assert.match(sample, /type: "system_location", source: "inn-taverns", location: "stonevale"/, "one subsystem across two different places");
  assert.match(sample, /type: "conversation", source: "lex", characters: \["lex","mary","gerald"\]/);
  assert.match(source, /sampleData\.events\.filter\(event=>\/\^\(sys-\|talk-\)\/\.test\(event\.id\)&&!eventIds\.has\(event\.id\)\)/, "and a stored copy of the demo picks them up");
});

test("two pods out at once keep away from each other, since nothing in the layout holds them apart", () => {
  const body = functionBody("renderLocationPods");
  assert.match(body, /placedPods\.forEach\(point=>\{const away=Math\.hypot\(point\.x-x,point\.y-y\);closest=Math\.min\(closest,away\*\.7\);score\+=Math\.min\(170,away\)\*2\.5;\}\)/);
  assert.match(body, /score\+=Math\.min\(POD_CLEARANCE,closest\)\*22;/, "whatever it would land nearest to decides first, so a roomy-on-average direction cannot win over one with a shape exactly where the pod goes");
  assert.match(body, /\[reach,reach\+64\]\.forEach\(at=>\{/, "and standing further out beats standing on somebody when the whole ring is crowded");
  assert.match(body, /placedPods\.push\(\{x:anchorPos\.x\+Math\.cos\(angle\)\*distance,y:anchorPos\.y\+Math\.sin\(angle\)\*distance\}\)/);
});

test("three or more in a conversation meet at one marker joined to each, rather than a line between every pair", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /if\(talkers\.length===2\)\{noteEdge\(talkers\[0\],talkers\[1\],convo\.chapter,"In conversation"\);straightEdge\(talkers\[0\],talkers\[1\],edgeClass,talkers\[0\],talkers\[1\]\);return;\}/, "two people still just get a line");
  assert.match(body, /const hubId=`conversation:\$\{convo\.id\}`,centre=\(\)=>\{const points=talkers\.map\(pointFor\)/, "the marker rides the middle of everyone in it");
  assert.match(body, /count\.textContent=String\(talkers\.length\)/, "and says how many were in it");
  assert.match(body, /talkers\.forEach\(id=>\{noteEdge\(id,hubId,convo\.chapter,convo\.description\|\|"In this conversation"\);straightEdge\(id,hubId,edgeClass,id,hubId\)/);
  assert.match(functionBody("pointFor"), /physics\.hubPos\.get\(id\)/, "so links can end on it");
});

test("a conversation can be found again after the slider moves on — selecting anyone who was in it brings it back, and it counts as part of that focus", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /beatEvents\.some\(event=>event\.id===convo\.id\)\|\|holdingIds\.has\(convo\.id\)\|\|\(selectedId&&convo\.talkers\.includes\(selectedId\)&&convo\.chapter===currentChapter\)/, "a talk from twenty chapters ago is not a line between them now");
  assert.match(functionBody("applyGraphFocus"), /String\(edge\.dataset\.a\)\.startsWith\("conversation:"\)\|\|String\(edge\.dataset\.b\)\.startsWith\("conversation:"\)/, "so the other spokes are not dimmed away from the one that touches the selection");
  assert.match(functionBody("edgeEndpointName"), /String\(id\)\.startsWith\("conversation:"\)\?"this conversation"/, "and hovering a spoke names it rather than printing an id");
});

test("a ghost action changes the world without taking a turn: no stop on the slider, not in the list, but everything it does is in force — and it replays in story order, not after everything else", () => {
  assert.match(functionBody("volumeActions"), /&&!event\.ghost\);/, "never a stop");
  assert.match(functionBody("ghostActions"), /event\.ghost&&index<=cutoff&&event\.chapter>=volume\.from&&event\.chapter<=volume\.to/, "in force from its own place in the running order — not from the top of its chapter, which would have it undoing things the reader has not reached yet");
  assert.match(functionBody("revealedVolumeActions"), /const chosen=new Set\(\[\.\.\.volumeActions\(\)\.slice\(0,currentActionIndex\),\.\.\.ghostActions\(\)\]\.map\(event=>event\.id\)\);\s*return orderedEvents\(\)\.filter\(event=>chosen\.has\(event\.id\)\);/);
  assert.match(functionBody("appliedEvents"), /const volume=activeVol\(\),selected=new Set\(revealedVolumeActions\(\)\.map\(event=>event\.id\)\)/, "so derivation sees it too");
  assert.match(source, /if\(form\.get\("ghost"\)\)record\.ghost=true;/);
  assert.match(functionBody("renderOrderEditor"), /if\(record\.ghost\)delete record\.ghost;else record\.ghost=true;/, "and it can be toggled where the actions are managed");
});

test("a system's grade is letters with an optional plus or minus, or one of the named gradings — and authority is a plain number, never a letter", () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(source.slice(source.indexOf("const SPECIAL_GRADES"), source.indexOf("function progressionTracks")), ctx);
  const run = expression => JSON.parse(vm.runInContext(`JSON.stringify(${expression})`, ctx));
  assert.equal(run('gradeIsValid("S")'), true);
  assert.equal(run('gradeIsValid("A+")'), true);
  assert.equal(run('gradeIsValid("SS")'), true, "double letter");
  assert.equal(run('gradeIsValid("SSS")'), true, "triple letter");
  assert.equal(run('gradeIsValid("SSS-")'), true, "triple letter with a minus");
  assert.equal(run('gradeIsValid("SSSS")'), false, "four letters is too many");
  assert.equal(run('gradeIsValid("7")'), false, "a number is authority, not a grade");
  assert.equal(run('gradeIsValid("Divine")'), true);
  assert.equal(run('gradeIsValid("Death")'), true);
  assert.equal(run('gradeIsValid("life")'), true);
  assert.match(styleSource, /\.node\.system-death \.system-shape \{ fill: rgba\(48,18,58,\.94\); stroke: #c471e8; \}/, "Death is graded, not destroyed, so it does not borrow the danger red");
  assert.match(styleSource, /\.system-grade-special\.grade-len-6 \{ font-size: 7\.5px/, "and a long named grade shrinks to fit rather than being clipped");
  assert.equal(run('gradeIsValid("")'), true, "a system may simply have no grade");
  assert.equal(run('gradeIsValid("unknown")'), true, "or one nobody has been told");
  assert.equal(run('authorityIsValid("7")'), true);
  assert.equal(run('authorityIsValid("")'), true, "authority is optional in the same way");
  assert.equal(run('authorityIsValid("unknown")'), true);
  assert.equal(run('authorityIsValid("S")'), false, "a letter is a grade, not an authority");
  assert.match(functionBody("systemGlyphRadius"), /const authority=Number\(state\?\.authority\)/, "authority reads as size, since it is an unbounded number");
  assert.doesNotMatch(source, /name: "Authority", levels:/, "authority is a system property, not a character progression ladder");
});

test("the progression track picker belongs to characters only — it was showing on every kind, including systems, which have nothing to do with it", () => {
  assert.match(functionBody("updateEntityFormFields"), /\$\("#entity-initial-track-field"\)\.hidden=!isCharacter;/);
  assert.match(functionBody("updateEntityFormFields"), /const isSystem=kind==="system",isQuest=kind==="quest";\$\("#entity-authority-field"\)\.hidden=!isSystem;\$\("#entity-grade-field"\)\.hidden=!isSystem;/);
});

test("a system that was merged away or destroyed shrinks to a small marker on whatever succeeded it, named only when that system is the one being looked at", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /const retired=new Set\(\[\.\.\.derived\.systemMerges\.map\(link=>link\.absorbed\),\.\.\.derived\.systemEnds\.map\(link=>link\.system\)\]\)/);
  assert.match(body, /entity\(id\)\?\.kind!=="system"\|\|\(retired\.has\(id\)&&id!==actionSystem\)\)continue;/, "it stops being a node of its own, except for the action that retires it");
  assert.match(body, /const named=selectedId===satellite\.anchor\|\|selectedId===satellite\.id\|\|sysView\.expanded\.has\(satellite\.anchor\)/);
  assert.match(body, /if\(selectedId&&!renderIds\.has\(selectedId\)&&!systemSatellites\.some\(item=>item\.id===selectedId\)\)selectedId=null;/, "and selecting one is not thrown away just because it is not a node");
  assert.match(styleSource, /\.system-satellite-mark \{ fill: rgba\(46,28,78,\.96\); stroke: #8f74c4/);
});

test("a merged system's history also belongs to the system that took it, and the merge itself shows there", () => {
  assert.match(functionBody("absorbedInto"), /\(derived\.systemMerges\|\|\[\]\)\.filter\(link=>link\.into===current\)/, "following the chain, so a merge of a merge still reports upward");
  assert.match(functionBody("renderEvents"), /family=new Set\(\[selectedId,\.\.\.\(entity\(selectedId\)\?\.kind==="system"\?absorbedInto\(selectedId,currentDerived\(\)\):\[\]\)\]\)/);
  assert.match(functionBody("renderEvents"), /beat\.events\.some\(item=>\[\.\.\.family\]\.some\(id=>eventInvolves\(item,id\)\)\)/);
});

test("a system is selected on the first click and opened on the second, the same as a place, so its own history is reachable", () => {
  const body = functionBody("activateSystem");
  assert.match(body, /if\(view\.expanded\.has\(id\)\)\{closeSystem\(id\);return;\}/);
  assert.match(body, /if\(selectedId===id&&\(view\.children\.get\(id\)\|\|\[\]\)\.length\)\{openSystem\(id\);return;\}/);
  assert.match(body, /selectedId=id;setMobilePanel\("info"\);renderAll\(\);/);
});

test("an action's message is editable where it is read in the editor, and stays plain prose on the public graph", () => {
  assert.match(functionBody("canEditEvents"), /return isUploadRoute&&adminAuthenticated;/);
  assert.match(functionBody("eventPanelRow"), /\$\{canEditEvents\(\)\?messageBoxHtml\("event-message-edit",event\)/);
  assert.match(functionBody("bindEventPanelRows"), /bindMessageBox\(field\);/);
  assert.match(functionBody("bindMessageBox"), /record\.description=field\.value\.trim\(\);saveData\(\)/);
  assert.match(functionBody("bindEventPanelRows"), /if\(event\.target\.closest\("button,a,input,textarea,summary"\)\)return;/, "so typing in it — or opening what a moment is made of — does not also jump the graph");
});

test("the demo carries a merged system, a destroyed one, and graded systems, and a stored copy picks them up even if its novel was renamed", () => {
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("function deepClone"));
  assert.match(sample, /id: "hearth-system", kind: "system"[^}]*grade: "C"/);
  assert.match(sample, /id: "ash-system", kind: "system"[^}]*grade: "B"/, "the destroyed system is not also the one carrying a named grade — those are separate ideas");
  assert.match(sample, /type: "system_merge", source: "hearth-system", target: "inn-system"/);
  assert.match(sample, /type: "system_end", source: "ash-system"/);
  assert.match(sample, /id: "inn-system"[^}]*authority: 7, grade: "S"/);
  assert.match(source, /const isBundledDemo=\["lex","eclipse","inn-lobby"\]\.every\(id=>migrated\.entities\.some\(item=>item\.id===id\)\)/, "identified by its cast, not its title");
});

test("the demo exercises every action type the editor offers, so nothing ships without something in the sample that shows it working", () => {
  const typeSelect = source.slice(source.indexOf("<span>Event type</span>"), source.indexOf("</select>", source.indexOf("<span>Event type</span>")));
  const offered = [...typeSelect.matchAll(/value="([a-z_]+)"/g)].map(match => match[1]);
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("\nfunction deepClone"));
  const used = new Set([...sample.matchAll(/type: "([a-z_]+)"/g)].map(match => match[1]));
  const missing = offered.filter(type => !used.has(type));
  assert.deepEqual(missing, [], `the demo never shows: ${missing.join(", ")}`);
  assert.ok(offered.length >= 25, "and the list of types is the one being checked against");
});

test("a system's authority and grade both move over time, in the demo and independently of each other", () => {
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("\nfunction deepClone"));
  assert.match(sample, /type: "system_rank", source: "inn-system", grade: "S\+"/, "a grade change on its own");
  assert.match(sample, /type: "system_rank", source: "inn-system", authority: 11/, "an authority change on its own");
  assert.match(sample, /type: "system_rank", source: "ash-system", authority: 2, grade: "D"/, "and both falling together");
  assert.match(sample, /type: "system_rank", source: "warden-system", authority: 9, grade: "Death"/, "and both rising together — a named grade is a high rank, not an ending");
  assert.match(sample, /ghost: true/, "a structural fact is still carried as a ghost");
  assert.match(source, /if\(!rankAuthority&&!rankGrade\)\{toast\("Give the new authority, the new grade, or both — or write unknown to take one away"\)/);
  assert.match(source, /source\.previousAuthority=source\.authority;source\.previousGrade=source\.grade;/, "what it was is kept so the move can be shown");
});

test("neither a number nor a grade is compulsory: a system can start without one, be given one later, or have one taken away", () => {
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("\nfunction deepClone"));
  assert.match(sample, /id: "inn-taverns", kind: "system", name: "Midnight Taverns", intro: 12, description:/, "founded with neither, because nobody has said");
  assert.match(sample, /type: "system_rank", source: "inn-taverns", authority: 3, grade: "B"/, "and rated for the first time later on");
  assert.match(sample, /type: "system_rank", source: "hearth-system", grade: null/, "a system swallowed by a bigger one can lose its grade outright");
  assert.match(source, /if\(event\.grade===null\)source\.grade=undefined;else if\(event\.grade\)source\.grade=String\(event\.grade\)\.trim\(\);/, "null takes it away; blank leaves it alone");
  assert.match(source, /if\(event\.authority===null\)source\.authority=undefined;/);
  assert.match(source, /if\(rankGrade\)record\.grade=meansUnknown\(rankGrade\)\?null:rankGrade;/, "which is what writing unknown in the editor records");
  assert.match(source, /if\(rankAuthority\)record\.authority=meansUnknown\(rankAuthority\)\?null:Number\(rankAuthority\);/);
  assert.match(functionBody("rankWord"), /return text===""\?"none":text;/, "an absent rank and an unknown one read the same on the graph");
  assert.match(source, /<span>Authority \(optional\)<\/span>/);
  assert.match(source, /<span>Grade \(optional\)<\/span>/);
  assert.match(source, /<article><span>Authority<\/span><strong>\$\{Number\.isFinite\(Number\(state\.authority\)\)\?escapeHtml\(String\(state\.authority\)\):"—"\}/, "the panel says so plainly rather than inventing a value");
  assert.match(source, /migrated\.schemaVersion=12;/, "and readers already holding the demo are brought along");
});

test("a marker holding several kinds of event shows the commonest few rather than a pie of mud", () => {
  assert.match(source, /const MARKER_SLICE_LIMIT = 3;/);
  assert.match(functionBody("eventMarkerFill"), /\[\.\.\.tally\]\.sort\(\(a,b\)=>b\[1\]-a\[1\]\)\.slice\(0,Math\.max\(1,limit\)\)/, "the commonest kinds win; the rest are not drawn");
  assert.match(functionBody("renderTimelineMarkers"), /eventMarkerFill\(unit\.events,fit\.size<7\?1:MARKER_SLICE_LIMIT\)/, "and below seven pixels a marker shows what it mostly was, not a smudge of everything");
  assert.match(styleSource, /\.main-timeline-marks\.tight-marks \.main-timeline-mark\{border:0;box-shadow:none\}/, "a small mark is all colour, with no rim eating it");
});

test("the bar is not a list of chapters — it carries where the reader is, and nothing else unless someone is selected", () => {
  const body = functionBody("renderTimelineMarkers");
  assert.doesNotMatch(body, /chapterGroups\.forEach/, "no mark per chapter, however few or many there are");
  assert.doesNotMatch(body, /groups\.forEach\(\(group,index\)=>/, "and no density profile standing in for them either");
  assert.match(body, /const hereIndex=chapterGroups\.findIndex\(group=>group\.chapter===currentChapter\),here=chapterGroups\[hereIndex\];/);
  assert.match(body, /class="main-timeline-mark here-mark expandable"[^`]*data-expand-chapter="\$\{here\.chapter\}"/, "where the reader is opens into that chapter's events");
  assert.match(body, /several=here\.entries\.length>1;/, "and it is only openable when the chapter actually holds several");
  assert.match(styleSource, /\.main-timeline-mark\.here-mark\{width:11px;height:11px/, "it is the one mark always present, so it is the loudest");
});

test("a node folded into something else is seen going there, rather than blinking out where it stood", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /const podsComing=new Set\(eventPodIds\(locView,beatEvents\)\),departing=\[\];/);
  assert.match(body, /into=kind==="location"\?locView\.anchorOf\.get\(id\)\s*:kind==="system"\?\(sysView\.anchorOf\.get\(id\)\|\|systemSatellites\.find\(item=>item\.id===id\)\?\.anchor\)/, "a place goes to the parent that took it in; a system to whatever swallowed or succeeded it");
  assert.match(body, /if\(into&&into!==id&&renderIds\.has\(into\)\)\{/, "only when there is somewhere to go");
  assert.match(body, /else departing\.push\(\{id,kind,from:\{\.\.\.physics\.pos\.get\(id\)\},into/, "captured before the position is forgotten");
  assert.match(body, /ghost\.style\.transform=`translate\(\$\{item\.from\.x\}px,\$\{item\.from\.y\}px\)`;/, "it starts where the node last stood");
  assert.match(body, /if\(kind==="location"&&podsComing\.has\(id\)\)podOrigins\.set\(id,\{\.\.\.physics\.pos\.get\(id\)\}\);/, "a place about to become a pod hands its journey to the pod, so it does not fly in and straight back out");
  assert.match(body, /viewportGroup\.append\(edgeLayer,departLayer,nodeLayer/, "it travels under the nodes, so the parent covers it as it arrives");
  const step = functionBody("stepDepartingGhosts");
  assert.match(step, /const target=physics\.pos\.get\(ghost\.into\)/, "driven by the tick, so it follows the parent as that settles instead of landing where it used to be");
  assert.match(step, /if\(!target\|\|progress>=1\)\{ghost\.el\.remove\(\);return false;\}/, "and does not linger once it is gone");
  assert.match(body, /radius=item\.kind==="system"\?systemGlyphRadius\(state\):locationGlyphRadius\(item\.id,locView\)/, "the ghost is the node's own glyph, not a stand-in");
});

test("a place known only to be inside a realm can later be placed exactly, without confusing the hierarchy", () => {
  // The link is keyed by the child, so the newest statement replaces the older, broader one.
  assert.match(functionBody("derive"), /else locationParents\.set\(event\.source,forming\(locationParents\.get\(event\.source\),\{child:event\.source,parent:event\.location\}\)\)/);
  assert.match(functionBody("buildDrillView"), /while\(true\)\{const parent=parentOfRaw\(cursor\);if\(!parent\|\|seen\.has\(parent\)\)break;/, "and the walk up cannot loop, whatever order the statements arrive in");
  assert.match(source, /if\(type==="location_parent"&&source\.id===location\.id\)\{toast\("A location cannot contain itself"\)/);
  assert.match(source, /if\(type==="location_parent"&&action!=="remove"&&locationLineage\(location\.id,derive\(chapter\)\)\.includes\(source\.id\)\)\{toast\("That would create a circular location hierarchy"\)/);
  assert.match(source, /isWidestPlace\(String\(source\.locationType\|\|""\)\)\)\{toast\("A widest place level is the widest the graph draws/);
});

test("a group holds its own places, rather than an invented place standing in for it", () => {
  // An earlier answer to the same problem stood up a "<Group> Premises" location and nested
  // everything inside that. A group can be a place itself, so nothing is invented and no name
  // nobody wrote in the book ends up on the graph.
  assert.doesNotMatch(source, /placeForOrganization/, "no place is conjured for a group any more");
  assert.doesNotMatch(source, /Premises/, "and no name the story never used is written into it");
  assert.match(functionBody("buildEventRecord"), /if\(type==="organization_location"&&location&&location\.kind!=="location"\)/, "only a branch still insists on a real place");
});

test("a host bond may name where it happened — the place is optional on every action, this one included", () => {
  assert.match(source, /if\(type==="system_host"&&\(source\.kind!=="system"\|\|target\?\.kind!=="character"\)\)/, "a stray clause rejected the bond whenever a place was named");
  assert.doesNotMatch(source, /location\?\.kind==="location"\|\|target\?\.kind!=="character"/);
});

test("a publish failure says what is actually wrong, rather than quoting the storage SDK at the author", () => {
  const api = apiDataSource;
  assert.match(api, /const NO_STORE = \/no blob credentials\|BLOB_READ_WRITE_TOKEN\|BLOB_STORE_ID\/i;/);
  assert.match(api, /No Blob store is connected to this project yet/, "and names where it is put right");
  assert.match(api, /error: describe\(error, "Data could not be saved"\)/);
  assert.match(api, /error: describe\(error, "Hosted data unavailable"\)/);
});

test("an identity link may join a character to a system, because a character merged into one is the same fact told over time", () => {
  assert.match(source, /const IDENTITY_KINDS = new Set\(\["character","system"\]\);/);
  assert.match(functionBody("derive"), /if\(event\.type==="identity_parent"&&IDENTITY_KINDS\.has\(source\?\.kind\)&&IDENTITY_KINDS\.has\(states\.get\(event\.target\)\?\.kind\)\)/);
  assert.match(source, /if\(type==="identity_parent"&&!\(IDENTITY_KINDS\.has\(source\.kind\)&&IDENTITY_KINDS\.has\(target\.kind\)\)\)\{toast\("An identity link joins two characters, or a character and a system"\)/, "and says which pairings are allowed rather than naming only characters");
});

test("ending something does not demand the wording of what it was — the form silently refused every removal", () => {
  assert.match(source, /const REMOVAL_ACTIONS = new Set\(\["remove","end","close","withdraw"\]\);/);
  assert.match(functionBody("updateEventHelp"), /form\.elements\.value\.required=needsValue&&!removing;/, "a required empty field made the browser refuse to submit at all, with no message");
  assert.match(source, /\.includes\(type\)&&!value&&!REMOVAL_ACTIONS\.has\(action\)\)\{toast\(`Enter the/);
  assert.match(functionBody("updateEventHelp"), /if\(\[\.\.\.action\.options\]\.some\(option=>option\.value===keepAction\)\)action\.value=keepAction;/, "and rebuilding the options must not throw away the action that was chosen");
  assert.match(source, /\$\("#event-form"\)\.elements\.action\.addEventListener\("change",updateEventHelp\);/);
});

test("stepping by action still says which chapter the reader is in", () => {
  assert.match(functionBody("configureTimeline"), /timeline\.dataset\.mode="actions";\s*\$\("#chapter-value"\)\.textContent=action\?action\.chapter:"—";/, "the other two slider modes set it; this one did not, so it kept whatever was there");
  assert.doesNotMatch(source, /<strong id="chapter-value">80<\/strong>/, "and the placeholder is no longer a real-looking chapter number that reads as live data");
  assert.match(source, /<strong id="chapter-value">—<\/strong>/);
});

test("an action written into an earlier chapter lands at the end of it and can be reordered there straight away", () => {
  assert.match(functionBody("nextEventOrder"), /const sameChapter=\[\.\.\.data\.events,\.\.\.drafts\]\.filter\(event=>event\.chapter===chapter\)/, "the order is the end of that chapter, not the end of the story");
  assert.match(source, /saveData\(\);resetEventEditor\(\);\s*\/\/[^\n]*\n[^\n]*\n[^\n]*\n\s*orderChapter=record\.chapter;/, "and the running order opens on the chapter just written to, so it is in front of the reader");
  assert.match(source, /orderChapter=eventDrafts\.at\(-1\)\.chapter;/, "the batch path does the same");
});

test("the slider steps a chapter at a time or one action at a time, and the reader decides which", () => {
  assert.match(source, /const SLIDER_MODE_KEY = "living-story-graph-slider-mode-v1";/);
  assert.match(source, /id="toggle-slider-mode"[^>]*aria-pressed="false"/, "offered beside the chapter-refs toggle it is modelled on");
  const timeline = functionBody("configureTimeline");
  assert.match(timeline, /else if\(sliderStepsEvents\)\{const position=beatPosition\(beats\);timeline\.min=0;timeline\.max=beats\.length;timeline\.value=position;timeline\.dataset\.mode="actions";/, "one stop per beat, so a combined moment is a single step");
  assert.match(functionBody("applyTimeline"), /if\(timeline\.dataset\.mode==="actions"\)\{const beats=volumeBeats\(\);currentActionIndex=value<=0\?0:beats\[Math\.min\(beats\.length,value\)-1\]\?\.index\|\|0/);
  assert.match(functionBody("scheduleChapterSequence"), /if\(expandedChapter!==null\|\|eventScrollHold\|\|sliderStepsEvents\)return;/, "stepping by action already advances one at a time");
  assert.match(source, /localStorage\.setItem\(SLIDER_MODE_KEY,sliderStepsEvents\?"events":"chapters"\)/, "and the choice is kept between visits");
});

test("quests from different systems are kept apart, and whatever just moved is lifted out for its beat", () => {
  const body = functionBody("renderQuests");
  assert.match(body, /const sections=new Map\(\),issuerOf=run=>entity\(run\.quest\)\?\.issuer\|\|"";/, "each issuer keeps its own section; their quests never run together");
  assert.match(body, /justChanged=beat&&String\(beat\.type\)\.startsWith\("quest_"\)&&beat\.type!=="quest_part"\?runs\.get\(beat\.source\):null/);
  assert.match(body, /<span class="quest-latest-head">Just now<\/span>/, "lifted to the top for its beat, then back into its section");
  assert.match(functionBody("questCardHtml"), /const stirred=changedId===run\.quest;/);
  assert.match(styleSource, /@keyframes quest-stir \{/, "and a card that moved catches the eye rather than quietly reading a new number");
  assert.match(styleSource, /@media \(prefers-reduced-motion: reduce\) \{[^}]*quest-stirred/s, "with the motion dropped for anyone who asked for less of it");
  assert.match(source, /<label class="field checkbox-field" id="entity-quest-alone-field" hidden><input type="checkbox" name="countsAlone"/, "and whether a part counts as an active quest of its own is the author's call");
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("\nfunction deepClone"));
  assert.match(sample, /id: "q-winter"[^}]*countsAlone: true/, "and the demo shows both sides of that choice");
  assert.match(source, /migrated\.schemaVersion=16;/);
});

test("a quest never becomes a node, but carrying one shows on the character and the handing over shows on the graph", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /derived\.quests\.filter\(run=>run\.status==="active"\)\.forEach\(run=>run\.holders\.forEach/, "who is carrying what, right now");
  assert.match(body, /\.\.\.\(derived\.quests\.find\(run=>run\.quest===questAction\.source\)\?\.holders\|\|\[\]\)/, "only an issue names who it goes to; everything after belongs to whoever holds it");
  assert.match(body, /straightEdge\(issuer,holder,`edge \$\{tone\} newly-revealed-edge`,issuer,holder\)/, "the handing over is drawn from issuer to holder, for that beat only");
  assert.match(body, /if\(questBeat&&\["quest_issue","quest_end"\]\.includes\(questBeat\.type\)&&questBeat\.action!=="withdraw"\)/, "and a settling is drawn too, so an ending is seen happening");
  assert.match(body, /if\(held\.length&&selectedId===item\.id\)\{/, "the count shows on the character being looked at, not painted on everyone for ever");
  assert.match(body, /questPulses\.push\(\{el:pulse,from:settling\?holder:issuer,to:settling\?issuer:holder/, "the issuing is a mote running from the system that set it to whoever took it — and a settling runs back");
  assert.match(functionBody("stepQuestPulses"), /arrival=Math\.max\(0,\(progress-\.72\)\/\.28\)/, "flaring as it lands, then gone");
  assert.match(body, /questNotice=\{y:r\+27,tone:settled\?/, "and the notice sits under the node, clear of the name above it");
  assert.match(source, /const kind=entity\(id\)\?\.kind;if\(kind==="system"\|\|kind==="quest"\)return false;/, "the quest itself is still never a node");
  assert.match(styleSource, /\.quest-issue-edge \{ fill: none; stroke: #ffb347;/);
  assert.match(styleSource, /\.quest-notice\.quest-failed \{ fill: #ef8b92; \}/);
});

test("a quest is a record with a run of its own: issued, inched forward chapter by chapter, and settled", () => {
  assert.match(source, /<option value="quest_issue">Quest is issued<\/option><option value="quest_update">Quest update, hint, remark, or notification<\/option><option value="quest_progress">Quest progress changes<\/option><option value="quest_end">Quest completed, failed, or abandoned<\/option><option value="quest_part">Quest is part of a larger quest<\/option><option value="quest_contribution">Quest contribution and share of the reward<\/option>/);
  assert.match(source, /<option value="quest">Quest<\/option>/, "and a quest is its own kind of identity, with its own terms");
  const derived = functionBody("derive");
  assert.match(derived, /if\(String\(event\.type\)\.startsWith\("quest_"\)&&source\?\.kind==="quest"\)/);
  assert.match(derived, /run\.status=outcome==="fail"\?"failed":outcome==="abandon"\?"abandoned":"complete"/);
  assert.match(derived, /if\(!run\.explicitProgress&&kids\.length\)run\.progress=Math\.round\(total\/kids\.length\)/, "a chain with no figure of its own reads as how far through its parts it is");
  assert.match(derived, /if\(questRuns\.has\(link\.child\)&&!questRuns\.has\(link\.parent\)\)questRun\(link\.parent\)/, "and a larger quest whose first part is issued still gets a header");
  assert.match(functionBody("renderQuests"), /active=roots\.filter\(run=>run\.status==="active"\)/, "a settled quest drops out of the active list rather than crowding it");
  assert.match(functionBody("renderQuests"), /settled=roots\.filter\(run=>run\.status!=="active"\)\.sort\(\(a,b\)=>\(b\.to\|\|0\)-\(a\.to\|\|0\)\)/, "most recently settled first");
  assert.match(functionBody("questCardHtml"), /style="--quest-progress:\$\{run\.progress\}%"/, "the card is filled by how far along the quest is");
  assert.match(functionBody("questCardHtml"), /data-quest-chain="\$\{escapeHtml\(run\.quest\)\}"/, "and a larger quest opens and closes to show its parts");
  assert.match(styleSource, /\.quest-fill \{ position: absolute; inset: 0 auto 0 0; width: var\(--quest-progress,0%\)/);
  assert.match(source, /const kind=entity\(id\)\?\.kind;if\(kind==="system"\|\|kind==="quest"\)return false;/, "quests never become graph nodes");
  assert.match(source, /if\(knownIds\.has\(item\.id\)&&item\.kind!=="quest"\)/, "nor graph search results");
});

test("a quest carries the terms the story states — and any of them may be missing", () => {
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("\nfunction deepClone"));
  assert.match(sample, /id: "q-hearth", kind: "quest", issuer: "inn-system"[^}]*questBadge: "World"[^}]*timeLimit:[^}]*achievements:[^}]*failure:/, "one quest states most of its terms up front");
  assert.match(sample, /id: "q-ledger", kind: "quest", issuer: "inn-system", name: "Balance the Winter Ledger", intro: 30, timeLimit: "Before the spring audit", description:/, "and another states almost none");
  assert.match(sample, /type: "quest_part", source: "q-stock", target: "q-hearth"/);
  assert.match(sample, /type: "quest_progress", source: "q-winter", progress: 72/);
  assert.match(sample, /type: "quest_end", source: "q-envoy", action: "fail"/);
  assert.match(source, /if\(kind==="quest"&&!gradeIsValid\(form\.get\("rating"\)\)\)/, "the mission's own rating is checked the same way a system grade is");
  assert.match(source, /if\(!percent\|\|!Number\.isFinite\(Number\(percent\)\)\|\|Number\(percent\)<0\|\|Number\(percent\)>100\)/, "and progress has to be a percentage");
  assert.match(source, /migrated\.schemaVersion=14;/, "readers already holding the demo are brought along");
  assert.match(source, /if\(event\.type==="quest_chain"\)event\.type="quest_part";/, "and anything already recorded under the old wording is renamed");
});

test("every action that offers a second identity or a free-text value actually keeps it — the system and quest actions were reading both and dropping them", () => {
  assert.match(source, /if\(\["awareness","meeting","relationship","membership","identity_parent","system_host","system_parent","system_merge","part_of","quest_part","quest_contribution","quest_issue"\]\.includes\(type\)\|\|\(type==="note"&&target\)\)record\.target=target\?\.id;/);
  assert.match(source, /"residency","system_host","system_location","system_end","quest_end","quest_contribution"\]\.includes\(type\)&&value\)record\.value=/);
  assert.match(source, /showsSystemValue=\["system_host","system_location","system_end","departure"\]\.includes\(type\)/, "and a destroyed system, or anybody taken off the graph, can be given its reason");
});

test("a story that settles hundreds of quests does not build hundreds of cards", () => {
  const body = functionBody("renderQuests");
  assert.match(source, /const QUEST_PAGE=10;/);
  assert.match(body, /settledShown=questSettledOpen\?settled\.slice\(0,QUEST_PAGE\+questPageSettled\):\[\]/, "settled cards are not even built until the group is opened");
  assert.match(body, /shown=list\.slice\(0,QUEST_PAGE\+\(questPageActive\|\|0\)\),rest=list\.length-shown\.length/, "and each issuer's own list is paged the same way");
  assert.match(body, /id="more-settled-quests">Show \$\{Math\.min\(settledRest,QUEST_PAGE\)\} older · \$\{settledRest\} left/, "and the rest arrive a page at a time, with the count in plain sight");
  assert.match(body, /const activeTotal=derived\.quests\.filter\(run=>run\.status==="active"&&\(!parentOf\.has\(run\.quest\)\|\|entity\(run\.quest\)\?\.countsAlone===true\)\)\.length;/, "a part counts with the quest it belongs to unless the story treats it as its own");
  assert.match(body, /questPageSettled=0;renderQuests\(\)/, "closing the group forgets how far it was paged");
});

test("one character's connection history is headed by chapter and paged, since a long story gives them hundreds", () => {
  const body = functionBody("renderEvents");
  assert.match(source, /const SELECTION_EVENT_PAGE=30;/);
  assert.match(body, /if\(lastEventSelection!==selectedId\)\{lastEventSelection=selectedId;selectionEventPage=SELECTION_EVENT_PAGE;\}/, "paging through one character does not carry to the next");
  assert.match(body, /newestFirst=actions\.slice\(\)\.reverse\(\),shown=newestFirst\.slice\(0,selectionEventPage\)/);
  assert.match(body, /rows\.push\(`<li class="event-chapter-heading"><span>Chapter \$\{heading\}<\/span><small>\$\{count\} action/);
  assert.match(body, /id="more-connected-events">Show \$\{Math\.min\(rest,SELECTION_EVENT_PAGE\)\} earlier/);
});

test("selecting someone fills the bar with that one's turning points and nobody else's", () => {
  const body = functionBody("renderTimelineMarkers");
  assert.match(source, /const MAJOR_EVENT_TYPES = new Set\(\["appearance","corpse_appearance","cultivation","status","display_name","identity_parent","relationship","membership","system_host","system_rank","quest_end"\]\);/);
  assert.match(body, /if\(selectedId&&chapterGroups\.length\)\{/);
  assert.match(body, /filter\(entry=>MAJOR_EVENT_TYPES\.has\(entry\.event\.type\)&&eventInvolves\(entry\.event,selectedId\)\)/, "only that person's, and only the ones that turn something");
  assert.match(body, /if\(!byChapter\.has\(entry\.event\.chapter\)\)byChapter\.set/, "a chapter where four things turned is still one place on the bar");
  assert.match(body, /const bins=binTimelineUnits\(units,fit\.budget\)/, "and one person can still turn more often than the track can hold");
  assert.match(body, /\$\("#event-position"\)\.textContent=`\$\{stateName\(currentDerived\(\),selectedId\)\|\|chosen\?\.name\|\|"Selected"\} · \$\{milestones\.length\} turning point/);
  assert.match(styleSource, /\.main-timeline-mark\.milestone-mark\{border-radius:2px;transform:translate\(-50%,-50%\) rotate\(45deg\)/, "a diamond, so it never reads as a chapter");
});

test("the two-stage mark sizing still governs one person's turning points", () => {
  const layoutBody = functionBody("timelineMarkLayout");
  assert.match(layoutBody, /width=\$\("#timeline-marks"\)\?\.clientWidth\|\|520,per=count\?width\/count:width/, "how much room each mark gets is a question about the track's real width");
  assert.match(layoutBody, /if\(per>=7\)return \{mode:"dots",size:Math\.max\(5,Math\.min\(8,per-5\)\)\};/, "marks shrink before they are given up");
  assert.match(functionBody("binTimelineUnits"), /const perBin=Math\.ceil\(units\.length\/Math\.max\(1,budget\)\)/);
});

test("a quest that is part of a larger one is still findable — it was being hidden inside it", () => {
  const body = functionBody("questCardHtml");
  assert.match(source, /const expandedQuests=new Set\(\),foldedQuestChains=new Set\(\);/);
  assert.match(body, /partsOpen=!foldedQuestChains\.has\(run\.quest\)/, "parts show by default; folding one away is the deliberate act");
  assert.match(functionBody("renderQuests"), /if\(foldedQuestChains\.has\(id\)\)foldedQuestChains\.delete\(id\);else foldedQuestChains\.add\(id\)/);
});

test("a quest's actions belong to whoever issued it, so the system that hands them out carries them in its own history", () => {
  assert.match(functionBody("eventInvolves"), /return String\(event\.type\)\.startsWith\("quest_"\) && entity\(event\.source\)\?\.issuer === id;/);
  assert.match(source, /<label class="field" id="entity-quest-issuer-field" hidden><span>Issued by \(optional\)<\/span>/);
  assert.match(source, /issuer:kind==="quest"\?\(resolveEntity\(String\(form\.get\("issuer"\)\|\|""\)\)\?\.id\|\|undefined\):undefined/);
  assert.match(functionBody("questCardHtml"), /item\.issuer\?\{label:"Issued by",value:stateName\(derived,item\.issuer\)/, "and the card says who it came from");
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("\nfunction deepClone"));
  assert.match(sample, /id: "q-anomaly", kind: "quest", issuer: "warden-system"/, "the demo has two systems handing out different quests");
  assert.match(source, /migrated\.schemaVersion=15;/, "stored demos pick the issuers up");
});

test("a quest's reward is usually only named once it is finished, and it is scaled to how the host performed", () => {
  const derived = functionBody("derive");
  assert.match(derived, /if\(event\.rewards\?\.length\)run\.rewards=event\.rewards;/, "a quest can pay several things at once");
  assert.match(derived, /if\(event\.performance\)run\.performance=event\.performance;/);
  assert.match(derived, /if\(event\.value\)run\.reward=event\.value;/);
  assert.match(functionBody("questCardHtml"), /rewardText=rewardList\.length\?rewardList\.join\(" · "\):run\.reward\|\|\(settled\?"":"Told on completion"\)/, "so the card says the reward is still to come rather than showing none");
  assert.match(functionBody("questCardHtml"), /rank=item\.rating\|\|""/, "the rank on the card is the mission's rating — a reward has none");
  assert.match(functionBody("questCardHtml"), /rank\?`<span class="quest-rank">\$\{escapeHtml\(rank\)\}<\/span>`:""/, "the rank is written as the story writes it, with nothing bolted on the front");
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("\nfunction deepClone"));
  assert.match(sample, /type: "quest_end", source: "q-anomaly", action: "complete", rewards: \["Realm Seed", "Warden rank raised to Destiny", "3,000 contribution points"\], performance: "SSS\+"/, "several rewards at once, one of which happens to be a rank");
  assert.match(source, /const SPECIAL_GRADES = \["destiny","fate","divine","oblivion","death","spirit","life","chaos"\];/, "the named ranks above the letters all count as ranks");
});

test("a quest's own terms can grow as the story turns — an added objective is not a second quest", () => {
  assert.match(functionBody("derive"), /if\(event\.type==="quest_update"\)run\.updates\.push\(\{chapter:event\.chapter,order:event\.order\|\|0,kind:"note",noteKind:event\.value\|\|"Update"/);
  assert.match(source, /<option value="Update">Quest update<\/option><option value="Hint">Quest hint<\/option><option value="Remark">Remark<\/option><option value="Notification">New notification<\/option><option value="Objective">Added objective<\/option>/);
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("\nfunction deepClone"));
  ["Remark","Update","Hint","Objective","Notification"].forEach(kind=>assert.match(sample, new RegExp(`type: "quest_update", source: "q-anomaly", value: "${kind}"`), `the demo shows a ${kind.toLowerCase()}`));
  assert.match(styleSource, /\.quest-updates li\.note-hint \.quest-update-text \{ color: #9fd8ff; \}/);
});

test("a joint quest is worked by more than one person and paid by contribution, which need not be equal", () => {
  assert.match(functionBody("derive"), /\[event\.target,\.\.\.\(event\.characters\|\|\[\]\)\]\.filter\(Boolean\)\.forEach\(id=>\{if\(states\.get\(id\)\?\.kind==="character"&&!run\.holders\.includes\(id\)\)run\.holders\.push\(id\);\}\)/);
  assert.match(functionBody("derive"), /if\(event\.type==="quest_contribution"&&states\.get\(event\.target\)\?\.kind==="character"\)/);
  assert.match(functionBody("questCardHtml"), /joint=run\.holders\.length>1/);
  assert.match(functionBody("questCardHtml"), /joint\?'<span class="quest-joint">Joint<\/span>':""/);
  assert.match(functionBody("questCardHtml"), /run\.contributions\.length\?`<dl class="quest-facts quest-shares">/, "each contributor's share and reward is listed separately");
  const sample = source.slice(source.indexOf("const sampleData"), source.indexOf("\nfunction deepClone"));
  assert.match(sample, /type: "quest_issue", source: "q-caravan", target: "lex", characters: \["lex","vane"\]/);
  assert.match(sample, /type: "quest_contribution", source: "q-caravan", target: "lex", value: "Held the rear against the frost", rewards: \["Frostbound Cloak", "600 contribution points"\], performance: "A\+"/);
  assert.match(sample, /type: "quest_contribution", source: "q-caravan", target: "vane", value: "Broke the road ahead", rewards: \["300 contribution points"\], performance: "B\+"/);
});

test("a rank change is visible when it happens: the system comes up for its own action even with no host selected, and says which way it moved", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /const systemAction=beatEvents\.find\(event=>String\(event\.type\)\.startsWith\("system_"\)\),\s*actionSystem=systemAction\?\[systemAction\.source,systemAction\.target\]\.find\(id=>entity\(id\)\?\.kind==="system"\):null/, "a system acting inside a combined moment still comes up for it");
  assert.match(body, /if\(actionSystem\)\{queue\.push\(actionSystem\);focusSystems\.add\(actionSystem\);\}/);
  assert.match(body, /\(retired\.has\(id\)&&id!==actionSystem\)/, "a system destroyed by the very action being played is still drawn for that beat");
  assert.match(body, /moves\.push\(`\$\{rankWord\(state\.previousGrade\)\} → \$\{rankWord\(state\.grade\)\}`\)/);
  assert.match(body, /moves\.push\(`authority \$\{rankWord\(state\.previousAuthority\)\} → \$\{rankWord\(state\.authority\)\}`\)/);
  assert.match(body, /rankLabel=\{text:moves\.join\(" · "\),y:r\+\(Number\.isFinite\(now\)\?26:19\),tone:fell\?"rank-fell":"rank-rose"\}/, "the movement is written under the diamond, clear of the system's own name above it");
  assert.match(body, /if\(rankLabel\)\{const moved=svgEl\("text",\{x:0,y:rankLabel\.y,class:`system-rank-label \$\{rankLabel\.tone\}`\}\);.*labelGroup\.appendChild\(moved\);\}/, "and it sits in the label layer, where nothing else can be drawn over it");
  assert.match(body, /const box=\(entry\.tall\?entry\.group:entry\.text\)\.getBBox\(\)/, "reserving the whole strip so no other name is placed across it");
  assert.match(styleSource, /\.system-rank-label\.rank-rose \{ fill: #8de7b0; \}/);
  assert.match(styleSource, /\.system-authority-text \{ fill: #d9c2ff/, "the number has its own pip under the diamond");
});

test("a character's panel and profile name whichever ladder they are on, rather than always saying cultivation", () => {
  assert.match(source, /!unrevealed&&state\.realm!=="Unrevealed"\?\{label:trackName\(state\.track\),value:/);
  assert.match(source, /profileSection\("profile-cultivation",`\$\{trackName\(state\.track\)\} & abilities`/);
});

test("a failed migration keeps the reader's own story rather than silently replacing it with the demo", () => {
  const body = functionBody("loadLocalData");
  assert.match(body, /let stored = null;/);
  assert.match(body, /catch \(error\) \{ console\.error\("Story data could not be brought up to date; keeping it as it was\.", error\); return stored \|\| deepClone\(sampleData\); \}/);
});

function rollSandbox(dataValue) {
  const ctx = { data: dataValue };
  vm.createContext(ctx);
  vm.runInContext([
    functionBody("validChapter"),
    functionBody("entity"),
    functionBody("autoChapterRoll"),
    functionBody("rollFixes"),
    functionBody("chapterRoll"),
    functionBody("correctRoll"),
  ].join("\n"), ctx);
  return ctx;
}

const rollStory = () => ({
  entities: [
    { id: "velma", kind: "character", name: "Velma" },
    { id: "lex", kind: "character", name: "Lex" },
    { id: "hozarth", kind: "location", name: "Hozarth" }
  ],
  events: [
    { chapter: 2, type: "conversation", source: "lex", characters: ["lex", "velma"] },
    { chapter: 3, type: "movement", source: "lex", mentions: ["hozarth"] },
    { chapter: 4, type: "appearance", source: "velma" },
    { chapter: 4, type: "note", source: "lex", mentions: ["velma"] },
    { chapter: 9, type: "mention", source: "hozarth" },
    { chapter: 0, type: "note", source: "velma" }
  ]
});

test("a chapter roll is read out of the actions: being in a chapter, and being only spoken of in one", () => {
  const ctx = rollSandbox(rollStory());
  const roll = id => JSON.parse(vm.runInContext(`JSON.stringify(chapterRoll(${JSON.stringify(id)}))`, ctx));
  assert.deepEqual(roll("velma"), { appeared: [2, 4], mentioned: [] }, "chapter 4 speaks of her and has her in it, so it counts as her being there");
  assert.deepEqual(roll("hozarth"), { appeared: [], mentioned: [3, 9] }, "a place nobody goes to is still spoken of, and a mention action counts for its own subject");
  assert.deepEqual(roll("lex"), { appeared: [2, 3, 4], mentioned: [] });
  assert.deepEqual(roll("nobody"), { appeared: [], mentioned: [] }, "somebody with no actions has an empty roll rather than an error");
  assert.equal(roll("velma").appeared.includes(0), false, "chapter nought is not a chapter");
});

test("correcting a chapter roll is kept as a correction, so later actions still feed in", () => {
  const story = rollStory(), ctx = rollSandbox(story);
  const roll = id => JSON.parse(vm.runInContext(`JSON.stringify(chapterRoll(${JSON.stringify(id)}))`, ctx));
  const fix = (id, kind, chapter, wanted) => vm.runInContext(`correctRoll(${JSON.stringify(id)},${JSON.stringify(kind)},${JSON.stringify(chapter)},${wanted})`, ctx);

  assert.equal(fix("velma", "appeared", 2, false), true);
  assert.deepEqual(roll("velma").appeared, [4], "a chapter the reading got wrong can be taken off");
  assert.equal(JSON.stringify(story.entities[0].roll), '{"appeared":{"remove":[2]}}', "and it is stored as the removal it is, not as a copy of the list");

  assert.equal(fix("velma", "mentioned", 7, true), true);
  assert.deepEqual(roll("velma").mentioned, [7], "a chapter no action mentions can be added by hand");
  assert.equal(JSON.stringify(story.entities[0].roll.mentioned), '{"add":[7]}');

  story.events.push({ chapter: 12, type: "cultivation", source: "velma" });
  assert.deepEqual(roll("velma").appeared, [4, 12], "a chapter written after the correction still feeds in");

  assert.equal(fix("velma", "appeared", 2, true), true);
  assert.equal(story.entities[0].roll.appeared, undefined, "putting a chapter back clears the correction rather than leaving a contrary one");
  assert.deepEqual(roll("velma").appeared, [2, 4, 12]);

  assert.equal(fix("velma", "appeared", "not a chapter", true), false, "a chapter number that is not one is refused");
  assert.equal(fix("nobody", "appeared", 3, true), false);
  assert.equal(fix("velma", "invented", 3, true), false, "and there are only the two lists");
});

test("the editor can correct where somebody turns up, chapter by chapter", () => {
  assert.match(source, /<section id="roll-card" class="admin-card">/);
  assert.match(source, /<input id="roll-entity" list="admin-entity-options"/, "any identity, by any name the story gave it");
  const body = functionBody("renderRollEditor");
  assert.match(body, /body\.innerHTML=`<div class="roll-groups">\$\{rollKinds\.map/);
  assert.match(body, /body\.querySelectorAll\("\.roll-drop"\)\.forEach\(button=>button\.onclick=\(\)=>change\(button\.dataset\.kind,button\.dataset\.chapter,false\)\)/, "a chapter comes off with the × on its own chip");
  assert.match(body, /body\.querySelectorAll\("\.roll-restore"\)\.forEach\(button=>button\.onclick=\(\)=>change\(button\.dataset\.kind,button\.dataset\.chapter,true\)\)/, "and one taken off by hand can be put back");
  assert.match(body, /if\(!correctRoll\(item\.id,kind,chapter,wanted\)\)\{toast\("That is not a chapter number"\);return;\}/);
  assert.match(body, /saveData\(\);renderAll\(\);/, "a correction is saved as soon as it is made");
  assert.match(functionBody("rollGroupHtml"), /setAside=remove\.filter\(chapter=>autoChapterRoll\(id\)\[kind\]\.includes\(chapter\)\)/, "what was taken off is shown, so a slip is never a dead end");
  assert.match(functionBody("renderAdmin"), /renderLexiconEditor\(\);renderRollEditor\(\);/);
  assert.match(styleSource, /\.roll-chip\{display:inline-flex/);
});

test("asking for a chapter list is answered with chapters, and one of them takes the reader there", () => {
  const chapters = functionBody("searchChapters");
  assert.match(chapters, /const read=readEntityValue\(roll\.value\),key=read\.id\|\|`\?\$\{roll\.value\.toLowerCase\(\)\}`/);
  assert.match(chapters, /roll\.kinds\.forEach\(kind=>wanted\.get\(key\)\.kinds\.add\(kind\)\)/, "appears: and mentioned: for the same person answer as one list");
  const jump = functionBody("jumpToChapter");
  assert.match(jump, /if\(volume&&volume\.id!==activeVolume\)\{activeVolume=volume\.id;/, "a chapter in another volume takes the reader to that volume first");
  assert.match(jump, /const reached=volumeActions\(\)\.reduce\(\(found,event,index\)=>event\.chapter<=number\?index:found,-1\)/, "and the whole chapter is played, not just its first line");
  const panel = functionBody("renderSearchResults");
  assert.match(panel, /data-search-chapter="\$\{row\.chapter\}"/);
  assert.match(panel, /panel\.querySelectorAll\("\[data-search-chapter\]"\)\.forEach\(button=>button\.onclick=\(\)=>\{closeSearch\(\);jumpToChapter\(button\.dataset\.searchChapter\);\}\)/);
  assert.match(panel, /if\(!roll\.id\)\{if\(!suggestions\.some\(item=>item\.kind==="value"\)\)/, "a half-typed name is being written, not a name nobody has");
  assert.match(functionBody("searchActions"), /if\(!query\.filters\.length&&!query\.words\.length\)return \{entries:\[\],loose:false\};/, "asking only for chapters never lists every action in the volume");
  assert.match(styleSource, /\.search-chapter\.roll-mentioned\{/);
});

test("a half-written search says what it could be, and a finished filter becomes a block above the box", () => {
  const ctx = searchSandbox({ entities: [
    { id: "velma", kind: "character", name: "Velma" },
    { id: "inn", kind: "location", name: "Midnight Inn" },
    { id: "hunt", kind: "quest", name: "The Hunt" }
  ], events: [{ chapter: 1, type: "quest_end", source: "hunt" }] });
  vm.runInContext([
    constLine("SEARCH_FIELD_HELP"),
    constLine("SEARCH_FIELD_NAME"),
    constLine("SEARCH_FIELD_NOTE"),
    functionBody("suggestFields"),
    functionBody("suggestValues"),
  ].join("\n"), ctx);
  const fields = fragment => JSON.parse(vm.runInContext(`JSON.stringify(suggestFields(${JSON.stringify(fragment)}).map(item=>item.alias))`, ctx));
  assert.deepEqual(fields("ment"), ["mentioned"], "three spellings of the same question offer it once");
  assert.deepEqual(fields("appea"), ["appears"]);
  assert.deepEqual(fields("ch"), ["chapter", "chapters"], "the two that start alike are both offered");
  assert.deepEqual(fields("zz"), []);
  const values = (field, fragment) => JSON.parse(vm.runInContext(`JSON.stringify(suggestValues(${JSON.stringify(field)},${JSON.stringify(fragment)}).map(item=>item.value))`, ctx));
  assert.deepEqual(values("roll_mentioned", "vel"), ["Velma"], "once the field is written, the story's own names are offered");
  assert.deepEqual(values("roll_mentioned", "Velma"), ["Velma"], "a name written out in full is still offered, so return turns it into a block");
  assert.deepEqual(values("at", ""), ["Midnight Inn"], "where something happens is a place, so only places are offered");
  assert.deepEqual(values("quest", ""), ["The Hunt"], "and a quest is offered only where a quest belongs");
  assert.deepEqual(values("type", "quest"), ["quest end"], "the kinds of change are read off the story rather than listed by hand");
  assert.deepEqual(values("chapter", ""), [], "a chapter number is nobody's name");

  assert.match(source, /<div class="search-chips" id="search-chips" hidden><\/div>/);
  // Without a named control the label adopts its first labelable descendant — which a block's ×
  // would become — and every click in the field would be forwarded to it.
  assert.match(source, /<label class="field search-field" for="search">/);
  const panel = functionBody("renderSearchResults");
  assert.match(panel, /if\(item\.kind==="field"\)searchInput\.value=`\$\{text\.slice\(0,item\.at\)\}\$\{item\.alias\}:`;/);
  assert.match(panel, /else\{searchChips\.push\(\{key:item\.key,value:item\.value\}\);searchInput\.value=text\.slice\(0,item\.at\)\.replace\(\/\\s\+\$\/,""\);\}/);
  assert.match(functionBody("searchQueryText"), /\[\.\.\.searchChips\.map\(chip=>`\$\{chip\.key\}:\$\{chip\.value\}`\),searchInput\.value\]\.join\(" "\)\.trim\(\)/, "the blocks and what is still being typed are one query");
  assert.match(source, /if\(event\.key==="Backspace"&&!searchInput\.value&&searchChips\.length\)\{event\.preventDefault\(\);searchChips\.pop\(\);/, "a block behaves like a block");
  assert.match(styleSource, /\.search-chip\{display:inline-flex/);
});

function branchSandbox() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext([
    functionBody("organizationBranches"),
    functionBody("branchOf"),
  ].join("\n"), ctx);
  return ctx;
}

test("a scene inside a group happens at one of its places: the branch it names, or the original", () => {
  const ctx = branchSandbox();
  const links = [
    { organization: "office", location: "chelsea", role: "Branch", from: 9 },
    { organization: "office", location: "new-york", role: "Building", from: 1 },
    { organization: "office", location: "unfinished", role: "Branch", from: 12, pending: true },
    { organization: "guild", location: "hozath", role: "Hall", from: 3 }
  ];
  const branch = event => vm.runInContext(`branchOf(${JSON.stringify(event)},${JSON.stringify(links)})`, ctx);
  assert.equal(branch({ location: "office" }), "new-york", "naming no branch means the original one — the first place it opened, not the first written down");
  assert.equal(branch({ location: "office", branch: "chelsea" }), "chelsea", "and naming one narrows it to that one");
  assert.equal(branch({ location: "office", branch: "unfinished" }), "new-york", "a branch still being established is not somewhere anything can happen yet");
  assert.equal(branch({ location: "guild" }), "hozath", "one place and one place only is that group's original");
  assert.equal(branch({ location: "nowhere" }), null, "a group with no place of its own resolves to no place at all");
  assert.equal(branch({}), null);
});

test("where something happened takes a group as readily as a place, and says which branch of it", () => {
  const body = functionBody("buildEventRecord");
  assert.match(body, /if\(location&&!\["location","organization"\]\.includes\(location\.kind\)\)\{toast\("Where this happened must be a place or an organization"\)/);
  assert.match(body, /if\(type==="organization_location"&&location&&location\.kind!=="location"\)\{toast\("A branch stands at a place, not at another organization"\)/, "the one thing a group cannot be is where another group has a branch");
  assert.match(body, /if\(branchText&&location\?\.kind!=="organization"\)\{toast\("A branch belongs to an organization/);
  assert.match(body, /if\(branch&&!organizationBranches\(location\.id,derive\(chapter\)\.organizationLocations\)\.some\(link=>link\.location===branch\.id\)\)/, "and only somewhere that group is actually based by then");
  assert.match(body, /if\(branch\)record\.branch=branch\.id;/);
  assert.match(source, /<label class="field" id="event-branch-field" hidden><span>Which branch of it \(optional\)<\/span>/);
  assert.match(source, /\$\("#location-options"\)\.innerHTML=data\.entities\.filter\(item=>\["location","organization"\]\.includes\(item\.kind\)\)/, "so a group is offered by name where a place would be");
  const field = functionBody("updateBranchField");
  assert.match(field, /isGroup=where\?\.kind==="organization"&&!placeOnly/, "the question only exists once the where is a group");
  assert.match(field, /if\(!isGroup\)\{form\.elements\.branch\.value="";return;\}/, "and clearing the group clears the answer with it");
  assert.match(field, /const branches=organizationBranches\(where\.id,derive\(validChapter\(form\.elements\.chapter\.value\)\|\|currentChapter\)\.organizationLocations\)/, "offering only the places that group has by that chapter");
  assert.match(functionBody("actionEffectProblem"), /if\(event\.branch&&kind\(event\.location\)!=="organization"\)return "a branch needs its organization named as where this happened"/);
});

test("a group as the where lights the group, and only the branch the action means", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /const group=entity\(event\.location\)\?\.kind==="organization"\?entity\(event\.location\):null,branch=eventBranchId\(event,derived\),place=edgeLocationId\(event\.location\)/, "everyone in it is tied to the group itself, which is the where the action names");
  assert.match(body, /beatEvents\.some\(event=>event\.location===link\.organization&&eventBranchId\(event,derived\)===link\.location\)/, "and the branch it resolves to is the one whose line lights up — the group's other branches stay quiet");
  assert.match(body, /\[event\.source,event\.target,event\.location,eventBranchId\(event,derived\),\.\.\.\(event\.characters\|\|\[\]\)\]/, "so the branch counts as part of what is happening");
  const derived = functionBody("derive");
  assert.match(derived, /if\(states\.get\(event\.location\)\?\.kind==="organization"&&!\['mention','membership','organization_location'\]\.includes\(event\.type\)\)\{/);
  assert.match(derived, /if\(branch\)locationCharacterIds\(event\)\.forEach\(character=>locationVisits\.push\(\{character,location:branch,/, "and the place itself records who was there, rather than the group holding it in the abstract");
  assert.match(functionBody("actionSubjectLine"), /event\.location\?`at \$\{name\(event\.location\)\}\$\{event\.branch\?` · \$\{name\(event\.branch\)\}`:""\}`:""/);
});

test("a place or a group can be spoken of long before the story ever shows it", () => {
  const fields = functionBody("updateEntityFormFields");
  assert.match(fields, /\$\("#entity-mentioned-field"\)\.hidden=isQuestKind\(kind\);/, "everything but a quest can be spoken of first");
  assert.match(fields, /\$\("#entity-mentioned-label"\)\.textContent=isCharacter\?"First mentioned chapter \(optional\)":"First spoken-of chapter \(optional\)"/);
  assert.match(fields, /form\.elements\.appeared\.required=isQuest;/, "so an introduction chapter is no longer the only way in");
  assert.match(source, /if\(kind!=="quest"&&!mentioned&&!appeared\)\{toast\(kind==="character"\?"Enter either a first mention or a first appearance":/, "though one of the two is still needed");
  assert.match(source, /mentioned:kind==="quest"\?null:mentioned,appeared:kind==="quest"\?null:appeared,intro:appeared\|\|mentioned,/);
  assert.match(source, /if\(mentioned\)\{const sameMentionChapter=previousMention\?\.chapter===mentioned,mentionText=`\$\{name\} is mentioned for the first time\.`/, "and it gets a row of its own, exactly as a person does");
  assert.match(source, /if\(!appeared\)\{if\(introEvent\)data\.events=data\.events\.filter\(storyEvent=>storyEvent\.id!==introEvent\.id\);\}/, "clearing the introduction chapter takes the introduction back off the graph");

  // The two readings of "has it appeared yet" have to agree, or a place would flicker between
  // introduced and merely spoken of depending on which path drew it.
  assert.match(functionBody("firstAppearance"), /\(\["appearance","corpse_appearance"\]\.includes\(event\.type\)\|\|event\.identityIntro===true\)/);
  assert.match(functionBody("firstAppearance"), /declared=item&&item\.kind!=="character"&&!validChapter\(item\.mentioned\)\?item\.intro:undefined/, "one written down before any row existed for it still counts as introduced");
  assert.match(functionBody("derive"), /if\(event\.identityIntro===true&&source\)source\.appeared=source\.appeared===null\?event\.chapter:Math\.min\(source\.appeared,event\.chapter\)/);
  assert.match(functionBody("renderGraph"), /mentionedOnly=item\.kind!=="quest"&&state\.mentioned!==null&&\(state\.appeared===null\|\|state\.appeared>currentChapter\)/);
  assert.match(functionBody("syncPresenceFromEvents"), /if\(!item\|\|item\.kind==="quest"\)return;/);
  assert.match(styleSource, /\.node\.mentioned-only \.org-shape,\.node\.mentioned-only \.location-glyph,\.node\.mentioned-only \.system-shape\{stroke-dasharray:5 5/);
});

test("somebody can travel to a group, and the graph works out which of its places that means", () => {
  const record = functionBody("buildEventRecord");
  assert.doesNotMatch(record, /if\(\["movement","residency"/, "going to the office is an ordinary thing to write");
  assert.match(record, /if\(type==="organization_location"&&location&&location\.kind!=="location"\)/, "though a branch still stands at a place");
  assert.match(functionBody("actionEffectProblem"), /if\(type==="movement"\)return needs\(kind\(event\.source\)==="character"&&\["location","organization"\]\.includes\(kind\(event\.location\)\),"travel needs a character and somewhere to go"\)/);
  const derived = functionBody("derive");
  assert.match(derived, /if\(event\.type==="movement"\)locationCharacterIds\(event\)\.forEach\(character=>locations\.set\(character,\{character,location:branch\|\|event\.location,organization:event\.location,/, "where they now stand is the branch; the group they went to is kept beside it so both can be said");
  assert.match(functionBody("renderGraph"), /return where==="organization"\|\|event\.type!=="movement";/, "and a move into a group is joined to the group as well as to the place");
});

test("a group's branch comes out of hiding, so the reader is told New York rather than just Earth", () => {
  const body = functionBody("eventPodIds");
  assert.match(body, /flatMap\(event=>\[event\.location,eventBranchId\(event,derived\),event\.type==="location_parent"\?event\.source:null\]\)/, "the branch an action resolves to is popped out of whatever it is folded inside");
  assert.match(body, /\.filter\(id=>view\.present\.has\(id\)&&!view\.rendered\.has\(id\)&&view\.anchorOf\.get\(id\)\)/, "only when it is genuinely hidden — a place already on the graph is left where it is");
  assert.match(functionBody("syncPodTransitions"), /const podIds=eventPodIds\(view,beatEvents,derived\)/);
  // Popped out for an action, it carries the same ring as anybody standing there.
  assert.match(functionBody("renderLocationPods"), /if\(liveIds\.has\(id\)&&!retiring\)shell\.append\(svgEl\("circle",\{cx:0,cy:0,r:32,class:"action-focus-ring"\}\)/);
  const line = functionBody("eventPlaceLine");
  assert.match(line, /if\(where\.kind!=="organization"\)return where\.name;/);
  assert.match(line, /return branch\?`\$\{where\.name\} · \$\{entity\(branch\)\?\.name\|\|branch\}`:where\.name;/, "and it is said in words too, not only drawn");
  assert.match(source, /<small>· \$\{escapeHtml\(eventPlaceLine\(event\)\)\}<\/small>/);
});

test("somebody spoken of in an action is part of it, marked as told about rather than as present", () => {
  const body = functionBody("renderGraph");
  assert.match(body, /const spokenIds=new Set\(\[\.\.\.beatEvents,\.\.\.holdingEvents\]\.flatMap\(event=>event\.mentions\|\|\[\]\)\.filter\(Boolean\)\.map\(edgeLocationId\)\.filter\(id=>!activeIds\.has\(id\)\)\)/, "somebody both in it and spoken of in it is simply in it");
  assert.match(body, /eventSpoken=spokenIds\.has\(item\.id\),/);
  assert.match(body, /\$\{eventSpoken\?" event-spoken-node":""\}/);
  assert.match(body, /"aria-label":eventSpoken\?`\$\{shownName\}, spoken of here`:/, "and a reader who cannot see the ring is told the same thing");
  assert.match(body, /if\(eventActive\|\|eventSpoken\)\{const ringR=\(physics\.radii\.get\(item\.id\)\|\|26\)\+7,ringClass=`action-focus-ring\$\{eventSpoken\?" spoken-focus-ring":""\}`/);
  assert.match(body, /const inPlay=new Set\(\[\.\.\.activeIds,\.\.\.spokenIds\]\)/, "the reference line gets the same room to be seen by as any other");

  // Being talked about is not being there, so it is never dressed up as a presence.
  assert.match(styleSource, /\.graph-viewport\.has-action-focus \.node:not\(\.event-active-node\):not\(\.event-spoken-node\)\{/, "it stops being dimmed away");
  assert.match(styleSource, /\.spoken-focus-ring\{stroke:#c4a6ff!important;stroke-width:1\.9;stroke-dasharray:3 5\}/, "and its ring is the colour of the spoken-of line, and broken");
  assert.match(styleSource, /\.node\.event-spoken-node\{opacity:1!important;animation:spoken-node-breathe/);
  assert.match(styleSource, /\.edge\.mention-edge\{stroke:#c4a6ff/, "the same colour the line has always been");
});

test("a group can be a place in its own right — its own grounds, its own rooms — and still stand at branches elsewhere", () => {
  // Three different relations, three different meanings, and a group can carry all of them at once.
  assert.match(source, /if\(event\.type==="location_parent"&&source\?\.kind==="location"&&\["location","organization"\]\.includes\(states\.get\(event\.location\)\?\.kind\)\)/, "places nest inside it");
  assert.match(source, /if\(event\.type==="organization_location"&&source\?\.kind==="organization"&&states\.get\(event\.location\)\?\.kind==="location"\)/, "while its branches still say where it stands in the world");
  assert.match(source, /if\(event\.type==="residency"&&source\?\.kind==="character"&&\["location","organization"\]\.includes\(states\.get\(event\.location\)\?\.kind\)\)/, "and people are based at it");

  assert.match(functionBody("holdsPlaces"), /return entity\(id\)\?\.kind==="organization"&&\(derived\?\.locationParents\|\|\[\]\)\.some\(link=>link\.parent===id&&!link\.pending\)/);
  const graph = functionBody("renderGraph");
  assert.match(graph, /openedLocation=\(\(item\.kind==="location"\|\|item\.kind==="organization"\)&&locView\.expanded\.has\(item\.id\)\)/, "and it opens and closes exactly as a place does");
  assert.match(graph, /if\(holds\)\{group\.append\(svgEl\("circle",\{cx:28,cy:-24,r:9\.5,class:"location-child-badge org-child-badge"\}\)\)?/, "wearing the count of what it holds, the way a place does");
  assert.match(graph, /group\.setAttribute\("aria-label",`\$\{shownName\}, contains \$\{holds\} place\$\{holds===1\?"":"s"\} — activate twice to open`\)/);
  assert.match(functionBody("nodeRadiusFor"), /if\(item\.kind==="organization"\)return view\?\.expanded\.has\(item\.id\)\?20:42;/, "so the layout reserves the right room for it either way");
  assert.match(styleSource, /\.org-open-halo\{fill:none;stroke:#8fa6c4/);
});

const INN_AS_PLACE = {
  entities: [
    { id: "inn", kind: "organization", name: "Midnight Inn" },
    { id: "lobby", kind: "location", locationType: "Room", name: "Lobby" },
    { id: "garden", kind: "location", locationType: "Room", name: "Back Garden" },
    { id: "earth", kind: "location", locationType: "Realm", name: "Earth" }
  ],
  parents: [{ child: "lobby", parent: "inn" }, { child: "garden", parent: "inn" }],
  visible: ["inn", "lobby", "garden", "earth"]
};

test("a drill tree does not care what kind of thing it is drilling, so a group holding places joins it whole", () => {
  const closed = locationView(INN_AS_PLACE);
  assert.deepEqual(closed.rendered, ["earth", "inn"], "closed, the group stands for everything inside it");
  assert.equal(closed.anchorOf.lobby, "inn", "so a room folded inside reports through the group");
  assert.equal(closed.parentOf.inn, null, "a group is never inside anything — where it stands is said by its branches, not by nesting");
  assert.deepEqual(closed.childrenOf.inn.sort(), ["garden", "lobby"]);

  const opened = locationView({ ...INN_AS_PLACE, expanded: ["inn"] });
  assert.deepEqual(opened.rendered, ["earth", "garden", "inn", "lobby"], "opened, its rooms are drawn in their own right");
  assert.equal(opened.anchorOf.lobby, "lobby");
  assert.deepEqual(opened.opened, ["inn"]);

  // A group with nothing inside it is not a place and never joins the tree.
  const plain = locationView({ entities: [{ id: "office", kind: "organization", name: "Lex's Office" }, { id: "earth", kind: "location", locationType: "Realm", name: "Earth" }], parents: [], visible: ["office", "earth"] });
  assert.deepEqual(plain.rendered, ["earth"]);
});

test("a place a group keeps is drawn as one, wearing the group's own shape around it", () => {
  assert.match(functionBody("heldByGroup"), /const link=\(derived\?\.locationParents\|\|\[\]\)\.find\(item=>item\.child===id&&!item\.pending\);return entity\(link\?\.parent\)\?\.kind==="organization"\?link\.parent:null;/, "read from the nesting itself, not from whichever ancestor happens to be on screen");
  const body = functionBody("renderGraph");
  assert.match(body, /inGroup=heldByGroup\(item\.id,derived\)/);
  assert.match(body, /locationShell=svgEl\("g",\{class:`location-shell\$\{inGroup\?" location-shell-held":""\}`\}\)/);
  assert.match(body, /if\(inGroup\)locationShell\.appendChild\(svgEl\("polygon",\{points:hexPoints\(r\+9\),class:"location-in-group"\}\)\)/, "closed, the group's hexagon frames the place's own square");
  assert.match(body, /if\(inGroup\)locationShell\.appendChild\(svgEl\("polygon",\{points:hexPoints\(26\),class:"location-in-group"\}\)\)/, "and opened, so it does not stop belonging to the group the moment it is opened");
  assert.match(body, /`\$\{shownName\}\$\{inGroup\?`, inside \$\{entity\(inGroup\)\?\.name\|\|inGroup\}`:""\}, contains/, "a reader who cannot see the frame is told the same thing");
  // Popped out for an action it is the same place, so it keeps the same mark.
  assert.match(functionBody("renderLocationPods"), /if\(heldIds\.has\(id\)\)shell\.appendChild\(svgEl\("polygon",\{points:hexPoints\(31\),class:"location-in-group"\}\)\)/);
  assert.match(body, /new Set\(derived\.locationParents\.filter\(link=>!link\.pending&&entity\(link\.parent\)\?\.kind==="organization"\)\.map\(link=>link\.child\)\)/);
  assert.match(styleSource, /\.location-in-group\{fill:rgba\(143,166,196,\.1\);stroke:#8fa6c4/);
  assert.match(source, /<span><i class="pin held"><\/i>Place inside an organization<\/span>/, "and the key says what the new shape means");
  // A branch is a different fact and keeps looking like one: the group stands at that place, and
  // the place itself is nobody's room.
  assert.match(body, /derived\.organizationLocations\.forEach\(link=>locationEdge\(link\.organization,link\.location,`organization-location-edge/);
});

test("a story event, and travel, carry everyone in them rather than one name and a copy of the line for each of the rest", () => {
  assert.match(functionBody("updateEventHelp"), /\$\("#event-characters-field"\)\.hidden=!\["conversation","quest_issue","note","movement"\]\.includes\(type\)/);
  const record = functionBody("buildEventRecord");
  assert.match(record, /if\(\["note","movement"\]\.includes\(type\)\)\{/);
  assert.match(record, /if\(type==="movement"\)\{const stuck=named\.find\(item=>item\.kind!=="character"\);/, "only a character can travel, whoever else is written in");
  assert.match(record, /const everyone=\[\.\.\.new Set\(\[source\.id,\.\.\.named\.map\(item=>item\.id\)\]\)\];\s*if\(everyone\.length>1\)record\.characters=everyone;/, "the subject is one of them, and a cast of one is no cast at all");

  // Everyone who travelled together ends up where they went, not only whoever was written first.
  assert.match(functionBody("derive"), /if\(event\.type==="movement"\)locationCharacterIds\(event\)\.forEach\(character=>locations\.set\(character,\{character,location:event\.location/);
  assert.match(functionBody("renderGraph"), /beatDoes\("movement",event=>locationCharacterIds\(event\)\.includes\(character\)&&/, "and every one of their lines lands on the beat");
  // Already true, and this is what makes the rest work: the cast is drawn to the place and lights up.
  assert.match(functionBody("locationCharacterIds"), /\[event\.source,event\.target,\.\.\.\(event\.characters\|\|\[\]\)\]/);
  assert.match(functionBody("eventInvolves"), /\(event\.characters \|\| \[\]\)\.includes\(id\)/, "so the action belongs to each of their histories");

  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(functionBody("nameList"), ctx);
  const list = names => vm.runInContext(`nameList(${JSON.stringify(names)})`, ctx);
  assert.equal(list(["Lex"]), "Lex");
  assert.equal(list(["Lex", "Hamid"]), "Lex and Hamid");
  assert.equal(list(["Lex", "Hamid", "Jessica"]), "Lex, Hamid and Jessica", "which is how a cast list is actually written");
  assert.equal(list(["Lex", "Lex", "Hamid"]), "Lex and Hamid", "the subject is not named twice for being in their own action");
});

test("the story can take somebody off the graph, and it is an action like every other", () => {
  // A counter on the identity asked the writer to think in spans and units. An action does not:
  // it happens where it happens, it can be ghosted like any other, and sliding back undoes it.
  assert.doesNotMatch(source, /passingLinger|fadesUnit|\.fades\b/, "no span, no unit, nothing to work out");
  assert.match(source, /<option value="departure">Gone — taken off the graph<\/option>/);
  assert.match(functionBody("derive"), /if\(event\.type==="departure"&&source\)\{if\(event\.action==="remove"\)departures\.delete\(event\.source\);else departures\.set\(event\.source,event\);\}/, "and it can be undone, for somebody who comes back");
  assert.match(functionBody("derive"), /return \{ states, departures, crowds:\[\.\.\.crowds\.values\(\)\], quests:/);
  assert.match(functionBody("renderGraph"), /departed=goneIds\(derived\),visibleIds=new Set\(/, "gone means not drawn from that action onward");
  assert.match(functionBody("goneIds"), /if\(event\?\.withInside===false\)return;/, "and whoever stands inside goes too, unless the action says to leave them");
  assert.match(functionBody("buildEventRecord"), /if\(type==="departure"&&!\["character","organization","location","system"\]\.includes\(source\.kind\)\)/, "anything that stands on the graph can be taken off it");
  assert.match(source, /else if\(type==="departure"\)\{action\.innerHTML='<option value="add">Gone from here on<\/option><option value="remove">Back on the graph<\/option>'/);
  assert.match(source, /departure:action==="remove"\?`\$\{source\.name\} is back on the graph\.`:`\$\{source\.name\} is gone from here on\$\{value\?`: \$\{value\}`:""\}\.`/);
  assert.match(functionBody("actionEffectProblem"), /if\(type==="departure"\)return needs\(\["character","organization","location","system"\]\.includes\(kind\(event\.source\)\)/);
  // Nothing is deleted: the rows are all still there, so stepping back before it puts them back.
  assert.doesNotMatch(functionBody("derive"), /departures[\s\S]{0,40}splice|data\.entities=/);
  assert.match(source, /type: "departure", source: "halden", action: "add"[^}]*ghost: true/, "and the sample shows one, ghosted, because a burial nobody watches is not a beat");
});

test("a chapter mark can be kept lit, unlike a cite that waits for the reader to ask for it", () => {
  const inline = functionBody("richInline");
  assert.match(inline, /\/\\\[\\\[\(cite\|mark\):\(\\d\+\)\\\]\\\]\|\\\[\\\[\\\/\(\?:cite\|mark\)\\\]\\\]/, "one zone, written two ways");
  assert.match(inline, /class="prose-chapter-ref sentence-cite\$\{match\[1\]==="mark"\?" perma-mark":""\}"/);
  assert.match(inline, /if\(match\[0\]==="\[\[\/cite\]\]"\|\|match\[0\]==="\[\[\/mark\]\]"\)/, "and either closer shuts either zone");
  assert.match(styleSource, /\.prose-chapter-ref\.perma-mark\{background:rgba\(255,212,121,\.14\)/, "lit without waiting for the toggle");
  assert.match(styleSource, /\.prose-chapter-ref\.perma-mark:hover \.chapter-citation\{opacity:1;pointer-events:auto\}/, "and its source is reachable without it too");
  assert.match(source, /if\(!zone\.classList\.contains\("perma-mark"\)&&!document\.body\.classList\.contains\("show-chapter-refs"\)\)return;/, "so clicking it opens the chapter whether refs are on or not");

  // The parser's later groups all shifted by one when the zone gained its kind; a wrong index
  // here silently turns every wiki link in the story into plain text.
  const ctx = { URL };
  vm.createContext(ctx);
  vm.runInContext([
    functionBody("escapeHtml"), functionBody("safeExternalUrl"), functionBody("validChapter"),
    "function lexiconLink(t){return t;}function chapterUrl(){return '';}function chapterCitation(r){return `<cite>${r.chapter}</cite>`;}",
    functionBody("proseText"), functionBody("richInline"),
  ].join("\n"), ctx);
  const render = text => vm.runInContext(`richInline(${JSON.stringify(text)})`, ctx);
  assert.match(render("see [[Protos Energy|https://example.com/protos]] here"), /<a class="wiki-external-link" href="https:\/\/example\.com\/protos"[^>]*>Protos Energy/, "a plain wiki link still reads");
  assert.match(render("[[Starter Pack|https://example.com/p|3]]"), /<a class="wiki-external-link"[^>]*>Starter Pack.*<cite>3<\/cite>/s, "and one that also cites a chapter");
  assert.match(render("as of [[12]] it stood"), /<cite>12<\/cite>/, "and a bare chapter marker");
  assert.match(render("[[cite:4]]quiet[[/cite]]"), /class="prose-chapter-ref sentence-cite" data-chapter="4">quiet<cite>4<\/cite><\/span>/);
  assert.match(render("[[mark:4]]lit[[/mark]]"), /class="prose-chapter-ref sentence-cite perma-mark" data-chapter="4">lit<cite>4<\/cite><\/span>/);
});

test("somebody the story has taken off the graph is not offered as a place to jump to on it", () => {
  assert.match(functionBody("searchIdentities"), /gone=currentDerived\(\)\.departures;/);
  assert.match(functionBody("searchIdentities"), /inVolume\.has\(row\.id\)&&!gone\.has\(row\.id\)/, "picking them would land on nothing");
  // Their history is untouched: the chapter roll still answers where they were.
  assert.doesNotMatch(functionBody("autoChapterRoll"), /departures/);
});

test("a cultivation reading can be a floor, for a rank the story never states outright", () => {
  assert.match(functionBody("derive"), /source\.realm=cultivationDisplay\(event\);source\.atLeast=event\.atLeast===true;/, "the latest reading decides, floor or not");
  assert.match(functionBody("realmText"), /return state\?\.atLeast\?`\$\{realm\} or above`:realm;/, "one place words it, so the panel, the profile and the beat label all agree");
  const graph = functionBody("renderGraph");
  assert.match(graph, /\$\{isOn\?"corona-on":state\.atLeast\?"corona-unknown":"corona-off"\}/, "past a floor nothing is known: neither attained nor not, so neither lit nor blank");
  assert.match(graph, /`Cultivation revealed: \$\{realmText\(state,after\)\}`:before===after\?realmText\(state,after\):`\$\{before\} → \$\{realmText\(state,after\)\}`/);
  assert.match(styleSource, /\.corona-unknown\{fill:none;stroke:var\(--amber\);stroke-width:3;stroke-dasharray:1 4/);

  assert.match(source, /<input type="checkbox" name="atLeast" \/><span>Only a floor — at least this, possibly higher<\/span>/);
  assert.match(source, /\$\("#event-at-least-field"\)\.hidden=type!=="cultivation";/, "it is a question only a cultivation reading asks");
  assert.match(functionBody("buildEventRecord"), /if\(type==="cultivation"&&form\.get\("atLeast"\)\)record\.atLeast=true;/);
  assert.match(source, /form\.elements\.atLeast\.checked=record\.atLeast===true;/, "and it reads back when the row is opened again");
  // The same choice belongs where a rank is given at creation: "too high to read" is usually
  // the first thing said about somebody, not something recorded later.
  assert.match(source, /<input type="checkbox" name="initialAtLeast" \/>/);
  assert.match(source, /atLeast:form\.get\("initialAtLeast"\)\?true:undefined,/);
  assert.match(source, /generated=form\.get\("initialAtLeast"\)\?`\$\{name\} is at least \$\{shownTier\}\.`/);
  assert.match(functionBody("generatedEventDescription"), /cultivation:atLeast\?`\$\{source\.name\} is at least \$\{cultivationText\}\.`/);
  assert.match(source, /type: "cultivation", source: "eclipse", level: 7, atLeast: true/, "and the sample shows one, on somebody nobody can read");
});

test("people nest the way places do: a figure that stands for several, and whoever is picked out of it", () => {
  assert.match(source, /<option value="part_of">One of — picked out of a larger figure<\/option>/);
  assert.match(functionBody("derive"), /if\(event\.type==="part_of"&&source\?\.kind==="character"&&states\.get\(event\.target\)\?\.kind==="character"\)\{/);
  assert.match(functionBody("derive"), /else crowds\.set\(event\.source,forming\(crowds\.get\(event\.source\),\{child:event\.source,parent:event\.target\}\)\)/, "and it can be still forming, like every other connection");
  assert.match(functionBody("buildCrowdView"), /return buildDrillView\(people,id=>crowdParentOf\(id,derived\),expanded\)/, "the same tree builder places and systems already share");
  const graph = functionBody("renderGraph");
  assert.match(graph, /if\(kind==="character"\)return crowdView\.rendered\.has\(id\);/, "somebody folded inside a figure is not drawn separately");
  assert.match(graph, /entity\(id\)\?\.kind==="character"\?\(crowdView\.anchorOf\.get\(id\)\|\|id\)/, "so their links report through the figure they stand in");
  assert.match(graph, /beatPeople\.forEach\(id=>\{let cursor=crowdParentOf\(id,derived\);while\(cursor&&!openCrowds\.has\(cursor\)\)/, "and a figure opens itself for a beat about somebody inside it");

  // Every one of them is an identity in their own right, so each keeps its own settings.
  const record = functionBody("buildEventRecord");
  assert.match(record, /if\(type==="part_of"&&source\.id===target\.id\)\{toast\("Nobody is one of themselves"\)/);
  assert.match(record, /if\(cursor===source\.id\)\{toast\("That would put each of them inside the other"\)/, "and no loops");
  assert.match(functionBody("actionEffectProblem"), /if\(type==="part_of"\)return needs\(kind\(event\.source\)==="character"&&kind\(event\.target\)==="character"/);
  assert.match(source, /type: "part_of", source: "mira", target: "caravan-hands"/, "and the sample shows one");
});

test("an opened figure is joined to the people picked out of it, so they do not read as strangers standing near each other", () => {
  const graph = functionBody("renderGraph");
  assert.match(graph, /derived\.crowds\.forEach\(link=>\{const child=edgeLocationId\(link\.child\),parent=edgeLocationId\(link\.parent\);if\(!child\|\|!parent\|\|child===parent\)return;/, "and closed, both ends fold to the figure, so nothing is drawn — there is one thing there to look at");
  assert.match(graph, /straightEdge\(child,parent,`edge crowd-edge\$\{forming\(link\)\}\$\{beatDoes\("part_of",event=>event\.source===link\.child&&event\.target===link\.parent\)\?" newly-revealed-edge":""\}`/, "and the action that picks somebody out lights its own line");
  assert.match(graph, /noteEdge\(child,parent,link\.from,`One of them\$\{formingNote\(link\)\}`\)/, "hovering it says what it is");
  assert.match(graph, /crowdView\.rendered\.forEach\(id=>\{if\(!crowdView\.expanded\.has\(id\)\)return;\(crowdView\.children\.get\(id\)\|\|\[\]\)\.forEach\(kid=>addSpring\(kid,id,96,\.12\)\);\}\);/, "and a spring keeps them together once opened, the way a system holds its subsystems");
  assert.match(styleSource, /\.edge\.crowd-edge\{[^}]*stroke-dasharray:6 4/, "drawn broken, because standing among several is not the same as knowing one of them");
  assert.equal((source.match(/<span><i class="line-key crowd"><\/i>One of them<\/span>/g) || []).length, 2, "and both legends name it");
});

test("taking a figure off the graph asks about everyone inside it, and the action carries the answer", () => {
  const gone = functionBody("goneIds");
  assert.match(gone, /if\(event\?\.withInside===false\)return;/, "leaving them behind is the choice, not the default");
  assert.match(gone, /while\(queue\.length\)\{[\s\S]*?\(derived\.crowds\|\|\[\]\)\.forEach\(link=>\{if\(link\.parent!==parent\|\|seen\.has\(link\.child\)\)return;/, "and it reaches all the way down, not one level");
  assert.match(source, /<input type="checkbox" name="withInside" checked \/><span>Take everyone standing inside it too<\/span>/);
  assert.match(source, /\$\("#event-with-inside-field"\)\.hidden=type!=="departure";/);
  assert.match(functionBody("buildEventRecord"), /if\(type==="departure"&&!form\.get\("withInside"\)\)record\.withInside=false;/);
  assert.match(source, /form\.elements\.withInside\.checked=record\.withInside!==false;/, "an older row with no answer still means take them");
  assert.match(source, /type: "departure", source: "caravan-hands", action: "add", withInside: false/, "and the sample shows the harder half: the figure goes, the one who matters stays");

  // Nothing is deleted, so stepping back before the removal puts the whole figure back.
  assert.doesNotMatch(gone, /data\.entities|splice/);
});

test("an action keeps the parts that are the whole point of it — the figure, and which way it runs", () => {
  // "Larry is one of the seven" saved as "Larry: part_of." with no figure and no direction at all:
  // the toast said the graph was updated while the substance of the row went in the bin.
  const record = functionBody("buildEventRecord");
  assert.match(record, /"system_merge","part_of","quest_part"[\s\S]{0,120}record\.target=target\?\.id;/, "the figure somebody is one of is kept");
  assert.match(record, /"system_end","departure","part_of","quest_issue"[\s\S]{0,80}record\.action=action;/, "and so is whether they are joining it, still joining, or out of it");
  assert.match(functionBody("loadEventEditor"), /system_end:"add",departure:"add",part_of:"add",movement:"add"\}/, "so reopening the row does not land on a choice its own list has never heard of");
  assert.match(functionBody("generatedEventDescription"), /part_of:action==="remove"\?`\$\{source\.name\} is no longer one of \$\{other\}\.`/, "and the row says what it is, rather than falling through to a bare type name");
});

test("a field the form asks to hide is hidden, checkbox or not", () => {
  // [hidden] and .checkbox-field were both !important and equally specific, so the one written
  // later won: every checkbox field showed on every kind of action and every kind of identity.
  assert.match(styleSource, /\.checkbox-field:not\(\[hidden\]\) \{ display: flex !important/, "hiding wins wherever it is asked for");
  assert.match(styleSource, /\[hidden\] \{ display: none!important; \}/);
  // The ones that were leaking, each asked to hide somewhere:
  assert.match(source, /\$\("#event-with-inside-field"\)\.hidden=type!=="departure";/);
  assert.match(source, /\$\("#event-at-least-field"\)\.hidden=type!=="cultivation";/);
  assert.match(source, /\$\("#entity-initial-at-least-field"\)\.hidden=!isCharacter;/);
  assert.match(source, /\["issuer","alone","badge"/, "and the quest-only checkbox, which had been showing on every identity");
});
