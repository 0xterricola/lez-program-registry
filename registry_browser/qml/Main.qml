// Registry for Basecamp: one list of the LEZ Program Registry, where an entry is an app, a
// program, or both (there is no Apps/Programs split). Filter it (All, Verified, Has program,
// Installable, Mine), open an entry to see its three-check verdict (LNS name record, repository
// metadata.json, release files) and which check failed, or its program's code status and IDL;
// add an app or program from one screen (+ Add); and, for an entry your lezreg wallet
// authors, update or freeze it.
//
// A front end on the `program_registry` core module, which reads the sequencer itself; nothing
// here talks to the network. Changes are prepared by the module (`prepare_*`, `plan_add`), shown
// on a confirm sheet, and signed by your own `lezreg` CLI wallet (`submit`, `confirm_add`). LNS
// names are registered in the Names Wallet (its module signs only for that app): this app checks
// a name and hands off to it.
//
// Controls are drawn here, as the Names app does, so it looks the same whatever style the host
// applies; colours come from the shared Logos theme. Below about 760 px of content the screen is
// one column: the list, and an opened entry or + Add takes the whole width with a Back button.

import QtQuick
import QtQuick.Layouts
import Logos.Theme
import "logic.mjs" as Logic

Item {
    id: root
    objectName: "registry.root"

    // ── State ───────────────────────────────────────────────────────────
    property var config: null          // config_get: {sequencer, registry, storage_api, …}
    property var items: []             // listed rows, each Logic.unified(item): apps and programs in one list
    property string next: ""           // the list's cursor for the next page
    property int total: 0
    property string query: ""          // the search shown, "" for the full list
    property string filter: "all"      // the filter pill: all, verified, has_program, installable, mine
    property string myAccount: ""      // the account the person's lezreg wallet signs with (Mine, + Add)
    // false once the module turned out to be older than list_unified: then the plain list
    // (list_entries / search_name) is shown, as before.
    property bool unifiedOk: true
    readonly property var shown: Logic.shownItems(root.unifiedOk ? Logic.filterItems(items, root.filter, root.myAccount) : items, root.query, root.unifiedOk)
    property bool loading: false
    property string problem: ""        // why the list could not be read
    property var selected: null        // the listed row open on the right
    property string selectedAddr: ""
    property int openGen: 0            // incremented on open/back/filter so stale detail replies are ignored
    property int userCallsInFlight: 0  // user-initiated module calls (pauses background LNS queue)
    property int listCallsInFlight: 0  // any list_unified call currently running on program_registry
    property bool lnsActive: false     // background LNS name checking over loaded entries
    property bool lnsInFlight: false
    property bool lnsFailed: false
    property string lnsCursor: ""
    property int lnsRawDone: 0
    property int loadedRawCount: 0
    property int lnsChecked: 0
    property int lnsTotal: 0
    property bool appCheckInFlight: false
    property string appCheckCurrent: "" // entry address currently being checked by runNextAppCheck
    property var appCheckQueue: []      // entry addresses awaiting background check_app
    property var appCheckSeen: []       // addresses already queued in this list load (capped at BG_APP_CHECK_LIMIT)
    property int appCheckDone: 0
    property int appCheckTotal: 0
    readonly property bool appCheckActive: appCheckInFlight || appCheckQueue.length > 0
    readonly property var pendingState: ({
        unifiedOk: root.unifiedOk,
        loading: root.loading,
        lnsActive: root.lnsActive,
        appCheckQueue: root.appCheckQueue,
        appCheckCurrent: root.appCheckCurrent,
        detailCheckAddr: root.claimBusy && root.selected ? root.selected.address : ""
    })
    readonly property bool userBusy: userCallsInFlight > 0 || installBusy || navBusy !== "" || loading
    function scheduleNextBg() {
        var step = Logic.nextBgStep({
            unifiedOk: root.unifiedOk,
            userBusy: root.userBusy,
            lnsActive: root.lnsActive,
            lnsInFlight: root.lnsInFlight,
            appCheckInFlight: root.appCheckInFlight,
            appCheckQueued: root.appCheckQueue.length
        })
        if (step === "app_check") appCheckTimer.restart()
        else if (step === "lns_batch") lnsQueueTimer.restart()
    }
    onUserBusyChanged: {
        if (!userBusy) scheduleNextBg()
    }
    Timer {
        id: lnsQueueTimer
        interval: 60
        repeat: false
        onTriggered: root.runNextLnsBatch()
    }
    Timer {
        id: appCheckTimer
        interval: 60
        repeat: false
        onTriggered: root.runNextAppCheck()
    }
    Timer {
        id: searchDebounceTimer
        interval: 250
        repeat: false
        onTriggered: root.searchFor(searchField.text)
    }
    // A notice and any install state belong to the entry they were raised on: another entry clears them.
    // Refreshing the same entry's verdict keeps in-flight install/nav state intact.
    onSelectedChanged: {
        var nextAddr = selected ? selected.address : ""
        if (nextAddr !== selectedAddr) {
            selectedAddr = nextAddr
            if (noticeWhere !== "top") notice = ""
            installGen++
            installBusy = false
            installResult = null
            navBusy = ""
            navNotice = null
        }
    }
    // Backend bridge (`registry_browser_backend`): carries all program_registry calls
    // (via logos::LpClient) and click-triggered Basecamp intents (via intents_module).
    readonly property string moduleName: "registry_browser"
    property var backend: typeof logos !== "undefined" && !!logos && typeof logos.module === "function" ? logos.module(moduleName) : null
    property bool replicaValid: !!backend && (typeof backend.callRegistry === "function" || (typeof logos !== "undefined" && !!logos && typeof logos.isViewModuleReady === "function" && logos.isViewModuleReady(moduleName)))
    readonly property string hostPlatform: config && config.platform ? String(config.platform) : (Qt.platform.os === "osx" ? "darwin-arm64" : "")
    property int intentSeq: 0
    property var pendingIntents: ({})
    property int registrySeq: 0
    property var pendingRegistry: ({})
    property int pendingRegistryCount: 0
    property int installGen: 0
    property bool installBusy: false
    property var installResult: null   // null, {state: "opening"}, or Logic.installOutcome(...)
    property string navBusy: ""        // "", "repos", or "packages"
    property var navNotice: null       // null or {tone, text}
    property var claim: null           // check_app for it: the live three-check verdict (module-fetched)
    property string claimState: "idle" // "idle" | "loading" | "ready" | "failed"
    property string claimError: ""
    readonly property bool claimBusy: claimState === "loading"
    readonly property bool claimFailed: claimState === "failed"
    property string claimLgx: ""       // a downloaded .lgx to check its release files against
    // The + Add form (right pane): one screen, one approval.
    property bool adding: false
    property string addRepo: ""
    property string addModule: ""
    property string addProgram: ""
    property bool addDeployer: false
    property string addLgx: ""
    property bool addUseName: true
    property string addName: ""
    property var nameCheck: null       // check_claim for the project's LNS name
    property bool nameBusy: false
    property var plan: null            // plan_add's answer
    property bool planBusy: false
    property bool stubOpen: false
    property bool addSheet: false      // the confirm sheet is for the plan (confirm_add), not an author change
    property var resolved: null        // resolve_program for its program
    property string resolvedState: "idle"
    property string resolvedError: ""
    property var idl: null             // get_idl
    property string idlState: "idle"
    property string idlError: ""
    property var label: null           // program_label (the local verify mark)
    property string labelState: "idle"
    property string labelError: ""
    readonly property bool labelBusy: labelState === "loading"
    property var community: []         // third_party_entries
    property string communityState: "idle"
    property string communityError: ""
    property bool settingsOpen: false
    property string editVersion: ""
    property string editDescription: ""
    property var change: null          // a prepared change on the confirm sheet
    property var job: null             // the last submitted change
    property string uploadedLine: ""   // what the last add put on Logos Storage before signing
    property var requests: []          // changes other apps submitted, waiting for approval
    property bool remoteOk: false      // the person ticked "this spends real funds on <sequencer>"
    // Sign / Approve buttons rest for a moment after a card appears or changes, so a click meant
    // for something else can't land on them as the layout shifts.
    property bool armed: false
    readonly property bool remote: !!(config && config.sequencer && config.sequencer.indexOf("https://") === 0)
    onChangeChanged: { armed = false; armTimer.restart() }
    onRequestsChanged: { armed = false; armTimer.restart() }
    Timer { id: armTimer; interval: 1500; onTriggered: root.armed = true }
    property string notice: ""
    // Where the notice shows: next to the control that caused it ("top", "list", "detail",
    // "detail-check", "detail-install", "detail-author", "add-module", "add-name", "add-preview", "add-sheet").
    property string noticeWhere: "top"
    function say(text, where) { notice = text; noticeWhere = where || "top" }
    function unsay(where) { if (noticeWhere === where) notice = "" }

    // One column below this content width: the list, or the open entry / + Add with Back.
    readonly property bool narrow: width - 40 < 760
    readonly property bool paneOpen: !!selected || adding
    readonly property int listWidth: Math.round(Math.max(300, Math.min(420, (width - 40) * 0.4)))
    function resetDetailState() {
        resolved = null; resolvedState = "idle"; resolvedError = ""
        idl = null; idlState = "idle"; idlError = ""
        label = null; labelState = "idle"; labelError = ""
        community = []; communityState = "idle"; communityError = ""
        claim = null; claimState = "idle"; claimError = ""; claimLgx = ""
    }
    function back() { openGen++; selected = null; resetDetailState(); adding = false; change = null; addSheet = false; if (noticeWhere !== "top" && noticeWhere !== "list") notice = "" }

    readonly property bool bridgeReady: !!backend && replicaValid && backend.ready === true && typeof backend.callRegistry === "function"

    // ── Look (the Names app's tokens) ───────────────────────────────────
    readonly property color slate: Theme.palette.background
    readonly property color card: Theme.isDark ? Theme.palette.backgroundSecondary : Theme.palette.surfaceRaised
    readonly property color raised: Theme.isDark ? Theme.palette.surface : Theme.palette.backgroundButton
    readonly property color line: Theme.palette.border
    readonly property color ink: Theme.palette.text
    readonly property color dim: Theme.palette.textSecondary
    readonly property color faint: Theme.palette.textPlaceholder
    readonly property color brass: Theme.isDark ? Theme.palette.warning : Theme.palette.primary
    readonly property color alarm: Theme.palette.error
    readonly property color good: Theme.palette.success
    function px(size) { return Math.round(size * (Theme.typography.scale || 1)) }
    readonly property string sans: "Avenir Next"
    readonly property string mono: "Menlo"

    // ── The module ──────────────────────────────────────────────────────
    function nextRegistryId() {
        registrySeq++
        return "p" + registrySeq
    }
    function handleRegistryReplied(requestId, reply) {
        var entry = pendingRegistry[requestId]
        if (!entry) return
        delete pendingRegistry[requestId]
        pendingRegistryCount = Math.max(0, pendingRegistryCount - 1)
        entry.cb(reply)
    }
    function checkRegistryTimeouts() {
        var now = Date.now()
        var expired = []
        var keys = Object.keys(pendingRegistry)
        for (var i = 0; i < keys.length; i++) {
            var id = keys[i]
            var entry = pendingRegistry[id]
            if (entry && now >= entry.deadline) {
                delete pendingRegistry[id]
                pendingRegistryCount = Math.max(0, pendingRegistryCount - 1)
                expired.push(entry.cb)
            }
        }
        for (var j = 0; j < expired.length; j++) expired[j]("")
    }
    Timer {
        id: registryTimeoutTimer
        interval: 500
        repeat: true
        running: root.pendingRegistryCount > 0
        onTriggered: root.checkRegistryTimeouts()
    }
    function callRegistryRaw(method, args, callback, patience) {
        var ms = patience || 20000
        var reqId = nextRegistryId()
        pendingRegistry[reqId] = { cb: callback, deadline: Date.now() + ms + 3000 }
        pendingRegistryCount++
        root.backend.callRegistry(reqId, method, JSON.stringify(args || []), ms)
    }
    // Adapter so the reusable RegistryLabel preview also goes through our backend.
    QtObject {
        id: labelBridge
        function callModuleAsync(module, method, args, callback, timeout) {
            if (module !== "program_registry" || !root.bridgeReady) {
                Qt.callLater(function() { callback("") })
                return
            }
            root.callRegistryRaw(method, args, callback, timeout)
        }
    }
    /// Asks program_registry through our backend; exactly one of done(value) and
    /// failed(message, code) runs, later. User-priority calls pause the background LNS queue;
    /// a detail call that timed out behind an in-flight list call is retried once by itself.
    function ask(method, args, done, failed, patience, opts) {
        var o = opts || {}
        var isBg = !!o.background
        var isList = method === "list_unified"
        var isDetail = !!o.detail
        var detailGen = o.openGen || 0
        var retried = !!o.retried
        var behindList = isDetail && root.listCallsInFlight > 0
        if (!bridgeReady) {
            Qt.callLater(function() { failed("This screen needs to run inside Basecamp.", "no_bridge") })
            return
        }
        if (!isBg) root.userCallsInFlight++
        if (isList) root.listCallsInFlight++
        callRegistryRaw(method, args, function(reply) {
            if (isList) root.listCallsInFlight = Math.max(0, root.listCallsInFlight - 1)
            if (!isBg) root.userCallsInFlight = Math.max(0, root.userCallsInFlight - 1)
            var a = Logic.answer(reply)
            if (a.ok) {
                done(a.value)
            } else if (isDetail && detailGen === root.openGen && Logic.shouldRetryDetail(a.code, retried, behindList)) {
                lnsQueueTimer.stop()
                appCheckTimer.stop()
                var retryOpts = Object.assign({}, o, { retried: true })
                root.ask(method, args, done, failed, patience, retryOpts)
            } else {
                failed(a.error, a.code)
            }
        }, patience)
    }

    function loadConfig() {
        problem = ""
        loading = true
        ask("config_get", [], function(v) {
            config = v
            if (v.registry) loadList(false)
            else { loading = false; settingsOpen = true; problem = "No registry is set: see Settings." }
        }, function(e) { loading = false; problem = e })
    }


    /// The list: list_unified with check_lns: false so rows appear at once, followed by
    /// background LNS checks (8 entries a call, by cursor over what is loaded) that pause
    /// whenever the person opens a listing, installs, checks, or updates. A search or filter
    /// reads every page (with check_lns: false) up to maxPages. With an older module, the plain list.
    property int listGen: 0            // a new list (filter, search, reload) makes older replies stale
    property int pagesRead: 0
    readonly property int maxPages: 40 // 1,000 entries; past that, More reads on
    function resetLnsQueue() {
        lnsQueueTimer.stop()
        appCheckTimer.stop()
        lnsActive = false
        lnsInFlight = false
        lnsFailed = false
        lnsCursor = ""
        lnsRawDone = 0
        loadedRawCount = 0
        lnsChecked = 0
        lnsTotal = 0
        appCheckInFlight = false
        appCheckCurrent = ""
        appCheckQueue = []
        appCheckSeen = []
        appCheckDone = 0
        appCheckTotal = 0
    }
    function replaceItemsKeepingScroll(nextItems) {
        var savedY = list.contentY
        items = nextItems
        var restoreScroll = function() {
            list.contentY = Logic.clampScrollY(savedY, list.contentHeight, list.height)
        }
        restoreScroll()
        Qt.callLater(restoreScroll)
    }
    function loadList(more) {
        lnsQueueTimer.stop()
        appCheckTimer.stop()
        if (!more) { listGen++; pagesRead = 0; resetLnsQueue() }
        var gen = listGen
        var cursor = more ? next : ""
        loading = true
        problem = ""
        if (!unifiedOk) { loadLegacy(more); return }
        // Always the whole list: fast chain + disk-cache read first (no network descriptor/LNS waits),
        // then background batches fetch missing descriptors, LNS records, and app checks.
        var o = Logic.listOptions("all", cursor, myAccount)
        if (!o.ok) { loading = false; problem = o.error; if (!more) { items = []; next = ""; total = 0 } return }
        ask("list_unified", [JSON.stringify(o.options)], function(v) {
            if (gen !== root.listGen) return
            var got = (v.items || []).map(function(i) { return Logic.unified(i) })
            var rawPage = Number(v.raw_count || got.length)
            if (more) replaceItemsKeepingScroll(items.concat(got))
            else items = got
            loadedRawCount = more ? loadedRawCount + rawPage : rawPage
            var cursorNext = v.next || ""
            next = cursorNext === cursor ? "" : cursorNext   // a cursor that doesn't move ends the read
            total = v.total || 0
            pagesRead++
            loading = false
            lnsTotal = items.length
            if (next === "" || pagesRead >= maxPages) {
                if (items.length > 0 && lnsRawDone < loadedRawCount) {
                    lnsActive = true
                    scheduleNextBg()
                }
            } else {
                readRest()
            }
        }, function(e, code) {
            if (gen !== root.listGen) return
            // An older program_registry has no list_unified: show the plain list, as before. A
            // timeout is not that (the list reads descriptors and can be slow): it is
            // shown as a problem, and Retry asks again.
            if (code === "no_module" || /unknown method|no such method|method .*not found|not a method/i.test(e)) {
                unifiedOk = false
                resetLnsQueue()
                say("This program_registry module is older than the one list of apps and programs: showing the plain list. Update it from the catalog for apps and their checks.", "top")
                loadLegacy(more)
                return
            }
            problem = e; loading = false
        }, 60000)
    }

    function runNextLnsBatch() {
        if (!unifiedOk || !lnsActive || lnsInFlight || appCheckInFlight || userBusy) return
        if (items.length === 0 || lnsRawDone >= loadedRawCount || (lnsRawDone > 0 && lnsCursor === "")) {
            lnsActive = false
            scheduleNextBg()
            return
        }
        if (next !== "" && lnsCursor !== "" && lnsCursor === next) {
            lnsActive = false
            scheduleNextBg()
            return
        }
        var gen = listGen
        var remaining = loadedRawCount - lnsRawDone
        var batchLimit = Math.min(Logic.LNS_BATCH_SIZE, Math.max(1, remaining))
        var o = Logic.listOptions("all", lnsCursor, myAccount, { check_lns: true, fetch_descriptors: true, limit: batchLimit })
        if (!o.ok) { lnsActive = false; scheduleNextBg(); return }
        var sentCursor = lnsCursor
        lnsInFlight = true
        ask("list_unified", [JSON.stringify(o.options)], function(v) {
            if (gen !== root.listGen) return
            lnsInFlight = false
            lnsFailed = false
            var batchFetched = !v.throttled
            var got = (v.items || []).map(function(i) { return Logic.unified(i, { descriptorChecked: batchFetched, lnsChecked: batchFetched }) })
            var rawBatch = Number(v.raw_count || got.length)
            var merged = Logic.mergeByAddress(items, got)
            var batchRows = []
            for (var bi = 0; bi < got.length; bi++) {
                var ga = got[bi] && got[bi].address
                if (ga && merged.byAddress[ga]) batchRows.push(merged.byAddress[ga])
            }
            var addChecks = Logic.pickBgAppChecks(batchRows, appCheckSeen, Logic.BG_APP_CHECK_LIMIT)
            if (addChecks.length > 0) {
                appCheckSeen = appCheckSeen.concat(addChecks)
                appCheckQueue = appCheckQueue.concat(addChecks)
                appCheckTotal = appCheckSeen.length
            }
            if (merged.changed) {
                replaceItemsKeepingScroll(merged.items)
                if (selected && merged.byAddress[selected.address]) {
                    selected = merged.byAddress[selected.address]
                }
            }
            lnsRawDone += rawBatch
            lnsChecked = Math.min(items.length, lnsChecked + (merged.matched || got.length))
            lnsTotal = items.length
            var nextCur = v.next || ""
            lnsCursor = nextCur
            if (rawBatch === 0 || nextCur === "" || nextCur === sentCursor || (root.next !== "" && nextCur === root.next) || lnsRawDone >= loadedRawCount) {
                lnsActive = false
            }
            scheduleNextBg()
        }, function(e, code) {
            if (gen !== root.listGen) return
            lnsInFlight = false
            lnsActive = false
            lnsFailed = true
            scheduleNextBg()
        }, 60000, { background: true })
    }

    function runNextAppCheck() {
        if (!unifiedOk || lnsInFlight || appCheckInFlight || userBusy) return
        while (appCheckQueue.length > 0) {
            var addr = appCheckQueue[0]
            var u = null
            for (var i = 0; i < items.length; i++) {
                if (items[i] && items[i].address === addr) { u = items[i]; break }
            }
            if (!u || !u.lnsName || u.isVerified || (u.verdict && (Number(u.verdict.checked_at) > 0 || u.verdict.status === "mismatch"))) {
                appCheckQueue = appCheckQueue.slice(1)
                appCheckDone++
                continue
            }
            var input = Logic.checkInput(u, "")
            if (!input) { appCheckQueue = appCheckQueue.slice(1); appCheckDone++; continue }
            var gen = listGen
            appCheckCurrent = addr
            appCheckInFlight = true
            appCheckQueue = appCheckQueue.slice(1)
            ask("check_app", [JSON.stringify(input)], function(v) {
                if (gen !== root.listGen) return
                appCheckInFlight = false
                appCheckDone++
                var applied = Logic.applyVerdictByAddress(items, addr, v)
                if (applied.changed) {
                    replaceItemsKeepingScroll(applied.items)
                    if (selected && selected.address === addr && applied.updated) {
                        selected = applied.updated
                    }
                }
                appCheckCurrent = ""
                scheduleNextBg()
            }, function(e, code) {
                if (gen !== root.listGen) return
                appCheckInFlight = false
                appCheckCurrent = ""
                if (code === "rate_limited") {
                    appCheckQueue = []
                } else {
                    appCheckDone++
                }
                scheduleNextBg()
            }, 60000, { background: true })
            return
        }
        scheduleNextBg()
    }

    function loadLegacy(more) {
        if (query !== "") {
            ask("search_name", [query, 50], function(v) {
                items = v.items.map(function(i) { return Logic.unified(i) }); next = ""; total = v.items.length; loading = false
                if (v.truncated) say("The search looked at the newest " + v.scanned + " entries.", "list")
            }, function(e) { problem = e; loading = false })
            return
        }
        ask("list_entries", [more ? next : "", 25], function(v) {
            var got = v.items.map(function(i) { return Logic.unified(i) })
            if (more) replaceItemsKeepingScroll(items.concat(got))
            else items = got
            next = v.next || ""
            total = v.total
            loading = false
        }, function(e) { problem = e; loading = false })
    }

    /// The rest of the registry is read page by page after the first page shows, so the pills
    /// and search narrow the whole list at once.
    function readRest() {
        if (unifiedOk && next !== "" && !loading && pagesRead < maxPages) loadList(true)
    }
    onQueryChanged: readRest()

    function searchFor(text) {
        var nextQ = String(text || "").trim()
        if (nextQ === query && unifiedOk) return
        query = nextQ
        if (!unifiedOk) loadList(false)
    }

    function setFilter(key) {
        // The pills narrow the list already read: no module call, no wait.
        if (!unifiedOk) { filter = key; return }
        filter = key
        openGen++
        selected = null
        resetDetailState()
    }

    function open(u) {
        openGen++
        var gen = openGen
        adding = false
        addSheet = false
        resetDetailState()
        unsay("detail")
        var hasProg = !!(u.hasProgram && u.program)
        if (hasProg) {
            resolvedState = "loading"
            labelState = "loading"
            communityState = "loading"
            idlState = "loading"
        }
        selected = u
        change = null
        editVersion = u.entry ? u.entry.version : ""
        editDescription = u.entry ? u.entry.description : ""
        if (hasProg) {
            var detailOpts = { detail: true, openGen: gen }
            ask("resolve_program", [u.program], function(v) {
                if (gen === root.openGen) { resolved = v; resolvedState = "ready"; resolvedError = "" }
            }, function(e) {
                if (gen === root.openGen) { resolved = null; resolvedState = "failed"; resolvedError = String(e || ""); say(e, "detail") }
            }, 20000, detailOpts)
            ask("program_label", [u.program], function(v) {
                if (gen === root.openGen) { label = v; labelState = "ready"; labelError = "" }
            }, function(e) {
                if (gen === root.openGen) { label = null; labelState = "failed"; labelError = String(e || "") }
            }, 20000, detailOpts)
            ask("third_party_entries", [u.program], function(v) {
                if (gen === root.openGen) { community = Array.isArray(v) ? v : []; communityState = "ready"; communityError = "" }
            }, function(e) {
                if (gen === root.openGen) { community = []; communityState = "failed"; communityError = String(e || "") }
            }, 20000, detailOpts)
            ask("get_idl", [u.program], function(v) {
                if (gen === root.openGen) { idl = v; idlState = "ready"; idlError = "" }
            }, function(e) {
                if (gen === root.openGen) { idl = null; idlState = "failed"; idlError = String(e || "") }
            }, 30000, detailOpts)
        }
        // Check an entry with an LNS name right away, or fetch a single app entry's descriptor
        // via check_app if background batches have not read it yet.
        if (Logic.shouldFetchOnOpen(u, { unifiedOk: root.unifiedOk })) checkNow()
    }

    /// The three checks for the open entry, by the module (check_app): the LNS name, then the
    /// repository's metadata.json and its release digests, read from GitHub; the release files
    /// themselves when the person gives the downloaded .lgx. The row in the list gets the verdict.
    function checkNow(refresh) {
        var u = selected
        if (!u) return
        var gen = openGen
        var addr = u.address
        var input = Logic.checkInput(u, claimLgx)
        if (refresh) input.refresh = true
        claimState = "loading"
        claimError = ""
        ask("check_app", [JSON.stringify(input)], function(v) {
            if (gen !== root.openGen || !root.selected || root.selected.address !== addr) return
            claim = v; claimState = "ready"; claimError = ""
            var idx = -1
            for (var k = 0; k < items.length; k++) {
                if (items[k] && items[k].address === addr) { idx = k; break }
            }
            if (idx >= 0) {
                var nextItems = items.slice()
                nextItems[idx] = Logic.withVerdict(items[idx], v)
                replaceItemsKeepingScroll(nextItems)
                selected = nextItems[idx]
            } else {
                selected = Logic.withVerdict(selected, v)
            }
        }, function(e, code) {
            if (gen === root.openGen && root.selected && root.selected.address === addr) {
                var errText = String(e || "") + (code ? " (" + code + ")" : "")
                claimState = "failed"
                claimError = errText
                say("The check could not run: " + errText, "detail-check")
            }
        }, 60000, { detail: true, openGen: gen })
    }

    // ── + Add ───────────────────────────────────────────────────────────
    readonly property var addForm: ({ repo: addRepo, module: addModule, publisher: myAccount, program: addProgram, deployer: addDeployer,
                                      lgxPath: addLgx, useName: addUseName, lnsName: addName, allowRemote: remote && remoteOk })

    function startAdd() {
        openGen++
        addFollow = false
        guessHint = ""
        guessFromMetadata = false
        guessBusy = false
        guessGen++
        if (noticeWhere !== "top") notice = ""
        selected = null
        resetDetailState()
        change = null
        addSheet = false
        plan = null
        nameCheck = null
        stubOpen = false
        adding = true
    }

    function checkName() {
        var name = Logic.lnsNameText(addName)
        unsay("add-name")
        if (!name) { say("Type the project's LNS name first.", "add-name"); return }
        if (!Logic.isModuleName(addModule.trim())) { say("Type the module name first: the name check looks for that module's record.", "add-name"); return }
        nameBusy = true
        nameCheck = null
        var input = { module: addModule.trim(), lns_name: name }
        var r = Logic.parseRepoUrl(addRepo)
        if (r.ok) input.repo = r.url
        ask("check_claim", [JSON.stringify(input)], function(v) { nameCheck = { name: name, value: v }; nameBusy = false },
            function(e, code) { nameBusy = false; say("The name could not be checked: " + e + (code ? " (" + code + ")" : ""), "add-name") }, 60000)
    }

    readonly property var nameState: nameCheck && nameCheck.name === Logic.lnsNameText(addName) ? Logic.nameStatus(nameCheck.value, nameCheck.name, addModule.trim()) : null

    function preparePlan() {
        unsay("add-preview")
        plan = null
        change = null
        addSheet = false
        var why = Logic.addProblem(addForm)
        if (why) { say(why, "add-preview"); Qt.callLater(scrollAddToEnd); return }
        if (addUseName && !(nameState && nameState.usable)) {
            say("Check the LNS name first (it must be registered, and yours), or untick “Name it”.", "add-preview")
            Qt.callLater(scrollAddToEnd)
            return
        }
        if (remote && !remoteOk) {
            say("This sequencer (" + config.sequencer + ") is not on this machine: an entry there spends real funds. Tick the box first.", "add-preview")
            Qt.callLater(scrollAddToEnd)
            return
        }
        planBusy = true
        ask("plan_add", [JSON.stringify(Logic.addInput(addForm))], function(v) { plan = v; planBusy = false; Qt.callLater(scrollAddToEnd) },
            function(e, code) { planBusy = false; say(e + (code ? " (" + code + ")" : ""), "add-preview"); Qt.callLater(scrollAddToEnd) }, 60000)
    }

    /// Preview: takes what is typed in the form, then asks for a plan.
    function previewPressed() {
        addRepo = repoField.text.trim(); addModule = moduleField.text.trim(); myAccount = accountField.text.trim()
        addProgram = programField.text.trim(); addLgx = lgxField.text.trim(); addName = nameField.text.trim()
        preparePlan()
    }

    /// Anything typed or ticked in the form after a preview makes that preview stale: it goes,
    /// with its approval card, so "Review and approve" never signs what the form no longer says.
    function formEdited() {
        if (addSheet) { addSheet = false; change = null }
        plan = null
        unsay("add-preview")
    }
    onAddUseNameChanged: formEdited()
    // Withdrawn consent to spend real funds withdraws the plan made with it (0.3.3).
    onRemoteOkChanged: if (!remoteOk) formEdited()
    onAddDeployerChanged: formEdited()

    /// Guess from repository: prefers metadata.json on GitHub via inspect_repo, falling back to URL.
    property string guessHint: ""
    property string guessedModule: ""
    property bool guessFromMetadata: false
    property bool guessBusy: false
    property int guessGen: 0
    function applyGuessResult(res) {
        addModule = res.module
        moduleField.text = res.module
        guessedModule = res.module
        guessFromMetadata = !!res.fromMetadata
        guessHint = res.hint
        if (res.lnsName && addName === "") {
            addName = res.lnsName
            nameField.text = res.lnsName
        }
    }
    function guessModule() {
        addRepo = repoField.text.trim()
        var parsedRepo = Logic.parseRepoUrl(addRepo)
        if (!parsedRepo.ok) {
            applyGuessResult(Logic.applyRepoGuess(addRepo, null))
            return
        }
        if (/^https:\/\/github\.com\//.test(parsedRepo.url) && bridgeReady) {
            guessGen++
            var g = guessGen
            guessBusy = true
            ask("inspect_repo", [parsedRepo.url], function(v) {
                if (g !== root.guessGen) return
                guessBusy = false
                applyGuessResult(Logic.applyRepoGuess(parsedRepo.url, v))
            }, function(e) {
                if (g !== root.guessGen) return
                guessBusy = false
                applyGuessResult(Logic.applyRepoGuess(parsedRepo.url, null))
            }, 15000)
            return
        }
        applyGuessResult(Logic.applyRepoGuess(parsedRepo.url, null))
    }

    function reviewPlan() {
        if (!plan || !plan.change) return
        addSheet = true
        change = plan.change
        Qt.callLater(scrollAddToEnd)
    }

    /// Brings what just appeared at the end of the + Add form (the plan, the confirm sheet) into
    /// view, also as the layout grows to fit it; a flick by the person stops it.
    property bool addFollow: false
    function scrollAddToEnd() {
        addFollow = true
        addFlick.contentY = Math.max(0, addFlick.contentHeight - addFlick.height)
    }

    function confirmPlan() {
        var p = plan
        change = null
        addSheet = false
        plan = null
        remoteOk = false   // asked again for every change
        uploadedLine = ""
        say("Putting the app descriptor and stub site on Logos Storage, then signing…", "add-sheet")
        // The uploads (Basecamp's Storage module) come first: a longer wait than a plain submit.
        ask("confirm_add", [JSON.stringify(p)], function(v) {
            unsay("add-sheet")
            uploadedLine = Logic.uploadedText(v.uploaded, p.stub_preview ? p.stub_preview.lns_name : "")
            job = v; pollJob()
        }, function(e, code) {
            say(e + (code ? " (" + code + ")" : ""), "add-sheet")
            // Storage could not take the files: nothing was signed and the module keeps the plan,
            // so it can be reviewed and confirmed again once Storage runs.
            if (code === "storage_failed") plan = p
        }, 120000)
    }

    // The Names Wallet registers names: its module signs only for that app, so the name is
    // handed over (copied) and the app opened.
    function copyText(text, where) {
        clipboard.text = text
        clipboard.selectAll()
        clipboard.copy()
        say("Copied: " + Logic.clean(text), where)
    }
    function nextIntentId() {
        intentSeq++
        return "r" + intentSeq
    }
    function handleIntentFinished(requestId, ok, data, error) {
        var cb = pendingIntents[requestId]
        if (!cb) return
        delete pendingIntents[requestId]
        cb({ ok: !!ok, data: data || {}, error: String(error || "") })
    }
    Connections {
        target: typeof logos !== "undefined" ? logos : null
        ignoreUnknownSignals: true
        function onViewModuleReadyChanged(name, ok) {
            if (name === root.moduleName) root.replicaValid = !!ok
        }
    }
    Connections {
        target: root.replicaValid ? root.backend : null
        ignoreUnknownSignals: true
        function onIntentFinished(requestId, ok, data, error) {
            root.handleIntentFinished(requestId, ok, data, error)
        }
        function onRegistryReplied(requestId, reply) {
            root.handleRegistryReplied(requestId, reply)
        }
    }
    /// Asks App Manager to show an app via `registry_browser_backend` -> `intents_module`.
    /// Fires immediately inside the click handler (Basecamp's 2-second click window).
    /// Only targets with a validated `repositoryUrl` (`canOneClick`) may reach `apps.install`.
    function requestInstall(target) {
        if (!target || !target.canOneClick || !target.repositoryUrl || target.mismatch || installBusy || !selected) return
        installGen++
        var gen = installGen
        var addr = selected.address
        installBusy = true
        installResult = { state: "opening" }
        navNotice = null
        unsay("detail-install")
        var done = function(res) {
            if (gen !== root.installGen || !root.selected || root.selected.address !== addr) return
            root.installBusy = false
            root.installResult = Logic.installOutcome(res, target)
        }
        if (!root.backend || typeof root.backend.requestInstall !== "function") {
            Qt.callLater(function() { done({ ok: false, data: {}, error: "no_bridge" }) })
            return
        }
        var reqId = nextIntentId()
        pendingIntents[reqId] = done
        // App Manager 1.0.0 declares apps.install {name, repositoryUrl} only; once it
        // accepts pins, pass target.version and target.rootHash alongside them here.
        root.backend.requestInstall(reqId, target.module, target.repositoryUrl)
    }
    function openRepoSettings() {
        if (navBusy !== "" || !selected) return
        var gen = installGen
        var addr = selected.address
        navBusy = "repos"
        navNotice = null
        var done = function(res) {
            if (gen !== root.installGen || !root.selected || root.selected.address !== addr) return
            root.navBusy = ""
            root.navNotice = Logic.manageReposOutcome(res)
        }
        if (!root.backend || typeof root.backend.manageRepositories !== "function") {
            Qt.callLater(function() { done({ ok: false, data: {}, error: "no_bridge" }) })
            return
        }
        var reqId = nextIntentId()
        pendingIntents[reqId] = done
        root.backend.manageRepositories(reqId)
    }
    function openPackageManager() {
        if (navBusy !== "" || !selected) return
        var gen = installGen
        var addr = selected.address
        navBusy = "packages"
        navNotice = null
        var done = function(res) {
            if (gen !== root.installGen || !root.selected || root.selected.address !== addr) return
            root.navBusy = ""
            root.navNotice = Logic.openPackagesOutcome(res)
        }
        if (!root.backend || typeof root.backend.openPackages !== "function") {
            Qt.callLater(function() { done({ ok: false, data: {}, error: "no_bridge" }) })
            return
        }
        var reqId = nextIntentId()
        pendingIntents[reqId] = done
        root.backend.openPackages(reqId)
    }
    function openNamesWallet() {
        // Its first start can take up to a minute: said at once, so the press isn't silent (0.3.3).
        if (root.backend && typeof root.backend.launchApp === "function") {
            say("Opening the Names Wallet… (its first start can take up to a minute)", "add-name")
            var reqId = nextIntentId()
            pendingIntents[reqId] = function(r) {
                if (!(r && r.ok === false)) { unsay("add-name"); return }
                say("Basecamp didn't open the Names Wallet (" + Logic.clean(String(r.error || "refused")) + "). Open it from Basecamp's apps, register the name there, then press Check name again.", "add-name")
            }
            root.backend.launchApp(reqId, "names_ui")
        } else {
            say("Open the Names Wallet from Basecamp's apps, register the name there, then press Check name again.", "add-name")
        }
    }
    /// Opens this app's own pages, or a public https address (what Logic.linkUrl accepts), in the
    /// browser; anything else is refused with a notice where the button is.
    function openLink(url, where) {
        var u = Logic.openableUrl(url)
        if (!u) { say("This address can't be opened from here (only public https:// addresses): " + Logic.clean(url), where); return }
        var opened = false
        try { opened = Qt.openUrlExternally(u) } catch (e) { opened = false }
        // Basecamp's app sandbox can refuse to open web pages: then the address is copied instead.
        if (!opened) {
            clipboard.text = u; clipboard.selectAll(); clipboard.copy()
            say("Basecamp doesn't let apps open web pages, so the link is copied: paste it into your browser. " + Logic.clean(u), where)
        }
    }
    TextEdit { id: clipboard; visible: false }

    function prepare(method, fields) {
        unsay("detail-author")
        var input = Object.assign({ entry: selected.address }, fields)
        // A sequencer that is not on this machine spends real funds: only when the person said so.
        if (remote) {
            if (!remoteOk) {
                say("This sequencer (" + config.sequencer + ") is not on this machine: changes there spend real funds. Tick the box first.", "detail-author")
                return
            }
            input.allow_remote = true
        }
        ask(method, [JSON.stringify(input)], function(v) { change = v }, function(e, code) { say(e + (code ? " (" + code + ")" : ""), "detail-author") })
    }

    function submitChange() {
        var c = change
        change = null
        remoteOk = false   // "spends real funds" is asked again for every change
        ask("submit", [JSON.stringify(c)], function(v) { job = v; pollJob() }, function(e, code) { say(e + (code ? " (" + code + ")" : ""), "detail-author") })
    }

    function pollJob() {
        if (!job || job.state !== "running") return
        ask("submit_status", [job.job], function(v) {
            job = v
            if (v.state === "running") jobTimer.start()
            else if (v.state === "applied") { if (selected && !adding) open(selected); else loadList(false) }
        }, function(e) { say(e, root.adding ? "add-sheet" : "detail-author") })
    }

    Timer { id: jobTimer; interval: 2000; onTriggered: root.pollJob() }

    // Other apps can't sign through the registry: their changes wait here for the person.
    function loadRequests() {
        if (userBusy) return
        ask("pending_requests", [], function(v) {
            // Oldest first; and only a real change re-arms the buttons (a poll that returns the same
            // list must not disable Approve under the cursor).
            var sorted = (v || []).slice().sort(function(a, b) { return a.at - b.at })
            if (JSON.stringify(sorted) !== JSON.stringify(requests)) requests = sorted
        }, function(e) {}, 20000, { background: true })
    }
    function answerRequest(id, approve) {
        ask(approve ? "approve_request" : "deny_request", [id], function(v) {
            if (approve) { job = v; pollJob() }
            loadRequests()
        }, function(e, code) { say(e + (code ? " (" + code + ")" : ""), "top"); loadRequests() })
    }
    Timer { interval: 5000; running: root.bridgeReady; repeat: true; triggeredOnStart: true; onTriggered: root.loadRequests() }

    onBridgeReadyChanged: {
        if (bridgeReady) {
            bridgeWaitTimer.stop()
            if (!config && !loading) loadConfig()
        }
    }
    Timer {
        id: bridgeWaitTimer
        interval: 5000
        onTriggered: if (!root.bridgeReady && !root.config) root.loadConfig()
    }
    Component.onCompleted: {
        if (bridgeReady || !backend) loadConfig()
        else bridgeWaitTimer.start()
    }

    // ── Controls ────────────────────────────────────────────────────────
    component Action: Rectangle {
        id: action
        property string label: ""
        property bool strong: false
        property bool grave: false
        property bool enabledNow: true
        readonly property color fill: grave ? root.alarm : root.brass
        signal pressed()
        implicitWidth: actionText.implicitWidth + 24
        implicitHeight: 34
        radius: 6
        color: !enabledNow ? "transparent" : strong ? (area.containsMouse ? Qt.lighter(fill, 1.08) : fill) : (area.containsMouse ? root.raised : "transparent")
        border.width: strong && enabledNow ? 0 : 1
        border.color: grave ? root.alarm : root.line
        opacity: enabledNow ? 1 : 0.55
        Text { textFormat: Text.PlainText;
            id: actionText
            anchors.centerIn: parent
            text: action.label
            color: action.strong && action.enabledNow ? root.slate : action.grave ? root.alarm : root.ink
            font.family: root.sans
            font.pixelSize: root.px(15)
            font.weight: Font.DemiBold
        }
        MouseArea {
            id: area
            anchors.fill: parent
            hoverEnabled: true
            enabled: action.enabledNow
            cursorShape: Qt.PointingHandCursor
            onClicked: action.pressed()
        }
    }

    component Field: Rectangle {
        id: field
        property alias text: input.text
        property string placeholder: ""
        property bool monospace: false
        signal accepted()
        signal edited()
        implicitHeight: 34
        radius: 6
        color: root.slate
        border.width: 1
        border.color: input.activeFocus ? root.brass : root.line
        TextInput {
            id: input
            onTextEdited: field.edited()
            onTextChanged: if (!activeFocus) cursorPosition = 0
            anchors.fill: parent
            anchors.leftMargin: 10
            anchors.rightMargin: 10
            verticalAlignment: TextInput.AlignVCenter
            color: root.ink
            clip: true
            font.family: field.monospace ? root.mono : root.sans
            font.pixelSize: root.px(14)
            selectByMouse: true
            onAccepted: field.accepted()
        }
        Text { textFormat: Text.PlainText;
            anchors.fill: input
            verticalAlignment: Text.AlignVCenter
            elide: Text.ElideRight
            visible: input.text === "" && !input.activeFocus
            text: field.placeholder
            color: root.faint
            font.family: root.sans
            font.pixelSize: root.px(14)
        }
    }

    /// Deployer (proven) or Community (unproven).
    component KindBadge: Rectangle {
        property string kind: "deployer"
        readonly property var badge: Logic.kindBadge(kind)
        implicitWidth: badgeText.implicitWidth + 14
        implicitHeight: 22
        radius: 11
        color: badge.proven ? Qt.rgba(root.good.r, root.good.g, root.good.b, 0.16) : Qt.rgba(root.brass.r, root.brass.g, root.brass.b, 0.16)
        Text { textFormat: Text.PlainText;
            id: badgeText
            anchors.centerIn: parent
            text: parent.badge.text
            color: parent.badge.proven ? root.good : root.brass
            font.family: root.sans
            font.pixelSize: root.px(12)
            font.weight: Font.DemiBold
        }
    }

    /// A key and its value: side by side, or the key above the value in one column.
    component Row2: GridLayout {
        id: row2
        property string key: ""
        property string value: ""
        property bool monospace: false
        property color tone: root.ink
        Layout.fillWidth: true
        columns: root.narrow ? 1 : 2
        columnSpacing: 12
        rowSpacing: 1
        Text { textFormat: Text.PlainText; text: row2.key; color: root.dim; font.family: root.sans; font.pixelSize: root.px(13); Layout.preferredWidth: root.narrow ? -1 : 120; Layout.alignment: Qt.AlignTop }
        Text { textFormat: Text.PlainText; text: Logic.clean(row2.value); color: row2.tone; font.family: row2.monospace ? root.mono : root.sans; font.pixelSize: root.px(13); wrapMode: Text.WrapAnywhere; Layout.fillWidth: true }
    }

    /// The notice for one place, shown next to the control that caused it.
    component NoticeText: Text { textFormat: Text.PlainText
        property string at: "top"
        visible: root.notice !== "" && root.noticeWhere === at
        Layout.fillWidth: true
        text: Logic.clean(root.notice); color: root.brass; wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(13); font.weight: Font.DemiBold
    }

    /// A public https address: underlined, opens in the browser; Copy next to it.
    component LinkRow: GridLayout {
        id: linkRow
        property string key: ""
        property string url: ""
        property string after: ""      // plain words after the link (a commit)
        property string copyAt: "detail-source"
        Layout.fillWidth: true
        columns: root.narrow ? 1 : 2
        columnSpacing: 12
        rowSpacing: 1
        Text { textFormat: Text.PlainText; text: linkRow.key; color: root.dim; font.family: root.sans; font.pixelSize: root.px(13); Layout.preferredWidth: root.narrow ? -1 : 120; Layout.alignment: Qt.AlignTop }
        ColumnLayout {
            Layout.fillWidth: true
            spacing: 4
            Text { textFormat: Text.PlainText
                Layout.fillWidth: true
                text: Logic.clean(linkRow.url)
                color: root.brass; font.underline: true; font.family: root.mono; font.pixelSize: root.px(13); wrapMode: Text.WrapAnywhere
                MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: root.openLink(linkRow.url, linkRow.copyAt) }
            }
            Text { textFormat: Text.PlainText; visible: linkRow.after !== ""; Layout.fillWidth: true; text: linkRow.after; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12); wrapMode: Text.Wrap }
            Flow {
                Layout.fillWidth: true
                spacing: 8
                Action { label: "Open"; onPressed: root.openLink(linkRow.url, linkRow.copyAt) }
                Action { label: "Copy link"; onPressed: root.copyText(linkRow.url, linkRow.copyAt) }
            }
            NoticeText { at: linkRow.copyAt }
        }
    }

    function toneColor(tone) { return tone === "good" ? root.good : tone === "warn" ? root.brass : tone === "bad" ? root.alarm : root.dim }

    /// A small state mark: words and a tone (shape and words, not colour alone).
    component Pill: Rectangle {
        id: pill
        property string text: ""
        property string tone: "dim"
        property real maxWidth: 100000    // a long pill elides instead of running past its row
        readonly property color c: root.toneColor(tone)
        implicitWidth: Math.min(pillText.implicitWidth + 14, maxWidth)
        width: implicitWidth
        implicitHeight: 22
        radius: 11
        color: Qt.rgba(c.r, c.g, c.b, 0.16)
        Text { textFormat: Text.PlainText;
            id: pillText
            anchors.fill: parent
            anchors.leftMargin: 7; anchors.rightMargin: 7
            horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter
            elide: Text.ElideRight
            text: Logic.clean(pill.text)
            color: pill.c
            font.family: root.sans
            font.pixelSize: root.px(12)
            font.weight: Font.DemiBold
        }
    }

    /// A tick box with its words.
    component Tick: RowLayout {
        id: tick
        property bool checked: false
        property string label: ""
        property bool alarming: false
        signal toggled()
        spacing: 8
        Rectangle {
            width: 18; height: 18; radius: 4; border.color: root.ink
            color: tick.checked ? (tick.alarming ? root.alarm : root.brass) : "transparent"
            Text { textFormat: Text.PlainText; anchors.centerIn: parent; visible: tick.checked; text: "✓"; color: root.slate; font.family: root.sans; font.pixelSize: root.px(13); font.weight: Font.Bold }
            MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: tick.toggled() }
        }
        Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: tick.label; color: root.ink; font.family: root.sans; font.pixelSize: root.px(13)
            MouseArea { anchors.fill: parent; cursorShape: Qt.PointingHandCursor; onClicked: tick.toggled() } }
    }

    /// A field with its label above it.
    component Labelled: ColumnLayout {
        property string label: ""
        property string help: ""
        Layout.fillWidth: true
        spacing: 3
        Text { textFormat: Text.PlainText; text: parent.label; color: root.ink; font.family: root.sans; font.pixelSize: root.px(13); font.weight: Font.DemiBold }
        Text { textFormat: Text.PlainText; visible: parent.help !== ""; Layout.fillWidth: true; wrapMode: Text.Wrap; text: parent.help; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12) }
    }

    /// What should open in App Manager for a one-click listing, so the person can compare
    /// App Manager's page and Basecamp's install dialog against what this listing names.
    component InstallExpect: Rectangle {
        id: expectBox
        objectName: "registry.installExpect"
        property var target: null
        readonly property var expect: Logic.installExpect(target)
        implicitHeight: expectCol.implicitHeight + 16
        radius: 6
        color: root.card
        border.color: root.line
        ColumnLayout {
            id: expectCol
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.top: parent.top
            anchors.margins: 8
            spacing: 4
            Text { textFormat: Text.PlainText
                Layout.fillWidth: true
                wrapMode: Text.Wrap
                text: expectBox.expect ? expectBox.expect.title : ""
                color: root.ink
                font.family: root.sans
                font.pixelSize: root.px(13)
                font.weight: Font.DemiBold
            }
            Row2 {
                visible: !!(expectBox.expect && expectBox.expect.app !== "")
                key: "App"
                value: expectBox.expect ? expectBox.expect.app : ""
                monospace: true
            }
            GridLayout {
                visible: !!(expectBox.expect && expectBox.expect.repository !== "")
                Layout.fillWidth: true
                columns: root.narrow ? 1 : 2
                columnSpacing: 12
                rowSpacing: 1
                Text { textFormat: Text.PlainText; text: "Repository"; color: root.dim; font.family: root.sans; font.pixelSize: root.px(13); Layout.preferredWidth: root.narrow ? -1 : 120; Layout.alignment: Qt.AlignTop }
                ColumnLayout {
                    Layout.fillWidth: true
                    spacing: 4
                    Text { textFormat: Text.PlainText
                        Layout.fillWidth: true
                        wrapMode: Text.WrapAnywhere
                        text: expectBox.expect ? expectBox.expect.repository : ""
                        color: root.ink
                        font.family: root.mono
                        font.pixelSize: root.px(12)
                    }
                    Flow {
                        Layout.fillWidth: true
                        spacing: 8
                        Action { label: "Copy"; onPressed: root.copyText(expectBox.expect ? expectBox.expect.repositoryCopy : "", "detail-install") }
                    }
                }
            }
            GridLayout {
                visible: !!(expectBox.expect && expectBox.expect.rootShort !== "")
                Layout.fillWidth: true
                columns: root.narrow ? 1 : 2
                columnSpacing: 12
                rowSpacing: 1
                Text { textFormat: Text.PlainText; text: "File root"; color: root.dim; font.family: root.sans; font.pixelSize: root.px(13); Layout.preferredWidth: root.narrow ? -1 : 120; Layout.alignment: Qt.AlignTop }
                Flow {
                    id: expectRootFlow
                    Layout.fillWidth: true
                    spacing: 8
                    Text { textFormat: Text.PlainText
                        width: Math.min(implicitWidth, expectRootFlow.width)
                        height: 34
                        verticalAlignment: Text.AlignVCenter
                        elide: Text.ElideRight
                        text: expectBox.expect ? expectBox.expect.rootShort : ""
                        color: root.ink
                        font.family: root.mono
                        font.pixelSize: root.px(13)
                    }
                    Action { label: "Copy"; onPressed: root.copyText(expectBox.expect ? expectBox.expect.rootFull : "", "detail-install") }
                }
            }
            Text { textFormat: Text.PlainText
                Layout.fillWidth: true
                wrapMode: Text.Wrap
                text: expectBox.expect ? expectBox.expect.note : ""
                color: root.dim
                font.family: root.sans
                font.pixelSize: root.px(12)
            }
        }
    }

    // ── Screen ──────────────────────────────────────────────────────────
    Rectangle { anchors.fill: parent; color: root.slate }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 20
        spacing: 14

        // The title row; in one column the buttons wrap under the title when they don't fit.
        RowLayout {
            visible: !root.narrow
            Layout.fillWidth: true
            spacing: 10
            Text { textFormat: Text.PlainText; text: "Registry"; color: root.ink; font.family: root.sans; font.pixelSize: root.px(24); font.weight: Font.Bold }
            Text { textFormat: Text.PlainText;
                Layout.fillWidth: true
                text: root.config && root.config.registry ? "apps and programs · registry " + Logic.shortId(root.config.registry) + " on " + Logic.clean(root.config.sequencer) : ""
                color: root.dim; font.family: root.sans; font.pixelSize: root.px(13); elide: Text.ElideRight
            }
            Action { label: "+ Add"; strong: true; enabledNow: !!(root.config && root.config.registry) && root.unifiedOk; onPressed: root.startAdd() }
            Action { label: root.settingsOpen ? "Close settings" : "Settings"; onPressed: root.settingsOpen = !root.settingsOpen }
        }
        Flow {
            visible: root.narrow
            Layout.fillWidth: true
            spacing: 10
            Text { textFormat: Text.PlainText; text: "Registry"; color: root.ink; font.family: root.sans; font.pixelSize: root.px(24); font.weight: Font.Bold; height: 34; verticalAlignment: Text.AlignVCenter }
            Action { label: "+ Add"; strong: true; enabledNow: !!(root.config && root.config.registry) && root.unifiedOk; onPressed: root.startAdd() }
            Action { label: root.settingsOpen ? "Close settings" : "Settings"; onPressed: root.settingsOpen = !root.settingsOpen }
        }
        Text { textFormat: Text.PlainText
            visible: root.narrow && text !== ""
            Layout.fillWidth: true
            text: root.config && root.config.registry ? "apps and programs · registry " + Logic.shortId(root.config.registry) + " on " + Logic.clean(root.config.sequencer) : ""
            color: root.dim; font.family: root.sans; font.pixelSize: root.px(13); wrapMode: Text.WrapAnywhere
        }
        Text { textFormat: Text.PlainText
            Layout.fillWidth: true
            visible: !!(root.config && root.config.note)
            text: root.config && root.config.note ? Logic.clean(root.config.note) : ""
            color: root.dim; font.family: root.sans; font.pixelSize: root.px(13); wrapMode: Text.WordWrap
        }

        // Settings: which sequencer and registry the module reads.
        Rectangle {
            visible: root.settingsOpen
            Layout.fillWidth: true
            implicitHeight: settingsCol.implicitHeight + 24
            radius: 8; color: root.card; border.color: root.line
            ColumnLayout {
                id: settingsCol
                anchors.fill: parent; anchors.margins: 12; spacing: 8
                Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.WrapAnywhere; color: root.ink; font.family: root.sans; font.pixelSize: root.px(13)
                       text: "Sequencer: " + Logic.clean(root.config ? root.config.sequencer : "") + "\nRegistry: " + Logic.clean(root.config && root.config.registry ? root.config.registry : "(none)") }
                Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12)
                       text: "The sequencer and the registry decide what every app is told and where changes are signed, so only the host sets them: logosctl call program_registry config_set, or ~/.config/lez-registry/module.json." }
            }
        }

        // Search and filters belong to the list: in one column they show only with it.
        RowLayout {
            visible: !root.narrow || !root.paneOpen
            Layout.fillWidth: true
            spacing: 8
            // A search filters as you type (250 ms after the last key) and reads every remaining
            // page with check_lns: false. An older module searches the chain by name instead.
            Field { id: searchField; Layout.fillWidth: true; placeholder: root.unifiedOk ? "Search name, title, LNS name, developer, tag or program id" : "Search by name"
                    onEdited: searchDebounceTimer.restart()
                    onAccepted: { searchDebounceTimer.stop(); root.searchFor(text) } }
            Action { label: "Search"; strong: true; onPressed: { searchDebounceTimer.stop(); root.searchFor(searchField.text) } }
            Action { label: "Clear"; enabledNow: root.query !== "" || searchField.text !== ""; onPressed: { searchDebounceTimer.stop(); searchField.text = ""; root.searchFor("") } }
        }

        // The filter pills over the one list; they wrap in a narrow window.
        Flow {
            visible: root.unifiedOk && (!root.narrow || !root.paneOpen)
            Layout.fillWidth: true
            spacing: 6
            Repeater {
                model: Logic.FILTERS
                Action { required property var modelData; label: modelData.label; strong: root.filter === modelData.key; onPressed: root.setFilter(modelData.key) }
            }
        }
        Text { textFormat: Text.PlainText
            readonly property string line: Logic.filterLoadingLine({
                unifiedOk: root.unifiedOk,
                filter: root.filter,
                loading: root.loading,
                problem: root.problem,
                items: root.items.length,
                total: root.total,
                lnsActive: root.lnsActive,
                lnsChecked: root.lnsChecked,
                lnsTotal: root.lnsTotal,
                appCheckActive: root.appCheckActive,
                appCheckDone: root.appCheckDone,
                appCheckTotal: root.appCheckTotal
            })
            visible: root.unifiedOk && (!root.narrow || !root.paneOpen) && line !== ""
            Layout.fillWidth: true
            wrapMode: Text.Wrap
            text: line
            color: root.dim
            font.family: root.sans
            font.pixelSize: root.px(12)
        }
        RowLayout {
            visible: root.unifiedOk && root.filter === "mine" && (!root.narrow || !root.paneOpen)
            Layout.fillWidth: true
            spacing: 8
            Field { id: mineField; Layout.fillWidth: true; monospace: true; text: root.myAccount
                    placeholder: "your account (the one your lezreg wallet signs with)"
                    onAccepted: root.myAccount = text.trim() }
            Action { label: "Show mine"; onPressed: root.myAccount = mineField.text.trim() }
        }

        // Requests from other apps: in their own scroll area, so long ones can't push the
        // browser (and its buttons) off the screen.
        Flickable {
            id: reqFlick
            visible: root.requests.length > 0
            Layout.fillWidth: true
            Layout.preferredHeight: Math.min(reqColumn.implicitHeight, 280)
            clip: true
            contentWidth: width
            contentHeight: reqColumn.implicitHeight
            flickableDirection: Flickable.VerticalFlick
            boundsBehavior: Flickable.StopAtBounds
            ColumnLayout {
                id: reqColumn
                width: reqFlick.width
                spacing: 8
                Repeater {
                    model: root.requests
                    Rectangle {
                        required property var modelData
                        Layout.fillWidth: true
                        implicitHeight: reqCol.implicitHeight + 20
                        radius: 8; color: Qt.rgba(root.brass.r, root.brass.g, root.brass.b, 0.12); border.color: root.brass
                        ColumnLayout {
                            id: reqCol
                            anchors.fill: parent; anchors.margins: 10; spacing: 4
                            Text { textFormat: Text.PlainText;
                                Layout.fillWidth: true
                                text: Logic.requestTitle(modelData)
                                color: root.ink; wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(14); font.weight: Font.DemiBold
                            }
                            Repeater {
                                model: Logic.requestLines(modelData)
                                Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; text: modelData; color: root.dim; wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(13) }
                            }
                            Flow {
                                Layout.fillWidth: true
                                spacing: 8
                                Action { label: "Approve and sign"; enabledNow: root.armed; strong: true; grave: !!(modelData.change && modelData.change.summary && modelData.change.summary.irreversible); onPressed: root.answerRequest(modelData.request, true) }
                                Action { label: "Refuse"; onPressed: root.answerRequest(modelData.request, false) }
                            }
                        }
                    }
                }
            }
        }

        NoticeText { at: "top" }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: 16

            // The list. In one column it hides while an entry or + Add is open.
            Rectangle {
                visible: !root.narrow || !root.paneOpen
                Layout.preferredWidth: root.narrow ? -1 : root.listWidth
                Layout.fillWidth: root.narrow
                Layout.fillHeight: true
                radius: 8; color: root.card; border.color: root.line
                readonly property var st: ({ loading: root.loading, problem: root.problem, query: root.query, filter: root.filter, shown: root.shown.length,
                                             items: root.items.length, total: root.total, next: root.next, all: root.unifiedOk,
                                             lnsActive: root.lnsActive,
                                             checkingNames: root.lnsActive && !root.appCheckInFlight, checkedNames: root.lnsChecked, namesTotal: root.lnsTotal,
                                             checkingApps: root.appCheckInFlight || (!root.lnsActive && root.appCheckActive),
                                             checkedApps: Math.min(root.appCheckTotal, root.appCheckDone + (root.appCheckInFlight ? 1 : 0)),
                                             appsTotal: root.appCheckTotal })
                ColumnLayout {
                    anchors.fill: parent; anchors.margins: 10; spacing: 6
                    Text { textFormat: Text.PlainText;
                        text: Logic.listStatus(parent.parent.st)
                        color: root.problem !== "" ? root.alarm : root.dim
                        wrapMode: Text.Wrap; Layout.fillWidth: true
                        font.family: root.sans; font.pixelSize: root.px(13)
                    }
                    NoticeText { at: "list" }
                    Text { textFormat: Text.PlainText;
                        readonly property string line: Logic.emptyText(parent.parent.st)
                        visible: line !== ""
                        Layout.fillWidth: true; wrapMode: Text.Wrap
                        text: line
                        color: root.dim; font.family: root.sans; font.pixelSize: root.px(13)
                    }
                    ListView {
                        id: list
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                        clip: true
                        spacing: 4
                        model: root.shown
                        delegate: Rectangle {
                            required property var modelData
                            width: list.width
                            height: rowCol.implicitHeight + 16
                            radius: 6
                            color: root.selected && root.selected.address === modelData.address ? root.raised : rowArea.containsMouse ? Qt.rgba(root.raised.r, root.raised.g, root.raised.b, 0.6) : "transparent"
                            ColumnLayout {
                                id: rowCol
                                anchors.left: parent.left; anchors.right: parent.right; anchors.top: parent.top; anchors.margins: 8
                                spacing: 3
                                // Name and version on the first line (a long name elides, the version stays);
                                // pills stay grouped on their own line below so one pill never sits alone.
                                Row {
                                    id: rowHead
                                    Layout.fillWidth: true
                                    spacing: 8
                                    Text { textFormat: Text.PlainText;
                                        width: Math.min(implicitWidth, Math.max(0, rowHead.width - (rowVersion.visible ? rowVersion.implicitWidth + 8 : 0)))
                                        elide: Text.ElideRight
                                        text: Logic.clean(modelData.title)
                                        color: root.ink; font.family: root.sans; font.pixelSize: root.px(15); font.weight: Font.DemiBold
                                    }
                                    Text { textFormat: Text.PlainText;
                                        id: rowVersion
                                        visible: text !== ""
                                        text: Logic.versionText(modelData.version)
                                        color: root.ink; font.family: root.sans; font.pixelSize: root.px(15)
                                    }
                                }
                                Flow {
                                    id: rowPillsFlow
                                    visible: rowPillRepeater.count > 0
                                    Layout.fillWidth: true
                                    spacing: 6
                                    Repeater {
                                        id: rowPillRepeater
                                        model: Logic.rowPills(modelData, root.pendingState)
                                        Pill { required property var modelData; text: modelData.text; tone: modelData.tone; maxWidth: rowPillsFlow.width }
                                    }
                                }
                                Text { textFormat: Text.PlainText;
                                    text: Logic.rowSubtitle(modelData)
                                    // Narrow: wrapped whole (the kind and entry number came last and were cut).
                                    wrapMode: root.narrow ? Text.WrapAtWordBoundaryOrAnywhere : Text.NoWrap
                                    elide: root.narrow ? Text.ElideNone : Text.ElideRight; Layout.fillWidth: true
                                    color: root.dim; font.family: root.mono; font.pixelSize: root.px(12)
                                }
                            }
                            MouseArea { id: rowArea; anchors.fill: parent; hoverEnabled: true; cursorShape: Qt.PointingHandCursor; onClicked: root.open(modelData) }
                        }
                    }
                    Action { visible: root.next !== "" && !root.loading && (root.unifiedOk || root.query === ""); label: "More"; onPressed: root.loadList(true) }
                    Action { visible: !root.loading && root.problem !== ""; label: "Retry"; onPressed: root.config ? root.loadList(false) : root.loadConfig() }
                }
            }

            // The entry, or + Add. In one column it takes the whole width, with a pinned Back button.
            Rectangle {
                visible: !root.narrow || root.paneOpen
                Layout.fillWidth: true
                Layout.fillHeight: true
                radius: 8; color: root.card; border.color: root.line
                ColumnLayout {
                    anchors.fill: parent
                    anchors.margins: 14
                    spacing: 8
                    Action {
                        visible: root.narrow && root.paneOpen
                        label: "‹ Back to the list"
                        onPressed: root.back()
                    }
                    Item {
                        Layout.fillWidth: true
                        Layout.fillHeight: true
                Text { textFormat: Text.PlainText;
                    visible: !root.selected && !root.adding
                    anchors.centerIn: parent
                    width: parent.width - 40
                    horizontalAlignment: Text.AlignHCenter
                    wrapMode: Text.Wrap
                    text: "Pick an entry to see what the registry says about it, or + Add one."
                    color: root.dim; font.family: root.sans; font.pixelSize: root.px(14)
                }
                Flickable {
                    id: detailFlick
                    visible: !!root.selected && !root.adding
                    anchors.fill: parent
                    clip: true
                    contentWidth: width
                    contentHeight: detail.implicitHeight
                    flickableDirection: Flickable.VerticalFlick
                    ColumnLayout {
                        id: detail
                        width: parent.width
                        spacing: 8
                        readonly property var u: root.selected
                        readonly property var e: u ? u.entry : null
                        readonly property string kind: u ? u.kind : ""
                        readonly property bool isApp: Logic.isAppDetail(u)
                        readonly property bool hasProgram: !!(u && u.hasProgram)
                        readonly property bool isAuthor: Logic.isEntryAuthor(u, root.myAccount)
                        readonly property string descText: (e && e.description) ? e.description : (u && u.descriptor && u.descriptor.description) ? u.descriptor.description : ""
                        // The live check when it has run, else the list's verdict.
                        readonly property var verdict: root.claim ? root.claim : u ? u.verdict : null
                        readonly property var descStatus: ({
                            loading: root.loading,
                            lnsActive: root.lnsActive,
                            lnsFailed: root.lnsFailed,
                            fetchInFlight: root.claimBusy,
                            fetchFailed: root.claimFailed,
                            verdict: verdict,
                            unifiedOk: root.unifiedOk
                        })
                        readonly property string descState: Logic.descriptorState(u, descStatus)
                        readonly property var trust: Logic.trustListing(u, verdict)
                        readonly property var install: Logic.installTarget(u, verdict, root.hostPlatform)
                        readonly property var programApps: Logic.programAppListings(u, root.items)

                        Flow {
                            id: detailHead
                            Layout.fillWidth: true
                            spacing: 10
                            Text { textFormat: Text.PlainText
                                width: Math.min(implicitWidth, detailHead.width)
                                wrapMode: Text.WrapAnywhere
                                text: detail.u ? Logic.clean(detail.u.title) : ""
                                color: root.ink; font.family: root.sans; font.pixelSize: root.px(22); font.weight: Font.Bold }
                            Text { textFormat: Text.PlainText; visible: text !== ""; text: detail.u ? Logic.versionText(detail.u.version) : ""; color: root.dim; font.family: root.sans; font.pixelSize: root.px(18); height: 30; verticalAlignment: Text.AlignVCenter }
                            Repeater {
                                model: detail.u ? Logic.detailPills(detail.u, root.resolved, root.pendingState) : []
                                Pill { required property var modelData; text: modelData.text; tone: modelData.tone; maxWidth: detailHead.width }
                            }
                            Text { textFormat: Text.PlainText;
                                visible: !!(root.label && root.label.verified)
                                text: "✓ verified here"
                                color: root.good; font.family: root.sans; font.pixelSize: root.px(13); font.weight: Font.DemiBold
                            }
                        }
                        NoticeText { at: "detail" }
                        Text { textFormat: Text.PlainText;
                            Layout.fillWidth: true
                            visible: detail.hasProgram
                            text: Logic.detailKindNote(detail.u, detail.verdict)
                            color: root.dim; wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(12)
                        }
                        Text { textFormat: Text.PlainText;
                            Layout.fillWidth: true
                            visible: detail.descText !== ""
                            text: Logic.clean(detail.descText)
                            color: root.ink; wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(14)
                        }

                        // Install in Basecamp: opens the app in App Manager via intents_module,
                        // or shows the platform's .lgx files and Package Manager steps when no
                        // repository is listed. Placed before the trust box and Three checks so
                        // the primary action stays visible above the fold.
                        Rectangle {
                            id: installCard
                            objectName: "registry.installCard"
                            visible: !!detail.install
                            Layout.fillWidth: true
                            implicitHeight: installCol.implicitHeight + 16
                            radius: 6; color: root.slate
                            border.color: detail.install && detail.install.mismatch ? root.alarm : root.line
                            readonly property bool installOpened: !!(root.installResult && root.installResult.tone === "good")
                            Component {
                                id: installExpectComponent
                                InstallExpect { target: detail.install }
                            }
                            ColumnLayout {
                                id: installCol
                                anchors.fill: parent; anchors.margins: 8; spacing: 6
                                Text { textFormat: Text.PlainText
                                    Layout.fillWidth: true; wrapMode: Text.Wrap
                                    text: "Install in Basecamp"
                                    color: root.ink; font.family: root.sans; font.pixelSize: root.px(15); font.weight: Font.DemiBold
                                }
                                Text { textFormat: Text.PlainText
                                    readonly property string selfNote: Logic.selfAppNote(detail.install)
                                    visible: selfNote !== ""
                                    Layout.fillWidth: true; wrapMode: Text.Wrap
                                    text: selfNote
                                    color: root.good
                                    font.family: root.sans; font.pixelSize: root.px(13); font.weight: Font.DemiBold
                                }
                                Text { textFormat: Text.PlainText
                                    readonly property var vnote: Logic.installVerifyNote(detail.install, detail.u, root.claimState, root.claimError, root.pendingState)
                                    visible: vnote.text !== ""
                                    Layout.fillWidth: true; wrapMode: Text.Wrap
                                    text: vnote.text
                                    color: root.toneColor(vnote.tone)
                                    font.family: root.sans; font.pixelSize: root.px(13)
                                    font.weight: vnote.bold ? Font.DemiBold : Font.Normal
                                }
                                Text { textFormat: Text.PlainText
                                    visible: !!(detail.install && detail.install.repositoryRejected)
                                    Layout.fillWidth: true; wrapMode: Text.Wrap
                                    text: "The listing's repository address is not a public https:// URL and was ignored."
                                    color: root.brass; font.family: root.sans; font.pixelSize: root.px(12)
                                }
                                Loader {
                                    readonly property bool activeHere: !!(detail.install && detail.install.canOneClick && !installCard.installOpened)
                                    active: activeHere
                                    visible: activeHere
                                    Layout.fillWidth: true
                                    Layout.preferredHeight: item ? item.implicitHeight : 0
                                    sourceComponent: installExpectComponent
                                }
                                Flow {
                                    visible: !!(detail.install && detail.install.canOneClick)
                                    Layout.fillWidth: true
                                    spacing: 8
                                    Action {
                                        objectName: "registry.install"
                                        label: Logic.installButtonLabel(detail.install, root.installBusy)
                                        strong: !!(detail.install && detail.install.canOneClick && !detail.install.mismatch)
                                        enabledNow: !!(detail.install && detail.install.canOneClick && !detail.install.mismatch) && !root.installBusy
                                        onPressed: root.requestInstall(detail.install)
                                    }
                                }
                                Text { textFormat: Text.PlainText
                                    visible: !!(detail.install && detail.install.canOneClick && root.installResult && root.installResult.state === "opening")
                                    Layout.fillWidth: true; wrapMode: Text.Wrap
                                    text: "Opening App Manager…"
                                    color: root.dim; font.family: root.sans; font.pixelSize: root.px(13)
                                }
                                ColumnLayout {
                                    visible: !!(detail.install && detail.install.canOneClick && root.installResult && root.installResult.state !== "opening")
                                    Layout.fillWidth: true
                                    spacing: 5
                                    Text { textFormat: Text.PlainText
                                        Layout.fillWidth: true; wrapMode: Text.Wrap
                                        objectName: "registry.installResult"
                                        text: root.installResult && root.installResult.text ? root.installResult.text : ""
                                        color: root.installResult && root.installResult.tone ? root.toneColor(root.installResult.tone) : root.dim
                                        font.family: root.sans; font.pixelSize: root.px(13)
                                        font.weight: root.installResult && (root.installResult.tone === "good" || root.installResult.tone === "bad") ? Font.DemiBold : Font.Normal
                                    }
                                    Loader {
                                        readonly property bool activeHere: !!(detail.install && detail.install.canOneClick && installCard.installOpened)
                                        active: activeHere
                                        visible: activeHere
                                        Layout.fillWidth: true
                                        Layout.preferredHeight: item ? item.implicitHeight : 0
                                        sourceComponent: installExpectComponent
                                    }
                                    Text { textFormat: Text.PlainText
                                        visible: !!(root.installResult && root.installResult.showRepoUrl && detail.install && detail.install.repositoryUrl)
                                        Layout.fillWidth: true; wrapMode: Text.WrapAnywhere
                                        text: detail.install && detail.install.repositoryUrl ? Logic.clean(detail.install.repositoryUrl) : ""
                                        color: root.ink; font.family: root.mono; font.pixelSize: root.px(12)
                                    }
                                    Flow {
                                        Layout.fillWidth: true
                                        spacing: 8
                                        Action {
                                            visible: !!(root.installResult && root.installResult.showRepoUrl && detail.install && detail.install.repositoryUrl)
                                            label: "Copy repository URL"
                                            onPressed: root.copyText(detail.install.repositoryUrl, "detail-install")
                                        }
                                        Action {
                                            visible: !!(root.installResult && root.installResult.showManageRepos)
                                            label: root.navBusy === "repos" ? "Opening repository settings…" : "Open repository settings"
                                            enabledNow: root.navBusy === ""
                                            onPressed: root.openRepoSettings()
                                        }
                                        Action {
                                            visible: !!(root.installResult && root.installResult.showPackageManager)
                                            label: root.navBusy === "packages" ? "Opening Package Manager…" : "Open Package Manager"
                                            enabledNow: root.navBusy === ""
                                            onPressed: root.openPackageManager()
                                        }
                                        Action {
                                            visible: !!(root.installResult && root.installResult.showReleasePage && detail.install && detail.install.releasePage)
                                            label: "Open release page"
                                            onPressed: root.openLink(detail.install.releasePage, "detail-install")
                                        }
                                        Action {
                                            visible: !!(root.installResult && root.installResult.showReleasePage && detail.install && detail.install.releasePage)
                                            label: "Copy link"
                                            onPressed: root.copyText(detail.install.releasePage, "detail-install")
                                        }
                                        Action {
                                            visible: !!(root.installResult && root.installResult.canRetry)
                                            label: "Try again"
                                            enabledNow: !root.installBusy && !!(detail.install && detail.install.canOneClick && !detail.install.mismatch)
                                            onPressed: root.requestInstall(detail.install)
                                        }
                                    }
                                }
                                Text { textFormat: Text.PlainText
                                    visible: !!root.navNotice
                                    Layout.fillWidth: true; wrapMode: Text.Wrap
                                    text: root.navNotice ? root.navNotice.text : ""
                                    color: root.navNotice ? root.toneColor(root.navNotice.tone) : root.dim
                                    font.family: root.sans; font.pixelSize: root.px(12)
                                }
                                ColumnLayout {
                                    visible: !!(detail.install && !detail.install.canOneClick && detail.install.platformFiles.length > 0)
                                    Layout.fillWidth: true
                                    Layout.topMargin: 4
                                    spacing: 4
                                    Text { textFormat: Text.PlainText
                                        Layout.fillWidth: true; wrapMode: Text.Wrap
                                        text: "Manual install (no repository listed)"
                                        color: root.ink; font.family: root.sans; font.pixelSize: root.px(13); font.weight: Font.DemiBold
                                    }
                                    Text { textFormat: Text.PlainText
                                        Layout.fillWidth: true; wrapMode: Text.Wrap
                                        text: root.hostPlatform !== "" ? "Package files for " + Logic.platformLabel(root.hostPlatform) + ":" : "Release package files:"
                                        color: root.dim; font.family: root.sans; font.pixelSize: root.px(12)
                                    }
                                    Repeater {
                                        model: detail.install && !detail.install.canOneClick ? detail.install.platformFiles : []
                                        ColumnLayout {
                                            required property var modelData
                                            Layout.fillWidth: true
                                            spacing: 2
                                            Text { textFormat: Text.PlainText
                                                Layout.fillWidth: true; wrapMode: Text.WrapAnywhere
                                                text: modelData.file
                                                color: root.ink; font.family: root.mono; font.pixelSize: root.px(12)
                                            }
                                            Text { textFormat: Text.PlainText
                                                visible: modelData.sha256 !== ""
                                                Layout.fillWidth: true; wrapMode: Text.WrapAnywhere
                                                text: "sha256: " + modelData.sha256
                                                color: root.dim; font.family: root.mono; font.pixelSize: root.px(11)
                                            }
                                            Flow {
                                                visible: modelData.sha256 !== ""
                                                Layout.fillWidth: true
                                                spacing: 8
                                                Action { label: "Copy sha256"; onPressed: root.copyText(modelData.sha256, "detail-install") }
                                            }
                                        }
                                    }
                                    Text { textFormat: Text.PlainText
                                        Layout.fillWidth: true; wrapMode: Text.Wrap
                                        text: "1. Download the .lgx file(s) from the release page and check sha256.\n2. Open Package Manager → Install Local Package, core module first."
                                        color: root.dim; font.family: root.sans; font.pixelSize: root.px(12)
                                    }
                                    Flow {
                                        Layout.fillWidth: true
                                        spacing: 8
                                        Action {
                                            visible: !!(detail.install && detail.install.releasePage)
                                            label: "Open release page"
                                            onPressed: root.openLink(detail.install.releasePage, "detail-install")
                                        }
                                        Action {
                                            visible: !!(detail.install && detail.install.releasePage)
                                            label: "Copy link"
                                            onPressed: root.copyText(detail.install.releasePage, "detail-install")
                                        }
                                        Action {
                                            label: root.navBusy === "packages" ? "Opening Package Manager…" : "Open Package Manager"
                                            enabledNow: root.navBusy === ""
                                            onPressed: root.openPackageManager()
                                        }
                                    }
                                }
                                ColumnLayout {
                                    id: missingRepoCol
                                    readonly property string missingRepoText: Logic.installMissingRepoNote(detail.install, detail.descState, root.hostPlatform)
                                    visible: missingRepoText !== ""
                                    Layout.fillWidth: true
                                    spacing: 6
                                    Text { textFormat: Text.PlainText
                                        Layout.fillWidth: true; wrapMode: Text.Wrap
                                        text: missingRepoCol.missingRepoText
                                        color: root.dim; font.family: root.sans; font.pixelSize: root.px(13)
                                    }
                                    Flow {
                                        visible: !!(detail.install && detail.install.releasePage)
                                        Layout.fillWidth: true
                                        spacing: 8
                                        Action {
                                            label: "Open release page"
                                            onPressed: root.openLink(detail.install.releasePage, "detail-install")
                                        }
                                        Action {
                                            label: "Copy link"
                                            onPressed: root.copyText(detail.install.releasePage, "detail-install")
                                        }
                                    }
                                }
                                NoticeText { at: "detail-install" }
                            }
                        }

                        // Listed by the apps directory for its developer: what that means, and
                        // how the developer claims it.
                        Rectangle {
                            visible: !!detail.trust
                            Layout.fillWidth: true
                            implicitHeight: trustCol.implicitHeight + 16
                            radius: 6; color: Qt.rgba(root.brass.r, root.brass.g, root.brass.b, 0.10); border.color: root.brass
                            ColumnLayout {
                                id: trustCol
                                anchors.fill: parent; anchors.margins: 8; spacing: 5
                                Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: detail.trust ? detail.trust.title : ""
                                       color: root.ink; font.family: root.sans; font.pixelSize: root.px(15); font.weight: Font.DemiBold }
                                Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: detail.trust ? detail.trust.text : ""
                                       color: root.ink; font.family: root.sans; font.pixelSize: root.px(13) }
                                Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: "Are you its developer? Claim it:"
                                       color: root.ink; font.family: root.sans; font.pixelSize: root.px(13); font.weight: Font.DemiBold; Layout.topMargin: 4 }
                                Repeater {
                                    model: detail.trust ? detail.trust.steps : []
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; wrapMode: Text.Wrap; text: modelData
                                           color: root.ink; font.family: root.sans; font.pixelSize: root.px(13) }
                                }
                                Flow {
                                    Layout.fillWidth: true
                                    spacing: 8
                                    Action { label: "Open the claim form"; strong: true; onPressed: root.openLink(Logic.CLAIM_ISSUE_URL, "detail-trust") }
                                    Action { label: "Copy link"; onPressed: root.copyText(Logic.CLAIM_ISSUE_URL, "detail-trust") }
                                }
                                NoticeText { at: "detail-trust" }
                            }
                        }

                        // An app: the three checks, and which one decided.
                        Rectangle {
                            id: checkCard
                            visible: detail.isApp
                            Layout.fillWidth: true
                            implicitHeight: checkCol.implicitHeight + 16
                            radius: 6; color: root.slate; border.color: root.line
                            readonly property var head: Logic.checkCardHeader(detail.u, detail.verdict, root.claim, root.claimState, root.claimError, root.pendingState)
                            ColumnLayout {
                                id: checkCol
                                anchors.fill: parent; anchors.margins: 8; spacing: 5
                                Flow {
                                    id: checkHead
                                    Layout.fillWidth: true
                                    spacing: 8
                                    Text { textFormat: Text.PlainText; text: "Three checks"; color: root.ink; font.family: root.sans; font.pixelSize: root.px(15); font.weight: Font.DemiBold }
                                    Pill { text: checkCard.head.text; tone: checkCard.head.tone; maxWidth: checkHead.width }
                                    Text { textFormat: Text.PlainText; visible: text !== ""; text: checkCard.head.source; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12); height: 22; verticalAlignment: Text.AlignVCenter }
                                }
                                Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: checkCard.head.note; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12) }
                                Text { textFormat: Text.PlainText;
                                    readonly property string line: Logic.failedLine(detail.verdict, detail.u)
                                    visible: line !== ""
                                    Layout.fillWidth: true; wrapMode: Text.Wrap
                                    text: line
                                    color: detail.verdict && detail.verdict.status === "mismatch" ? root.alarm : root.ink
                                    font.family: root.sans; font.pixelSize: root.px(13); font.weight: Font.DemiBold
                                }
                                Text { textFormat: Text.PlainText;
                                       readonly property string noNameText: Logic.noLnsNameNote(detail.u, detail.verdict, detail.descState, root.claimBusy)
                                       visible: noNameText !== ""
                                       Layout.fillWidth: true; wrapMode: Text.Wrap
                                       text: noNameText; color: root.dim; font.family: root.sans; font.pixelSize: root.px(13) }
                                Repeater {
                                    model: Logic.legRows(detail.verdict, detail.u)
                                    GridLayout {
                                        required property var modelData
                                        Layout.fillWidth: true
                                        columns: root.narrow ? 2 : 3
                                        columnSpacing: 8
                                        rowSpacing: 1
                                        Text { textFormat: Text.PlainText; text: modelData.state === "passed" ? "✓" : modelData.state === "failed" ? (modelData.failed ? "✗" : "!") : modelData.state === "unchecked" ? "!" : "·"
                                               color: modelData.state === "passed" ? root.good : modelData.state === "failed" ? root.alarm : modelData.state === "unchecked" ? root.brass : root.dim
                                               font.family: root.sans; font.pixelSize: root.px(14); font.weight: Font.Bold; Layout.alignment: Qt.AlignTop }
                                        Text { textFormat: Text.PlainText; text: modelData.label; color: root.ink; font.family: root.sans; font.pixelSize: root.px(13); Layout.alignment: Qt.AlignTop
                                               Layout.preferredWidth: root.narrow ? -1 : 190; Layout.fillWidth: root.narrow; wrapMode: Text.Wrap
                                               font.weight: modelData.failed ? Font.Bold : Font.Normal }
                                        Item { visible: root.narrow; implicitWidth: 1 }
                                        Text { textFormat: Text.PlainText; text: modelData.text + (modelData.failed ? "  ← this check decided" : ""); color: modelData.failed ? root.ink : root.dim
                                               wrapMode: Text.Wrap; Layout.fillWidth: true; font.family: root.sans; font.pixelSize: root.px(13) }
                                    }
                                }
                                Text { textFormat: Text.PlainText;
                                    readonly property string line: Logic.fetchedLine(root.claim)
                                    visible: line !== ""; Layout.fillWidth: true; wrapMode: Text.Wrap
                                    text: line; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12) }
                                Repeater {
                                    model: Logic.claimLines(root.claim)
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; wrapMode: Text.Wrap; text: modelData; color: root.ink
                                           font.family: modelData.indexOf("  ") === 0 ? root.mono : root.sans; font.pixelSize: root.px(13) }
                                }
                                Field { id: claimLgxField; Layout.fillWidth: true; monospace: true; text: root.claimLgx; placeholder: "downloaded .lgx on this machine (optional: checks the release files)"
                                        onAccepted: { root.claimLgx = text; root.checkNow() } }
                                Flow {
                                    Layout.fillWidth: true
                                    spacing: 8
                                    Action { label: root.claimBusy ? "Checking…" : "Check now"; enabledNow: !root.claimBusy && !!(detail.u && detail.u.lnsName)
                                             onPressed: { root.unsay("detail-check"); root.claimLgx = claimLgxField.text; root.checkNow(true) } }
                                    Action { label: "Copy lns://"; visible: !!(detail.u && detail.u.lnsName); onPressed: root.copyText("lns://" + detail.u.lnsName, "detail-check") }
                                }
                                NoticeText { at: "detail-check" }
                            }
                        }

                        // Community app listings for this program (each is also its own card in the
                        // list; opening one runs its three checks and shows its Install card).
                        Rectangle {
                            visible: detail.programApps.length > 0
                            Layout.fillWidth: true
                            implicitHeight: progAppsCol.implicitHeight + 16
                            radius: 6; color: root.slate; border.color: root.line
                            ColumnLayout {
                                id: progAppsCol
                                anchors.fill: parent; anchors.margins: 8; spacing: 8
                                Text { textFormat: Text.PlainText
                                    Layout.fillWidth: true; wrapMode: Text.Wrap
                                    text: "App listings for this program"
                                    color: root.ink; font.family: root.sans; font.pixelSize: root.px(15); font.weight: Font.DemiBold
                                }
                                Repeater {
                                    model: detail.programApps
                                    ColumnLayout {
                                        id: progAppItem
                                        required property var modelData
                                        readonly property var badge: Logic.appListingBadge(modelData, root.pendingState)
                                        Layout.fillWidth: true
                                        spacing: 4
                                        Flow {
                                            id: progAppHead
                                            Layout.fillWidth: true
                                            spacing: 8
                                            Text { textFormat: Text.PlainText
                                                text: Logic.clean(progAppItem.modelData.title)
                                                color: root.ink; font.family: root.sans; font.pixelSize: root.px(14); font.weight: Font.DemiBold
                                            }
                                            Text { textFormat: Text.PlainText
                                                visible: text !== ""
                                                text: Logic.versionText(progAppItem.modelData.version)
                                                color: root.dim; font.family: root.sans; font.pixelSize: root.px(14)
                                            }
                                            Pill { text: progAppItem.badge.text; tone: progAppItem.badge.tone; maxWidth: progAppHead.width }
                                        }
                                        Text { textFormat: Text.PlainText
                                            Layout.fillWidth: true; wrapMode: Text.Wrap
                                            text: "Community"
                                                + (progAppItem.modelData.lnsName ? "  ·  lns://" + Logic.clean(progAppItem.modelData.lnsName) : "")
                                                + (progAppItem.modelData.author ? "  ·  author " + Logic.shortId(progAppItem.modelData.author) : "")
                                            color: root.dim; font.family: root.mono; font.pixelSize: root.px(12)
                                        }
                                        Flow {
                                            Layout.fillWidth: true
                                            spacing: 8
                                            Action {
                                                label: "Open app listing"
                                                strong: true
                                                onPressed: root.open(progAppItem.modelData)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        // What the app's descriptor (lezreg-app/1 on Logos Storage) says.
                        Repeater {
                            model: detail.u ? Logic.descriptorRows(detail.u.descriptor) : []
                            Row2 { required property var modelData; key: modelData.key; value: modelData.value }
                        }
                        Text { textFormat: Text.PlainText;
                            readonly property string note: Logic.descriptorNote(detail.u, detail.isApp, detail.descStatus)
                            visible: note !== ""
                            Layout.fillWidth: true; wrapMode: Text.Wrap
                            text: note
                            color: root.dim; font.family: root.sans; font.pixelSize: root.px(12)
                        }

                        // A community entry's page: what follows is the deployer entry's.
                        Text { textFormat: Text.PlainText;
                            readonly property string note: Logic.programSectionNote(detail.kind)
                            visible: detail.hasProgram && note !== ""
                            Layout.fillWidth: true; wrapMode: Text.Wrap
                            text: note
                            color: root.brass
                        }

                        // Is the entry still about the code that runs?
                        Text { textFormat: Text.PlainText;
                            readonly property var f: Logic.freshnessText(root.resolved ? root.resolved.freshness : null, detail.kind)
                            visible: detail.hasProgram && f.text !== ""
                            Layout.fillWidth: true; wrapMode: Text.Wrap
                            text: f.text
                            color: f.tone === "good" ? root.good : f.tone === "warn" ? root.brass : root.dim
                            font.family: root.sans; font.pixelSize: root.px(13); font.weight: Font.DemiBold
                        }
                        // The source repository, as a link.
                        LinkRow {
                            readonly property var src: detail.e && detail.e.source ? detail.e.source : null
                            visible: !!src && Logic.linkUrl(src.repo) !== ""
                            key: "Source"
                            url: src ? Logic.linkUrl(src.repo) : ""
                            after: !src ? "" : Logic.isZeroHex(src.commit) ? "No git commit recorded" : src.commit ? "at commit " + Logic.clean(src.commit) : ""
                        }
                        Row2 { key: "Source"; visible: !!(detail.e && detail.e.source) && Logic.linkUrl(detail.e.source.repo) === ""
                               value: detail.e && detail.e.source ? (detail.e.source.repo || "archive on Storage") + (detail.e.source.commit && !Logic.isZeroHex(detail.e.source.commit) ? " @ " + detail.e.source.commit.slice(0, 12) : "") : ""; monospace: true }
                        Row2 { key: detail.u && detail.u.isPureApp ? "Derived app ID" : "Program"; value: detail.e ? detail.e.program : detail.u ? detail.u.program : ""; monospace: true }
                        Row2 { key: "Entry"; value: root.selected ? root.selected.address : ""; monospace: true }
                        Row2 { key: "Author (proven)"; value: detail.e ? detail.e.author : ""; monospace: true }
                        Row2 { key: "Author label"; visible: !!(detail.e && detail.e.author_label); value: detail.e ? detail.e.author_label + "  (unproven text)" : ""; tone: root.dim }
                        Row2 { key: "Tags"; visible: !!(detail.e && detail.e.tags && detail.e.tags.length); value: detail.e && detail.e.tags ? detail.e.tags.join(", ") : "" }
                        Row2 { key: "Revision"; value: detail.e ? detail.e.revision + (detail.e.frozen ? "  (frozen)" : "") + (detail.e.born_with_deploy ? "  · born with its deploy" : "") : "" }
                        Row2 { key: "Registered"; value: detail.e ? Logic.when(detail.e.registered_at) : "" }
                        Row2 { key: "Updated"; value: detail.e ? Logic.when(detail.e.updated_at) : "" }
                        Row2 {
                            visible: detail.hasProgram
                            key: "Code"
                            value: Logic.codeRowText(root.resolved, root.resolvedState, root.resolvedError)
                            tone: root.resolvedState === "ready" ? root.ink : root.dim
                            monospace: false
                        }
                        Row2 {
                            visible: detail.hasProgram
                            key: "Verified here"
                            value: Logic.verifiedHereText(root.label, root.labelState, root.labelError, detail.e ? detail.e.program : detail.u ? detail.u.program : "")
                            tone: root.labelState === "ready" && root.label && root.label.verified ? root.good : root.dim
                        }
                        Row2 {
                            key: "Community"
                            visible: detail.hasProgram && detail.kind === "deployer"
                            value: Logic.communityRowText(root.community, root.communityState, root.communityError)
                            tone: root.dim
                        }

                        // The IDL, or why it can't be shown.
                        Rectangle {
                            visible: detail.hasProgram && s.text !== ""
                            Layout.fillWidth: true
                            implicitHeight: idlCol.implicitHeight + 16
                            radius: 6; color: root.slate; border.color: root.line
                            readonly property var s: Logic.idlBoxSummary(root.idl, root.idlState, root.idlError)
                            ColumnLayout {
                                id: idlCol
                                anchors.fill: parent; anchors.margins: 8; spacing: 4
                                Text { textFormat: Text.PlainText;
                                    Layout.fillWidth: true
                                    text: parent.parent.s.text
                                    color: parent.parent.s.ok ? root.ink : root.dim
                                    wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(13)
                                }
                                Text { textFormat: Text.PlainText;
                                    Layout.fillWidth: true
                                    visible: parent.parent.s.instructions.length > 0
                                    text: parent.parent.s.instructions.join("  ·  ")
                                    color: root.dim; wrapMode: Text.Wrap; font.family: root.mono; font.pixelSize: root.px(12)
                                }
                            }
                        }

                        // Author tools: shown only when your account is this entry's proven author.
                        ColumnLayout {
                            visible: detail.isAuthor
                            Layout.fillWidth: true
                            spacing: 8
                            // Spending on a sequencer that is not on this machine needs an explicit yes.
                            Tick { visible: root.remote; Layout.fillWidth: true; alarming: true; checked: root.remoteOk; onToggled: root.remoteOk = !root.remoteOk
                                   label: "Changes here spend real funds on " + Logic.clean(root.config ? root.config.sequencer : "") }

                            // Author tools: prepared by the module, signed by your lezreg wallet.
                            Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: "Author tools (signed by your lezreg wallet)"; color: root.ink; font.family: root.sans; font.pixelSize: root.px(15); font.weight: Font.DemiBold; Layout.topMargin: 8 }
                            RowLayout {
                                Layout.fillWidth: true
                                spacing: 8
                                Field { id: versionField; Layout.preferredWidth: root.narrow ? 90 : 120; text: root.editVersion; placeholder: "version" }
                                Field { id: descField; Layout.fillWidth: true; text: root.editDescription; placeholder: "description" }
                            }
                            Flow {
                                Layout.fillWidth: true
                                spacing: 8
                                Action {
                                    label: "Update…"
                                    enabledNow: !!detail.e && !detail.e.frozen
                                    onPressed: root.prepare("prepare_update", { version: versionField.text.trim(), description: descField.text })
                                }
                                Action { label: "Freeze…"; grave: true; enabledNow: !!detail.e && !detail.e.frozen; onPressed: root.prepare("prepare_freeze", {}) }
                            }
                            NoticeText { at: "detail-author" }
                        }

                        // The confirm sheet.
                        Rectangle {
                            visible: !!root.change && !root.addSheet
                            Layout.fillWidth: true
                            implicitHeight: sheet.implicitHeight + 20
                            radius: 8; color: Qt.rgba(root.brass.r, root.brass.g, root.brass.b, 0.12); border.color: root.brass
                            readonly property var g: Logic.changeGroups(root.change)
                            ColumnLayout {
                                id: sheet
                                anchors.fill: parent; anchors.margins: 10; spacing: 4
                                Repeater {
                                    model: parent.parent.g.main
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; text: modelData; color: root.ink; wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(13) }
                                }
                                Text { textFormat: Text.PlainText; visible: parent.parent.g.details.length > 0; Layout.fillWidth: true; Layout.topMargin: 4; text: "Technical details (also signed)"; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12); font.weight: Font.DemiBold }
                                Repeater {
                                    model: parent.parent.g.details
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; text: modelData; color: root.dim; wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(12) }
                                }
                                Flow {
                                    Layout.fillWidth: true
                                    spacing: 8
                                    Action { label: "Sign and send"; enabledNow: root.armed; strong: true; grave: !!(root.change && root.change.summary && root.change.summary.irreversible); onPressed: root.submitChange() }
                                    Action { label: "Cancel"; onPressed: root.change = null }
                                }
                            }
                        }
                        Text { textFormat: Text.PlainText;
                            visible: !!root.job
                            Layout.fillWidth: true
                            text: Logic.jobText(root.job)
                            color: root.job && root.job.state === "failed" ? root.alarm : root.job && root.job.state === "applied" ? root.good : root.dim
                            wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(13)
                        }
                        // The reusable label, as another module would show this program.
                        GridLayout {
                            visible: detail.hasProgram
                            columns: root.narrow ? 1 : 2
                            columnSpacing: 8
                            rowSpacing: 2
                            Layout.topMargin: 8
                            Text { textFormat: Text.PlainText; text: "As other apps show it:"; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12) }
                            RegistryLabel {
                                bridge: null
                                preset: root.label
                                presetPending: root.labelBusy
                                programId: detail.e ? detail.e.program : ""
                                pixelSize: root.px(13)
                                fontFamily: root.sans
                                textColor: root.ink
                                quietColor: root.dim
                                verifiedColor: root.good
                                warnColor: root.brass
                            }
                        }
                    }
                }

                // + Add: one screen, one approval. Everything shown comes from the module's plan.
                Flickable {
                    id: addFlick
                    visible: root.adding
                    onContentHeightChanged: if (root.addFollow) contentY = Math.max(0, contentHeight - height)
                    onMovementStarted: root.addFollow = false
                    anchors.fill: parent
                    clip: true
                    contentWidth: width
                    contentHeight: addCol.implicitHeight
                    flickableDirection: Flickable.VerticalFlick
                    ColumnLayout {
                        id: addCol
                        width: parent.width
                        spacing: 10

                        RowLayout {
                            Layout.fillWidth: true
                            Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: "Add an app or a program"; color: root.ink; font.family: root.sans; font.pixelSize: root.px(22); font.weight: Font.Bold }
                            Action { visible: !root.narrow; label: "Close"; onPressed: root.back() }
                        }
                        Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; color: root.dim; font.family: root.sans; font.pixelSize: root.px(13)
                               text: "One list: an entry is an app, a program, or both. Fill this in, preview what would be written, then approve once. Your lezreg wallet signs; nothing is sent before you approve." }

                        Labelled {
                            label: "Repository"
                            help: "Its public https:// address. The entry links it; the checks compare its metadata.json and release files with the LNS name."
                            Field { id: repoField; onEdited: root.formEdited(); Layout.fillWidth: true; monospace: true; text: root.addRepo; placeholder: "https://github.com/owner/repo"
                                    onAccepted: { root.addRepo = text.trim(); if (root.addModule === "") root.guessModule() } }
                        }
                        Labelled {
                            label: "Module name"
                            help: "The \"name\" in the app's metadata.json (for example bosphorus_ui)."
                            Field { id: moduleField; onEdited: { root.formEdited(); if (text.trim() !== root.guessedModule) { root.guessHint = ""; root.guessFromMetadata = false } } Layout.fillWidth: true; monospace: true; text: root.addModule; placeholder: "module_name"; onAccepted: root.addModule = text.trim() }
                            Action { label: root.guessBusy ? "Reading metadata.json…" : "Guess from repository"; enabledNow: !root.guessBusy; onPressed: root.guessModule() }
                            Text { textFormat: Text.PlainText; visible: root.guessHint !== ""; Layout.fillWidth: true; wrapMode: Text.Wrap; text: root.guessHint
                                   color: root.guessFromMetadata ? root.good : root.brass; font.family: root.sans; font.pixelSize: root.px(12) }
                        }
                        Labelled {
                            label: "Your account"
                            help: "The account your lezreg wallet signs with: it publishes the entry and pays its fee."
                            Field { id: accountField; onEdited: root.formEdited(); Layout.fillWidth: true; monospace: true; text: root.myAccount; placeholder: "your account id (Public/…)"; onAccepted: root.myAccount = text.trim() }
                            Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: Logic.ACCOUNT_HELP; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12) }
                            Flow {
                                Layout.fillWidth: true
                                spacing: 8
                                Action { label: "How to install lezreg"; onPressed: root.openLink(Logic.INSTALL_URL, "add-account") }
                                Action { label: "Copy install link"; onPressed: root.copyText(Logic.INSTALL_URL, "add-account") }
                                Action { label: "Wallet commands"; onPressed: root.openLink(Logic.WALLET_URL, "add-account") }
                                Action { label: "Copy commands link"; onPressed: root.copyText(Logic.WALLET_URL, "add-account") }
                            }
                            NoticeText { at: "add-account" }
                        }
                        Labelled {
                            label: "LEZ program id (optional)"
                            help: "Leave it empty for an app with no LEZ program of its own."
                            Field { id: programField; onEdited: root.formEdited(); Layout.fillWidth: true; monospace: true; text: root.addProgram; placeholder: "program id, or empty"; onAccepted: root.addProgram = text.trim() }
                            Tick { visible: programField.text.trim() !== ""; Layout.fillWidth: true; checked: root.addDeployer; onToggled: root.addDeployer = !root.addDeployer
                                   label: "My wallet holds this program's header key (a deployer entry). Otherwise it is a community entry, written by you about the program." }
                        }
                        Labelled {
                            label: "Release package (optional)"
                            help: "A downloaded .lgx (or unpacked package folder) on this machine: its version, files, hashes and platforms go into the entry."
                            Field { id: lgxField; onEdited: root.formEdited(); Layout.fillWidth: true; monospace: true; text: root.addLgx; placeholder: "/path/to/module-1.0.0.lgx"; onAccepted: root.addLgx = text.trim() }
                        }

                        // The project's LNS name, checked inline. Names are registered in the Names Wallet.
                        Rectangle {
                            Layout.fillWidth: true
                            implicitHeight: nameCol.implicitHeight + 16
                            radius: 6; color: root.slate; border.color: root.line
                            ColumnLayout {
                                id: nameCol
                                anchors.fill: parent; anchors.margins: 8; spacing: 6
                                Tick { Layout.fillWidth: true; checked: root.addUseName; onToggled: root.addUseName = !root.addUseName
                                       label: "Name it: the project's LNS name (lns://<name>) is its publisher, and the entry's author label says so. Unticked, the entry names no publisher." }
                                // Narrow: Check name under the field, so the name is readable (0.3.3: ~100 px at 390).
                                GridLayout {
                                    visible: root.addUseName
                                    Layout.fillWidth: true
                                    columns: root.narrow ? 1 : 2
                                    columnSpacing: 8
                                    rowSpacing: 6
                                    Field { id: nameField; onEdited: { root.formEdited(); root.nameCheck = null; root.unsay("add-name") } Layout.fillWidth: true; monospace: true; text: root.addName; placeholder: "alice"; onAccepted: { root.addName = text.trim(); root.checkName() } }
                                    Action { label: root.nameBusy ? "Checking…" : "Check name"; enabledNow: !root.nameBusy
                                             onPressed: { root.addName = nameField.text.trim(); root.addModule = moduleField.text.trim(); root.addRepo = repoField.text.trim(); root.checkName() } }
                                }
                                Text { textFormat: Text.PlainText; visible: root.addUseName && !!root.nameState; Layout.fillWidth: true; wrapMode: Text.Wrap
                                       text: root.nameState ? root.nameState.text : ""
                                       color: root.nameState && root.nameState.usable ? root.ink : root.brass; font.family: root.sans; font.pixelSize: root.px(13) }
                                // Not registered: hand the exact name to the Names Wallet.
                                Flow {
                                    visible: root.addUseName && !!root.nameState && root.nameState.state === "available"
                                    Layout.fillWidth: true
                                    spacing: 8
                                    Action { label: "Copy “" + Logic.lnsNameText(root.addName) + "”"; onPressed: root.copyText(Logic.lnsNameText(root.addName), "add-name") }
                                    Action { label: "Open the Names Wallet"; strong: true; onPressed: root.openNamesWallet() }
                                }
                                Text { textFormat: Text.PlainText; visible: root.addUseName && !!root.nameState && root.nameState.state === "available"; Layout.fillWidth: true; wrapMode: Text.Wrap
                                       text: "Register it there (it takes about 15 minutes and a refundable deposit), then press Check name again. This app can't register names: only the Names Wallet signs for them."
                                       color: root.dim; font.family: root.sans; font.pixelSize: root.px(12) }
                                // Held in trust for this repository: the developer claims it.
                                Repeater {
                                    model: root.addUseName && root.nameState && root.nameState.state === "held" ? Logic.claimLines(root.nameCheck.value) : []
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; wrapMode: Text.Wrap; text: modelData; color: root.ink
                                           font.family: modelData.indexOf("  ") === 0 ? root.mono : root.sans; font.pixelSize: root.px(13) }
                                }
                                NoticeText { at: "add-name" }
                            }
                        }

                        // Spending on a sequencer that is not on this machine needs an explicit yes.
                        Tick { visible: root.remote; Layout.fillWidth: true; alarming: true; checked: root.remoteOk; onToggled: root.remoteOk = !root.remoteOk
                               label: "This entry spends real funds on " + Logic.clean(root.config ? root.config.sequencer : "") }

                        NoticeText { at: "add-preview" }
                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 8
                            Action {
                                label: root.planBusy ? "Preparing…" : "Preview"
                                strong: !root.plan
                                enabledNow: !root.planBusy
                                onPressed: root.previewPressed()
                            }
                            Text { textFormat: Text.PlainText; text: "Nothing is sent: the module builds the entry and shows you what it would write and cost."; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12); Layout.fillWidth: true; wrapMode: Text.Wrap }
                        }

                        // The plan: what would be written, and the stub site at lns://<name>.
                        Rectangle {
                            visible: !!root.plan
                            Layout.fillWidth: true
                            implicitHeight: planCol.implicitHeight + 16
                            radius: 6; color: root.slate; border.color: root.line
                            readonly property var view: Logic.planView(root.plan)
                            ColumnLayout {
                                id: planCol
                                anchors.fill: parent; anchors.margins: 8; spacing: 4
                                Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: "What would be written"; color: root.ink; font.family: root.sans; font.pixelSize: root.px(15); font.weight: Font.DemiBold }
                                Repeater {
                                    model: parent.parent.view.main
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; wrapMode: Text.WrapAtWordBoundaryOrAnywhere; text: modelData; color: root.ink; font.family: root.sans; font.pixelSize: root.px(13) }
                                }
                                Text { textFormat: Text.PlainText; Layout.topMargin: 4; visible: parent.parent.view.details.length > 0; Layout.fillWidth: true; text: "Details"; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12); font.weight: Font.DemiBold }
                                Repeater {
                                    model: parent.parent.view.details
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; wrapMode: Text.Wrap; text: modelData; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12) }
                                }
                                Text { textFormat: Text.PlainText; Layout.topMargin: 6; visible: !!(root.plan && root.plan.stub_preview); text: "Stub site"; color: root.ink; font.family: root.sans; font.pixelSize: root.px(14); font.weight: Font.DemiBold }
                                Text { textFormat: Text.PlainText; visible: !!(root.plan && root.plan.stub_preview); Layout.fillWidth: true; wrapMode: Text.WrapAtWordBoundaryOrAnywhere
                                       text: root.plan ? Logic.stubSummary(root.plan.stub_preview) + ". It links back to the entry above." : ""; color: root.dim; font.family: root.sans; font.pixelSize: root.px(13) }
                                Text { textFormat: Text.PlainText; visible: !!(root.plan && !root.plan.stub_preview); Layout.fillWidth: true; wrapMode: Text.Wrap
                                       text: "No stub site: the entry names no LNS name."; color: root.dim; font.family: root.sans; font.pixelSize: root.px(13) }
                                Action { visible: !!(root.plan && root.plan.stub_preview); label: root.stubOpen ? "Hide its HTML" : "Show its HTML (as text)"; onPressed: root.stubOpen = !root.stubOpen }
                                Repeater {
                                    model: root.stubOpen && root.plan ? Logic.stubLines(root.plan.stub_preview, 60) : []
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; wrapMode: Text.WrapAnywhere; text: modelData; color: root.dim; font.family: root.mono; font.pixelSize: root.px(11) }
                                }
                                Action { Layout.topMargin: 6; label: "Review and approve…"; strong: true; visible: !root.addSheet; onPressed: root.reviewPlan() }
                            }
                        }

                        // The one approval: every value signed, decoded by the module.
                        Rectangle {
                            visible: root.addSheet && !!root.change
                            Layout.fillWidth: true
                            implicitHeight: addSheetCol.implicitHeight + 20
                            radius: 8; color: Qt.rgba(root.brass.r, root.brass.g, root.brass.b, 0.12); border.color: root.brass
                            readonly property var g: Logic.changeGroups(root.addSheet ? root.change : null)
                            ColumnLayout {
                                id: addSheetCol
                                anchors.fill: parent; anchors.margins: 10; spacing: 4
                                Repeater {
                                    model: parent.parent.g.main
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; text: modelData; color: root.ink; wrapMode: Text.WrapAtWordBoundaryOrAnywhere; font.family: root.sans; font.pixelSize: root.px(13) }
                                }
                                Text { textFormat: Text.PlainText; visible: parent.parent.g.details.length > 0; Layout.fillWidth: true; Layout.topMargin: 4; text: "Technical details (also signed)"; color: root.dim; font.family: root.sans; font.pixelSize: root.px(12); font.weight: Font.DemiBold }
                                Repeater {
                                    model: parent.parent.g.details
                                    Text { textFormat: Text.PlainText; required property var modelData; Layout.fillWidth: true; text: modelData; color: root.dim; wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(12) }
                                }
                                Flow {
                                    Layout.fillWidth: true
                                    spacing: 8
                                    Action { label: "Approve and sign"; enabledNow: root.armed; strong: true; onPressed: root.confirmPlan() }
                                    Action { label: "Cancel"; onPressed: { root.change = null; root.addSheet = false } }
                                }
                            }
                        }
                        NoticeText { at: "add-sheet" }
                        Text { textFormat: Text.PlainText;
                            visible: !!root.job
                            Layout.fillWidth: true
                            text: Logic.jobText(root.job)
                            color: root.job && root.job.state === "failed" ? root.alarm : root.job && root.job.state === "applied" ? root.good : root.dim
                            wrapMode: Text.Wrap; font.family: root.sans; font.pixelSize: root.px(13)
                        }
                        ColumnLayout {
                            visible: root.uploadedLine !== ""
                            Layout.fillWidth: true
                            spacing: 4
                            Text { textFormat: Text.PlainText; Layout.fillWidth: true; wrapMode: Text.Wrap; text: root.uploadedLine
                                   color: root.dim; font.family: root.sans; font.pixelSize: root.px(12) }
                            Action { label: "Copy"; onPressed: root.copyText(root.uploadedLine, "add-sheet") }
                        }
                    }
                }
                    }
                }
            }
        }
    }
}
