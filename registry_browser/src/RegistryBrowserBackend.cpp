#include "RegistryBrowserBackend.h"

#include <logos/installer/Consent.h>
#include <logos/installer/IntentConsent.h>

#include "logos_sdk.h"

#include <QCoreApplication>
#include <QPointer>

#include <functional>

namespace {

// intents_module answers a request or a result at once; the person's answer
// comes later, as settled.
constexpr int kIntentCallMs = 10 * 1000;

}  // namespace

RegistryBrowserBackend::RegistryBrowserBackend(QObject* parent)
    : RegistryBrowserSimpleSource(parent)
{
}

RegistryBrowserBackend::~RegistryBrowserBackend() = default;

void RegistryBrowserBackend::onContextReady()
{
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
    QVariantMap params;
    params.insert(QStringLiteral("name"), name);
    if (!repositoryUrl.isEmpty())
        params.insert(QStringLiteral("repositoryUrl"), repositoryUrl);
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
