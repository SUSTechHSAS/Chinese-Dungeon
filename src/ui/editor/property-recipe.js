import { createPropertyAddButton, sortPropertyItemPool } from './property-list-controls.js';

function createRecipeInputRow(session, recipe, pool, inputName, index, redraw) {
  const row = session.ports.document.createElement('div');
  row.style.cssText = 'display: flex; gap: 5px; align-items: center; margin-bottom: 5px;';
  const select = session.ports.document.createElement('select');
  select.className = 'recipe-input-select';
  pool.forEach((definition) => {
    const preview = new definition.类({});
    const option = session.ports.document.createElement('option');
    option.value = preview.名称;
    option.textContent = preview.名称;
    if (preview.名称 === inputName) option.selected = true;
    select.appendChild(option);
  });
  const remove = session.ports.document.createElement('button');
  remove.textContent = '×';
  remove.onclick = () => {
    recipe.输入.splice(index, 1);
    redraw();
  };
  row.appendChild(select);
  row.appendChild(remove);
  return row;
}

function appendRecipeInputs(session, container, recipe, pool) {
  const inputs = session.ports.document.createElement('div');
  inputs.id = 'recipe-inputs-container';
  container.appendChild(inputs);
  const redraw = () => {
    inputs.innerHTML = '<label>输入物品:</label>';
    recipe.输入.forEach((inputName, index) => {
      const row = createRecipeInputRow(session, recipe, pool, inputName, index, redraw);
      inputs.appendChild(row);
    });
  };
  const add = createPropertyAddButton(
    session,
    () => '+ 添加输入',
    () => {
      if (recipe.输入.length < 4) {
        recipe.输入.push(new pool[0].类({}).名称);
        redraw();
      } else
        Reflect.apply(session.ports.effects.getNotify(session.ports.actor), undefined, [
          '最多添加4个输入物品！',
          '警告',
        ]);
    },
  );
  container.appendChild(add);
  redraw();
}

function createRecipeReinforcement(session, recipe) {
  const container = session.ports.document.createElement('div');
  container.style.cssText = 'display: flex; align-items: center; margin-top: 10px;';
  const checkbox = session.ports.document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.id = 'recipe-output-reinforced';
  checkbox.checked = recipe?.输出配置?.强化 || false;
  const label = session.ports.document.createElement('label');
  label.htmlFor = 'recipe-output-reinforced';
  label.textContent = '强化输出';
  label.style.marginLeft = '5px';
  container.appendChild(checkbox);
  container.appendChild(label);
  return container;
}

function createRecipeOutput(session, recipe, pool) {
  const output = session.ports.document.createElement('div');
  output.style.marginTop = '15px';
  output.innerHTML = '<label>输出物品:</label>';
  const select = session.ports.document.createElement('select');
  select.id = 'recipe-output-select';
  pool.forEach((definition) => {
    const preview = new definition.类({});
    const option = session.ports.document.createElement('option');
    option.value = definition.类.name;
    option.dataset.itemName = preview.名称;
    option.textContent = preview.名称;
    if (definition.类.name === recipe.输出类) option.selected = true;
    select.appendChild(option);
  });
  output.appendChild(select);
  const reinforcement = createRecipeReinforcement(session, recipe);
  output.appendChild(reinforcement);
  return output;
}

/** Recipe controls keep display-name inputs and class-name output distinct.
 * Missing recipes stay local defaults; the save controller owns persistence.
 */
export function renderRecipe(session) {
  const { target, view } = session;
  const recipe = target.自定义数据.get('recipe') || { 输入: [], 输出类: '', 输出配置: { 强化: false } };
  const { items: allItems } = Reflect.apply(
    session.ports.effects.getDefinitions(session.ports.actor),
    undefined,
    [],
  );
  const pool = allItems.filter((definition) => {
    try {
      return new definition.类({}).是否正常物品;
    } catch {
      return false;
    }
  });
  sortPropertyItemPool(pool);
  const container = session.ports.document.createElement('div');
  container.innerHTML =
    '<h5 style="margin-top: 15px; border-top: 1px solid #444; padding-top: 10px;">自定义配方</h5>';
  appendRecipeInputs(session, container, recipe, pool);
  const output = createRecipeOutput(session, recipe, pool);
  container.appendChild(output);
  view.content.appendChild(container);
}
