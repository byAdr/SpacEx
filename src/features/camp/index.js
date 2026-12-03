export function mount({ root, mission, signal }) {
  const radio = root.querySelector('[data-radio]');
  const depart = root.querySelector('[data-depart]');
  const duration = root.querySelector('[data-duration]');
  const render = ({ state, canDepart }) => {
    duration.textContent = state.durationMinutes;
    radio.checked = state.checks.radio ?? false;
    radio.disabled = state.stage !== 'camp';
    depart.disabled = !canDepart;
  };

  render(mission.getSnapshot());
  mission.subscribe(render, { signal });
  radio.addEventListener('change', () => mission.actions.setCheck('radio', radio.checked), { signal });
  depart.addEventListener('click', () => {
    if (mission.actions.depart()) window.location.hash = '#/cockpit';
  }, { signal });
}
