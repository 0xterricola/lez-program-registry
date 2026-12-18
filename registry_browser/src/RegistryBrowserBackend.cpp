#include "RegistryBrowserBackend.h"

#include <logos/installer/Consent.h>
#include <logos/installer/IntentConsent.h>

#include "logos_lp_client.h"
#include "logos_sdk.h"

#include <nlohmann/json.hpp>

#include <QCoreApplication>
#include <QPointer>

#include <functional>
#include <string>
#include <unordered_set>

namespace {

// intents_module answers a request or a result at once; the person's answer
// comes later, as settled.
constexpr int kIntentCallMs = 10 * 1000;

// Only the `program_registry` methods `qml/Main.qml` (and `RegistryLabel.qml`)
// actually call. Host-only or unused methods (e.g. `config_set`,
// `prepare_register`, `generate_stub`) stay closed here.
bool isAllowedRegistryMethod(const std::string& method)
{
    static const std::unordered_set<std::string> kAllowedMethods = {
        "config_get",
        "list_unified",
        "list_entries",
        "search_name",
        "resolve_program",
        "program_label",
        "third_party_entries",
        "get_idl",
        "check_app",
        "check_claim",
        "inspect_repo",
        "plan_add",
        "confirm_add",
        "prepare_update",
        "prepare_freeze",
        "submit",
        "submit_status",
        "pending_requests",
        "approve_request",
        "deny_request",
    };
    return kAllowedMethods.find(method) != kAllowedMethods.end();
}

}  // namespace

RegistryBrowserBackend::RegistryBrowserBackend(QObject* parent)
    : RegistryBrowserSimpleSource(parent)
{
}

RegistryBrowserBackend::~RegistryBrowserBackend() = default;

void RegistryBrowserBackend::onContextReady()
{
    // Call program_registry by name, stating our own moduleName() as origin.
    m_registry = std::make_unique<logos::LpClient>("program_registry", moduleName());

    LogosModules& logos = modules();

    // Ask Basecamp through intents_module, which the shell hosts.
    auto intents = logos.bind_intents(QStringLiteral("intents_module"));
    m_consent = new logos::installer::IntentConsent(
        [intents](const QString& intent, const QString& params,
                  std::function<void(const QString&)> done) mutable {
            intents.requestAsync(intent, params, [done](const QString& reply) { done(reply); },
                                 Timeout(kIntentCallMs));
        },
        [intents](const QString& handle, const QString& receipt,
                  std::function<void(const QString&)> done) mutable {
            intents.resultAsync(handle, receipt, [done](const QString& reply) { done(reply); },
                                Timeout(kIntentCallMs));
        },
        this);

    // Events can arrive off this thread, and no module may be called from
    // inside one: each is handled from the event loop.
    QPointer<RegistryBrowserBackend> self(this);
    auto later = [self](std::function<void(RegistryBrowserBackend*)> handle) {
        QMetaObject::invokeMethod(QCoreApplication::instance(), [self, handle] {
            if (self && self->m_consent) handle(self.data());
        }, Qt::QueuedConnection);
    };
    intents.onSettled([later](const QString& handle) {
        later([handle](RegistryBrowserBackend* b) { b->m_consent->onSettled(handle); });
    });
    intents.onSubscriptionStatus([later](logos::SubStatus status, std::uint64_t generation) {
        // Armed again after the first time: intents_module started over.
        if (status == logos::SubStatus::Armed && generation > 1)
            later([](RegistryBrowserBackend* b) { b->m_consent->onRestarted(); });
    });

    setReady(true);
}

void RegistryBrowserBackend::requestInstall(QString requestId, QString name, QString repositoryUrl)
{
    const QString repo = repositoryUrl.trimmed();
    if (name.trimmed().isEmpty() || repo.isEmpty()) {
        QPointer<RegistryBrowserBackend> self(this);
        QMetaObject::invokeMethod(this, [self, requestId] {
            if (self) emit self->intentFinished(requestId, false, {}, QStringLiteral("bad_request"));
        }, Qt::QueuedConnection);
        return;
    }
    QVariantMap params;
    params.insert(QStringLiteral("name"), name);
    params.insert(QStringLiteral("repositoryUrl"), repo);
    // Once App Manager's apps.install declares version and rootHash pins, add them to params here.
    askIntent(requestId, QStringLiteral("apps.install"), params);
}

void RegistryBrowserBackend::manageRepositories(QString requestId)
{
    askIntent(requestId, QStringLiteral("basecamp.repositories.manage"), {});
}

void RegistryBrowserBackend::openPackages(QString requestId)
{
    askIntent(requestId, QStringLiteral("basecamp.packages.open"), {});
}

void RegistryBrowserBackend::launchApp(QString requestId, QString app)
{
    askIntent(requestId, QStringLiteral("basecamp.apps.launch"),
              QVariantMap{{QStringLiteral("app"), app}});
}

void RegistryBrowserBackend::callRegistry(QString requestId, QString method, QString argsJson,
                                          int timeoutMs)
{
    const std::string methodName = method.toStdString();
    if (!isAllowedRegistryMethod(methodName)) {
        replyRegistryQueued(requestId, QStringLiteral("{\"error\":\"unknown method\"}"));
        return;
    }

    const auto args = nlohmann::json::parse(
        argsJson.toStdString(), nullptr, /*allow_exceptions=*/false);
    if (args.is_discarded() || !args.is_array()) {
        replyRegistryQueued(requestId, QStringLiteral("{\"error\":\"bad arguments\"}"));
        return;
    }

    if (!m_registry) {
        replyRegistryQueued(requestId, QString());
        return;
    }

    QPointer<RegistryBrowserBackend> self(this);
    m_registry->invokeAsync(
        methodName,
        args,
        [self, requestId](nlohmann::json result) {
            auto* app = QCoreApplication::instance();
            if (!app) return;
            const QString reply = result.is_null()
                ? QString()
                : QString::fromStdString(result.dump());
            QMetaObject::invokeMethod(app, [self, requestId, reply] {
                if (self) emit self->registryReplied(requestId, reply);
            }, Qt::QueuedConnection);
        },
        timeoutMs > 0 ? timeoutMs : 0);
}

void RegistryBrowserBackend::replyRegistryQueued(const QString& requestId, const QString& reply)
{
    QPointer<RegistryBrowserBackend> self(this);
    QMetaObject::invokeMethod(this, [self, requestId, reply] {
        if (self) emit self->registryReplied(requestId, reply);
    }, Qt::QueuedConnection);
}

void RegistryBrowserBackend::askIntent(const QString& requestId, const QString& intent,
                                       const QVariantMap& params)
{
    QPointer<RegistryBrowserBackend> self(this);
    if (!m_consent) {
        QMetaObject::invokeMethod(this, [self, requestId] {
            if (self) emit self->intentFinished(requestId, false, {}, QStringLiteral("unavailable"));
        }, Qt::QueuedConnection);
        return;
    }

    m_consent->ask(intent, params, [self, requestId](const logos::installer::Consent::Answer& answer) {
        if (!self) return;
        const bool ok = answer.approved;
        const QVariantMap data = answer.data;
        const QString error = ok ? QString() : (answer.error.isEmpty() ? QStringLiteral("failed") : answer.error);
        QMetaObject::invokeMethod(self.data(), [self, requestId, ok, data, error] {
            if (self) emit self->intentFinished(requestId, ok, data, error);
        }, Qt::QueuedConnection);
    });
}
