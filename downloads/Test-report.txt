# PaintPlus 1.0.14 validation

The release source is recorded in the versioned packaging integrity report. The test tools use real canvas pixels and application processes.

## Local checks

- All 162 core tests passed. The core suite exercises raster editing, source alpha, resampling, selection geometry, history, text, file resources and lettering.
- All 195 browser workflows passed with no skips or retries. Browser tests cover the editor in Chromium. The release-specific cases in tests/ui/release-11.spec.mjs include a red-to-blue background change with a half-alpha green edge. With a 20 × 20 source resized to 12 × 12, confirmation preserves the selected composite and leaves alpha 128. Changing the background to blue yields RGBA (0, 128, 127, 255). The same fixture run with the 1.0.10 editor modules from 2e3bdf5 instead stored an opaque (127, 128, 0, 255) pixel that stayed unchanged over blue. This deterministic fixture isolates post-inference compositing. The offline model runs separately in packaged QA.
- Other release cases cover group naming and file input, first-insertion transparency, palette buttons, preset font sizes, mixed-size text, mirrored tails, the compact ribbon, scrolled paste expansion, stationary canvas preview and direct transforms. The palette test writes the tenth custom slot, checks primary and secondary paint choices and verifies exact Off-white and Chr Key RGB values.
- The packaged Linux app ran from a copied installation in a path containing spaces and Unicode. It reported no renderer errors or external HTTP requests. The screenshots in docs/screenshots/packaged-linux.png and docs/screenshots/shape-shortcuts.png show the standard and expanded tool grids. A separate restart with the same profile confirmed that both pinned shapes returned.
- The original sample atlas remains unchanged. Its SHA-256 is `7fe1521b8a7e806edc23ed2d29e84404c39268e34be3793ac03808f5ed29053e`.

## Editor regression cases for 1.0.14

The four cases in `tests/ui/release-14.spec.mjs` exercise font selection by mouse, typing before and after a choice, repeated selection of the same font, Escape, wheel routing across the editor and toolbar, and the alignment of the five number controls. A drag test halves the panel width and checks the six button positions, five-row viewport, ten entries, Shift shortcuts, saved width, minimum width and double-click reset.

The packaged app check drags the divider, scrolls the compact list, types with the font menu open, scrolls from the tab bar and chooses PaintPlus Lora. It checks the resulting text and the font of its final run. [Windows screenshot](screenshots/packaged-windows-compact.png)

## Editor regression cases from 1.0.12

- The hard-mask test uses mouse events to resize a 128 × 128 circle to 64 × 64 on solid red paper. It compares all composite pixels before and after clicking away and checks the colours again over blue. Using the original 1.0.11 Lanczos routine, 388 pixels had fractional coverage and 124 were more than one pixel beyond the ideal radius. The new hard-mask fixture has zero stray pixels. A separate test runs actual bundled model inference, shrinks its 256 × 256 result to 111 × 111 and checks that confirmation preserves the visible image and the binary mask.
- The [tail comparison](screenshots/mirrored-tails.png) is a canvas screenshot from the packaged application. The test compares the alpha mask below the body pixel by pixel against the horizontal reflection, checks the body position and flips back to check the original pixels.
- Keyboard and pointer tests type 40 and 60, change the font, type in the same line and across Enter, click the drawn rows and type after a handle drag. Wand tests hold the plus button, check that the mask expands, release it and reduce the tolerance to restore the original area.

## Red-to-blue comparison

I ran the same canvas operations against the editor modules from 1.0.11 (`24a8afb`) and 1.0.12 (`ca2cfcf`). The 100 × 100 document used a white Color 2 key. I painted solid red on the active layer and inserted a 128 × 128 transparent canvas with a solid RGB (50, 155, 90) disk of radius 40 centred at (63.5, 63.5). I marked the object as an AI cutout, set its size to 64 × 64 at (18, 18), compared the composite before and after confirmation, then used exact flood fill at (0, 0) to replace red with blue on the original layer.

| Surface | 1.0.11 pixels outside the two expected colours | 1.0.12 |
| --- | ---: | ---: |
| Opaque upper layer | 520 | 0 |
| Opaque base paper | 388 | 0 |

In both builds the selected and confirmed composites matched while the background was red. In 1.0.11 on the upper layer, the red background was blended into the resized pixels during confirmation. The fill could no longer match all of those pixels, and some faint outer bands blocked it from reaching enclosed red pixels. Every unexpected pixel in that case had a red component greater than the subject's red value of 50. On base paper the former separate layer avoided red contamination, but the resampler still introduced partial coverage outside the silhouette. This comparison uses a known hard mask to isolate the resize and confirmation steps. It does not evaluate the accuracy of the model on an individual photograph.

## Desktop file checks

tools/file-open-qa.mjs opens the packaged editor with a temporary profile. It uses separate import and save folders, saves a grouped project with a red raster and a blue editable object, checks numbered saves and overwrites a PNG with changed pixels. The normal open test supplies the selected file through the native dialog response. Two additional processes receive actual project and PNG file paths. Assertions check the display canvas, layer names, object data and PNG filename. The PNG process saves a numbered copy beside the opened PNG. A subsequent process verifies that saves return to the stored output directory, then drops a real image through a DataTransfer and checks independent folder and name settings. The Windows job checks the registered shell commands. These tests exercise executable launches without clicking through Explorer or changing the default PNG viewer.

## Installer checks

Installers before 1.0.13 extracted files directly into the application directory. If Windows denied access to PaintPlus.exe, Setup could have already replaced both licence files. An active editor is one way to cause this. Permissions and other file locks can produce a similar message.

The new installer checks the files it is about to replace with non-truncating write handles. The generated list covers all 76 packaged files and the uninstaller. A retry restarts the checks. The installer cannot bypass a folder permission restriction.

The upgrade test in tools/upgrade-windows-qa.ps1 starts with the published 1.0.13 installer and a copy of SpeechExample.paintplus. It opens the installed editor, checks that a blocked silent upgrade returns 32 and compares the installed executable, application archive and first licence file with their original state. The interactive test checks the Retry prompt, closes the old editor normally, holds a second lock on app.asar, retries, releases the lock and finishes the wizard. It checks the new executable version and the original project checksum before a silent reinstall.

## Windows release checks

[GitHub Actions run 49349253082](https://github.com/RicFlairIsMyGrandad/MS-Paint-v2-high-effort-/actions/runs/49349253082) tested application revision `332c52061d9d64451b1a9756f8596fdaec56f93c` on Windows Server 2022 and 2025. Each runner passed 162 core tests and 195 UI tests. Both installed the release candidate, opened the image and project fixtures in the installed app, checked the shell registrations and shortcuts, ran the portable build and verified that uninstall preserved the project.

The 104,546,827-byte installer `PaintPlus-Setup-1.0.14-x64.exe` has SHA-256 `136812ec246a85ea5727fbbadc2c1167d350e7e851335bc8563b9d5c74eeb186`. The [evidence summary](windows-test-evidence.json) identifies the tested binaries and links to the run. The [package integrity report](packaging-integrity-1.0.14.json) covers the Setup and portable payloads.

[Windows screenshot](screenshots/packaged-windows.png) · [Full ribbon with two shape shortcuts](screenshots/shape-shortcuts.png) · [Shape chooser](screenshots/shape-picker.png)

## Scope

The installer is unsigned. Hosted checks do not establish SmartScreen reputation, behavior on a specific home PC, or compatibility with every installed font, monitor scale or third-party file association.
