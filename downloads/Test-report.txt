# PaintPlus 1.0.11 validation

The release source is recorded in the versioned packaging integrity report. The test tools use real canvas pixels and application processes.

## Local checks

- All 162 core tests passed. The core suite exercises raster editing, source alpha, resampling, selection geometry, history, text, file resources and lettering.
- All 186 browser workflows passed with no skips or retries. Browser tests cover the editor in Chromium. The release-specific cases in tests/ui/release-11.spec.mjs include a red-to-blue background change with a half-alpha green edge. With a 20 × 20 source resized to 12 × 12, confirmation preserves the selected composite and leaves alpha 128. Changing the background to blue yields RGBA (0, 128, 127, 255). The same fixture run with the 1.0.10 editor modules from 2e3bdf5 instead stored an opaque (127, 128, 0, 255) pixel that stayed unchanged over blue. This deterministic fixture isolates post-inference compositing. The offline model runs separately in packaged QA.
- Other release cases cover group naming and file input, first-insertion transparency, palette buttons, preset font sizes, mixed-size text, mirrored tails, the compact ribbon, scrolled paste expansion, stationary canvas preview and direct transforms. The palette test writes the tenth custom slot, checks primary and secondary paint choices and verifies exact Off-white and Chr Key RGB values.
- The packaged Linux app ran from a copied installation in a path containing spaces and Unicode. It reported no renderer errors or external HTTP requests. The screenshots in docs/screenshots/packaged-linux.png and docs/screenshots/shape-shortcuts.png show the standard and expanded tool grids. A separate restart with the same profile confirmed that both pinned shapes returned.
- The original sample atlas remains unchanged. Its SHA-256 is `7fe1521b8a7e806edc23ed2d29e84404c39268e34be3793ac03808f5ed29053e`.

## Desktop file checks

tools/file-open-qa.mjs opens the packaged editor with a temporary profile. It uses separate import and save folders, saves a grouped project with a red raster and a blue editable object, checks numbered saves and overwrites a PNG with changed pixels. The normal open test supplies the selected file through the native dialog response. Two additional processes receive actual project and PNG file paths. Assertions check the display canvas, layer names, object data and PNG filename. The Windows job checks the registered shell commands. These tests exercise executable launches without clicking through Explorer or changing the default PNG viewer.

## Windows release checks

[GitHub Actions run 49157749374](https://github.com/RicFlairIsMyGrandad/MS-Paint-v2-high-effort-/actions/runs/49157749374) tested application revision `bfd150eab5f0fa48d96b07c9161f611ab62254d3` on Windows Server 2022 and 2025. Each runner passed 162 core tests and 186 UI tests. Both installed the release candidate, opened the image and project fixtures in the installed app, checked the shell registrations and shortcuts, ran the portable build and verified that uninstall preserved the project.

The 104,541,823-byte installer `PaintPlus-Setup-1.0.11-x64.exe` has SHA-256 `2943c27121da5d7fb9bef1ad25a81a40f6e5f79e19a042895ac9d3a08394ed2a`. The [evidence summary](windows-test-evidence.json) identifies the tested binaries and links to the run. The [package integrity report](packaging-integrity-1.0.11.json) covers the Setup and portable payloads.

[Windows screenshot](screenshots/packaged-windows.png) · [Full ribbon with two shape shortcuts](screenshots/shape-shortcuts.png) · [Shape chooser](screenshots/shape-picker.png)

## Scope

The installer is unsigned. Hosted checks do not establish SmartScreen reputation, behavior on a specific home PC, or compatibility with every installed font, monitor scale or third-party file association.
