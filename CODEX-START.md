# Create the Narrator repository and integrate it into WebOS

Use the contents of this directory as the root of a new, independent GitHub repository under the user's account. The suggested name is `CC-David-CC/webos-narrator`. Register one submodule at `apps/narrator` in the user's existing WebOS assembly. The app ID is `narrator` and its source entry is `app.mjs`.

1. Read the target assembly’s `AGENTS.md` and `START-HERE.md`. Inspect the working trees and existing remotes in the assembly and `platform/desktop`. Follow the checkout’s branch and repository-visibility conventions. Preserve existing work in each repository.
2. At the root of this extracted app, run `npm run verify` and `npm test`. Start it with `npm start` and test the checked-in browser workflow. All runtime assets are already here. Track the binaries as ordinary Git files. Keep the model, WASM, lock, source notices and inventories together so a normal clone runs offline.
3. Create or identify the intended GitHub remote for this new app, commit the verified tree from the directory containing `app.mjs`, and push that app commit. In the assembly, use `git submodule add <app-repository-url> apps/narrator` and select that exact commit. If the intended component is already present, update its pin. Keep the app's source ownership in the independent repository.
4. From the root of the WebOS assembly, check and apply each registration change once. The desktop owns the first patch and the assembly owns the second. If the checkout has moved, implement the equivalent changes against its current contracts. In particular, the patches include ordinary context around long lines of the existing desktop module.

```sh
patch_dir="$PWD/apps/narrator/integration"
git -C platform/desktop apply --check "$patch_dir/desktop.patch"
git apply --check "$patch_dir/webos.patch"
git -C platform/desktop apply "$patch_dir/desktop.patch"
git apply "$patch_dir/webos.patch"
```

5. Build the viewer using the checkout's usual profile and its verified WordCraft artifact. At the reference revision the entry is `node scripts/build_viewer.mjs --output NEW_EXTERNAL_DIRECTORY --wordcraft-site VERIFIED_ENGINE_SITE` plus the component flags already selected by that checkout. The changes register **Audio Tools → Narrator**, associate `.narration` with it, and expose `host.tools.loadNarrator()` to other WebOS apps. The assembly packages one versioned runtime and serves the offline entry from that same directory.
6. Open Narrator from the newly built desktop. Sign in using the normal local test account, save and reopen a `.narration` file from Files, change voice and save again, and export playable MP3 and WAV. From another mounted app, exercise `host.tools.loadNarrator()` with the README example. Open **Offline edition**, wait for its ready indicator, stop the local server, then reopen the identical URL and render new text. Report which checks used a real account and which used a fixture.
7. Commit the desktop-owned registration in the desktop checkout. Record its commit and the Narrator submodule pin in the assembly, including `.gitmodules` and the assembly registration. Report those commit IDs, the new app repository URL and the actual local verification results. Creating the app repository and integrating the local checkout are the requested scope. A production deployment is a separate action.

## Reference versions

The included patches were checked against public WebOS assembly `3f541eb6e5561a56ed57a5a393088253d670c42f` and desktop `d09cff3289e1f29156c7d12aa69793ff328d8421`. The loader and mount contract were exercised from runtime `f461ab03bdf6595ac76927b427f9e8f130353e51`. The account storage client was checked at `068ef3b586caa5b1a1057200886e43b226792041`.

The packaged browser app passed offline reopen, generation, export, stop and restart. The actual reference asset builder's registration routine and public app loader were also exercised against a disposable account Files fixture. A signed-in desktop check in the user's checkout is the remaining integration verification.
