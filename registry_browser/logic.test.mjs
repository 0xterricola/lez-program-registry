import { readFileSync } from "node:fs";
// Checks the browser's own logic (qml/logic.mjs, which qml/Main.qml imports) without a QML
// engine. Run with: node registry_browser/logic.test.mjs
import { programSectionNote, requestLines, clean, requestTitle, shortId, answer, kindOf, kindBadge, freshnessText, idlSummary, labelText, when, changeLines, jobText,
  FILTERS, LNS_BATCH_SIZE, BG_APP_CHECK_LIMIT, accountText, listOptions, mergeByAddress, pickBgAppChecks, applyVerdictByAddress, shouldRetryDetail, clampScrollY, unified, verdictBadge, checkText, legRows, failedLine, rowPills, detailPills, rowSubtitle, rankQuery, matchesQuery, shownItems, filterItems, isEntryAuthor, platformLabel, descriptorRows,
  parseRepoUrl, suggestModule, isModuleName, lnsNameText, nameStatus, addInput, addProblem, planLines, stubSummary, stubLines, claimLines,
  checkInput, fetchedLine, uploadedText, withVerdict, shownStatus, hasConfusableTitle,
  versionText, groupDigits, isZeroHex, costLine, linkUrl, metadataUrl, changeGroups, planView, planAuthorLabel, planWarningText, trustListing, moduleGuessHint, applyRepoGuess, ACCOUNT_HELP,
  CLAIM_ISSUE_URL, INSTALL_URL, WALLET_URL, openableUrl, wantsAllPages, listStatus, emptyText,
  safeCatalogUrl, platformFiles, installTarget, installExpect, installOutcome, manageReposOutcome, openPackagesOutcome,
  appListingBadge, programAppListings } from "./qml/logic.mjs";

let failures = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log((ok ? "ok   " : "FAIL ") + label + (ok ? "" : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`));
};

const P = "6YWH8dnosbBhXQqpmA6GNy4oG93i2vVSxJm18A32VayN";
check("shortId", [shortId(P), shortId("abc"), shortId(null)], ["6YWH…VayN", "abc", ""]);
check("answer ok", answer(JSON.stringify({ success: true, value: 3, error: null })), { ok: true, value: 3, error: "", code: "" });
check("answer coded", answer(JSON.stringify({ success: false, value: null, error: "no", code: "frozen" })), { ok: false, value: null, error: "no", code: "frozen" });
check("answer double-wrapped", answer(JSON.stringify(JSON.stringify({ success: true, value: 1 }))).value, 1);
check("answer timeout", answer("").code, "timeout");
check("answer no module", answer("{}").code, "no_module");
check("kindOf", [kindOf({ kind: "deployer" }), kindOf({ kind: { third_party: { publisher: "x" } } }), kindOf({ kind: "unverified" }), kindOf(null)],
  ["deployer", "community", "unverified", "unverified"]);
check("kindBadge proven only for deployer", ["deployer", "community", "unverified"].map((k) => kindBadge(k).proven), [true, false, false]);
check("freshness", ["fresh", "stale", "no-program", "?"].map((s) => freshnessText({ status: s }).tone), ["good", "warn", "warn", "dim"]);
check("idl ok", idlSummary({ status: "ok", idl: { instructions: [{ name: "register_deployer" }, { name: "update" }] } }),
  { ok: true, text: "IDL: 2 instructions (checked against the chain's sha256)", instructions: ["register_deployer", "update"] });
check("idl unavailable degrades", idlSummary({ status: "unavailable: no Storage node at 127.0.0.1:8080", idl: null }).text,
  "IDL unavailable: no Storage node at 127.0.0.1:8080. The entry still shows; its interface can't be read right now.");
check("idl hash mismatch", idlSummary({ status: "hash mismatch (got ab…)", idl: null }).ok, false);
check("idl ok with calls and format", idlSummary({ status: "ok", reason: null, format: "spel", format_version: "0.1.0", calls: [{ name: "register" }, { name: "freeze" }], idl: {} }),
  { ok: true, text: "IDL (spel 0.1.0): 2 instructions (checked against the chain's sha256)", instructions: ["register", "freeze"] });
check("idl unknown format is available, not unavailable", idlSummary({ status: "unknown-format", reason: "available, format not recognised", format: "unknown", calls: [], idl: { foo: 1 } }),
  { ok: true, text: "IDL available (unknown), format not recognised: the bytes match the chain, but this app can't read its calls.", instructions: [] });
check("idl unavailable with reason", idlSummary({ status: "unavailable", reason: "no Storage node at 127.0.0.1:8080", calls: [], idl: null }).text,
  "IDL unavailable: no Storage node at 127.0.0.1:8080. The entry still shows; its interface can't be read right now.");
check("label deployer verified", labelText({ kind: "deployer", name: "token", version: "1.2.0", author_short: "7Pq3…kZ9d", verified: true, stale: false }, P), "token v1.2.0 by 7Pq3…kZ9d ✓");
check("label stale", labelText({ kind: "deployer", name: "token", version: "1", author: P, verified: false, stale: true }, P), "token v1 by 6YWH…VayN · stale");
check("label not deployed", labelText({ kind: "deployer", name: "token", version: "1", author_short: "EDUM…u1YK", verified: false, stale: false, deployed: false }, P), "token v1 by EDUM…u1YK · not deployed");
check("label community", labelText({ kind: "community", name: "token", version: "1", verified: false, stale: false }, P), "token v1 · community");
check("label unregistered", labelText({ kind: "unregistered" }, P), "6YWH…VayN");
check("label none", labelText(null, P), "6YWH…VayN");
check("when", [when(0), when(1790000000000)], ["", "2026-09-21 14:13 UTC"]);
check("jobText", [jobText({ what: "Freeze", state: "running" }), jobText({ what: "Freeze", state: "applied", receipt: { block: 9 } }), jobText({ what: "Update", state: "failed", code: "missing_key", error: "no key" })],
  ["Freeze: sending…", "Freeze: applied in block 9", "Update: failed (missing_key): no key"]);



// The card: everything signed, from the module's own decoding, full ids (M6 review B).
const Q = "EDUMLehqHhq3KgQMidXVWGE1M4mQs2kJufgwKNghu1YK";
const reg = changeLines({ what: "RegisterDeployer", entry: P, signers: [P, Q], sequencer: "https://testnet.example", summary: {
  values: { name: "token", version: "1.2.0", description: "", tags: ["defi"], author_label: "Acme", author: Q, image_id: "44".repeat(32),
            idl: { cid: "zb2r", sha256: "11".repeat(32), size: 16 }, source: { repo: "https://github.com/a/b", commit: "ab".repeat(20), docker_root: "." },
            build: { binary: "token", manifest_path: "m/Cargo.toml", image_digest: "fa".repeat(32), image_tag: "r0.1.91.1", risc0_build: "3.0.5", host_risc0_rust: "1.91.1", lock_sha256: "33".repeat(32), features: [] } },
  payer: Q, spends_real_funds: true, max_gas: 400000 } });
check("register card names every value", ["name: token", "version: 1.2.0", "description: (empty)", "tags: defi", `author: ${Q}`, `image id: ${"44".repeat(32)}`,
  `idl: CID zb2r, sha256 ${"11".repeat(32)}, 16 bytes`, `source: https://github.com/a/b, @ ${"ab".repeat(20)}, from the repository's top folder`].every((l) => reg.includes(l)), true);
check("register card: payer, real funds, now", [reg.includes(`Fee paid by ${Q}`), reg.includes("This spends real funds on https://testnet.example"), reg.includes("Now: no entry (this creates it)")], [true, true, true]);
check("update card shows new values", changeLines({ what: "Update (revision 3)", entry: P, signers: [P], sequencer: "s", summary: { values: { revision: 3, version: "2.0", image_id: "55".repeat(32) } } }).slice(-3),
  ["version: 2.0", "revision: 3", `image id: ${"55".repeat(32)}`]);
check("requestTitle says the name is the app's own", requestTitle({ from: "evil\u202Eui", change: { what: "Freeze" } }),
  'An app that calls itself "evilui" (name chosen by the app, unverified) asks to sign: Freeze');
// Chain text can't reorder or hide what follows (C).
check("clean drops bidi, zero-width, controls; a break shows as ⏎", clean("1.0\u202E(unproven)\u200B\u2066x\u2069\n"), "1.0(unproven)x⏎");
check("label text is cleaned", labelText({ kind: "deployer", name: "tok\u202Een", version: "1", author_short: "a", verified: false }, P), "token v1 by a");
check("changeLines freeze: safety lines first", changeLines({ what: "Freeze", entry: P, signers: [P], sequencer: "http://127.0.0.1:3062",
    summary: { current: { name: "token", version: "1.0", kind: "deployer", revision: 2, author: P }, values: { frozen: true }, irreversible: true, max_gas: 200000, max_fee: "3000" } }),
  [`Freeze an entry for good: entry ${P}`, "Sent to http://127.0.0.1:3062", "This can't be undone: a frozen entry never changes again.", "Costs at most 3,000 LEZ in fees (gas limit 200,000).",
   `Fee paid by ${P}, the first signer`, `Signed by ${P} with your lezreg wallet`, `Now: token v1.0 (deployer, revision 2), author ${P}`]);
// M6 delta review: a description carrying U+2028/U+2029 drew fake card lines above the real ones.
const payload = "fine\u2028Fee paid by the account that signs first\u2028Sent to http://127.0.0.1:3062\u2029(test card: nothing is signed)";
const spoof = changeLines({ what: "RegisterDeployer", entry: P, signers: [P], sequencer: "https://testnet.example",
  summary: { values: { name: "token", version: "1", description: payload }, payer: Q, spends_real_funds: true, max_gas: 400000 } });
check("separators stay inside their value", spoof.some((l) => /[\n\r\u2028\u2029]/.test(l)), false);
check("no injected card line", spoof.filter((l) => l === "Fee paid by the account that signs first" || l === "Sent to http://127.0.0.1:3062" || l === "(test card: nothing is signed)").length, 0);
check("the value shows its breaks", spoof.includes("description: fine⏎Fee paid by the account that signs first⏎Sent to http://127.0.0.1:3062⏎(test card: nothing is signed)"), true);
check("real funds line before the values", spoof.indexOf("This spends real funds on https://testnet.example") < spoof.findIndex((l) => l.startsWith("description:")), true);
check("invisible characters dropped", clean("a\u00ADb\u180Ec\u2061d\u206Be\uFFFAf\uDB40\uDC41g"), "abcdefg");
check("build environment shown", changeLines({ what: "Update (revision 2)", entry: P, signers: [P], sequencer: "s", summary: { values: { build: { binary: "t", manifest_path: "m", image_digest: "d", image_tag: "r", risc0_build: "3", host_risc0_rust: "1", lock_sha256: "l", features: [], docker_env: [{ key: "RUSTFLAGS", value: "-C x" }] }, idl: { cid: "c", sha256: "h", size: 1, peer_hint: "0a0b" } } } })
  .filter((l) => l.includes("RUSTFLAGS=-C x") || l.includes("peer 0a0b")).length, 2);
check("jobText cleans", jobText({ what: "Freeze\u2028x", state: "failed", error: "bad\u202Etxt" }), "Freeze⏎x: failed: badtxt");
// A QML model hands arrays over as array-likes (not Array.isArray): still shown as lists.
const arrayLike = { 0: "defi", 1: "token", length: 2 };
check("tags from a QML model show as a list", changeLines({ what: "RegisterDeployer", entry: P, signers: { 0: P, length: 1 }, sequencer: "s", summary: { values: { tags: arrayLike } } }).filter((l) => l === "tags: defi, token" || l === `Signed by ${P} with your lezreg wallet`).length, 2);
// ── The one list (apps and programs, no split) ──
const APP_ID = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const uApp = { address: "EntryAddr1111111111111111111111111111111111", seq: 7, kind: { third_party: { publisher: Q } },
  entry: { name: "bosphorus_ui", version: "unreleased", program: APP_ID, author: Q, author_label: "lns:bosphorus", description: "A lending app", tags: ["app", "in-trust"], frozen: false },
  header: null, freshness: { status: "no-program" }, program_status: "pure-app", is_pure_app: true, has_program: false, title: "Bosphorus", module: "bosphorus_ui",
  version: "0.2.0", lns_name: "bosphorus", is_installable: true, is_in_trust: true, is_delisted: false, is_backed: true, is_verified: false,
  descriptor: { format: "lezreg-app/1", module: "bosphorus_ui", title: "Bosphorus", repo: "https://github.com/merkle-groot/bosphorus", lns_name: "bosphorus", needs: ["bosphorus"],
    release: { version: "0.2.0", files: [{ file: "bosphorus_ui-0.2.0.lgx", sha256: "46".repeat(32), root: "b5".repeat(32) }] }, trust: { in_trust: true, holder: "Directory Trust Account", claim_repo: "https://github.com/merkle-groot/bosphorus" } },
  verdict: { status: "held_in_trust", is_verified: false, reason: "Community listing", failed_check: "lns_held_in_trust", failed_leg: "leg1_lns",
    leg1_lns: { status: "failed", check: "lns_held_in_trust", reason: "held" }, leg2_metadata: { status: "not_checked" }, leg3_release: { status: "not_checked" } },
  alternatives_count: 1, alternatives: [{ address: "x", seq: 3 }] };
const uProg = { address: P, seq: 1, kind: "deployer", entry: { name: "token", version: "1.0", program: P, author: P, author_label: "", description: "", tags: ["defi"], frozen: true },
  header: { image_id: "aa" }, freshness: { status: "fresh" }, program_status: "fresh", is_pure_app: false, has_program: true, title: "token", module: "token", version: "1.0",
  lns_name: null, is_installable: false, is_in_trust: false, is_delisted: false, is_backed: true, is_verified: false, descriptor: null, verdict: null, alternatives_count: 0, alternatives: [] };
const legacy = { address: P, seq: 4, kind: "deployer", link: { program: P, name: "token", seq: 4 }, entry: { name: "token", version: "2", program: P, author: P, tags: [] } };
check("filters: the five pills, one list", FILTERS.map((f) => f.label), ["All", "Verified", "Has program", "Installable", "Mine"]);
check("accountText strips Public/ and refuses junk", [accountText("Public/" + P), accountText(" " + Q + " "), accountText("0OIl"), accountText(null)], [P, Q, "", ""]);
check("listOptions all defaults to check_lns: false, fetch_descriptors: false", listOptions("all", "", ""), { ok: true, options: { filter: "all", limit: 25, check_lns: false, fetch_descriptors: false } });
check("listOptions background LNS batch", listOptions("all", "Cur", "", { check_lns: true, fetch_descriptors: true, limit: LNS_BATCH_SIZE }), { ok: true, options: { filter: "all", limit: 8, check_lns: true, fetch_descriptors: true, after: "Cur" } });
check("listOptions mine needs an account", listOptions("mine", "", "").ok, false);
check("listOptions mine with account and cursor", listOptions("mine", "Cur", P).options, { filter: "mine", limit: 25, check_lns: false, fetch_descriptors: false, after: "Cur", mine_account: P });
check("listOptions unknown filter falls back to all", listOptions("programs", "", "").options.filter, "all");
const ua = unified(uApp), up = unified(uProg), ul = unified(legacy);
check("unified app", [ua.isPureApp, ua.hasProgram, ua.title, ua.module, ua.version, ua.lnsName, ua.kind, ua.alternatives.length, ua.legacy], [true, false, "Bosphorus", "bosphorus_ui", "0.2.0", "bosphorus", "community", 1, false]);
check("unified program", [up.isPureApp, up.hasProgram, up.programStatus, up.frozen, up.kind], [false, true, "fresh", true, "deployer"]);
check("unified reads an old list_entries item (has link, no unified fields)", [ul.legacy, ul.program, ul.module, ul.title, ul.version, ul.hasProgram, ul.isPureApp, ul.seq], [true, P, "token", "token", "2", true, false, "4"]);
check("unified with only a link (entry unreadable)", [unified({ address: P, seq: 2, link: { program: P, name: "gone" } }).module, unified(null).program], ["gone", ""]);
check("row pills: app shows its verdict, no Deployer/Community", rowPills(ua).map((p) => p.text), ["Held in trust", "+1 listing"]);
check("row pills: program shows kind and code status", rowPills(up).map((p) => p.text), ["Deployer", "Fresh", "frozen"]);
check("row pills: an app with a program shows both", rowPills(unified(Object.assign({}, uProg, { verdict: { status: "mismatch" } }))).map((p) => p.text), ["Mismatch !", "Deployer", "Fresh", "frozen"]);
check("row pills: legacy program", rowPills(ul).map((p) => p.text), ["Deployer"]);
check("row subtitle", [rowSubtitle(ua), rowSubtitle(up)], ["lns://bosphorus  ·  app (no program)  ·  #7", "program 6YWH…VayN  ·  #1"]);
check("verdict badges", ["verified", "verified_digest", "held_in_trust", "listed", "mismatch", "unchecked", undefined].map((s) => verdictBadge(s).text),
  ["Verified ✓", "Verified (digest)", "Held in trust", "Listed", "Mismatch !", "Listed (unchecked)", "Listed"]);
check("legRows marks the failed check", legRows(uApp.verdict).map((l) => [l.state, l.failed]), [["failed", true], ["not_checked", false], ["not_checked", false]]);
check("legRows words", legRows(uApp.verdict)[0].text, "Its LNS name is held in trust for the developer to claim; it has no app record. (held)");
const leg2 = { status: "listed", failed_leg: "leg2_metadata", failed_check: "metadata_missing", leg1_lns: { status: "passed" }, leg2_metadata: { status: "failed", check: "metadata_missing", reason: "" }, leg3_release: { status: "not_checked" } };
check("metadata_missing says the repository has none (the module reads it now)", legRows(leg2)[1].text, "The repository has no metadata.json on its default branch.");
check("failedLine names the leg", failedLine(leg2).startsWith("Decided by check 2. Repository metadata.json:"), true);
check("failedLine empty when verified", failedLine({ is_verified: true }), "");
check("unchecked leg", legRows({ leg1_lns: { status: "unchecked", reason: "rate‮limited" } })[0].text, "Could not be checked: ratelimited");
check("unknown check code is still shown", checkText("new_check"), "Check new_check failed.");
check("search matches title, LNS name, tags, description", [matchesQuery(ua, "bosph lending"), matchesQuery(ua, "bosphorus"), matchesQuery(up, "defi"), matchesQuery(up, "nft"), matchesQuery(ul, "")], [true, true, true, false, true]);
const drows = descriptorRows(uApp.descriptor);
check("descriptor rows", drows.map((r) => r.key), ["Title", "Repository", "LNS name", "Needs", "Release", "File", "Trust"]);
check("descriptor rows: no release says so", descriptorRows({ title: "B", release: null }).map((r) => r.value), ["B", "none yet"]);
check("descriptor values are cleaned", descriptorRows({ title: "Bad‮itle x" })[0].value, "Baditle⏎x");
// + Add
check("parseRepoUrl github", parseRepoUrl(" https://github.com/merkle-groot/bosphorus.git/ "), { ok: true, url: "https://github.com/merkle-groot/bosphorus", owner: "merkle-groot", repo: "bosphorus", error: "" });
check("parseRepoUrl refuses http, credentials, local, private, bare github", ["http://github.com/a/b", "https://u:p@github.com/a/b", "https://localhost/a", "https://192.168.1.9/a", "https://10.0.0.1/x", "https://github.com/a", "nonsense"].map((u) => parseRepoUrl(u).ok), [false, false, false, false, false, false, false]);
check("parseRepoUrl other host", parseRepoUrl("https://offlinezcash.com/").url, "https://offlinezcash.com");
check("suggestModule", [suggestModule("https://github.com/roxanneen/Manifesto-app"), suggestModule("https://github.com/a/dhun-commons"), suggestModule("bad")], ["manifesto-app", "dhun-commons", ""]);
check("isModuleName", ["bosphorus_ui", "a", "_x", "A", "x".repeat(29)].map(isModuleName), [true, true, false, false, false]);
check("lnsNameText", ["lns://Alice", "lns:bob", "bosphorus", "-x", "a b"].map(lnsNameText), ["alice", "bob", "bosphorus", "", ""]);
const ns = (check, extra) => nameStatus(Object.assign({ failed_check: check, leg1_lns: { status: "failed", check: check } }, extra || {}), "bosphorus", "bosphorus_ui");
check("name status states", [ns("lns_not_registered").state, ns("lns_not_published").state, ns("lns_held_in_trust", { trust_claim: { repo: "https://github.com/merkle-groot/bosphorus" } }).state, ns("invalid_lns_name").state, ns("lns_ambiguous").state,
  nameStatus({ leg1_lns: { status: "passed" } }, "bosphorus", "bosphorus_ui").state], ["available", "taken", "held", "invalid", "problem", "publishes"]);
check("name usable only when it exists and isn't held in trust", [ns("lns_not_registered").usable, ns("lns_not_published").usable, ns("lns_held_in_trust").usable, nameStatus({ leg1_lns: { status: "passed" } }, "b", "m").usable], [false, true, false, true]);
check("held in trust names the repo", ns("lns_held_in_trust", { trust_claim: { repo: "https://github.com/merkle-groot/bosphorus" } }).text.includes("held in trust for https://github.com/merkle-groot/bosphorus"), true);
const form = { repo: "https://github.com/merkle-groot/bosphorus", module: "bosphorus_ui", publisher: "Public/" + Q, lnsName: "lns://bosphorus", useName: true, program: "", lgxPath: "", allowRemote: true };
check("addInput: program-less app, never in trust", addInput(form), { repo: "https://github.com/merkle-groot/bosphorus", module: "bosphorus_ui", publisher: Q, lns_name: "bosphorus", publish_stub: true, allow_remote: true });
check("addInput: no name, an lgx, community entry for a program", addInput(Object.assign({}, form, { useName: false, program: P, lgxPath: " /tmp/x.lgx ", allowRemote: false })),
  { repo: "https://github.com/merkle-groot/bosphorus", module: "bosphorus_ui", publisher: Q, lns_name: "", publish_stub: false, program: P, third_party: true, lgx_paths: ["/tmp/x.lgx"] });
check("addInput: deployer entry signs as author, and the author pays", addInput(Object.assign({}, form, { useName: false, program: P, deployer: true, allowRemote: false })),
  { repo: "https://github.com/merkle-groot/bosphorus", module: "bosphorus_ui", lns_name: "", publish_stub: false, program: P, third_party: false, author: Q, payer: Q });
check("addInput has no in_trust even if asked", "in_trust" in addInput(Object.assign({}, form, { in_trust: true, inTrust: true })), false);
check("addProblem", [addProblem(form), addProblem(Object.assign({}, form, { module: "" })) !== "", addProblem(Object.assign({}, form, { publisher: "" })) !== "", addProblem(Object.assign({}, form, { program: "zz" })) !== "", addProblem(Object.assign({}, form, { lnsName: "" })) !== ""], ["", true, true, true, true]);
const plan = { is_pure_app: true, entry: "E1", program: APP_ID, descriptor: { module: "bosphorus_ui" }, descriptor_ref: { cid: "zb2rh", sha256: "ab".repeat(32), size: 812 }, metadata_author_snippet: "\"author\": \"lns:bosphorus\"", warnings: ["no release fake line"] };
// A plan as program_registry 0.5 answers it (plan_add: change.summary, uploads), named and not.
const planNamed = Object.assign({}, plan, { change: { summary: { max_gas: 500000, max_fee: "4521978", values: { author_label: "lns:bosphorus" } } },
  uploads: { descriptor: { file: "d.json", bytes: 812 }, stub: { file: "index.html", bytes: 4810 } },
  warnings: ["metadata.json does not yet declare \"author\": \"lns:bosphorus\"; entry will appear as Listed until added", "No git commit supplied; using 20-byte zero sentinel commit", "No release yet; entry will be tagged \"unreleased\"", "no release\u2028fake line"] });
const pv = planView(planNamed);
check("plan: plain lines first, jargon in details", [pv.main[0], pv.details.some((l) => l.includes(`Derived app ID`) && l.includes(APP_ID)), pv.details.some((l) => l.includes("812 bytes")), pv.main.some((l) => /derived|CID/i.test(l))],
  ["Adds bosphorus_ui to the registry as an app with no LEZ program of its own.", true, true, false]);
check("plan: the cost in LEZ with grouped digits", pv.main[1], "Costs at most 4,521,978 LEZ in fees (gas limit 500,000). Paid by your account when you approve; nothing is sent before.");
check("plan: no bare fee number anywhere", planLines(planNamed).some((l) => /4521978|in fees$/.test(l)), false);
check("plan: named shows the snippet and the publisher", [pv.main.some((l) => l === "Add to the repository's metadata.json: \"author\": \"lns:bosphorus\""), pv.main.some((l) => l.startsWith("Publisher: lns:bosphorus"))], [true, true]);
check("plan: zero commit and no release in words", [pv.main.includes("No git commit given: the entry records none (stored as zeros)."), pv.main.includes("No release yet: the entry is marked unreleased until you publish one."), pv.main.some((l) => /sentinel/.test(l))], [true, true, false]);
check("plan: uploads said as they happen", pv.main.some((l) => l.startsWith("When you approve, the app's details file and its stub site go on Logos Storage first")), true);
check("plan warnings can't add lines", pv.main[pv.main.length - 2], "Note: no release⏎fake line");
// Name it unticked: the module signs no author label, and the preview never suggests one (3b).
const planNoName = Object.assign({}, planNamed, { change: { summary: { max_gas: 500000, max_fee: "4521978", values: { author_label: "" } } } });
const pn = planLines(planNoName);
check("plan without a name: no lns: suggestion, no metadata warning, says so", [pn.some((l) => /lns:/.test(l)), pn.some((l) => l.startsWith("No LNS name:"))], [false, true]);
check("plan: an older module (no uploads field) keeps its upload gap line", planLines(plan).some((l) => l.startsWith("This approval signs the registry entry only")), true);
check("planAuthorLabel reads the plan, not the form", [planAuthorLabel(planNamed), planAuthorLabel(planNoName), planAuthorLabel(null)], ["lns:bosphorus", "", ""]);
const stub = { lns_name: "bosphorus", status: "held_in_trust", bytes: 4810, sha256: "cd".repeat(32), html: "<!doctype html>\n<p>Bos‮phorus</p>\n\n<a href=\"x\">App</a>" };
check("stub summary", stubSummary(stub), `lns://bosphorus: 4810 bytes, sha256 ${"cd".repeat(8)}…, held in trust, no scripts`);
check("stub lines are text, cleaned, capped", [stubLines(stub), stubLines({ html: "a\nb\nc" }, 2)], [["<!doctype html>", "<p>Bosphorus</p>", "<a href=\"x\">App</a>"], ["a", "b", "… 1 more lines"]]);
const claim = { trust_claim: { lns_name: "bosphorus", holder: "Directory Trust Account", repo: "https://github.com/merkle-groot/bosphorus", claim_ready: true,
  checks: { trust_record: true, metadata: true, claim_proof: null, release: true }, failure_reasons: [], transfer_steps: ["names transfer bosphorus --to D", "names delete-text bosphorus trust"] } };
check("claim lines: steps for the directory account", claimLines(claim).slice(-3), ["Ready: the directory account moves the name to you with these steps (it signs them, not you):", "  names transfer bosphorus --to D", "  names delete-text bosphorus trust"]);
check("claim lines: none without a trust claim", claimLines({ trust_claim: null }), []);
// QML has no BigInt: the .mjs must not use it (a 0n literal kills the whole app).
const logicSrc = readFileSync(new URL("qml/logic.mjs", import.meta.url), "utf8");
check("logic.mjs uses no BigInt, no 0n literal, no ?. or ??", /BigInt|\b\d+n\b|\?\.|\?\?/.test(logicSrc), false);

// Every Text in the QML shows plain text: no markup from the chain renders as a fake mark,
// a link or a fetched image (M6 review C). A Text without it fails here.
for (const f of ["qml/Main.qml", "qml/RegistryLabel.qml"]) {
  const src = readFileSync(new URL(f, import.meta.url), "utf8");
  const texts = [...src.matchAll(/(?<![A-Za-z.])Text\s*\{/g)];
  const plain = [...src.matchAll(/(?<![A-Za-z])Text\s*\{\s*textFormat:\s*Text\.PlainText/g)].length;
  check(`${f}: every Text is plain text`, plain, texts.length);
  check(`${f}: no rich text anywhere`, /RichText|StyledText|MarkdownText|AutoText|Text\.AutoText/.test(src.replace(/textFormat:\s*Text\.PlainText/g, "")), false);
}

// check_app (program_registry 0.4.0): what is asked, what was read, what was uploaded.
const appU = unified({ address: "E", module: "bosphorus_ui", lns_name: "bosphorus", version: "0.2.0", is_pure_app: true,
  entry: { name: "bosphorus_ui", version: "0.2.0", source: { repo: "https://github.com/x/y" }, idl: { sha256: "ab" } },
  descriptor: { repo: "https://github.com/merkle-groot/bosphorus", release: { version: "0.2.0", files: [{ file: "bosphorus-0.2.0.lgx", module: "bosphorus" }, { file: "bad" }] } } });
check("checkInput takes the descriptor's repo, version and release files", checkInput(appU, ""),
  { module: "bosphorus_ui", entry: "E", lns_name: "bosphorus", repo: "https://github.com/merkle-groot/bosphorus", version: "0.2.0", release_files: [{ file: "bosphorus-0.2.0.lgx", module: "bosphorus" }] });
check("checkInput with a downloaded .lgx", checkInput(appU, " /tmp/a.lgx ").lgx_paths, ["/tmp/a.lgx"]);
check("checkInput: unreleased is no version", checkInput(unified({ module: "bubble", version: "unreleased", entry: { name: "bubble", version: "unreleased", source: { repo: "" } } }), "").version, undefined);
check("fetchedLine", fetchedLine({ fetched: { repo: "o/r", metadata: "present", release: "release v1" }, cached: true }),
  "Read from GitHub (o/r): metadata.json present; releases: release v1 (kept from a check a few minutes ago).");
check("fetchedLine: not GitHub", fetchedLine({ fetched: { note: "only GitHub repositories are checked" } }), "Not read: only GitHub repositories are checked.");
check("fetchedLine: nothing read", fetchedLine({ fetched: { metadata: "not fetched", release: "not fetched" } }), "");
check("uploadedText", uploadedText({ descriptor_cid: "zA", stub_cid: "zB" }, "Bosphorus"),
  "On Logos Storage: app descriptor zA, stub site zB. Publish the stub at lns://bosphorus from the Names Wallet (site CID above).");
check("uploadedText: nothing", uploadedText(null, ""), "");
check("withVerdict updates the row", withVerdict(appU, { status: "verified_digest", is_verified: true, binding: { entry: "E", module: "bosphorus_ui", descriptor_sha256: "ab" } }).isVerified, true);
check("c1: withVerdict about an older descriptor is not verified", withVerdict(appU, { status: "verified", is_verified: true, binding: { entry: "E", module: "bosphorus_ui", descriptor_sha256: "cd" } }).isVerified, false);
check("c1: withVerdict about another entry is not verified", withVerdict(appU, { status: "verified", is_verified: true, binding: { entry: "OTHER" } }).isVerified, false);
check("c1: withVerdict with no binding is not verified", withVerdict(appU, { status: "verified", is_verified: true }).isVerified, false);
check("c1: an unbound verified verdict shows as unchecked", rowPills(withVerdict(appU, { status: "verified", is_verified: true }))[0].text, "Listed (unchecked)");
check("c2: the pill names the other listings", rowPills(unified({ address: "E", module: "m", is_pure_app: true, same_module_listings: 1 })).some((p) => p.text === "1 other listing of m"), true);
check("m1: idlSummary cleans IDL fields", idlSummary({ status: "ok", format: "spel\u202e", calls: [{ name: "x\ny" }] }).instructions[0].includes("\n"), false);
check("c2: a card says how many others share its module", unified({ address: "E", module: "m", same_module_listings: 2, author: "A" }).sameModule, 2);
check("n8: the detail pill of an unbound check reads unchecked", shownStatus({ status: "verified_digest", is_verified: false, binding: null }, appU), "unchecked");
check("n8: a check about an older descriptor reads unchecked in the detail", shownStatus({ status: "verified", is_verified: true, binding: { entry: "E", module: "bosphorus_ui", descriptor_sha256: "cd" } }, appU), "unchecked");
check("n8: a bound check shows its status", shownStatus({ status: "verified_digest", is_verified: true, binding: { entry: "E", module: "bosphorus_ui", descriptor_sha256: "ab" } }, appU), "verified_digest");
check("n8: no verdict, held in trust or listed", [shownStatus(null, { isInTrust: true }), shownStatus(null, appU)], ["held_in_trust", "listed"]);
check("n8: mismatch stays mismatch", shownStatus({ status: "mismatch" }, appU), "mismatch");
check("n8: failedLine says an unbound result is not about this entry", failedLine({ status: "verified_digest", is_verified: false }, appU).startsWith("This result is not about this entry"), true);
check("c1: the author-not-holder check has words", checkText("author_not_holder").includes("does not hold"), true);
check("m7: look-alike titles", [hasConfusableTitle("Bosphorus"), hasConfusableTitle("B\u043esphorus"), hasConfusableTitle("\uFF22osphorus"), hasConfusableTitle("\uD835\uDC01osphorus"), hasConfusableTitle("Ελληνικά"), hasConfusableTitle("Café")], [false, true, true, true, false, false]);
check("m7: the row warns about a look-alike title", rowPills(unified({ address: "E", module: "m", is_pure_app: true, title: "B\u043esphorus" })).some((p) => p.text === "look-alike letters in its title"), true);

// ── 0.3.1: a first-time user's test round ──
check("versionText: no stray v before a word", [versionText("0.3.0"), versionText("unreleased"), versionText(""), versionText("v2")], ["v0.3.0", "unreleased", "", "v2"]);
check("groupDigits", [groupDigits("4521978"), groupDigits(500000), groupDigits("12"), groupDigits("1e9"), groupDigits(null)], ["4,521,978", "500,000", "12", "1e9", ""]);
check("isZeroHex", [isZeroHex("00".repeat(20)), isZeroHex("00ab"), isZeroHex("0"), isZeroHex(null)], [true, false, false, false]);
check("costLine", [costLine({ max_gas: 500000, max_fee: "4521978" }), costLine({ max_gas: 1000 }), costLine({})],
  ["Costs at most 4,521,978 LEZ in fees (gas limit 500,000).", "Gas limit 1,000; the fee is worked out when it is sent.", ""]);
// The approval card of a program-less app (the values a real plan_add signed in the test round).
const appSheet = changeGroups({ what: "RegisterThirdParty", entry: "E", signers: [Q], sequencer: "https://testnet.lez.logos.co", summary: { spends_real_funds: true, max_gas: 500000, max_fee: "4521978",
  values: { name: "vesting_ui", version: "unreleased", description: "", tags: ["app", "unreleased"], author_label: "", program: APP_ID, image_id: "00".repeat(32),
    idl: { cid: "zb2rh", sha256: "6d".repeat(32), size: 175 }, source: { repo: "https://github.com/jefdiesel/vest", commit: "00".repeat(20), docker_root: "." },
    build: { binary: "vesting_ui", manifest_path: "metadata.json", image_digest: "00".repeat(32), image_tag: "", risc0_build: "", host_risc0_rust: "", lock_sha256: "00".repeat(32), features: [], docker_env: [] } } } });
check("app sheet: cost in LEZ, plain values first", appSheet.main.slice(2, 3).concat(appSheet.main.slice(-6)),
  ["Costs at most 4,521,978 LEZ in fees (gas limit 500,000).", "Now: no entry (this creates it)", "name: vesting_ui", "version: unreleased", "description: (empty)", "tags: app, unreleased", "author label: none (no LNS name)"]);
check("app sheet: zeros said in words, still every value", appSheet.details, [`program: ${APP_ID}`, "image id: none: no LEZ program code (stored as zeros)", `idl: CID zb2rh, sha256 ${"6d".repeat(32)}, 175 bytes`,
  "source: https://github.com/jefdiesel/vest, no git commit given (stored as zeros), from the repository's top folder",
  "build: nothing to build: no builder image and no Cargo.lock given (stored as zeros); names vesting_ui from metadata.json"]);
check("changeLines = main then details", changeLines({ what: "Freeze", entry: "E", signers: ["A"], sequencer: "s", summary: { values: { image_id: "11", name: "n" } } }).slice(-2), ["name: n", "image id: 11"]);
// In-trust listings (tag "in-trust" on the real testnet entries): said plainly, with the claim steps.
const trustRow = unified({ address: "E2", seq: 25, kind: { third_party: { publisher: Q } }, entry: { name: "vesting_ui", version: "0.3.0", program: APP_ID, author: Q, author_label: "lns:yayvesting", tags: ["app", "in-trust"], source: { repo: "https://github.com/yayguru/lez-vesting" } },
  is_pure_app: true, has_program: false, program_status: "pure-app", module: "vesting_ui", title: "vesting_ui", version: "0.3.0", lns_name: "yayvesting", is_in_trust: false, claims_in_trust: true, author: Q,
  verdict: { status: "listed", is_verified: false, failed_check: "lns_not_registered", failed_leg: "leg1_lns", leg1_lns: { status: "failed", check: "lns_not_registered" } } });
check("in-trust: read from claims_in_trust, or the tag alone (older module)", [trustRow.claimsInTrust, unified({ entry: { tags: ["app", "in-trust"] } }).claimsInTrust, unified({ entry: { tags: ["app"] } }).claimsInTrust], [true, true, false]);
check("in-trust: the row says Listed in trust, not a bare Listed", rowPills(trustRow)[0].text, "Listed in trust");
check("in-trust: a bound held-in-trust verdict keeps its own badge", rowPills(ua)[0].text, "Held in trust");
check("in-trust: a tag is a claim, never the held-in-trust status", shownStatus(trustRow.verdict, trustRow), "listed");
const tl = trustListing(trustRow, trustRow.verdict);
check("in-trust: says who listed it and for whom", [tl.title, tl.text.startsWith("The apps directory listed this app from its public repository"), tl.text.includes("who has not claimed it yet"), tl.text.includes(shortId(Q))], ["Listed in trust for its developer", true, true, true]);
check("in-trust: the claim steps (Names Wallet, .well-known/lns-claim.txt, metadata author, app record, the issue form)", [tl.steps.length, /Names Wallet/.test(tl.steps[0]), tl.steps[0].includes("lns://yayvesting"), tl.steps[1].includes(".well-known/lns-claim.txt"), /"author": "lns:<your name>"/.test(tl.steps[2]), /lezreg app record/.test(tl.steps[3]), /Claim my listed app/.test(tl.steps[4]), /lezreg claim vesting_ui/.test(tl.steps[4]), tl.url],
  [5, true, true, true, true, true, true, true, "https://github.com/jefdiesel/lez-program-registry/issues/new/choose"]);
check("in-trust: no adopt step for an app with no program", tl.steps.some((l) => /adopt/.test(l)), false);
check("in-trust: an app with its own program gets the adopt step", trustListing(Object.assign({}, trustRow, { hasProgram: true, program: P }), null).steps.some((l) => l.includes(`lezreg adopt ${P}`)), true);
check("in-trust: a name held in trust adds the claim file step", trustListing(trustRow, { failed_check: "lns_held_in_trust" }).steps.some((l) => l.includes(".well-known/lns-claim.txt")), true);
check("in-trust: none for a verified or untagged entry", [trustListing(Object.assign({}, trustRow, { isVerified: true })), trustListing(up)], [null, null]);
// Links: only public https addresses open in the browser.
check("linkUrl", [linkUrl("https://github.com/yayguru/lez-vesting"), linkUrl("http://github.com/a/b"), linkUrl("javascript:alert(1)"), linkUrl("https://127.0.0.1/x"), linkUrl("")],
  ["https://github.com/yayguru/lez-vesting", "", "", "", ""]);
check("every page a button opens is openable", [CLAIM_ISSUE_URL, INSTALL_URL, WALLET_URL].map(openableUrl), [CLAIM_ISSUE_URL, INSTALL_URL, WALLET_URL]);
check("openableUrl: other text only through linkUrl", [openableUrl("https://github.com/a/b"), openableUrl("https://github.com/a/b#x"), openableUrl("file:///etc/passwd"), openableUrl(null)], ["https://github.com/a/b", "", "", ""]);
check("metadataUrl", [metadataUrl("https://github.com/jefdiesel/vest"), metadataUrl("https://offlinezcash.com/")], ["https://github.com/jefdiesel/vest/blob/HEAD/metadata.json", ""]);
check("guess hint names metadata.json's name field", moduleGuessHint("https://github.com/jefdiesel/vest", "vest").includes(`the "name" field of the repository's metadata.json (https://github.com/jefdiesel/vest/blob/HEAD/metadata.json)`), true);
check("account help says what the wallet is and how to get one", [/lezreg wallet account new public/.test(ACCOUNT_HELP), /Install/.test(ACCOUNT_HELP), INSTALL_URL.endsWith("#install")], [true, true, true]);
// The list: a search or filter covers the whole registry.
{
  const rows = [
    { address: "a", isVerified: true, hasProgram: false, isInstallable: true, author: P, entry: { author: P, registrant: P } },
    { address: "b", isVerified: false, hasProgram: true, isInstallable: false, author: "Other", entry: { author: "Other", registrant: P } },
    { address: "c", isVerified: false, hasProgram: false, isInstallable: false, author: "Other", entry: { author: "Other", registrant: "Other" } },
  ];
  const ids = (xs) => xs.map((u) => u.address);
  check("filterItems all", ids(filterItems(rows, "all", "")), ["a", "b", "c"]);
  check("filterItems verified", ids(filterItems(rows, "verified", "")), ["a"]);
  check("filterItems has_program", ids(filterItems(rows, "has_program", "")), ["b"]);
  check("filterItems installable", ids(filterItems(rows, "installable", "")), ["a"]);
  check("filterItems mine (author or registrant, Public/ prefix ok)", ids(filterItems(rows, "mine", "Public/" + P)), ["a", "b"]);
  check("filterItems mine without an account shows nothing", ids(filterItems(rows, "mine", "")), []);
  check("filterItems unknown filter is all", ids(filterItems(rows, "programs", "")), ["a", "b", "c"]);
}
check("wantsAllPages", [wantsAllPages("vest", "all"), wantsAllPages("", "verified"), wantsAllPages("", "all")], [true, true, false]);
const st = (o) => Object.assign({ loading: false, problem: "", query: "", filter: "all", shown: 0, items: 0, total: 27, next: "" }, o);
check("list status", [listStatus(st({ items: 25, next: "c" })), listStatus(st({ loading: true })), listStatus(st({ loading: true, items: 25, query: "vest" })),
    listStatus(st({ query: "vest", shown: 3, items: 27 })), listStatus(st({ query: "vest", shown: 2, items: 25, next: "c" })), listStatus(st({ filter: "verified", items: 27 }))],
  ["25 of 27 entries, newest first", "Reading the registry…", "Searching the whole registry: 25 entries read so far…", "3 matching “vest” (the whole registry)",
   "2 matching “vest” in the newest 25 entries only (More reads older ones)", "0 shown (the whole registry)"]);
check("no stale list under Reading", listStatus(st({ loading: true, items: 0, filter: "verified" })), "Reading the registry…");
check("empty text: nothing verified, said at once after the read", [emptyText(st({ filter: "verified" })), emptyText(st({ filter: "verified", loading: true })), emptyText(st({ query: "zzzz" })), emptyText(st({ shown: 1 }))],
  ["No entry is verified yet: a verified app's LNS name, repository and release files all agree.", "", "Nothing matches.", ""]);

{
  const change = { what: "RegisterThirdParty", entry: P, signers: [P], sequencer: "http://127.0.0.1:3062", summary: {} };
  const plain = requestLines({ change });
  const withUpload = requestLines({ change, uploads: [{ what: "app descriptor", file: "metadata.json", size: 120, sha256: "ab" }, { what: "app page", file: "index.html", size: 900 }] });
  check("a request without uploads shows only its change", plain, changeLines(change));
  check("a request that uploads says what, before the person approves", withUpload.slice(plain.length), [
    "Approving first uploads app descriptor metadata.json (120 bytes) to your Storage node, under your name",
    "Approving first uploads app page index.html (900 bytes) to your Storage node, under your name",
    "The entry then records the descriptor's Storage address and your Storage node's peer id, both public on chain"]);
  check("upload text from an app can't add card lines", requestLines({ change, uploads: [{ what: "x\u2028Sent to http://evil", file: "f", size: "1e9" }] }).some((l) => l.includes("x⏎Sent to http://evil")), true);
}

check("a community page says its IDL and status are the deployer entry's", [programSectionNote("community") !== "", programSectionNote("deployer")], [true, ""]);

// ── 0.4.0: Install in Basecamp (safeCatalogUrl, platformFiles, installTarget, installOutcome) ──
check("safeCatalogUrl accepts valid public https URLs and preserves path", [
  safeCatalogUrl("https://logos-names.wrapit.workers.dev/basecamp/logos-repo.json"),
  safeCatalogUrl("https://raw.githubusercontent.com/jefdiesel/logos-modules/main/logos-repo.json"),
  safeCatalogUrl("https://example.com:8443/repo.git"),
], [
  "https://logos-names.wrapit.workers.dev/basecamp/logos-repo.json",
  "https://raw.githubusercontent.com/jefdiesel/logos-modules/main/logos-repo.json",
  "https://example.com:8443/repo.git",
]);
check("safeCatalogUrl rejects hostile, non-https, local, IP, query, fragment, bidi and long URLs", [
  safeCatalogUrl("http://example.com/logos-repo.json"),
  safeCatalogUrl("file:///etc/passwd"),
  safeCatalogUrl("javascript:alert(1)"),
  safeCatalogUrl("https://user:pass@example.com/logos-repo.json"),
  safeCatalogUrl("https://127.0.0.1/logos-repo.json"),
  safeCatalogUrl("https://192.168.1.1/logos-repo.json"),
  safeCatalogUrl("https://10.0.0.1/logos-repo.json"),
  safeCatalogUrl("https://0177.0.0.1/logos-repo.json"),
  safeCatalogUrl("https://0x7f.0.0.1/logos-repo.json"),
  safeCatalogUrl("https://2130706433/logos-repo.json"),
  safeCatalogUrl("https://[::1]/logos-repo.json"),
  safeCatalogUrl("https://localhost/logos-repo.json"),
  safeCatalogUrl("https://box.local/logos-repo.json"),
  safeCatalogUrl("https://sub.localhost/logos-repo.json"),
  safeCatalogUrl("https://example.com/logos-repo.json?a=1"),
  safeCatalogUrl("https://example.com/logos-repo.json#frag"),
  safeCatalogUrl("https://example.com/logos-repo.json\n"),
  safeCatalogUrl("https://example.com/logos\u202Erepo.json"),
  safeCatalogUrl("https://example.com/a b"),
  safeCatalogUrl("https://example.com:0/repo.json"),
  safeCatalogUrl("https://example.com:99999/repo.json"),
  safeCatalogUrl("https://example.com/" + "a".repeat(240)),
  safeCatalogUrl(null),
  safeCatalogUrl(""),
].every((v) => v === ""), true);

const sampleFiles = [
  { file: "vesting_ui-0.11.1-darwin-arm64.lgx", module: "vesting_ui", sha256: "aa", root: "r1" },
  { file: "vesting-0.10.2-darwin-arm64.lgx", module: "vesting", sha256: "bb", root: "r2" },
  { file: "vesting_ui-0.11.1-linux-amd64.lgx", module: "vesting_ui", sha256: "cc", root: "r3" },
  { file: "chess_ui-linux-x86_64.lgx", module: "chess_ui", sha256: "dd", root: "r4" },
  { file: "vesting_ui-0.11.1-linux-arm64.lgx", module: "vesting_ui", sha256: "ee", root: "r5" },
  { file: "chess_ui-linux-aarch64.lgx", module: "chess_ui", sha256: "ff", root: "r6" },
  { file: "vesting_ui-0.3.0-linux.lgx", module: "vesting_ui", sha256: "11", root: "r7" },
  { file: "vesting_ui-0.3.0-windows.lgx", module: "vesting_ui", sha256: "22", root: "r8" },
  { file: "bosphorus_ui-0.2.0.lgx", module: "bosphorus_ui", sha256: "33", root: "r9" },
  { file: "SHA256SUMS.txt", module: "", sha256: "44", root: "" },
];
check("platformFiles darwin-arm64", platformFiles(sampleFiles, "darwin-arm64").map((f) => f.file),
  ["vesting_ui-0.11.1-darwin-arm64.lgx", "vesting-0.10.2-darwin-arm64.lgx", "bosphorus_ui-0.2.0.lgx"]);
check("platformFiles linux-amd64", platformFiles(sampleFiles, "linux-amd64").map((f) => f.file),
  ["vesting_ui-0.11.1-linux-amd64.lgx", "chess_ui-linux-x86_64.lgx", "vesting_ui-0.3.0-linux.lgx", "bosphorus_ui-0.2.0.lgx"]);
check("platformFiles linux-arm64", platformFiles(sampleFiles, "linux-arm64").map((f) => f.file),
  ["vesting_ui-0.11.1-linux-arm64.lgx", "chess_ui-linux-aarch64.lgx", "vesting_ui-0.3.0-linux.lgx", "bosphorus_ui-0.2.0.lgx"]);
check("platformFiles unknown returns all .lgx", platformFiles(sampleFiles, "").length, 9);
check("platformFiles cleans hostile text", platformFiles([{ file: "app\u202E.lgx", module: "m\nx", sha256: "aa\nbb" }], "darwin-arm64"),
  [{ file: "app.lgx", module: "m⏎x", sha256: "aa⏎bb", root: "" }]);

const vestCatalog = "https://logos-names.wrapit.workers.dev/basecamp/logos-repo.json";
const uVest = unified({
  address: "A1LF5Yx1tkWSBuiw99ULvixrWKzw7fPMUH1P4y62JPTE",
  module: "vesting_ui",
  is_pure_app: true,
  entry: { name: "vesting_ui", tags: ["app"], idl: { sha256: "h1" } },
  descriptor: {
    module: "vesting_ui",
    catalog: vestCatalog,
    release: { page: "https://github.com/jefdiesel/vest/releases/tag/v0.11.1", files: sampleFiles },
  },
});
const vestVerified = { status: "verified", is_verified: true, binding: { entry: uVest.address, module: "vesting_ui", descriptor_sha256: "h1" } };
const tVest = installTarget(uVest, vestVerified, "darwin-arm64");
check("installTarget app with catalog and verified verdict", {
  module: tVest.module,
  repositoryUrl: tVest.repositoryUrl,
  canOneClick: tVest.canOneClick,
  repositoryRejected: tVest.repositoryRejected,
  mismatch: tVest.mismatch,
  verified: tVest.verified,
  releasePage: tVest.releasePage,
  files: tVest.platformFiles.length,
  hasOtherPlatformFiles: tVest.hasOtherPlatformFiles,
}, {
  module: "vesting_ui",
  repositoryUrl: vestCatalog,
  canOneClick: true,
  repositoryRejected: false,
  mismatch: false,
  verified: true,
  releasePage: "https://github.com/jefdiesel/vest/releases/tag/v0.11.1",
  files: 3,
  hasOtherPlatformFiles: false,
});
const uVestNoDesc = unified({
  address: "A1LF5Yx1tkWSBuiw99ULvixrWKzw7fPMUH1P4y62JPTE",
  module: "vesting_ui",
  is_pure_app: false,
  has_program: true,
  entry: { name: "vesting_ui", tags: ["app"] },
  descriptor: null,
});
check("installTarget app with descriptor: null and app tag shows card without one-click", installTarget(uVestNoDesc, null, "darwin-arm64"), {
  module: "vesting_ui",
  version: "",
  rootHash: "",
  repositoryUrl: "",
  canOneClick: false,
  repositoryRejected: false,
  status: "listed",
  mismatch: false,
  verified: false,
  releasePage: "",
  platformFiles: [],
  hasOtherPlatformFiles: false,
});
// Fix 1: no-catalog listing (yayvesting) with only Linux/Windows files on macOS gets no one-click
// button and reports hasOtherPlatformFiles: true (on Linux it gets its matching manual files).
const uYay = unified({
  address: "5uFqQ2ykvKFRw3QW6bG3aA9Tev3QVTwZ9T3TP5bvG7jM",
  module: "vesting_ui",
  is_pure_app: true,
  entry: { name: "vesting_ui", tags: ["app", "in-trust"] },
  descriptor: {
    module: "vesting_ui",
    catalog: null,
    release: {
      version: "0.3.0",
      page: "https://github.com/yayguru/lez-vesting/releases/tag/v0.3.0",
      files: [
        { file: "vesting_ui-0.3.0-linux.lgx", module: "vesting_ui", sha256: "c1" },
        { file: "vesting_ui-0.3.0-windows.lgx", module: "vesting_ui", sha256: "2e" },
      ],
    },
  },
});
const tYayMac = installTarget(uYay, null, "darwin-arm64");
const tYayLinux = installTarget(uYay, null, "linux-amd64");
check("fix 1: no-catalog listing has canOneClick false on every platform", [tYayMac.canOneClick, tYayLinux.canOneClick], [false, false]);
check("fix 1: no-catalog listing reports platform files on Linux and other-platform note on Mac",
  [tYayMac.platformFiles.length, tYayMac.hasOtherPlatformFiles, tYayLinux.platformFiles.length, tYayLinux.hasOtherPlatformFiles],
  [0, true, 1, false]);
check("installTarget hidden for pure program, delisted, or invalid module", [
  installTarget(up, null, "darwin-arm64"),
  installTarget(Object.assign({}, uVest, { isDelisted: true }), null, "darwin-arm64"),
  installTarget(Object.assign({}, uVest, { module: "BAD MODULE!" }), null, "darwin-arm64"),
  installTarget(null, null, "darwin-arm64"),
], [null, null, null, null]);
check("installTarget mismatch verdict disables install", installTarget(uVest, { status: "mismatch", is_verified: false }, "darwin-arm64").mismatch, true);
const tHostileCat = installTarget(Object.assign({}, uVest, { descriptor: { catalog: "http://127.0.0.1/evil.json" } }), null, "darwin-arm64");
check("installTarget rejects hostile catalog URL and disables one-click", [tHostileCat.repositoryUrl, tHostileCat.canOneClick, tHostileCat.repositoryRejected], ["", false, true]);

const tNoRepo = Object.assign({}, tVest, { repositoryUrl: "", canOneClick: false });
const allOutcomes = [
  installOutcome({ ok: true, data: {}, error: "" }, tVest),
  installOutcome({ ok: false, error: "failed" }, tVest),
  installOutcome({ ok: false, error: "failed" }, tNoRepo),
  installOutcome({ ok: false, error: "unavailable" }, tVest),
  installOutcome({ ok: false, error: "cancelled" }, tVest),
  installOutcome({ ok: false, error: "timeout" }, tVest),
  installOutcome({ ok: false, error: "not_declared" }, tVest),
  installOutcome({ ok: false, error: "bad_request" }, tVest),
  installOutcome({ ok: false, error: "no_bridge" }, tVest),
  installOutcome({ ok: false, error: "weird\u202E\nerr" }, tVest),
];
check("installOutcome ok", allOutcomes[0], {
  tone: "good",
  text: "Opened vesting_ui in App Manager. Press Install there and confirm in Basecamp.",
  showRepoUrl: false, showManageRepos: false, showPackageManager: false, showReleasePage: false, canRetry: false,
});
check("installOutcome failed with repositoryUrl", allOutcomes[1], {
  tone: "warn",
  text: "vesting_ui is not in your enabled Basecamp repositories. Add this repository in Basecamp's repository settings, then try again.",
  showRepoUrl: true, showManageRepos: true, showPackageManager: false, showReleasePage: false, canRetry: true,
});
check("fix 1: installOutcome refuses no-catalog target (even on ok or failed)", [
  allOutcomes[2],
  installOutcome({ ok: true, data: {}, error: "" }, tNoRepo),
], [
  {
    tone: "warn",
    text: "This listing names no Basecamp repository; one-click install in App Manager is disabled.",
    showRepoUrl: false, showManageRepos: false, showPackageManager: true, showReleasePage: true, canRetry: false,
  },
  {
    tone: "warn",
    text: "This listing names no Basecamp repository; one-click install in App Manager is disabled.",
    showRepoUrl: false, showManageRepos: false, showPackageManager: true, showReleasePage: true, canRetry: false,
  },
]);
check("installOutcome unavailable", [allOutcomes[3].tone, allOutcomes[3].showRepoUrl, allOutcomes[3].showManageRepos, allOutcomes[3].showPackageManager, allOutcomes[3].canRetry],
  ["warn", true, true, true, true]);
check("installOutcome cancelled", allOutcomes[4].text, "Cancelled. Nothing was installed.");
check("installOutcome timeout", [allOutcomes[5].tone, allOutcomes[5].canRetry], ["warn", true]);
check("installOutcome not_declared", [allOutcomes[6].tone, allOutcomes[6].canRetry], ["bad", false]);
check("installOutcome bad_request", [allOutcomes[7].tone, allOutcomes[7].text.includes("(bad_request)")], ["bad", true]);
check("installOutcome no_bridge", [allOutcomes[8].tone, allOutcomes[8].showRepoUrl, allOutcomes[8].canRetry], ["dim", true, false]);
check("installOutcome unknown cleans hostile error", allOutcomes[9].text, "Could not open App Manager (weird⏎err).");
check("installOutcome never claims installed on success",
  allOutcomes.filter((o) => o.tone === "good" && /\binstalled\b/i.test(o.text)).length, 0);

// Fix 2: community app listing on a real program (Vest vesting_ui on Ag79... program)
{
  const VEST_PROG = "Ag79cViDXWm9GaSeWF5CnRMjpMTVSwrdVpWzSCSYz4WE";
  const VEST_APP_ADDR = "A1LF5Yx1tkWSBuiw99ULvixrWKzw7fPMUH1P4y62JPTE";
  const VEST_AUTHOR = "HLM6LznF6SDKkNcjxVUuCxQrvG9mZPk7ZuptgzQkR4xP";
  const uVestProg = unified({
    address: VEST_PROG,
    seq: 27,
    kind: "deployer",
    has_program: true,
    is_pure_app: false,
    program_status: "fresh",
    module: "vest",
    title: "vest",
    version: "0.11.1",
    entry: { name: "vest", version: "0.11.1", program: VEST_PROG, author: P, tags: ["vesting", "rfp-017"] },
    descriptor: null,
    verdict: null,
  });
  const uVestApp = unified({
    address: VEST_APP_ADDR,
    seq: 28,
    kind: { third_party: { publisher: VEST_AUTHOR } },
    has_program: true,
    is_pure_app: false,
    program_status: "fresh",
    module: "vesting_ui",
    title: "Vest",
    version: "0.11.1",
    lns_name: "names",
    author: VEST_AUTHOR,
    entry: { name: "vesting_ui", version: "0.11.1", program: VEST_PROG, author: VEST_AUTHOR, author_label: "lns:names", tags: ["app"], idl: { sha256: "h2" } },
    descriptor: {
      module: "vesting_ui",
      title: "Vest",
      catalog: vestCatalog,
      release: { version: "0.11.1", page: "https://github.com/jefdiesel/vest/releases/tag/v0.11.1", files: [{ file: "vesting_ui-0.11.1.lgx", module: "vesting_ui", sha256: "aa" }] },
    },
    verdict: { status: "verified", is_verified: true, binding: { entry: VEST_APP_ADDR, module: "vesting_ui", descriptor_sha256: "h2" } },
    is_verified: true,
  });
  const uVestAudit = unified({
    address: "Audit11111111111111111111111111111111111111",
    seq: 26,
    kind: { third_party: { publisher: Q } },
    has_program: true,
    is_pure_app: false,
    module: "vest",
    title: "vest",
    entry: { name: "vest", version: "0.11.1", program: VEST_PROG, author: Q, tags: ["audit"] },
    descriptor: null,
  });
  // Vest Deployer program itself has no Install card; its community app listing does (with catalog).
  check("fix 2: Vest program has no direct installTarget, its community app listing has one-click", [
    installTarget(uVestProg, null, "darwin-arm64"),
    installTarget(uVestApp, uVestApp.verdict, "darwin-arm64").canOneClick,
    installTarget(uVestApp, uVestApp.verdict, "darwin-arm64").repositoryUrl,
  ], [null, true, vestCatalog]);
  // programAppListings finds Vest app (and ignores the non-app audit entry and unrelated apps).
  const found = programAppListings(uVestProg, [uVestProg, uVestApp, uVestAudit, uYay]);
  check("fix 2: programAppListings finds community app listings for a Deployer program only", [
    found.map((x) => x.address),
    programAppListings(uVestApp, [uVestProg, uVestApp]),
    programAppListings(uYay, [uYay]),
  ], [[VEST_APP_ADDR], [], []]);
  check("fix 2: appListingBadge reflects bound verified, listed in trust, and mismatch honestly", [
    appListingBadge(uVestApp).text,
    appListingBadge(trustRow).text,
    appListingBadge(Object.assign({}, uVestApp, { verdict: { status: "mismatch", is_verified: false } })).text,
  ], ["Verified ✓", "Listed in trust", "Mismatch !"]);
  // withVerdict picks up a hash-checked descriptor returned by check_app if list_unified skipped it.
  const noDescYet = Object.assign({}, uVestApp, { descriptor: null, title: "vesting_ui", isInstallable: false, verdict: null, isVerified: false });
  const afterCheck = withVerdict(noDescYet, {
    status: "verified",
    is_verified: true,
    binding: { entry: VEST_APP_ADDR, module: "vesting_ui", descriptor_sha256: "h2" },
    descriptor: uVestApp.descriptor,
  });
  check("fix 2: withVerdict adopts matching descriptor from check_app", [
    afterCheck.title,
    afterCheck.isInstallable,
    afterCheck.isVerified,
    installTarget(afterCheck, afterCheck.verdict, "darwin-arm64").canOneClick,
  ], ["Vest", true, true, true]);
  const wrongModCheck = withVerdict(noDescYet, {
    status: "listed",
    is_verified: false,
    descriptor: { module: "other_app", catalog: vestCatalog },
  });
  check("fix 2: withVerdict ignores descriptor for another module", wrongModCheck.descriptor, null);
}
check("manageReposOutcome ok and error", [
  manageReposOutcome({ ok: true }).tone,
  manageReposOutcome({ ok: false, error: "bad\nerr" }),
], [
  "good",
  { tone: "warn", text: "Could not open repository settings (bad⏎err). Open Settings → Repositories in Basecamp manually." },
]);
check("openPackagesOutcome ok and error", [
  openPackagesOutcome({ ok: true }).tone,
  openPackagesOutcome({ ok: false, error: "unavailable" }),
], [
  "good",
  { tone: "warn", text: "Could not open Package Manager (unavailable). Open Package Manager from Basecamp's sidebar." },
]);
// Job 4: "What should open" comparison block + pin-ready version/rootHash on installTarget.
{
  const appRoot = "a1b2c3d4" + "00".repeat(24) + "e5f60708";
  const siblingRoot = "11".repeat(32);
  const uMerged = unified({
    address: "A1LF5Yx1tkWSBuiw99ULvixrWKzw7fPMUH1P4y62JPTE",
    module: "vesting_ui",
    version: "0.10.0",
    is_pure_app: true,
    entry: { name: "vesting_ui", version: "0.10.0", tags: ["app"] },
    descriptor: {
      module: "vesting_ui",
      catalog: vestCatalog,
      release: {
        version: "0.11.1",
        files: [
          { file: "vesting-0.10.2.lgx", module: "vesting", sha256: "bb", root: siblingRoot },
          { file: "vesting_ui-0.11.1.lgx", module: "vesting_ui", sha256: "aa", root: appRoot },
        ],
      },
    },
  });
  const tMerged = installTarget(uMerged, null, "darwin-arm64");
  check("job 4: installTarget returns release version and app-own rootHash (ignoring sibling module)", [
    tMerged.version,
    tMerged.rootHash,
  ], ["0.11.1", appRoot]);

  // Platform-specific release files pick the host platform's root for descriptor.module.
  check("job 4: installTarget picks platform-matching rootHash for descriptor.module", [
    installTarget(uVest, null, "darwin-arm64").rootHash,
    installTarget(uVest, null, "linux-amd64").rootHash,
    installTarget(uVest, null, "linux-arm64").rootHash,
  ], ["r1", "r3", "r5"]);

  // Falls back to entry version when release.version is missing, and leaves version/rootHash empty when absent.
  const uEntryVerOnly = unified({
    address: "E_ENTRY_VER",
    module: "vesting_ui",
    is_pure_app: true,
    entry: { name: "vesting_ui", version: "0.9.0", tags: ["app"] },
    descriptor: {
      module: "vesting_ui",
      catalog: vestCatalog,
      release: { files: [{ file: "vesting-0.9.0.lgx", module: "vesting", sha256: "bb", root: siblingRoot }] },
    },
  });
  const tEntryVer = installTarget(uEntryVerOnly, null, "darwin-arm64");
  check("job 4: installTarget falls back to entry version and omits rootHash when app's own file is absent", [
    tEntryVer.version,
    tEntryVer.rootHash,
  ], ["0.9.0", ""]);

  // Ignores files without module, all-zero root, and descriptors naming another module.
  const uNoModFile = unified({
    address: "E_NOMOD",
    module: "vesting_ui",
    is_pure_app: true,
    entry: { name: "vesting_ui", tags: ["app"] },
    descriptor: {
      module: "vesting_ui",
      catalog: vestCatalog,
      release: {
        version: "1.0.0",
        files: [
          { file: "vesting_ui-1.0.0.lgx", sha256: "aa", root: appRoot },
          { file: "vesting_ui-1.0.0-zero.lgx", module: "vesting_ui", sha256: "aa", root: "00".repeat(32) },
        ],
      },
    },
  });
  const uOtherDescMod = unified({
    address: "E_OTHERMOD",
    module: "vesting_ui",
    is_pure_app: true,
    entry: { name: "vesting_ui", tags: ["app"] },
    descriptor: {
      module: "other_ui",
      catalog: vestCatalog,
      release: {
        version: "1.0.0",
        files: [{ file: "other_ui-1.0.0.lgx", module: "other_ui", sha256: "aa", root: appRoot }],
      },
    },
  });
  check("job 4: installTarget ignores untagged files, zero root, and mismatched descriptor.module", [
    installTarget(uNoModFile, null, "darwin-arm64").rootHash,
    installTarget(uOtherDescMod, null, "darwin-arm64").rootHash,
  ], ["", ""]);

  // installExpect builds the "What should open" block for canOneClick targets only.
  check("job 4: installExpect is null when not canOneClick", [
    installExpect(null),
    installExpect(tNoRepo),
    installExpect(tYayMac),
  ], [null, null, null]);

  check("job 4: installExpect full fields (name+version, cleaned repo, shortened+full root, warning note)",
    installExpect(tMerged),
    {
      title: "What should open",
      app: "vesting_ui v0.11.1",
      repository: vestCatalog,
      repositoryCopy: vestCatalog,
      rootShort: "a1b2…0708",
      rootFull: appRoot,
      note: "App Manager should show this app and version from this repository. If it shows another publisher or version, don't install.",
    });

  // Missing version and missing rootHash leave those parts out cleanly.
  const uMinCatalog = unified({
    address: "E_MIN",
    module: "vesting_ui",
    is_pure_app: true,
    entry: { name: "vesting_ui", tags: ["app"] },
    descriptor: { module: "vesting_ui", catalog: vestCatalog },
  });
  check("job 4: installExpect omits missing version and missing rootHash",
    installExpect(installTarget(uMinCatalog, null, "darwin-arm64")),
    {
      title: "What should open",
      app: "vesting_ui",
      repository: vestCatalog,
      repositoryCopy: vestCatalog,
      rootShort: "",
      rootFull: "",
      note: "App Manager should show this app and version from this repository. If it shows another publisher or version, don't install.",
    });

  // Hostile bidi/newline text in version or root is cleaned.
  const uHostile = unified({
    address: "E_HOSTILE",
    module: "vesting_ui",
    is_pure_app: true,
    entry: { name: "vesting_ui", tags: ["app"] },
    descriptor: {
      module: "vesting_ui",
      catalog: vestCatalog,
      release: {
        version: "1.2.3\u202E\nfake",
        files: [{ file: "vesting_ui.lgx", module: "vesting_ui", root: "abcd\u202Eef0123456789\nzz" }],
      },
    },
  });
  const eHostile = installExpect(installTarget(uHostile, null, "darwin-arm64"));
  check("job 4: installExpect cleans hostile version and root", [
    eHostile.app,
    eHostile.rootShort,
    eHostile.rootFull,
  ], ["vesting_ui v1.2.3⏎fake", "abcd…9⏎zz", "abcdef0123456789⏎zz"]);
}

// Plan B + Job 2 static checks: Main.qml routes all intents and program_registry calls
// through its backend replica, never logos.request or logos.callModuleAsync.
const mainQmlSrc = readFileSync(new URL("qml/Main.qml", import.meta.url), "utf8");
const backendCppSrc = readFileSync(new URL("src/RegistryBrowserBackend.cpp", import.meta.url), "utf8");
const labelQmlSrc = readFileSync(new URL("qml/RegistryLabel.qml", import.meta.url), "utf8");
check("qml/Main.qml uses backend replica, never logos.request", /\blogos\.request\b/.test(mainQmlSrc), false);
check("qml/Main.qml routes program_registry through backend, never logos.callModuleAsync", /\blogos\.callModuleAsync\b/.test(mainQmlSrc), false);
check("qml/Main.qml keeps Basecamp test object names (including registry.installExpect)",
  ["registry.root", "registry.installCard", "registry.install", "registry.installResult", "registry.installExpect"]
    .every((name) => mainQmlSrc.includes(`objectName: "${name}"`)), true);
check("fix 1: Main.qml requestInstall requires repositoryUrl and canOneClick",
  /function requestInstall\(target\)\s*\{\s*if \([^)]*!target\.canOneClick[^)]*!target\.repositoryUrl/.test(mainQmlSrc), true);
check("fix 1: RegistryBrowserBackend::requestInstall refuses empty repositoryUrl before apps.install",
  /void RegistryBrowserBackend::requestInstall[\s\S]*?repo\.isEmpty\(\)[\s\S]*?bad_request[\s\S]*?askIntent\(requestId,\s*QStringLiteral\("apps\.install"\)/.test(backendCppSrc), true);
{
  const reqBody = (backendCppSrc.match(/void RegistryBrowserBackend::requestInstall[\s\S]*?\n\}/) || [""])[0];
  const inserted = [...reqBody.matchAll(/params\.insert\s*\(\s*QStringLiteral\(\s*"([^"]+)"\s*\)/g)].map((m) => m[1]);
  check("job 4: RegistryBrowserBackend::requestInstall sends only name and repositoryUrl (no extra pin params yet)", inserted, ["name", "repositoryUrl"]);
  check("job 4: requestInstall comments note where version/rootHash pins go once App Manager accepts them", [
    /version[\s\S]*rootHash/.test(reqBody),
    /function requestInstall\(target\)[\s\S]*?target\.version[\s\S]*?target\.rootHash[\s\S]*?root\.backend\.requestInstall\(reqId,\s*target\.module,\s*target\.repositoryUrl\)/.test(mainQmlSrc),
  ], [true, true]);
  const installCardSrc = (mainQmlSrc.match(/objectName:\s*"registry\.installCard"[\s\S]*?NoticeText\s*\{\s*at:\s*"detail-install"\s*\}/) || [""])[0];
  const upperExpect = installCardSrc.indexOf("!installCard.installOpened");
  const installBtn = installCardSrc.indexOf('objectName: "registry.install"');
  const installRes = installCardSrc.indexOf('objectName: "registry.installResult"');
  const lowerExpect = installCardSrc.indexOf("&& installCard.installOpened");
  check("job 4: installExpect renders above install button before opening and under installResult after opening",
    upperExpect > 0 && upperExpect < installBtn && installBtn < installRes && installRes < lowerExpect, true);
}

{
  // Parse the backend allowlist from RegistryBrowserBackend.cpp.
  const block = backendCppSrc.match(/kAllowedMethods\s*=\s*\{([\s\S]*?)\};/);
  const allowed = new Set(block ? [...block[1].matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]) : []);
  check("backend allowlist parsed from RegistryBrowserBackend.cpp", allowed.size >= 15, true);
  check("backend allowlist does not expose host-only config_set", allowed.has("config_set"), false);

  // Collect every program_registry method Main.qml asks for (direct ask("..."),
  // ternary ask(cond ? "..." : "..."), prepare("..."), and RegistryLabel.qml).
  const asked = new Set();
  const unaccounted = [];
  for (const m of mainQmlSrc.matchAll(/(?<!function\s)(?<![A-Za-z0-9_.])ask\s*\(([^,\n]+)/g)) {
    const firstArg = m[1].trim();
    const lits = [...firstArg.matchAll(/"([a-z0-9_]+)"/g)].map((x) => x[1]);
    if (lits.length > 0) {
      for (const name of lits) asked.add(name);
    } else if (firstArg !== "method") {
      unaccounted.push(firstArg);
    }
  }
  for (const m of mainQmlSrc.matchAll(/(?<!function\s)\bprepare\s*\(\s*"([a-z0-9_]+)"/g)) {
    asked.add(m[1]);
  }
  for (const m of labelQmlSrc.matchAll(/callModuleAsync\s*\(\s*"program_registry"\s*,\s*"([a-z0-9_]+)"/g)) {
    asked.add(m[1]);
  }
  const missing = [...asked].filter((name) => !allowed.has(name)).sort();
  const extra = [...allowed].filter((name) => !asked.has(name)).sort();
  check("qml/Main.qml has no unaccounted dynamic ask() method expressions", unaccounted, []);
  check("every method Main.qml asks for is in RegistryBrowserBackend allowlist", missing, []);
  check("RegistryBrowserBackend allowlist has no unused methods", extra, []);
}

// ── 0.4.1: Fast list (background LNS batches, retry behind list) & ranked search ──
{
  check("0.4.1: LNS_BATCH_SIZE is 8", LNS_BATCH_SIZE, 8);
  check("0.4.1: listStatus shows Checking names while background LNS runs", [
    listStatus(st({ items: 31, total: 31, checkingNames: true, checkedNames: 8, namesTotal: 31 })),
    listStatus(st({ items: 31, total: 31, query: "wallet", shown: 2, checkingNames: true, checkedNames: 8, namesTotal: 31 })),
  ], [
    "Checking names: 8 of 31…",
    "2 matching “wallet” (the whole registry) · Checking names: 8 of 31…",
  ]);
  check("0.4.1: shouldRetryDetail retries timeout once only when behind a list call", [
    shouldRetryDetail("timeout", false, true),
    shouldRetryDetail("timeout", true, true),
    shouldRetryDetail("timeout", false, false),
    shouldRetryDetail("no_module", false, true),
  ], [true, false, false, false]);

  // mergeByAddress updates verdicts/descriptors in place and preserves bound verified verdicts.
  const rowA = unified({ address: "AddrA", seq: 10, module: "chess_ui", title: "chess_ui", is_pure_app: true, entry: { name: "chess_ui", idl: { sha256: "ha" } }, verdict: null });
  const rowB = unified({ address: "AddrB", seq: 9, module: "names_ui", title: "Names Wallet", is_pure_app: true, is_verified: true, entry: { name: "names_ui", idl: { sha256: "hb" } },
    verdict: { status: "verified", is_verified: true, binding: { entry: "AddrB", module: "names_ui", descriptor_sha256: "hb" } } });
  const incA = unified({ address: "AddrA", seq: 10, module: "chess_ui", title: "Chess", lns_name: "chess", is_pure_app: true, is_in_trust: true,
    entry: { name: "chess_ui", idl: { sha256: "ha" } }, descriptor: { module: "chess_ui", title: "Chess" }, verdict: { status: "held_in_trust", is_verified: false } });
  const incBWeak = unified({ address: "AddrB", seq: 9, module: "names_ui", title: "Names Wallet", is_pure_app: true, is_verified: false,
    entry: { name: "names_ui", idl: { sha256: "hb" } }, verdict: { status: "unchecked", is_verified: false } });
  const incExtra = unified({ address: "AddrC", seq: 8, module: "other", is_pure_app: true });
  const m1 = mergeByAddress([rowA, rowB], [incA, incBWeak, incExtra]);
  check("0.4.1: mergeByAddress merges by address, keeps order/length, keeps bound verified verdict", [
    m1.changed,
    m1.matched,
    m1.items.map((x) => x.address),
    m1.items[0].title,
    m1.items[0].verdict.status,
    m1.items[0].isInTrust,
    m1.items[1].isVerified,
    m1.items[1].verdict.status,
  ], [true, 2, ["AddrA", "AddrB"], "Chess", "held_in_trust", true, true, "verified"]);
  const m2 = mergeByAddress(m1.items, [incA]);
  check("0.4.1: mergeByAddress reports changed: false when nothing changed", m2.changed, false);

  // Ranked search (rankQuery + shownItems)
  const mkApp = (o) => unified(Object.assign({
    address: "E_" + o.module,
    seq: o.seq || 1,
    is_pure_app: true,
    module: o.module,
    title: o.title || o.module,
    lns_name: o.lns_name || "",
    entry: {
      name: o.module,
      program: o.program || APP_ID,
      description: o.entryDesc || "",
      tags: o.tags || ["app"],
      source: { repo: o.repo || "" },
    },
    descriptor: {
      module: o.module,
      title: o.descTitle || o.title || "",
      developer: o.developer || "",
      description: o.desc || "",
      note: o.note || "",
      repo: o.repo || "",
      catalog: o.catalog || "",
      trust: o.holder ? { in_trust: true, holder: o.holder, claim_repo: o.repo || "" } : null,
    },
  }, o.extra || {}));

  const namesWallet = mkApp({
    module: "names_ui", title: "Names Wallet", lns_name: "names", seq: 20,
    developer: "jefdiesel", desc: "Register and manage LNS names and LEZ accounts",
    repo: "https://github.com/jefdiesel/logos-names", tags: ["app", "wallet", "lns"],
  });
  const eWallet = mkApp({
    module: "e_wallet_ui", title: "e_wallet_ui", lns_name: "ewallet", seq: 25,
    desc: "Simple LEZ wallet with LNS names support",
    repo: "https://github.com/someone/e-wallet", tags: ["app", "in-trust"],
    holder: "the Names Wallet apps directory",
  });
  const parallelShelf = mkApp({
    module: "parallel_shelf", title: "Parallel Shelf", lns_name: "shelf", seq: 18,
    desc: "Notes and bookmarks", tags: ["app", "in-trust"],
    holder: "the Names Wallet apps directory",
    catalog: "https://nameswallet.app/basecamp/logos-repo.json",
  });
  const chessApp = mkApp({
    module: "chess_ui", title: "Chess", lns_name: "chess", seq: 30,
    desc: "Play chess on Logos", note: "Supports blitz mode",
    repo: "https://github.com/alice/logos-chess", tags: ["app", "in-trust", "game"],
    holder: "the Names Wallet apps directory",
    catalog: "https://wallet.example/basecamp/logos-repo.json",
  });
  const progEntry = unified({
    address: P, seq: 5, kind: "deployer", has_program: true, is_pure_app: false,
    module: "vest", title: "vest", program: P,
    entry: { name: "vest", program: P, description: "Token vesting", tags: ["defi"] },
  });

  const catalog = [chessApp, eWallet, namesWallet, parallelShelf, progEntry];

  check("0.4.1 search: 'wallet' does not match in-trust entry via holder text or catalog URL", [
    rankQuery(chessApp, "wallet"),
    rankQuery(parallelShelf, "wallet"),
    rankQuery(chessApp, "nameswallet"),
    rankQuery(chessApp, "directory"),
  ], [0, 0, 0, 0]);
  check("0.4.1 search: 'names wallet' puts Names Wallet first",
    shownItems(catalog, "names wallet", true).map((u) => u.module),
    ["names_ui", "e_wallet_ui"]);
  check("0.4.1 search: 'e-wallet' and 'e wallet' both find e_wallet_ui", [
    rankQuery(eWallet, "e-wallet") > 0,
    rankQuery(eWallet, "e wallet") > 0,
    rankQuery(eWallet, "e-wallet") === rankQuery(eWallet, "e wallet"),
    shownItems(catalog, "e-wallet", true).map((u) => u.module),
    shownItems(catalog, "e wallet", true).map((u) => u.module),
  ], [true, true, true, ["e_wallet_ui"], ["e_wallet_ui"]]);
  check("0.4.1 search: 'shelf' finds parallel_shelf",
    shownItems(catalog, "shelf", true).map((u) => u.module),
    ["parallel_shelf"]);
  check("0.4.1 search: 'chess' finds chess_ui",
    shownItems(catalog, "chess", true).map((u) => u.module),
    ["chess_ui"]);
  check("0.4.1 search: 'zz' finds nothing",
    shownItems(catalog, "zz", true),
    []);

  // Exact weights verification.
  const chessWordOnly = mkApp({ module: "chess_ui", title: "chess_ui", descTitle: "", lns_name: "" });
  check("0.4.1 search weights: exact=100, word=50, prog4+=40, dev=30, tag=20, desc/note/repo=10", [
    rankQuery(chessApp, "chess"),        // exact title/lns = 100
    rankQuery(chessWordOnly, "chess"),   // word of module = 50
    rankQuery(progEntry, "6ywh"),        // program id 4-char prefix = 40
    rankQuery(progEntry, "6yw"),         // <4 chars program id = 0
    rankQuery(progEntry, "8dnos"),       // non-prefix substring of program id = 0
    rankQuery(namesWallet, "jefdiesel"), // developer = 30
    rankQuery(chessApp, "blitz"),        // note = 10
    rankQuery(chessApp, "alice"),        // repo owner = 10
    rankQuery(chessApp, "game"),         // tag = 20 (above desc/note)
    rankQuery(chessApp, "app"),          // excluded tag = 0
    rankQuery(chessApp, "in-trust"),     // excluded tag = 0
    rankQuery(chessApp, "github"),       // repo host excluded = 0
    rankQuery(chessApp, "https"),        // repo scheme excluded = 0
  ], [100, 50, 40, 0, 0, 30, 10, 10, 20, 0, 0, 0, 0]);

  // Tie-break: equal scores order newest (higher seq) first.
  const tieOld = mkApp({ module: "foo_a", seq: 3, desc: "alpha tool" });
  const tieNew = mkApp({ module: "foo_b", seq: 9, desc: "alpha tool" });
  check("0.4.1 search tie-break: highest score then newest",
    shownItems([tieOld, tieNew], "alpha", true).map((u) => u.module),
    ["foo_b", "foo_a"]);

  // Main.qml static checks for 0.4.1 fast list + debounced search.
  check("0.4.1 Main.qml: 250 ms search debounce timer wired to searchField.onEdited",
    /id:\s*searchDebounceTimer[\s\S]*?interval:\s*250/.test(mainQmlSrc) && /onEdited:\s*searchDebounceTimer\.restart\(\)/.test(mainQmlSrc), true);
  check("0.4.1 Main.qml: uses Logic.shownItems, Logic.mergeByAddress, and Logic.shouldRetryDetail",
    mainQmlSrc.includes("Logic.shownItems(") && mainQmlSrc.includes("Logic.mergeByAddress(") && mainQmlSrc.includes("Logic.shouldRetryDetail("), true);
}

// ── 0.4.2: R041 review fixes ──
{
  // Finding 1 (#2): LNS-only batch must never replace a full check_app verdict (checked_at or mismatch).
  const baseRow = unified({
    address: "AddrM", seq: 12, module: "demo_ui", title: "Demo", lns_name: "demo",
    is_pure_app: true, is_verified: false,
    entry: { name: "demo_ui", idl: { sha256: "hm" } },
    verdict: null,
  });
  // Sequence 1 (in-flight race): check_app returns mismatch with checked_at, then stale LNS batch returns unchecked.
  const mismatchTimed = withVerdict(baseRow, {
    status: "mismatch", is_verified: false, checked_at: 1700000001000,
    failed_leg: "leg3_release", failed_check: "file_hash_mismatch",
    binding: { entry: "AddrM", module: "demo_ui", descriptor_sha256: "hm" },
  });
  const lnsUnchecked = unified({
    address: "AddrM", seq: 12, module: "demo_ui", title: "Demo", lns_name: "demo",
    is_pure_app: true, is_verified: false,
    entry: { name: "demo_ui", idl: { sha256: "hm" } },
    verdict: { status: "unchecked", is_verified: false, failed_leg: "leg1_lns" },
  });
  const seq1 = mergeByAddress([mismatchTimed], [lnsUnchecked]);
  check("0.4.2 #2 seq 1: late LNS unchecked does not overwrite check_app mismatch", [
    seq1.items[0].verdict.status,
    seq1.items[0].verdict.failed_check,
    seq1.items[0].isVerified,
  ], ["mismatch", "file_hash_mismatch", false]);

  // Sequence 2 (local .lgx check): uncached mismatch (even without checked_at) is not wiped by later LNS batch.
  const mismatchLocal = withVerdict(baseRow, {
    status: "mismatch", is_verified: false,
    failed_leg: "leg3_release", failed_check: "root_mismatch",
  });
  const seq2 = mergeByAddress([mismatchLocal], [lnsUnchecked]);
  check("0.4.2 #2 seq 2: subsequent LNS batch does not overwrite local .lgx mismatch", [
    seq2.items[0].verdict.status,
    seq2.items[0].verdict.failed_check,
    seq2.items[0].isVerified,
  ], ["mismatch", "root_mismatch", false]);

  // Full check_app verdict with checked_at (e.g. listed/metadata_missing) also beats LNS-only unchecked.
  const fullListed = withVerdict(baseRow, {
    status: "listed", is_verified: false, checked_at: 1700000002000,
    failed_leg: "leg2_metadata", failed_check: "metadata_missing",
    binding: { entry: "AddrM", module: "demo_ui", descriptor_sha256: "hm" },
  });
  const seqListed = mergeByAddress([fullListed], [lnsUnchecked]);
  check("0.4.2 #2: LNS unchecked does not overwrite full check_app verdict carrying checked_at", [
    seqListed.items[0].verdict.status,
    seqListed.items[0].verdict.failed_check,
  ], ["listed", "metadata_missing"]);

  // A newer full check_app verdict DOES replace an older check_app verdict.
  const newerFull = withVerdict(baseRow, {
    status: "verified_digest", is_verified: true, checked_at: 1700000009000,
    binding: { entry: "AddrM", module: "demo_ui", descriptor_sha256: "hm" },
  });
  const seqNewer = mergeByAddress([mismatchTimed], [newerFull]);
  check("0.4.2 #2: newer check_app verdict replaces older check_app verdict", [
    seqNewer.items[0].verdict.status,
    seqNewer.items[0].isVerified,
  ], ["verified_digest", true]);

  // Finding 2 (#3): runNextLnsBatch checks gen !== root.listGen before clearing lnsInFlight in both callbacks.
  const lnsBatchBody = (mainQmlSrc.match(/function runNextLnsBatch\(\)[\s\S]*?\n    \}/) || [""])[0];
  check("0.4.2 #3: runNextLnsBatch checks listGen before clearing lnsInFlight in both callbacks", [
    /ask\("list_unified"[\s\S]*?function\(v\)\s*\{\s*if \(gen !== root\.listGen\) return\s*lnsInFlight = false/.test(lnsBatchBody),
    /function\(e,\s*code\)\s*\{\s*if \(gen !== root\.listGen\) return\s*lnsInFlight = false/.test(lnsBatchBody),
  ], [true, true]);

  // Finding 3 (#1): status line shows "Checking apps: 2 of 5…" and Main.qml queues background check_app.
  check("0.4.2 #1: listStatus shows Checking apps while background app checks run", [
    listStatus(st({ items: 31, total: 31, checkingApps: true, checkedApps: 2, appsTotal: 5 })),
    listStatus(st({ items: 31, total: 31, query: "wallet", shown: 2, checkingApps: true, checkedApps: 2, appsTotal: 5 })),
  ], [
    "Checking apps: 2 of 5…",
    "2 matching “wallet” (the whole registry) · Checking apps: 2 of 5…",
  ]);
  check("0.4.2 #1: Main.qml runs background check_app queue using Logic.pickBgAppChecks and Logic.applyVerdictByAddress",
    mainQmlSrc.includes("Logic.pickBgAppChecks(") && mainQmlSrc.includes("Logic.applyVerdictByAddress(")
      && /ask\("check_app"[\s\S]*?\{\s*background:\s*true\s*\}/.test(mainQmlSrc), true);
  check("0.4.2 #1: BG_APP_CHECK_LIMIT is 6", BG_APP_CHECK_LIMIT, 6);
  {
    const mkUnchecked = (i, extra) => unified(Object.assign({
      address: "U" + i, seq: 100 - i, module: "app_" + i, title: "App " + i, lns_name: "app" + i,
      is_pure_app: true, is_verified: false,
      entry: { name: "app_" + i, idl: { sha256: "h" + i } },
      verdict: { status: "unchecked", is_verified: false, failed_leg: "leg1_lns" },
    }, extra || {}));
    const batch = [
      mkUnchecked(1),
      mkUnchecked(2, { verdict: { status: "held_in_trust", is_verified: false } }),
      mkUnchecked(3, { verdict: { status: "listed", is_verified: false } }),
      mkUnchecked(4, { verdict: { status: "unchecked", is_verified: false, checked_at: 1700000000000 } }),
      mkUnchecked(5, { lns_name: "" }),
      mkUnchecked(6, { is_verified: true, verdict: { status: "verified_digest", is_verified: true, binding: { entry: "U6", module: "app_6", descriptor_sha256: "h6" } } }),
      mkUnchecked(7),
      mkUnchecked(8),
      mkUnchecked(9),
      mkUnchecked(10),
      mkUnchecked(11),
      mkUnchecked(12),
    ];
    const first = pickBgAppChecks(batch, [], BG_APP_CHECK_LIMIT);
    check("0.4.2 #1: pickBgAppChecks picks only unchecked LNS-record entries and caps at 6",
      first, ["U1", "U7", "U8", "U9", "U10", "U11"]);
    check("0.4.2 #1: pickBgAppChecks respects already-seen cap across batches",
      pickBgAppChecks([mkUnchecked(12), mkUnchecked(13)], first, BG_APP_CHECK_LIMIT), []);
    check("0.4.2 #1: pickBgAppChecks deduplicates seen addresses",
      pickBgAppChecks([mkUnchecked(1), mkUnchecked(7)], ["U1"], BG_APP_CHECK_LIMIT), ["U7"]);

    // Bound verified verdict from background check_app populates Verified filter; unbound does not.
    const rows = [mkUnchecked(1), mkUnchecked(7)];
    check("0.4.2 #1: Verified filter starts at 0 before background check_app", filterItems(rows, "verified", "").length, 0);
    const boundOk = applyVerdictByAddress(rows, "U1", {
      status: "verified_digest", is_verified: true, checked_at: 1700000010000,
      binding: { entry: "U1", module: "app_1", descriptor_sha256: "h1" },
    });
    check("0.4.2 #1: bound check_app verdict counts in Verified filter", [
      boundOk.changed,
      boundOk.updated.isVerified,
      filterItems(boundOk.items, "verified", "").map((u) => u.address),
    ], [true, true, ["U1"]]);
    const unbound = applyVerdictByAddress(boundOk.items, "U7", {
      status: "verified", is_verified: true, checked_at: 1700000010000,
      binding: { entry: "U7", module: "app_7", descriptor_sha256: "WRONG" },
    });
    check("0.4.2 #1: unbound background check_app verdict never counts as Verified", [
      unbound.updated.isVerified,
      filterItems(unbound.items, "verified", "").map((u) => u.address),
    ], [false, ["U1"]]);

    // runNextAppCheck checks listGen before clearing appCheckInFlight in both callbacks.
    const appCheckBody = (mainQmlSrc.match(/function runNextAppCheck\(\)[\s\S]*?\n    \}/) || [""])[0];
    check("0.4.2 #1: runNextAppCheck checks listGen before clearing appCheckInFlight in both callbacks", [
      /ask\("check_app"[\s\S]*?function\(v\)\s*\{\s*if \(gen !== root\.listGen\) return\s*appCheckInFlight = false/.test(appCheckBody),
      /function\(e,\s*code\)\s*\{\s*if \(gen !== root\.listGen\) return\s*appCheckInFlight = false/.test(appCheckBody),
    ], [true, true]);
  }

  // Finding 5 (#5): search strips leading lns:// or lns: and treats :()[]"',; as spaces.
  {
    const lnsNames = unified({
      address: "S1", seq: 20, is_pure_app: true, module: "names_ui", title: "Names Wallet", lns_name: "names",
      entry: { name: "names_ui", tags: ["app", "lns"], description: 'Manage (LEZ) "Logos" [beta], \'fast\'; key:val' },
      descriptor: { module: "names_ui", title: "Names Wallet", lns_name: "names" },
    });
    const lnsChess = unified({
      address: "S2", seq: 30, is_pure_app: true, module: "chess_ui", title: "Chess", lns_name: "chess",
      entry: { name: "chess_ui", tags: ["app"] },
      descriptor: { module: "chess_ui", title: "Chess", lns_name: "chess" },
    });
    check("0.4.2 #5: search strips leading lns:// and lns: (but keeps bare lns)", [
      rankQuery(lnsNames, "lns://names"),
      rankQuery(lnsNames, "lns:names"),
      rankQuery(lnsNames, "LNS://Names"),
      rankQuery(lnsChess, "lns://chess"),
      rankQuery(lnsNames, "lns") > 0,
      shownItems([lnsNames, lnsChess], "lns://chess", true).map((u) => u.module),
    ], [100, 100, 100, 100, true, ["chess_ui"]]);
    check("0.4.2 #5: searchNorm treats :()[]\"',; as spaces", [
      rankQuery(lnsNames, "lez") > 0,
      rankQuery(lnsNames, "logos") > 0,
      rankQuery(lnsNames, "beta") > 0,
      rankQuery(lnsNames, "fast") > 0,
      rankQuery(lnsNames, "key") > 0,
      rankQuery(lnsNames, "val") > 0,
    ], [true, true, true, true, true, true]);
  }

  // Finding 6 (#6): program-id prefix only for hasProgram; exact primary word (50) beats longer-word prefix (45).
  {
    const synthId = "Chat1111111111111111111111111111111111111111";
    const pureApp = unified({
      address: "P1", seq: 15, is_pure_app: true, has_program: false,
      module: "notes_ui", title: "Notes", program: synthId,
      entry: { name: "notes_ui", program: synthId, tags: ["app"] },
    });
    const realProg = unified({
      address: "P2", seq: 14, kind: "deployer", is_pure_app: false, has_program: true,
      module: "messenger_prog", title: "Messenger", program: synthId,
      entry: { name: "messenger_prog", program: synthId, tags: [] },
    });
    check("0.4.2 #6: program-id prefix weight 40 applies only when hasProgram is true", [
      rankQuery(pureApp, "chat"),
      rankQuery(realProg, "chat"),
    ], [0, 40]);

    const nw = unified({
      address: "W1", seq: 20, is_pure_app: true, has_program: false,
      module: "names_ui", title: "Names Wallet", lns_name: "names",
      entry: { name: "names_ui", tags: ["app"] },
      descriptor: { module: "names_ui", title: "Names Wallet" },
    });
    const wc = unified({
      address: "W2", seq: 25, is_pure_app: true, has_program: false,
      module: "walletconnect_ui", title: "WalletConnect", lns_name: "wc",
      entry: { name: "walletconnect_ui", tags: ["app"] },
      descriptor: { module: "walletconnect_ui", title: "WalletConnect" },
    });
    check("0.4.2 #6: exact primary word (50) outranks longer-word prefix (45)", [
      rankQuery(nw, "wallet"),
      rankQuery(wc, "wallet"),
      shownItems([wc, nw], "wallet", true).map((u) => u.module),
    ], [50, 45, ["names_ui", "walletconnect_ui"]]);
  }

  // Finding 7 (#7): appending page 2+ preserves list.contentY via replaceItemsKeepingScroll.
  {
    const loadListBody = (mainQmlSrc.match(/function loadList\(more\)[\s\S]*?\n    \}/) || [""])[0];
    const loadLegacyBody = (mainQmlSrc.match(/function loadLegacy\(more\)[\s\S]*?\n    \}/) || [""])[0];
    check("0.4.2 #7: loadList and loadLegacy keep scroll position when appending page 2+", [
      /if \(more\) replaceItemsKeepingScroll\(items\.concat\(got\)\)/.test(loadListBody),
      /if \(more\) replaceItemsKeepingScroll\(items\.concat\(got\)\)/.test(loadLegacyBody),
    ], [true, true]);
    check("0.4.2 #7: clampScrollY keeps scroll offset within [0, contentHeight - viewportHeight]", [
      clampScrollY(240, 1200, 500),
      clampScrollY(900, 1200, 500),
      clampScrollY(120, 400, 500),
      clampScrollY(-20, 1200, 500),
      clampScrollY(NaN, 1200, 500),
    ], [240, 700, 0, 0, 0]);
  }
}

// ── 0.4.3: R043 user-journey review fixes ──
{
  // 0b: unbound / unreadable descriptor adds a 4th "Entry descriptor" row so rows never all say Passed when not Verified.
  const unboundUnchecked = {
    status: "unchecked",
    is_verified: false,
    binding: null,
    descriptor_note: "the entry's descriptor could not be read: not found on Logos Storage or a blob mirror",
    reason: "Not bound to the entry: the entry's descriptor could not be read: not found on Logos Storage or a blob mirror",
    leg1_lns: { status: "passed" },
    leg2_metadata: { status: "passed" },
    leg3_release: { status: "passed" },
  };
  const rowsUnchecked = legRows(unboundUnchecked);
  check("0.4.3 #0b: unbound unchecked verdict adds 4th Entry descriptor row (not all Passed)", [
    rowsUnchecked.length,
    rowsUnchecked[3] && rowsUnchecked[3].label,
    rowsUnchecked[3] && rowsUnchecked[3].state,
    rowsUnchecked[3] && rowsUnchecked[3].failed,
    rowsUnchecked.every((r) => r.state === "passed"),
  ], [4, "4. Entry descriptor", "unchecked", true, false]);

  const unboundMismatch = Object.assign({}, unboundUnchecked, {
    status: "mismatch",
    descriptor_note: "the entry's descriptor names module \"other\", not \"names_ui\"",
  });
  const rowsMismatch = legRows(unboundMismatch);
  check("0.4.3 #0b: unbound mismatch verdict marks 4th Entry descriptor row failed", [
    rowsMismatch.length,
    rowsMismatch[3] && rowsMismatch[3].state,
    rowsMismatch[3] && rowsMismatch[3].failed,
  ], [4, "failed", true]);

  const boundVerified = {
    status: "verified_digest",
    is_verified: true,
    binding: { entry: "E1", module: "names_ui", descriptor_sha256: "hh" },
    leg1_lns: { status: "passed" },
    leg2_metadata: { status: "passed" },
    leg3_release: { status: "passed" },
  };
  const cardMatch = unified({ address: "E1", module: "names_ui", entry: { name: "names_ui", idl: { sha256: "hh" } } });
  const cardOther = unified({ address: "E2", module: "names_ui", entry: { name: "names_ui", idl: { sha256: "hh" } } });
  check("0.4.3 #0b: bound verified verdict keeps 3 passed rows; mismatched card adds 4th unchecked row", [
    legRows(boundVerified, cardMatch).length,
    legRows(boundVerified, cardOther).length,
    legRows(boundVerified, cardOther)[3] && legRows(boundVerified, cardOther)[3].state,
  ], [3, 4, "unchecked"]);

  // 0 & 2: initial list never waits for network descriptor fetches or background LNS/app checks.
  check("0.4.3 #0/#2: initial listOptions sets fetch_descriptors: false and check_lns: false",
    listOptions("all", "", "").options,
    { filter: "all", limit: 25, check_lns: false, fetch_descriptors: false });
  check("0.4.3 #0/#2: background batch listOptions enables both check_lns and fetch_descriptors",
    listOptions("all", "Cur", "", { check_lns: true, fetch_descriptors: true, limit: LNS_BATCH_SIZE }).options,
    { filter: "all", limit: 8, check_lns: true, fetch_descriptors: true, after: "Cur" });
  {
    const loadListBody = (mainQmlSrc.match(/function loadList\(more\)[\s\S]*?\n    \}/) || [""])[0];
    const lnsBatchBody = (mainQmlSrc.match(/function runNextLnsBatch\(\)[\s\S]*?\n    \}/) || [""])[0];
    check("0.4.3 #0: loadList does not start background checks until fast chain pages finish", [
      /lnsQueueTimer\.stop\(\)/.test(loadListBody),
      /appCheckTimer\.stop\(\)/.test(loadListBody),
      /next === "" \|\| pagesRead >= maxPages/.test(loadListBody),
      /fetch_descriptors:\s*true/.test(lnsBatchBody),
    ], [true, true, true, true]);
  }
  // mergeByAddress also brings in descriptor release version when background batch arrives.
  {
    const fastRow = unified({ address: "A1", seq: 10, is_pure_app: true, module: "vesting_ui", title: "vesting_ui", version: "0.11.1", descriptor: null });
    const bgRow = unified({ address: "A1", seq: 10, is_pure_app: true, module: "vesting_ui", title: "Vest", version: "0.11.2", is_installable: true, descriptor: { module: "vesting_ui", title: "Vest", catalog: "https://example.org/repo.json" } });
    const m = mergeByAddress([fastRow], [bgRow]);
    check("0.4.3 #2: mergeByAddress updates title, descriptor, and version from background batch", [
      m.changed,
      m.items[0].title,
      m.items[0].version,
      !!m.items[0].descriptor,
    ], [true, "Vest", "0.11.2", true]);
  }

  // 1: Fresh/Stale contradiction on community listing whose program's deployer entry is stale.
  {
    const namesCommunity = unified({
      address: "NW1", seq: 29, kind: { third_party: { publisher: Q } },
      is_pure_app: false, has_program: true, program_status: "fresh",
      module: "names_ui", title: "Names Wallet", lns_name: "nameswallet",
      verdict: { status: "listed", is_verified: false },
    });
    const staleResolved = { deployer: { name: "lns-registry" }, freshness: { status: "stale" } };
    const freshResolved = { deployer: { name: "lns-registry" }, freshness: { status: "fresh" } };
    const noDepResolved = { deployer: null, freshness: { status: "fresh" } };
    check("0.4.3 #1: detailPills labels Listing: Fresh + Deployer: Stale when community and deployer differ", [
      detailPills(namesCommunity, staleResolved).map((p) => p.text),
      detailPills(namesCommunity, freshResolved).map((p) => p.text),
      detailPills(namesCommunity, noDepResolved).map((p) => p.text),
    ], [
      ["Listed", "Community", "Listing: Fresh", "Deployer: Stale"],
      ["Listed", "Community", "Fresh"],
      ["Listed", "Community", "Fresh"],
    ]);
  }
  check("0.4.3 #1: freshnessText attributes deployer status on community entries", [
    freshnessText({ status: "stale" }, "community").text,
    freshnessText({ status: "fresh" }, "community").text,
    freshnessText({ status: "stale" }, "deployer").text,
  ], [
    "Deployer entry is stale: the program now runs other code than its deployer registered",
    "Deployer entry is fresh: the program runs the code its deployer registered",
    "Stale: the program now runs other code than registered",
  ]);

  // 3: Search improvements (chunk tech, names, names wallet, registry, wallet tag weight).
  {
    const mk = (o) => unified(Object.assign({
      address: o.address || ("ADDR_" + o.module),
      seq: o.seq || 1,
      kind: o.kind || { third_party: { publisher: Q } },
      is_pure_app: o.is_pure_app !== undefined ? o.is_pure_app : true,
      has_program: o.has_program !== undefined ? o.has_program : false,
      module: o.module,
      title: o.title || o.module,
      lns_name: o.lns_name || "",
      entry: {
        name: o.module,
        program: o.program || P,
        description: o.desc || "",
        tags: o.tags || ["app"],
        source: { repo: o.repo || "" },
      },
      descriptor: o.noDesc ? null : {
        module: o.module,
        title: o.title || o.module,
        lns_name: o.lns_name || "",
        developer: o.developer || "",
        description: o.desc || "",
        note: o.note || "",
        repo: o.repo || "",
      },
    }));

    const chunkTech = mk({ module: "chunktech", title: "ChunkTech", lns_name: "names", seq: 30, desc: "Store files on LEZ; pays with Names Wallet", repo: "https://github.com/jefdiesel/logos-names" });
    const namesWallet = mk({ module: "names_ui", title: "Names Wallet", lns_name: "names", seq: 29, tags: ["app", "wallet", "lns"], repo: "https://github.com/jefdiesel/logos-names" });
    const namesWallet243 = mk({ module: "names_ui", title: "Names Wallet", lns_name: "nameswallet", seq: 29, tags: ["app", "wallet", "lns"], repo: "https://github.com/jefdiesel/logos-names" });
    const namesNoDesc = mk({ module: "names_ui", title: "names_ui", lns_name: "nameswallet", seq: 29, tags: ["app", "wallet", "lns"], noDesc: true });
    const descNames = mk({ module: "other_app", title: "Other App", seq: 40, desc: "Works with names and wallets" });
    const hushrate = mk({ module: "hushrate_ui", title: "Hushrate Miner", seq: 32, desc: "Mine Monero; payouts go straight to your wallet" });
    const mcpApp = mk({ module: "logos_mcp_app", title: "logos_mcp_app", seq: 34, note: "Signs with any LEZ wallet" });
    const eWallet = mk({ module: "e_wallet_ui", title: "e_wallet_ui", seq: 20, tags: ["app", "wallet"] });
    const lnsProg = mk({ module: "lns-registry", title: "lns-registry", kind: "deployer", is_pure_app: false, has_program: true, seq: 10, tags: [], desc: "LNS name registry program", noDesc: true });
    const tokProg = mk({ module: "token", title: "token", kind: "deployer", is_pure_app: false, has_program: true, seq: 11, tags: [], desc: "Standard LEZ token used by wallets", noDesc: true });
    const progRegApp = mk({ module: "registry_browser", title: "Program Registry", is_pure_app: true, has_program: false, seq: 5, tags: ["app"], desc: "Browse the LEZ Program Registry" });

    check("0.4.3 #3: 'chunk tech' and 'chunktech' both find ChunkTech", [
      rankQuery(chunkTech, "chunk tech") > 0,
      rankQuery(chunkTech, "chunktech") > 0,
      rankQuery(eWallet, "ewallet") > 0,
    ], [true, true, true]);

    check("0.4.3 #3: 'names' puts Names Wallet first over ChunkTech and description matches", [
      shownItems([descNames, chunkTech, namesWallet], "names", true)[0].module,
      shownItems([descNames, chunkTech, namesWallet243], "names", true)[0].module,
    ], ["names_ui", "names_ui"]);

    check("0.4.3 #3: 'names wallet' does not return programs matching only one word",
      shownItems([namesWallet, lnsProg, tokProg], "names wallet", true).map((u) => u.module),
      ["names_ui"]);

    check("0.4.3 #3: 'registry' puts Program Registry app before lns-registry program",
      shownItems([lnsProg, progRegApp], "registry", true).map((u) => u.module),
      ["registry_browser", "lns-registry"]);

    check("0.4.3 #3: 'wallet' puts Names Wallet (tag wallet) above description/note mentions",
      shownItems([mcpApp, hushrate, chunkTech, namesNoDesc], "wallet", true)[0].module,
      "names_ui");
  }

  // 4: Add -> Preview scrolls the error into view and places NoticeText next to Preview.
  {
    const prepBody = (mainQmlSrc.match(/function preparePlan\(\)[\s\S]*?\n    \}/) || [""])[0];
    const previewErrScrolls = (prepBody.match(/"add-preview"\)[\s\S]{0,60}scrollAddToEnd/g) || []).length;
    check("0.4.3 #4: preparePlan scrolls every add-preview error into view", previewErrScrolls >= 4, true);
  }

  // 5: Guess from repository prefers metadata.json (inspect_repo) over repo URL slug, falls back cleanly.
  {
    const fromMeta = applyRepoGuess("https://github.com/jefdiesel/vest", {
      found: true, source: "metadata.json", module: "vesting_ui", lns_name: "vest", modules: ["vesting_ui"],
    });
    const multiMeta = applyRepoGuess("https://github.com/jefdiesel/logos-names", {
      found: true, source: "metadata.json", module: "names_ui", lns_name: "names", modules: ["names_ui", "chunktech"],
    });
    const fallback = applyRepoGuess("https://github.com/jefdiesel/vest", { found: false, source: "url" });
    const badMod = applyRepoGuess("https://github.com/jefdiesel/vest", { found: true, module: "../evil" });
    check("0.4.3 #5: applyRepoGuess prefers metadata.json name & lns_name over repo slug", [
      fromMeta.module, fromMeta.fromMetadata, fromMeta.lnsName,
      multiMeta.module, multiMeta.hint.includes("chunktech"),
      fallback.module, fallback.fromMetadata,
      badMod.module, badMod.fromMetadata,
    ], [
      "vesting_ui", true, "vest",
      "names_ui", true,
      "vest", false,
      "vest", false,
    ]);
  }

  // 6: Layout checks in Main.qml (Install card before trustBox/checkCard; narrow Back outside Flickable; Clear does not shift Search).
  {
    const detailStart = mainQmlSrc.indexOf("id: detail\n");
    const detailSlice = mainQmlSrc.slice(detailStart, mainQmlSrc.indexOf("id: addFlick"));
    const idxInstall = detailSlice.indexOf("id: installCard");
    const idxTrust = detailSlice.indexOf("visible: !!detail.trust");
    const idxCheck = detailSlice.indexOf("id: checkCard");
    const idxBack = mainQmlSrc.indexOf('label: "‹ Back to the list"');
    const idxDetailFlick = mainQmlSrc.indexOf("id: detailFlick");
    const clearLine = (mainQmlSrc.match(/Action\s*\{\s*label:\s*"Clear"[^\n]*/) || [""])[0];
    check("0.4.3 #6: layout (Install before trust & Three checks, narrow Back outside Flickable, Clear always in layout)", [
      idxInstall > 0 && idxTrust > idxInstall && idxCheck > idxInstall,
      idxBack > 0 && idxBack < idxDetailFlick,
      !clearLine.includes("visible:") && clearLine.includes("enabledNow:"),
    ], [true, true, true]);
  }

  // 7: Wording (Install Local Package, friendly platform labels, repo-only Installable pill, author-only Update/Freeze, Field cursorPosition=0).
  {
    check("0.4.3 #7a: uses 'Install Local Package' instead of 'Install from file'", [
      openPackagesOutcome({ ok: true }).text.includes("Install Local Package"),
      !openPackagesOutcome({ ok: true }).text.includes("Install from file"),
      mainQmlSrc.includes("Install Local Package"),
      !mainQmlSrc.includes("Install from file"),
    ], [true, true, true, true]);

    check("0.4.3 #7b: platformLabel formats host platform triples in plain words", [
      platformLabel("darwin-arm64"),
      platformLabel("linux-amd64"),
      platformLabel("linux-arm64"),
      platformLabel("darwin-amd64"),
      mainQmlSrc.includes("Logic.platformLabel(root.hostPlatform)"),
    ], ["macOS (Apple chip)", "Linux (x86-64)", "Linux (ARM64)", "macOS (Intel)", true]);

    const repoApp = unified({
      address: "I1", seq: 10, is_pure_app: true, is_installable: true, module: "chunktech",
      descriptor: { module: "chunktech", catalog: "https://logos-names.wrapit.workers.dev/basecamp/logos-repo.json", release: { version: "0.5.1", files: [{ file: "chunktech.lgx" }] } },
    });
    const manualApp = unified({
      address: "I2", seq: 11, is_pure_app: true, is_installable: true, module: "onesecret_ui",
      descriptor: { module: "onesecret_ui", catalog: null, release: { version: "0.3.5", files: [{ file: "onesecret_ui-darwin-arm64.lgx" }] } },
    });
    const badCatalogApp = unified({
      address: "I3", seq: 12, is_pure_app: true, is_installable: true, module: "bad_ui",
      descriptor: { module: "bad_ui", catalog: "http://127.0.0.1/repo.json", release: { version: "0.1.0", files: [{ file: "bad.lgx" }] } },
    });
    check("0.4.3 #7c: Installable pill counts only entries with a validated https:// Basecamp repository",
      filterItems([repoApp, manualApp, badCatalogApp], "installable", "").map((u) => u.module),
      ["chunktech"]);

    check("0.4.3 #7d: isEntryAuthor gates Update/Freeze controls to the entry's own author", [
      isEntryAuthor(up, ""),
      isEntryAuthor(up, Q),
      isEntryAuthor(up, P),
      isEntryAuthor(up, "Public/" + P),
      mainQmlSrc.includes("readonly property bool isAuthor: Logic.isEntryAuthor(u, root.myAccount)"),
      mainQmlSrc.includes("visible: detail.isAuthor"),
    ], [false, false, true, true, true, true]);

    check("0.4.3 #7e: Field resets cursorPosition to 0 when unfocused so start of long description is not cut off",
      /onTextChanged:\s*if\s*\(!activeFocus\)\s*cursorPosition\s*=\s*0/.test(mainQmlSrc),
      true);
  }

  // 8: Held-in-trust claim steps always show .well-known/lns-claim.txt (not only when failed_check === 'lns_held_in_trust').
  {
    const parallelShelfTrust = unified({
      address: "PS1", seq: 31, is_pure_app: true, module: "parallel_shelf", title: "Parallel Shelf",
      lns_name: "parallelshelf", claims_in_trust: true, author: Q,
      entry: { name: "parallel_shelf", tags: ["app", "in-trust"], author: Q },
      verdict: { status: "listed", is_verified: false, failed_check: "lns_not_registered", failed_leg: "leg1_lns", leg1_lns: { status: "failed", check: "lns_not_registered" } },
    });
    const tlUnreg = trustListing(parallelShelfTrust, parallelShelfTrust.verdict);
    const tlNull = trustListing(parallelShelfTrust, null);
    check("0.4.3 #8: held-in-trust listing always shows .well-known/lns-claim.txt claim steps", [
      tlUnreg.steps.some((s) => s.includes(".well-known/lns-claim.txt") && s.includes("transfer lns:parallelshelf to")),
      tlNull.steps.some((s) => s.includes(".well-known/lns-claim.txt") && s.includes("transfer lns:parallelshelf to")),
    ], [true, true]);
  }
}

// ── 0.4.4: Live testnet search fixture (from 0.4.3 run ref/shots/j4-*.png & ref/REVIEW.md) ──
{
  const mkLive = (o) => unified({
    address: o.address || ("LIVE_" + o.seq + "_" + o.module),
    seq: o.seq,
    kind: o.kind || { third_party: { publisher: Q } },
    is_pure_app: o.is_pure_app !== undefined ? o.is_pure_app : !o.has_program,
    has_program: !!o.has_program,
    program_status: o.has_program ? "fresh" : "pure-app",
    program: o.program || APP_ID,
    module: o.module,
    title: o.title || o.module,
    version: o.version || "0.1.0",
    lns_name: o.lns_name || "",
    is_in_trust: !!o.in_trust,
    is_verified: !!o.verified,
    entry: {
      name: o.module,
      version: o.version || "0.1.0",
      program: o.program || APP_ID,
      description: o.entryDesc || "",
      tags: o.tags || (o.noDesc ? [] : ["app"]),
      source: { repo: o.repo || "" },
    },
    descriptor: o.noDesc ? null : {
      module: o.module,
      title: o.title || o.module,
      lns_name: o.lns_name || "",
      developer: o.developer || "",
      description: o.desc || "",
      note: o.note || "",
      repo: o.repo || "",
      catalog: o.catalog || "",
    },
  });

  // Real entries from the 0.4.3 live testnet run (ref/shots/j4-*.png, ref/JOURNEYS.md, ref/REVIEW.md).
  const liveEntries = [
    mkLive({ seq: 41, module: "logos_pioneers", title: "Logos Pioneers", version: "0.5.6", has_program: true, program: "4TDED2KZZ3tCWF2786uX7hgtUNTfuHpvN3fuav6p1mG2", lns_name: "nameswallet", developer: "jefdiesel", repo: "https://github.com/jefdiesel/lp0001-nft-gate", desc: "Logos Pioneers NFT gate on LEZ" }),
    mkLive({ seq: 40, module: "tablic", title: "Tablić", version: "0.6.3", in_trust: true, lns_name: "tablic", desc: "Classic card game on Logos" }),
    mkLive({ seq: 39, module: "ridge_fire", title: "Ridge Fire", version: "0.4.2", in_trust: true, lns_name: "ridgefire", desc: "Arcade game on Basecamp" }),
    mkLive({ seq: 38, module: "osm_app", title: "OSM on Logos", version: "1.7.1", in_trust: true, lns_name: "osmmirror", desc: "OpenStreetMap mirror; listed in the registry" }),
    mkLive({ seq: 37, module: "logos_tower", title: "Logos Tower", version: "2.0.5", in_trust: true, lns_name: "logostower", desc: "Tower defense game on Logos" }),
    mkLive({ seq: 36, module: "logos_ski", title: "Logos Ski", version: "1.16.0", in_trust: true, lns_name: "logosski", desc: "Skiing game on Logos" }),
    mkLive({ seq: 35, module: "bleu_forum", title: "Logos Forum (bleu)", version: "0.1.0", in_trust: true, lns_name: "bleuforum", desc: "Decentralized forum on Logos" }),
    mkLive({ seq: 34, module: "logos_mcp", title: "logos-mcp", version: "0.13.0", in_trust: true, lns_name: "logosmcp", note: "Pays through any LEZ wallet" }),
    mkLive({ seq: 33, module: "logos_agents", title: "logos-agents", version: "0.3.2", in_trust: true, lns_name: "logosagents", desc: "Agent toolkit on Logos" }),
    mkLive({ seq: 32, module: "hushrate_ui", title: "Hushrate Miner", version: "0.9.3", in_trust: true, lns_name: "hushrate", desc: "Mine Monero; payouts go straight to your wallet" }),
    mkLive({ seq: 31, module: "parallel_shelf", title: "Parallel Shelf", version: "0.3.6", in_trust: true, lns_name: "parallelshelf", developer: "uNexpectedR", repo: "https://github.com/uNexpectedR/Parallel-Shelf", desc: "Bookmarks and reading shelf" }),
    mkLive({ seq: 30, module: "chunktech", title: "ChunkTech", version: "0.5.1", has_program: true, program: "Gh1qTEPBjXcSTrWFuyG5vH3WqtKYesMCHoALGCjKCRVb", lns_name: "nameswallet", developer: "jefdiesel", repo: "https://github.com/jefdiesel/logos-names", desc: "Chunked file storage on LEZ", note: "Pays through any LEZ wallet" }),
    mkLive({ seq: 29, module: "names_ui", title: "Names Wallet", version: "0.24.3", has_program: true, verified: true, program: "7UDc3BkLYFtZnzrztiui4zZidXAcGYg1LVGbk3xqTB3U", lns_name: "nameswallet", developer: "jefdiesel", repo: "https://github.com/jefdiesel/logos-names", tags: ["app", "wallet", "lns"], desc: "LNS name registry and LEZ wallet" }),
    mkLive({ seq: 28, module: "vesting_ui", title: "Vest", version: "0.11.2", has_program: true, verified: true, program: "Ag79cViDXWm9GaSeWF5CnRMjpMTVSwrdVpWzSCSYz4WE", lns_name: "vest", developer: "jefdiesel", repo: "https://github.com/jefdiesel/vest", desc: "Token vesting app on LEZ; works with Names Wallet and the registry" }),
    mkLive({ seq: 27, module: "vest", title: "vest", version: "0.11.1", kind: "deployer", has_program: true, program: "Ag79cViDXWm9GaSeWF5CnRMjpMTVSwrdVpWzSCSYz4WE", repo: "https://github.com/jefdiesel/vest", tags: ["vesting"], noDesc: true }),
    mkLive({ seq: 26, module: "atomic_swap_maker", title: "LEZ Atomic Swaps: Maker", version: "0.4.3", in_trust: true, lns_name: "atomicswapmaker", desc: "Atomic swap maker; pays with any LEZ wallet" }),
    mkLive({ seq: 25, module: "vesting_ui", title: "LEZ Vesting (yayguru)", version: "0.3.0", in_trust: true, lns_name: "yayvesting", desc: "Vesting interface by yayguru" }),
    mkLive({ seq: 24, module: "atomic_swap_taker", title: "LEZ Atomic Swaps: Taker", version: "0.4.3", in_trust: true, lns_name: "atomicswaptaker", desc: "Atomic swap taker; pays with any LEZ wallet" }),
    mkLive({ seq: 23, module: "presence_pilot", title: "Basecamp Presence", version: "0.1.4", in_trust: true, lns_name: "presencepilot", developer: "IP3-Studio", repo: "https://github.com/IP3-Studio/basecamp-presence" }),
    mkLive({ seq: 22, module: "onesecret_ui", title: "OneSecret", version: "0.3.5", in_trust: true, lns_name: "onesecret", developer: "IP3-Studio", repo: "https://github.com/IP3-Studio/onesecret" }),
    mkLive({ seq: 21, module: "e_wallet_ui", title: "Wallez", version: "0.4.4", in_trust: true, lns_name: "wallez", desc: "LEZ wallet app" }),
    mkLive({ seq: 19, module: "logos_fns", title: "Logos FNS", version: "0.6.5", in_trust: true, lns_name: "logosfns", desc: "File naming system for Logos names" }),
    mkLive({ seq: 18, module: "basecamp_chess", title: "Basecamp Chess", version: "0.3.1", in_trust: true, lns_name: "basecampchess", developer: "IP3-Studio", repo: "https://github.com/IP3-Studio/basecamp-chess" }),
    mkLive({ seq: 16, module: "ata", title: "ata", version: "0.1.0", has_program: true, program: "CvZx111111111111111111111111111111111111GMeQ", entryDesc: "Associated Token Account program (used with Names Wallet)", noDesc: true }),
    mkLive({ seq: 15, module: "nft", title: "nft", version: "0.1.0", has_program: true, program: "DCRR111111111111111111111111111111111111mw6w", entryDesc: "NFT program on LEZ (compatible with Names Wallet)", noDesc: true }),
    mkLive({ seq: 14, module: "stablecoin", title: "stablecoin", version: "0.1.0", has_program: true, program: "6nAH1111111111111111111111111111111111113d8X", entryDesc: "Stablecoin program on LEZ (compatible with Names Wallet)", noDesc: true }),
    mkLive({ seq: 13, module: "token_mint_authority", title: "token_mint_authority", version: "0.1.0", has_program: true, program: "5xNv111111111111111111111111111111111111etDx", entryDesc: "Token mint authority program (compatible with Names Wallet)", noDesc: true }),
    mkLive({ seq: 12, module: "twap_oracle", title: "twap_oracle", version: "0.1.0", has_program: true, program: "8fLu111111111111111111111111111111111111Mqd9", entryDesc: "TWAP price oracle program (compatible with Names Wallet)", noDesc: true }),
    mkLive({ seq: 11, module: "amm", title: "amm", version: "0.1.0", has_program: true, program: "Amm11111111111111111111111111111111111111111", entryDesc: "Automated market maker program (compatible with Names Wallet)", noDesc: true }),
    mkLive({ seq: 10, module: "token", title: "token", version: "0.1.0", has_program: true, program: "Tok11111111111111111111111111111111111111111", entryDesc: "Fungible token program on LEZ (compatible with Names Wallet)", noDesc: true }),
    mkLive({ seq: 9, module: "offline_zcash", title: "Offline Zcash", version: "unreleased", in_trust: true, lns_name: "offlinezcash", desc: "Offline Zcash wallet" }),
    mkLive({ seq: 4, module: "vest-token", title: "vest-token", version: "0.4.1", kind: "deployer", has_program: true, program: "DtFU1111111111111111111111111111111111118BzD", repo: "https://github.com/jefdiesel/vest", noDesc: true }),
    mkLive({ seq: 3, module: "lns-nft", title: "lns-nft", version: "0.3.0", kind: "deployer", has_program: true, program: "7vU4111111111111111111111111111111111111x3po", repo: "https://github.com/jefdiesel/logos-names", noDesc: true }),
    mkLive({ seq: 2, module: "lns-registry", title: "lns-registry", version: "8.2.0", kind: "deployer", has_program: true, program: "7UDc3BkLYFtZnzrztiui4zZidXAcGYg1LVGbk3xqTB3U", repo: "https://github.com/jefdiesel/logos-names", entryDesc: "LNS name registry program", noDesc: true }),
    mkLive({ seq: 1, module: "vest", title: "vest", version: "0.11.1", kind: "deployer", has_program: true, program: "H4BEP7pMFjS2tiZmPfRgjfYUeMkC8A3U5VmFRs8UeDN", repo: "https://github.com/jefdiesel/vest", tags: ["vesting"], noDesc: true }),
    mkLive({ seq: 0, module: "lez_program_registry", title: "lez_program_registry", version: "0.1.0", kind: "deployer", has_program: true, program: "6yM4pBfzJfKFXGzrnUF4GPurGfCnVDYRJfdnCqDLGiCP", repo: "https://github.com/jefdiesel/lez-program-registry", entryDesc: "LEZ Program Registry", noDesc: true }),
  ];

  // Program Registry app listing (the entry a user means when typing "registry").
  const liveRegistryApp = mkLive({
    seq: 1,
    module: "registry_browser",
    title: "Program Registry",
    version: "0.4.4",
    has_program: true,
    program: "6yM4pBfzJfKFXGzrnUF4GPurGfCnVDYRJfdnCqDLGiCP",
    lns_name: "programregistry",
    developer: "jefdiesel",
    repo: "https://github.com/jefdiesel/lez-program-registry",
    tags: ["app"],
    desc: "Browse the LEZ Program Registry",
  });

  // 1. Typo: chunktek finds ChunkTech #1 (8+ letters, edit distance 2), scored below exact/prefix matches.
  const chunktekHits = shownItems(liveEntries, "chunktek", true);
  check("0.4.4 live search: 'chunktek' finds ChunkTech first",
    chunktekHits.map((u) => u.module),
    ["chunktech"]);
  const lnsTypoOnly = mkLive({ seq: 51, module: "app_xyz", title: "App XYZ", lns_name: "chunktech", desc: "Other" });
  const exactDescChunktek = mkLive({ seq: 52, module: "note_app", title: "Note App", desc: "Mentions chunktek directly" });
  check("0.4.4 live search: typo score is strictly below every exact and prefix match", [
    rankQuery(liveEntries.find((u) => u.module === "chunktech"), "chunktek") > 0,
    rankQuery(liveEntries.find((u) => u.module === "chunktech"), "chunktek") < 10,
    rankQuery(lnsTypoOnly, "chunktek") > 0,
    rankQuery(lnsTypoOnly, "chunktek") < 10,
    shownItems([liveEntries.find((u) => u.module === "chunktech"), exactDescChunktek], "chunktek", true).map((u) => u.module),
    shownItems(liveEntries, "chunk tek", true).map((u) => u.module),
    shownItems(liveEntries, "paralel shelf", true).map((u) => u.module),
    rankQuery(liveEntries.find((u) => u.module === "hushrate_ui"), "monero"),
    rankQuery(liveEntries.find((u) => u.module === "parallel_shelf"), "shlef"),  // 5-letter dist-2 rejected under maxDist 1
    rankQuery(liveEntries.find((u) => u.module === "parallel_shelf"), "shlf"),   // <5 letters: no typo match
    rankQuery(liveEntries.find((u) => u.module === "names_ui"), "walet") > 0,    // 5 letters, dist 1 to "wallet"
    rankQuery(liveEntries.find((u) => u.module === "names_ui"), "walet") < 10,
  ], [true, true, true, true, ["note_app", "chunktech"], ["chunktech"], ["parallel_shelf"], 10, 0, 0, true, true]);

  // 2. registry: Program Registry app ranks above bare programs and above hyphenated lns-registry;
  //    even without registry_browser, lez_program_registry ranks above hyphenated lns-registry (#2).
  const regWithApp = shownItems(liveEntries.concat([liveRegistryApp]), "registry", true);
  check("0.4.4 live search: 'registry' puts Program Registry app first, above bare programs and hyphenated lns-registry",
    regWithApp.map((u) => u.module),
    ["registry_browser", "lez_program_registry", "lns-registry"]);
  check("0.4.4 live search: 'registry' without registry_browser still ranks lez_program_registry above hyphenated lns-registry",
    shownItems(liveEntries, "registry", true).map((u) => u.module),
    ["lez_program_registry", "lns-registry"]);
  const hyphenApp = mkLive({ seq: 99, module: "lns-registry", title: "lns-registry", version: "1.0.0", desc: "Hyphenated app id" });
  check("0.4.4 live search: 'registry' app with title/module word beats newer app with hyphenated id only",
    shownItems([hyphenApp, liveRegistryApp], "registry", true).map((u) => u.module),
    ["registry_browser", "lns-registry"]);

  // 3. Noise: wallet & names wallet drop description/note-only noise (incl. 7 DeFi programs) when real matches exist,
  //    while keeping Names Wallet first and still finding description-only entries when no real match exists.
  const defiIds = new Set(["ata", "nft", "stablecoin", "token_mint_authority", "twap_oracle", "amm", "token"]);
  const walletHits = shownItems(liveEntries, "wallet", true).map((u) => u.module);
  check("0.4.4 live search: 'wallet' puts Names Wallet first and drops description/note-only noise", [
    walletHits,
    walletHits.some((m) => defiIds.has(m)),
  ], [["names_ui", "e_wallet_ui"], false]);

  const namesWalletHits = shownItems(liveEntries, "names wallet", true).map((u) => u.module);
  check("0.4.4 live search: 'names wallet' puts Names Wallet first and excludes DeFi programs and Vest", [
    namesWalletHits[0],
    namesWalletHits.some((m) => defiIds.has(m)),
    namesWalletHits.includes("vesting_ui"),
  ], ["names_ui", false, false]);

  // Description/note-only queries still work when no structured match exists, and multi-word desc-only needs every word.
  check("0.4.4 live search: description-only query finds matching entry when no real match exists", [
    shownItems(liveEntries, "monero", true).map((u) => u.module),
    shownItems(liveEntries, "mine monero", true).map((u) => u.module),
    shownItems(liveEntries, "monero zcash", true).map((u) => u.module),
  ], [["hushrate_ui"], ["hushrate_ui"], []]);

  // Multi-word entry matching only through description/note text needs every query word in description/note text
  // (not split across unrelated fields or missing a word).
  const halfDesc = mkLive({ seq: 50, module: "foo_prog", title: "foo_prog", has_program: true, entryDesc: "Compatible with LEZ wallet", noDesc: true });
  check("0.4.4 live search: multi-word description-only match requires every query word there", [
    rankQuery(halfDesc, "names wallet"),
    rankQuery(liveEntries.find((u) => u.module === "ata"), "names wallet") > 0,
  ], [0, true]);

  // Verify the other live J4 queries still return the expected #1 results.
  check("0.4.4 live search: existing live J4 queries stay accurate", [
    shownItems(liveEntries, "names", true)[0].module,
    shownItems(liveEntries, "vest", true)[0].module,
    shownItems(liveEntries, "vesting", true)[0].module,
    shownItems(liveEntries, "chunktech", true)[0].module,
    shownItems(liveEntries, "chunk tech", true)[0].module,
    shownItems(liveEntries, "shelf", true)[0].module,
    shownItems(liveEntries, "parallel shelf", true)[0].module,
    shownItems(liveEntries, "jefdiesel", true).length,
    shownItems(liveEntries, "IP3-Studio", true).length,
    shownItems(liveEntries, "Ag79cViD", true)[0].module,
    shownItems(liveEntries, "lns://vest", true)[0].module,
  ], [
    "names_ui",
    "vesting_ui",
    "vesting_ui",
    "chunktech",
    "chunktech",
    "parallel_shelf",
    "parallel_shelf",
    10,
    3,
    "vesting_ui",
    "vesting_ui",
  ]);
}

console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
