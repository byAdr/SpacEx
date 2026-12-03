import data from './data.json';

export function mount({ root }) {
  const list = root.querySelector('[data-equipment]');
  for (const { name } of data.equipment) {
    const item = document.createElement('li');
    item.textContent = name;
    list.append(item);
  }
}
