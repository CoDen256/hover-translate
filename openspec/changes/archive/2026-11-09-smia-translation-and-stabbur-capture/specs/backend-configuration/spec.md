## ADDED Requirements

### Requirement: Backend address and credentials are entered by the operator
The system SHALL take the backend host and one bearer token per backend
service from operator-entered settings at runtime, and SHALL NOT embed any
backend address or credential at build time.

#### Scenario: Configuring the extension
- **WHEN** the operator enters the backend host and the service tokens in
  settings
- **THEN** every subsequent request uses them, with no rebuild required

#### Scenario: The same build against a different backend
- **WHEN** the operator changes the configured host
- **THEN** requests go to the new host without reinstalling or rebuilding the
  extension

#### Scenario: Nothing is configured yet
- **WHEN** a translation or capture is attempted before the backend is
  configured
- **THEN** the operator is told the extension is unconfigured, rather than a
  request failing opaquely

### Requirement: Credentials are never placed in synchronized storage
The system SHALL store bearer tokens only in storage local to the browser
profile, and SHALL NOT write them to any storage area that is synchronized to
a remote account.

#### Scenario: Saving a token
- **WHEN** the operator saves a backend token
- **THEN** it is written to local storage only

### Requirement: Both backend services are addressed under one configured host
The system SHALL derive each backend service's base path from the single
configured host, so the operator configures one address rather than one per
service.

#### Scenario: Reaching both services
- **WHEN** the extension calls the linguistics service and the content
  service
- **THEN** both are addressed under the configured host at their own path
  prefixes, each with its own token

## REMOVED Requirements

### Requirement: Translation through a hosted first-party API
**Reason**: The upstream project's hosted translation backend does not exist
for this deployment. Its client was never registered in the translator
factory and depended on a build-time address that was never configured, so
the capability was already unreachable.
**Migration**: Translation comes from the self-hosted linguistics service
(`smia-translation`), configured at runtime.

### Requirement: Account sign-in via a third-party identity provider
**Reason**: The sign-in flow required manifest fields and a browser
permission that no manifest in this repository declares, making it
non-functional. The extension is private and single-operator; a shared
bearer token entered in settings is the ecosystem-wide authentication
pattern.
**Migration**: Authentication is per-service bearer tokens
(`backend-configuration`).

### Requirement: Synchronizing saved words to an external flashcard service
**Reason**: The content service is now the single destination for saved
content. Two live destinations for one save gesture produce content authored
in two places that never reconcile.
**Migration**: Saved words become notes and captures in the content service
(`stabbur-capture`).

### Requirement: Packaging for multiple browsers and store distribution
**Reason**: The extension is private and unpublished, and the audio capture
capability depends on APIs that exist only in Chrome.
**Migration**: None. The extension targets Chrome and is loaded unpacked.
