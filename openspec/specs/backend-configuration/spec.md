## Purpose

Defines how the extension is told where its backend services live and how
it authenticates to them, so the extension ships with no backend address or
credential baked in and the operator alone controls both.

## Requirements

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
