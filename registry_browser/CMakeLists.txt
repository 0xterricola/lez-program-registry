cmake_minimum_required(VERSION 3.14)
project(RegistryBrowserPlugin LANGUAGES CXX)

if(DEFINED ENV{LOGOS_MODULE_BUILDER_ROOT})
    include($ENV{LOGOS_MODULE_BUILDER_ROOT}/cmake/LogosModule.cmake)
else()
    message(FATAL_ERROR "LogosModule.cmake not found. Set LOGOS_MODULE_BUILDER_ROOT.")
endif()

# The name comes from metadata.json: the backend is built from it as the core
# module `registry_browser_backend`.
file(READ "${CMAKE_CURRENT_SOURCE_DIR}/metadata.json" METADATA_JSON)
string(JSON MODULE_NAME GET "${METADATA_JSON}" name)

# Only IntentConsent from basecamp-installer-common (staged by the flake's preConfigure):
# it speaks intents_module's requestAsync -> onSettled -> resultAsync protocol using QtCore only.
include(${CMAKE_CURRENT_SOURCE_DIR}/vendor/basecamp-installer-common/cmake/BasecampInstallerCommon.cmake)
set(INTENT_CONSENT_SOURCES ${BASECAMP_INSTALLER_COMMON_SOURCES})
list(FILTER INTENT_CONSENT_SOURCES INCLUDE REGEX "(^|/)(Intent)?Consent\\.(h|cpp)$")
if(NOT INTENT_CONSENT_SOURCES)
    message(FATAL_ERROR "IntentConsent sources not found in BASECAMP_INSTALLER_COMMON_SOURCES")
endif()
list(APPEND INTENT_CONSENT_SOURCES
    ${CMAKE_CURRENT_SOURCE_DIR}/vendor/basecamp-installer-common/include/logos/installer/Consent.h
    ${CMAKE_CURRENT_SOURCE_DIR}/vendor/basecamp-installer-common/include/logos/installer/IntentConsent.h
)
list(REMOVE_DUPLICATES INTENT_CONSENT_SOURCES)

logos_module(
    NAME ${MODULE_NAME}
    REP_FILE src/registry_browser.rep
    SOURCES
        src/RegistryBrowserBackend.h
        src/RegistryBrowserBackend.cpp
        ${INTENT_CONSENT_SOURCES}
    INCLUDE_DIRS
        ${CMAKE_CURRENT_SOURCE_DIR}/src
        ${BASECAMP_INSTALLER_COMMON_INCLUDE_DIRS}
)
