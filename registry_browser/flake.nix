{
  description = "Program Registry for Basecamp: browse the LEZ Program Registry";

  nixConfig = {
    extra-substituters = [ "https://cache.nix.logos.co/public" ];
    extra-trusted-public-keys = [ "public:l4HrXgL4nw246+LBh2SOJyhz64BoGegOYLheT/iIAPU=" ];
  };

  inputs = {
    # The builder revision Basecamp 0.4.2's App Manager locks (supports "backend": "module"
    # and intents_module codegen).
    logos-module-builder.url = "github:logos-co/logos-module-builder/c1572d8fab858151e2547c752a856dc96215c290";

    # The core module this view is a front end for. The input name must match the dependency
    # name in metadata.json. From a copy that is not a git checkout, pass
    # `--override-input program_registry path:/abs/path/to/module`.
    program_registry.url = "path:../module";
    program_registry.inputs.logos-module-builder.follows = "logos-module-builder";

    # intents_module's contract, contracts/intents.lidl: the backend asks Basecamp's
    # intents_module through it. Only the contract is read.
    logos-intents-module = {
      url = "github:logos-co/logos-intents-module/76b1901b9dd6d76991ba58c1bdae78708354a8b8";
      flake = false;
    };

    # IntentConsent (requestAsync -> onSettled -> resultAsync) from the exact revision
    # Basecamp 0.4.2's App Manager locks; only Consent.h and IntentConsent.{h,cpp} are compiled.
    basecamp-installer-common = {
      url = "github:logos-co/basecamp-installer-common/b0b7c42cbedb4509339d99f98f433968b91987b6";
      flake = false;
    };
  };

  outputs = inputs@{ logos-module-builder, basecamp-installer-common, ... }:
    logos-module-builder.lib.mkLogosQmlModule {
      src = ./.;
      configFile = ./metadata.json;
      flakeInputs = inputs;

      preConfigure = { ... }: ''
        rm -rf vendor
        mkdir -p vendor/basecamp-installer-common
        cp -r ${basecamp-installer-common}/include ${basecamp-installer-common}/src \
              ${basecamp-installer-common}/cmake vendor/basecamp-installer-common/
        chmod -R u+w vendor
      '';
    };
}
