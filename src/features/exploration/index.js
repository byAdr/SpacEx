export function mount({ root, mission, signal }) {
  const scene = root.querySelector('[data-scene]');
  const applyPreference = ({ preferences }) => {
    scene.dataset.lightView = String(preferences.lightView);
  };
  applyPreference(mission.getSnapshot());
  mission.subscribe(applyPreference, { signal });
}
