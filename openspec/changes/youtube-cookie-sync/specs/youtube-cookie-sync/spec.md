## ADDED Requirements

### Requirement: The operator can sync YouTube cookies to the content service on demand
The system SHALL provide a visible action that reads the operator's current
YouTube session cookies from the browser and sends them to the content
service, using the content service's already-configured host and token.

#### Scenario: Successful sync
- **WHEN** the operator is logged into YouTube in the browser and triggers
  the sync action
- **THEN** the current `youtube.com` session cookies are read, formatted as
  a Netscape cookie-jar body, uploaded to the content service, and the
  operator sees a success confirmation

#### Scenario: Not logged into YouTube
- **WHEN** the operator triggers the sync action with no active YouTube
  session in the browser
- **THEN** no upload is attempted, and the operator is told they are not
  logged in, distinctly from an upload failure

#### Scenario: Content service unreachable or rejects the upload
- **WHEN** the operator triggers the sync action and the content service
  request fails or returns an error
- **THEN** the operator sees that the sync failed, with enough detail to
  distinguish "not configured" / "unreachable" / "rejected" where the
  underlying error distinguishes them

### Requirement: Cookie access is scoped to YouTube only
The system SHALL read cookies only for the `youtube.com` domain when
performing a sync, and SHALL NOT read or transmit cookies for any other
domain through this feature.

#### Scenario: Reading cookies for the sync action
- **WHEN** the sync action runs
- **THEN** the cookie read targets `.youtube.com` exclusively

### Requirement: No new credential is introduced for this feature
The system SHALL authenticate the cookie upload using the content service
token already configured per `backend-configuration`, and SHALL NOT
introduce a separate credential or settings field for this feature.

#### Scenario: Syncing with the content service already configured
- **WHEN** the operator has already configured the content service host and
  token for captures
- **THEN** the sync action works with no additional setup

#### Scenario: Syncing with the content service not configured
- **WHEN** the content service host/token has not been configured yet
- **THEN** the sync action reports the extension is unconfigured, the same
  way an unconfigured capture does
