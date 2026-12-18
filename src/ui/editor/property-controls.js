import { createPropertyField, appendPropertyOption } from './property-fields.js';

/** Same text-valued choice control, whether stored directly or in custom data. */
export function createTextChoiceField(session, key, choices, isCustom = true) {
  const { target, ports } = session;
  const read = () => (isCustom ? target.自定义数据.get(key) : target[key]);
  const row = createPropertyField(session, key, read(), target, isCustom);
  const select = ports.document.createElement('select');
  choices.forEach((choice) => {
    appendPropertyOption(ports, select, (option) => {
      option.value = choice;
      option.textContent = choice;
      if (choice === read()) option.selected = true;
    });
  });
  select.dataset.key = key;
  if (isCustom) select.dataset.isCustom = 'true';
  row.replaceChild(select, row.querySelector('input'));
  select.style.marginLeft = 'auto';
  return { row, select };
}

export function appendTextChoiceField(session, key, choices, isCustom = true) {
  const { row, select } = createTextChoiceField(session, key, choices, isCustom);
  session.view.content.appendChild(row);
  return select;
}
