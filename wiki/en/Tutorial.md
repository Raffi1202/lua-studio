# Tutorial (first steps)

Lua-Studio has a guided tour with 4 steps (from 0.18.0), matching the four steps of the operation. It starts by itself on the first start and at any time via **Help → Tutorial …**. **Skip** or **Esc** stops it, the arrow keys page through. For the tour Lua-Studio creates a practice model «Tutorial» and asks at the end whether to delete it. Your own models stay untouched.

## 1. Model

Welcome to Lua-Studio! In four steps you set up on the PC what your Lua shows on the radio. Step 1 «Model»: your models are listed here. «+ New model» creates one; for the tutorial Lua-Studio now creates a practice model «Tutorial». Press Esc or «Skip» to stop at any time.

![Model](../bilder/tutorial-en-1.png)

## 2. Preset

Step 2 «Preset»: each picture shows a preset as the Lua draws it on the radio. Click a picture, then «Next».

![Preset](../bilder/tutorial-en-2.png)

## 3. Adjust

Step 3 «Adjust»: drag a value onto another place and the two swap. Or click a place and choose a value on the right. Limits and settings are in the tab «Limits and settings», in the same order as in the radio menu.

![Adjust](../bilder/tutorial-en-3.png)

## 4. To the radio

Step 4 «To the radio»: the big button at the bottom right saves to the radio, without a radio to the SD card. The message line then says in one sentence what happened.

![To the radio](../bilder/tutorial-en-4.png)

## One layout for all models

With **Help → Advanced (pro functions)**, choose **All models (default)** at «Applies to» in step 4. Lua-Studio then writes `Standard.<lua>.lua`; the Lua uses it for every model without its own studio file. Order: choice in the widget menu «Studio layout» → the model's file → default → built-in display. Changes on the radio stay per model. A default project without a model: **+ New model → Default for all models** (with «Advanced»). Needs a new version of the Lua (Lua-Studio warns).

## Undo and redo

Every change to the layout can be taken back: swapping values, with «Advanced» also moving, resizing, adding, deleting, display, title, colour, limits, applying a template, arranging. Buttons **↶ Undo** and **↷ Redo** in step 3 (the tooltip says what is taken back), keys **Cmd/Ctrl+Z** and **Shift+Cmd/Ctrl+Z** or **Ctrl+Y**, on the Mac also in the **Edit** menu. One drag is one step. The history is kept per model (up to 100 steps) and stays after a transfer until Lua-Studio is closed.

## New version notice

On start Lua-Studio asks GitHub at most once a day whether there is a newer version. If so, a bar at the top links to the release page. Lua-Studio downloads and installs nothing itself. Only the normal request to api.github.com is sent, no personal data. Without internet it stays silent. To switch it off: **Help → Check for updates**.
