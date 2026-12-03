import data from './protocols.json';

export function mount({ root, mission, signal }) {
  const result = root.querySelector('[data-radio-result]');
  const protocolArea = root.querySelector('[data-protocols]');
  const buttons = data.protocols.map(({ id, name }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', () => {
      if (mission.actions.chooseProtocol(id)) window.location.hash = '#/lune';
    }, { signal });
    protocolArea.append(button, ' ');
    return button;
  });
  const render = ({ state }) => {
    if (state.radioTest) {
      result.textContent = state.radioTest.result === 'received' ?
        'Test du Namib : signal reçu.' : 'Test du Namib : signal manqué.';
    }
    for (const button of buttons) button.disabled = state.stage !== 'iss';
  };
  render(mission.getSnapshot());
  mission.subscribe(render, { signal });
}
