import example from '../../data/example.json';

export function mount({ root, mission, signal }) {
  const guidance = root.querySelector('[data-guidance]');
  const buttons = root.querySelectorAll('[data-radio-test]');
  const render = ({ state }) => {
    guidance.textContent = {
      camp: 'Démarrez le raid depuis le camp pour simuler un signal.',
      namib: 'Choisissez le résultat du test radio.',
      iss: 'Vous pouvez consulter le résultat à l’ISS.',
      lune: 'Le test est enregistré dans la mission.',
    }[state.stage];
    for (const button of buttons) button.disabled = state.stage !== 'namib';
  };
  render(mission.getSnapshot());
  mission.subscribe(render, { signal });
  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (mission.actions.recordRadioTest(example.incidentId, button.dataset.radioTest)) {
        window.location.hash = '#/iss';
      }
    }, { signal });
  }
}
