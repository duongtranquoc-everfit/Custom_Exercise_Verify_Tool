## ADDED Requirements

### Requirement: OAuth2 authentication via chrome.identity
The system SHALL authenticate to Google APIs using `chrome.identity.getAuthToken` with the `https://www.googleapis.com/auth/spreadsheets` scope. The OAuth2 client ID SHALL be configured in the extension manifest's `oauth2` block.

#### Scenario: First-time auth
- **WHEN** the user clicks "Connect" on the Sheet input for the first time
- **THEN** Chrome opens an OAuth consent screen requesting Sheets read/write access, and on approval the system caches the access token

#### Scenario: Cached token reuse
- **WHEN** a valid cached token exists
- **THEN** the system uses the cached token without prompting the user

### Requirement: Token refresh on 401
The system SHALL detect HTTP 401 responses from Google APIs, remove the cached token, and retry the request once with a fresh token.

#### Scenario: Expired token retry
- **WHEN** a Sheets API call returns 401
- **THEN** the system calls `chrome.identity.removeCachedAuthToken`, fetches a new token, and retries the same request once

#### Scenario: Refresh fails
- **WHEN** the retry also returns 401 or the user cancels re-auth
- **THEN** the system surfaces an "Authentication failed, please reconnect" error toast and clears the active sheet config

### Requirement: Sign out
The system SHALL provide a "Sign out" action that revokes the cached token and clears auth state.

#### Scenario: User signs out
- **WHEN** the user clicks "Sign out" in Settings
- **THEN** the system calls `chrome.identity.removeCachedAuthToken` and prompts re-auth on the next API call
