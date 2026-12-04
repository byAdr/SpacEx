// Cartes écrites par Groq. La clé Groq appartient au joueur : il la colle dans la fenêtre « 🔑 »,
// elle reste dans cet onglet (sessionStorage) ou seulement en mémoire, et part uniquement vers
// l'endpoint PHP du même site (en-tête X-Groq-Key), qui la transmet à Groq sans la garder.
// Sans clé, ou si l'appel échoue, le croupier garde sa carte générée localement.

const KEY_NAME = 'mission-namib:groq-key';
const KEY_PATTERN = /^gsk_[A-Za-z0-9]{20,120}$/;
const TIMEOUT = 15000;

export function createKeyStore() {
  let memory = null;
  const session = () => {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  };
  return {
    get() {
      if (memory) return memory;
      try {
        return session()?.getItem(KEY_NAME) || null;
      } catch {
        return null;
      }
    },
    // remember : garder la clé pour cet onglet ; sinon, mémoire seulement (perdue au rechargement).
    set(value, remember = true) {
      const key = String(value ?? '').trim();
      if (!KEY_PATTERN.test(key)) return false;
      memory = remember ? null : key;
      try {
        if (remember) session()?.setItem(KEY_NAME, key);
        else session()?.removeItem(KEY_NAME);
      } catch {
        memory = key;
      }
      return true;
    },
    clear() {
      memory = null;
      try {
        session()?.removeItem(KEY_NAME);
      } catch {
        // rien à effacer
      }
    },
    remembered: () => !memory,
  };
}

export const isGroqKey = (value) => KEY_PATTERN.test(String(value ?? '').trim());

const REASONS = {
  no_key: 'pas de clé Groq',
  bad_key: 'clé Groq refusée',
  rate_limited: 'trop de cartes demandées en une minute',
  quota: 'quota Groq atteint',
  timeout: 'Groq trop lent à répondre',
  upstream: 'Groq injoignable',
  invalid_output: 'réponse de l’IA invalide',
  unavailable: 'serveur PHP sans accès à Groq',
  network: 'serveur PHP injoignable',
  server: 'erreur du serveur',
};
export const reasonLabel = (code) => REASONS[code] ?? 'IA indisponible';

export class CardFetchError extends Error {
  constructor(code) {
    super(reasonLabel(code));
    this.code = code;
  }
}

// Demande une carte à l'endpoint. Corps borné : identifiant d'incident, niveau, graine.
export async function fetchCard({ incident, level, seed }, key, { signal, endpoint = 'api/cards.php', fetcher = window.fetch.bind(window) } = {}) {
  if (!key) throw new CardFetchError('no_key');
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TIMEOUT);
  signal?.addEventListener('abort', () => timeout.abort(), { once: true });
  let response;
  try {
    response = await fetcher(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Groq-Key': key },
      body: JSON.stringify({ incident, level, seed }),
      signal: timeout.signal,
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    throw new CardFetchError(timeout.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
  let body = null;
  try {
    body = await response.json();
  } catch {
    throw new CardFetchError(response.ok ? 'invalid_output' : 'network');
  }
  if (!response.ok || body?.mode !== 'ia') throw new CardFetchError(typeof body?.error === 'string' ? body.error : 'server');
  const card = checkCard(body.card);
  if (!card) throw new CardFetchError('invalid_output');
  return card;
}

// Revérifie la carte côté navigateur : un retour d'IA est une entrée comme une autre.
export function checkCard(card, mistakes = null) {
  const text = (value, max) => typeof value === 'string' && value.trim() !== '' && value.length <= max;
  if (!card || !text(card.situation, 280) || !text(card.good, 130) || !text(card.goodWhy, 300) || !text(card.lesson, 360) || !text(card.croupier, 160)) return null;
  if (!Array.isArray(card.traps) || card.traps.length !== 2) return null;
  if (!card.traps.every((trap) => text(trap?.text, 130) && text(trap?.why, 300) && typeof trap.mistake === 'string' && (!mistakes || mistakes[trap.mistake]))) return null;
  return card;
}

// Remplace les textes de la carte locale par ceux de l'IA. Le croupier local garde la main sur
// le choix de l'incident, la difficulté, le bluff et le mélange : l'IA écrit, le croupier joue.
export function mergeAiCard(local, ai, random) {
  const levels = local.choices.filter((choice) => !choice.correct).map((choice) => choice.level).sort();
  const good = { text: ai.good, why: ai.goodWhy, correct: true, level: 0 };
  const traps = ai.traps.map((trap, index) => ({ text: trap.text, why: trap.why, mistake: trap.mistake, level: levels[index] ?? local.level, correct: false }));
  const choices = [good, ...traps];
  for (let i = choices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random.next() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  ['A', 'B', 'C'].forEach((letter, index) => { choices[index].letter = letter; });
  const hardest = traps.reduce((best, trap) => (trap.level > best.level ? trap : best), traps[0]);
  return {
    ...local,
    situation: ai.situation,
    choices,
    hint: (local.bluff ? hardest : good).letter,
    lesson: ai.lesson,
    croupier: ai.croupier,
    author: 'ia',
  };
}
