#pragma once

#include "logos_module_context.h"
#include "rep_registry_browser_source.h"

namespace logos::installer {
class IntentConsent;
}  // namespace logos::installer

// Runs as the core module `registry_browser_backend`; the generated glue
// publishes it to the view. Forwards click-triggered Basecamp intents
// (`apps.install`, `basecamp.repositories.manage`, `basecamp.packages.open`,
// `basecamp.apps.launch`) through `intents_module` and returns each
// `{ok, data, error}` answer via `intentFinished`.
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

private:
    void askIntent(const QString& requestId, const QString& intent, const QVariantMap& params);

    logos::installer::IntentConsent* m_consent = nullptr;
};
