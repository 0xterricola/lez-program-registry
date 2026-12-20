// The registry browser's own logic, kept out of Main.qml so `node registry_browser/logic.test.mjs`
// can check it (a QML engine is not needed). Inputs are the program_registry module's answers.

/** Text from the chain or from an app, safe to show as ONE line: every line or paragraph break
 * (\n, \r, U+2028, U+2029, …) becomes a visible "⏎", so a value can't add lines of its own to a
 * card; controls, bidirectional overrides and isolates, zero-width and other invisible
 * characters (soft hyphen, U+180E, U+2060–2064, U+206A–206F, U+FFF9–FFFB, tags) are dropped.
 * Every Text in this app is also plain text (no markup). */
export function clean(s) {
  return String(s === undefined || s === null ? "" : s).replace(/\r\n|[\n\r\u000B\u000C\u0085\u2028\u2029]/g, "\u23CE").replace(/[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\uFFF9-\uFFFB]|\uDB40[\uDC00-\uDC7F]/g, "");
}

/** "6YWH…VayN": an account id short enough for one line. */
export function shortId(id) {
  const s = String(id || "");
  return s.length <= 12 ? s : s.slice(0, 4) + "…" + s.slice(-4);
}

/** A module reply parsed as far as it goes: modules answer with JSON text, sometimes wrapped twice. */
export function parsed(reply) {
  for (let depth = 0; depth < 2 && typeof reply === "string"; depth++) {
    try { reply = JSON.parse(reply); } catch (e) { break; }
  }
  return reply;
}

/** `{ok, value, error, code}` from a module reply, whatever shape it came in. */
export function answer(reply) {
  const r = parsed(reply);
  if (r === undefined || r === null || r === "")
    return { ok: false, value: null, error: "The program_registry module didn't answer in time.", code: "timeout" };
  if (typeof r !== "object" || r.success === undefined)
    return { ok: false, value: null, error: "The program_registry module is missing or out of date: install it from the catalog.", code: "no_module" };
  return { ok: !!r.success, value: r.value, error: r.error || "", code: r.code || "" };
}

/** Which kind of entry a listed item is: "deployer", "community" or "unverified". */
export function kindOf(item) {
  const k = item && item.kind;
  if (k === "deployer") return "deployer";
  if (k && typeof k === "object" && k.third_party) return "community";
  return "unverified";
}

/** The badge for a kind: its words and whether it is proven by the chain. */
export function kindBadge(kind) {
  if (kind === "deployer") return { text: "Deployer", proven: true, note: "Written by the program's own header key: only who can deploy or upgrade the program could write it." };
  if (kind === "community") return { text: "Community", proven: false, note: "Written by someone else about this program. The chain proves who wrote it, not that it is right." };
  return { text: "Unverified", proven: false, note: "This record is not where the registry would put it." };
}

/** The entry's LNS publisher name (plain lowercase, without `lns:`), or "". */
function entryPublisher(u) {
  if (!u) return "";
  const rawLabel = u.entry && typeof u.entry.author_label === "string" && /^lns:/i.test(u.entry.author_label.trim()) ? u.entry.author_label : "";
  return lnsNameText(u.lnsName || (u.descriptor && u.descriptor.lns_name) || rawLabel);
}

/** The detail header's explanation of who wrote an entry. Third-party entries keep the
 *  "Written by someone else…" caveat unless their bound app check is Verified (digest or full),
 *  in which case it names the LNS publisher (not a key) and notes that name, repo and release agree. */
export function detailKindNote(u, verdict) {
  if (!u) return "";
  if (u.kind === "community") {
    const status = shownStatus(verdict, u);
    if (status === "verified" || status === "verified_digest") {
      const pub = entryPublisher(u);
      return pub
        ? `Listed by lns:${pub}. Its LNS name, repository and release agree.`
        : "Listed by its LNS publisher. Its LNS name, repository and release agree.";
    }
  }
  return kindBadge(u.kind).note;
}

/** On a page that isn't the deployer entry, the status and IDL shown come from the program's
 * deployer entry (`resolve_program`, `get_idl` answer for the program): say so. */
export function programSectionNote(kind) {
  return kind === "deployer" ? "" : "The status and IDL below are the program's deployer entry's, not this entry's own.";
}

/** Freshness words for a `resolve_program` answer's `freshness`. When `kind` is not `"deployer"`
 *  (e.g. a community app listing), states explicitly that the status belongs to the program's
 *  deployer entry so it never contradicts the listing's own pill. */
export function freshnessText(f, kind) {
  const s = f && f.status;
  const community = !!kind && kind !== "deployer";
  if (s === "fresh") {
    return {
      text: community ? "Deployer entry is fresh: the program runs the code its deployer registered" : "Runs the registered code",
      tone: "good",
    };
  }
  if (s === "stale") {
    return {
      text: community ? "Deployer entry is stale: the program now runs other code than its deployer registered" : "Stale: the program now runs other code than registered",
      tone: "warn",
    };
  }
  if (s === "no-program") return { text: "No program is deployed at this id", tone: "warn" };
  return { text: "", tone: "dim" };
}

/** One line about a `get_idl` answer: its calls when the format is known, "available, format not
 * recognised" when it is not, or why it is unavailable. Also reads the older `{status: "ok" |
 * "unavailable: …", idl}` answers of program_registry before 0.3. */
export function idlSummary(v) {
  if (!v) return { ok: false, text: "IDL not loaded", instructions: [] };
  // Every field came from Storage or the chain: one inert line each (M1).
  const fmt = v.format ? ` (${clean(v.format)}${v.format_version ? " " + clean(v.format_version) : ""})` : "";
  if (v.status === "ok") {
    const calls = Array.isArray(v.calls) && v.calls.length ? v.calls.map((c) => c && c.name)
      : v.idl && Array.isArray(v.idl.instructions) ? v.idl.instructions.map((i) => i && i.name) : [];
    const ins = calls.filter(Boolean).map((n) => clean(n));
    return { ok: true, text: `IDL${fmt}: ${ins.length} instruction${ins.length === 1 ? "" : "s"} (checked against the chain's sha256)`, instructions: ins };
  }
  if (v.status === "unknown-format")
    return { ok: true, text: `IDL available${fmt}, format not recognised: the bytes match the chain, but this app can't read its calls.`, instructions: [] };
  const why = v.reason || String(v.status || "unknown").replace(/^unavailable:\s*/, "");
  return { ok: false, text: `IDL unavailable: ${clean(String(why).replace(/^unavailable:\s*/, ""))}. The entry still shows; its interface can't be read right now.`, instructions: [] };
}

/** A `program_label` answer as the words a RegistryLabel shows. */
export function labelText(v, programId) {
  if (!v) return shortId(programId);
  if (v.kind === "deployer" || v.kind === "community") {
    let t = `${clean(v.name)} v${clean(v.version)}`;
    t += v.kind === "deployer" ? ` by ${v.author_short || shortId(v.author)}` : " · community";
    if (v.verified) t += " ✓";
    if (v.stale) t += " · stale";
    if (v.deployed === false) t += " · not deployed";
    return t;
  }
  return shortId(programId);
}

/** A version for display: "v1.2.0", but a word such as "unreleased" stays a word (never "vunreleased"). */
export function versionText(v) {
  const s = clean(v);
  if (!s) return "";
  return /^[0-9]/.test(s) ? "v" + s : s;
}

/** "4521978" as "4,521,978" (plain digits only; anything else is returned cleaned, as is). */
export function groupDigits(n) {
  const s = clean(n === undefined || n === null ? "" : String(n));
  return /^[0-9]+$/.test(s) ? s.replace(/\B(?=([0-9]{3})+(?![0-9]))/g, ",") : s;
}

/** Whether a hex value is all zeros: the registry's "none given" (no commit, no image, no build). */
export function isZeroHex(s) {
  return typeof s === "string" && s.length >= 8 && /^0+$/.test(s);
}

/** The cost of a change in words, from its summary (`max_fee`, `max_gas`), or "". Fees are in LEZ. */
export function costLine(s) {
  if (!s || (!s.max_fee && !s.max_gas)) return "";
  if (s.max_fee) return `Costs at most ${groupDigits(s.max_fee)} LEZ in fees${s.max_gas ? ` (gas limit ${groupDigits(s.max_gas)})` : ""}.`;
  return `Gas limit ${groupDigits(s.max_gas)}; the fee is worked out when it is sent.`;
}

/** Where a developer claims a listing (the issue forms of this repository). */
export const CLAIM_ISSUE_URL = "https://github.com/jefdiesel/lez-program-registry/issues/new/choose";
/** How to install lezreg, and how to make its wallet account (README). */
export const INSTALL_URL = "https://github.com/jefdiesel/lez-program-registry#install";
export const WALLET_URL = "https://github.com/jefdiesel/lez-program-registry#wallet";

/** A public https address that may be opened in the browser, or "" (only what parseRepoUrl accepts). */
export function linkUrl(text) {
  const r = parseRepoUrl(text);
  return r.ok ? r.url : "";
}

/** What a button may open in the browser: this app's own pages (fixed here) as they are, and any
 *  other address only when linkUrl accepts it (chain text is never opened otherwise). */
export function openableUrl(text) {
  const t = String(text || "");
  if (t === CLAIM_ISSUE_URL || t === INSTALL_URL || t === WALLET_URL) return t;
  return linkUrl(t);
}

/** The repository's metadata.json on GitHub (where the module name is its "name"), or "". */
export function metadataUrl(repo) {
  const r = parseRepoUrl(repo);
  return r.ok && /^https:\/\/github\.com\//.test(r.url) ? `https://github.com/${r.owner}/${r.repo}/blob/HEAD/metadata.json` : "";
}

/** A date for a millisecond timestamp, or "" for none. */
export function when(ms) {
  if (!ms) return "";
  const d = new Date(Number(ms));
  return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

/** An array, or an array-like a QML model hands over (it fails Array.isArray), as an array. */
function list(x) {
  return Array.isArray(x) ? x : x && typeof x === "object" && typeof x.length === "number" ? Array.prototype.slice.call(x) : [];
}

/** A value a change writes, as one line of text. An all-zero hash is the registry's "none given"
 * and says so in words, with the zeros still named (they are what is signed). */
function valueText(key, v) {
  if (v === null || v === undefined) return "";
  if (key === "idl" || key === "archive") return `CID ${clean(v.cid)}, sha256 ${clean(v.sha256)}, ${v.size} bytes${v.peer_hint ? `, peer ${clean(v.peer_hint)}` : ""}`;
  if (key === "source") {
    const commit = isZeroHex(v.commit) ? "no git commit given (stored as zeros)" : `@ ${clean(v.commit)}`;
    const root = clean(v.docker_root);
    return `${clean(v.repo) || "(no repo)"}, ${commit}, ${root === "." || root === "" ? "from the repository's top folder" : "in " + root}${v.archive ? `; archive ${valueText("archive", v.archive)}` : ""}`;
  }
  if (key === "build") {
    if (isZeroHex(v.image_digest) && isZeroHex(v.lock_sha256))
      return `nothing to build: no builder image and no Cargo.lock given (stored as zeros); names ${clean(v.binary)} from ${clean(v.manifest_path)}`;
    return `binary ${clean(v.binary)} from ${clean(v.manifest_path)}; builder image ${clean(v.image_digest)} (${clean(v.image_tag)}), risc0-build ${clean(v.risc0_build)}, rust ${clean(v.host_risc0_rust)}, Cargo.lock ${clean(v.lock_sha256)}${list(v.features).length ? `, features ${list(v.features).map(clean).join(" ")}` : ""}${list(v.docker_env).length ? `, build environment ${list(v.docker_env).map((e) => `${clean(e.key)}=${clean(e.value)}`).join(" ")}` : ", no build environment"}`;
  }
  if (key === "image_id" && isZeroHex(v)) return "none: no LEZ program code (stored as zeros)";
  if (Array.isArray(v) || (typeof v === "object" && typeof v.length === "number")) return list(v).map(clean).join(", ") || "(none)";
  if (typeof v === "object") return clean(JSON.stringify(v));
  return clean(v) === "" ? "(empty)" : clean(v);
}

const VALUE_ORDER = ["name", "version", "description", "tags", "author_label", "author", "new_author", "revision", "program", "image_id", "idl", "source", "build"];
/** Values a first-time reader needs; the rest (ids, hashes, build) are shown after them as details. */
const PLAIN_VALUES = ["name", "version", "description", "tags", "author_label", "author", "new_author", "revision"];

/** A waiting request's card: its change's lines, then what approving uploads first. */
export function requestLines(q) {
  const lines = changeLines(q && q.change);
  for (const u of list(q && q.uploads)) {
    lines.push(`Approving first uploads ${clean(u.what)} ${clean(u.file)} (${Number(u.size) || 0} bytes) to your Storage node, under your name`);
  }
  if (list(q && q.uploads).some((u) => u.what === "app descriptor")) {
    lines.push("The entry then records the descriptor's Storage address and your Storage node's peer id, both public on chain");
  }
  return lines;
}

/** The confirm sheet of a prepared change in two parts: `main` (what it does, its cost, who pays
 * and signs, the plain values) and `details` (ids, hashes and build values). Both are signed and
 * both are shown, from the module's own decoding of it (summary.values), with full ids. */
/** What a change does, in words, for the approval card's first line (the module's names stay
 * under it in the signed details). */
const WHAT_PLAIN = {
  RegisterThirdParty: "Add an entry to the registry",
  RegisterDeployer: "Add your program to the registry, as its deployer",
  Update: "Change an entry",
  Freeze: "Freeze an entry for good",
  TransferAuthor: "Hand an entry to another author",
};

export function changeGroups(change) {
  if (!change) return { main: [], details: [] };
  const s = change.summary || {};
  // What matters most comes first, before any long value: where it spends, whether it can be
  // undone, what it can cost, who pays and signs.
  const main = [`${WHAT_PLAIN[change.what] || clean(change.what)}: entry ${clean(change.entry)}`];
  main.push(s.spends_real_funds ? `This spends real funds on ${clean(change.sequencer)}` : `Sent to ${clean(change.sequencer)}`);
  if (s.irreversible) main.push("This can't be undone: a frozen entry never changes again.");
  const cost = costLine(s);
  if (cost) main.push(cost);
  // With no payer set, lezreg pays from the first signer (it refuses unless it holds every
  // signer's key, and the module never passes Basecamp's LEZREG_PAYER on).
  const firstSigner = list(change.signers)[0];
  main.push(s.payer ? `Fee paid by ${clean(s.payer)}` : firstSigner ? `Fee paid by ${clean(firstSigner)}, the first signer` : "Fee paid by the account that signs first");
  main.push(`Signed by ${list(change.signers).map(clean).join(" and ")} with your lezreg wallet`);
  if (s.current) main.push(`Now: ${clean(s.current.name)} ${versionText(s.current.version)} (${clean(s.current.kind)}, revision ${s.current.revision}), author ${clean(s.current.author)}`);
  else if (/^Register/.test(change.what || "")) main.push("Now: no entry (this creates it)");
  const values = s.values || {};
  const details = [];
  for (const k of VALUE_ORDER.concat(Object.keys(values).filter((k) => !VALUE_ORDER.includes(k)))) {
    if (!(k in values) || k === "frozen") continue;
    let text = valueText(k, values[k]);
    if (k === "author_label" && text === "(empty)") text = "none (no LNS name)";
    (PLAIN_VALUES.includes(k) ? main : details).push(`${k.replace(/_/g, " ")}: ${text}`);
  }
  return { main: main, details: details };
}

/** Every line of the confirm sheet, plain ones first. */
export function changeLines(change) {
  const g = changeGroups(change);
  return g.main.concat(g.details);
}

/** A submitted change's state in words. */
export function jobText(job) {
  if (!job) return "";
  if (job.state === "running") return `${clean(job.what)}: sending…`;
  if (job.state === "applied") return `${clean(job.what)}: applied${job.receipt && job.receipt.block ? " in block " + job.receipt.block : ""}`;
  if (job.state === "awaiting_approval" || job.state === "denied" || job.state === "expired") return `request ${clean(job.state)}`;
  return `${clean(job.what)}: failed${job.code ? " (" + clean(job.code) + ")" : ""}: ${clean(job.error) || "no reason given"}`;
}

/** The heading of another app's waiting request. */
export function requestTitle(q) {
  if (!q || !q.change) return "";
  return `An app that calls itself "${clean(q.from) || "?"}" (name chosen by the app, unverified) asks to sign: ${clean(q.change.what)}`;
}

// ── One list of apps and programs (PLAN-APP-REGISTRY-v2 §5.1) ─────────────────────────────
// The registry IS the app listing: an entry is an app, a program, or both. No split anywhere.
// Inputs are `list_unified` items, or (with an older program_registry) `list_entries` /
// `search_name` items, which have `link` and no unified fields: unified() reads both.
// No big-integer literals or optional chaining here: QML's engine has neither.

/** The filter pills, in order. `key` is what `list_unified` takes. */
export const FILTERS = [
  { key: "all", label: "All" },
  { key: "verified", label: "Verified" },
  { key: "has_program", label: "Has program" },
  { key: "installable", label: "Installable" },
  { key: "mine", label: "Mine" },
];

/** "Public/6YWH…" or "6YWH…" as a bare base58 account id, or "" when it isn't one. */
export function accountText(s) {
  const t = String(s === undefined || s === null ? "" : s).trim().replace(/^Public\//, "");
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t) ? t : "";
}

/** How many entries each background LNS check batch covers. */
export const LNS_BATCH_SIZE = 8;

/** Maximum background `check_app` calls per list load (keeps within module and GitHub limits). */
export const BG_APP_CHECK_LIMIT = 6;

/** Decides which background task runs next: queued `check_app` calls run between LNS batches
 *  so the Verified pill populates as soon as the first batches discover LNS-published apps,
 *  while keeping only one background call in flight and pausing whenever the user is busy. */
export function nextBgStep(st) {
  if (!st || !st.unifiedOk || st.userBusy || st.lnsInFlight || st.appCheckInFlight) return "idle";
  if (Number(st.appCheckQueued || 0) > 0) return "app_check";
  if (st.lnsActive) return "lns_batch";
  return "idle";
}

/** The options for `list_unified`: `{ok, options}` or `{ok: false, error}`.
 *  Initial and search pages use `check_lns: false, fetch_descriptors: false` so chain rows
 *  (plus any cached descriptors/verdicts) render at once; background batches pass
 *  `{ check_lns: true, fetch_descriptors: true, limit: LNS_BATCH_SIZE }`. */
export function listOptions(filter, after, account, opts) {
  const key = FILTERS.some((f) => f.key === filter) ? filter : "all";
  const extra = opts && typeof opts === "object" ? opts : {};
  const lim = Number(extra.limit);
  const options = {
    filter: key,
    limit: lim > 0 ? lim : 25,
    check_lns: !!extra.check_lns,
    fetch_descriptors: !!extra.fetch_descriptors,
  };
  if (after) options.after = String(after);
  if (key === "mine") {
    const a = accountText(account);
    if (!a) return { ok: false, error: "Mine needs your account: type the account your lezreg wallet signs with." };
    options.mine_account = a;
  }
  return { ok: true, options: options };
}

/** Whether verdict `v` came from a full `check_app` run (carries its check time, or `mismatch`). */
function isFullCheckVerdict(v) {
  return !!(v && (Number(v.checked_at) > 0 || v.status === "mismatch"));
}

/** Whether verdict `v` belongs to card `u` (verified verdicts require a matching binding; other
 *  verdicts must match `u` if they carry a binding). */
function verdictMatchesCard(v, u) {
  if (!v || !u) return false;
  if (v.is_verified) return verdictBoundTo(v, u);
  if (!v.binding) return true;
  const b = v.binding;
  const e = u.entry || {};
  return !!(u.address && b.entry === u.address && b.module === (e.name || u.module) && (!e.idl || !e.idl.sha256 || b.descriptor_sha256 === e.idl.sha256));
}

/** Merges a background LNS-checked batch into the loaded list by address, keeping order and never
 *  replacing a bound verified verdict or a full `check_app` verdict (checked_at or mismatch) with
 *  an LNS-only verdict. Returns `{items, byAddress, changed, matched}`. */
export function mergeByAddress(existing, incoming) {
  const cur = list(existing);
  const incList = list(incoming);
  const incMap = {};
  for (let i = 0; i < incList.length; i++) {
    const it = incList[i];
    if (it && it.address) incMap[it.address] = it;
  }
  const next = new Array(cur.length);
  const byAddress = {};
  let changed = false;
  let matched = 0;
  for (let i = 0; i < cur.length; i++) {
    const old = cur[i];
    const inc = old && old.address ? incMap[old.address] : null;
    if (!inc) {
      next[i] = old;
      if (old && old.address) byAddress[old.address] = old;
      continue;
    }
    matched++;
    const oldFull = isFullCheckVerdict(old.verdict);
    const oldStrong = !!(old.verdict && (verdictBoundTo(old.verdict, old) || (oldFull && verdictMatchesCard(old.verdict, old))));
    const incTime = inc.verdict ? Number(inc.verdict.checked_at || 0) : 0;
    const oldTime = old.verdict ? Number(old.verdict.checked_at || 0) : 0;
    const incReplacesStrong = !!(inc.verdict && verdictMatchesCard(inc.verdict, inc) && (
      (incTime > 0 && incTime >= oldTime)
      || (!oldFull && verdictBoundTo(inc.verdict, inc))
    ));
    const keepOldVerdict = oldStrong && !incReplacesStrong;
    const mergedDesc = inc.descriptor || old.descriptor || null;
    const mergedVerdict = keepOldVerdict ? old.verdict : (inc.verdict || old.verdict || null);
    const mergedTitle = (inc.title && inc.title !== inc.module) ? inc.title : (old.title || inc.title || "");
    const incHasNote = !!(inc.descriptorNote && String(inc.descriptorNote).trim() !== "");
    const mergedDescNote = mergedDesc ? ""
      : keepOldVerdict ? (old.descriptorNote || "")
      : incHasNote ? inc.descriptorNote
      : incTime > 0 ? ""
      : (old.descriptorNote || "");
    const updated = Object.assign({}, old, {
      lnsName: inc.lnsName || old.lnsName,
      descriptor: mergedDesc,
      descriptorRejected: mergedDesc ? "" : (inc.descriptorRejected || old.descriptorRejected || ""),
      descriptorNote: mergedDescNote,
      descriptorChecked: !!(mergedDesc || old.descriptorChecked || inc.descriptorChecked),
      lnsChecked: !!(old.lnsChecked || inc.lnsChecked || mergedVerdict),
      title: mergedTitle,
      version: inc.version || old.version,
      repo: inc.repo || old.repo,
      isInstallable: !!(old.isInstallable || inc.isInstallable),
      isInTrust: keepOldVerdict ? old.isInTrust : !!inc.isInTrust,
      claimsInTrust: !!(old.claimsInTrust || inc.claimsInTrust),
      programStatus: inc.programStatus || old.programStatus,
      verdict: mergedVerdict,
      isVerified: keepOldVerdict ? old.isVerified : !!inc.isVerified,
    });
    if (JSON.stringify(updated) !== JSON.stringify(old)) changed = true;
    next[i] = updated;
    byAddress[updated.address] = updated;
  }
  return { items: next, byAddress: byAddress, changed: changed, matched: matched };
}

/** Picks entry addresses from an LNS-checked batch whose LNS name has an `app.<module>` record
 *  (LNS-only status `unchecked`, not already verified or checked by `check_app`, and not already
 *  seen in this list load), capped at `limit` total per list load. */
export function pickBgAppChecks(items, seenAddresses, limit) {
  const max = Number(limit) > 0 ? Number(limit) : BG_APP_CHECK_LIMIT;
  const seen = {};
  const prev = list(seenAddresses);
  for (let i = 0; i < prev.length; i++) {
    if (prev[i]) seen[String(prev[i])] = true;
  }
  const used = Object.keys(seen).length;
  if (used >= max) return [];
  const out = [];
  const arr = list(items);
  for (let i = 0; i < arr.length && used + out.length < max; i++) {
    const u = arr[i];
    if (!u || !u.address || seen[u.address]) continue;
    if (!u.lnsName || u.isVerified) continue;
    const v = u.verdict;
    if (!v || v.status !== "unchecked" || Number(v.checked_at) > 0) continue;
    seen[u.address] = true;
    out.push(u.address);
  }
  return out;
}

/** Merges a `check_app` verdict into `existing` by entry address using `withVerdict` (bound-verdict
 *  rules) and `mergeByAddress` (never downgrading a newer or stronger verdict). */
export function applyVerdictByAddress(existing, address, verdict) {
  const cur = list(existing);
  const addr = String(address || "");
  if (!addr || !verdict) return { items: cur, updated: null, changed: false };
  let old = null;
  for (let i = 0; i < cur.length; i++) {
    if (cur[i] && cur[i].address === addr) {
      old = cur[i];
      break;
    }
  }
  if (!old) return { items: cur, updated: null, changed: false };
  const cand = withVerdict(old, verdict);
  const m = mergeByAddress(cur, [cand]);
  return { items: m.items, updated: m.byAddress[addr] || null, changed: m.changed };
}

/** Whether a detail call that timed out behind an in-flight list call should be retried once. */
export function shouldRetryDetail(code, retried, behindList) {
  return code === "timeout" && !retried && !!behindList;
}

/** Clamps a saved vertical scroll position into `[0, max(0, contentHeight - viewportHeight)]`. */
export function clampScrollY(savedY, contentHeight, viewportHeight) {
  const y = Number(savedY);
  if (!(y > 0)) return 0;
  const maxY = Math.max(0, Number(contentHeight || 0) - Number(viewportHeight || 0));
  return Math.min(y, maxY);
}

/** A listed item in one shape, whichever call it came from. */
export function unified(item, opts) {
  const it = item || {};
  const e = it.entry || null;
  const link = it.link || null;
  const legacy = it.program_status === undefined && it.is_pure_app === undefined;
  const program = e ? e.program : link ? link.program : "";
  const name = e ? e.name : link ? link.name : "";
  const desc = it.descriptor || null;
  const descRejected = it.descriptor_rejected ? String(it.descriptor_rejected) : "";
  const descNote = !desc && it.verdict && it.verdict.descriptor_note ? clean(it.verdict.descriptor_note) : "";
  const kind = kindOf(it);
  return {
    address: String(it.address || ""),
    seq: it.seq === undefined || it.seq === null ? "" : String(it.seq),
    kind: kind,
    entry: e,
    program: String(program || ""),
    module: String(it.module || name || ""),
    title: String(it.title || (desc && desc.title) || name || ""),
    version: String(it.version || (e && e.version) || ""),
    lnsName: it.lns_name ? String(it.lns_name) : "",
    // An older module can't tell: an entry is then shown as what the chain says it is.
    isPureApp: !!it.is_pure_app,
    hasProgram: legacy ? true : !!it.has_program,
    programStatus: String(it.program_status || (it.freshness && it.freshness.status) || ""),
    isInstallable: !!it.is_installable,
    isInTrust: !!it.is_in_trust,
    // The entry says of itself that the apps directory listed it in trust for its developer (its
    // "in-trust" tag or descriptor): a claim the entry makes, never the Held-in-trust badge.
    claimsInTrust: !!it.claims_in_trust || list(e && e.tags).indexOf("in-trust") >= 0 || !!(desc && desc.trust && desc.trust.in_trust),
    repo: String((desc && desc.repo) || (e && e.source && e.source.repo) || ""),
    isVerified: !!it.is_verified,
    isDelisted: !!it.is_delisted,
    frozen: !!(e && e.frozen),
    descriptor: desc,
    descriptorRejected: descRejected,
    descriptorNote: descNote,
    descriptorChecked: !!(desc || descRejected || it.verdict || (opts && opts.descriptorChecked)),
    lnsChecked: !!(it.verdict || (opts && opts.lnsChecked)),
    verdict: it.verdict || null,
    alternatives: list(it.alternatives),
    // Who wrote this entry, and how many other cards use the same module name: a look-alike
    // or copy is its own card, never folded into another (a program_registry newer than 0.4.0).
    author: String(it.author || (e && e.author) || ""),
    sameModule: Number(it.same_module_listings || 0),
    legacy: legacy,
  };
}

/** The badge for a three-check verdict status. */
export function verdictBadge(status) {
  if (status === "verified") return { text: "Verified ✓", tone: "good", note: "Its LNS name, its repository's metadata.json and its release files agree." };
  if (status === "verified_digest") return { text: "Verified (digest)", tone: "good", note: "LNS name, repository and the release's SHA-256 agree; the full package is checked when installed." };
  if (status === "held_in_trust") return { text: "Held in trust", tone: "warn", note: "Listed for its developer: the LNS name is held in trust for them to claim, and vouches for no files." };
  if (status === "mismatch") return { text: "Mismatch !", tone: "bad", note: "The name, the repository or the release files disagree: don't install it." };
  if (status === "unchecked") return { text: "Listed (unchecked)", tone: "dim", note: "A check could not be run right now; it never counts as verified." };
  return { text: "Listed", tone: "dim", note: "Listed in the registry; not verified by its developer's LNS name yet." };
}

/** Words for each check that can fail (lezreg-sdk `FailedCheck::code`). */
const CHECK_WORDS = {
  no_lns_name: "The entry names no LNS name (an author label lns:<name>).",
  invalid_lns_name: "The LNS name it claims is not a valid name.",
  lns_not_registered: "Its LNS name is not registered.",
  lns_ambiguous: "Its LNS name sets this app's record (or forward) more than once, so it vouches for nothing.",
  lns_held_in_trust: "Its LNS name is held in trust for the developer to claim; it has no app record.",
  lns_not_published: "Its LNS name has no app record for this module.",
  lns_record_malformed: "Its LNS name's app record can't be read.",
  metadata_unavailable: "The repository's metadata.json could not be read.",
  metadata_missing: "The repository has no metadata.json on its default branch.",
  metadata_malformed: "The repository's metadata.json is not valid.",
  metadata_module_mismatch: "metadata.json names another module.",
  metadata_author_missing: "metadata.json doesn't say \"author\": \"lns:<name>\".",
  metadata_author_mismatch: "metadata.json names another LNS name as its author.",
  no_release: "The repository has no release with a .lgx package yet (or give a downloaded .lgx below to check it).",
  release_unavailable: "The release files could not be read.",
  release_missing_target_file: "The release has no package for this module.",
  release_origin_mismatch: "A release file comes from another repository than the entry's.",
  root_mismatch: "A package's files don't hash to its own root.",
  manifest_module_mismatch: "A package's manifest names another module.",
  manifest_author_mismatch: "A package's manifest names another author.",
  release_root_mismatch: "A package's root differs from the one the LNS record names.",
  release_missing_sha256: "The LNS record names no file SHA-256.",
  file_hash_mismatch: "A file's SHA-256 differs from the one the LNS record names.",
  manifest_hash_mismatch: "A package's manifest.json SHA-256 differs from the LNS record's.",
  version_mismatch: "The release version differs from the LNS record's.",
  sibling_mismatch: "Another module the same name publishes disagrees with its own record.",
  sibling_unvouched: "The release also ships a module the LNS name has no record for.",
  lns_forwarded: "Its LNS name forwards to another name; a forward is not followed for verification.",
  descriptor_mismatch: "The entry's descriptor (files, catalog, programs, repository or page) disagrees with what the LNS name vouches for.",
  author_not_holder: "The account that wrote this entry does not hold the LNS name it claims (anyone can write lns:<name> in a label).",
};

/** One check's failure in words, or "" for none. */
export function checkText(code) {
  return code ? (CHECK_WORDS[code] || `Check ${clean(code)} failed.`) : "";
}

const LEGS = [
  { key: "leg1_lns", label: "1. LNS name record" },
  { key: "leg2_metadata", label: "2. Repository metadata.json" },
  { key: "leg3_release", label: "3. Release files" },
];

/** The checks of a verdict, each `{label, state, text, failed}`; `failed` marks the one that
 *  decided. When the verdict could not be bound to the entry's own descriptor (or is not bound to
 *  card `u`), adds a fourth "4. Entry descriptor" row so the rows never all read Passed when the
 *  verdict is not Verified. */
export function legRows(v, u) {
  if (!v) return [];
  const rows = LEGS.map((leg) => {
    const o = v[leg.key] || {};
    const state = o.status === "passed" || o.status === "failed" || o.status === "unchecked" ? o.status : "not_checked";
    let text = state === "passed" ? "Passed" : state === "not_checked" ? "Not reached (an earlier check decided)" : "";
    if (state === "failed") text = checkText(o.check) + (o.reason ? ` (${clean(o.reason)})` : "");
    if (state === "unchecked") text = `Could not be checked: ${clean(o.reason) || "no reason given"}`;
    return { label: leg.label, state: state, text: text, failed: v.failed_leg === leg.key };
  });
  const allPassed = rows.every((r) => r.state === "passed");
  const hasDescNote = !!(v.descriptor_note && String(v.descriptor_note).trim() !== "");
  const verifiedUnbound = !!(u && (v.status === "verified" || v.status === "verified_digest") && !verdictBoundTo(v, u));
  const unboundAllPassed = allPassed && (!v.is_verified || !v.binding || verifiedUnbound);
  if (hasDescNote || verifiedUnbound || unboundAllPassed) {
    const isMismatch = v.status === "mismatch";
    const note = hasDescNote
      ? clean(v.descriptor_note)
      : "This result is not bound to this entry as it is now: check it again.";
    rows.push({
      label: "4. Entry descriptor",
      state: isMismatch ? "failed" : "unchecked",
      text: isMismatch ? note : `Could not be checked: ${note}`,
      failed: true,
    });
  }
  return rows;
}

/** One line on which check decided the verdict, or "" when all passed. */
export function failedLine(v, u) {
  if (u && v && (v.status === "verified" || v.status === "verified_digest") && !verdictBoundTo(v, u)) {
    return v.descriptor_note ? `Not bound to this entry: ${clean(v.descriptor_note)}` : "This result is not about this entry as it is now: check it again.";
  }
  if (!v || v.is_verified) return "";
  const leg = LEGS.filter((l) => l.key === v.failed_leg)[0];
  return leg ? `Decided by check ${leg.label}: ${checkText(v.failed_check)}` : clean(v.reason);
}

/** Whether a title mixes Latin, Cyrillic and Greek letters or uses full-width or mathematical
 *  letters: a look-alike of another app's name (M7). Plain ranges, no Unicode property escapes
 *  (Qt's JavaScript engine). */
export function hasConfusableTitle(title) {
  const s = String(title == null ? "" : title);
  if (/[\uFF21-\uFF3A\uFF41-\uFF5A]|\uD835[\uDC00-\uDFFF]/.test(s)) return true;
  const scripts = [/[A-Za-z\u00C0-\u024F]/.test(s), /[\u0400-\u04FF]/.test(s), /[\u0370-\u03FF]/.test(s)].filter(Boolean).length;
  return scripts > 1;
}

/** Whether verdict `v` is verified and bound to exactly the card `u` (entry, module, descriptor hash). */
export function verdictBoundTo(v, u) {
  if (!v || !v.is_verified || !u) return false;
  const b = v.binding;
  const e = u.entry || {};
  return !!(b && u.address && b.entry === u.address && b.module === (e.name || u.module) && e.idl && b.descriptor_sha256 === e.idl.sha256);
}

/** The status the detail view shows for verdict `v` on card `u`: a verified status not bound to
 *  that card (no binding, another entry, an updated descriptor) reads "unchecked" (N8). */
export function shownStatus(v, u) {
  if (!v) return u && u.isInTrust ? "held_in_trust" : "listed";
  const s = v.status;
  if ((s === "verified" || s === "verified_digest") && !verdictBoundTo(v, u)) return "unchecked";
  return s;
}

/** Whether entry `u` already has a settled full verdict (bound verified, mismatch, held_in_trust,
 *  or a timed `check_app` result). */
function hasSettledVerdict(u) {
  if (!u || !u.verdict) return false;
  const v = u.verdict;
  return !!(u.isVerified
    || v.status === "mismatch"
    || v.status === "held_in_trust"
    || Number(v.checked_at) > 0);
}

/** Whether entry `u`'s verdict pill is still pending a background or open-entry check:
 *  - its address is queued (`appCheckQueue`) or currently being checked (`appCheckCurrent` / `detailCheckAddr`), or
 *  - it is an app entry with no verdict yet while initial loading or LNS batches run (`lnsActive`)
 *    and its LNS batch has not reached it yet (`!u.lnsChecked`).
 *  Returns false for bare programs, settled verdicts, or once LNS and app checks are idle. */
export function isVerdictPending(u, st) {
  if (!u || !st || u.legacy || !isAppDetail(u)) return false;
  if (hasSettledVerdict(u)) return false;
  const addr = String(u.address || "");
  if (addr) {
    if (st.appCheckCurrent && String(st.appCheckCurrent) === addr) return true;
    if (st.detailCheckAddr && String(st.detailCheckAddr) === addr) return true;
    const q = list(st.appCheckQueue);
    for (let i = 0; i < q.length; i++) {
      if (String(q[i] || "") === addr) return true;
    }
  }
  if ((st.lnsActive || (st.loading && st.unifiedOk !== false)) && !u.verdict && !u.lnsChecked) return true;
  return false;
}

/** The pills a row shows: the verdict for an app, Deployer/Community and code status for a program. */
export function rowPills(u, st) {
  const out = [];
  const pending = isVerdictPending(u, st);
  const isApp = u.isPureApp || !!u.verdict || pending;
  if (isApp) {
    if (pending) {
      out.push({ text: "Checking…", tone: "dim" });
    } else {
      let status = u.verdict ? u.verdict.status : u.isInTrust ? "held_in_trust" : "listed";
      // A verified verdict that is not bound to this entry never shows as verified here.
      if ((status === "verified" || status === "verified_digest") && !u.isVerified) status = "unchecked";
      const b = verdictBadge(status);
      // Listed by the apps directory for its developer: say so, not a bare "Listed".
      if (u.claimsInTrust && (status === "listed" || status === "unchecked")) out.push({ text: "Listed in trust", tone: "warn" });
      else out.push({ text: b.text, tone: b.tone });
    }
  }
  if (u.hasProgram) {
    const k = kindBadge(u.kind);
    out.push({ text: k.text, tone: k.proven ? "good" : "warn" });
    if (u.programStatus === "fresh") out.push({ text: "Fresh", tone: "good" });
    else if (u.programStatus === "stale") out.push({ text: "Stale", tone: "warn" });
    else if (u.programStatus === "no-program") out.push({ text: "No program", tone: "warn" });
  }
  if (u.frozen) out.push({ text: "frozen", tone: "dim" });
  if (u.alternatives.length) out.push({ text: `+${u.alternatives.length} listing${u.alternatives.length === 1 ? "" : "s"}`, tone: "dim" });
  if (u.sameModule > 0) out.push({ text: `${u.sameModule} other listing${u.sameModule === 1 ? "" : "s"} of ${clean(u.module)}`, tone: "warn" });
  if (hasConfusableTitle(u.title)) out.push({ text: "look-alike letters in its title", tone: "warn" });
  return out;
}

function programStatusPill(status, prefix) {
  const p = prefix ? prefix + ": " : "";
  if (status === "fresh") return { text: p + "Fresh", tone: "good" };
  if (status === "stale") return { text: p + "Stale", tone: "warn" };
  if (status === "no-program") return { text: p + "No program", tone: "warn" };
  return null;
}

/** Detail-header pills: like `rowPills(u)`, but when a community listing's own code status
 *  differs from the program's deployer entry's status (`resolved`), labels both side by side
 *  (`Listing: Fresh` + `Deployer: Stale`) so the header never contradicts the page body. */
export function detailPills(u, resolved, st) {
  const base = rowPills(u, st);
  if (!u || !u.hasProgram || u.kind === "deployer") return base;
  const depStatus = resolved && resolved.deployer && resolved.freshness ? String(resolved.freshness.status || "") : "";
  if (!depStatus || depStatus === u.programStatus) return base;
  const ownLabel = u.programStatus === "fresh" ? "Fresh" : u.programStatus === "stale" ? "Stale" : u.programStatus === "no-program" ? "No program" : "";
  const out = [];
  let replaced = false;
  for (let i = 0; i < base.length; i++) {
    if (!replaced && ownLabel && base[i].text === ownLabel) {
      const lp = programStatusPill(u.programStatus, "Listing");
      const dp = programStatusPill(depStatus, "Deployer");
      if (lp) out.push(lp);
      if (dp) out.push(dp);
      replaced = true;
    } else {
      out.push(base[i]);
    }
  }
  if (!replaced) {
    const dp = programStatusPill(depStatus, "Deployer");
    if (dp) out.push(dp);
  }
  return out;
}

/** For a listing the apps directory made in trust for its developer (and not verified): what it
 *  is, in plain words, and how the developer claims it (README, docs/APPS.md, the website's
 *  `.well-known/lns-claim.txt` flow, and the claim-app issue form). `{title, text, steps, url}`,
 *  or null for any other entry. */
export function trustListing(u, verdict) {
  if (!u || (!u.claimsInTrust && !u.isInTrust) || u.isVerified) return null;
  const name = u.lnsName ? clean(u.lnsName) : "";
  const module = clean(u.module);
  let text = "The apps directory listed this app from its public repository so people can find it, and keeps the listing in trust for the app's developer, who has not claimed it yet. "
    + "It is not the developer's own entry and vouches for no files: check the repository before you install anything.";
  if (u.author) text += ` (The entry says this of itself, with its "in-trust" tag; it was written by account ${shortId(u.author)}.)`;
  const steps = [];
  steps.push(`1. Register your LNS name in the Names Wallet${name ? ` (this listing suggests lns://${name}; a name you already hold works too)` : ""}.`);
  if (name) {
    steps.push(`   To claim lns://${name} for free if the directory holds it in trust: commit .well-known/lns-claim.txt on your repository's default branch containing "transfer lns:${name} to <your account id>" (no GitHub issue needed).`);
  } else {
    steps.push(`   If your LNS name is held in trust for you: commit .well-known/lns-claim.txt on your repository's default branch containing "transfer lns:<your name> to <your account id>" and the directory transfers it to you for free.`);
  }
  steps.push(`2. Put "author": "lns:<your name>" in metadata.json on your repository's default branch, and publish a release with its .lgx.`);
  steps.push(`3. Vouch for the release from your name: lezreg app record <your .lgx> --upload prints a names set-text line; run it (your name signs it).`);
  if (u.hasProgram && u.program) steps.push(`   Its own LEZ program, if you deployed it: lezreg adopt ${clean(u.program)} registers you as its deployer (header key in your wallet).`);
  steps.push(`4. Open the "Add, claim or remove a Basecamp app" form (Claim my listed app). Your entry then shows as vouched for by your name and this listing goes away. lezreg claim ${module} says which check still fails.`);
  return { title: "Listed in trust for its developer", text: text, steps: steps, url: CLAIM_ISSUE_URL };
}

/** The row's second line: lns://name · program id (or "app") · #seq. */
export function rowSubtitle(u) {
  const parts = [];
  if (u.lnsName) parts.push(`lns://${clean(u.lnsName)}`);
  parts.push(u.isPureApp ? "app (no program)" : `program ${shortId(u.program)}`);
  if (u.seq !== "") parts.push(`#${clean(u.seq)}`);
  return parts.join("  ·  ");
}

/** Whether the list should read every page by itself: a search or a filter covers the whole
 *  registry, not just the pages loaded so far. */
export function wantsAllPages(query, filter) {
  return String(query || "") !== "" || (filter || "all") !== "all";
}

/** Whether `filterLoadingLine` is already showing loading progress under a non-All filter,
 *  so `listStatus` does not repeat a second loading count in the list card. */
function pillShowsLoading(st) {
  if (!st || st.problem || st.all === false) return false;
  const key = st.filter || "all";
  if (key === "all") return false;
  if (st.loading && st.items) return true;
  if (st.checkingNames || st.lnsActive) return true;
  if (st.checkingApps && key === "verified") return true;
  return false;
}

/** The line above the list. `st`: {loading, problem, query, filter, shown, items, total, next, all,
 *  lnsActive, checkingNames, checkedNames, namesTotal, checkingApps, checkedApps, appsTotal}
 *  (counts are numbers; `all` = the list reads every page while searching or filtering). */
export function listStatus(st) {
  if (st.problem) return clean(st.problem);
  const narrowing = wantsAllPages(st.query, st.filter);
  if (st.loading && !st.items) return "Reading the registry…";
  const pillLoading = pillShowsLoading(st);
  if (st.loading && !pillLoading) return narrowing ? `Searching the whole registry: ${st.items} entries read so far…` : `Reading more: ${st.items} of ${st.total} entries…`;
  const scope = (!narrowing || pillLoading) ? "" : st.next ? ` in the newest ${st.items} entries only (More reads older ones)` : st.all === false ? "" : " (the whole registry)";
  if (st.checkingNames && !pillLoading) {
    const checked = Number(st.checkedNames || 0);
    const ofTotal = Number(st.namesTotal || st.items || st.total || 0);
    const checking = `Checking names: ${checked} of ${ofTotal}…`;
    if (st.query) return `${st.shown} matching “${clean(st.query)}”${scope} · ${checking}`;
    return checking;
  }
  if (st.checkingApps && !pillLoading) {
    const checked = Number(st.checkedApps || 0);
    const ofTotal = Number(st.appsTotal || 0);
    const checking = `Checking apps: ${checked} of ${ofTotal}…`;
    if (st.query) return `${st.shown} matching “${clean(st.query)}”${scope} · ${checking}`;
    return checking;
  }
  if (st.query) return `${st.shown} matching “${clean(st.query)}”${scope}`;
  if (narrowing) return `${st.shown} shown${scope}`;
  return `${st.items} of ${st.total} entries, newest first`;
}

/** The line in an empty list, or "". */
export function emptyText(st) {
  if (st.loading || st.problem || st.shown > 0) return "";
  if (st.lnsActive && (st.query || st.filter === "installable" || st.filter === "verified")) return "";
  if (st.checkingApps && st.filter === "verified" && !st.query) return "";
  if (st.next) return "Nothing here in the entries read so far: More reads older entries.";
  if (st.filter === "verified" && !st.query) return "No entry is verified yet: a verified app's LNS name, repository and release files all agree.";
  if (st.filter === "mine" && !st.query) return "None of the entries is written by this account.";
  return "Nothing matches.";
}

/** Small plain line shown by the filter pills while entries are still streaming in under a
 *  filter other than All, so a partial Installable or Verified list does not look final. */
export function filterLoadingLine(st) {
  if (!st || !st.unifiedOk || st.problem) return "";
  const key = st.filter || "all";
  if (key === "all") return "";
  if (st.loading) {
    const rem = Math.max(0, Number(st.total || 0) - Number(st.items || 0));
    return rem > 0 ? `Still loading ${rem} more ${rem === 1 ? "entry" : "entries"}…` : "Still loading entries…";
  }
  if (st.lnsActive) {
    const total = Number(st.lnsTotal || st.items || 0);
    const done = Number(st.lnsChecked || 0);
    const rem = Math.max(0, total - done);
    return rem > 0 ? `Still loading ${rem} more ${rem === 1 ? "entry" : "entries"}…` : "Still loading entries…";
  }
  if (st.appCheckActive && key === "verified") {
    const rem = Math.max(0, Number(st.appCheckTotal || 0) - Number(st.appCheckDone || 0));
    return rem > 0 ? `Still checking ${rem} more ${rem === 1 ? "app" : "apps"}…` : "Still checking apps…";
  }
  return "";
}

/** Normalise search text: lower case; `_`, `-`, `.`, `/` and common punctuation count as spaces. */
function searchNorm(s) {
  return String(s === undefined || s === null ? "" : s)
    .toLowerCase()
    .replace(/[_\-./:()\[\]"',;]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalise a search query, stripping a leading `lns://` or `lns:` prefix first. */
function queryNorm(query) {
  const raw = String(query === undefined || query === null ? "" : query).trim().replace(/^lns:(\/\/)?/i, "");
  return searchNorm(raw);
}

function searchWords(s) {
  const t = searchNorm(s);
  return t ? t.split(" ") : [];
}

function hasExactWord(words, qw) {
  for (let i = 0; i < words.length; i++) {
    if (words[i] === qw) return true;
  }
  return false;
}

function hasWordPrefix(words, qw) {
  for (let i = 0; i < words.length; i++) {
    if (words[i].indexOf(qw) === 0) return true;
  }
  return false;
}

/** Split camelCase / PascalCase words before lowercasing (e.g. "ChunkTech" -> ["chunk", "tech"]). */
function camelSplitWords(s) {
  const spaced = String(s === undefined || s === null ? "" : s)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
  return searchWords(spaced);
}

/** Words from `s` split on spaces, underscores and punctuation other than `-`, keeping only
 *  tokens that are not hyphenated ids (so `"Program Registry"` and `"registry_browser"` yield
 *  `"registry"`, while `"lns-registry"` only matches as a hyphenated word). */
function nonHyphenWords(s) {
  const t = String(s === undefined || s === null ? "" : s)
    .toLowerCase()
    .replace(/[_\s./:()\[\]"',;]+/g, " ")
    .trim();
  if (!t) return [];
  const raw = t.split(" ");
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] && raw[i].indexOf("-") < 0) out.push(raw[i]);
  }
  return out;
}

/** Bounded Levenshtein edit distance: returns distance if `<= maxDist`, else `maxDist + 1`. */
function editDistance(a, b, maxDist) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      let v = prev[j] + 1;
      if (curr[j - 1] + 1 < v) v = curr[j - 1] + 1;
      if (prev[j - 1] + cost < v) v = prev[j - 1] + cost;
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

/** Typo fallback for a query word of 5+ letters: matches a word in `words` within edit distance 1
 *  (2 for 8+ letters). Returns `d1Score` / `d2Score` (always below every exact and prefix match),
 *  or 0 if none fits. */
function fuzzyWordScore(words, qw, d1Score, d2Score) {
  const m = qw.match(/[a-z]/g);
  const letters = m ? m.length : 0;
  if (letters < 5) return 0;
  const maxDist = letters >= 8 ? 2 : 1;
  let bestDist = maxDist + 1;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w) continue;
    const d = editDistance(qw, w, maxDist);
    if (d < bestDist) bestDist = d;
    if (bestDist === 1) break;
  }
  if (bestDist > maxDist) return 0;
  if (bestDist === 1) return d1Score;
  if (bestDist === 2) return d2Score;
  return 0;
}

/** Internal scorer returning `{ score, descOnly, hasExactStruct }`.
 *  Normalises to lower case with `_`, `-`, `.`, `/` and common punctuation as spaces (stripping a
 *  leading `lns://` or `lns:` from the query); every query word must match some searchable field
 *  (with spaces-removed joined fallback for multi-word queries like "chunk tech" -> "chunktech"
 *  and typo edit-distance fallback for 5+ letter words on title/module/LNS). Never searches trust
 *  holder text or catalog URL, and excludes the boilerplate tags `app` and `in-trust`.
 *  Weights: exact title/module (or explicit lns:// exact) = 100; exact word of title/module = 50;
 *  exact word only inside a hyphenated id (e.g. `lns-registry`) = 48; prefix or camelCase/joined
 *  match of title/module = 45; LNS name exact = 44 / prefix = 42; program id prefix (4+ chars,
 *  only when `hasProgram`) = 40; developer = 30; tags = 20; repository owner/name, description,
 *  note = 10; typo edit-distance fallback (1 for 5+ letters, 2 for 8+ letters) = 5/4/3/2. */
function scoreQuery(u, query) {
  const zero = { score: 0, descOnly: false, hasExactStruct: false };
  const rawTrim = String(query === undefined || query === null ? "" : query).trim();
  const isLnsQuery = /^lns:(\/\/)?/i.test(rawTrim);
  const qNorm = queryNorm(query);
  if (!qNorm || !u) return zero;
  const qWords = qNorm.split(" ");
  const e = u.entry || {};
  const d = u.descriptor || {};

  const nameRaw = [u.module, e.name, u.title, d.title];
  const nameNorms = [];
  const namePlainWords = [];
  const nameWords = [];
  const nameCamelWords = [];
  const nameJoined = [];
  for (let i = 0; i < nameRaw.length; i++) {
    const n = searchNorm(nameRaw[i]);
    if (n && nameNorms.indexOf(n) < 0) {
      nameNorms.push(n);
      const ws = n.split(" ");
      for (let j = 0; j < ws.length; j++) nameWords.push(ws[j]);
      const joined = n.replace(/ /g, "");
      if (joined && nameJoined.indexOf(joined) < 0) nameJoined.push(joined);
    }
    const pws = nonHyphenWords(nameRaw[i]);
    for (let j = 0; j < pws.length; j++) {
      if (namePlainWords.indexOf(pws[j]) < 0) namePlainWords.push(pws[j]);
    }
    const cws = camelSplitWords(nameRaw[i]);
    for (let j = 0; j < cws.length; j++) {
      if (nameCamelWords.indexOf(cws[j]) < 0) nameCamelWords.push(cws[j]);
    }
  }
  const nameFuzzyWords = nameWords.concat(nameCamelWords, nameJoined);

  const lnsRaw = [u.lnsName, d.lns_name];
  const lnsNorms = [];
  const lnsWords = [];
  for (let i = 0; i < lnsRaw.length; i++) {
    const n = searchNorm(lnsRaw[i]);
    if (n && lnsNorms.indexOf(n) < 0) {
      lnsNorms.push(n);
      const ws = n.split(" ");
      for (let j = 0; j < ws.length; j++) lnsWords.push(ws[j]);
    }
  }

  const devWords = searchWords(d.developer);

  const tagWords = [];
  const tags = list(e.tags);
  for (let i = 0; i < tags.length; i++) {
    const t = String(tags[i] === undefined || tags[i] === null ? "" : tags[i]).trim().toLowerCase();
    if (!t || t === "app" || t === "in-trust") continue;
    const ws = searchWords(t);
    for (let j = 0; j < ws.length; j++) tagWords.push(ws[j]);
  }

  const repoWords = [];
  const repoRaw = u.repo || d.repo || (e.source && e.source.repo) || "";
  if (repoRaw) {
    const pr = parseRepoUrl(repoRaw);
    if (pr.ok) {
      const ows = searchWords(pr.owner);
      for (let i = 0; i < ows.length; i++) repoWords.push(ows[i]);
      if (pr.repo && pr.repo !== pr.owner) {
        const rws = searchWords(pr.repo);
        for (let i = 0; i < rws.length; i++) repoWords.push(rws[i]);
      }
    }
  }

  const descWords = [];
  const pushDesc = (s) => {
    const ws = searchWords(s);
    for (let i = 0; i < ws.length; i++) descWords.push(ws[i]);
  };
  pushDesc(e.description);
  pushDesc(d.description);
  pushDesc(d.note);

  const progLower = u.hasProgram ? String(u.program || "").trim().toLowerCase() : "";

  let score = 0;
  let allMatched = true;
  let exactStructCount = 0;
  let fuzzyCount = 0;
  let descMatchCount = 0;
  for (let i = 0; i < qWords.length; i++) {
    const qw = qWords[i];
    let structBest = 0;
    if (hasExactWord(namePlainWords, qw)) structBest = 50;
    else if (isLnsQuery && hasExactWord(lnsWords, qw)) structBest = 50;
    else if (hasExactWord(nameWords, qw)) structBest = 48;
    else if (hasWordPrefix(nameWords, qw) || hasWordPrefix(nameCamelWords, qw) || (qWords.length === 1 && hasWordPrefix(nameJoined, qw))) structBest = 45;
    else if (hasExactWord(lnsWords, qw)) structBest = 44;
    else if (hasWordPrefix(lnsWords, qw)) structBest = 42;
    if (40 > structBest && qw.length >= 4 && progLower && progLower.indexOf(qw) === 0) structBest = 40;
    if (30 > structBest && hasWordPrefix(devWords, qw)) structBest = 30;
    if (20 > structBest && hasWordPrefix(tagWords, qw)) structBest = 20;
    if (10 > structBest && hasWordPrefix(repoWords, qw)) structBest = 10;

    const descBest = hasWordPrefix(descWords, qw) ? 10 : 0;
    let best = structBest > descBest ? structBest : descBest;
    if (structBest > 0) exactStructCount++;
    if (descBest > 0) descMatchCount++;

    if (best === 0) {
      const fn = fuzzyWordScore(nameFuzzyWords, qw, 5, 3);
      const fl = fuzzyWordScore(lnsWords, qw, 4, 2);
      best = fn > fl ? fn : fl;
      if (best > 0) fuzzyCount++;
    }
    if (best === 0) {
      allMatched = false;
      break;
    }
    score += best;
  }
  if (!allMatched) {
    // Treat a multi-word query with its spaces removed as one more word to match (e.g. "chunk tech" -> "chunktech").
    if (qWords.length > 1) {
      const qJoined = qWords.join("");
      if (nameNorms.indexOf(qJoined) >= 0 || nameJoined.indexOf(qJoined) >= 0) return { score: 95, descOnly: false, hasExactStruct: true };
      if (hasWordPrefix(nameWords, qJoined) || hasWordPrefix(nameJoined, qJoined)) return { score: 45, descOnly: false, hasExactStruct: true };
      if (hasWordPrefix(lnsWords, qJoined)) return { score: 42, descOnly: false, hasExactStruct: true };
      const qLetters = (qJoined.match(/[a-z]/g) || []).length;
      const qMaxDist = qLetters >= 8 ? 2 : 1;
      let maxQwLen = 0;
      for (let i = 0; i < qWords.length; i++) {
        if (qWords[i].length > maxQwLen) maxQwLen = qWords[i].length;
      }
      if (qJoined.length - maxQwLen > qMaxDist) {
        const fn = fuzzyWordScore(nameFuzzyWords, qJoined, 5, 3);
        const fl = fuzzyWordScore(lnsWords, qJoined, 4, 2);
        const fb = fn > fl ? fn : fl;
        if (fb > 0) return { score: fb, descOnly: false, hasExactStruct: false };
      }
    }
    return zero;
  }
  const descOnly = exactStructCount === 0 && fuzzyCount === 0;
  // For a multi-word query, an entry matching only through description/note text needs every query word there.
  if (descOnly && qWords.length > 1 && descMatchCount < qWords.length) return zero;

  if (nameNorms.indexOf(qNorm) >= 0) {
    score += qWords.length === 1 ? 50 : 100;
  } else if (lnsNorms.indexOf(qNorm) >= 0 && (isLnsQuery || hasExactWord(nameWords, qNorm))) {
    score += qWords.length === 1 ? 50 : 100;
  } else if (qWords.length > 1 && nameJoined.indexOf(qWords.join("")) >= 0) {
    score += 50;
  }
  return { score: score, descOnly: descOnly, hasExactStruct: exactStructCount > 0 };
}

/** Scores a unified row against `query` (0 for no match). */
export function rankQuery(u, query) {
  return scoreQuery(u, query).score;
}

/** Whether a row matches the search box (true for an empty query). */
export function matchesQuery(u, query) {
  if (!queryNorm(query)) return true;
  return rankQuery(u, query) > 0;
}

/** Whether an entry can be installed from a Basecamp repository (a validated `https://` catalog
 *  URL). Manual `.lgx`-only listings without a repository are excluded from the Installable pill. */
function canInstallFromRepo(u) {
  if (!u || u.isDelisted) return false;
  if (u.descriptor) {
    const rawCatalog = u.descriptor.catalog !== undefined && u.descriptor.catalog !== null ? String(u.descriptor.catalog) : "";
    return safeCatalogUrl(rawCatalog) !== "";
  }
  return !!u.isInstallable;
}

/** Whether `account` is the proven on-chain author of entry `u`. */
export function isEntryAuthor(u, account) {
  const a = accountText(account);
  if (!a || !u) return false;
  const author = (u.entry && u.entry.author) || u.author || "";
  return author !== "" && author === a;
}

/** Human-readable name for a Basecamp host platform triple (e.g. `darwin-arm64` -> `macOS (Apple chip)`). */
export function platformLabel(platform) {
  const p = String(platform || "").trim().toLowerCase();
  if (p === "darwin-arm64") return "macOS (Apple chip)";
  if (p === "darwin-amd64") return "macOS (Intel)";
  if (p === "linux-amd64") return "Linux (x86-64)";
  if (p === "linux-arm64") return "Linux (ARM64)";
  if (p === "windows-amd64") return "Windows (x86-64)";
  return clean(platform);
}

/** The filter pills, applied in the app over the list it already read (no module call per click).
 *  Installable counts only entries with a validated Basecamp repository URL. Mine with no account shows nothing. */
export function filterItems(items, filter, account) {
  const arr = list(items);
  const key = FILTERS.some((f) => f.key === filter) ? filter : "all";
  if (key === "verified") return arr.filter((u) => !!(u && u.isVerified));
  if (key === "has_program") return arr.filter((u) => !!(u && u.hasProgram));
  if (key === "installable") return arr.filter((u) => canInstallFromRepo(u));
  if (key === "mine") {
    const a = accountText(account);
    if (!a) return [];
    return arr.filter((u) => !!u && (u.author === a || !!(u.entry && (u.entry.author === a || u.entry.registrant === a))));
  }
  return arr;
}

function isAppRow(u) {
  if (!u) return false;
  if (u.isPureApp || !!u.descriptor) return true;
  return list(u.entry && u.entry.tags).indexOf("app") >= 0;
}

/** The visible list: when a query is on, filtered by `rankQuery(u, query) > 0` and ordered by
 *  score (highest first), then verified app checks, then entries with a Basecamp catalog, then
 *  app rows over bare programs, then newest `seq`. */
export function shownItems(items, query, unifiedOk) {
  const arr = list(items);
  if (!unifiedOk) return arr;
  if (!queryNorm(query)) return arr;
  const scored = [];
  let hasReal = false;
  for (let i = 0; i < arr.length; i++) {
    const u = arr[i];
    const r = scoreQuery(u, query);
    if (r.score > 0) {
      if (r.hasExactStruct) hasReal = true;
      scored.push({
        u: u,
        s: r.score,
        descOnly: r.descOnly,
        verified: u && u.isVerified ? 1 : 0,
        catalog: canInstallFromRepo(u) ? 1 : 0,
        app: isAppRow(u) ? 1 : 0,
        seq: Number(u && u.seq ? u.seq : 0),
        idx: i,
      });
    }
  }
  const kept = hasReal ? scored.filter((x) => !x.descOnly) : scored;
  kept.sort((a, b) => {
    if (b.s !== a.s) return b.s - a.s;
    if (b.verified !== a.verified) return b.verified - a.verified;
    if (b.catalog !== a.catalog) return b.catalog - a.catalog;
    if (b.app !== a.app) return b.app - a.app;
    if (b.seq !== a.seq) return b.seq - a.seq;
    return a.idx - b.idx;
  });
  return kept.map((x) => x.u);
}

/** Whether an entry should show app detail sections (Three checks, descriptor rows/note). */
export function isAppDetail(u) {
  return !!(u && (isAppRow(u) || u.verdict || u.lnsName));
}

/** Whether opening entry `u` should call `check_app` right away: always for entries with an LNS
 *  name, and also for app entries whose descriptor has not been read yet (so the single-entry
 *  `check_app` call fetches its descriptor immediately instead of waiting for background batches). */
export function shouldFetchOnOpen(u, st) {
  if (!u || u.legacy || (st && st.unifiedOk === false)) return false;
  if (entryPublisher(u) !== "") return true;
  if (!u.address) return false;
  return isAppRow(u) && !u.descriptor && !u.descriptorChecked;
}

/** Descriptor loading state for entry `u`:
 *  - `"ready"`: `u.descriptor` is present;
 *  - `"loading"`: a single-entry fetch is in flight, or background descriptor batches have not
 *    processed this entry yet while loading/batches are still running;
 *  - `"failed"`: reading the descriptor failed or was refused (rejected, `descriptor_note`,
 *    single-entry fetch error, or background batch failure before reaching this entry);
 *  - `"none"`: checked/settled without a descriptor and without an error. */
export function descriptorState(u, st) {
  if (!u) return "none";
  if (u.descriptor) return "ready";
  const s = st || {};
  if (s.fetchInFlight) return "loading";
  const v = s.verdict || u.verdict || null;
  const hasDescNote = !!(
    (u.descriptorNote && String(u.descriptorNote).trim() !== "")
    || (v && v.descriptor_note && String(v.descriptor_note).trim() !== "")
  );
  if (u.descriptorRejected || hasDescNote || s.fetchFailed) return "failed";
  if (!u.descriptorChecked && s.lnsFailed) return "failed";
  if (!u.descriptorChecked && !u.legacy && s.unifiedOk !== false && (s.loading || s.lnsActive)) return "loading";
  return "none";
}

/** Plain line shown under Three checks when an app entry has no descriptor loaded, or "". */
export function descriptorNote(u, isApp, st) {
  if (!u || !isApp) return "";
  const state = descriptorState(u, st);
  if (state === "ready") return "";
  if (state === "loading") return "Reading this listing's descriptor from Logos Storage…";
  if (state === "failed") {
    if (u.descriptorRejected) {
      return `Its descriptor was ignored (${clean(u.descriptorRejected)}): these are the entry's own fields.`;
    }
    return "Its descriptor (title, release files, platforms) could not be read from Logos Storage here: these are the entry's own fields.";
  }
  return "This listing has no app descriptor (title, release files, platforms): these are the entry's own fields.";
}

/** Plain line shown inside Three checks when `verdict` is null and the entry truly names no LNS
 *  name. Returns "" whenever the entry has an LNS name (whether checking, queued, or failed),
 *  whenever a verdict is already present, or while a fetch / descriptor read is still pending. */
export function noLnsNameNote(u, verdict, descState, fetchInFlight) {
  if (!u || verdict) return "";
  if (entryPublisher(u) !== "") return "";
  if (fetchInFlight || descState === "loading") return "";
  return "This entry names no LNS name, so no check can pass: it shows as Listed.";
}

/** Plain line shown in the Install card when no Basecamp repository or platform .lgx is shown.
 *  Never claims "names no Basecamp repository" while the descriptor is still being read or failed. */
export function installMissingRepoNote(target, descState, hostPlatform) {
  if (!target || target.canOneClick || list(target.platformFiles).length > 0) return "";
  if (descState === "loading") return "Reading this listing's descriptor from Logos Storage…";
  if (descState === "failed") return "Its descriptor could not be read from Logos Storage, so its Basecamp repository could not be checked.";
  if (target.hasOtherPlatformFiles && hostPlatform) {
    return `This listing names no Basecamp repository, and has no release package for ${platformLabel(hostPlatform)}.`;
  }
  return "This listing names no Basecamp repository.";
}

/** Short, inert single-line reason for inline detail failure text (capped so a long RPC error
 *  cannot flood a detail row). */
function shortReason(err) {
  const s = clean(err).trim();
  if (!s) return "";
  return s.length > 120 ? s.slice(0, 119).trim() + "…" : s;
}

function failedText(prefix, err) {
  const r = shortReason(err);
  return r ? `${prefix}: ${r}` : prefix;
}

function hasFullVerdict(v) {
  return !!(v && (
    v.is_verified
    || v.status === "mismatch"
    || v.status === "held_in_trust"
    || Number(v.checked_at) > 0
  ));
}

/** Detail pane "Code" row from `resolve_program` + its async state (`"idle" | "loading" | "ready" | "failed"`).
 *  Shows "…" while loading, "no program deployed" only when `resolve_program` answered without a
 *  header, and "couldn't read it: <short reason>" on failure. */
export function codeRowText(resolved, state, error) {
  if (state === "loading") return "…";
  if (state === "failed") return failedText("couldn't read it", error);
  if (state !== "ready") return "";
  if (resolved && resolved.header) {
    const h = resolved.header;
    const img = clean(h.image_id || "").slice(0, 16);
    return `${h.immutable ? "immutable" : "upgradeable by its header key"}, image ${img}…`;
  }
  return "no program deployed";
}

/** Detail pane "Verified here" row from `program_label` + its async state.
 *  Shows "…" while loading, the local verify result when ready, and "couldn't check it: <short reason>" on failure. */
export function verifiedHereText(label, state, error, programId) {
  if (state === "loading") return "…";
  if (state === "failed") return failedText("couldn't check it", error);
  if (state !== "ready") return "";
  if (label && label.verified) return "yes: this machine rebuilt the running code from its source";
  return `no (run \`lezreg verify ${shortId(programId)} --mark\`)`;
}

/** Detail pane "Community" row from `third_party_entries` + its async state.
 *  Shows "…" while loading, "none" only when `third_party_entries` answered empty, and a failure line on error. */
export function communityRowText(community, state, error) {
  if (state === "loading") return "…";
  if (state === "failed") return failedText("couldn't read it", error);
  if (state !== "ready") return "";
  const n = list(community).length;
  return n ? `${n} community entr${n === 1 ? "y" : "ies"} for this program` : "none";
}

/** Detail pane IDL box from `get_idl` + its async state (never invents an IDL object on failure). */
export function idlBoxSummary(idl, state, error) {
  if (state === "loading") return { ok: false, text: "Fetching the IDL from Logos Storage…", instructions: [] };
  if (state === "failed") return { ok: false, text: failedText("Couldn't read the IDL", error), instructions: [] };
  if (state !== "ready") return { ok: false, text: "", instructions: [] };
  return idlSummary(idl);
}

/** Warning/status line in the Install in Basecamp card when an app is not verified.
 *  Shows "Checking its LNS name and release…" while `check_app` is in flight instead of claiming "Not verified". */
export function installVerifyNote(target, u, claimState, claimError, pendingSt) {
  if (!target || target.verified) return { text: "", tone: "dim", bold: false };
  if (target.mismatch) {
    return { text: "Install disabled: the LNS name, repository and release files disagree.", tone: "bad", bold: true };
  }
  if (claimState === "loading" || (claimState === "idle" && isVerdictPending(u, pendingSt))) {
    return { text: "Checking its LNS name and release…", tone: "dim", bold: false };
  }
  const hasListCheck = !!(u && u.verdict && (hasFullVerdict(u.verdict) || (u.verdict.status === "listed" && u.verdict.failed_check)));
  if (claimState === "failed" && !hasListCheck) {
    const r = shortReason(claimError).replace(/\.+$/, "");
    const head = r ? `Couldn't check its LNS name and release: ${r}.` : "Couldn't check its LNS name and release.";
    return { text: `${head} Check the repository before installing.`, tone: "warn", bold: false };
  }
  if ((u && u.claimsInTrust) || target.status === "held_in_trust") {
    return { text: "Not verified by its developer yet (listed in trust). Check the repository before installing.", tone: "warn", bold: false };
  }
  return { text: "Not verified by an LNS name yet. Check the repository before installing.", tone: "dim", bold: false };
}

/** Header pill, source label, and note for the Three checks card.
 *  Shows "Checking…" while an initial check is in flight and "Check failed" when it errors with no verdict,
 *  instead of "Listed" / "not verified … yet" or "from the list". */
export function checkCardHeader(u, verdict, claim, claimState, claimError, pendingSt) {
  if (claimState === "loading") {
    if (hasFullVerdict(verdict)) {
      const b = verdictBadge(shownStatus(verdict, u));
      return { text: b.text, tone: b.tone, source: "checking…", note: b.note };
    }
    return {
      text: "Checking…",
      tone: "dim",
      source: "",
      note: "Checking its LNS name, repository and release files…",
    };
  }
  if (claimState === "failed") {
    if (verdict) {
      const b = verdictBadge(shownStatus(verdict, u));
      return { text: b.text, tone: b.tone, source: "from the list (re-check failed)", note: b.note };
    }
    return {
      text: "Check failed",
      tone: "warn",
      source: "",
      note: failedText("Couldn't run the checks", claimError),
    };
  }
  if (claimState === "idle" && isVerdictPending(u, pendingSt) && !hasFullVerdict(verdict)) {
    return {
      text: "Checking…",
      tone: "dim",
      source: "",
      note: "Checking its LNS name, repository and release files…",
    };
  }
  const b = verdictBadge(shownStatus(verdict, u));
  const source = claim ? "checked just now" : verdict ? "from the list" : "";
  return { text: b.text, tone: b.tone, source: source, note: b.note };
}

/** Detail rows from an app's lezreg-app/1 descriptor: `[{key, value}]`. */
export function descriptorRows(d) {
  if (!d) return [];
  const rows = [];
  const add = (key, value) => { if (value !== undefined && value !== null && String(value) !== "") rows.push({ key: key, value: clean(value) }); };
  add("Title", d.title);
  add("Developer", d.developer);
  add("Repository", d.repo);
  add("LNS name", d.lns_name ? `lns://${d.lns_name}` : "");
  add("Catalog", d.catalog);
  add("Runs on", d.platforms);
  if (list(d.needs).length) add("Needs", list(d.needs).map(clean).join(", "));
  if (list(d.programs).length) add("Programs it calls", list(d.programs).map(clean).join(", "));
  if (d.release) {
    add("Release", d.release.version + (d.release.page ? `  ${d.release.page}` : ""));
    for (const f of list(d.release.files)) add("File", `${clean(f.file)}: sha256 ${clean(f.sha256)}, root ${clean(f.root)}${f.cid ? `, CID ${clean(f.cid)}` : ""}`);
  } else add("Release", "none yet");
  if (d.trust && d.trust.in_trust) add("Trust", `listed and held in trust by ${clean(d.trust.holder) || "the directory account"} for ${clean(d.trust.claim_repo) || "its developer"}`);
  add("Note", d.note);
  return rows;
}

// ── The + Add form ────────────────────────────────────────────────────────────────────────

/** A repository URL the person typed: `{ok, url, owner, repo, error}`. https only, no
 * credentials, no local or private host. */
export function parseRepoUrl(text) {
  const t = String(text || "").trim().replace(/\/+$/, "").replace(/\.git$/, "");
  const m = /^https:\/\/([^/?#\s]+)(\/[^?#\s]*)?$/.exec(t);
  if (!m) return { ok: false, error: "Paste the repository's https:// address, like https://github.com/owner/repo." };
  const host = m[1].toLowerCase();
  if (host.indexOf("@") >= 0) return { ok: false, error: "The address has a user name or password in it: leave those out." };
  if (/^(localhost|.*\.local|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[|0\.)/.test(host) || /^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(host))
    return { ok: false, error: "That address is on this machine or a private network: use the public repository." };
  const segs = (m[2] || "").split("/").filter(Boolean);
  if (host === "github.com" && segs.length < 2) return { ok: false, error: "A GitHub address needs the owner and the repository: https://github.com/owner/repo." };
  return { ok: true, url: `https://${host}${segs.length ? "/" + segs.join("/") : ""}`, owner: segs[0] || "", repo: segs[1] || segs[0] || "", error: "" };
}

/** A module name to start from (editable): the repository's name in the registry's alphabet. */
export function suggestModule(repoUrl) {
  const r = parseRepoUrl(repoUrl);
  if (!r.ok) return "";
  let s = String(r.repo).toLowerCase().replace(/[^a-z0-9._-]+/g, "_").replace(/^[^a-z0-9]+/, "");
  if (s.length > 28) s = s.slice(0, 28);
  return s;
}

/** The hint under the module name after "Guess from repository": the guess is only the
 *  repository's name, so say where the real one is. */
export function moduleGuessHint(repoUrl, guess) {
  if (!guess) return "Paste the repository's https:// address first.";
  const where = metadataUrl(repoUrl);
  return `“${clean(guess)}” is only a guess from the repository's name and may be wrong. The module name is the "name" field of the repository's metadata.json${where ? " (" + where + ")" : ""}: copy it from there.`;
}

/** Result of "Guess from repository": prefers `metadata.json` (`inspect_repo` reply) over the URL
 *  slug, and falls back to `suggestModule(repoUrl)` when `metadata.json` is absent or unreadable. */
export function applyRepoGuess(repoUrl, reply) {
  if (reply && reply.found && isModuleName(reply.module)) {
    const mod = clean(reply.module);
    const lns = lnsNameText(reply.lns_name || "");
    const extras = list(reply.modules).filter((m) => m && m !== mod && isModuleName(m)).map(clean);
    const hint = extras.length
      ? `Read “${mod}” from metadata.json (this repository also lists: ${extras.join(", ")}).`
      : `Read “${mod}” from metadata.json.`;
    return { module: mod, fromMetadata: true, lnsName: lns, hint: hint };
  }
  const fallback = suggestModule(repoUrl);
  return { module: fallback, fromMetadata: false, lnsName: "", hint: moduleGuessHint(repoUrl, fallback) };
}

/** What "Your account" is, for someone who has never used lezreg. */
export const ACCOUNT_HELP = "Your lezreg wallet is the LEZ wallet built into lezreg, the registry's command line: this app asks it to sign. "
  + "No wallet yet? Install lezreg (README, Install), run lezreg wallet account new public and paste the id it prints (Public/<id>) here. "
  + "The account pays the fee, so it needs LEZ on this network.";

/** Whether a module name fits an entry: 1–28 of [a-z0-9._-], starting with a letter or digit. */
export function isModuleName(s) {
  return /^[a-z0-9][a-z0-9._-]{0,27}$/.test(String(s || ""));
}

/** An LNS name as typed ("lns://alice", "lns:alice", "Alice") in its plain form, or "". */
export function lnsNameText(s) {
  const t = String(s || "").trim().toLowerCase().replace(/^lns:(\/\/)?/, "");
  return /^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/.test(t) ? t : "";
}

/** What `check_claim` says about the name a project would use, for the form:
 * `{state, text, usable}`. `usable` means the plan may name it as the author. */
export function nameStatus(v, name, module) {
  const n = clean(name);
  if (!v) return { state: "unknown", text: "", usable: false };
  const leg = v.leg1_lns || {};
  if (leg.status === "passed") return { state: "publishes", text: `lns://${n} already publishes ${clean(module)} (its app record) ✓`, usable: true };
  const code = leg.check || v.failed_check || "";
  if (code === "lns_not_registered") return { state: "available", text: `lns://${n} is not registered yet. Register it in the Names Wallet, then check again here.`, usable: false };
  if (code === "lns_not_published") return { state: "taken", text: `lns://${n} is registered. Use it only if your wallet holds it: after registering the entry, add its app record (lezreg app record). If someone else holds it, pick another name.`, usable: true };
  if (code === "lns_held_in_trust") {
    const repo = v.trust_claim && v.trust_claim.repo ? clean(v.trust_claim.repo) : "its developer";
    return { state: "held", text: `lns://${n} is held in trust for ${repo}. If that is your repository, the lines below say what the claim still needs; the name is moved to you once the checks pass.`, usable: false };
  }
  if (code === "invalid_lns_name") return { state: "invalid", text: `“${n}” is not a valid LNS name.`, usable: false };
  return { state: "problem", text: checkText(code) || clean(v.reason), usable: false };
}

/** The input for `plan_add` from the form. Never `in_trust`: only the directory account holds
 * names in trust. `lgxPath` is a local .lgx (or unpacked package folder) to read the release from. */
export function addInput(f) {
  const input = { repo: parseRepoUrl(f.repo).url, module: String(f.module || "").trim(), publisher: accountText(f.publisher) };
  const name = lnsNameText(f.lnsName);
  if (f.useName && name) { input.lns_name = name; input.publish_stub = true; }
  // No name: say so. Left out, the module would guess one from the module name and sign it as
  // the author label (app_autofill: an empty lns_name is "none").
  else { input.lns_name = ""; input.publish_stub = false; }
  const program = accountText(f.program);
  if (program) { input.program = program; input.third_party = !f.deployer; if (f.deployer) {
    delete input.publisher; input.author = accountText(f.publisher);
    // The program's header account signs too, and as the first signer it would pay; it usually
    // holds nothing. The person's own account (the author) pays, as `lezreg publish` does.
    input.payer = input.author;
  } }
  if (String(f.lgxPath || "").trim()) input.lgx_paths = [String(f.lgxPath).trim()];
  if (f.allowRemote) input.allow_remote = true;
  return input;
}

/** What is missing before the form can ask for a plan, or "" when it can. */
export function addProblem(f) {
  const r = parseRepoUrl(f.repo);
  if (!r.ok) return r.error;
  if (!isModuleName(String(f.module || "").trim())) return "Type the module name (the `name` in its metadata.json): 1–28 of a–z, 0–9, . _ -";
  if (!accountText(f.publisher)) return "Type your account: the one your lezreg wallet signs with.";
  if (String(f.program || "").trim() && !accountText(f.program)) return "The program id is not an account id.";
  if (f.useName && !lnsNameText(f.lnsName)) return "Type the project's LNS name, or untick “Name it”.";
  return "";
}

/** A plan_add warning in plain words, or "" to leave it out (`named`: the entry carries an LNS name). */
export function planWarningText(w, named) {
  const t = clean(w);
  if (/^metadata\.json does not yet declare/.test(t)) return named ? `Until metadata.json says ${t.replace(/^metadata\.json does not yet declare /, "").replace(/;.*$/, "")}, the entry shows as Listed, not Verified.` : "";
  if (/^No git commit supplied/i.test(t)) return "No git commit given: the entry records none (stored as zeros).";
  if (/^No release yet/i.test(t)) return "No release yet: the entry is marked unreleased until you publish one.";
  return `Note: ${t}`;
}

/** The author label the plan signs ("" for none): read from the plan itself, never from the form. */
export function planAuthorLabel(plan) {
  const v = plan && plan.change && plan.change.summary && plan.change.summary.values;
  if (v && v.author_label !== undefined && v.author_label !== null) return clean(v.author_label);
  if (plan && plan.signed && plan.signed.author_label !== undefined) return clean(plan.signed.author_label);
  return "";
}

/** A plan_add answer for the preview: `main` in plain words (what is added, its cost, its name),
 *  `details` (entry address, derived app ID, descriptor reference) for whoever wants them. */
export function planView(plan) {
  if (!plan) return { main: [], details: [] };
  const main = [];
  const details = [];
  const d = plan.descriptor || {};
  const s = (plan.change && plan.change.summary) || {};
  main.push(plan.is_pure_app
    ? `Adds ${clean(d.module) || "the app"} to the registry as an app with no LEZ program of its own.`
    : `Adds an entry for LEZ program ${clean(plan.program)}.`);
  const cost = costLine(s);
  main.push(cost ? `${cost} Paid by ${s.payer ? clean(s.payer) : "your account"} when you approve; nothing is sent before.` : "The fee is shown on the approval card; nothing is sent before you approve.");
  const label = planAuthorLabel(plan);
  const named = /^lns:/.test(label);
  if (named) {
    main.push(`Publisher: ${label} (the checks prove it once the name vouches for the release).`);
    if (plan.metadata_author_snippet) main.push(`Add to the repository's metadata.json: ${clean(plan.metadata_author_snippet)}`);
  } else {
    main.push("No LNS name: the entry names no publisher and shows as Listed (it can't be verified without one).");
  }
  for (const w of list(plan.warnings)) {
    const t = planWarningText(w, named);
    if (t) main.push(t);
  }
  const up = plan.uploads;
  if (up && (up.descriptor || up.stub)) main.push(`When you approve, the app's details file${up.stub ? " and its stub site go" : " goes"} on Logos Storage first (Basecamp's Storage module), then the entry is signed.`);
  else if (!up) main.push("This approval signs the registry entry only. Basecamp does not upload the descriptor or the stub site to Logos Storage yet: until they are there, apps show the entry's own fields.");
  details.push(`Entry address: ${clean(plan.entry)}`);
  if (plan.is_pure_app) details.push(`Derived app ID (where the registry files an app with no program, from its module name): ${clean(plan.program)}`);
  if (plan.descriptor_ref) details.push(`Descriptor (lezreg-app/1, the app's details file): CID ${clean(plan.descriptor_ref.cid)}, sha256 ${clean(plan.descriptor_ref.sha256)}, ${plan.descriptor_ref.size} bytes`);
  return { main: main, details: details };
}

/** Every line of a plan, plain ones first. */
export function planLines(plan) {
  const v = planView(plan);
  return v.main.concat(v.details);
}

/** A stub preview's one-line summary and its text lines (shown as text, never rendered). */
export function stubSummary(stub) {
  if (!stub) return "";
  const status = stub.status === "held_in_trust" ? "held in trust" : clean(stub.status);
  return `lns://${clean(stub.lns_name)}: ${stub.bytes} bytes, sha256 ${clean(String(stub.sha256 || "").slice(0, 16))}…, ${status}, no scripts`;
}
export function stubLines(stub, max) {
  if (!stub || !stub.html) return [];
  const all = String(stub.html).split("\n").map((l) => clean(l)).filter((l) => l.trim() !== "");
  const n = max || 40;
  return all.length > n ? all.slice(0, n).concat([`… ${all.length - n} more lines`]) : all;
}

/** Lines for a check_claim answer's held-in-trust part. */
export function claimLines(v) {
  const t = v && v.trust_claim;
  if (!t) return [];
  const lines = [`lns://${clean(t.lns_name)} is held in trust by ${clean(t.holder)} for ${clean(t.repo)}.`];
  const c = t.checks || {};
  lines.push(`Trust record ${c.trust_record ? "matches" : "does not match"}; metadata.json ${c.metadata ? "names it" : "does not name it yet"}; release ${c.release ? "ok" : "not ok"}${c.claim_proof === null || c.claim_proof === undefined ? "" : c.claim_proof ? "; claim file ok" : "; claim file not ok"}.`);
  for (const r of list(t.failure_reasons)) lines.push(`Still needed: ${clean(r)}`);
  if (t.claim_ready) {
    lines.push("Ready: the directory account moves the name to you with these steps (it signs them, not you):");
    for (const s of list(t.transfer_steps)) lines.push(`  ${clean(s)}`);
  }
  return lines;
}

/** `check_app`'s input for an entry: its module, LNS name, repository, listed version and the
 *  release files its descriptor names; a downloaded .lgx path checks that file instead. */
export function checkInput(u, lgxPath) {
  if (!u) return null;
  const input = { module: String(u.module || "") };
  // The check is about this entry: the module reads its name, repository and descriptor from
  // the chain and binds the verdict to it.
  if (u.address) input.entry = String(u.address);
  if (u.lnsName) input.lns_name = String(u.lnsName);
  const d = u.descriptor || null;
  const repo = d && d.repo ? d.repo : u.entry && u.entry.source ? u.entry.source.repo : "";
  if (repo) input.repo = String(repo);
  const rel = d && d.release ? d.release : null;
  const version = rel && rel.version ? rel.version : u.version;
  if (version && version !== "unreleased") input.version = String(version);
  const files = list(rel && rel.files).filter((f) => f && f.file && f.module).map((f) => ({ file: String(f.file), module: String(f.module) }));
  if (files.length) input.release_files = files;
  const p = String(lgxPath || "").trim();
  if (p) input.lgx_paths = [p];
  return input;
}

/** What `check_app` read, in one line ("" when it read nothing). */
export function fetchedLine(v) {
  const f = v && v.fetched;
  if (!f) return "";
  if (f.note) return `Not read: ${clean(f.note)}.`;
  const parts = [];
  if (f.metadata && f.metadata !== "not fetched") parts.push(`metadata.json ${clean(f.metadata)}`);
  if (f.release && f.release !== "not fetched") parts.push(`releases: ${clean(f.release)}`);
  if (!parts.length) return "";
  return `Read from GitHub${f.repo ? " (" + clean(f.repo) + ")" : ""}: ${parts.join("; ")}${v.cached ? " (kept from a check a few minutes ago)" : ""}.`;
}

/** What an add put on Logos Storage before it was signed, in words ("" for nothing). */
export function uploadedText(u, lnsName) {
  if (!u) return "";
  const parts = [];
  if (u.descriptor_cid) parts.push(`app descriptor ${clean(u.descriptor_cid)}`);
  if (u.stub_cid) parts.push(`stub site ${clean(u.stub_cid)}`);
  if (!parts.length) return "";
  const name = lnsNameText(lnsName || "");
  return `On Logos Storage: ${parts.join(", ")}.` + (u.stub_cid ? ` Publish the stub at lns://${name || "<name>"} from the Names Wallet (site CID above).` : "");
}

/** The list item `u` with a fresh verdict (after Check now), so its row shows it too. */
export function withVerdict(u, v) {
  if (!u || !v) return u;
  const patch = { verdict: v };
  const sameEntry = !v.binding || !u.address || v.binding.entry === u.address;
  // If list_unified skipped fetching the descriptor (e.g. time budget) and check_app fetched a
  // hash-checked descriptor for this exact module, attach it so the Install card sees catalog/files.
  const vd = v.descriptor && typeof v.descriptor === "object" ? v.descriptor : null;
  if (!u.descriptor && vd && (!vd.module || vd.module === u.module)) {
    patch.descriptor = vd;
    patch.descriptorRejected = "";
    patch.descriptorNote = "";
    if (vd.title && (!u.title || u.title === u.module)) patch.title = String(vd.title);
    if (vd.release && vd.release.version) patch.version = String(vd.release.version);
    if (vd.lns_name && !u.lnsName) patch.lnsName = String(vd.lns_name);
    if (vd.repo && !u.repo) patch.repo = String(vd.repo);
    if (vd.trust && vd.trust.in_trust) patch.claimsInTrust = true;
    if (safeCatalogUrl(vd.catalog || "")) patch.isInstallable = true;
  }
  if (sameEntry) {
    patch.descriptorChecked = true;
    patch.lnsChecked = true;
    if (!patch.descriptor && !u.descriptor) {
      patch.descriptorNote = v.descriptor_note ? clean(v.descriptor_note) : "";
    }
  }
  const next = Object.assign({}, u, patch);
  // Verified only when the verdict is about exactly this entry, its module and the descriptor
  // the card shows (C1): an entry updated since the list was read is not the one checked.
  next.isVerified = verdictBoundTo(v, next);
  return next;
}

/** Status pill for an app listing (same rule as rowPills: claimsInTrust shows "Listed in trust"
 *  until a bound verdict decides otherwise; pending checks show "Checking…"). */
export function appListingBadge(u, st) {
  if (!u) return verdictBadge("listed");
  if (isVerdictPending(u, st)) return { text: "Checking…", tone: "dim" };
  const status = shownStatus(u.verdict, u);
  if (u.claimsInTrust && (status === "listed" || status === "unchecked")) return { text: "Listed in trust", tone: "warn" };
  const b = verdictBadge(status);
  return { text: b.text, tone: b.tone };
}

/** Community app listings targeting the same real program as Deployer entry `u`, from the loaded
 *  unified list (and any full alternatives carried on `u`), newest seq first. */
export function programAppListings(u, allItems) {
  if (!u || !u.hasProgram || u.kind !== "deployer" || !u.program) return [];
  const seen = {};
  if (u.address) seen[u.address] = true;
  const out = [];
  const consider = (cand) => {
    if (!cand || !cand.address || seen[cand.address]) return;
    if (cand.program !== u.program) return;
    if (!installTarget(cand, cand.verdict, "")) return;
    seen[cand.address] = true;
    out.push(cand);
  };
  for (const item of list(allItems)) consider(item);
  for (const alt of list(u.alternatives)) {
    if (alt && (alt.entry || alt.descriptor)) consider(unified(alt));
  }
  out.sort((a, b) => {
    const sa = Number(a.seq || 0);
    const sb = Number(b.seq || 0);
    if (sb !== sa) return sb - sa;
    return String(a.address || "").localeCompare(String(b.address || ""));
  });
  return out;
}

// ── Install in Basecamp (apps.install + manual fallback) ──────────────────────────────────

/** This app's own module name, LNS publisher, and version (kept equal to registry_browser/metadata.json). */
export const SELF_MODULE = "registry_browser";
export const SELF_PUBLISHER = "nameswallet";
export const APP_VERSION = "0.4.6";

/** Whether a verified install target is this running app itself (must match module, bound verified
 *  status, no mismatch, and this app's own LNS publisher). */
export function isSelfApp(target) {
  return !!(target
    && target.module === SELF_MODULE
    && target.verified === true
    && target.mismatch === false
    && target.publisher === SELF_PUBLISHER);
}

/** Plain line shown on this app's own listing, or "" for every other app. */
export function selfAppNote(target) {
  return isSelfApp(target) ? `You're using this app (${versionText(APP_VERSION)})` : "";
}

/** Label for the primary App Manager button on an installable listing. */
export function installButtonLabel(target, busy) {
  if (busy) return "Opening App Manager…";
  return isSelfApp(target) ? "Check for updates in App Manager" : "Install in App Manager";
}

/** A public https:// Basecamp repository URL (matching sdk/rust/src/app_descriptor.rs), or "".
 *  No credentials, no loopback/private/IPv4/IPv6 literal, no query or fragment, <= 256 chars,
 *  ASCII graphic characters only. Does not strip .git. */
export function safeCatalogUrl(raw) {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 256) return "";
  if (raw.indexOf("https://") !== 0) return "";
  if (!/^[A-Za-z0-9\-._~:\/!&()*+,;=%]+$/.test(raw)) return "";
  const rest = raw.slice(8);
  const slash = rest.indexOf("/");
  const authority = slash >= 0 ? rest.slice(0, slash) : rest;
  if (!authority) return "";
  const colon = authority.indexOf(":");
  let host = authority;
  if (colon >= 0) {
    if (authority.indexOf(":", colon + 1) >= 0) return "";
    host = authority.slice(0, colon);
    const portStr = authority.slice(colon + 1);
    if (!/^[1-9][0-9]{0,4}$/.test(portStr)) return "";
    const port = parseInt(portStr, 10);
    if (isNaN(port) || port < 1 || port > 65535) return "";
  }
  const lower = host.toLowerCase();
  if (!lower || lower.indexOf(".") < 0 || /^[.-]|[.-]$|\.\./.test(lower) || !/^[a-z0-9.-]+$/.test(lower)) return "";
  if (lower === "localhost" || /\.localhost$/.test(lower) || /\.local$/.test(lower)) return "";
  // Reject IPv4 literals in any form (dotted quad, shorthand, octal, hex): no public TLD is
  // all-digits or starts with 0x.
  const labels = lower.split(".");
  const last = labels[labels.length - 1];
  if (/^[0-9]+$/.test(last) || /^0x[0-9a-f]+$/.test(last)) return "";
  return raw;
}

function filePlatformTag(filename) {
  const n = String(filename || "").toLowerCase();
  if (/(?:^|[-_.])(?:darwin|macos)[-_](?:arm64|aarch64)(?:$|[-_.])/.test(n)) return "darwin-arm64";
  if (/(?:^|[-_.])(?:darwin|macos)[-_](?:amd64|x86_64)(?:$|[-_.])/.test(n)) return "darwin-amd64";
  if (/(?:^|[-_.])linux[-_](?:amd64|x86_64)(?:$|[-_.])/.test(n)) return "linux-amd64";
  if (/(?:^|[-_.])linux[-_](?:arm64|aarch64)(?:$|[-_.])/.test(n)) return "linux-arm64";
  if (/(?:^|[-_.])(?:darwin|macos)(?:$|[-_.])/.test(n)) return "darwin";
  if (/(?:^|[-_.])linux(?:$|[-_.])/.test(n)) return "linux";
  if (/(?:^|[-_.])(?:windows|win64|win32)(?:$|[-_.])/.test(n)) return "windows";
  return "";
}

/** Release .lgx files matching `platform` (plus platform-independent merged .lgx files).
 *  When `platform` is empty/unknown, returns every .lgx file. */
export function platformFiles(files, platform) {
  const p = String(platform || "").toLowerCase();
  const out = [];
  for (const f of list(files)) {
    if (!f || typeof f.file !== "string" || !/\.lgx$/i.test(f.file.trim())) continue;
    const tag = filePlatformTag(f.file);
    const keep = !p || tag === "" || tag === p || (tag === "darwin" && p.indexOf("darwin-") === 0) || (tag === "linux" && p.indexOf("linux-") === 0);
    if (keep) {
      out.push({
        file: clean(f.file),
        module: clean(f.module || ""),
        sha256: clean(f.sha256 || ""),
        root: clean(f.root || ""),
      });
    }
  }
  return out;
}

/** The app's own release file root (`release.files[]` where `module === moduleName`), preferring
 *  an exact platform match, then a merged platform-independent `.lgx`, then an OS-family match. */
function appFileRoot(files, moduleName, platform) {
  if (!moduleName) return "";
  const p = String(platform || "").toLowerCase();
  const candidates = [];
  for (const f of list(files)) {
    if (!f || typeof f.module !== "string" || f.module.trim() !== moduleName) continue;
    const rawRoot = f.root !== undefined && f.root !== null ? String(f.root).trim() : "";
    if (!rawRoot || isZeroHex(rawRoot)) continue;
    const tag = filePlatformTag(f.file);
    let rank = -1;
    if (!p) rank = tag === "" ? 0 : 1;
    else if (tag === p) rank = 0;
    else if (tag === "") rank = 1;
    else if ((tag === "darwin" && p.indexOf("darwin-") === 0) || (tag === "linux" && p.indexOf("linux-") === 0)) rank = 2;
    if (rank >= 0) candidates.push({ rank: rank, root: clean(rawRoot) });
  }
  if (!candidates.length) return "";
  candidates.sort((a, b) => a.rank - b.rank);
  return candidates[0].root;
}

/** Whether an entry shows the Install in Basecamp card, and its validated fields, or null.
 *  One-click `apps.install` is allowed only when `repositoryUrl !== ""` (`canOneClick === true`);
 *  listings without a repository show manual `.lgx` + `sha256` steps or a plain no-repository note. */
export function installTarget(u, verdict, platform) {
  if (!u || u.isDelisted) return null;
  const tags = list(u.entry && u.entry.tags);
  const d = u.descriptor || null;
  const hasDescInstall = !!(d && (d.catalog || (d.release && list(d.release.files).length > 0)));
  const isApp = !!(u.isPureApp || tags.indexOf("app") >= 0 || d || hasDescInstall);
  if (!isApp || !isModuleName(u.module)) return null;
  const rawCatalog = d && d.catalog !== undefined && d.catalog !== null ? String(d.catalog) : "";
  const repositoryUrl = rawCatalog !== "" ? safeCatalogUrl(rawCatalog) : "";
  const repositoryRejected = rawCatalog.trim() !== "" && repositoryUrl === "";
  const status = shownStatus(verdict, u);
  const verified = status === "verified" || status === "verified_digest";
  const rel = d && d.release ? d.release : null;
  const allLgx = platformFiles(rel && rel.files, "");
  const matched = platformFiles(rel && rel.files, platform);
  const rawVersion = (rel && rel.version !== undefined && rel.version !== null ? String(rel.version).trim() : "")
    || (u.version !== undefined && u.version !== null ? String(u.version).trim() : "")
    || (u.entry && u.entry.version !== undefined && u.entry.version !== null ? String(u.entry.version).trim() : "");
  const version = rawVersion ? clean(rawVersion) : "";
  const descModule = d && typeof d.module === "string" ? d.module.trim() : "";
  const appModule = descModule && descModule !== u.module ? "" : u.module;
  const rootHash = appFileRoot(rel && rel.files, appModule, platform);
  return {
    module: u.module,
    publisher: verified ? entryPublisher(u) : "",
    version: version,
    rootHash: rootHash,
    repositoryUrl: repositoryUrl,
    canOneClick: repositoryUrl !== "",
    repositoryRejected: repositoryRejected,
    status: status,
    mismatch: status === "mismatch",
    verified: verified,
    releasePage: linkUrl(rel && rel.page),
    platformFiles: matched,
    hasOtherPlatformFiles: allLgx.length > 0 && matched.length === 0,
  };
}

/** The "What should open" comparison block for a one-click `installTarget`, or null.
 *  Uses only fields the listing carries; empty fields are omitted by the view. */
export function installExpect(target) {
  if (!target || !target.canOneClick) return null;
  const mod = target.module ? clean(target.module) : "";
  const ver = target.version ? versionText(target.version) : "";
  const app = mod && ver ? `${mod} ${ver}` : mod;
  const repo = target.repositoryUrl ? String(target.repositoryUrl) : "";
  const rootFull = target.rootHash ? clean(target.rootHash) : "";
  return {
    title: "What should open",
    app: app,
    repository: repo ? clean(repo) : "",
    repositoryCopy: repo,
    rootShort: rootFull ? shortId(rootFull) : "",
    rootFull: rootFull,
    note: "App Manager should show this app and version from this repository. If it shows another publisher or version, don't install.",
  };
}

/** Maps an `apps.install` answer `{ok, data, error}` to plain words and next-step flags.
 *  Never claims "installed" as a success outcome (the intent only opens App Manager).
 *  A target without a `repositoryUrl` can never use one-click `apps.install`. */
export function installOutcome(res, target) {
  const mod = clean(target && target.module ? target.module : "");
  const hasRepo = !!(target && target.repositoryUrl);
  const hasRelease = !!(target && target.releasePage);
  const base = { tone: "dim", text: "", showRepoUrl: false, showManageRepos: false, showPackageManager: false, showReleasePage: false, canRetry: false };
  if (!hasRepo) {
    return Object.assign({}, base, {
      tone: "warn",
      text: "This listing names no Basecamp repository; one-click install in App Manager is disabled.",
      showPackageManager: true,
      showReleasePage: hasRelease,
    });
  }
  if (res && res.ok) {
    return Object.assign({}, base, {
      tone: "good",
      text: `Opened ${mod} in App Manager. Press Install there and confirm in Basecamp.`,
    });
  }
  const err = String(res && res.error ? res.error : "");
  if (err === "failed") {
    return Object.assign({}, base, {
      tone: "warn",
      text: `${mod} is not in your enabled Basecamp repositories. Add this repository in Basecamp's repository settings, then try again.`,
      showRepoUrl: true,
      showManageRepos: true,
      canRetry: true,
    });
  }
  if (err === "unavailable") {
    return Object.assign({}, base, {
      tone: "warn",
      text: `App Manager is not available to handle install requests here. Open Applications or Package Manager in Basecamp to install ${mod}.`,
      showRepoUrl: hasRepo,
      showManageRepos: true,
      showPackageManager: true,
      canRetry: true,
    });
  }
  if (err === "cancelled") {
    return Object.assign({}, base, {
      tone: "dim",
      text: "Cancelled. Nothing was installed.",
    });
  }
  if (err === "timeout") {
    return Object.assign({}, base, {
      tone: "warn",
      text: "App Manager did not answer in time. Open Applications in Basecamp or try again.",
      canRetry: true,
    });
  }
  if (err === "not_declared") {
    return Object.assign({}, base, {
      tone: "bad",
      text: "This version of Program Registry is not declared to ask for apps.install. Update Program Registry.",
    });
  }
  if (err === "bad_request") {
    return Object.assign({}, base, {
      tone: "bad",
      text: `Basecamp refused the install request for ${mod} (bad_request).`,
    });
  }
  if (err === "no_bridge") {
    return Object.assign({}, base, {
      tone: "dim",
      text: `This Basecamp version does not support app install requests. Add the repository in Basecamp settings and install ${mod} from App Manager.`,
      showRepoUrl: hasRepo,
    });
  }
  return Object.assign({}, base, {
    tone: "warn",
    text: `Could not open App Manager (${clean(err) || "unknown error"}).`,
    canRetry: true,
  });
}

/** Result words for `basecamp.repositories.manage`. */
export function manageReposOutcome(res) {
  if (res && res.ok) {
    return { tone: "good", text: "Opened Basecamp repository settings. Add and enable the repository there, then return here and press Try again." };
  }
  return { tone: "warn", text: `Could not open repository settings (${clean(res && res.error) || "unknown error"}). Open Settings → Repositories in Basecamp manually.` };
}

/** Result words for `basecamp.packages.open`. */
export function openPackagesOutcome(res) {
  if (res && res.ok) {
    return { tone: "good", text: "Opened Package Manager. Use Install Local Package with the downloaded .lgx." };
  }
  return { tone: "warn", text: `Could not open Package Manager (${clean(res && res.error) || "unknown error"}). Open Package Manager from Basecamp's sidebar.` };
}
