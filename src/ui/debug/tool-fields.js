import {
  createDebugCatalogOptions,
  visitDebugFields,
  collectDebugConfiguration,
} from '../../features/debug/tool-ui-rules.js';

function createDebugField(ports, key, value, type = 'text') {
  const fieldWrapper = ports.document.createElement('div');
  fieldWrapper.style.cssText = `display: flex; align-items: center; gap: 5px; justify-content: space-between;`;

  const label = ports.document.createElement('label');
  label.textContent = key;
  label.style.cssText = 'font-size: 0.8em; color: #aaa; flex-shrink: 0;';

  let input;
  if (type === 'checkbox') {
    input = ports.document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!value;
    input.style.cssText = 'margin: 0; transform: scale(0.9);';
  } else {
    input = ports.document.createElement('input');
    input.type = type;
    input.value = value;
    input.style.cssText =
      'background: #333; color: #fff; border: 1px solid #555; border-radius: 4px; padding: 5px; width: 60%;';
  }
  input.id = `debug-prop-${key}`;

  fieldWrapper.appendChild(label);
  fieldWrapper.appendChild(input);
  return fieldWrapper;
}

export function fillDebugSelect(ports, id, definitions, monster = false) {
  const select = ports.document.getElementById(id);
  createDebugCatalogOptions(definitions, monster).forEach((option) => {
    const element = ports.document.createElement('option');
    element.value = option.value;
    element.textContent = option.text;
    select.appendChild(element);
  });
}

export function renderDebugPropertyEditor(ports, Type, id) {
  const container = ports.document.getElementById(id);
  container.innerHTML = '';
  if (!Type) return;
  const render = () => {
    const instance = new Type({});
    visitDebugFields(instance, ports, (key, readValue, type) =>
      container.appendChild(createDebugField(ports, key, readValue(), type)),
    );
  };
  return ports.preservePreview ? ports.preservePreview(render) : render();
}

export function readDebugConfiguration(ports, id) {
  return collectDebugConfiguration((consume) => {
    const inputs = ports.document.querySelectorAll(`#${id} input`);
    inputs.forEach((input) => {
      if (ports.omitBlankNumeric && input.type === 'number' && !input.value.trim()) return;
      const key = input.id.replace('debug-prop-', '');
      consume(
        key,
        () => input.type,
        () => input.checked,
        () => input.value,
      );
    });
  });
}
