🇬🇧 [English](../en/Models.md) · 🇩🇪 [Deutsch](../de/Modelle.md)

# Setting up models

Here you set up per model what the Lua shows on the radio: boxes, limits and settings. This works for the Luas with studio support (Electric, Heli, Jet, Glider, Gas Engine ECU, Gas Engine Carb and DLG; until 21 Nov 2026 called Elektro, Heli RF, Segler, Motoren ECU and Motoren Vergaser). With DLG (discus launch glider, from 0.12.0) the studio view applies to the FLIGHT page only; DLG draws the header bar with the message line on top and the page buttons FLIGHT / F3K / LAUNCHES at the bottom itself, the F3K and LAUNCHES pages stay fixed. DLG has no motor switch, «also when motor off» has no effect there. Templates: «Original (like the Lua)», «Current look» and «F3K contest». The radio does not recalculate anything; it only reads the finished, checked file.

## The four steps (from 0.18.0)

The step bar at the top reads **1 Model, 2 Preset, 3 Adjust, 4 To the radio**. At the bottom right is the green main button («Next: …», in step 4 «To the radio», without a radio «Save to SD card»). Above it the message line shows notes, warnings and errors in one sentence instead of pop-up windows. Questions appear as their own dialog like in the Luas (title, one sentence, Cancel on the left, Yes on the right; Esc = Cancel).

1. **Model:** the list «My models» (green dot = on the radio, circle = prepared only) and two entry points: **Set up with the radio** (connect, then the radio's models are listed on the left) and **Prepare without a radio**. **+ New model** creates a model.
2. **Preset:** the Lua's presets as pictures with a short description. Click one, then «Next».
3. **Adjust:** swap values (see «Layout»), tabs **Look** and **Limits and settings**.
4. **To the radio:** transfer, see below.

The **pill** at the top right shows the radio connection (see «Connect the radio»). **Radio live** is a button at the top. Pro functions (free placing, templates, size guard etc.) only exist with **Help → Advanced (pro functions)**.

## Load models

1. Load the model once on the radio so the Lua writes its info file (model name, window sizes, sensors).
2. Connect the radio via the pill: Lua-Studio loads its models by itself and shows them in step 1 on the left under **My models**. Without a radio the prepared models are listed there.
3. Click the model in the list. Advanced: choose another source on the left under **Models from** (**SD drive**, radio in drive/storage mode, or **Folder** with an export), then **Load models**.

## Radio quick test

Before a transfer to a connected radio the studio asks whether the radio should load the model afterwards; while RF is on it does not load it (from 0.18.1). Afterwards it checks by itself after a few seconds, once the radio has reloaded the model. With a connected radio you can press **Radio quick test** in step 4 at any time (not available for SD drive and folder). It reads the Lua's info file and the radio's Lua log and reports:

- whether the Lua loaded the studio file and whether it found invalid fields;
- whether the Lua supports the format and found sensors;
- notable log lines, e.g. Lua errors, instruction limit, memory or missing symbols;
- whether the radio shows the changed view at all (otherwise you will see no change there).

If it says «Info file not rewritten since the transfer», switch the model on the radio once and test again.

## Size guard

The size guard is a pro function (only visible with «Advanced»). It shows file, elements, tables, estimated Lua memory when loading, boxes, graphs, lists, decoration, symbols and bitmap memory, each with a traffic light. A **red** line blocks the transfer; the message line states the reason.

## Transfer

1. Step 4 «To the radio», then the green button **To the radio**.
2. The studio checks the file, backs up the old file on the PC, writes the new one, reads it back and compares. With a connected radio it reloads the model; otherwise switch the model on the radio once.
3. If you changed something in the widget menu on the radio, the studio shows the changes and takes them over when the box is ticked. Without the tick they keep applying on the radio on top of the new file.
4. If you only changed a view the Lua does not show on the radio right now (e.g. compact while the radio shows full screen), the studio asks before transferring.
5. If two models have names that differ only in upper/lower case, the studio blocks the transfer (they would share the file): rename one model.

Backups are in the Lua-Studio user folder under `Studio/sicherungen` (Mac: `~/Library/Application Support/Lua-Studio`, Windows: `%APPDATA%\Lua-Studio`).

---
[← Home](../Home.md) | [Previous](Connect-radio.md) | [Next →](Prepare-without-radio.md)
