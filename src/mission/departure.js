// Règles pures du camp : aucune dépendance au DOM ni au stockage.
export function itemProblem(item, state, durationDays) {
  if (!state.checked) return 'à vérifier';
  if (item.perDay) {
    const needed = item.perDay * durationDays;
    if (state.quantity < needed) return `quantité insuffisante : ${state.quantity} / ${needed} ${item.unit}`;
  }
  if (item.minBattery && state.battery < item.minBattery) {
    return `batterie à ${state.battery} % (minimum ${item.minBattery} %)`;
  }
  return null;
}

export function departureBlockers(data, state) {
  const blockers = data.items
    .filter((item) => item.critical)
    .map((item) => ({ item, problem: itemProblem(item, state.items[item.id], data.durationDays) }))
    .filter(({ problem }) => problem)
    .map(({ item, problem }) => `${item.label} : ${problem}`);
  if (state.radioTest !== 'received') blockers.push('Test radio : à réaliser');
  return blockers;
}
