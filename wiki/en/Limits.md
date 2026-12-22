🇬🇧 [English](../en/Limits.md) · 🇩🇪 [Deutsch](../de/Grenzwerte.md)

# Limits & «also when motor off»

- **Completely silent only with «Off».** An entry with both levels empty never switches an alarm off: the radio then uses the factory limit.
- **Always sound, no tick box:** error codes and shutdown reasons (ECU, ESC, governor).
- «also when motor off» appears only for Luas that support it; if the Lua on the radio does not know it yet, the alarm still sounds there.

Since 0.18.0 limits and settings are in step 3 under the tab **Limits and settings**, in groups in the order of the radio menu, with the limit table open.

- **Limits** apply per value for the whole model, no matter in which box the value is. The table shows the factory limits that apply in the Lua with your settings (battery type, cell count); they change with them. Only what you change yourself is saved and transferred (from 0.18.1). An empty field switches that level off; if **both** are empty, the radio uses the factory limit (completely off only with **Off**). **Off** switches an alarm off completely. For own sensors «Alarm when» must be chosen, and with «below» the alarm must be lower than the warning (with «above» higher) – otherwise the studio does not transfer.
- **Limit of 0 or less** (Electric, Jet, DLG, Gas Engine): if a limit is 0 or less in the Lua, it would not apply there. The field turns red and the transfer is blocked. Way out: clear the field (that level is then off; if both are empty, the factory limit applies) or choose **Off**.
- **Older Luas on the radio** (Glider before 0.11.1, Gas Engine ECU before 1.18.1, Carb before 0.18.1): they do not know the cell limits per battery type yet. The studio therefore writes cell limits and bar range into the file, so the table is right there too. The message line names the newer version; best update the Lua on the radio. If the version is unknown, update Lua-Studio and the Luas together.
- **Also with motor off** (from 0.4.1, only for Luas that support it): ticked (default), the alarm also sounds while the motor switch (e.g. SF) is off. Untick it and this alarm stays silent while the motor is off; the Studio then shows a yellow band listing all such alarms. «all» ticks or unticks every alarm. Error codes and shutdown reasons always sound and have no tick box. If the Lua on the radio does not know this setting yet, the alarm still sounds there; the band says so.
- **Adjust values** (only under «Advanced»): factor, offset, unit and decimals of a value, e.g. RPM ÷ 2. Applies everywhere, also to the limits.
- **Settings** of the Lua, e.g. battery and capacity.
- **Take over from another model** copies everything from another model. **Template** (only under «Advanced»): load «Lua default» or an own template; **Save as template**.

Everything is saved on the PC automatically.

---
[← Home](../Home.md) | [Previous](Layout.md) | [Next →](Symbols.md)
