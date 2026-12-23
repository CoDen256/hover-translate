## Purpose

Defines how the extension captures content into the content service: a
hand-authored quick-note path, a page/video selection capture path with
provenance, tab audio recording, and an offline outbox that queues and
retries deliveries without ever duplicating a note.
## Requirements
### Requirement: A note can be authored in the extension with no page involved
The system SHALL provide a surface for typing a word or phrase directly,
optionally giving it a context sentence, optionally translating it for
reference, and saving it to the content service as a draft note whose origin
asserts it was hand-authored.

#### Scenario: Creating a quick note
- **WHEN** the operator opens the extension with nothing selected, types a
  word, and saves
- **THEN** a draft note is created in the content service with a
  hand-authored origin and no page provenance

#### Scenario: The required note fields are supplied
- **WHEN** a quick note is created without the operator choosing a note type
  or source language
- **THEN** defaults are supplied so the note is valid, and the operator can
  override either

#### Scenario: Giving the note a context sentence
- **WHEN** the operator fills the context field and saves
- **THEN** the created note carries that text as its first example

#### Scenario: Leaving the context empty
- **WHEN** the operator saves with the context field empty
- **THEN** the note is created with no examples, and the empty field is not
  sent as an empty example

### Requirement: Hand-authored and captured notes are separate gestures
The system SHALL keep authoring a note and capturing from a page as distinct
surfaces, and SHALL NOT offer page provenance as an option on the
hand-authoring surface.

#### Scenario: Authoring while a page is open
- **WHEN** the operator uses the hand-authoring surface while viewing a page
- **THEN** no page URL, title, or timecode is attached, and the note is
  recorded as hand-authored

#### Scenario: The two surfaces share one design
- **WHEN** the operator compares the hand-authoring surface and the in-page
  capture surface
- **THEN** they present the same fields, the same keyboard behaviour and the
  same visual design, differing only in that the capture surface carries a
  source and the authoring surface does not

### Requirement: Selected page text is captured with its provenance
The system SHALL capture text selected anywhere on a page together with the
page URL, the page title, and the surrounding context, and SHALL send it to
the content service as a capture rather than as a hand-authored note.

#### Scenario: Capturing a selection on an arbitrary page
- **WHEN** the operator selects text on a page, invokes capture, and confirms
  the capture surface
- **THEN** a capture is sent carrying the selected text, the surrounding
  context, the page URL, and the page title

#### Scenario: The operator corrects the captured source
- **WHEN** the operator edits the URL or title on the capture surface before
  confirming
- **THEN** the capture carries the edited values

#### Scenario: The operator clears the source
- **WHEN** the operator clears the source on the capture surface before
  confirming
- **THEN** the capture is still sent, carrying no page provenance

### Requirement: Captured text is reviewed before it is sent
The system SHALL, on the capture gesture, present the captured text, its
context and its source for review and editing, and SHALL NOT send anything to
the content service until the operator confirms.

#### Scenario: Invoking capture on a selection
- **WHEN** the operator selects text and invokes capture
- **THEN** a surface opens prefilled with the selected text, the surrounding
  context and the page's source, and nothing has yet been sent

#### Scenario: Dismissing without confirming
- **WHEN** the operator dismisses the capture surface without confirming
- **THEN** nothing is sent and nothing is queued

#### Scenario: Correcting a selection boundary
- **WHEN** the operator edits the prefilled text before confirming
- **THEN** the capture carries the edited text, not the original selection

### Requirement: The capture surface appears at the operator's cursor, in the page
The system SHALL present the capture surface within the page at the position
the operator invoked it, rather than in the extension's own popup window.

#### Scenario: Invoking capture mid-page
- **WHEN** the operator invokes capture
- **THEN** the surface appears adjacent to the invocation point, positioned so
  it does not obscure the selected text

#### Scenario: Invoking capture near the viewport edge
- **WHEN** the invocation point is close enough to the bottom or side of the
  viewport that the surface would be clipped
- **THEN** the surface is repositioned to remain fully visible

#### Scenario: The host page's styling
- **WHEN** the capture surface is shown on a page with aggressive styling
- **THEN** its own appearance is unaffected by the page's styles, and it reads
  as the extension's surface rather than as page content

### Requirement: Capture can be invoked with nothing selected
The system SHALL open the capture surface whether or not text is selected,
prefilling the text and context from the selection when one exists and
leaving them empty when none does, and SHALL prefill the source from the
current page in both cases.

#### Scenario: Invoking capture with nothing selected
- **WHEN** the operator invokes capture having selected nothing
- **THEN** the capture surface opens with empty text and context and the
  current page prefilled as its source

#### Scenario: Confirming a capture authored with no selection
- **WHEN** the operator types text into a capture surface opened with no
  selection and confirms
- **THEN** a capture is created carrying that text and the page as its source

### Requirement: Translations are obtained for reference and are never stored on the note
The system SHALL request translations automatically when a note-authoring or
capture surface opens with text, SHALL display them as soon as they arrive,
and SHALL NOT include them in the note or capture it sends.

#### Scenario: Opening the capture surface on a selection
- **WHEN** the capture surface opens prefilled with selected text
- **THEN** translations are requested without the operator asking, and are
  displayed as they resolve

#### Scenario: Confirming after translations have resolved
- **WHEN** the operator confirms a capture whose translations have all
  resolved
- **THEN** the capture is sent carrying no translations

#### Scenario: Saving a hand-authored note after translating
- **WHEN** the operator saves a hand-authored note whose translations have
  resolved
- **THEN** the note is created carrying no translations

#### Scenario: A surface opened with no text
- **WHEN** a capture surface opens with no text to translate
- **THEN** no translation request is issued and the translations area states
  that it is waiting for text, rather than showing a pending indicator

### Requirement: Sending and dismissing are reachable from the keyboard
The system SHALL submit a note-authoring or capture surface on Ctrl+Enter and
on Cmd+Enter from any of its fields, SHALL treat Enter alone as text entry,
and SHALL dismiss the surface on Escape without sending.

#### Scenario: Submitting from the text field
- **WHEN** the operator presses Ctrl+Enter with the cursor in the text field
- **THEN** the surface submits

#### Scenario: Submitting from a multi-line field
- **WHEN** the operator presses Ctrl+Enter with the cursor in the context
  field
- **THEN** the surface submits

#### Scenario: Enter inserts a line break
- **WHEN** the operator presses Enter alone in any field
- **THEN** a line break is inserted and nothing is submitted

#### Scenario: Submitting with no text
- **WHEN** the operator presses Ctrl+Enter with the text field empty on a
  surface that requires text
- **THEN** nothing is sent and the surface indicates what is missing

#### Scenario: Dismissing
- **WHEN** the operator presses Escape
- **THEN** the surface closes and nothing is sent

### Requirement: A shortcut opens the note-authoring surface directly
The system SHALL provide a keyboard shortcut that opens the extension's
hand-authoring surface ready for entry, without the operator navigating to
it.

#### Scenario: Pressing the shortcut
- **WHEN** the operator presses the note-authoring shortcut
- **THEN** the extension's popup opens on the hand-authoring surface with the
  text field focused

### Requirement: A video selection additionally carries its timecode
The system SHALL include the video identifier and the cue's start and end
timecodes when capturing a selection from video subtitles, and SHALL treat
that timecode purely as a record of where the text was found.

The recorded timecode SHALL remain that of the cue the text was found in,
even when the operator adjusts a recording span seeded from it — adjusting
what is recorded SHALL NOT rewrite the provenance.

#### Scenario: Capturing a subtitle selection
- **WHEN** the operator selects subtitle text during video playback and
  invokes capture
- **THEN** the capture carries the video identifier and the cue timecodes
  alongside the URL and title

#### Scenario: A timecode implies nothing about audio
- **WHEN** a capture carrying a video timecode is sent and the operator has
  not asked for audio
- **THEN** no audio is recorded, requested, or required, and the capture is
  complete without it

#### Scenario: Provenance survives an adjusted recording
- **WHEN** the operator widens or narrows a recording span seeded from a cue
  and sends the capture
- **THEN** the timecode carried by the capture is still the original cue's,
  not the adjusted span's

### Requirement: The page's audio can be recorded and captured
The system SHALL be able to record the audio playing in the current tab for
an operator-controlled duration and store it with the content service as
content-addressed bytes, referenced by a capture or an existing note.

#### Scenario: Starting and stopping a recording
- **WHEN** the operator starts a recording and later stops it
- **THEN** the recording covers exactly the time between those two actions

#### Scenario: Reviewing before sending
- **WHEN** a recording has been stopped
- **THEN** the operator can play it back locally before choosing to send it
  anywhere

#### Scenario: A recording becomes a capture
- **WHEN** the operator sends a reviewed recording
- **THEN** its bytes are stored with the content service and a capture
  referencing them is created

#### Scenario: A recording is assigned directly to a note
- **WHEN** the operator assigns a reviewed recording to an existing note
  instead of sending it as a capture
- **THEN** its bytes are stored with the content service and that note is
  updated to reference them, with no capture created

#### Scenario: A recording can be discarded
- **WHEN** the operator discards a reviewed recording instead of sending or
  assigning it
- **THEN** it is removed locally and nothing is sent to the content service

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

### Requirement: A running recording is visible while it runs
The system SHALL, while a recording is running and the control is shown,
display that it is recording and how long it has been recording, and SHALL
keep that visible when the page enters fullscreen.

#### Scenario: Recording on an ordinary page
- **WHEN** a recording is running and the control is shown
- **THEN** the control shows a recording state and an elapsed time that
  advances

#### Scenario: Entering fullscreen
- **WHEN** the page enters fullscreen while a recording is running
- **THEN** the control remains visible within the fullscreen view

#### Scenario: Not obscuring the content being recorded
- **WHEN** the control is shown over a playing video with subtitles
- **THEN** it covers neither the subtitles nor the player's own controls

#### Scenario: Collapsed while recording
- **WHEN** the operator collapses the control while a recording is running
- **THEN** it reduces to a compact form that still indicates that recording is
  in progress

### Requirement: The recording control reports the true recording state, not a per-tab one
The system SHALL show, in whichever tab the control is summoned, the state of
whatever recording is actually running, including one started in another tab.

#### Scenario: Summoning the control in a second tab
- **WHEN** one tab is being recorded and the operator summons the control in a
  different tab
- **THEN** the control reports that a recording is running and names the tab
  being recorded, rather than appearing idle

#### Scenario: Stopping another tab's recording
- **WHEN** the operator activates stop on a control summoned in a tab other
  than the one being recorded
- **THEN** the running recording stops and is saved

#### Scenario: Navigating within a tab
- **WHEN** the operator navigates or the page replaces its content while the
  control is shown
- **THEN** the control is still shown afterwards

### Requirement: Dismissing the recording control ends a recording rather than hiding it
The system SHALL, when the operator dismisses the control while a recording is
running, stop that recording, save it for review, and then hide the control —
so that no recording continues with its control hidden.

#### Scenario: Dismissing mid-recording
- **WHEN** the operator dismisses the control while recording
- **THEN** the recording stops, is saved for review, and the control is hidden

#### Scenario: Dismissing while idle
- **WHEN** the operator dismisses the control while no recording is running
- **THEN** the control is hidden and nothing is saved

#### Scenario: Dismissing from a tab that is not the one being recorded
- **WHEN** the operator dismisses a control summoned in one tab while a
  different tab is the one being recorded
- **THEN** that recording stops and is saved for review, exactly as dismissing
  it in the recorded tab would have done

#### Scenario: Recording is never hidden
- **WHEN** a recording is running
- **THEN** no sequence of showing and hiding the control, in any tab, leaves
  it running with nothing on screen indicating it

### Requirement: Recording remains possible where the in-page control cannot exist
The system SHALL keep a recording control in the extension's own popup, so
that recording can be started and stopped on pages into which the in-page
control cannot be injected.

#### Scenario: A page with no content script
- **WHEN** the operator is on a page where the extension cannot inject the
  in-page control
- **THEN** the extension's popup still offers start and stop

#### Scenario: Started from the popup, shown in the page
- **WHEN** a recording is started from the popup and the operator then summons
  the in-page control on a page that permits it
- **THEN** the control reports that recording

### Requirement: Part of a recording can be selected and sent on its own
The system SHALL allow the operator to select a time range within a reviewed
recording, to play that range on its own, and to send only that range, and
SHALL state before sending that the audio outside the range will not be kept.

#### Scenario: Selecting a range
- **WHEN** the operator adjusts the selection within a recording
- **THEN** the selection's start, end and duration are shown

#### Scenario: Previewing the selection
- **WHEN** the operator plays the selection
- **THEN** only the selected range is played, and the whole recording remains
  playable separately

#### Scenario: Sending a selection
- **WHEN** the operator sends a recording with a range selected
- **THEN** only that range's audio is stored with the content service, and the
  stored selection range covers its full extent

#### Scenario: The default selection
- **WHEN** a recording is opened for review and no selection has been made
- **THEN** the whole recording is selected

#### Scenario: The consequence is stated before sending
- **WHEN** a selection narrower than the whole recording is about to be sent
- **THEN** the surface states that the rest will not be kept, at the point
  where the send is initiated

#### Scenario: The local recording survives until the send succeeds
- **WHEN** a send of a selection fails
- **THEN** the complete local recording is still present and can be sliced
  again

### Requirement: A recording can optionally be given its note's content before sending
The system SHALL offer, when sending a recording, the same text, type and
context fields the note surfaces offer, SHALL treat all of them as optional,
and SHALL send successfully when they are left empty.

#### Scenario: Sending with the fields filled
- **WHEN** the operator fills the text before sending a recording
- **THEN** the created note carries that text

#### Scenario: Sending with the fields empty
- **WHEN** the operator sends a recording without filling any field
- **THEN** the send succeeds and the created note carries a placeholder text,
  exactly as it did before these fields were offered

#### Scenario: The optional fields are visibly optional
- **WHEN** the send surface is shown
- **THEN** it is evident that sending without filling the fields is a
  supported outcome rather than an error to be corrected

### Requirement: A recording can be claimed by a note chosen later
The system SHALL allow the operator to attach a stored recording — one
already sent as its own capture — to a different existing note afterwards.

#### Scenario: Attaching to an existing note
- **WHEN** the operator picks a capture whose own note no longer claims its
  audio and an existing note to receive it
- **THEN** that note is updated to reference the recording's stored bytes

#### Scenario: The handoff does not require the editor to be open
- **WHEN** the operator attaches a recording while no content-service editor
  is open anywhere
- **THEN** the attachment succeeds

#### Scenario: Neither system addresses the other
- **WHEN** a recording is handed off between the extension and the content
  service's editor
- **THEN** the handoff happens entirely through the content service's own
  stored data, with no message passing between the extension and the editor
  and no awareness by either of the other's presence

### Requirement: A capture that cannot be sent is queued, never dropped
The system SHALL queue any capture or note that cannot be delivered, retry it
later, and preserve it across browser restarts until it is delivered.

#### Scenario: Capturing while the service is unreachable
- **WHEN** the operator captures text and the content service cannot be
  reached
- **THEN** the capture is queued and the operator is told it is pending,
  rather than losing it

#### Scenario: A queued capture survives a restart
- **WHEN** the browser is restarted with captures still queued
- **THEN** those captures are still queued afterwards

### Requirement: Delivering a queued capture twice creates one note
The system SHALL assign each capture an identifier at capture time, SHALL
reuse that identifier on every delivery attempt, and SHALL rely on it so that
a retried delivery does not create a second note.

#### Scenario: The response to a successful send is lost
- **WHEN** a capture is delivered successfully but the response never reaches
  the extension, and the capture is retried
- **THEN** exactly one note exists for that capture

#### Scenario: The identifier is stable across restarts
- **WHEN** a queued capture is retried after a browser restart
- **THEN** it is sent with the same identifier it was assigned at capture time

### Requirement: The capture surface can be dismissed with a visible control
The system SHALL provide a visible control on the capture surface that
dismisses it without sending, in addition to the keyboard dismissal.

#### Scenario: Dismissing with the control
- **WHEN** the operator activates the capture surface's dismiss control
- **THEN** the surface closes, nothing is sent, and nothing is queued

#### Scenario: The control is discoverable
- **WHEN** the capture surface is open
- **THEN** the dismiss control is visible without the operator hovering,
  scrolling, or expanding anything

#### Scenario: Keyboard dismissal still works
- **WHEN** the operator presses Escape
- **THEN** the surface closes exactly as the control would have closed it

### Requirement: Clicking a hovered word opens the capture surface for it
The system SHALL, when the operator clicks a word the tooltip is translating,
open the capture surface prefilled with that word, its surrounding context and
the page's provenance — the same surface, prefilled the same way, as selecting
that word and invoking capture.

#### Scenario: Clicking a subtitle word
- **WHEN** the operator clicks a hovered subtitle word
- **THEN** the capture surface opens prefilled with that word, and nothing is
  sent until the operator confirms

#### Scenario: The provenance matches a selection's
- **WHEN** the operator clicks a word on a video page and confirms
- **THEN** the capture carries the same video identifier, cue timecode, url
  and title that capturing a selection of that word would have carried

#### Scenario: Clicking does not save to the local dictionary
- **WHEN** the operator clicks a hovered word
- **THEN** nothing is added to the local dictionary

#### Scenario: A modified click saves to the local dictionary
- **WHEN** the operator clicks a hovered word while holding the modifier key
- **THEN** the word and its translation are saved to the local dictionary and
  no capture surface opens

#### Scenario: No configuration chooses between them
- **WHEN** the operator opens the settings
- **THEN** no setting governs what a click does, both gestures being always
  available

### Requirement: Every note-authoring surface shows the same fields and the same translations
The system SHALL present the same note fields and the same translations
presentation on every surface from which a note can be authored — the
extension's hand-authoring surface, the in-page capture surface, and the
surface that sends a recording.

#### Scenario: Comparing the three surfaces
- **WHEN** the operator compares the hand-authoring surface, the capture
  surface and the recording-send surface
- **THEN** all three present the same note fields in the same visual design,
  and all three show translations in the same presentation

#### Scenario: Translations when sending a recording
- **WHEN** the operator opens the surface that sends a recording and its text
  field carries text
- **THEN** translations for that text are requested and displayed, as they are
  on the other two surfaces

#### Scenario: Translations are still never stored
- **WHEN** the operator sends a recording whose translations have resolved
- **THEN** the created note carries no translations

### Requirement: A capture can carry audio recorded from the page
The capture surface SHALL be able to carry audio recorded from the page
alongside the text and provenance it already carries, so that the text and
its audio are confirmed and sent as one capture rather than as two
independent deliveries the operator must later pair.

Audio obtained this way SHALL be delivered through the same queue as any
other audio the extension sends, so that an unreachable content service
delays delivery rather than losing it.

#### Scenario: Sending a capture with its audio
- **WHEN** the operator records audio on the capture surface and sends the
  capture
- **THEN** the note arrives with its text, its provenance, and that audio
  attached

#### Scenario: Only the selected audio is sent
- **WHEN** the recorded audio is longer than the operator's selection within
  it
- **THEN** only the selected portion is delivered

#### Scenario: The content service is unreachable
- **WHEN** a capture carrying audio cannot be delivered
- **THEN** it is queued and delivered later, exactly as any other capture is

#### Scenario: Audio remains optional
- **WHEN** the operator sends a capture without recording any audio
- **THEN** it is sent exactly as captures have always been sent

