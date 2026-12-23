# Release checklist

Codex Tabs targets VS Code, Cursor and Grok Build on Windows, Linux and macOS. Publish a single universal VSIX without a target platform. The ID local-tools.grok-build-codex-tabs is for private installation. The public package uses saeidtf.grok-build-codex-tabs with the display name Codex Tabs — History & Usage. Confirm ownership in each registry before uploading. The author is Saeed Taherifard and the license is MIT. The package is unsigned and has no runtime npm dependencies.

## Marketplace submission

The public ID in both registries is `saeidtf.grok-build-codex-tabs`. Increment the version before uploading changes. Use Update for the existing extension in [Visual Studio Marketplace](https://marketplace.visualstudio.com/manage/publishers/saeidtf) and submit the same file to [Open VSX](https://open-vsx.org/publish). Verify the [Microsoft listing](https://marketplace.visualstudio.com/items?itemName=saeidtf.grok-build-codex-tabs), [Open VSX dashboard](https://open-vsx.org/user-settings/extensions/saeidtf/grok-build-codex-tabs) and [Open VSX metadata](https://open-vsx.org/api/saeidtf/grok-build-codex-tabs). Confirm the universal target, GitHub links, version and checksum of both downloads.

## Make a build

Use Node 24, Python 3 and the official @vscode/vsce CLI. The tested tool version is 3.9.1. You can point VSCE at a temporary installation. The following commands run from the source directory.

```sh
tool_dir="$(mktemp -d)"
npm install --prefix "$tool_dir" --ignore-scripts --no-audit --no-fund @vscode/vsce@3.9.1
export VSCE="$tool_dir/node_modules/.bin/vsce"
npm run check
python3 package.py
```

The standard build defaults to manual usage and disabled title writes. The personal build from `python3 package.py --local` uses preapproved automatic quota checks and titles. Never distribute the personal build. Install just one build per editor profile. Both contribute the same commands and view IDs.

## Before distribution

1. Confirm the publisher identity in [Visual Studio Marketplace](https://marketplace.visualstudio.com/manage) and the namespace in [Open VSX](https://open-vsx.org/publish). The public package includes LICENSE.txt. The homepage and repository must point to [GitHub](https://github.com/saeidtf/grok-build-codex-tabs).
2. Keep private information out of screenshots. Use disposable chats and an empty sample project. Do not include an active account, real titles, account identifiers, absolute user paths or a settings backup.
3. Re-run the editor test under an isolated CODEX_HOME with two test threads named orchid-seed, separate user data and extension roots. The fixture writes only to that disposable index. Check opening by click and context menu, scope, pins, search, new chat submission, title transitions, usage reset, failure states, and existing settings. Recheck after each update to the official extension.
4. Run `python3 package.py --publisher YOUR_VERIFIED_ID`. Check the generated manifest, the two guides, changelog, privacy notice and icon. The script runs unit tests and validates the package allowlist. It never uploads anything. Review the final unsigned VSIX and confirm current marketplace requirements with the [official publishing guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension).
5. Installation and publishing are separate. Do not put a personal access token or publisher credentials into the source or package.
