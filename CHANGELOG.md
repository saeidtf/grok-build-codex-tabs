# Changes

## 1.4.4

- Restore Shared Chat tabs after a window reload. Each tab reloads its title and saved messages using the original conversation ID.
- Show a 25-second English demo of editor tabs, project search, Shared Chat and usage in the README.

## 1.4.3

- Install one package on Windows, Linux and macOS, with support for the bundled x64 and ARM64 Codex clients.
- Read local history using the editor’s SQLite module and filter Windows projects by drive and folder.
- Detect active conversations on all three platforms to open Shared Chat and queue messages. Sending remains disabled when the active Codex process cannot be verified.
- Link the extension homepage and source repository to GitHub.

## 1.4.2

- Put weekly quota first, keep the percentage visible during refresh and show a local countdown instead of the reset date.
- Show a gift icon with the available reset credit count reported by Codex. The extension never redeems credits.
- Recover missing weekly data from the matching Codex snapshot and retry a failed automatic check once after a minute in a focused window.

## 1.4.1

- Prevent empty Markdown headings from freezing Shared Chat.
- Keep selected text and the reading position when loading older messages, including when the last page hides the button.
- Show replies promptly in visible background tabs and keep pagination requests made during a refresh. Only reads are repeated, never sends.
- Avoid canceled Switch Input commands during editor shutdown.

## 1.4.0

- Cache local history and writer checks, and group repeated tab title updates. Sending still checks the writer again.
- Share a Codex client across Shared Chat tabs in the same window and adjust refresh intervals to conversation activity and window focus.
- Show basic Markdown, copyable code blocks and a connection indicator. Refresh manually or load older messages in batches of 20, up to 200 turns.
- Report connection and queue problems in the Codex Tabs output channel.

## 1.3.9

- Switch between the official Codex editor and Shared Chat from the editor toolbar or status bar. Keep the same local conversation and leave each draft in its own tab.

## 1.3.8

- Mark Shared Chat with a blue flag and show the last saved model, reasoning effort and permissions in the composer. The original Codex session controls these settings.
- Move predictions into the gear menu and add a local file path picker.

- In Shared Chat, Enter sends the message and Shift+Enter inserts a new line. Command+Enter and Ctrl+Enter still send.

## 1.3.7

- Add opt-in native predictions to Shared Chat. Tab accepts an available prediction and Escape dismisses it.
- Disable the control when the bundled Codex client reports the method is unsupported. No independent prediction model runs.

## 1.3.6

- Remove Codex Tabs message predictions, automatic requests, model selection and suggestion controls. Shared Chat leaves Tab and Escape to the editor.
- Keep official Codex input behavior unchanged.

## 1.3.5

- Preview a suggested message in the empty Shared Chat field. Tab inserts an editable draft and Escape dismisses it.
- Add Open Shared Chat to the suggestion menu and show copy feedback directly on the native tab’s status bar.

## 1.3.4

- Move Suggest next to Codex Tabs on the right side of the status bar.

## 1.3.3

- Keep keyboard focus where you left it when Shared Chat receives a send result.
- Wait for the editor window to regain focus before restoring shared chats.

## 1.3.2

- Open externally active conversations in a shared tab from history, search, thread ID and restored native tabs.

## 1.3.1

- Show incoming Codex app messages in shared chats and distinguish pending replies from confirmed interruptions.

## 1.3.0

- Open Shared Chat displays recent text and queues messages in a conversation already open in local Codex.

## 1.2.0

- Suggest a next message from a completed local exchange with a selectable Codex model.
- Copy a reviewed draft from the status bar. Optional automatic suggestions stop on tab change.

## 1.1.0

- Browse local conversations from a persistent Codex History section in Explorer.
- Open a selected chat in its own tab or beside the current file. Pin chats, filter by project and copy thread IDs.
- Follow chat titles in the editor and preserve existing custom labels.
- Show remaining quota, reset times and a manual refresh action.
- Add privacy controls, a Persian guide and an English guide.

## 1.0.0

- Open a previous chat from Quick Pick or by ID using the official Codex editor.
