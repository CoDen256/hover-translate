## MODIFIED Requirements

### Requirement: The recording control is an in-page surface the operator summons
The system SHALL provide an in-page recording control that is hidden by
default, is shown and hidden by a keyboard shortcut, and from which a
recording can be both started and stopped.

The control SHALL NOT contribute an item to the page's context menu. The
extension contributes exactly one context-menu item in total (the capture
action), because a browser that is given two or more items from one extension
collapses them into a submenu named after the extension, putting the capture
action an extra hop away.

#### Scenario: Summoning the control
- **WHEN** the operator presses the recording-control shortcut on a page where
  it is not shown
- **THEN** the control appears in the page

#### Scenario: The context menu offers one item
- **WHEN** the operator opens the page's context menu
- **THEN** the extension contributes exactly one item, the capture action, and
  the browser presents it at the top level of the menu rather than inside a
  submenu

#### Scenario: The recording control is still reachable
- **WHEN** the operator presses the recording-control shortcut after the
  context-menu item has been removed
- **THEN** the control appears exactly as it did before — no capability was
  lost with the menu entry

#### Scenario: Starting from the control
- **WHEN** the operator activates the control's start action
- **THEN** recording of that tab's audio begins

#### Scenario: Stopping from the control
- **WHEN** the operator activates the control's stop action while recording
- **THEN** the recording stops and is saved for review, and the control
  remains on screen ready to start again

#### Scenario: The shortcut no longer records
- **WHEN** the operator presses the recording-control shortcut while a
  recording is running
- **THEN** the control's visibility changes and the recording is unaffected
