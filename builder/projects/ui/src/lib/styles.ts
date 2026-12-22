/** Farben und Abstände kommen aus den Variablen der Suite (--fs-…); die Ersatzwerte sind dieselben Zahlen. */
export const CARD_STYLES = `
  h2 { font-size: 18px; font-weight: 600; margin: 0 0 4px; color: var(--fs-text-primary, #1B2844); }
  h2.gap { margin-bottom: 14px; }
  .hint { margin: 0 0 14px; color: var(--fs-text-secondary, #5A7292); font-size: 14px; }
  .cards { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); }
  .cards.wide { grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); }
  .card { display: flex; flex-direction: column; gap: 8px; justify-content: space-between; padding: 10px; font: inherit; color: var(--fs-text-primary, #1B2844); text-align: center; background: var(--fs-bg-card, #fff); border: 2px solid transparent; border-radius: var(--fs-radius-md, 8px); box-shadow: 0 1px 3px rgba(27, 40, 68, .16); cursor: pointer; }
  .card:hover { border-color: var(--fs-text-muted, #9AB0CA); } .card.on { border-color: var(--fs-brand, #2563EB); background: var(--fs-primary-soft, #EDF1F7); }
  .pic { height: 104px; display: grid; place-items: center; } .pic lb-tile { height: 104px; max-width: 100%; } .plus { font-size: 54px; line-height: 1; color: var(--fs-text-secondary, #5A7292); }
  .name { font-weight: 500; font-size: 14px; }
  button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid var(--fs-brand-hover, #5FA0F8); outline-offset: 2px; }
  fieldset { border: 0; padding: 0; margin: 0 0 18px; } legend { padding: 0; margin-bottom: 6px; font-weight: 500; font-size: 14px; }
  h3 { font-size: 15px; font-weight: 600; margin: 22px 0 10px; padding-top: 12px; border-top: 1px solid var(--fs-border, #d9d9d9); }
  .group { display: flex; flex-wrap: wrap; gap: 0 14px; } .group fieldset { flex: 1 0 100%; min-width: 0; } .group .compact { flex: 0 0 125px; margin-bottom: 12px; } select { font: inherit; font-size: 14px; width: 100%; padding: 8px 6px; color: inherit; background: var(--fs-field-fill, #fff); border: 1px solid var(--fs-field-border, #d9d9d9); border-radius: var(--fs-field-radius, 4px); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { font: 500 14px/1.2 inherit; font-family: inherit; padding: 9px 14px; border: 1px solid var(--fs-border, #d9d9d9); border-radius: 6px; background: var(--fs-bg-card, #fff); color: var(--fs-text-primary, #1B2844); cursor: pointer; }
  .chip:hover { border-color: var(--fs-brand, #2563EB); } .chip.on { background: var(--fs-brand, #2563EB); border-color: var(--fs-brand, #2563EB); color: #fff; }
  input { font: inherit; font-size: 14px; color: inherit; background: var(--fs-field-fill, #fff); border: 1px solid var(--fs-field-border, #d9d9d9); border-radius: var(--fs-field-radius, 4px); padding: 8px 10px; } .num input { width: 110px; } .num { font-size: 14px; }
  .note { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 14px; margin: 0 0 14px; border-radius: 8px; background: var(--fs-warning-bg, #FFFBEE); border: 1px solid var(--fs-warning-border, #ffe58f); font-size: 14px; }
`
