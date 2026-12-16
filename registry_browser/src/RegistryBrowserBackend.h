#pragma once

#include "logos_module_context.h"
#include "rep_registry_browser_source.h"

#include <memory>

namespace logos {
class LpClient;
}  // namespace logos

namespace logos::installer {
class IntentConsent;
}  // namespace logos::installer

// Runs as the core module `registry_browser_backend`; the generated glue
// publishes it to the view. Forwards allowlisted `program_registry` calls over
// `logos::LpClient` (answers via `registryReplied`) and forwards click-triggered
// Basecamp intents (`apps.install`, `basecamp.repositories.manage`,
// `basecamp.packages.open`, `basecamp.apps.launch`) through `intents_module`
// (answers via `intentFinished`).
class RegistryBrowserBackend : public RegistryBrowserSimpleSource,
                               public LogosModuleContext {
    Q_OBJECT

public:
    explicit RegistryBrowserBackend(QObject* parent = nullptr);
    ~RegistryBrowserBackend() override;

    void onContextReady() override;

    void requestInstall(QString requestId, QString name, QString repositoryUrl) override;
    void manageRepositories(QString requestId) override;
    void openPackages(QString requestId) override;
    void launchApp(QString requestId, QString app) override;
    void callRegistry(QString requestId, QString method, QString argsJson, int timeoutMs) override;

private:
    void askIntent(const QString& requestId, const QString& intent, const QVariantMap& params);
    void replyRegistryQueued(const QString& requestId, const QString& reply);

    std::unique_ptr<logos::LpClient> m_registry;
    logos::installer::IntentConsent* m_consent = nullptr;
};
