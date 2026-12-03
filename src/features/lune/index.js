import data from '../iss/protocols.json';

export function mount({ root, mission, signal }) {
  const protocol = root.querySelector('[data-protocol]');
  const check = root.querySelector('[data-lunar-check]');
  const render = ({ state }) => {
    const selected = data.protocols.find(({ id }) => id === state.lunarProtocol);
    if (selected) {
      const status = state.lunarCheckDone ? 'validée' : 'à effectuer';
      protocol.textContent = `${selected.name} — vérification ${status}.`;
    }
    check.disabled = !selected || state.lunarCheckDone;
  };
  render(mission.getSnapshot());
  mission.subscribe(render, { signal });
  check.addEventListener('click', mission.actions.completeLunarCheck, { signal });
}
