export type LithaDrink = 'espresso' | 'long' | 'cappuccino';

export interface LithaColors {
  /** Fond de la fenêtre modale (couleur ou dégradé CSS). */
  backdrop?: string;
  /** Couleur du texte. */
  text?: string;
  /** Couleur du pourcentage et du bouton « Déguster ». */
  accent?: string;
}

export interface LithaLoaderOptions {
  /** Élément qui reçoit le loader. Défaut : document.body. */
  container?: Element;
  /** Boisson servie. Défaut : 'long'. */
  drink?: LithaDrink;
  /** Nom accessible de la fenêtre modale. */
  label?: string;
  /** Messages affichés à tour de rôle pendant l'attente, ou false pour aucun. */
  messages?: string[] | string | false;
  /** Délai entre deux messages, en millisecondes. Défaut : 2600. */
  messageInterval?: number;
  /** Message affiché quand le café est prêt. */
  doneMessage?: string;
  /** Texte du bouton de fermeture (autoClose: false). Défaut : « Déguster ». */
  closeLabel?: string;
  /** Fermer seul une fois le café prêt. Défaut : true. */
  autoClose?: boolean;
  /** Pause avant la fermeture automatique, en millisecondes. Défaut : 700. */
  donePause?: number;
  /** Durée minimale d'un remplissage complet, en millisecondes. Défaut : 2000. */
  minDuration?: number;
  /** Couleurs personnalisées. */
  colors?: LithaColors;
  /** Élément(s) rendus inertes pendant le chargement (ex. le contenu principal). */
  inert?: Element | Element[];
}

export interface LithaLoader {
  readonly isOpen: boolean;
  /** Dernière progression reçue, ou null en mode indéterminé. */
  readonly progress: number | null;
  /** Affiche le loader en mode indéterminé. */
  show(): LithaLoader;
  /** Passe en progression réelle (0 à 100). La valeur ne redescend jamais. */
  setProgress(percent: number): LithaLoader;
  /** Termine le remplissage ; résolue quand le loader est fermé. */
  done(): Promise<void>;
  /** Ferme le loader (fondu de vapeur, ou immédiatement). */
  hide(options?: { immediate?: boolean }): Promise<void>;
}

export const drinks: LithaDrink[];
export function createLithaLoader(options?: LithaLoaderOptions): LithaLoader;
export function withLithaLoader<T>(
  task: (setProgress: (percent: number) => void) => Promise<T> | T,
  options?: LithaLoaderOptions,
): Promise<T>;
export function clampProgress(value: number): number | null;
export function nextFill(current: number, target: number, elapsedMs: number, rate: number): number;
export function indeterminateFill(elapsedMs: number, ceiling?: number, halfLifeMs?: number): number;
