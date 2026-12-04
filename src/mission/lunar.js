// Règles pures du niveau Lune : aucune dépendance au DOM ni au stockage.
// Le sujet demande : la Lune ajoute la vérification issue du protocole choisi à l'ISS,
// et le bilan permet de retrouver le test radio du Namib et ce choix.

const PROTOCOL_ID = /^[a-z-]{1,32}$/;

// Le protocole peut arriver de trois endroits, du plus fort au plus faible :
// l'option passée par le site hôte, l'état de mission partagé (écrit par le niveau ISS),
// puis « ?protocole=… » dans l'adresse (tests, démo). Sinon, la valeur par défaut.
export function resolveProtocol(data, { option, shared, search = '' } = {}) {
  const fromShared = typeof shared?.lunarProtocol === 'string' ? shared.lunarProtocol : shared?.lunarProtocol?.id;
  const fromUrl = new URLSearchParams(search).get('protocole');
  const candidates = [
    [option, 'site'],
    [fromShared, 'iss'],
    [fromUrl, 'adresse'],
  ];
  for (const [id, source] of candidates) {
    if (typeof id === 'string' && PROTOCOL_ID.test(id) && data.protocols[id]) {
      const at = source === 'iss' && typeof shared.lunarProtocol === 'object' ? shared.lunarProtocol.at ?? null : null;
      return { id, ...data.protocols[id], source, at };
    }
  }
  return { id: data.defaultProtocol, ...data.protocols[data.defaultProtocol], source: 'defaut', at: null };
}

// Test radio du Namib, lu dans l'état de mission du camp (même navigateur).
export function namibRecord(shared) {
  if (!shared) return { status: 'absent', at: null };
  const entry = Array.isArray(shared.journal) ? shared.journal.find((event) => event.id === 'radio-test') : null;
  if (shared.radioTest === 'received') return { status: 'received', at: entry?.at ?? null };
  return { status: 'pending', at: null };
}

const SOURCES = {
  site: 'Transmis par le site',
  iss: 'Choisi à bord de l’ISS',
  adresse: 'Fixé dans l’adresse (démo)',
  defaut: 'Protocole par défaut, étape ISS non jouée',
};

export function formatTime(at) {
  if (!Number.isFinite(at)) return '';
  const date = new Date(at);
  return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${String(date.getHours()).padStart(2, '0')} h ${String(date.getMinutes()).padStart(2, '0')}`;
}

// Bilan en trois étapes : Namib → ISS → Lune. Chaque ligne dit d'où vient l'information.
export function missionReport({ shared, protocol, check }) {
  const namib = namibRecord(shared);
  return [
    {
      id: 'namib',
      step: 'Namib',
      title: 'Test radio au camp',
      ok: namib.status === 'received',
      detail: {
        received: `Signal reçu (simulé)${namib.at ? `, le ${formatTime(namib.at)}` : ''}.`,
        pending: 'Test pas encore réussi dans ce navigateur.',
        absent: 'Camp du Namib non joué dans ce navigateur : résultat introuvable.',
      }[namib.status],
    },
    {
      id: 'iss',
      step: 'ISS',
      title: `Protocole : ${protocol.label}`,
      ok: protocol.source !== 'defaut',
      detail: `${SOURCES[protocol.source]}${protocol.at ? `, le ${formatTime(protocol.at)}` : ''}. ${protocol.why}`,
    },
    {
      id: 'moon',
      step: 'Lune',
      title: protocol.check,
      ok: Boolean(check?.ok),
      detail: check?.ok ? `Vérification réussie${check.at ? `, le ${formatTime(check.at)}` : ''}.` : 'Vérification à faire sur la base.',
    },
  ];
}

// Le décollage n'est possible que si toutes les activités de la base sont faites.
export function launchBlockers(data, state) {
  return data.activities
    .filter((activity) => activity.id !== 'launch' && !state.done[activity.id])
    .map((activity) => activity.label);
}
