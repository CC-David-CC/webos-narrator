# Narrator on ksu.codes

Open **Audio Tools → Narrator** on the WebOS desktop. Each screenshot shows a recording made in a new test account on the live site.

| Chromium viewport | Live workflow |
|---|---|
| [Phone, 390 × 844](phone.png) | Entered a manuscript using touch controls and saved it. Reopened the same file from a desktop session. |
| [Tablet, 820 × 1180](tablet.png) | Used the editor, recording controls and account file picker with touch input. |
| [Desktop, 1920 × 1080](desktop.png) | Created, played and saved recordings. |
| [4K, 3840 × 2160](4k.png) | Completed the same workflow in a maximized window. The editor keeps a fixed maximum reading width. |

At each size the test played both MP3 and WAV, decoded their downloaded bytes to check duration and signal, and verified the saved files in a fresh login. Opening the native manuscript through Files restored its text. The second session changed the voice to Bruno and saved the document. A separate test reopened the portable edition offline and generated and played new audio.

The phone and tablet screenshots show the scrolled recording controls. These runs used Chromium viewport and touch emulation. Physical iPad, phone audio output, and subjective voice quality still need human testing.

Tested app commit `6d35e7adf773d654a9281a44d2b141259f39ed4e` on viewer release `717b8e46d0a7b1124091de7d9144a875c4e80d1b411fcd4542e0ff8119ac6278`.
