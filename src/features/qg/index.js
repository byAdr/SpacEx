export function mount({ root, mission, signal }) {
  const status = root.querySelector('[data-mission-status]');
  const labels = {
    active: 'Suivi actif',
    paused: 'Suivi suspendu',
    pending: 'Confirmation attendue',
    answered: 'Réponse reçue',
    unanswered: 'Sans réponse',
  };
  const render = ({ state }) => {
    status.textContent = `${labels[state.contact.status]}. Événements consignés : ${state.journal.length}.`;
  };
  render(mission.getSnapshot());
  mission.subscribe(render, { signal });
}
