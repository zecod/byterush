# Byterush branding

**Name:** Byterush, bytes + rush, i.e. download speed. Chosen after checking npm (free), GitHub
(no download-manager projects) and the web (no same-name software). See `names.md` for the first
shortlist; "Velto" was dropped because an existing segmented download manager is called *Velox*.
In text it is "Byterush"; the wordmark beside the logo is lower case.

**Mark:** three download lanes side by side that together make one arrow pointing down. One flat
shape on a 64-unit grid, so it works in a single colour. On the app icon it is ink on orange.

## Files

- `icon.svg`: app icon, ink on an orange tile (source for all app and extension icons)
- `icon-dark.svg`: orange on an ink tile, for orange backgrounds
- `icon-32.svg`, `icon-16.svg`: pixel-fitted versions for those sizes (tray, toolbar, favicon)
- `mark.svg`: the mark only, in `currentColor`
- `icon-1024.png`: rendered source for `npx tauri icon branding/icon-1024.png`
- `codex-original/`: the first concept, before the current mark

## Colours

| role | light | dark |
|---|---|---|
| downloading, the brand | `#FF5314` | `#FF5314` |
| done | `#4A3FE0` | `#8B83FF` |
| errors only | `#C4261D` | `#FF7A6E` |
| ground | `#FBFAF7` | `#15120F` |
| cards | `#FFFFFF` | `#1B1714` |
| text | `#15120F` | `#F6F3EC` |
| quieter text | `#5C564E` | `#B9B3A8` |
| pencil lines | `#26221E` | `#CFC8BB` |

Text on orange is always ink (`#15120F`), never white: white on this orange is too faint to read.

## Drawing

A pencil drawing on paper, chalk on ink in the dark: a server sends a file through four pipes side
by side, orange parts run through them, and they arrive as one indigo file. Cards have a pencilled
edge, and everything that fills up (progress, the parts of a file, a disk) is a pipe. The drawings
are code: `art/scenes.ts`, written to `src/assets` and `extension/art` by
`node branding/art/render.mjs`. `art/pencil.ts` is the same file as `lib/pencil.ts` in
byterush-frontend, which draws the website.

## Type

**Archivo** (SIL Open Font License), one variable file for everything. Headlines: weight 700 to 750 at
normal width, letter spacing -0.04em. Wordmark: weight 800, width 112 %. Running text: 400 to 650 at
normal width. Numbers use the tabular figures, so they don't jump while they count.

Labels are plain sentences ("Catch downloads", "No speed cap"), not all lower case.
