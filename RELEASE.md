# Release checklist

Codex Tabs targets VS Code, Cursor and Grok Build on Apple silicon running macOS. The ID local-tools.grok-build-codex-tabs is for private installation. The public package uses saeidtf.grok-build-codex-tabs with the display name Codex Tabs — History & Usage. Confirm ownership in each registry before uploading. The author is Saeed Taherifard and the license is MIT. The package is unsigned and has no runtime npm dependencies.

## Marketplace submission

The Microsoft ID for version 1.1.0 is `saeidtf.grok-build-codex-tabs`. [Manage the publisher](https://marketplace.visualstudio.com/manage/publishers/saeidtf) or [view the extension](https://marketplace.visualstudio.com/items?itemName=saeidtf.grok-build-codex-tabs). Increment the version before uploading any future changes. Keep the public VSIX unchanged when submitting the same release to Open VSX. The GitHub username and namespace must match the publisher. [Open VSX publishing guide](https://github.com/EclipseFdn/open-vsx.org/wiki/Publishing-Extensions).

## Follow up on Open VSX

The Open VSX upload of 1.1.0 is waiting on [namespace verification](https://github.com/EclipseFdn/open-vsx.org/issues/17511). After the request closes, revoke the temporary Reader role for Brian King in [Microsoft publisher settings](https://marketplace.visualstudio.com/manage/publishers/saeidtf) under Members. Verify the owner remains and the temporary reader is absent. Check the [Open VSX dashboard](https://open-vsx.org/user-settings/extensions/saeidtf/grok-build-codex-tabs) and [public extension metadata](https://open-vsx.org/api/saeidtf/grok-build-codex-tabs) before reporting availability. The existing upload may be activated by the reviewers.

## Make a build

Use Node 22, Python 3 and the official @vscode/vsce CLI. The tested tool version is 3.9.1. You can point VSCE at a temporary installation. The following commands run from the source directory.

```sh
tool_dir="$(mktemp -d)"
npm install --prefix "$tool_dir" --ignore-scripts --no-audit --no-fund @vscode/vsce@3.9.1
export VSCE="$tool_dir/node_modules/.bin/vsce"
npm run check
python3 package.py
```

The standard build defaults to manual usage and disabled title writes. The personal build from `python3 package.py --local` uses preapproved automatic quota checks and titles. Never distribute the personal build. Install just one build per editor profile. Both contribute the same commands and view IDs.

## Before distribution

1. Confirm the publisher identity in [Visual Studio Marketplace](https://marketplace.visualstudio.com/manage) and the namespace in [Open VSX](https://open-vsx.org/publish). The public package includes LICENSE.txt. A repository URL can be added when a public repository exists.
2. Keep private information out of screenshots. Use disposable chats and an empty sample project. Do not include an active account, real titles, account identifiers, absolute user paths or a settings backup.
3. Re-run the editor test under an isolated CODEX_HOME with two test threads named orchid-seed, separate user data and extension roots. The fixture writes only to that disposable index. Check opening by click and context menu, scope, pins, search, new chat submission, title transitions, usage reset, failure states, and existing settings. Recheck after each update to the official extension.
4. Run `python3 package.py --publisher YOUR_VERIFIED_ID`. Check the generated manifest, the two guides, changelog, privacy notice and icon. The script runs unit tests and validates the package allowlist. It never uploads anything. Review the final unsigned VSIX and confirm current marketplace requirements with the [official publishing guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension).
5. Installation and publishing are separate. Do not put a personal access token or publisher credentials into the source or package.
